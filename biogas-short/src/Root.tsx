import { loadFont } from "@remotion/fonts";
import React from "react";
import { Composition, staticFile } from "remotion";
import { DURATION_IN_FRAMES, FPS } from "./data/timeline";
import { Main } from "./Main";
import { Main3D } from "./Main3D";
import { DURATION_IN_FRAMES as DUR3D } from "./data3d/timeline";

for (const weight of ["700", "800", "900"]) {
  loadFont({ family: "Poppins", url: staticFile(`fonts/poppins-latin-${weight}-normal.woff2`), weight });
}

loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-500-normal.woff2"), weight: "500" });
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-600-normal.woff2"), weight: "600" });
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-800-normal.woff2"), weight: "800" });
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-700-normal.woff2"), weight: "700" });
loadFont({ family: "Lora", url: staticFile("fonts/lora-latin-600-italic.woff2"), weight: "600", style: "italic" });
loadFont({ family: "Lora", url: staticFile("fonts/lora-latin-700-italic.woff2"), weight: "700", style: "italic" });

export const RemotionRoot: React.FC = () => (
  <>
  <Composition id="Main" component={Main} durationInFrames={DURATION_IN_FRAMES} fps={FPS} width={1080} height={1920} defaultProps={{ withAudio: true }} />
  <Composition id="Main3D" component={Main3D} durationInFrames={DUR3D} fps={FPS} width={1080} height={1920} defaultProps={{ withAudio: true }} />
  </>
);
