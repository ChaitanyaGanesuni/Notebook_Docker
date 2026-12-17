// Gate 1 character test: 4 s, 30 fps, 1080x1920. Time comes ONLY from the frame number.
import * as THREE from 'three';
import { makeLiver, makeCan, makeBrain, rng, clamp, lerp, smooth, easeOutBack, toon, INK } from './cast.js';

export const W = 1080, H = 1920, FPS = 30, FRAMES = 120;

const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
// background: night-violet gradient (the series' night palette)
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#2a1450'); g.addColorStop(0.55, '#4b1d5e'); g.addColorStop(1, '#1d0b2c');
  x.fillStyle = g; x.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
}
scene.fog = new THREE.Fog(0x3d1957, 14, 32);

const camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 100);
camera.setViewOffset(W, H, 0, H * 0.1, W, H);

// lights: warm key with soft shadow, violet fill, cyan rim from behind
scene.add(new THREE.HemisphereLight(0xc9b6ff, 0x2a0f35, 1.1));
const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
key.position.set(3.5, 7, 6); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0006;
Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 25 });
scene.add(key);
const rim = new THREE.DirectionalLight(0x7fe8ff, 1.6); rim.position.set(-4, 3, -6); scene.add(rim);

// floor: soft tissue stage that only shows shadows + a warm pool of light
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.38, color: 0x12001c }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
{
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,150,190,0.55)'); g.addColorStop(1, 'rgba(255,150,190,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.002; scene.add(pool);
}

// floating red blood cells in the distance (deterministic placement)
const cells = [];
{
  const R = rng(7);
  const geo = new THREE.TorusGeometry(0.32, 0.17, 16, 32);
  const mat = toon(0xd2384f, { rim: 0.25 });
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(geo, mat);
    const side = i % 2 ? 1 : -1;
    m.position.set(side * (2.6 + R() * 6), 0.6 + R() * 6, -3 - R() * 11);
    m.rotation.set(R() * 6, R() * 6, R() * 6);
    m.userData = { p0: m.position.clone(), sp: 0.2 + R() * 0.5, ph: R() * 6, rs: (R() - 0.5) * 0.8 };
    scene.add(m); cells.push(m);
  }
}

// cast
const liver = makeLiver(); liver.root.position.set(-0.35, 0, 0); liver.root.scale.setScalar(1.0); liver.root.rotation.y = 0.18; scene.add(liver.root);
const can = makeCan(); can.root.position.set(0.95, 0, 1.7); can.root.scale.setScalar(0.72); can.root.rotation.y = -0.35; scene.add(can.root);
const brain = makeBrain(); brain.root.position.set(0.3, 2.2, -1.0); brain.root.scale.setScalar(0.72); scene.add(brain.root);

// liver's head-lamp beam (no shadow: cheap)
const beam = new THREE.SpotLight(0xfff2b0, 18, 8, 0.38, 0.6, 1.2);
liver.lamp.add(beam); beam.position.set(0, 0, 0.05); beam.target.position.set(0, -0.3, 2); liver.lamp.add(beam.target);

// fizz: instanced droplets bursting from the opening
const FIZZ = 160;
const fizzGeo = new THREE.SphereGeometry(0.03, 10, 8);
const fizz = new THREE.InstancedMesh(fizzGeo, new THREE.MeshBasicMaterial({ color: 0xe6ffc8, transparent: true, opacity: 0.9 }), FIZZ);
scene.add(fizz);
const fizzSeed = []; { const R = rng(11); for (let i = 0; i < FIZZ; i++) fizzSeed.push({ t0: -0.3 + R() * 1.0, vx: (R() - 0.5) * 1.2, vy: 1.6 + R() * 2.2, vz: (R() - 0.5) * 1.2, s: 0.4 + R() * 1.0 }); }
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

// camera keyframes: [t, position, target, fov]
const CAM = [
  [0.0, [1.45, 2.75, 4.5], [0.95, 1.85, 1.7], 32],    // can mid-crack: face, tab and spray in one frame
  [0.95, [1.4, 2.35, 5.3], [0.85, 1.55, 1.5], 33],
  [1.85, [-1.0, 1.9, 10.2], [-0.2, 1.15, 0.4], 34],   // pull back + orbit: reveal the liver
  [4.0, [0.6, 2.5, 11.0], [0.1, 1.35, 0.0], 34],    // crane up: brain joins, all three clear of captions
];
function camAt(t) {
  let i = 0; while (i < CAM.length - 2 && t > CAM[i + 1][0]) i++;
  const [t0, p0, a0, f0] = CAM[i], [t1, p1, a1, f1] = CAM[i + 1];
  const k = smooth(0, 1, (t - t0) / (t1 - t0));
  camera.position.set(lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), lerp(p0[2], p1[2], k));
  const tg = new THREE.Vector3(lerp(a0[0], a1[0], k), lerp(a0[1], a1[1], k), lerp(a0[2], a1[2], k));
  // a little hand-held drift, deterministic
  camera.position.x += 0.02 * Math.sin(t * 2.1); camera.position.y += 0.015 * Math.sin(t * 2.9 + 1);
  camera.fov = lerp(f0, f1, k); camera.updateProjectionMatrix();
  camera.lookAt(tg);
}

// a fake syllable track for the test (Short #1 uses audio/words.json + the voice's loudness)
const TALK = [[1.55, 2.25, 'A O E A'], [2.75, 3.75, 'E A M O A E']];
function liverMouth(t) {
  for (const [a, b, seq] of TALK) if (t >= a && t < b) {
    const syl = seq.split(' '); const u = (t - a) / (b - a) * syl.length; const i = Math.floor(u), f = u - i;
    const env = Math.sin(Math.PI * f);
    const shapes = { A: [0.85, 0.95], O: [0.7, 0.6], E: [0.4, 1.25], M: [0.05, 0.9] };
    const [o, w] = shapes[syl[i]];
    return { open: 0.08 + (o - 0.08) * env, wide: lerp(1, w, env) };
  }
  return null;
}
const blinkAt = (t, times) => { let b = 0; for (const x of times) { const d = (t - x) / 0.13; if (d > 0 && d < 1) b = Math.max(b, Math.sin(Math.PI * d)); } return b; };

export function update(frame) {
  const t = frame / FPS;
  camAt(t);
  // ---- can: tab snaps open on frame 0, villain grin, laugh bounce ----
  const crack = easeOutBack(clamp((t + 0.08) / 0.22));
  can.tab.rotation.x = -1.25 * crack;
  const canBounce = t < 0.5 ? 0.12 * Math.sin(t * 40) * Math.exp(-t * 6) : 0;
  const laugh = t > 2.7 ? Math.abs(Math.sin((t - 2.7) * 14)) * smooth(2.7, 2.9, t) * (1 - smooth(3.7, 3.95, t)) : 0;
  can.setSquash(canBounce + 0.06 * laugh - 0.03);
  can.root.position.y = 0.06 * laugh;
  can.face({ viseme: laugh > 0 ? undefined : 'grin', open: laugh > 0 ? 0.35 + 0.5 * laugh : undefined, wide: laugh > 0 ? 1.35 : undefined,
    brow: 0.42, browY: -0.03, lx: t < 1.4 ? 0.1 : -0.55, ly: t < 1.4 ? 0.35 : 0.1, blink: blinkAt(t, [1.9]) });
  can.arms[0].rotation.z = -0.4 - 0.5 * smooth(0.3, 0.8, t) + 0.25 * laugh;
  can.arms[1].rotation.z = 0.4 + 1.9 * smooth(0.0, 0.5, t) - 0.3 * laugh;   // raises the can-hand: "cheers"
  can.root.rotation.z = 0.05 * laugh * Math.sin(t * 9);

  // ---- fizz ----
  const top = new THREE.Vector3(0, 2.4, -0.2); can.body.localToWorld(top);
  fizzSeed.forEach((d, i) => {
    const age = t - d.t0;
    if (age < 0 || age > 1.1) { _m.makeScale(0, 0, 0); fizz.setMatrixAt(i, _m); return; }
    _p.set(top.x + d.vx * age * 0.7, top.y + d.vy * age - 3.6 * age * age, top.z + d.vz * age * 0.7);
    const sc = d.s * (1 - age / 1.1);
    _s.set(sc, sc, sc); _m.compose(_p, _q, _s); fizz.setMatrixAt(i, _m);
  });
  fizz.instanceMatrix.needsUpdate = true;

  // ---- liver: startled hop (anticipation squash -> stretch -> land), shocked face, then talks ----
  const hopT = (t - 1.05) / 0.55;
  let sq = 0, y = 0;
  if (t > 0.85 && t < 1.05) sq = -0.22 * smooth(0.85, 1.05, t);                       // anticipate
  else if (hopT >= 0 && hopT < 1) { y = 0.75 * Math.sin(Math.PI * hopT); sq = 0.22 * Math.cos(Math.PI * hopT) * (hopT < 0.5 ? 1 : 0.4); }
  else if (t >= 1.6 && t < 2.0) sq = -0.18 * Math.exp(-(t - 1.6) * 9) * Math.cos((t - 1.6) * 30);  // land + jiggle
  const breathe = 0.02 * Math.sin(t * 3.2);
  liver.setSquash(sq + breathe); liver.root.position.y = 0.08 + y;
  const talk = liverMouth(t);
  const shocked = t > 1.0 && t < 1.6;
  liver.face({
    ...(talk || (shocked ? { viseme: 'shock' } : { viseme: 'rest' })),
    pupil: shocked ? 0.7 : 1, lid: t < 0.95 ? 0.35 : 0, blink: blinkAt(t, [0.45, 2.5, 3.85]),
    brow: shocked ? -0.25 : (t > 2.6 ? 0.18 : -0.05), browY: shocked ? 0.09 : 0,
    lx: t < 2.6 ? 0.55 : 0.15, ly: t < 2.6 ? 0.1 : 0.0,
  });
  liver.arms[0].rotation.z = -0.5 - (shocked ? 1.4 : 0) - (t > 2.75 ? 0.6 + 0.25 * Math.sin(t * 8) : 0);
  liver.arms[1].rotation.z = 0.5 + (shocked ? 1.4 : 0) + (t > 1.6 && t < 2.6 ? 1.2 * smooth(1.6, 1.9, t) : 0);   // points at the can
  liver.arms[1].rotation.x = t > 1.6 && t < 2.6 ? -0.9 : 0;
  liver.root.rotation.y = 0.18 + 0.25 * smooth(1.6, 2.0, t) - 0.25 * smooth(2.6, 3.0, t);

  // ---- brain: drifts in from above, sleepy lids, slow blink, yawn ----
  const bIn = smooth(1.7, 2.6, t);
  brain.root.position.y = lerp(4.6, 2.15, bIn) + 0.06 * Math.sin(t * 2.4);
  brain.root.rotation.z = 0.08 * Math.sin(t * 1.7);
  const yawn = smooth(3.0, 3.4, t) * (1 - smooth(3.7, 4.0, t));
  brain.setSquash(0.08 * yawn + 0.02 * Math.sin(t * 2.4));
  brain.face({ lid: 0.42 + 0.35 * yawn, blink: blinkAt(t, [2.7]), open: 0.08 + 0.9 * yawn, wide: lerp(1, 0.75, yawn), lx: -0.3, ly: -0.2 });

  // ---- background cells drift ----
  for (const m of cells) {
    const u = m.userData;
    m.position.y = u.p0.y + 0.25 * Math.sin(t * u.sp + u.ph);
    m.position.x = u.p0.x + 0.15 * Math.cos(t * u.sp * 0.8 + u.ph);
    m.rotation.x += 0; m.rotation.y = u.ph + t * u.rs;
  }
  renderer.render(scene, camera);
}

// ---------- 2D overlay: badges, top text, captions (toon-short rules) ----------
const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
const cx = comp.getContext('2d');
function rrect(x, y, w, h, r) { cx.beginPath(); cx.roundRect(x, y, w, h, r); }
const CAPS = [ // test caption track: [start, end, word]
  [1.55, 1.95, 'MIDNIGHT'], [1.95, 2.25, 'ENERGY'], [2.25, 2.7, 'DRINK?'],
  [2.75, 3.0, "I'M"], [3.0, 3.2, 'YOUR'], [3.2, 3.9, 'LIVER.'],
];
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  // gentle vignette
  const v = cx.createRadialGradient(W / 2, H * 0.42, H * 0.25, W / 2, H * 0.5, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(8,0,16,0.5)');
  cx.fillStyle = v; cx.fillRect(0, 0, W, H);
  // corner badge
  cx.font = '44px Cond'; cx.textBaseline = 'middle';
  rrect(40, 70, cx.measureText('INSIDE YOU · #1').width + 44, 74, 18); cx.fillStyle = 'rgba(20,6,30,0.78)'; cx.fill();
  cx.fillStyle = '#fff'; cx.fillText('INSIDE YOU · #1', 62, 109);
  // clock badge (white flash when it ticks; here it is set once)
  cx.font = '58px Cond';
  const ck = '12:00 AM', cw = cx.measureText(ck).width + 60;
  rrect(W - 40 - cw, 62, cw, 90, 22); cx.fillStyle = '#ffd400'; cx.fill();
  cx.lineWidth = 6; cx.strokeStyle = '#1b1024'; cx.stroke();
  cx.fillStyle = '#1b1024'; cx.fillText(ck, W - 40 - cw + 30, 109);
  // top text for the first 2 s (different words from the voice, last line in a yellow box)
  if (t < 2.0) {
    const a = clamp(t / 0.12) * (1 - smooth(1.85, 2.0, t));
    cx.globalAlpha = a; cx.textAlign = 'center';
    cx.font = '120px Cond';
    cx.lineWidth = 16; cx.strokeStyle = '#1b1024'; cx.strokeText('CAN: 1', W / 2, 300);
    cx.fillStyle = '#fff'; cx.fillText('CAN: 1', W / 2, 300);
    const s2 = 'SLEEP: ?', w2 = cx.measureText(s2).width + 60;
    rrect(W / 2 - w2 / 2, 360, w2, 140, 20); cx.fillStyle = '#ffd400'; cx.fill(); cx.lineWidth = 8; cx.stroke();
    cx.fillStyle = '#1b1024'; cx.fillText(s2, W / 2, 432);
    cx.globalAlpha = 1; cx.textAlign = 'left';
  }
  // captions at 68% of the height: up to 3 words, current word yellow, pop-in
  const cur = CAPS.findIndex(([a, b]) => t >= a && t < b);
  if (cur >= 0) {
    const g0 = Math.floor(cur / 3) * 3, words = CAPS.slice(g0, g0 + 3).filter(([a]) => a <= t + 1e-6);
    cx.font = '128px Cond'; cx.textAlign = 'left';
    const gap = 30, ws = words.map(w => cx.measureText(w[2]).width);
    let total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1);
    const scale = total > W - 120 ? (W - 120) / total : 1;
    cx.save(); cx.translate(W / 2, H * 0.68); cx.scale(scale, scale);
    let x = -total / 2;
    words.forEach((w, i) => {
      const isCur = g0 + i === cur, pop = isCur ? easeOutBack(clamp((t - w[0]) / 0.12)) : 1;
      cx.save(); cx.translate(x + ws[i] / 2, 0); cx.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
      cx.lineJoin = 'round'; cx.lineWidth = 22; cx.strokeStyle = '#1b1024'; cx.strokeText(w[2], -ws[i] / 2, 0);
      cx.fillStyle = isCur ? '#ffd400' : '#ffffff'; cx.fillText(w[2], -ws[i] / 2, 0);
      cx.restore(); x += ws[i] + gap;
    });
    cx.restore();
  }
}

window.ready = (async () => {
  const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f);
  return true;
})();
window.renderFrame = (n, type = 'image/png') => { update(n); overlay(n / FPS); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
document.body.appendChild(comp); comp.style.width = '270px';
