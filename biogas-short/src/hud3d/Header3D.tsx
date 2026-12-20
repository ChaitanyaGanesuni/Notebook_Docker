import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { SCENES } from "../data3d/timeline";
import { clamp01, ease, GOLD, pop } from "./style";

const TITLE_FONT = "Poppins, Inter, sans-serif";
/** Words highlighted in on-screen titles. */
const HILITE = new Set(["cow", "dung", "biogas", "digester", "gas", "cooking", "slurry", "kitchen", "lpg", "fuel", "unexpected", "microorganisms"]);
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Large animated scene title (the on-screen story beat). Words pop in one by one; keywords are gold.
 *  The hook title is the biggest element on screen; the CTA title is a white comment card. */
export const Header3D: React.FC = () => {
  const f = useCurrentFrame();
  const sc = [...SCENES].reverse().find((s) => s.startFrame <= f) ?? SCENES[0];
  const local = f - sc.startFrame;
  const isHook = sc.id === "hook";
  const isCta = sc.id === "cta";
  const words = sc.header.split(" ");
  const out = 1 - ease(f, sc.endFrame - (isCta ? 16 : 6), isCta ? 10 : 6); // the CTA card clears just before the loop lands on frame 0
  const size = isHook ? 104 : isCta ? 64 : words.length > 5 ? 54 : 64;
  const card = pop(f, sc.startFrame, 13);

  const line = (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: size * 0.26, rowGap: 0, transform: isHook ? `scale(${1 + 0.1 * (1 - ease(f, 0, 14))})` : undefined }}>
      {words.map((w, i) => {
        const at = (isHook ? 0 : 2) + i * (isHook ? 2 : 2.5);
        // hook: the whole question is on screen from frame 0 (first-frame appeal), with a soft settle
        const t = isHook ? 1 : clamp01((local - at) / 6);
        const s = isHook ? 1 : pop(f, sc.startFrame + at, 11);
        const hl = HILITE.has(norm(w));
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              fontFamily: TITLE_FONT,
              fontWeight: 900,
              fontSize: size,
              lineHeight: 1.08,
              letterSpacing: -1,
              textTransform: "uppercase",
              color: isCta ? (hl ? "#e07a12" : "#111") : hl ? GOLD : "#fff",
              opacity: t,
              transform: isHook ? undefined : `translateY(${(1 - s) * 40}px) scale(${0.7 + 0.3 * s})`,
              textShadow: isCta ? "none" : "0 6px 22px rgba(0,0,0,0.7), 0 2px 0 rgba(0,0,0,0.55)",
              WebkitTextStroke: isCta ? undefined : "2px rgba(0,0,0,0.35)",
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: isHook ? 760 : 520, background: "linear-gradient(180deg, rgba(5,9,16,0.5) 0%, rgba(5,9,16,0) 100%)", opacity: isCta ? 0 : out }} />
      <div style={{ position: "absolute", top: isHook ? 260 : 230, left: 80, right: 160, display: "flex", justifyContent: "center", opacity: out }}>
        {isCta ? (
          <div
            style={{
              padding: "30px 40px 34px",
              borderRadius: 36,
              background: "rgba(255,255,255,0.95)",
              boxShadow: "0 22px 50px rgba(0,0,0,0.45)",
              transform: `translateY(${(1 - card) * -60}px) scale(${0.85 + 0.15 * card})`,
              opacity: Math.min(1, card * 1.4),
              textAlign: "center",
            }}
          >
            {line}
            <div style={{ fontFamily: TITLE_FONT, fontWeight: 800, fontSize: 40, color: "#555", marginTop: 14, opacity: clamp01((local - 24) / 8) }}>Tell me in the comments 👇</div>
          </div>
        ) : (
          line
        )}
      </div>
    </AbsoluteFill>
  );
};
