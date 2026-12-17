// Day 30 Club cast: ROOK (the hero athlete) and FIBI (a muscle-fibre sidekick).
// Rook is a "puppet by points": every frame the pose code works out world positions for the joints
// (ankle, knee, hip, neck, shoulder, elbow, wrist), then each limb capsule is laid between two joints.
// That keeps plank, push-up and squat poses exact (hands and toes stay planted) with no skinning.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, mesh, makeEye, setEye, makeMouth, setMouth, makeBrow, clamp, lerp, smooth, INK, deform } from './toonkit.js';

export const PAL = { navy: 0x141a33, teal: 0x1fd1b9, coral: 0xff5d6c, yellow: 0xffd23f, ink: INK, skin: 0xd9905f, lime: 0xb8f23a, jog: 0x2b3566 };

const Y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
// a limb: an open cylinder (height 1, stretched to the joint gap) plus a ball at each end, so the
// round ends never stretch however long the limb gets
function limb(r, color, th = 0.018) {
  const mat = toon(color, { rim: 0.3 });
  const g = new THREE.Group();
  const cyl = mesh(new THREE.CylinderGeometry(r, r, 1, 20, 1, true), mat, { th });
  const ca = mesh(new THREE.SphereGeometry(r, 20, 14), mat, { th }), cb = mesh(new THREE.SphereGeometry(r, 20, 14), mat, { th });
  g.add(cyl); g.userData = { cyl, ca, cb, r };
  g.add(ca); g.add(cb);
  return g;
}
function place(g, a, b) {
  const { cyl, ca, cb } = g.userData;
  _v.subVectors(b, a); const L = _v.length();
  cyl.position.addVectors(a, b).multiplyScalar(0.5);
  _q.setFromUnitVectors(Y, _v.normalize()); cyl.quaternion.copy(_q);
  cyl.scale.set(1, Math.max(0.001, L), 1);
  ca.position.copy(a); cb.position.copy(b);
}

let _sg;
function softGlow() { if (_sg) return _sg; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (_sg = new THREE.CanvasTexture(c)); }
// toon material with an "X-ray" muscle patch: inside an ellipsoid region (object space) the surface turns into
// red striated muscle fibre with a glowing edge. uniforms: k (0..1), c (centre), r (radii), dir (fibre direction)
export function xrayToon(color, opts = {}) {
  const m = toon(color, opts);
  const U = { xk: { value: 0 }, xc: { value: new THREE.Vector3(0.16, 0.76, 0.2) }, xr: { value: new THREE.Vector3(0.2, 0.15, 0.4) }, xd: { value: new THREE.Vector2(0.44, 0.84) } };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = 'uniform float xk; uniform vec3 xc; uniform vec3 xr; uniform vec2 xd; varying vec3 vObj;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 q = (vec3(abs(vObj.x), vObj.y, vObj.z) - xc) / xr; float dd = length(q);
      float inside = (1.0 - smoothstep(0.82, 1.0, dd)) * xk;
      vec2 fa = vec2(abs(vObj.x), vObj.y) - xd; float s = atan(fa.y, -fa.x) * 46.0 + 0.6 * sin(length(fa) * 40.0);
      float fib = 0.5 + 0.5 * sin(s);
      vec3 mus = mix(vec3(0.62, 0.05, 0.12), vec3(1.0, 0.42, 0.45), smoothstep(0.25, 0.95, fib));
      mus *= 0.85 + 0.35 * (1.0 - dd);
      outgoingLight = mix(outgoingLight, mus, inside);
      float edge = smoothstep(0.78, 0.96, dd) * (1.0 - smoothstep(0.96, 1.06, dd)) * xk;
      outgoingLight += vec3(1.0, 0.3, 0.35) * edge * 0.6;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toonrim-xray';
  m.userData.xray = U;
  return m;
}
// project UVs flat from the front (xy) so a fibre texture reads as straight-ish strands
export function planarUV(geo) { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + 0.5 * p.getX(i), 0.5 + 0.5 * p.getY(i)); uv.needsUpdate = true; return geo; }
// a curved fibre texture for the X-ray muscle overlay
export function fibreTexture(base = '#ff4f5e', line = '#ffd0d4', ang = 0) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  x.save(); x.translate(256, 256); x.rotate(ang); x.translate(-400, -400);
  for (let i = 0; i < 64; i++) {
    x.beginPath(); const y0 = i * 13;
    x.moveTo(0, y0); x.bezierCurveTo(260, y0 + 30, 540, y0 - 30, 800, y0 + 10);
    x.lineWidth = 3 + (i % 3); x.strokeStyle = i % 2 ? line : 'rgba(120,0,20,0.55)'; x.stroke();
  }
  x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeRook() {
  const root = new THREE.Group();
  const P = {}; // joints
  for (const k of ['ankL', 'ankR', 'kneL', 'kneR', 'hipL', 'hipR', 'pel', 'chest', 'neck', 'shL', 'shR', 'elL', 'elR', 'wrL', 'wrR', 'toeL', 'toeR', 'head'])
    P[k] = new THREE.Vector3();
  const skin = PAL.skin;
  // legs: joggers + trainers
  const thighL = limb(0.135, PAL.jog), thighR = limb(0.135, PAL.jog), shinL = limb(0.11, PAL.jog), shinR = limb(0.11, PAL.jog);
  const footGeo = new RoundedBoxGeometry(0.2, 0.14, 0.34, 4, 0.06);
  const shoeMat = toon(PAL.lime, { rim: 0.3 });
  const footL = mesh(footGeo, shoeMat, { th: 0.015 }), footR = mesh(footGeo, shoeMat, { th: 0.015 });
  for (const f of [footL, footR]) { const sole = new THREE.Mesh(new RoundedBoxGeometry(0.21, 0.045, 0.35, 2, 0.015), toon(0xffffff)); sole.position.y = -0.06; f.add(sole); }
  // arms: bare skin, teal tank top leaves the shoulders bare
  const upL = limb(0.105, skin), upR = limb(0.105, skin), foL = limb(0.09, skin), foR = limb(0.09, skin);
  const handGeo = new THREE.SphereGeometry(0.115, 20, 14);
  const handL = mesh(handGeo, toon(skin), { th: 0.014 }), handR = mesh(handGeo, toon(skin), { th: 0.014 });
  const sb = toon(PAL.coral);                       // wrist sweatbands
  const bandL = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 20), sb, { th: 0.01 }), bandR = bandL.clone(true);
  // torso: a tapered rounded body, teal tank with the 30 badge; built along +Y (pelvis at 0, neck at 1)
  const torso = new THREE.Group();
  // lathe profile (radius, height): hips, narrow waist, wide chest, rounded shoulders; flattened front-to-back
  const prof = [[0.001, 0], [0.24, 0.015], [0.33, 0.1], [0.315, 0.3], [0.35, 0.5], [0.41, 0.72], [0.4, 0.86], [0.3, 0.99], [0.13, 1.05], [0.001, 1.065]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const spl = new THREE.SplineCurve(prof).getPoints(40);
  const tgeo = new THREE.LatheGeometry(spl, 48); tgeo.scale(1, 1, 0.64); tgeo.computeVertexNormals();
  const tankMat = xrayToon(PAL.teal, { rim: 0.35, rimColor: 0xd8fff8 });
  const tank = mesh(tgeo, tankMat, { th: 0.02 });
  torso.add(tank);
  // badge on the chest: a decal plane
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true }));
  badge.position.set(0.15, 0.74, 0.255); badge.rotation.y = 0.3; badge.scale.setScalar(1.15); torso.add(badge);
  // waistband
  // joggers top: a navy ellipsoid over the pelvis, with a coral drawstring
  const shorts = mesh(new THREE.SphereGeometry(1, 40, 24), toon(PAL.jog, { rim: 0.25 }), { th: 0.018 });
  shorts.scale.set(0.345, 0.2, 0.235); shorts.position.y = 0.07; torso.add(shorts);
  for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.08, 4, 8), toon(PAL.coral)); st.position.set(s * 0.03, 0.13, 0.235); st.rotation.z = s * 0.2; torso.add(st); }
  // the X-ray muscle overlay is painted by the tank shader (see xrayToon): R.xray(region, k)
  const pecs = null, pecMat = tankMat;
  // hips glow (for "hips dropping"), a red additive ellipsoid at the pelvis
  // hips glow (for "hips dropping"): a soft red additive sprite at the pelvis
  const hipGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softGlow(), color: 0xff3040, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  hipGlow.scale.set(0.9, 0.9, 1); hipGlow.position.y = 0.1; hipGlow.renderOrder = 9; torso.add(hipGlow);

  // head: big round head (chibi proportions so the face reads on a phone), curly hair puff, coral sweatband
  const head = new THREE.Group();
  const skull = mesh(new THREE.SphereGeometry(0.3, 48, 32), toon(skin, { rim: 0.3, rimColor: 0xffe0c4 }), { th: 0.02 });
  skull.scale.set(1, 1.02, 0.96); head.add(skull);
  const hairMat = toon(0x2a1a14, { rim: 0.15 });
  const hair = new THREE.Group(); head.add(hair);
  // curly puff: a cluster of balls over the crown
  const curls = [[0, 0.24, -0.02, 0.15], [0.14, 0.2, 0.03, 0.12], [-0.14, 0.2, 0.03, 0.12], [0.07, 0.25, -0.12, 0.13], [-0.08, 0.26, -0.12, 0.13],
    [0.2, 0.08, -0.08, 0.11], [-0.2, 0.08, -0.08, 0.11], [0, 0.17, -0.2, 0.14], [0.15, 0.1, -0.2, 0.11], [-0.15, 0.1, -0.2, 0.11], [0, 0.0, -0.26, 0.12]];
  for (const [x, y, z, r] of curls) { const b = mesh(new THREE.SphereGeometry(r, 20, 14), hairMat, { th: 0.012 }); b.position.set(x, y, z); hair.add(b); }
  const band = mesh(new THREE.TorusGeometry(0.29, 0.04, 12, 48), toon(PAL.coral, { rim: 0.3 }), { th: 0.012 });
  band.rotation.x = Math.PI / 2 - 0.35; band.position.set(0, 0.13, -0.02); band.scale.set(1.02, 1.0, 1); head.add(band);
  const eyes = [], brows = [];
  for (const s of [-1, 1]) {
    const e = makeEye(0.085, skin); e.position.set(s * 0.11, 0.03, 0.245); e.rotation.y = s * 0.12; head.add(e); eyes.push(e);
    const b = makeBrow(0.07, 0.018, 0x2a1a14); b.position.set(s * 0.11, 0.115, 0.27); b.userData.y0 = 0.115; head.add(b); brows.push(b);
  }
  const nose = mesh(new THREE.SphereGeometry(0.04, 16, 10), toon(0xc97a4c), { th: 0.008 }); nose.scale.set(1, 0.85, 0.9); nose.position.set(0, -0.05, 0.29); head.add(nose);
  const mouth = makeMouth(0.06); mouth.position.set(0, -0.13, 0.265); head.add(mouth);
  for (const s of [-1, 1]) { // ears + cheeks
    const ear = mesh(new THREE.SphereGeometry(0.06, 16, 10), toon(skin), { th: 0.01 }); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * 0.29, -0.01, 0); head.add(ear);
    const ch = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 8), new THREE.MeshBasicMaterial({ color: 0xff7a7a, transparent: true, opacity: 0.45 }));
    ch.scale.set(1.3, 0.6, 0.3); ch.position.set(s * 0.17, -0.08, 0.25); head.add(ch);
  }
  // sweat drops (shown when straining)
  const sweat = [];
  for (let i = 0; i < 2; i++) {
    const d = mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }), { th: 0.006 });
    d.scale.set(0.8, 1.3, 0.8); d.position.set(0.27 - i * 0.05, 0.12 - i * 0.06, 0.12 + i * 0.05); head.add(d); sweat.push(d);
  }
  const neck = limb(0.07, skin, 0.012);
  for (const m of [thighL, thighR, shinL, shinR, footL, footR, upL, upR, foL, foR, handL, handR, bandL, bandR, torso, head, neck]) root.add(m);

  const R = { root, P, head, torso, tankMat, hipGlow, eyes, brows, mouth, sweat, badge };
  // -------- pose solver: takes joints, lays the meshes --------
  R.layout = () => {
    place(thighL, P.hipL, P.kneL); place(thighR, P.hipR, P.kneR);
    place(shinL, P.kneL, P.ankL); place(shinR, P.kneR, P.ankR);
    place(upL, P.shL, P.elL); place(upR, P.shR, P.elR);
    place(foL, P.elL, P.wrL); place(foR, P.elR, P.wrR);
    for (const [f, a, t] of [[footL, P.ankL, P.toeL], [footR, P.ankR, P.toeR]]) {
      f.position.lerpVectors(a, t, 0.5);
      _v.subVectors(t, a).normalize(); _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _v); f.quaternion.copy(_q);
    }
    for (const [h, b, w, e] of [[handL, bandL, P.wrL, P.elL], [handR, bandR, P.wrR, P.elR]]) {
      _v.subVectors(w, e).normalize();
      h.position.copy(w).addScaledVector(_v, 0.06);
      b.position.copy(w).addScaledVector(_v, -0.05); _q.setFromUnitVectors(Y, _v); b.quaternion.copy(_q);
    }
    // torso frame: up = pelvis -> chest, side = hipL -> hipR
    _v.subVectors(P.chest, P.pel); const L = _v.length(); _v.normalize();
    _w.subVectors(P.hipR, P.hipL).normalize();
    const fwd = new THREE.Vector3().crossVectors(_v, _w).normalize();
    const side = new THREE.Vector3().crossVectors(_v, fwd).normalize();
    const m = new THREE.Matrix4().makeBasis(side, _v, fwd);
    torso.quaternion.setFromRotationMatrix(m); torso.position.copy(P.pel); torso.scale.set(1, L / 0.98, 1);
    place(neck, P.chest, P.neck);
    head.position.copy(P.head);
  };
  // head orientation: face toward a direction (world), with a little tilt
  R.lookDir = (dir, roll = 0) => {
    const m = new THREE.Matrix4(); const f = dir.clone().normalize();
    const up = new THREE.Vector3(0, 1, 0); const s = new THREE.Vector3().crossVectors(up, f).normalize(); const u = new THREE.Vector3().crossVectors(f, s);
    m.makeBasis(s, u, f); head.quaternion.setFromRotationMatrix(m); head.rotateZ(roll);
  };
  R.face = ({ lid = 0, blink = 0, lx = 0, ly = 0, open = 0.08, wide = 1, brow = 0, browY = 0, sweat: sw = 0 } = {}) => {
    for (const e of eyes) setEye(e, { lid, blink, lx, ly });
    setMouth(mouth, { open, wide });
    brows.forEach((b, i) => { const sd = i === 0 ? -1 : 1; b.rotation.z = sd * brow; b.position.y = b.userData.y0 + browY; });
    sweat.forEach((d, i) => { d.visible = sw > 0.05; d.scale.set(0.8 * sw, 1.3 * sw, 0.8 * sw); });
  };
  // ghost the near (camera-side, +z) arm so the X-ray muscle underneath shows through
  const nearArm = [upR, foR, handR, bandR];
  R.ghost = (k) => {
    for (const g of nearArm) g.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.side === THREE.BackSide) { o.visible = k < 0.4; return; }
      o.material.transparent = k > 0.001; o.material.opacity = 1 - 0.86 * k; o.material.depthWrite = k < 0.4;
      if (!o.userData.c0) o.userData.c0 = o.material.color.clone(); o.material.color.copy(o.userData.c0).lerp(new THREE.Color(0x9ff5ff), 0.6 * k);
    });
  };
  R.xray = (k, c, r, d) => { const U = tankMat.userData.xray; U.xk.value = k; if (c) U.xc.value.set(...c); if (r) U.xr.value.set(...r); if (d) U.xd.value.set(...d); };
  return R;
}

// 2-bone IK in 3D: shoulder S, target T, lengths a, b, bend hint -> elbow
export function ik2(S, T, a, b, hint, out) {
  const d = Math.min(a + b - 1e-4, S.distanceTo(T));
  const u = new THREE.Vector3().subVectors(T, S).normalize();
  const n = hint.clone().sub(u.clone().multiplyScalar(hint.dot(u))).normalize();
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  out.copy(S).addScaledVector(u, a * cosA).addScaledVector(n, a * sinA);
  // wrist sits exactly on target (or on the line if out of reach)
  return out;
}

// -------- poses. Rook faces +X. dims (metres-ish) --------
export const DIM = { shin: 0.4, thigh: 0.4, torso: 0.64, up: 0.3, fore: 0.29, hipW: 0.16, shW: 0.33, neck: 0.1 };

// push-up / plank. k = 0 top (arms straight), 1 bottom. sag = hips dropping (0..1). hands planted at handX.
export function pushupPose(R, { k = 0, sag = 0, handX = 1.45, kneel = 0 } = {}) {
  const P = R.P, D = DIM;
  const shH = lerp(0.62, 0.24, k);                   // shoulder height
  const Lb = D.shin + D.thigh + D.torso;             // toe-pivot body line length (ankle -> shoulder)
  const ankY = 0.1, toeX = -0.0;
  const th = Math.asin((shH - ankY) / Lb);
  const dir = new THREE.Vector3(Math.cos(th), Math.sin(th), 0);
  for (const s of [-1, 1]) {
    const z = s * D.hipW;
    const ank = new THREE.Vector3(0.12, ankY, z);
    const hip = ank.clone().addScaledVector(dir, D.shin + D.thigh);
    hip.y -= 0.26 * sag;                              // the sag: hips fall below the line
    const kne = ank.clone().lerp(hip, 0.5); kne.y -= 0.12 * sag;
    const toe = new THREE.Vector3(-0.08, 0.04, z);
    P[s < 0 ? 'ankL' : 'ankR'].copy(ank); P[s < 0 ? 'kneL' : 'kneR'].copy(kne); P[s < 0 ? 'hipL' : 'hipR'].copy(hip); P[s < 0 ? 'toeL' : 'toeR'].copy(new THREE.Vector3(-0.02, 0.06, z).lerp(toe, 0));
  }
  // the toe/foot points down from the ankle toward the floor (on the balls of the feet)
  P.toeL.set(-0.04, 0.03, -D.hipW); P.toeR.set(-0.04, 0.03, D.hipW);
  P.pel.addVectors(P.hipL, P.hipR).multiplyScalar(0.5);
  const ankC = new THREE.Vector3(0.12, ankY, 0);
  const sh = ankC.clone().addScaledVector(dir, Lb);
  P.chest.copy(sh).addScaledVector(dir, 0.0); P.chest.y += 0.02;
  // shoulder line, a bit inside the torso top
  for (const s of [-1, 1]) {
    const S = new THREE.Vector3(sh.x - 0.03, sh.y + 0.02, s * D.shW);
    const T = new THREE.Vector3(handX, 0.09, s * (D.shW + 0.06));
    const E = new THREE.Vector3(); ik2(S, T, D.up, D.fore, new THREE.Vector3(-0.8, 0.2, s * 0.9), E);
    P[s < 0 ? 'shL' : 'shR'].copy(S); P[s < 0 ? 'elL' : 'elR'].copy(E); P[s < 0 ? 'wrL' : 'wrR'].copy(T);
  }
  P.neck.copy(P.chest).addScaledVector(dir, 0.08); P.neck.y += 0.03;
  P.head.copy(P.chest).addScaledVector(dir, 0.3); P.head.y += 0.13;
  R.layout();
}

// standing (used for intro/outro + payoff). flex = arms up in a double-biceps pose (0..1)
export function standPose(R, { flex = 0, bob = 0 } = {}) {
  const P = R.P, D = DIM;
  for (const s of [-1, 1]) {
    const z = s * D.hipW;
    P[s < 0 ? 'ankL' : 'ankR'].set(0, 0.1, z); P[s < 0 ? 'toeL' : 'toeR'].set(0.18, 0.06, z);
    P[s < 0 ? 'kneL' : 'kneR'].set(0.02, 0.1 + D.shin, z);
    P[s < 0 ? 'hipL' : 'hipR'].set(0, 0.1 + D.shin + D.thigh + bob, z);
  }
  P.pel.addVectors(P.hipL, P.hipR).multiplyScalar(0.5);
  P.chest.copy(P.pel); P.chest.y += D.torso;
  for (const s of [-1, 1]) {
    const S = new THREE.Vector3(0, P.chest.y - 0.06, s * D.shW);
    const T0 = new THREE.Vector3(0.03, S.y - D.up - D.fore + 0.03, s * (D.shW + 0.08));
    const E0 = new THREE.Vector3(); ik2(S, T0, D.up, D.fore, new THREE.Vector3(-1, 0, s * 0.3), E0);
    const E1 = new THREE.Vector3(0.02, S.y + 0.04, s * (D.shW + D.up));
    const T1 = new THREE.Vector3(0.06, E1.y + D.fore, s * (D.shW + D.up - 0.04));
    P[s < 0 ? 'shL' : 'shR'].copy(S); P[s < 0 ? 'elL' : 'elR'].copy(E0.lerp(E1, flex)); P[s < 0 ? 'wrL' : 'wrR'].copy(T0.lerp(T1, flex));
  }
  P.neck.copy(P.chest); P.neck.y += D.neck;
  P.head.copy(P.chest); P.head.y += 0.38;
  R.layout();
}

// the channel logo: teal disc, "30" inside a calendar ring, coral tick
export function logoTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); const s = size / 256;
  x.scale(s, s);
  x.fillStyle = '#1fd1b9'; x.beginPath(); x.arc(128, 128, 124, 0, Math.PI * 2); x.fill();
  x.lineWidth = 10; x.strokeStyle = '#121426'; x.stroke();
  x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(58, 62, 140, 128, 18); x.fill(); x.lineWidth = 8; x.stroke();
  x.fillStyle = '#ff5d6c'; x.beginPath(); x.roundRect(58, 62, 140, 34, [18, 18, 0, 0]); x.fill(); x.stroke();
  for (const rx of [92, 164]) { x.fillStyle = '#121426'; x.beginPath(); x.roundRect(rx - 6, 46, 12, 30, 6); x.fill(); }
  x.fillStyle = '#121426'; x.font = 'bold 84px Cond, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('30', 128, 148);
  x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 16; x.strokeStyle = '#121426';
  x.beginPath(); x.moveTo(150, 168); x.lineTo(176, 194); x.lineTo(226, 120); x.stroke();
  x.lineWidth = 9; x.strokeStyle = '#ff5d6c'; x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- FIBI: a muscle-fibre bundle sidekick ----------
export function makeFibi() {
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body);
  const mat = toon(0xff5d6c, { rim: 0.35, rimColor: 0xffd6da });
  for (let i = 0; i < 5; i++) {
    const f = mesh(new THREE.CapsuleGeometry(0.11, 0.55, 6, 14), mat, { th: 0.014 });
    f.position.set((i - 2) * 0.13, 0.5, (i % 2) * 0.03); f.scale.set(1, 1 - Math.abs(i - 2) * 0.08, 1); body.add(f);
  }
  for (const y of [0.12, 0.88]) { const t = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.1, 24), toon(0xffe9dd), { th: 0.012 }); t.position.y = y; t.scale.z = 0.55; body.add(t); }
  const eyes = [];
  for (const s of [-1, 1]) { const e = makeEye(0.08, 0xff5d6c); e.position.set(s * 0.11, 0.6, 0.15); body.add(e); eyes.push(e); }
  const mouth = makeMouth(0.06); mouth.position.set(0, 0.42, 0.15); body.add(mouth);
  return { group: g, body, eyes, mouth, set: ({ blink = 0, open = 0.3, wide = 1.3 } = {}) => { eyes.forEach(e => setEye(e, { blink })); setMouth(mouth, { open, wide }); } };
}
