import React from "react";
import { CalloutBadge, KeywordLabel } from "../components/CalloutBadge";
import { ClockIcon } from "../components/Icons";
import { CUES } from "../data/timeline";
import { sceneEnd } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

export const Scene_Cooking: React.FC = () => {
  const end = sceneEnd("cooking");
  return (
    <SceneWindow id="cooking">
      <CalloutBadge wx={1700} wy={1330} at={CUES.cookHours} until={end} icon={<ClockIcon size={52} />} size={48}>
        ≈ 2 hrs / day
      </CalloutBadge>
      <KeywordLabel wx={1420} wy={1400} at={CUES.cookLpg + 4} until={end + 6} text="no LPG" color="#ff5a4f" size={66} tilt={-6} />
      <KeywordLabel wx={1150} wy={1300} at={CUES.cookWood + 4} until={end + 6} text="no smoke" color="#ff5a4f" size={66} tilt={5} />
    </SceneWindow>
  );
};
