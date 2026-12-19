import { useGLTF, useTexture } from "@react-three/drei";
import React, { useMemo } from "react";
import { staticFile } from "remotion";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";

export const tex = (name: string, file: string) => staticFile(`3d/tex/${name}/${file}`);
export const model = (name: string) => staticFile(`3d/opt/${name}.glb`);

/** Poly Haven PBR set (diffuse + normal + packed AO/Rough/Metal) with world-scale tiling. */
export function usePBR(name: string, repeat: [number, number] = [1, 1], opts: { normalScale?: number; color?: string } = {}) {
  const [map, normalMap, arm] = useTexture([tex(name, "diff.jpg"), tex(name, "nor.jpg"), tex(name, "arm.jpg")]);
  return useMemo(() => {
    const set = [map, normalMap, arm].map((t) => {
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(repeat[0], repeat[1]);
      c.anisotropy = 4;
      c.needsUpdate = true;
      return c;
    });
    set[0].colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: set[0],
      normalMap: set[1],
      normalScale: new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1),
      aoMap: set[2],
      roughnessMap: set[2],
      metalnessMap: set[2],
      metalness: 1,
      roughness: 1,
    });
    if (opts.color) mat.color = new THREE.Color(opts.color);
    return mat;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, normalMap, arm, repeat[0], repeat[1]]);
}

/** A cloned GLB (Blender-optimised Poly Haven model) with shadows enabled. */
export const Model: React.FC<{
  name: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  /** fit: scale so the model's height (or largest side with fitAxis="max") equals this many metres, base on the ground */
  fit?: number;
  fitAxis?: "height" | "max";
  onClone?: (o: THREE.Object3D) => void;
}> = ({ name, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, fit, fitAxis = "height" }) => {
  const { scene } = useGLTF(model(name));
  const obj = useMemo(() => {
    const c = skeletonClone(scene);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);
  const { k, lift } = useMemo(() => {
    if (!fit) return { k: 1, lift: 0 };
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const ref = fitAxis === "max" ? Math.max(size.x, size.y, size.z) : size.y;
    const kk = fit / Math.max(1e-6, ref);
    return { k: kk, lift: -box.min.y * kk };
  }, [scene, fit, fitAxis]);
  const sc = typeof scale === "number" ? scale * k : (scale.map((v) => v * k) as [number, number, number]);
  return <primitive object={obj} position={[position[0], position[1] + lift, position[2]]} rotation={rotation} scale={sc} />;
};

/** Instance every mesh of a GLB at many transforms: one draw call per sub-mesh (for grass/shrub scatter). */
export const Scatter: React.FC<{ name: string; items: { p: [number, number, number]; r: number; s: number }[]; shadows?: boolean }> = ({ name, items, shadows = false }) => {
  const { scene } = useGLTF(model(name));
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const out: { geo: THREE.BufferGeometry; mat: THREE.Material; local: THREE.Matrix4 }[] = [];
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) out.push({ geo: m.geometry, mat: m.material as THREE.Material, local: m.matrixWorld.clone() });
    });
    return out;
  }, [scene]);
  const meshes = useMemo(
    () =>
      parts.map(({ geo, mat, local }) => {
        const im = new THREE.InstancedMesh(geo, mat, items.length);
        const m = new THREE.Matrix4();
        items.forEach((it, i) => {
          m.compose(new THREE.Vector3(...it.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, it.r, 0)), new THREE.Vector3(it.s, it.s, it.s));
          im.setMatrixAt(i, m.clone().multiply(local));
        });
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = shadows;
        im.receiveShadow = true;
        im.frustumCulled = false;
        return im;
      }),
    [parts, items, shadows]
  );
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
};

/** Deterministic random. */
export const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const PRELOAD = [
  "cow_white", "cow_brown", "brass_pot_01", "pot_enamel_01", "wicker_basket_01", "wooden_bucket_01", "small_lpg_tank",
  "shrub_01", "shrub_02", "shrub_04", "island_tree_01", "island_tree_02", "jacaranda_tree", "tree_small_02",
  "grass_medium_01", "rock_moss_set_01", "boulder_01", "wooden_crate_01", "rusted_spade_01", "brass_diya_lantern", "tree_stump_01", "wooden_stool_01",
];
