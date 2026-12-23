import { describe, expect, test } from "vitest";
import { DEFAULT_CRITERIA, scoreOptions } from "@/scoring";
import { makeBallot } from "../helpers/make";

const criteria = [
  { id: "cost", label: "Cost", guide: "Cheap is high.", weight: 3 },
  { id: "impact", label: "Impact", guide: "Big is high.", weight: 1 },
];
const options = ["A", "B"].map((id) => ({ id: id as "A" | "B", title: `Option ${id}`, summary: "s", key_tradeoff: "k", estimated_cost: "0" }));
const rate = (agentId: string, ...ratings: [string, string, number][]) => ({ agentId, ballot: makeBallot("APPROVE", { ratings: ratings.map(([option_id, criterion_id, score]) => ({ option_id, criterion_id, score })) }) });

describe("scoring the options", () => {
  test("weights the average of the members' ratings", () => {
    const board = scoreOptions(options, [rate("x", ["A", "cost", 8], ["A", "impact", 4], ["B", "cost", 2], ["B", "impact", 10]), rate("y", ["A", "cost", 6], ["A", "impact", 4])], criteria);
    // A: (7 x 3 + 4 x 1) / 4 = 6.25. B: (2 x 3 + 10) / 4 = 4.
    expect(board.options[0].total).toBeCloseTo(6.25, 0);
    expect(board.options[1].total).toBe(4);
    expect(board.leaderId).toBe("A");
    expect(board.options[0].criteria[0]).toEqual({ criterionId: "cost", mean: 7, raters: 2 });
  });

  test("changing the weights changes the winner", () => {
    const ballots = [rate("x", ["A", "cost", 9], ["A", "impact", 2], ["B", "cost", 2], ["B", "impact", 9])];
    expect(scoreOptions(options, ballots, criteria).leaderId).toBe("A");
    expect(scoreOptions(options, ballots, [{ ...criteria[0], weight: 0 }, { ...criteria[1], weight: 5 }]).leaderId).toBe("B");
  });

  test("ratings for things that do not exist are ignored and counted", () => {
    const board = scoreOptions(options, [rate("x", ["A", "cost", 5], ["Q", "cost", 9], ["A", "charm", 9])], criteria);
    expect(board).toMatchObject({ ignoredRatings: 2, leaderId: "A" });
    expect(board.options[1].total).toBeNull();
  });

  test("a missing criterion is left out instead of counting as zero", () => expect(scoreOptions(options, [rate("x", ["A", "cost", 8])], criteria).options[0].total).toBe(8));

  test("disagreement shows as spread", () => {
    expect(scoreOptions(options, [rate("x", ["A", "cost", 10]), rate("y", ["A", "cost", 2])], criteria).options[0].spread).toBe(4);
  });

  test("the seven standard criteria are there, named so that higher is always better", () => {
    expect(DEFAULT_CRITERIA.map((c) => c.id)).toEqual(expect.arrayContaining(["cost", "feasibility", "impact", "risk", "simplicity", "speed", "scalability"]));
  });
});
