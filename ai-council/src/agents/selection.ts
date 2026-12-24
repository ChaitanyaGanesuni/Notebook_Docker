import type { Brief } from "@/orchestration/schemas";
import type { Category, CouncilMember, Domain } from "@/lib/types";
import { DEVILS_ADVOCATE_ID, type AgentDefinition } from "./types";

export const MIN_COUNCIL = 3;
export const MAX_COUNCIL = 7;

/** What each kind of problem usually needs, used to steady the model's own reading of it. */
const CATEGORY_PRIORS: Record<Category, Partial<Record<Domain, number>>> = {
  entrepreneurship: { market: 4, finance: 4, execution: 3, customer: 2 },
  business_strategy: { strategy: 5, finance: 3, risk: 2 },
  software_engineering: { technology: 5, execution: 3, risk: 2 },
  ai_technology: { technology: 5, risk: 3, innovation: 2 },
  career: { people: 4, strategy: 3, execution: 3, customer: 2 },
  marketing: { marketing: 5, customer: 4, market: 3 },
  product_management: { customer: 5, technology: 2, execution: 3, market: 2 },
  finance: { finance: 5, risk: 4, strategy: 2 },
  sales: { customer: 4, marketing: 3, market: 3, finance: 2 },
  incident: { technology: 5, risk: 4, execution: 4, customer: 1 },
  research: { market: 4, strategy: 3, critique: 3 },
  general: { strategy: 3, risk: 3, execution: 2 },
};

const DOMAIN_NAMES: Record<Domain, string> = {
  strategy: "strategy",
  finance: "money",
  technology: "technology",
  market: "market demand",
  marketing: "marketing",
  risk: "risk",
  legal: "legal exposure",
  customer: "the customer's side",
  execution: "getting it done",
  innovation: "alternatives",
  people: "people and careers",
  critique: "independent challenge",
};

export interface SelectionInput {
  brief: Pick<Brief, "category" | "complexity" | "stakes" | "required_expertise">;
  candidates: AgentDefinition[];
  /** Fixed size chosen by the user. Otherwise complexity decides. */
  size?: number;
}

export interface SelectionResult {
  members: CouncilMember[];
  /** Every candidate with its score, highest first, so the choice can be inspected. */
  ranking: { agentId: string; score: number }[];
}

export function councilSize(brief: SelectionInput["brief"], candidateCount: number, requested?: number): number {
  const byComplexity = { low: 3, moderate: 5, high: 6 }[brief.complexity];
  const target = requested ?? byComplexity + (brief.stakes === "high" ? 1 : 0);
  return Math.min(Math.max(target, MIN_COUNCIL), MAX_COUNCIL, candidateCount);
}

/**
 * Picks the council. Deterministic given the brief: the Chairman's model reads
 * the problem, but plain arithmetic decides who sits, and each reason names
 * the factor that earned the seat.
 */
export function selectCouncil({ brief, candidates, size }: SelectionInput): SelectionResult {
  const need = new Map<Domain, { weight: number; why: string | null; rated: number | null }>();
  for (const [domain, weight] of Object.entries(CATEGORY_PRIORS[brief.category]) as [Domain, number][]) {
    need.set(domain, { weight, why: null, rated: null });
  }
  for (const item of brief.required_expertise) {
    const prior = need.get(item.domain)?.weight ?? 0;
    // The brief is specific to this problem, so it counts double the category prior.
    need.set(item.domain, { weight: prior + item.importance * 2, why: item.why, rated: item.importance });
  }

  const ranking = candidates
    .map((candidate) => {
      const factors = [...need].map(([domain, demand]) => ({ domain, value: demand.weight * (candidate.affinity[domain] ?? 0) })).filter((f) => f.value > 0);
      factors.sort((a, b) => b.value - a.value);
      return { agentId: candidate.id, score: factors.reduce((sum, f) => sum + f.value, 0), factors };
    })
    .sort((a, b) => b.score - a.score || a.agentId.localeCompare(b.agentId));

  const seated = ranking.filter(({ agentId }) => holdsSeat(agentId, brief.category, candidates));
  const count = councilSize(brief, seated.length, size);
  const picked = seated.slice(0, count);

  // Consensus needs an opponent once the room is big enough or the stakes are high.
  const devil = ranking.find((r) => r.agentId === DEVILS_ADVOCATE_ID);
  if (devil && (count >= 4 || brief.stakes === "high") && !picked.includes(devil)) {
    picked[picked.length - 1] = devil;
  }

  // When two members share their strongest factor, the second is explained by another strong one.
  const explained = new Set<Domain>();
  const members = picked.map(({ agentId, factors }): CouncilMember => {
    if (agentId === DEVILS_ADVOCATE_ID) return { agentId, reason: "Assigned to challenge whichever proposal takes the lead.", addedBy: "engine" };
    const factor = factors.find((f) => !explained.has(f.domain) && f.value >= factors[0].value * 0.4) ?? factors[0];
    if (!factor) return { agentId, reason: "Adds a different point of view to the table.", addedBy: "engine" };
    explained.add(factor.domain);
    const { rated, why } = need.get(factor.domain)!;
    const name = capitalise(DOMAIN_NAMES[factor.domain]);
    return { agentId, reason: rated !== null ? `${name} matters here (${rated} of 5). ${why}` : `${name} usually decides problems like this one.`, addedBy: "engine" };
  });
  return { members, ranking: ranking.map(({ agentId, score }) => ({ agentId, score })) };
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Two experts who cover the same ground would mostly agree with each other, so
 * the engine seats one of them: whoever is known for this kind of problem,
 * otherwise the usual holder. The user can still seat both.
 */
function holdsSeat(agentId: string, category: Category, candidates: AgentDefinition[]): boolean {
  const sharing = candidates.filter((c) => c.seat === candidates.find((x) => x.id === agentId)!.seat);
  const holder = sharing.find((c) => c.standsInFor?.includes(category)) ?? sharing.find((c) => c.id === c.seat) ?? sharing[0];
  return holder.id === agentId;
}

/** Problems with a hand-edited council, or null when it can sit. */
export function councilProblem(ids: string[], known: Set<string>): string | null {
  if (new Set(ids).size !== ids.length) return "The same expert is listed twice.";
  const unknown = ids.find((id) => !known.has(id));
  if (unknown) return `There is no expert called "${unknown}".`;
  if (ids.length < MIN_COUNCIL) return `A council needs at least ${MIN_COUNCIL} experts.`;
  if (ids.length > MAX_COUNCIL) return `A council can have at most ${MAX_COUNCIL} experts.`;
  return null;
}
