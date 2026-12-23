import type { z } from "zod";
import type { Effort } from "@/lib/types";
import { toJsonSchema } from "@/orchestration/schemas";
import { CouncilError, redact } from "./errors";
import { JsonFieldStream, parseStructured } from "./json";
import type { CallLimiter } from "./limiter";
import { costOf } from "./pricing";
import type { CallMeta, LlmProvider, LlmResult } from "./types";

export interface CallRecord extends CallMeta {
  provider: string;
  model: string;
  servedModel: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  latencyMs: number;
  status: "ok" | "invalid" | "error";
  error: string | null;
}

export interface StructuredCall<T> {
  provider: LlmProvider;
  limiter: CallLimiter;
  model: string;
  effort: Effort;
  system: string;
  context: string;
  prompt: string;
  schema: z.ZodType<T>;
  schemaName: string;
  maxOutputTokens: number;
  timeoutMs: number;
  signal: AbortSignal;
  meta: CallMeta;
  /** Throws when the meeting may not spend any more. Checked before every attempt. */
  authorize?: () => void;
  onRecord?: (record: CallRecord) => Promise<void> | void;
  onStatement?: (delta: string) => void;
  /** Total characters received in this attempt. */
  onProgress?: (characters: number) => void;
  onRestart?: () => void;
  onRetry?: (info: { reason: string; waitMs: number; attempt: number }) => void;
}

const MAX_TRANSPORT_RETRIES = 3;
const MAX_REPAIRS = 2;
const MAX_WAIT_MS = 90_000;
const OUTPUT_CEILING = 64_000;

/**
 * One validated answer from one model. Handles pacing, timeouts, transient
 * failures and malformed output. If no valid answer can be had it throws:
 * it never returns a placeholder.
 */
export async function generateStructured<T>(call: StructuredCall<T>): Promise<T> {
  const json = toJsonSchema(call.schema);
  let prompt = call.prompt;
  let maxOutputTokens = call.maxOutputTokens;
  let transportRetries = 0;
  let repairs = 0;
  let attempt = 0;

  for (;;) {
    attempt++;
    if (call.signal.aborted) throw new CouncilError("aborted", "The meeting was stopped.");
    call.authorize?.();

    const startedAt = Date.now();
    const field = new JsonFieldStream("statement");
    let result: LlmResult;
    try {
      result = await call.limiter.run(call.signal, () =>
        withIdleTimeout(call.timeoutMs, call.signal, (signal, touch) => {
          let live = field;
          let received = 0;
          return call.provider.stream({
            model: call.model,
            system: call.system,
            context: call.context,
            prompt,
            schema: { name: call.schemaName, json },
            maxOutputTokens,
            effort: call.effort,
            signal,
            meta: call.meta,
            onActivity: touch,
            onRestart: () => {
              live = new JsonFieldStream("statement");
              call.onRestart?.();
            },
            onText: (delta) => {
              touch();
              received += delta.length;
              call.onProgress?.(received);
              const spoken = live.push(delta);
              if (spoken) call.onStatement?.(spoken);
            },
          });
        }),
      );
    } catch (error) {
      const failure = error instanceof CouncilError ? error : new CouncilError("internal", String(error), { cause: error });
      await call.onRecord?.(record(call, startedAt, null, null, "error", redact(failure.message)));

      if (failure.kind === "truncated" && maxOutputTokens < OUTPUT_CEILING && repairs < MAX_REPAIRS) {
        repairs++;
        maxOutputTokens = Math.min(OUTPUT_CEILING, maxOutputTokens * 2);
        call.onRestart?.();
        call.onRetry?.({ reason: "The reply was cut off, so it is being rewritten with more room.", waitMs: 0, attempt });
        continue;
      }
      if (failure.kind === "invalid_output" && repairs < MAX_REPAIRS) {
        repairs++;
        call.onRestart?.();
        call.onRetry?.({ reason: failure.message, waitMs: 0, attempt });
        continue;
      }
      if (!failure.retryable || transportRetries >= MAX_TRANSPORT_RETRIES) throw failure;
      transportRetries++;
      const waitMs = failure.retryAfterMs ?? Math.round(1500 * 2 ** (transportRetries - 1) * (0.8 + Math.random() * 0.4));
      // A long wait usually means a daily quota. Say so now instead of hanging.
      if (waitMs > MAX_WAIT_MS) throw failure;
      call.onRestart?.();
      call.onRetry?.({ reason: failure.message, waitMs, attempt });
      await sleep(waitMs, call.signal);
      continue;
    }

    const cost = await costOf(call.provider, call.model, result);
    const parsed = parseStructured(result.text, call.schema, json);
    if (parsed.ok) {
      await call.onRecord?.(record(call, startedAt, result, cost, "ok", null));
      return parsed.data;
    }

    await call.onRecord?.(record(call, startedAt, result, cost, "invalid", parsed.issues.join("; ").slice(0, 600)));
    if (repairs >= MAX_REPAIRS) {
      throw new CouncilError("invalid_output", `The reply still failed validation after ${repairs} corrections: ${parsed.issues[0]}`);
    }
    repairs++;
    call.onRestart?.();
    call.onRetry?.({ reason: "The reply did not match the required structure, so a corrected one was requested.", waitMs: 0, attempt });
    prompt = `${call.prompt}

Your previous reply was rejected because it did not match the required structure.
Problems found:
${parsed.issues.map((issue) => `- ${issue}`).join("\n")}

Your previous reply, for correction:
${result.text.slice(0, 8000)}

Send the complete corrected JSON object.`;
  }
}

function record<T>(
  call: StructuredCall<T>,
  startedAt: number,
  result: LlmResult | null,
  costUsd: number | null,
  status: CallRecord["status"],
  error: string | null,
): CallRecord {
  const usage = result?.usage;
  return {
    ...call.meta,
    provider: call.provider.id,
    model: call.model,
    servedModel: result?.servedModel ?? call.model,
    inputTokens: usage ? usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens : 0,
    outputTokens: usage?.outputTokens ?? 0,
    costUsd,
    latencyMs: Date.now() - startedAt,
    status,
    error,
  };
}

/** Aborts when nothing at all has arrived for `idleMs`. A slow but live stream is left alone. */
async function withIdleTimeout<T>(
  idleMs: number,
  parent: AbortSignal,
  run: (signal: AbortSignal, touch: () => void) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout>;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, idleMs);
  };
  const onParentAbort = () => controller.abort();
  parent.addEventListener("abort", onParentAbort, { once: true });
  arm();
  try {
    return await run(controller.signal, arm);
  } catch (error) {
    if (timedOut) {
      throw new CouncilError("timeout", `No reply from the model for ${Math.round(idleMs / 1000)} seconds.`, { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timer!);
    parent.removeEventListener("abort", onParentAbort);
  }
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new CouncilError("aborted", "The meeting was stopped."));
    const onAbort = () => {
      clearTimeout(timer);
      reject(new CouncilError("aborted", "The meeting was stopped."));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
