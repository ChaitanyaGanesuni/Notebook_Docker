import { describe, expect, test } from "vitest";
import { estimateCost, estimateMeeting } from "@/lib/estimate";
import { readSettings, settingsSchema } from "@/lib/settings";
import { BudgetTracker } from "@/orchestration/budget";
import type { CallRecord } from "@/providers/gateway";
import { CallLimiter } from "@/providers/limiter";
import { costOf } from "@/providers/pricing";
import type { LlmProvider, LlmResult } from "@/providers/types";

const limits = readSettings(null).limits;
const call = (patch: Partial<CallRecord> = {}): CallRecord => ({ sessionId: "s", agentId: "a", stage: "brief", round: 0, provider: "p", model: "m", servedModel: "m", inputTokens: 1000, outputTokens: 500, costUsd: 0.5, latencyMs: 1, status: "ok", error: null, ...patch });
const tracker = (patch: Partial<typeof limits>) => new BudgetTracker({ ...limits, ...patch }, { calls: 0, failedCalls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, unpricedCalls: 0 });

describe("what a call costs", () => {
  const cost = (model: string, inputTokens: number) =>
    costOf({ id: "anthropic" } as LlmProvider, model, {
      servedModel: model, reportedCostUsd: null, usage: { inputTokens, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0 },
    } as unknown as LlmResult);

  test("follows the list price, including the higher one for long prompts", async () => {
    expect(await cost("claude-opus-5-6", 10_000)).toBeCloseTo(0.06, 6);
    expect(await cost("claude-haiku-5-5", 100_000)).toBeCloseTo(0.0105, 6);
    expect(await cost("claude-haiku-5-5", 100_001)).toBeCloseTo(0.0525, 5);
    expect(await cost("a-model-nobody-listed", 10)).toBeNull();
  });
});

describe("spending limits", () => {
  test.each([
    ["calls", { maxCalls: 2 }],
    ["tokens", { maxTotalTokens: 3000 }],
    ["money", { maxCostUsd: 1 }],
  ])("%s", (_, patch) => {
    const budget = tracker(patch);
    budget.add(call());
    expect(() => budget.authorize()).not.toThrow();
    budget.add(call());
    expect(budget.tight).toBe(true);
    expect(() => budget.authorize()).toThrow(/reached its limit/);
  });

  test("a call with no known price is counted as unpriced, never as free", () => {
    const budget = tracker({});
    budget.add(call({ costUsd: null }));
    expect(budget.usage).toMatchObject({ costUsd: 0, unpricedCalls: 1, calls: 1 });
  });

  test("the forecast grows with the council and the rounds", () => {
    const price = { inputPerMillion: 4, outputPerMillion: 20 };
    const cost = (members: number, rounds: number) => estimateCost(estimateMeeting({ members, rounds, research: false }), price);
    expect(cost(3, 2)).toBeLessThan(cost(7, 2));
    expect(cost(5, 2)).toBeLessThan(cost(5, 4));
  });
});

describe("pacing calls", () => {
  test("never runs more at once than allowed, and a waiting call can be cancelled", async () => {
    const limiter = new CallLimiter(2, 100);
    let running = 0;
    let peak = 0;
    const task = async () => {
      peak = Math.max(peak, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
    };
    const signal = new AbortController().signal;
    await Promise.all(Array.from({ length: 9 }, () => limiter.run(signal, task)));
    expect(peak).toBe(2);

    const single = new CallLimiter(1, 100);
    const hold = single.run(signal, () => new Promise((resolve) => setTimeout(resolve, 30)));
    const cancel = new AbortController();
    const waiting = single.run(cancel.signal, task);
    cancel.abort();
    await expect(waiting).rejects.toMatchObject({ kind: "aborted" });
    await hold;
  });
});

describe("settings", () => {
  test("one damaged value does not lose the others", () => {
    const settings = readSettings({ effort: "high", maxDebateRounds: 99, provider: "openrouter" });
    expect(settings).toMatchObject({ effort: "high", provider: "openrouter", maxDebateRounds: 2 });
  });
  test("limits stay within safe bounds", () => {
    const good = readSettings(null);
    expect(settingsSchema.safeParse(good).success).toBe(true);
    expect(settingsSchema.safeParse({ ...good, maxDebateRounds: 6 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...good, limits: { ...good.limits, maxCalls: 9999 } }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...good, criteria: good.criteria.map((c) => ({ ...c, weight: 0 })) }).success).toBe(false);
  });
});
