import type { Instrument, MarketId } from "./types";
import { NSE_UNIVERSE } from "./universe/nse";
import { BSE_UNIVERSE, COMMODITY_UNIVERSE, CRYPTO_UNIVERSE, FOREX_UNIVERSE, US_UNIVERSE } from "./universe/global";

export interface MarketDef {
  id: MarketId;
  label: string;
  /** Word used in "Search 212 stocks". */
  noun: string;
  currency: string;
  tz: string;
  /** Local session [open, close] in minutes after midnight. Null means round the clock. */
  session: [number, number] | null;
  /** Weekdays (0 = Sunday) on which the market trades. */
  days: number[];
  hasOi: boolean;
  /** Which backend adapter is expected to serve this market. */
  provider: "kite" | "twelvedata";
  /** Default local time of the simulated session, minutes after midnight. */
  simNow: number;
  universe: Record<string, string>;
}

const WEEK = [1, 2, 3, 4, 5];

export const MARKETS: Record<MarketId, MarketDef> = {
  NSE: { id: "NSE", label: "NSE", noun: "stocks", currency: "INR", tz: "Asia/Kolkata", session: [555, 930], days: WEEK, hasOi: true, provider: "kite", simNow: 744, universe: NSE_UNIVERSE },
  BSE: { id: "BSE", label: "BSE", noun: "stocks", currency: "INR", tz: "Asia/Kolkata", session: [555, 930], days: WEEK, hasOi: false, provider: "kite", simNow: 744, universe: BSE_UNIVERSE },
  US: { id: "US", label: "US", noun: "stocks", currency: "USD", tz: "America/New_York", session: [570, 960], days: WEEK, hasOi: false, provider: "twelvedata", simNow: 765, universe: US_UNIVERSE },
  CRYPTO: { id: "CRYPTO", label: "CRYPTO", noun: "coins", currency: "USD", tz: "UTC", session: null, days: [0, 1, 2, 3, 4, 5, 6], hasOi: false, provider: "twelvedata", simNow: 390, universe: CRYPTO_UNIVERSE },
  FOREX: { id: "FOREX", label: "FX", noun: "pairs", currency: "USD", tz: "UTC", session: null, days: [0, 1, 2, 3, 4, 5], hasOi: false, provider: "twelvedata", simNow: 390, universe: FOREX_UNIVERSE },
  COMMODITY: { id: "COMMODITY", label: "CMDTY", noun: "contracts", currency: "USD", tz: "UTC", session: null, days: [0, 1, 2, 3, 4, 5], hasOi: false, provider: "twelvedata", simNow: 390, universe: COMMODITY_UNIVERSE },
};

export const MARKET_IDS = Object.keys(MARKETS) as MarketId[];

export function decimalsFor(price: number, market: MarketId): number {
  if (market === "FOREX") return price > 20 ? 3 : 5;
  // About five significant digits, so small coins still show their moves.
  if (market === "CRYPTO" || market === "COMMODITY") return price >= 10 ? 2 : Math.min(8, 4 - Math.floor(Math.log10(price)));
  return 2;
}

function build(def: MarketDef): Instrument[] {
  const out: Instrument[] = [];
  for (const [sector, block] of Object.entries(def.universe)) {
    for (const line of block.split("\n")) {
      const [symbol, name, price] = line.trim().split("|");
      if (!symbol) continue;
      const seedPrice = Number(price);
      const currency = def.id === "FOREX" ? symbol.split("/")[1] : def.currency;
      out.push({ id: `${def.id}:${symbol}`, symbol, name, sector, market: def.id, currency, decimals: decimalsFor(seedPrice, def.id), seedPrice });
    }
  }
  return out;
}

export const UNIVERSE = Object.fromEntries(MARKET_IDS.map((m) => [m, build(MARKETS[m])])) as Record<MarketId, Instrument[]>;

const INDEX = new Map<string, Instrument>();
for (const m of MARKET_IDS) for (const i of UNIVERSE[m]) INDEX.set(i.id, i);

export const findInstrument = (id: string): Instrument | undefined => INDEX.get(id);
export const ALL_INSTRUMENTS: Instrument[] = [...INDEX.values()];

/**
 * Benchmarks shown in the header and overview. Symbols are the gateway's names for them.
 *
 * Twelve Data has no US index levels, so the US ones are the funds that track them and say so. Global symbols carry
 * their exchange because a bare one can belong to something else: SPX is an ordinary company's stock there.
 */
export interface IndexDef {
  id: string;
  label: string;
  region: "INDIA" | "GLOBAL";
  market: MarketId;
  seedPrice: number;
  simPct: number;
}

export const INDICES: IndexDef[] = [
  { id: "NSE:NIFTY 50", label: "NIFTY 50", region: "INDIA", market: "NSE", seedPrice: 25719.45, simPct: 0.18 },
  { id: "NSE:NIFTY BANK", label: "BANK NIFTY", region: "INDIA", market: "NSE", seedPrice: 63790, simPct: 0.12 },
  { id: "BSE:SENSEX", label: "SENSEX", region: "INDIA", market: "BSE", seedPrice: 84200, simPct: 0.16 },
  { id: "NSE:NIFTY MIDCAP 100", label: "MIDCAP 100", region: "INDIA", market: "NSE", seedPrice: 59800, simPct: -0.34 },
  { id: "NSE:INDIA VIX", label: "INDIA VIX", region: "INDIA", market: "NSE", seedPrice: 11.2, simPct: -1.9 },
  { id: "US:SPY:NYSE", label: "S&P 500 ETF", region: "GLOBAL", market: "US", seedPrice: 688, simPct: 0.24 },
  { id: "US:QQQ:NASDAQ", label: "NASDAQ 100 ETF", region: "GLOBAL", market: "US", seedPrice: 613, simPct: 0.41 },
  { id: "US:DIA:NYSE", label: "DOW 30 ETF", region: "GLOBAL", market: "US", seedPrice: 482, simPct: -0.08 },
  { id: "US:FTSE:LSE", label: "FTSE 100", region: "GLOBAL", market: "US", seedPrice: 9720, simPct: 0.11 },
  { id: "US:GDAXI:XETR", label: "DAX", region: "GLOBAL", market: "US", seedPrice: 24200, simPct: 0.29 },
  { id: "US:N225:JPX", label: "NIKKEI 225", region: "GLOBAL", market: "US", seedPrice: 50600, simPct: -0.52 },
];

export interface ClockParts {
  minutes: number;
  weekday: number;
  date: string; // YYYY-MM-DD in market tz
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();

export function marketClock(tz: string, at = Date.now()): ClockParts {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
    fmtCache.set(tz, f);
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(at)) p[part.type] = part.value;
  return {
    minutes: Number(p.hour) * 60 + Number(p.minute),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday),
    date: `${p.year}-${p.month}-${p.day}`,
  };
}

/** Regular-hours check. Exchange holidays are not modelled, and the UI says so. */
export function isMarketOpen(def: MarketDef, at = Date.now()): boolean {
  const c = marketClock(def.tz, at);
  if (!def.days.includes(c.weekday)) return false;
  return def.session ? c.minutes >= def.session[0] && c.minutes < def.session[1] : true;
}

/** Epoch seconds for `minutes` after local midnight on `date` in `tz`. */
export function zonedEpoch(tz: string, date: string, minutes: number): number {
  const guess = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  const c = marketClock(tz, guess);
  const seen = Date.parse(`${c.date}T00:00:00Z`) + c.minutes * 60_000;
  return Math.round((guess - (seen - guess)) / 1000);
}

export function hhmm(epochSec: number, tz: string): string {
  const { minutes } = marketClock(tz, epochSec * 1000);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
