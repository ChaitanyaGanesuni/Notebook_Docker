import { expect, test } from "vitest";
import type { EventOf } from "@/database/records";
import { DebateState } from "@/orchestration/debate";
import { DEMO_DELIVERABLES } from "@/providers/demo-script";
import { finishedDemo } from "../helpers/demo";
import { memoryRepo } from "../helpers/repo";

test("the sample meeting runs through every stage and its documents can be written", async () => {
  const repo = await memoryRepo();
  const session = await finishedDemo(repo);
  expect(session.error).toBeNull();
  expect(session.status).toBe("completed");
  expect(session.council.map((m) => m.agentId)).toEqual(["market_researcher", "financial_analyst", "strategist", "execution_specialist", "devils_advocate"]);
  expect(session.verdict?.outcome).toBe("PROCEED_WITH_CONDITIONS");

  const events = await repo.events(session.id);
  expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
  expect(events.filter((e) => e.type === "notice" || e.type === "agent_failed")).toEqual([]);
  const count = (type: string) => events.filter((e) => e.type === type).length;
  expect(count("analysis")).toBe(5);
  expect(count("debate_turn")).toBe(7);
  expect(count("ballot")).toBe(5);

  // Every scripted objection must reach its target and be answered there.
  const state = new DebateState(events.filter((e): e is EventOf<"debate_turn"> => e.type === "debate_turn"));
  expect(state.objections).toHaveLength(5);
  expect(state.open).toEqual([]);

  expect(await repo.tasks(session.id)).toHaveLength(12);
  const deliverables = await repo.deliverables(session.id);
  expect(new Set(deliverables.map((d) => d.type))).toEqual(new Set(DEMO_DELIVERABLES));
});
