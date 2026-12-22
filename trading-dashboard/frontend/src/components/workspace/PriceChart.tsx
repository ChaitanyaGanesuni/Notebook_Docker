"use client";
import { CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, createChart, type IChartApi, type IPriceLine, type ISeriesApi, type LogicalRange, type Time } from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import { ema, macd, rsi, vwapSeries } from "@/lib/analytics/indicators";
import { MARKETS, marketClock } from "@/lib/markets";
import { compact, price } from "@/lib/format";
import type { Candle, Instrument, Signal, Timeframe } from "@/lib/types";
import type { Indicators, Theme } from "@/lib/store/prefs";
import { PALETTES, rgba } from "../board/palette";

export interface Level {
  price: number;
  title: string;
  tone: "stop" | "target" | "zone" | "entry";
}
interface Props {
  inst: Instrument;
  bars: Candle[];
  tf: Timeframe;
  indicators: Indicators;
  theme: Theme;
  levels: Level[];
  sig?: Signal;
}

const EMAS: [number, string][] = [[9, "#f5b942"], [21, "#4fb3ff"], [50, "#c58bff"]];
const EMAS_LIGHT: [number, string][] = [[9, "#a86400"], [21, "#1264b8"], [50, "#7b3fc4"]];

/** The chart library draws times as UTC, so bars are shifted to the exchange's wall clock. */
function shifter(tz: string) {
  const cache = new Map<number, number>();
  return (t: number) => {
    const day = Math.floor(t / 86400);
    let off = cache.get(day);
    if (off === undefined) {
      const c = marketClock(tz, t * 1000);
      off = Math.round((Date.parse(`${c.date}T00:00:00Z`) / 1000 + c.minutes * 60 - t) / 60) * 60;
      cache.set(day, off);
    }
    return (t + off) as Time;
  };
}

interface Parts {
  chart: IChartApi;
  candles: ISeriesApi<"Candlestick">;
  volume?: ISeriesApi<"Histogram">;
  emas: ISeriesApi<"Line">[];
  vwap?: ISeriesApi<"Line">;
  rsi?: ISeriesApi<"Line">;
  macd?: [ISeriesApi<"Line">, ISeriesApi<"Line">, ISeriesApi<"Histogram">];
  lines: IPriceLine[];
  time: (t: number) => Time;
}

export function PriceChart({ inst, bars, tf, indicators, theme, levels }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const parts = useRef<Parts | null>(null);
  const range = useRef<{ tf: Timeframe; r: LogicalRange | null }>({ tf, r: null });
  const loaded = useRef<{ first: number; n: number }>({ first: 0, n: 0 });
  const [cursor, setCursor] = useState<number | null>(null);
  const intraday = tf !== "1D" && tf !== "1W";
  const showVwap = indicators.vwap && intraday;
  const hasVolume = useMemo(() => bars.some((b) => b.v > 0), [bars]);
  const calc = useMemo(() => {
    const c = bars.map((b) => b.c);
    return { emas: EMAS.map(([n]) => ema(c, n)), rsi: rsi(c), macd: macd(c), vwap: showVwap ? sessionVwap(bars, MARKETS[inst.market].tz) : [] };
  }, [bars, showVwap, inst.market]);
  const at = cursor !== null ? Math.min(cursor, bars.length - 1) : bars.length - 1;

  // Build the chart when its structure changes
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const pal = PALETTES[theme];
    const colors = theme === "dark" ? EMAS : EMAS_LIGHT;
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: rgba(pal.dim), fontFamily: '"JetBrains Mono", monospace', fontSize: 11, panes: { separatorColor: rgba(pal.ink, 0.14), separatorHoverColor: rgba(pal.ink, 0.08) } },
      grid: { vertLines: { color: rgba(pal.ink, 0.045) }, horzLines: { color: rgba(pal.ink, 0.045) } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: rgba(pal.dim, 0.6), labelBackgroundColor: theme === "dark" ? "#2a2e45" : "#4d5368" }, horzLine: { color: rgba(pal.dim, 0.6), labelBackgroundColor: theme === "dark" ? "#2a2e45" : "#4d5368" } },
      rightPriceScale: { borderColor: rgba(pal.ink, 0.14) },
      timeScale: { borderColor: rgba(pal.ink, 0.14), timeVisible: intraday, secondsVisible: false, rightOffset: 6 },
    });
    const line = (color: string, width: 1 | 2, pane = 0, style = LineStyle.Solid) =>
      chart.addSeries(LineSeries, { color, lineWidth: width, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane);
    const candles = chart.addSeries(CandlestickSeries, { upColor: rgba(pal.green), downColor: rgba(pal.red), wickUpColor: rgba(pal.green), wickDownColor: rgba(pal.red), borderVisible: false, priceFormat: { type: "custom", formatter: (v: number) => price(v, inst), minMove: 1 / 10 ** inst.decimals } });
    const p: Parts = { chart, candles, emas: [], lines: [], time: shifter(MARKETS[inst.market].tz) };
    candles.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: indicators.volume && hasVolume ? 0.22 : 0.06 } });
    if (indicators.volume && hasVolume) {
      p.volume = chart.addSeries(HistogramSeries, { priceScaleId: "volume", priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false });
      p.volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    }
    if (indicators.ema) p.emas = colors.map(([, c]) => line(c, 1));
    if (showVwap) p.vwap = line(rgba(pal.vwap), 1, 0, LineStyle.Dashed);
    let pane = 1;
    if (indicators.rsi) {
      p.rsi = line(theme === "dark" ? "#c58bff" : "#7b3fc4", 1, pane);
      p.rsi.applyOptions({ lastValueVisible: true, priceFormat: { type: "custom", formatter: (v: number) => v.toFixed(0), minMove: 1 }, autoscaleInfoProvider: () => ({ priceRange: { minValue: 10, maxValue: 90 } }) });
      for (const v of [30, 70]) p.rsi.createPriceLine({ price: v, color: rgba(pal.dim, 0.5), lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: "" });
      pane++;
    }
    if (indicators.macd) {
      const hist = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane);
      p.macd = [line(colors[1][1], 1, pane), line(colors[0][1], 1, pane), hist];
      const f = { type: "custom" as const, formatter: (v: number) => v.toFixed(Math.max(2, inst.decimals)), minMove: 1 / 10 ** Math.max(2, inst.decimals) };
      p.macd.forEach((s) => s.applyOptions({ priceFormat: f }));
    }
    const panes = chart.panes();
    panes[0].setStretchFactor(pane === 1 ? 1 : 4.2);
    panes.slice(1).forEach((x) => x.setStretchFactor(1));
    chart.subscribeCrosshairMove((m) => setCursor(m.logical === undefined || !m.point ? null : Math.max(0, Math.round(m.logical))));
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (loaded.current.n) range.current = { tf, r };
    });
    parts.current = p;
    loaded.current = { first: 0, n: 0 };
    return () => {
      parts.current = null;
      chart.remove();
    };
  }, [inst, tf, intraday, theme, showVwap, hasVolume, indicators.volume, indicators.ema, indicators.rsi, indicators.macd]);

  // Feed it. Only the last bars change during a session, so those are updated in place.
  useEffect(() => {
    const p = parts.current;
    if (!p || !bars.length) return;
    const pal = PALETTES[theme];
    const same = loaded.current.first === bars[0].t && bars.length >= loaded.current.n && loaded.current.n > 0;
    const from = same ? loaded.current.n - 1 : 0;
    const time = (i: number) => p.time(bars[i].t);
    const push = <T extends "Line" | "Histogram" | "Candlestick">(s: ISeriesApi<T> | undefined, point: (i: number) => unknown) => {
      if (!s) return;
      if (same) for (let i = from; i < bars.length; i++) s.update(point(i) as never);
      else s.setData(bars.map((_, i) => point(i)) as never);
    };
    const val = (a: number[]) => (i: number) => (Number.isFinite(a[i]) ? { time: time(i), value: a[i] } : { time: time(i) });
    const tint = (up: boolean, a: number) => rgba(up ? pal.green : pal.red, a);
    push(p.candles, (i) => ({ time: time(i), open: bars[i].o, high: bars[i].h, low: bars[i].l, close: bars[i].c }));
    push(p.volume, (i) => ({ time: time(i), value: bars[i].v, color: tint(bars[i].c >= bars[i].o, 0.34) }));
    p.emas.forEach((s, j) => push(s, val(calc.emas[j])));
    push(p.vwap, val(calc.vwap));
    push(p.rsi, val(calc.rsi));
    if (p.macd) {
      push(p.macd[0], val(calc.macd.line));
      push(p.macd[1], val(calc.macd.signal));
      push(p.macd[2], (i) => (Number.isFinite(calc.macd.hist[i]) ? { time: time(i), value: calc.macd.hist[i], color: tint(calc.macd.hist[i] >= 0, 0.5) } : { time: time(i) }));
    }
    loaded.current = { first: bars[0].t, n: bars.length };
    if (!same) {
      const keep = range.current.tf === tf ? range.current.r : null;
      const ts = p.chart.timeScale();
      if (keep) ts.setVisibleLogicalRange(keep);
      else ts.setVisibleLogicalRange({ from: Math.max(-2, bars.length - 110), to: bars.length + 6 });
    }
  }, [bars, calc, theme, tf, indicators, showVwap, hasVolume, inst]);

  // Trade levels
  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    const pal = PALETTES[theme];
    const color = { stop: rgba(pal.amber), target: rgba(pal.green), zone: rgba(pal.dim), entry: rgba(pal.blue) };
    p.lines.forEach((l) => p.candles.removePriceLine(l));
    p.lines = levels.map((l) => p.candles.createPriceLine({ price: l.price, title: l.title, color: color[l.tone], lineWidth: 1, lineStyle: l.tone === "zone" ? LineStyle.Dotted : LineStyle.Dashed, axisLabelVisible: true }));
  }, [levels, theme, tf, indicators, showVwap, hasVolume, inst]);

  const b = bars[at];
  const colors = theme === "dark" ? EMAS : EMAS_LIGHT;
  const f = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? price(v, inst) : "–");
  return (
    <div className="relative h-full w-full">
      <div ref={box} className="absolute inset-0" role="img" aria-label={`${inst.symbol} ${tf} candlestick chart, last close ${f(bars.at(-1)?.c)}`} />
      {b && (
        <div className="num pointer-events-none absolute top-2 left-3 z-10 flex max-w-[calc(100%-90px)] flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
          <span>O {f(b.o)}</span><span>H {f(b.h)}</span><span>L {f(b.l)}</span>
          <span className={b.c >= b.o ? "text-up" : "text-down"}>C {f(b.c)}</span>
          {b.v > 0 && <span>V {compact(b.v, inst.currency)}</span>}
          {indicators.ema && colors.map(([n, c], j) => <span key={n} style={{ color: c }}>EMA{n} {f(calc.emas[j][at])}</span>)}
          {showVwap && <span className="text-[color:var(--vwap)]">VWAP {f(calc.vwap[at])}</span>}
          {indicators.rsi && <span>RSI14 {Number.isFinite(calc.rsi[at]) ? calc.rsi[at].toFixed(1) : "–"}</span>}
          {indicators.macd && <span>MACD {Number.isFinite(calc.macd.line[at]) ? calc.macd.line[at].toFixed(2) : "–"} / {Number.isFinite(calc.macd.signal[at]) ? calc.macd.signal[at].toFixed(2) : "–"}</span>}
        </div>
      )}
    </div>
  );
}

/** VWAP that restarts every session. */
function sessionVwap(bars: Candle[], tz: string): number[] {
  const out: number[] = [];
  let start = 0;
  let day = "";
  const flush = (end: number) => out.push(...vwapSeries(bars.slice(start, end)));
  bars.forEach((b, i) => {
    const d = marketClock(tz, b.t * 1000).date;
    if (d !== day) {
      if (i) flush(i);
      day = d;
      start = i;
    }
  });
  flush(bars.length);
  return out;
}
