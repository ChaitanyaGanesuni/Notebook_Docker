import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { CouncilEvent, EventOf } from "@/database/records";
import type { Repository } from "@/database/repository";
import { startJob } from "@/execution/service";
import { liveSessions } from "@/orchestration/live";
import { settleStale, startRun, stopRun } from "@/orchestration/runner";
import { hold, openSession, run } from "../helpers/meeting";
import { type ModelServer, startModelServer } from "../helpers/model-server";
import { memoryRepo } from "../helpers/repo";

let server: ModelServer;
let repo: Repository;
beforeAll(async () => {
  server = await startModelServer();
  process.env.COMPATIBLE_BASE_URL = server.url;
  process.env.LLM_MAX_PER_MINUTE = "100000";
});
beforeEach(async () => {
  server.reset();
  repo = await memoryRepo();
});
afterAll(() => server.close());

const PICKLES = "Should I sell homemade pickles online from Vijayawada with ₹50,000 and 10 hours a week?";
const events = async <T extends CouncilEvent["type"]>(id: string, type: T) => (await repo.events(id)).filter((e): e is EventOf<T> => e.type === type);

describe("a whole meeting", () => {
  test("runs from the problem to the verdict on what each agent actually said", async () => {
    const session = await hold(repo, { problem: PICKLES, budget: "₹50,000" });
    expect(session).toMatchObject({ status: "completed", error: null, category: "entrepreneurship" });
    const members = session.council.map((m) => m.agentId);
    expect(members).toHaveLength(5);

    const all = await repo.events(session.id);
    expect(all.map((e) => e.type).filter((t) => t !== "notice").filter((t, i, list) => t !== list[i - 1])).toEqual(["brief", "analysis", "fault_lines", "debate_turn", "round_closed", "debate_turn", "alternatives", "ballot", "verdict"]);

    const analyses = await events(session.id, "analysis");
    expect(analyses.map((e) => e.agentId).sort()).toEqual([...members].sort());
    for (const e of analyses) expect(JSON.stringify(e.payload)).toContain("homemade pickles");

    // The tally is the ballots, counted.
    const ballots = await events(session.id, "ballot");
    expect(Object.fromEntries(ballots.map((b) => [b.agentId, b.payload.cast.vote]))).toEqual({
      market_researcher: "APPROVE", financial_analyst: "APPROVE_WITH_CONDITIONS", strategist: "APPROVE", execution_specialist: "APPROVE", devils_advocate: "REJECT",
    });
    const verdict = (await events(session.id, "verdict"))[0].payload;
    expect(verdict.tally.counts).toEqual({ APPROVE: 3, APPROVE_WITH_CONDITIONS: 1, REJECT: 1, NEED_MORE_INFORMATION: 0 });
    expect(verdict.scoreboard.leaderId).toBe("A");
    expect(session.verdict).toMatchObject({ outcome: "PROCEED_WITH_CONDITIONS", recommended_option_id: "A" });
    // The Chairman's reply left the dissent out. It is reported anyway.
    expect(session.verdict!.dissent.map((d) => d.agent_id)).toEqual(["devils_advocate"]);
    // The agents claimed facts without sources. None survive as facts, and the record says so.
    expect(await events(session.id, "notice")).not.toEqual([]);
    expect(JSON.stringify(all)).not.toContain('"verified_fact"');
    expect((await repo.usage(session.id)).calls).toBe(server.calls.length);
  });

  test("experts work alone first, and ballots are secret", async () => {
    await hold(repo, PICKLES);
    for (const call of server.calls.filter((c) => c.step === "analysis")) {
      for (const other of server.calls.filter((c) => c.step === "analysis" && c.agent !== call.agent)) expect(call.user).not.toContain(`Private view of ${other.agent}`);
      expect(call.system).toContain("You are ");
    }
    expect(new Set(server.calls.filter((c) => c.step === "analysis").map((c) => c.system)).size).toBe(5);
    for (const call of server.calls.filter((c) => c.step === "ballot")) expect(call.user).not.toMatch(/was decided by the size of the first step/);
    expect(server.calls.find((c) => c.step === "verdict")!.user).toMatch(/was decided by the size of the first step/);
  });

  test("objections reach the member they name and are answered", async () => {
    const session = await hold(repo, PICKLES);
    const turns = await events(session.id, "debate_turn");
    const raised = turns.flatMap((t) => t.payload.objections.map((o) => ({ ...o, from: t.agentId })));
    const answered = turns.flatMap((t) => t.payload.responses.map((r) => ({ id: r.objection_id, by: t.agentId })));
    expect(raised.length).toBe(5);
    expect(turns[0].agentId).toBe("devils_advocate");
    for (const o of raised) {
      expect(o.from).not.toBe(o.target_agent_id);
      expect(answered).toContainEqual({ id: o.id, by: o.target_agent_id });
    }
    // What was put to the agent is the other agent's own words.
    const reply = server.calls.find((c) => c.step === "debate_turn" && /- O1 from Charlie Munger/.test(c.user))!;
    expect(reply.user).toContain("devils_advocate says the time spent cannot be recovered.");
  });

  test.each([
    ["Our payment API outage has lasted two hours and orders are failing. What do we do?", "incident", "werner_vogels"],
    ["Which database and architecture should I use for a clinic booking app?", "software_engineering", "technical_architect"],
    ["Should I leave my job for a lower salary at a robotics lab?", "career", "strategist"],
  ])("a different problem gets a different council: %s", async (problem, category, expected) => {
    const session = await hold(repo, problem);
    expect(session).toMatchObject({ status: "completed", category });
    expect(session.council.map((m) => m.agentId)).toContain(expected);
    expect(session.verdict!.headline).toContain(problem.split(" ").slice(0, 5).join(" "));
  });

  test("rounds stop at the chosen limit", async () => {
    const session = await hold(repo, PICKLES, { maxDebateRounds: 4 });
    const closed = await events(session.id, "round_closed");
    expect(closed.map((e) => e.payload.continues)).toEqual([true, true, false]);
    expect(Math.max(...(await events(session.id, "debate_turn")).map((t) => t.round))).toBe(4);
  });

  test("each expert can use a different provider and model", async () => {
    process.env.ANTHROPIC_BASE_URL = server.url;
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-key-000";
    try {
      const session = await hold(repo, PICKLES, { agentModels: { devils_advocate: { provider: "anthropic", model: "claude-sonnet-5-6" } } });
      expect(session.status).toBe("completed");
      for (const call of server.calls) expect([call.protocol, call.model]).toEqual(call.agent === "devils_advocate" ? ["anthropic", "claude-sonnet-5-6"] : ["openai", "test/model"]);
    } finally {
      delete process.env.ANTHROPIC_BASE_URL;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });
});

describe("asking for what is missing", () => {
  test("an essential gap pauses the meeting, and the answer continues it", async () => {
    server.script = (call) => (call.step === "brief" && call.attempt === 1 ? { patch: { missing_information: [{ item: "Budget", essential: true, question: "How much can you spend?" }] } } : undefined);
    const { id } = await openSession(repo, "Should I open a shop this year?");
    expect((await run(repo, id, "prepare")).status).toBe("needs_input");
    await repo.updateSession(id, { intake: { problem: "Should I open a shop this year?", answers: [{ question: "How much can you spend?", answer: "₹2 lakh" }] } });
    expect((await run(repo, id, "prepare")).status).toBe("council_ready");
    expect(server.calls.at(-1)!.user).toContain("Answered: ₹2 lakh");
  });

  test("a template's council is used as given", async () => {
    const preset = ["risk_analyst", "innovation_expert", "customer_advocate"];
    const { id } = await openSession(repo, PICKLES, { presetCouncil: preset });
    expect((await run(repo, id, "prepare")).council.map((m) => m.agentId).sort()).toEqual([...preset].sort());
  });
});

describe("when things go wrong", () => {
  test("no key: nothing starts and nothing is made up", async () => {
    const { id } = await openSession(repo, PICKLES, { provider: "anthropic", model: "claude-opus-5-6" });
    await expect(startRun(repo, (await repo.session(id))!, "prepare")).rejects.toMatchObject({ kind: "missing_credentials" });
    expect(await repo.events(id)).toEqual([]);
    expect(liveSessions.has(id)).toBe(false);
  });

  test("a key rejected half-way stops the meeting, and resuming repeats no finished work", async () => {
    server.script = (call) => (call.step === "ballot" ? { status: 401, message: "bad key" } : undefined);
    const failed = await hold(repo, PICKLES);
    expect(failed).toMatchObject({ status: "failed", error: { kind: "auth", stage: "ballot" }, verdict: null });
    expect(failed.error!.hint).toMatch(/Settings/);

    const before = await repo.events(failed.id);
    server.reset();
    const resumed = await run(repo, failed.id, "convene");
    expect(resumed.status).toBe("completed");
    expect(new Set(server.calls.map((c) => c.step))).toEqual(new Set(["ballot", "verdict"]));
    expect((await repo.events(failed.id)).slice(0, before.length)).toEqual(before);
  });

  test("one expert failing does not stop the others, and the gap is recorded", async () => {
    server.script = (call) => (call.agent === "strategist" ? { text: "no JSON from me" } : undefined);
    const session = await hold(repo, PICKLES);
    expect(session.status).toBe("completed");
    expect((await events(session.id, "agent_failed"))[0]).toMatchObject({ agentId: "strategist", payload: { kind: "invalid_output" } });
    const { tally } = (await events(session.id, "verdict"))[0].payload;
    expect(tally.absent.map((a) => a.agentId)).toEqual(["strategist"]);
    expect(tally.votes).toHaveLength(4);
  });

  test("too few working experts is not a council", async () => {
    server.script = (call) => (call.step === "analysis" && call.agent !== "strategist" ? { text: "sorry" } : undefined);
    expect(await hold(repo, PICKLES)).toMatchObject({ status: "failed", error: { kind: "quorum_lost" }, verdict: null });
  });

  test("members who cannot decide lead to 'need more information', whatever the Chairman says", async () => {
    server.script = (call) => (call.step === "ballot" ? { patch: { vote: "NEED_MORE_INFORMATION" } } : undefined);
    const session = await hold(repo, PICKLES);
    expect(session.verdict).toMatchObject({ outcome: "NEED_MORE_INFORMATION", proposed_outcome: "PROCEED_WITH_CONDITIONS" });
    expect(session.verdict!.guard_note).toBeTruthy();
  });

  test("the spending limit stops the meeting, and raising it lets the meeting finish", async () => {
    const stopped = await hold(repo, PICKLES, { limits: { maxCalls: 9 } });
    expect(stopped).toMatchObject({ status: "failed", error: { kind: "budget_exceeded" } });
    // Experts answering at the same moment may each finish the call they had begun.
    expect(server.calls.length).toBeLessThanOrEqual(9 + 4);
    await repo.updateSession(stopped.id, { config: { ...stopped.config, limits: { ...stopped.config.limits, maxCalls: 60 } } });
    expect((await run(repo, stopped.id, "convene")).status).toBe("completed");
  });

  test("stopping keeps finished work", async () => {
    const { id } = await openSession(repo, PICKLES);
    await run(repo, id, "prepare");
    server.script = (call) => (call.step === "debate_turn" ? { hang: true } : undefined);
    const running = (await startRun(repo, (await repo.session(id))!, "convene"))!;
    expect(await startRun(repo, (await repo.session(id))!, "convene")).toBeNull();
    await expect.poll(() => server.calls.some((c) => c.step === "debate_turn")).toBe(true);
    expect(stopRun(id)).toBe(true);
    await running.done;
    expect(await repo.session(id)).toMatchObject({ status: "interrupted", error: { kind: "aborted" } });
    expect(await events(id, "analysis")).toHaveLength(5);
    server.script = null;
    expect((await run(repo, id, "convene")).status).toBe("completed");
  });

  test("a meeting whose server died is shown as interrupted, not as running for ever", async () => {
    const session = await openSession(repo, PICKLES);
    await repo.acquireLease(session.id, "dead-server", -1);
    await repo.updateSession(session.id, { status: "running" });
    expect(await settleStale(repo, (await repo.session(session.id))!)).toMatchObject({ status: "interrupted" });
    await repo.acquireLease(session.id, "other-server", 60_000);
    await repo.updateSession(session.id, { status: "running" });
    expect(await settleStale(repo, (await repo.session(session.id))!)).toMatchObject({ status: "running" });
    // While another server holds it, this one may not start a second run.
    expect(await startRun(repo, (await repo.session(session.id))!, "prepare")).toBeNull();
  });
});

describe("after the verdict", () => {
  test("the plan becomes dated tasks and documents are written for the case", async () => {
    const session = await hold(repo, { problem: PICKLES, budget: "₹50,000" });
    await Promise.all((["plan", "budget", "revenue_projection", "business_model"] as const).map(async (type) => (await startJob(repo, session, type))!.done));
    const tasks = await repo.tasks(session.id);
    expect(tasks.map((t) => [t.name, t.externalAction, t.approvedAt])).toEqual([["Write the offer", false, null], ["Pay for a listing", true, null], ["Decide whether to continue", false, null]]);
    expect(tasks[1].dependsOn).toEqual([tasks[0].id]);
    const documents = await repo.deliverables(session.id);
    expect(documents.map((d) => d.type).sort()).toEqual(["budget", "business_model", "revenue_projection"]);
    expect(JSON.stringify(documents.find((d) => d.type === "business_model"))).toContain("homemade pickles");
    // Writing one again replaces it.
    await (await startJob(repo, session, "budget"))!.done;
    expect((await repo.deliverables(session.id)).filter((d) => d.type === "budget")).toHaveLength(1);
  });

  test("there is no plan before there is a verdict", async () => {
    await expect(startJob(repo, await openSession(repo, PICKLES), "plan")).rejects.toMatchObject({ kind: "bad_request" });
  });
});
