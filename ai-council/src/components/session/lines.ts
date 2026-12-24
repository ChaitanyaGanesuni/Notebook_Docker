import { CHAIRMAN_ID } from "@/agents/types";
import type { CouncilEvent } from "@/database/records";
import { shortName } from "@/lib/format";
import { VOTE_LABELS, type AgentProfile, type Stage, type Vote } from "@/lib/types";

/** One thing somebody said, ready to be shown or played back. */
export interface Line {
  agentId: string;
  stage: Stage;
  text: string;
  /** What the speaker is doing, for example "pushes back on Jeff". */
  note: string;
  target: string | null;
  vote?: Vote;
}

/** What the Chairman does in each stage. */
export const CHAIR_NOTES: Partial<Record<Stage, string>> = {
  brief: "opens the meeting",
  fault_lines: "names the fault lines",
  alternatives: "puts the options to the vote",
  verdict: "gives the verdict",
};

/** First name in the room, or the full name of an expert the user made. */
export function calledName(agents: Map<string, AgentProfile>, id: string): string {
  const agent = agents.get(id);
  return agent ? (agent.person ? shortName(agent.name) : agent.name) : id;
}

export function toLines(events: CouncilEvent[], name: (id: string) => string): Line[] {
  const askedBy = new Map(events.flatMap((e) => (e.type === "debate_turn" ? e.payload.objections.map((o) => [o.id, e.agentId!] as const) : [])));
  return events.flatMap((e): Line[] => {
    const line = (note: string, text: string, extra: Partial<Line> = {}): Line[] => [{ agentId: e.agentId ?? CHAIRMAN_ID, stage: e.stage, text, note, target: null, ...extra }];
    switch (e.type) {
      case "brief":
      case "fault_lines":
      case "alternatives":
        return line(CHAIR_NOTES[e.type]!, e.payload.statement);
      case "analysis":
        return line("gives an opening position", e.payload.statement);
      case "debate_turn": {
        const target = e.payload.objections[0]?.target_agent_id ?? null;
        const answers = askedBy.get(e.payload.responses[0]?.objection_id ?? "") ?? null;
        if (target) return line(`pushes back on ${name(target)}`, e.payload.statement, { target });
        return line(answers ? `answers ${name(answers)}` : "speaks", e.payload.statement, { target: answers });
      }
      case "ballot":
        return line(`votes: ${VOTE_LABELS[e.payload.cast.vote].toLowerCase()}`, e.payload.ballot.statement, { vote: e.payload.cast.vote });
      case "verdict":
        return line(CHAIR_NOTES.verdict!, e.payload.verdict.statement);
      default:
        return [];
    }
  });
}
