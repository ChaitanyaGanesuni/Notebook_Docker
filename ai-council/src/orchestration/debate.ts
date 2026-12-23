import { DEVILS_ADVOCATE_ID } from "@/agents/types";
import type { DebateTurn, EventOf, Objection } from "@/database/records";
import type { DebateOutput, FaultLinesOutput } from "./schemas";

export interface TrackedObjection extends Objection {
  from: string;
  round: number;
  answer: { stance: "rebut" | "partially_concede" | "concede"; response: string } | null;
}

/** Objections and answers, rebuilt from the recorded turns so a resumed meeting continues exactly. */
export class DebateState {
  readonly objections: TrackedObjection[] = [];

  constructor(turns: EventOf<"debate_turn">[]) {
    for (const turn of turns) this.apply(turn.agentId!, turn.round, turn.payload);
  }

  apply(agentId: string, round: number, turn: DebateTurn): void {
    for (const r of turn.responses) {
      const target = this.objections.find((o) => o.id === r.objection_id && o.target_agent_id === agentId);
      if (target) target.answer = { stance: r.stance, response: r.response };
    }
    for (const o of turn.objections) this.objections.push({ ...o, from: agentId, round, answer: null });
  }

  openFor(agentId: string): TrackedObjection[] {
    return this.objections.filter((o) => o.target_agent_id === agentId && !o.answer);
  }

  get open(): TrackedObjection[] {
    return this.objections.filter((o) => !o.answer);
  }
}

/**
 * Turns a model's raw debate output into a recordable turn: resolves names to
 * ids, drops objections aimed at nobody or at oneself, drops answers to
 * objections that were not addressed to this agent, and numbers new objections.
 */
export function normaliseTurn(
  output: DebateOutput,
  context: { agentId: string; state: DebateState; members: { id: string; name: string; role: string }[]; allowObjections: boolean },
): DebateTurn {
  const { agentId, state, members } = context;
  const resolve = (value: string): string | null => {
    const v = value.trim().toLowerCase();
    return members.find((m) => m.id === v || m.name.toLowerCase() === v || m.role.toLowerCase() === v || m.id === v.replace(/[\s'-]+/g, "_"))?.id ?? null;
  };
  const openIds = new Map(state.openFor(agentId).map((o) => [o.id.toLowerCase(), o.id]));
  const answered = new Set<string>();
  const responses = output.responses.flatMap((r) => {
    const id = openIds.get(r.objection_id.trim().toLowerCase());
    if (!id || answered.has(id)) return [];
    answered.add(id);
    return [{ ...r, objection_id: id }];
  });

  let next = state.objections.length;
  const objections = context.allowObjections
    ? output.objections.flatMap((o) => {
        const target = resolve(o.target_agent_id);
        return target && target !== agentId ? [{ ...o, target_agent_id: target, id: `O${++next}` }] : [];
      })
    : [];
  return { ...output, responses, objections };
}

/**
 * Who speaks when. The Devil's Advocate opens each round so the leading
 * proposal is tested first, then the members who did not back it, then its
 * backers, who by then have the most to answer.
 */
export function speakingOrder(memberIds: string[], faultLines: FaultLinesOutput): string[] {
  const backers = new Set(faultLines.leading_proposal.backed_by);
  const rank = (id: string) => (id === DEVILS_ADVOCATE_ID ? 0 : backers.has(id) ? 2 : 1);
  return [...memberIds].sort((a, b) => rank(a) - rank(b) || memberIds.indexOf(a) - memberIds.indexOf(b));
}

export const MIN_ROUNDS = 2;
export const MAX_ROUNDS = 5;

export interface RoundDecision {
  continues: boolean;
  reason: string;
}

/** Decides after each round whether another is worth holding. Always stops at the configured maximum. */
export function decideNextRound(input: {
  round: number;
  maxRounds: number;
  state: DebateState;
  turns: { round: number; payload: Pick<DebateTurn, "position"> }[];
  budgetTight: boolean;
}): RoundDecision {
  const max = Math.min(Math.max(input.maxRounds, MIN_ROUNDS), MAX_ROUNDS);
  if (input.round < MIN_ROUNDS) return { continues: true, reason: "Every debate has at least two rounds." };
  if (input.round >= max) return { continues: false, reason: `Reached the limit of ${max} rounds.` };
  if (input.budgetTight) return { continues: false, reason: "Stopped early to keep enough budget for the vote and verdict." };

  const serious = input.state.open.filter((o) => o.severity !== "minor");
  const thisRound = input.turns.filter((t) => t.round === input.round);
  const moved = thisRound.some((t) => t.payload.position.changed);
  if (serious.length === 0) return { continues: false, reason: "No serious objection is left unanswered." };
  if (input.round > MIN_ROUNDS && !moved && !serious.some((o) => o.severity === "critical")) {
    return { continues: false, reason: "Nobody changed position and nothing critical is open, so another round would repeat itself." };
  }
  return { continues: true, reason: `${serious.length} serious ${serious.length === 1 ? "objection is" : "objections are"} still open.` };
}
