import { ANTHROPIC_MODELS } from "./anthropic";
import type { LlmProvider, LlmResult } from "./types";

/** Cost of one finished call in USD, or null when no trustworthy price exists. */
export async function costOf(provider: LlmProvider, model: string, result: LlmResult): Promise<number | null> {
  if (result.reportedCostUsd !== null) return result.reportedCostUsd;
  const { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens } = result.usage;

  if (provider.id === "demo") return 0;
  if (provider.id === "anthropic") {
    const price = ANTHROPIC_MODELS[result.servedModel] ?? ANTHROPIC_MODELS[model];
    if (!price) return null;
    const { longPrompt } = price;
    const long = longPrompt && inputTokens + cacheReadTokens + cacheWriteTokens > longPrompt.above ? longPrompt.times : 1;
    return (
      long *
      (inputTokens * price.input +
        cacheWriteTokens * price.input * 1.25 +
        cacheReadTokens * price.cacheRead +
        outputTokens * price.output) /
      1_000_000
    );
  }
  try {
    const info = (await provider.listModels()).models.find((m) => m.id === model);
    if (info?.inputPerMillion == null || info.outputPerMillion == null) return null;
    return (inputTokens * info.inputPerMillion + outputTokens * info.outputPerMillion) / 1_000_000;
  } catch {
    return null;
  }
}
