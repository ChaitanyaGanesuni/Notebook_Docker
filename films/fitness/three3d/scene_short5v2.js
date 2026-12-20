// 30days Club #5 v2: "What happens to your liver when you quit sugar for 30 days?" (rebuilt to the owner's 6-scene brief).
// 1080x1920, 30 fps. Time comes ONLY from the frame number. Shots follow the voice lines (05-sugar-v2/audio/align.json).
// New here: a sculpted liver + ribcage inside a glass torso, a kitchen set, an unbranded cola can, a water bottle,
// 3D sugar cubes, drink / reach / choose poses, depth of field.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadAthlete, stand, ik2 } from './athlete.js';
import { makeLiver, makeSkeleton, bindToBone } from './anatomy.js';
import { makeKitchen, makeCan, makeBottle, makeCubes, TOP } from './kitchen.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
const PROJ = '../05-sugar-v2/';
const AL = await (await fetch(PROJ + 'audio/align.json')).json();
const WJ = await (await fetch(PROJ + 'audio/words.json')).json();
export const W = 1080, H = 1920, FPS = 30, FRAMES = Math.ceil(AL.total * FPS);
const T_END = FRAMES / FPS;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const ease = (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const easeOutBack = (k) => { const c = 1.7; k = clamp(k); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LN = {}; for (const l of AL.lines) LN[l.id] = l;
const at = (id, w, which = 'start', nth = 0) => { const h = LN[id].words.filter((x) => x.w.startsWith(w)); if (!h[nth]) throw new Error(`no ${w} in ${id}`); return h[nth][which]; };
const lineAt = (t) => { let cur = AL.lines[0]; for (const l of AL.lines) if (t >= l.start - 0.12) cur = l; return cur; };

// ---------- renderer, kitchen, lights ----------
const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.3;
const kitchen = makeKitchen(); scene.add(kitchen);
const BG_X = new THREE.Color(0x03060f);
const key = new THREE.SpotLight(0xffe6cc, 13, 0, 0.62, 0.55, 2); key.position.set(0.9, 3.0, 2.2); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02; key.shadow.radius = 4; scene.add(key); scene.add(key.target);
const fill = new THREE.HemisphereLight(0xc9d8ff, 0x3a2a20, 0.35); scene.add(fill);
const rim = new THREE.DirectionalLight(0xbcd2ff, 1.6); rim.position.set(-2.5, 2.6, -2.5); scene.add(rim);
const pend = new THREE.PointLight(0xffc98a, 2.2, 3.5, 2); pend.position.set(0, 2.1, 0.62); scene.add(pend);
// X-ray void: dust motes for depth
const motes = (() => { const n = 500, p = new Float32Array(n * 3); let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { p[i * 3] = (rnd() - 0.5) * 3; p[i * 3 + 1] = 0.6 + rnd() * 1.8; p[i * 3 + 2] = -1.5 + rnd() * 2.5; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0x6fa8ff, size: 0.006, transparent: true, opacity: 0.5, depthWrite: false })); })();
scene.add(motes);

const A = await loadAthlete('../human/', 'athlete_belly.glb'); scene.add(A.root);
A.reset();
const liver = makeLiver(); liver.position.set(-0.045, 1.335, 0.075); liver.rotation.set(0.05, 0.0, 0.1); scene.add(liver);
const bones = makeSkeleton(); scene.add(bones);
const followLiver = bindToBone(liver, A.bone('spine02')), followBones = bindToBone(bones, A.bone('spine02'));
// glass for the other parts in X-ray
const GLASS = new THREE.MeshBasicMaterial({ color: 0x2a5aa8, transparent: true, opacity: 0.16, depthWrite: false });
const MAT0 = {}; for (const [k, m] of Object.entries(A.parts)) MAT0[k] = m.material;
function xrayMode(on) {
  A.set({ xray: on, glassA: on > 0 ? 1 : 0 });
  const tr = on > 0; if (A.skin.transparent !== tr) { A.skin.transparent = tr; A.skin.needsUpdate = true; }
  for (const [k, m] of Object.entries(A.parts)) if (k !== 'body') m.material = on > 0.5 ? GLASS : MAT0[k];
  liver.visible = bones.visible = on > 0.02; motes.visible = on > 0.5;
  kitchen.visible = on < 0.5; scene.background = on >= 0.5 ? BG_X : null;
  bones.userData.mat.opacity = 0.22 * on;
}

// props
const can = makeCan(); scene.add(can);
const bottle = makeBottle(); scene.add(bottle);
const cubes = makeCubes(14); scene.add(cubes);
const empties = []; for (let i = 0; i < 4; i++) { const c = makeCan(); c.position.set(0.75 + i * 0.1, TOP + 0.061, -1.08 - (i % 2) * 0.08); c.rotation.y = i * 1.3; if (i === 3) { c.rotation.z = Math.PI / 2; c.position.y = TOP + 0.033; } kitchen.add(c); empties.push(c); }
const CAN_REST = V(-0.19, TOP + 0.061, 0.45), BOTTLE_REST = V(-0.04, TOP + 0.125, 0.52);

// study: two livers in a clean scan room (before / after 9 days), far from the kitchen
const study = new THREE.Group(); study.position.set(0, 30, 0); scene.add(study);
const livA = makeLiver(), livB = makeLiver(); livA.position.set(0, 0.175, 0); livB.position.set(0, 0.015, 0); livA.scale.setScalar(0.85); livB.scale.setScalar(0.85); study.add(livA, livB);
for (const L of [livA, livB]) { L.rotation.set(0.25, 0, 0.08); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.0025, 8, 96), new THREE.MeshBasicMaterial({ color: 0x4fd1ff, transparent: true, opacity: 0.7 }));
  ring.rotation.x = Math.PI / 2; ring.scale.setScalar(0.85); ring.position.set(0, L.position.y - 0.065, 0); study.add(ring); }
const grid = new THREE.GridHelper(3, 60, 0x1d4f7a, 0x10263f); grid.position.y = -0.2; grid.material.transparent = true; grid.material.opacity = 0.6; study.add(grid);
const sKey = new THREE.DirectionalLight(0xffffff, 2.2); sKey.position.set(0.5, 31.2, 1.2); sKey.target.position.set(0, 30, 0); scene.add(sKey, sKey.target);

const camera = new THREE.PerspectiveCamera(34, W / H, 0.02, 100);
const composer = new EffectComposer(renderer); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 1.5, aperture: 0.0025, maxblur: 0.006 }); composer.addPass(bokeh);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.22, 0.5, 0.9));
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, flash: { value: 0 }, fcol: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t; uniform float flash; uniform vec3 fcol; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t * 7.13) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = mix(vec3(dot(c.rgb, vec3(0.299, 0.587, 0.114))), c.rgb, 1.1);
      c.rgb = c.rgb * vec3(1.03, 1.0, 0.96) + vec3(-0.004, 0.0, 0.01) * (1.0 - c.rgb);      // warm highs, cool lows
      float v = smoothstep(1.05, 0.3, length((vUv - 0.5) * vec2(0.9, 1.25))); c.rgb *= mix(0.62, 1.0, v);
      c.rgb = mix(c.rgb, fcol, flash);
      c.rgb += (h(vUv * 1000.0) - 0.5) * 0.02; gl_FragColor = c; }` });
composer.addPass(grade); composer.addPass(new OutputPass());

// ---------- camera helpers ----------
let TNOW = 0;
const hh = (t) => V(0.003 * Math.sin(t * 0.9), 0.002 * Math.sin(t * 1.1 + 2), 0.002 * Math.sin(t * 0.7 + 4));   // a slow float, never a shake
const PUNCH = []; const punch = (t) => { let k = 1; for (const p of PUNCH) { const d = t - p; if (d > 0 && d < 0.9) k = Math.min(k, 1 - 0.05 * Math.sin(Math.min(1, d / 0.12) * Math.PI / 2) * Math.exp(-d * 3)); } return k; };
let FOCUS = null;
function look(pos, tgt, fov = 34, focus = tgt, ap = 0.0025) {
  camera.position.copy(pos).add(hh(TNOW)); camera.fov = fov * punch(TNOW); camera.updateProjectionMatrix(); camera.lookAt(tgt.clone().add(hh(TNOW + 9).multiplyScalar(0.6)));
  FOCUS = focus; bokeh.uniforms.focus.value = camera.position.distanceTo(focus); bokeh.uniforms.aperture.value = ap;
}
const orbit = (c, r, ang, y) => V(c.x + r * Math.sin(ang), y, c.z + r * Math.cos(ang));

// ---------- poses: hold / drink / reach / choose (right hand), on top of stand() ----------
const len = (a, b) => A.rest[a].distanceTo(A.rest[b]);
const ARM_A = len('upperarm01.R', 'lowerarm01.R'), ARM_B = len('lowerarm01.R', 'wrist.R');
const A_REST = A.rest['finger2-1.R'].clone().sub(A.rest['finger5-1.R']);
const HAND = A.rest['finger3-1.R'].distanceTo(A.rest['wrist.R']);
// put a cylinder (centre P, axis C = bottom->top, radius r) in the right palm; palm normal n points from the palm to P
function gripPose(P, C, n, r, hint = V(-1, -0.7, -0.2)) {
  C = C.clone().normalize(); n = n.clone().sub(C.clone().multiplyScalar(n.dot(C))).normalize();
  const D = new THREE.Vector3().crossVectors(n, C).normalize();             // fingers point along D
  const Wt = P.clone().addScaledVector(n, -(r + 0.014)).addScaledVector(D, -0.62 * HAND);
  const S = A.world('upperarm01.R');
  A.aim('upperarm01.R', 'lowerarm01.R', ik2(S, Wt, ARM_A, ARM_B, hint));
  A.aim('lowerarm01.R', 'wrist.R', Wt);
  A.aim2('wrist.R', 'finger3-1.R', D, A_REST, C);
  return D;
}
function curlR(k, thumb = 0.5) { for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) { const b = A.bone(`finger${f}-${j}.R`); if (!b) continue; b.rotation.x = f === 1 ? -thumb * k : -[0.95, 1.2, 0.85][j - 1] * k; } }
// where the held object sits, from the hand as posed (so the prop never drifts from the fingers)
function inHand(r) {
  const Wp = A.world('wrist.R'), F3 = A.world('finger3-1.R'), F2 = A.world('finger2-1.R'), F5 = A.world('finger5-1.R');
  const d = F3.clone().sub(Wp).normalize(); const a = F2.clone().sub(F5); a.sub(d.clone().multiplyScalar(a.dot(d))).normalize();
  const n = new THREE.Vector3().crossVectors(a, d).normalize();
  return { P: Wp.clone().addScaledVector(d, 0.62 * HAND).addScaledVector(n, r + 0.014), C: a };
}
const placeProp = (obj, P, C) => { obj.position.copy(P); obj.quaternion.setFromUnitVectors(V(0, 1, 0), C.clone().normalize()); };
const NECK0 = A.rest['head'].clone().sub(A.rest['neck01']).normalize();
function faceDir(F) { F = F.clone().normalize(); const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), F);
  A.aim2('neck01', 'head', NECK0.clone().applyQuaternion(q), V(0, 0, 1), F); }
function headTilt(back, gazeUp = 0) { faceDir(V(0, Math.sin(Math.min(1.2, gazeUp * 1.6)), 1)); }
const mouth = () => A.world('head').add(V(0, -0.075, 0.105).applyQuaternion(A.bone('head').getWorldQuaternion(new THREE.Quaternion())));
function lookAtPoint(P, k = 1) { const hd = A.world('head').add(V(0, -0.04, 0.08)); const F = P.clone().sub(hd).normalize();
  const G = V(0, 0, 1).lerp(F, k).normalize(); const h = Math.hypot(G.x, G.z);                 // limit how far the neck bends down
  const pitch = Math.max(-0.75, Math.atan2(G.y, h)); faceDir(V(G.x / h * Math.cos(pitch), Math.sin(pitch), G.z / h * Math.cos(pitch))); }

// ---------- day clock, body ----------
const DMAX = 0.32;                                 // Day 30: a slightly smaller belly (an illustration, kept modest)
const shotAt = (t) => { const id = lineAt(t).id;
  if (id === 3 && t >= at(3, 'the', 'start', 1) - 0.1) return 3.5;
  if (id === 5 && t >= at(5, 'swapped') - 0.1) return 5.5;
  if (id === 7 && t >= at(7, 'he') - 0.1) return 7.5;
  return id; };
const SHOT0 = {}; for (let f = 0; f < FRAMES; f++) { const sh = shotAt(f / FPS); if (!(sh in SHOT0)) SHOT0[sh] = f / FPS; }
const dayAt = (t) => { const s = shotAt(t);
  if (s === 3 || s === 3.5) return 3;
  if (s === 7) return Math.round(lerp(3, 30, smooth(SHOT0[7] + 0.1, at(7, 'thirty') + 0.05, t)));
  if (s >= 7) return 30; return 0; };
PUNCH.push(0.02, at(2, 'cola'), at(3, 'cravings'), at(4, 'interesting'), at(5, 'forty'), at(6, 'nine'), at(6, 'dropped'), at(7, 'thirty'), at(8, 'comment'));
const BLINKS = []; { let x = 1.3, r = 7; while (x < 60) { BLINKS.push(x); r = (r * 16807) % 2147483647; x += 2.6 + (r % 1000) / 555; } }
const blinkAt = (t) => { let b = 0; for (const x of BLINKS) { const d = (t - x) / 0.16; if (d > 0 && d < 1) b = Math.max(b, Math.sin(Math.PI * d)); } return b; };
const LIV0 = () => { liver.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(liver.matrixWorld); };
const OPEN_OFF = V(0.08, 0.04, 0.4);              // frame 0: the liver, close
let C = {};

export function update(frame) {
  const t = frame / FPS; TNOW = t;
  const id = shotAt(t), t0 = SHOT0[id], u = t - t0;
  const day = dayAt(t);
  C = { id, t, day, cut: t - t0, u };
  A.root.position.set(0, 0, 0);
  A.set({ xk: 0, sweat: 0.12, tan: 0.12, def: 0, fk: 0, tk: 0, tw: 0, faK: 0, lgK: 0, fatHue: 0 });
  A.setDay(id >= 7 ? DMAX * smooth(SHOT0[7] + 0.2, at(7, 'thirty'), t) : 0);
  grade.uniforms.flash.value = 0; grade.uniforms.fcol.value.setRGB(1, 1, 1);
  let xr = 0, face = { squint: 0.05, brow: 0, lips: 0 };
  can.visible = true; bottle.visible = id >= 7; cubes.visible = false; study.visible = false; A.root.visible = true;
  placeProp(can, CAN_REST, V(0, 1, 0)); placeProp(bottle, BOTTLE_REST, V(0, 1, 0));
  for (const e of empties) e.visible = id < 7;
  liver.setFat(0.75); liver.setGlow(0.45); liver.setScan(-9);
  stand(A, { t, gaze: V(0, 0, 1) });

  if (id === 1) {                                      // the hook: frame 0 is the liver itself; pull back to his glass torso
    xr = 1; can.visible = bottle.visible = false;
    A.root.updateMatrixWorld(true); followLiver(); const L = LIV0();
    const k1 = ease(clamp(t / 0.9)), k2 = ease(smooth(0.85, 2.6, t));
    const near = L.clone().add(OPEN_OFF.clone().multiplyScalar(lerp(1, 0.82, k1)));
    const far = L.clone().add(V(0.42, 0.12, 1.55));
    look(near.lerp(far, k2), L.clone().lerp(V(0, 1.38, 0.05), k2), 34, L, 0.0016);
    liver.setGlow(0.5 + 0.25 * Math.sin(t * 6) * (1 - k2));
    C.liver = L;
  } else if (id === 2) {                               // his daily habit: drinking cola, sugar cubes tumbling around the can
    const lift = ease(clamp(u / 0.65)), tilt = ease(smooth(0.45, 1.05, u)) * (1 - ease(smooth(2.2, 2.9, u)) * 0.7);
    const Cx = V(0, 1, 0.12).lerp(V(0, -0.32, -1), tilt).normalize();
    const chest = V(-0.04, 1.3, 0.36), M = mouth().add(V(0, 0.0, 0.012));
    const P = chest.clone().lerp(M.clone().addScaledVector(Cx, -(0.122 / 2 - 0.004)), lift * (0.35 + 0.65 * Math.min(1, tilt * 1.5 + lift * 0.3)));
    headTilt(0.28 * tilt, 0.45 * tilt);
    gripPose(P, Cx, V(1, 0, 0), 0.033); curlR(0.72);
    const h = inHand(0.033); placeProp(can, h.P, h.C);
    face = { squint: 0.25 * tilt, brow: 0, lips: tilt };
    cubes.visible = t > at(2, 'sugary') - 0.15;
    const ck = easeOutBack(clamp((t - at(2, 'sugary') + 0.15) / 0.35));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < 14; i++) { const a = i * 2.39 + t * (0.6 + 0.05 * (i % 3)), rr = 0.09 + 0.05 * ((i * 7) % 5) / 5, yy = -0.06 + 0.2 * ((i * 5) % 7) / 7 + 0.03 * Math.sin(t * 1.3 + i);
      e.set(t * (0.8 + i * 0.07), t * 0.6 + i, i * 0.5); q.setFromEuler(e);
      m.compose(h.P.clone().add(V(rr * Math.cos(a), yy, rr * Math.sin(a))), q, V(ck, ck, ck)); cubes.setMatrixAt(i, m); }
    cubes.instanceMatrix.needsUpdate = true;
    const c0 = V(1.0, 1.7, 1.05), c1 = V(0.86, 1.7, 0.9);
    look(c0.lerp(c1, ease(u / 2.9)), V(0.0, 1.66, 0.14), 34, A.world('head'), 0.0035);
    C.head = A.world('head');
  } else if (id === 3) {                               // Day 3: the can on the counter; his hand reaches... and stops
    const r = smooth(0.1, 0.95, u) - 0.55 * smooth(1.05, 1.6, u);
    const T0 = A.world('wrist.R');
    const reachP = CAN_REST.clone().add(V(-0.03, 0.01, -0.02)).lerp(CAN_REST, 0);
    gripPose(reachP.clone().lerp(T0.clone().add(V(0.05, 0.08, 0.15)), 1 - r), V(0, 1, 0), V(1, 0, 0.3), 0.045);
    curlR(0.2 + 0.5 * smooth(1.05, 1.6, u), 0.3);
    lookAtPoint(CAN_REST, 0.8);
    face = { squint: 0.3, brow: 0.5 };
    look(V(1.3, 1.52, 1.75).lerp(V(1.12, 1.5, 1.55), ease(u / 1.7)), V(-0.06, 1.36, 0.3), 34, CAN_REST.clone().lerp(A.world('head'), 0.4), 0.0028);
  } else if (id === 3.5) {                             // the cravings were real: his face, the can blurred in the foreground
    const T0 = A.world('wrist.R');
    gripPose(T0.clone().add(V(0.06, 0.12, 0.12)), V(0, 1, 0), V(1, 0, 0.3), 0.04); curlR(0.85, 0.5);
    lookAtPoint(CAN_REST, 0.85 + 0.1 * Math.sin(u * 3));
    face = { squint: 0.55, brow: 0.9 + 0.1 * Math.sin(u * 5) };
    const hd = A.world('head');
    look(V(-0.32, 1.1, 0.95).lerp(V(-0.27, 1.13, 0.84), ease(u / 1.6)), hd.clone().add(V(0, -0.04, 0)), 26, hd, 0.006);
  } else if (id === 4) {                               // but here's the interesting part: snap to X-ray, push into the torso
    xr = 1; can.visible = bottle.visible = false;
    A.root.updateMatrixWorld(true); followLiver(); const L = LIV0();
    const k = ease(clamp(u / 1.6));
    look(V(0.35, 1.5, 1.9).lerp(L.clone().add(V(0.16, 0.06, 0.62)), k), V(0, 1.42, 0.05).lerp(L, k), 34, L, 0.0016);
    const f = 1 - clamp(u / 0.18); grade.uniforms.flash.value = 0.75 * f; grade.uniforms.fcol.value.setRGB(0.5, 0.8, 1.0);
    C.liver = L; C.on = smooth(0.2, 0.6, u);
  } else if (id === 5 || id === 5.5) {                 // 41 kids, sugar for starch: orbit the liver inside his chest
    xr = 1; can.visible = bottle.visible = false;
    A.root.updateMatrixWorld(true); followLiver(); const L = LIV0();
    if (id === 5) look(orbit(L, 0.78, lerp(0.35, 0.05, ease(u / 1.8)), L.y + 0.05), L, 34, L, 0.0016);
    else look(orbit(L, 0.66, lerp(-0.55, -0.85, ease(u / 1.6)), L.y + 0.1), L.clone().add(V(0.02, 0.0, 0)), 34, L, 0.0016);
    C.liver = L;
  } else if (id === 6) {                               // the study: before vs after 9 days, side by side; a scan line heals the right one
    A.root.visible = false; can.visible = bottle.visible = false; study.visible = true; xr = 1; liver.visible = bones.visible = false;
    livA.setFat(1); livA.setGlow(0.5); livA.setScan(-9);
    const sc = lerp(-0.13, 0.13, smooth(at(6, 'dropped') - 0.25, at(6, 'dropped') + 0.5, t));
    livB.setFat(1); livB.setGlow(0.5); livB.setScan(sc);
    livA.rotation.y = livB.rotation.y = 0.25 * Math.sin(u * 0.8) - 0.1;
    const c = V(0, 30.0, 0);
    look(V(0.0, 30.06, 1.85).lerp(V(0.0, 30.05, 1.72), ease(u / 2.5)), c, 30, c, 0.0008);
    C.livA = livA.getWorldPosition(new THREE.Vector3()); C.livB = livB.getWorldPosition(new THREE.Vector3()); C.scanK = smooth(at(6, 'dropped') - 0.25, at(6, 'dropped') + 0.5, t);
  } else if (id === 7) {                               // after 30 days: an orbit while the days roll (the empty cans are gone)
    can.visible = true; bottle.visible = true;
    const ang = lerp(0.75, -0.25, ease(u / 2.4));
    lookAtPoint(V(0, 1.6, 2), 0.3);
    look(orbit(V(0, 0, 0), 2.1, ang, 1.68), V(0, 1.54, 0.1), 34, A.world('spine02'), 0.0022);
    const f = 1 - clamp((t - at(7, 'thirty')) / 0.15); if (t >= at(7, 'thirty')) grade.uniforms.flash.value = 0.55 * f;
  } else if (id === 7.5) {                             // the choice: past the cola, he takes the water
    const g0 = smooth(0.0, 0.75, u), lift = smooth(0.95, 1.7, u);
    const T0 = A.world('wrist.R').add(V(0.03, 0.03, 0.12));
    const grab = BOTTLE_REST.clone(), hold = V(-0.06, 1.33, 0.38);
    if (u < 0.95) { gripPose(T0.lerp(grab, g0), V(0, 1, 0), V(1, 0, 0.2), 0.034); curlR(0.2 + 0.55 * smooth(0.7, 0.95, u)); }
    else { gripPose(grab.clone().lerp(hold, lift), V(0, 1, 0.08 * lift), V(1, 0, 0.2), 0.034); curlR(0.75); const h = inHand(0.034); placeProp(bottle, h.P, h.C); }
    lookAtPoint(bottle.position.clone(), 0.75);
    face = { squint: 0.1, brow: 0 };
    look(V(0.78, 1.36, 1.5).lerp(V(0.68, 1.4, 1.32), ease(u / 2.2)), V(-0.1, 1.08 + 0.12 * lift, 0.45), 30, V(-0.08, 1.02 + 0.15 * lift, 0.48), 0.0035);
  } else {                                             // could you do it? water in hand, eyes on us, a slow push-in; the last beat dives back into his liver
    gripPose(V(-0.06, 1.33, 0.38), V(0, 1, 0.08), V(1, 0, 0.2), 0.034); curlR(0.75); const h = inHand(0.034); placeProp(bottle, h.P, h.C);
    const tl = T_END - 0.6;
    const cam0 = V(0.1, 1.74, 2.05).lerp(V(0.06, 1.72, 1.6), ease(u / (tl - t0)));
    lookAtPoint(cam0.clone(), 1.0);
    face = { squint: 0.08, brow: 0 };
    A.root.updateMatrixWorld(true); followLiver(); const L = LIV0();
    const dive = ease(clamp((t - tl) / (T_END - 1 / FPS - tl)));
    look(cam0.lerp(L.clone().add(OPEN_OFF), dive), V(0, 1.62, 0.05).lerp(L, dive), 34, A.world('head').lerp(L, dive), lerp(0.0025, 0.0016, dive));
    if (t > tl) { xr = t > tl + 0.15 ? 1 : 0; grade.uniforms.flash.value = 0.7 * Math.sin(Math.PI * clamp((t - tl) / 0.3)); grade.uniforms.fcol.value.setRGB(0.5, 0.8, 1.0); }
    C.head = A.world('head');
  }
  xrayMode(xr);
  A.face({ blink: blinkAt(t), ...face });
  A.root.updateMatrixWorld(true); followLiver(); followBones();
  if (xr) { liver.visible = id !== 6; bones.visible = id !== 6; }
  const sp = A.world('spine02'); key.target.position.copy(sp); key.position.copy(sp).add(V(0.9, 1.8, 2.2));
  grade.uniforms.t.value = frame;
  composer.render();
}

// ---------- 2D layer ----------
const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
const cx = comp.getContext('2d');
const scr = (p) => { const v = p.clone().project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
const INK = 'rgba(8,10,24,0.95)';
const SAFE_Y = H * 0.76;
const YEL = '#ffd23f';
function stroked(text, x, y, size, fill, stroke = INK, lw = 14) {
  cx.font = `${size}px Cond`; cx.lineJoin = 'round'; cx.lineWidth = lw; cx.strokeStyle = stroke; cx.strokeText(text, x, y); cx.fillStyle = fill; cx.fillText(text, x, y);
}
// a title that slides up and un-blurs: [{t, s, c}] parts on one line
function title(lines, x, y, t0, t, size, t1 = 1e9) {
  const k = clamp((t - t0) / 0.28), out = clamp((t - t1) / 0.15); if (k <= 0 || out >= 1) return;
  cx.save(); cx.globalAlpha = ease(k) * (1 - out); cx.translate(x, y + (1 - ease(k)) * 40); cx.textAlign = 'center'; cx.textBaseline = 'middle';
  lines.forEach((ln, i) => { const kk = clamp((t - t0 - i * 0.12) / 0.25); if (kk <= 0) return; cx.save(); cx.globalAlpha *= ease(kk); const sc = 0.92 + 0.08 * easeOutBack(kk); cx.translate(0, i * size * 1.02); cx.scale(sc, sc); stroked(ln.s, 0, 0, ln.size || size, ln.c || '#ffffff', INK, (ln.size || size) * 0.12); cx.restore(); });
  cx.restore();
}
function tag(px, py, text, k, side = 1, col = YEL) {           // a thin leader line to a label
  if (k <= 0.01) return; const lx = px + side * 190, ly = py - 150;
  cx.save(); cx.globalAlpha = clamp(k); cx.strokeStyle = col; cx.lineWidth = 4;
  cx.beginPath(); cx.arc(px, py, 10, 0, Math.PI * 2); cx.stroke();
  cx.beginPath(); cx.moveTo(px + side * 10, py - 6); cx.lineTo(lerp(px, lx, k), lerp(py, ly, k)); cx.lineTo(lerp(px, lx, k) + side * 120 * clamp(k * 2 - 1), ly); cx.stroke();
  cx.textAlign = side > 0 ? 'left' : 'right'; cx.textBaseline = 'bottom'; if (k > 0.6) stroked(text, lx + side * 6, ly - 8, 52, '#ffffff', INK, 7); cx.restore();
}
function hud(t) {
  const d = C.day; if (!d) return;
  const X = 60, Y = 175;
  cx.save(); cx.textBaseline = 'middle';
  cx.beginPath(); cx.roundRect(X - 20, Y - 80, 400, 225, 30); cx.fillStyle = 'rgba(8,10,24,0.55)'; cx.fill();
  cx.textAlign = 'left'; stroked('DAY', X, Y - 8, 74, '#ffffff', INK, 10);
  cx.save(); cx.translate(X + 205, Y - 12); cx.textAlign = 'center'; stroked(String(d), 0, 0, 150, d >= 30 ? '#7dffb0' : YEL, INK, 16); cx.restore();
  cx.textAlign = 'left'; stroked('/30', X + 285, Y + 8, 56, 'rgba(255,255,255,0.85)', INK, 8);
  const bw = 360, bx = X, by = Y + 70, prog = (d - 1) / 29;
  cx.beginPath(); cx.roundRect(bx, by, bw, 18, 9); cx.fillStyle = 'rgba(8,10,24,0.8)'; cx.fill();
  cx.beginPath(); cx.roundRect(bx, by, Math.max(18, bw * prog), 18, 9); cx.fillStyle = d >= 30 ? '#22c55e' : YEL; cx.fill();
  cx.font = '36px Cond'; cx.fillStyle = 'rgba(255,255,255,0.9)'; cx.fillText('ZERO ADDED SUGAR', X, by + 50);
  cx.restore();
}
const CAP = []; {
  const ws = WJ.words.filter((w) => (w.disp || '').trim()).map((w) => ({ ...w, d: w.disp.trim().replace(/[.,?!:]+$/, ''), end_p: /[.,?!:]$/.test(w.disp.trim()) }));
  // a number spoken as two words ('forty one') ends when its last word ends
  WJ.words.forEach((w, i) => { if (!(w.disp || '').trim() && i > 0) { const prev = ws.find((x) => x.start === WJ.words[i - 1].start && x.d); if (prev) prev.end = w.end; } });
  let cur = [];
  for (const w of ws) { cur.push(w); if (w.end_p || cur.length === 3) { CAP.push(cur); cur = []; } }
  if (cur.length) CAP.push(cur);
}
const CTA_HIDE = T_END - 2.0;
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  const g = cx.createLinearGradient(0, 0, 0, 600); g.addColorStop(0, 'rgba(6,8,20,0.55)'); g.addColorStop(1, 'rgba(6,8,20,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, 600);
  const { id } = C;
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (id === 1) {
    title([{ s: '30 DAYS.', c: '#ffffff', size: 120 }, { s: 'ZERO ADDED SUGAR.', c: YEL, size: 104 }], W / 2, 360, 0.0, t, 120);
    if (C.liver) { const [lx, ly] = scr(C.liver); tag(lx, ly, 'HIS LIVER', smooth(1.4, 1.9, t), 1); }
  }
  if (id === 2) title([{ s: 'HIS DAILY', size: 96 }, { s: 'SUGAR HABIT.', c: YEL, size: 112 }], W / 2, 1010, SHOT0[2] + 0.1, t, 110);
  if (id === 3 || id === 3.5) title([{ s: 'DAY 3 —', size: 96 }, { s: 'THE CRAVINGS.', c: '#ff8ab5', size: 116 }], W / 2, 1010, SHOT0[3] + 0.15, t, 110);
  if ((id === 4 || id === 5 || id === 5.5) && C.liver) { const [lx, ly] = scr(C.liver); tag(lx, ly, 'LIVER', id === 4 ? C.on : 1, -1, YEL); }
  if (id === 5 || id === 5.5) {
    title([{ s: '41 CHILDREN.', c: YEL, size: 124 }], W / 2, 420, at(5, 'forty') - 0.05, t, 124);
    title([{ s: 'SUGAR → STARCH · SAME CALORIES', size: 50 }], W / 2, 530, at(5, 'swapped'), t, 50);
  }
  if (id === 6) {
    title([{ s: '9 DAYS.', c: YEL, size: 116 }], W / 2, 250, SHOT0[6] + 0.1, t, 130);
    const [ax, ay] = scr(C.livA), [bx, by] = scr(C.livB);
    cx.save(); cx.textAlign = 'left'; cx.globalAlpha = clamp((t - SHOT0[6] - 0.2) / 0.25); stroked('BEFORE', 70, ay - 120, 52, '#ffffff', INK, 8); cx.restore();
    cx.save(); cx.textAlign = 'left'; cx.globalAlpha = clamp((t - SHOT0[6] - 0.35) / 0.25); stroked('AFTER 9 DAYS', 70, by - 120, 52, '#7dffb0', INK, 8); cx.restore();
    const k = clamp((t - at(6, 'dropped')) / 0.3);
    if (k > 0) { cx.save(); cx.globalAlpha = ease(k); cx.textAlign = 'center';
      stroked('LIVER FAT  7.2% → 3.8%', W / 2, 352, 70, '#ffffff', INK, 10);
      stroked('MEDIAN · 41 CHILDREN WITH OBESITY', W / 2, 408, 34, 'rgba(255,255,255,0.85)', INK, 7); cx.restore(); }
    cx.save(); cx.textAlign = 'center'; cx.globalAlpha = clamp((t - SHOT0[6]) / 0.3);
    stroked('SCHWARZ ET AL. · GASTROENTEROLOGY · 2017', W / 2, 1385, 36, '#7dd3fc', INK, 6);
    stroked('ILLUSTRATION OF THE STUDY RESULT', W / 2, 1430, 30, 'rgba(255,255,255,0.7)', INK, 5); cx.restore();
  }
  if (id === 5 || id === 5.5) { cx.save(); cx.textAlign = 'center'; cx.globalAlpha = clamp((t - at(5, 'forty')) / 0.3); stroked('SCHWARZ ET AL. · GASTROENTEROLOGY · 2017', W / 2, 1385, 36, '#7dd3fc', INK, 6); cx.restore(); }
  if (id === 7 || id === 7.5) {
    title([{ s: 'DAY 1 → DAY 30', c: '#7dffb0', size: 112 }], W / 2, 470, SHOT0[7] + 0.1, t, 112, SHOT0[7.5] + 0.6);
    cx.save(); cx.textAlign = 'center'; cx.globalAlpha = 0.85; stroked('ILLUSTRATION · RESULTS VARY', W / 2, 1385, 32, 'rgba(255,255,255,0.85)', INK, 6); cx.restore();
  }
  if (id === 8) {
    title([{ s: 'COULD YOU', size: 100 }, { s: 'DO IT?', c: YEL, size: 136 }], W / 2, 1000, SHOT0[8] + 0.05, t, 120, at(8, 'comment') - 0.05);
    const k = easeOutBack(clamp((t - at(8, 'comment') + 0.05) / 0.3)), out = clamp((t - (T_END - 0.5)) / 0.15);
    if (k > 0.01 && out < 1) { cx.save(); cx.globalAlpha = 1 - out; cx.translate(W / 2, 1050); cx.scale(k, k);
      cx.beginPath(); cx.roundRect(-410, -80, 820, 160, 40); cx.fillStyle = 'rgba(10,12,30,0.82)'; cx.fill(); cx.lineWidth = 5; cx.strokeStyle = YEL; cx.stroke();
      cx.textAlign = 'center'; stroked('COMMENT', -150, 4, 84, '#ffffff', INK, 8); stroked('YES', 105, 4, 84, '#7dffb0', INK, 8); stroked('/', 190, 4, 84, '#ffffff', INK, 8); stroked('NO', 270, 4, 84, '#ff5d6c', INK, 8); cx.restore(); }
  }
  if ((id === 3 || id === 3.5 || id >= 7) && t < T_END - 0.6) hud(t);
  // word-by-word captions
  { const g = CAP.find((c, i) => t >= c[0].start - 0.05 && t < (CAP[i + 1] ? CAP[i + 1][0].start - 0.05 : c[c.length - 1].end + 0.3));
    if (g && t < CTA_HIDE && !globalThis.COVER) {
      const y = 1250, size = 96; cx.font = `${size}px Cond`;
      const txt = g.map((w) => w.d.toUpperCase()); const sp = 24; const ws = txt.map((x) => cx.measureText(x).width);
      const total = ws.reduce((a, b) => a + b, 0) + sp * (txt.length - 1); const sc = Math.min(1, (W - 100) / total);
      const gk = easeOutBack(clamp((t - g[0].start + 0.05) / 0.15));
      cx.save(); cx.translate(W / 2, y); cx.scale(sc * (0.9 + 0.1 * gk), sc * (0.9 + 0.1 * gk)); cx.textAlign = 'left'; cx.textBaseline = 'middle';
      let x = -total / 2;
      g.forEach((w, i) => { const on = t >= w.start - 0.03; const now = on && (i === g.length - 1 || t < g[i + 1].start - 0.03);
        cx.save(); cx.translate(x + ws[i] / 2, 0); if (now) cx.scale(1.08, 1.08);
        cx.textAlign = 'center'; stroked(txt[i], 0, 0, size, now ? YEL : on ? '#ffffff' : 'rgba(255,255,255,0.55)', INK, 15); cx.restore(); x += ws[i] + sp; });
      cx.restore(); } }
  // a 3-frame smear at each cut (not at frame 0: the first frame is clean)
  if (C.cut < 3 / FPS && t > 0.05) { const f = 1 - C.cut / (3 / FPS); cx.save(); cx.globalAlpha = 0.2 * f;
    for (let k = 1; k <= 4; k++) cx.drawImage(comp, (k % 2 ? 1 : -1) * k * 28 * f, 0); cx.restore(); }
}

window.ready = true;
window.renderFrame = (n, type = 'image/png') => { update(n); overlay(n / FPS); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
