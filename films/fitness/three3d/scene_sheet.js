// Model sheet: Rook in 4 poses on the rooftop set (stills only). node render.js scene_sheet.js - --stills sheet --list 0,1,2,3
import * as THREE from 'three';
import { makeRook, pushupPose, standPose, makeFibi } from './rook.js';
import { buildSet } from './set.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
export const W = 1080, H = 1920, FPS = 30, FRAMES = 4;
const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); buildSet(scene, renderer);
const rook = makeRook(); scene.add(rook.root); rook.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
const fibi = makeFibi(); fibi.group.position.set(1.4, 0, 1.5); fibi.group.scale.setScalar(0.9); scene.add(fibi.group);
const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 200);

function update(n) {
  fibi.group.visible = n === 0;
  if (n === 0) { standPose(rook, {}); rook.lookDir(new THREE.Vector3(1, -0.05, 0.4)); rook.face({ open: 0.3, wide: 1.4 }); 
    rook.root.rotation.y = -0.6; camera.position.set(1.2, 1.5, 5.2); camera.lookAt(0.7, 1.15, 0); fibi.set({}); }
  if (n === 1) { standPose(rook, { flex: 1 }); rook.lookDir(new THREE.Vector3(1, 0, 0.3)); rook.face({ open: 0.45, wide: 1.5, brow: -0.15 }); rook.xray(1); rook.root.rotation.y = -1.2;
    camera.position.set(0.4, 1.5, 4.2); camera.lookAt(0.1, 1.25, 0); }
  if (n === 2) { rook.xray(0); rook.root.rotation.y = 0; pushupPose(rook, { k: 0 }); rook.lookDir(new THREE.Vector3(1, -0.2, 0.7)); rook.face({ open: 0.1, brow: 0.1 });
    camera.position.set(3.4, 1.5, 5.0); camera.lookAt(0.95, 0.4, 0); }
  if (n === 3) { rook.root.rotation.y = 0; pushupPose(rook, { k: 1, sag: 0 }); rook.lookDir(new THREE.Vector3(1, -0.1, 0.8)); rook.face({ open: 0.5, wide: 0.8, brow: 0.35, sweat: 1 }); rook.xray(1);
    camera.position.set(2.0, 0.55, 3.4); camera.lookAt(1.2, 0.35, 0); }
  renderer.render(scene, camera);
}
window.ready = true;
window.renderFrame = (n) => { update(n); return canvas.toDataURL('image/png'); };
window.META = { W, H, FPS, FRAMES };
