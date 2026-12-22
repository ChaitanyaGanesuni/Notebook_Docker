"use client";
import { create } from "zustand";
import type { Panel } from "./prefs";

interface UiState {
  panel: Panel;
  search: boolean;
  /** Instrument open in the workspace. */
  open: string | null;
  /** Instrument under the pointer on the board. */
  hover: string | null;
  hoverSector: string | null;
  /** Sector filter applied to the signals table. */
  sector: string | null;
  /** Bumped to replay the opening animation. */
  replay: number;
  toast: { id: number; text: string; tone: "ok" | "bad" | "info" } | null;
  set: (p: Partial<Omit<UiState, "set" | "notify">>) => void;
  notify: (text: string, tone?: "ok" | "bad" | "info") => void;
}

export const useUi = create<UiState>()((set) => ({
  panel: null,
  search: false,
  open: null,
  hover: null,
  hoverSector: null,
  sector: null,
  replay: 0,
  toast: null,
  set: (p) => set(p),
  notify: (text, tone = "info") => set({ toast: { id: Date.now(), text, tone } }),
}));
