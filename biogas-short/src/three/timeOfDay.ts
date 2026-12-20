import * as THREE from "three";
import { SCENES } from "../data3d/timeline";

export interface Light {
  sunElev: number; // degrees
  sunAzim: number; // degrees, 0 = +z (towards camera), 90 = +x
  sunColor: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  fog: string;
  fogDensity: number;
  env: number;
  exposure: number;
  turbidity: number;
  rayleigh: number;
  night: number; // 0..1 stars, fireflies, lamps
  glow: number; // route-path / pin emissive strength
}

export const PRESETS: Record<string, Light> = {
  dawn: { sunElev: 6, sunAzim: 70, sunColor: "#ffb07a", sunI: 2.6, hemiSky: "#a9bfe0", hemiGround: "#5a4636", hemiI: 0.8, fog: "#e9c3a6", fogDensity: 0.0032, env: 0.6, exposure: 1.35, turbidity: 9, rayleigh: 2.6, night: 0.15, glow: 0.8 },
  morning: { sunElev: 24, sunAzim: 60, sunColor: "#fff0d8", sunI: 3.4, hemiSky: "#bcd7ff", hemiGround: "#6b5a3a", hemiI: 1.0, fog: "#cfe2f1", fogDensity: 0.0018, env: 1.05, exposure: 1.3, turbidity: 5, rayleigh: 1.4, night: 0, glow: 0.4 },
  noon: { sunElev: 58, sunAzim: 30, sunColor: "#ffffff", sunI: 3.8, hemiSky: "#c7e0ff", hemiGround: "#6e5c3c", hemiI: 1.05, fog: "#d6e7f3", fogDensity: 0.0015, env: 1.1, exposure: 1.25, turbidity: 3, rayleigh: 1, night: 0, glow: 0.4 },
  mist: { sunElev: 32, sunAzim: -20, sunColor: "#e6edf2", sunI: 1.3, hemiSky: "#d6dde2", hemiGround: "#5d5548", hemiI: 1.25, fog: "#c6d0d5", fogDensity: 0.0068, env: 0.85, exposure: 1.25, turbidity: 14, rayleigh: 0.6, night: 0, glow: 0.7 },
  sunset: { sunElev: 3.5, sunAzim: -75, sunColor: "#ff8a3c", sunI: 3.0, hemiSky: "#f0a070", hemiGround: "#3e2a26", hemiI: 0.8, fog: "#e89a6a", fogDensity: 0.003, env: 0.7, exposure: 1.3, turbidity: 10, rayleigh: 3, night: 0.25, glow: 1 },
  golden: { sunElev: 11, sunAzim: -70, sunColor: "#ffb265", sunI: 3.4, hemiSky: "#f4c290", hemiGround: "#4e3a2c", hemiI: 0.95, fog: "#f0b98a", fogDensity: 0.0026, env: 0.8, exposure: 1.3, turbidity: 8, rayleigh: 2.2, night: 0.05, glow: 0.9 },
  night: { sunElev: -14, sunAzim: -110, sunColor: "#9db4ff", sunI: 0.95, hemiSky: "#3a5486", hemiGround: "#1a1a26", hemiI: 0.85, fog: "#0b1526", fogDensity: 0.0048, env: 0.16, exposure: 1.3, turbidity: 2, rayleigh: 0.3, night: 1, glow: 2.2 },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lc = (a: string, b: string, t: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const smooth = (t: number) => t * t * (3 - 2 * t);

export function mixLight(a: Light, b: Light, t: number): Light {
  const o = {} as Light;
  for (const k of Object.keys(a) as (keyof Light)[]) {
    const va = a[k];
    const vb = b[k];
    (o as unknown as Record<string, number | string>)[k] = typeof va === "number" ? lerp(va, vb as number, t) : lc(va, vb as string, t);
  }
  return o;
}

/** Lighting at a frame: each scene's preset, blended in over the first BLEND frames of that scene. */
export function lightAt(frame: number): Light {
  const BLEND = 50;
  let i = 0;
  for (let k = 0; k < SCENES.length; k++) if (SCENES[k].startFrame <= frame) i = k;
  const cur = PRESETS[SCENES[i].time] ?? PRESETS.noon;
  if (i === 0) return cur;
  const prev = PRESETS[SCENES[i - 1].time] ?? PRESETS.noon;
  const t = Math.min(1, Math.max(0, (frame - SCENES[i].startFrame + 10) / BLEND));
  return mixLight(prev, cur, smooth(t));
}

export const sunVector = (l: Light, dist = 60) => {
  const e = THREE.MathUtils.degToRad(l.sunElev);
  const a = THREE.MathUtils.degToRad(l.sunAzim);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e) * dist, Math.sin(e) * dist, Math.cos(a) * Math.cos(e) * dist - 20);
};
