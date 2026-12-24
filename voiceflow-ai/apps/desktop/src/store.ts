import { create } from "zustand";
import { api, on, toError, type Bootstrap, type Session, type Settings } from "./api";

export type Page = "dictate" | "history" | "documents" | "meetings" | "templates" | "dictionary" | "usage" | "settings";
/** The page that started an in-app take and will use its result. */
export type Owner = "dictate" | "document" | "meeting";

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "error";
}

interface State {
  boot: Bootstrap | null;
  bootError: string | null;
  session: Session | null;
  owner: Owner;
  page: Page;
  settingsSection: string;
  toast: Toast | null;
  /** Changes whenever stored data changes outside the open page. */
  dataVersion: number;
  openDocument: string | null;
  go: (page: Page, section?: string) => void;
  setOwner: (o: Owner) => void;
  refresh: () => Promise<void>;
  patch: (p: Partial<Settings>) => Promise<boolean>;
  say: (text: string, tone?: Toast["tone"]) => void;
  clearToast: () => void;
}

let toastId = 0;

export const useApp = create<State>((set, get) => ({
  boot: null,
  bootError: null,
  session: null,
  owner: "dictate",
  page: "dictate",
  settingsSection: "general",
  toast: null,
  dataVersion: 0,
  openDocument: null,
  go: (page, section) => set({ page, ...(section ? { settingsSection: section } : {}) }),
  setOwner: (owner) => set({ owner }),
  refresh: async () => {
    try {
      set({ boot: await api.bootstrap(), bootError: null });
    } catch (e) {
      set({ bootError: toError(e).message });
    }
  },
  patch: async (p) => {
    const boot = get().boot;
    if (!boot) return false;
    try {
      const settings = await api.saveSettings({ ...boot.settings, ...p });
      set({ boot: { ...get().boot!, settings } });
      return true;
    } catch (e) {
      get().say(toError(e).message, "error");
      return false;
    }
  },
  say: (text, tone = "info") => set({ toast: { id: ++toastId, text, tone } }),
  clearToast: () => set({ toast: null }),
}));

/** Runs an action and shows its error, so that no failure is silent. */
export async function attempt<T>(f: () => Promise<T>): Promise<T | undefined> {
  try {
    return await f();
  } catch (e) {
    const err = toError(e);
    if (err.code !== "cancelled") useApp.getState().say(err.message, "error");
    return undefined;
  }
}

/** Loads the first state and follows changes. Returns a cleanup function. */
export function connect(): () => void {
  const { refresh } = useApp.getState();
  void refresh();
  // An event that arrives before this answer is newer than it.
  void api.session().then((session) => useApp.setState((s) => (s.session ? s : { session })));
  const offs = [
    on<Session>("session", (session) => useApp.setState({ session })),
    on("settings-changed", () => void refresh()),
    on("data-changed", () => useApp.setState((s) => ({ dataVersion: s.dataVersion + 1 }))),
  ];
  return () => offs.forEach((f) => f());
}

export const busy = (s: Session | null) => s?.phase === "recording" || s?.phase === "paused" || s?.phase === "processing";

export function useBoot(): Bootstrap {
  const boot = useApp((s) => s.boot);
  if (!boot) throw new Error("Used before the app loaded");
  return boot;
}
