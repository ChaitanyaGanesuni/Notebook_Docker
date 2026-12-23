/**
 * A rough forecast of one meeting, shown before any money is spent.
 * Token figures are planning averages, not measurements, so the screen that
 * shows them says "about".
 */
export interface MeetingEstimate {
  calls: number;
  inputTokens: number;
  outputTokens: number;
}

export function estimateMeeting(input: { members: number; rounds: number; research: boolean }): MeetingEstimate {
  const { members, research } = input;
  const debateRounds = Math.max(1, input.rounds - 1);
  const base = 2_200 + (research ? 5_000 : 0);
  const openings = members * 750;
  const turn = 450;

  let calls = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  const add = (count: number, inputEach: number, outputEach: number) => {
    calls += count;
    inputTokens += count * inputEach;
    outputTokens += count * outputEach;
  };
  add(members, base, 2_600);
  add(1, base + openings, 1_800);
  for (let round = 1; round <= debateRounds; round++) {
    const spokenBefore = (round - 1) * members * turn;
    add(members, base + openings + spokenBefore + ((members - 1) / 2) * turn, 1_700);
  }
  const transcript = debateRounds * members * turn;
  add(Math.ceil(members / 2), base + openings + transcript, 1_400);
  add(1, base + openings + transcript, 1_800);
  add(members, base + openings + transcript + 700, 2_200);
  add(1, base + openings + transcript + members * 200 + 900, 4_500);
  return { calls, inputTokens: Math.round(inputTokens), outputTokens: Math.round(outputTokens) };
}

export function estimateCost(estimate: MeetingEstimate, price: { inputPerMillion: number; outputPerMillion: number }): number {
  return (estimate.inputTokens * price.inputPerMillion + estimate.outputTokens * price.outputPerMillion) / 1_000_000;
}
