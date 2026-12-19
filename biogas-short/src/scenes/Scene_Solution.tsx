import React from "react";
import { CalloutBadge, KeywordLabel } from "../components/CalloutBadge";
import { LockIcon } from "../components/Icons";
import { CUES } from "../data/timeline";
import { sceneEnd } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

export const Scene_Solution: React.FC = () => {
  const end = sceneEnd("solution");
  return (
    <SceneWindow id="solution">
      <KeywordLabel wx={1600} wy={1830} at={CUES.solReveal} until={CUES.solLabel} text="underground" color="#ffffff" />
      <CalloutBadge wx={1600} wy={2120} at={CUES.solSealed} until={end} icon={<LockIcon size={52} />} size={46}>
        airtight · no oxygen
      </CalloutBadge>
      <KeywordLabel wx={1600} wy={2560} at={CUES.solLabel} until={end + 6} text="BIOGAS DIGESTER" color="#ffe14d" size={80} tilt={-3} />
    </SceneWindow>
  );
};
