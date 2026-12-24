import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cx } from "./controls";
import { FAR, NEAR, RidgeField, type RidgeMode, type View } from "./ridges";

export type { RidgeMode } from "./ridges";

export interface LevelSource {
  /** Calls back with levels from 0 to 1. Returns an unsubscribe function. */
  subscribe(cb: (level: number) => void): () => void;
}

/**
 * Hills that carry the live voice. During a recording they show only measured levels,
 * so low, still hills mean that the microphone hears nothing.
 *
 * `middle` is drawn between the far and the near hills, which is where the sun belongs.
 */
export function Scene({
  source,
  mode,
  horizon = 0.6,
  origin = 0.5,
  scale = 1,
  ground = 0,
  middle,
  children,
  className,
}: {
  source?: LevelSource;
  mode: RidgeMode;
  horizon?: number;
  origin?: number;
  scale?: number;
  /** Room for text on the nearest hill, in pixels. */
  ground?: number;
  middle?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const far = useRef<HTMLCanvasElement>(null);
  const near = useRef<HTMLCanvasElement>(null);
  const calm = useReducedMotion() ?? false;
  const live = useRef({ mode, horizon, origin, scale, ground, calm });
  live.current = { mode, horizon, origin, scale, ground, calm };
  const wake = useRef(() => {});

  useEffect(() => {
    const el = root.current;
    const canvases = [far.current, near.current];
    const ctxs = canvases.map((c) => c?.getContext("2d"));
    if (!el || !ctxs[0] || !ctxs[1]) return;
    const field = new RidgeField();
    const view: View = { horizon: live.current.horizon, origin: live.current.origin, scale: live.current.scale, ground: live.current.ground };
    const style = getComputedStyle(el);
    let frame = 0;
    let last = 0;
    let width = 0;
    let height = 0;
    let changed = 0;

    const draw = (t: number) => {
      frame = 0;
      const now = live.current;
      field.mode = now.mode;
      const quiet = field.settled && t - changed > 1600 && Math.abs(view.horizon - now.horizon) < 0.001;
      // At rest the hills drift slowly, so 30 pictures a second are enough.
      if (quiet && !now.calm && t - last < 30) return next();
      const dt = Math.min(0.1, (t - (last || t)) / 1000);
      last = t;
      field.step(dt);
      const k = 1 - Math.exp(-dt * 5);
      view.horizon += (now.horizon - view.horizon) * k;
      view.origin += (now.origin - view.origin) * k;
      view.scale += (now.scale - view.scale) * k;
      view.ground += (now.ground - view.ground) * k;
      el.style.setProperty("--level", field.level.toFixed(3));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvases.forEach((c, i) => {
        const [pw, ph] = [Math.round(width * dpr), Math.round(height * dpr)];
        if (c!.width !== pw || c!.height !== ph) [c!.width, c!.height] = [pw, ph];
        const ctx = ctxs[i]!;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        field.draw(ctx, width, height, i ? NEAR : FAR, style, view);
      });
      // Nobody watches a landscape at rest behind another window, so it stops there and saves the battery.
      if (!(quiet && (now.calm || !document.hasFocus()))) next();
    };
    const next = () => {
      if (!frame && !document.hidden && width) frame = requestAnimationFrame(draw);
    };
    wake.current = () => {
      changed = performance.now();
      next();
    };
    const resize = new ResizeObserver(() => {
      width = el.clientWidth;
      height = el.clientHeight;
      wake.current();
    });
    resize.observe(el);
    const theme = new MutationObserver(() => wake.current());
    theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    const seen = () => ((last = 0), wake.current());
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("focus", seen);
    const off = source?.subscribe((l) => {
      field.hear(l);
      next();
    });
    return () => {
      off?.();
      resize.disconnect();
      theme.disconnect();
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("focus", seen);
      cancelAnimationFrame(frame);
      wake.current = () => {};
    };
  }, [source]);
  useEffect(() => wake.current(), [mode, horizon, origin, scale, ground]);

  return (
    <div ref={root} data-mode={mode} className={cx("scene grain", className)} style={{ "--horizon": `${horizon * 100}%`, "--level": 0 } as CSSProperties}>
      <canvas ref={far} className="pointer-events-none absolute inset-0 z-0 size-full" aria-hidden="true" />
      {middle}
      <canvas ref={near} className="pointer-events-none absolute inset-0 z-[2] size-full" aria-hidden="true" />
      {children}
    </div>
  );
}

/** The logo: a sun over a ridge that is also a waveform. */
export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <circle cx="21" cy="11" r="6.4" fill="var(--sun)" />
      <path d="M2 21.5c2.2 0 2.6-6.5 5-6.5s2.7 5 4.6 5 2.4-10.5 4.9-10.5S19.6 20 21.9 20s2.4-3.6 4.4-3.6 1.9 3.1 3.7 3.1V26a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="var(--sheet)" />
      <path d="M2 21.5c2.2 0 2.6-6.5 5-6.5s2.7 5 4.6 5 2.4-10.5 4.9-10.5S19.6 20 21.9 20s2.4-3.6 4.4-3.6 1.9 3.1 3.7 3.1V26a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="currentColor" />
    </svg>
  );
}
