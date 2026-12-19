import React from "react";
import { useCurrentFrame } from "remotion";
import { CalloutBadge, FONT, KeywordLabel, textOutline } from "../components/CalloutBadge";
import { CheckIcon } from "../components/Icons";
import { CUES } from "../data/timeline";
import { fadeAfter, sceneEnd, springAt } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

/** 0–3s hook: counter-intuitive claim as a headline + proof labels. */
export const Scene_Hook: React.FC = () => {
  const f = useCurrentFrame();
  const end = sceneEnd("hook");
  const k1 = springAt(f, 0, { damping: 12, stiffness: 180 });
  const k2 = springAt(f, CUES.hookDung, { damping: 8, stiffness: 220 });
  const out = fadeAfter(f, end - 4, 8);
  return (
    <SceneWindow id="hook">
      <div style={{ position: "absolute", top: 300, left: 0, width: 1080, textAlign: "center", fontFamily: FONT, fontWeight: 900, opacity: out }}>
        <div style={{ fontSize: 66, color: "#fff", transform: `scale(${k1})`, ...textOutline(14), textShadow: "0 8px 0 rgba(0,0,0,.4)" }}>FREE COOKING GAS</div>
        <div style={{ fontSize: 94, color: "#ffe14d", marginTop: 0, transform: `scale(${k2}) rotate(-3deg)`, ...textOutline(22), textShadow: "0 10px 0 rgba(0,0,0,.4)" }}>
          FROM COW DUNG?!
        </div>
      </div>
      <KeywordLabel wx={935} wy={1520} at={CUES.hookDung + 6} until={end} text="cow dung" color="#ffffff" size={62} />
      <CalloutBadge wx={1560} wy={1250} at={CUES.hookNoSmell} until={end} icon={<CheckIcon size={50} />} size={48}>
        zero smell
      </CalloutBadge>
    </SceneWindow>
  );
};
