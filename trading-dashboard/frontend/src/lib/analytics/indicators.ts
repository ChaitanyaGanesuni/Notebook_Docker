import type { Candle } from "../types";

/** Exponential moving average seeded with the SMA of the first `n` values. NaN until seeded. */
export function ema(values: number[], n: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length < n) return out;
  let prev = 0;
  for (let i = 0; i < n; i++) prev += values[i];
  prev /= n;
  out[n - 1] = prev;
  const k = 2 / (n + 1);
  for (let i = n; i < values.length; i++) out[i] = prev = values[i] * k + prev * (1 - k);
  return out;
}

/** Wilder RSI. */
export function rsi(values: number[], n = 14): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length <= n) return out;
  let up = 0;
  let dn = 0;
  for (let i = 1; i <= n; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) up += d;
    else dn -= d;
  }
  up /= n;
  dn /= n;
  const at = () => (up + dn === 0 ? 50 : dn === 0 ? 100 : 100 - 100 / (1 + up / dn));
  out[n] = at();
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    up = (up * (n - 1) + Math.max(d, 0)) / n;
    dn = (dn * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = at();
  }
  return out;
}

export function macd(values: number[], fast = 12, slow = 26, signalN = 9) {
  const f = ema(values, fast);
  const s = ema(values, slow);
  const line = values.map((_, i) => f[i] - s[i]);
  const start = line.findIndex((x) => Number.isFinite(x));
  const signal = new Array<number>(values.length).fill(NaN);
  if (start >= 0) ema(line.slice(start), signalN).forEach((x, i) => (signal[start + i] = x));
  return { line, signal, hist: line.map((x, i) => x - signal[i]) };
}

/** Session VWAP series. Falls back to a running mean of typical price when volume is absent (forex). */
export function vwapSeries(c: Candle[]): number[] {
  let pv = 0;
  let v = 0;
  let sum = 0;
  return c.map((k, i) => {
    const tp = (k.h + k.l + k.c) / 3;
    pv += tp * k.v;
    v += k.v;
    sum += tp;
    return v > 0 ? pv / v : sum / (i + 1);
  });
}

export function atr(c: Candle[]): number {
  if (!c.length) return 0;
  let s = 0;
  for (let i = 0; i < c.length; i++) {
    const p = i ? c[i - 1].c : c[i].o;
    s += Math.max(c[i].h - c[i].l, Math.abs(c[i].h - p), Math.abs(c[i].l - p));
  }
  return s / c.length;
}

/**
 * Net aggressor share of a bar. Uses the feed's own figure when it has one, otherwise estimates it
 * from where the bar closed inside its range (close location value).
 */
export function barDelta(k: Candle): number {
  if (k.d !== undefined) return k.d;
  const r = k.h - k.l;
  return r > 0 ? (2 * k.c - k.h - k.l) / r : 0;
}

/** Merge bars into larger buckets aligned to `sizeSec`, offset by `anchor`. */
export function resample(c: Candle[], sizeSec: number, anchor = 0): Candle[] {
  const out: Candle[] = [];
  for (const k of c) {
    const t = Math.floor((k.t - anchor) / sizeSec) * sizeSec + anchor;
    const last = out[out.length - 1];
    if (last && last.t === t) {
      const v = last.v + k.v;
      if (last.d !== undefined && k.d !== undefined && v > 0) last.d = (last.d * last.v + k.d * k.v) / v;
      last.h = Math.max(last.h, k.h);
      last.l = Math.min(last.l, k.l);
      last.c = k.c;
      last.v = v;
    } else out.push({ ...k, t });
  }
  return out;
}
