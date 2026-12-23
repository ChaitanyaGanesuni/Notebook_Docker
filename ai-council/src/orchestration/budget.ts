import type { SessionConfig, UsageTotals } from "@/lib/types";
import type { CallRecord } from "@/providers/gateway";
import { CouncilError } from "@/providers/errors";

/** Tracks what a meeting has spent and refuses calls beyond its limits. */
export class BudgetTracker {
  constructor(
    private readonly limits: SessionConfig["limits"],
    private readonly totals: UsageTotals,
  ) {}

  add(record: CallRecord): void {
    this.totals.calls++;
    if (record.status !== "ok") this.totals.failedCalls++;
    this.totals.inputTokens += record.inputTokens;
    this.totals.outputTokens += record.outputTokens;
    if (record.costUsd !== null) this.totals.costUsd += record.costUsd;
    else if (record.status !== "error") this.totals.unpricedCalls++;
  }

  get usage(): UsageTotals {
    return { ...this.totals };
  }

  private get used(): { share: number; what: string } {
    const { limits, totals } = this;
    const shares = [
      { share: totals.calls / limits.maxCalls, what: `${limits.maxCalls} model calls` },
      { share: (totals.inputTokens + totals.outputTokens) / limits.maxTotalTokens, what: `${limits.maxTotalTokens.toLocaleString("en")} tokens` },
      ...(limits.maxCostUsd !== null ? [{ share: totals.costUsd / limits.maxCostUsd, what: `$${limits.maxCostUsd}` }] : []),
    ];
    return shares.reduce((a, b) => (b.share > a.share ? b : a));
  }

  authorize(): void {
    const { share, what } = this.used;
    if (share >= 1) throw new CouncilError("budget_exceeded", `This meeting reached its limit of ${what}.`);
  }

  /** True once most of the budget is gone, so optional rounds should be skipped. */
  get tight(): boolean {
    return this.used.share >= 0.7;
  }
}
