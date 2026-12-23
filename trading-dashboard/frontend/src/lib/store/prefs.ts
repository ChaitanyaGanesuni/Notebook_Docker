"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { safeStorage } from "./storage";
import type { MarketId, Timeframe } from "../types";

export type Theme = "dark" | "light";
/** full = the reference layout, cards = no flow chart, flow = chart plus top picks only. */
export type LayoutId = "full" | "cards" | "flow";
export type Panel = "overview" | "watchlist" | "signals" | "paper" | "settings" | null;

export interface Widgets {
  indexTape: boolean;
  strip: boolean;
  sectors: boolean;
  particles: boolean;
  heroCharts: boolean;
}
export interface Indicators {
  volume: boolean;
  ema: boolean;
  vwap: boolean;
  levels: boolean;
  rsi: boolean;
  macd: boolean;
}

export interface PrefsState {
  market: MarketId;
  timeframe: Timeframe;
  theme: Theme;
  layout: LayoutId;
  widgets: Widgets;
  indicators: Indicators;
  railOpen: boolean;
  /** Show a labelled simulated session when no real feed is available. */
  allowSim: boolean;
  watchlist: string[];
  /** Last instrument opened, per market. */
  selected: Partial<Record<MarketId, string>>;
}

export const DEFAULT_PREFS: PrefsState = {
  market: "NSE",
  timeframe: "5m",
  theme: "dark",
  layout: "full",
  widgets: { indexTape: true, strip: true, sectors: true, particles: true, heroCharts: true },
  indicators: { volume: true, ema: true, vwap: true, levels: true, rsi: true, macd: false },
  railOpen: false,
  allowSim: true,
  watchlist: [],
  selected: {},
};

interface PrefsActions {
  set: (p: Partial<PrefsState>) => void;
  toggleWidget: (k: keyof Widgets) => void;
  toggleIndicator: (k: keyof Indicators) => void;
  toggleWatch: (id: string) => void;
  reset: () => void;
}

/** Preferences only. No keys, tokens or broker data are ever written to localStorage. */
export const usePrefs = create<PrefsState & PrefsActions>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFS,
      set: (p) => set(p),
      toggleWidget: (k) => set((s) => ({ widgets: { ...s.widgets, [k]: !s.widgets[k] } })),
      toggleIndicator: (k) => set((s) => ({ indicators: { ...s.indicators, [k]: !s.indicators[k] } })),
      toggleWatch: (id) => set((s) => ({ watchlist: s.watchlist.includes(id) ? s.watchlist.filter((x) => x !== id) : [...s.watchlist, id] })),
      reset: () => set({ ...DEFAULT_PREFS }),
    }),
    {
      name: "orderflow.prefs",
      storage: safeStorage(),
      version: 1,
      skipHydration: true,
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<PrefsState>;
        return { ...current, ...s, widgets: { ...current.widgets, ...s.widgets }, indicators: { ...current.indicators, ...s.indicators } };
      },
    },
  ),
);
