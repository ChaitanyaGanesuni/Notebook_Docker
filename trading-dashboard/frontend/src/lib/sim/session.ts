import type { Candle, Instrument, MarketId, Series } from "../types";
import { MARKETS, UNIVERSE, marketClock, zonedEpoch } from "../markets";
import { deltaForScore, midRank } from "../analytics/signal";
import { vwapSeries } from "../analytics/indicators";
import { REFERENCE, REFERENCE_BULLS, REFERENCE_SECTORS } from "./reference";
import { rng, type Rng } from "./rng";

/**
 * Deterministic simulated trading session.
 *
 * This exists so the board is usable without a data licence. Everything it produces is tagged
 * SIMULATED in the UI. It is not a forecast and it is not derived from real quotes.
 */
export const BAR = 300; // 5-minute bars

interface Spec {
  inst: Instrument;
  pct: number;
  ltp: number;
  prevClose: number;
  raw: number;
  oi: number | null;
  delta?: number;
  path?: [number, number][];
}

/** Session date used by the simulator: today, or the last weekday for markets that close. */
export function simDate(market: MarketId, now = Date.now()): string {
  const def = MARKETS[market];
  for (let back = 0; back < 7; back++) {
    const c = marketClock(def.tz, now - back * 86_400_000);
    if (def.days.includes(c.weekday)) return c.date;
  }
  return marketClock(def.tz, now).date;
}

function specs(market: MarketId): Spec[] {
  const def = MARKETS[market];
  const ref = market === "NSE" ? REFERENCE : {};
  const list = UNIVERSE[market];
  const vol = market === "FOREX" ? 0.28 : market === "CRYPTO" ? 1.9 : market === "COMMODITY" ? 1.0 : 0.95;

  const draft = list.map((inst) => {
    const r = rng(`${inst.id}:pct`);
    const fixed = ref[inst.symbol];
    return { inst, r, fixed, pct: fixed ? fixed.pct : 0 };
  });

  // Percent changes: sector mean plus idiosyncratic noise, with the sector average pinned.
  const sectors = new Map<string, typeof draft>();
  for (const d of draft) sectors.set(d.inst.sector, [...(sectors.get(d.inst.sector) ?? []), d]);
  for (const [name, members] of sectors) {
    const target = market === "NSE" ? REFERENCE_SECTORS[name] : rng(`${market}:${name}`).gauss() * vol * 0.45;
    const free = members.filter((m) => !m.fixed);
    if (!free.length) continue;
    const need = target * members.length - members.reduce((a, m) => a + (m.fixed?.pct ?? 0), 0);
    const noise = free.map((m) => m.r.gauss() * vol * (m.r() < 0.12 ? 1.7 : 0.8));
    const avg = noise.reduce((a, b) => a + b, 0) / free.length;
    free.forEach((m, i) => (m.pct = need / free.length + noise[i] - avg));
  }

  // Which side each remaining instrument is on: mostly follows its move, with some disagreement.
  const free = draft.filter((d) => !d.fixed);
  const refBulls = draft.filter((d) => d.fixed && d.fixed.raw > 0).length;
  const bullsWanted = market === "NSE" ? REFERENCE_BULLS - refBulls : Math.round(free.length * 0.54);
  const lean = free.map((d) => ({ d, k: d.pct / vol + d.r.gauss() * 0.75 })).sort((a, b) => b.k - a.k);
  const cap = market === "NSE" ? 0.39 : 0.93;
  const side = new Map<string, number>();
  lean.forEach(({ d }, i) => {
    const up = i < bullsWanted;
    const pos = up ? 1 - i / bullsWanted : (i - bullsWanted + 1) / (lean.length - bullsWanted);
    side.set(d.inst.id, (up ? 1 : -1) * (0.05 + (cap - 0.05) * Math.pow(pos, 1.1)));
  });

  return draft.map(({ inst, r, fixed, pct }) => {
    const round = (x: number) => Number(x.toFixed(inst.decimals));
    const prevClose = round(inst.seedPrice);
    const ltp = round(fixed?.ltp ?? prevClose * (1 + pct / 100));
    const raw = fixed?.raw ?? side.get(inst.id)!;
    // Open interest amplifies a signal, so a weak score can only carry a modest OI change.
    const oiCap = Math.atanh(Math.min(0.95, Math.abs(raw) * 2.6)) * 5;
    const oi = def.hasOi ? (fixed?.oi ?? Math.max(-oiCap, Math.min(oiCap, r.gauss() * 3.4 + 0.8))) : null;
    return { inst, prevClose, ltp, pct: (ltp / prevClose - 1) * 100, raw, oi, delta: fixed?.delta, path: fixed?.path };
  });
}

const lerpKnots = (k: [number, number][], u: number) => {
  for (let i = 1; i < k.length; i++) {
    if (u <= k[i][0]) {
      const s = (u - k[i - 1][0]) / (k[i][0] - k[i - 1][0] || 1);
      return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * s;
    }
  }
  return k[k.length - 1][1];
};

/** Percent-change path of `n` bar closes that starts near zero and ends exactly on the target. */
function makePath(s: Spec, n: number, r: Rng): number[] {
  const T = s.pct;
  const dir = Math.sign(s.raw) || 1;
  let base: (u: number) => number;
  const unit = Math.max(0.15, Math.min(1, Math.abs(T) * 0.3 + 0.2)) * (s.inst.market === "FOREX" ? 0.35 : 1);
  if (s.path) base = (u) => lerpKnots(s.path!, u);
  else {
    const gap = T * r.range(0, 0.22) + r.gauss() * 0.05 * unit;
    const agrees = Math.sign(T) === dir && Math.abs(T) > 0.12;
    if (agrees) {
      const knots: [number, number][] = [[0, gap]];
      const steps = 3 + Math.floor(r() * 4);
      const p = r.range(0.45, 1.5);
      for (let i = 1; i <= steps; i++) {
        const u = (i / (steps + 1)) * r.range(0.86, 1.08);
        knots.push([u, gap + (T - gap) * Math.pow(u, p) + r.gauss() * 0.3 * unit]);
      }
      knots.push([1, T]);
      base = (u) => lerpKnots(knots, u);
    } else {
      // Signal disagrees with the day's change: price overshoots the other way, then turns.
      const at = r.range(0.3, 0.6);
      const x = T - dir * (0.45 * unit + Math.abs(T) * 0.32 + r() * 0.5 * unit);
      const knots: [number, number][] = [[0, gap], [at * 0.55, gap + (x - gap) * r.range(0.4, 0.8)], [at, x], [(1 + at) / 2, x + (T - x) * r.range(0.35, 0.7)], [1, T]];
      base = (u) => lerpKnots(knots, u);
    }
  }
  const sigma = (s.path ? 0.045 * Math.max(1, Math.abs(T) * 0.3) : 0.12 * unit);
  const w: number[] = [];
  let x = 0;
  for (let i = 0; i < n; i++) w.push((x += r.gauss() * sigma));
  // Late swing: price leaves a base, runs past the last price, then drifts back towards the base.
  const swing = dir * unit * (0.5 + Math.abs(s.raw) * 0.55) * (s.path ? Math.max(0.5, Math.min(1.5, Math.abs(T) * 0.12 + 0.35)) : r.range(0.6, 1.2));
  const at = r.range(0.66, 0.76);
  const late: [number, number][] = [[0, 0], [at - 0.13, 0], [at - 0.06, -0.45], [at, -0.5], [at + 0.09, 0.75], [at + 0.15, 1], [0.97, 0.3], [1, 0]];
  return w.map((v, i) => {
    const u = n > 1 ? i / (n - 1) : 1;
    return base(u) + (v - w[n - 1] * u) * (u < 1 ? 1 : 0) + swing * lerpKnots(late, u);
  });
}

function makeCandles(s: Spec, t0: number, n: number): Candle[] {
  const r = rng(`${s.inst.id}:path`);
  const path = makePath(s, n, r);
  const round = (x: number) => Number(x.toFixed(s.inst.decimals));
  const px = path.map((p) => s.prevClose * (1 + p / 100));
  px[n - 1] = s.ltp;
  const moves = px.map((p, i) => (i ? Math.abs(p - px[i - 1]) : 0));
  const mean = moves.reduce((a, b) => a + b, 0) / Math.max(1, n - 1) || s.prevClose * 0.0004;
  const turnover = Math.exp(r.range(16.5, 21)); // currency units over the session so far
  const perBar = turnover / s.ltp / n;
  const noVolume = s.inst.market === "FOREX";
  return px.map((c, i) => {
    const o = i ? px[i - 1] : px[0] - (px[Math.min(1, n - 1)] - px[0]) * r.range(0.2, 0.9);
    const wick = () => Math.abs(r.gauss()) * mean * 0.38;
    const u = i / Math.max(1, n - 1);
    const shape = 1.7 * Math.exp(-u * 9) + 0.55 + 0.25 * u;
    // Trade clusters where price pauses just before the late swing.
    const near = 1 + 2.6 * Math.exp(-Math.pow((u - 0.69) / 0.07, 2));
    const v = noVolume ? 0 : Math.max(1, Math.round(perBar * shape * near * (0.45 + 0.9 * Math.min(2.2, Math.abs(c - o) / mean)) * r.range(0.7, 1.35)));
    return { t: t0 + i * BAR, o: round(o), h: round(Math.max(o, c) + wick()), l: round(Math.min(o, c) - wick()), c: round(c), v };
  });
}

export function buildSession(market: MarketId, now = Date.now()): Series[] {
  const def = MARKETS[market];
  const date = simDate(market, now);
  const open = def.session?.[0] ?? 0;
  const t0 = zonedEpoch(def.tz, date, open);
  const n = Math.max(2, Math.ceil((def.simNow - open) / 5));
  const list = specs(market);
  const rs = midRank(list.map((s) => s.pct));

  return list.map((s, k) => {
    const candles = makeCandles(s, t0, n);
    const vw = vwapSeries(candles);
    const gap = ((s.ltp - vw[n - 1]) / vw[n - 1]) * 100;
    const ratio = deltaForScore(s.raw, { oiPct: s.oi, vwapGapPct: gap, rs: rs[k] * 2 - 1 });

    // Distribute the needed net delta over the bars, then rescale volume if the net was legible.
    const r = rng(`${s.inst.id}:delta`);
    const w = candles.map((c) => c.v || 1);
    const tot = w.reduce((a, b) => a + b, 0);
    const d = candles.map((c) => ratio + Math.sign(c.c - c.o) * 0.12 + r.gauss() * 0.06);
    const miss = ratio - d.reduce((a, x, i) => a + x * w[i], 0) / tot;
    candles.forEach((c, i) => (c.d = Math.max(-0.98, Math.min(0.98, d[i] + miss))));
    if (s.delta && ratio) {
      const f = Math.abs(s.delta / (ratio * tot));
      candles.forEach((c) => (c.v = Math.max(1, Math.round(c.v * f))));
    }
    return { inst: s.inst, candles, quote: { ltp: s.ltp, prevClose: s.prevClose, volume: candles.reduce((a, c) => a + c.v, 0), oiPct: s.oi, ts: now } };
  });
}

/** Advances a simulated session: small mean-reverting ticks on a random subset of instruments. */
export class SimClock {
  private r = rng(Date.now() >>> 0);
  private anchor = new Map<string, number>();
  private born: number;
  private startT: number;

  constructor(private series: Series[], private market: MarketId, now = Date.now()) {
    this.born = now;
    this.startT = series[0]?.candles.at(-1)?.t ?? 0;
    for (const s of series) this.anchor.set(s.inst.id, s.quote.ltp);
  }

  /** Simulated market time, epoch seconds. */
  time(now = Date.now()): number {
    return this.startT + 60 + (now - this.born) / 1000;
  }

  tick(now = Date.now()): Series[] {
    const t = this.time(now);
    const bar = Math.floor((t - this.startT) / BAR) * BAR + this.startT;
    this.series = this.series.map((s) => {
      const last = s.candles[s.candles.length - 1];
      const rolled = bar > last.t;
      if (!rolled && this.r() > 0.22) return s.quote.ts === now ? s : { ...s, quote: { ...s.quote, ts: now } };
      const a = this.anchor.get(s.inst.id)!;
      const sd = s.inst.market === "FOREX" ? 0.00004 : 0.00022;
      const raw = s.quote.ltp * (1 + this.r.gauss() * sd) + (a - s.quote.ltp) * 0.03;
      const ltp = Number(raw.toFixed(s.inst.decimals));
      const avg = s.quote.volume / s.candles.length;
      const add = s.inst.market === "FOREX" ? 0 : Math.max(0, Math.round((avg / 70) * this.r.range(0.3, 1.8)));
      const candles = s.candles.slice();
      if (rolled) candles.push({ t: bar, o: last.c, h: Math.max(last.c, ltp), l: Math.min(last.c, ltp), c: ltp, v: add, d: last.d });
      else candles[candles.length - 1] = { ...last, c: ltp, h: Math.max(last.h, ltp), l: Math.min(last.l, ltp), v: last.v + add };
      return { inst: s.inst, candles, quote: { ...s.quote, ltp, volume: s.quote.volume + add, ts: now } };
    });
    return this.series;
  }
}
