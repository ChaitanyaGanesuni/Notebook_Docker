import { useGLTF } from "@react-three/drei";
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { CUES, SCENES } from "../data3d/timeline";
import { Model, model, rnd, usePBR } from "./assets";
import { FRONT, L3 } from "./layout";
import { CutPipe } from "./Terrain";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sceneStart = (id: string) => SCENES.find((s) => s.id === id)!.startFrame;

/** Blender-built zebu cow with animated head (grazing/chewing) and tail swish. */
const Cow: React.FC<{ variant: "white" | "brown"; position: [number, number, number]; rotY: number; phase: number }> = ({ variant, position, rotY, phase }) => {
  const f = useCurrentFrame() + phase;
  const { scene } = useGLTF(model(`cow_${variant}`));
  const obj = useMemo(() => {
    const c = skeletonClone(scene);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        mat.roughness = 0.85;
        m.material = mat;
      }
    });
    return c;
  }, [scene]);
  const head = obj.getObjectByName("head");
  const tail = obj.getObjectByName("tail");
  if (head) {
    head.rotation.x = 0.28 + Math.sin(f / 34) * 0.18;
    head.rotation.y = Math.sin(f / 51) * 0.12;
  }
  if (tail) tail.rotation.z = Math.sin(f / 11) * 0.35;
  obj.position.set(position[0], position[1] + Math.sin(f / 45) * 0.004, position[2]);
  obj.rotation.set(0, rotY, 0);
  return <primitive object={obj} />;
};

export const CowShed: React.FC = () => {
  const thatch = usePBR("thatch_roof_angled", [3, 1.5]);
  const bark = usePBR("bark_brown_02", [1, 2]);
  const plaster = usePBR("patterned_clay_plaster", [3, 0.6]);
  const floor = usePBR("farm_soil", [2, 2], { color: "#c9b07a" });
  const concrete = usePBR("brushed_concrete", [2, 0.5], { color: "#8a8478" });
  const { x, z } = L3.shed;
  const W = 5.6, Dd = 3.8, eave = 2.15, ridge = 3.3;
  const slope = Math.hypot(Dd / 2 + 0.5, ridge - eave);
  const ang = Math.atan2(ridge - eave, Dd / 2 + 0.5);
  return (
    <group position={[x, 0, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <planeGeometry args={[W, Dd]} />
        <primitive object={floor} attach="material" />
      </mesh>
      {[-W / 2 + 0.15, 0, W / 2 - 0.15].flatMap((px) =>
        [-Dd / 2 + 0.1, Dd / 2 - 0.1].map((pz) => (
          <mesh key={`${px}${pz}`} position={[px, eave / 2 + (pz < 0 ? 0.1 : 0), pz]} castShadow receiveShadow>
            <cylinderGeometry args={[0.09, 0.11, eave + 0.2, 10]} />
            <primitive object={bark} attach="material" />
          </mesh>
        ))
      )}
      <mesh position={[0, ridge - 0.05, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, W + 0.8, 8]} />
        <primitive object={bark} attach="material" />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, (eave + ridge) / 2 - 0.05, (s * (Dd / 2 + 0.5)) / 2]} rotation={[s * ang, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[W + 0.9, 0.16, slope + 0.1]} />
          <primitive object={thatch} attach="material" />
        </mesh>
      ))}
      {/* low mud back wall + trough */}
      <mesh position={[0, 0.5, -Dd / 2 + 0.05]} castShadow receiveShadow>
        <boxGeometry args={[W - 0.2, 1, 0.22]} />
        <primitive object={plaster} attach="material" />
      </mesh>
      <mesh position={[0.2, 0.25, 1.15]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.5, 0.45]} />
        <primitive object={concrete} attach="material" />
      </mesh>
      <mesh position={[0.2, 0.47, 1.15]}>
        <boxGeometry args={[2.05, 0.06, 0.32]} />
        <meshStandardMaterial color="#5f8a2c" roughness={1} />
      </mesh>
      <Cow variant="white" position={[-1.1, 0, -0.1]} rotY={Math.PI * 0.92} phase={0} />
      <Cow variant="brown" position={[1.35, 0, 0.05]} rotY={Math.PI * 1.08} phase={41} />
      <Model name="wooden_bucket_01" fit={0.42} position={[2.4, 0, 1.4]} />
      <Model name="wicker_basket_01" fit={0.4} position={[-2.3, 0, 1.5]} rotation={[0, 0.6, 0]} />
    </group>
  );
};

/** Lumpy dung heap, shrinks after it is carried to the mixing tank. */
export const DungHeap: React.FC = () => {
  const f = useCurrentFrame();
  const mud = usePBR("brown_mud", [2, 2], { color: "#5a4128", normalScale: 2 });
  const geo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1, 5);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 5.1) * Math.cos(v.z * 4.3) * 0.12 + Math.sin(v.x * 11 + v.z * 9) * 0.05 + (rnd(i % 97) - 0.5) * 0.03;
      v.multiplyScalar(1 + n);
      if (v.y < 0) v.y *= 0.05;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const k = 1 - 0.4 * clamp01((f - sceneStart("s2")) / 40);
  return (
    <group position={[L3.heap.x, 0, L3.heap.z]}>
      <mesh geometry={geo} material={mud} scale={[0.85 * k, 0.42 * k, 0.75 * k]} castShadow receiveShadow />
      <mesh geometry={geo} material={mud} position={[0.75, 0, 0.35]} scale={[0.35, 0.18, 0.3]} castShadow receiveShadow />
      <Model name="rusted_spade_01" fit={1.1} fitAxis="max" position={[-0.9, 0, 0.3]} rotation={[0.2, 0.5, 1.2]} />
    </group>
  );
};

/** Brick mixing tank with a swirling slurry surface and a stirring paddle. */
export const MixingTank: React.FC = () => {
  const f = useCurrentFrame();
  const brick = usePBR("brick_wall_001", [3, 0.6]);
  const slurry = usePBR("brown_mud", [1, 1], { color: "#7d6440" });
  const rim = usePBR("brushed_concrete", [2, 2], { color: "#8f877a" });
  const bark = usePBR("bark_brown_02", [1, 2]);
  const { x, z, r, h } = L3.tank;
  const mix = clamp01((f - CUES.s2Water) / 30);
  const stir = f / 9;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r + 0.04, h, 40, 1, true]} />
        <primitive object={brick} attach="material" />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[r - 0.1, r - 0.1, h, 40, 1, true]} />
        <meshStandardMaterial color="#6a3f2c" side={THREE.BackSide} roughness={1} />
      </mesh>
      <mesh position={[0, h + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[r - 0.1, r + 0.02, 40]} />
        <primitive object={rim} attach="material" />
      </mesh>
      <mesh position={[0, h - 0.12 + mix * 0.04, 0]} rotation={[-Math.PI / 2, 0, stir * 0.3]}>
        <circleGeometry args={[r - 0.1, 40]} />
        <meshStandardMaterial map={slurry.map} normalMap={slurry.normalMap} color={new THREE.Color("#5a4128").lerp(new THREE.Color("#8a744c"), mix)} roughness={0.25} metalness={0} />
      </mesh>
      <group position={[0, h - 0.1, 0]} rotation={[0, stir, 0]}>
        <mesh position={[0.25, 0.6, 0]} rotation={[0, 0, -0.35]} castShadow>
          <cylinderGeometry args={[0.03, 0.035, 1.5, 8]} />
          <primitive object={bark} attach="material" />
        </mesh>
      </group>
      <Model name="wooden_bucket_01" fit={0.42} position={[1.05, 0, 0.1]} />
      <Model name="wicker_basket_01" fit={0.38} position={[-1.0, 0, -0.25]} rotation={[0, 1.2, 0]} />
    </group>
  );
};

/** Raised outlet chamber where digested slurry overflows. */
export const OutletChamber: React.FC = () => {
  const f = useCurrentFrame();
  const brick = usePBR("brick_wall_001", [2, 0.5]);
  const slurry = usePBR("brown_mud", [1, 1], { color: "#6a5534" });
  const { x, z, w, d, h } = L3.outlet;
  const level = 0.25 + 0.25 * clamp01((f - CUES.s5Fert) / 40);
  return (
    <group position={[x, 0, z]}>
      {[
        [0, h / 2, d / 2, w, h, 0.14],
        [0, h / 2, -d / 2, w, h, 0.14],
        [w / 2, h / 2, 0, 0.14, h, d],
        [-w / 2, h / 2, 0, 0.14, h, d],
      ].map(([px, py, pz, sx, sy, sz], i) => (
        <mesh key={i} position={[px, py, pz]} castShadow receiveShadow>
          <boxGeometry args={[sx, sy, sz]} />
          <primitive object={brick} attach="material" />
        </mesh>
      ))}
      <mesh position={[0, level, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w - 0.14, d - 0.14]} />
        <meshStandardMaterial map={slurry.map} normalMap={slurry.normalMap} color="#6a5534" roughness={0.3} />
      </mesh>
    </group>
  );
};

/** Yellow gas line from the dome to the kitchen stove, with glowing gas pulses once it flows. */
export const GasPipe: React.FC = () => {
  const f = useCurrentFrame();
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        [
          [0, -0.12, FRONT - 0.3],
          [0, 0.16, FRONT - 0.3],
          [0.5, 0.16, 5.2],
          [3.0, 0.16, 3.7],
          [6.0, 0.16, 1.9],
          [7.7, 0.16, 1.1],
          [8.1, 0.4, 0.85],
          [8.3, 0.07, 0.45],
          [8.32, 0.07, -1.8],
          [8.5, 0.07, -3.1],
          [9.3, 0.07, -3.12],
          [9.5, 0.6, -3.1],
          [9.55, 0.96, -2.9],
          [9.6, 0.97, -2.45],
        ].map((p) => new THREE.Vector3(...(p as [number, number, number]))),
        false,
        "catmullrom",
        0.2
      ),
    []
  );
  const geo = useMemo(() => new THREE.TubeGeometry(curve, 220, 0.05, 10, false), [curve]);
  const flowing = clamp01((f - CUES.s4Pipe + 20) / 20);
  const preFlow = f < sceneStart("s1") ? 1 : 0; // hook shows the working farm
  const on = Math.max(flowing, preFlow);
  return (
    <group>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial color="#e8b52a" metalness={0.4} roughness={0.35} />
      </mesh>
      {on > 0 &&
        Array.from({ length: 40 }).map((_, i) => {
          const t = ((i / 40 + f * 0.004) % 1 + 1) % 1;
          const p = curve.getPointAt(t);
          return (
            <mesh key={i} position={p} scale={0.055}>
              <sphereGeometry args={[1, 8, 6]} />
              <meshBasicMaterial color="#fff1a8" transparent opacity={on * 0.95} toneMapped={false} />
            </mesh>
          );
        })}
    </group>
  );
};

/** Pipes running in the cut plane: inlet (tank -> digester) and outlet (digester -> chamber). */
export const CutPipes: React.FC = () => {
  const f = useCurrentFrame();
  const D = L3.dig;
  const inFlow = clamp01((f - CUES.s2Dark + 20) / 15);
  return (
    <group>
      <CutPipe from={[L3.tank.x + 0.4, 0.02]} to={[D.x - D.r - 0.05, D.wellBottom + 0.45]} flow={inFlow} />
      <CutPipe from={[D.x + D.r + 0.05, D.wellBottom + 0.45]} to={[L3.outlet.x - 0.5, 0.02]} flow={clamp01((f - CUES.s5Fert) / 15)} flowColor="#6a5534" />
    </group>
  );
};
