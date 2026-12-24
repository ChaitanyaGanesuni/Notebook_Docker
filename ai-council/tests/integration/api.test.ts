import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { SessionView } from "@/server/sessions";
import { finishedDemo } from "../helpers/demo";
import { type ModelServer, startModelServer } from "../helpers/model-server";

// Outside a running server there is no request to run things "after", so they simply run.
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (work: () => unknown) => void work() }));

const agents = await import("@/app/api/agents/route");
const agent = await import("@/app/api/agents/[id]/route");
const backup = await import("@/app/api/backup/route");
const demo = await import("@/app/api/demo/route");
const exporting = await import("@/app/api/sessions/[id]/export/route");
const keys = await import("@/app/api/settings/keys/[name]/route");
const council = await import("@/app/api/sessions/[id]/council/route");
const brief = await import("@/app/api/sessions/[id]/brief/route");
const events = await import("@/app/api/sessions/[id]/events/route");
const providersTest = await import("@/app/api/providers/test/route");
const runRoute = await import("@/app/api/sessions/[id]/run/route");
const session = await import("@/app/api/sessions/[id]/route");
const sessions = await import("@/app/api/sessions/route");
const settings = await import("@/app/api/settings/route");
const task = await import("@/app/api/sessions/[id]/tasks/[taskId]/route");
const tasks = await import("@/app/api/sessions/[id]/tasks/route");
const templates = await import("@/app/api/templates/route");
const work = await import("@/app/api/sessions/[id]/work/route");
const { liveSessions } = await import("@/orchestration/live");
const { database } = await import("@/database");
const { Repository } = await import("@/database/repository");
const { issueCookie, COOKIE_NAME } = await import("@/security/auth");

type Handler = (request: NextRequest, context: { params: Promise<never> }) => Promise<Response>;

async function call(handler: unknown, options: { method?: string; path?: string; body?: unknown; raw?: string; params?: object; host?: string; origin?: string; owner?: string } = {}) {
  const host = options.host ?? "localhost:3000";
  const body = options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
  const request = new NextRequest(`http://${host}/api/${options.path ?? "test"}`, {
    method: options.method ?? (body === undefined ? "GET" : "POST"),
    headers: { host, "content-type": "application/json", ...(options.origin ? { origin: options.origin } : {}), ...(options.owner ? { cookie: `${COOKIE_NAME}=${issueCookie(options.owner).value}` } : {}) },
    body,
  });
  const response = await (handler as Handler)(request, { params: Promise.resolve((options.params ?? {}) as never) });
  const json = response.headers.get("content-type")?.includes("application/json") ? await response.clone().json() : null;
  return { status: response.status, json, response };
}

const PROBLEM = "Should I sell homemade pickles online from Vijayawada?";
let server: ModelServer;
const localRepo = async () => new Repository(await database(), "local");
const view = async (id: string) => (await call(session.GET, { params: { id } })).json as SessionView;
const until = (id: string, ...statuses: string[]) => expect.poll(async () => (await view(id)).session.status, { timeout: 10_000, interval: 20 }).toSatisfy((s: string) => statuses.includes(s));

beforeAll(async () => {
  server = await startModelServer();
  vi.stubEnv("LLM_MAX_PER_MINUTE", "100000");
});
beforeEach(async () => {
  server.reset();
  (globalThis as unknown as { __councilWindows: Map<string, unknown> }).__councilWindows.clear();
  vi.stubEnv("COMPATIBLE_BASE_URL", server.url);
  await (await localRepo()).saveSettings({ provider: "compatible", models: { anthropic: "claude-opus-5-6", openrouter: "", compatible: "test/model" } });
});
afterEach(() => vi.unstubAllEnvs());
afterAll(() => server.close());

describe("a meeting over the API", () => {
  test("from the problem to a file to keep", async () => {
    const created = await call(sessions.POST, { body: { intake: { problem: PROBLEM } } });
    expect(created.status).toBe(201);
    const id = created.json.id as string;
    await until(id, "council_ready");
    const ready = await view(id);
    expect(ready.session).not.toHaveProperty("leaseUntil");
    expect(ready.price).toEqual({ inputPerMillion: 1, outputPerMillion: 2 });

    const ids = ["risk_analyst", "strategist", "devils_advocate", "innovation_expert"];
    expect((await call(council.PUT, { method: "PUT", params: { id }, body: { agentIds: ids.slice(0, 2) } })).json.error.code).toBe("invalid_council");
    expect((await call(council.PUT, { method: "PUT", params: { id }, body: { agentIds: ids, maxDebateRounds: 3 } })).status).toBe(200);

    expect((await call(runRoute.POST, { params: { id }, body: {} })).status).toBe(202);
    expect((await call(runRoute.POST, { params: { id }, body: {} })).json.error.code).toBe("already_running");
    await until(id, "completed");
    const done = await view(id);
    expect(done.events.filter((e) => e.type === "ballot").map((e) => e.agentId).sort()).toEqual([...ids].sort());
    expect(done.usage.calls).toBe(server.calls.length);
    expect(done.usage.costUsd).toBeGreaterThan(0);
    expect((await call(runRoute.POST, { params: { id }, body: {} })).json.error.code).toBe("already_completed");
    expect((await call(council.PUT, { method: "PUT", params: { id }, body: { agentIds: ids } })).json.error.code).toBe("already_convened");

    for (const [format, type, start] of [["pdf", "application/pdf", "%PDF"], ["md", "text/markdown", "# "], ["json", "application/json", "{"], ["xlsx", "openxmlformats", "PK"]]) {
      const { status, response } = await call(exporting.GET, { params: { id }, path: `x?format=${format}` });
      expect(status).toBe(200);
      expect(response.headers.get("content-type")).toContain(type);
      expect(Buffer.from(await response.arrayBuffer()).toString("latin1").startsWith(start)).toBe(true);
    }
    expect((await call(exporting.GET, { params: { id }, path: "x?format=exe" })).status).toBe(422);
  });

  test("the live stream sends what was missed, then what happens, then closes", async () => {
    const { json } = await call(sessions.POST, { body: { intake: { problem: PROBLEM } } });
    await until(json.id, "council_ready");
    await call(runRoute.POST, { params: { id: json.id }, body: {} });
    const text = await (await call(events.GET, { params: { id: json.id }, path: "x?after=0" })).response.text();
    const messages = text.split("\n\n").flatMap((block) => block.split("\n").filter((l) => l.startsWith("data: ")).map((l) => JSON.parse(l.slice(6))));
    const seqs = messages.filter((m) => m.t === "event").map((m) => m.event.seq);
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
    expect(messages.filter((m) => m.t === "event").at(-1).event.type).toBe("verdict");
    expect(messages.at(-1)).toMatchObject({ t: "state", state: { status: "completed" } });
    // The words arrive in pieces while agents speak.
    expect(messages.filter((m) => m.t !== "event" && m.t !== "state").length).toBeGreaterThan(20);

    // A phone that reconnects gets only what it has not seen.
    const again = await (await call(events.GET, { params: { id: json.id }, path: `x?after=${seqs.length - 2}` })).response.text();
    expect([...again.matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1]))).toEqual(seqs.slice(-2));
  });

  test("follow-up answers are checked and used", async () => {
    server.script = (c) => (c.step === "brief" && c.attempt === 1 ? { patch: { missing_information: [{ item: "Budget", essential: true, question: "How much?" }] } } : undefined);
    const { json } = await call(sessions.POST, { body: { intake: { problem: PROBLEM } } });
    await until(json.id, "needs_input");
    const answer = (text: string, extra = {}) => call(brief.POST, { params: { id: json.id }, body: { answers: [{ question: "How much?", answer: text }], ...extra } });
    expect((await answer("My password: hunter22")).json.error).toMatchObject({ code: "sensitive_data", found: ["a password"] });
    expect((await answer("₹40,000")).status).toBe(202);
    await until(json.id, "council_ready");
  });
});

describe("refusing bad requests clearly", () => {
  test("without a key nothing starts, no empty session stays, and the message says what to do", async () => {
    await (await localRepo()).saveSettings({ provider: "anthropic" });
    const before = (await call(sessions.GET)).json.total;
    const { status, json } = await call(sessions.POST, { body: { intake: { problem: PROBLEM } } });
    expect(status).toBe(409);
    expect(json.error).toMatchObject({ code: "missing_credentials", hint: expect.stringMatching(/Settings/) });
    expect((await call(sessions.GET)).json.total).toBe(before);
    expect((await call(providersTest.POST, { body: { target: "model" } })).json.error.code).toBe("missing_credentials");
  });

  test("private data needs a second yes", async () => {
    const body = { intake: { problem: `${PROBLEM} My card is 4111 1111 1111 1111.` } };
    expect((await call(sessions.POST, { body })).json.error).toMatchObject({ code: "sensitive_data", found: ["a payment card number"] });
    expect(server.calls).toHaveLength(0);
    expect((await call(sessions.POST, { body: { ...body, sensitiveConfirmed: true } })).status).toBe(201);
  });

  test.each([
    ["not JSON", { raw: "{nope" }, 400, "invalid_json"],
    ["too short", { body: { intake: { problem: "hi" } } }, 422, "invalid_input"],
    ["too long", { body: { intake: { problem: "x".repeat(6001) } } }, 422, "invalid_input"],
    ["too big", { raw: JSON.stringify({ intake: { problem: PROBLEM, resources: "x".repeat(800_000) } }) }, 413, "too_large"],
  ])("%s", async (_, input, status, code) => {
    const result = await call(sessions.POST, input);
    expect([result.status, result.json.error.code]).toEqual([status, code]);
  });

  test("a stranger's website and a strange host name are turned away", async () => {
    expect((await call(sessions.POST, { body: { intake: { problem: PROBLEM } }, origin: "https://evil.example" })).json.error.code).toBe("cross_site");
    expect((await call(sessions.GET, { host: "192.168.1.9:3000" })).json.error.code).toBe("not_local");
  });

  test("too many meetings in a minute are refused", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => call(sessions.POST, { body: { intake: { problem: "no" } } })));
    expect(results.filter((r) => r.status === 429)).toHaveLength(2);
    expect(Number(results.at(-1)!.response.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  test("everything must be deleted on purpose, which also stops a meeting in progress", async () => {
    server.script = () => ({ hang: true });
    const { json } = await call(sessions.POST, { body: { intake: { problem: PROBLEM } } });
    expect(liveSessions.has(json.id)).toBe(true);
    expect((await call(sessions.DELETE, { method: "DELETE", body: {} })).status).toBe(422);
    expect((await call(sessions.DELETE, { method: "DELETE", body: { confirm: "delete everything" } })).status).toBe(200);
    expect((await call(sessions.GET)).json.total).toBe(0);
    await expect.poll(() => liveSessions.has(json.id)).toBe(false);
  });
});

describe("keys and settings", () => {
  const connection = (to: ModelServer) => to.calls.find((c) => c.step === "connection_test")!;

  test("a saved key is used but never sent back", async () => {
    const secret = `sk-${"z9y8".repeat(6)}`;
    const saved = await call(keys.PUT, { method: "PUT", params: { name: "compatible" }, body: { value: secret } });
    expect(saved.json.keys.compatible).toEqual({ configured: true, origin: "settings", hint: "…z9y8", unreadable: false });
    for (const handler of [settings.GET, backup.GET]) expect(await (await call(handler)).response.text()).not.toContain(secret);
    expect(JSON.stringify(await (await database()).all("SELECT * FROM secrets"))).not.toContain(secret);

    expect((await call(providersTest.POST, { body: { target: "model" } })).json).toMatchObject({ ok: true, structured: true });
    expect(connection(server).headers.authorization).toBe(`Bearer ${secret}`);
    expect((await call(keys.DELETE, { method: "DELETE", params: { name: "compatible" } })).json.keys.compatible.configured).toBe(false);
    expect((await call(keys.PUT, { method: "PUT", params: { name: "root" }, body: { value: secret } })).status).toBe(404);
  });

  test("the server's own key never goes to an address typed into Settings", async () => {
    vi.stubEnv("COMPATIBLE_API_KEY", "sk-server-owned-key");
    vi.stubEnv("ALLOW_PRIVATE_ENDPOINTS", "true");
    const other = await startModelServer();
    const current = (await call(settings.GET)).json.settings;
    expect((await call(settings.PUT, { method: "PUT", body: { ...current, compatibleBaseUrl: other.url } })).status).toBe(200);
    await call(providersTest.POST, { body: { target: "model" } });
    expect(connection(other).headers.authorization).toBeUndefined();
    await call(settings.PUT, { method: "PUT", body: { ...current, compatibleBaseUrl: "" } });
    await call(providersTest.POST, { body: { target: "model" } });
    expect(connection(server).headers.authorization).toBe("Bearer sk-server-owned-key");
    await other.close();
  });

  test("an address inside the network is refused", async () => {
    const current = (await call(settings.GET)).json.settings;
    for (const url of ["http://169.254.169.254/latest", "https://localhost:8443/v1"]) expect((await call(settings.PUT, { method: "PUT", body: { ...current, compatibleBaseUrl: url } })).status).toBe(400);
  });
});

describe("experts and templates of your own", () => {
  test("a custom expert can sit on the council, and cannot be deleted from the record", async () => {
    const input = { name: "Saffron", role: "Food Safety Expert", description: "Knows the rules for selling food.", expertise: ["Food law"], instructions: "Check licences first, then storage, then labels. Be strict.", domains: ["legal", "risk"] };
    const { json, status } = await call(agents.POST, { body: input });
    expect(status).toBe(201);
    expect((await call(agents.POST, { body: { ...input, name: "kunal shah" } })).json.error.code).toBe("name_taken");
    const id = json.agent.id as string;

    const template = await call(templates.POST, { body: { name: "Food", agentIds: [id, "strategist", "risk_analyst"], maxDebateRounds: 2 } });
    const created = await call(sessions.POST, { body: { intake: { problem: PROBLEM }, templateId: template.json.template.id } });
    await until(created.json.id, "council_ready");
    await call(runRoute.POST, { params: { id: created.json.id }, body: {} });
    await until(created.json.id, "completed");
    expect(server.calls.some((c) => c.agent === "Saffron" && c.system.includes("Check licences first"))).toBe(true);
    expect((await call(agent.DELETE, { method: "DELETE", params: { id } })).json.error.code).toBe("in_use");
    await call(session.DELETE, { method: "DELETE", params: { id: created.json.id } });
    expect((await call(agent.DELETE, { method: "DELETE", params: { id } })).status).toBe(200);
    expect((await call(agent.DELETE, { method: "DELETE", params: { id: "strategist" } })).status).toBe(404);
  });
});

describe("the plan", () => {
  test("tasks can be added, changed and removed, and external ones wait for approval", async () => {
    const { id } = await finishedDemo(await localRepo());
    const added = await call(tasks.POST, { params: { id }, body: { name: "Order the jars", externalAction: true, deadline: "2027-01-31" } });
    expect(added.status).toBe(201);
    const taskId = added.json.task.id as string;
    const patch = (body: object) => call(task.PATCH, { method: "PATCH", params: { id, taskId }, body });
    expect((await patch({ status: "in_progress" })).json.error.code).toBe("needs_approval");
    expect((await patch({ approved: true })).json.task.approvedAt).toBeTruthy();
    expect((await patch({ progress: 100 })).json.task).toMatchObject({ status: "done", progress: 100 });
    expect((await patch({ deadline: "2027-02-31" })).status).toBe(422);
    expect((await patch({ dependsOn: [taskId] })).json.error.code).toBe("circular");
    expect((await call(work.GET, { params: { id } })).json.tasks).toHaveLength(13);
    expect((await call(task.DELETE, { method: "DELETE", params: { id, taskId } })).status).toBe(200);
  });
});

describe("the sample", () => {
  test("never calls a model and is labelled for good", async () => {
    vi.stubEnv("COMPATIBLE_BASE_URL", "");
    const { json } = await call(demo.POST, { method: "POST" });
    await until(json.id, "council_ready");
    expect((await call(council.PUT, { method: "PUT", params: { id: json.id }, body: { agentIds: ["strategist", "risk_analyst", "devils_advocate"] } })).json.error.code).toBe("sample_fixed");
    await call(runRoute.POST, { params: { id: json.id }, body: { useCurrentSettings: true } });
    await until(json.id, "completed");
    expect(server.calls).toEqual([]);
    expect((await view(json.id)).session).toMatchObject({ isDemo: true, config: { provider: "demo" } });
  });
});

describe("several people on one server", () => {
  test("each sees only their own work, on every route", async () => {
    vi.stubEnv("APP_USERS", "asha:first-pass,ravi:second-pass");
    const host = "council.example";
    expect((await call(sessions.GET, { host })).json.error.code).toBe("login_required");
    const { id } = await finishedDemo(new Repository(await database(), "asha"));
    expect((await call(session.GET, { host, owner: "asha", params: { id } })).status).toBe(200);
    const attempts: [unknown, object][] = [
      [session.GET, {}], [session.PATCH, { method: "PATCH", body: { title: "Mine now" } }], [session.DELETE, { method: "DELETE" }], [exporting.GET, { path: "x?format=json" }], [events.GET, {}], [work.GET, {}],
      [work.POST, { body: { type: "plan" } }], [runRoute.POST, { body: {} }], [council.PUT, { method: "PUT", body: { agentIds: ["strategist"] } }], [tasks.POST, { body: { name: "x" } }], [brief.POST, { body: {} }],
    ];
    for (const [handler, options] of attempts) expect((await call(handler, { host, owner: "ravi", params: { id }, ...options })).status).toBe(404);
    expect((await call(sessions.GET, { host, owner: "ravi" })).json.total).toBe(0);
    expect((await call(session.GET, { host, owner: "asha", params: { id } })).json.session.title).not.toBe("Mine now");
  });
});
