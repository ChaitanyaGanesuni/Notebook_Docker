// Gate 1 test: 5 s, 30 fps, 1080x1920. Time comes ONLY from the frame number (deterministic).
// Shot A 0-1.7 s: push-up reps, calendar Day 1 -> 30.  Shot B 1.7-3.2 s: hips drop (red cross) -> fixed (green check).
// Shot C 3.2-5.0 s: push-in on the chest, X-ray pecs, dashed ring, arrow, check.
import * as THREE from 'three';
import { makeRook, pushupPose, logoTexture, PAL } from './rook.js';
import { buildSet, makeCalendar, makeMark, makeDashRing, makeArrow } from './set.js';
import { clamp, lerp, smooth, easeOutBack } from './toonkit.js';

{ const f = new FontFace('Cond', 'url(../fonts/cond.ttf)'); await f.load(); document.fonts.add(f); }
export const W = 1080, H = 1920, FPS = 30, FRAMES = 150;

const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.autoClear = false;

const scene = new THREE.Scene(); buildSet(scene, renderer);
const rook = makeRook(); scene.add(rook.root); rook.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 200);

// world-space callouts
const cross = makeMark('cross'), check = makeMark('check'), check2 = makeMark('check');
// callouts live in their own scene, drawn after a depth clear, so they always sit on top of the body
const callouts = new THREE.Scene();
callouts.add(new THREE.HemisphereLight(0xffffff, 0x404060, 1.5)); { const l = new THREE.DirectionalLight(0xffffff, 1.4); l.position.set(2, 4, 5); callouts.add(l); }
for (const m of [cross, check, check2]) { m.scale.setScalar(0.0001); callouts.add(m); }
const ring = makeDashRing(0.28); callouts.add(ring);
const arrow = makeArrow(); callouts.add(arrow);
// body-line guide for the form check: dashes from ankle to shoulder, red while the hips sag, green when straight
const lineMat = new THREE.MeshBasicMaterial({ color: 0xff3b4e, transparent: true });
const dashes = []; for (let i = 0; i < 16; i++) { const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.05, 4, 8), lineMat); d.rotation.z = Math.PI / 2; callouts.add(d); dashes.push(d); }

// HUD scene: the 3D calendar sits in screen space, lit on its own
const hud = new THREE.Scene();
hud.add(new THREE.HemisphereLight(0xffffff, 0x404060, 1.4));
const hk = new THREE.DirectionalLight(0xffffff, 1.6); hk.position.set(2, 3, 4); hud.add(hk);
const hudCam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50); hudCam.position.set(0, 0, 5); hudCam.lookAt(0, 0, 0);
const cal = makeCalendar(); hud.add(cal);

// ---------- timeline ----------
const SHOTS = [[0, 1.7, 'A'], [1.7, 3.2, 'B'], [3.2, 5.01, 'C']];
const shotAt = (t) => SHOTS.find(([a, b]) => t >= a && t < b);
const TEXT = [ // [start, small line, big keyword]
  [0.0, 'IF YOU DO PUSH-UPS', 'EVERY DAY'],
  [1.7, "DON'T LET YOUR", 'HIPS DROP'],
  [3.2, 'PUSH-UPS WORK YOUR', 'CHEST'],
];
const blinkAt = (t, times) => { let b = 0; for (const x of times) { const d = (t - x) / 0.13; if (d > 0 && d < 1) b = Math.max(b, Math.sin(Math.PI * d)); } return b; };
// push-up depth: smooth down/up with a short pause at the top. T = rep length
const rep = (t, T, ph = 0) => { const u = ((t + ph) / T) % 1; return u < 0.15 ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * 2 * (u - 0.15) / 0.85); };
const V = (a) => new THREE.Vector3(...a);
function cam(p0, p1, a0, a1, k, fov = 40) {
  camera.position.lerpVectors(V(p0), V(p1), k); camera.lookAt(V(a0).lerp(V(a1), k)); camera.fov = fov; camera.updateProjectionMatrix();
}

// shot C camera (overridable for framing tests via ?c=)
let CP0 = [3.7, 0.3, 2.5], CP1 = [3.25, 0.26, 2.0], CA0 = [1.25, 0.62, 0], CA1 = [1.3, 0.52, 0];
export function update(frame) {
  const t = frame / FPS;
  const [s0, s1, shot] = shotAt(t); const u = (t - s0) / (s1 - s0);
  let k = 0, sag = 0, strain = 0;
  if (shot === 'A') {
    k = rep(t, 1.15, 0.0);
    cam([1.9, 1.75, 5.6], [1.7, 1.55, 5.0], [0.98, 0.85, 0], [1.0, 0.75, 0], smooth(0, 1, u), 44);
  } else if (shot === 'B') {
    sag = 1 - smooth(2.4, 2.65, t); k = 0.05;
    cam([0.9, 0.75, 4.6], [0.95, 0.7, 4.0], [0.95, 0.62, 0], [0.95, 0.58, 0], smooth(0, 1, u), 42);
  } else {
    k = rep(t - 3.2, 1.8, 1.8 * 0.85);                      // starts at the bottom, rises, goes down again
    strain = k;
    const pk = smooth(0, 1, u);
    cam(CP0, CP1, CA0, CA1, pk, lerp(42, 36, pk));
  }
  pushupPose(rook, { k, sag });
  // head looks a bit toward the camera so the face reads; chin tucks in shot B (side view)
  const look = shot === 'B' ? V([1, -0.35, 0.25]) : V([1, -0.25, 0.75]);
  rook.lookDir(look);
  rook.face({
    blink: blinkAt(t, [0.6, 2.1, 4.6]), open: 0.08 + 0.35 * strain + (shot === 'B' && t < 2.45 ? 0.25 : 0), wide: lerp(1.1, 0.75, strain),
    brow: shot === 'B' && t < 2.45 ? -0.25 : 0.15 + 0.25 * strain, browY: shot === 'B' && t < 2.45 ? 0.02 : 0, sweat: shot === 'C' ? strain : 0,
    lx: 0.25, ly: -0.1,
  });
  // X-ray on the chest in shot C; hips glow in shot B while they sag
  rook.xray(shot === 'C' ? smooth(3.35, 3.65, t) : 0, [0.16, 0.76, 0.14], [0.24, 0.17, 0.46]);
  rook.ghost(shot === 'C' ? smooth(3.3, 3.6, t) : 0);
  rook.hipGlow.material.opacity = shot === 'B' ? 0.55 * sag * (0.75 + 0.25 * Math.sin(t * 18)) : 0;
  // callouts: billboard to the camera
  const hip = rook.P.pel.clone(); hip.y += 0.05;
  cross.position.copy(hip).add(V([0.0, 0.5, 0.35])); cross.scale.multiplyScalar(1); cross.quaternion.copy(camera.quaternion); cross.userData.pop(t, 1.9, 2.45);
  check.position.copy(cross.position); check.quaternion.copy(camera.quaternion); check.userData.pop(t, 2.6, 3.2);
  if (shot !== 'B') { cross.visible = check.visible = false; }
  { const a = rook.P.ankR.clone(), b = rook.P.shR.clone(); a.z = b.z = 0.42; const dir = b.clone().sub(a); const ang = Math.atan2(dir.y, dir.x);
    const show = shot === 'B' ? clamp((t - 1.78) / 0.15) : 0; lineMat.opacity = show;
    lineMat.color.set(t < 2.55 ? 0xff3b4e : 0x2ad16b);
    dashes.forEach((d, i) => { d.visible = show > 0; d.position.lerpVectors(a, b, (i + 0.5) / dashes.length); d.rotation.set(0, 0, ang + Math.PI / 2); }); }
  const chest = rook.P.chest.clone().lerp(rook.P.pel, 0.12); chest.y -= 0.15;
  ring.visible = arrow.visible = check2.visible = shot === 'C';
  ring.position.copy(chest); ring.quaternion.copy(camera.quaternion);
  const rk = easeOutBack(clamp((t - 3.5) / 0.3)); ring.scale.setScalar(Math.max(0.001, rk)); ring.rotation.z = t * 0.6;
  ring.userData.mat.opacity = clamp((t - 3.5) / 0.2);
  // arrow points at the chest from below-front, bouncing
  const ak = clamp((t - 3.7) / 0.25);
  const cR = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), cU = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  arrow.position.copy(chest).addScaledVector(cU, -0.42 - 0.05 * Math.abs(Math.sin(t * 9))).addScaledVector(cR, -0.05);
  arrow.quaternion.copy(camera.quaternion); arrow.rotateZ(Math.PI); arrow.scale.setScalar(Math.max(0.001, easeOutBack(ak) * 0.55));
  check2.position.copy(chest).addScaledVector(cR, -0.42).addScaledVector(cU, 0.22); check2.quaternion.copy(camera.quaternion); check2.userData.size = 0.42; check2.userData.pop(t, 4.1);
  if (shot !== 'C') check2.visible = false;

  // calendar in shot A: pops in, Day 1 -> 30 flip
  cal.visible = shot === 'A';
  const ck = easeOutBack(clamp((t + 0.2) / 0.3));
  cal.position.set(-0.27, 0.5, 0); cal.scale.setScalar(0.36 * ck + 0.0001);
  cal.rotation.set(-0.12, 0.35 + 0.05 * Math.sin(t * 2), 0.06 * Math.sin(t * 3));
  const flip = clamp((t - 0.95) / 0.28);
  if (t < 0.95) cal.userData.set(1, 1, 0); else cal.userData.set(1, 30, flip);

  renderer.clear(); renderer.render(scene, camera); renderer.clearDepth(); renderer.render(callouts, camera); renderer.clearDepth(); renderer.render(hud, hudCam);
}

// ---------- 2D overlay: brand chip, two-line top text, dose chip ----------
const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
const cx = comp.getContext('2d');
const logo = new Image(); { const c = document.createElement('canvas'); logo.src = logoTexture(128).image.toDataURL(); }
function stroked(text, x, y, size, fill, stroke = '#121426', lw = 14) {
  cx.font = `${size}px Cond`; cx.lineJoin = 'round'; cx.lineWidth = lw; cx.strokeStyle = stroke; cx.strokeText(text, x, y); cx.fillStyle = fill; cx.fillText(text, x, y);
}
function overlay(t) {
  cx.drawImage(canvas, 0, 0);
  const v = cx.createRadialGradient(W / 2, H * 0.45, H * 0.3, W / 2, H * 0.5, H * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(5,6,20,0.45)'); cx.fillStyle = v; cx.fillRect(0, 0, W, H);
  // top scrim so the text always reads over the skyline
  const g = cx.createLinearGradient(0, 0, 0, 560); g.addColorStop(0, 'rgba(10,12,32,0.7)'); g.addColorStop(1, 'rgba(10,12,32,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, 560);
  // brand chip
  cx.textAlign = 'left'; cx.textBaseline = 'middle';
  cx.drawImage(logo, W / 2 - 128, 92, 56, 56); stroked('DAY 30 CLUB', W / 2 - 62, 122, 48, '#ffffff', '#121426', 8);
  // top text: pops when it changes
  const cur = [...TEXT].reverse().find(([a]) => t >= a);
  const pk = easeOutBack(clamp((t - cur[0] + (cur[0] === 0 ? 0.12 : 0)) / 0.18));
  cx.save(); cx.textAlign = 'center'; cx.translate(W / 2, 300); cx.scale(0.85 + 0.15 * pk, 0.85 + 0.15 * pk); cx.globalAlpha = cur[0] === 0 ? 1 : clamp((t - cur[0]) / 0.08);
  stroked(cur[1], 0, -70, 78, '#ffffff', '#121426', 12);
  const big = cur[2]; let size = 168; cx.font = `${size}px Cond`; const wd = cx.measureText(big).width; if (wd > W - 120) size *= (W - 120) / wd;
  stroked(big, 0, 60, size, '#ffd23f', '#121426', 20);
  cx.restore();
  // dose chip beside the calendar in shot A
  if (t < 1.7) {
    const a = easeOutBack(clamp((t - 0.25) / 0.25));
    cx.save(); cx.translate(735, 640); cx.scale(a, a); cx.textAlign = 'center';
    cx.beginPath(); cx.roundRect(-130, -55, 260, 110, 26); cx.fillStyle = '#ff5d6c'; cx.fill(); cx.lineWidth = 8; cx.strokeStyle = '#121426'; cx.stroke();
    stroked('3 × 10', 0, 6, 92, '#ffffff', '#121426', 10); cx.restore();
  }
}

window.ready = true;
window.renderFrame = (n, type = 'image/png') => { update(n); overlay(n / FPS); return comp.toDataURL(type, 0.95); };
window.META = { W, H, FPS, FRAMES };
document.body.appendChild(comp); comp.style.width = '270px';
