import { describe, expect, it } from "vitest";
import { compareWords, inkTime } from "./InkText";

const of = (side: { text: string; kind: string }[], kind: string) => side.filter((p) => p.kind === kind).map((p) => p.text.trim());

describe("compareWords", () => {
  it("marks removed and added words, ignoring case and punctuation", () => {
    const d = compareWords("um send it to Priya", "Please send it to Priya.");
    expect(of(d.before, "gone")).toEqual(["um"]);
    expect(of(d.after, "new")).toEqual(["Please"]);
    expect(of(d.after, "same")).toEqual(["send it to Priya."]);
  });
  it("loses no words and compares Indic scripts", () => {
    const [a, b] = ["कल मीटिंग दस बजे है", "कल मीटिंग ग्यारह बजे है।"];
    const d = compareWords(a, b);
    expect(d.before.map((p) => p.text).join("")).toBe(a);
    expect(d.after.map((p) => p.text).join("")).toBe(b);
    expect(of(d.before, "gone")).toEqual(["दस"]);
  });
  it("handles an empty side", () => {
    expect(compareWords("", "one two").after).toEqual([{ text: "one two", kind: "new" }]);
    expect(compareWords("", "")).toEqual({ before: [], after: [] });
  });
  it("shows very long texts without marks", () => {
    const long = "word ".repeat(2100);
    expect(compareWords(long, long + "end").after).toHaveLength(1);
  });
});

it("reveals a long text as fast as a page", () => {
  expect(inkTime("word ".repeat(5000))).toBe(1650);
});
