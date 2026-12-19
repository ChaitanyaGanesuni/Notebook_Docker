import { loadFont } from "@remotion/fonts";
import React from "react";
import { Composition, staticFile } from "remotion";
import { DURATION_IN_FRAMES, FPS } from "./data/timeline";
import { Main } from "./Main";

for (const weight of ["700", "800", "900"]) {
  loadFont({ family: "Poppins", url: staticFile(`fonts/poppins-latin-${weight}-normal.woff2`), weight });
}

export const RemotionRoot: React.FC = () => (
  <Composition id="Main" component={Main} durationInFrames={DURATION_IN_FRAMES} fps={FPS} width={1080} height={1920} defaultProps={{ withAudio: true }} />
);
