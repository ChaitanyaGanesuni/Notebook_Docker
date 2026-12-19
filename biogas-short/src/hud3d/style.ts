import { interpolate, spring } from "remotion";
import { FPS } from "../data3d/timeline";

export const GOLD = "#F5B041";
export const INK = "#0d1420";
export const SANS = "Inter, sans-serif";
export const SERIF = "Lora, serif";
/** 1080x1920 platform safe zone: keep text out of the top 150px, bottom 380px and right 140px (UI buttons). */
export const SAFE = { top: 150, bottom: 1920 - 380, left: 70, right: 1080 - 140 };

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (f: number, from: number, dur: number) => {
  const t = clamp01((f - from) / dur);
  return t * t * (3 - 2 * t);
};
export const pop = (f: number, at: number, damping = 14) => spring({ frame: f - at, fps: FPS, config: { damping, stiffness: 160, mass: 0.7 } });
export const fadeWindow = (f: number, a: number, b: number, inDur = 10, outDur = 10) =>
  interpolate(f, [a, a + inDur, b - outDur, b], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

export const shadow = "0 4px 18px rgba(0,0,0,0.55), 0 1px 3px rgba(0,0,0,0.7)";

/** Frosted dark glass card behind widgets. */
export const glass: React.CSSProperties = {
  background: "linear-gradient(160deg, rgba(14,22,36,0.72), rgba(10,14,24,0.55))",
  border: "1.5px solid rgba(245,176,65,0.45)",
  borderRadius: 26,
  boxShadow: "0 18px 50px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08)",
  backdropFilter: "blur(10px)",
};
