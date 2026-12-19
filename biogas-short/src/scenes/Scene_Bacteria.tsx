import React from "react";
import { CalloutBadge, KeywordLabel } from "../components/CalloutBadge";
import { DayCounter } from "../components/HudWidgets";
import { BacteriaIcon, CrossIcon } from "../components/Icons";
import { CUES } from "../data/timeline";
import { sceneEnd } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

export const Scene_Bacteria: React.FC = () => {
  const end = sceneEnd("bacteria");
  return (
    <SceneWindow id="bacteria">
      <DayCounter at={CUES.bacDay} countFrom={CUES.bacWeeks} countTo={CUES.bacHappy - 2} until={end} />
      <KeywordLabel wx={1600} wy={2240} at={CUES.bacDay + 10} until={CUES.bacAppear} text="nothing…" color="#ffffff" />
      <CalloutBadge wx={1600} wy={2290} at={CUES.bacAppear} until={CUES.bacOxygen} icon={<BacteriaIcon size={54} happy={false} />} size={46}>
        anaerobic bacteria
      </CalloutBadge>
      <CalloutBadge wx={1600} wy={2200} at={CUES.bacOxygen} until={CUES.bacWeeks} icon={<CrossIcon size={48} />} size={42} bg="#fff1f0">
        oxygen = enemy
      </CalloutBadge>
      <KeywordLabel sx={680} sy={640} at={CUES.bacWeeks} until={CUES.bacHappy} text="2–4 weeks…" color="#ffe14d" size={70} />
      <KeywordLabel wx={1600} wy={2180} at={CUES.bacFeast} until={end + 8} text="feasting!" color="#7CFC6a" size={84} />
    </SceneWindow>
  );
};
