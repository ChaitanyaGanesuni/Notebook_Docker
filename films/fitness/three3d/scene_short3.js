// 30days Club #3: dead hang every day for 30 days, the hang time growing day by day. Motion from frame 0. 1080x1920, 30 fps. Time comes ONLY from the frame number.
// Every shot follows a voice line: line starts/ends and word times come from 01-pushups/audio/align.json (Whisper).
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadAthlete, hang } from './athlete.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
const AL = await (await fetch('../03-deadhang/audio/align.json')).json();
export const W = 1080, H = 1920, FPS = 30, FRAMES = Math.ceil(AL.total * FPS);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeOutBack = (k) => { const c = 1.7; k = clamp(k); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LN = {}; for (const l of AL.lines) LN[l.id] = l;
const at = (id, w, which = 'start', nth = 0) => { const h = LN[id].words.filter((x) => x.w.startsWith(w)); if (!h[nth]) throw new Error(`no ${w} in ${id}`); return h[nth][which]; };
const lineAt = (t) => { let cur = AL.lines[0]; for (const l of AL.lines) if (t >= l.start - 0.12) cur = l; return cur; };   // cut 4 frames before the line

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
const B = await loadAthlete('../human/', 'athlete.glb'); scene.add(B.root); B.root.visible = false;      // the second athlete, for Day 1 vs Day 30
// the rig: two black uprights with feet, a steel bar
const BAR_Y = 2.42;                                   // high enough that the feet hang clear of the floor
{ const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f98, metalness: 0.9, roughness: 0.32 });
  const black = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.4, roughness: 0.55 });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.62, 32), steel); bar.rotation.z = Math.PI / 2; bar.position.set(0, BAR_Y, 0); bar.castShadow = true; scene.add(bar);
  for (const x of [-0.84, 0.84]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.62, 0.075), black); p.position.set(x, 1.31, 0); p.castShadow = true; p.receiveShadow = true; scene.add(p);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.9), black); f.position.set(x, 0.025, 0); f.castShadow = true; f.receiveShadow = true; scene.add(f); } }
const camera = new THREE.PerspectiveCamera(34, W / H, 0.05, 100);

const composer = new EffectComposer(renderer); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.12, 0.4, 0.97));
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, dark: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t; uniform float dark; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t * 7.13) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = mix(vec3(dot(c.rgb, vec3(0.299, 0.587, 0.114))), c.rgb, 1.08) * vec3(1.02, 1.0, 0.97);
      float v = smoothstep(1.05, 0.35, length((vUv - 0.5) * vec2(0.9, 1.25))); c.rgb *= mix(0.7, 1.0, v);
      c.rgb = mix(c.rgb, c.rgb * vec3(0.25, 0.27, 0.36), dark);
      c.rgb += (h(vUv * 1000.0) - 0.5) * 0.025; gl_FragColor = c; }` });
composer.addPass(grade); composer.addPass(new OutputPass());

let cam = function (p0, p1, a0, a1, k, f0 = 34, f1 = f0) {
  camera.position.lerpVectors(V(...p0), V(...p1), k); camera.lookAt(V(...a0).lerp(V(...a1), k));
  camera.fov = lerp(f0, f1, k); camera.updateProjectionMatrix();
}
const rep = (t, T, ph = 0) => { const u = (((t + ph) / T) % 1 + 1) % 1; return u < 0.12 ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * 2 * (u - 0.12) / 0.88); };
const look = (o) => A.set(o);
const shake = (t, t0, a = 0.03) => { const d = t - t0; return d > 0 && d < 0.35 ? a * Math.exp(-d * 12) * Math.sin(d * 70) : 0; };



// ---------- one day clock drives the badge, the body and the hang timer ----------
const WJ = await (await fetch('../03-deadhang/audio/words.json')).json();
const dayAt = (t) => {
  if (t < LN[4].start - 0.12) return 1; if (t < LN[5].start - 0.12) return 5; if (t < LN[6].start - 0.12) return 10;
  if (t < LN[7].start - 0.12) return Math.round(lerp(10, 15, smooth(LN[6].start, LN[6].end, t)));
  if (t < LN[8].start - 0.12) return 20;
  if (t < LN[9].start - 0.12) return Math.round(lerp(20, 27, smooth(LN[8].start, LN[8].end, t)));
  return 30;
};
const DMAX = 0.3;                                   // 30 days of hangs: a small change in the body (grip and time change most)
const DD = (day) => DMAX * (day - 1) / 29;
const CATCH = 0.3, GIVE = at(3, 'his');
// hang timer (seconds shown), per shot; the timer runs faster than real time (labelled as a timer, not a clock)
const timerAt = (t, id) => {
  if (id <= 3) return Math.min(15, 15 * clamp((t - CATCH) / (GIVE - CATCH)));
  if (id === 4) return 20 * smooth(LN[4].start, LN[4].end, t);
  if (id === 5) return 25 * smooth(LN[5].start, LN[5].end, t);
  if (id === 6) return lerp(25, 30, smooth(LN[6].start, LN[6].end, t));
  if (id === 7) return 40 * smooth(LN[7].start, LN[7].end, t);
  if (id === 8 || id === 81) return lerp(40, 50, smooth(LN[8].start, LN[8].end, t));
  return 60;
};
const mmss = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
// word-by-word captions: Whisper's words as they were written (digits kept), 1-3 words a card
const CAP = []; {
  const ws = WJ.words.map((w) => ({ ...w, d: (w.disp || w.text).trim().replace(/[.,?!:]+$/, ''), end_p: /[.,?!:]$/.test((w.disp || w.text).trim()) }));
  let cur = [];
  for (const w of ws) { if (!w.d) continue; cur.push(w); if (w.end_p || cur.length === 3) { CAP.push(cur); cur = []; } }
  if (cur.length) CAP.push(cur);
}
const PUNCH = [CATCH, at(2, 'lifespan'), at(3, 'give'), at(5, 'down'), at(6, 'taller'), at(7, 'forearms'), at(8, 'sixteen'), at(9, 'thirty'), at(9, 'minute')];
const punch = (t) => { let k = 1; for (const p of PUNCH) { const d = t - p; if (d > 0 && d < 0.9) k = Math.min(k, 1 - 0.06 * Math.sin(Math.min(1, d / 0.12) * Math.PI / 2) * Math.exp(-d * 3)); } return k; };

let C = {};
const BLINKS = []; { let x = 1.3, r = 7; while (x < 60) { BLINKS.push(x); r = (r * 16807) % 2147483647; x += 2.8 + (r % 1000) / 555; } }
const blinkAt = (t) => { let b = 0; for (const x of BLINKS) { const d = (t - x) / 0.16; if (d > 0 && d < 1) b = Math.max(b, Math.sin(Math.PI * d)); } return b; };
const hh = (t) => V(0.003 * Math.sin(t * 0.9), 0.002 * Math.sin(t * 1.1 + 2), 0.002 * Math.sin(t * 0.7 + 4));   // a slow float, never a shake
let TNOW = 0;
function aimCam(target) { camera.position.add(hh(TNOW)); camera.lookAt(target.add(hh(TNOW + 9).multiplyScalar(0.8))); camera.fov *= punch(TNOW); camera.updateProjectionMatrix(); }
cam = function (p0, p1, a0, a1, k, f0 = 34, f1 = f0) {
  camera.position.lerpVectors(V(...p0), V(...p1), k); camera.fov = lerp(f0, f1, k); aimCam(V(...a0).lerp(V(...a1), k));
};
const sway = (t, a = 0.012) => a * Math.sin(t * 2.2);         // a pendulum, a few degrees at most
const fall = (t0, t) => { const d = Math.max(0, t - t0), ff = 4.9 * d * d, tl = Math.sqrt(0.235 / 4.9);   // gravity until the feet land (24 cm)
  if (d < tl) return ff; const u = d - tl; return 0.235 + 0.09 * Math.sin(Math.min(1, u / 0.35) * Math.PI) * Math.exp(-u * 2) + 0.015 * Math.min(1, u / 0.2); };   // then a knee bend
const SPLIT8 = at(8, 'was') - 0.12;
const shotAt = (t) => { const L = lineAt(t); if (L.id === 8 && t >= SPLIT8) return 81; return L.id; };
const SHOT0 = {}; for (let f = 0; f < FRAMES; f++) { const sh = shotAt(f / FPS); if (!(sh in SHOT0)) SHOT0[sh] = f / FPS; }

export function update(frame) {
  const t = frame / FPS; TNOW = t;
  const id = shotAt(t), t0 = SHOT0[id], L = LN[id === 81 ? 8 : id];
  const day = dayAt(t); const D = DD(day); const pk = smooth(t0, L.end + 0.2, t);
  C = { id, t, day, cut: t - t0, timer: timerAt(t, id) }; B.root.visible = false; A.root.visible = true; A.root.position.set(0, 0, 0);
  look({ xk: 0, sweat: 0.25, tan: 0.16, def: 0, fk: 0, tk: 0, tw: 0, xray: 0, faK: 0 }); A.setDay(D); grade.uniforms.dark.value = 0;
  let fail = 0, face = { squint: 0.05, brow: 0 };
  if (id === 1) {                                      // frame 0: he jumps and catches the bar
    const up = 1 - smooth(0, CATCH, t), rel = 1 - smooth(CATCH - 0.08, CATCH + 0.04, t);
    hang(A, { t, barY: BAR_Y, drop: 0.32 * up * up, release: rel, sway: sway(t, 0.03 * (1 - smooth(CATCH, 1.4, t))) });
    cam([0.3, 1.2, 4.6], [0.25, 1.3, 4.0], [0, 1.55, 0], [0, 1.62, 0], smooth(0, L.end + 0.1, t), 38);
  } else if (id === 2) {                               // the hands on the bar, close
    hang(A, { t, barY: BAR_Y, sway: sway(t) });
    cam([0.5, 2.72, 0.75], [0.44, 2.66, 0.62], [0.26, 2.4, 0], [0.26, 2.4, 0], pk, 38);
  } else if (id === 3) {                               // Day 1: 15 seconds, the forearms shake, the hands give out
    fail = smooth(L.start, GIVE, t); const rel = smooth(GIVE, GIVE + 0.18, t);
    hang(A, { t, barY: BAR_Y, fail, release: rel, drop: fall(GIVE + 0.14, t), lower: smooth(GIVE + 0.45, GIVE + 0.95, t), sway: sway(t) });
    face = { squint: 0.1 + 0.5 * fail, brow: 0.7 * fail };
    const tilt = smooth(GIVE + 0.1, GIVE + 0.6, t);                                   // the camera follows him down; the empty bar stays in shot
    cam([0.0, lerp(1.72, 1.55, tilt), 3.8], [0.0, lerp(1.72, 1.52, tilt), 3.5], [0, lerp(1.79, 1.6, tilt), 0], [0, lerp(1.8, 1.58, tilt), 0], pk, 36);
  } else if (id === 4) {                               // Day 5: short sets, side view
    hang(A, { t, barY: BAR_Y, sway: sway(t) });
    cam([3.7, 1.45, 0.7], [3.5, 1.45, 0.65], [0, 1.68, 0], [0, 1.68, 0], pk, 40);
  } else if (id === 5) {                               // Day 10: shoulders down, not up by the ears
    const sh = 1 - smooth(at(5, 'down') - 0.05, at(5, 'down') + 0.3, t);
    hang(A, { t, barY: BAR_Y, shrug: sh, sway: sway(t) });
    cam([0.3, 2.05, 2.4], [0.28, 2.05, 2.2], [0, 2.08, 0], [0, 2.08, 0], pk, 36);
    C.head = A.world('head'); C.ear = A.world('head').add(V(0.09, -0.02, 0)); C.sh = sh;
  } else if (id === 6) {                               // the myth: taller? side, full body
    hang(A, { t, barY: BAR_Y, sway: sway(t) });
    cam([3.9, 1.45, 0.6], [3.7, 1.45, 0.55], [0, 1.62, 0], [0, 1.62, 0], pk, 40);
    C.head = A.world('head');
  } else if (id === 7) {                               // Day 20: the forearms, X-ray
    hang(A, { t, barY: BAR_Y, sway: sway(t) });
    const on = smooth(at(7, 'forearms') - 0.05, at(7, 'forearms') + 0.15, t);
    look({ xray: on, faK: on });
    cam([0.95, 2.0, 2.0], [0.85, 2.0, 1.8], [0, 2.08, 0], [0, 2.08, 0], pk, 36);
    C.fore = A.world('lowerarm01.L').lerp(A.world('wrist.L'), 0.45); C.on = on;
  } else if (id === 8) {                               // the study, part 1: the X-ray forearms stay on, a grip meter drops 5 kg
    hang(A, { t, barY: BAR_Y, sway: sway(t) }); look({ xray: 1, faK: 1 });
    cam([-0.9, 2.0, 1.9], [-0.8, 2.0, 1.7], [0, 2.08, 0], [0, 2.08, 0], smooth(t0, SPLIT8, t), 36);
  } else if (id === 81) {                              // part 2: the punch card, short
    hang(A, { t, barY: BAR_Y, sway: sway(t) });
    cam([0.0, 1.5, 5.0], [0.0, 1.5, 4.7], [0, 1.6, 0], [0, 1.6, 0], smooth(t0, L.end + 0.2, t), 38);
    grade.uniforms.dark.value = 0.7 * smooth(t0, t0 + 0.2, t);
  } else if (id === 9) {                               // the reveal: Day 1 vs Day 30 on one bar; Day 1 drops at 0:15, Day 30 hits 1:00
    const rv = at(9, 'thirty'), f15 = at(9, 'fifteen'), m60 = at(9, 'minute'); C.reveal = rv; C.f15 = f15; C.m60 = m60;
    B.root.visible = t >= rv - 0.02;
    A.root.position.set(-0.42, 0, 0); A.setDay(0);
    const relA = smooth(f15 + 0.05, f15 + 0.22, t);
    hang(A, { t, barY: BAR_Y, grip: 0.25, fail: smooth(t0, f15, t), release: relA, drop: fall(f15 + 0.18, t), lower: smooth(f15 + 0.45, f15 + 0.9, t), sway: sway(t) });
    B.root.position.set(0.42, 0, 0); B.setDay(DMAX); B.set({ def: 0.15, tan: 0.2, sweat: 0.3, xk: 0, fk: 0, tk: 0, tw: 0, xray: 0, faK: 0 });
    hang(B, { t: t + 1.3, barY: BAR_Y, grip: 0.25, sway: sway(t + 1.3) });
    A.root.updateMatrixWorld(true); B.root.updateMatrixWorld(true);
    cam([0, 1.45, 5.3], [0, 1.45, 5.05], [0, 1.62, 0], [0, 1.62, 0], pk, 38);
    C.tA = Math.min(15, 15 * clamp((t - t0) / (f15 - t0))); C.tB = Math.min(60, 60 * clamp((t - t0) / (m60 - t0)));
    face = { squint: 0.1 + 0.4 * smooth(t0, f15, t), brow: 0.6 * smooth(t0, f15, t) };
  } else {                                             // CTA: Day 30, calm, a full minute
    A.setDay(DMAX); look({ def: 0.15 });
    hang(A, { t, barY: BAR_Y, sway: sway(t) });
    cam([0.0, 1.75, 3.7], [0.0, 1.75, 3.45], [0, 1.75, 0], [0, 1.75, 0], pk, 36);
  }
  A.face({ blink: blinkAt(t), ...face });
  if (B.root.visible) B.face({ blink: blinkAt(t + 1.7), squint: 0.05 });
  key.target.position.set(0, 1.5, 0); key.position.set(1.5, 5.5, 3);
  grade.uniforms.t.value = frame;
  composer.render();
}

// ---------- 2D layer ----------
const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
const cx = comp.getContext('2d');
const scr = (p) => { const v = p.clone().project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
const INK = 'rgba(8,10,24,0.95)';
const SAFE_Y = H * 0.76;   // nothing important below this line: the Shorts title, channel and music line cover it
function stroked(text, x, y, size, fill, stroke = INK, lw = 14) {
  cx.font = `${size}px Cond`; cx.lineJoin = 'round'; cx.lineWidth = lw; cx.strokeStyle = stroke; cx.strokeText(text, x, y); cx.fillStyle = fill; cx.fillText(text, x, y);
}
function badge(x, y, kind, k, r = 62) {
  if (k <= 0.001) return;
  cx.save(); cx.translate(x, y); cx.scale(k, k);
  cx.shadowColor = 'rgba(0,0,0,0.45)'; cx.shadowBlur = 24; cx.shadowOffsetY = 8;
  cx.beginPath(); cx.arc(0, 0, r, 0, Math.PI * 2); cx.fillStyle = kind === 'check' ? '#22c55e' : '#ef3340'; cx.fill();
  cx.shadowColor = 'transparent'; cx.lineWidth = 7; cx.strokeStyle = 'rgba(255,255,255,0.9)'; cx.stroke();
  cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.lineWidth = r * 0.2; cx.strokeStyle = '#fff'; cx.beginPath();
  if (kind === 'check') { cx.moveTo(-r * 0.42, 0.02 * r); cx.lineTo(-r * 0.1, r * 0.34); cx.lineTo(r * 0.45, -r * 0.32); }
  else { cx.moveTo(-r * 0.33, -r * 0.33); cx.lineTo(r * 0.33, r * 0.33); cx.moveTo(r * 0.33, -r * 0.33); cx.lineTo(-r * 0.33, r * 0.33); }
  cx.stroke(); cx.restore();
}
const pop = (t, t0, t1 = 1e9) => easeOutBack(clamp((t - t0) / 0.22)) * (1 - clamp((t - t1) / 0.12));
function dashed(a, b, color, t, alpha = 1) {
  cx.save(); cx.globalAlpha = alpha; cx.setLineDash([26, 18]); cx.lineDashOffset = -t * 80; cx.lineCap = 'round';
  cx.lineWidth = 12; cx.strokeStyle = 'rgba(0,0,0,0.35)'; cx.beginPath(); cx.moveTo(a[0], a[1] + 4); cx.lineTo(b[0], b[1] + 4); cx.stroke();
  cx.lineWidth = 9; cx.strokeStyle = color; cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); cx.restore();
}
function ring(x, y, r, t, k, color = 'rgba(255,255,255,0.92)') {
  if (k < 0.01) return; cx.save(); cx.translate(x, y); cx.rotate(t * 0.5); cx.scale(k, k);
  cx.setLineDash([22, 16]); cx.lineWidth = 8; cx.strokeStyle = color; cx.beginPath(); cx.arc(0, 0, r, 0, Math.PI * 2); cx.stroke(); cx.restore();
}
function label(px, py, title, sub, a, side = -1) {
  if (a <= 0) return;
  const lx = Math.max(70, Math.min(W - 620, px + side * 250)), ly = Math.min(SAFE_Y - 70, py + 330);
  cx.save(); cx.globalAlpha = a; cx.strokeStyle = '#fff'; cx.lineWidth = 5; cx.beginPath(); cx.moveTo(px, py + 130); cx.lineTo(lx + 240, ly - 50); cx.stroke();
  cx.textAlign = 'left'; stroked(title, lx, ly, 70, '#ffffff', INK, 10); if (sub) stroked(sub, lx, ly + 56, 40, '#ffd23f', INK, 8); cx.restore();
}
function calendar(x, y, day, k) {
  cx.save(); cx.translate(x, y); cx.scale(k, k);
  cx.shadowColor = 'rgba(0,0,0,0.5)'; cx.shadowBlur = 30; cx.shadowOffsetY = 10;
  cx.beginPath(); cx.roundRect(-95, -100, 190, 205, 22); cx.fillStyle = '#ffffff'; cx.fill(); cx.shadowColor = 'transparent';
  cx.beginPath(); cx.roundRect(-95, -100, 190, 56, [22, 22, 0, 0]); cx.fillStyle = '#ff5d6c'; cx.fill();
  for (const rx of [-45, 45]) { cx.beginPath(); cx.roundRect(rx - 8, -118, 16, 40, 8); cx.fillStyle = '#2a2f45'; cx.fill(); }
  cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = '44px Cond'; cx.fillStyle = '#fff'; cx.fillText('DAY', 0, -70);
  cx.font = '128px Cond'; cx.fillStyle = day >= 30 ? '#12a893' : '#141a33'; cx.fillText(String(day), 0, 34); cx.restore();
}
function chip(x, y, text, k) {
  if (k <= 0.01) return; cx.save(); cx.translate(x, y); cx.scale(k, k); cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.font = '84px Cond'; const w = cx.measureText(text).width + 70;
  cx.beginPath(); cx.roundRect(-w / 2, -52, w, 104, 26); cx.fillStyle = '#ff5d6c'; cx.fill(); cx.lineWidth = 6; cx.strokeStyle = 'rgba(8,10,24,0.9)'; cx.stroke();
  stroked(text, 0, 4, 84, '#ffffff', INK, 8); cx.restore();
}
function heart(x, y, s, beat) {
  cx.save(); cx.translate(x, y); const k = s * (1 + 0.12 * beat); cx.scale(k, k);
  cx.beginPath(); cx.moveTo(0, 30); cx.bezierCurveTo(-90, -30, -45, -95, 0, -50); cx.bezierCurveTo(45, -95, 90, -30, 0, 30); cx.closePath();
  cx.shadowColor = 'rgba(255,40,70,0.7)'; cx.shadowBlur = 40; cx.fillStyle = '#ef3340'; cx.fill(); cx.restore();
}
function bubble(text, col) {
  cx.font = '70px Cond'; const w = cx.measureText(text).width + 70;
  cx.beginPath(); cx.roundRect(-w / 2, -55, w, 110, 34); cx.fillStyle = '#ffffff'; cx.fill(); cx.lineWidth = 6; cx.strokeStyle = col; cx.stroke();
  cx.beginPath(); cx.moveTo(-w / 2 + 30, 40); cx.lineTo(-w / 2 - 10, 75); cx.lineTo(-w / 2 + 60, 50); cx.fillStyle = '#ffffff'; cx.fill();
  cx.fillStyle = col; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(text, 0, 4);
}
function scaleIcon(x, y, k, t, tStop) {
  if (k <= 0.01) return; cx.save(); cx.translate(x, y); cx.scale(k, k);
  cx.shadowColor = 'rgba(0,0,0,0.45)'; cx.shadowBlur = 24; cx.shadowOffsetY = 8;
  cx.beginPath(); cx.roundRect(-115, -100, 230, 200, 40); cx.fillStyle = '#f4f6fb'; cx.fill(); cx.shadowColor = 'transparent';
  cx.lineWidth = 6; cx.strokeStyle = 'rgba(8,10,24,0.9)'; cx.stroke();
  cx.beginPath(); cx.arc(0, -10, 70, Math.PI, 0); cx.closePath(); cx.fillStyle = '#20263f'; cx.fill();
  for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * Math.PI; cx.strokeStyle = '#9aa3c0'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(Math.cos(a) * 52, -10 + Math.sin(a) * 52); cx.lineTo(Math.cos(a) * 64, -10 + Math.sin(a) * 64); cx.stroke(); }
  const wob = t < tStop ? 0.35 * Math.sin(t * 22) * Math.exp(-(t % 1.2) * 1.5) : 0;    // jitters, then sits still: the scale "barely moves"
  const a = -Math.PI / 2 + 0.05 + wob; cx.strokeStyle = '#ff5d6c'; cx.lineWidth = 7; cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(0, -10); cx.lineTo(Math.cos(a) * 58, -10 + Math.sin(a) * 58); cx.stroke();
  cx.beginPath(); cx.arc(0, -10, 9, 0, Math.PI * 2); cx.fillStyle = '#ff5d6c'; cx.fill();
  cx.textAlign = 'center'; cx.font = '40px Cond'; cx.fillStyle = '#20263f'; cx.fillText('SCALE', 0, 62); cx.restore();
}
function sugarGraph(x, y, k, p) {
  if (k <= 0.01) return; cx.save(); cx.translate(x, y); cx.globalAlpha = clamp(k); cx.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
  cx.beginPath(); cx.roundRect(-330, -170, 660, 330, 32); cx.fillStyle = 'rgba(10,12,30,0.84)'; cx.fill(); cx.lineWidth = 4; cx.strokeStyle = 'rgba(255,255,255,0.25)'; cx.stroke();
  cx.textAlign = 'left'; cx.font = '40px Cond'; cx.fillStyle = '#ffffff'; cx.fillText('BLOOD SUGAR AFTER A MEAL', -295, -125);
  const curve = (h, col, lw) => { cx.strokeStyle = col; cx.lineWidth = lw; cx.lineCap = 'round'; cx.beginPath();
    for (let i = 0; i <= 60; i++) { const u = i / 60, X = -290 + 580 * u, Y = 110 - h * Math.exp(-Math.pow((u - 0.32) / 0.16, 2)) - 8; i ? cx.lineTo(X, Y) : cx.moveTo(X, Y); } cx.stroke(); };
  curve(190, '#ef3340', 9);
  const h2 = lerp(190, 105, smooth(0, 1, p)); curve(h2, '#22c55e', 9);
  cx.font = '36px Cond'; cx.fillStyle = '#ef3340'; cx.fillText('SITTING', 120, -60); cx.fillStyle = '#22c55e'; cx.fillText('WALKING', 120, -15);
  cx.font = '28px Cond'; cx.fillStyle = 'rgba(255,255,255,0.75)'; cx.fillText('SKETCH · BUFFEY 2022 · SPORTS MED', -295, 145); cx.restore();
}
const dayChange = (t) => { let tc = 0; const d = dayAt(t); for (let x = t; x > 0 && dayAt(x) === d; x -= 1 / FPS) tc = x; return tc; };
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  const g = cx.createLinearGradient(0, 0, 0, 560); g.addColorStop(0, 'rgba(6,8,20,0.62)'); g.addColorStop(1, 'rgba(6,8,20,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, 560);
  const { id } = C;
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (id === 3 && t > GIVE + 0.08) { const k = easeOutBack(clamp((t - GIVE - 0.08) / 0.2)); cx.save(); cx.translate(W / 2, 1080); cx.scale(k, k); cx.textAlign = 'center';
    stroked('GRIP GONE', 0, 0, 130, '#ff5d6c', INK, 16); cx.restore(); }
  if (id === 4) { const ws = ['three', 'short', 'hangs'];
    ws.forEach((w, i) => { const k = pop(t, at(4, w)); if (k > 0.01) { cx.save(); cx.translate(860, 600 + i * 125); cx.scale(k, k);
      cx.beginPath(); cx.roundRect(-140, -48, 280, 96, 30); cx.fillStyle = 'rgba(10,12,30,0.85)'; cx.fill(); cx.lineWidth = 4; cx.strokeStyle = '#22c55e'; cx.stroke();
      cx.textAlign = 'center'; stroked(`SET ${i + 1} · 0:15`, -10, 4, 50, '#ffffff', INK, 6); cx.restore(); badge(1000, 600 + i * 125, 'check', k, 32); } }); }
  if (id === 5) { const [ex, ey] = scr(C.ear); const bad = C.sh > 0.5;
    ring(ex, ey + 40, 120, t, 1, bad ? '#ff5d6c' : '#22c55e');
    cx.save(); cx.textAlign = 'center'; stroked(bad ? 'SHRUGGED' : 'SHOULDERS DOWN', ex, ey - 120, 66, bad ? '#ff5d6c' : '#7dffb0', INK, 10); cx.restore();
    badge(ex + 150, ey - 120, bad ? 'cross' : 'check', 1, 44); }
  if (id === 6) { const [hx, hy] = scr(C.head); const gx = Math.min(W - 120, hx + 230), top = hy - 160;
    const up = smooth(at(6, 'taller'), at(6, 'taller') + 0.4, t), down = smooth(at(6, 'fades'), at(6, 'hour') + 0.3, t), mm = 7 * up * (1 - down);
    cx.save(); cx.fillStyle = 'rgba(10,12,30,0.8)'; cx.beginPath(); cx.roundRect(gx - 40, top, 80, 360, 20); cx.fill();
    for (let i = 0; i <= 10; i++) { cx.fillStyle = 'rgba(255,255,255,0.6)'; cx.fillRect(gx - 40, top + 30 + i * 30, i % 5 ? 18 : 32, 3); }
    const fh = 300 * mm / 7; cx.fillStyle = '#7dffb0'; cx.fillRect(gx - 4, top + 330 - fh, 26, fh);
    cx.textAlign = 'center'; stroked(`+${mm.toFixed(0)} MM`, gx, top - 50, 70, mm > 0.5 ? '#7dffb0' : '#ffffff', INK, 10);
    if (t > at(6, 'fades')) { cx.globalAlpha = clamp((t - at(6, 'fades')) / 0.2); stroked('GONE IN ~1 HOUR', gx - 60, top + 420, 52, '#ffd23f', INK, 8); }
    cx.globalAlpha = clamp((t - at(6, 'myth')) / 0.15); stroked('MYTH', 220, 620, 120, '#ff5d6c', INK, 14); cx.restore();
    cx.save(); cx.globalAlpha = clamp((t - at(6, 'any')) / 0.2); stroked('RODACKI 2007 · REV BRAS FISIOTER', W / 2, 1385, 34, '#7dd3fc', INK, 6); cx.restore(); }
  if (id === 7 && C.on > 0.05) { const [fx, fy] = scr(C.fore); ring(fx, fy, 110, t, easeOutBack(clamp((t - at(7, 'forearms')) / 0.3)), '#ff5d6c');
    cx.save(); cx.globalAlpha = C.on; cx.strokeStyle = '#fff'; cx.lineWidth = 5; cx.beginPath(); cx.moveTo(fx - 60, fy + 90); cx.lineTo(300, 1080); cx.stroke(); cx.textAlign = 'center';
    stroked('FOREARM FLEXORS', 300, 1120, 70, '#ff8a8a', INK, 10); stroked('YOUR GRIP MUSCLES', 300, 1180, 48, '#ffffff', INK, 8); cx.restore(); }
  if (id === 8) {                                      // grip meter: 140,000 people, then -5 KG
    const k = easeOutBack(clamp((t - LN[8].start) / 0.25));
    cx.save(); cx.translate(W / 2, 640); cx.scale(k, k); cx.textAlign = 'center';
    cx.beginPath(); cx.roundRect(-330, -70, 660, 140, 34); cx.fillStyle = 'rgba(10,12,30,0.82)'; cx.fill();
    stroked('139,691 PEOPLE · 17 COUNTRIES', 0, 2, 56, '#ffffff', INK, 7); cx.restore();
    const g = 1 - 0.35 * smooth(at(8, 'five'), at(8, 'grip') + 0.2, t);                 // the bar drops by a third
    const gx = 860, gy = 1080, gh = 380, kg = easeOutBack(clamp((t - at(8, 'every')) / 0.25));
    if (kg > 0.01) { cx.save(); cx.translate(gx, gy); cx.scale(kg, kg);
      cx.fillStyle = 'rgba(10,12,30,0.82)'; cx.beginPath(); cx.roundRect(-70, -gh / 2 - 70, 140, gh + 140, 30); cx.fill();
      cx.fillStyle = 'rgba(255,255,255,0.15)'; cx.fillRect(-30, -gh / 2, 60, gh);
      cx.fillStyle = g < 0.9 ? '#ff5d6c' : '#7dffb0'; cx.fillRect(-30, gh / 2 - gh * g, 60, gh * g);
      cx.textAlign = 'center'; stroked('GRIP', 0, -gh / 2 - 35, 46, '#ffffff', INK, 6);
      if (t > at(8, 'five')) stroked('-5 KG', 0, gh / 2 + 40, 56, '#ff5d6c', INK, 8); cx.restore(); } }
  if (id === 81) { const k = easeOutBack(clamp((t - SHOT0[81]) / 0.25));
    cx.save(); cx.translate(W / 2, 860); cx.scale(k, k);
    cx.beginPath(); cx.roundRect(-430, -190, 860, 380, 40); cx.fillStyle = 'rgba(10,12,30,0.88)'; cx.fill(); cx.lineWidth = 4; cx.strokeStyle = 'rgba(255,90,108,0.6)'; cx.stroke();
    stroked('EVERY 5 KG WEAKER GRIP', 0, -115, 64, '#ffffff', INK, 8);
    const s16 = easeOutBack(clamp((t - at(8, 'sixteen')) / 0.25)); cx.save(); cx.scale(0.6 + 0.4 * s16, 0.6 + 0.4 * s16); cx.globalAlpha = clamp((t - at(8, 'sixteen') + 0.05) / 0.1); stroked('+16% RISK OF DEATH', 0, -10, 112, '#ff5d6c', INK, 14); cx.restore();
    stroked('A LINK, NOT PROOF', 0, 80, 50, '#ffd23f', INK, 7);
    cx.font = '32px Cond'; cx.fillStyle = '#7dd3fc'; cx.textAlign = 'center'; cx.fillText('LEONG ET AL. 2015 · THE LANCET · PMID 25982160', 0, 145); cx.restore(); }
  if (id === 9) { const rv = C.reveal;
    const [ax, ay] = scr(V(-0.42, 1.0, 0)), [bx2, by2] = scr(V(0.42, 1.0, 0));
    stroked('DAY 1', ax, 1000, 110, '#ffffff', INK, 14);
    const stopped = t >= C.f15; cx.save(); cx.textAlign = 'center'; stroked(mmss(C.tA), ax, 1105, 96, stopped ? '#ff5d6c' : '#ffd23f', INK, 12); cx.restore();
    if (stopped) badge(ax + 130, 1100, 'cross', pop(t, C.f15), 40);
    if (t < rv) { cx.save(); cx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 9); stroked('?', bx2, 720, 460, 'rgba(255,255,255,0.9)', INK, 18); cx.restore(); }
    else { const k = easeOutBack(clamp((t - rv + 0.05) / 0.25)); cx.save(); cx.translate(bx2, 1000); cx.scale(k, k); stroked('DAY 30', 0, 0, 110, '#7dffb0', INK, 14); cx.restore();
      const done = t >= C.m60; cx.save(); cx.textAlign = 'center'; const sc = done ? 1 + 0.15 * (1 - clamp((t - C.m60) / 0.3)) : 1; cx.translate(bx2, 1105); cx.scale(sc, sc);
      stroked(mmss(C.tB), 0, 0, 96, done ? '#7dffb0' : '#ffffff', INK, 12); cx.restore(); if (done) badge(bx2 + 140, 1100, 'check', pop(t, C.m60), 40);
      if (!done && t > rv + 0.1) { cx.save(); cx.globalAlpha = 0.85; stroked('▶▶', bx2, 1185, 50, '#ffffff', INK, 6); cx.restore(); }
      stroked('ILLUSTRATION · RESULTS VARY', W / 2, 1185 + 0 * by2 + 0 * ay, 40, 'rgba(255,255,255,0.92)', INK, 8); }
    const f = 1 - clamp((t - rv) / 0.12); if (t >= rv && f > 0) { cx.fillStyle = `rgba(255,255,255,${0.6 * f})`; cx.fillRect(0, 0, W, H); }
    const f2 = 1 - clamp((t - C.m60) / 0.12); if (t >= C.m60 && f2 > 0) { cx.fillStyle = `rgba(125,255,176,${0.35 * f2})`; cx.fillRect(0, 0, W, H); } }
  if (id === 10) { const k = easeOutBack(clamp((t - at(10, 'follow') + 0.05) / 0.3));
    if (k > 0.01) { cx.save(); cx.translate(W / 2, 1060); cx.scale(k, k);
      cx.beginPath(); cx.roundRect(-380, -95, 760, 190, 36); cx.fillStyle = 'rgba(10,12,30,0.85)'; cx.fill(); cx.lineWidth = 5; cx.strokeStyle = '#1fd1b9'; cx.stroke();
      stroked('NEXT · 30 DAYS OF', 0, -35, 56, '#ffffff', INK, 6); stroked('SQUATS', 0, 42, 92, '#7dffb0', INK, 10); cx.restore(); } }
  // ----- HUD: the day counter and a 30-day progress bar (always on: viewers see how far is left) -----
  { const d = C.day, pk = easeOutBack(clamp((t - (dayChange(t))) / 0.2));
    const X = 60, Y = 175;
    cx.save(); cx.textBaseline = 'middle';
    cx.beginPath(); cx.roundRect(X - 20, Y - 80, 400, 225, 30); cx.fillStyle = 'rgba(8,10,24,0.55)'; cx.fill();
    cx.textAlign = 'left'; stroked('DAY', X, Y - 8, 74, '#ffffff', INK, 10);
    cx.save(); cx.translate(X + 205, Y - 12); const sc = 0.85 + 0.15 * pk; cx.scale(sc, sc); cx.textAlign = 'center'; stroked(String(d), 0, 0, 150, d >= 30 ? '#7dffb0' : '#ffd23f', INK, 16); cx.restore();
    cx.textAlign = 'left'; stroked('/30', X + 285, Y + 8, 56, 'rgba(255,255,255,0.85)', INK, 8);
    const bw = 360, bx = X, by = Y + 70, prog = (d - 1) / 29;
    cx.beginPath(); cx.roundRect(bx, by, bw, 18, 9); cx.fillStyle = 'rgba(8,10,24,0.8)'; cx.fill();
    cx.beginPath(); cx.roundRect(bx, by, Math.max(18, bw * prog), 18, 9); cx.fillStyle = d >= 30 ? '#22c55e' : '#ffd23f'; cx.fill();
    cx.lineWidth = 3; cx.strokeStyle = 'rgba(255,255,255,0.6)'; cx.beginPath(); cx.roundRect(bx, by, bw, 18, 9); cx.stroke();
    if (t >= CATCH && id !== 9) { cx.font = '40px Cond'; cx.fillStyle = 'rgba(255,255,255,0.9)'; cx.fillText('HANG', X, by + 50); stroked(mmss(C.timer), X + 175, by + 52, 58, id === 3 && t >= GIVE ? '#ff5d6c' : '#ffffff', INK, 8); }
    cx.restore(); }
  // ----- word-by-word captions -----
  { const g = CAP.find((c) => t >= c[0].start - 0.05 && t < (CAP[CAP.indexOf(c) + 1] ? CAP[CAP.indexOf(c) + 1][0].start - 0.05 : c[c.length - 1].end + 0.3));
    if (g && !(id === 9 && t < at(9, 'minute') + 0.5) && id !== 81 && !(id === 10 && t >= at(10, 'follow') - 0.1)) {
      const y = 1240, size = 100; cx.font = `${size}px Cond`;
      const txt = g.map((w) => w.d.toUpperCase()); const sp = 26; const ws = txt.map((x) => cx.measureText(x).width);
      let total = ws.reduce((a, b) => a + b, 0) + sp * (txt.length - 1); const sc = Math.min(1, (W - 100) / total);
      const gk = easeOutBack(clamp((t - g[0].start + 0.05) / 0.15));
      cx.save(); cx.translate(W / 2, y); cx.scale(sc * (0.9 + 0.1 * gk), sc * (0.9 + 0.1 * gk)); cx.textAlign = 'left'; cx.textBaseline = 'middle';
      let x = -total / 2;
      g.forEach((w, i) => { const on = t >= w.start - 0.03; const now = on && (i === g.length - 1 || t < g[i + 1].start - 0.03);
        cx.save(); cx.translate(x + ws[i] / 2, 0); if (now) cx.scale(1.1, 1.1);
        cx.textAlign = 'center'; stroked(txt[i], 0, 0, size, now ? '#ffd23f' : on ? '#ffffff' : 'rgba(255,255,255,0.55)', INK, 16); cx.restore(); x += ws[i] + sp; });
      cx.restore(); } }
  // ----- smear cut: 4 frames of horizontal motion blur at each new shot -----
  if (C.cut < 4 / FPS && t > 0.05) { const f = 1 - C.cut / (4 / FPS); cx.save(); cx.globalAlpha = 0.22 * f;
    for (let k = 1; k <= 5; k++) cx.drawImage(comp, (k % 2 ? 1 : -1) * k * 34 * f, 0); cx.restore(); }
  cx.textAlign = 'center'; cx.textBaseline = 'middle'; stroked('30DAYS CLUB', W - 190, 118, 44, '#ffffff', 'rgba(8,10,24,0.9)', 8);
  cx.restore && 0;
}

window.ready = true;
window.renderFrame = (n, type = 'image/png') => { update(n); overlay(n / FPS); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
