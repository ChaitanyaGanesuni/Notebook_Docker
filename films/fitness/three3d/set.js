// Day 30 Club set: a rooftop gym deck at night. Wooden deck, teal mat, parapet, string lights,
// a lit city skyline, a moon. Plus props: dumbbells, the 3D day-calendar, check/cross badges, arrow, dashed ring.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, mesh, rng, clamp, lerp, easeOutBack, INK } from './toonkit.js';
import { PAL } from './rook.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildSet(scene, renderer) {
  // sky: deep navy -> violet glow on the horizon
  scene.background = canvasTex(4, 512, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0b0f26'); g.addColorStop(0.5, '#1b2050'); g.addColorStop(0.8, '#3a2c6e'); g.addColorStop(1, '#5b3a7a');
    x.fillStyle = g; x.fillRect(0, 0, 4, 512);
  });
  scene.fog = new THREE.Fog(0x2a2658, 16, 60);
  scene.add(new THREE.HemisphereLight(0xb9c4ff, 0x2b1d3a, 1.0));
  const key = new THREE.DirectionalLight(0xffe7cf, 2.4);
  key.position.set(4, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0005;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 25 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x6fe9ff, 1.5); rim.position.set(-5, 4, -6); scene.add(rim);
  const warm = new THREE.PointLight(0xffb36b, 6, 9, 1.6); warm.position.set(0.5, 2.6, 1.5); scene.add(warm);

  // deck: wood planks
  const wood = canvasTex(1024, 1024, (x, w, h) => {
    x.fillStyle = '#5a3a2c'; x.fillRect(0, 0, w, h);
    const R = rng(3);
    for (let i = 0; i < 16; i++) {
      const y = i * 64; const l = 36 + R() * 18;
      x.fillStyle = `hsl(18, 32%, ${l}%)`; x.fillRect(0, y + 3, w, 58);
      for (let k = 0; k < 14; k++) { x.strokeStyle = 'rgba(40,20,12,0.25)'; x.beginPath(); const yy = y + 8 + R() * 50; x.moveTo(0, yy); x.bezierCurveTo(300, yy + R() * 6 - 3, 700, yy + R() * 6 - 3, w, yy); x.stroke(); }
      x.fillStyle = '#2a1812'; x.fillRect(0, y, w, 4);
      const cut = R() * w; x.fillRect(cut, y, 4, 64);
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(4, 4);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshToonMaterial({ map: wood, color: 0xd8b8a8 }));
  deck.rotation.x = -Math.PI / 2; deck.receiveShadow = true; scene.add(deck);
  // mat
  const mat = mesh(new RoundedBoxGeometry(2.7, 0.04, 1.1, 3, 0.018), toon(PAL.teal, { rim: 0.1 }), { th: 0.01 });
  mat.position.set(0.75, 0.02, 0); mat.receiveShadow = true; scene.add(mat);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.06), new THREE.MeshBasicMaterial({ color: 0x0f8f7f }));
  stripe.rotation.x = -Math.PI / 2; stripe.position.set(0.75, 0.042, 0.46); scene.add(stripe);
  const s2 = stripe.clone(); s2.position.z = -0.46; scene.add(s2);
  // parapet + rail behind
  const wall = mesh(new THREE.BoxGeometry(24, 0.9, 0.35), toon(0x3a3f6e, { rim: 0.1 }), { th: 0.02 });
  wall.position.set(0, 0.45, -3.2); wall.receiveShadow = true; scene.add(wall);
  const cap = mesh(new THREE.BoxGeometry(24, 0.1, 0.5), toon(0x565c94), { th: 0.015 }); cap.position.set(0, 0.95, -3.2); scene.add(cap);
  const railMat = toon(0x8c93c9, { rim: 0.4 });
  const rail = mesh(new THREE.CylinderGeometry(0.04, 0.04, 24, 10), railMat, { th: 0.01 }); rail.rotation.z = Math.PI / 2; rail.position.set(0, 1.7, -3.2); scene.add(rail);
  for (let x = -10; x <= 10; x += 1.4) { const p = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8), railMat, { th: 0.008 }); p.position.set(x, 1.33, -3.2); scene.add(p); }
  // string lights: two catenaries of warm bulbs
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1426 });
  for (const [z, y0, x0, x1] of [[-2.9, 3.2, -6, 6], [1.0, 3.6, -6, 6]]) {
    const pts = [];
    for (let i = 0; i <= 60; i++) { const u = i / 60; const x = lerp(x0, x1, u); const y = y0 - 0.55 * Math.sin(Math.PI * ((u * 3) % 1)); pts.push(new THREE.Vector3(x, y, z)); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    pts.forEach((p, i) => { if (i % 3) return; const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), bulbMat); b.position.copy(p); b.position.y -= 0.07; scene.add(b);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc070, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(0.45); halo.position.copy(b.position); scene.add(halo); });
  }
  // skyline: three depth rows of boxes with lit window textures
  const R = rng(21);
  const winTex = (seed, hue) => canvasTex(128, 256, (x, w, h) => {
    const r = rng(seed);
    x.fillStyle = `hsl(${hue}, 35%, 14%)`; x.fillRect(0, 0, w, h);
    for (let yy = 8; yy < h - 8; yy += 18) for (let xx = 8; xx < w - 8; xx += 20) {
      const on = r() < 0.22; x.fillStyle = on ? (r() < 0.75 ? '#d9a95a' : '#6fb2cc') : `hsl(${hue}, 28%, 18%)`; x.fillRect(xx, yy, 11, 10);
    }
  });
  const texes = [winTex(1, 235), winTex(2, 250), winTex(3, 225), winTex(4, 260)];
  for (let row = 0; row < 3; row++) {
    const z = -9 - row * 7, n = 22;
    for (let i = 0; i < n; i++) {
      const w = 1.2 + R() * 2.2, h = 3 + R() * (8 + row * 4), x = -22 + i * 2.1 + R() * 0.8;
      const t = texes[(i + row) % 4].clone(); t.needsUpdate = true; t.repeat.set(w / 2, h / 4); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.5), new THREE.MeshBasicMaterial({ map: t, color: row === 0 ? 0x9a9ac4 : row === 1 ? 0x7272a0 : 0x55558a, fog: true }));
      b.position.set(x, h / 2 - 1, z); scene.add(b);
    }
  }
  // moon
  const moon = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false }));
  moon.position.set(-9, 13, -38); scene.add(moon);
  const mh = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffe9b0, transparent: true, opacity: 0.5, depthWrite: false, fog: false })); mh.scale.setScalar(9); mh.position.copy(moon.position); scene.add(mh);
  // dumbbells + bottle on the deck
  const db = (x, z, ry) => {
    const g = new THREE.Group();
    const bar = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 12), toon(0xb8bdd0, { rim: 0.5 }), { th: 0.008 }); bar.rotation.z = Math.PI / 2; g.add(bar);
    for (const s of [-1, 1]) { const w = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 6), toon(PAL.coral, { rim: 0.3 }), { th: 0.012 }); w.rotation.z = Math.PI / 2; w.position.x = s * 0.2; g.add(w); }
    g.position.set(x, 0.11, z); g.rotation.y = ry; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(g);
  };
  db(-1.0, -1.1, 0.4); db(-0.7, -1.45, -0.2);
  const bottle = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 20), toon(PAL.yellow, { rim: 0.4 }), { th: 0.01 }); bottle.position.set(2.6, 0.17, -0.9); bottle.castShadow = true; scene.add(bottle);
  const lidb = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.07, 16), toon(PAL.navy), { th: 0.008 }); lidb.position.set(2.6, 0.37, -0.9); scene.add(lidb);
  // neon logo sign on the parapet (our own brand)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.62), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.font = '190px Cond, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = '#1fd1b9'; x.shadowBlur = 40; x.fillStyle = '#c8fff6'; x.fillText('DAY 30 CLUB', w / 2, h / 2 + 8);
  }), transparent: true, depthWrite: false }));
  sign.position.set(-2.4, 2.25, -3.15); scene.add(sign);
  return { key, warm };
}

const smooth01 = (k) => k * k * (3 - 2 * k);
let _glow;
export function glowTex() {
  if (_glow) return _glow;
  _glow = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  return _glow;
}

// ---------- the 3D day-calendar badge: a desk calendar with rings and a flipping page ----------
const pageCache = {};
function pageTex(day) {
  if (pageCache[day]) return pageCache[day];
  return (pageCache[day] = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ff5d6c'; x.fillRect(0, 0, w, 62);
    x.fillStyle = '#ffffff'; x.font = '50px Cond, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('DAY', w / 2, 34);
    x.fillStyle = day === 30 ? '#12a893' : '#121426'; x.font = '170px Cond, Impact, sans-serif'; x.fillText(String(day), w / 2, 160);
  }));
}
export function makeCalendar() {
  const g = new THREE.Group();
  const back = mesh(new RoundedBoxGeometry(1.0, 1.08, 0.12, 4, 0.05), toon(PAL.navy, { rim: 0.3 }), { th: 0.02 }); back.position.z = -0.07; g.add(back);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.94), new THREE.MeshBasicMaterial({ map: pageTex(1) }));
  under.position.set(0, -0.04, 0.0); g.add(under);
  const hinge = new THREE.Group(); hinge.position.set(0, 0.43, 0.01); g.add(hinge);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.94), new THREE.MeshBasicMaterial({ map: pageTex(1), side: THREE.DoubleSide }));
  page.position.y = -0.47; hinge.add(page);
  for (const s of [-1, 1]) { const r = mesh(new THREE.TorusGeometry(0.07, 0.022, 10, 20), toon(0xc8cde0, { rim: 0.6 }), { th: 0.008 }); r.position.set(s * 0.25, 0.47, 0.0); g.add(r); }
  // set(from, to, k): page with `from` flips up and over, revealing `to`
  g.userData.set = (from, to, k) => {
    under.material.map = pageTex(to); page.material.map = pageTex(from);
    hinge.rotation.x = -Math.PI * 0.95 * clamp(k); page.visible = k < 0.98;
  };
  g.userData.set(1, 1, 0);
  return g;
}

// ---------- check / cross badge (3D coin with an extruded mark) ----------
export function makeMark(kind) {
  const outer = new THREE.Group(); const g = new THREE.Group(); outer.add(g);
  const col = kind === 'check' ? 0x2ad16b : 0xff3b4e;
  const coin = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 40), toon(col, { rim: 0.4 }), { th: 0.025 });
  coin.rotation.x = Math.PI / 2; g.add(coin);
  const sh = new THREE.Shape();
  if (kind === 'check') { sh.moveTo(-0.17, 0.0); sh.lineTo(-0.06, -0.12); sh.lineTo(0.18, 0.13); sh.lineTo(0.13, 0.18); sh.lineTo(-0.06, -0.02); sh.lineTo(-0.12, 0.05); sh.closePath(); }
  const ext = { depth: 0.05, bevelEnabled: false };
  const white = toon(0xffffff, { rim: 0 });
  if (kind === 'check') { const m = mesh(new THREE.ExtrudeGeometry(sh, ext), white, { th: 0.012 }); m.position.z = 0.04; g.add(m); }
  else for (const a of [Math.PI / 4, -Math.PI / 4]) { const m = mesh(new RoundedBoxGeometry(0.36, 0.08, 0.05, 2, 0.02), white, { th: 0.012 }); m.rotation.z = a; m.position.z = 0.06; g.add(m); }
  outer.userData.size = 0.6;
  outer.userData.pop = (t, t0, t1 = 99) => { const k = easeOutBack(clamp((t - t0) / 0.25)) * (1 - clamp((t - t1) / 0.15)); outer.scale.setScalar(Math.max(0.0001, k * outer.userData.size)); outer.visible = k > 0.001; g.rotation.y = (1 - smooth01(clamp((t - t0) / 0.2))) * 1.4; };
  return outer;
}
// dashed ring (lies in its local XY plane; billboard it to the camera)
export function makeDashRing(r = 0.4, color = 0x7dffe0) {
  const g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color, transparent: true });
  const n = 22;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, r * 0.14, 4, 8), m); d.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); d.rotation.z = a; d.renderOrder = 12; g.add(d); }
  g.userData.mat = m; return g;
}
// bouncing 3D arrow (points down its local -Y)
export function makeArrow(color = PAL.yellow) {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(-0.16, 0.18); sh.lineTo(-0.06, 0.18); sh.lineTo(-0.06, 0.42); sh.lineTo(0.06, 0.42); sh.lineTo(0.06, 0.18); sh.lineTo(0.16, 0.18); sh.closePath();
  const m = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }), toon(color, { rim: 0.4 }), { th: 0.014 });
  const g = new THREE.Group(); g.add(m); m.position.z = -0.03; return g;
}
