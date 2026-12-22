"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import { rsi } from "@/lib/analytics/indicators";
import { compact, deltaText, pct, price, signed } from "@/lib/format";
import type { Signal } from "@/lib/types";
import { useMarket } from "@/lib/store/market";
import { useUi } from "@/lib/store/ui";
import { Empty, Segmented, tone } from "./ui";

type Row = { s: Signal; rsi: number };
type Key = "raw" | "ltp" | "symbol" | "pct" | "conv" | "oi" | "delta" | "vwap" | "rsi" | "rr" | "volume";
const VAL: Record<Key, (r: Row) => number | string> = {
  raw: (r) => r.s.raw, ltp: (r) => r.s.ltp, symbol: (r) => r.s.inst.symbol, pct: (r) => r.s.pct, conv: (r) => r.s.conv, oi: (r) => r.s.oiPct ?? -Infinity,
  delta: (r) => r.s.deltaRatio, vwap: (r) => r.s.ltp / r.s.vwap, rsi: (r) => r.rsi || 0, rr: (r) => r.s.rr, volume: (r) => r.s.volume,
};
const SIDES = [{ id: "all", label: "All" }, { id: "bull", label: "Bullish" }, { id: "bear", label: "Bearish" }, { id: "pick", label: "Picks" }] as const;

export function SignalsPanel() {
  const board = useMarket((s) => s.board);
  const sector = useUi((s) => s.sector);
  const [side, setSide] = useState<(typeof SIDES)[number]["id"]>("all");
  const [sort, setSort] = useState<Sort>({ k: "raw", d: -1 });
  const rows = useMemo(() => {
    if (!board) return [];
    const out = board.signals
      .filter((s) => (side === "all" || (side === "pick" ? s.pick : side === "bull" ? s.dir > 0 : s.dir < 0)) && (!sector || s.inst.sector === sector))
      .map((s) => ({ s, rsi: rsi(s.candles.map((c) => c.c)).at(-1) ?? NaN }));
    const f = VAL[sort.k];
    return out.sort((a, b) => {
      const x = f(a);
      const y = f(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.d;
    });
  }, [board, side, sector, sort]);
  if (!board) return <Empty title="No signals yet">Signals are computed when this market has prices.</Empty>;
  const hasOi = board.signals.some((s) => s.oiPct !== null);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <Segmented label="Side" value={side} options={SIDES} onChange={setSide} />
        <select value={sector ?? ""} onChange={(e) => useUi.getState().set({ sector: e.target.value || null })} aria-label="Sector" className="h-8 rounded-lg border border-line-strong bg-panel px-2 text-[12.5px]">
          <option value="">All sectors</option>
          {board.sectors.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
        </select>
        <span className="text-[12.5px] text-muted">{rows.length} of {board.signals.length}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-[12.5px]">
          <thead className="border-b border-line text-[11.5px] text-faint">
            <tr>
              <Head sort={sort} setSort={setSort} k="raw">Rank</Head>
              <Head sort={sort} setSort={setSort} k="symbol" left>Symbol</Head>
              <Head sort={sort} setSort={setSort} k="ltp">Last</Head>
              <Head sort={sort} setSort={setSort} k="pct">Change</Head>
              <Head sort={sort} setSort={setSort} k="volume">Volume</Head>
              <Head sort={sort} setSort={setSort} k="conv">Conviction</Head>
              <th scope="col" className="px-2 text-left font-semibold">Flow</th>
              {hasOi && <Head sort={sort} setSort={setSort} k="oi">OI</Head>}
              <Head sort={sort} setSort={setSort} k="delta">Delta</Head>
              <Head sort={sort} setSort={setSort} k="vwap">vs VWAP</Head>
              <Head sort={sort} setSort={setSort} k="rsi">RSI</Head>
              <Head sort={sort} setSort={setSort} k="rr">R:R</Head>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ s, rsi: r }) => (
              <tr key={s.id} onClick={() => useUi.getState().set({ open: s.id, panel: null })} className="h-8 cursor-pointer border-b border-line/50 hover:bg-raised">
                <td className="num px-2 text-right text-faint">{s.dir > 0 ? "▲" : "▼"} {s.rank}</td>
                <th scope="row" className="px-2 text-left">
                  <button type="button" className={`tk text-[14.5px] ${s.dir > 0 ? "text-up" : "text-down"}`}>{s.inst.symbol}</button>
                </th>
                <td className="num px-2 text-right">{price(s.ltp, s.inst)}</td>
                <td className={`num px-2 text-right ${tone(s.pct)}`}>{pct(s.pct)}</td>
                <td className="num px-2 text-right text-muted">{s.volume ? compact(s.volume, s.inst.currency) : "–"}</td>
                <td className="num px-2 text-right">{s.conv}</td>
                <td className="px-2 text-[11px] font-semibold whitespace-nowrap text-muted">{s.tag}</td>
                {hasOi && <td className="num px-2 text-right">{s.oiPct === null ? "–" : `${signed(s.oiPct, 1)}%`}</td>}
                <td className={`num px-2 text-right ${tone(s.delta)}`}>{deltaText(s)}</td>
                <td className={`num px-2 text-right ${tone(s.ltp - s.vwap)}`}>{pct((s.ltp / s.vwap - 1) * 100)}</td>
                <td className="num px-2 text-right">{Number.isFinite(r) ? r.toFixed(0) : "–"}</td>
                <td className="num px-2 text-right">{s.rr ? `1:${s.rr.toFixed(1)}` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-4 text-[12px] leading-relaxed text-faint">
        Rank comes from a composite of net volume delta (40%), open-interest change (25%), distance from VWAP (20%) and strength against the rest of the market (15%). Markets without open interest use the other three. It describes today’s flow and is not advice.
      </p>
    </>
  );
}

interface Sort { k: Key; d: 1 | -1 }

function Head({ k, children, left, sort, setSort }: { k: Key; children: string; left?: boolean; sort: Sort; setSort: (s: Sort) => void }) {
  const on = sort.k === k;
  return (
    <th scope="col" aria-sort={on ? (sort.d > 0 ? "ascending" : "descending") : "none"} className="p-0 font-semibold">
      <button type="button" onClick={() => setSort({ k, d: on ? (sort.d === 1 ? -1 : 1) : k === "symbol" ? 1 : -1 })} className={`flex h-8 w-full items-center gap-1 px-2 whitespace-nowrap hover:text-ink ${left ? "" : "justify-end"} ${on ? "text-ink" : ""}`}>
        {children}
        {on && (sort.d > 0 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
      </button>
    </th>
  );
}
