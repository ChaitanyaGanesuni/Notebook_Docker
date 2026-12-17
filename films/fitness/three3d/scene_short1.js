// Day 30 Club #1: "100 push-ups a day for 30 days". 1080x1920, 30 fps. Time comes ONLY from the frame number.
// Every shot follows a voice line: line starts/ends and word times come from 01-pushups/audio/align.json (Whisper).
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadAthlete, pushup, stand } from './athlete.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
const AL = await (await fetch('../01-pushups/audio/align.json')).json();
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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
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

const A = await loadAthlete(); scene.add(A.root);
const B = await loadAthlete(); scene.add(B.root); B.root.visible = false;      // the second athlete, for Day 1 vs Day 30
const camera = new THREE.PerspectiveCamera(34, W / H, 0.05, 100);

const composer = new EffectComposer(renderer); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.22, 0.5, 0.92));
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

function cam(p0, p1, a0, a1, k, f0 = 34, f1 = f0) {
  camera.position.lerpVectors(V(...p0), V(...p1), k); camera.lookAt(V(...a0).lerp(V(...a1), k));
  camera.fov = lerp(f0, f1, k); camera.updateProjectionMatrix();
}
const rep = (t, T, ph = 0) => { const u = (((t + ph) / T) % 1 + 1) % 1; return u < 0.12 ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * 2 * (u - 0.12) / 0.88); };
const look = (o) => A.set(o);
const shake = (t, t0, a = 0.03) => { const d = t - t0; return d > 0 && d < 0.35 ? a * Math.exp(-d * 12) * Math.sin(d * 70) : 0; };

// ---------- top text: [time, small line, BIG keyword] ----------
const TEXT = [
  [0, 'WHAT HAPPENS TO', 'YOUR BODY'], [at(1, 'if') - 0.05, 'IF YOU DO', '100 PUSH-UPS A DAY'], [at(1, 'for') - 0.05, 'FOR', '30 DAYS?'],
  [LN[2].start, 'HANDS UNDER YOUR', 'SHOULDERS'], [at(2, 'body') - 0.05, 'BODY IN ONE', 'STRAIGHT LINE'],
  [LN[3].start, 'HIPS', 'SAGGING?'], [at(3, 'that') - 0.05, 'CAN STRAIN YOUR', 'LOWER BACK'],
  [LN[4].start, 'WEEK 1', '10 SETS OF 10'], [at(4, 'spread') - 0.05, 'SPREAD THROUGH', 'THE DAY'],
  [LN[5].start, 'NEW TO THIS?', 'START ON YOUR KNEES'],
  [LN[6].start, 'YOUR CHEST DOES', 'THE PUSHING'], [at(6, 'triceps') - 0.05, 'YOUR', 'TRICEPS HELP'],
  [LN[7].start, 'SORE A DAY', 'OR TWO LATER?'], [at(7, "that's") - 0.05, "THAT'S", 'NORMAL'],
  [LN[8].start, 'WEEK 2', 'GETTING EASIER'],
  [LN[9].start, "PUSH-UPS WON'T BURN", 'CHEST FAT'], [at(9, 'no') - 0.05, 'NO EXERCISE TARGETS', 'ONE SPOT'],
  [LN[10].start, 'WEEK 4', 'FIRMER CHEST & ARMS'],
  [LN[11].start, 'DAY 1', 'VS DAY 30'],
  [LN[12].start, 'SIDE EFFECT:', 'MIRROR FLEXING'],
  [LN[13].start, 'A 10-YEAR STUDY:', '40+ PUSH-UPS'], [at(13, 'had') - 0.05, 'HAD ABOUT', '96% FEWER'], [at(13, 'than') - 0.05, 'HEART PROBLEMS', 'THAN UNDER 10'],
  [LN[14].start, "IT'S A LINK,", 'NOT PROOF'],
  [LN[15].start, 'WANT A', 'STRONGER CHEST?'], [at(15, 'join') - 0.05, 'JOIN THE', 'DAY 30 CLUB'],
];

let C = {};   // per-frame data for the 2D layer
export function update(frame) {
  const t = frame / FPS;
  const L = lineAt(t), id = L.id, u = clamp((t - L.start) / (L.end - L.start + 0.2));
  const pk = smooth(0, 1, u);
  C = { id, t, u }; B.root.visible = false; A.root.visible = true; A.root.position.set(0, 0, 0);
  look({ xk: 0, sweat: 0.3, tan: 0.2, def: 0 }); A.setDay(0); grade.uniforms.dark.value = 0;
  if (id === 1) {                                     // hook: Day 1 -> Day 30 while the calendar counts
    const d = smooth(0.4, L.end - 0.3, t); A.setDay(d); look({ def: d, tan: 0.12 + 0.14 * d, sweat: 0.4 * d });
    stand(A, { t, turn: -0.3 + 0.05 * Math.sin(t) });
    cam([0.7, 1.45, 4.4], [0.4, 1.4, 3.3], [0, 1.2, 0], [0, 1.3, 0], pk, 36);
    C.day = 1 + Math.round(29 * d);
  } else if (id === 2) {                              // side view, perfect form
    pushup(A, { k: 0.02, look: 0.25 });
    cam([0.95, 0.75, 4.9], [0.95, 0.72, 4.5], [0.92, 0.5, 0], [0.92, 0.5, 0], pk, 46);
    C.sh = A.world('upperarm01.R'); C.wr = A.world('wrist.R'); C.ank = A.world('foot.R');
  } else if (id === 3) {                              // hips sag
    const sag = smooth(LN[3].start, LN[3].start + 0.3, t);
    pushup(A, { k: 0.05, sag, look: 0.2 });
    cam([0.95, 0.72, 4.8], [0.95, 0.7, 4.4], [0.95, 0.45, 0], [0.95, 0.45, 0], pk, 44);
    C.sh = A.world('upperarm01.R'); C.ank = A.world('foot.R'); C.low = A.world('spine04');
  } else if (id === 4 || id === 8 || id === 10) {    // weeks: reps from the front three-quarter
    const day = id === 4 ? lerp(1, 7, u) : id === 8 ? lerp(8, 14, u) : lerp(22, 30, u);
    const d = id === 10 ? smooth(0, 1, u) * 0.9 : id === 8 ? 0.3 : 0.05; A.setDay(d); look({ def: d, sweat: 0.5 });
    const T = id === 4 ? 1.6 : id === 8 ? 1.25 : 1.1;
    pushup(A, { k: rep(t - L.start, T, T * 0.1), look: 0.6 });
    if (id === 4) cam([2.0, 1.25, 4.5], [1.9, 1.1, 4.1], [0.95, 0.45, 0], [0.95, 0.45, 0], pk, 40);
    else if (id === 8) cam([1.4, 0.6, -4.4], [1.3, 0.55, -4.0], [0.9, 0.42, 0], [0.9, 0.42, 0], pk, 42);
    else cam([3.7, 0.95, 2.7], [3.3, 0.85, 2.3], [1.05, 0.45, 0], [1.05, 0.45, 0], pk, 38);
    C.day = Math.round(day); C.dose = id === 4 ? '10 × 10' : id === 8 ? '7 × 15' : '4 × 25';
  } else if (id === 5) {                              // knee push-ups
    pushup(A, { knees: true, k: rep(t - L.start, 1.4, 0.2), look: 0.5 });
    cam([1.7, 0.9, 3.8], [1.6, 0.85, 3.4], [0.95, 0.4, 0], [0.95, 0.4, 0], pk, 42);
    C.knee = A.world('lowerleg01.R');
  } else if (id === 6) {                              // X-ray chest, then triceps label
    A.setDay(0.2); look({ def: 0.2, sweat: 0.5, xk: smooth(L.start + 0.1, L.start + 0.5, t) });
    pushup(A, { k: 0.1 + 0.45 * rep(t - L.start, 2.0, 1.0), look: 0.35 });
    cam([3.4, 0.26, 0.62], [2.95, 0.24, 0.55], [1.3, 0.45, 0], [1.3, 0.43, 0], pk, 36, 32);
    const sp = A.world('spine02'), sh = A.world('upperarm01.R'); C.chest = sp.clone().lerp(sh, 0.6).add(V(0.03, -0.1, 0));
    C.tri = A.world('upperarm02.R').lerp(A.world('lowerarm01.R'), 0.5);
  } else if (id === 7) {                              // sore: close on the chest, a red pulse
    A.setDay(0.15); stand(A, { t, turn: -0.25 });
    const pulse = 0.5 + 0.5 * Math.sin((t - L.start) * 9);
    look({ xk: 0.25 + 0.35 * pulse, def: 0.15 });
    cam([0.6, 1.58, 2.7], [0.5, 1.56, 2.3], [0, 1.5, 0], [0, 1.5, 0], pk, 34);
  } else if (id === 9) {                              // myth: no spot fat loss
    A.setDay(0); stand(A, { t, turn: 0.2 });
    cam([-0.4, 1.35, 2.5], [-0.3, 1.35, 2.15], [0, 1.3, 0], [0, 1.3, 0], pk, 34);
    C.chest = A.world('spine01').add(V(0.0, -0.06, 0.16));
  } else if (id === 11) {                             // Day 1 vs Day 30 side by side
    B.root.visible = true;
    A.setDay(0); look({ def: 0, tan: 0.12, sweat: 0 }); stand(A, { t, turn: 0.18 }); A.root.position.set(-0.48, 0, 0);
    B.setDay(1); B.set({ def: 1, tan: 0.28, sweat: 0.4, xk: 0 }); stand(B, { t: t + 1, turn: -0.18 }); B.root.position.set(0.48, 0, 0);
    A.root.updateMatrixWorld(true); B.root.updateMatrixWorld(true);
    cam([0, 1.25, 4.6], [0, 1.27, 4.2], [0, 1.12, 0], [0, 1.15, 0], pk, 38);
    C.reveal = at(11, 'thirty');
  } else if (id === 12) {                             // the joke: double-biceps
    A.setDay(1); look({ def: 1, tan: 0.28, sweat: 0.4 });
    stand(A, { t, flex: smooth(at(12, 'you') - 0.1, at(12, 'you') + 0.25, t), turn: -0.2 });
    const zk = smooth(at(12, 'flex'), at(12, 'flex') + 0.15, t);
    cam([0.5, 1.45, 4.0], [0.4, 1.45, 3.3 - 0.3 * zk], [0, 1.3, 0], [0, 1.38, 0], pk, 38);
    camera.position.x += shake(t, at(12, 'flex'));
  } else if (id === 13 || id === 14) {                // the study: darkened push-ups behind a number card
    A.setDay(0.6); look({ def: 0.6, sweat: 0.5 });
    pushup(A, { k: rep(t, 1.3), look: 0.5 });
    cam([2.6, 0.9, 2.8], [2.4, 0.85, 2.5], [0.95, 0.42, 0], [0.95, 0.42, 0], smooth(0, 1, (t - LN[13].start) / 9), 40);
    grade.uniforms.dark.value = 0.72;
  } else {                                            // CTA: hero shot, Day 30
    A.setDay(1); look({ def: 1, tan: 0.28, sweat: 0.35 });
    stand(A, { t, turn: -0.25, flex: 0 });
    cam([0.8, 1.25, 3.9], [0.55, 1.3, 3.2], [0, 1.3, 0], [0, 1.35, 0], pk, 38);
  }
  key.target.position.copy(A.world('spine03'));
  grade.uniforms.t.value = frame;
  composer.render();
}

// ---------- 2D layer ----------
const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
const cx = comp.getContext('2d');
const scr = (p) => { const v = p.clone().project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
const INK = 'rgba(8,10,24,0.95)';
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
  const lx = Math.max(60, Math.min(W - 600, px + side * 250 - (side < 0 ? 0 : 0))), ly = py + 330;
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
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  const g = cx.createLinearGradient(0, 0, 0, 560); g.addColorStop(0, 'rgba(6,8,20,0.62)'); g.addColorStop(1, 'rgba(6,8,20,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, 560);
  const { id } = C;
  // ----- per-shot callouts -----
  if (id === 1) { const k = easeOutBack(clamp((t + 0.2) / 0.3)); calendar(185, 580, C.day, k); cx.textAlign = 'center';
    stroked(C.day >= 30 ? 'DAY 30' : 'DAY 1', 185, 740, 58, C.day >= 30 ? '#7dffb0' : '#ffffff', INK, 10); }
  if (id === 2) {
    const s = scr(C.sh), w = scr(C.wr), a = scr(C.ank);
    const t1 = at(2, 'shoulders'), t2 = at(2, 'straight');
    dashed(s, w, '#22c55e', t, clamp((t - t1 + 0.3) / 0.15));
    if (t > t2 - 0.3) dashed(a, s, '#22c55e', t, clamp((t - t2 + 0.3) / 0.15));
    badge(s[0] + 40, s[1] - 170, 'check', pop(t, t1, t2 - 0.35)); badge((a[0] + s[0]) / 2, (a[1] + s[1]) / 2 - 190, 'check', pop(t, t2));
  }
  if (id === 3) {
    const s = scr(C.sh), a = scr(C.ank), lo = scr(C.low); const t1 = at(3, 'sagging');
    dashed(a, s, '#ef3340', t, clamp((t - LN[3].start) / 0.15));
    const gl = cx.createRadialGradient(lo[0], lo[1], 0, lo[0], lo[1], 170); const pk2 = 0.5 + 0.5 * Math.sin(t * 14);
    gl.addColorStop(0, `rgba(255,40,60,${0.45 + 0.2 * pk2})`); gl.addColorStop(1, 'rgba(255,40,60,0)');
    if (t > at(3, 'that') - 0.1) { cx.fillStyle = gl; cx.fillRect(lo[0] - 200, lo[1] - 200, 400, 400); }
    badge(lo[0], lo[1] - 230, 'cross', pop(t, t1));
  }
  if (id === 4 || id === 8 || id === 10) { calendar(185, 600, C.day, easeOutBack(clamp((t - LN[id].start + 0.1) / 0.25))); chip(780, 620, C.dose, easeOutBack(clamp((t - LN[id].start - 0.15) / 0.25))); }
  if (id === 5) { const k = scr(C.knee); ring(k[0], k[1], 95, t, easeOutBack(clamp((t - at(5, 'knees') + 0.1) / 0.3)), '#7dffb0'); badge(k[0] + 40, k[1] - 190, 'check', pop(t, at(5, 'knees') + 0.15)); }
  if (id === 6) {
    const [px, py] = scr(C.chest); const tt = at(6, 'triceps');
    ring(px, py, 150, t, easeOutBack(clamp((t - LN[6].start - 0.35) / 0.3)) * (1 - clamp((t - tt + 0.1) / 0.12)));
    label(px - 60, py, 'PECTORALIS MAJOR', 'YOUR MAIN CHEST MUSCLE', clamp((t - LN[6].start - 0.6) / 0.2) * (1 - clamp((t - tt + 0.1) / 0.12)));
    const [qx, qy] = scr(C.tri);
    ring(qx, qy, 110, t, easeOutBack(clamp((t - tt) / 0.3)), '#ffd23f');
    if (t > tt) { cx.textAlign = 'left'; stroked('TRICEPS', Math.max(60, qx - 430), qy + 250, 76, '#ffd23f', INK, 10); }
  }
  if (id === 7) badge(W / 2 + 280, 820, 'check', pop(t, at(7, "that's") + 0.1));
  if (id === 9) {
    const [px, py] = scr(C.chest);
    const blob = cx.createRadialGradient(px, py, 20, px, py, 260); blob.addColorStop(0, 'rgba(255,214,80,0.55)'); blob.addColorStop(1, 'rgba(255,214,80,0)');
    cx.fillStyle = blob; cx.fillRect(px - 300, py - 300, 600, 600);
    cx.textAlign = 'center'; stroked('SPOT FAT LOSS', px, py + 290, 84, '#ffffff', INK, 12);
    badge(px + 230, py + 230, 'cross', pop(t, at(9, "won't")), 70);
    cx.save(); cx.globalAlpha = clamp((t - at(9, "won't")) / 0.15); cx.strokeStyle = '#ef3340'; cx.lineWidth = 12; cx.beginPath(); cx.moveTo(px - 290, py + 290); cx.lineTo(px + 290, py + 276); cx.stroke(); cx.restore();
  }
  if (id === 11) {
    const rv = C.reveal; cx.textAlign = 'center';
    stroked('DAY 1', W * 0.3, 1560, 110, '#ffffff', INK, 14);
    const k = easeOutBack(clamp((t - rv + 0.05) / 0.25)); cx.save(); cx.translate(W * 0.72, 1560); cx.scale(k, k); stroked('DAY 30', 0, 0, 110, '#7dffb0', INK, 14); cx.restore();
    cx.font = '34px Cond'; cx.fillStyle = 'rgba(255,255,255,0.75)'; cx.fillText('ILLUSTRATION · RESULTS VARY', W / 2, 1830);
  }
  if (id === 13 || id === 14) {
    const t0 = LN[13].start; const k = easeOutBack(clamp((t - t0) / 0.3));
    cx.save(); cx.translate(W / 2, 1050); cx.scale(k, k); cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.beginPath(); cx.roundRect(-440, -330, 880, 700, 40); cx.fillStyle = 'rgba(10,12,30,0.82)'; cx.fill(); cx.lineWidth = 4; cx.strokeStyle = 'rgba(255,255,255,0.25)'; cx.stroke();
    const tb = at(13, 'heart') - 0.3, beat = Math.max(0, Math.sin(Math.max(0, t - tb) * 9.5)) ** 6;
    heart(0, -170, 1.2, t > tb ? beat : 0);
    const n = t < at(13, 'ninety') ? 0 : Math.round(96 * smooth(at(13, 'ninety'), at(13, 'ninety') + 0.45, t));
    stroked(`${n}%`, 0, 30, 230, '#ffd23f', INK, 16);
    stroked('FEWER HEART EVENTS', 0, 175, 62, '#ffffff', INK, 8);
    cx.font = '38px Cond'; cx.fillStyle = 'rgba(255,255,255,0.82)'; cx.fillText('40+ PUSH-UPS VS UNDER 10 · 1,104 MALE FIREFIGHTERS · 10 YEARS', 0, 250);
    cx.fillStyle = '#7dd3fc'; cx.fillText('YANG ET AL. 2019 · JAMA NETWORK OPEN · PMID 30768197', 0, 300);
    cx.restore();
    if (id === 14) { cx.textAlign = 'center'; stroked('ASSOCIATION, NOT CAUSE', W / 2, 1520, 64, '#ffffff', INK, 10); }
  }
  if (id === 15) {
    const k = easeOutBack(clamp((t - at(15, 'join') + 0.05) / 0.3));
    if (k > 0.01) { cx.save(); cx.translate(W / 2, 1700); cx.scale(k * 0.8, k * 0.8);
      cx.beginPath(); cx.arc(0, 0, 120, 0, Math.PI * 2); cx.fillStyle = '#1fd1b9'; cx.fill(); cx.lineWidth = 10; cx.strokeStyle = '#121426'; cx.stroke();
      cx.textAlign = 'center'; cx.textBaseline = 'middle'; stroked('30', 0, 8, 130, '#ffffff', '#121426', 12); cx.restore(); }
  }
  // ----- top text (on every shot) -----
  const cur = [...TEXT].reverse().find(([a]) => t >= a - 0.12);
  const pk = easeOutBack(clamp((t - cur[0] + 0.12 + (cur[0] === 0 ? 0.15 : 0)) / 0.18));
  cx.save(); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.translate(W / 2, 290); cx.scale(0.86 + 0.14 * pk, 0.86 + 0.14 * pk);
  stroked(cur[1], 0, -72, 74, '#ffffff', INK, 12);
  let size = 150; cx.font = `${size}px Cond`; const wd = cx.measureText(cur[2]).width; if (wd > W - 110) size *= (W - 110) / wd;
  stroked(cur[2], 0, 52, size, '#ffd23f', INK, 18);
  cx.restore();
  cx.textAlign = 'center'; cx.textBaseline = 'middle'; stroked('DAY 30 CLUB', W / 2, 118, 44, '#ffffff', 'rgba(8,10,24,0.9)', 8);
  // a 3-frame white flash on the Day 30 reveal
  if (id === 11) { const f = 1 - clamp((t - C.reveal) / 0.1); if (t >= C.reveal && f > 0) { cx.fillStyle = `rgba(255,255,255,${0.5 * f})`; cx.fillRect(0, 0, W, H); } }
}

window.ready = true;
window.renderFrame = (n, type = 'image/png') => { update(n); overlay(n / FPS); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
