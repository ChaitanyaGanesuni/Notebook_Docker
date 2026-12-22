import { describe, expect, it } from "vitest";
import { buildSession, SimClock } from "@/lib/sim/session";
import { buildBoard } from "@/lib/analytics/signal";
import { simHistory } from "@/lib/sim/history";
import { MARKET_IDS, UNIVERSE } from "@/lib/markets";
import { TIMEFRAMES } from "@/lib/types";

const NOW = Date.parse("2026-12-11T06:54:00Z");
const board = buildBoard("NSE", buildSession("NSE", NOW), NOW);
const names = (l: { inst: { symbol: string } }[], n = 20) => l.slice(0, n).map((s) => s.inst.symbol);

describe("simulated NSE session", () => {
  it("matches the headline counts in the reference", () => {
    expect(UNIVERSE.NSE).toHaveLength(212);
    expect(board.bulls).toHaveLength(114);
    expect(board.bears).toHaveLength(98);
  });

  it("ranks the same picks in the same order as the reference", () => {
    expect(names(board.bulls)).toEqual(["SWIGGY", "TMPV", "BSE", "FORCEMOT", "JUBLFOOD", "JSWENERGY", "NTPC", "PERSISTENT", "KALYANKJIL", "CIPLA", "CROMPTON", "COALINDIA", "AUROPHARMA", "INOXWIND", "SOLARINDS", "BIOCON", "SAGILITY", "COFORGE", "TATAELXSI", "APOLLOHOSP"]);
    expect(names(board.bears)).toEqual(["PATANJALI", "UJJIVANSFB", "PIIND", "CDSL", "CANBK", "PNB", "GAIL", "AUBANK", "FEDERALBNK", "PETRONET", "INDIANB", "MAHABANK", "PIDILITIND", "UNIONBANK", "BANKINDIA", "IOC", "BANDHANBNK", "MAXHEALTH", "PREMIERENE", "PRESTIGE"]);
  });

  it("lands on the reference prices, percentiles and flow tags", () => {
    const s = board.byId.get("NSE:SWIGGY")!;
    expect(s.ltp).toBe(216.59);
    expect(s.pct).toBeCloseTo(12.34, 1);
    expect(s.pctile.toFixed(1)).toBe("99.8");
    expect(s.tag).toBe("LONG BUILD-UP");
    expect(Math.abs(s.delta - 616000) / 616000).toBeLessThan(0.02);
    expect(board.byId.get("NSE:JSWENERGY")!.tag).toBe("SHORT COVERING");
    const p = board.byId.get("NSE:PATANJALI")!;
    expect(p.pctile.toFixed(1)).toBe("0.2");
    expect(p.tag).toBe("SHORT BUILD-UP");
  });

  it("orders sectors like the reference rail", () => {
    expect(board.sectors[0].name).toBe("NEW-AGE");
    expect(board.sectors.at(-1)!.name).toBe("CHEM");
    expect(board.sectors.at(-1)!.pct).toBeCloseTo(-2.62, 1);
    expect(board.sectors).toHaveLength(22);
  });
});

describe("structure and history invariants", () => {
  it("keeps stop, zone and targets on the correct sides for every signal in every market", () => {
    for (const m of MARKET_IDS) {
      const b = buildBoard(m, buildSession(m, NOW), NOW);
      expect(b.signals.length).toBe(UNIVERSE[m].length);
      for (const s of b.signals) {
        const z = s.zone!;
        expect(z, s.id).toBeTruthy();
        expect(z.dir * (z.mid - z.stop), s.id).toBeGreaterThan(0);
        expect(z.dir * (z.t1 - s.ltp), s.id).toBeGreaterThan(0);
        expect(z.dir * (z.t2 - z.t1), s.id).toBeGreaterThan(0);
        expect(s.rr).toBeGreaterThan(0);
        expect(Number.isFinite(s.profile.max)).toBe(true);
      }
    }
  });

  it("produces well-formed, ascending candles on every timeframe that end at the last price", () => {
    for (const m of MARKET_IDS) {
      const s = buildSession(m, NOW)[0];
      for (const tf of TIMEFRAMES) {
        const c = simHistory(s, tf);
        expect(c.length, `${m} ${tf}`).toBeGreaterThan(20);
        for (let i = 0; i < c.length; i++) {
          expect(c[i].h, `${m} ${tf} ${i}`).toBeGreaterThanOrEqual(Math.max(c[i].o, c[i].c));
          expect(c[i].l).toBeLessThanOrEqual(Math.min(c[i].o, c[i].c));
          if (i) expect(c[i].t, `${m} ${tf} ${i}`).toBeGreaterThan(c[i - 1].t);
        }
        expect(c.at(-1)!.c).toBe(s.quote.ltp);
      }
    }
  });

  it("advances without drifting away from its anchor", () => {
    const series = buildSession("NSE", NOW);
    const clock = new SimClock(series, "NSE", NOW);
    let out = series;
    for (let i = 1; i <= 900; i++) out = clock.tick(NOW + i * 1000);
    for (const s of out) {
      const a = series.find((x) => x.inst.id === s.inst.id)!;
      expect(Math.abs(s.quote.ltp / a.quote.ltp - 1)).toBeLessThan(0.01);
      expect(s.candles.length).toBe(a.candles.length + 3);
    }
  });
});

it("a session with only its first bars still builds a finite board", () => {
  const session = buildSession("NSE");
  for (const bars of [1, 2, 3]) {
    const board = buildBoard("NSE", session.map((s) => ({ ...s, candles: s.candles.slice(0, bars) })));
    expect(board.signals).toHaveLength(session.length);
    for (const s of board.signals) for (const v of [s.raw, s.conv, s.vwap, s.pct, s.activity, s.profile.max]) expect(Number.isFinite(v)).toBe(true);
  }
});
