import { describe, expect, test } from "vitest";
import { z } from "zod";
import type { Source } from "@/lib/types";
import { analysisSchema, ballotSchema, toJsonSchema } from "@/orchestration/schemas";
import { extractJson, JsonFieldStream, parseStructured } from "@/providers/json";
import { enforceEvidence } from "@/research/evidence";
import { makeBallot } from "../helpers/make";

const parse = <T,>(raw: string, schema: z.ZodType<T>) => parseStructured(raw, schema, toJsonSchema(schema));

describe("finding the JSON in a reply", () => {
  test.each([
    ["plain", '{"a":1}'],
    ["fenced", '```json\n{"a":1}\n```'],
    ["wrapped in prose", 'Sure! Here it is: {"a":1} Hope that helps {smile}'],
    ["after visible reasoning", '<think>maybe {"a":2}?</think>{"a":1}'],
  ])("%s", (_, raw) => expect(extractJson(raw)).toEqual({ a: 1 }));

  test("braces inside strings do not confuse it", () => {
    expect(extractJson('x {"a":"} \\" {"} y')).toEqual({ a: '} " {' });
  });

  test.each(["", "no json here", '{"a":1', "{broken}"])("rejects %j", (raw) => expect(() => extractJson(raw)).toThrow(SyntaxError));
});

describe("checking a reply against its schema", () => {
  const ballot = makeBallot("APPROVE");

  test("harmless slips are repaired", () => {
    const result = parse(JSON.stringify({ ...ballot, vote: "approve with conditions", confidence: "72%", conditions: "Pay first", ratings: [{ option_id: "A", criterion_id: "cost", score: "14" }], conflict_of_interest: "null" }), ballotSchema);
    expect(result).toMatchObject({ ok: true, data: { vote: "APPROVE_WITH_CONDITIONS", confidence: 0.72, conditions: ["Pay first"], ratings: [{ score: 10 }], conflict_of_interest: null } });
  });

  test("missing content is never invented", () => {
    const { reason: _reason, ...without } = ballot;
    expect(parse(JSON.stringify(without), ballotSchema)).toMatchObject({ ok: false, issues: [expect.stringMatching(/^reason:/)] });
    expect(parse(JSON.stringify({ ...ballot, vote: "MAYBE" }), ballotSchema).ok).toBe(false);
    expect(parse(JSON.stringify({ ...ballot, reason: "   " }), ballotSchema).ok).toBe(false);
  });

  test("a reply that is not an object fails", () => {
    expect(parse("[1,2]", analysisSchema).ok).toBe(false);
    expect(parse('"hello"', analysisSchema).ok).toBe(false);
  });
});

describe("reading the spoken text while it streams", () => {
  const spoken = 'She said "no",\nthen ₹50,000 \\ 🎉 नमस्ते';
  const documents = [
    JSON.stringify({ statement: spoken, other: '"statement":"wrong"' }),
    // The same text with every non-ASCII character escaped, as some providers send it.
    JSON.stringify({ statement: spoken }).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`),
  ];

  test("gives the same text however the stream is cut up", () => {
    for (const document of documents) {
      for (let size = 1; size <= document.length; size++) {
        const field = new JsonFieldStream("statement");
        let out = "";
        for (let i = 0; i < document.length; i += size) out += field.push(document.slice(i, i + size));
        expect(out).toBe(spoken);
      }
    }
  });
});

describe("honesty about sources", () => {
  const source = { ref: "S1", url: "https://www.example.org/report?x=1" } as Source;

  test("a fact without a retrieved source is relabelled", () => {
    const { output, audit } = enforceEvidence(
      { evidence: [
        { claim: "Real", type: "verified_fact", source_ids: ["[s1]"] },
        { claim: "Invented", type: "verified_fact", source_ids: ["S9"] },
        { claim: "Mine", type: "estimate", source_ids: [] },
      ] },
      [source],
    );
    expect(output.evidence).toEqual([
      { claim: "Real", type: "verified_fact", source_ids: ["S1"] },
      { claim: "Invented", type: "unverified_assumption", source_ids: [] },
      { claim: "Mine", type: "estimate", source_ids: [] },
    ]);
    expect(audit).toMatchObject({ downgraded: 1, unknownCitations: 1 });
  });

  test("links nobody retrieved are removed", () => {
    const { output, audit } = enforceEvidence({ a: "See https://example.org/report.", b: ["Also https://made-up.test/page, honest."] }, [source]);
    expect(output).toEqual({ a: "See https://example.org/report.", b: ["Also [link removed: not a retrieved source] honest."] });
    expect(audit.removedLinks).toBe(1);
  });
});
