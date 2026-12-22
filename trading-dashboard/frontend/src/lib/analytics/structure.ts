import type { Candle, Direction, Zone } from "../types";
import { atr } from "./indicators";

/**
 * Order-block structure in the direction of the signal.
 *
 * An order block is the last pause bar (small or opposing body) before an impulse that travels at
 * least 1.5 ATR in the next three bars. Each new block replaces the one before it, which gives the
 * stepped zones drawn on the charts.
 *
 *   stop = far edge of the block, plus a buffer
 *   t2   = measured move of the impulse, kept between 2x and 6x risk
 *   t1   = 60% of the way to t2
 *   R:R  = (t2 - mid) / (mid - stop)
 */
export function orderBlocks(c: Candle[], dir: Direction): Zone[] {
  const n = c.length;
  if (n < 6) return [];
  const a = atr(c) || c[n - 1].c * 0.001;
  const zones: Zone[] = [];

  const make = (b: number): Zone => {
    const body = [Math.min(c[b].o, c[b].c), Math.max(c[b].o, c[b].c)];
    let lo = dir > 0 ? Math.min(c[b].l, body[0]) : body[0];
    let hi = dir > 0 ? body[1] : Math.max(c[b].h, body[1]);
    const min = a * 0.9;
    if (hi - lo < min) {
      if (dir > 0) lo = hi - min;
      else hi = lo + min;
    }
    const mid = (lo + hi) / 2;
    const far = dir > 0 ? lo : hi;
    const stop = far - dir * Math.max((hi - lo) * 0.6, a * 1.3);
    let ext = c[b].c;
    for (let j = b + 1; j < Math.min(n, b + 12); j++) ext = dir > 0 ? Math.max(ext, c[j].h) : Math.min(ext, c[j].l);
    const risk = Math.abs(mid - stop);
    const reach = Math.min(Math.max(dir * (ext - mid) * 1.35, risk * 2), risk * 6);
    return { from: b, to: n - 1, lo, hi, mid, stop, t1: mid + dir * reach * 0.6, t2: mid + dir * reach, dir };
  };

  let last = -99;
  for (let b = 0; b < n - 2; b++) {
    if (b - last < 6) continue;
    const small = dir * (c[b].c - c[b].o) <= a * 0.4;
    if (!small) continue;
    const e = Math.min(n - 1, b + 3);
    const push = dir * (c[e].c - c[b].c);
    if (push < a * 1.5) continue;
    const z = make(b);
    const prev = zones[zones.length - 1];
    if (prev && dir * (z.mid - prev.mid) < a * 0.8) continue;
    if (prev) prev.to = b;
    zones.push(z);
    last = b;
  }

  // Drop the active block if price has since closed through its stop.
  const live = zones[zones.length - 1];
  const px = c[n - 1].c;
  if (!live || dir * (px - live.stop) <= 0) {
    if (live) live.to = Math.max(live.from + 1, c.findIndex((k, i) => i > live.from && dir * (k.c - live.stop) <= 0));
    let b = Math.max(0, n - 10);
    for (let i = b; i < n; i++) if (dir > 0 ? c[i].l < c[b].l : c[i].h > c[b].h) b = i;
    zones.push(make(b));
  }

  // Targets already reached are pushed out so the levels stay ahead of price.
  const z = zones[zones.length - 1];
  const risk = Math.abs(z.mid - z.stop);
  if (dir * (z.t1 - px) < a * 0.4) {
    z.t1 = px + dir * Math.max(a * 0.8, risk * 0.8);
    z.t2 = px + dir * Math.max(a * 1.7, risk * 1.6);
  }
  return zones.slice(-5);
}
