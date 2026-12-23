import { describe, expect, test } from "vitest";
import { castVote, checkEvidence, finaliseVerdict, tallyVotes } from "@/voting";
import { makeBallot, makeVerdict, makeVote } from "../helpers/make";

const context = { optionIds: ["A", "B"], highStakes: false };

describe("counting votes", () => {
  test("counts, majority and minority", () => {
    const tally = tallyVotes([makeVote("a", "APPROVE"), makeVote("b", "APPROVE_WITH_CONDITIONS"), makeVote("c", "APPROVE"), makeVote("d", "REJECT")]);
    expect(tally.counts).toEqual({ APPROVE: 2, APPROVE_WITH_CONDITIONS: 1, REJECT: 1, NEED_MORE_INFORMATION: 0 });
    expect(tally).toMatchObject({ plurality: "APPROVE", hasMajority: false, unanimous: false, meanConfidence: 0.7 });
    // Conditional approval is the same side as approval, so only the rejection is a minority opinion.
    expect(tally.minority.map((v) => v.agentId)).toEqual(["d"]);
  });

  test("a tie has no winner and no minority", () => {
    const tally = tallyVotes([makeVote("a", "APPROVE"), makeVote("b", "REJECT")]);
    expect(tally).toMatchObject({ plurality: null, hasMajority: false, minority: [] });
  });

  test("no votes at all is handled", () => expect(tallyVotes([])).toMatchObject({ plurality: null, unanimous: false, meanConfidence: 0 }));

  test("conflicts of interest are kept, and 'none' is not a conflict", () => {
    expect(castVote("a", makeBallot("APPROVE", { conflict_of_interest: "None." }), ["A"], null).conflictOfInterest).toBeNull();
    expect(castVote("a", makeBallot("APPROVE", { conflict_of_interest: "I favour selling." }), ["A"], "Role is to sell.").conflictOfInterest).toBe("Role is to sell. I favour selling.");
    expect(castVote("a", makeBallot("APPROVE", { preferred_option_id: "Z" }), ["A"], null).preferredOptionId).toBeNull();
  });
});

describe("when the evidence is too weak", () => {
  test.each([
    ["half want more information", [makeVote("a", "APPROVE"), makeVote("b", "NEED_MORE_INFORMATION")]],
    ["confidence is very low", [makeVote("a", "APPROVE", 0.2), makeVote("b", "APPROVE", 0.3)]],
    ["only one member voted", [makeVote("a", "APPROVE")]],
  ])("%s: the verdict becomes 'need more information' whatever the Chairman wrote", (_, votes) => {
    const tally = tallyVotes(votes);
    expect(checkEvidence(tally).sufficient).toBe(false);
    const verdict = finaliseVerdict(makeVerdict({ outcome: "PROCEED" }), tally, context);
    expect(verdict).toMatchObject({ outcome: "NEED_MORE_INFORMATION", proposed_outcome: "PROCEED" });
    expect(verdict.guard_note).toMatch(/evidence rule/);
  });
});

describe("the Chairman's synthesis", () => {
  const votes = [makeVote("a", "APPROVE"), makeVote("b", "APPROVE"), makeVote("c", "REJECT")];

  test("may depart from the majority, but must say so", () => {
    const silent = finaliseVerdict(makeVerdict({ outcome: "DO_NOT_PROCEED" }), tallyVotes(votes), context);
    expect(silent).toMatchObject({ outcome: "DO_NOT_PROCEED", departs_from_majority: true, guard_note: null });
    expect(silent.majority_note).toMatch(/gave no separate reason/);
    expect(finaliseVerdict(makeVerdict({ outcome: "DO_NOT_PROCEED", majority_note: "The risk is fatal." }), tallyVotes(votes), context).majority_note).toBe("The risk is fatal.");
  });

  test("adding conditions to an approval is not a departure", () => {
    expect(finaliseVerdict(makeVerdict({ outcome: "PROCEED_WITH_CONDITIONS", majority_note: "x" }), tallyVotes(votes), context)).toMatchObject({ departs_from_majority: false, majority_note: null });
  });

  test("dissent the Chairman left out is added from the ballot", () => {
    expect(finaliseVerdict(makeVerdict(), tallyVotes(votes), context).dissent).toEqual([expect.objectContaining({ agent_id: "c", opinion: "Because REJECT." })]);
    const reported = makeVerdict({ dissent: [{ agent_id: "c", opinion: "No.", why_it_matters: "Money." }, { agent_id: "ghost", opinion: "Boo.", why_it_matters: "None." }] });
    expect(finaliseVerdict(reported, tallyVotes(votes), context).dissent.map((d) => d.agent_id)).toEqual(["c"]);
  });

  test("an option that does not exist is not recommended", () => expect(finaliseVerdict(makeVerdict({ recommended_option_id: "Z" }), tallyVotes(votes), context).recommended_option_id).toBeNull());

  test("high stakes always ask for a human check", () => {
    expect(finaliseVerdict(makeVerdict(), tallyVotes(votes), { ...context, highStakes: true }).human_verification).toHaveLength(1);
    expect(finaliseVerdict(makeVerdict(), tallyVotes(votes), context).human_verification).toEqual([]);
  });
});
