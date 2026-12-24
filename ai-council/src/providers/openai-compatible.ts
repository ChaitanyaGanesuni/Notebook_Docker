import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { CouncilError, kindForStatus, parseRetryAfter, redact } from "./errors";
import type { LlmProvider, LlmRequest, LlmResult, ModelCatalog, ModelInfo } from "./types";

/** How strongly the endpoint can be asked for JSON. Zod validates the reply either way. */
type JsonMode = "json_schema" | "json_object" | "prompt";

const globalCache = globalThis as unknown as {
  __councilCatalogs?: Map<string, { at: number; catalog: ModelCatalog }>;
  __councilJsonModes?: Map<string, JsonMode>;
};
const catalogs = (globalCache.__councilCatalogs ??= new Map());
const jsonModes = (globalCache.__councilJsonModes ??= new Map());
const CATALOG_TTL_MS = 10 * 60 * 1000;

interface ChatChunk {
  model?: string;
  error?: { code?: number | string; message?: string };
  choices?: {
    delta?: { content?: string | null; reasoning?: string | null; reasoning_content?: string | null };
    finish_reason?: string | null;
  }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    cost?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  } | null;
}

/**
 * Any endpoint that speaks the OpenAI chat-completions protocol: OpenRouter,
 * and through a custom base URL, hosted or self-hosted alternatives.
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  constructor(
    readonly id: "openrouter" | "compatible",
    private readonly options: { baseURL: string; apiKey?: string },
  ) {}

  private get label(): string {
    return this.id === "openrouter" ? "OpenRouter" : "The model provider";
  }

  private headers(): Record<string, string> {
    return {
      "content-type": "application/json",
      ...(this.options.apiKey ? { authorization: `Bearer ${this.options.apiKey}` } : {}),
    };
  }

  async stream(request: LlmRequest): Promise<LlmResult> {
    const cacheKey = `${this.options.baseURL}|${request.model}`;
    const info = this.id === "openrouter" ? await this.findModel(request.model, request.signal) : undefined;
    let mode: JsonMode =
      jsonModes.get(cacheKey) ?? (info?.structuredOutput === false ? "prompt" : "json_schema");

    for (;;) {
      try {
        const result = await this.attempt(request, mode, info);
        jsonModes.set(cacheKey, mode);
        return result;
      } catch (error) {
        const unsupported =
          error instanceof CouncilError &&
          (error.status === 400 || error.status === 404 || error.status === 422) &&
          /response_format|json_schema|json_object|structured|schema|parameters/i.test(error.message);
        if (!unsupported || mode === "prompt") throw error;
        mode = mode === "json_schema" ? "json_object" : "prompt";
      }
    }
  }

  private async attempt(request: LlmRequest, mode: JsonMode, info?: ModelInfo): Promise<LlmResult> {
    const instructions = `${request.prompt}

Reply with one JSON object and nothing else: no prose, no code fences. Write the "statement" property first. It must match this JSON Schema:
${JSON.stringify(request.schema.json)}`;

    const body: Record<string, unknown> = {
      model: request.model,
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: request.maxOutputTokens,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: `${request.context}\n\n${instructions}` },
      ],
    };
    if (mode === "json_schema") {
      const { schema } = jsonSchemaOutputFormat(request.schema.json as { type: "object" });
      body.response_format = {
        type: "json_schema",
        json_schema: { name: request.schema.name, strict: true, schema },
      };
    } else if (mode === "json_object") {
      body.response_format = { type: "json_object" };
    }
    if (this.id === "openrouter") {
      body.usage = { include: true };
      if (info?.reasoning) {
        body.reasoning = { effort: request.effort === "max" || request.effort === "xhigh" ? "high" : request.effort };
      }
    }

    const response = await this.fetch("/chat/completions", {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
      signal: request.signal,
    });
    request.onActivity?.();
    if (!response.body) throw new CouncilError("network", `${this.label} sent an empty response.`);

    let text = "";
    let finish: string | null = null;
    let served = request.model;
    let usage: ChatChunk["usage"] = null;

    try {
      for await (const data of readSse(response.body, request.onActivity)) {
        if (data === "[DONE]") break;
        let chunk: ChatChunk;
        try {
          chunk = JSON.parse(data) as ChatChunk;
        } catch {
          continue;
        }
        if (chunk.error) throw this.streamError(chunk.error);
        if (chunk.model) served = chunk.model;
        if (chunk.usage) usage = chunk.usage;
        const choice = chunk.choices?.[0];
        const delta = choice?.delta?.content;
        if (delta) {
          text += delta;
          request.onText?.(delta);
        }
        if (choice?.finish_reason) finish = choice.finish_reason;
      }
    } catch (error) {
      if (error instanceof CouncilError) throw error;
      if (request.signal.aborted) throw new CouncilError("aborted", "The request was stopped.", { cause: error });
      throw new CouncilError("network", `The connection to ${this.label} dropped mid-reply.`, { cause: error });
    }

    if (finish === "length") throw new CouncilError("truncated", "The reply was cut off before it finished.");
    if (finish === "content_filter") throw new CouncilError("refusal", "The model declined this request.");
    if (finish === "error") throw new CouncilError("server", `${this.label} failed while writing the reply.`);
    if (finish === null && !usage) {
      throw new CouncilError("network", `The connection to ${this.label} closed before the reply finished.`);
    }

    return {
      text,
      usage: {
        inputTokens: usage?.prompt_tokens ?? Math.ceil((request.system.length + request.context.length + instructions.length) / 4),
        outputTokens: usage?.completion_tokens ?? Math.ceil(text.length / 4),
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
      reportedCostUsd: typeof usage?.cost === "number" ? usage.cost : null,
      servedModel: served,
    };
  }

  async listModels(signal?: AbortSignal): Promise<ModelCatalog> {
    const cached = catalogs.get(this.options.baseURL);
    if (cached && Date.now() - cached.at < CATALOG_TTL_MS) return cached.catalog;

    const response = await this.fetch("/models", { headers: this.headers(), signal });
    const payload = (await response.json()) as {
      data?: {
        id: string;
        name?: string;
        context_length?: number;
        pricing?: { prompt?: string; completion?: string; request?: string };
        supported_parameters?: string[];
        architecture?: { output_modalities?: string[] };
      }[];
    };
    const price = (value?: string) => {
      const n = value === undefined ? NaN : Number(value);
      return Number.isFinite(n) && n >= 0 ? n * 1_000_000 : null;
    };
    // Music, picture and video models can also return some text, but they cannot hold a debate. OpenRouter's own routers can.
    const writes = (m: { id: string; architecture?: { output_modalities?: string[] } }) =>
      m.id.startsWith("openrouter/") || (m.architecture?.output_modalities ?? ["text"]).every((kind) => kind === "text");
    const catalog: ModelCatalog = {
      models: (payload.data ?? []).filter(writes).map((m) => ({
        id: m.id,
        label: m.name ?? m.id,
        contextWindow: m.context_length ?? null,
        // A fee for each request cannot be shown per token, and must not look like a free model.
        inputPerMillion: Number(m.pricing?.request) > 0 ? null : price(m.pricing?.prompt),
        outputPerMillion: Number(m.pricing?.request) > 0 ? null : price(m.pricing?.completion),
        structuredOutput: m.supported_parameters
          ? m.supported_parameters.includes("structured_outputs") || m.supported_parameters.includes("response_format")
          : null,
        reasoning: m.supported_parameters ? m.supported_parameters.includes("reasoning") : null,
      })),
      priceSource: `Prices from ${this.label}'s model list`,
      pricesAsOf: new Date().toISOString(),
    };
    catalogs.set(this.options.baseURL, { at: Date.now(), catalog });
    return catalog;
  }

  private async findModel(id: string, signal: AbortSignal): Promise<ModelInfo | undefined> {
    try {
      return (await this.listModels(signal)).models.find((m) => m.id === id);
    } catch {
      return undefined; // Capability hints are optional; the call itself will report real problems.
    }
  }

  private async fetch(path: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(`${this.options.baseURL.replace(/\/+$/, "")}${path}`, init);
    } catch (error) {
      if (init.signal?.aborted) throw new CouncilError("aborted", "The request was stopped.", { cause: error });
      throw new CouncilError("network", `Could not reach ${this.label}.`, { cause: error });
    }
    if (response.ok) return response;
    const detail = await response.text().catch(() => "");
    let message = detail;
    try {
      const parsed = JSON.parse(detail) as { error?: { message?: string; metadata?: { raw?: string } } | string };
      message = typeof parsed.error === "string" ? parsed.error : (parsed.error?.metadata?.raw ?? parsed.error?.message ?? detail);
    } catch {
      // Keep the raw body.
    }
    throw new CouncilError(kindForStatus(response.status), redact(`${this.label} (${response.status}): ${message || response.statusText}`), {
      status: response.status,
      retryAfterMs: parseRetryAfter(response.headers.get("retry-after")),
    });
  }

  private streamError(error: { code?: number | string; message?: string }): CouncilError {
    const code = Number(error.code);
    const kind = Number.isFinite(code) && code >= 400 ? kindForStatus(code) : "server";
    return new CouncilError(kind, redact(`${this.label}: ${error.message ?? "the stream failed."}`), {
      status: Number.isFinite(code) ? code : undefined,
    });
  }
}

/** Minimal server-sent-events reader. Yields the data of each event; comments only signal activity. */
export async function* readSse(body: ReadableStream<Uint8Array>, onActivity?: () => void): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      onActivity?.();
      buffer += decoder.decode(value, { stream: true });
      let match: RegExpExecArray | null;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        const data = sseData(block);
        if (data) yield data;
      }
    }
    const last = sseData(buffer);
    if (last) yield last;
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

function sseData(block: string): string {
  return block
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
}
