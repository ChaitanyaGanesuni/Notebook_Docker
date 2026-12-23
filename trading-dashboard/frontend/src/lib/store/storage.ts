import { createJSONStorage } from "zustand/middleware";

const memory = new Map<string, string>();

/** The browser's storage, or null where it is blocked (strict privacy settings, sandboxed frames). */
function local(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export const storageBlocked = () => local() === null;

/** Falls back to memory, so the dashboard still opens when nothing can be saved. */
export const safeStorage = <T>() =>
  createJSONStorage<T>(() => ({
    getItem: (k) => {
      try {
        const text = memory.get(k) ?? local()?.getItem(k) ?? null;
        if (text) JSON.parse(text);
        return text;
      } catch {
        return null; // Unreadable data starts afresh.
      }
    },
    setItem: (k, v) => {
      try {
        const s = local();
        if (!s) throw new Error("blocked");
        s.setItem(k, v);
        memory.delete(k);
      } catch {
        memory.set(k, v);
      }
    },
    removeItem: (k) => {
      memory.delete(k);
      local()?.removeItem(k);
    },
  }));
