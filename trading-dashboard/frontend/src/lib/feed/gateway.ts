import type { Candle, DataMode, MarketId, Series, Timeframe } from "../types";
import { UNIVERSE } from "../markets";

/**
 * Client for the Spring Boot market-data gateway.
 *
 * Provider keys live only on the gateway. The browser sees normalised quotes and nothing else.
 */
const RAW = process.env.NEXT_PUBLIC_GATEWAY_URL ?? "";
/** "off" builds a site that never looks for a gateway (static demo hosting). */
export const GATEWAY_OFF = RAW === "off";
const BASE = GATEWAY_OFF ? "" : RAW.replace(/\/$/, "");

export interface MarketStatus {
  mode: DataMode;
  provider: string;
  reason: string | null;
}
export interface GatewayStatus {
  markets: Record<MarketId, MarketStatus>;
}
type CandleRow = [number, number, number, number, number, number];
interface SeriesRow {
  symbol: string;
  ltp: number;
  prevClose: number;
  volume: number;
  oiPct: number | null;
  ts: number;
  candles: CandleRow[];
}
export interface IndexQuote {
  id: string;
  ltp: number;
  prevClose: number;
  ts: number;
  mode: DataMode;
}
/** [symbol, ltp, cumulative volume, OI change %, epoch ms] */
export type TickRow = [string, number, number, number | null, number];

async function get<T>(path: string, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const res = await fetch(`${BASE}/api/v1${path}`, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Gateway answered ${res.status}`);
  if (!res.headers.get("content-type")?.includes("json")) throw new Error("No gateway at this address");
  return (await res.json()) as T;
}

const toCandle = ([t, o, h, l, c, v]: CandleRow): Candle => ({ t, o, h, l, c, v });

export const fetchStatus = (signal?: AbortSignal) => get<GatewayStatus>("/status", 3000, signal);

export async function fetchBoard(market: MarketId, signal?: AbortSignal): Promise<{ mode: DataMode; series: Series[]; pending: number }> {
  const r = await get<{ mode: DataMode; pending: number; series: SeriesRow[] }>(`/board?market=${market}`, 20_000, signal);
  const bySymbol = new Map(UNIVERSE[market].map((i) => [i.symbol, i]));
  const series: Series[] = [];
  for (const s of r.series) {
    const inst = bySymbol.get(s.symbol);
    if (inst) series.push({ inst, candles: s.candles.map(toCandle), quote: { ltp: s.ltp, prevClose: s.prevClose, volume: s.volume, oiPct: s.oiPct, ts: s.ts } });
  }
  return { mode: r.mode, series, pending: r.pending };
}

export async function fetchCandles(id: string, tf: Timeframe, signal?: AbortSignal): Promise<Candle[]> {
  const r = await get<{ candles: CandleRow[] }>(`/candles?id=${encodeURIComponent(id)}&tf=${tf}`, 15_000, signal);
  return r.candles.map(toCandle);
}

export const fetchIndices = (signal?: AbortSignal) => get<{ indices: IndexQuote[] }>("/indices", 10_000, signal).then((r) => r.indices);

export interface StreamHandlers {
  onTicks: (rows: TickRow[]) => void;
  /** The gateway has new history: fetch the board again. */
  onReload: () => void;
  onMode: (mode: DataMode, reason: string | null) => void;
  /** Called with true once connected, false when the socket drops. */
  onLink: (up: boolean) => void;
}

/** WebSocket with exponential backoff, jitter, and a watchdog for half-open connections. */
export function openStream(market: MarketId, h: StreamHandlers): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;

  const url = () => {
    const u = new URL(`${BASE || window.location.origin}/ws/v1/stream`, window.location.href);
    u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
    u.searchParams.set("market", market);
    return u.toString();
  };
  const feed = () => {
    clearTimeout(watchdog);
    // The gateway sends a heartbeat every 10 s, so 25 s of silence means the link is dead.
    watchdog = setTimeout(() => ws?.close(), 25_000);
  };
  const connect = () => {
    if (closed) return;
    ws = new WebSocket(url());
    ws.onopen = () => {
      attempt = 0;
      feed();
      h.onLink(true);
    };
    ws.onmessage = (e) => {
      feed();
      const m = JSON.parse(e.data as string);
      if (m.type === "ticks") h.onTicks(m.ticks);
      else if (m.type === "reload") h.onReload();
      else if (m.type === "status") h.onMode(m.mode, m.reason ?? null);
    };
    ws.onclose = () => {
      clearTimeout(watchdog);
      if (closed) return;
      h.onLink(false);
      const wait = Math.min(30_000, 800 * 2 ** attempt++) * (0.7 + Math.random() * 0.6);
      retry = setTimeout(connect, wait);
    };
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(retry);
    clearTimeout(watchdog);
    ws?.close();
  };
}
