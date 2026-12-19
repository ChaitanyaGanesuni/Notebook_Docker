import React from "react";
import { CalloutBadge, KeywordLabel } from "../components/CalloutBadge";
import { DropIcon, DungIcon } from "../components/Icons";
import { CUES } from "../data/timeline";
import { sceneEnd } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

export const Scene_Input: React.FC = () => {
  const end = sceneEnd("input");
  return (
    <SceneWindow id="input">
      <KeywordLabel wx={975} wy={1290} at={CUES.inRavi} until={CUES.inKg + 4} text="Ravi" color="#ffffff" />
      <CalloutBadge wx={850} wy={1250} at={CUES.inKg} until={end} icon={<DungIcon size={50} />} size={48} tilt={-3}>
        25 kg dung
      </CalloutBadge>
      <CalloutBadge wx={1150} wy={1360} at={CUES.inWater} until={end} icon={<DropIcon size={50} />} size={48} tilt={3}>
        25 L water
      </CalloutBadge>
      <CalloutBadge sx={540} sy={1160} at={CUES.inWater + 14} until={end} size={40} bg="#ffe14d">
        1 : 1 mix, every day
      </CalloutBadge>
      <KeywordLabel wx={1240} wy={2000} at={CUES.inPour} until={end + 8} text="pour in!" color="#ffe14d" />
    </SceneWindow>
  );
};
