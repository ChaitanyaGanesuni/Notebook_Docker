import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { CouncilError, kindForStatus, parseRetryAfter } from "./errors";
import type { LlmProvider, LlmRequest, LlmResult, ModelCatalog, ModelInfo } from "./types";

/**
 * First-party list prices in USD per million tokens, recorded 2026-12-10.
 * Used for estimates only. Models missing here are reported as "price unknown".
 */
export const ANTHROPIC_PRICES_AS_OF = "2026-12-10";
interface AnthropicModel {
  label: string;
  input: number;
  output: number;
  cacheRead: number;
  context: number;
  effort: boolean;
  /** Accepts the server-side refusal fallback parameter. */
  fallbacks: boolean;
  /** Prompts above this many tokens cost this many times the listed prices. */
  longPrompt?: { above: number; times: number };
}
export const ANTHROPIC_MODELS: Record<string, AnthropicModel> = {
  "claude-opus-5-6": { label: "Claude Opus 5.6", input: 4, output: 20, cacheRead: 0.2, context: 1_000_000, effort: true, fallbacks: true },
  "claude-sonnet-5-6": { label: "Claude Sonnet 5.6", input: 2, output: 10, cacheRead: 0.1, context: 1_000_000, effort: true, fallbacks: true },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5", input: 0.1, output: 0.5, cacheRead: 0.01, context: 1_000_000, effort: true, fallbacks: false, longPrompt: { above: 100_000, times: 5 } },
  "claude-fable-5-2": { label: "Claude Fable 5.2", input: 8, output: 40, cacheRead: 0.2, context: 1_000_000, effort: true, fallbacks: true },
};
export const DEFAULT_ANTHROPIC_MODEL = "claude-opus-5-6";

export class AnthropicProvider implements LlmProvider {
  readonly id = "anthropic" as const;
  private readonly client: Anthropic;

  /** With no key the SDK resolves its own credentials (auth token or a named login profile). */
  constructor(options: { apiKey?: string; baseURL?: string }) {
    this.client = new Anthropic({
      ...(options.apiKey ? { apiKey: options.apiKey } : {}),
      ...(options.baseURL ? { baseURL: options.baseURL } : {}),
      // The gateway owns retries: it also covers dropped streams, honours the
      // meeting's budget, and tells the room that a retry is happening.
      maxRetries: 0,
    });
  }

  async stream(request: LlmRequest): Promise<LlmResult> {
    const known = ANTHROPIC_MODELS[request.model];
    const { schema } = jsonSchemaOutputFormat(request.schema.json as { type: "object" });

    try {
      const stream = this.client.beta.messages.stream(
        {
          model: request.model,
          max_tokens: request.maxOutputTokens,
          system: request.system,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: request.context, cache_control: { type: "ephemeral" } },
                { type: "text", text: request.prompt },
              ],
            },
          ],
          output_config: {
            ...(known?.effort ? { effort: request.effort } : {}),
            format: { type: "json_schema", schema },
          },
          ...(known?.fallbacks
            ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
            : {}),
        },
        { signal: request.signal },
      );

      stream.on("streamEvent", (event) => {
        request.onActivity?.();
        if (event.type === "content_block_start" && event.content_block.type === "fallback") {
          request.onRestart?.();
        }
      });
      stream.on("text", (delta) => request.onText?.(delta));

      const message = await stream.finalMessage();
      switch (message.stop_reason) {
        case "refusal":
          throw new CouncilError("refusal", "The model declined this request.");
        case "max_tokens":
        case "model_context_window_exceeded":
          throw new CouncilError("truncated", "The reply was cut off before it finished.");
        case "schema_enforcement_failed":
          throw new CouncilError("invalid_output", "The model's output did not match the required structure.");
      }

      const lastText = message.content.findLast((block) => block.type === "text");
      const usage = message.usage;
      return {
        text: lastText?.type === "text" ? lastText.text : "",
        usage: {
          inputTokens: usage.input_tokens,
          outputTokens: usage.output_tokens,
          cacheReadTokens: usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
        },
        reportedCostUsd: null,
        servedModel: message.model,
      };
    } catch (error) {
      throw mapAnthropicError(error);
    }
  }

  async listModels(signal?: AbortSignal): Promise<ModelCatalog> {
    const models: ModelInfo[] = [];
    try {
      for await (const model of this.client.models.list({ limit: 100 }, { signal })) {
        const price = ANTHROPIC_MODELS[model.id];
        models.push({
          id: model.id,
          label: model.display_name,
          contextWindow: model.max_input_tokens ?? price?.context ?? null,
          inputPerMillion: price?.input ?? null,
          outputPerMillion: price?.output ?? null,
          structuredOutput: true,
          reasoning: price?.effort ?? null,
        });
      }
    } catch (error) {
      throw mapAnthropicError(error);
    }
    return {
      models,
      priceSource: "Anthropic's list prices",
      pricesAsOf: ANTHROPIC_PRICES_AS_OF,
    };
  }
}

/** The models offered before a key is set, so prices can be compared first. */
export function builtInAnthropicCatalog(): ModelCatalog {
  return {
    models: Object.entries(ANTHROPIC_MODELS).map(([id, m]) => ({
      id,
      label: m.label,
      contextWindow: m.context,
      inputPerMillion: m.input,
      outputPerMillion: m.output,
      structuredOutput: true,
      reasoning: m.effort,
    })),
    priceSource: "Anthropic's list prices",
    pricesAsOf: ANTHROPIC_PRICES_AS_OF,
  };
}

function mapAnthropicError(error: unknown): CouncilError {
  if (error instanceof CouncilError) return error;
  if (error instanceof Anthropic.APIUserAbortError) {
    return new CouncilError("aborted", "The request was stopped.", { cause: error });
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new CouncilError("timeout", "Anthropic did not answer in time.", { cause: error });
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new CouncilError("network", "Could not reach Anthropic.", { cause: error });
  }
  if (error instanceof Anthropic.APIError) {
    const status = typeof error.status === "number" ? error.status : undefined;
    // An error event inside an open stream has no HTTP status, only a type.
    const byType: Record<string, CouncilError["kind"]> = {
      overloaded_error: "overloaded",
      rate_limit_error: "rate_limit",
      api_error: "server",
      timeout_error: "timeout",
      authentication_error: "auth",
      billing_error: "billing",
      invalid_request_error: "bad_request",
    };
    const kind = status !== undefined ? kindForStatus(status) : (byType[error.type ?? ""] ?? "server");
    return new CouncilError(kind, `Anthropic: ${error.message}`, {
      status,
      retryAfterMs: parseRetryAfter(error.headers?.get("retry-after")),
      cause: error,
    });
  }
  if (error instanceof Anthropic.AnthropicError) {
    // Raised before sending when no credential resolves, or when a stream ends early.
    const missing = /api.?key|auth|credential/i.test(error.message);
    return new CouncilError(missing ? "missing_credentials" : "network", error.message, { cause: error });
  }
  return new CouncilError("network", "The connection to Anthropic failed.", { cause: error });
}
