import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { AnimatedCaptions } from "./components/AnimatedCaptions";
import { CameraRig } from "./components/CameraRig";
import { BeatTag, HandleWatermark } from "./components/HudWidgets";
import { Scene_Bacteria } from "./scenes/Scene_Bacteria";
import { Scene_CTA } from "./scenes/Scene_CTA";
import { Scene_Cooking } from "./scenes/Scene_Cooking";
import { Scene_Fertilizer } from "./scenes/Scene_Fertilizer";
import { Scene_Gas } from "./scenes/Scene_Gas";
import { Scene_Hook } from "./scenes/Scene_Hook";
import { Scene_Input } from "./scenes/Scene_Input";
import { Scene_Problem } from "./scenes/Scene_Problem";
import { Scene_Slurry } from "./scenes/Scene_Slurry";
import { Scene_Solution } from "./scenes/Scene_Solution";
import { Scene_Summary } from "./scenes/Scene_Summary";
import { World } from "./world/World";

/** Vignette + top/bottom gradients keep white text legible over any part of the world. */
const Grade: React.FC = () => (
  <AbsoluteFill
    style={{
      background:
        "linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.32) 100%), radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.28) 100%)",
    }}
  />
);

export const Main: React.FC<{ withAudio?: boolean }> = ({ withAudio = true }) => (
  <AbsoluteFill style={{ backgroundColor: "#8fd0f0", overflow: "hidden" }}>
    <CameraRig>
      <World />
    </CameraRig>
    <Grade />
    <Scene_Hook />
    <Scene_Problem />
    <Scene_Solution />
    <Scene_Input />
    <Scene_Bacteria />
    <Scene_Gas />
    <Scene_Cooking />
    <Scene_Slurry />
    <Scene_Fertilizer />
    <Scene_Summary />
    <Scene_CTA />
    <BeatTag />
    <AnimatedCaptions />
    <HandleWatermark />
    {withAudio && <Audio src={staticFile("mix.mp3")} />}
  </AbsoluteFill>
);
