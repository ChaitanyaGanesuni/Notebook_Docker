import { z } from "zod";
import { CATEGORIES, DOMAINS, OUTCOMES, VOTES } from "@/lib/types";

/**
 * Wire schemas for every model response. Each one is sent to the provider as a
 * JSON Schema (where supported) and enforced again at runtime with Zod.
 *
 * `statement` is always the first property: it is what the agent says aloud,
 * and the live room streams it out of the partial JSON as it arrives.
 */

const text = (max: number) => z.string().trim().min(1).max(max);
const lines = (max = 12) => z.array(text(1200)).max(max);
const confidence = z
  .number()
  .min(0)
  .max(1)
  .describe("0 to 1. How likely this position is right given the evidence at hand.");

export const evidenceSchema = z.object({
  claim: text(1200),
  type: z
    .enum(["verified_fact", "interpretation", "estimate", "unverified_assumption"])
    .describe("verified_fact is only allowed when source_ids cites a listed source."),
  source_ids: z.array(z.string()).max(8).describe("Source refs such as S1. Empty if none."),
});

export const riskSchema = z.object({
  risk: text(600),
  likelihood: z.enum(["low", "medium", "high"]),
  impact: z.enum(["low", "medium", "high"]),
  mitigation: text(600),
});

const voteEnum = z.enum(VOTES);

export const briefSchema = z.object({
  statement: text(1500).describe("What you say to open the meeting, 40 to 80 words."),
  title: text(120).describe("Short name for this decision, at most 8 words."),
  restated_problem: text(2000),
  success_definition: text(800),
  category: z.enum(CATEGORIES),
  complexity: z.enum(["low", "moderate", "high"]),
  stakes: z.enum(["low", "medium", "high"]),
  stakes_reason: text(600),
  sensitive_domains: z
    .array(z.enum(["legal", "medical", "financial", "safety", "employment", "security"]))
    .max(6),
  required_expertise: z
    .array(
      z.object({
        domain: z.enum(DOMAINS),
        importance: z.number().int().min(1).max(5),
        why: text(400),
      }),
    )
    .min(1)
    .max(12),
  missing_information: z
    .array(
      z.object({
        item: text(300),
        essential: z
          .boolean()
          .describe("True only if no useful answer is possible without it."),
        question: text(300),
      }),
    )
    .max(6),
  research_queries: z.array(text(200)).max(6).describe("Web search queries, most useful first."),
});
export type Brief = z.infer<typeof briefSchema>;

export const analysisSchema = z.object({
  statement: text(2400).describe("Your opening position as spoken aloud, 60 to 120 words."),
  recommendation: voteEnum,
  proposal: z.object({
    title: text(160),
    summary: text(1200),
  }),
  reasoning: lines().min(1),
  evidence: z.array(evidenceSchema).max(12),
  assumptions: lines(),
  risks: z.array(riskSchema).max(8),
  conflicting_evidence: lines(6),
  limitations: lines(6),
  confidence,
  objections: lines(6).describe("Problems with the user's framing or the obvious answer."),
  next_actions: lines(8),
  information_gaps: z
    .array(text(200))
    .max(4)
    .describe("Search queries that would most change your mind."),
});
export type AnalysisOutput = z.infer<typeof analysisSchema>;

export const faultLinesSchema = z.object({
  statement: text(1800).describe("What you say to frame the debate, 40 to 90 words."),
  leading_proposal: z.object({
    title: text(160),
    summary: text(1200),
    backed_by: z.array(z.string()).max(10).describe("agent_id values"),
  }),
  fault_lines: z
    .array(
      z.object({
        question: text(400),
        sides: z
          .array(z.object({ position: text(500), agent_ids: z.array(z.string()).max(10) }))
          .min(1)
          .max(4),
      }),
    )
    .max(5),
  agreements: lines(6),
});
export type FaultLinesOutput = z.infer<typeof faultLinesSchema>;

export const debateSchema = z.object({
  statement: text(2400).describe("What you say aloud this turn, 40 to 110 words."),
  responses: z
    .array(
      z.object({
        objection_id: z.string(),
        stance: z.enum(["rebut", "partially_concede", "concede"]),
        response: text(1200),
      }),
    )
    .max(12),
  objections: z
    .array(
      z.object({
        target_agent_id: z.string(),
        challenged_claim: text(600),
        objection: text(1200),
        severity: z.enum(["minor", "material", "critical"]),
      }),
    )
    .max(3),
  evidence: z.array(evidenceSchema).max(8),
  position: z.object({
    recommendation: voteEnum,
    changed: z.boolean(),
    reason: text(800),
  }),
  confidence,
});
export type DebateOutput = z.infer<typeof debateSchema>;

export const alternativesSchema = z.object({
  statement: text(1800).describe("What you say to put the options to the vote, 40 to 90 words."),
  options: z
    .array(
      z.object({
        id: z.enum(["A", "B", "C", "D"]),
        title: text(160),
        summary: text(1000),
        key_tradeoff: text(600),
        estimated_cost: text(200),
      }),
    )
    .min(2)
    .max(4),
  motion: z.object({
    option_id: z.enum(["A", "B", "C", "D"]),
    text: text(800).describe("The exact motion members vote on."),
  }),
});
export type AlternativesOutput = z.infer<typeof alternativesSchema>;

export const ballotSchema = z.object({
  statement: text(1200).describe("How you explain your vote aloud, 20 to 60 words."),
  ratings: z
    .array(
      z.object({
        option_id: z.string(),
        criterion_id: z.string(),
        score: z.number().min(1).max(10),
      }),
    )
    .min(1)
    .max(60),
  preferred_option_id: z.string(),
  vote: voteEnum,
  reason: text(1200),
  conditions: lines(6),
  confidence,
  missing_expertise: lines(4),
  conflict_of_interest: z.union([z.string(), z.null()]),
});
export type BallotOutput = z.infer<typeof ballotSchema>;

export const verdictSchema = z.object({
  statement: text(2400).describe("The verdict as spoken aloud, 60 to 120 words."),
  outcome: z.enum(OUTCOMES),
  headline: text(500).describe("The decision in one or two plain sentences with real numbers."),
  recommended_option_id: z.union([z.string(), z.null()]),
  executive_summary: text(2500),
  reasoning: z
    .array(z.object({ point: text(800), agent_ids: z.array(z.string()).max(10) }))
    .min(1)
    .max(8),
  supporting_evidence: z.array(evidenceSchema).max(10),
  conflicting_evidence: lines(6),
  dissent: z
    .array(z.object({ agent_id: z.string(), opinion: text(800), why_it_matters: text(600) }))
    .max(8),
  key_risks: z.array(riskSchema).max(8),
  required_resources: z.array(z.object({ resource: text(200), detail: text(500) })).max(10),
  roadmap: z
    .array(
      z.object({
        phase: text(160),
        timeframe: text(120),
        goal: text(500),
        actions: lines(8),
      }),
    )
    .max(6),
  success_metrics: z
    .array(z.object({ metric: text(200), target: text(200), by_when: text(120) }))
    .max(8),
  stop_conditions: lines(6).describe("Observable signals that mean stop or change course."),
  next_actions: z.array(z.object({ action: text(500), when: text(120) })).max(8),
  information_needed: lines(8),
  human_verification: lines(8).describe("What a qualified person must check before acting."),
  confidence,
  majority_note: z
    .union([z.string(), z.null()])
    .describe("If you depart from the majority vote, say why. Otherwise null."),
});
export type VerdictOutput = z.infer<typeof verdictSchema>;

/** What is stored for a finished independent analysis. Matches the documented agent contract. */
export interface AgentResponse extends AnalysisOutput {
  agent_id: string;
  stage: "independent_analysis";
}

export type JsonSchema = Record<string, unknown>;

export function toJsonSchema(schema: z.ZodType): JsonSchema {
  const json = z.toJSONSchema(schema, { io: "output" }) as JsonSchema;
  delete json.$schema;
  return json;
}
