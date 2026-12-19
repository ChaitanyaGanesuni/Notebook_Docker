import { Environment, Sky, Stars } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ThreeCanvas } from "@remotion/three";
import { ToneMappingMode } from "postprocessing";
import React, { Suspense, useEffect, useLayoutEffect, useState } from "react";
import { continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { cameraAt } from "./cameraPath";
import { CowShed, CutPipes, DungHeap, GasPipe, MixingTank, OutletChamber } from "./Farm";
import { House3D } from "./House3D";
import { Fireflies, FodderField, SlurryChannel, Vegetation } from "./Nature";
import { Route } from "./Route";
import { CutFace, Digester, Ground } from "./Terrain";
import { lightAt, sunVector } from "./timeOfDay";

/** Drives the R3F camera from the Bezier flythrough each frame. */
const CameraRig: React.FC = () => {
  const frame = useCurrentFrame();
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const { p, t, fov } = cameraAt(frame);
  camera.position.copy(p);
  camera.near = 0.03;
  camera.far = 400;
  camera.fov = fov;
  camera.lookAt(t);
  camera.updateProjectionMatrix();
  return null;
};

const Atmosphere: React.FC = () => {
  const frame = useCurrentFrame();
  const L = lightAt(frame);
  const scene = useThree((s) => s.scene);
  const target = cameraAt(frame).t;
  useLayoutEffect(() => {
    scene.fog = new THREE.FogExp2(L.fog, L.fogDensity);
    scene.environmentIntensity = L.env * L.exposure;
  });
  const sun = sunVector(L);
  const shadowFocus = new THREE.Vector3(target.x, 0, Math.min(target.z, 4));
  const lightPos = shadowFocus.clone().add(sun.clone().normalize().multiplyScalar(40));
  const lightDir = sun.y < 0 ? new THREE.Vector3(-30, 40, 20).add(shadowFocus) : lightPos; // moonlight at night
  return (
    <>
      <Sky sunPosition={sun} turbidity={L.turbidity} rayleigh={L.rayleigh} mieCoefficient={0.006} mieDirectionalG={0.86} distance={300} />
      {L.night > 0.2 && <Stars radius={160} depth={40} count={2500} factor={5} saturation={0.2} fade speed={0} />}
      <hemisphereLight args={[L.hemiSky, L.hemiGround, L.hemiI * L.exposure]} />
      <directionalLight
        position={lightDir}
        target-position={shadowFocus}
        color={L.sunColor}
        intensity={L.sunI * L.exposure}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={120}
      >
        <object3D attach="target" position={shadowFocus} />
      </directionalLight>
    </>
  );
};

const World: React.FC = () => {
  const frame = useCurrentFrame();
  const L = lightAt(frame);
  return (
    <>
      <Ground />
      <CutFace />
      <Digester />
      <CutPipes />
      <GasPipe />
      <CowShed />
      <DungHeap />
      <MixingTank />
      <OutletChamber />
      <House3D night={L.night} />
      <FodderField />
      <SlurryChannel />
      <Vegetation />
      <Route glow={L.glow} />
      <Fireflies night={L.night} />
    </>
  );
};

/** Mounted only once every Suspense-loaded asset (textures, GLBs, HDRI) has resolved. */
const Ready: React.FC<{ handle: number }> = ({ handle }) => {
  useEffect(() => {
    // give R3F two animation frames to upload textures and draw before Remotion screenshots
    let id2 = 0;
    const id = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => continueRender(handle));
    });
    return () => {
      cancelAnimationFrame(id);
      cancelAnimationFrame(id2);
    };
  }, [handle]);
  return null;
};

export const Scene3D: React.FC = () => {
  const [handle] = useState(() => delayRender("Loading 3D assets", { timeoutInMilliseconds: 240000 }));
  return (
  <ThreeCanvas
    width={1080}
    height={1920}
    shadows={{ type: THREE.PCFSoftShadowMap }}
    gl={{ antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true }}
    camera={{ fov: 38, near: 0.03, far: 400, position: [0, 20, 30] }}
    style={{ position: "absolute", inset: 0 }}
  >
    <CameraRig />
    <Suspense fallback={null}>
      <Atmosphere />
      <Environment files={staticFile("3d/hdri/kloofendal_48d_partly_cloudy_puresky.hdr")} background={false} />
      <World />
      <Ready handle={handle} />
    </Suspense>
    <EffectComposer multisampling={4}>
      <Bloom intensity={0.85} luminanceThreshold={1.0} luminanceSmoothing={0.2} mipmapBlur radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={0.55} />
    </EffectComposer>
  </ThreeCanvas>
  );
};
