import React from "react";
import { useCurrentFrame } from "remotion";
import { SceneId } from "../data/timeline";
import { sceneEnd, sceneStart } from "../lib/anim";

/** Mounts a scene's overlay layer only during its window (+ a short tail so exits can animate). */
export const SceneWindow: React.FC<{ id: SceneId; tail?: number; children: React.ReactNode }> = ({ id, tail = 14, children }) => {
  const f = useCurrentFrame();
  if (f < sceneStart(id) || f >= sceneEnd(id) + tail) return null;
  return <>{children}</>;
};
