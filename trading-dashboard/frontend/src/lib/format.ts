import type { Instrument } from "./types";

const SIGN: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£", JPY: "¥" };
export const currencySign = (code: string) => SIGN[code] ?? "";

const nf = new Map<string, Intl.NumberFormat>();
function fmt(value: number, decimals: number, locale: string) {
  const key = `${locale}:${decimals}`;
  let f = nf.get(key);
  if (!f) nf.set(key, (f = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })));
  return f.format(value);
}

export function price(value: number, inst: Pick<Instrument, "currency" | "decimals">): string {
  return Number.isFinite(value) ? fmt(value, inst.decimals, inst.currency === "INR" ? "en-IN" : "en-US") : "–";
}
export const money = (value: number, inst: Pick<Instrument, "currency" | "decimals">) => currencySign(inst.currency) + price(value, inst);

export function cash(value: number, ccy: string, decimals = 2): string {
  const s = fmt(Math.abs(value), decimals, ccy === "INR" ? "en-IN" : "en-US");
  return `${value < 0 ? "-" : ""}${currencySign(ccy)}${s}`;
}

export const signed = (value: number, decimals = 2) => `${value >= 0 ? "+" : "-"}${Math.abs(value).toFixed(decimals)}`;
export const pct = (value: number) => (Number.isFinite(value) ? `${signed(value)}%` : "–");

/** Compact quantity: lakh/crore for INR instruments, K/M/B elsewhere. */
export function compact(value: number, ccy: string, withSign = false): string {
  const a = Math.abs(value);
  const s = value < 0 ? "-" : withSign ? "+" : "";
  const steps: [number, string][] = ccy === "INR" ? [[1e7, "Cr"], [1e5, "L"], [1e3, "K"]] : [[1e9, "B"], [1e6, "M"], [1e3, "K"]];
  for (const [n, u] of steps) if (a >= n) return s + trim(a / n) + u;
  return s + (a >= 100 || a === 0 ? a.toFixed(0) : a.toFixed(1));
}
/** Net delta as a quantity, or as a share of ticks when the market reports no volume. */
export const deltaText = (s: { volume: number; delta: number; deltaRatio: number; inst: { currency: string } }) =>
  s.volume > 0 ? compact(s.delta, s.inst.currency, true) : `${signed(s.deltaRatio * 100, 0)}%`;
const trim = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2).replace(/0$/, ""));

export const pad2 = (n: number) => String(n).padStart(2, "0");
