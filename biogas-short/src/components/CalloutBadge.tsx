import React from "react";
import { useCurrentFrame } from "remotion";
import { fadeAfter, springAt } from "../lib/anim";
import { getCamera, worldToScreen } from "./CameraRig";

export const FONT = "Poppins, 'Arial Black', sans-serif";

/** TikTok/Reels/Shorts safe zones: keep text away from top/bottom chrome and the right-side action rail. */
export const SAFE = { top: 210, bottom: 1690, left: 56, right: 1024, railRight: 900, railTop: 960 };

export const clampToSafe = (x: number, y: number, halfW: number, halfH: number) => {
  const cy = Math.max(SAFE.top + halfH, Math.min(SAFE.bottom - halfH, y));
  const maxR = cy + halfH > SAFE.railTop ? SAFE.railRight : SAFE.right;
  const cx = Math.max(SAFE.left + halfW, Math.min(maxR - halfW, x));
  return { x: cx, y: cy };
};

export const textOutline = (w: number, color = "#111") => ({
  WebkitTextStroke: `${w}px ${color}`,
  paintOrder: "stroke fill" as const,
});

type Anchor = { wx: number; wy: number } | { sx: number; sy: number };

const useAnchor = (a: Anchor, halfW: number, halfH: number) => {
  const frame = useCurrentFrame();
  if ("sx" in a) return clampToSafe(a.sx, a.sy, halfW, halfH);
  const p = worldToScreen(getCamera(frame), a.wx, a.wy);
  return clampToSafe(p.x, p.y, halfW, halfH);
};

/** Rounded white pill with bold dark text, e.g. "25 kg dung". Pops in at `at`, out at `until`. */
export const CalloutBadge: React.FC<
  Anchor & { at: number; until: number; children: React.ReactNode; icon?: React.ReactNode; size?: number; bg?: string; color?: string; tilt?: number; estW?: number }
> = ({ at, until, children, icon, size = 46, bg = "#ffffff", color = "#1b1b1b", tilt = 0, estW = 360, ...a }) => {
  const frame = useCurrentFrame();
  const k = springAt(frame, at, { damping: 10, stiffness: 190 });
  const out = fadeAfter(frame, until, 7);
  const pos = useAnchor(a as Anchor, estW / 2, size);
  if (frame < at || out <= 0) return null;
  const bob = Math.sin((frame - at) / 14) * 5;
  return (
    <div
      style={{
        position: "absolute",
        left: pos.x,
        top: pos.y + bob,
        transform: `translate(-50%, -50%) scale(${k * (0.85 + 0.15 * out)}) rotate(${tilt}deg)`,
        opacity: out,
        background: bg,
        color,
        fontFamily: FONT,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.05,
        padding: `${size * 0.32}px ${size * 0.55}px`,
        borderRadius: size * 0.6,
        border: "5px solid #1b1b1b",
        boxShadow: "0 10px 0 rgba(0,0,0,0.25), 0 18px 40px rgba(0,0,0,0.25)",
        whiteSpace: "nowrap",
        display: "flex",
        alignItems: "center",
        gap: size * 0.3,
      }}
    >
      {icon}
      <span>{children}</span>
    </div>
  );
};

/** Floating outlined keyword (yellow/red/white) anchored near the action. */
export const KeywordLabel: React.FC<Anchor & { at: number; until: number; text: string; color?: string; size?: number; tilt?: number }> = ({
  at,
  until,
  text,
  color = "#ffe14d",
  size = 76,
  tilt = -4,
  ...a
}) => {
  const frame = useCurrentFrame();
  const k = springAt(frame, at, { damping: 9, stiffness: 200 });
  const out = fadeAfter(frame, until, 7);
  const halfW = (text.length * size * 0.62) / 2;
  const pos = useAnchor(a as Anchor, halfW, size * 0.7);
  if (frame < at || out <= 0) return null;
  const float = Math.sin((frame - at) / 12) * 6;
  return (
    <div
      style={{
        position: "absolute",
        left: pos.x,
        top: pos.y + float - (1 - k) * 40,
        transform: `translate(-50%, -50%) scale(${0.4 + 0.6 * k}) rotate(${tilt}deg)`,
        opacity: Math.min(1, k * 1.5) * out,
        fontFamily: FONT,
        fontWeight: 900,
        fontSize: size,
        color,
        whiteSpace: "nowrap",
        letterSpacing: -1,
        ...textOutline(size * 0.2),
        textShadow: "0 8px 0 rgba(0,0,0,0.35)",
      }}
    >
      {text}
    </div>
  );
};
