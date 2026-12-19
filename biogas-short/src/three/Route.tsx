import { cameraAt } from "./cameraPath";
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { SCENES } from "../data3d/timeline";
import { usePBR } from "./assets";
import { STOPS } from "./layout";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (t: number) => t * t * (3 - 2 * t);

export const ROUTE = new THREE.CatmullRomCurve3(
  STOPS.map((p) => new THREE.Vector3(p[0], 0.05, p[2])),
  false,
  "catmullrom",
  0.35
);
// curve parameter where each stop lies (CatmullRom passes through points at i/(n-1))
export const stopParam = (i: number) => i / (STOPS.length - 1);

/** How far along the route the glowing line has been drawn (0..1). */
export function routeProgress(frame: number) {
  let p = 0;
  for (const s of SCENES) {
    if (s.stop >= 1 && s.stop <= 5 && frame >= s.startFrame) p = Math.max(p, stopParam(s.stop - 2 < 0 ? 0 : s.stop - 2) + (stopParam(s.stop - 1) - stopParam(Math.max(0, s.stop - 2))) * smooth(clamp01((frame - s.startFrame) / 45)));
    if (s.stop >= 6 && frame >= s.startFrame) p = 1;
  }
  return p;
}
export const stopReached = (frame: number, i: number) => {
  const s = SCENES.find((x) => x.stop === i + 1);
  return !!s && frame >= s.startFrame;
};

function ribbon(curve: THREE.Curve<THREE.Vector3>, width: number, y: number) {
  const n = 260;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const len = curve.getLength();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const nx = -tg.z, nz = tg.x;
    pos.push(p.x + nx * width, y, p.z + nz * width, p.x - nx * width, y, p.z - nz * width);
    uv.push((t * len) / 2.5, 0, (t * len) / 2.5, 1);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Dirt footpath + glowing gold route line + numbered pins (labels are drawn by the HUD). */
export const Route: React.FC<{ glow: number }> = ({ glow }) => {
  const f = useCurrentFrame();
  const dirt = usePBR("stony_dirt_path", [1, 1]);
  const path = useMemo(() => ribbon(ROUTE, 0.62, 0.008), []);
  const line = useMemo(() => new THREE.TubeGeometry(ROUTE, 400, 0.045, 8, false), []);
  const prog = routeProgress(f);
  const count = Math.floor(line.index!.count * prog / 6) * 6;
  line.setDrawRange(0, count);
  const pulse = 0.85 + 0.15 * Math.sin(f / 8);
  const camP = cameraAt(f).p;
  return (
    <group>
      <mesh geometry={path} material={dirt} receiveShadow />
      {count > 0 && (
        <mesh geometry={line} position={[0, 0.03, 0]} frustumCulled={false}>
          <meshBasicMaterial color={new THREE.Color("#ffc65a").multiplyScalar(1 + glow * 1.6)} toneMapped={false} />
        </mesh>
      )}
      {STOPS.map((p, i) => {
        const on = stopReached(f, i) ? 1 : 0.25;
        const k = clamp01((f - (SCENES.find((s) => s.stop === i + 1)?.startFrame ?? 1e9)) / 12);
        // pins shrink away when the camera is right next to them so they never fill the frame
        const near = clamp01((camP.distanceTo(new THREE.Vector3(p[0], 1.85, p[2])) - 2.5) / 4);
        if (near <= 0.01) return null;
        return (
          <group key={i} position={[p[0], 0, p[2]]} scale={[1, 1, 1]}>
            <mesh position={[0, 0.9, 0]}>
              <cylinderGeometry args={[0.02, 0.02, 1.8, 6]} />
              <meshStandardMaterial color="#333" metalness={0.6} roughness={0.4} />
            </mesh>
            <mesh position={[0, 1.85, 0]} scale={0.12 * near * (1 + 0.25 * k * (1 - k) * 4)}>
              <sphereGeometry args={[1, 20, 14]} />
              <meshBasicMaterial color={new THREE.Color("#ffc65a").multiplyScalar(on * (1 + glow) * pulse)} toneMapped={false} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} scale={0.5 + 0.6 * ((f / 40 + i * 0.3) % 1)}>
              <ringGeometry args={[0.8, 0.9, 40]} />
              <meshBasicMaterial color="#ffc65a" transparent opacity={on * glow * 0.6 * (1 - ((f / 40 + i * 0.3) % 1))} toneMapped={false} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};
