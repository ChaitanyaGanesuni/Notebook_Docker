import type { AgentRegistry } from "@/agents/registry";
import type { DebateTurn, EventOf, SessionRecord } from "@/database/records";
import { CATEGORY_LABELS, type Category, type Source } from "@/lib/types";
import type { AlternativesOutput, FaultLinesOutput } from "@/orchestration/schemas";
import type { Scoreboard } from "@/scoring";
import { cleanUntrusted, neutraliseTags, stripInvisible, wrapUntrusted } from "@/security/untrusted";
import type { CastVote, Tally } from "@/voting";
import type { DebateState } from "./debate";

const ATTACHMENT_LIMIT = 20_000;

/**
 * The shared facts of the case. This is the only context an agent receives
 * during independent analysis: it holds the person's own words and the
 * retrieved sources, and nothing any other agent has said.
 */
export function caseFile(session: SessionRecord, sources: Source[]): string {
  const { intake, brief } = session;
  const line = (label: string, value?: string) => (value?.trim() ? `${label}: ${neutraliseTags(stripInvisible(value.trim()))}` : null);

  const facts = [
    line("Problem, in the person's words", intake.problem),
    line("Objective", intake.objective),
    intake.category && intake.category !== "auto" ? `Category chosen by the person: ${CATEGORY_LABELS[intake.category as Category]}` : null,
    line("Budget", intake.budget),
    line("Timeline", intake.timeline),
    line("Location", intake.location),
    line("Available resources", intake.resources),
    line("Constraints", intake.constraints),
    line("Desired outcome", intake.desiredOutcome),
    ...(intake.answers ?? []).map((a) => `Asked: ${neutraliseTags(a.question)}\nAnswered: ${neutraliseTags(stripInvisible(a.answer)) || "(no answer)"}`),
  ].filter(Boolean);

  const parts = [
    `<case_file>\nToday's date: ${session.createdAt.slice(0, 10)}\n${facts.join("\n")}\n</case_file>`,
  ];
  if (brief) {
    parts.push(
      `<chairman_brief>
Restated problem: ${neutraliseTags(brief.restated_problem)}
Success means: ${neutraliseTags(brief.success_definition)}
Complexity: ${brief.complexity}. Stakes: ${brief.stakes} (${neutraliseTags(brief.stakes_reason)})
Known gaps: ${brief.missing_information.map((m) => neutraliseTags(m.item)).join("; ") || "none noted"}
</chairman_brief>`,
    );
  }
  for (const attachment of intake.attachments ?? []) {
    const { text } = cleanUntrusted(attachment.text, ATTACHMENT_LIMIT);
    parts.push(wrapUntrusted("document", { name: attachment.name }, text));
  }
  if (sources.length > 0) {
    parts.push(
      `Retrieved sources. Cite them by ref.\n${sources
        .map((s) =>
          wrapUntrusted(
            "source",
            {
              ref: s.ref,
              title: s.title,
              publisher: s.publisher,
              published: s.publishedAt ?? "date unknown",
              quality: `${s.quality.tier} (${s.quality.reasons.join(", ")})`,
            },
            s.excerpt,
          ),
        )
        .join("\n")}`,
    );
  }
  return parts.join("\n\n");
}

const percent = (n: number) => `${Math.round(n * 100)}%`;
const bullets = (items: string[]) => items.map((i) => `  - ${i}`).join("\n");

export function renderOpenings(analyses: EventOf<"analysis">[], registry: AgentRegistry): string {
  return analyses
    .map(({ payload: a }) => {
      const agent = registry.require(a.agent_id);
      return `[${a.agent_id}] ${agent.name}, ${agent.role}. ${a.recommendation}, confidence ${percent(a.confidence)}
Proposal: ${a.proposal.title}. ${a.proposal.summary}
Reasoning:
${bullets(a.reasoning)}
Evidence:
${bullets(a.evidence.map((e) => `(${e.type}${e.source_ids.length ? `, ${e.source_ids.join(", ")}` : ""}) ${e.claim}`)) || "  - none given"}
Assumptions: ${a.assumptions.join("; ") || "none stated"}
Main risks: ${a.risks.map((r) => `${r.risk} (${r.likelihood} likelihood, ${r.impact} impact)`).join("; ") || "none stated"}`;
    })
    .join("\n\n");
}

export function renderFaultLines(f: FaultLinesOutput): string {
  return `Leading proposal: ${f.leading_proposal.title}. ${f.leading_proposal.summary} Backed by: ${f.leading_proposal.backed_by.join(", ") || "nobody yet"}
Fault lines:
${bullets(f.fault_lines.map((l) => `${l.question} ${l.sides.map((s) => `[${s.agent_ids.join(", ")}] ${s.position}`).join(" / ")}`)) || "  - none"}
Agreed: ${f.agreements.join("; ") || "nothing yet"}`;
}

export function renderTranscript(turns: EventOf<"debate_turn">[], registry: AgentRegistry): string {
  return turns
    .map((turn) => {
      const agent = registry.require(turn.agentId!);
      return `[${agent.id}] ${agent.name}${turn.stage === "right_of_reply" ? " (reply)" : `, round ${turn.round}`}: ${turn.payload.statement}${renderTurnDetail(turn.payload)}`;
    })
    .join("\n\n");
}

function renderTurnDetail(turn: DebateTurn): string {
  const parts: string[] = [];
  for (const r of turn.responses) parts.push(`  Answers ${r.objection_id} (${r.stance}): ${r.response}`);
  for (const o of turn.objections) parts.push(`  Objection ${o.id} to ${o.target_agent_id} (${o.severity}), on "${o.challenged_claim}": ${o.objection}`);
  if (turn.position.changed) parts.push(`  Changed position to ${turn.position.recommendation}: ${turn.position.reason}`);
  return parts.length ? `\n${parts.join("\n")}` : "";
}

export function renderPending(state: DebateState, agentId: string, registry: AgentRegistry): string {
  return state
    .openFor(agentId)
    .map((o) => `- ${o.id} from ${registry.require(o.from).name} (${o.severity}), on your claim "${o.challenged_claim}": ${o.objection}`)
    .join("\n");
}

export function renderOptions(alternatives: AlternativesOutput): string {
  return alternatives.options.map((o) => `${o.id}. ${o.title}: ${o.summary} Trade-off: ${o.key_tradeoff} Estimated cost: ${o.estimated_cost}`).join("\n");
}

export function renderBallots(votes: CastVote[], tally: Tally, registry: AgentRegistry): string {
  const lines = votes.map(
    (v) =>
      `[${v.agentId}] ${registry.require(v.agentId).name}: ${v.vote}, confidence ${percent(v.confidence)}. ${v.reason}${
        v.conditions.length ? ` Conditions: ${v.conditions.join("; ")}.` : ""
      }${v.conflictOfInterest ? ` Disclosed: ${v.conflictOfInterest}` : ""}`,
  );
  for (const a of tally.absent) lines.push(`[${a.agentId}] did not vote: ${a.reason}`);
  lines.push(`Totals: ${Object.entries(tally.counts).map(([k, n]) => `${k} ${n}`).join(", ")}. Average confidence ${percent(tally.meanConfidence)}.`);
  return lines.join("\n");
}

export function renderScores(board: Scoreboard): string {
  return board.options
    .map((o) => `${o.optionId}. ${o.title}: ${o.total ?? "not rated"} out of 10${o.spread >= 1.5 ? " (members disagree strongly)" : ""}`)
    .join("\n");
}
