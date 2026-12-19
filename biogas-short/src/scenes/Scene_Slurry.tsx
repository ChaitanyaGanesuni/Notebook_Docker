import React from "react";
import { CalloutBadge, KeywordLabel } from "../components/CalloutBadge";
import { CUES } from "../data/timeline";
import { sceneEnd } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

export const Scene_Slurry: React.FC = () => {
  const end = sceneEnd("slurry");
  return (
    <SceneWindow id="slurry">
      <KeywordLabel wx={1600} wy={2100} at={CUES.slQuestion} until={CUES.slPush} text="overflow?" color="#ffffff" size={86} />
      <CalloutBadge wx={1600} wy={2180} at={CUES.slPush} until={CUES.slLabel} size={50} bg="#ffe14d">
        1 litre in = 1 litre out
      </CalloutBadge>
      <KeywordLabel wx={2180} wy={1610} at={CUES.slLabel} until={end + 8} text="SLURRY" color="#ffe14d" size={90} />
    </SceneWindow>
  );
};
