import type { Theme, Toast } from "@voiceflow/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { ApiError, api, onSessionEnd, type Me } from "./api";

export const PAGES = ["documents", "history", "team", "plan", "account"] as const;
export type Page = (typeof PAGES)[number];
const here = (): Page => PAGES.find((p) => location.hash === `#/${p}`) ?? "documents";

interface State {
  /** `undefined` until we know whether someone is signed in. */
  me: Me | null | undefined;
  unreachable: string | null;
  page: Page;
  theme: Theme;
  toast: Toast | null;
  say: (text: string, tone?: Toast["tone"]) => void;
}

let toasts = 0;
export const useApp = create<State>((set) => ({
  me: undefined,
  unreachable: null,
  page: here(),
  theme: "system",
  toast: null,
  say: (text, tone = "info") => set({ toast: { id: ++toasts, text, tone } }),
}));
const { setState: set, getState: get } = useApp;

window.addEventListener("hashchange", () => set({ page: here() }));
export const go = (page: Page) => void (location.hash = `#/${page}`);

/** Loads who is signed in and how they like the page to look. */
export async function enter(first: () => Promise<Me | null>): Promise<void> {
  const me = await first();
  if (me) set({ theme: (await api.settings()).theme });
  set({ me, unreachable: null });
}
export const start = () => enter(api.resume).catch((e: Error) => set({ unreachable: e.message }));

onSessionEnd(() => {
  if (get().me) get().say("Your session has ended. Sign in again.");
  set({ me: null });
});

export function setTheme(theme: Theme) {
  set({ theme });
  void attempt(() => api.saveSettings({ theme }));
}

/** Runs an action and shows its error, so that no failure is silent. */
export async function attempt<T>(f: () => Promise<T>): Promise<T | undefined> {
  try {
    return await f();
  } catch (e) {
    if ((e as ApiError).code !== "not_authenticated") get().say((e as Error).message, "error");
    return undefined;
  }
}

/** Loads data for a page. An older answer never replaces a newer one. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[], delay = 0) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const turn = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const data = await load();
      if (mine === turn.current) setState({ data, error: null });
    } catch (e) {
      if (mine === turn.current) setState((s) => ({ ...s, error: (e as Error).message }));
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setTimeout(() => void reload(), delay);
    return () => clearTimeout(t);
  }, [reload]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (f: (d: T) => T) => setState((s) => (s.data === null ? s : { ...s, data: f(s.data) }));
  return { ...state, reload, change };
}
