import { describe, expect, test } from "vitest";
import { DebateState, decideNextRound, MAX_ROUNDS, normaliseTurn, speakingOrder } from "@/orchestration/debate";
import type { FaultLinesOutput } from "@/orchestration/schemas";
import { makeTurn } from "../helpers/make";

const members = [
  { id: "strategist", name: "Jeff Bezos", role: "Strategist" },
  { id: "financial_analyst", name: "Warren Buffett", role: "Financial Analyst" },
  { id: "devils_advocate", name: "Charlie Munger", role: "Devil's Advocate" },
];
const objection = (target_agent_id: string, severity: "minor" | "material" | "critical" = "material") => ({ target_agent_id, challenged_claim: "It is cheap.", objection: "It is not.", severity });

function stateWith(...objections: ReturnType<typeof objection>[]): DebateState {
  const state = new DebateState([]);
  state.apply("devils_advocate", 2, normaliseTurn(makeTurn({ objections }), { agentId: "devils_advocate", state, members, allowObjections: true }));
  return state;
}

describe("recording a debate turn", () => {
  test("names and roles are resolved to agents, and objections are numbered", () => {
    const state = stateWith(objection("Warren Buffett"), objection("Financial Analyst"), objection("devil's advocate"), objection("somebody else"));
    expect(state.objections.map((o) => [o.id, o.from, o.target_agent_id])).toEqual([
      ["O1", "devils_advocate", "financial_analyst"],
      ["O2", "devils_advocate", "financial_analyst"],
    ]);
  });

  test("only the member who was challenged can answer, once", () => {
    const state = stateWith(objection("financial_analyst"));
    const answer = { objection_id: " o1 ", stance: "rebut" as const, response: "The figures hold." };
    const intruder = normaliseTurn(makeTurn({ responses: [answer] }), { agentId: "strategist", state, members, allowObjections: true });
    expect(intruder.responses).toEqual([]);
    const turn = normaliseTurn(makeTurn({ responses: [answer, answer] }), { agentId: "financial_analyst", state, members, allowObjections: true });
    expect(turn.responses).toEqual([{ ...answer, objection_id: "O1" }]);
    state.apply("financial_analyst", 2, turn);
    expect(state.open).toEqual([]);
    expect(state.objections[0].answer).toEqual({ stance: "rebut", response: "The figures hold." });
  });

  test("nobody may raise a new objection in the right of reply", () => {
    const state = stateWith();
    const turn = normaliseTurn(makeTurn({ objections: [objection("strategist")] }), { agentId: "financial_analyst", state, members, allowObjections: false });
    expect(turn.objections).toEqual([]);
  });

  test("the Devil's Advocate speaks first and the proposal's backers last", () => {
    const framing = { leading_proposal: { backed_by: ["strategist"] } } as unknown as FaultLinesOutput;
    expect(speakingOrder(members.map((m) => m.id), framing)).toEqual(["devils_advocate", "financial_analyst", "strategist"]);
  });
});

describe("ending the debate", () => {
  const decide = (round: number, state: DebateState, extra: { maxRounds?: number; changed?: boolean; budgetTight?: boolean } = {}) =>
    decideNextRound({ round, state, maxRounds: extra.maxRounds ?? 5, budgetTight: extra.budgetTight ?? false, turns: [{ round, payload: { position: { recommendation: "APPROVE", changed: extra.changed ?? false, reason: "" } } }] }).continues;

  test("there are always at least two rounds", () => expect(decide(1, stateWith())).toBe(true));
  test("it stops when no serious objection is open", () => {
    expect(decide(2, stateWith())).toBe(false);
    expect(decide(2, stateWith(objection("strategist", "minor")))).toBe(false);
  });
  test("it goes on while a serious objection is open", () => expect(decide(2, stateWith(objection("strategist")))).toBe(true));
  test("it stops when another round would repeat itself", () => {
    expect(decide(3, stateWith(objection("strategist")))).toBe(false);
    expect(decide(3, stateWith(objection("strategist")), { changed: true })).toBe(true);
    expect(decide(3, stateWith(objection("strategist", "critical")))).toBe(true);
  });
  test("it stops early when the budget is nearly spent", () => expect(decide(2, stateWith(objection("strategist", "critical")), { budgetTight: true })).toBe(false));

  test("it can never run for ever, whatever is asked for", () => {
    const heated = stateWith(objection("strategist", "critical"));
    for (const maxRounds of [-1, 0, 2, 3, 5, 50, Infinity]) {
      let round = 1;
      while (decide(round, heated, { maxRounds, changed: true })) round++;
      expect(round).toBeGreaterThanOrEqual(2);
      expect(round).toBeLessThanOrEqual(MAX_ROUNDS);
    }
  });
});
