// Day 30 Club #2: walking 10,000 steps a day, the belly shrinking day by day. Motion from frame 0. 1080x1920, 30 fps. Time comes ONLY from the frame number.
// Every shot follows a voice line: line starts/ends and word times come from 01-pushups/audio/align.json (Whisper).
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadAthlete, hang, stand } from './athlete.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
export const W = 1080, H = 1920, FPS = 30, FRAMES = 10;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeOutBack = (k) => { const c = 1.7; k = clamp(k); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- renderer, gym, lights ----------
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
const sky = new GroundedSkybox(bg, 1.6, 40); sky.position.y = 1.599; scene.add(sky);
const catcher = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.6 }));
catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; scene.add(catcher);
const key = new THREE.DirectionalLight(0xfff0dd, 2.4); key.position.set(1.5, 5, 3); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -1.5, near: 0.5, far: 14 }); scene.add(key); scene.add(key.target);
const rim = new THREE.DirectionalLight(0xc8dcff, 2.0); rim.position.set(-3, 3, -3); scene.add(rim);


const A = await loadAthlete('../human/', 'athlete.glb'); scene.add(A.root);
const camera = new THREE.PerspectiveCamera(34, W / H, 0.05, 100);
// the rig: two uprights and a knurled steel bar
const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f98, metalness: 0.9, roughness: 0.32 });
const black = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.4, roughness: 0.55 });
const BAR_Y = 2.3;
const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.5, 32), steel); bar.rotation.z = Math.PI / 2; bar.position.set(0, BAR_Y, 0); bar.castShadow = true; scene.add(bar);
for (const x of [-0.78, 0.78]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.5, 0.075), black); p.position.set(x, 1.25, 0); p.castShadow = true; p.receiveShadow = true; scene.add(p);
  const f = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.9), black); f.position.set(x, 0.025, 0); f.castShadow = true; scene.add(f); }
const composer = new EffectComposer(renderer); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.12, 0.4, 0.97)); composer.addPass(new OutputPass());
const CAMS = [[[0.15, 2.3, 0.75], [0.3, 2.28, 0]], [[2.6, 1.6, 2.4], [0, 1.5, 0]], [[0.9, 2.25, 0.6], [0.3, 2.28, 0]], [[0.55, 2.32, 0.35], [0.3, 2.3, 0]], [[3.4, 1.5, 0.3], [0, 1.45, 0]]];
const POSE = [{}, { sway: 0.03 }, {}, { shrug: 1 }, { shrug: 0 }];
window.ready = true;
window.renderFrame = (n) => { const [p, a] = CAMS[n % 5]; camera.position.set(...p); camera.lookAt(...a); camera.updateProjectionMatrix();
  A.setDay(0.2); hang(A, { t: n, barY: BAR_Y, ...POSE[n % 5] }); A.face({ blink: 0 });
  key.target.position.set(0, 1.4, 0); composer.render(); window.FOOT = A.world('foot.L').y; window.TOE = A.world('toe3-1.L').y; return canvas.toDataURL('image/png'); };
window.META = { W, H, FPS, FRAMES };
