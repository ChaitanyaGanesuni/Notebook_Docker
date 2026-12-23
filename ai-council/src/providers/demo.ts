import { demoResponse } from "./demo-script";
import { CouncilError } from "./errors";
import { sleep } from "./gateway";
import type { LlmProvider, LlmRequest, LlmResult, ModelCatalog } from "./types";

/**
 * Plays the scripted sample case at reading speed. Used only by sessions
 * created as samples. It is never a fallback for a provider that failed.
 */
export class DemoProvider implements LlmProvider {
  readonly id = "demo" as const;

  async stream(request: LlmRequest): Promise<LlmResult> {
    const { stage, round, agentId } = request.meta;
    const response = demoResponse(stage, round, agentId, request.schema.name);
    if (!response) throw new CouncilError("bad_request", "The sample meeting has no script for this step.");

    const text = JSON.stringify(response);
    const delay = Number(process.env.DEMO_WORD_DELAY_MS ?? 55);
    // The spoken part is paced so it can be read. The rest arrives at once.
    const spokenEnd = JSON.stringify((response as { statement: string }).statement).length + '{"statement":'.length;
    if (delay > 0) {
      for (const word of text.slice(0, spokenEnd).match(/\S+\s*/g) ?? []) {
        request.onText?.(word);
        await sleep(delay, request.signal);
      }
      request.onText?.(text.slice(spokenEnd));
    } else {
      request.onText?.(text);
    }
    return {
      text,
      usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
      reportedCostUsd: 0,
      servedModel: "sample",
    };
  }

  async listModels(): Promise<ModelCatalog> {
    return { models: [], priceSource: "Scripted sample", pricesAsOf: new Date().toISOString() };
  }
}
