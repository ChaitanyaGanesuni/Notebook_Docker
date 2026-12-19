import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { SCENES } from "../data3d/timeline";
import { clamp01, ease, GOLD, SANS, shadow } from "./style";

/** Gold uppercase stop header: — NO. 1 · THE COWSHED — with drawn divider lines and a 5-dot progress row. */
export const Header3D: React.FC = () => {
  const f = useCurrentFrame();
  const sc = [...SCENES].reverse().find((s) => s.startFrame <= f) ?? SCENES[0];
  const local = f - sc.startFrame;
  const out = sc.id === "cta" ? 1 : 1 - ease(f, sc.endFrame - 8, 8);
  const inT = ease(local, 2, 14);
  const line = ease(local, 6, 18);
  const text = sc.id === "cta" ? "THE FULL LOOP · 5 STOPS" : sc.header;
  const reached = sc.id === "cta" ? 5 : sc.stop;
  const letter = 14 - 6 * inT;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* soft top vignette for legibility over bright skies */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 560, background: "linear-gradient(180deg, rgba(5,9,16,0.62) 0%, rgba(5,9,16,0.28) 55%, rgba(5,9,16,0) 100%)" }} />
      <div style={{ position: "absolute", top: 168, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 22, opacity: inT * out }}>
        <div style={{ height: 3, width: 120 * line, background: `linear-gradient(90deg, rgba(245,176,65,0), ${GOLD})`, borderRadius: 2 }} />
        <div
          style={{
            fontFamily: SANS,
            fontWeight: 800,
            fontSize: 38,
            color: GOLD,
            letterSpacing: letter,
            textShadow: shadow,
            whiteSpace: "nowrap",
            filter: `blur(${(1 - inT) * 8}px)`,
          }}
        >
          {text}
        </div>
        <div style={{ height: 3, width: 120 * line, background: `linear-gradient(270deg, rgba(245,176,65,0), ${GOLD})`, borderRadius: 2 }} />
      </div>
      {/* progress row */}
      <div style={{ position: "absolute", top: 232, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 16, opacity: inT * out }}>
        {[1, 2, 3, 4, 5].map((n) => {
          const on = n <= reached;
          const cur = n === sc.stop;
          const k = cur ? clamp01((local - 10) / 10) : 1;
          return (
            <div
              key={n}
              style={{
                width: cur ? 44 : 14,
                height: 14,
                borderRadius: 7,
                background: on ? GOLD : "rgba(255,255,255,0.28)",
                boxShadow: on ? `0 0 ${10 + 8 * k}px rgba(245,176,65,0.85)` : "none",
                transition: "none",
                opacity: on ? 0.6 + 0.4 * k : 1,
              }}
            />
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
