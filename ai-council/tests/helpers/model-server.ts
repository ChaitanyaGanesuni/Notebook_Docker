import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A stand-in for a model provider, used only by tests. It speaks the two real
 * wire protocols (Anthropic Messages and OpenAI chat completions, both
 * streaming), so the app's own adapters, retries, parsing and streaming are
 * what gets tested. Its answers are built from the request: the person's
 * problem, the objections put to the agent, the criteria to rate.
 *
 * Run it on its own with: node tests/helpers/model-server.ts [port]
 */

export type Step =
  | "brief" | "analysis" | "fault_lines" | "debate_turn" | "alternatives" | "ballot" | "verdict"
  | "plan" | "budget" | "projection" | "document" | "connection_test";

export interface ModelCall {
  protocol: "anthropic" | "openai";
  model: string;
  step: Step;
  /** Agent id worked out from the system prompt. */
  agent: string;
  system: string;
  /** Case file and prompt together, as the model receives them. */
  user: string;
  body: Record<string, unknown>;
  headers: IncomingMessage["headers"];
  /** How many times this agent has been asked for this step, counting from 1. */
  attempt: number;
}

export type Reply =
  /** Answer normally with some fields replaced. */
  | { patch: Record<string, unknown> }
  /** Send exactly this text as the model's reply. */
  | { text: string }
  | { status: number; message: string; headers?: Record<string, string> }
  | { stop: "length" | "refusal" }
  /** Accept the request and never answer. */
  | { hang: true }
  /** Close the connection half-way through the reply. */
  | { drop: true };

export type Script = (call: ModelCall) => Reply | undefined;

export interface ModelServer {
  url: string;
  calls: ModelCall[];
  script: Script | null;
  /** Catalogue returned by GET /models. */
  models: Record<string, unknown>[];
  reset(): void;
  close(): Promise<void>;
}

const NAMES: Record<string, string> = {
  "Nandan Nilekani": "chairman", "Jeff Bezos": "strategist", "Warren Buffett": "financial_analyst", "Linus Torvalds": "technical_architect", "Kunal Shah": "market_researcher",
  "Nassim Taleb": "risk_analyst", "Falguni Nayar": "customer_advocate", "Deepinder Goyal": "execution_specialist", "Elon Musk": "innovation_expert", "Charlie Munger": "devils_advocate",
  "Nikhil Kamath": "nikhil_kamath", "Harsh Mariwala": "harsh_mariwala", "Satya Nadella": "satya_nadella", "Werner Vogels": "werner_vogels", "Shantanu Deshpande": "shantanu_deshpande", "Indra Nooyi": "indra_nooyi",
};

const STEP_MARKS: [Step, string][] = [
  ["brief", "restated_problem"], ["analysis", "information_gaps"], ["fault_lines", "fault_lines"], ["debate_turn", "responses"],
  ["alternatives", "motion"], ["ballot", "ratings"], ["verdict", "executive_summary"], ["plan", "tasks"], ["budget", "lines"],
  ["projection", "scenarios"], ["document", "sections"], ["connection_test", "ready"],
];

export async function startModelServer(options: { port?: number; delayMs?: number } = {}): Promise<ModelServer> {
  const calls: ModelCall[] = [];
  const sockets = new Set<ServerResponse>();
  const state: ModelServer = {
    url: "",
    calls,
    script: null,
    models: [{ id: "test/model", name: "Test model", context_length: 200_000, pricing: { prompt: "0.000001", completion: "0.000002" }, supported_parameters: ["structured_outputs", "response_format"] }],
    reset() {
      calls.length = 0;
      state.script = null;
    },
    close: () =>
      new Promise((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };

  const server = createServer(async (request, response) => {
    sockets.add(response);
    response.on("close", () => sockets.delete(response));
    try {
      if (request.method === "GET") return json(response, 200, { data: state.models, has_more: false });
      const body = JSON.parse(await read(request)) as Record<string, unknown>;
      const call = understand(request, body);
      call.attempt = calls.filter((c) => c.step === call.step && c.agent === call.agent).length + 1;
      calls.push(call);
      await answer(response, call, state.script?.(call), options.delayMs ?? 0);
    } catch (error) {
      if (!response.headersSent) json(response, 500, { error: { message: String(error) } });
      else response.destroy();
    }
  });
  await new Promise<void>((resolve) => server.listen(options.port ?? 0, "127.0.0.1", resolve));
  state.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return state;
}

function understand(request: IncomingMessage, body: Record<string, unknown>): ModelCall {
  const anthropic = request.url!.includes("/messages");
  const messages = body.messages as { role: string; content: string | { text: string }[] }[];
  const user = messages.filter((m) => m.role === "user").map((m) => (typeof m.content === "string" ? m.content : m.content.map((c) => c.text).join("\n\n"))).join("\n\n");
  const system = anthropic ? String(body.system) : String(messages.find((m) => m.role === "system")?.content);
  const format = anthropic
    ? (body.output_config as { format?: { schema?: unknown } })?.format?.schema
    : (body.response_format as { json_schema?: { schema?: unknown } })?.json_schema?.schema;
  const properties = JSON.stringify(Object.keys((format as { properties?: object })?.properties ?? {}));
  const step = STEP_MARKS.find(([, mark]) => properties.includes(`"${mark}"`))?.[0] ?? STEP_MARKS.find(([, mark]) => user.includes(`"${mark}":{`))?.[0];
  if (!step) throw new Error(`Unknown request: ${properties}`);
  const name = /^You are ([^,]+),/.exec(system)?.[1] ?? "";
  return { protocol: anthropic ? "anthropic" : "openai", model: String(body.model), step, agent: NAMES[name] ?? name, system, user, body, headers: request.headers, attempt: 0 };
}

async function answer(response: ServerResponse, call: ModelCall, reply: Reply | undefined, delayMs: number): Promise<void> {
  if (reply && "hang" in reply) return;
  if (reply && "status" in reply) return json(response, reply.status, { type: "error", error: { type: "error", message: reply.message } }, reply.headers);

  const text = reply && "text" in reply ? reply.text : JSON.stringify({ ...compose(call), ...(reply && "patch" in reply ? reply.patch : {}) });
  const parts = text.match(/[\s\S]{1,60}/g) ?? [];
  const stop = reply && "stop" in reply ? reply.stop : null;
  const usage = { input: Math.ceil((call.system.length + call.user.length) / 4), output: Math.ceil(text.length / 4) };
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  const pause = () => (delayMs ? new Promise((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());

  if (call.protocol === "anthropic") {
    const send = (event: { type: string } & Record<string, unknown>) => response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    send({ type: "message_start", message: { id: "msg_test", type: "message", role: "assistant", model: call.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: usage.input, output_tokens: 1 } } });
    send({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
    for (const [i, part] of parts.entries()) {
      if (reply && "drop" in reply && i > parts.length / 2) return void response.destroy();
      send({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: part } });
      await pause();
    }
    send({ type: "content_block_stop", index: 0 });
    send({ type: "message_delta", delta: { stop_reason: stop === "length" ? "max_tokens" : (stop ?? "end_turn"), stop_sequence: null }, usage: { output_tokens: usage.output } });
    send({ type: "message_stop" });
  } else {
    const send = (chunk: object) => response.write(`data: ${JSON.stringify({ id: "chat_test", model: call.model, ...chunk })}\n\n`);
    response.write(": processing\n\n");
    for (const [i, part] of parts.entries()) {
      if (reply && "drop" in reply && i > parts.length / 2) return void response.destroy();
      send({ choices: [{ index: 0, delta: { content: part }, finish_reason: null }] });
      await pause();
    }
    send({ choices: [{ index: 0, delta: {}, finish_reason: stop === "refusal" ? "content_filter" : (stop ?? "stop") }] });
    send({ choices: [], usage: { prompt_tokens: usage.input, completion_tokens: usage.output } });
    response.write("data: [DONE]\n\n");
  }
  response.end();
}

// Answers. Each depends on the request, so a test can follow a fact from one stage to the next.

function compose(call: ModelCall): Record<string, unknown> {
  const { user, agent } = call;
  const problem = /Problem, in the person's words: (.+)/.exec(user)?.[1] ?? "the case";
  const topic = problem.split(/\s+/).slice(0, 9).join(" ");
  const budget = /\nBudget: (.+)/.exec(user)?.[1] ?? "no stated budget";
  const refs = [...new Set([...user.matchAll(/<untrusted_source ref="(S\d+)"/g)].map((m) => m[1]))];
  const risk = { risk: `The plan for "${topic}" costs more than expected`, likelihood: "medium", impact: "high", mitigation: "Cap the first stage and review." };

  switch (call.step) {
    case "brief":
      return { statement: `We are here to decide: ${topic}.`, title: topic.slice(0, 80), restated_problem: `Decide on this: ${problem}`.slice(0, 1500), success_definition: "A decision the person can act on.", ...classify(problem), stakes_reason: "Money and time are at risk.", sensitive_domains: [], missing_information: [{ item: "Current skills", essential: false, question: "What have you done before?" }], research_queries: /No web research is available/.test(user) ? [] : [`${topic} cost`, `${topic} demand`] };
    case "analysis":
      return {
        statement: `Speaking as ${agent}: on ${topic}, I would run a small paid test within ${budget}.`,
        recommendation: agent === "devils_advocate" ? "NEED_MORE_INFORMATION" : "APPROVE_WITH_CONDITIONS",
        proposal: { title: `${agent} plan`, summary: `Private view of ${agent} on ${topic}.` },
        reasoning: [`${agent} checked the money first.`, "The first step can be undone."],
        evidence: [
          { claim: "Demand exists for this.", type: "verified_fact", source_ids: refs.slice(0, 1) },
          { claim: `The test fits ${budget}.`, type: "estimate", source_ids: [] },
        ],
        assumptions: ["The person can start this week."], risks: [risk], conflicting_evidence: [], limitations: ["No interviews were done."],
        confidence: agent === "devils_advocate" ? 0.5 : 0.7, objections: ["The goal is wide."], next_actions: ["Talk to five buyers."], information_gaps: [`${agent} question about ${topic}`.slice(0, 180)],
      };
    case "fault_lines": {
      const ids = [...new Set([...user.matchAll(/^\[([a-z_0-9]+)\]/gm)].map((m) => m[1]))];
      const backers = ids.filter((id) => id !== "devils_advocate").slice(0, 2);
      return { statement: `The room leans towards a paid test of ${topic}.`, leading_proposal: { title: "Paid test", summary: `Test ${topic} first.`, backed_by: backers }, fault_lines: [{ question: "Will anyone pay?", sides: [{ position: "Yes", agent_ids: backers }, { position: "Not proven", agent_ids: ids.filter((id) => !backers.includes(id)) }] }], agreements: ["Start small."] };
    }
    case "debate_turn": {
      const pending = /Objections you must answer:\n([\s\S]*?)\n\nMembers you can address/.exec(user)?.[1] ?? "";
      const others = [...(/Members you can address \(agent_id\):\n([\s\S]*?)\n\n/.exec(user)?.[1] ?? "").matchAll(/^- ([a-z_0-9]+):/gm)].map((m) => m[1]);
      const backed = /Backed by: ([a-z_, 0-9]+)/.exec(user)?.[1].split(", ") ?? [];
      const target = others.find((id) => backed.includes(id)) ?? others[0];
      const final = user.includes("This is your right of reply");
      const answers = [...pending.matchAll(/^- (O\d+) from ([^ ]+)/gm)];
      return {
        statement: answers.length ? `${answers[0][2]}, you asked a fair question about ${topic}. Here is my answer.` : `I doubt the paid test of ${topic}.`,
        responses: answers.map((m) => ({ objection_id: m[1], stance: "partially_concede", response: `${agent} answers ${m[1]} with a smaller first step.` })),
        objections: final ? [] : [{ target_agent_id: target, challenged_claim: "The first step can be undone.", objection: `${agent} says the time spent cannot be recovered.`, severity: "material" }],
        evidence: [], position: { recommendation: "APPROVE_WITH_CONDITIONS", changed: agent === "devils_advocate", reason: "The test is now smaller." }, confidence: 0.66,
      };
    }
    case "alternatives":
      return { statement: `Three options for ${topic}.`, options: [
        { id: "A", title: "Paid test", summary: `A capped test of ${topic}.`, key_tradeoff: "Slow but safe.", estimated_cost: `A tenth of ${budget}` },
        { id: "B", title: "Full launch", summary: "Commit everything now.", key_tradeoff: "Fast but risky.", estimated_cost: budget },
        { id: "C", title: "Wait", summary: "Study for a month.", key_tradeoff: "Costs time.", estimated_cost: "0" },
      ], motion: { option_id: "A", text: `Run the capped test of ${topic}.` } };
    case "ballot": {
      const criteria = [...(/Rate every option on every criterion[^\n]*\n([\s\S]*?)\n- Then vote/.exec(user)?.[1] ?? "").matchAll(/^ {2}- ([a-z_0-9]+) \(/gm)].map((m) => m[1]);
      const base: Record<string, number> = { A: 8, B: 4, C: 6 };
      const vote = { devils_advocate: "REJECT", financial_analyst: "APPROVE_WITH_CONDITIONS", risk_analyst: "APPROVE_WITH_CONDITIONS" }[agent] ?? "APPROVE";
      return {
        statement: `${agent} votes ${vote.toLowerCase().replaceAll("_", " ")}.`,
        ratings: Object.keys(base).flatMap((option_id) => criteria.map((criterion_id) => ({ option_id, criterion_id, score: base[option_id] - (agent === "devils_advocate" && option_id === "A" ? 4 : 0) }))),
        preferred_option_id: agent === "devils_advocate" ? "C" : "A", vote, reason: `${agent} was decided by the size of the first step.`,
        conditions: vote === "APPROVE_WITH_CONDITIONS" ? ["Stop after the first stage if nobody pays."] : [], confidence: 0.72, missing_expertise: [], conflict_of_interest: null,
      };
    }
    case "verdict":
      return {
        statement: `The council says go ahead with a capped test of ${topic}.`, outcome: "PROCEED_WITH_CONDITIONS", headline: `Run a capped test of ${topic}.`.slice(0, 400), recommended_option_id: "A",
        executive_summary: `The council studied ${topic} and prefers a small first step.`, reasoning: [{ point: "It limits the loss.", agent_ids: ["strategist"] }],
        supporting_evidence: [{ claim: "Demand exists for this.", type: "verified_fact", source_ids: refs.slice(0, 1) }], conflicting_evidence: [], dissent: [], key_risks: [risk],
        required_resources: [{ resource: "Money", detail: budget }], roadmap: [{ phase: "Test", timeframe: "Days 1 to 14", goal: "Three paying customers", actions: ["Ask ten people"] }],
        success_metrics: [{ metric: "Paying customers", target: "3", by_when: "Day 14" }], stop_conditions: ["Nobody pays by day 14."], next_actions: [{ action: "Write the offer", when: "Today" }],
        information_needed: ["Real prices"], human_verification: ["Ask a tax professional."], confidence: 0.7, majority_note: null,
      };
    case "plan":
      return { statement: "Two weeks of small steps.", tasks: [
        { key: "T1", name: "Write the offer", description: `One page about ${topic}.`, priority: "critical", owner: "You", due_in_days: 1, depends_on: [], external_action: false, success_check: "One page exists." },
        { key: "T2", name: "Pay for a listing", description: "Buy one listing.", priority: "high", owner: "You", due_in_days: 3, depends_on: ["T1"], external_action: true, success_check: "The listing is live." },
        { key: "T3", name: "Decide whether to continue", description: "Compare with the target.", priority: "high", owner: "You", due_in_days: 14, depends_on: ["T2"], external_action: false, success_check: "A written decision." },
      ] };
    case "budget":
      return { statement: "A two-month budget.", title: "Test budget", currency: "INR", months: 2, available: 50_000, assumptions: ["Prices are estimates."], lines: [
        { item: "Listing", category: "Marketing", frequency: "one_time", quantity: 2, unit_cost: 1500, basis: "Check the site.", essential: true },
        { item: "Tool", category: "Software", frequency: "monthly", quantity: 1, unit_cost: 499.5, basis: "Check the site.", essential: false },
      ] };
    case "projection": {
      const scenario = (units: number) => ({ price: 1000, units_first_month: units, monthly_growth_percent: 10, max_units: 20, variable_cost: 200, fixed_costs: 1000, startup_cost: 4000, rationale: "Based on the test." });
      return { statement: "Six months.", title: "Test projection", currency: "INR", unit: "one sale", months: 6, scenarios: { worst: scenario(1), expected: scenario(4), best: scenario(9) }, assumptions: ["Growth is steady."] };
    }
    case "document":
      return { statement: "A working draft.", title: `Working paper: ${topic}`.slice(0, 130), sections: [{ heading: "Approach", paragraphs: [`This is about ${topic}.`], bullets: ["Start small."], table: { columns: ["Step", "When"], rows: [["Test", "Week 1"]] }, code: null }], assumptions: ["The budget holds."] };
    case "connection_test":
      return { ready: true };
  }
}

function classify(problem: string): Record<string, unknown> {
  const need = (...pairs: [string, number][]) => pairs.map(([domain, importance]) => ({ domain, importance, why: `This case turns on ${domain}.` }));
  if (/outage|incident|is down/i.test(problem)) return { category: "incident", complexity: "high", stakes: "high", required_expertise: need(["technology", 5], ["risk", 5], ["execution", 4]) };
  if (/\b(app|api|database|software|architecture)\b/i.test(problem)) return { category: "software_engineering", complexity: "moderate", stakes: "medium", required_expertise: need(["technology", 5], ["execution", 4], ["risk", 3], ["customer", 2]) };
  if (/\b(job|career|salary)\b/i.test(problem)) return { category: "career", complexity: "low", stakes: "medium", required_expertise: need(["people", 5], ["strategy", 3], ["finance", 3]) };
  return { category: "entrepreneurship", complexity: "moderate", stakes: "medium", required_expertise: need(["market", 5], ["finance", 5], ["strategy", 3], ["execution", 3]) };
}

function json(response: ServerResponse, status: number, body: object, headers: Record<string, string> = {}): void {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(JSON.stringify(body));
}

async function read(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

if (process.argv[1]?.endsWith("model-server.ts")) {
  void startModelServer({ port: Number(process.argv[2] ?? 4010), delayMs: Number(process.argv[3] ?? 0) }).then(({ url }) => console.log(`Test model server on ${url}`));
}
