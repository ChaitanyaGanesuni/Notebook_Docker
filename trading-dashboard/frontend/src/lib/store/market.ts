"use client";
import { create } from "zustand";
import type { Board, Candle, DataMode, MarketId, Series, Timeframe } from "../types";
import { INDICES, MARKETS, findInstrument, isMarketOpen } from "../markets";
import { buildBoard } from "../analytics/signal";
import { SimClock, buildSession } from "../sim/session";
import { simHistory } from "../sim/history";
import { fetchBoard, fetchCandles, fetchIndices, fetchStatus, openStream, GATEWAY_OFF, type IndexQuote } from "../feed/gateway";
import { foldTicks } from "../feed/fold";
import { rng } from "../sim/rng";
import { usePrefs } from "./prefs";

export interface FeedState {
  mode: DataMode;
  provider: string;
  /** Plain-language explanation shown next to the badge. */
  reason: string;
  /** The stream dropped, or no tick has arrived for a while during market hours. */
  stale: boolean;
  loading: boolean;
}

interface MarketState {
  market: MarketId;
  board: Board | null;
  feed: FeedState;
  /** Epoch seconds shown on the time axis. */
  clock: number;
  indices: IndexQuote[];
}

const BOOT: FeedState = { mode: "UNAVAILABLE", provider: "", reason: "Connecting", stale: false, loading: true };

export const useMarket = create<MarketState>()(() => ({ market: "NSE", board: null, feed: BOOT, clock: 0, indices: [] }));

let series: Series[] = [];
let stop: (() => void) | null = null;
let generation = 0;

const NO_GATEWAY = "No market-data gateway is connected";

export function seriesOf(id: string): Series | undefined {
  return series.find((s) => s.inst.id === id);
}

export function lastPrice(id: string): number | null {
  const { feed } = useMarket.getState();
  if (feed.mode === "UNAVAILABLE" || feed.stale) return null;
  return seriesOf(id)?.quote.ltp ?? null;
}

/** Load a market and keep it updating until another one is started. */
export async function startMarket(market: MarketId): Promise<void> {
  const gen = ++generation;
  stop?.();
  stop = null;
  series = [];
  // Everything from the previous source goes, so no old or simulated figure outlives it.
  useMarket.setState({ market, board: null, feed: BOOT, clock: 0, indices: [] });
  const abort = new AbortController();
  stop = () => abort.abort();

  let reason = NO_GATEWAY;
  if (!GATEWAY_OFF) {
    try {
      const status = (await fetchStatus(abort.signal)).markets[market];
      if (gen !== generation) return;
      if (status && status.mode !== "UNAVAILABLE") {
        await startLive(market, status.provider, gen, abort);
        return;
      }
      reason = status?.reason ?? "The gateway has no provider for this market";
    } catch {
      if (gen !== generation) return;
    }
  }
  if (gen !== generation) return;
  if (usePrefs.getState().allowSim) startSim(market, reason, gen, abort);
  else useMarket.setState({ feed: { mode: "UNAVAILABLE", provider: "", reason, stale: false, loading: false } });
}

function startSim(market: MarketId, reason: string, gen: number, abort: AbortController) {
  series = buildSession(market);
  const sim = new SimClock(series, market);
  const push = () => useMarket.setState({ board: buildBoard(market, series), clock: sim.time() });
  push();
  useMarket.setState({ feed: { mode: "SIMULATED", provider: "simulator", reason, stale: false, loading: false }, indices: simIndices() });
  let n = 0;
  const timer = setInterval(() => {
    if (gen !== generation || document.hidden) return;
    series = sim.tick();
    push();
    if (++n % 4 === 0) useMarket.setState({ indices: simIndices(n) });
  }, 1000);
  // Move to real data by itself once a gateway can serve this market.
  const probe = GATEWAY_OFF
    ? undefined
    : setInterval(() => {
        void fetchStatus(abort.signal).then(
          (s) => {
            if (gen === generation && s.markets[market] && s.markets[market].mode !== "UNAVAILABLE") void startMarket(market);
          },
          () => undefined,
        );
      }, 60_000);
  abort.signal.addEventListener("abort", () => {
    clearInterval(timer);
    clearInterval(probe);
  });
}

function simIndices(n = 0): IndexQuote[] {
  return INDICES.map((d) => {
    const r = rng(`${d.id}:${n}`);
    const ltp = d.seedPrice * (1 + d.simPct / 100 + r.gauss() * 0.00006);
    return { id: d.id, ltp: Number(ltp.toFixed(2)), prevClose: d.seedPrice, ts: Date.now(), mode: "SIMULATED" as const };
  });
}

async function startLive(market: MarketId, provider: string, gen: number, abort: AbortController) {
  const def = MARKETS[market];
  let lastTick = Date.now();
  let dirty = false;
  let linked = false;
  let loading = false;
  let wanted: ReturnType<typeof setTimeout> | undefined;

  const load = async () => {
    const b = await fetchBoard(market, abort.signal);
    if (gen !== generation) return;
    series = b.series;
    lastTick = Date.now();
    dirty = true;
    const reason = b.pending > 0 ? `Loading ${b.pending} more instruments within the provider's rate limit` : `Data from ${provider}`;
    useMarket.setState({ feed: { mode: b.mode, provider, reason, stale: false, loading: false } });
    if (b.pending > 0) reload(6000);
  };
  /** Several reasons to refresh can come together, so they share one request. */
  const reload = (delay: number) => {
    if (loading || gen !== generation) return;
    loading = true;
    wanted = setTimeout(() => {
      loading = false;
      load().catch(() => reload(10_000));
    }, delay);
  };
  const publish = () => {
    if (!series.length) return;
    dirty = false;
    const board = buildBoard(market, series);
    useMarket.setState({ board, clock: Math.max(board.t1, ...series.map((s) => s.quote.ts / 1000)) });
  };

  try {
    await load();
  } catch {
    if (gen !== generation) return;
    useMarket.setState({ feed: { mode: "UNAVAILABLE", provider, reason: "The gateway could not load this market. Retrying.", stale: false, loading: false } });
    reload(10_000);
  }
  if (gen !== generation) return;
  publish();

  const close = openStream(market, {
    onTicks: (rows) => {
      lastTick = Date.now();
      series = foldTicks(series, rows);
      dirty = true;
    },
    onReload: () => reload(1500),
    onMode: (mode, reason) => useMarket.setState((s) => ({ feed: { ...s.feed, mode, reason: reason ?? s.feed.reason } })),
    onLink: (up) => {
      if (up && !linked && series.length) reload(500); // fill the gap left while disconnected
      linked = up;
    },
  });
  const timer = setInterval(() => {
    if (gen !== generation || document.hidden) return;
    if (dirty) publish();
    // Polled markets change in batches, so a longer silence is normal there.
    const quiet = Date.now() - lastTick > (useMarket.getState().feed.mode === "LIVE" ? 30_000 : 300_000);
    const stale = !linked || (quiet && isMarketOpen(def));
    if (stale !== useMarket.getState().feed.stale) useMarket.setState((s) => ({ feed: { ...s.feed, stale } }));
  }, 1000);
  const idx = () => fetchIndices(abort.signal).then((indices) => gen === generation && useMarket.setState({ indices }), () => undefined);
  void idx();
  const idxTimer = setInterval(idx, 30_000);
  abort.signal.addEventListener("abort", () => {
    close();
    clearTimeout(wanted);
    clearInterval(timer);
    clearInterval(idxTimer);
  });
}

/** Bars for the instrument workspace, from whichever source the board is using. */
export async function loadCandles(id: string, tf: Timeframe, signal?: AbortSignal): Promise<Candle[]> {
  const s = seriesOf(id);
  const { feed } = useMarket.getState();
  if (feed.mode === "SIMULATED") return s ? simHistory(s, tf) : [];
  if (!findInstrument(id)) return [];
  return fetchCandles(id, tf, signal);
}
