import { describe, expect, test } from "vitest";
import { BUILT_IN_SPECIALISTS } from "@/agents/registry";
import { councilProblem, selectCouncil } from "@/agents/selection";
import { CATEGORIES, DOMAINS, type Domain } from "@/lib/types";
import { makeBrief } from "../helpers/make";

const candidates = [...BUILT_IN_SPECIALISTS];
const need = (...pairs: [Domain, number][]) => pairs.map(([domain, importance]) => ({ domain, importance, why: `This case turns on ${domain}.` }));
const pick = (brief: Parameters<typeof makeBrief>[0], size?: number) => selectCouncil({ brief: makeBrief(brief), candidates, size }).members;
const ids = (brief: Parameters<typeof makeBrief>[0], size?: number) => pick(brief, size).map((m) => m.agentId);

describe("choosing the council", () => {
  test("different problems get different experts", () => {
    const software = ids({ category: "software_engineering", required_expertise: need(["technology", 5], ["execution", 4]) });
    const business = ids({ category: "entrepreneurship", required_expertise: need(["market", 5], ["finance", 5]) });
    expect(software).toContain("technical_architect");
    expect(business).not.toContain("technical_architect");
    expect(business).toEqual(expect.arrayContaining(["market_researcher", "financial_analyst"]));
  });

  test("complexity and stakes set the size, within three to seven", () => {
    expect(ids({ complexity: "low", stakes: "low" })).toHaveLength(3);
    expect(ids({ complexity: "moderate", stakes: "medium" })).toHaveLength(5);
    expect(ids({ complexity: "high", stakes: "high" })).toHaveLength(7);
    expect(ids({}, 99)).toHaveLength(7);
    expect(ids({}, 1)).toHaveLength(3);
  });

  test("the Devil's Advocate sits whenever four or more meet or the stakes are high", () => {
    for (const category of CATEGORIES) {
      for (const domain of DOMAINS) {
        for (const complexity of ["low", "moderate", "high"] as const) {
          for (const stakes of ["low", "high"] as const) {
            const council = ids({ category, complexity, stakes, required_expertise: need([domain, 5]) });
            expect(new Set(council).size).toBe(council.length);
            expect(council.length).toBeGreaterThanOrEqual(3);
            expect(council.length).toBeLessThanOrEqual(7);
            if (council.length >= 4 || stakes === "high") expect(council).toContain("devils_advocate");
          }
        }
      }
    }
  });

  test("the same brief always gives the same council", () => {
    const brief = { category: "marketing" as const, required_expertise: need(["marketing", 5], ["customer", 4]) };
    expect(pick(brief)).toEqual(pick(brief));
  });

  test("each member gets a reason, and members sharing a strength are explained differently", () => {
    const members = pick({ category: "entrepreneurship", required_expertise: need(["market", 5], ["finance", 4], ["strategy", 4], ["execution", 3]) });
    for (const m of members) expect(m.reason.length).toBeGreaterThan(10);
    expect(new Set(members.map((m) => m.reason)).size).toBe(members.length);
  });

  test("two people who share a seat are never chosen together, and the one known for the topic gets it", () => {
    const seat = new Map(candidates.map((c) => [c.id, c.seat]));
    for (const category of CATEGORIES) {
      for (const domain of DOMAINS) {
        const council = ids({ category, complexity: "high", stakes: "high", required_expertise: need([domain, 5]) });
        const seats = council.map((id) => seat.get(id));
        expect(new Set(seats).size).toBe(seats.length);
      }
    }
    expect(ids({ category: "incident" })).toContain("werner_vogels");
    expect(ids({ category: "software_engineering" })).toContain("technical_architect");
  });

  test("a hand-edited council is checked", () => {
    const known = new Set(candidates.map((c) => c.id));
    expect(councilProblem(["strategist", "risk_analyst", "financial_analyst"], known)).toBeNull();
    expect(councilProblem(["strategist", "risk_analyst"], known)).toMatch(/at least 3/);
    expect(councilProblem(["strategist", "strategist", "risk_analyst"], known)).toMatch(/twice/);
    expect(councilProblem(["strategist", "risk_analyst", "nobody"], known)).toMatch(/nobody/);
    expect(councilProblem([...known].slice(0, 8), known)).toMatch(/at most 7/);
  });
});
