import React from "react";
import { useCurrentFrame } from "remotion";
import { CalloutBadge, KeywordLabel } from "../components/CalloutBadge";
import { getCamera, worldToScreen } from "../components/CameraRig";
import { HeartIcon, LeafIcon, MilkIcon } from "../components/Icons";
import { CUES } from "../data/timeline";
import { sceneEnd, springAt } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

const Hearts: React.FC<{ at: number; until: number }> = ({ at, until }) => {
  const f = useCurrentFrame();
  if (f < at || f > until) return null;
  const cam = getCamera(f);
  return (
    <>
      {[190, 470].flatMap((cx, c) =>
        [0, 1, 2].map((i) => {
          const t = ((f - at + i * 12 + c * 6) % 36) / 36;
          const p = worldToScreen(cam, cx - 120 + i * 40, 1440 - t * 220);
          const k = springAt(f, at + i * 3);
          return (
            <div key={`${c}-${i}`} style={{ position: "absolute", left: p.x, top: p.y, transform: `translate(-50%,-50%) scale(${k * (1 - t * 0.3)})`, opacity: Math.sin(Math.PI * t) }}>
              <HeartIcon size={60} />
            </div>
          );
        })
      )}
    </>
  );
};

export const Scene_Fertilizer: React.FC = () => {
  const end = sceneEnd("fertilizer");
  return (
    <SceneWindow id="fertilizer">
      <CalloutBadge wx={2520} wy={1430} at={CUES.ferFlow} until={CUES.ferCows} icon={<LeafIcon size={52} />} size={48}>
        free fertilizer
      </CalloutBadge>
      <KeywordLabel wx={2650} wy={1250} at={CUES.ferGrow} until={CUES.ferCows} text="greener!" color="#7CFC6a" size={84} />
      <Hearts at={CUES.ferCows} until={end + 10} />
      <CalloutBadge wx={560} wy={1260} at={CUES.ferMilk} until={end + 6} icon={<MilkIcon size={52} />} size={48} tilt={-3}>
        more milk
      </CalloutBadge>
      <KeywordLabel wx={900} wy={1530} at={CUES.ferDung} until={end + 8} text="more dung" color="#ffe14d" size={66} />
    </SceneWindow>
  );
};
