import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { EditorialCaptions } from "./hud3d/EditorialCaptions";
import { Header3D } from "./hud3d/Header3D";
import { Overlay3D } from "./hud3d/Overlay3D";
import { Widgets3D } from "./hud3d/Widgets3D";
import { Scene3D } from "./three/Scene3D";

/** STYLE_B_3D_DIORAMA: three.js world (Scene3D) + HTML HUD layers on top. */
export const Main3D: React.FC<{ withAudio?: boolean }> = ({ withAudio = true }) => (
  <AbsoluteFill style={{ backgroundColor: "#0b1526" }}>
    <Scene3D />
    <Overlay3D />
    <Widgets3D />
    <Header3D />
    <EditorialCaptions />
    {withAudio && <Audio src={staticFile("3d/mix.mp3")} />}
  </AbsoluteFill>
);
