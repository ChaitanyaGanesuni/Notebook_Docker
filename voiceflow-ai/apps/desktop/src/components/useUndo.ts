import { useCallback, useState } from "react";

interface History<T> {
  past: T[];
  now: T;
  future: T[];
  /** Time of the last typed change, so a burst of typing undoes as one step. */
  typedAt: number;
}

const BURST_MS = 900;
const LIMIT = 200;

/** Undo and redo that cover typing and AI rewrites in one timeline. */
export function useUndo<T>(initial: T) {
  const [h, setH] = useState<History<T>>({ past: [], now: initial, future: [], typedAt: 0 });

  const set = useCallback((value: T, how: "typed" | "step" = "step") => {
    setH((h) => {
      if (Object.is(value, h.now)) return h;
      const t = Date.now();
      const joins = how === "typed" && t - h.typedAt < BURST_MS && h.past.length > 0;
      return { past: joins ? h.past : [...h.past, h.now].slice(-LIMIT), now: value, future: [], typedAt: how === "typed" ? t : 0 };
    });
  }, []);
  const undo = useCallback(() => setH((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1]!, future: [h.now, ...h.future], typedAt: 0 } : h)), []);
  const redo = useCallback(() => setH((h) => (h.future.length ? { past: [...h.past, h.now], now: h.future[0]!, future: h.future.slice(1), typedAt: 0 } : h)), []);

  return { value: h.now, set, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}
