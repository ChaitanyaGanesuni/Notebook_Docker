// Shared toon kit, copied from films/insideyou/three3d/cast.js (the proven Inside You pipeline): toon rim shader,
// inverted-hull ink outlines, eyes with lids and blinks, mouth visemes, brows, arms, squash and stretch.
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
export function deform(geo, fn) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}

