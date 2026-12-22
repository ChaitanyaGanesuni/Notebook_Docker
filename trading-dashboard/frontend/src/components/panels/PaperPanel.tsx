"use client";
import { useEffect, useState } from "react";
import { account, settleCcy, unrealised, type Ccy } from "@/lib/paper";
import { MARKETS, findInstrument } from "@/lib/markets";
import { cash, money, price } from "@/lib/format";
import { cancelOrder, exitPosition, resetBook, usePaper } from "@/lib/store/paper";
import { lastPrice, useMarket } from "@/lib/store/market";
import { useUi } from "@/lib/store/ui";
import { Empty, Section, Segmented, tone } from "./ui";

const TABS = [{ id: "positions", label: "Positions" }, { id: "orders", label: "Orders" }, { id: "trades", label: "History" }] as const;
const plus = (n: number, ccy: Ccy) => (n > 0 ? "+" : "") + cash(n, ccy);

export function PaperPanel() {
  const mode = useMarket((s) => s.feed.mode);
  useMarket((s) => s.board); // re-render with prices
  const key = mode === "SIMULATED" ? "sim" : "market";
  const book = usePaper((s) => s.books[key]);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("positions");
  const open = book.orders.filter((o) => o.status === "OPEN");
  const positions = Object.values(book.positions);
  const go = (id: string) => useUi.getState().set({ open: id, panel: null });
  return (
    <>
      <div className="border-b border-line bg-raised px-4 py-3 text-[12.5px] leading-relaxed text-muted">
        <b className="text-amber">PAPER {key === "sim" ? "· SIMULATED PRICES" : "· MARKET PRICES"}</b>
        <p>Practice money, stored only in this browser. No order reaches a broker. Charges and slippage are not modelled{key === "sim" ? ", and the simulated session restarts when the page reloads" : ""}.</p>
      </div>
      <div className="grid gap-px bg-line sm:grid-cols-2">
        {(["INR", "USD"] as const).map((ccy) => {
          const a = account(book, ccy, lastPrice, findInstrument);
          return (
            <div key={ccy} className="bg-panel px-4 py-3.5">
              <p className="text-[12px] text-faint">{ccy === "INR" ? "India account" : "International account"}</p>
              <p className="num mt-0.5 text-[20px] font-bold">{cash(a.equity, ccy)}</p>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 text-[12.5px]">
                <dt className="text-muted">Open P&L</dt><dd className={`num text-right ${tone(a.open)}`}>{plus(a.open, ccy)}</dd>
                <dt className="text-muted">Realised P&L</dt><dd className={`num text-right ${tone(a.realised)}`}>{plus(a.realised, ccy)}</dd>
                <dt className="text-muted">Available</dt><dd className="num text-right">{cash(a.available, ccy)}</dd>
              </dl>
            </div>
          );
        })}
      </div>
      <div className="border-y border-line px-4 py-2.5">
        <Segmented label="View" value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t, label: t.id === "positions" && positions.length ? `Positions ${positions.length}` : t.id === "orders" && open.length ? `Orders ${open.length}` : t.label }))} />
      </div>
      {tab === "positions" && (positions.length ? (
        <ul className="divide-y divide-line">
          {positions.map((p) => {
            const inst = findInstrument(p.instId);
            if (!inst) return null;
            const px = lastPrice(p.instId);
            const pnl = px === null ? null : unrealised(p, inst, px);
            return (
              <li key={p.instId} className="flex items-center gap-3 px-4 py-3">
                <button type="button" onClick={() => go(p.instId)} className="min-w-0 flex-1 text-left">
                  <span className="flex items-baseline gap-2">
                    <span className="tk text-[15.5px]">{inst.symbol}</span>
                    <span className={`text-[11px] font-bold ${p.qty > 0 ? "text-up" : "text-down"}`}>{p.qty > 0 ? "LONG" : "SHORT"} {Math.abs(p.qty)}</span>
                  </span>
                  <span className="num block text-[11.5px] text-muted">
                    Avg {price(p.avg, inst)}{px !== null && ` · Last ${price(px, inst)}`}
                    {p.stopLoss !== null && ` · SL ${price(p.stopLoss, inst)}`}{p.target !== null && ` · TGT ${price(p.target, inst)}`}
                  </span>
                </button>
                <span className={`num text-[13px] font-bold ${pnl === null ? "text-faint" : tone(pnl)}`}>{pnl === null ? "No price" : plus(pnl, settleCcy(inst))}</span>
                <button type="button" disabled={px === null} title={px === null ? `Open the ${MARKETS[inst.market].label} market to exit` : undefined} onClick={() => useUi.getState().notify(exitPosition(p.instId) ? `${inst.symbol} paper position closed` : "No price available", "ok")} className="h-8 rounded-lg border border-line-strong px-3 text-[12px] font-semibold hover:bg-raised disabled:cursor-not-allowed disabled:opacity-45">Exit</button>
              </li>
            );
          })}
        </ul>
      ) : <Empty title="No open positions">Open any instrument and use the order ticket to place a paper trade.</Empty>)}
      {tab === "orders" && (book.orders.length ? (
        <ul className="divide-y divide-line">
          {book.orders.slice(0, 100).map((o) => {
            const inst = findInstrument(o.instId);
            if (!inst) return null;
            return (
              <li key={o.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2"><span className="tk text-[15px]">{inst.symbol}</span><span className={`text-[11px] font-bold ${o.side === "BUY" ? "text-up" : "text-down"}`}>{o.side} {o.qty}</span></span>
                  <span className="num block text-[11.5px] text-muted">{o.type}{o.price !== null ? ` at ${price(o.price, inst)}` : ""}{o.fill ? ` · filled ${price(o.fill, inst)}` : ""}{o.note ? ` · ${o.note}` : ""}</span>
                </span>
                <span className="text-right text-[11.5px] text-muted"><span className="block font-semibold text-ink">{o.status[0] + o.status.slice(1).toLowerCase()}</span>{when(o.placedAt)}</span>
                {o.status === "OPEN" && <button type="button" onClick={() => cancelOrder(o.id)} className="h-8 rounded-lg border border-line-strong px-3 text-[12px] font-semibold hover:bg-raised">Cancel</button>}
              </li>
            );
          })}
        </ul>
      ) : <Empty title="No orders yet" />)}
      {tab === "trades" && (book.trades.length ? (
        <ul className="divide-y divide-line">
          {book.trades.slice(0, 100).map((t, i) => {
            const inst = findInstrument(t.instId);
            if (!inst) return null;
            return (
              <li key={`${t.id}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2"><span className="tk text-[15px]">{inst.symbol}</span><span className={`text-[11px] font-bold ${t.side === "BUY" ? "text-up" : "text-down"}`}>{t.side} {t.qty}</span></span>
                  <span className="num block text-[11.5px] text-muted">{money(t.price, inst)} · {t.reason.toLowerCase()} · {when(t.at)}</span>
                </span>
                {t.pnl !== 0 && <span className={`num text-[13px] font-bold ${tone(t.pnl)}`}>{plus(t.pnl, t.ccy)}</span>}
              </li>
            );
          })}
        </ul>
      ) : <Empty title="No trades yet" />)}
      <Section title="Reset"><Reset /></Section>
    </>
  );
}

function Reset() {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!ask) return;
    const t = setTimeout(() => setAsk(false), 5000);
    return () => clearTimeout(t);
  }, [ask]);
  return (
    <div className="flex items-center justify-between gap-4 text-[12.5px] text-muted">
      <span>Clears positions, orders and history, and restores {cash(1_000_000, "INR", 0)} and {cash(10_000, "USD", 0)}.</span>
      <button type="button" onClick={() => { if (ask) { resetBook(); useUi.getState().notify("Paper account reset", "ok"); } setAsk(!ask); }} className={`h-8 flex-none rounded-lg border px-3 text-[12px] font-semibold ${ask ? "border-down text-down" : "border-line-strong text-ink hover:bg-raised"}`}>
        {ask ? "Confirm reset" : "Reset account"}
      </button>
    </div>
  );
}

const when = (at: number) => new Date(at).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
