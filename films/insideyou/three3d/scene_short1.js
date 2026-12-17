// Inside You #1 (energy drink), three.js. Every action is keyed to real word times in audio/align.json.
// Time comes only from the frame number: renderFrame(n) -> t = n / 30.
import * as THREE from 'three';
import { makeLiver, makeCan, makeBrain, rng, clamp, lerp, smooth, easeOutBack, toon, mesh } from './cast.js';
import { makeSleeper, makeAlarm, makePill, makeCaffeine, makeMallet, makeHand } from './props.js';

const PROJ = '/01-energy-drink-3d/';
const A = await (await fetch(PROJ + 'audio/align.json')).json();
const ENV = (await (await fetch(PROJ + 'audio/env.json')).json()).env;
const SCRIPT = await (await fetch(PROJ + 'script.json')).json();
export const W = 1080, H = 1920, FPS = 30;
const FRAMES = Math.round(A.total * FPS);

const LN = (i) => A.lines[i - 1];
const L = (i) => LN(i).start;
const WD = (i, w, which = 'start') => { const x = LN(i).words.find(q => q.w.replace(/[".,?!:…]/g, '').toLowerCase() === w); if (!x) throw new Error('no word ' + w + ' in line ' + i); return x[which]; };

// ---------------- renderer, scene, lights ----------------
const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
function gradTex(stops) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 512);
  stops.forEach(([k, col]) => g.addColorStop(k, col)); x.fillStyle = g; x.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const BG_IN = gradTex([[0, '#2a1450'], [0.55, '#4b1d5e'], [1, '#1d0b2c']]);       // inside the body: night violet
const BG_BED = gradTex([[0, '#141a46'], [0.6, '#2b2263'], [1, '#120c2a']]);      // your bedroom: night blue
scene.fog = new THREE.Fog(0x3d1957, 14, 32);
const camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 100);
camera.setViewOffset(W, H, 0, H * 0.1, W, H);
scene.add(new THREE.HemisphereLight(0xc9b6ff, 0x2a0f35, 1.1));
const key = new THREE.DirectionalLight(0xfff0dc, 2.6); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0006;
Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 25 });
scene.add(key); scene.add(key.target);
const rim = new THREE.DirectionalLight(0x7fe8ff, 1.6); rim.position.set(-4, 3, -6); scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 60), new THREE.ShadowMaterial({ opacity: 0.38, color: 0x12001c }));
floor.rotation.x = -Math.PI / 2; floor.position.x = 15; floor.receiveShadow = true; scene.add(floor);
function pool(x, z, s, col) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d');
  const g = q.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  q.fillStyle = g; q.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.002, z); scene.add(m);
}
pool(0, 0, 9, 'rgba(255,150,190,0.55)');

// ---------------- stage A: inside you ----------------
const liver = makeLiver(); liver.root.position.set(-0.35, 0.08, 0); liver.root.rotation.y = 0.18; scene.add(liver.root);
const can = makeCan(); can.root.position.set(0.95, 0, 1.7); can.root.scale.setScalar(0.72); can.root.rotation.y = -0.35; scene.add(can.root);
const brain = makeBrain(); brain.root.position.set(0.3, 2.15, -1.0); brain.root.scale.setScalar(0.72); scene.add(brain.root);
const beam = new THREE.SpotLight(0xfff2b0, 0, 8, 0.4, 0.6, 1.2); liver.lamp.add(beam); beam.position.set(0, 0, 0.05); beam.target.position.set(0, -0.4, 2); liver.lamp.add(beam.target);
const mallet = makeMallet(); liver.arms[1].userData.hand.add(mallet); mallet.rotation.set(0, 0, -0.3); mallet.scale.setScalar(1.4);
const mols = [[-0.05, 0.25, 1.15, 0.55, 0.4], [0.55, 0.22, 0.95, 0.45, -0.5], [-0.9, 0.2, 1.3, 0.4, 0.9]].map(([x, y, z, s, r]) => {
  const m = makeCaffeine(s); m.group.position.set(x, y, z); m.group.rotation.set(-1.2, 0, r); scene.add(m.group); return m; });
const drops = []; { const R = rng(23); for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), toon(0x9fe3ff, { rim: 0.5 })); d.scale.set(0.8, 1.3, 0.8); scene.add(d); drops.push({ m: d, ph: R(), x: (R() - 0.5) * 0.9 }); } }
const hand = makeHand(); hand.scale.setScalar(0.9); scene.add(hand);
// background blood cells
const cells = []; {
  const R = rng(7), geo = new THREE.TorusGeometry(0.32, 0.17, 16, 32), mat = toon(0xd2384f, { rim: 0.25 });
  for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(geo, mat); const side = i % 2 ? 1 : -1;
    m.position.set(side * (2.6 + R() * 6), 0.6 + R() * 6, -3 - R() * 11); m.rotation.set(R() * 6, R() * 6, R() * 6);
    m.userData = { p0: m.position.clone(), sp: 0.2 + R() * 0.5, ph: R() * 6, rs: (R() - 0.5) * 0.8 }; scene.add(m); cells.push(m); }
}
// fizz
const FIZZ = 160, fizz = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: 0xe6ffc8, transparent: true, opacity: 0.9 }), FIZZ); scene.add(fizz);
const fizzSeed = []; { const R = rng(11); for (let i = 0; i < FIZZ; i++) fizzSeed.push({ t0: -0.3 + R() * 1.0, vx: (R() - 0.5) * 1.2, vy: 1.6 + R() * 2.2, vz: (R() - 0.5) * 1.2, s: 0.4 + R() * 1.0 }); }
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

// ---------------- stage B: your bedroom (x = 30) ----------------
const BX = 30;
const bedroom = new THREE.Group(); bedroom.position.x = BX; scene.add(bedroom);
const you = makeSleeper(); bedroom.add(you.group);
const stand = mesh(new THREE.BoxGeometry(0.95, 0.82, 0.85), toon(0x8a5a3a, { rim: 0.2 }), { th: 0.025 }); stand.position.set(1.95, 0.41, -1.3); bedroom.add(stand);
const alarm = makeAlarm(); alarm.group.position.set(1.95, 0.82, -1.35); alarm.group.rotation.y = -0.5; alarm.group.scale.setScalar(0.75); bedroom.add(alarm.group);
const pill = makePill(); pill.scale.setScalar(0.9); bedroom.add(pill);
{ // back wall with a window and the moon
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), toon(0x2a2466, { rim: 0 })); wall.position.set(0, 4, -3.2); wall.receiveShadow = true; bedroom.add(wall);
  const win = mesh(new THREE.BoxGeometry(1.8, 1.4, 0.08), new THREE.MeshBasicMaterial({ color: 0x0e1640 }), { th: 0.04 }); win.position.set(-1.9, 3.0, -3.15); bedroom.add(win);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.28, 32), new THREE.MeshBasicMaterial({ color: 0xfff4c8 })); moon.position.set(-1.6, 3.2, -3.1); bedroom.add(moon);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.4, 0.1), toon(0x8a5a3a)); bar.position.set(-1.9, 3.0, -3.1); bedroom.add(bar);
}
pool(BX, 0, 8, 'rgba(150,170,255,0.35)');

// ---------------- shots: [start, end, stage, camA, camB, ease] (cam = [pos, target, fov] in stage coords) ----------------
const CAM0 = [[1.45, 2.75, 4.5], [0.95, 1.85, 1.7], 32];
const SH = [
  { a: 0, b: L(2), st: 'A', c: [CAM0, [[1.55, 2.25, 5.9], [0.75, 1.5, 1.4], 33]] },
  { a: L(2), b: L(3), st: 'A', c: [[[-0.6, 2.2, 9.2], [-0.4, 1.55, 0.2], 32], [[-0.2, 2.6, 10.2], [0.0, 1.9, -0.2], 34]] },
  { a: L(3), b: L(4), st: 'A', whip: true, c: [[[0.55, 2.9, 5.0], [0.3, 2.45, -1.0], 32], [[1.3, 2.5, 8.2], [0.55, 1.8, 0.2], 34]], k: [L(3), WD(3, 'blocked') - 0.15, WD(3, 'blocked') + 0.25] },
  { a: L(4), b: WD(4, "i'm") - 0.05, st: 'B', whip: true, c: [[[1.9, 4.4, 2.9], [0.1, 1.45, -1.0], 33], [[1.6, 4.0, 2.3], [0.1, 1.45, -1.05], 31]] },
  { a: WD(4, "i'm") - 0.05, b: L(5), st: 'A', c: [[[-0.5, 2.0, 7.8], [-0.25, 1.0, 0.5], 33], [[0.0, 1.8, 7.0], [-0.15, 0.95, 0.6], 32]] },
  { a: L(5), b: L(6), st: 'B', c: [[[3.4, 5.4, 6.8], [0.5, 2.75, -0.6], 37], [[3.0, 5.0, 6.0], [0.45, 2.65, -0.6], 36]] },
  { a: L(6), b: L(7), st: 'B', c: [[[1.1, 4.9, 3.1], [0.0, 1.65, -1.2], 30], [[1.0, 4.6, 2.7], [0.0, 1.65, -1.2], 28]] },
  { a: L(7), b: WD(7, 'still') - 0.05, st: 'B', whip: true, c: [[[3.4, 3.4, 4.4], [0.55, 1.35, -1.2], 37], [[3.0, 3.1, 3.7], [0.75, 1.3, -1.2], 34]] },
  { a: WD(7, 'still') - 0.05, b: L(8), st: 'A', c: [[[0.4, 2.1, 8.0], [-0.3, 1.2, 0.2], 33], [[0.1, 1.9, 7.2], [-0.3, 1.15, 0.2], 32]] },
  { a: L(8), b: WD(8, 'so') - 0.05, st: 'B', whip: true, c: [[[1.5, 3.9, 2.6], [0.0, 1.55, -1.1], 32], [[1.2, 3.6, 2.0], [0.0, 1.55, -1.15], 30]] },
  { a: WD(8, 'so') - 0.05, b: A.total + 1, st: 'A', whip: true, c: [[[2.6, 2.6, 7.4], [1.0, 1.6, 1.4], 34], CAM0], end: A.total - 1 / FPS },
];
const shotAt = (t) => SH.findIndex(s => t >= s.a && t < s.b);
function camFor(s, t) {
  const tEnd = s.end ?? s.b; let k = smooth(s.a, tEnd, t);
  if (s.k) { // three-point: hold the first framing until k[1], then move to the second by k[2]
    k = smooth(s.k[1], s.k[2], t) * 0.85 + smooth(s.a, s.b, t) * 0.15; }
  const [p0, a0, f0] = s.c[0], [p1, a1, f1] = s.c[1], ox = s.st === 'B' ? BX : 0;
  const pos = new THREE.Vector3(lerp(p0[0], p1[0], k) + ox, lerp(p0[1], p1[1], k), lerp(p0[2], p1[2], k));
  const tg = new THREE.Vector3(lerp(a0[0], a1[0], k) + ox, lerp(a0[1], a1[1], k), lerp(a0[2], a1[2], k));
  return { pos, tg, fov: lerp(f0, f1, k) };
}
// camera shake impulses (stamps)
const SHAKES = [WD(1, 'half'), WD(3, 'blocked'), WD(5, 'cut'), WD(6, 'notice') + 0.12, WD(4, 'breaking'), WD(4, 'down')];
const shake = (t) => SHAKES.reduce((a, s) => { const d = t - s; return d >= 0 && d < 0.35 ? a + Math.exp(-d * 14) * 0.06 : a; }, 0);
function whipAmt(t) {     // around whip cuts: 0..1
  let a = 0; for (const s of SH) if (s.whip) { const d = t - s.a; if (d > -0.12 && d < 0.14) a = Math.max(a, 1 - Math.abs(d) / (d < 0 ? 0.12 : 0.14)); } return a;
}
function whipSide(t) { for (const s of SH) if (s.whip && t - s.a > -0.12 && t - s.a < 0.14) return t < s.a ? 1 : -1; return 0; }

// ---------------- mouth shapes from the word under the voice ----------------
function wordAt(t) { for (const l of A.lines) for (const w of l.words) if (t >= w.start && t < w.end + 0.02) return { l, w }; return null; }
function viseme(t) {
  const e = ENV[Math.min(ENV.length - 1, Math.round(t * FPS))] || 0; const q = wordAt(t);
  if (!q || e < 0.08) return { open: 0.06, wide: 1, talking: false, q };
  const word = q.w.w.toLowerCase().replace(/[^a-z]/g, ''); const f = (t - q.w.start) / Math.max(0.05, q.w.end - q.w.start);
  const vow = word.replace(/[^aeiouy]/g, '') || 'a', ch = vow[Math.min(vow.length - 1, Math.floor(f * vow.length))];
  const [o, w] = { a: [0.85, 0.95], o: [0.7, 0.6], u: [0.55, 0.55], e: [0.45, 1.25], i: [0.4, 1.2], y: [0.4, 1.2] }[ch];
  const m = /^[mbp]/.test(word) && f < 0.15 ? 0.2 : 1;
  return { open: 0.06 + (o - 0.06) * e * m, wide: lerp(1, w, e), talking: true, q };
}
const blinkAt = (t, times) => { let b = 0; for (const x of times) { const d = (t - x) / 0.13; if (d > 0 && d < 1) b = Math.max(b, Math.sin(Math.PI * d)); } return b; };
const swing = (t, hits) => { // mallet arm angle: wind up 0.35 s before each hit, strike, follow through
  let a = -0.4; for (const h of hits) { const d = t - h; if (d > -0.45 && d < 0) a = lerp(-0.4, -2.4, smooth(-0.45, -0.12, d)) + (d > -0.12 ? 2.4 * smooth(-0.12, 0, d) : 0); else if (d >= 0 && d < 0.35) a = 0.15 - 0.55 * smooth(0, 0.35, d); }
  return a;
};

// ---------------- the per-frame update ----------------
function update(t) {
  const si = Math.max(0, shotAt(t)), s = SH[si];
  const { pos, tg, fov } = camFor(s, t);
  const sk = shake(t), wa = whipAmt(t), ws = whipSide(t);
  camera.position.copy(pos); camera.position.x += 0.02 * Math.sin(t * 2.1) + sk * Math.sin(t * 90); camera.position.y += 0.015 * Math.sin(t * 2.9 + 1) + sk * Math.cos(t * 77);
  camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(tg);
  if (wa > 0) camera.rotateY(ws * wa * wa * 0.55);
  const inA = s.st === 'A';
  scene.background = inA ? BG_IN : BG_BED; scene.fog.color.set(inA ? 0x3d1957 : 0x221d55);
  const cx = inA ? 0 : BX; key.position.set(cx + 3.5, 7, 6); key.target.position.set(cx, 0, 0);
  const V = viseme(t), brainTalks = V.talking && V.q.l.id === 3 && /^(i'm|tired)/i.test(V.q.w.w);

  // ---- can ----
  const crack = si === 0 ? easeOutBack(clamp((t + 0.08) / 0.22)) : (si === SH.length - 1 ? 0 : 1);
  can.tab.rotation.x = -1.25 * crack;
  can.opening.visible = crack > 0.12;   // a fresh, sealed can at the loop point
  const laugh = (t > WD(3, 'read') && t < L(4)) ? Math.abs(Math.sin((t - WD(3, 'read')) * 14)) * 0.8 : 0;
  const block = smooth(WD(3, 'blocked') - 0.2, WD(3, 'blocked'), t) * (1 - smooth(WD(3, 'read') + 0.1, WD(3, 'read') + 0.4, t));
  can.root.position.set(0.95 - 0.45 * block, 0.06 * laugh, 1.7 - 0.6 * block);
  can.setSquash((si === 0 ? 0.12 * Math.sin(t * 40) * Math.exp(-t * 6) : 0) + 0.06 * laugh - 0.03 + 0.1 * Math.sin(Math.PI * clamp((t - WD(3, 'blocked') + 0.2) / 0.3)));
  can.face({ viseme: laugh ? undefined : 'grin', open: laugh ? 0.35 + 0.5 * laugh : undefined, wide: laugh ? 1.35 : undefined, brow: 0.42, browY: -0.03,
    lx: block > 0.5 ? -0.6 : 0.1, ly: block > 0.5 ? 0.5 : 0.3, blink: blinkAt(t, [1.9, 5.1, 13.2, 29.0]) });
  can.arms[0].rotation.z = -0.4 - 0.5 * smooth(0.3, 0.8, t) - 2.0 * block;    // "talk to the hand" on Blocked
  can.arms[1].rotation.z = 0.4 + (si === 0 ? 1.9 * smooth(0.0, 0.5, t) : 0.6) - 0.3 * laugh;
  can.root.rotation.z = 0.05 * laugh * Math.sin(t * 9);
  // fizz (frame 0 only)
  const top = new THREE.Vector3(0, 2.4, -0.2); can.body.localToWorld(top);
  fizzSeed.forEach((d, i) => { const age = t - d.t0;
    if (si !== 0 || age < 0 || age > 1.1) { _m.makeScale(0, 0, 0); fizz.setMatrixAt(i, _m); return; }
    _p.set(top.x + d.vx * age * 0.7, top.y + d.vy * age - 3.6 * age * age, top.z + d.vz * age * 0.7); const sc = d.s * (1 - age / 1.1);
    _s.set(sc, sc, sc); _m.compose(_p, _q, _s); fizz.setMatrixAt(i, _m); });
  fizz.instanceMatrix.needsUpdate = true;

  // ---- liver ----
  const hopT = (t - L(2) - 0.05) / 0.5; let sq = 0, y = 0;
  if (hopT >= 0 && hopT < 1) { y = 0.55 * Math.sin(Math.PI * hopT); sq = 0.2 * Math.cos(Math.PI * hopT) * (hopT < 0.5 ? 1 : 0.4); }
  else if (hopT >= 1 && hopT < 1.8) sq = -0.16 * Math.exp(-(hopT - 1) * 5) * Math.cos((hopT - 1) * 16);
  const working = (t >= SH[4].a && t < SH[4].b) || (t >= SH[8].a && t < SH[8].b);
  const hits = [WD(4, 'breaking'), WD(4, 'down'), WD(7, 'still') + 0.3, WD(7, 'it') + 0.25];
  const arm = swing(t, hits); const hitPulse = hits.reduce((a, h) => { const d = t - h; return d >= 0 && d < 0.25 ? Math.max(a, 1 - d / 0.25) : a; }, 0);
  liver.setSquash(sq + 0.02 * Math.sin(t * 3.2) - 0.12 * hitPulse); liver.root.position.y = 0.08 + y;
  const tired = t >= SH[8].a && t < SH[8].b;
  const narr = !brainTalks && V.talking ? V : { open: 0.06, wide: 1 };
  liver.face({ open: narr.open, wide: narr.wide, lid: tired ? 0.42 : (t < L(2) ? 0.35 : 0), blink: blinkAt(t, [2.3, 5.9, 12.4, 15.0, 24.0]),
    brow: working ? 0.25 : (si === 1 && t > WD(2, 'pays') ? -0.2 : 0), browY: si === 1 && t > WD(2, 'pays') ? 0.05 : 0,
    lx: si === 1 ? (t > WD(2, 'pays') ? 0.35 : 0) : (working ? 0.1 : 0.5), ly: si === 1 && t > WD(2, 'pays') ? 0.6 : (working ? -0.5 : 0), pupil: si === 1 && hopT < 1 ? 0.75 : 1 });
  liver.arms[1].rotation.set(working ? arm : 0, 0, working ? 0.35 : 0.5);
  mallet.visible = working;
  liver.arms[0].rotation.z = si === 1 && t > WD(2, 'pays') ? -2.3 : -0.5 - 0.15 * Math.sin(t * 2);   // points up at the brain on "pays"
  liver.root.rotation.y = working ? 0.05 : 0.18;
  beam.intensity = working ? 18 : 0;
  mols.forEach((m, i) => { m.group.visible = inA && t > L(4) - 1; const hitT = [WD(4, 'breaking'), WD(4, 'down'), WD(7, 'still') + 0.3][i];
    m.shatter(t < L(5) ? t - hitT : (t >= SH[8].a ? (i === 2 ? t - hitT : 9) : 9)); });
  drops.forEach((d, i) => { const u = ((t * 0.9 + d.ph) % 1); d.m.visible = tired; d.m.position.set(-0.55 + d.x, 2.1 - u * 1.6, 0.55); d.m.scale.setScalar(u < 0.9 ? 1 : 0); });

  // ---- brain ----
  const pays = smooth(WD(2, 'pays'), WD(2, 'pays') + 0.4, t) * (1 - smooth(L(3) - 0.1, L(3), t));
  brain.root.position.y = 2.15 + 0.06 * Math.sin(t * 2.4) - 0.15 * pays;
  brain.root.rotation.z = 0.08 * Math.sin(t * 1.7);
  const yawn = smooth(WD(3, 'read'), WD(3, 'read') + 0.3, t) * (1 - smooth(L(4) - 0.2, L(4), t));
  brain.setSquash(-0.12 * pays + 0.08 * yawn + 0.02 * Math.sin(t * 2.4));
  const bV = brainTalks ? V : { open: 0.06 + 0.9 * yawn, wide: lerp(1, 0.75, yawn) };
  brain.face({ lid: 0.42 + 0.3 * pays + 0.2 * yawn - (brainTalks ? 0.15 : 0), blink: blinkAt(t, [6.0, 9.6]), open: bV.open, wide: bV.wide,
    lx: si === 2 ? 0.2 : -0.3, ly: si === 2 ? -0.1 : -0.2 });

  // ---- you (bedroom) ----
  const scrolling = t >= SH[3].a && t < SH[3].b;
  const wiped = t >= SH[9].a && t < SH[9].b;
  you.set({ asleep: !scrolling && !wiped, mood: (t >= SH[7].a && t < SH[7].b) ? 'frown' : wiped ? 'frown' : 'calm', t, phoneOn: scrolling,
    blink: blinkAt(t, [11.5, 27.6]), lx: scrolling ? 0.3 : 0, ly: scrolling ? 0.6 : 0 });
  if (wiped) for (const e of you.eyes) e.userData.lid.rotation.x = lerp(-Math.PI / 2 - 0.25, Math.PI / 2, 0.62);
  alarm.ring(t > WD(7, 'alarm') && t < WD(7, 'alarm') + 0.8 ? (1 - (t - WD(7, 'alarm')) / 0.8) : 0);
  // the pill drops onto the nightstand on "dose"
  const pd = t - WD(5, 'dose');
  pill.visible = t > WD(5, 'dose') - 0.4 && t < L(7);
  { const k = clamp((pd + 0.4) / 0.4); const bounce = pd > 0 ? Math.abs(Math.sin(pd * 12)) * 0.25 * Math.exp(-pd * 5) : 0;
    pill.position.set(1.65, lerp(3.2, 0.98, k * k) + bounce, -1.0); pill.rotation.set(0.3, pd * 2, 0.2 + k * 2); }
  // your hand reaches for the next can
  const reach = smooth(WD(8, 'reach') - 0.2, A.total - 0.3, t);
  hand.visible = si === SH.length - 1; hand.position.set(lerp(4.2, 1.72, reach), lerp(1.3, 1.45, reach), lerp(2.9, 2.2, reach)); hand.rotation.set(0, Math.PI - 0.35, -0.1);

  for (const m of cells) { const u = m.userData; m.position.y = u.p0.y + 0.25 * Math.sin(t * u.sp + u.ph); m.position.x = u.p0.x + 0.15 * Math.cos(t * u.sp * 0.8 + u.ph); m.rotation.y = u.ph + t * u.rs; }
  renderer.render(scene, camera);
  return { si, wa, ws };
}

// ---------------- 2D overlay ----------------
const comp = document.createElement('canvas'); comp.width = W; comp.height = H; const cx = comp.getContext('2d');
const YEL = '#ffd400', INKC = '#1b1024', RED = '#ff3b4e';
function rrect(x, y, w, h, r) { cx.beginPath(); cx.roundRect(x, y, w, h, r); }
function text(s, x, y, size, fill = '#fff', stroke = INKC, lw = size * 0.14, align = 'center') {
  cx.font = `${size}px Cond`; cx.textAlign = align; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
  if (lw) { cx.lineWidth = lw; cx.strokeStyle = stroke; cx.strokeText(s, x, y); } cx.fillStyle = fill; cx.fillText(s, x, y);
}
function stamp(t, t0, s, x, y, { size = 120, rot = -0.08, fill = '#fff', box = RED, until = 99 } = {}) {
  if (t < t0 || t > until) return; const k = easeOutBack(clamp((t - t0) / 0.16)), sc = lerp(1.7, 1, k), a = clamp((t - t0) / 0.06);
  cx.save(); cx.globalAlpha = a; cx.translate(x, y); cx.rotate(rot); cx.scale(sc, sc);
  cx.font = `${size}px Cond`; const w = cx.measureText(s).width + size * 0.5, h = size * 1.15;
  rrect(-w / 2, -h / 2, w, h, size * 0.16); cx.fillStyle = box; cx.fill(); cx.lineWidth = size * 0.07; cx.strokeStyle = INKC; cx.stroke();
  text(s, 0, size * 0.04, size, fill, INKC, 0); cx.restore();
}
const toScreen = (v) => { const p = v.clone().project(camera); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; };
// caption groups: up to 3 words, break after punctuation
const GROUPS = []; for (const l of A.lines) { let g = []; l.words.forEach((w, i) => { g.push(w); if (g.length === 3 || /[.,?!:…]$/.test(w.w) || i === l.words.length - 1) { GROUPS.push(g); g = []; } }); }
GROUPS.forEach((g, i) => { g.t0 = g[0].start; g.t1 = i + 1 < GROUPS.length ? Math.min(GROUPS[i + 1][0].start, g[g.length - 1].end + 0.5) : A.total; });
let lastClock = null, clockFlash = -9;
function overlay(t, st) {
  cx.drawImage(canvas, 0, 0);
  if (st.wa > 0.05) { // whip smear (no white flash): stacked offset copies
    cx.globalAlpha = 0.22 * st.wa; for (let i = 1; i <= 5; i++) cx.drawImage(canvas, st.ws * i * 34 * st.wa, 0); cx.globalAlpha = 1; }
  const v = cx.createRadialGradient(W / 2, H * 0.42, H * 0.25, W / 2, H * 0.5, H * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(8,0,16,0.5)'); cx.fillStyle = v; cx.fillRect(0, 0, W, H);
  const si = st.si;
  // ---- stamps and story graphics ----
  stamp(t, WD(1, 'half'), '½ STILL IN YOU AT 5 AM', W / 2, 330, { size: 74, rot: -0.05, box: YEL, fill: INKC, until: L(2) });
  if (si === 1 && t > WD(2, 'pays') - 0.05) { // the sleep battery drains
    const k = smooth(WD(2, 'pays'), WD(2, 'pays') + 0.7, t), lvl = lerp(1, 0.3, k), x = W - 310, y = 300;
    cx.save(); cx.translate(x, y); cx.rotate(0.04); text('SLEEP', 120, -64, 64);
    rrect(0, 0, 230, 104, 18); cx.fillStyle = 'rgba(20,6,30,0.85)'; cx.fill(); cx.lineWidth = 8; cx.strokeStyle = '#fff'; cx.stroke();
    rrect(232, 30, 18, 44, 6); cx.fillStyle = '#fff'; cx.fill();
    rrect(12, 12, 206 * lvl, 80, 10); cx.fillStyle = lvl > 0.5 ? '#7dff9a' : RED; cx.fill(); cx.restore();
  }
  if (si === 2) { // chat bubble from the brain: "I'm tired" -> BLOCKED -> Read 12:20 AM
    const t0 = WD(3, "i'm") - 0.08;
    if (t > t0) { const [bx, by] = toScreen(brain.root.position.clone().add(new THREE.Vector3(-0.9, 1.0, 0))); const k = easeOutBack(clamp((t - t0) / 0.18));
      cx.save(); cx.translate(clamp(bx, 250, W - 250), clamp(by, 260, 900)); cx.scale(k, k);
      rrect(-215, -75, 430, 150, 40); cx.fillStyle = '#fff'; cx.fill(); cx.lineWidth = 8; cx.strokeStyle = INKC; cx.stroke();
      cx.beginPath(); cx.moveTo(120, 70); cx.lineTo(170, 125); cx.lineTo(60, 74); cx.fillStyle = '#fff'; cx.fill(); cx.stroke();
      text("I'M TIRED", 0, 4, 84, INKC, '#fff', 0);
      if (t > WD(3, 'read') - 0.05) text('Read 12:20 AM', 200, 112, 40, '#d8d0ff', INKC, 7, 'right');
      cx.restore();
      stamp(t, WD(3, 'blocked'), 'BLOCKED', clamp(bx, 250, W - 250) + 20, clamp(by, 260, 900) + 10, { size: 104, rot: -0.14 });
    }
  }
  if (si === 5 || si === 6) { // the turn: the study card + source line, the sleep bar, -1 HOUR, the 6 h clock
    const ck = smooth(WD(5, 'one') - 0.05, WD(5, 'study') + 0.1, t), x0 = lerp(-560, 60, easeOutBack(ck));
    if (si === 5) { cx.save(); cx.translate(x0, 210); cx.rotate(-0.03);
      rrect(0, 0, 560, 190, 24); cx.fillStyle = '#fffbea'; cx.fill(); cx.lineWidth = 8; cx.strokeStyle = INKC; cx.stroke();
      rrect(0, 0, 560, 70, { tl: 24, tr: 24, bl: 0, br: 0 }); cx.fillStyle = '#5ec8ff'; cx.fill(); cx.stroke();
      text('SLEEP STUDY', 280, 38, 56, '#fff', INKC, 8);
      text('12 healthy sleepers', 280, 108, 44, INKC, '#fff', 0); text('home sleep monitor', 280, 156, 38, '#5b4a6a', '#fff', 0); cx.restore(); }
    // the source line stays on through line 6
    text('Source: Drake et al., ' + SCRIPT.source_line, W / 2, H * 0.745, 42, '#fff', INKC, 8);
    if (si === 5 && t > WD(5, 'hour') - 0.05) { // sleep bar, then cut
      const bk = smooth(WD(5, 'hour') - 0.05, WD(5, 'hour') + 0.2, t), cut = smooth(WD(5, 'cut'), WD(5, 'cut') + 0.25, t);
      const bx = 90, by = 470, bw = 900, bh = 92; text('YOUR SLEEP', bx, by - 42, 52, '#fff', INKC, 8, 'left');
      rrect(bx, by, bw, bh, 20); cx.fillStyle = 'rgba(20,6,30,0.8)'; cx.fill(); cx.lineWidth = 7; cx.strokeStyle = '#fff'; cx.stroke();
      const full = (bw - 20) * bk, keep = full * lerp(1, 0.8, cut);
      rrect(bx + 10, by + 10, keep, bh - 20, 12); cx.fillStyle = '#9b7bff'; cx.fill();
      if (cut > 0) { cx.save(); cx.translate(bx + 10 + keep + 4 + 30 * cut, by + 10 + 260 * cut * cut); cx.rotate(0.5 * cut); rrect(0, 0, full - keep, bh - 20, 12); cx.fillStyle = '#9b7bff'; cx.globalAlpha = 1 - cut * 0.6; cx.fill(); cx.restore(); }
      stamp(t, WD(5, 'cut'), '-1 HOUR', W - 290, 680, { size: 110, rot: 0.08 });
    }
    if (si === 5 && t > WD(5, '6') - 0.1) { // a 6-hour wedge on a clock face
      const k = smooth(WD(5, '6'), WD(5, 'hours', 'end'), t), x = 190, y = 700, r = 100;
      cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fillStyle = '#fffbea'; cx.fill(); cx.lineWidth = 8; cx.strokeStyle = INKC; cx.stroke();
      cx.beginPath(); cx.moveTo(x, y); cx.arc(x, y, r - 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * k); cx.closePath(); cx.fillStyle = YEL; cx.fill();
      text('6 H', x, y + 4, 64, INKC, '#fff', 0); text('BEFORE BED', x + 150, y + 6, 50, '#fff', INKC, 8, 'left');
    }
    stamp(t, WD(6, 'notice') + 0.12, "DIDN'T NOTICE", W / 2, 420, { size: 108, rot: -0.06 });
  }
  // ---- badges ----
  cx.font = '44px Cond'; cx.textBaseline = 'middle'; cx.textAlign = 'left';
  rrect(40, 70, cx.measureText(SCRIPT.series).width + 44, 74, 18); cx.fillStyle = 'rgba(20,6,30,0.78)'; cx.fill(); cx.fillStyle = '#fff'; cx.fillText(SCRIPT.series, 62, 109);
  const line = A.lines.find((l, i) => t >= l.start - 0.05 && (i + 1 === A.lines.length || t < A.lines[i + 1].start - 0.05)) || A.lines[0];
  if (line.clock !== lastClock) { if (lastClock !== null) clockFlash = t; lastClock = line.clock; }
  const fl = clamp(1 - (t - clockFlash) / 0.18), cs = 1 + 0.18 * fl;
  cx.font = '58px Cond'; const cw = cx.measureText(line.clock).width + 60;
  cx.save(); cx.translate(W - 40 - cw / 2, 107); cx.scale(cs, cs);
  rrect(-cw / 2, -45, cw, 90, 22); cx.fillStyle = fl > 0.5 ? '#ffffff' : YEL; cx.fill(); cx.lineWidth = 6; cx.strokeStyle = INKC; cx.stroke();
  cx.fillStyle = INKC; cx.textAlign = 'center'; cx.fillText(line.clock, 0, 2); cx.restore();
  // ---- top text, first 2 s ----
  if (t < SCRIPT.top_until) {
    const a = (1 - smooth(SCRIPT.top_until - 0.15, SCRIPT.top_until, t)); cx.globalAlpha = a;
    text(SCRIPT.top[0], W / 2, 300, 120, '#fff', INKC, 16);
    cx.font = '120px Cond'; const w2 = cx.measureText(SCRIPT.top[1]).width + 60;
    rrect(W / 2 - w2 / 2, 360, w2, 140, 20); cx.fillStyle = YEL; cx.fill(); cx.lineWidth = 8; cx.strokeStyle = INKC; cx.stroke();
    text(SCRIPT.top[1], W / 2, 432, 120, INKC, INKC, 0); cx.globalAlpha = 1;
  }
  // ---- captions at 68% ----
  const g = GROUPS.find(q => t >= q.t0 && t < q.t1);
  if (g) {
    const shown = g.filter(w => w.start <= t + 1e-6), curI = shown.length - 1;
    cx.font = '128px Cond'; const gap = 30, ws = shown.map(w => cx.measureText(w.w.toUpperCase()).width);
    const total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1), sc = total > W - 110 ? (W - 110) / total : 1;
    cx.save(); cx.translate(W / 2, H * 0.68); cx.scale(sc, sc); let x = -total / 2;
    shown.forEach((w, i) => { const isCur = i === curI && t < w.end + 0.25, pop = i === curI ? easeOutBack(clamp((t - w.start) / 0.12)) : 1;
      cx.save(); cx.translate(x + ws[i] / 2, 0); cx.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
      text(w.w.toUpperCase(), 0, 0, 128, isCur ? YEL : '#fff', INKC, 22); cx.restore(); x += ws[i] + gap; });
    cx.restore();
  }
}

window.ready = (async () => { const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); return true; })();
window.renderFrame = (n, type = 'image/png') => { const t = n / FPS; const st = update(t); overlay(t, st); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
