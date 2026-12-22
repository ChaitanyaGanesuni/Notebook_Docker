import type { Candle, Series, Timeframe } from "../types";
import { MARKETS, marketClock, zonedEpoch } from "../markets";
import { resample } from "../analytics/indicators";
import { BAR } from "./session";
import { rng } from "./rng";

const DAY = 86_400_000;
export const SECONDS: Record<Timeframe, number> = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "1D": 86400, "1W": 604800 };

/** Daily bars ending the session before today, walking backwards from yesterday's close. */
function daily(s: Series, count: number): Candle[] {
  const def = MARKETS[s.inst.market];
  const r = rng(`${s.inst.id}:daily`);
  const vol = s.inst.market === "FOREX" ? 0.0045 : s.inst.market === "CRYPTO" ? 0.022 : 0.0145;
  const drift = r.gauss() * vol * 0.05;
  const out: Candle[] = [];
  const base = s.quote.volume || 0;
  let close = s.quote.prevClose;
  let at = s.candles[0].t * 1000;
  while (out.length < count) {
    at -= DAY;
    const c = marketClock(def.tz, at);
    if (!def.days.includes(c.weekday)) continue;
    // A weak pull towards the seed price keeps long histories in a believable range.
    const ret = r.gauss() * vol + drift + 0.012 * Math.log(close / s.inst.seedPrice);
    const open = close / (1 + ret);
    const body = Math.abs(close - open);
    const hi = Math.max(open, close) + Math.abs(r.gauss()) * (body * 0.35 + close * vol * 0.25);
    const lo = Math.min(open, close) - Math.abs(r.gauss()) * (body * 0.35 + close * vol * 0.25);
    const f = (x: number) => Number(x.toFixed(s.inst.decimals));
    out.push({ t: zonedEpoch(def.tz, c.date, def.session?.[0] ?? 0), o: f(open), h: f(hi), l: f(lo), c: f(close), v: Math.round(base * 1.9 * r.range(0.55, 1.6)) });
    close = open * (1 + r.gauss() * vol * 0.12);
  }
  return out.reverse();
}

/** Split one bar into `n` sub-bars that respect its open, high, low and close. */
function subdivide(k: Candle, n: number, step: number, seed: string, decimals: number): Candle[] {
  const r = rng(`${seed}:${k.t}:${n}`);
  const range = k.h - k.l;
  const up = k.c >= k.o;
  const a = Math.max(1, Math.floor(n * r.range(0.1, 0.45)));
  const b = Math.min(n - 1, Math.max(a + 1, Math.floor(n * r.range(0.55, 0.9))));
  const first = up ? k.l : k.h;
  const second = up ? k.h : k.l;
  const at = (i: number) => {
    if (i <= 0) return k.o;
    if (i >= n) return k.c;
    if (i <= a) return k.o + ((first - k.o) * i) / a;
    if (i <= b) return first + ((second - first) * (i - a)) / (b - a);
    return second + ((k.c - second) * (i - b)) / (n - b);
  };
  const f = (x: number) => Number(x.toFixed(decimals));
  const cl = (x: number) => Math.max(k.l, Math.min(k.h, x));
  const pts = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n || i === a || i === b ? at(i) : cl(at(i) + r.gauss() * range * 0.05)));
  return Array.from({ length: n }, (_, i) => {
    const o = pts[i];
    const c = pts[i + 1];
    const w = () => Math.abs(r.gauss()) * range * 0.03;
    const bar: Candle = { t: k.t + i * step, o: f(o), h: f(cl(Math.max(o, c) + w())), l: f(cl(Math.min(o, c) - w())), c: f(c), v: Math.round((k.v / n) * r.range(0.6, 1.4)) };
    if (k.d !== undefined) bar.d = k.d;
    return bar;
  });
}

/** Simulated history for the instrument workspace. Today's bars are the board's own bars. */
export function simHistory(s: Series, tf: Timeframe): Candle[] {
  const def = MARKETS[s.inst.market];
  const today = s.candles;
  if (tf === "1D" || tf === "1W") {
    const d = daily(s, tf === "1W" ? 520 : 260);
    const [now] = resample(today, 10 * 86400, today[0].t);
    const all = [...d, { ...now, t: today[0].t }];
    return tf === "1D" ? all : resample(all, 604800, 4 * 86400);
  }
  const minutes = def.session ? def.session[1] - def.session[0] : 1440;
  const bars = Math.floor(minutes / 5);
  const past = tf === "1m" ? 0 : tf === "5m" ? 3 : tf === "15m" ? 10 : 30;
  const prior = past ? daily(s, past).flatMap((k) => subdivide(k, bars, BAR, s.inst.id, s.inst.decimals)) : [];
  if (tf === "1m") return today.flatMap((k) => subdivide(k, 5, 60, s.inst.id, s.inst.decimals));
  const all = [...prior, ...today];
  if (tf === "5m") return all;
  return resample(all, SECONDS[tf], today[0].t);
}
