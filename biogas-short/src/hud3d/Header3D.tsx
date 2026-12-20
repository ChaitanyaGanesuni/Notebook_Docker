import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { SCENES } from "../data3d/timeline";
import { ease, GOLD, SANS, shadow } from "./style";

/** Stop label ("NO. 1 · THE COWSHED") shown for ~1.3 s at the start of each stop, then gone.
 *  No label in the hook: frame 0 stays clean (VIRAL_RULES §HUD). */
export const Header3D: React.FC = () => {
  const f = useCurrentFrame();
  const sc = [...SCENES].reverse().find((s) => s.startFrame <= f) ?? SCENES[0];
  if (sc.stop === 0) return null;
  const local = f - sc.startFrame;
  const HOLD = 40;
  const inT = ease(local, 0, 10);
  const out = 1 - ease(local, HOLD, 10);
  const a = inT * out;
  if (a <= 0) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 380, background: "linear-gradient(180deg, rgba(5,9,16,0.45) 0%, rgba(5,9,16,0) 100%)", opacity: a }} />
      <div style={{ position: "absolute", top: 170, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: a }}>
        <div
          style={{
            fontFamily: SANS,
            fontWeight: 800,
            fontSize: 46,
            color: GOLD,
            letterSpacing: 14 - 6 * inT,
            textShadow: shadow,
            whiteSpace: "nowrap",
            transform: `translateY(${(1 - inT) * -20}px)`,
          }}
        >
          {sc.header}
        </div>
      </div>
    </AbsoluteFill>
  );
};
