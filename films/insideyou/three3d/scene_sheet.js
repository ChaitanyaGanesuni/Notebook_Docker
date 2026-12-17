// Model sheet: each cast member alone, 4 poses (neutral, talking "ah", shocked/squash, blink/stretch). One frame per tile.
import * as THREE from 'three';
import { makeLiver, makeCan, makeBrain } from './cast.js';
export const W = 720, H = 720, FPS = 30, FRAMES = 12;
const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a1856);
scene.add(new THREE.HemisphereLight(0xc9b6ff, 0x2a0f35, 1.1));
const key = new THREE.DirectionalLight(0xfff0dc, 2.6); key.position.set(3.5, 7, 6); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); scene.add(key);
const rim = new THREE.DirectionalLight(0x7fe8ff, 1.6); rim.position.set(-4, 3, -6); scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.4, color: 0x12001c }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const cast = [makeLiver(), makeCan(), makeBrain()];
cast[1].root.scale.setScalar(0.8); cast[2].root.position.y = 0.5;
cast[1].tab.rotation.x = -1.25;
cast.forEach(c => scene.add(c.root));
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const POSES = [
  { ry: 0.35, sq: 0, f: { viseme: 'rest' } },
  { ry: -0.25, sq: 0.03, f: { viseme: 'A', brow: 0.15 } },
  { ry: 0.1, sq: -0.2, f: { viseme: 'shock', pupil: 0.7, brow: -0.25, browY: 0.08 } },
  { ry: 0.6, sq: 0.18, f: { viseme: 'E', blink: 1, brow: 0.3 } },
];
window.renderFrame = (n) => {
  const ci = Math.floor(n / 4), p = POSES[n % 4];
  cast.forEach((c, i) => c.root.visible = i === ci);
  const c = cast[ci];
  c.root.rotation.y = p.ry; c.setSquash(p.sq);
  const f = { ...p.f };
  if (c.name === 'can' && n % 4 === 0) Object.assign(f, { viseme: 'grin', brow: 0.42 });
  if (c.name === 'brain' && n % 4 === 0) Object.assign(f, { lid: 0.5 });
  c.face(f);
  const ty = { liver: 1.0, can: 0.95, brain: 1.3 }[c.name], d = { liver: 9.0, can: 6.0, brain: 6.4 }[c.name];
  camera.position.set(0, ty + 0.7, d); camera.lookAt(0, ty, 0); camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return canvas.toDataURL('image/png');
};
window.META = { W, H, FPS, FRAMES }; window.ready = Promise.resolve(true);
