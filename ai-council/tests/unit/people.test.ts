import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { systemPrompt } from "@/agents/prompts";
import { BUILT_IN_AGENTS } from "@/agents/registry";
import { addressed } from "@/lib/addressed";
import { shortName } from "@/lib/format";

const root = path.resolve(import.meta.dirname, "../..");
const files = (dir: string): string[] => readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`]));

describe("the people on the council", () => {
  test("every built-in expert is a named person with a way of thinking, a voice and sources", () => {
    expect(BUILT_IN_AGENTS).toHaveLength(16);
    for (const { name, person, voice } of BUILT_IN_AGENTS) {
      expect(name.split(" ").length, name).toBeGreaterThan(1);
      expect(person!.principles.length, name).toBeGreaterThanOrEqual(4);
      expect(person!.lens, name).toMatch(/\?$/);
      expect(voice!.manner.length, name).toBeGreaterThanOrEqual(3);
      expect(voice!.rhythm.length, name).toBeGreaterThanOrEqual(2);
      expect(person!.sources.length, name).toBeGreaterThanOrEqual(3);
      for (const url of [...person!.sources, ...person!.phrases].map((s) => new URL(s.url))) expect(url.protocol, name).toBe("https:");
    }
  });

  test("first names are unique, because members call each other by them", () => {
    const names = BUILT_IN_AGENTS.map((a) => shortName(a.name));
    expect(new Set(names).size).toBe(names.length);
  });

  test("the prompt plays the part without claiming to be the person", () => {
    for (const agent of BUILT_IN_AGENTS) {
      const prompt = systemPrompt(agent);
      expect(prompt).toContain(`${agent.name} takes no part in this meeting`);
      expect(prompt).toContain(`never claim to be the real ${agent.name}`);
      expect(prompt).toContain("Do not invent memories");
      for (const line of agent.voice!.manner) expect(prompt).toContain(line);
      for (const phrase of agent.person!.phrases) expect(prompt).toContain(phrase.text);
      expect(agent.limitations.join(" ")).toContain("AI simulation");
    }
  });

  test("an expert the user made gets no borrowed voice and may not pose as a real person", () => {
    const prompt = systemPrompt({ ...BUILT_IN_AGENTS[1], id: "agt_x", name: "Asha", custom: true, person: null, voice: null });
    expect(prompt).not.toContain("takes no part in this meeting");
    expect(prompt).toMatch(/never claim to be/i);
  });

  test("the sample puts none of the real quotations in anyone's mouth", () => {
    const script = readFileSync(path.join(root, "src/providers/demo-script.ts"), "utf8").toLowerCase();
    for (const agent of BUILT_IN_AGENTS) for (const phrase of agent.person!.phrases) expect(script).not.toContain(phrase.text.toLowerCase());
  });

  test("the invented names of the first version are gone", () => {
    const old = /\b(Meridian|Atlas|Ledger|Keystone|Sentinel|Tempo|Prism|Gadfly)\b/;
    const left = [...files("src"), ...files("public")].filter((f) => /\.(tsx?|html|js|json)$/.test(f) && old.test(readFileSync(path.join(root, f), "utf8")));
    expect(left).toEqual([]);
  });
});

describe("who a speaker is addressing", () => {
  const people = [
    { id: "kunal", name: "Kunal Shah", person: {} as never },
    { id: "warren", name: "Warren Buffett", person: {} as never },
    { id: "auditor", name: "The Auditor", person: null },
  ];
  test("the last name mentioned counts, never the speaker's own", () => {
    expect(addressed("Kunal, that is easy. And Warren, read it again.", people, "x")).toBe("warren");
    expect(addressed("Warren here. Kunal has a point.", people, "warren")).toBe("kunal");
    expect(addressed("Nobody in particular.", people, "x")).toBeNull();
  });
  test("a name inside another word, or the first word of a custom name, does not count", () => {
    expect(addressed("Warrenville is far. The plan holds.", people, "x")).toBeNull();
    expect(addressed("I ask The Auditor.", people, "x")).toBe("auditor");
  });
});
