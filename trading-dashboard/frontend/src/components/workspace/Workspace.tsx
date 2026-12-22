"use client";
import { Star, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { SECONDS } from "@/lib/sim/history";
import { findInstrument, MARKETS } from "@/lib/markets";
import { compact, money, pct, signed } from "@/lib/format";
import { TIMEFRAMES, type Candle, type Timeframe } from "@/lib/types";
import { loadCandles, useMarket } from "@/lib/store/market";
import { usePaper } from "@/lib/store/paper";
import { usePrefs, type Indicators } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";
import { Monogram } from "../board/Monogram";
import { Empty, Segmented, tone } from "../panels/ui";
import { OrderTicket } from "./OrderTicket";
import { PriceChart, type Level } from "./PriceChart";
import { SignalCard } from "./SignalCard";

const IND: { id: keyof Indicators; label: string }[] = [
  { id: "volume", label: "Volume" }, { id: "ema", label: "EMA" }, { id: "vwap", label: "VWAP" }, { id: "rsi", label: "RSI" }, { id: "macd", label: "MACD" }, { id: "levels", label: "Levels" },
];

export function Workspace({ id }: { id: string }) {
  const inst = findInstrument(id);
  const sig = useMarket((s) => s.board?.byId.get(id));
  const mode = useMarket((s) => s.feed.mode);
  const loading = useMarket((s) => s.feed.loading);
  const tf = usePrefs((s) => s.timeframe);
  const theme = usePrefs((s) => s.theme);
  const indicators = usePrefs((s) => s.indicators);
  const watched = usePrefs((s) => s.watchlist.includes(id));
  const position = usePaper((s) => s.books[mode === "SIMULATED" ? "sim" : "market"].positions[id]);
  const { bars, state } = useBars(id, tf, Boolean(sig));
  const close = () => useUi.getState().set({ open: null });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const ui = useUi.getState();
      if (e.key === "Escape" && !ui.search && !ui.panel) ui.set({ open: null });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const zone = sig?.zone;
  const up = (sig?.dir ?? 1) > 0;
  const levels = useMemo<Level[]>(() => {
    const out: Level[] = [];
    if (indicators.levels && zone) {
      out.push({ price: zone.hi, title: "Zone", tone: "zone" }, { price: zone.lo, title: "", tone: "zone" }, { price: zone.stop, title: up ? "S1" : "R1", tone: "stop" }, { price: zone.t1, title: up ? "R1" : "S1", tone: "target" }, { price: zone.t2, title: up ? "R2" : "S2", tone: "target" });
    }
    if (position) {
      out.push({ price: position.avg, title: position.qty > 0 ? "Long" : "Short", tone: "entry" });
      if (position.stopLoss !== null) out.push({ price: position.stopLoss, title: "SL", tone: "stop" });
      if (position.target !== null) out.push({ price: position.target, title: "Target", tone: "target" });
    }
    return out;
  }, [indicators.levels, zone, up, position]);

  if (!inst) return null;
  return (
    <section aria-label={`${inst.symbol} workspace`} className="anim-sheet absolute inset-0 z-[42] flex flex-col bg-bg max-md:pb-[calc(54px+env(safe-area-inset-bottom))]">
      <header className="flex flex-none items-center gap-3 border-b border-line px-3 py-2 md:px-5">
        <Monogram inst={inst} size={32} />
        <div className="min-w-0">
          <h2 className="tk truncate text-[20px] leading-none">{inst.symbol}</h2>
          <p className="truncate text-[12px] text-muted">{inst.name} · {MARKETS[inst.market].label} · {inst.sector}</p>
        </div>
        {sig && (
          <div className="num ml-auto text-right md:ml-6 md:flex md:items-baseline md:gap-3 md:text-left">
            <span className="block text-[17px] font-bold md:text-[22px]">{money(sig.ltp, inst)}</span>
            <span className={`block text-[12px] md:text-[14px] ${tone(sig.pct)}`}>{signed(sig.chg, inst.decimals)} ({pct(sig.pct)})</span>
            {sig.volume > 0 && <span className="hidden text-[12px] text-faint lg:block">Vol {compact(sig.volume, inst.currency)}</span>}
          </div>
        )}
        <div className={`flex items-center gap-1 ${sig ? "md:ml-auto" : "ml-auto"}`}>
          <button type="button" aria-pressed={watched} aria-label={watched ? "Remove from watchlist" : "Add to watchlist"} onClick={() => usePrefs.getState().toggleWatch(id)} className={`rounded-lg p-2 hover:bg-raised ${watched ? "text-amber" : "text-muted"}`}><Star size={18} fill={watched ? "currentColor" : "none"} /></button>
          <button type="button" aria-label="Back to board" onClick={close} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"><X size={19} /></button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto lg:flex lg:overflow-hidden">
        <div className="flex min-w-0 flex-col max-lg:h-[min(62vh,520px)] lg:flex-1">
          <div className="flex flex-none flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-3 py-2 md:px-5">
            <Segmented<Timeframe> label="Timeframe" value={tf} onChange={(t) => usePrefs.getState().set({ timeframe: t })} options={TIMEFRAMES.map((t) => ({ id: t, label: t }))} />
            <div role="group" aria-label="Indicators" className="flex flex-wrap gap-1">
              {IND.map((i) => (
                <button key={i.id} type="button" aria-pressed={indicators[i.id]} onClick={() => usePrefs.getState().toggleIndicator(i.id)} className={`h-7 rounded-md border px-2.5 text-[12px] font-semibold ${indicators[i.id] ? "border-line-strong bg-raised text-ink" : "border-transparent text-faint hover:text-ink"}`}>{i.label}</button>
              ))}
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            {bars.length > 0 && <PriceChart inst={inst} bars={bars} tf={tf} indicators={indicators} theme={theme} levels={levels} />}
            {bars.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center">
                {state === "loading" || loading ? <div className="h-full w-full animate-pulse p-5"><div className="h-full rounded-lg bg-raised" role="status" aria-label="Loading chart" /></div> : <Empty title={state === "error" ? "The chart could not be loaded" : "No bars for this timeframe"}>{state === "error" ? "The data source did not answer. It will be tried again when prices update." : "Try another timeframe. The current source has no history for it."}</Empty>}
              </div>
            )}
          </div>
        </div>
        <aside className="flex-none overflow-y-auto border-line max-lg:border-t lg:w-[332px] lg:border-l">
          {sig ? <SignalCard s={sig} /> : <Empty title={loading ? "Loading prices" : "No price for this instrument"}>{loading ? null : "The current source does not provide it, so there is no signal to show."}</Empty>}
          {sig && <OrderTicket key={id} inst={inst} sig={sig} />}
        </aside>
      </div>
    </section>
  );
}

/** History for the timeframe, with the last bars kept current from the board's stream. */
function useBars(id: string, tf: Timeframe, ready: boolean) {
  const [hist, setHist] = useState<{ key: string; bars: Candle[]; state: "loading" | "ok" | "error" }>({ key: "", bars: [], state: "loading" });
  const clock = useMarket((s) => s.clock);
  const live = useMarket((s) => s.board?.byId.get(id)?.candles);
  const key = `${id}|${tf}`;
  useEffect(() => {
    if (!ready) return;
    const abort = new AbortController();
    loadCandles(id, tf, abort.signal).then(
      (bars) => !abort.signal.aborted && setHist({ key, bars, state: "ok" }),
      () => !abort.signal.aborted && setHist({ key, bars: [], state: "error" }),
    );
    return () => abort.abort();
  }, [id, tf, key, ready]);
  const current = hist.key === key;
  const bars = useMemo(() => (current && live ? extend(hist.bars, live, tf, clock) : current ? hist.bars : []), [current, hist.bars, live, tf, clock]);
  return { bars, state: current ? hist.state : ("loading" as const) };
}

/** Folds the live 5-minute bars into the tail of a longer history. */
function extend(hist: Candle[], live: Candle[], tf: Timeframe, clock: number): Candle[] {
  const last = hist[hist.length - 1];
  const tip = live[live.length - 1];
  if (!last || !tip) return hist;
  const size = SECONDS[tf];
  const day = tf === "1D" || tf === "1W";
  // Intraday bars roll over with the clock. Daily and weekly ones stay on today's bar.
  const from = day ? last.t : last.t + Math.max(0, Math.floor((Math.min(clock, tip.t + 299) - last.t) / size)) * size;
  const inBar = live.filter((c) => c.t >= from && c.t < from + size);
  const tail: Candle = from === last.t ? { ...last } : { t: from, o: last.c, h: last.c, l: last.c, c: last.c, v: 0 };
  for (const c of inBar.length ? inBar : [tip]) {
    if (tf !== "1m") {
      tail.h = Math.max(tail.h, c.h);
      tail.l = Math.min(tail.l, c.l);
    }
  }
  tail.c = tip.c;
  tail.h = Math.max(tail.h, tip.c);
  tail.l = Math.min(tail.l, tip.c);
  if (size === 300 && inBar.length) tail.v = inBar[0].v;
  else if (size > 300 && !day && inBar.length) tail.v = inBar.reduce((a, c) => a + c.v, 0);
  return from === last.t ? [...hist.slice(0, -1), tail] : [...hist, tail];
}
