import type { BallotOutput, Brief, DebateOutput, VerdictOutput } from "@/orchestration/schemas";
import type { Vote } from "@/lib/types";
import { castVote, type CastVote } from "@/voting";

/** Small valid objects that tests adjust. */

export const makeBrief = (patch: Partial<Brief> = {}): Brief => ({
  statement: "We begin.", title: "A decision", restated_problem: "Decide.", success_definition: "A decision.", category: "general", complexity: "moderate", stakes: "medium",
  stakes_reason: "Some money.", sensitive_domains: [], required_expertise: [{ domain: "strategy", importance: 3, why: "It matters." }], missing_information: [], research_queries: [], ...patch,
});

export const makeBallot = (vote: Vote, patch: Partial<BallotOutput> = {}): BallotOutput => ({
  statement: "I vote.", ratings: [{ option_id: "A", criterion_id: "cost", score: 7 }], preferred_option_id: "A", vote, reason: `Because ${vote}.`, conditions: [], confidence: 0.7,
  missing_expertise: [], conflict_of_interest: null, ...patch,
});

export const makeVote = (agentId: string, vote: Vote, confidence = 0.7): CastVote => castVote(agentId, makeBallot(vote, { confidence }), ["A", "B"], null);

export const makeVerdict = (patch: Partial<VerdictOutput> = {}): VerdictOutput => ({
  statement: "Go.", outcome: "PROCEED", headline: "Do it.", recommended_option_id: "A", executive_summary: "Summary.", reasoning: [{ point: "Cheap.", agent_ids: [] }], supporting_evidence: [],
  conflicting_evidence: [], dissent: [], key_risks: [], required_resources: [], roadmap: [], success_metrics: [], stop_conditions: [], next_actions: [], information_needed: [], human_verification: [],
  confidence: 0.7, majority_note: null, ...patch,
});

export const makeTurn = (patch: Partial<DebateOutput> = {}): DebateOutput => ({
  statement: "I disagree.", responses: [], objections: [], evidence: [], position: { recommendation: "APPROVE", changed: false, reason: "Same." }, confidence: 0.6, ...patch,
});
