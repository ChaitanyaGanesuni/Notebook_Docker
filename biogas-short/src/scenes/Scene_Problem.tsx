import React from "react";
import { CalloutBadge, KeywordLabel } from "../components/CalloutBadge";
import { CrossIcon, DungIcon } from "../components/Icons";
import { CUES } from "../data/timeline";
import { sceneEnd } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

export const Scene_Problem: React.FC = () => {
  const end = sceneEnd("problem");
  return (
    <SceneWindow id="problem">
      <KeywordLabel wx={330} wy={1150} at={CUES.probCows} until={CUES.probStink} text="2 cows" color="#ffffff" />
      <CalloutBadge wx={935} wy={1430} at={CUES.probKg} until={CUES.probStink} icon={<DungIcon size={54} />} size={50}>
        25 kg / day
      </CalloutBadge>
      <KeywordLabel wx={900} wy={1420} at={CUES.probStink} until={end} text="stinks!" color="#9be15d" tilt={-8} />
      <KeywordLabel wx={1110} wy={1480} at={CUES.probFlies} until={end} text="flies" color="#ffffff" tilt={6} size={64} />
      <CalloutBadge wx={1000} wy={1000} at={CUES.probMethane} until={end} icon={<CrossIcon size={50} />} size={46} bg="#fff1f0">
        CH₄ → into the sky
      </CalloutBadge>
    </SceneWindow>
  );
};
