import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { CUES } from "../data3d/timeline";
import { Model, rnd, Scatter, usePBR } from "./assets";
import { FRONT, L3, STOPS } from "./layout";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Keep scatter away from buildings, the route and the cut edge. */
function free(x: number, z: number) {
  const boxes = [
    [L3.shed.x, L3.shed.z, 3.6, 2.6],
    [L3.house.x, L3.house.z, 3.4, 2.8],
    [L3.tank.x, L3.tank.z, 1.4, 1.4],
    [L3.outlet.x, L3.outlet.z, 1.3, 1.2],
    [L3.heap.x, L3.heap.z, 1.4, 1.2],
    [L3.field.x, L3.field.z, L3.field.w / 2 + 0.3, L3.field.d / 2 + 0.3],
  ];
  if (z > FRONT - 0.25) return false;
  for (const [bx, bz, hx, hz] of boxes) if (Math.abs(x - bx) < hx && Math.abs(z - bz) < hz) return false;
  for (let i = 0; i < STOPS.length - 1; i++) {
    const [ax, , az] = STOPS[i];
    const [cx, , cz] = STOPS[i + 1];
    const t = clamp01(((x - ax) * (cx - ax) + (z - az) * (cz - az)) / ((cx - ax) ** 2 + (cz - az) ** 2));
    if (Math.hypot(x - (ax + t * (cx - ax)), z - (az + t * (cz - az))) < 0.9) return false;
  }
  return true;
}

export const Vegetation: React.FC = () => {
  const grass = useMemo(() => {
    const out: { p: [number, number, number]; r: number; s: number }[] = [];
    for (let i = 0; out.length < 420 && i < 4000; i++) {
      const x = -22 + rnd(i) * 44;
      const z = -10 + rnd(i + 5000) * 16;
      if (free(x, z)) out.push({ p: [x, 0, z], r: rnd(i + 9) * 6.28, s: 0.6 + rnd(i + 3) * 0.7 });
    }
    return out;
  }, []);
  const shrubs = useMemo(() => {
    const out: { name: string; p: [number, number, number]; r: number; h: number }[] = [];
    const names = ["shrub_01", "shrub_02", "shrub_04"];
    for (let i = 0; out.length < 26 && i < 2000; i++) {
      const x = -24 + rnd(i + 70) * 48;
      const z = -12 + rnd(i + 170) * 17;
      if (free(x, z) && Math.abs(z - 2) > 1.2) out.push({ name: names[i % 3], p: [x, 0, z], r: rnd(i) * 6.28, h: 0.7 + rnd(i + 2) * 0.9 });
    }
    return out;
  }, []);
  return (
    <group>
      <Scatter name="grass_medium_01" items={grass} />
      {shrubs.map((s, i) => (
        <Model key={i} name={s.name} fit={s.h} position={s.p} rotation={[0, s.r, 0]} />
      ))}
      <Model name="jacaranda_tree" fit={8.5} position={[-17, 0, -7.5]} />
      <Model name="island_tree_01" fit={9} position={[-3.5, 0, -9]} rotation={[0, 1.2, 0]} />
      <Model name="island_tree_02" fit={8} position={[4.8, 0, -6.5]} />
      <Model name="tree_small_02" fit={5} position={[12.5, 0, -6.8]} rotation={[0, 2, 0]} />
      <Model name="island_tree_01" fit={10} position={[20, 0, -5]} rotation={[0, 0.3, 0]} />
      <Model name="tree_small_02" fit={4.2} position={[-6.8, 0, -3.8]} />
      <Model name="jacaranda_tree" fit={7} position={[23, 0, -12]} rotation={[0, 2.5, 0]} />
      <Model name="island_tree_02" fit={9} position={[-25, 0, -2]} rotation={[0, 0.8, 0]} />
      <Model name="tree_stump_01" fit={0.45} position={[-1.9, 0, 4.2]} />
      <Model name="boulder_01" fit={0.7} position={[1.9, 0, 5.2]} rotation={[0, 0.7, 0]} />
      <Model name="rock_moss_set_01" fit={0.5} position={[-8.8, 0, 5.1]} />
      <Model name="wooden_crate_01" fit={0.5} position={[6.4, 0, 1.6]} rotation={[0, 0.4, 0]} />
    </group>
  );
};

/** Ploughed fodder field: rows that grow when the fertilizer arrives. */
export const FodderField: React.FC = () => {
  const f = useCurrentFrame();
  const soil = usePBR("farm_soil", [3, 3.5]);
  const { x, z, w, d } = L3.field;
  const grow = 0.5 + 0.5 * 1 /* v3: fodder field shown fully grown */;
  const rows = useMemo(() => {
    const out: { p: [number, number, number]; r: number; s: number }[] = [];
    for (let rI = 0; rI < 8; rI++)
      for (let c = 0; c < 16; c++) {
        const i = rI * 16 + c;
        out.push({ p: [x - w / 2 + 0.4 + c * ((w - 0.8) / 15) + (rnd(i) - 0.5) * 0.12, 0.02, z - d / 2 + 0.5 + rI * ((d - 1) / 7)], r: rnd(i + 3) * 6.28, s: 1.5 + rnd(i + 7) * 0.4 });
      }
    return out;
  }, [x, z, w, d]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.012, z]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <primitive object={soil} attach="material" />
      </mesh>
      <group scale={[1, grow, 1]}>
        <Scatter name="grass_medium_01" items={rows} />
      </group>
    </group>
  );
};

/** Slurry channel from the outlet chamber to the field; fills at "fertilizer". */
export const SlurryChannel: React.FC = () => {
  const f = useCurrentFrame();
  const mud = usePBR("brown_mud", [8, 1], { color: "#5c4a2e" });
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3([new THREE.Vector3(L3.outlet.x + 0.8, 0.02, L3.outlet.z), new THREE.Vector3(7.5, 0.02, 4.6), new THREE.Vector3(10.8, 0.02, 4.1), new THREE.Vector3(L3.field.x - L3.field.w / 2 + 0.2, 0.02, 3.4)]),
    []
  );
  const fill = 1 /* v3: channel shown full */;
  const ribbon = (width: number, upto: number) => {
    const n = 80;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * upto;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t);
      const nx = -tg.z, nz = tg.x;
      pos.push(p.x + nx * width, p.y, p.z + nz * width, p.x - nx * width, p.y, p.z - nz * width);
      uv.push(t * 8, 0, t * 8, 1);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const bed = useMemo(() => ribbon(0.28, 1), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group>
      <mesh geometry={bed} position={[0, 0.006, 0]} receiveShadow>
        <meshStandardMaterial color="#3d2d1d" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      {fill > 0.01 && (
        <mesh geometry={ribbon(0.2, fill)} position={[0, 0.014, 0]} material={mud} />
      )}
    </group>
  );
};

/** Night fireflies over the field and yard. */
export const Fireflies: React.FC<{ night: number }> = ({ night }) => {
  const f = useCurrentFrame();
  if (night < 0.05) return null;
  return (
    <group>
      {Array.from({ length: 55 }).map((_, i) => {
        const bx = 6 + rnd(i) * 14;
        const bz = -3 + rnd(i + 50) * 8;
        const x = bx + Math.sin(f / (40 + i) + i) * 0.6;
        const y = 0.4 + rnd(i + 9) * 1.6 + Math.sin(f / 23 + i * 2) * 0.2;
        const z = bz + Math.cos(f / (35 + i) + i) * 0.6;
        const blink = 0.5 + 0.5 * Math.sin(f / 6 + i * 1.7);
        return (
          <mesh key={i} position={[x, y, z]} scale={0.012 + blink * 0.008}>
            <sphereGeometry args={[1, 6, 6]} />
            <meshBasicMaterial color="#d8ff7a" transparent opacity={night * blink} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
};
