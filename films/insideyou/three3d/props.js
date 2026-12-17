// Inside You props: the viewer ("you", asleep or scrolling in bed), phone, alarm clock, pill, caffeine molecule, mallet, hand.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, mesh, makeEye, setEye, makeMouth, setMouth, makeBrow, rng, clamp, lerp, INK } from './cast.js';

const SKIN = 0xf2c39b;

// ---------- "you": a person in bed. eyes open (scrolling) or shut (asleep), smile or frown ----------
export function makeSleeper() {
  const g = new THREE.Group();
  const wood = toon(0x7a4a2e, { rim: 0.2 });
  const frame = mesh(new RoundedBoxGeometry(2.6, 0.5, 4.2, 4, 0.08), wood, { th: 0.03 }); frame.position.y = 0.25; g.add(frame);
  const head = mesh(new RoundedBoxGeometry(2.7, 1.5, 0.22, 4, 0.08), wood, { th: 0.03 }); head.position.set(0, 0.85, -2.1); g.add(head);
  const mattress = mesh(new RoundedBoxGeometry(2.4, 0.35, 4.0, 4, 0.12), toon(0xf4f1ff, { rim: 0.2 }), { th: 0.025 }); mattress.position.y = 0.62; g.add(mattress);
  const pillow = mesh(new RoundedBoxGeometry(1.5, 0.32, 0.8, 5, 0.15), toon(0xbcd4ff, { rim: 0.2 }), { th: 0.025 }); pillow.position.set(0, 0.92, -1.5); g.add(pillow);
  // blanket: a lumpy rounded slab over the body
  const bgeo = new RoundedBoxGeometry(2.5, 0.42, 2.9, 6, 0.2);
  { const p = bgeo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y > 0) v.y += 0.18 * Math.exp(-(v.x * v.x) / 0.5) * (0.6 + 0.4 * Math.cos(v.z * 1.6)); p.setXYZ(i, v.x, v.y, v.z); } bgeo.computeVertexNormals(); }
  const blanket = mesh(bgeo, toon(0x6b5bd6, { rim: 0.3, rimColor: 0xd8d0ff }), { th: 0.03 }); blanket.position.set(0, 0.95, 0.45); g.add(blanket);
  // head on the pillow, facing up-ish toward the camera
  const face = new THREE.Group(); face.position.set(0, 1.42, -1.25); face.rotation.x = -0.75; g.add(face);
  const skull = mesh(new THREE.SphereGeometry(0.52, 40, 28), toon(SKIN, { rim: 0.25, rimColor: 0xffe0c8 }), { th: 0.03 }); face.add(skull);
  const hair = mesh(new THREE.SphereGeometry(0.56, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.42), toon(0x3a2418, { rim: 0.15 }), { th: 0.025 });
  hair.rotation.x = -0.5; hair.position.set(0, 0.04, -0.06); face.add(hair);
  const eyes = [];
  for (const s of [-1, 1]) { const e = makeEye(0.12, SKIN); e.position.set(s * 0.19, 0.08, 0.45); face.add(e); eyes.push(e); }
  const brows = []; for (const s of [-1, 1]) { const b = makeBrow(0.11, 0.025, 0x3a2418); b.position.set(s * 0.19, 0.25, 0.48); face.add(b); brows.push(b); }
  const nose = mesh(new THREE.SphereGeometry(0.07, 16, 10), toon(0xe8a982), { th: 0.012 }); nose.position.set(0, -0.04, 0.52); face.add(nose);
  const mouth = makeMouth(0.09); mouth.position.set(0, -0.2, 0.47); face.add(mouth);
  // smile / frown arc (a thin torus segment) drawn over the mouth when it is closed
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.017, 8, 20, Math.PI * 0.8), new THREE.MeshBasicMaterial({ color: 0x5a2a20 }));
  arc.position.set(0, -0.17, 0.5); face.add(arc);
  // arm + phone (used while scrolling)
  const arm = new THREE.Group(); arm.position.set(0.95, 1.25, -0.75); g.add(arm);
  const fore = mesh(new THREE.CapsuleGeometry(0.11, 0.7, 6, 12), toon(0x9c8cf0), { th: 0.02 }); fore.rotation.x = -1.1; fore.position.set(0, 0.25, 0.25); arm.add(fore);
  const phone = makePhone(0.5); phone.group.position.set(0.1, 0.75, 0.45); phone.group.rotation.set(-1.0, -0.5, 0.35); arm.add(phone.group);
  // zzz
  const z = new THREE.Group(); face.add(z); z.position.set(0.45, 0.6, 0.2);
  const zs = [];
  for (let i = 0; i < 3; i++) { const t = zText(); t.scale.setScalar(0.22 + i * 0.09); z.add(t); zs.push(t); }
  const s = { group: g, face, eyes, brows, mouth, arc, arm, phone, zs, blanket };
  s.set = ({ asleep = true, mood = 'calm', blink = 0, talk = 0, t = 0, phoneOn = false, lx = 0, ly = 0 }) => {
    for (const e of eyes) setEye(e, { lid: asleep ? 1 : 0.15, blink, lx, ly });
    const fr = mood === 'frown', smile = mood === 'smile' || mood === 'calm';
    brows.forEach((b, i) => { const sd = i ? 1 : -1; b.rotation.z = sd * (fr ? 0.35 : -0.08); b.position.y = fr ? 0.22 : 0.25; });
    setMouth(mouth, { open: talk, wide: 0.9 });
    mouth.visible = talk > 0.05; arc.visible = !mouth.visible;
    arc.rotation.z = smile ? Math.PI * 1.1 : Math.PI * 0.1; arc.position.y = smile ? -0.17 : -0.24;
    arm.visible = phoneOn; phone.update(t, phoneOn);
    z.visible = asleep;
    zs.forEach((q, i) => { const u = ((t * 0.5 + i / 3) % 1); q.position.set(u * 0.35, u * 0.9, 0); q.material.opacity = Math.sin(Math.PI * u); });
    blanket.scale.y = 1 + 0.03 * Math.sin(t * 2.2);
  };
  return s;
}
function zText() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.font = 'bold 110px Cond, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 12; x.strokeStyle = '#1b1024'; x.strokeText('Z', 64, 68); x.fillStyle = '#fff'; x.fillText('Z', 64, 68);
  const m = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  return new THREE.Sprite(m);
}

// ---------- phone with a live scrolling feed ----------
export function makePhone(h = 1) {
  const group = new THREE.Group();
  const body = mesh(new RoundedBoxGeometry(0.5 * h, h, 0.06 * h, 4, 0.06 * h), toon(0x22222e, { rim: 0.4, rimColor: 0x9fd8ff }), { th: 0.012 * h });
  group.add(body);
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.44 * h, 0.92 * h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.z = 0.032 * h; group.add(screen);
  const light = new THREE.PointLight(0x8fd0ff, 0, 3.5 * h, 1.5); light.position.z = 0.4 * h; group.add(light);
  const R = rng(5), cards = Array.from({ length: 12 }, () => ({ h: 90 + R() * 110, c: ['#ff5f8f', '#ffd23f', '#5ce1ff', '#9b7bff', '#7dff9a'][Math.floor(R() * 5)] }));
  const update = (t, on) => {
    x.fillStyle = '#10142a'; x.fillRect(0, 0, 256, 512);
    if (on) {
      let y = -((t * 260) % 1400);
      for (let k = 0; k < 24; k++) { const cd = cards[k % 12]; x.fillStyle = cd.c; x.beginPath(); x.roundRect(16, y, 224, cd.h, 14); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(28, y + cd.h - 26, 120, 10); y += cd.h + 18; }
    }
    tex.needsUpdate = true; light.intensity = on ? 2.5 : 0;
  };
  return { group, update, light };
}

// ---------- alarm clock showing 7:00 ----------
export function makeAlarm() {
  const g = new THREE.Group();
  const red = toon(0xe8344c, { rim: 0.4 });
  const body = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 40), red, { th: 0.02 }); body.rotation.x = Math.PI / 2; body.position.y = 0.5; g.add(body);
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#fffbe8'; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill();
  x.fillStyle = '#1b1024'; x.font = 'bold 92px Cond, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7:00', 128, 138);
  const faceM = new THREE.Mesh(new THREE.CircleGeometry(0.35, 40), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
  faceM.material.map.colorSpace = THREE.SRGBColorSpace; faceM.position.set(0, 0.5, 0.135); g.add(faceM);
  const bells = [];
  for (const s of [-1, 1]) {
    const b = mesh(new THREE.SphereGeometry(0.18, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xffc21a, { rim: 0.4 }), { th: 0.015 });
    b.position.set(s * 0.3, 0.86, 0); b.rotation.z = -s * 0.5; g.add(b); bells.push(b);
  }
  for (const s of [-1, 1]) { const l = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 8), toon(0x333344), { th: 0.01 }); l.position.set(s * 0.25, 0.16, 0); l.rotation.z = s * 0.4; g.add(l); }
  const outer = new THREE.Group(); outer.add(g);
  return { group: outer, ring: (k) => { g.rotation.z = 0.12 * k * Math.sin(k * 90); g.position.x = 0.02 * k * Math.sin(k * 130); } };
}

// ---------- the pill (the study used a 400 mg caffeine pill) ----------
export function makePill() {
  const g = new THREE.Group();
  const a = mesh(new THREE.CapsuleGeometry(0.16, 0.22, 8, 16, 1), toon(0xffffff, { rim: 0.3 }), { th: 0.015 });
  const b = mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.2, 24), toon(0xff4f6a, { rim: 0.3 }), { th: 0 });
  const capB = mesh(new THREE.SphereGeometry(0.162, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xff4f6a), { th: 0 });
  b.position.y = 0.1; capB.position.y = 0.2; g.add(a); g.add(b); g.add(capB);
  g.rotation.z = Math.PI / 2;
  const w = new THREE.Group(); w.add(g); return w;
}

// ---------- a caffeine molecule (fused 6+5 rings, cartoon), that can shatter ----------
export function makeCaffeine(scale = 1) {
  const g = new THREE.Group(); g.scale.setScalar(scale);
  const atoms = [], P = [];
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; P.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5]); }
  const sx = 0.5 * Math.cos(Math.PI / 6);
  P.push([sx + 0.62, 0.42], [sx + 0.92, 0], [sx + 0.62, -0.42]);
  const bonds = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 7], [7, 8], [8, 5]];
  const cols = [0x6b4a2b, 0x5ec8ff, 0x6b4a2b, 0xff5a5a, 0x6b4a2b, 0x6b4a2b, 0x5ec8ff, 0x6b4a2b, 0x5ec8ff];
  P.forEach(([x, y], i) => { const m = mesh(new THREE.SphereGeometry(0.17, 20, 14), toon(cols[i], { rim: 0.3 }), { th: 0.02 }); m.position.set(x, y, 0); g.add(m); atoms.push(m); });
  const sticks = [];
  for (const [i, j] of bonds) {
    const a = new THREE.Vector3(...P[i], 0), b = new THREE.Vector3(...P[j], 0), d = b.clone().sub(a);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, d.length(), 8), toon(0xeeeeee, { rim: 0 }));
    s.position.copy(a.clone().add(b).multiplyScalar(0.5)); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(s); sticks.push(s);
  }
  const R = rng(17), vel = atoms.map(a => new THREE.Vector3(a.position.x * 2 + (R() - 0.5), 1.5 + R() * 2, (R() - 0.5) * 2));
  const base = atoms.map(a => a.position.clone());
  const shatter = (k) => {   // k = seconds since the hit (<0: whole)
    const on = k > 0;
    sticks.forEach(s => s.visible = !on);
    atoms.forEach((a, i) => { if (!on) { a.position.copy(base[i]); a.scale.setScalar(1); return; }
      a.position.set(base[i].x + vel[i].x * k, base[i].y + vel[i].y * k - 4.5 * k * k, base[i].z + vel[i].z * k);
      a.scale.setScalar(Math.max(0, 1 - k * 1.1)); });
  };
  return { group: g, shatter };
}

// ---------- the liver's mallet ----------
export function makeMallet() {
  const g = new THREE.Group();
  const handle = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 12), toon(0xc58b4f), { th: 0.012 }); handle.position.y = -0.35; g.add(handle);
  const head = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.4, 24), toon(0x9aa3b5, { rim: 0.5 }), { th: 0.02 }); head.rotation.z = Math.PI / 2; head.position.y = -0.72; g.add(head);
  return g;
}

// ---------- your hand, reaching ----------
export function makeHand() {
  const g = new THREE.Group();
  const skin = toon(SKIN, { rim: 0.3, rimColor: 0xffe0c8 });
  const sleeve = mesh(new THREE.CylinderGeometry(0.26, 0.3, 1.6, 24), toon(0x6b5bd6, { rim: 0.3 }), { th: 0.025 }); sleeve.rotation.z = Math.PI / 2; sleeve.position.x = -1.1; g.add(sleeve);
  const wrist = mesh(new THREE.CapsuleGeometry(0.17, 0.3, 6, 12), skin, { th: 0.02 }); wrist.rotation.z = Math.PI / 2; wrist.position.x = -0.2; g.add(wrist);
  const palm = mesh(new RoundedBoxGeometry(0.55, 0.42, 0.22, 4, 0.1), skin, { th: 0.02 }); palm.position.x = 0.15; g.add(palm);
  for (let i = 0; i < 4; i++) { const f = mesh(new THREE.CapsuleGeometry(0.065, 0.28, 6, 10), skin, { th: 0.015 }); f.rotation.z = Math.PI / 2 - 0.25; f.position.set(0.55, 0.15 - i * 0.1, 0.02); g.add(f); }
  const th = mesh(new THREE.CapsuleGeometry(0.07, 0.22, 6, 10), skin, { th: 0.015 }); th.rotation.z = 0.9; th.position.set(0.3, 0.27, 0.08); g.add(th);
  return g;
}
