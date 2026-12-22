import type { Board, Candle, Direction, Instrument, MarketId, ProfileRow, SectorStat, Series, Signal, Zone } from "../types";
import { barDelta, vwapSeries } from "./indicators";
import { orderBlocks } from "./structure";

export const PICKS_PER_SIDE = 20;
const STALE_MS = 90_000;

/** Weights of the composite score. OI weight is redistributed when a market has no open interest. */
export const WEIGHTS = { delta: 0.4, oi: 0.25, vwap: 0.2, rs: 0.15 };

export interface Features {
  deltaRatio: number;
  oiPct: number | null;
  vwapGapPct: number;
  /** Relative strength: percentile of % change mapped to [-1, 1]. */
  rs: number;
}

const fDelta = (x: number) => Math.tanh(x * 3.2);
const fVwap = (gap: number) => Math.tanh(gap / 0.6);
/** Rising OI confirms the move. Falling OI (covering or unwinding) counts for about a third. */
const fOi = (oi: number) => (oi >= 0 ? Math.tanh(oi / 5) : 0.35 * Math.tanh(-oi / 5));

export function compositeScore(f: Features): number {
  const flow = WEIGHTS.delta * fDelta(f.deltaRatio) + WEIGHTS.vwap * fVwap(f.vwapGapPct) + WEIGHTS.rs * f.rs;
  if (f.oiPct === null) return clamp(flow / (1 - WEIGHTS.oi), -1, 1);
  return clamp(flow + Math.sign(flow) * WEIGHTS.oi * fOi(f.oiPct), -1, 1);
}

/** Delta ratio that makes `compositeScore` land on `target`. Used by the simulator only. */
export function deltaForScore(target: number, f: Omit<Features, "deltaRatio">): number {
  const dir = Math.sign(target) || 1;
  const rest = WEIGHTS.vwap * fVwap(f.vwapGapPct) + WEIGHTS.rs * f.rs;
  const need =
    f.oiPct === null
      ? (target * (1 - WEIGHTS.oi) - rest) / WEIGHTS.delta
      : (target - dir * WEIGHTS.oi * fOi(f.oiPct) - rest) / WEIGHTS.delta;
  return Math.atanh(clamp(need, -0.985, 0.985)) / 3.2;
}

export const conviction = (raw: number) => Math.min(99, Math.round(50 + 49 * Math.pow(Math.abs(raw), 0.7)));
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

export function flowTag(dir: Direction, oiPct: number | null): string {
  if (oiPct === null) return dir > 0 ? "BUY PRESSURE" : "SELL PRESSURE";
  if (dir > 0) return oiPct >= 0 ? "LONG BUILD-UP" : "SHORT COVERING";
  return oiPct >= 0 ? "SHORT BUILD-UP" : "LONG UNWINDING";
}

/** Traded volume by price, split into buying and selling using each bar's delta. */
/** Volume by price. `window` limits it to the levels that matter; without it the whole range is used. */
export function volumeProfile(c: Candle[], rows: number, window?: [number, number]): Signal["profile"] {
  let [lo, hi] = window ?? [Infinity, -Infinity];
  if (!window) {
    for (const k of c) {
      if (k.l < lo) lo = k.l;
      if (k.h > hi) hi = k.h;
    }
  }
  if (!(hi > lo)) return { lo, hi: lo, rows: [], max: 0 };
  const out: ProfileRow[] = Array.from({ length: rows }, () => ({ buy: 0, sell: 0 }));
  const step = (hi - lo) / rows;
  for (const k of c) {
    const a = Math.floor((k.l - lo) / step);
    const b = Math.floor((k.h - lo) / step);
    const w = (k.v || 1) / (b - a + 1);
    const buy = w * (0.5 + barDelta(k) / 2);
    for (let i = Math.max(0, a); i <= Math.min(rows - 1, b); i++) {
      out[i].buy += buy;
      out[i].sell += w - buy;
    }
  }
  // Light smoothing: neighbouring price levels trade together.
  const sm = out.map((_, i) => {
    const p = out[Math.max(0, i - 1)];
    const q = out[i];
    const r = out[Math.min(rows - 1, i + 1)];
    return { buy: (p.buy + 2 * q.buy + r.buy) / 4, sell: (p.sell + 2 * q.sell + r.sell) / 4 };
  });
  let max = 0;
  for (const r of sm) max = Math.max(max, r.buy, r.sell);
  return { lo, hi, rows: sm, max };
}

interface Partial0 {
  s: Series;
  pct: number;
  vwap: number;
  deltaRatio: number;
  delta: number;
  vol: number;
}

/** Zones and profile only depend on the bars, and most bars do not change between ticks. */
const derived = new WeakMap<Candle[], { dir: Direction; zones: Zone[]; profile: Signal["profile"] }>();
function derive(c: Candle[], dir: Direction) {
  const hit = derived.get(c);
  if (hit && hit.dir === dir) return hit;
  const zones = orderBlocks(c, dir);
  const made = { dir, zones, profile: volumeProfile(c, 60, profileWindow(c, zones[zones.length - 1])) };
  derived.set(c, made);
  return made;
}

/**
 * Price window of a card: the block, its stop and the last price fill the lower part, because the
 * name plate covers the top.
 */
function profileWindow(c: Candle[], z: Zone | undefined): [number, number] | undefined {
  if (!z) return undefined;
  const px = c[c.length - 1].c;
  const lo = Math.min(z.stop, z.lo, px);
  const hi = Math.max(z.stop, z.hi, px);
  const span = hi - lo || Math.abs(z.t2 - z.stop);
  return [lo - span * 0.22, hi + span * 1.4];
}

/** Turn raw series into the ranked board. Pure: same input, same output. */
export function buildBoard(market: MarketId, series: Series[], now = Date.now()): Board {
  const usable = series.filter((s) => s.candles.length > 0 && s.quote.prevClose > 0 && Number.isFinite(s.quote.ltp));
  const parts: Partial0[] = usable.map((s) => {
    const vw = vwapSeries(s.candles);
    let sv = 0;
    let v = 0;
    for (const k of s.candles) {
      const w = k.v || 1;
      sv += w * barDelta(k);
      v += w;
    }
    return { s, pct: (s.quote.ltp / s.quote.prevClose - 1) * 100, vwap: vw[vw.length - 1], deltaRatio: v ? sv / v : 0, delta: sv, vol: s.quote.volume };
  });
  const n = parts.length;
  const rsOf = midRank(parts.map((p) => p.pct));
  const actOf = midRank(parts.map((p) => p.vol * p.s.quote.ltp));

  const scored = parts.map((p, i) => {
    const gap = ((p.s.quote.ltp - p.vwap) / p.vwap) * 100;
    const raw = compositeScore({ deltaRatio: p.deltaRatio, oiPct: p.s.quote.oiPct, vwapGapPct: gap, rs: rsOf[i] * 2 - 1 });
    return { p, i, raw };
  });
  scored.sort((a, b) => b.raw - a.raw);

  const bullN = scored.filter((x) => x.raw >= 0).length;
  const bearN = n - bullN;
  const signals: Signal[] = scored.map(({ p, i, raw }, pos) => {
    const dir: Direction = raw >= 0 ? 1 : -1;
    const rank = dir > 0 ? pos + 1 : n - pos;
    const { zones, profile } = derive(p.s.candles, dir);
    const zone = zones[zones.length - 1] ?? null;
    const conv = conviction(raw);
    const risk = zone ? Math.abs(zone.mid - zone.stop) : 0;
    return {
      id: p.s.inst.id,
      inst: p.s.inst,
      ltp: p.s.quote.ltp,
      prevClose: p.s.quote.prevClose,
      chg: p.s.quote.ltp - p.s.quote.prevClose,
      pct: p.pct,
      volume: p.vol,
      dir,
      raw,
      conv,
      dots: clamp(Math.ceil((conv - 50) / 10), 1, 5),
      pctile: ((n - pos - 0.5) / n) * 100,
      rank,
      sideCount: dir > 0 ? bullN : bearN,
      oiPct: p.s.quote.oiPct,
      delta: p.delta,
      deltaRatio: p.deltaRatio,
      vwap: p.vwap,
      tag: flowTag(dir, p.s.quote.oiPct),
      zones,
      zone,
      rr: zone && risk ? Math.abs(zone.t2 - zone.mid) / risk : 0,
      riskPct: zone ? (risk / zone.mid) * 100 : 0,
      activity: actOf[i],
      profile,
      candles: p.s.candles,
      pick: rank <= Math.min(PICKS_PER_SIDE, dir > 0 ? bullN : bearN),
      stale: now - p.s.quote.ts > STALE_MS,
    };
  });

  let t0 = Infinity;
  let t1 = -Infinity;
  for (const s of signals) {
    t0 = Math.min(t0, s.candles[0].t);
    t1 = Math.max(t1, s.candles[s.candles.length - 1].t);
  }
  return {
    market,
    signals,
    bulls: signals.filter((s) => s.dir > 0),
    bears: signals.filter((s) => s.dir < 0).reverse(),
    sectors: sectorStats(signals),
    byId: new Map(signals.map((s) => [s.id, s])),
    t0,
    t1,
    builtAt: now,
  };
}

function sectorStats(signals: Signal[]): SectorStat[] {
  const m = new Map<string, { sum: number; adv: number; n: number }>();
  for (const s of signals) {
    const e = m.get(s.inst.sector) ?? { sum: 0, adv: 0, n: 0 };
    e.sum += s.pct;
    e.n++;
    if (s.pct >= 0) e.adv++;
    m.set(s.inst.sector, e);
  }
  return [...m.entries()].map(([name, e]) => ({ name, pct: e.sum / e.n, adv: e.adv, total: e.n })).sort((a, b) => b.pct - a.pct);
}

/** Mid-rank percentile in [0, 1] for each value. */
export function midRank(values: number[]): number[] {
  const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(values.length);
  order.forEach(([, i], r) => (out[i] = (r + 0.5) / values.length));
  return out;
}

export type { Instrument };
