import type { Instrument } from "./types";

/**
 * Paper-trading engine. Pure functions over a book, so it is easy to test.
 * Nothing here can reach a broker. Charges and slippage are not modelled.
 */
export type Side = "BUY" | "SELL";
export type OrderType = "MARKET" | "LIMIT" | "STOP";
export type Ccy = "INR" | "USD";

export interface Order {
  id: string;
  instId: string;
  side: Side;
  type: OrderType;
  qty: number;
  /** Limit price, or trigger price for STOP orders. */
  price: number | null;
  stopLoss: number | null;
  target: number | null;
  status: "OPEN" | "FILLED" | "CANCELLED" | "REJECTED";
  placedAt: number;
  doneAt?: number;
  fill?: number;
  note?: string;
}

export interface Position {
  instId: string;
  /** Signed: negative means short. */
  qty: number;
  avg: number;
  stopLoss: number | null;
  target: number | null;
}

export interface Trade {
  id: string;
  instId: string;
  side: Side;
  qty: number;
  price: number;
  /** Realised P&L in the settlement currency. */
  pnl: number;
  ccy: Ccy;
  at: number;
  reason: "ORDER" | "STOP LOSS" | "TARGET" | "EXIT";
}

export interface Book {
  start: Record<Ccy, number>;
  realised: Record<Ccy, number>;
  positions: Record<string, Position>;
  orders: Order[];
  trades: Trade[];
}

export type PriceOf = (id: string) => number | null;
export type InstOf = (id: string) => Instrument | undefined;

export const newBook = (): Book => ({ start: { INR: 1_000_000, USD: 10_000 }, realised: { INR: 0, USD: 0 }, positions: {}, orders: [], trades: [] });

export const settleCcy = (i: Instrument): Ccy => (i.market === "NSE" || i.market === "BSE" ? "INR" : "USD");

/** Convert an amount in the quote currency into the settlement currency. */
export const settle = (i: Instrument, amount: number, at: number) => (i.market === "FOREX" && i.currency !== "USD" ? amount / at : amount);

export const unrealised = (p: Position, i: Instrument, px: number) => settle(i, p.qty * (px - p.avg), px);

export function account(book: Book, ccy: Ccy, priceOf: PriceOf, instOf: InstOf) {
  let open = 0;
  let exposure = 0;
  for (const p of Object.values(book.positions)) {
    const i = instOf(p.instId);
    if (!i || settleCcy(i) !== ccy) continue;
    const px = priceOf(p.instId) ?? p.avg;
    open += unrealised(p, i, px);
    exposure += Math.abs(settle(i, p.qty * px, px));
  }
  const equity = book.start[ccy] + book.realised[ccy] + open;
  return { equity, open, realised: book.realised[ccy], exposure, available: equity - exposure };
}

export interface Draft {
  instId: string;
  side: Side;
  type: OrderType;
  qty: number;
  price: number | null;
  stopLoss: number | null;
  target: number | null;
}

/** Returns a list of problems. Empty means the order can be placed. */
export function validate(d: Draft, inst: Instrument, ltp: number | null, available: number, held: number): string[] {
  const out: string[] = [];
  if (ltp === null || !Number.isFinite(ltp)) return ["No price available for this instrument"];
  const whole = inst.market === "NSE" || inst.market === "BSE" || inst.market === "US";
  if (!(d.qty > 0)) out.push("Quantity must be greater than zero");
  else if (whole && !Number.isInteger(d.qty)) out.push("Quantity must be a whole number");
  const long = d.side === "BUY";
  const ref = d.type === "MARKET" ? ltp : d.price;
  if (d.type !== "MARKET" && !(d.price && d.price > 0)) out.push(d.type === "LIMIT" ? "Enter a limit price" : "Enter a trigger price");
  if (d.type === "STOP" && d.price) {
    if (long && d.price <= ltp) out.push("A buy stop must trigger above the last price");
    if (!long && d.price >= ltp) out.push("A sell stop must trigger below the last price");
  }
  if (ref) {
    if (d.stopLoss !== null && (long ? d.stopLoss >= ref : d.stopLoss <= ref)) out.push(`Stop loss must be ${long ? "below" : "above"} the entry price`);
    if (d.target !== null && (long ? d.target <= ref : d.target >= ref)) out.push(`Target must be ${long ? "above" : "below"} the entry price`);
    if (d.qty > 0) {
      const signed = long ? d.qty : -d.qty;
      const adds = Math.abs(held + signed) - Math.abs(held);
      const cost = settle(inst, Math.max(0, adds) * ref, ref);
      if (cost > available + 1e-6) out.push("Not enough paper funds for this quantity");
    }
  }
  return out;
}

function applyFill(book: Book, inst: Instrument, side: Side, qty: number, px: number, at: number, reason: Trade["reason"], id: string, bracket?: { stopLoss: number | null; target: number | null }): Book {
  const ccy = settleCcy(inst);
  const signed = side === "BUY" ? qty : -qty;
  const cur = book.positions[inst.id];
  const held = cur?.qty ?? 0;
  let pnl = 0;
  let avg = cur?.avg ?? px;
  if (held !== 0 && Math.sign(signed) !== Math.sign(held)) {
    const closing = Math.min(Math.abs(signed), Math.abs(held));
    pnl = settle(inst, closing * (px - avg) * Math.sign(held), px);
    if (Math.abs(signed) > Math.abs(held)) avg = px;
  } else {
    avg = (Math.abs(held) * avg + qty * px) / (Math.abs(held) + qty);
  }
  const next = Number((held + signed).toFixed(8));
  const positions = { ...book.positions };
  if (next === 0) delete positions[inst.id];
  else {
    const flipped = held !== 0 && Math.sign(next) !== Math.sign(held);
    const keep = cur && !flipped;
    const adding = held === 0 || Math.sign(signed) === Math.sign(held) || flipped;
    positions[inst.id] = {
      instId: inst.id,
      qty: next,
      avg,
      stopLoss: (adding ? bracket?.stopLoss : null) ?? (keep ? cur.stopLoss : null),
      target: (adding ? bracket?.target : null) ?? (keep ? cur.target : null),
    };
  }
  const trade: Trade = { id, instId: inst.id, side, qty, price: px, pnl, ccy, at, reason };
  return { ...book, positions, realised: { ...book.realised, [ccy]: book.realised[ccy] + pnl }, trades: [trade, ...book.trades].slice(0, 500) };
}

let seq = 0;
export const nextId = (at: number) => `${at.toString(36)}-${(seq++).toString(36)}`;

/** Place an order. Market orders fill immediately at the last price. */
export function place(book: Book, d: Draft, inst: Instrument, ltp: number, at: number): { book: Book; order: Order } {
  const order: Order = { ...d, id: nextId(at), status: "OPEN", placedAt: at };
  const withOrder: Book = { ...book, orders: [order, ...book.orders].slice(0, 500) };
  const after = step(withOrder, (id) => (id === d.instId ? ltp : null), () => inst, at);
  return { book: after, order: after.orders.find((o) => o.id === order.id)! };
}

/** Match open orders and brackets against current prices. Returns the same object if nothing changed. */
export function step(book: Book, priceOf: PriceOf, instOf: InstOf, at: number): Book {
  let b = book;
  for (const o of [...book.orders].reverse()) {
    if (o.status !== "OPEN") continue;
    const px = priceOf(o.instId);
    const inst = instOf(o.instId);
    if (px === null || !inst) continue;
    const buy = o.side === "BUY";
    const hit = o.type === "MARKET" || (o.type === "LIMIT" ? (buy ? px <= o.price! : px >= o.price!) : buy ? px >= o.price! : px <= o.price!);
    if (!hit) continue;
    const held = b.positions[o.instId]?.qty ?? 0;
    const adds = Math.abs(held + (buy ? o.qty : -o.qty)) - Math.abs(held);
    const acct = account(b, settleCcy(inst), (id) => (id === o.instId ? px : priceOf(id)), instOf);
    const ok = settle(inst, Math.max(0, adds) * px, px) <= acct.available + 1e-6;
    if (ok) b = applyFill(b, inst, o.side, o.qty, px, at, "ORDER", o.id, o);
    b = { ...b, orders: b.orders.map((x) => (x.id === o.id ? { ...x, status: ok ? "FILLED" : "REJECTED", doneAt: at, fill: ok ? px : undefined, note: ok ? undefined : "Not enough paper funds" } : x)) };
  }
  for (const p of Object.values(b.positions)) {
    const px = priceOf(p.instId);
    const inst = instOf(p.instId);
    if (px === null || !inst) continue;
    const long = p.qty > 0;
    const sl = p.stopLoss !== null && (long ? px <= p.stopLoss : px >= p.stopLoss);
    const tg = p.target !== null && (long ? px >= p.target : px <= p.target);
    if (sl || tg) b = applyFill(b, inst, long ? "SELL" : "BUY", Math.abs(p.qty), px, at, sl ? "STOP LOSS" : "TARGET", nextId(at));
  }
  return b;
}

export function closePosition(book: Book, inst: Instrument, px: number, at: number): Book {
  const p = book.positions[inst.id];
  return p ? applyFill(book, inst, p.qty > 0 ? "SELL" : "BUY", Math.abs(p.qty), px, at, "EXIT", nextId(at)) : book;
}

export const cancel = (book: Book, id: string, at: number): Book => ({
  ...book,
  orders: book.orders.map((o) => (o.id === id && o.status === "OPEN" ? { ...o, status: "CANCELLED", doneAt: at } : o)),
});
