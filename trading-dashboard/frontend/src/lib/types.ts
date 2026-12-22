export type MarketId = "NSE" | "BSE" | "US" | "CRYPTO" | "FOREX" | "COMMODITY";

/** How trustworthy the numbers on screen are. Always shown to the user. */
export type DataMode = "LIVE" | "DELAYED" | "SIMULATED" | "UNAVAILABLE";

export interface Instrument {
  id: string; // e.g. "NSE:SWIGGY"
  symbol: string;
  name: string;
  sector: string;
  market: MarketId;
  currency: string; // ISO code of the quote currency
  decimals: number;
  /** Price level used only to seed the simulator. */
  seedPrice: number;
}

export interface Candle {
  /** Bar open time, epoch seconds (UTC). */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  /** Net aggressor share of volume in [-1, 1]. Absent when the feed cannot tell. */
  d?: number;
}

export interface Quote {
  ltp: number;
  prevClose: number;
  volume: number;
  /** Open-interest change versus the previous session, percent. Null when not applicable. */
  oiPct: number | null;
  /** Last update, epoch ms. */
  ts: number;
}

export interface Series {
  inst: Instrument;
  quote: Quote;
  candles: Candle[];
}

export type Direction = 1 | -1;

export interface Zone {
  /** Candle index range during which this order block was the active one. */
  from: number;
  to: number;
  lo: number;
  hi: number;
  mid: number;
  /** Invalidation level: support for longs, resistance for shorts. */
  stop: number;
  t1: number;
  t2: number;
  dir: Direction;
}

export interface ProfileRow {
  buy: number;
  sell: number;
}

export interface Signal {
  id: string;
  inst: Instrument;
  ltp: number;
  prevClose: number;
  chg: number;
  pct: number;
  volume: number;
  dir: Direction;
  /** Signed composite score in [-1, 1]. */
  raw: number;
  /** 0..99 conviction shown in the ring. */
  conv: number;
  /** Conviction dots, 1..5. */
  dots: number;
  /** Percentile of `raw` across the market, 0..100. */
  pctile: number;
  /** 1-based rank inside its own side. */
  rank: number;
  sideCount: number;
  oiPct: number | null;
  /** Net signed volume. */
  delta: number;
  deltaRatio: number;
  vwap: number;
  tag: string;
  zones: Zone[];
  zone: Zone | null;
  rr: number;
  riskPct: number;
  /** 0..1 relative activity, drives the spine bar length. */
  activity: number;
  profile: { lo: number; hi: number; rows: ProfileRow[]; max: number };
  candles: Candle[];
  pick: boolean;
  stale: boolean;
}

export interface SectorStat {
  name: string;
  pct: number;
  adv: number;
  total: number;
}

export interface Board {
  market: MarketId;
  signals: Signal[]; // sorted by raw, strongest bullish first
  bulls: Signal[];
  bears: Signal[];
  sectors: SectorStat[]; // sorted by pct, best first
  byId: Map<string, Signal>;
  t0: number;
  t1: number;
  builtAt: number;
}

export type Timeframe = "1m" | "5m" | "15m" | "1h" | "1D" | "1W";
export const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "1D", "1W"];
