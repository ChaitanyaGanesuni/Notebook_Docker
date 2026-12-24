import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { ballotSchema, briefSchema } from "@/orchestration/schemas";
import { AnthropicProvider } from "@/providers/anthropic";
import { type CallRecord, generateStructured, type StructuredCall } from "@/providers/gateway";
import { CallLimiter } from "@/providers/limiter";
import { OpenAiCompatibleProvider } from "@/providers/openai-compatible";
import type { LlmProvider } from "@/providers/types";
import { type ModelServer, startModelServer } from "../helpers/model-server";

let server: ModelServer;
beforeAll(async () => {
  server = await startModelServer();
});
beforeEach(() => server.reset());
afterAll(() => server.close());

const KEY = "sk-test-1234567890abcdef";

function ask(provider: LlmProvider, patch: Partial<StructuredCall<unknown>> = {}) {
  const records: CallRecord[] = [];
  const heard: string[] = [];
  const retries: string[] = [];
  const done = generateStructured({
    provider, limiter: new CallLimiter(4, 100), model: provider.id === "anthropic" ? "claude-opus-5-6" : `model-${Math.random()}`, effort: "medium",
    system: "You are Nandan Nilekani, the Chairman on AI Council.", context: "<case_file>\nProblem, in the person's words: Should I sell pickles online?\n</case_file>", prompt: "Open the meeting.",
    schema: briefSchema, schemaName: "brief", maxOutputTokens: 4000, timeoutMs: 5000, signal: new AbortController().signal,
    meta: { sessionId: "s", agentId: "chairman", stage: "brief", round: 0 },
    onRecord: (r) => void records.push(r),
    onStatement: (s) => void heard.push(s),
    onRestart: () => void heard.push("|"),
    onRetry: (r) => void retries.push(r.reason),
    ...patch,
  } as StructuredCall<unknown>);
  return { done: done as Promise<{ statement: string }>, records, heard, retries };
}

describe.each([
  ["Anthropic", () => new AnthropicProvider({ apiKey: KEY, baseURL: server.url })],
  ["OpenAI-compatible", () => new OpenAiCompatibleProvider("compatible", { apiKey: KEY, baseURL: server.url })],
])("%s", (_, make) => {
  test("streams a validated answer and reports what it used", async () => {
    const { done, records, heard } = ask(make());
    const brief = await done;
    expect(brief.statement).toContain("Should I sell pickles online?");
    expect(heard.length).toBeGreaterThan(1);
    expect(heard.join("")).toBe(brief.statement);
    expect(records).toEqual([expect.objectContaining({ status: "ok", error: null })]);
    expect(records[0].inputTokens).toBeGreaterThan(20);
    expect(records[0].outputTokens).toBeGreaterThan(20);
    const { headers } = server.calls[0];
    expect(headers["x-api-key"] ?? headers.authorization).toContain(KEY);
  });

  test("malformed output is sent back for correction, and the correction is used", async () => {
    server.script = (call) => (call.attempt === 1 ? { text: '{"statement": "Broken' } : call.attempt === 2 ? { patch: { complexity: "gigantic" } } : undefined);
    const { done, records, heard } = ask(make());
    await done;
    expect(records.map((r) => r.status)).toEqual(["invalid", "invalid", "ok"]);
    expect(server.calls[2].user).toContain("Your previous reply was rejected");
    expect(server.calls[2].user).toContain("complexity:");
    // The room is told to clear the rejected words before new ones arrive.
    expect(heard).toContain("|");
  });

  test("output that stays malformed is an error, never a made-up answer", async () => {
    server.script = () => ({ text: "I would rather chat." });
    const { done, records } = ask(make());
    await expect(done).rejects.toMatchObject({ kind: "invalid_output" });
    expect(records.map((r) => r.status)).toEqual(["invalid", "invalid", "invalid"]);
  });

  test("a busy provider is retried after the time it asks for", async () => {
    server.script = (call) => (call.attempt < 3 ? { status: call.attempt === 1 ? 429 : 529, message: "slow down", headers: { "retry-after": "0" } } : undefined);
    const { done, records, retries } = ask(make());
    await done;
    expect(records.map((r) => r.status)).toEqual(["error", "error", "ok"]);
    expect(retries).toHaveLength(2);
  });

  test("a daily limit is reported at once instead of waiting for hours", async () => {
    server.script = () => ({ status: 429, message: "daily limit", headers: { "retry-after": "7200" } });
    await expect(ask(make()).done).rejects.toMatchObject({ kind: "rate_limit", retryAfterMs: 7_200_000 });
    expect(server.calls).toHaveLength(1);
  });

  test("a rejected key is reported without retrying and without repeating the key", async () => {
    server.script = () => ({ status: 401, message: `Incorrect API key provided: ${KEY}` });
    const { done, records } = ask(make());
    const error = await done.catch((e) => e);
    expect(error).toMatchObject({ kind: "auth", status: 401 });
    expect(server.calls).toHaveLength(1);
    expect(records[0].error).not.toContain("1234567890");
  });

  test.each([[402, "billing"], [404, "model_not_found"], [400, "bad_request"]])("status %i means %s", async (status, kind) => {
    server.script = () => ({ status, message: "no" });
    await expect(ask(make()).done).rejects.toMatchObject({ kind });
  });

  test("a silent provider times out", async () => {
    server.script = () => ({ hang: true });
    const { done, records } = ask(make(), { timeoutMs: 60 });
    await expect.poll(() => records[0]).toMatchObject({ status: "error", error: expect.stringMatching(/No reply from the model/) });
    // It recovers as soon as the provider answers again.
    server.script = null;
    await done;
    expect(records.at(-1)!.status).toBe("ok");
  });

  test("a connection cut in the middle of a reply is retried from the start", async () => {
    server.script = (call) => (call.attempt === 1 ? { drop: true } : undefined);
    const { done, heard, records } = ask(make());
    const brief = await done;
    expect(records.map((r) => r.status)).toEqual(["error", "ok"]);
    expect(heard.join("").split("|").at(-1)).toBe(brief.statement);
  });

  test("a reply that is cut off is asked for again with more room", async () => {
    server.script = (call) => (call.attempt === 1 ? { stop: "length" } : undefined);
    await ask(make()).done;
    expect(server.calls.map((c) => c.body.max_tokens)).toEqual([4000, 8000]);
  });

  test("a refusal is reported as one", async () => {
    server.script = () => ({ stop: "refusal" });
    await expect(ask(make()).done).rejects.toMatchObject({ kind: "refusal" });
  });

  test("stopping the meeting stops the request", async () => {
    server.script = () => ({ hang: true });
    const stop = new AbortController();
    const { done } = ask(make(), { signal: stop.signal });
    setTimeout(() => stop.abort(), 50);
    await expect(done).rejects.toMatchObject({ kind: "aborted" });
  });

  test("a provider that cannot be reached is a network error", async () => {
    const gone = await startModelServer();
    await gone.close();
    const provider = make().id === "anthropic" ? new AnthropicProvider({ apiKey: KEY, baseURL: gone.url }) : new OpenAiCompatibleProvider("compatible", { baseURL: gone.url });
    let attempts = 0;
    const { done, records } = ask(provider, { authorize: () => { if (++attempts > 1) throw new Error("one attempt is enough"); } });
    await expect(done).rejects.toThrow();
    expect(records[0].error).toMatch(/Could not reach/);
  });
});

describe("what is sent", () => {
  test("Anthropic gets the schema, the effort and the refusal fallback", async () => {
    await ask(new AnthropicProvider({ apiKey: KEY, baseURL: server.url })).done;
    const { body, headers } = server.calls[0];
    expect(body).toMatchObject({ model: "claude-opus-5-6", stream: true, fallbacks: "default", output_config: { effort: "medium", format: { type: "json_schema" } } });
    expect(body).not.toHaveProperty("temperature");
    expect(body).not.toHaveProperty("thinking");
    expect(headers["anthropic-beta"]).toContain("server-side-fallback");
  });

  test("a model without structured output falls back to plain instructions, and that is remembered", async () => {
    const provider = new OpenAiCompatibleProvider("compatible", { baseURL: server.url });
    server.script = (call) => (call.body.response_format ? { status: 400, message: "response_format is not supported by this model" } : undefined);
    const model = "plain-model";
    await ask(provider, { model }).done;
    expect(server.calls.map((c) => (c.body.response_format as { type: string } | undefined)?.type)).toEqual(["json_schema", "json_object", undefined]);
    server.calls.length = 0;
    await ask(provider, { model, schema: ballotSchema as never, prompt: "Rate every option on every criterion from 1 to 10. Higher is always better:\n  - cost (Cost): x\n- Then vote" }).done;
    expect(server.calls).toHaveLength(1);
    expect(server.calls[0].headers.authorization).toBeUndefined();
  });

  test("prices come from the provider's own list", async () => {
    const { models } = await new OpenAiCompatibleProvider("openrouter", { baseURL: `${server.url}/priced`, apiKey: KEY }).listModels();
    expect(models[0]).toMatchObject({ id: "test/model", inputPerMillion: 1, outputPerMillion: 2, structuredOutput: true });
  });

  test("a model that only makes music is not offered, and a fee per request is not called free", async () => {
    const zero = { prompt: "0", completion: "0" };
    server.models = [
      { id: "maker/music", pricing: { ...zero, request: "0.08" }, architecture: { output_modalities: ["text", "audio"] } },
      { id: "maker/fee", pricing: { ...zero, request: "0.04" }, architecture: { output_modalities: ["text"] } },
      { id: "maker/talk:free", pricing: zero, architecture: { output_modalities: ["text"] } },
      { id: "openrouter/auto", pricing: { prompt: "-1", completion: "-1" }, architecture: { output_modalities: ["text", "image"] } },
    ];
    const { models } = await new OpenAiCompatibleProvider("openrouter", { baseURL: `${server.url}/mixed`, apiKey: KEY }).listModels();
    expect(models.map((m) => [m.id, m.inputPerMillion])).toEqual([["maker/fee", null], ["maker/talk:free", 0], ["openrouter/auto", null]]);
  });
});
