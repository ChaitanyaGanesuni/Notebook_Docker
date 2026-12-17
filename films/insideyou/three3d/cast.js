// Inside You cast kit: every character is built from these parts so the design stays consistent.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const INK = 0x1b1024;

// ---------- deterministic helpers ----------
export function rng(seed) {            // mulberry32
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const easeOutBack = (k) => { const c = 1.9; k = clamp(k); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

// ---------- materials ----------
let _grad;
function gradient() {
  if (_grad) return _grad;
  const d = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]);
  _grad = new THREE.DataTexture(d, 4, 1);
  _grad.minFilter = _grad.magFilter = THREE.NearestFilter;
  _grad.needsUpdate = true;
  return _grad;
}
// toon with a soft rim light baked in (fresnel), so organs read as round and "glossy-wet" without photo realism
export function toon(color, { rim = 0.35, rimColor = 0xffe6f0, emissive = 0x000000, ...rest } = {}) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient(), emissive, ...rest });
  m.onBeforeCompile = (s) => {
    s.uniforms.rimK = { value: rim };
    s.uniforms.rimC = { value: new THREE.Color(rimColor) };
    s.fragmentShader = 'uniform float rimK;\nuniform vec3 rimC;\n' + s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float fr = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
       outgoingLight += rimC * smoothstep(0.35, 0.6, fr) * rimK;
       #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toonrim';
  return m;
}
const _outlineMats = {};
function outlineMat(th) {
  if (_outlineMats[th]) return _outlineMats[th];
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.th = { value: th };
    s.vertexShader = 'uniform float th;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * th;');
  };
  m.customProgramCacheKey = () => 'outline';
  return (_outlineMats[th] = m);
}
// inverted-hull ink line: a slightly fattened back-face copy in dark ink
export function outline(mesh, th = 0.025) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat(th));
  o.castShadow = false; o.receiveShadow = false;
  mesh.add(o);
  return mesh;
}
// outline from a different (smoother) geometry: for bumpy surfaces whose own hull would fray
export function outlineFrom(meshObj, geo, th) { const o = new THREE.Mesh(geo, outlineMat(th)); meshObj.add(o); return o; }
export function mesh(geo, mat, { th = 0.025, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow; m.receiveShadow = false;
  if (th > 0) outline(m, th);
  return m;
}

// ---------- face parts ----------
// eye: white ball, pupil that can look around, highlight, an upper lid (for sleepy) and blink by squash
export function makeEye(r, skin) {
  const eye = new THREE.Group();
  const ball = mesh(new THREE.SphereGeometry(r, 32, 24), toon(0xffffff, { rim: 0.1 }), { th: r * 0.09 });
  eye.add(ball);
  const look = new THREE.Group(); eye.add(look);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 24, 16), new THREE.MeshBasicMaterial({ color: 0x140a18 }));
  pupil.scale.set(1, 1.08, 0.45); pupil.position.z = r * 0.8; look.add(pupil);
  const hi = new THREE.Mesh(new THREE.SphereGeometry(r * 0.14, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  hi.position.set(r * 0.18, r * 0.2, r * 1.02); look.add(hi);
  const lid = mesh(new THREE.SphereGeometry(r * 1.07, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), toon(skin, { side: THREE.DoubleSide }), { th: r * 0.08, shadow: false });
  eye.add(lid);
  eye.userData = { look, lid, pupil };
  return eye;
}
// lidClose: 0 = wide open, 0.5 = half lid, 1 = shut. blink squashes the whole eye too.
export function setEye(eye, { lid = 0, blink = 0, lx = 0, ly = 0, pupil = 1 } = {}) {
  const u = eye.userData;
  const c = clamp(Math.max(lid, blink));
  u.lid.rotation.x = lerp(-Math.PI / 2 - 0.25, Math.PI / 2, c);
  u.lid.visible = c > 0.02;
  eye.scale.y = 1 - 0.75 * blink * blink;
  u.look.rotation.set(-ly * 0.45, lx * 0.5, 0);
  u.pupil.scale.set(pupil, pupil * 1.08, 0.45);
}
// mouth: dark ellipsoid with a tongue (and optional teeth). shapes are set by open (0-1) and wide (0.5-1.5)
export function makeMouth(size, { teeth = false, fangs = false } = {}) {
  const g = new THREE.Group();
  const inner = mesh(new THREE.SphereGeometry(1, 32, 20), toon(0x4a0e1e, { rim: 0 }), { th: 0.12, shadow: false });
  g.add(inner);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), toon(0xff6f8e, { rim: 0 }));
  tongue.position.set(0, -0.55, 0.35); tongue.scale.set(0.62, 0.42, 0.6); inner.add(tongue);
  if (teeth) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.5), toon(0xfffbea, { rim: 0 }));
    t.position.set(0, 0.68, 0.62); inner.add(t);
    if (fangs) for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 8), toon(0xfffbea, { rim: 0 }));
      f.rotation.z = Math.PI; f.position.set(s * 0.5, 0.36, 0.72); inner.add(f);
    }
  }
  g.userData = { inner, size };
  return g;
}
// visemes: rest, A (ah), O (oh), E (ee), M (closed lips). blend with open/wide directly.
export const VISEME = { rest: [0.08, 1.0], A: [0.85, 0.95], O: [0.7, 0.6], E: [0.4, 1.25], M: [0.04, 0.9], grin: [0.32, 1.45], shock: [1.0, 0.7] };
export function setMouth(m, { open = 0.08, wide = 1 }) {
  const s = m.userData.size;
  m.userData.inner.scale.set(s * wide, s * (0.06 + 0.55 * open), s * 0.38);
}
export function makeBrow(len, th, color = INK) {
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(th, len, 6, 12), toon(color, { rim: 0 }));
  b.rotation.z = Math.PI / 2;
  const g = new THREE.Group(); g.add(b); return g;
}
// arm: shoulder pivot -> capsule -> mitten hand
export function makeArm(len, r, color, handColor = color) {
  const shoulder = new THREE.Group();
  const upper = mesh(new THREE.CapsuleGeometry(r, len, 6, 12), toon(color), { th: r * 0.35 });
  upper.position.y = -len / 2 - r * 0.2; shoulder.add(upper);
  const hand = mesh(new THREE.SphereGeometry(r * 2.0, 20, 14), toon(handColor), { th: r * 0.35 });
  hand.position.y = -len - r * 1.6; hand.scale.set(1, 0.9, 0.8); shoulder.add(hand);
  shoulder.userData = { hand };
  return shoulder;
}

// ---------- character shell: root -> squash (pivot at base) -> body ----------
export class Character {
  constructor(name) {
    this.name = name;
    this.root = new THREE.Group();
    this.squash = new THREE.Group(); this.root.add(this.squash);
    this.body = new THREE.Group(); this.squash.add(this.body);
    this.eyes = []; this.brows = []; this.arms = [];
  }
  // s > 0 stretches tall, s < 0 squashes wide. volume is kept.
  setSquash(s) {
    const y = 1 + s, xz = 1 / Math.sqrt(Math.max(0.2, y));
    this.squash.scale.set(xz, y, xz);
  }
  face({ lid = 0, blink = 0, lx = 0, ly = 0, pupil = 1, open, wide, viseme, brow = 0, browY = 0 } = {}) {
    for (const e of this.eyes) setEye(e, { lid, blink, lx, ly, pupil });
    if (this.mouth) {
      let [o, w] = VISEME[viseme || 'rest'];
      if (open !== undefined) o = open; if (wide !== undefined) w = wide;
      setMouth(this.mouth, { open: o, wide: w });
    }
    this.brows.forEach((b, i) => {
      const side = i === 0 ? -1 : 1;
      b.rotation.z = side * brow; b.position.y = b.userData.y0 + browY;
    });
  }
}

// procedural sphere deform
function deform(geo, fn) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}

// ---------- LIVA, the liver (hero) ----------
export function makeLiver() {
  const c = new Character('liver');
  const skin = 0xb23a3f;
  // the classic liver silhouette: big rounded right lobe (viewer's left), long tapering left lobe, flat-ish base
  const sh = new THREE.Shape();
  sh.moveTo(-1.05, -0.6);
  sh.bezierCurveTo(-1.58, -0.42, -1.62, 0.6, -1.0, 0.9);
  sh.bezierCurveTo(-0.5, 1.12, 0.15, 1.0, 0.6, 0.84);
  sh.bezierCurveTo(1.05, 0.68, 1.38, 0.6, 1.48, 0.4);
  sh.bezierCurveTo(1.58, 0.18, 1.36, 0.02, 1.1, 0.0);
  sh.bezierCurveTo(0.6, -0.08, 0.1, -0.4, -0.35, -0.58);
  sh.bezierCurveTo(-0.6, -0.68, -0.85, -0.66, -1.05, -0.6);
  // map a sphere onto that outline (star-shaped from C): smooth normals, a puffy pillow body
  const C = new THREE.Vector2(-0.35, 0.22), pts = sh.getSpacedPoints(720), NB = 720, rad = new Float32Array(NB);
  for (const q of pts) { const d = q.clone().sub(C); const i = Math.floor(((Math.atan2(d.y, d.x) / (2 * Math.PI)) + 1) % 1 * NB); rad[i] = Math.max(rad[i], d.length()); }
  for (let k = 0; k < 3; k++) for (let i = 0; i < NB; i++) if (!rad[i]) rad[i] = rad[(i + NB - 1) % NB] || rad[(i + 1) % NB];
  const R = (th) => { const u = ((th / (2 * Math.PI)) + 1) % 1 * NB, i = Math.floor(u), f = u - i; return lerp(rad[i % NB], rad[(i + 1) % NB], f); };
  const geo = deform(new THREE.SphereGeometry(1, 128, 96).rotateX(Math.PI / 2), (v) => {
    const rho = Math.hypot(v.x, v.y), th = Math.atan2(v.y, v.x), r = R(th);
    const x = C.x + Math.cos(th) * rho * r, y = C.y + Math.sin(th) * rho * r;
    const k = smooth(-1.3, 1.7, x);
    v.set(x, y, v.z * lerp(0.62, 0.24, k));
  });
  const bodyMesh = mesh(geo, toon(skin, { rim: 0.42, rimColor: 0xffb3c0 }), { th: 0.035 });
  bodyMesh.position.y = 0.95;
  c.body.add(bodyMesh);
  // lobe groove (falciform line), laid on the front surface by ray-casting the body
  {
    const rc = new THREE.Raycaster(), tmp = new THREE.Mesh(geo), pts = [];
    const curve = new THREE.QuadraticBezierCurve(new THREE.Vector2(0.42, 0.9), new THREE.Vector2(0.12, 0.35), new THREE.Vector2(0.02, -0.3));
    for (const q of curve.getPoints(24)) { rc.set(new THREE.Vector3(q.x, q.y, 5), new THREE.Vector3(0, 0, -1)); const h = rc.intersectObject(tmp)[0]; if (h) pts.push(h.point.clone().add(new THREE.Vector3(0, 0.95, 0.005))); }
    if (pts.length > 3) c.body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.02, 8), new THREE.MeshBasicMaterial({ color: 0x6e1a22 })));
  }
  const gb = mesh(new THREE.SphereGeometry(0.2, 24, 16), toon(0x8fca3e, { rim: 0.3 }), { th: 0.025 });
  gb.scale.set(0.85, 1.25, 0.8); gb.rotation.z = -0.5; gb.position.set(-0.62, 0.42, 0.18); c.body.add(gb);
  // eyes
  for (const s of [-1, 1]) {
    const e = makeEye(0.24, skin);
    e.position.set(-0.55 + s * 0.29, 1.32, 0.6);
    e.rotation.y = s * 0.1;
    c.body.add(e); c.eyes.push(e);
    const b = makeBrow(0.2, 0.045);
    b.position.set(-0.55 + s * 0.29, 1.62, 0.6); b.userData.y0 = 1.64;
    c.body.add(b); c.brows.push(b);
  }
  c.mouth = makeMouth(0.17);
  c.mouth.position.set(-0.5, 0.97, 0.6); c.body.add(c.mouth);
  // cheeks
  for (const s of [-1, 1]) {
    const ch = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10), new THREE.MeshBasicMaterial({ color: 0xff7d8f, transparent: true, opacity: 0.55 }));
    ch.scale.set(1.3, 0.7, 0.3); ch.position.set(-0.53 + s * 0.5, 1.08, 0.6); c.body.add(ch);
  }
  // night-shift hard hat with a head lamp (the recurring prop)
  const hat = new THREE.Group();
  const dome = mesh(new THREE.SphereGeometry(0.5, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xffc21a, { rim: 0.3, rimColor: 0xfff4c0 }), { th: 0.03 });
  hat.add(dome);
  const brim = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 40), toon(0xf2a900), { th: 0.025 });
  brim.position.set(0, 0.02, 0.08); brim.scale.z = 1.12; hat.add(brim);
  const ridge = mesh(new THREE.BoxGeometry(0.1, 0.12, 0.9), toon(0xf2a900), { th: 0.02 });
  ridge.position.y = 0.46; hat.add(ridge);
  const lamp = mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 24), toon(0x555566), { th: 0.02 });
  lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 0.24, 0.47); hat.add(lamp);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.095, 24), new THREE.MeshBasicMaterial({ color: 0xfffbd0 }));
  glass.position.set(0, 0.24, 0.535); hat.add(glass);
  hat.position.set(-0.75, 1.86, 0.0); hat.rotation.z = 0.22;
  c.body.add(hat); c.hat = hat; c.lamp = glass;
  // arms
  for (const s of [-1, 1]) {
    const a = makeArm(0.42, 0.065, skin, 0xffe1c8);
    a.position.set(s < 0 ? -1.55 : 1.2, s < 0 ? 0.95 : 0.85, 0.1);
    a.rotation.z = s * 0.5;
    c.body.add(a); c.arms.push(a);
  }
  return c;
}

// ---------- the can villain (invented brand "VOLT") ----------
function canLabel() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1f7a34'); g.addColorStop(0.5, '#0f4a22'); g.addColorStop(1, '#1f7a34');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  // neon stripes
  x.fillStyle = '#7dff2a';
  x.fillRect(0, 30, 1024, 26); x.fillRect(0, 466, 1024, 18);
  // two lightning bolts around the back, the front (u=0.25 centre) left clear for the face
  const bolt = (cx, s) => {
    x.save(); x.translate(cx, 256); x.scale(s, s);
    x.beginPath(); x.moveTo(20, -170); x.lineTo(-60, 20); x.lineTo(0, 20); x.lineTo(-30, 170); x.lineTo(70, -30); x.lineTo(10, -30); x.lineTo(50, -170); x.closePath();
    x.fillStyle = '#7dff2a'; x.fill(); x.lineWidth = 8; x.strokeStyle = '#0b120c'; x.stroke(); x.restore();
  };
  bolt(560, 1.0); bolt(880, 0.8);
  x.save(); x.translate(720, 256); x.rotate(-Math.PI / 2);
  x.font = 'bold 120px "Cond", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = '#0b120c'; x.strokeText('VOLT', 0, 0);
  x.fillStyle = '#eaffd8'; x.fillText('VOLT', 0, 0); x.restore();
  // front logo (u = 0.25 faces the camera after the mesh rotation), under the face
  x.save(); x.translate(256, 400); x.font = 'bold 104px "Cond", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#0b120c'; x.beginPath(); x.roundRect(-150, -58, 300, 116, 22); x.fill();
  x.fillStyle = '#7dff2a'; x.fillText('VOLT', 0, 4); x.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = THREE.RepeatWrapping; t.offset.x = 0.0;
  return t;
}
export function makeCan() {
  const c = new Character('can');
  const H = 2.1, R = 0.62;
  const label = toon(0xffffff, { map: canLabel(), rim: 0.5, rimColor: 0xb8ffa0 });
  const side = mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), label, { th: 0.03 });
  side.position.y = H / 2 + 0.12; side.rotation.y = -Math.PI / 2; c.body.add(side);
  const silver = toon(0xc9ced8, { rim: 0.6, rimColor: 0xffffff });
  const top = mesh(new THREE.CylinderGeometry(R * 0.86, R, 0.16, 64), silver, { th: 0.025 });
  top.position.y = H + 0.2; c.body.add(top);
  const rim = mesh(new THREE.TorusGeometry(R * 0.84, 0.04, 12, 64), silver, { th: 0.015 });
  rim.rotation.x = Math.PI / 2; rim.position.y = H + 0.28; c.body.add(rim);
  const bot = mesh(new THREE.CylinderGeometry(R, R * 0.82, 0.14, 64), silver, { th: 0.025 });
  bot.position.y = 0.06; c.body.add(bot);
  // pull tab on a hinge
  const hinge = new THREE.Group(); hinge.position.set(0, H + 0.29, 0.05); c.body.add(hinge);
  const tabShape = new THREE.Shape(); tabShape.absarc(0, 0, 0.16, 0, Math.PI * 2);
  const hole = new THREE.Path(); hole.absarc(0, 0.02, 0.08, 0, Math.PI * 2, true); tabShape.holes.push(hole);
  const tab = mesh(new THREE.ExtrudeGeometry(tabShape, { depth: 0.03, bevelEnabled: false }), silver, { th: 0.012 });
  tab.rotation.x = -Math.PI / 2; tab.position.set(0, 0, 0.16); hinge.add(tab);
  c.tab = hinge;
  const opening = new THREE.Mesh(new THREE.CircleGeometry(0.13, 24), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }));
  opening.rotation.x = -Math.PI / 2; opening.position.set(0, H + 0.285, -0.22); opening.scale.set(1.2, 0.8, 1); c.body.add(opening);
  c.opening = opening;
  // face on the front of the label
  for (const s of [-1, 1]) {
    const e = makeEye(0.17, 0x0f4a22);
    e.position.set(s * 0.24, 1.55, R - 0.06); c.body.add(e); c.eyes.push(e);
    const b = makeBrow(0.22, 0.05);
    b.position.set(s * 0.24, 1.8, R + 0.06); b.userData.y0 = 1.8; c.body.add(b); c.brows.push(b);
  }
  c.mouth = makeMouth(0.2, { teeth: true, fangs: true });
  c.mouth.position.set(0, 1.12, R - 0.05); c.body.add(c.mouth);
  for (const s of [-1, 1]) {
    const a = makeArm(0.48, 0.06, 0xc9ced8, 0xffffff);
    a.position.set(s * (R + 0.02), 1.2, 0); a.rotation.z = s * 0.4; c.body.add(a); c.arms.push(a);
  }
  return c;
}

// ---------- the brain (co-star) ----------
export function makeBrain() {
  const c = new Character('brain');
  const skin = 0xf590b0;
  const shapeB = (v) => { v.x *= 1.18; v.y *= 0.86; v.z *= 1.02; if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.7; };
  const geo = deform(new THREE.SphereGeometry(1, 128, 96), (v) => {
    const n = v.clone().normalize();
    let r = 1;
    // gyri: sum of sines gives wiggly folds
    // gyri: soft worm-like folds (low frequency so they read at phone size and don't fuzz)
    const f = Math.sin(6.5 * n.x + 2.6 * Math.sin(4.5 * n.y + 1.3)) * Math.sin(6.0 * n.z + 2.4 * Math.sin(4.2 * n.x)) * Math.cos(5.0 * n.y - 1.8 * n.z);
    r += 0.11 * (1 - Math.pow(Math.abs(f), 0.55)) - 0.055;
    // the central fissure on top
    r -= 0.14 * Math.exp(-Math.pow(n.x / 0.07, 2)) * smooth(-0.1, 0.5, n.y);
    v.copy(n.multiplyScalar(r)); shapeB(v);
  });
  const bodyMesh = mesh(geo, toon(skin, { rim: 0.18, rimColor: 0xfff0f5 }), { th: 0 });
  outlineFrom(bodyMesh, deform(new THREE.SphereGeometry(1.055, 64, 48), shapeB), 0.03);
  bodyMesh.position.y = 0.95; c.body.add(bodyMesh);
  const stem = mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.5, 20), toon(0xe58aa0), { th: 0.025 });
  stem.position.set(0, 0.25, -0.1); c.body.add(stem);
  for (const s of [-1, 1]) {
    const e = makeEye(0.2, skin);
    e.position.set(s * 0.27, 0.97, 0.96); c.body.add(e); c.eyes.push(e);
  }
  c.mouth = makeMouth(0.13);
  c.mouth.position.set(0, 0.62, 0.93); c.body.add(c.mouth);
  // sleepy bags
  for (const s of [-1, 1]) {
    const bag = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 24, Math.PI), new THREE.MeshBasicMaterial({ color: 0x9b5c8f }));
    bag.rotation.z = Math.PI; bag.position.set(s * 0.27, 0.78, 1.06); c.body.add(bag);
  }
  return c;
}
