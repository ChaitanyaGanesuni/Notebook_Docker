import { flushSync } from "react-dom";

export type Theme = "paper" | "dark" | "system";

let stop: (() => void) | null = null;

/** Applies a theme and, for "system", follows the operating system's setting. */
export function applyTheme(theme: Theme, changed?: (dark: boolean) => void) {
  stop?.();
  stop = null;
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  const set = () => {
    const dark = theme === "dark" || (theme === "system" && !!media?.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "paper";
    changed?.(dark);
  };
  set();
  if (theme === "system" && media) {
    media.addEventListener("change", set);
    stop = () => media.removeEventListener("change", set);
  }
}

export const isDark = () => document.documentElement.dataset.theme === "dark";

/** Changes the theme outward from a point on the screen. `update` stores the choice. */
export function turnTheme(theme: Theme, from: { x: number; y: number }, update: () => void) {
  const root = document.documentElement;
  const change = () => {
    applyTheme(theme);
    flushSync(update);
  };
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  root.dataset.switching = "";
  root.style.setProperty("--from-x", `${from.x}px`);
  root.style.setProperty("--from-y", `${from.y}px`);
  void document.startViewTransition(change).finished.finally(() => delete root.dataset.switching);
}
