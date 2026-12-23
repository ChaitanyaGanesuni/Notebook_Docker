import type { Effort, ProviderId, Stage } from "@/lib/types";
import type { JsonSchema } from "@/orchestration/schemas";

export interface CallMeta {
  sessionId: string;
  agentId: string;
  stage: Stage | "execution";
  round: number;
}

export interface LlmRequest {
  model: string;
  /** Trusted instructions only. User text and web content never go here. */
  system: string;
  /** Stable per-session context. Sent first so providers that cache prefixes can reuse it. */
  context: string;
  prompt: string;
  schema: { name: string; json: JsonSchema };
  maxOutputTokens: number;
  effort: Effort;
  signal: AbortSignal;
  meta: CallMeta;
  onText?: (delta: string) => void;
  /** Called on any sign of life from the provider, including keep-alives. */
  onActivity?: () => void;
  /** Called when text streamed so far must be discarded. */
  onRestart?: () => void;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export interface LlmResult {
  text: string;
  usage: LlmUsage;
  /** Cost reported by the provider itself, when it reports one. */
  reportedCostUsd: number | null;
  servedModel: string;
}

export interface ModelInfo {
  id: string;
  label: string;
  contextWindow: number | null;
  /** USD per million tokens. Null when the provider does not publish a price. */
  inputPerMillion: number | null;
  outputPerMillion: number | null;
  structuredOutput: boolean | null;
  reasoning: boolean | null;
}

export interface ModelCatalog {
  models: ModelInfo[];
  /** Where the prices came from and when, so the UI never presents them as timeless. */
  priceSource: string;
  pricesAsOf: string;
}

export interface LlmProvider {
  readonly id: ProviderId;
  stream(request: LlmRequest): Promise<LlmResult>;
  listModels(signal?: AbortSignal): Promise<ModelCatalog>;
}
