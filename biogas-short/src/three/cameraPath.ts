import * as THREE from "three";
import { CUES, DURATION_IN_FRAMES, SCENES } from "../data3d/timeline";
import { FRONT, L3 } from "./layout";

type V = [number, number, number];
export interface CamKey { at: number; p: V; t: V; fov?: number; cut?: boolean }

const S = (id: string) => SCENES.find((s) => s.id === id)!.startFrame;
const E = (id: string) => SCENES.find((s) => s.id === id)!.endFrame;
const C = (id: keyof typeof CUES) => CUES[id];
const W = L3.window;
const wallZ = L3.house.z + L3.house.d / 2;

/** Bezier/Hermite flythrough keys, anchored to scene boundaries and spoken-word cues. */
export const CAM_KEYS: CamKey[] = [
  // HOOK (dawn): high establishing aerial -> drift -> dip toward the hidden stop 3 -> glide to the cowshed
  { at: 0, p: [3, 30, 42], t: [0, 0, -4], fov: 36 },
  { at: C("hkFive"), p: [-3, 19, 30], t: [-1, 0, -2], fov: 36 },
  { at: C("hkThree") + 6, p: [0.5, 6.5, 19], t: [0, -1.2, FRONT - 1], fov: 38 },
  { at: E("hook"), p: [-6.5, 7, 15], t: [-10, 1, -1], fov: 38 },
  // NO.1 COWSHED (morning): orbit in, hero shot on the cows, then the dung heap
  { at: S("s1") + 40, p: [-6.2, 4.2, 9.5], t: [-10.6, 1.2, -1], fov: 38 },
  { at: C("s1Kg"), p: [-12.8, 2.7, 6.8], t: [-10.8, 1.0, -1.3], fov: 36 },
  { at: C("s1Fuel") - 18, p: [-9.4, 1.9, 7.2], t: [-7.6, 0.35, 2.6], fov: 34 },
  { at: E("s1"), p: [-6.4, 2.4, 9.6], t: [-5.6, 0.6, 4.4], fov: 36 },
  // NO.2 MIXING TANK (noon): over the tank, then follow the inlet pipe down into the dark
  { at: C("s2Ratio"), p: [-3.1, 2.4, 8.6], t: [L3.tank.x, 0.6, 5.0], fov: 36 },
  { at: C("s2Slurry") + 4, p: [-5.4, 1.75, 7.0], t: [L3.tank.x, 0.45, 5.0], fov: 34 },
  { at: C("s2Dark"), p: [-3.0, 0.1, 9.8], t: [-2.4, -1.0, FRONT], fov: 38 },
  { at: E("s2"), p: [-1.0, -1.1, 10.6], t: [-0.5, -1.4, FRONT], fov: 40 },
  // NO.3 DIGESTER (misty afternoon, underground cutaway)
  { at: S("s3") + 50, p: [0, -0.9, 14.2], t: [0, -1.25, FRONT], fov: 38 },
  { at: C("s3Bact"), p: [0.5, -1.7, 11.0], t: [0, -1.85, FRONT], fov: 36 },
  { at: C("s3Methane") - 12, p: [-0.3, -0.7, 12.0], t: [0, -1.0, FRONT], fov: 36 },
  { at: E("s3") + 12, p: [0.1, -0.55, 12.6], t: [0.1, -0.9, FRONT], fov: 36 },
  // NO.4 KITCHEN (golden sunset): follow the gas pipe, fly through the window, settle on the flame
  { at: C("s4Pipe"), p: [7.8, 1.9, 7.0], t: [W.x, W.y, wallZ], fov: 38 },
  { at: C("s4Pipe") + 34, p: [W.x, W.y + 0.02, wallZ + 2.2], t: [W.x, W.y - 0.05, wallZ - 1], fov: 40 },
  { at: C("s4Pipe") + 50, p: [W.x, W.y - 0.02, wallZ], t: [W.x + 0.1, W.y - 0.2, wallZ - 2], fov: 44 },
  { at: C("s4Flame") + 6, p: [W.x + 0.05, 1.45, wallZ - 1.0], t: [L3.stove.x, L3.stove.y, L3.stove.z], fov: 42 },
  { at: E("s4"), p: [8.4, 1.62, wallZ - 1.6], t: [L3.stove.x, L3.stove.y + 0.05, L3.stove.z], fov: 40 },
  // NO.5 FIELDS (night) — hard cut hidden by a dip to black
  { at: S("s5"), p: [19.5, 5.5, 11.5], t: [14.5, 0.2, 0.5], fov: 38, cut: true },
  { at: C("s5Fodder"), p: [16.5, 3.6, 9.4], t: [14.5, 0.4, 0.5], fov: 36 },
  { at: C("s5Loop"), p: [11, 11, 20], t: [6, 0, 0], fov: 38 },
  // CTA: night aerial over the glowing route
  { at: S("cta") + 30, p: [1, 27, 31], t: [0, 0, -3], fov: 38 },
  { at: DURATION_IN_FRAMES, p: [0, 31, 35], t: [0, 0, -3], fov: 38 },
];

const v3 = (a: V) => new THREE.Vector3(...a);

function hermite(keys: CamKey[], frame: number, pick: (k: CamKey) => V) {
  let i = 0;
  for (let k = 0; k < keys.length - 1; k++) if (keys[k].at <= frame) i = k;
  const k0 = keys[i];
  const k1 = keys[Math.min(i + 1, keys.length - 1)];
  if (k1 === k0) return v3(pick(k0));
  const dt = Math.max(1, k1.at - k0.at);
  const u = Math.min(1, Math.max(0, (frame - k0.at) / dt));
  const tangent = (j: number) => {
    const a = keys[Math.max(0, j - 1)];
    const b = keys[Math.min(keys.length - 1, j + 1)];
    if (a === b) return new THREE.Vector3();
    return v3(pick(b)).sub(v3(pick(a))).divideScalar(Math.max(1, b.at - a.at));
  };
  const m0 = j0Tangent(i, keys, tangent);
  const m1 = j0Tangent(i + 1, keys, tangent);
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  return v3(pick(k0)).multiplyScalar(h00).add(m0.multiplyScalar(h10 * dt)).add(v3(pick(k1)).multiplyScalar(h01)).add(m1.multiplyScalar(h11 * dt));
}
// ease-in at the very first and very last key of a segment
function j0Tangent(j: number, keys: CamKey[], tangent: (j: number) => THREE.Vector3) {
  if (j === 0 || j === keys.length - 1) return new THREE.Vector3();
  return tangent(j);
}

/** Camera position/target/fov at a frame (segments split at `cut` keys). */
export function cameraAt(frame: number) {
  let start = 0;
  for (let k = 0; k < CAM_KEYS.length; k++) if (CAM_KEYS[k].cut && CAM_KEYS[k].at <= frame) start = k;
  let end = CAM_KEYS.length;
  for (let k = start + 1; k < CAM_KEYS.length; k++) if (CAM_KEYS[k].cut) { end = k; break; }
  const seg = CAM_KEYS.slice(start, end);
  const p = hermite(seg, frame, (k) => k.p);
  const t = hermite(seg, frame, (k) => k.t);
  // fov: smooth lerp
  let i = 0;
  for (let k = 0; k < seg.length - 1; k++) if (seg[k].at <= frame) i = k;
  const a = seg[i], b = seg[Math.min(i + 1, seg.length - 1)];
  const u = b === a ? 0 : Math.min(1, Math.max(0, (frame - a.at) / (b.at - a.at)));
  const s = u * u * (3 - 2 * u);
  const fov = (a.fov ?? 38) + ((b.fov ?? 38) - (a.fov ?? 38)) * s;
  // subtle handheld drift
  p.x += Math.sin(frame / 47) * 0.04;
  p.y += Math.cos(frame / 59) * 0.03;
  return { p, t, fov };
}

/** A throwaway camera matching the 3D view, for projecting world points into HUD space. */
export function hudCamera(frame: number) {
  const { p, t, fov } = cameraAt(frame);
  const cam = new THREE.PerspectiveCamera(fov, 1080 / 1920, 0.03, 400);
  cam.position.copy(p);
  cam.lookAt(t);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

export const project = (frame: number, w: V) => {
  const v = v3(w).project(hudCamera(frame));
  return { x: (v.x * 0.5 + 0.5) * 1080, y: (-v.y * 0.5 + 0.5) * 1920, visible: v.z < 1 && v.z > -1 };
};
