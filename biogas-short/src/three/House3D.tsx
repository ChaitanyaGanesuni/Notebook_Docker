import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { CUES, SCENES } from "../data3d/timeline";
import { Model, usePBR } from "./assets";
import { L3 } from "./layout";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sceneStart = (id: string) => SCENES.find((s) => s.id === id)!.startFrame;
type B = [number, number, number, number, number, number]; // cx, cy, cz, sx, sy, sz

/** Clay-plaster village house with a tiled gable roof, an open window, a doorway and a kitchen inside. */
export const House3D: React.FC<{ night: number }> = ({ night }) => {
  const f = useCurrentFrame();
  const plaster = usePBR("patterned_clay_plaster", [4.5, 2.5], { color: "#f2dcc0" });
  const plasterIn = usePBR("patterned_clay_plaster", [5, 2.5], { color: "#efe2cc" });
  const tiles = usePBR("clay_roof_tiles", [5, 2.4]);
  const wood = usePBR("bark_brown_02", [1, 1], { color: "#9c7a55" });
  const floor = usePBR("brushed_concrete", [3, 3], { color: "#b9a58a" });
  const { x, z, w, d, h } = L3.house;
  const x0 = x - w / 2, x1 = x + w / 2, zf = z + d / 2, zb = z - d / 2, T = 0.22;
  const W = L3.window;
  const door = { x: x0 + 1.0, w: 1.0, h: 2.1 };

  const front: B[] = useMemo(() => {
    const wl = W.x - W.w / 2, wr = W.x + W.w / 2, wb = W.y - W.h / 2, wt = W.y + W.h / 2;
    const dl = door.x - door.w / 2, dr = door.x + door.w / 2;
    const seg = (a: number, b: number, y0: number, y1: number): B => [(a + b) / 2, (y0 + y1) / 2, zf, b - a, y1 - y0, T];
    return [seg(x0, dl, 0, h), seg(dl, dr, door.h, h), seg(dr, wl, 0, h), seg(wl, wr, 0, wb), seg(wl, wr, wt, h), seg(wr, x1, 0, h)];
  }, [W, door.h, door.w, door.x, h, x0, x1, zf]);

  // roof
  const over = 0.55, ridgeY = h + 1.5;
  const half = d / 2 + over;
  const slope = Math.hypot(half, ridgeY - h + 0.05);
  const ang = Math.atan2(ridgeY - h, half);
  const gable = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, ridgeY - h);
    s.lineTo(-d / 2, 0);
    return new THREE.ShapeGeometry(s);
  }, [d, h, ridgeY]);

  const flame = clamp01((f - CUES.s4Flame + 6) / 8) + (f < sceneStart("s1") ? clamp01(0.4 + f / 6) : 0);
  const fl = Math.min(1, flame) * (1 + 0.08 * Math.sin(f * 1.7) + 0.05 * Math.sin(f * 3.1));
  const inside = 1.6 + night * 1.4;
  const S = L3.stove;

  return (
    <group>
      {front.map(([cx, cy, cz, sx, sy, sz], i) => (
        <mesh key={i} position={[cx, cy, cz]} castShadow receiveShadow>
          <boxGeometry args={[sx, sy, sz]} />
          <primitive object={plaster} attach="material" />
        </mesh>
      ))}
      {/* back + side walls */}
      {(
        [
          [x, h / 2, zb, w, h, T],
          [x0, h / 2, z, T, h, d],
          [x1, h / 2, z, T, h, d],
          [x0 + 2.2, h / 2, z, T, h, d - 0.1], // inner partition: kitchen on the right
        ] as B[]
      ).map(([cx, cy, cz, sx, sy, sz], i) => (
        <mesh key={`w${i}`} position={[cx, cy, cz]} castShadow receiveShadow>
          <boxGeometry args={[sx, sy, sz]} />
          <primitive object={i < 3 ? plaster : plasterIn} attach="material" />
        </mesh>
      ))}
      {/* red plinth band */}
      <mesh position={[x, 0.18, zf + 0.12]}>
        <boxGeometry args={[w + 0.02, 0.36, 0.03]} />
        <meshStandardMaterial color="#8e3426" roughness={0.9} />
      </mesh>
      {/* window frame + shutters */}
      {(
        [
          [W.x, W.y - W.h / 2 - 0.04, zf + 0.06, W.w + 0.2, 0.08, 0.16],
          [W.x, W.y + W.h / 2 + 0.04, zf + 0.06, W.w + 0.2, 0.08, 0.16],
          [W.x - W.w / 2 - 0.04, W.y, zf + 0.06, 0.08, W.h + 0.16, 0.16],
          [W.x + W.w / 2 + 0.04, W.y, zf + 0.06, 0.08, W.h + 0.16, 0.16],
        ] as B[]
      ).map(([cx, cy, cz, sx, sy, sz], i) => (
        <mesh key={`f${i}`} position={[cx, cy, cz]} castShadow>
          <boxGeometry args={[sx, sy, sz]} />
          <meshStandardMaterial color="#2f6f8a" roughness={0.6} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`sh${s}`} position={[W.x + s * (W.w / 2 + 0.36), W.y, zf + 0.18]} rotation={[0, s * 0.5, 0]} castShadow>
          <boxGeometry args={[0.6, W.h, 0.04]} />
          <meshStandardMaterial color="#2f6f8a" roughness={0.6} />
        </mesh>
      ))}
      {/* door, slightly ajar */}
      <group position={[door.x - door.w / 2, 0, zf]} rotation={[0, -0.5, 0]}>
        <mesh position={[door.w / 2, door.h / 2, 0]} castShadow>
          <boxGeometry args={[door.w, door.h, 0.06]} />
          <primitive object={wood} attach="material" />
        </mesh>
      </group>
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.02, z]} receiveShadow>
        <planeGeometry args={[w - 0.1, d - 0.1]} />
        <primitive object={floor} attach="material" />
      </mesh>
      {/* roof */}
      {[1, -1].map((s) => (
        <mesh key={`r${s}`} position={[x, (h + ridgeY) / 2 + 0.05, z + (s * half) / 2]} rotation={[s * ang, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[w + 0.8, 0.12, slope]} />
          <primitive object={tiles} attach="material" />
        </mesh>
      ))}
      {[x0, x1].map((gx, i) => (
        <mesh key={`g${i}`} geometry={gable} position={[gx, h, z]} rotation={[0, i ? -Math.PI / 2 : Math.PI / 2, 0]}>
          <primitive object={plaster} attach="material" />
        </mesh>
      ))}
      <mesh position={[x, h - 0.02, z]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#5a4030" side={THREE.DoubleSide} roughness={1} />
      </mesh>

      {/* --- kitchen --- */}
      <mesh position={[S.x + 0.3, 0.45, S.z - 0.15]} castShadow receiveShadow>
        <boxGeometry args={[2.6, 0.9, 0.85]} />
        <primitive object={plasterIn} attach="material" />
      </mesh>
      <mesh position={[S.x + 0.3, 0.915, S.z - 0.15]} receiveShadow>
        <boxGeometry args={[2.66, 0.05, 0.9]} />
        <meshStandardMaterial color="#3a3632" roughness={0.75} metalness={0.05} />
      </mesh>
      <mesh position={[S.x, S.y - 0.02, S.z]} castShadow>
        <boxGeometry args={[0.62, 0.08, 0.38]} />
        <meshStandardMaterial color="#1b1b1b" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[S.x, S.y + 0.03, S.z]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.018, 8, 24]} />
        <meshStandardMaterial color="#555" metalness={0.8} roughness={0.3} />
      </mesh>
      {flame > 0.01 && (
        <group position={[S.x, S.y + 0.05, S.z]} scale={[fl, fl, fl]}>
          {Array.from({ length: 16 }).map((_, i) => {
            const a = (i / 16) * Math.PI * 2;
            const hh = 0.075 + 0.018 * Math.sin(f * 1.3 + i * 2.1);
            return (
              <mesh key={i} position={[Math.cos(a) * 0.085, hh / 2, Math.sin(a) * 0.085]} rotation={[Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]}>
                <coneGeometry args={[0.018, hh, 8, 1, true]} />
                <meshBasicMaterial color="#2f63ff" transparent opacity={0.5} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
          <pointLight color="#7fb2ff" intensity={2.2} distance={2.5} decay={2} />
        </group>
      )}
      <Model name="brass_pot_01" fit={0.24} position={[S.x, S.y + 0.075, S.z]} />
      <Model name="pot_enamel_01" fit={0.2} position={[S.x + 0.9, 0.94, S.z - 0.2]} />
      <Model name="small_lpg_tank" fit={0.6} position={[x1 - 0.45, 0, zf - 0.6]} rotation={[0, 0.4, 0]} />
      <mesh position={[S.x + 0.2, 1.75, zb + 0.16]} castShadow>
        <boxGeometry args={[1.6, 0.05, 0.25]} />
        <primitive object={wood} attach="material" />
      </mesh>
      <Model name="brass_diya_lantern" fit={0.32} position={[S.x - 0.3, 1.775, zb + 0.16]} />
      <Model name="pot_enamel_01" fit={0.18} position={[S.x + 0.5, 1.775, zb + 0.16]} />
      <pointLight position={[x + 1.2, 2.5, z]} color="#ffb06a" intensity={inside * 5} distance={7} decay={2} />
      {/* porch lantern for the night */}
      <Model name="wooden_stool_01" fit={0.45} position={[door.x - 1.1, 0, zf + 0.6]} />
      <Model name="brass_diya_lantern" fit={0.35} position={[door.x - 1.1, 0.45, zf + 0.6]} />
      {night > 0.05 && (
        <group position={[door.x - 1.1, 0.62, zf + 0.6]}>
          <pointLight color="#ffa64a" intensity={night * 6} distance={8} decay={2} />
          <mesh scale={0.05}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshBasicMaterial color="#ffd27a" toneMapped={false} />
          </mesh>
        </group>
      )}
      {/* warm window glow seen from outside at night */}
      {night > 0.6 && (
        <mesh position={[W.x, W.y, zf - 0.2]}>
          <planeGeometry args={[W.w, W.h]} />
          <meshBasicMaterial color="#ffb766" transparent opacity={night * 0.25} toneMapped={false} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
