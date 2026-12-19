import React from "react";
import { spring, useCurrentFrame } from "remotion";
import { CAMERA_KEYS, FPS } from "../data/timeline";

export const VIEW_W = 1080;
export const VIEW_H = 1920;

export interface Cam { x: number; y: number; scale: number; speed: number }

/**
 * Pure camera solver: springs from the previous keyframe to the current one.
 * Zoom is interpolated in log-space so push-ins/pull-outs feel linear to the eye.
 */
export function getCamera(frame: number): Cam {
  const solve = (f: number) => {
    let i = 0;
    for (let k = 0; k < CAMERA_KEYS.length; k++) if (CAMERA_KEYS[k].frame <= f) i = k;
    const cur = CAMERA_KEYS[i];
    const prev = CAMERA_KEYS[Math.max(0, i - 1)];
    if (i === 0) return { x: cur.x, y: cur.y, scale: cur.scale };
    const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y) + Math.abs(Math.log(cur.scale / prev.scale)) * 900;
    const dur = Math.round(Math.min(46, 20 + dist / 70));
    const t = spring({ frame: f - cur.frame, fps: FPS, config: { damping: 200, stiffness: 80, mass: 1 }, durationInFrames: dur });
    const ls = Math.log(prev.scale) + (Math.log(cur.scale) - Math.log(prev.scale)) * t;
    // "zoom-out while travelling" arc for long pans keeps spatial orientation
    const arc = Math.sin(Math.PI * t) * Math.min(0.35, dist / 6000);
    return { x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t, scale: Math.exp(ls) * (1 - arc) };
  };
  const a = solve(frame);
  const b = solve(frame - 1);
  // gentle hand-held breathing so no frame is ever perfectly static
  const breathe = 1 + 0.012 * Math.sin(frame / 38);
  const dx = Math.sin(frame / 53) * 7;
  const dy = Math.cos(frame / 61) * 6;
  const speed = Math.hypot(a.x - b.x, a.y - b.y) * a.scale + Math.abs(a.scale - b.scale) * 900;
  return { x: a.x + dx / a.scale, y: a.y + dy / a.scale, scale: a.scale * breathe, speed };
}

export const worldToScreen = (cam: Cam, wx: number, wy: number) => ({
  x: VIEW_W / 2 + (wx - cam.x) * cam.scale,
  y: VIEW_H / 2 + (wy - cam.y) * cam.scale,
});

/** Places a world-space layer under the virtual camera. */
export const CameraRig: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const cam = getCamera(frame);
  const blur = Math.min(3, Math.max(0, (cam.speed - 18) / 14));
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        transformOrigin: "0 0",
        transform: `translate(${VIEW_W / 2}px, ${VIEW_H / 2}px) scale(${cam.scale}) translate(${-cam.x}px, ${-cam.y}px)`,
        filter: blur > 0.2 ? `blur(${blur / cam.scale}px)` : undefined,
      }}
    >
      {children}
    </div>
  );
};
