import type { AlternativesOutput, BallotOutput } from "@/orchestration/schemas";
import type { Criterion } from "@/lib/types";

export const DEFAULT_CRITERIA: Criterion[] = [
  { id: "cost", label: "Cost", guide: "10 = costs almost nothing, 1 = far beyond the budget", weight: 1 },
  { id: "feasibility", label: "Feasibility", guide: "10 = clearly doable with what the user has, 1 = unrealistic", weight: 1.5 },
  { id: "impact", label: "Expected impact", guide: "10 = fully achieves the goal, 1 = barely helps", weight: 1.5 },
  { id: "risk", label: "Safety from risk", guide: "10 = little can go wrong, 1 = likely serious harm", weight: 1 },
  { id: "simplicity", label: "Simplicity", guide: "10 = simple to carry out, 1 = very complex", weight: 1 },
  { id: "speed", label: "Time to value", guide: "10 = useful results within days, 1 = takes years", weight: 1 },
  { id: "scalability", label: "Room to grow", guide: "10 = grows easily, 1 = stuck at this size", weight: 0.5 },
];

export const SCORING_METHOD =
  "Each member rated every option from 1 to 10 on each criterion without seeing the other ballots. An option's score is the weighted average of those ratings. These are judgements made by AI models, not measurements.";

export interface CriterionScore {
  criterionId: string;
  mean: number | null;
  /** How many members rated it. */
  raters: number;
}

export interface OptionScore {
  optionId: string;
  title: string;
  total: number | null;
  /** Standard deviation of members' own totals. High means they disagree about this option. */
  spread: number;
  criteria: CriterionScore[];
  byAgent: { agentId: string; total: number }[];
}

export interface Scoreboard {
  options: OptionScore[];
  leaderId: string | null;
  /** Lead over second place, in points. */
  margin: number;
  method: string;
  /** Ratings dropped because they named an option or criterion that does not exist. */
  ignoredRatings: number;
}

const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

export function scoreOptions(
  options: AlternativesOutput["options"],
  ballots: { agentId: string; ballot: Pick<BallotOutput, "ratings"> }[],
  criteria: Criterion[],
): Scoreboard {
  const optionIds = new Set<string>(options.map((o) => o.id));
  const weights = new Map(criteria.map((c) => [c.id, c.weight]));
  let ignoredRatings = 0;

  // agent -> option -> criterion -> score. A repeated rating keeps the last value.
  const table = new Map<string, Map<string, Map<string, number>>>();
  for (const { agentId, ballot } of ballots) {
    const perOption = new Map<string, Map<string, number>>();
    for (const rating of ballot.ratings) {
      if (!optionIds.has(rating.option_id) || !weights.has(rating.criterion_id)) {
        ignoredRatings++;
        continue;
      }
      const row = perOption.get(rating.option_id) ?? new Map<string, number>();
      row.set(rating.criterion_id, Math.min(10, Math.max(1, rating.score)));
      perOption.set(rating.option_id, row);
    }
    table.set(agentId, perOption);
  }

  const weighted = (row: Iterable<[string, number]>): number | null => {
    let sum = 0;
    let total = 0;
    for (const [criterionId, score] of row) {
      const weight = weights.get(criterionId) ?? 0;
      sum += score * weight;
      total += weight;
    }
    return total > 0 ? sum / total : null;
  };

  const scored: OptionScore[] = options.map((option) => {
    const criteriaScores = criteria.map((criterion) => {
      const values = [...table.values()]
        .map((perOption) => perOption.get(option.id)?.get(criterion.id))
        .filter((v): v is number => v !== undefined);
      return { criterionId: criterion.id, mean: values.length ? round(mean(values), 2) : null, raters: values.length };
    });
    const total = weighted(criteriaScores.filter((c) => c.mean !== null).map((c) => [c.criterionId, c.mean!]));
    const byAgent = [...table.entries()].flatMap(([agentId, perOption]) => {
      const row = perOption.get(option.id);
      const own = row ? weighted(row) : null;
      return own === null ? [] : [{ agentId, total: round(own) }];
    });
    const totals = byAgent.map((a) => a.total);
    const spread = totals.length > 1 ? Math.sqrt(mean(totals.map((t) => (t - mean(totals)) ** 2))) : 0;
    return {
      optionId: option.id,
      title: option.title,
      total: total === null ? null : round(total),
      spread: round(spread),
      criteria: criteriaScores,
      byAgent,
    };
  });

  const ranked = scored.filter((o) => o.total !== null).sort((a, b) => b.total! - a.total!);
  return {
    options: scored,
    leaderId: ranked[0]?.optionId ?? null,
    margin: ranked.length > 1 ? round(ranked[0].total! - ranked[1].total!) : 0,
    method: SCORING_METHOD,
    ignoredRatings,
  };
}
