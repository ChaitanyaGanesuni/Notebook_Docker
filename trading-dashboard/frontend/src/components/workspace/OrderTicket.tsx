"use client";
import { useEffect, useState } from "react";
import { account, settle, settleCcy, validate, type Draft, type OrderType, type Side } from "@/lib/paper";
import { findInstrument } from "@/lib/markets";
import { cash, money, price } from "@/lib/format";
import type { Instrument, Signal } from "@/lib/types";
import { lastPrice, useMarket } from "@/lib/store/market";
import { activeBook, placeOrder, usePaper } from "@/lib/store/paper";
import { useUi } from "@/lib/store/ui";
import { Segmented } from "../panels/ui";

const TYPES = [{ id: "MARKET", label: "Market" }, { id: "LIMIT", label: "Limit" }, { id: "STOP", label: "Stop" }] as const;
const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));

export function OrderTicket({ inst, sig }: { inst: Instrument; sig?: Signal }) {
  const feed = useMarket((s) => s.feed);
  const book = usePaper((s) => s.books[feed.mode === "SIMULATED" ? "sim" : "market"]);
  const ltp = lastPrice(inst.id);
  const whole = inst.market !== "CRYPTO" && inst.market !== "FOREX" && inst.market !== "COMMODITY";
  const ccy = settleCcy(inst);
  const acct = account(book, ccy, lastPrice, findInstrument);
  const [side, setSide] = useState<Side>(sig && sig.dir < 0 ? "SELL" : "BUY");
  const [type, setType] = useState<OrderType>("MARKET");
  const [qty, setQty] = useState(() => String(startQty(inst, ltp ?? inst.seedPrice, acct.equity)));
  const [px, setPx] = useState("");
  const [sl, setSl] = useState("");
  const [tg, setTg] = useState("");
  const [review, setReview] = useState(false);
  useEffect(() => {
    if (!review) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        setReview(false);
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [review]);

  const draft: Draft = { instId: inst.id, side, type, qty: num(qty) ?? 0, price: type === "MARKET" ? null : num(px), stopLoss: num(sl), target: num(tg) };
  const held = book.positions[inst.id]?.qty ?? 0;
  const problems = validate(draft, inst, ltp, acct.available, held);
  const entry = type === "MARKET" ? ltp : draft.price;
  const value = entry ? settle(inst, draft.qty * entry, entry) : 0;
  const gap = (to: number | null) => (entry && to !== null ? settle(inst, Math.abs(entry - to) * draft.qty, entry) : null);
  const risk = gap(draft.stopLoss);
  const reward = gap(draft.target);
  const zone = sig?.zone;
  const matches = zone && (sig.dir > 0) === (side === "BUY");
  const step = 1 / 10 ** inst.decimals;
  const useLevels = () => {
    if (!zone) return;
    setSl(zone.stop.toFixed(inst.decimals));
    setTg(zone.t2.toFixed(inst.decimals));
  };
  const submit = () => {
    const o = placeOrder(draft);
    const { notify } = useUi.getState();
    if (!o) notify("No current price, so the order was not placed", "bad");
    else if (o.status === "REJECTED") notify(o.note ?? "Order rejected", "bad");
    else notify(o.status === "FILLED" ? `Paper ${side.toLowerCase()} filled: ${draft.qty} ${inst.symbol} at ${price(o.fill!, inst)}` : `Paper ${type.toLowerCase()} order placed for ${inst.symbol}`, "ok");
    setReview(false);
  };
  const verb = side === "BUY" ? "Buy" : "Sell";
  const row = (k: string, v: string, cls = "") => (
    <div className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className={`num text-right ${cls}`}>{v}</dd></div>
  );
  const summary = (
    <dl className="grid gap-1.5 text-[12.5px]">
      {row("Estimated entry", entry ? money(entry, inst) : "–")}
      {row("Order value", cash(value, ccy))}
      {row("Risk to stop", risk === null ? "No stop set" : cash(risk, ccy), risk === null ? "text-faint" : "text-amber")}
      {row("Reward at target", reward === null ? "No target set" : cash(reward, ccy), reward === null ? "text-faint" : "text-up")}
      {risk && reward ? row("Reward to risk", `1:${(reward / risk).toFixed(1)}`) : null}
      {row("Available funds", cash(acct.available, ccy))}
    </dl>
  );

  return (
    <section aria-label="Paper order ticket" className="border-t border-line px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[13px] font-semibold">Order ticket</h3>
        <span className="rounded border border-amber/50 px-1.5 py-0.5 text-[10.5px] font-bold tracking-wide text-amber">PAPER ONLY</span>
      </div>
      {review ? (
        <div className="anim-pop">
          <p className="mb-3 text-[14px] leading-snug">
            <b className={side === "BUY" ? "text-up" : "text-down"}>{verb} {draft.qty} {inst.symbol}</b> {type === "MARKET" ? "at market" : `${type.toLowerCase()} ${price(draft.price!, inst)}`}
            {draft.stopLoss !== null && <>, stop {price(draft.stopLoss, inst)}</>}{draft.target !== null && <>, target {price(draft.target, inst)}</>}
          </p>
          {summary}
          <div className="mt-4 grid grid-cols-[1fr_1.6fr] gap-2">
            <button type="button" onClick={() => setReview(false)} className="h-10 rounded-lg border border-line-strong text-[13px] font-semibold hover:bg-raised">Edit</button>
            <button type="button" autoFocus disabled={problems.length > 0} onClick={submit} className={`h-10 rounded-lg text-[13px] font-bold disabled:opacity-45 ${side === "BUY" ? "bg-[var(--pill-up)] text-[var(--pill-up-ink)]" : "bg-[var(--pill-dn)] text-white"}`}>Confirm paper {verb.toLowerCase()}</button>
          </div>
          {problems.length > 0 && <p role="alert" className="mt-2 text-[12.5px] text-down">{problems[0]}</p>}
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (!problems.length) setReview(true); }} className="grid gap-3">
          <div role="group" aria-label="Side" className="grid grid-cols-2 gap-1 rounded-lg bg-raised p-1">
            {(["BUY", "SELL"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} className={`h-8 rounded-md text-[13px] font-bold ${side === s ? (s === "BUY" ? "bg-[var(--pill-up)] text-[var(--pill-up-ink)]" : "bg-[var(--pill-dn)] text-white") : "text-muted hover:text-ink"}`}>{s === "BUY" ? "Buy" : "Sell"}</button>
            ))}
          </div>
          <Segmented label="Order type" value={type} onChange={(t) => { setType(t); if (t !== "MARKET" && !px && ltp) setPx(ltp.toFixed(inst.decimals)); }} options={TYPES} />
          <div className="grid grid-cols-2 gap-2.5">
            <Field label={whole ? "Quantity" : "Size"} value={qty} onChange={setQty} step={whole ? 1 : 0.01} />
            <Field label={type === "STOP" ? "Trigger price" : type === "LIMIT" ? "Limit price" : "Price"} value={type === "MARKET" ? "" : px} onChange={setPx} step={step} disabled={type === "MARKET"} placeholder="Market" />
            <Field label="Stop loss" value={sl} onChange={setSl} step={step} placeholder="Optional" />
            <Field label="Target" value={tg} onChange={setTg} step={step} placeholder="Optional" />
          </div>
          {matches && <button type="button" onClick={useLevels} className="justify-self-start text-[12.5px] font-semibold text-blue hover:underline">Use the signal’s stop and second target</button>}
          {summary}
          {problems.length > 0 && <ul role="alert" className="text-[12.5px] text-down">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <button type="submit" disabled={problems.length > 0} className="h-10 rounded-lg bg-ink text-[13px] font-bold text-bg disabled:cursor-not-allowed disabled:opacity-40">Review paper order</button>
          {held !== 0 && <p className="text-[12px] text-muted">You {held > 0 ? "hold" : "are short"} {Math.abs(held)} in the {activeBook() === "sim" ? "simulated" : "market"} paper book.</p>}
        </form>
      )}
    </section>
  );
}

function Field({ label, value, onChange, step, disabled, placeholder }: { label: string; value: string; onChange: (v: string) => void; step: number; disabled?: boolean; placeholder?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] text-muted">{label}</span>
      <input type="number" inputMode="decimal" min={0} step={step} value={value} disabled={disabled} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="num h-9 w-full rounded-lg border border-line-strong bg-transparent px-2.5 text-[13px] outline-none placeholder:text-faint focus:border-blue disabled:opacity-60" />
    </label>
  );
}

/** Starting size worth about 5% of the account. */
function startQty(inst: Instrument, px: number, equity: number): number {
  const unit = settle(inst, px, px);
  const q = (equity * 0.05) / unit;
  if (inst.market === "FOREX") return Math.max(100, Math.round(q / 100) * 100);
  if (inst.market === "CRYPTO" || inst.market === "COMMODITY") return q >= 10 ? Math.round(q) : Number(q.toPrecision(2));
  return Math.max(1, Math.round(q));
}
