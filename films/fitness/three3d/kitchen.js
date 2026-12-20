// A small modern kitchen built from boxes and canvas textures (no downloaded assets), plus the props:
// an unbranded cola can, a water bottle and sugar cubes. He stands at the island (its near edge at z = 0.32).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const C = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const std = (o) => new THREE.MeshStandardMaterial(o);
export const TOP = 0.92;

export function makeKitchen() {
  const g = new THREE.Group();
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; g.add(b); return b; };
  // floor: warm oak planks
  const oak = C(1024, 1024, (x, w, h) => { for (let i = 0; i < 8; i++) { const l = 52 + (i * 37) % 22; x.fillStyle = `rgb(${l + 40},${l + 18},${l})`; x.fillRect(0, i * h / 8, w, h / 8);
    for (let k = 0; k < 40; k++) { x.strokeStyle = `rgba(30,15,5,${0.05 + 0.05 * Math.random()})`; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); const yy = i * h / 8 + Math.random() * h / 8; x.moveTo(0, yy); x.bezierCurveTo(w / 3, yy + 6, w * 2 / 3, yy - 6, w, yy); x.stroke(); }
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(0, i * h / 8, w, 3); x.fillRect(((i * 331) % w), i * h / 8, 3, h / 8); } });
  oak.wrapS = oak.wrapT = THREE.RepeatWrapping; oak.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), std({ map: oak, roughness: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  // back wall, subway-tile splash, side wall
  const wall = std({ color: 0x2a323c, roughness: 0.92 });
  const bw = new THREE.Mesh(new THREE.PlaneGeometry(12, 4), wall); bw.position.set(0, 2, -1.45); bw.receiveShadow = true; g.add(bw);
  const sw = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), wall); sw.position.set(-2.6, 2, 1.5); sw.rotation.y = Math.PI / 2; g.add(sw);
  const tiles = C(1024, 512, (x, w, h) => { x.fillStyle = '#9aa3a8'; x.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let c = -1; c < 9; c++) { const ox = (r % 2) * 64;
    const gg = x.createLinearGradient(0, r * 64, 0, r * 64 + 60); gg.addColorStop(0, '#b9bcbd'); gg.addColorStop(1, '#a3a7a9'); x.fillStyle = gg; x.fillRect(c * 128 + ox + 3, r * 64 + 3, 122, 58); } });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(4, 1);
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.72), std({ map: tiles, roughness: 0.25, metalness: 0 })); sp.position.set(0.2, TOP + 0.36, -1.44); g.add(sp);
  // back run of cabinets with a stone top, upper cabinets, handles
  const navy = std({ color: 0x1c2735, roughness: 0.55 }), stone = new THREE.MeshPhysicalMaterial({ color: 0xbdb7ad, roughness: 0.38, clearcoat: 0.3, clearcoatRoughness: 0.3 });
  const steel = std({ color: 0xc8ccd2, metalness: 0.9, roughness: 0.3 });
  box(4.4, TOP - 0.04, 0.62, navy, 0.2, (TOP - 0.04) / 2, -1.13); box(4.44, 0.04, 0.66, stone, 0.2, TOP - 0.02, -1.11);
  box(1.9, 0.62, 0.36, navy, 1.35, 2.02, -1.27); box(1.0, 0.62, 0.36, navy, -1.6, 2.02, -1.27);
  // open shelf behind him at head height: jars, a plant, a wall clock -> reads "kitchen" in every close shot
  const oakM = std({ color: 0x7a5236, roughness: 0.6 });
  box(1.3, 0.035, 0.24, oakM, -0.15, 1.72, -1.32);
  const glassJ = new THREE.MeshPhysicalMaterial({ color: 0xd8e6e8, roughness: 0.08, transparent: true, opacity: 0.45 });
  const fills = [0xe8d9b0, 0xc48a4a, 0x8a5a2a, 0xf0ece2, 0x5b7a3a];
  for (let i = 0; i < 5; i++) { const h = 0.14 + 0.05 * (i % 2); const x = -0.62 + i * 0.2;
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h, 24), glassJ); jar.position.set(x, 1.74 + h / 2, -1.32); g.add(jar);
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, h * 0.65, 24), std({ color: fills[i], roughness: 0.9 })); fl.position.set(x, 1.74 + h * 0.33, -1.32); g.add(fl);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 24), oakM); lid.position.set(x, 1.74 + h + 0.01, -1.32); g.add(lid); }
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 48), std({ color: 0xf2efe8, roughness: 0.5 })); clock.rotation.x = Math.PI / 2; clock.position.set(0.75, 1.95, -1.42); g.add(clock);
  const rimC = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 8, 48), std({ color: 0x222222, roughness: 0.4 })); rimC.position.set(0.75, 1.95, -1.405); g.add(rimC);
  for (const [a, l] of [[0.6, 0.09], [2.2, 0.12]]) { const hd = new THREE.Mesh(new THREE.BoxGeometry(0.008, l, 0.004), std({ color: 0x111111 })); hd.position.set(0.75 + Math.sin(a) * l / 2, 1.95 + Math.cos(a) * l / 2, -1.39); hd.rotation.z = -a; g.add(hd); }
  for (let i = 0; i < 6; i++) { box(0.012, 0.012, 0.03, steel, -1.75 + i * 0.75, TOP - 0.12, -0.8); box(0.22, 0.012, 0.012, steel, -1.75 + i * 0.75, TOP - 0.12, -0.79); }
  // a fridge (brushed steel) on the left
  box(0.9, 2.0, 0.7, std({ color: 0xaab0b8, metalness: 0.85, roughness: 0.38 }), -1.95, 1.0, -1.05);
  box(0.02, 0.6, 0.03, steel, -1.55, 1.25, -0.69);
  // window with warm daylight (out of focus it makes soft highlights)
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.95), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.42, 1.15) })); win.position.set(-0.75, 1.95, -1.43); g.add(win);
  for (const [w, h, x, y] of [[1.18, 0.05, -0.75, 2.45], [1.18, 0.05, -0.75, 1.45], [0.05, 1.0, -1.32, 1.95], [0.05, 1.0, -0.18, 1.95], [0.03, 0.95, -0.75, 1.95]]) box(w, h, 0.05, std({ color: 0xf2f0ea, roughness: 0.6 }), x, y, -1.42);
  // a plant on the back counter, a fruit bowl, a kettle: life in the background
  const pot = box(0.16, 0.16, 0.16, std({ color: 0xd9cfc0, roughness: 0.8 }), 1.6, TOP + 0.08, -1.15);
  for (let i = 0; i < 9; i++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), std({ color: 0x2f6b34, roughness: 0.7 })); lf.scale.set(0.35, 1, 0.12); lf.position.set(1.6 + 0.06 * Math.sin(i * 2.3), TOP + 0.26 + 0.05 * Math.cos(i * 1.7), -1.15 + 0.06 * Math.cos(i * 2.3)); lf.rotation.set(0.4 * Math.sin(i), i * 0.7, 0.5 * Math.cos(i * 1.3)); g.add(lf); }
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 28), std({ color: 0xb8bcc4, metalness: 0.9, roughness: 0.25 })); kettle.position.set(0.25, TOP + 0.11, -1.15); kettle.castShadow = true; g.add(kettle);
  // pendant lamps over the island (emissive shades; the light itself is the scene's key)
  for (const x of [-0.45, 0.45]) { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, 0.16, 28, 1, true), std({ color: 0x15181d, roughness: 0.5, side: THREE.DoubleSide })); sh.position.set(x, 2.25, 0.62); g.add(sh);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.2, 0.85) })); bulb.position.set(x, 2.19, 0.62); g.add(bulb);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.2, 6), std({ color: 0x111111 })); cord.position.set(x, 2.93, 0.62); g.add(cord); }
  // the island he stands at
  box(1.7, TOP - 0.04, 0.62, navy, 0, (TOP - 0.04) / 2, 0.63);
  box(1.78, 0.045, 0.7, stone, 0, TOP - 0.0225, 0.63);
  return g;
}

function labelTex(kind) {
  return C(1024, 512, (x, w, h) => {
    if (kind === 'cola') {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#7d0c16'); g.addColorStop(0.5, '#c8172a'); g.addColorStop(1, '#7d0c16'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = '#d9dde3'; x.fillRect(0, 0, w, 26); x.fillRect(0, h - 26, w, 26);
      x.fillStyle = 'rgba(255,255,255,0.14)'; for (let i = 0; i < 2; i++) { x.beginPath(); x.ellipse(w * (0.25 + 0.5 * i), h * 0.5, 60, 160, 0, 0, Math.PI * 2); x.fill(); }
      x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 150px Cond';
      for (const cxp of [w * 0.25, w * 0.75]) { x.save(); x.translate(cxp, h * 0.5); x.rotate(-Math.PI / 2); x.fillText('COLA', 0, 0); x.restore(); }
      x.font = 'bold 34px Cond'; x.fillStyle = 'rgba(255,255,255,0.8)'; x.fillText('330 ml', w * 0.5, h - 60);
    } else {
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1e88e5'); g.addColorStop(1, '#0d47a1');
      x.fillStyle = g; x.fillRect(0, h * 0.62, w, h * 0.38);
      x.fillStyle = '#0d47a1'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 170px Cond';
      for (const cxp of [w * 0.25, w * 0.75]) x.fillText('WATER', cxp, h * 0.36);
    }
  });
}

export function makeCan() {
  const g = new THREE.Group();
  const lab = labelTex('cola'); lab.wrapS = THREE.RepeatWrapping;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.098, 48, 1, true), new THREE.MeshPhysicalMaterial({ map: lab, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }));
  const alu = new THREE.MeshStandardMaterial({ color: 0xd4d8de, metalness: 1, roughness: 0.22 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.033, 0.01, 48), alu); top.position.y = 0.054;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 48), alu); lid.position.y = 0.06;
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.0015, 0.008), alu); tab.position.set(0, 0.0625, 0.006);
  const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.026, 0.012, 48), alu); bot.position.y = -0.055;
  for (const m of [body, top, lid, tab, bot]) { m.castShadow = true; g.add(m); }
  g.userData.h = 0.122; g.userData.r = 0.033;
  return g;
}

export function makeBottle() {
  const g = new THREE.Group();
  const clear = new THREE.MeshPhysicalMaterial({ color: 0xe8f6ff, roughness: 0.04, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const water = new THREE.MeshPhysicalMaterial({ color: 0x9fd6ff, roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false });
  const pts = []; for (let i = 0; i <= 30; i++) { const y = i / 30 * 0.23; const r = y < 0.17 ? 0.034 - 0.0015 * Math.sin(y * 60) : 0.034 - 0.022 * Math.sin(Math.min(1, (y - 0.17) / 0.05) * Math.PI / 2); pts.push(new THREE.Vector2(r, y)); }
  const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), clear); shell.position.y = -0.115;
  const wat = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.15, 40), water); wat.position.y = -0.035;
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.0345, 0.06, 48, 1, true), new THREE.MeshStandardMaterial({ map: labelTex('water'), roughness: 0.5 })); lab.position.y = -0.02;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.02, 24), new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.4 })); cap.position.y = 0.125;
  for (const m of [shell, wat, lab, cap]) { m.castShadow = m !== wat; g.add(m); }
  g.userData.h = 0.25; g.userData.r = 0.034;
  return g;
}

export function makeCubes(n = 14) {
  const geo = new RoundedBoxGeometry(0.018, 0.018, 0.018, 2, 0.0025);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.3, emissive: 0x222222 });
  const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = true; im.frustumCulled = false;
  return im;
}
