"use client";
import { ema, macd, rsi } from "@/lib/analytics/indicators";
import { WEIGHTS } from "@/lib/analytics/signal";
import { deltaText, pct, price, signed } from "@/lib/format";
import type { Signal } from "@/lib/types";
import { tone } from "../panels/ui";
import { Ring } from "../board/HeroCard";
import { Dots } from "../board/PickCard";

/** Why the instrument ranks where it does, plus the usual trend readings. */
export function SignalCard({ s }: { s: Signal }) {
  const up = s.dir > 0;
  const closes = s.candles.map((c) => c.c);
  const last = <T,>(a: T[]) => a[a.length - 1];
  const r = last(rsi(closes));
  const e9 = last(ema(closes, 9));
  const e21 = last(ema(closes, 21));
  const m = macd(closes);
  const hist = last(m.hist);
  let hi = -Infinity;
  let lo = Infinity;
  for (const c of s.candles) {
    hi = Math.max(hi, c.h);
    lo = Math.min(lo, c.l);
  }
  const reads: [string, string, number][] = [
    ["Price vs VWAP", `${pct((s.ltp / s.vwap - 1) * 100)}`, s.ltp - s.vwap],
    ["EMA 9 vs 21", Number.isFinite(e21) ? (e9 > e21 ? "Rising" : "Falling") : "Not enough bars", Number.isFinite(e21) ? e9 - e21 : 0],
    ["RSI 14", Number.isFinite(r) ? `${r.toFixed(0)}${r >= 70 ? " overbought" : r <= 30 ? " oversold" : ""}` : "Not enough bars", Number.isFinite(r) ? r - 50 : 0],
    ["MACD histogram", Number.isFinite(hist) ? (hist > 0 ? "Above zero" : "Below zero") : "Not enough bars", Number.isFinite(hist) ? hist : 0],
    [s.volume > 0 ? "Net volume delta" : "Net price pressure", deltaText(s), s.volume > 0 ? s.delta : s.deltaRatio],
  ];
  if (s.oiPct !== null) reads.push(["Open interest", `${signed(s.oiPct, 1)}%`, 0]);
  const z = s.zone;
  const lv = (n: number) => price(n, s.inst);
  return (
    <section className={`px-4 py-4 ${up ? "is-bull" : "is-bear"}`} aria-label="Signal">
      <div className="flex items-center gap-3" style={{ "--pill": up ? "var(--pill-up)" : "var(--pill-dn)" } as React.CSSProperties}>
        <span className="pill h-7 rounded px-3 text-[12px]" style={{ "--pill-ink": up ? "var(--pill-up-ink)" : "#fff" } as React.CSSProperties}>{up ? "BULLISH" : "BEARISH"}</span>
        <Ring value={s.conv} size={34} />
        <Dots n={s.dots} k={1.5} />
        <span className="num ml-auto text-right text-[12px] text-muted">#{s.rank} of {s.sideCount}<span className="block text-faint">p{s.pctile.toFixed(1)}</span></span>
      </div>
      <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
        <b className="text-ink">{s.tag[0] + s.tag.slice(1).toLowerCase()}.</b> {describe(s.tag, s.volume > 0)} {s.pick ? "It is one of the 20 strongest on its side." : "It is below the pick cut-off."}
      </p>
      {z && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px]">
          <div className="col-span-2"><Kv k="Zone" v={`${lv(z.lo)}–${lv(z.hi)}`} /></div>
          <Kv k={up ? "Support 1" : "Resistance 1"} v={lv(z.stop)} cls="text-amber" />
          <Kv k={up ? "Resistance 1" : "Support 1"} v={lv(z.t1)} />
          <Kv k={up ? "Resistance 2" : "Support 2"} v={lv(z.t2)} />
          <Kv k="Risk" v={`${s.riskPct.toFixed(2)}%`} />
          <Kv k="Reward to risk" v={`1:${s.rr.toFixed(1)}`} />
        </dl>
      )}
      <h4 className="mt-4 mb-1.5 text-[12px] font-semibold text-faint">Trend readings, 5-minute bars</h4>
      <dl className="grid gap-1.5 text-[12.5px]">
        {reads.map(([k, v, t]) => <Kv key={k} k={k} v={v} cls={tone(t)} />)}
      </dl>
      <DayRange lo={lo} hi={hi} s={s} />
      <p className="mt-3 text-[11.5px] leading-relaxed text-faint">Score weights: delta {WEIGHTS.delta * 100}%, open interest {WEIGHTS.oi * 100}%, VWAP {WEIGHTS.vwap * 100}%, relative strength {WEIGHTS.rs * 100}%.</p>
    </section>
  );
}

function Kv({ k, v, cls = "" }: { k: string; v: string; cls?: string }) {
  return <div className="flex justify-between gap-3"><dt className="whitespace-nowrap text-muted">{k}</dt><dd className={`num text-right ${cls}`}>{v}</dd></div>;
}

function DayRange({ lo, hi, s }: { lo: number; hi: number; s: Signal }) {
  const at = hi > lo ? ((s.ltp - lo) / (hi - lo)) * 100 : 50;
  return (
    <div className="mt-4">
      <div className="num flex justify-between text-[11.5px] text-muted"><span>Low {price(lo, s.inst)}</span><span>High {price(hi, s.inst)}</span></div>
      <div className="relative mt-1.5 h-1 rounded bg-hover" aria-hidden><i className="absolute -top-1 h-3 w-0.5 rounded bg-ink" style={{ left: `calc(${at}% - 1px)` }} /></div>
    </div>
  );
}

function describe(tag: string, volume: boolean): string {
  switch (tag) {
    case "LONG BUILD-UP": return "Price is firm while open interest rises, so new longs are being added.";
    case "SHORT COVERING": return "Price is firm while open interest falls, so shorts are closing.";
    case "SHORT BUILD-UP": return "Price is weak while open interest rises, so new shorts are being added.";
    case "LONG UNWINDING": return "Price is weak while open interest falls, so longs are closing.";
    case "BUY PRESSURE": return volume ? "More volume traded on rising than falling prices. This market has no open interest." : "Bars closed near their highs more than their lows. This feed has no volume or open interest.";
    default: return volume ? "More volume traded on falling than rising prices. This market has no open interest." : "Bars closed near their lows more than their highs. This feed has no volume or open interest.";
  }
}
