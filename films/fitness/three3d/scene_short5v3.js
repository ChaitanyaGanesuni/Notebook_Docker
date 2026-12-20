// 30days Club #5 v3 (fixes from AUDIT_v2): "What happens to your liver when you quit sugar for 30 days?" (rebuilt to the owner's 6-scene brief).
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
import { makeLiver, makeGhostOrgans, bindToBone } from './anatomy.js';
import { makeKitchen, makeCan, makeBottle, makeCubes, TOP } from './kitchen.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
const PROJ = '../05-sugar-v3/';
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
// X-ray void: round dust motes for depth
const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const motes = (() => { const n = 420, p = new Float32Array(n * 3); let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { p[i * 3] = (rnd() - 0.5) * 3; p[i * 3 + 1] = 0.6 + rnd() * 1.8; p[i * 3 + 2] = -1.5 + rnd() * 1.4; }   // all behind the body: none near the lens
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0x7fb2ff, size: 0.012, map: dotTex, transparent: true, opacity: 0.55, depthWrite: false })); })();
scene.add(motes);

const A = await loadAthlete('../human/', 'athlete_belly.glb'); scene.add(A.root);
A.reset();
const liver = makeLiver(); liver.position.set(-0.045, 1.335, 0.075); liver.rotation.set(0.05, 0.0, 0.1); scene.add(liver);
const organs = makeGhostOrgans(); scene.add(organs);
const followLiver = bindToBone(liver, A.bone('spine02')), followOrgans = bindToBone(organs, A.bone('spine02'));
const GLASS = new THREE.MeshBasicMaterial({ color: 0x2a5aa8, transparent: true, opacity: 0.16, depthWrite: false });
const MAT0 = {}; for (const [k, m] of Object.entries(A.parts)) MAT0[k] = m.material;
const BG_X2 = new THREE.Color(0x081830);
function xrayMode(on) {
  A.set({ xray: on, glassA: on > 0 ? 1 : 0 });
  const tr = on > 0; if (A.skin.transparent !== tr) { A.skin.transparent = tr; A.skin.needsUpdate = true; }
  for (const [k, m] of Object.entries(A.parts)) { if (k === 'body') continue; m.material = on > 0.5 ? GLASS : MAT0[k]; m.visible = !(on > 0.5 && ['eyes', 'eyelashes', 'eyebrows'].includes(k)); }
  liver.visible = organs.visible = on > 0.02; motes.visible = on > 0.5;
  kitchen.visible = on < 0.5; scene.background = on >= 0.5 ? BG_X2 : null;
  organs.userData.mat.opacity = 0.08 * on;
  renderer.toneMappingExposure = on > 0.5 ? 0.9 : 0.74;
  bloom.strength = on > 0.5 ? 0.2 : 0.07;
}

// props
const can = makeCan(); scene.add(can);
const bottle = makeBottle(); scene.add(bottle);
const cubes = makeCubes(14); scene.add(cubes);
const grains = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.004, 0.009, 4, 8), new THREE.MeshStandardMaterial({ color: 0xe9dcb4, roughness: 0.7, emissive: 0x3a3220 }), 24); grains.frustumCulled = false; scene.add(grains);
const empties = []; for (const [x, z, lie] of [[0.34, 0.56, 0], [0.45, 0.5, 0], [0.5, 0.64, 1]]) { const c = makeCan(); c.position.set(x, lie ? TOP + 0.033 : TOP + 0.061, z); c.rotation.set(0, x * 9, lie ? Math.PI / 2 : 0); kitchen.add(c); empties.push(c); }
const CAN_REST = V(-0.25, TOP + 0.061, 0.38), BOTTLE_REST = V(0.0, TOP + 0.125, 0.4);
const faceFill = new THREE.PointLight(0xffe2cc, 0, 2.5, 2); scene.add(faceFill);

// study: two livers stacked (before / after 9 days) in a clean scan room
const study = new THREE.Group(); study.position.set(0, 30, 0); scene.add(study);
const livA = makeLiver(), livB = makeLiver(); livA.position.set(0, 0.16, 0); livB.position.set(0, -0.07, 0); study.add(livA, livB);
for (const L of [livA, livB]) { L.rotation.set(0.25, 0, 0.08); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.0025, 8, 96), new THREE.MeshBasicMaterial({ color: 0x4fd1ff, transparent: true, opacity: 0.6 }));
  ring.rotation.x = Math.PI / 2; ring.position.set(0, L.position.y - 0.08, 0); study.add(ring); }
const sKey = new THREE.DirectionalLight(0xffffff, 2.2); sKey.position.set(0.5, 31.2, 1.2); sKey.target.position.set(0, 30, 0); scene.add(sKey, sKey.target);

const camera = new THREE.PerspectiveCamera(34, W / H, 0.02, 100);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType })); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 1.5, aperture: 0.0025, maxblur: 0.01 }); composer.addPass(bokeh);
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.2, 0.5, 0.92); composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, flash: { value: 0 }, fcol: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t; uniform float flash; uniform vec3 fcol; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t * 7.13) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = mix(vec3(dot(c.rgb, vec3(0.299, 0.587, 0.114))), c.rgb, 1.06);
      c.rgb = c.rgb * vec3(1.02, 1.0, 0.97) + vec3(-0.004, 0.0, 0.01) * (1.0 - c.rgb);
      c.rgb = c.rgb / (1.0 + 0.18 * max(vec3(0.0), c.rgb - 0.75));                         // soft highlight roll-off (no blown counter)
      float v = smoothstep(1.05, 0.3, length((vUv - 0.5) * vec2(0.9, 1.25))); c.rgb *= mix(0.66, 1.0, v);
      c.rgb = mix(c.rgb, fcol, flash);
      c.rgb += (h(vUv * 1000.0) - 0.5) * 0.02; gl_FragColor = c; }` });
composer.addPass(grade); composer.addPass(new OutputPass());

// ---------- camera helpers ----------
let TNOW = 0;
const hh = (t) => V(0.003 * Math.sin(t * 0.9), 0.002 * Math.sin(t * 1.1 + 2), 0.002 * Math.sin(t * 0.7 + 4));
const PUNCH = []; const punch = (t) => { let k = 1; for (const p of PUNCH) { const d = t - p; if (d > 0 && d < 0.9) k = Math.min(k, 1 - 0.05 * Math.sin(Math.min(1, d / 0.12) * Math.PI / 2) * Math.exp(-d * 3)); } return k; };
function look(pos, tgt, fov = 34, focus = tgt, ap = 0.0025) {
  camera.position.copy(pos).add(hh(TNOW)); camera.fov = fov * punch(TNOW); camera.updateProjectionMatrix(); camera.lookAt(tgt.clone().add(hh(TNOW + 9).multiplyScalar(0.6)));
  bokeh.uniforms.focus.value = camera.position.distanceTo(focus); bokeh.uniforms.aperture.value = ap;
}
const orbit = (c, r, ang, y) => V(c.x + r * Math.sin(ang), y, c.z + r * Math.cos(ang));

// ---------- poses (right hand) on top of stand() ----------
const len = (a, b) => A.rest[a].distanceTo(A.rest[b]);
const ARM_A = len('upperarm01.R', 'lowerarm01.R'), ARM_B = len('lowerarm01.R', 'wrist.R');
const A_REST = A.rest['finger2-1.R'].clone().sub(A.rest['finger5-1.R']);
const HAND = A.rest['finger3-1.R'].distanceTo(A.rest['wrist.R']);
// a cylinder (centre P, axis C bottom->top, radius r) in the right palm; n = palm normal (from the palm toward P).
// For this rig the palm side is d x a (fingers x index-side), so the fingers must point along D = C x n.
function gripPose(P, C, n, r, hint = V(-1, -0.7, -0.2)) {
  C = C.clone().normalize(); n = n.clone().sub(C.clone().multiplyScalar(n.dot(C))).normalize();
  const D = new THREE.Vector3().crossVectors(C, n).normalize();
  const Wt = P.clone().addScaledVector(n, -(r + 0.012)).addScaledVector(D, -0.55 * HAND);
  const S = A.world('upperarm01.R');
  A.aim('upperarm01.R', 'lowerarm01.R', ik2(S, Wt, ARM_A, ARM_B, hint));
  A.aim('lowerarm01.R', 'wrist.R', Wt);
  A.aim2('wrist.R', 'finger3-1.R', D, A_REST, C);
}
function curlR(k, thumb = 0.5) { for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) { const b = A.bone(`finger${f}-${j}.R`); if (!b) continue; b.rotation.x = f === 1 ? -thumb * k : -[1.0, 1.25, 0.9][j - 1] * k; } }
function inHand(r) {
  const Wp = A.world('wrist.R'), F3 = A.world('finger3-1.R'), F2 = A.world('finger2-1.R'), F5 = A.world('finger5-1.R');
  const d = F3.clone().sub(Wp).normalize(); const a = F2.clone().sub(F5); a.sub(d.clone().multiplyScalar(a.dot(d))).normalize();
  const n = new THREE.Vector3().crossVectors(d, a).normalize();
  return { P: Wp.clone().addScaledVector(d, 0.55 * HAND).addScaledVector(n, r + 0.012), C: a };
}
const placeProp = (obj, P, C) => { obj.position.copy(P); obj.quaternion.setFromUnitVectors(V(0, 1, 0), C.clone().normalize()); };
const NECK0 = A.rest['head'].clone().sub(A.rest['neck01']).normalize();
function faceDir(F) { F = F.clone().normalize(); const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), F);
  A.aim2('neck01', 'head', NECK0.clone().applyQuaternion(q), V(0, 0, 1), F); }
const LIP_OFF = A.rest['head'].clone().multiplyScalar(-1).add(V(0, 1.778, 0.17));          // measured lip point, relative to the head bone
const mouth = () => A.world('head').add(LIP_OFF.clone().applyQuaternion(A.bone('head').getWorldQuaternion(new THREE.Quaternion())));
function lookAtPoint(P, k = 1, minPitch = -0.75) { const hd = A.world('head').add(V(0, -0.04, 0.08)); const F = P.clone().sub(hd).normalize();
  const G = V(0, 0, 1).lerp(F, k).normalize(); const h = Math.hypot(G.x, G.z);
  const pitch = Math.max(minPitch, Math.atan2(G.y, h)); faceDir(V(G.x / h * Math.cos(pitch), Math.sin(pitch), G.z / h * Math.cos(pitch))); }

// ---------- shots, day clock ----------
const DMAX = 0.5;                                  // Day 30 belly: an illustration (labelled), modest
const shotAt = (t) => { const id = lineAt(t).id;
  if (id === 4 && t >= at(4, 'the', 'start', 1) - 0.1) return 4.5;
  if (id === 6 && t >= at(6, 'swapped') - 0.1) return 6.5;
  if (id === 7 && t >= LN[7].end + 0.05) return 8;
  if (id === 8 && t >= at(8, 'the') - 0.1) return 8.5;
  if (id === 9 && t >= at(9, 'comment') - 0.1) return 9.5;
  return id; };
const SHOT0 = {}; for (let f = 0; f < FRAMES; f++) { const sh = shotAt(f / FPS); if (!(sh in SHOT0)) SHOT0[sh] = f / FPS; }
const ROLL0 = SHOT0[8] + 0.05, ROLL1 = at(8, 'days');
const dayAt = (t) => { const s = shotAt(t);
  if (s === 3) return t >= at(3, 'day') - 0.05 ? 1 : 0;
  if (s === 4 || s === 4.5) return 3;
  if (s === 8) return Math.max(3, Math.round(lerp(3, 30, smooth(ROLL0, ROLL1, t))));
  if (s > 8) return 30; return 0; };
PUNCH.push(at(2, 'cola'), at(3, 'stopped'), at(4, 'cravings'), at(5, 'interesting'), at(6, 'forty'), at(7, 'nine'), at(7, 'dropped'), ROLL1, at(9, 'comment'));
const BLINKS = []; { let x = 1.3, r = 7; while (x < 60) { BLINKS.push(x); r = (r * 16807) % 2147483647; x += 2.6 + (r % 1000) / 555; } }
const blinkAt = (t) => { let b = 0; for (const x of BLINKS) { const d = (t - x) / 0.16; if (d > 0 && d < 1) b = Math.max(b, Math.sin(Math.PI * d)); } return b; };
const LIV0 = () => { liver.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(liver.matrixWorld); };
const OPEN_OFF = V(0.1, 0.05, 0.62);               // frame 0: the whole liver, so its shape reads at once
const T_DIVE = T_END - 0.6;
let C = {};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

export function update(frame) {
  const t = frame / FPS; TNOW = t;
  const id = shotAt(t), t0 = SHOT0[id], u = t - t0;
  const day = dayAt(t);
  C = { id, t, day, cut: t - t0, u };
  A.root.position.set(0, 0, 0);
  A.set({ xk: 0, sweat: 0.12, tan: 0.16, def: 0, fk: 0, tk: 0, tw: 0, faK: 0, lgK: 0, fatHue: 0 });
  A.setDay(id >= 8 ? DMAX * (id === 8 ? smooth(ROLL0 + 0.1, ROLL1, t) : 1) : 0);
  grade.uniforms.flash.value = 0; grade.uniforms.fcol.value.setRGB(1, 1, 1);
  let xr = 0, face = { squint: 0.05, brow: 0, lips: 0 };
  can.visible = true; bottle.visible = id >= 8; cubes.visible = false; grains.visible = false; study.visible = false; A.root.visible = true; faceFill.intensity = 0;
  placeProp(can, CAN_REST, V(0, 1, 0)); placeProp(bottle, BOTTLE_REST, V(0, 1, 0));
  for (const e of empties) e.visible = id < 8;
  liver.setFat(0.8); liver.setGlow(0.4); liver.setScan(-9);
  stand(A, { t, gaze: V(0, 0, 1) });
  const AP = 0.006;                                  // kitchen depth of field

  if (id === 1) {                                      // frame 0: the whole fatty liver, labelled; pull back to his glass torso
    xr = 1; can.visible = bottle.visible = false;
    A.root.updateMatrixWorld(true); followLiver(); const L = LIV0();
    const k1 = ease(clamp(t / 0.9)), k2 = ease(smooth(0.85, 2.7, t));
    const near = L.clone().add(OPEN_OFF.clone().multiplyScalar(lerp(1, 0.85, k1)));
    look(near.lerp(L.clone().add(V(0.42, 0.12, 1.55)), k2), L.clone().lerp(V(0, 1.38, 0.05), k2), 34, L, 0.0014);
    liver.setGlow(0.4 + 0.2 * Math.sin(t * 6) * (1 - k2));
    C.liver = L;
  } else if (id === 2) {                               // his daily habit: the can to his lips, sugar cubes tumbling around it
    const lift = ease(clamp(u / 0.7)), tilt = ease(smooth(0.5, 1.1, u)) * (1 - ease(smooth(2.3, 3.0, u)) * 0.75);
    const Cx = V(0, 1, 0.1).lerp(V(0, -0.35, -1), tilt).normalize();
    headTiltFix(tilt);
    const M = mouth().add(V(0, -0.006, 0.004));
    const atLips = M.clone().addScaledVector(Cx, -(0.122 / 2 - 0.006)).addScaledVector(V(0, 1, 0), -0.012 * (1 - tilt));
    const P = V(-0.04, 1.3, 0.36).lerp(atLips, lift * (0.4 + 0.6 * smooth(0.2, 0.9, u)));
    gripPose(P, Cx, V(1, 0, 0.15), 0.033); curlR(0.95, 0.7);
    const h = inHand(0.033); placeProp(can, h.P, h.C);
    face = { squint: 0.25 * tilt, brow: 0, open: tilt * 0.9 };
    cubes.visible = t > at(2, 'sugary') - 0.15;
    const ck = easeOutBack(clamp((t - at(2, 'sugary') + 0.15) / 0.35));
    const hc = A.world('head').add(V(0, 0.03, 0.03));
    for (let i = 0; i < 14; i++) { const a = i * 2.39 + t * (0.6 + 0.05 * (i % 3)), rr = 0.1 + 0.06 * ((i * 7) % 5) / 5, yy = -0.12 + 0.22 * ((i * 5) % 7) / 7 + 0.03 * Math.sin(t * 1.3 + i);
      const p = h.P.clone().add(V(rr * Math.cos(a), yy, rr * Math.sin(a)));
      const d = p.clone().sub(hc); if (d.length() < 0.16) p.copy(hc).addScaledVector(d.normalize(), 0.16);     // never inside his head
      _e.set(t * (0.8 + i * 0.07), t * 0.6 + i, i * 0.5); _q.setFromEuler(_e); _m.compose(p, _q, V(ck, ck, ck)); cubes.setMatrixAt(i, _m); }
    cubes.instanceMatrix.needsUpdate = true;
    look(V(0.95, 1.7, 0.75).lerp(V(0.82, 1.7, 0.62), ease(u / 3.0)), V(0.0, 1.66, 0.16), 34, mouth(), AP);
  } else if (id === 3) {                               // Day 1: he puts the can down and pushes it away
    const down = ease(clamp(u / 1.0)), push = smooth(1.0, 1.35, u), off = smooth(1.35, 1.8, u);
    lean(smooth(0.2, 1.0, u) * (1 - 0.7 * off));
    const P = V(-0.04, 1.3, 0.36).lerp(CAN_REST.clone().add(V(0.06, 0, -0.08)), down).lerp(CAN_REST, push);
    if (off < 0.02) { gripPose(P, V(0, 1, 0), V(1, 0, 0.15), 0.033); curlR(0.95 - 0.5 * push, 0.7); const h = inHand(0.033); placeProp(can, h.P, h.C); }
    else { gripPose(CAN_REST.clone().lerp(CAN_REST.clone().add(V(0.12, 0.18, -0.12)), off).add(V(0, 0, -0.02)), V(0, 1, 0), V(1, 0, 0.15), 0.04); curlR(0.4 * (1 - off) + 0.1); }
    lookAtPoint(CAN_REST, 0.9);
    face = { squint: 0.15, brow: 0.3 };
    look(V(-1.3, 1.42, 1.65).lerp(V(-1.2, 1.42, 1.52), ease(u / 1.8)), V(-0.12, 1.3, 0.3), 40, CAN_REST.clone().lerp(A.world('head'), 0.5), AP);
  } else if (id === 4) {                               // Day 3: his hand reaches for the can... and stops
    const r = smooth(0.1, 1.0, u) - 0.6 * smooth(1.15, 1.7, u);
    lean(0.8 * r); const T0 = A.world('wrist.R').add(V(0.04, 0.1, 0.16));
    gripPose(T0.lerp(CAN_REST.clone().add(V(0.02, 0.0, -0.05)), r), V(0, 1, 0), V(1, 0, 0.25), 0.045);
    curlR(0.45 + 0.45 * smooth(1.15, 1.7, u), 0.4);
    lookAtPoint(CAN_REST, 1.0);
    face = { squint: 0.3, brow: 0.5 };
    look(V(1.3, 1.52, 1.75).lerp(V(1.12, 1.5, 1.55), ease(u / 1.9)), V(-0.1, 1.33, 0.3), 34, CAN_REST.clone().lerp(A.world('head'), 0.4), AP);
  } else if (id === 4.5) {                             // the cravings were real: his face, lit, eyes on the can
    const T0 = A.world('wrist.R').add(V(0.06, 0.12, 0.12));
    gripPose(T0, V(0, 1, 0), V(1, 0, 0.3), 0.04); curlR(0.9, 0.5);
    lookAtPoint(CAN_REST, 0.9 + 0.08 * Math.sin(u * 3));
    face = { squint: 0.3, brow: 0.85 + 0.1 * Math.sin(u * 5) };
    const hd = A.world('head').add(V(0, -0.03, 0.05));
    const cp = V(-0.14, 1.4, 0.6).lerp(V(-0.12, 1.43, 0.53), ease(u / 1.6));        // the can's point of view, looking up at him
    faceFill.position.copy(cp).add(V(0.05, 0.1, 0.05)); faceFill.intensity = 1.2;
    look(cp, hd, 30, hd, 0.008);
  } else if (id === 5) {                               // but here's the interesting part: X-ray; sugar streams into his liver
    xr = 1; can.visible = bottle.visible = false;
    A.root.updateMatrixWorld(true); followLiver(); const L = LIV0();
    const k = ease(clamp(u / 1.7));
    look(V(0.35, 1.5, 1.9).lerp(L.clone().add(V(0.16, 0.06, 0.66)), k), V(0, 1.42, 0.05).lerp(L, k), 34, L, 0.0014);
    const f = 1 - clamp(u / 0.18); grade.uniforms.flash.value = 0.5 * f; grade.uniforms.fcol.value.setRGB(0.5, 0.8, 1.0);
    sugarStream(L, t, 1); C.liver = L; C.on = smooth(0.2, 0.6, u);
  } else if (id === 6 || id === 6.5) {                 // 41 children swapped sugar for starch: the cubes give way to starch grains
    xr = 1; can.visible = bottle.visible = false;
    A.root.updateMatrixWorld(true); followLiver(); const L = LIV0();
    if (id === 6) { look(orbit(L, 0.74, lerp(0.35, 0.05, ease(u / 1.9)), L.y + 0.05), L, 34, L, 0.0014); sugarStream(L, t, 1); }
    else { look(orbit(L, 0.62, lerp(-0.5, -0.8, ease(u / 1.7)), L.y + 0.1), L.clone().add(V(0.02, 0.0, 0)), 34, L, 0.0014);
      const sw = smooth(at(6, 'swapped'), at(6, 'starch'), t); sugarStream(L, t, 1 - sw); starchStream(L, t, sw); }
    C.liver = L;
  } else if (id === 7) {                               // the study: before / after 9 days; the scan improves the lower liver
    A.root.visible = false; can.visible = bottle.visible = false; study.visible = true; xr = 1;
    const k = smooth(t0 + 0.3, at(7, 'days') + 0.45, t);
    livA.setFat(1); livA.setGlow(0.35); livA.setScan(-9);
    livB.setFat(1); livB.setGlow(0.35); livB.setScan(lerp(-0.14, 0.26, k), 0.25);
    livA.rotation.y = livB.rotation.y = 0.22 * Math.sin(u * 0.8) - 0.1;
    const c = V(0, 30.0, 0);
    look(V(0.0, 30.03, 1.6).lerp(V(0.0, 30.02, 1.5), ease(u / 2.8)), c, 30, c, 0.0008);
    C.livA = livA.getWorldPosition(new THREE.Vector3()); C.livB = livB.getWorldPosition(new THREE.Vector3()); C.scanK = k;
  } else if (id === 8) {                               // after 30 days: an orbit while the days roll; then the Day 1 ghost appears
    can.visible = true; bottle.visible = true;
    const ang = lerp(0.85, 0.0, ease(clamp((t - t0) / (ROLL1 - t0 + 0.05))));
    lookAtPoint(V(0, 1.6, 2), 0.3);
    face = { smile: 0.5 * smooth(ROLL1, ROLL1 + 0.4, t) };
    look(orbit(V(0, 0, 0), 2.15, ang, 1.62), V(0, 1.36, 0.1), 34, A.world('spine02'), 0.004);
    const f = 1 - clamp((t - ROLL1) / 0.2); if (t >= ROLL1) grade.uniforms.flash.value = 0.22 * f;
    C.split = smooth(ROLL1 + 0.05, ROLL1 + 0.35, t);
  } else if (id === 8.5) {                             // the choice: toward the cola... a pause... then he takes the water
    const toCan = smooth(0.0, 0.6, u), toBot = smooth(0.85, 1.4, u), lift = smooth(1.6, 2.4, u);
    lean(Math.max(toCan * (1 - toBot), toBot) * (1 - lift));
    const T0 = A.world('wrist.R').add(V(0.04, 0.08, 0.15));
    const nearCan = CAN_REST.clone().add(V(0.03, 0.05, -0.06)), grab = BOTTLE_REST.clone(), hold = V(-0.06, 1.33, 0.4);
    if (u < 1.5) { gripPose(T0.lerp(nearCan, toCan * (1 - toBot)).lerp(grab, toBot), V(0, 1, 0), V(1, 0, 0.2), 0.034); curlR(0.35 + 0.6 * smooth(1.3, 1.5, u)); }
    else { gripPose(grab.clone().lerp(hold, lift), V(0, 1, 0.06 * lift), V(1, 0, 0.2), 0.034); curlR(0.95, 0.75); const h = inHand(0.034); placeProp(bottle, h.P, h.C); }
    lookAtPoint(toBot > 0.5 ? BOTTLE_REST : CAN_REST, 0.85);
    face = { squint: 0.1, brow: 0.2 * (1 - toBot), smile: 0.4 * lift };
    look(V(0.6, 1.36, 1.3).lerp(V(0.52, 1.4, 1.15), ease(u / 2.6)), V(-0.13, 1.06 + 0.12 * lift, 0.46), 32, V(-0.13, 1.02 + 0.15 * lift, 0.48), AP);
  } else {                                             // could you do it? water in hand, a small smile, eyes on us; the last beat dives into his liver
    if (t <= T_DIVE) { gripPose(V(-0.06, 1.33, 0.4), V(0, 1, 0.06), V(1, 0, 0.2), 0.034); curlR(0.95, 0.75); const h = inHand(0.034); placeProp(bottle, h.P, h.C); }
    const s0 = SHOT0[9];
    const cam0 = id === 9 ? V(0.1, 1.74, 2.1).lerp(V(0.07, 1.72, 1.7), ease((t - s0) / (SHOT0[9.5] - s0))) : V(0.04, 1.75, 1.35).lerp(V(0.03, 1.74, 1.22), ease(u / 1.0));
    lookAtPoint(cam0.clone(), 1.0);
    face = { squint: 0.08, smile: id === 9.5 ? 0.85 : 0.35 };
    A.root.updateMatrixWorld(true); followLiver(); const L = LIV0();
    const dive = ease(clamp((t - T_DIVE) / (T_END - 1 / FPS - T_DIVE)));
    look(cam0.lerp(L.clone().add(OPEN_OFF), dive), V(0, 1.64, 0.05).lerp(L, dive), 34, A.world('head').lerp(L, dive), lerp(0.004, 0.0014, dive));
    if (t > T_DIVE) { bottle.visible = false; xr = t > T_DIVE + 0.12 ? 1 : 0; grade.uniforms.flash.value = 0.45 * Math.sin(Math.PI * clamp((t - T_DIVE) / 0.24)); grade.uniforms.fcol.value.setRGB(0.4, 0.7, 1.0); }
  }
  xrayMode(xr);
  A.face({ blink: blinkAt(t), ...face });
  A.root.updateMatrixWorld(true); followLiver(); followOrgans();
  if (xr) { liver.visible = organs.visible = id !== 7; }
  const sp = A.world('spine02'); key.target.position.copy(sp); key.position.copy(sp).add(V(0.9, 1.8, 2.2));
  grade.uniforms.t.value = frame;
  if (C.split > 0) {                                   // Day 1 | Day 30 split: the same frame rendered with the Day 1 body, left half
    A.setDay(0); A.root.updateMatrixWorld(true); composer.render(); splitX.drawImage(canvas, 0, 0); A.setDay(DMAX); A.root.updateMatrixWorld(true);
  }
  composer.render();
}
const splitC = document.createElement('canvas'); splitC.width = W; splitC.height = H; const splitX = splitC.getContext('2d');
// lean the torso forward from the hips (to reach the counter top: 75 cm from his shoulder, his arm is 55 cm)
function lean(k) { if (k <= 0) return; A.bone('spine04').rotation.x += 0.17 * k; A.bone('spine03').rotation.x += 0.22 * k; A.bone('spine02').rotation.x += 0.15 * k; A.root.updateMatrixWorld(true); }
function headTiltFix(k) { faceDir(V(0, Math.sin(0.5 * k), 1)); }
// sugar cubes drifting down into the liver (k = how many are still there)
function sugarStream(L, t, k) {
  if (k <= 0.01) return; cubes.visible = true;
  for (let i = 0; i < 14; i++) { const ph = ((t * 0.45 + i / 14) % 1); const a = i * 2.4;
    const p = L.clone().add(V(0.16 * Math.cos(a) * (1 - ph), 0.3 * (1 - ph) - 0.02, 0.12 * Math.sin(a) * (1 - ph) + 0.05));
    const s = Math.min(1, ph * 6) * (1 - smooth(0.8, 1.0, ph)) * k * 1.1;
    _e.set(t + i, t * 0.7 + i, i); _q.setFromEuler(_e); _m.compose(p, _q, V(s, s, s)); cubes.setMatrixAt(i, _m); }
  cubes.instanceMatrix.needsUpdate = true;
}
function starchStream(L, t, k) {
  if (k <= 0.01) return; grains.visible = true;
  for (let i = 0; i < 24; i++) { const a = i * 0.26 + t * 0.5, r = 0.15 + 0.02 * Math.sin(i * 1.7);
    const p = L.clone().add(V(r * Math.cos(a), 0.06 * Math.sin(i * 2.1 + t), r * Math.sin(a) * 0.7 + 0.03));
    _e.set(i, t + i * 0.3, i * 0.7); _q.setFromEuler(_e); const s = easeOutBack(clamp(k * 1.4 - (i % 6) * 0.06)); _m.compose(p, _q, V(s, s, s)); grains.setMatrixAt(i, _m); }
  grains.instanceMatrix.needsUpdate = true;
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
  const X = 60, Y = 175, pk = easeOutBack(clamp((t - dayFlip(t)) / 0.2));
  cx.save(); cx.textBaseline = 'middle';
  cx.beginPath(); cx.roundRect(X - 20, Y - 80, 420, 240, 30); cx.fillStyle = 'rgba(8,10,24,0.58)'; cx.fill();
  cx.textAlign = 'left'; stroked('DAY', X, Y - 8, 74, '#ffffff', INK, 10);
  cx.save(); cx.translate(X + 205, Y - 12); const sc = 0.86 + 0.14 * pk; cx.scale(sc, sc); cx.textAlign = 'center'; stroked(String(d), 0, 0, 150, d >= 30 ? '#7dffb0' : YEL, INK, 16); cx.restore();
  cx.textAlign = 'left'; stroked('/30', X + 285, Y + 8, 56, 'rgba(255,255,255,0.85)', INK, 8);
  const bw = 380, bx = X, by = Y + 70, prog = (d - 1) / 29;
  cx.beginPath(); cx.roundRect(bx, by, bw, 18, 9); cx.fillStyle = 'rgba(8,10,24,0.8)'; cx.fill();
  cx.beginPath(); cx.roundRect(bx, by, Math.max(18, bw * prog), 18, 9); cx.fillStyle = d >= 30 ? '#22c55e' : YEL; cx.fill();
  stroked('ZERO ADDED SUGAR', X, by + 56, 46, 'rgba(255,255,255,0.95)', INK, 7);
  cx.restore();
}
const dayFlip = (t) => { const d = C.day; let x = t; while (x > 0 && dayAt(x - 1 / FPS) === d) x -= 1 / FPS; return x; };
// a small chapter chip (the scene's one label); captions carry the words
function chip(text, t0, t, col = YEL, y = 1110, t1 = 1e9) {
  const k = clamp((t - t0) / 0.25), out = clamp((t - t1) / 0.15); if (k <= 0 || out >= 1) return;
  cx.save(); cx.globalAlpha = ease(k) * (1 - out); cx.translate(W / 2, y + (1 - ease(k)) * 20); cx.font = '62px Cond';
  const w = cx.measureText(text).width + 64; cx.beginPath(); cx.roundRect(-w / 2, -44, w, 88, 44); cx.fillStyle = 'rgba(8,10,24,0.72)'; cx.fill();
  cx.lineWidth = 4; cx.strokeStyle = col; cx.stroke(); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = col; cx.fillText(text, 0, 3); cx.restore();
}
function note(text, x, y, a = 1, align = 'center', size = 40) { cx.save(); cx.globalAlpha = a; cx.textAlign = align; cx.textBaseline = 'middle'; stroked(text, x, y, size, 'rgba(255,255,255,0.92)', INK, 7); cx.restore(); }
// captions: break at phrase ends; never after a word that leans on the next one; 1-3 words a card, no orphans if avoidable
const LEAN = new Set(['the', 'a', 'an', 'of', 'for', 'to', 'in', 'his', 'their', 'added', 'give', 'just', 'one', 'quit', 'had', 'been', 'here\'s', 'could', 'every', 'few', 'liver', 'sugary', 'not', 'yes', 'or', 'day', 'he', 'what', 'after', 'but', 'first']);
const CAP = []; {
  const ws = WJ.words.filter((w) => (w.disp || '').trim()).map((w) => ({ ...w, d: w.disp.trim().replace(/[.,?!:]+$/, ''), end_p: /[.,?!:]$/.test(w.disp.trim()) }));
  WJ.words.forEach((w, i) => { if (!(w.disp || '').trim() && i > 0) { const prev = ws.find((x) => x.start === WJ.words[i - 1].start && x.d); if (prev) prev.end = w.end; } });
  const phrases = []; let cur = []; for (const w of ws) { cur.push(w); if (w.end_p) { phrases.push(cur); cur = []; } } if (cur.length) phrases.push(cur);
  for (const ph of phrases) {   // best split of each phrase into chunks of <= 3 words
    const n = ph.length, best = Array(n + 1).fill(1e9), prev = Array(n + 1).fill(0); best[0] = 0;
    for (let i = 1; i <= n; i++) for (let k = 1; k <= 3 && k <= i; k++) {
      const last = ph[i - 1].d.toLowerCase(); let c = best[i - k] + 1 + (k === 1 ? 1.5 : 0) + (i < n && LEAN.has(last) ? 4 : 0);
      if (c < best[i]) { best[i] = c; prev[i] = i - k; } }
    const cuts = []; for (let i = n; i > 0; i = prev[i]) cuts.unshift([prev[i], i]);
    for (const [x, y] of cuts) CAP.push(ph.slice(x, y));
  }
}
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  const g = cx.createLinearGradient(0, 0, 0, 600); g.addColorStop(0, 'rgba(6,8,20,0.5)'); g.addColorStop(1, 'rgba(6,8,20,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, 600);
  const { id } = C;
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (id === 1) {
    title([{ s: '30 DAYS.', c: '#ffffff', size: 120 }, { s: 'ZERO ADDED SUGAR.', c: YEL, size: 104 }], W / 2, 360, -1, t, 120);
    if (C.liver) { const [lx, ly] = scr(C.liver); tag(lx, ly, 'HIS LIVER', 1, 1); }
  }
  if (id === 2) chip('HIS DAILY SUGAR HABIT', SHOT0[2] + 0.15, t);
  if (id === 4 || id === 4.5) chip('THE CRAVINGS', SHOT0[4] + 0.15, t, '#ff8ab5');
  if ((id === 5 || id === 6 || id === 6.5) && C.liver) { const [lx, ly] = scr(C.liver); tag(lx, ly, 'LIVER', id === 5 ? C.on : 1, -1, YEL); }
  if (id === 6 || id === 6.5) {
    title([{ s: '41 CHILDREN.', c: YEL, size: 124 }], W / 2, 400, at(6, 'forty') - 0.05, t, 124);
    title([{ s: 'SUGAR SWAPPED FOR STARCH · SAME CALORIES', size: 46 }], W / 2, 505, at(6, 'swapped'), t, 46);
    note('SCHWARZ ET AL. · GASTROENTEROLOGY · 2017', W / 2, 1392, clamp((t - at(6, 'forty')) / 0.3));
  }
  if (id === 7) {
    title([{ s: '9 DAYS.', c: YEL, size: 116 }], W / 2, 250, SHOT0[7] + 0.15, t, 116);
    const [ax, ay] = scr(C.livA), [bx, by] = scr(C.livB);
    note('BEFORE', 70, ay - 135, clamp((t - SHOT0[7] - 0.2) / 0.25), 'left', 54);
    note('AFTER 9 DAYS', 70, by - 135, clamp((t - SHOT0[7] - 0.35) / 0.25), 'left', 54);
    const pct = lerp(7.2, 3.8, C.scanK);
    cx.save(); cx.textAlign = 'center'; cx.globalAlpha = clamp((t - SHOT0[7] - 0.2) / 0.3);
    stroked(`LIVER FAT  7.2% → ${pct.toFixed(1)}%`, W / 2, 360, 72, C.scanK > 0.99 ? '#7dffb0' : '#ffffff', INK, 10);
    stroked('MEDIAN · 41 CHILDREN WITH OBESITY', W / 2, 425, 40, 'rgba(255,255,255,0.9)', INK, 7); cx.restore();
    note('SCHWARZ ET AL. · GASTROENTEROLOGY · 2017', W / 2, 1392, clamp((t - SHOT0[7]) / 0.3));
    note('ILLUSTRATION OF THE STUDY RESULT', W / 2, 1444, clamp((t - SHOT0[7]) / 0.3) * 0.85);
  }
  if (id === 8 || id === 8.5) {
    title([{ s: 'DAY 1 → DAY 30', c: '#7dffb0', size: 108 }], W / 2, 480, SHOT0[8] + 0.15, t, 108, ROLL1 + 0.05);
    if (id === 8 && C.split > 0) { const k = C.split, xm = W / 2;
      cx.save(); cx.beginPath(); cx.rect(0, 0, xm * k + 0.001, H); cx.clip(); cx.drawImage(splitC, 0, 0, xm, H, 0, 0, xm, H); cx.restore();
      cx.save(); cx.globalAlpha = k; cx.fillStyle = '#ffffff'; cx.fillRect(xm - 3, 0, 6, H); cx.textAlign = 'center';
      stroked('DAY 1', xm / 2, 640, 80, '#ffffff', INK, 10); stroked('DAY 30', xm * 1.5, 640, 80, '#7dffb0', INK, 10); cx.restore(); }
    note('ILLUSTRATION · RESULTS VARY', 60, 355, 0.92, 'left', 40);
  }
  if (id === 9 || id === 9.5) {
    title([{ s: 'COULD YOU', size: 100 }, { s: 'DO IT?', c: YEL, size: 136 }], W / 2, 1000, SHOT0[9] + 0.05, t, 120, at(9, 'comment') - 0.05);
    const k = easeOutBack(clamp((t - at(9, 'comment') + 0.05) / 0.3)), out = clamp((t - T_DIVE) / 0.12);
    if (k > 0.01 && out < 1) { cx.save(); cx.globalAlpha = 1 - out; cx.translate(W / 2, 1050); cx.scale(k, k);
      cx.beginPath(); cx.roundRect(-350, -80, 700, 160, 40); cx.fillStyle = 'rgba(10,12,30,0.82)'; cx.fill(); cx.lineWidth = 5; cx.strokeStyle = YEL; cx.stroke();
      cx.textAlign = 'center'; stroked('COMMENT', -120, 4, 84, '#ffffff', INK, 8); stroked('YES', 120, 4, 84, '#7dffb0', INK, 8); stroked('/', 195, 4, 84, '#ffffff', INK, 8); stroked('NO', 265, 4, 84, '#ff5d6c', INK, 8); cx.restore(); }
  }
  if (id === 9.5 && t > T_END - 0.27) {             // the loop: frame 0's title and tag fade in, so the last frame is frame 0
    const k = smooth(T_END - 0.27, T_END - 1 / FPS, t); cx.save(); cx.globalAlpha = k;
    title([{ s: '30 DAYS.', c: '#ffffff', size: 120 }, { s: 'ZERO ADDED SUGAR.', c: YEL, size: 104 }], W / 2, 360, -1, t, 120);
    const L = new THREE.Vector3().setFromMatrixPosition(liver.matrixWorld); const [lx, ly] = scr(L); tag(lx, ly, 'HIS LIVER', 1, 1); cx.restore(); }
  if ((id === 3 || id === 4 || id === 4.5 || id >= 8) && t < T_DIVE) hud(t);
  // word-by-word captions (off in the CTA: its title and the comment card carry it)
  { const g = CAP.find((c, i) => t >= c[0].start - 0.05 && t < (CAP[i + 1] ? CAP[i + 1][0].start - 0.05 : c[c.length - 1].end + 0.3));
    if (g && id < 9 && id !== 7 && !(g[0].start >= LN[7].start - 0.1 && g[0].start < LN[7].end + 0.1) && t > 0.1 && !globalThis.COVER) {
      const y = 1250, size = 96; cx.font = `${size}px Cond`;
      const txt = g.map((w) => w.d.toUpperCase()); const sp = 24; const ws = txt.map((x) => cx.measureText(x).width);
      const total = ws.reduce((a, b) => a + b, 0) + sp * (txt.length - 1); const sc = Math.min(1, (W - 160) / total);
      const gk = easeOutBack(clamp((t - g[0].start + 0.05) / 0.15));
      cx.save(); cx.translate(W / 2, y); cx.scale(sc * (0.9 + 0.1 * gk), sc * (0.9 + 0.1 * gk)); cx.textAlign = 'left'; cx.textBaseline = 'middle';
      let x = -total / 2;
      g.forEach((w, i) => { const on = t >= w.start - 0.03; const now = on && (i === g.length - 1 || t < g[i + 1].start - 0.03);
        cx.save(); cx.translate(x + ws[i] / 2, 0); if (now) cx.scale(1.08, 1.08);
        cx.textAlign = 'center'; stroked(txt[i], 0, 0, size, now ? YEL : on ? '#ffffff' : 'rgba(255,255,255,0.55)', INK, 15); cx.restore(); x += ws[i] + sp; });
      cx.restore(); } }
  if (C.cut < 3 / FPS && t > 0.05) { const f = 1 - C.cut / (3 / FPS); cx.save(); cx.globalAlpha = 0.16 * f;
    for (let k = 1; k <= 3; k++) cx.drawImage(comp, (k % 2 ? 1 : -1) * k * 22 * f, 0); cx.restore(); }
}

window.ready = true;
window.renderFrame = (n, type = 'image/png') => { update(n); overlay(n / FPS); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
