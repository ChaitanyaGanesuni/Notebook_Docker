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
  // 1 HOOK (0-2 s): lit blue-flame macro, slow push-in
  { at: 0, p: FLAME_P, t: FLAME_T, fov: 34 },
  { at: 30, p: [ST.x + 0.25, ST.y + 0.27, ST.z + 0.72], t: FLAME_T, fov: 31 },
  { at: E("hook"), p: [ST.x + 0.2, ST.y + 0.24, ST.z + 0.62], t: FLAME_T, fov: 27 },
  // 2 SURPRISE: whip-cut to the dung heap, then pull back to reveal the cowshed
  { at: S("s1"), p: [-6.7, 0.95, 3.9], t: [-7.6, 0.2, 2.6], fov: 34, cut: true },
  { at: C("s1Unexp") + 6, p: [-6.2, 1.5, 5.0], t: [-7.6, 0.25, 2.6], fov: 34 },
  { at: C("s1Dung"), p: [-9.2, 1.4, 5.0], t: [-7.8, 0.3, 2.5], fov: 34 },
  { at: C("s1Shed"), p: [-8.2, 3.0, 7.8], t: [-10.4, 1.0, -0.6], fov: 36 },
  { at: E("s1"), p: [-5.6, 2.4, 8.4], t: [L3.tank.x, 0.6, 5.0], fov: 36 },
  // 3 PROCESS: over the mixing tank, then follow the inlet pipe down into the cutaway
  { at: C("s2Water"), p: [-2.8, 2.6, 8.4], t: [L3.tank.x, 0.6, 5.0], fov: 34 },
  { at: C("s2Ratio"), p: [-5.6, 1.9, 7.2], t: [L3.tank.x, 0.45, 5.0], fov: 32 },
  { at: C("s2Ratio") + 30, p: [-6.2, 2.3, 7.8], t: [L3.tank.x, 0.4, 5.0], fov: 32 },
  { at: C("s2Slurry"), p: [-3.0, 0.1, 9.6], t: [-2.4, -1.0, FRONT], fov: 38 },
  { at: E("s2"), p: [-1.0, -1.1, 10.4], t: [-0.5, -1.4, FRONT], fov: 40 },
  // 4 DIGESTER: wide cutaway, push in on the microorganisms
  { at: C("s3Under"), p: [0, -0.8, 13.4], t: [0, -1.25, FRONT], fov: 38 },
  { at: C("s3Dome"), p: [-1.0, -0.9, 11.2], t: [0, -1.1, FRONT], fov: 36 },
  { at: C("s3Bact") + 10, p: [0.5, -1.75, 10.0], t: [0, -1.9, FRONT], fov: 32 },
  { at: C("s3Bact") + 40, p: [1.3, -1.45, 10.3], t: [0, -1.75, FRONT], fov: 32 },
  { at: C("s3Methane"), p: [-0.4, -1.2, 10.6], t: [0, -1.4, FRONT], fov: 34 },
  { at: E("s3"), p: [-0.2, -0.75, 10.9], t: [0, -0.95, FRONT], fov: 34 },
  // 5 GAS: ride the gas up under the dome, then follow the pipe toward the house
  { at: C("s4Gas") + 12, p: [0.3, -0.7, 10.2], t: [0, -0.85, FRONT], fov: 32 },
  { at: C("s4Dome"), p: [1.6, 0.2, 10.8], t: [0.6, -0.6, FRONT], fov: 36 },
  { at: C("s4Dome") + 34, p: [4.6, 1.5, 9.0], t: [5.6, 0.3, 3.0], fov: 38 },
  { at: C("s4Pipe"), p: [7.8, 1.9, 7.0], t: [W.x, W.y, wallZ], fov: 38 },
  { at: E("s4"), p: [W.x, W.y + 0.02, wallZ + 1.6], t: [W.x, W.y - 0.05, wallZ - 1], fov: 40 },
  // 6 RESULT: through the window onto the stove, flame ignites, orbit the pot
  { at: C("s5Stove"), p: [W.x, W.y - 0.02, wallZ], t: [W.x + 0.1, W.y - 0.2, wallZ - 2], fov: 44 },
  { at: C("s5Stove") + 22, p: [W.x + 0.05, 1.42, wallZ - 1.0], t: [ST.x, ST.y, ST.z], fov: 40 },
  { at: C("s4Flame"), p: [ST.x - 0.5, 1.25, ST.z + 0.8], t: [ST.x, ST.y + 0.05, ST.z], fov: 34 },
  { at: C("s5Waste"), p: [ST.x + 0.55, 1.35, ST.z + 0.95], t: [ST.x, ST.y + 0.05, ST.z], fov: 34 },
  { at: E("s5"), p: [ST.x + 0.95, 1.7, ST.z + 1.6], t: [ST.x - 0.2, ST.y, ST.z], fov: 40 },
  // 7 ENGAGEMENT: golden aerial of the whole working farm while the question is on screen
  { at: S("cta"), p: [6, 10, 19], t: [-3, 0, 0], fov: 40, cut: true },
  { at: C("ctaLoop") - 8, p: [1, 8.4, 16.5], t: [-2, 0, 0], fov: 38 },
  // LOOP: whip back into the kitchen and land on the exact frame-0 flame macro
  { at: C("ctaLoop") - 7, p: [ST.x + 0.6, ST.y + 0.5, ST.z + 1.4], t: FLAME_T, fov: 40, cut: true },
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
