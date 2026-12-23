"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { safeStorage } from "./storage";
import { cancel, closePosition, newBook, place, step, type Book, type Draft, type Order } from "../paper";
import { findInstrument } from "../markets";
import { lastPrice, useMarket } from "./market";

/** Simulated prices and market prices never share a book. */
export type BookKey = "sim" | "market";

interface PaperState {
  books: Record<BookKey, Book>;
}

export const usePaper = create<PaperState>()(
  persist((): PaperState => ({ books: { sim: newBook(), market: newBook() } }), { name: "orderflow.paper", storage: safeStorage(), version: 1, skipHydration: true }),
);

export const activeBook = (): BookKey => (useMarket.getState().feed.mode === "SIMULATED" ? "sim" : "market");

const write = (key: BookKey, book: Book) => usePaper.setState((s) => (s.books[key] === book ? s : { books: { ...s.books, [key]: book } }));

export function placeOrder(d: Draft): Order | null {
  const inst = findInstrument(d.instId);
  const px = lastPrice(d.instId);
  if (!inst || px === null) return null;
  const key = activeBook();
  const r = place(usePaper.getState().books[key], d, inst, px, Date.now());
  write(key, r.book);
  return r.order;
}

export function exitPosition(id: string): boolean {
  const inst = findInstrument(id);
  const px = lastPrice(id);
  if (!inst || px === null) return false;
  const key = activeBook();
  write(key, closePosition(usePaper.getState().books[key], inst, px, Date.now()));
  return true;
}

export const cancelOrder = (id: string) => write(activeBook(), cancel(usePaper.getState().books[activeBook()], id, Date.now()));
export const resetBook = () => write(activeBook(), newBook());

/** Match resting orders on every board update. */
export function startPaperEngine(): () => void {
  return useMarket.subscribe((s, prev) => {
    if (s.board === prev.board || !s.board) return;
    const key = activeBook();
    const book = usePaper.getState().books[key];
    write(key, step(book, lastPrice, findInstrument, Date.now()));
  });
}
