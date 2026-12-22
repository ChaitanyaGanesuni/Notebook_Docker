import { describe, expect, it } from "vitest";
import { account, cancel, closePosition, newBook, place, step, validate, type Draft } from "@/lib/paper";
import { findInstrument } from "@/lib/markets";

const swiggy = findInstrument("NSE:SWIGGY")!;
const jpy = findInstrument("FOREX:USD/JPY")!;
const draft = (o: Partial<Draft> = {}): Draft => ({ instId: swiggy.id, side: "BUY", type: "MARKET", qty: 100, price: null, stopLoss: null, target: null, ...o });
const at = 1_760_000_000_000;

describe("paper engine", () => {
  it("fills market orders at the last price and books realised P&L on exit", () => {
    let { book } = place(newBook(), draft(), swiggy, 200, at);
    expect(book.positions[swiggy.id]).toMatchObject({ qty: 100, avg: 200 });
    book = closePosition(book, swiggy, 210, at + 1);
    expect(book.positions[swiggy.id]).toBeUndefined();
    expect(book.realised.INR).toBe(1000);
    expect(book.trades).toHaveLength(2);
  });

  it("averages adds, and handles a flip from long to short", () => {
    let b = place(newBook(), draft(), swiggy, 200, at).book;
    b = place(b, draft(), swiggy, 220, at).book;
    expect(b.positions[swiggy.id].avg).toBe(210);
    b = place(b, draft({ side: "SELL", qty: 300 }), swiggy, 215, at).book;
    expect(b.positions[swiggy.id]).toMatchObject({ qty: -100, avg: 215 });
    expect(b.realised.INR).toBe(1000);
    b = closePosition(b, swiggy, 205, at);
    expect(b.realised.INR).toBe(2000);
  });

  it("rests limit and stop orders until price reaches them", () => {
    const lim = place(newBook(), draft({ type: "LIMIT", price: 195 }), swiggy, 200, at);
    expect(lim.order.status).toBe("OPEN");
    const same = step(lim.book, () => 196, () => swiggy, at);
    expect(same).toBe(lim.book);
    expect(step(lim.book, () => 194.5, () => swiggy, at).positions[swiggy.id].avg).toBe(194.5);
    const stop = place(newBook(), draft({ type: "STOP", price: 205 }), swiggy, 200, at);
    expect(step(stop.book, () => 205.5, () => swiggy, at).positions[swiggy.id].qty).toBe(100);
    expect(cancel(stop.book, stop.order.id, at).orders[0].status).toBe("CANCELLED");
  });

  it("exits through stop loss and target for longs and shorts", () => {
    const long = place(newBook(), draft({ stopLoss: 190, target: 220 }), swiggy, 200, at).book;
    const sl = step(long, () => 189, () => swiggy, at);
    expect(sl.trades[0].reason).toBe("STOP LOSS");
    expect(sl.realised.INR).toBe(-1100);
    const short = place(newBook(), draft({ side: "SELL", stopLoss: 210, target: 180 }), swiggy, 200, at).book;
    const tg = step(short, () => 179, () => swiggy, at);
    expect(tg.trades[0].reason).toBe("TARGET");
    expect(tg.realised.INR).toBe(2100);
  });

  it("rejects bad drafts", () => {
    expect(validate(draft({ qty: 0 }), swiggy, 200, 1e6, 0)).toHaveLength(1);
    expect(validate(draft({ qty: 1.5 }), swiggy, 200, 1e6, 0)[0]).toMatch(/whole/);
    expect(validate(draft({ stopLoss: 201 }), swiggy, 200, 1e6, 0)[0]).toMatch(/below/);
    expect(validate(draft({ side: "SELL", target: 201 }), swiggy, 200, 1e6, 0)[0]).toMatch(/below/);
    expect(validate(draft({ qty: 6000 }), swiggy, 200, 1e6, 0)[0]).toMatch(/funds/);
    expect(validate(draft({ side: "SELL", qty: 5000 }), swiggy, 200, 0, 5000)).toEqual([]);
    expect(validate(draft(), swiggy, null, 1e6, 0)[0]).toMatch(/No price/);
  });

  it("settles USD/JPY in dollars", () => {
    let b = place(newBook(), draft({ instId: jpy.id, qty: 1000 }), jpy, 150, at).book;
    const a = account(b, "USD", () => 153, () => jpy);
    expect(a.exposure).toBeCloseTo(1000);
    expect(a.open).toBeCloseTo(3000 / 153);
    b = closePosition(b, jpy, 153, at);
    expect(b.realised.USD).toBeCloseTo(3000 / 153);
    expect(b.realised.INR).toBe(0);
  });
});
