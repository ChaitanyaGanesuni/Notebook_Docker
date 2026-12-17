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



// ---------- top text ----------
const TEXT = [
  [0, 'YOUR BELLY CAN SHRINK', 'BEFORE THE SCALE MOVES'],
  [LN[2].start, '', 'WHY?'], [at(2, 'watch') - 0.05, 'WATCH 10,000 STEPS A DAY', 'FOR 30 DAYS'],
  [LN[3].start, 'DAY 1', 'TALK, NOT SING'],
  [LN[4].start, 'DAY 7', 'WALK AFTER MEALS'], [at(4, 'it') - 0.05, 'IT CAN BLUNT', 'THE SUGAR SPIKE'],
  [LN[5].start, 'DAY 14', 'DOING CRUNCHES?'], [at(5, 'nobody') - 0.05, 'NOBODY BURNS FAT', 'FROM ONE SPOT'],
  [LN[6].start, 'DAY 21', "HERE'S WHY"], [at(6, 'brisk') - 0.05, 'BRISK WALKING CAN SHRINK', 'DEEP BELLY FAT'], [at(6, 'even') - 0.05, 'EVEN IF YOUR WEIGHT', 'BARELY CHANGES'],
  [LN[7].start, '', 'READY?'], [at(7, 'day') - 0.05, 'DAY 1', 'VS DAY 30'],
  [LN[8].start, 'RESULTS VARY. IT STARTS', 'WITH ONE WALK'], [at(8, 'follow') - 0.05, 'FOLLOW & SEE WHAT', '30 DAYS CAN DO'],
];

let C = {};
const BLINKS = []; { let x = 1.3, r = 7; while (x < 60) { BLINKS.push(x); r = (r * 16807) % 2147483647; x += 2.8 + (r % 1000) / 555; } }
const blinkAt = (t) => { let b = 0; for (const x of BLINKS) { const d = (t - x) / 0.16; if (d > 0 && d < 1) b = Math.max(b, Math.sin(Math.PI * d)); } return b; };
const SPEED = 1.25, STRIDE2 = 1.44;                  // m/s, metres per walk cycle
function walking(Ax, t0, t, back = 1.6, phase0 = 0) {
  const dist = SPEED * (t - t0) - back; walk(Ax, { phase: phase0 + (dist + back) / STRIDE2, dist }); return dist;
}
// handheld: a slow, small drift (a person holding the camera), never a shake
const hh = (t) => V(0.006 * Math.sin(t * 1.3) + 0.004 * Math.sin(t * 2.9 + 1), 0.005 * Math.sin(t * 1.7 + 2) + 0.003 * Math.sin(t * 3.7), 0.004 * Math.sin(t * 1.1 + 4));
let TNOW = 0;
function aimCam(target) { camera.position.add(hh(TNOW)); camera.lookAt(target.add(hh(TNOW + 9).multiplyScalar(0.8))); camera.updateProjectionMatrix(); }
cam = function (p0, p1, a0, a1, k, f0 = 34, f1 = f0) {
  camera.position.lerpVectors(V(...p0), V(...p1), k); camera.fov = lerp(f0, f1, k); aimCam(V(...a0).lerp(V(...a1), k));
};
const OPEN = { p: [0.55, 1.35, 4.3], a: [0, 1.12, 0] };   // frame 0 framing, relative to the walker (the last frame returns to it)
function follow(dist, rel, relA, fov = 36) { camera.position.set(rel[0], rel[1], dist + rel[2]); camera.fov = fov; aimCam(V(relA[0], relA[1], dist + relA[2])); }
const belly = (Ax, yaw = 0, fwd = 0.16) => Ax.world('upperleg01.L').add(Ax.world('upperleg01.R')).multiplyScalar(0.5).add(V(0, 0.08, fwd).applyAxisAngle(V(0, 1, 0), yaw));

export function update(frame) {
  const t = frame / FPS; TNOW = t;
  const L = lineAt(t), id = L.id, u = clamp((t - L.start) / (L.end - L.start + 0.2));
  const pk = smooth(0, 1, u);
  C = { id, t, u }; B.root.visible = false; A.root.visible = true; A.root.position.set(0, 0, 0);
  look({ xk: 0, sweat: 0.25, tan: 0.18, def: 0, fk: 0, tk: 0, tw: 0, fatC: [0, 1.33, 0.08], fatS: [0.21, 0.27, 0.12] }); A.setDay(0); grade.uniforms.dark.value = 0;
  let D = 0;
  if (id === 1) {                                      // hook: Day 1 walking at us, the belly in a ring, a scale pops in
    const dist = walking(A, 0, t, 1.6);
    const k = smooth(0, L.end + 0.1, t);
    follow(dist, [lerp(OPEN.p[0], 0.45, k), lerp(OPEN.p[1], 1.25, k), lerp(OPEN.p[2], 3.4, k)], [0, lerp(OPEN.a[1], 1.05, k), 0]);
    C.belly = belly(A);
  } else if (id === 2) {                               // why? low three-quarter, the step counter runs
    const dist = walking(A, L.start, t, 1.2, 0.35);
    follow(dist, [1.7, 0.85, 3.3], [0, 1.15, 0], 38);
    C.day = 1; C.steps = Math.round(10000 * smooth(at(2, 'watch'), L.end - 0.1, t) / 10) * 10; C.week = true; C.dose = `${C.steps.toLocaleString('en-US')} STEPS`;
  } else if (id === 3) {                               // Day 1: side tracking, talk not sing
    D = 0.02; A.setDay(D); const dist = walking(A, L.start, t, 1.5, 0.3);
    follow(dist, [3.9, 1.3, 0.4], [0, 1.12, 0.1], 38);
    C.head = A.world('head').add(V(0, 0.1, 0)); C.day = 1; C.week = true; C.dose = null;
  } else if (id === 4) {                               // Day 7: walking, three-quarter
    D = lerp(0.12, 0.22, u); A.setDay(D); const dist = walking(A, L.start, t, 1.4, 0.6);
    follow(dist, [2.3, 1.35, 4.0], [0, 1.1, 0], 38);
    C.day = 7; C.dose = 'AFTER MEALS'; C.week = true;
  } else if (id === 5) {                               // Day 14: the myth, crunches and spot reduction
    D = 0.4; A.setDay(D); stand(A, { t, turn: -0.15 }); look({ fk: smooth(L.start, L.start + 0.3, t) });
    cam([0.45, 1.45, 4.0], [0.4, 1.42, 3.6], [0, 1.25, 0], [0, 1.25, 0], pk, 34);
    C.chest = A.world('spine03').add(V(0.0, -0.02, 0.18)); C.day = 14; C.week = true; C.dose = null;
  } else if (id === 6) {                               // Day 21: profile, the deep belly fat (X-ray), the answer to "why?"
    D = lerp(0.55, 0.75, u); A.setDay(D);
    stand(A, { t, turn: -1.42, back: 1.3 });
    C.belly = belly(A, -1.42, 0.09); const bc = C.belly.clone().add(V(0.06, 0, 0));
    cam([bc.x + 0.1, 1.3, bc.z + 3.4], [bc.x + 0.08, 1.24, bc.z + 2.9], [bc.x, 1.2, bc.z], [bc.x, 1.16, bc.z], pk, 34); C.day = 21; C.week = true; C.dose = null;
  } else if (id === 7) {                               // the reveal: Day 1 alone, then Day 30 appears on "thirty"
    const rv = at(7, 'thirty'); C.reveal = rv;
    B.root.visible = t >= rv;
    A.root.position.set(-0.5, 0, 0); A.setDay(0); stand(A, { t, turn: -1.05, back: 0.5 });
    B.root.position.set(0.5, 0, 0); B.setDay(1); B.set({ def: 0.3, tan: 0.22, sweat: 0.3, xk: 0, fk: 0, tk: 0, tw: 0 }); stand(B, { t: t + 1, turn: -1.05, back: 0.5 });
    A.root.updateMatrixWorld(true); B.root.updateMatrixWorld(true);
    cam([0, 1.25, 5.1], [0, 1.25, 4.7], [0, 1.08, 0], [0, 1.1, 0], smooth(L.start, L.end + 0.3, t), 38);
  } else {                                             // CTA: Day 30 walking at us, ending on frame 0's framing
    D = 1; A.setDay(1);
    const dur = AL.total - L.start;
    const dist = SPEED * (t - L.start) - 2.6;          // stays near the set's centre (the floor of the HDRI smears far away)
    walk(A, { phase: (dist + 1.6) / STRIDE2, dist }); void dur;
    const k = smooth(L.start, AL.total, t);
    follow(dist, [lerp(1.4, OPEN.p[0], k), lerp(1.2, OPEN.p[1], k), lerp(3.6, OPEN.p[2], k)], [0, lerp(1.1, OPEN.a[1], k), 0]);
  }
  look({ def: Math.max(0, D - 0.6) * 0.8, tan: 0.16 + 0.1 * D, sweat: [1, 2, 3, 4, 8].includes(id) ? 0.3 + 0.2 * D : 0.15 });
  if (id === 5) look({ fatC: [0, 1.24, 0.08], fatS: [0.2, 0.28, 0.3], fk: 0.85 * smooth(L.start, L.start + 0.3, t) });
  if (id === 6) look({ fatC: [0, 1.1, 0.1], fatS: [0.22, 0.17, 0.4], fk: 0.9 * smooth(at(6, 'deep') - 0.1, at(6, 'deep') + 0.3, t) });
  A.face({ blink: blinkAt(t), squint: 0.06, brow: 0 });
  if (B.root.visible) B.face({ blink: blinkAt(t + 1.7) });
  const sp = A.world('spine03'); key.target.position.copy(sp); key.position.copy(sp).add(V(1.5, 4, 3));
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
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  const g = cx.createLinearGradient(0, 0, 0, 560); g.addColorStop(0, 'rgba(6,8,20,0.62)'); g.addColorStop(1, 'rgba(6,8,20,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, 560);
  const { id } = C;
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (id === 1) { const [bx, by] = scr(C.belly); ring(bx, by, 150, t, easeOutBack(clamp((t - 0.25) / 0.3)), '#ffd23f');
    scaleIcon(845, 660, pop(t, at(1, 'scale') - 0.05), t, at(1, 'even'));
    cx.save(); cx.globalAlpha = clamp((t - 0.4) / 0.2); stroked('DAY 1', 185, 640, 90, '#ffffff', INK, 12); cx.restore(); }
  if (C.week) { calendar(185, 600, C.day, easeOutBack(clamp((t - LN[id].start + 0.1) / 0.25))); if (C.dose) chip(760, 620, C.dose, easeOutBack(clamp((t - LN[id].start - 0.15) / 0.25))); }
  if (id === 3) { const [hx, hy] = scr(C.head);
    const k1 = easeOutBack(clamp((t - at(3, 'talk')) / 0.22)), k2 = easeOutBack(clamp((t - at(3, 'sing')) / 0.22));
    const bx = Math.min(W - 300, Math.max(300, hx + 260)), by = Math.max(700, hy - 80);
    if (k1 > 0.01) { cx.save(); cx.translate(bx, by); cx.scale(k1, k1); bubble('TALK', '#16a34a'); cx.restore(); }
    if (k2 > 0.01) { cx.save(); cx.translate(bx, by + 160); cx.scale(k2, k2); bubble('SING', '#ef3340'); cx.restore(); }
    badge(bx + 175, by - 5, 'check', pop(t, at(3, 'talk') + 0.1), 46); badge(bx + 175, by + 155, 'cross', pop(t, at(3, 'sing') + 0.1), 46); }
  if (id === 4) sugarGraph(W / 2, 1250, clamp((t - at(4, 'it') + 0.1) / 0.3), clamp((t - at(4, 'blunt')) / 0.8));
  if (id === 5) { const [px, py] = scr(C.chest); const ty = Math.min(SAFE_Y - 60, py + 300);
    stroked('CRUNCHES', px, ty - 150, 84, '#ffffff', INK, 12); stroked('SPOT FAT LOSS', px, ty, 84, '#ffffff', INK, 12);
    cx.save(); cx.strokeStyle = '#ef3340'; cx.lineWidth = 12;
    cx.globalAlpha = clamp((t - at(5, "won't")) / 0.15); cx.beginPath(); cx.moveTo(px - 220, ty - 150); cx.lineTo(px + 220, ty - 162); cx.stroke();
    cx.globalAlpha = clamp((t - at(5, 'one')) / 0.15); cx.beginPath(); cx.moveTo(px - 290, ty); cx.lineTo(px + 290, ty - 14); cx.stroke(); cx.restore();
    badge(px + 280, ty - 160, 'cross', pop(t, at(5, "won't")), 58); badge(px + 330, ty - 10, 'cross', pop(t, at(5, 'one')), 58); }
  if (id === 6) { const [bx, by] = scr(C.belly); const k = easeOutBack(clamp((t - at(6, 'deep') + 0.1) / 0.3));
    ring(bx, by, 165, t, k, '#ffd23f'); label(bx, by, 'VISCERAL FAT', 'THE DEEP FAT AROUND YOUR ORGANS', clamp((t - at(6, 'deep')) / 0.2), -1);
    cx.save(); cx.globalAlpha = clamp((t - at(6, 'deep')) / 0.2); stroked('VISSERS 2013 · PLOS ONE · 15 STUDIES', W / 2, 1400, 38, '#7dd3fc', INK, 6);
    cx.globalAlpha = clamp((t - at(6, 'barely')) / 0.2); stroked('VERHEGGEN 2016 · OBESITY REVIEWS · 117 STUDIES', W / 2, 1445, 38, '#7dd3fc', INK, 6); cx.restore();
    scaleIcon(870, 660, pop(t, at(6, 'even')), t, at(6, 'barely') + 0.3); }
  if (id === 7) { const rv = C.reveal; const a1 = clamp((t - at(7, 'day')) / 0.15);
    cx.save(); cx.globalAlpha = a1; stroked('DAY 1', W * 0.3, 1330, 110, '#ffffff', INK, 14); cx.restore();
    if (t < rv) { cx.save(); cx.globalAlpha = a1 * (0.75 + 0.25 * Math.sin(t * 9)); stroked('?', W * 0.7, 980, 420, 'rgba(255,255,255,0.9)', INK, 18); cx.restore(); }
    const k = easeOutBack(clamp((t - rv + 0.05) / 0.25)); cx.save(); cx.translate(W * 0.7, 1330); cx.scale(k, k); stroked('DAY 30', 0, 0, 110, '#7dffb0', INK, 14); cx.restore();
    if (t >= rv) stroked('ILLUSTRATION · RESULTS VARY', W / 2, 1420, 44, 'rgba(255,255,255,0.92)', INK, 8);
    const f = 1 - clamp((t - rv) / 0.1); if (t >= rv && f > 0) { cx.fillStyle = `rgba(255,255,255,${0.55 * f})`; cx.fillRect(0, 0, W, H); } }
  if (id === 8) { const k = easeOutBack(clamp((t - at(8, 'follow') + 0.05) / 0.3)); const fade = 1 - smooth(AL.total - 0.4, AL.total - 0.05, t);
    if (k > 0.01 && fade > 0.01) { cx.save(); cx.globalAlpha = fade; cx.translate(W / 2, 1380); cx.scale(k, k);
      cx.beginPath(); cx.roundRect(-330, -50, 660, 100, 50); cx.fillStyle = 'rgba(10,12,30,0.82)'; cx.fill(); cx.lineWidth = 4; cx.strokeStyle = '#1fd1b9'; cx.stroke();
      stroked('COMMENT YOUR DAILY STEPS', 0, 4, 58, '#ffffff', INK, 6); cx.restore(); } }
  // ----- top text (on every shot) -----
  const cur = [...TEXT].reverse().find(([a]) => t >= a - 0.12);
  const pk = easeOutBack(clamp((t - cur[0] + 0.12 + (cur[0] === 0 ? 0.15 : 0)) / 0.18));
  cx.save(); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.translate(W / 2, 290); cx.scale(0.86 + 0.14 * pk, 0.86 + 0.14 * pk);
  if (cur[1]) stroked(cur[1], 0, -72, 74, '#ffffff', INK, 12);
  let size = 150; cx.font = `${size}px Cond`; const wd = cx.measureText(cur[2]).width; if (wd > W - 110) size *= (W - 110) / wd;
  stroked(cur[2], 0, 52, size, '#ffd23f', INK, 18);
  cx.restore();
  cx.textAlign = 'center'; cx.textBaseline = 'middle'; stroked('DAY 30 CLUB', W / 2, 118, 44, '#ffffff', 'rgba(8,10,24,0.9)', 8);
}

window.ready = true;
window.renderFrame = (n, type = 'image/png') => { update(n); overlay(n / FPS); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
