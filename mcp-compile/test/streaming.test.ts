import assert from "node:assert/strict";
import { chmodSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ask, type AskEvent } from "../src/ai/ask.ts";
import { askClaude } from "../src/ai/claude.ts";
import { partialJson } from "../src/ai/partial.ts";
import { compile } from "../src/compile.ts";
import type { BuildEvent } from "../src/events.ts";
import { fixture, options, quiet, tempDir } from "./helpers.ts";

/** A stand-in for `claude` that writes its answer a few characters at a time, as the real one does with partial messages. */
function streamingClaude(body: string): void {
  const file = path.join(tempDir(), "claude");
  writeFileSync(file, `#!/usr/bin/env node
const say = (value) => console.log(JSON.stringify(value));
const stream = (value, size = 7) => {
  say({ type: "stream_event", event: { type: "content_block_start", content_block: { type: "tool_use", name: "StructuredOutput" } } });
  for (const partial_json of JSON.stringify(value).match(new RegExp(".{1," + size + "}", "gs"))) say({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "input_json_delta", partial_json } } });
};
// Only streams when asked to, like the real one.
const reply = (value) => { if (process.argv.includes("stream-json")) stream(value); say({ type: "result", is_error: false, structured_output: value, total_cost_usd: 0 }); };
let prompt = "";
process.stdin.on("data", (chunk) => prompt += chunk).on("end", () => {
${body}
});
`);
  chmodSync(file, 0o755);
  process.env.CLAUDE_BIN = file;
}

test("partial JSON: every prefix gives what is known so far, and never throws", () => {
  const value = { tools: [{ tool: "a\"b\\", text: "caf\u00e9 \n \u2028 {[,", n: -12.5e3, ok: true, none: null, list: [1, [], {}] }, { tool: "c" }], __proto__x: 1 };
  const text = JSON.stringify(value, null, 1).replace("é", "\\u00e9");
  let longest = 0;
  for (let end = 0; end <= text.length; end++) {
    const so_far = partialJson(text.slice(0, end));
    const said = so_far?.tools?.[0]?.text ?? "";
    assert.ok(value.tools[0]!.text!.startsWith(said), `"${said}" is not a prefix`);
    assert.ok(said.length >= longest, "text only grows");
    longest = said.length;
  }
  assert.deepEqual(partialJson(text), value);
  assert.deepEqual(partialJson('{"n":12'), {}, "a number that may have more digits is left out");
  assert.equal(partialJson(""), undefined);
  assert.equal(Object.getPrototypeOf(partialJson('{"__proto__":{"evil":1}}')), Object.prototype);
});

test("claude: partial answers are passed on, and a rejected first try is dropped", async () => {
  streamingClaude(`stream({ word: "wrong" }); reply({ word: "right answer" });`);
  const seen: string[] = [];
  const answer = await askClaude<{ word: string }>("s", "p", {}, {}, (soFar) => soFar.word && seen.push(soFar.word));
  assert.deepEqual(answer, { word: "right answer" });
  const second = seen.findIndex((word) => word.startsWith("r"));
  assert.ok(second > 0 && seen.slice(second).every((word) => "right answer".startsWith(word)));
  assert.equal(seen.at(-1), "right answer");
});

test("build events: picks, words and routing decisions arrive as Claude makes them", async () => {
  streamingClaude(`
    const schema = JSON.parse(process.argv[process.argv.indexOf("--json-schema") + 1]).properties;
    if (schema.service) return reply({ service: "sink", instructions: "i", tools: [{ operation: 0, name: "read_file" }, { operation: 99, name: "invented" }, { operation: 1, name: "second" }] });
    if (schema.requests) return reply({ requests: [{ operation: 0, message: "open the readme" }, { operation: 1, message: "another one" }] });
    if (schema.choices) return reply({ choices: [{ message: 1, tool: "sink_read_file" }, { message: 0, tool: "none" }, { message: 7, tool: "sink_read_file" }] });
    const names = [...prompt.matchAll(/^### (\\S+)/gm)].map((match) => match[1]);
    reply({ tools: [...names, "sink_made_up"].map((tool) => ({ tool, title: "T", summary: "Reads a file called " + tool, useWhen: "the user wants it", insteadUse: [], arguments: [], exampleArguments: {} })) });
  `);
  const events: BuildEvent[] = [];
  const result = await compile(options({ source: fixture("kitchen-sink.yaml"), out: path.join(tempDir(), "out"), ai: true }), { ...quiet, emit: (event) => void events.push(event) });
  const of = <T extends BuildEvent["type"]>(type: T) => events.filter((event): event is Extract<BuildEvent, { type: T }> => event.type === type);

  const [chosen] = of("chosen");
  assert.deepEqual(of("picked").map(({ endpoint }) => endpoint), chosen!.tools.slice(0, 2).map(({ endpoint }) => endpoint), "only real operations, once each");
  assert.ok(events.findIndex(({ type }) => type === "picked") < events.indexOf(chosen!));

  for (const { name } of chosen!.tools) {
    const pieces = of("writing").filter(({ tool }) => tool === name);
    assert.ok(pieces.length > 3 && pieces[0]!.fresh && pieces.slice(1).every(({ fresh }) => !fresh));
    assert.equal(pieces.map(({ text }) => text).join(""), `Reads a file called ${name} Use when the user wants it`);
  }
  assert.ok(!of("writing").some(({ tool }) => tool === "sink_made_up"));

  const name = chosen!.tools[0]!.name;
  assert.deepEqual(of("decided").map(({ request, chose }) => [request, chose]), [["open the readme", name], ["another one", "none"]], "each decided once; unknown messages dropped");
  assert.deepEqual([result.routing!.total, result.routing!.correct], [2, 1]);
});

test("ask: calls are announced early and the answer streams", async () => {
  streamingClaude(`
    say({ type: "stream_event", event: { type: "content_block_start", content_block: { type: "tool_use", id: "1", name: "mcp__api__read_file" } } });
    say({ type: "assistant", message: { content: [{ type: "tool_use", id: "1", name: "mcp__api__read_file", input: { path: "a" } }] } });
    say({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "1", content: "hello" }] } });
    for (const text of ["It says ", "hello."]) say({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text } } });
    say({ type: "result", is_error: false, result: "It says hello." });
  `);
  const events: AskEvent[] = [];
  await ask(tempDir(), "what does it say?", [], {}, (event) => events.push(event));
  assert.deepEqual(events.map(({ type }) => type), ["calling", "tool", "result", "text", "text", "answer"]);
  assert.equal(events[0]!.name, "read_file");
  assert.equal(events.filter(({ type }) => type === "text").map(({ text }) => text).join(""), events.at(-1)!.text);
});
