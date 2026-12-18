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
import { loadAthlete, pushup, stand, walk } from './athlete.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
const AL = await (await fetch('../02-walking/audio/align.json')).json();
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

const A = await loadAthlete('../human/', 'athlete_belly.glb'); scene.add(A.root);
const B = await loadAthlete('../human/', 'athlete_belly.glb'); scene.add(B.root); B.root.visible = false;      // the second athlete, for Day 1 vs Day 30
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



// ---------- v3: one day clock drives everything (the belly, the counter, the progress bar) ----------
const WJ = await (await fetch('../02-walking/audio/words.json')).json();
const W2 = at(2, 'watch');
const dayAt = (t) => {
  if (t < W2 - 0.05) return Math.round(lerp(1, 10, smooth(0.35, W2 - 0.1, t)));          // hook: the belly shrinks, the scale doesn't
  if (t < W2 + 0.35) return Math.max(1, Math.round(lerp(10, 1, smooth(W2 - 0.05, W2 + 0.3, t))));   // rewind to Day 1
  if (t < LN[4].start - 0.12) return 1; if (t < LN[5].start - 0.12) return 3; if (t < LN[6].start - 0.12) return 7;
  if (t < LN[8].start) return 10;
  if (t < LN[9].start - 0.12) return Math.round(lerp(10, 21, smooth(LN[8].start, LN[8].end, t)));
  if (t < LN[10].start - 0.12) return Math.round(lerp(21, 27, smooth(LN[9].start, LN[9].end, t)));
  return 30;
};
const DMAX = 0.8;                                   // Day 30 toned down 20 % (science-first brand)
const DD = (day) => DMAX * (day - 1) / 29;
// word-by-word captions: Whisper's words, numbers shown as digits, 1-3 words a card
const CAP = []; {
  const ws = WJ.words.map((w) => ({ ...w, d: w.text.replace(/[.,?!:]+$/, ''), end_p: /[.,?!:]$/.test(w.text) }));
  const NUM = { three: '3', seven: '7', ten: '10', thirty: '30' };
  const out = [];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (w.d.toLowerCase() === 'ten' && ws[i + 1] && ws[i + 1].d.toLowerCase() === 'thousand') { out.push({ d: '10,000', start: w.start, end: ws[i + 1].end, end_p: ws[i + 1].end_p }); i++; continue; }
    const prev = out[out.length - 1];
    const d = NUM[w.d.toLowerCase()] && prev && /^(day|for)$/i.test(prev.d) ? NUM[w.d.toLowerCase()] : w.d;
    out.push({ ...w, d });
  }
  let cur = [];
  for (const w of out) { cur.push(w); if (w.end_p || cur.length === 3) { CAP.push(cur); cur = []; } }
  if (cur.length) CAP.push(cur);
}
const PUNCH = [at(1, 'scale'), at(2, 'watch'), at(4, 'sing'), at(5, 'spike'), at(6, 'barely'), at(7, 'inside'), at(8, 'deep'), at(9, 'spot'), at(10, 'thirty'), at(10, 'waist')];
const punch = (t) => { let k = 1; for (const p of PUNCH) { const d = t - p; if (d > 0 && d < 0.9) k = Math.min(k, 1 - 0.06 * Math.sin(Math.min(1, d / 0.12) * Math.PI / 2) * Math.exp(-d * 3)); } return k; };

let C = {};
const BLINKS = []; { let x = 1.3, r = 7; while (x < 60) { BLINKS.push(x); r = (r * 16807) % 2147483647; x += 2.8 + (r % 1000) / 555; } }
const blinkAt = (t) => { let b = 0; for (const x of BLINKS) { const d = (t - x) / 0.16; if (d > 0 && d < 1) b = Math.max(b, Math.sin(Math.PI * d)); } return b; };
const SPEED = 1.25, STRIDE2 = 1.3;                // m/s, metres per walk cycle (step 0.65 m, about 115 steps a minute)
function walking(Ax, t0, t, back = 1.6, phase0 = 0) {
  const dist = SPEED * (t - t0) - back; walk(Ax, { phase: phase0 + (dist + back) / STRIDE2, dist, cyc: STRIDE2 }); return dist;
}
const hh = (t) => V(0.003 * Math.sin(t * 0.9), 0.002 * Math.sin(t * 1.1 + 2), 0.002 * Math.sin(t * 0.7 + 4));   // a slow float, never a shake
let TNOW = 0;
function aimCam(target) { camera.position.add(hh(TNOW)); camera.lookAt(target.add(hh(TNOW + 9).multiplyScalar(0.8))); camera.fov *= punch(TNOW); camera.updateProjectionMatrix(); }
cam = function (p0, p1, a0, a1, k, f0 = 34, f1 = f0) {
  camera.position.lerpVectors(V(...p0), V(...p1), k); camera.fov = lerp(f0, f1, k); aimCam(V(...a0).lerp(V(...a1), k));
};
function follow(dist, rel, relA, fov = 36) { camera.position.set(rel[0], rel[1], dist + rel[2]); camera.fov = fov; aimCam(V(relA[0], relA[1], dist + relA[2])); }
const belly = (Ax, yaw = 0, fwd = 0.16) => Ax.world('upperleg01.L').add(Ax.world('upperleg01.R')).multiplyScalar(0.5).add(V(0, 0.08, fwd).applyAxisAngle(V(0, 1, 0), yaw));
const shotAt = (t) => { const L = lineAt(t); if (L.id === 10 || (L.id === 11 && t < at(11, 'comment') - 0.1)) return 10; return L.id; };
const SHOT0 = {}; for (let f = 0; f < FRAMES; f++) { const sh = shotAt(f / FPS); if (!(sh in SHOT0)) SHOT0[sh] = f / FPS; }

export function update(frame) {
  const t = frame / FPS; TNOW = t;
  const id = shotAt(t), t0 = SHOT0[id], L = LN[id];
  const day = dayAt(t); let D = DD(day);
  C = { id, t, day, cut: t - t0 }; B.root.visible = false; A.root.visible = true; A.root.position.set(0, 0, 0);
  look({ xk: 0, sweat: 0.3, tan: 0.18, def: 0, fk: 0, tk: 0, tw: 0, xray: 0, fatC: [0, 1.33, 0.08], fatS: [0.21, 0.27, 0.12] }); A.setDay(D); grade.uniforms.dark.value = 0;
  if (id === 1) {                                      // frame 0: a slam push-in on the Day 1 belly, in profile, walking
    const dist = walking(A, 0, t, 0.4);
    const k = 1 - Math.pow(1 - clamp(t / 0.55), 3);
    follow(dist, [lerp(3.6, 2.0, k), lerp(1.35, 1.22, k), lerp(0.6, 0.25, k)], [0, lerp(1.2, 1.14, k), 0.12], 36);
  } else if (id === 2) {                               // front three-quarter walking at us
    const dist = walking(A, t0, t, 1.0, 0.3);
    follow(dist, [0.9, 1.3, 2.9], [0, 1.15, 0], lerp(38, 34, smooth(t0, L.end, t)));
  } else if (id === 3) {                               // feet: low tracking, the step counter races
    const dist = walking(A, t0, t, 0.8, 0.55);
    follow(dist, [0.85, 0.32, 1.15], [0, 0.3, 0.2], 40);
    C.steps = Math.round(10000 * smooth(t0 + 0.1, L.end - 0.1, t) / 10) * 10;
  } else if (id === 4) {                               // Day 3: side tracking, talk not sing
    const dist = walking(A, t0, t, 1.2, 0.3);
    follow(dist, [3.0, 1.35, 0.3], [0, 1.2, 0.1], 36);
    C.head = A.world('head').add(V(0, 0.1, 0));
  } else if (id === 5) {                               // Day 7: walking at us, after meals
    const dist = walking(A, t0, t, 1.2, 0.6);
    follow(dist, [-1.2, 1.35, 3.0], [0, 1.12, 0], 36);
  } else if (id === 6) {                               // Day 10: the scale barely moved (front, standing)
    const dist = walking(A, t0, t, 1.2, 0.15);
    follow(dist, [0.35, 1.38, 3.1], [0, 1.18, 0], 36);
  } else if (id === 7 || id === 8) {                   // look inside: the X-ray; the deep fat shrinks as the days run
    const dist = walking(A, SHOT0[7], t, 1.4, 0.4);
    const bc = belly(A, 0, 0.12);
    const on = id === 7 ? smooth(at(7, 'inside') - 0.05, at(7, 'inside') + 0.15, t) : 1;
    const g = 1 - 0.55 * smooth(LN[8].start, LN[8].end, t);          // the fat layer shrinks Day 10 -> 21
    look({ xray: on, fk: on, fatC: [0, 1.1, 0.1], fatS: [0.22 * g + 0.02, 0.17 * g + 0.02, 0.4] });
    const k = smooth(SHOT0[7], LN[8].end, t);
    follow(dist, [lerp(2.7, 2.3, k), 1.3, 0.25], [0, 1.2, 0.15], 36);
    C.belly = bc; C.on = on;
  } else if (id === 9) {                               // crunches: front, fat layer on the chest and belly
    const dist = walking(A, t0, t, 1.3, 0.7); look({ fatC: [0, 1.24, 0.08], fatS: [0.2, 0.28, 0.3], fk: 0.8 * smooth(t0, t0 + 0.3, t) });
    follow(dist, [0.4, 1.45, 3.4], [0, 1.25, 0], 34);
    C.chest = A.world('spine03').add(V(0.0, -0.02, 0.18));
  } else if (id === 10) {                              // the reveal: Day 1 and Day 30 walking side by side, in profile
    const rv = at(10, 'thirty'); C.reveal = rv;
    B.root.visible = t >= rv - 0.02;
    A.setDay(0); const dist = walking(A, t0, t, 0.6, 0.1); A.root.position.z += 0.43;
    B.setDay(DMAX); B.set({ def: 0.25, tan: 0.22, sweat: 0.3, xk: 0, fk: 0, tk: 0, tw: 0, xray: 0 }); B.root.position.set(0, 0, -0.43); walking(B, t0, t, 0.6, 0.35);
    A.root.updateMatrixWorld(true); B.root.updateMatrixWorld(true);
    follow(dist, [lerp(5.3, 5.0, smooth(t0, t0 + 4, t)), 1.2, 0], [0, 1.02, 0], 36);
    C.bellyB = belly(B, 0, 0.12); C.bellyA = belly(A, 0, 0.12);
    D = 0;
  } else {                                             // CTA: Day 30 walking at us
    const dist = walking(A, t0, t, 2.4, 0.2);
    follow(dist, [0.6, 1.4, 3.6], [0, 1.15, 0], 36);
  }
  look({ def: Math.max(0, D - 0.6) * 0.8, tan: 0.16 + 0.1 * D });
  A.face({ blink: blinkAt(t), squint: 0.06, brow: 0 });
  if (B.root.visible) B.face({ blink: blinkAt(t + 1.7) });
  const sp = A.world('spine03'); sp.x = A.root.position.x; sp.y = 1.15; sp.z = Math.round(sp.z * 20) / 20; key.target.position.copy(sp); key.position.copy(sp).add(V(1.5, 4, 3));
  grade.uniforms.dark.value = id === 7 || id === 8 ? 0.55 * (C.on || 0) : 0;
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
  if (id === 1 || (id === 2 && t < W2 + 0.4)) { scaleIcon(830, 760, pop(t, at(1, 'scale') - 0.05) * 1.3 * (1 - clamp((t - W2 - 0.2) / 0.15)), t, 0);
    if (t > at(1, 'scale') + 0.1 && t < W2) { cx.save(); cx.globalAlpha = clamp((t - at(1, 'scale') - 0.1) / 0.2); cx.textAlign = 'center'; stroked('STUCK', 830, 900, 60, '#ff5d6c', INK, 8); cx.restore(); } }
  if (id === 2 && t > W2 - 0.05 && t < W2 + 0.45) { cx.save(); cx.globalAlpha = 1 - clamp((t - W2 - 0.3) / 0.15); cx.textAlign = 'center';
    stroked('◀◀ BACK TO DAY 1', W / 2, 1020, 90, '#ffffff', INK, 12); cx.fillStyle = 'rgba(255,255,255,0.12)'; cx.fillRect(0, 0, W, H); cx.restore(); }
  if (id === 3) { const k = easeOutBack(clamp((t - SHOT0[3]) / 0.25)); cx.save(); cx.translate(W / 2, 820); cx.scale(k, k);
    stroked(C.steps.toLocaleString('en-US'), 0, 0, 230, '#ffffff', INK, 20); stroked('STEPS', 0, 140, 90, '#ffd23f', INK, 12); cx.restore(); }
  if (id === 4) { const [hx, hy] = scr(C.head);
    const k1 = easeOutBack(clamp((t - at(4, 'talk')) / 0.22)), k2 = easeOutBack(clamp((t - at(4, 'sing')) / 0.22));
    const bx = Math.min(W - 280, Math.max(280, hx + 280)), by = Math.max(560, hy - 40);
    if (k1 > 0.01) { cx.save(); cx.translate(bx, by); cx.scale(k1, k1); bubble('TALK', '#16a34a'); cx.restore(); }
    if (k2 > 0.01) { cx.save(); cx.translate(bx, by + 160); cx.scale(k2, k2); bubble('SING', '#ef3340'); cx.restore(); }
    badge(bx + 175, by - 5, 'check', pop(t, at(4, 'talk') + 0.1), 46); badge(bx + 175, by + 155, 'cross', pop(t, at(4, 'sing') + 0.1), 46); }
  if (id === 5) { chip(780, 560, 'AFTER MEALS', easeOutBack(clamp((t - at(5, 'walk')) / 0.25)));
    cx.save(); cx.translate(780, 830); cx.scale(0.62, 0.62); sugarGraph(0, 0, clamp((t - at(5, 'it') + 0.1) / 0.3), clamp((t - at(5, 'blunt')) / 0.8)); cx.restore(); }
  if (id === 6) scaleIcon(W / 2 + 230, 820, pop(t, at(6, 'scale') - 0.05) * 1.6, t, at(6, 'barely') + 0.15);
  if (id === 7 || id === 8) { const [bx, by] = scr(C.belly);
    const k = id === 8 ? 1 : easeOutBack(clamp((t - at(7, 'inside')) / 0.3));
    ring(bx, by, lerp(190, 120, smooth(LN[8].start, LN[8].end, t)), t, k, '#ffd23f');
    if (id === 8) { const la = clamp((t - at(8, 'deep')) / 0.2); if (la > 0) { cx.save(); cx.globalAlpha = la; cx.strokeStyle = '#fff'; cx.lineWidth = 5;
        cx.beginPath(); cx.moveTo(bx + 120, by - 60); cx.lineTo(620, 690); cx.stroke(); cx.textAlign = 'left';
        stroked('VISCERAL FAT', 600, 640, 84, '#ffd23f', INK, 10); stroked('THE DEEP FAT', 600, 720, 50, '#ffffff', INK, 8); stroked('AROUND YOUR ORGANS', 600, 770, 50, '#ffffff', INK, 8); cx.restore(); }
      cx.save(); cx.globalAlpha = clamp((t - at(8, 'deep')) / 0.2); stroked('VISSERS 2013 · PLOS ONE · 15 STUDIES', W / 2, 1360, 36, '#7dd3fc', INK, 6);
      cx.globalAlpha = clamp((t - at(8, 'even')) / 0.2); stroked('VERHEGGEN 2016 · OBESITY REVIEWS · 117 STUDIES', W / 2, 1402, 36, '#7dd3fc', INK, 6); cx.restore(); }
    if (id === 7) { const f = 1 - clamp((t - at(7, 'inside')) / 0.12); if (t >= at(7, 'inside') && f > 0) { cx.fillStyle = `rgba(120,190,255,${0.5 * f})`; cx.fillRect(0, 0, W, H); } } }
  if (id === 9) { const [px, py] = scr(C.chest); const ty = 1060;
    stroked('CRUNCHES', px, ty - 130, 84, '#ffffff', INK, 12); stroked('SPOT FAT LOSS', px, ty, 84, '#ffffff', INK, 12);
    cx.save(); cx.strokeStyle = '#ef3340'; cx.lineWidth = 12;
    cx.globalAlpha = clamp((t - at(9, 'endless')) / 0.15); cx.beginPath(); cx.moveTo(px - 220, ty - 130); cx.lineTo(px + 220, ty - 142); cx.stroke();
    cx.globalAlpha = clamp((t - at(9, 'spot')) / 0.15); cx.beginPath(); cx.moveTo(px - 290, ty); cx.lineTo(px + 290, ty - 14); cx.stroke(); cx.restore();
    badge(px + 280, ty - 140, 'cross', pop(t, at(9, 'endless')), 58); badge(px + 330, ty - 10, 'cross', pop(t, at(9, 'spot')), 58); }
  if (id === 10) { const rv = C.reveal;
    stroked('DAY 1', W * 0.3, 1040, 120, '#ffffff', INK, 14);
    if (t < rv) { cx.save(); cx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 9); stroked('?', W * 0.72, 760, 460, 'rgba(255,255,255,0.9)', INK, 18); cx.restore(); }
    const k = easeOutBack(clamp((t - rv + 0.05) / 0.25)); cx.save(); cx.translate(W * 0.72, 1040); cx.scale(k, k); stroked('DAY 30', 0, 0, 120, '#7dffb0', INK, 14); cx.restore();
    if (t >= rv) stroked('ILLUSTRATION · RESULTS VARY', W / 2, 1120, 40, 'rgba(255,255,255,0.92)', INK, 8);
    scaleIcon(W / 2, 640, pop(t, at(10, 'scale') - 0.05) * 0.9, t, 0);
    if (t >= at(10, 'scale') + 0.2) { cx.save(); cx.globalAlpha = clamp((t - at(10, 'scale') - 0.2) / 0.2); cx.textAlign = 'center'; stroked('SAME SCALE', W / 2, 760, 56, '#ffffff', INK, 8); cx.restore(); }
    if (C.bellyB) { const [bx, by] = scr(C.bellyB); ring(bx, by, 120, t, easeOutBack(clamp((t - at(10, 'waist')) / 0.3)), '#7dffb0');
      if (t >= at(10, 'waist')) { cx.save(); cx.globalAlpha = clamp((t - at(10, 'waist')) / 0.2); cx.textAlign = 'center'; stroked('SMALLER WAIST', bx, by - 170, 60, '#7dffb0', INK, 8); cx.restore(); } }
    const f = 1 - clamp((t - rv) / 0.12); if (t >= rv && f > 0) { cx.fillStyle = `rgba(255,255,255,${0.6 * f})`; cx.fillRect(0, 0, W, H); } }
  if (id === 11) { const k = easeOutBack(clamp((t - at(11, 'follow') + 0.05) / 0.3));
    if (k > 0.01) { cx.save(); cx.translate(W / 2, 1090); cx.scale(k, k);
      cx.beginPath(); cx.roundRect(-380, -95, 760, 190, 36); cx.fillStyle = 'rgba(10,12,30,0.85)'; cx.fill(); cx.lineWidth = 5; cx.strokeStyle = '#1fd1b9'; cx.stroke();
      stroked('NEXT · 30 DAYS OF', 0, -35, 56, '#ffffff', INK, 6); stroked('DEAD HANGS', 0, 42, 92, '#7dffb0', INK, 10); cx.restore(); } }
  // ----- HUD: the day counter and a 30-day progress bar (always on: viewers see how far is left) -----
  { const d = C.day, pk = easeOutBack(clamp((t - (dayChange(t))) / 0.2));
    const X = 60, Y = 175;
    cx.save(); cx.textBaseline = 'middle';
    cx.beginPath(); cx.roundRect(X - 20, Y - 80, 400, 205, 30); cx.fillStyle = 'rgba(8,10,24,0.55)'; cx.fill();
    cx.textAlign = 'left'; stroked('DAY', X, Y - 8, 74, '#ffffff', INK, 10);
    cx.save(); cx.translate(X + 205, Y - 12); const sc = 0.85 + 0.15 * pk; cx.scale(sc, sc); cx.textAlign = 'center'; stroked(String(d), 0, 0, 150, d >= 30 ? '#7dffb0' : '#ffd23f', INK, 16); cx.restore();
    cx.textAlign = 'left'; stroked('/30', X + 285, Y + 8, 56, 'rgba(255,255,255,0.85)', INK, 8);
    const bw = 360, bx = X, by = Y + 70, prog = (d - 1) / 29;
    cx.beginPath(); cx.roundRect(bx, by, bw, 18, 9); cx.fillStyle = 'rgba(8,10,24,0.8)'; cx.fill();
    cx.beginPath(); cx.roundRect(bx, by, Math.max(18, bw * prog), 18, 9); cx.fillStyle = d >= 30 ? '#22c55e' : '#ffd23f'; cx.fill();
    cx.lineWidth = 3; cx.strokeStyle = 'rgba(255,255,255,0.6)'; cx.beginPath(); cx.roundRect(bx, by, bw, 18, 9); cx.stroke();
    if (t >= LN[3].start) { cx.font = '34px Cond'; cx.fillStyle = 'rgba(255,255,255,0.9)'; cx.fillText('10,000 STEPS A DAY', X, by + 45); }
    cx.restore(); }
  // ----- word-by-word captions -----
  { const g = CAP.find((c) => t >= c[0].start - 0.05 && t < (CAP[CAP.indexOf(c) + 1] ? CAP[CAP.indexOf(c) + 1][0].start - 0.05 : c[c.length - 1].end + 0.3));
    if (g && !(id === 10 && t < at(10, 'thirty') + 0.7)) {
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
