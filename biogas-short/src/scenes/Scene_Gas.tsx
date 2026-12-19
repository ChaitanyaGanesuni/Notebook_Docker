import React from "react";
import { CalloutBadge, KeywordLabel } from "../components/CalloutBadge";
import { GasGauge } from "../components/HudWidgets";
import { FlameIcon } from "../components/Icons";
import { CUES } from "../data/timeline";
import { sceneEnd } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

export const Scene_Gas: React.FC = () => {
  const end = sceneEnd("gas");
  return (
    <SceneWindow id="gas">
      <GasGauge at={CUES.gasFill - 6} fillFrom={CUES.gasFill} until={CUES.gasIgnite} />
      <KeywordLabel wx={1600} wy={2080} at={CUES.gasFill} until={CUES.gasFlow} text="BIOGAS" color="#ffe14d" size={90} />
      <CalloutBadge wx={1600} wy={2230} at={CUES.gasMethane} until={CUES.gasFlow + 6} size={46}>
        ~60% methane
      </CalloutBadge>
      <KeywordLabel wx={1500} wy={1880} at={CUES.gasFlow} until={CUES.gasIgnite} text="up the pipe" color="#ffffff" size={64} />
      <CalloutBadge wx={1730} wy={1360} at={CUES.gasIgnite + 4} until={end + 4} icon={<FlameIcon size={52} />} size={46} bg="#fff6e0">
        free flame
      </CalloutBadge>
    </SceneWindow>
  );
};
