import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { INDICES, MARKET_IDS, UNIVERSE } from "@/lib/markets";

const FILE = fileURLToPath(new URL("../../backend/src/main/resources/universe.json", import.meta.url));

const expected = {
  markets: Object.fromEntries(MARKET_IDS.map((m) => [m, UNIVERSE[m].map((i) => i.symbol)])),
  indices: INDICES.map((i) => ({ id: i.id, market: i.market })),
};

test("the gateway serves the same instruments as the dashboard", () => {
  // `npm run sync:universe` rewrites the gateway's copy after the lists here change.
  if (process.env.UPDATE_UNIVERSE) writeFileSync(FILE, JSON.stringify(expected, null, 1) + "\n");
  expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(expected);
});

test("no market lists a symbol twice", () => {
  for (const m of MARKET_IDS) expect(new Set(UNIVERSE[m].map((i) => i.symbol)).size).toBe(UNIVERSE[m].length);
});
