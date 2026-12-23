import type { BallotOutput, VerdictOutput } from "@/orchestration/schemas";
import { OUTCOME_LABELS, VOTES, VOTE_LABELS, type Outcome, type Vote } from "@/lib/types";

export interface CastVote {
  agentId: string;
  vote: Vote;
  reason: string;
  conditions: string[];
  confidence: number;
  preferredOptionId: string | null;
  missingExpertise: string[];
  /** Declared by the agent or attached to its role. */
  conflictOfInterest: string | null;
}

export interface Tally {
  votes: CastVote[];
  absent: { agentId: string; reason: string }[];
  counts: Record<Vote, number>;
  /** The most common vote, or null when two or more tie for first. */
  plurality: Vote | null;
  /** More than half of votes cast share the same vote. */
  hasMajority: boolean;
  unanimous: boolean;
  meanConfidence: number;
  minority: CastVote[];
  missingExpertise: string[];
}

export function castVote(agentId: string, ballot: BallotOutput, optionIds: string[], roleDisclosure: string | null): CastVote {
  const declared = ballot.conflict_of_interest?.trim();
  const none = !declared || /^(none|no|null|n\/a|not applicable)\b/i.test(declared);
  return {
    agentId,
    vote: ballot.vote,
    reason: ballot.reason,
    conditions: ballot.conditions,
    confidence: ballot.confidence,
    preferredOptionId: optionIds.includes(ballot.preferred_option_id) ? ballot.preferred_option_id : null,
    missingExpertise: ballot.missing_expertise,
    conflictOfInterest: [roleDisclosure, none ? null : declared].filter(Boolean).join(" ") || null,
  };
}

/** Approvals with and without conditions are the same side when judging who dissented. */
const side = (vote: Vote) => (vote === "APPROVE_WITH_CONDITIONS" ? "APPROVE" : vote);

export function tallyVotes(votes: CastVote[], absent: Tally["absent"] = []): Tally {
  const counts = Object.fromEntries(VOTES.map((v) => [v, 0])) as Record<Vote, number>;
  for (const { vote } of votes) counts[vote]++;

  const top = Math.max(...Object.values(counts));
  const leaders = VOTES.filter((v) => counts[v] === top && top > 0);
  const plurality = leaders.length === 1 ? leaders[0] : null;

  const sides = new Map<string, number>();
  for (const { vote } of votes) sides.set(side(vote), (sides.get(side(vote)) ?? 0) + 1);
  const topSide = [...sides.entries()].sort((a, b) => b[1] - a[1]);
  const tiedSides = topSide.length > 1 && topSide[0][1] === topSide[1][1];
  const winningSide = topSide.length && !tiedSides ? topSide[0][0] : null;

  return {
    votes,
    absent,
    counts,
    plurality,
    hasMajority: top > votes.length / 2,
    unanimous: votes.length > 0 && top === votes.length,
    meanConfidence: votes.length ? Math.round((votes.reduce((s, v) => s + v.confidence, 0) / votes.length) * 100) / 100 : 0,
    // With no winning side everyone's reasoning matters, so nobody is reduced to a "minority".
    minority: winningSide ? votes.filter((v) => side(v.vote) !== winningSide) : [],
    missingExpertise: [...new Set(votes.flatMap((v) => v.missingExpertise))],
  };
}

export interface EvidenceCheck {
  sufficient: boolean;
  reasons: string[];
}

export const MIN_MEAN_CONFIDENCE = 0.35;

/** Whether the ballots can support any decision at all. */
export function checkEvidence(tally: Tally): EvidenceCheck {
  const reasons: string[] = [];
  const cast = tally.votes.length;
  if (cast < 2) reasons.push("Fewer than two members voted.");
  if (cast > 0 && tally.counts.NEED_MORE_INFORMATION * 2 >= cast) {
    reasons.push(`${tally.counts.NEED_MORE_INFORMATION} of ${cast} members said they need more information to decide.`);
  }
  if (cast > 0 && tally.meanConfidence < MIN_MEAN_CONFIDENCE) {
    reasons.push(`Members' average confidence was ${Math.round(tally.meanConfidence * 100)}%, below the ${MIN_MEAN_CONFIDENCE * 100}% needed to decide.`);
  }
  return { sufficient: reasons.length === 0, reasons };
}

const VOTE_TO_OUTCOME: Record<Vote, Outcome> = {
  APPROVE: "PROCEED",
  APPROVE_WITH_CONDITIONS: "PROCEED_WITH_CONDITIONS",
  REJECT: "DO_NOT_PROCEED",
  NEED_MORE_INFORMATION: "NEED_MORE_INFORMATION",
};

export interface FinalVerdict extends VerdictOutput {
  /** What the Chairman's model proposed before the checks below ran. */
  proposed_outcome: Outcome;
  /** Set when a rule, not the model, decided the outcome. */
  guard_note: string | null;
  departs_from_majority: boolean;
}

/**
 * Applies the rules a model must not be able to talk its way around:
 * weak evidence always ends in NEED_MORE_INFORMATION, dissent is always
 * reported, and a departure from the majority is always disclosed.
 */
export function finaliseVerdict(
  verdict: VerdictOutput,
  tally: Tally,
  context: { optionIds: string[]; highStakes: boolean },
): FinalVerdict {
  const evidence = checkEvidence(tally);
  const outcome: Outcome = evidence.sufficient ? verdict.outcome : "NEED_MORE_INFORMATION";
  const overridden = outcome !== verdict.outcome;

  const reported = new Set(verdict.dissent.map((d) => d.agent_id));
  const known = new Set(tally.votes.map((v) => v.agentId));
  const dissent = [
    ...verdict.dissent.filter((d) => known.has(d.agent_id)),
    ...tally.minority
      .filter((v) => !reported.has(v.agentId))
      .map((v) => ({
        agent_id: v.agentId,
        opinion: v.reason,
        why_it_matters: `Voted "${VOTE_LABELS[v.vote]}" against the majority. Added from the ballot because the summary left it out.`,
      })),
  ];

  const sameSide = (a: Outcome, b: Outcome) => a === b || (a.startsWith("PROCEED") && b.startsWith("PROCEED"));
  const majorityOutcome = tally.hasMajority && tally.plurality ? VOTE_TO_OUTCOME[tally.plurality] : null;
  const departs = majorityOutcome !== null && !sameSide(majorityOutcome, outcome);

  const human = [...verdict.human_verification];
  if (context.highStakes && human.length === 0) {
    human.push("This decision is high stakes. Have a qualified person check the key facts and figures before you act.");
  }

  return {
    ...verdict,
    outcome,
    proposed_outcome: verdict.outcome,
    guard_note: overridden
      ? `The Chairman proposed "${OUTCOME_LABELS[verdict.outcome]}", but the evidence rule changed it. ${evidence.reasons.join(" ")}`
      : null,
    recommended_option_id:
      verdict.recommended_option_id && context.optionIds.includes(verdict.recommended_option_id)
        ? verdict.recommended_option_id
        : null,
    dissent,
    departs_from_majority: departs,
    majority_note: departs
      ? (verdict.majority_note ??
        `Most members voted "${VOTE_LABELS[tally.plurality!]}". The verdict differs${overridden ? " because of the evidence rule" : ", and the Chairman gave no separate reason"}.`)
      : null,
    human_verification: human,
  };
}
