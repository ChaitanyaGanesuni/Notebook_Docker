import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import { CUES, SCENES } from "./data3d/timeline";
import { EditorialCaptions } from "./hud3d/EditorialCaptions";
import { Header3D } from "./hud3d/Header3D";
import { Overlay3D } from "./hud3d/Overlay3D";
import { Widgets3D } from "./hud3d/Widgets3D";
import { Scene3D } from "./three/Scene3D";

/** Hard cuts that get a whip transition (motion blur + punch-in), matching the whoosh SFX. */
const WHIPS = [SCENES.find((s) => s.id === "s1")!.startFrame, SCENES.find((s) => s.id === "cta")!.startFrame, CUES.ctaLoop - 7];

const Whip: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  // strongest on the frame before and the frame of the cut, gone 4 frames later
  const w = Math.max(0, ...WHIPS.map((c) => (f < c ? 1 - (c - 1 - f) / 3 : 1 - (f - c) / 4)).map((x) => Math.min(1, x)));
  if (w <= 0.01) return <AbsoluteFill>{children}</AbsoluteFill>;
  return <AbsoluteFill style={{ filter: `blur(${w * 16}px) brightness(${1 + w * 0.15})`, transform: `scale(${1 + w * 0.08})` }}>{children}</AbsoluteFill>;
};

/** STYLE_B_3D_DIORAMA: three.js world (Scene3D) + HTML HUD layers on top. */
export const Main3D: React.FC<{ withAudio?: boolean }> = ({ withAudio = true }) => (
  <AbsoluteFill style={{ backgroundColor: "#0b1526" }}>
    <Whip>
      <Scene3D />
    </Whip>
    <Overlay3D />
    <Widgets3D />
    <Header3D />
    <EditorialCaptions />
    {withAudio && <Audio src={staticFile("3d/mix.mp3")} />}
  </AbsoluteFill>
);
