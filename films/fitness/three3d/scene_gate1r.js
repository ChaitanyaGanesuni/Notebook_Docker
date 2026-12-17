// Gate 1 (realistic): 6 s, 30 fps, 1080x1920. Time comes ONLY from the frame number.
// A 0-2.2 s hook: the athlete standing, his body morphs Day 1 -> Day 30 while the calendar counts up.
// B 2.2-4.0 s form check: side view push-up, hips sag (red line + cross) -> fixed (green line + check).
// C 4.0-6.0 s: low front push-in on the chest, X-ray pectoralis major, ring, label, check.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadAthlete, pushup } from './athlete.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
export const W = 1080, H = 1920, FPS = 30, FRAMES = 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeOutBack = (k) => { const c = 1.7; k = clamp(k); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const env = await new RGBELoader().loadAsync('../assets/crossfit_gym_1k.hdr'); env.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = pmrem.fromEquirectangular(env).texture; scene.environmentIntensity = 1.0;
const bg = await new RGBELoader().loadAsync('../assets/crossfit_gym_4k.hdr'); bg.mapping = THREE.EquirectangularReflectionMapping;
const sky = new GroundedSkybox(bg, 1.6, 40); sky.position.y = 1.599; scene.add(sky);
const catcher = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.6 }));
catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; scene.add(catcher);
const key = new THREE.DirectionalLight(0xfff0dd, 2.4); key.position.set(1.5, 5, 3); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -1.5, near: 0.5, far: 14 }); scene.add(key); scene.add(key.target);
const rim = new THREE.DirectionalLight(0xc8dcff, 2.0); rim.position.set(-3, 3, -3); scene.add(rim);

const A = await loadAthlete(); scene.add(A.root);
const camera = new THREE.PerspectiveCamera(34, W / H, 0.05, 100);

// post: gentle bloom, then grade + vignette + film grain
const composer = new EffectComposer(renderer);
composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.22, 0.5, 0.92));
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t * 7.13) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      c.rgb = mix(vec3(dot(c.rgb, vec3(0.299, 0.587, 0.114))), c.rgb, 1.08);           // a touch more saturation
      c.rgb = c.rgb * vec3(1.02, 1.0, 0.97);                                              // warm
      float v = smoothstep(1.05, 0.35, length((vUv - 0.5) * vec2(0.9, 1.25))); c.rgb *= mix(0.7, 1.0, v);
      c.rgb += (h(vUv * 1000.0) - 0.5) * 0.025; gl_FragColor = c; }` });
composer.addPass(grade);
composer.addPass(new OutputPass());

// ---------- timeline ----------
const SHOTS = [[0, 2.2, 'A'], [2.2, 4.0, 'B'], [4.0, 6.01, 'C']];
const TEXT = [[0.0, 'WHAT HAPPENS IF YOU DO', '100 PUSH-UPS A DAY?'], [2.2, "DON'T LET YOUR", 'HIPS SAG'], [4.0, 'PUSH-UPS BUILD YOUR', 'CHEST']];
const rep = (t, T, ph = 0) => { const u = (((t + ph) / T) % 1 + 1) % 1; return u < 0.12 ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * 2 * (u - 0.12) / 0.88); };
function cam(p0, p1, a0, a1, k, fov) {
  camera.position.lerpVectors(V(...p0), V(...p1), k); camera.lookAt(V(...a0).lerp(V(...a1), k));
  camera.fov = fov; camera.updateProjectionMatrix();
}
let callouts = {};
function stand(t) {
  A.reset();
  const breathe = 0.5 + 0.5 * Math.sin(t * 2.4);
  for (const s of ['L', 'R']) {
    const sh = A.rest['upperarm01.' + s], sg = s === 'L' ? 1 : -1;
    A.aim('upperarm01.' + s, 'lowerarm01.' + s, sh.clone().add(V(sg * (0.07 + 0.01 * breathe), -0.3, 0.03)));
    const el = A.world('lowerarm01.' + s);
    A.aim('lowerarm01.' + s, 'wrist.' + s, el.clone().add(V(sg * 0.02, -0.29, 0.06)));
  }
  A.bone('root').rotation.y = -0.35 + 0.04 * Math.sin(t * 0.9);
  A.aim2('neck01', 'head', V(0.18, 1, 0.05).normalize(), V(0, 0, 1), V(0.55, 0.02, 1));
  A.root.updateMatrixWorld(true);
}

export function update(frame) {
  const t = frame / FPS;
  const [s0, s1, shot] = SHOTS.find(([a, b]) => t >= a && t < b); const u = (t - s0) / (s1 - s0);
  const U = A.skin.userData.U;
  callouts = { shot, t };
  if (shot === 'A') {
    const day = smooth(0.5, 2.0, t);
    A.setDay(day); U.tan.value = 0.12 + 0.14 * day; U.sweat.value = 0.3 * day; U.xk.value = 0;
    stand(t);
    cam([0.7, 1.45, 4.3], [0.45, 1.42, 3.5], [0.0, 1.22, 0], [0.0, 1.28, 0], smooth(0, 1, u), 36);
    callouts.day = 1 + Math.round(29 * smooth(0.45, 2.0, t));
  } else if (shot === 'B') {
    A.setDay(1); U.tan.value = 0.26; U.sweat.value = 0.4; U.xk.value = 0;
    const sag = 1 - smooth(3.05, 3.3, t);
    pushup(A, { k: 0.05, sag, look: 0.25 });
    cam([0.9, 0.75, 5.0], [0.92, 0.72, 4.6], [0.9, 0.5, 0], [0.92, 0.5, 0], smooth(0, 1, u), 46);
    callouts.sag = sag;
    callouts.ank = A.world('foot.R'); callouts.sh = A.world('upperarm01.R'); callouts.hip = A.world('upperleg01.R');
  } else {
    A.setDay(1); U.tan.value = 0.26; U.sweat.value = 0.55;
    const k = rep(t - 4.0, 2.0, 1.0);
    pushup(A, { k: 0.1 + 0.45 * k, look: 0.35 });
    U.xk.value = smooth(4.25, 4.6, t);
    const pk = smooth(0, 1, u);
    cam([3.4, 0.26, 0.62], [2.95, 0.24, 0.55], [1.3, 0.45, 0], [1.3, 0.43, 0], pk, lerp(36, 32, pk));
    // the athlete's right pec, a little below the shoulder, for the ring and label
    { const sp = A.world('spine02'), sh = A.world('upperarm01.R'); callouts.chest = sp.clone().lerp(sh, 0.6).add(V(0.03, -0.1, 0.0)); }
  }
  key.target.position.copy(A.world('spine03'));
  grade.uniforms.t.value = frame;
  composer.render();
}

// ---------- 2D overlay ----------
const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
const cx = comp.getContext('2d');
const scr = (p) => { const v = p.clone().project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
function stroked(text, x, y, size, fill, stroke = 'rgba(8,10,24,0.95)', lw = 14) {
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
const pop = (t, t0, t1 = 99) => easeOutBack(clamp((t - t0) / 0.22)) * (1 - clamp((t - t1) / 0.12));
function calendar(x, y, day, t) {
  cx.save(); cx.translate(x, y);
  cx.shadowColor = 'rgba(0,0,0,0.5)'; cx.shadowBlur = 30; cx.shadowOffsetY = 10;
  cx.beginPath(); cx.roundRect(-95, -100, 190, 205, 22); cx.fillStyle = '#ffffff'; cx.fill(); cx.shadowColor = 'transparent';
  cx.beginPath(); cx.roundRect(-95, -100, 190, 56, [22, 22, 0, 0]); cx.fillStyle = '#ff5d6c'; cx.fill();
  for (const rx of [-45, 45]) { cx.beginPath(); cx.roundRect(rx - 8, -118, 16, 40, 8); cx.fillStyle = '#2a2f45'; cx.fill(); }
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.font = '44px Cond'; cx.fillStyle = '#fff'; cx.fillText('DAY', 0, -70);
  const tick = (t * 30) % 1; // a page bump each time the number changes
  cx.font = '128px Cond'; cx.fillStyle = day >= 30 ? '#12a893' : '#141a33'; cx.fillText(String(day), 0, 34);
  cx.restore();
}
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  const g = cx.createLinearGradient(0, 0, 0, 560); g.addColorStop(0, 'rgba(6,8,20,0.62)'); g.addColorStop(1, 'rgba(6,8,20,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, 560);
  const { shot } = callouts;
  // top text
  const cur = [...TEXT].reverse().find(([a]) => t >= a);
  const pk = easeOutBack(clamp((t - cur[0] + (cur[0] === 0 ? 0.15 : 0)) / 0.18));
  cx.save(); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.translate(W / 2, 290); cx.scale(0.86 + 0.14 * pk, 0.86 + 0.14 * pk);
  stroked(cur[1], 0, -72, 74, '#ffffff', 'rgba(8,10,24,0.95)', 12);
  let size = 150; cx.font = `${size}px Cond`; const wd = cx.measureText(cur[2]).width; if (wd > W - 110) size *= (W - 110) / wd;
  stroked(cur[2], 0, 52, size, '#ffd23f', 'rgba(8,10,24,0.95)', 18);
  cx.restore();
  // brand chip
  cx.textAlign = 'center'; cx.textBaseline = 'middle'; stroked('DAY 30 CLUB', W / 2, 118, 44, '#ffffff', 'rgba(8,10,24,0.9)', 8);
  if (shot === 'A') {
    const k = easeOutBack(clamp((t + 0.2) / 0.3));
    cx.save(); cx.translate(185, 560); cx.scale(k, k); calendar(0, 0, callouts.day, t); cx.restore();
    // Day 1 / Day 30 tag under the calendar
    cx.textAlign = 'center'; stroked(callouts.day >= 30 ? 'DAY 30' : 'DAY 1', 185, 720, 58, callouts.day >= 30 ? '#7dffb0' : '#ffffff', 'rgba(8,10,24,0.9)', 10);
  }
  if (shot === 'B') {
    // body line from ankle to shoulder: dashed, red while sagging, green when straight
    const [ax, ay] = scr(callouts.ank), [sx, sy] = scr(callouts.sh);
    const ok = t >= 3.25;
    cx.save(); cx.setLineDash([26, 18]); cx.lineDashOffset = -t * 80; cx.lineCap = 'round';
    cx.lineWidth = 12; cx.strokeStyle = 'rgba(0,0,0,0.35)'; cx.beginPath(); cx.moveTo(ax, ay + 4); cx.lineTo(sx, sy + 4); cx.stroke();
    cx.lineWidth = 9; cx.strokeStyle = ok ? '#22c55e' : '#ef3340'; cx.globalAlpha = clamp((t - 2.3) / 0.15);
    cx.beginPath(); cx.moveTo(ax, ay); cx.lineTo(sx, sy); cx.stroke(); cx.restore();
    const [hx, hy] = scr(callouts.hip);
    badge(hx, hy - 210, 'cross', pop(t, 2.45, 3.1));
    badge(hx, hy - 210, 'check', pop(t, 3.3));
  }
  if (shot === 'C') {
    const [px, py] = scr(callouts.chest);
    const rk = easeOutBack(clamp((t - 4.45) / 0.3));
    if (rk > 0.01) {
      cx.save(); cx.translate(px, py); cx.rotate(t * 0.5); cx.scale(rk, rk);
      cx.setLineDash([22, 16]); cx.lineWidth = 8; cx.strokeStyle = 'rgba(255,255,255,0.92)'; cx.beginPath(); cx.arc(0, 0, 150, 0, Math.PI * 2); cx.stroke(); cx.restore();
      // label with a leader line
      const a = clamp((t - 4.7) / 0.2);
      cx.save(); cx.globalAlpha = a; cx.strokeStyle = '#fff'; cx.lineWidth = 5; cx.beginPath(); const lx = Math.max(60, Math.min(W - 560, px - 250)), ly = py + 330;
      cx.moveTo(px - 60, py + 140); cx.lineTo(lx + 250, ly - 40); cx.stroke();
      cx.textAlign = 'left'; stroked('PECTORALIS MAJOR', lx, ly, 70, '#ffffff', 'rgba(8,10,24,0.9)', 10);
      cx.font = '40px Cond'; stroked('YOUR MAIN CHEST MUSCLE', lx, ly + 58, 40, '#ffd23f', 'rgba(8,10,24,0.9)', 8); cx.restore();
      badge(px + 175, py - 140, 'check', pop(t, 5.1), 58);
    }
  }
}

window.ready = true;
window.renderFrame = (n, type = 'image/png') => { update(n); overlay(n / FPS); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
