import type { Series } from "../types";
import type { TickRow } from "./gateway";
import { barDelta } from "../analytics/indicators";

/** Apply live ticks to the series, growing 5-minute bars. Untouched series keep their identity. */
export function foldTicks(series: Series[], rows: TickRow[], barSec = 300): Series[] {
  const bySymbol = new Map(rows.map((r) => [r[0], r]));
  return series.map((s) => {
    const r = bySymbol.get(s.inst.symbol);
    if (!r || r[4] < s.quote.ts) return s;
    const [, ltp, volume, oiPct, ts] = r;
    const add = Math.max(0, volume - s.quote.volume);
    const candles = s.candles.slice();
    const last = candles[candles.length - 1];
    const t = Math.floor(ts / 1000 / barSec) * barSec;
    // Tick rule: volume on an uptick counts as buying, on a downtick as selling.
    const flow = Math.sign(ltp - s.quote.ltp) * add;
    if (last && t > last.t) {
      candles.push({ t, o: last.c, h: Math.max(last.c, ltp), l: Math.min(last.c, ltp), c: ltp, v: add, d: add ? flow / add : 0 });
    } else if (last) {
      const v = last.v + add;
      candles[candles.length - 1] = { ...last, c: ltp, h: Math.max(last.h, ltp), l: Math.min(last.l, ltp), v, d: v ? (barDelta(last) * last.v + flow) / v : barDelta(last) };
    } else candles.push({ t, o: ltp, h: ltp, l: ltp, c: ltp, v: add, d: 0 });
    return { inst: s.inst, candles, quote: { ltp, prevClose: s.quote.prevClose, volume: Math.max(volume, s.quote.volume), oiPct: oiPct ?? s.quote.oiPct, ts } };
  });
}
