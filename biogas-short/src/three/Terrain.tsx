import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { CUES , SCENES } from "../data3d/timeline";
import { rnd, usePBR } from "./assets";
import { FRONT, L3 } from "./layout";

const D = L3.dig;
const RO = D.r + D.wall;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Outer silhouette of the digester shell in the cut plane (local x/y). */
function outerPath(p: THREE.Path | THREE.Shape, cx: number) {
  p.moveTo(cx - RO, D.wellBottom - D.wall);
  p.lineTo(cx + RO, D.wellBottom - D.wall);
  p.lineTo(cx + RO, D.springY);
  p.absarc(cx, D.springY, RO, 0, Math.PI, false);
  p.lineTo(cx - RO, D.wellBottom - D.wall);
}
function innerPath(p: THREE.Path | THREE.Shape, cx: number) {
  p.moveTo(cx - D.r, D.wellBottom);
  p.lineTo(cx + D.r, D.wellBottom);
  p.lineTo(cx + D.r, D.springY);
  p.absarc(cx, D.springY, D.r, 0, Math.PI, false);
  p.lineTo(cx - D.r, D.wellBottom);
}

/** World-unit planar UVs so tiled PBR textures keep real-world scale on ShapeGeometry. */
function planarUV(geo: THREE.BufferGeometry, scale: number) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / scale;
    uv[i * 2 + 1] = pos.getY(i) / scale;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

export const Ground: React.FC = () => {
  const grass = usePBR("leafy_grass", [70, 60], { normalScale: 1.2, color: "#8fc25a" });
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(200, 160, 100, 80);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i); // plane local: y becomes -z
      const z = -y;
      const wz = z - 74;
      // gentle undulation far away, perfectly flat near the farm
      const far = clamp01((-wz - 14) / 30) + clamp01((Math.abs(x) - 26) / 30);
      const h = far * (Math.sin(x * 0.11) * 1.6 + Math.cos(wz * 0.09 + x * 0.05) * 2.2 + 1.5);
      pos.setZ(i, h);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} material={grass} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, FRONT - 80]} receiveShadow />
  );
};

/** Soil cutaway wall along the front edge with an opening exactly matching the digester shell. */
export const CutFace: React.FC = () => {
  const soil = usePBR("excavated_soil_wall", [1, 1], { normalScale: 1.5 });
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-100, -9);
    s.lineTo(100, -9);
    s.lineTo(100, 0);
    s.lineTo(-100, 0);
    s.lineTo(-100, -9);
    const hole = new THREE.Path();
    outerPath(hole, D.x);
    s.holes.push(hole);
    return planarUV(new THREE.ShapeGeometry(s, 48), 3.2);
  }, []);
  return (
    <group>
      <mesh geometry={geo} material={soil} position={[0, 0, FRONT]} receiveShadow />
      {/* grass lip overhang */}
      <mesh position={[0, -0.04, FRONT + 0.02]}>
        <boxGeometry args={[200, 0.12, 0.08]} />
        <meshStandardMaterial color="#3f6b23" roughness={1} />
      </mesh>
      {/* darkness under the slab */}
      <mesh position={[0, -9.3, FRONT - 40]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[220, 100]} />
        <meshBasicMaterial color="#120c08" />
      </mesh>
    </group>
  );
};

/** Fixed-dome digester, sliced in half by the cut plane. */
export const Digester: React.FC = () => {
  const f = useCurrentFrame();
  const brick = usePBR("brick_wall_001", [3, 2]);
  const brickCut = usePBR("brick_wall_001", [1, 1]);
  const mud = usePBR("brown_mud", [1, 1], { color: "#8a7350" });
  const mudTop = usePBR("brown_mud", [2, 2], { color: "#6d5a3a" });

  const shellMat = useMemo(() => {
    const m = brick.clone();
    m.side = THREE.DoubleSide;
    return m;
  }, [brick]);
  const shell = useMemo(() => {
    const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, D.wellBottom), new THREE.Vector2(D.r, D.wellBottom), new THREE.Vector2(D.r, D.springY)];
    for (let i = 1; i <= 24; i++) {
      const a = (i / 24) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.cos(a) * D.r, D.springY + Math.sin(a) * D.r));
    }
    return new THREE.LatheGeometry(pts, 48, Math.PI / 2, Math.PI);
  }, []);
  const ring = useMemo(() => {
    const s = new THREE.Shape();
    outerPath(s, 0);
    const h = new THREE.Path();
    innerPath(h, 0);
    s.holes.push(h);
    return planarUV(new THREE.ShapeGeometry(s, 40), 1.1);
  }, []);
  const slurryCap = useMemo(() => planarUV(new THREE.PlaneGeometry(D.r * 2, D.slurryY - D.wellBottom), 1.4), []);
  const gasShape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-D.r, D.slurryY);
    s.lineTo(D.r, D.slurryY);
    s.lineTo(D.r, D.springY);
    s.absarc(0, D.springY, D.r, 0, Math.PI, false);
    s.lineTo(-D.r, D.slurryY);
    return new THREE.ShapeGeometry(s, 40);
  }, []);

  const inHook = f < SCENES[1].startFrame;
  const gas = inHook ? 0.75 : clamp01((f - CUES.s3Dome) / 60) * 0.55 + clamp01((f - CUES.s3Methane) / 30) * 0.35;
  const bact = inHook ? 1 : clamp01((f - CUES.s3Bact + 4) / 18);
  const bubbles = Array.from({ length: 26 }).map((_, i) => {
    const period = 55 + (i % 7) * 9;
    const t = ((f + i * 31) % period) / period;
    const x = (rnd(i) * 2 - 1) * (D.r - 0.25);
    const y = D.wellBottom + 0.2 + t * (D.springY + D.r * 0.8 - D.wellBottom);
    return { x, y, s: 0.018 + (i % 4) * 0.007, o: Math.sin(Math.PI * t) };
  });

  return (
    <group position={[D.x, 0, FRONT]}>
      <mesh geometry={shell} material={shellMat} receiveShadow />
      <mesh geometry={ring} material={brickCut} position={[0, 0, 0.004]} />
      {/* slurry: cut face + surface */}
      <mesh geometry={slurryCap} material={mud} position={[0, (D.slurryY + D.wellBottom) / 2, 0.002]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, D.slurryY, 0]}>
        <circleGeometry args={[D.r, 48, 0, Math.PI]} />
        <primitive object={mudTop} attach="material" />
      </mesh>
      {/* methane-filled gas space */}
      <mesh geometry={gasShape} position={[0, 0, 0.003]}>
        <meshStandardMaterial color="#ffd34d" emissive="#ffb21a" emissiveIntensity={0.35 * gas} transparent opacity={0.05 + 0.22 * gas} depthWrite={false} />
      </mesh>
      {/* bubbles + bacteria (sit just proud of the cut so they read clearly) */}
      {gas > 0.02 || bact > 0
        ? bubbles.map((b, i) => (
            <mesh key={i} position={[b.x, b.y, 0.05]} scale={b.s}>
              <sphereGeometry args={[1, 12, 10]} />
              <meshStandardMaterial color="#fff2c2" emissive="#ffcc55" emissiveIntensity={0.6 * Math.max(gas, bact * 0.5)} transparent opacity={b.o * Math.max(gas, bact)} />
            </mesh>
          ))
        : null}
      {bact > 0 &&
        Array.from({ length: 60 }).map((_, i) => {
          const x = (rnd(i + 70) * 2 - 1) * (D.r - 0.2);
          const y = D.wellBottom + 0.15 + rnd(i + 90) * (D.slurryY - D.wellBottom - 0.3);
          const wob = Math.sin(f / 7 + i) * 0.02;
          const s = (0.016 + rnd(i + 3) * 0.012) * bact * (1 + 0.15 * Math.sin(f / 5 + i));
          return (
            <mesh key={`b${i}`} position={[x + wob, y + Math.cos(f / 9 + i) * 0.02, 0.06]} scale={[s * 1.4, s, s]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color="#8dff6a" emissive="#3dff6a" emissiveIntensity={0.9} />
            </mesh>
          );
        })}
      {/* dome cap + manhole collar at the top */}
      <mesh position={[0, D.springY + RO + 0.08, -0.25]} castShadow>
        <cylinderGeometry args={[0.32, 0.36, 0.22, 24]} />
        <meshStandardMaterial color="#9b9a95" roughness={0.9} />
      </mesh>
    </group>
  );
};

/** A pipe lying in the cut plane (half shows proud of the soil, like a cutaway diagram). */
export const CutPipe: React.FC<{ from: [number, number]; to: [number, number]; r?: number; color?: string; flow?: number; flowColor?: string }> = ({ from, to, r = 0.11, color = "#9aa3a8", flow = 0, flowColor = "#8a6a3a" }) => {
  const f = useCurrentFrame();
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const mid: [number, number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, FRONT];
  return (
    <group position={mid} rotation={[0, 0, ang - Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[r, r, len, 20, 1, true]} />
        <meshStandardMaterial color={color} metalness={0.3} roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      {flow > 0.01 &&
        Array.from({ length: Math.floor(len / 0.35) }).map((_, i) => {
          const t = ((i * 0.35 + f * 0.03) % len) - len / 2;
          return (
            <mesh key={i} position={[0, t, r * 0.6]} scale={[r * 0.6, 0.12, r * 0.25]}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial color={flowColor} emissive={flowColor} emissiveIntensity={0.6} transparent opacity={flow} />
            </mesh>
          );
        })}
    </group>
  );
};
