// 30days Club #5: his 30-day sugar detox. Motion from frame 0. 1080x1920, 30 fps. Time comes ONLY from the frame number.
// Every shot follows a voice line: line starts/ends and word times come from 01-pushups/audio/align.json (Whisper).
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadAthlete, walk } from './athlete.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
const AL = await (await fetch('../05-sugar/audio/align.json')).json();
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



// ---------- one day clock drives the badge, the body and the hang timer ----------
const WJ = await (await fetch('../05-sugar/audio/words.json')).json();
const dayAt = (t) => {
  if (t < LN[2].start - 0.12) return 0;                                   // the hook: no day badge
  if (t < LN[4].start - 0.12) return 1;
  if (t < LN[7].start - 0.12) return 3;
  if (t < LN[8].start - 0.12) return 9;
  if (t < LN[9].start - 0.12) return Math.round(lerp(15, 21, smooth(LN[8].start, LN[8].end, t)));
  return 30;
};
const DMAX = 0.45;                                  // Day 30: a smaller belly, kept believable for 30 days
const DD = (day) => DMAX * Math.max(0, day - 1) / 29;
const repsAt = () => 0; const timerAt = repsAt; const mmss = (x) => String(x);
// walking (from #2: smooth stride, no foot slide)
const SPEED = 1.25, STRIDE2 = 1.3;
function walking(Ax, t0, t, back = 1.6, phase0 = 0) { const dist = SPEED * (t - t0) - back; walk(Ax, { phase: phase0 + (dist + back) / STRIDE2, dist, cyc: STRIDE2 }); return dist; }
function follow(dist, rel, relA, fov = 36) { camera.position.set(rel[0], rel[1], dist + rel[2]); camera.fov = fov; aimCam(V(relA[0], relA[1], dist + relA[2])); }
// the liver, painted as the fat layer in rest space (right upper belly, under the ribs): size and colour by stage
const LIVER = (Ax, size = 1, hue = 0, on = 1) => Ax.set({ xray: on, fk: on, fatC: [-0.07, 1.3, 0.05], fatS: [0.13 * size, 0.085 * size, 0.42], fatHue: hue });
const liverP = (Ax) => Ax.world('spine03').add(V(-0.07, 0.0, 0.16).applyQuaternion(Ax.bone('root').getWorldQuaternion(new THREE.Quaternion())));
// word-by-word captions: Whisper's words as they were written (digits kept), 1-3 words a card
const CAP = []; {
  const ws = WJ.words.map((w) => ({ ...w, d: (w.disp || w.text).trim().replace(/[.,?!:]+$/, ''), end_p: /[.,?!:]$/.test((w.disp || w.text).trim()) }));
  let cur = [];
  for (const w of ws) { if (!w.d) continue; cur.push(w); if (w.end_p || cur.length === 3) { CAP.push(cur); cur = []; } }
  if (cur.length) CAP.push(cur);
}
const PUNCH = [0.05, at(1, 'liver'), at(2, 'can'), at(3, 'whole'), at(4, 'hard'), at(5, 'inside'), at(6, 'doubled'), at(7, 'twist'), at(7, 'without'), at(8, 'sweeter'), at(9, 'thirty'), at(9, 'liver')];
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
const CTA_HIDE = AL.total - 2.3;                    // captions off for the last 2 s (plus the 0.4 s tail)
// shots of 3 s or less: the two long study lines are split into two shots each
const shotAt = (t) => { const id = lineAt(t).id; if (id === 6 && t >= at(6, 'more') - 0.1) return 6.5; if (id === 7 && t >= at(7, 'their') - 0.1) return 7.5; return id; };
const SHOT0 = {}; for (let f = 0; f < FRAMES; f++) { const sh = shotAt(f / FPS); if (!(sh in SHOT0)) SHOT0[sh] = f / FPS; }

export function update(frame) {
  const t = frame / FPS; TNOW = t;
  const id = shotAt(t), t0 = SHOT0[id], L = LN[Math.floor(id)];
  const day = dayAt(t); const D = DD(day);
  C = { id, t, day, cut: t - t0 }; B.root.visible = false; A.root.visible = true; A.root.position.set(0, 0, 0);
  look({ xk: 0, sweat: 0.25, tan: 0.16, def: 0, fk: 0, tk: 0, tw: 0, xray: 0, faK: 0, lgK: 0, fatHue: 0, fatC: [0, 1.33, 0.08], fatS: [0.21, 0.27, 0.12] }); A.setDay(D); grade.uniforms.dark.value = 0;
  let face = { squint: 0.05, brow: 0 };
  if (id === 1) {                                      // frame 0: X-ray, walking at us, the fatty liver glowing; sugar cubes fall in
    const dist = walking(A, 0, t, 1.0);
    LIVER(A, 1.05, 0); grade.uniforms.dark.value = 0.35;
    const k = 1 - Math.pow(1 - clamp(t / 0.6), 3);
    follow(dist, [lerp(0.6, 0.35, k), lerp(1.35, 1.3, k), lerp(4.4, 2.7, k)], [0, lerp(1.15, 1.15, k), 0], 38);
    C.liver = liverP(A);
  } else if (id === 2) {                               // Day 1: one can of soda, 8 teaspoons
    const dist = walking(A, t0, t, 1.2, 0.3);
    follow(dist, [1.4, 1.35, 3.1], [0, 1.15, 0], 38);
  } else if (id === 3) {                               // more than the day's limit: front, close
    const dist = walking(A, t0, t, 0.9, 0.6);
    follow(dist, [-0.4, 1.4, 2.6], [0, 1.25, 0], 38);
  } else if (id === 4) {                               // Day 3: cravings, side tracking
    const dist = walking(A, t0, t, 1.2, 0.1);
    follow(dist, [2.8, 1.45, 0.3], [0, 1.35, 0.1], 36);
    face = { squint: 0.45, brow: 0.8 }; C.head = A.world('head').add(V(0, 0.12, 0));
  } else if (id === 5 || id === 6 || id === 6.5) {     // look inside: profile X-ray; the cola study makes the liver swell
    const dist = walking(A, SHOT0[5], t, 1.3, 0.4);
    const grow = id === 5 ? 1 : 1 + 0.45 * smooth(at(6, 'more') - 0.2, at(6, 'doubled') + 0.2, t);
    const on = id === 5 ? smooth(at(5, 'inside') - 0.05, at(5, 'inside') + 0.15, t) : 1;
    LIVER(A, grow, 0, on); grade.uniforms.dark.value = 0.4 * on;
    if (id === 6.5) follow(dist, [-0.7, 1.4, 2.2], [0, 1.25, 0], 38);
    else follow(dist, [-2.5, 1.35, 0.3], [0, 1.25, 0.15], 36);          // his right side: the liver faces the camera
    C.liver = liverP(A); C.on = on;
  } else if (id === 7 || id === 7.5) {                 // Day 9: the kids study; the liver shrinks and turns healthier
    const dist = walking(A, SHOT0[7], t, 1.2, 0.2);
    const k = smooth(at(7, 'their'), at(7, 'without') + 0.3, t);
    LIVER(A, lerp(1.05, 0.8, k), lerp(0, 0.45, k), 1); grade.uniforms.dark.value = 0.4;
    if (id === 7.5) follow(dist, [-0.9, 1.4, 2.4], [0, 1.25, 0], 38);
    else follow(dist, [-1.6, 1.35, 2.4], [0, 1.25, 0], 38);
    C.liver = liverP(A);
  } else if (id === 8) {                               // week 3: fruit tastes sweeter; normal skin, walking at us
    const dist = walking(A, t0, t, 1.3, 0.5);
    follow(dist, [0.5, 1.45, 2.9], [0, 1.3, 0], 38);
    C.head = A.world('head').add(V(0, 0.1, 0));
  } else if (id === 9) {                               // the reveal: Day 1 vs Day 30, side by side in profile, both in X-ray
    const rv = at(9, 'thirty'); C.reveal = rv;
    B.root.visible = t >= rv - 0.02;
    A.setDay(0); const dist = walking(A, t0, t, 0.6, 0.1); A.root.position.z -= 0.43;
    LIVER(A, 1.05, 0, 1);
    B.root.position.set(0, 0, 0.43); B.setDay(DMAX); walking(B, t0, t, 0.6, 0.35);
    B.set({ def: 0.15, tan: 0.2, sweat: 0.3, xk: 0, tk: 0, tw: 0, faK: 0, lgK: 0 }); LIVER(B, 0.72, 1.0, 1);
    A.root.updateMatrixWorld(true); B.root.updateMatrixWorld(true);
    grade.uniforms.dark.value = 0.35;
    follow(dist, [-lerp(5.0, 4.7, smooth(t0, t0 + 3, t)), 1.25, 0], [0, 1.15, 0], 36);   // from his right: Day 1 left, Day 30 right
    C.liverA = liverP(A); C.liverB = liverP(B);
  } else {                                             // CTA: Day 30 walking at us, normal skin
    A.setDay(DMAX);
    const dist = walking(A, t0, t, 1.4, 0.2);
    follow(dist, [0.5, 1.4, 3.4], [0, 1.15, 0], 38);
  }
  A.face({ blink: blinkAt(t), ...face });
  if (B.root.visible) B.face({ blink: blinkAt(t + 1.7), squint: 0.05 });
  const sp = A.world('spine03'); sp.x = A.root.position.x; sp.y = 1.15; sp.z = Math.round(sp.z * 20) / 20; key.target.position.copy(sp); key.position.copy(sp).add(V(1.5, 4, 3));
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
function brainLink(tx, ty, hx, hy, k, t, glow = 0) {
  cx.save(); cx.strokeStyle = '#ffd23f'; cx.lineWidth = 8; cx.setLineDash([22, 14]); cx.lineDashOffset = -t * 120; cx.globalAlpha = k;
  cx.beginPath(); cx.moveTo(tx, ty); cx.quadraticCurveTo(tx + 260, (ty + hy) / 2, hx + 40, hy + 30); cx.stroke(); cx.setLineDash([]);
  cx.translate(hx, hy - 10); const s = 1 + 0.08 * glow * Math.sin(t * 9); cx.scale(s, s);
  if (glow) { cx.shadowColor = 'rgba(255,120,160,0.9)'; cx.shadowBlur = 40 * glow; }
  cx.fillStyle = 'rgba(255,140,170,0.92)'; cx.beginPath(); cx.ellipse(-22, 0, 44, 36, 0, 0, Math.PI * 2); cx.ellipse(22, 0, 44, 36, 0, 0, Math.PI * 2); cx.fill();
  cx.shadowColor = 'transparent'; cx.strokeStyle = 'rgba(120,20,60,0.8)'; cx.lineWidth = 4;
  for (const yy of [-14, 4, 20]) { cx.beginPath(); cx.moveTo(-55, yy); cx.quadraticCurveTo(-20, yy - 12, 0, yy); cx.quadraticCurveTo(20, yy + 12, 55, yy); cx.stroke(); }
  cx.restore();
}
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  const g = cx.createLinearGradient(0, 0, 0, 560); g.addColorStop(0, 'rgba(6,8,20,0.62)'); g.addColorStop(1, 'rgba(6,8,20,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, 560);
  const { id } = C;
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  // sugar cubes: little white cubes with a shadow side
  const cube = (x, y, s, rot = 0, a = 1) => { cx.save(); cx.globalAlpha = a; cx.translate(x, y); cx.rotate(rot);
    cx.fillStyle = '#ffffff'; cx.fillRect(-s / 2, -s / 2, s, s); cx.fillStyle = 'rgba(180,190,210,0.9)'; cx.fillRect(-s / 2, s * 0.3, s, s * 0.2); cx.fillRect(s * 0.3, -s / 2, s * 0.2, s);
    cx.strokeStyle = 'rgba(8,10,24,0.6)'; cx.lineWidth = 3; cx.strokeRect(-s / 2, -s / 2, s, s); cx.restore(); };
  if (id === 1) { const [lx, ly] = scr(C.liver);
    for (let i = 0; i < 14; i++) { const u = ((t * 0.9 + i / 14) % 1), sx = 120 + (i * 137) % 840; cube(lerp(sx, lx + Math.sin(i) * 30, u * u), lerp(260, ly, u), 38, i + t * 3, 1 - 0.7 * u); }
    ring(lx, ly, 110, t, easeOutBack(clamp((t - at(1, 'liver')) / 0.25)), '#ffd23f');
    const k = easeOutBack(clamp((t - 0.1) / 0.25)); cx.save(); cx.translate(W / 2, 330); cx.scale(k, k); cx.textAlign = 'center';
    stroked('HIS 30-DAY', 0, -60, 90, '#ffffff', INK, 12); stroked('SUGAR DETOX', 0, 50, 130, '#ffd23f', INK, 16); cx.restore(); }
  if (id === 2) { const n = Math.min(8, Math.floor(8 * clamp((t - at(2, 'about')) / Math.max(0.3, LN[2].end - at(2, 'about') - 0.2)) + 0.999));
    const kc = easeOutBack(clamp((t - at(2, 'can') + 0.05) / 0.25));
    if (kc > 0.01) { cx.save(); cx.translate(800, 820); cx.scale(kc, kc);            // a plain, unbranded soda can
      cx.beginPath(); cx.roundRect(-70, -130, 140, 260, 24); const g = cx.createLinearGradient(-70, 0, 70, 0); g.addColorStop(0, '#9b1020'); g.addColorStop(0.45, '#ef3340'); g.addColorStop(1, '#8a0d1a');
      cx.fillStyle = g; cx.fill(); cx.fillStyle = '#c9ced8'; cx.fillRect(-60, -138, 120, 16); cx.textAlign = 'center'; stroked('SODA', 0, 10, 54, '#ffffff', 'rgba(0,0,0,0.5)', 6); cx.restore(); }
    for (let i = 0; i < n; i++) cube(600 + (i % 4) * 70, 1120 - Math.floor(i / 4) * 70, 60, 0);
    if (n > 0) { cx.save(); cx.textAlign = 'center'; stroked(`${n} TSP`, 705, 1230, 80, '#ffffff', INK, 10); if (n >= 8) stroked('≈ 35 g', 705, 1300, 56, '#ffd23f', INK, 8); cx.restore(); } }
  if (id === 3) { const p = clamp((t - LN[3].start) / 1.0), fill = Math.min(35 / 30, p * 35 / 30);
    const x0 = 140, w = 800, y = 760; cx.save(); cx.textAlign = 'left'; stroked('NHS DAILY LIMIT · 30 g', x0, y - 70, 56, '#ffffff', INK, 7);
    cx.beginPath(); cx.roundRect(x0, y, w, 70, 35); cx.fillStyle = 'rgba(8,10,24,0.8)'; cx.fill();
    cx.beginPath(); cx.roundRect(x0, y, Math.min(w, w * fill), 70, 35); cx.fillStyle = fill >= 1 ? '#ef3340' : '#ffd23f'; cx.fill();
    if (fill > 1) { cx.beginPath(); cx.roundRect(x0 + w - 10, y - 8, w * (fill - 1) + 20, 86, 20); cx.fillStyle = '#ef3340'; cx.fill(); }
    cx.lineWidth = 4; cx.strokeStyle = 'rgba(255,255,255,0.8)'; cx.beginPath(); cx.roundRect(x0, y, w, 70, 35); cx.stroke();
    if (fill >= 1) { cx.textAlign = 'center'; stroked('ONE CAN = 117%', W / 2, y + 160, 96, '#ff5d6c', INK, 12); } cx.restore(); }
  if (id === 4) { const [hx, hy] = scr(C.head);                  // cravings: sweets orbit his head
    for (let i = 0; i < 5; i++) { const a = t * 1.6 + i * 1.256, x = hx + Math.cos(a) * 200, y = hy - 60 + Math.sin(a) * 70;
      cx.save(); cx.translate(x, y);
      if (i % 2) { cx.beginPath(); cx.arc(0, 0, 34, 0, Math.PI * 2); cx.fillStyle = '#f9a8d4'; cx.fill(); cx.beginPath(); cx.arc(0, 0, 12, 0, Math.PI * 2); cx.fillStyle = 'rgba(10,12,30,0.9)'; cx.fill(); }   // a doughnut
      else cube(0, 0, 40, a); cx.restore(); }
    const k = easeOutBack(clamp((t - at(4, 'cravings')) / 0.25)); cx.save(); cx.translate(W / 2, 1060); cx.scale(k, k); cx.textAlign = 'center'; stroked('CRAVINGS', 0, 0, 120, '#ff8ab5', INK, 14); cx.restore(); }
  if ((id === 5 || id === 6 || id === 6.5 || id === 7 || id === 7.5) && C.liver) { const [lx, ly] = scr(C.liver);
    ring(lx, ly, 120, t, id === 5 ? easeOutBack(clamp((t - at(5, 'inside')) / 0.3)) : 1, id >= 7 ? '#7dffb0' : '#ffd23f');
    if (id === 5) { const f = 1 - clamp((t - at(5, 'inside')) / 0.12); if (t >= at(5, 'inside') && f > 0) { cx.fillStyle = `rgba(120,190,255,${0.5 * f})`; cx.fillRect(0, 0, W, H); } } }
  if (id === 6 || id === 6.5) { const k1 = easeOutBack(clamp((t - at(6, 'lit')) / 0.25)), k2 = easeOutBack(clamp((t - at(6, 'doubled')) / 0.25));
    if (k1 > 0.01) { cx.save(); cx.translate(W / 2, 560); cx.scale(k1, k1); cx.beginPath(); cx.roundRect(-360, -55, 720, 110, 34); cx.fillStyle = 'rgba(10,12,30,0.82)'; cx.fill();
      cx.textAlign = 'center'; stroked('1 L COLA A DAY · 6 MONTHS', 0, 4, 58, '#ffffff', INK, 7); cx.restore(); }
    if (k2 > 0.01) { cx.save(); cx.translate(W / 2, 1060); cx.scale(k2, k2); cx.textAlign = 'center'; stroked('LIVER FAT +132%', 0, 0, 120, '#ffd23f', INK, 14); cx.restore(); }
    cx.save(); cx.globalAlpha = k1; cx.textAlign = 'center'; stroked('MAERSK ET AL. 2012 · AM J CLIN NUTR · 47 ADULTS', W / 2, 1380, 34, '#7dd3fc', INK, 6); cx.restore(); }
  if (id === 7 || id === 7.5) { const k1 = easeOutBack(clamp((t - at(7, 'when')) / 0.25)), k2 = easeOutBack(clamp((t - at(7, 'dropped')) / 0.25)), k3 = easeOutBack(clamp((t - at(7, 'without')) / 0.25));
    const kt = easeOutBack(clamp((t - at(7, 'twist')) / 0.25));
    if (id === 7 && kt > 0.01 && t < at(7, 'when')) { cx.save(); cx.translate(W / 2, 600); cx.scale(kt, kt); cx.textAlign = 'center'; stroked('THE TWIST', 0, 0, 120, '#7dffb0', INK, 14); cx.restore(); }
    if (k1 > 0.01) { cx.save(); cx.translate(W / 2, 560); cx.scale(k1, k1); cx.beginPath(); cx.roundRect(-360, -55, 720, 110, 34); cx.fillStyle = 'rgba(10,12,30,0.82)'; cx.fill();
      cx.textAlign = 'center'; stroked('41 KIDS · 9 DAYS · LESS SUGAR', 0, 4, 58, '#ffffff', INK, 7); cx.restore(); }
    if (k2 > 0.01) { cx.save(); cx.translate(W / 2, 1000); cx.scale(k2, k2); cx.textAlign = 'center'; stroked('LIVER FAT ↓', 0, 0, 110, '#7dffb0', INK, 14); cx.restore(); }
    if (k3 > 0.01) { scaleIcon(W / 2 + 300, 1000, k3 * 0.9, t, 0); cx.save(); cx.textAlign = 'center'; cx.globalAlpha = clamp(k3); stroked('SAME WEIGHT', W / 2 + 300, 1120, 48, '#ffffff', INK, 7); cx.restore(); }
    cx.save(); cx.globalAlpha = k1; cx.textAlign = 'center'; stroked('SCHWARZ ET AL. 2017 · GASTROENTEROLOGY', W / 2, 1380, 34, '#7dd3fc', INK, 6); cx.restore(); }
  if (id === 8) { const [hx, hy] = scr(C.head); const k = easeOutBack(clamp((t - at(8, 'fruit')) / 0.25));
    if (k > 0.01) { cx.save(); cx.translate(Math.min(W - 160, hx + 250), hy + 40); cx.scale(k, k);      // an apple
      cx.beginPath(); cx.arc(-20, 10, 60, 0, Math.PI * 2); cx.arc(20, 10, 60, 0, Math.PI * 2); cx.fillStyle = '#ef3340'; cx.fill();
      cx.beginPath(); cx.ellipse(18, -62, 24, 12, -0.5, 0, Math.PI * 2); cx.fillStyle = '#22c55e'; cx.fill(); cx.fillStyle = '#5b3a1a'; cx.fillRect(-3, -70, 7, 30); cx.restore(); }
    const k2 = easeOutBack(clamp((t - at(8, 'sweeter')) / 0.25)); cx.save(); cx.translate(W / 2, 1060); cx.scale(k2, k2); cx.textAlign = 'center'; stroked('TASTES SWEETER', 0, 0, 110, '#ffd23f', INK, 14); cx.restore();
    cx.save(); cx.globalAlpha = k; cx.textAlign = 'center'; stroked('WISE ET AL. 2016 · AM J CLIN NUTR · 3 MONTHS', W / 2, 1380, 34, '#7dd3fc', INK, 6); cx.restore(); }
  if (id === 9) { const rv = C.reveal; const ax = W * 0.3, bx2 = W * 0.7;
    cx.save(); cx.textAlign = 'center'; stroked('DAY 1', ax, 1040, 110, '#ffffff', INK, 14); cx.restore();
    if (C.liverA) { const [lx, ly] = scr(C.liverA); ring(lx, ly, 95, t, 1, '#ffd23f'); }
    if (t < rv) { cx.save(); cx.textAlign = 'center'; cx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 9); stroked('?', bx2, 760, 460, 'rgba(255,255,255,0.9)', INK, 18); cx.restore(); }
    else { const k = easeOutBack(clamp((t - rv + 0.05) / 0.25)); cx.save(); cx.textAlign = 'center'; cx.translate(bx2, 1040); cx.scale(k, k); stroked('DAY 30', 0, 0, 110, '#7dffb0', INK, 14); cx.restore();
      if (C.liverB) { const [lx, ly] = scr(C.liverB); ring(lx, ly, 95, t, easeOutBack(clamp((t - at(9, 'liver')) / 0.3)), '#7dffb0'); }
      cx.save(); cx.textAlign = 'center'; stroked('ILLUSTRATION · RESULTS VARY', W / 2, 1125, 36, 'rgba(255,255,255,0.85)', INK, 7); cx.restore(); }
    const f = 1 - clamp((t - rv) / 0.12); if (t >= rv && f > 0) { cx.fillStyle = `rgba(255,255,255,${0.6 * f})`; cx.fillRect(0, 0, W, H); } }
  if (id === 10) { const k = easeOutBack(clamp((t - at(10, 'comment') + 0.05) / 0.3));
    if (k > 0.01) { cx.save(); cx.translate(W / 2, 1000); cx.scale(k, k);
      cx.beginPath(); cx.roundRect(-400, -95, 800, 190, 36); cx.fillStyle = 'rgba(10,12,30,0.85)'; cx.fill(); cx.lineWidth = 5; cx.strokeStyle = '#1fd1b9'; cx.stroke();
      cx.textAlign = 'center'; stroked('HOW MANY DAYS', 0, -35, 70, '#ffffff', INK, 8); stroked('COULD YOU LAST? 👇', 0, 45, 70, '#7dffb0', INK, 8); cx.restore(); } }
  // ----- HUD: the day counter and a 30-day progress bar (always on: viewers see how far is left) -----
  if (C.day > 0) { const d = C.day, pk = easeOutBack(clamp((t - (dayChange(t))) / 0.2));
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
    if (id >= 4) { cx.font = '36px Cond'; cx.fillStyle = 'rgba(255,255,255,0.9)'; cx.fillText('NO ADDED SUGAR', X, by + 50); }
    cx.restore(); }
  // ----- word-by-word captions -----
  { const g = CAP.find((c) => t >= c[0].start - 0.05 && t < (CAP[CAP.indexOf(c) + 1] ? CAP[CAP.indexOf(c) + 1][0].start - 0.05 : c[c.length - 1].end + 0.3));
    if (g && !(id === 9 && t < at(9, 'thirty') + 0.5) && t < CTA_HIDE) {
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
