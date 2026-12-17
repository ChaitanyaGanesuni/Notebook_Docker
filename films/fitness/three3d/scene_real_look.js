// Look test for the realistic athlete in the HDR gym: 4 stills (front Day 1, front Day 30, 3/4 close, X-ray).
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { loadAthlete, pushup } from './athlete.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';

export const W = 1080, H = 1920, FPS = 30, FRAMES = 7;
const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const env = await new RGBELoader().loadAsync('../assets/crossfit_gym_1k.hdr'); env.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = pmrem.fromEquirectangular(env).texture;
const bg = await new RGBELoader().loadAsync('../assets/crossfit_gym_4k.hdr'); bg.mapping = THREE.EquirectangularReflectionMapping;
scene.background = bg; scene.backgroundBlurriness = 0.06; scene.backgroundIntensity = 0.9; scene.environmentIntensity = 1.0;
const key = new THREE.DirectionalLight(0xfff1e0, 2.2); key.position.set(2, 5, 3); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -1, near: 0.5, far: 12 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
scene.add(key);
const rimL = new THREE.DirectionalLight(0xbfd8ff, 1.6); rimL.position.set(-3, 3, -3); scene.add(rimL);
// the HDR gym projected onto the ground, plus an invisible shadow catcher
const sky = new GroundedSkybox(bg, 1.6, 40); sky.position.y = 1.6 - 0.001; scene.add(sky); scene.background = null;
const catcher = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.55 }));
catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; scene.add(catcher);
const A = await loadAthlete(); scene.add(A.root);
console.log(JSON.stringify(Object.fromEntries(['root','spine05','spine04','spine03','spine02','spine01','neck01','neck03','head','clavicle.L','shoulder01.L','upperarm01.L','upperarm02.L','lowerarm01.L','lowerarm02.L','wrist.L','finger3-1.L','pelvis.L','upperleg01.L','upperleg02.L','lowerleg01.L','lowerleg02.L','foot.L','toe1-1.L','toe3-1.L'].map(n=>[n, A.rest[n].toArray().map(v=>+v.toFixed(3))]))));
const camera = new THREE.PerspectiveCamera(32, W / H, 0.05, 100);
function update(n) {
  A.setDay(n === 1 ? 0 : 1); A.skin.userData.U.def.value = n === 1 ? 0 : 1; A.skin.userData.U.xk.value = n >= 5 ? 1 : 0; A.skin.userData.U.tan.value = 0.2;
  if (n === 0) { camera.fov = 32; camera.updateProjectionMatrix(); A.reset(); for (const s of ['L', 'R']) { const sh = A.rest['upperarm01.' + s]; A.aim('upperarm01.' + s, 'lowerarm01.' + s, sh.clone().add(new THREE.Vector3(s === 'L' ? 0.05 : -0.05, -0.3, 0.02))); }
    camera.position.set(0.5, 1.35, 2.6); camera.lookAt(0, 1.25, 0); }
  if (n === 1) { pushup(A, { k: 0, look: 0.6 }); camera.fov = 45; camera.updateProjectionMatrix(); camera.position.set(1.0, 0.9, 4.3); camera.lookAt(0.85, 0.5, 0); }
  if (n === 2) { pushup(A, { k: 1, look: 0.6 }); camera.fov = 40; camera.updateProjectionMatrix(); camera.position.set(3.4, 0.7, 2.6); camera.lookAt(0.9, 0.35, 0); }
  if (n >= 3) { camera.fov = 34; camera.updateProjectionMatrix(); pushup(A, { k: 0.1, look: 0.4 });
    const C = [[2.3, 0.1, 1.0], [2.6, 0.18, 0.4], [1.9, 0.08, 1.4], [0.9, 0.1, 1.3]][n - 3]; camera.position.set(...C); camera.lookAt(1.3, 0.42, 0); }
  renderer.render(scene, camera);
}
window.ready = true;
window.renderFrame = (n) => { update(n); return canvas.toDataURL('image/png'); };
window.META = { W, H, FPS, FRAMES };
