import React from "react";
import { useCurrentFrame } from "remotion";
import { FONT, KeywordLabel, textOutline } from "../components/CalloutBadge";
import { Checklist } from "../components/HudWidgets";
import { CUES } from "../data/timeline";
import { fadeAfter, sceneEnd, sceneStart, springAt } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

/** Zoomed-out closed-loop summary with a checklist that ticks on each spoken link. */
export const Scene_Summary: React.FC = () => {
  const f = useCurrentFrame();
  const end = sceneEnd("summary");
  const stamp = springAt(f, CUES.sum4 + 6, { damping: 7, stiffness: 240 });
  const out = fadeAfter(f, end, 10);
  return (
    <SceneWindow id="summary">
      <Checklist
        at={sceneStart("summary") + 4}
        until={end}
        items={[
          { label: "Dung  →  Biogas", at: CUES.sum1 },
          { label: "Biogas  →  Dinner", at: CUES.sum2 },
          { label: "Slurry  →  Fertilizer", at: CUES.sum3 },
          { label: "Fodder  →  Cows  →  Dung", at: CUES.sum4 },
        ]}
      />
      <KeywordLabel wx={935} wy={1430} at={CUES.sum1 - 4} until={end} text="dung" color="#ffffff" size={44} tilt={0} />
      <KeywordLabel wx={1730} wy={1250} at={CUES.sum2 - 4} until={end} text="gas" color="#ffe14d" size={44} tilt={0} />
      <KeywordLabel wx={2620} wy={1250} at={CUES.sum3 - 4} until={end} text="fodder" color="#7CFC6a" size={44} tilt={0} />
      {f >= CUES.sum4 + 6 && (
        <div
          style={{
            position: "absolute",
            left: 540,
            top: 1150,
            transform: `translate(-50%,-50%) scale(${stamp}) rotate(-8deg)`,
            opacity: out,
            fontFamily: FONT,
            fontWeight: 900,
            fontSize: 110,
            color: "#ffe14d",
            whiteSpace: "nowrap",
            ...textOutline(22),
            textShadow: "0 10px 0 rgba(0,0,0,.4)",
          }}
        >
          ZERO WASTE
        </div>
      )}
    </SceneWindow>
  );
};
