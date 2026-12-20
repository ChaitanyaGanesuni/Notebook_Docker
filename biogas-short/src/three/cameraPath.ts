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
const ST = L3.stove;
/** Frame-0 flame macro; the final shot returns here so the Short loops seamlessly. */
const FLAME_P: V = [ST.x + 0.3, ST.y + 0.3, ST.z + 0.8];
const FLAME_T: V = [ST.x, ST.y + 0.06, ST.z];

/** Hermite flythrough keys, anchored to scene boundaries and spoken-word cues.
 *  Rule (VIRAL_RULES.md): a new framing at least every ~2.5 s, no holds. */
export const CAM_KEYS: CamKey[] = [
  // HOOK: blue-flame macro (lit from frame 0) -> back out through the window -> dive into the digester cutaway -> pull up to the farm
  { at: 0, p: FLAME_P, t: FLAME_T, fov: 34 },
  { at: 22, p: [ST.x + 0.16, ST.y + 0.2, ST.z + 0.52], t: FLAME_T, fov: 30 },
  { at: 40, p: [W.x + 0.05, 1.45, wallZ - 1.1], t: [ST.x, ST.y, ST.z], fov: 40 },
  { at: 52, p: [W.x, W.y, wallZ + 0.1], t: [2.0, -0.8, FRONT], fov: 44 },
  { at: 64, p: [7.2, 2.4, 8.4], t: [1.4, -0.9, FRONT], fov: 42 },
  { at: C("hkPaid") + 14, p: [3.2, 1.0, 12.2], t: [0.4, -0.9, FRONT], fov: 40 },
  { at: C("hkFive") - 10, p: [0.4, -1.1, 9.6], t: [0, -1.45, FRONT], fov: 36 },
  { at: C("hkFive") + 14, p: [-0.6, -0.5, 10.6], t: [0, -1.1, FRONT], fov: 36 },
  { at: C("hkThree") - 6, p: [-2, 13, 24], t: [-1, 0, -2], fov: 36 },
  { at: E("hook"), p: [-6.5, 6, 14], t: [-10, 1, -1], fov: 38 },
  // NO.1 COWSHED
  { at: S("s1") + 18, p: [-6.6, 3.8, 9.0], t: [-10.6, 1.2, -1], fov: 36 },
  { at: C("s1Kg"), p: [-12.6, 2.6, 6.6], t: [-10.8, 1.0, -1.3], fov: 34 },
  { at: C("s1Fuel") - 14, p: [-9.2, 1.8, 6.9], t: [-7.6, 0.35, 2.6], fov: 32 },
  { at: E("s1"), p: [-6.2, 2.2, 9.2], t: [-5.4, 0.6, 4.6], fov: 36 },
  // NO.2 MIXING TANK: over the tank, then follow the inlet pipe down into the dark
  { at: C("s2Water"), p: [-2.8, 2.6, 8.4], t: [L3.tank.x, 0.6, 5.0], fov: 34 },
  { at: C("s2Ratio"), p: [-5.6, 1.9, 7.2], t: [L3.tank.x, 0.45, 5.0], fov: 32 },
  { at: C("s2Dark"), p: [-3.0, 0.1, 9.6], t: [-2.4, -1.0, FRONT], fov: 38 },
  { at: E("s2"), p: [-1.0, -1.1, 10.4], t: [-0.5, -1.4, FRONT], fov: 40 },
  // NO.3 DIGESTER (underground cutaway): push in on the bacteria, then ride the gas up
  { at: C("s3Under"), p: [0, -0.8, 13.4], t: [0, -1.25, FRONT], fov: 38 },
  { at: C("s3Dome"), p: [-1.0, -0.9, 11.2], t: [0, -1.1, FRONT], fov: 36 },
  { at: C("s3Bact") + 10, p: [0.5, -1.75, 10.0], t: [0, -1.9, FRONT], fov: 32 },
  { at: C("s3Methane") - 6, p: [-0.3, -0.9, 10.8], t: [0, -0.95, FRONT], fov: 34 },
  { at: E("s3"), p: [2.5, 0.8, 11.5], t: [3.5, 0.2, FRONT], fov: 38 },
  // NO.4 KITCHEN: follow the gas pipe, fly through the window, settle on the flame
  { at: C("s4Pipe"), p: [7.8, 1.9, 7.0], t: [W.x, W.y, wallZ], fov: 38 },
  { at: C("s4Pipe") + 22, p: [W.x, W.y + 0.02, wallZ + 2.0], t: [W.x, W.y - 0.05, wallZ - 1], fov: 40 },
  { at: C("s4Flame") - 8, p: [W.x, W.y - 0.02, wallZ], t: [W.x + 0.1, W.y - 0.2, wallZ - 2], fov: 44 },
  { at: C("s4Flame") + 8, p: [W.x + 0.05, 1.42, wallZ - 1.0], t: [ST.x, ST.y, ST.z], fov: 40 },
  { at: E("s4"), p: [ST.x - 0.6, 1.3, ST.z + 0.9], t: [ST.x, ST.y + 0.05, ST.z], fov: 36 },
  // NO.5 FIELDS (golden hour) — hard cut
  { at: S("s5"), p: [20.5, 5.8, 12.5], t: [14.5, 0.2, 0.5], fov: 38, cut: true },
  { at: C("s5Fert"), p: [17.4, 1.5, 6.6], t: [14.2, 0.3, 1.2], fov: 32 },
  { at: C("s5Fodder"), p: [12.2, 2.6, 6.4], t: [14.8, 0.5, 0.2], fov: 36 },
  { at: C("s5Cows") - 4, p: [6, 10, 19], t: [-4, 0, 0], fov: 40 },
  // LOOP: cut back into the kitchen and land on the exact frame-0 flame macro
  { at: C("s5Loop") - 16, p: [ST.x + 0.6, ST.y + 0.5, ST.z + 1.4], t: FLAME_T, fov: 40, cut: true },
  { at: DURATION_IN_FRAMES, p: FLAME_P, t: FLAME_T, fov: 34 },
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
  const macro = frame < 30 || frame > DURATION_IN_FRAMES - 40 ? 0.15 : 1; // tiny drift on the flame macro
  p.x += Math.sin(frame / 47) * 0.04 * macro;
  p.y += (Math.cos(frame / 59) - 1) * 0.03 * macro;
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
