// Anatomy for X-ray shots: a sculpted liver (fatty <-> healthy shader) with its vessels and gallbladder, and faint
// "ghost" organs (lungs, heart, stomach, intestines) so the liver sits in a body, not an empty mannequin.
// All built in the athlete's rest space (metres, he faces +Z, his right is -X) and carried by a bone each frame
// like skinning: M(t) = boneWorld(t) * boneWorldRest^-1 * M_rest.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function vnoise(x, y, z) {
  const h = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), u), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
           L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}

// liver: a wedge. Big domed right lobe (his right, -X), thin left lobe tapering to his left (+X), a flat underside
// that meets the front in a sharp lower edge, a groove where the two lobes meet. About 22 x 14 x 15 cm.
export function liverGeometry() {
  const g0 = new THREE.IcosahedronGeometry(1, 6); g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  const g = mergeVertices(g0), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    const u = x;
    const thick = 1.0 - 0.72 * ss(-0.55, 1.0, u);
    y *= thick; z *= 1.0 - 0.45 * ss(-0.3, 1.0, u);
    if (y < 0) y *= 0.42;                                  // flat underside
    if (y < 0.05 && z > 0) y -= 0.18 * z * z * (1 - ss(0.6, 1.0, u)); // the front-lower edge comes to a sharp rim
    if (y < 0 && z > 0.2) y *= 0.55 + 0.45 * (1 - ss(0.2, 0.9, z));
    y -= 0.22 * ss(0.25, 1.0, u) * (u - 0.25);
    y += 0.12 * ss(0.2, -1.0, u) * (1 - Math.abs(y));
    x *= 1.0 + 0.08 * (y > 0 ? y : 0);
    const groove = Math.exp(-Math.pow((u - 0.2) / 0.06, 2)) * (y > 0 ? 1 : 0.5) * 0.07;
    y -= groove * Math.sign(y || 1); z -= groove * 0.5 * Math.sign(z || 1);
    const n = vnoise(x * 3 + 7, y * 3, z * 3) - 0.5;
    const r = 1 + n * 0.035;
    p.setXYZ(i, x * 0.112 * r, y * 0.072 * r, z * 0.078 * r);
  }
  g.computeVertexNormals();
  return g;
}

// fat 0..1 = how fatty; scan sweeps -X -> +X; left of the line the tissue is at `fatAfter` (an improvement, not "perfect")
export function liverMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35,
    sheen: 0.5, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xd9806a) });
  const U = { fat: { value: 0 }, fatAfter: { value: 0.25 }, glow: { value: 0 }, scan: { value: -9 } };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = 'uniform float fat; uniform float fatAfter; uniform float glow; uniform float scan; varying vec3 vObj;\n' +
      `float hsh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
       float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
         return mix(mix(mix(hsh(i), hsh(i + vec3(1,0,0)), f.x), mix(hsh(i + vec3(0,1,0)), hsh(i + vec3(1,1,0)), f.x), f.y),
                    mix(mix(hsh(i + vec3(0,0,1)), hsh(i + vec3(1,0,1)), f.x), mix(hsh(i + vec3(0,1,1)), hsh(i + vec3(1,1,1)), f.x), f.y), f.z); }
       float fbm(vec3 p){ return 0.5 * vn(p) + 0.25 * vn(p * 2.03) + 0.125 * vn(p * 4.01) + 0.0625 * vn(p * 8.1); }\n` +
      sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float fk = mix(fat, min(fat, fatAfter), step(vObj.x, scan));
          float lob = fbm(vObj * 70.0);                                   // lobule mottling
          vec3 healthy = mix(vec3(0.3, 0.05, 0.035), vec3(0.48, 0.1, 0.07), lob);
          // fatty liver: the same red-brown tissue under a pale yellow fat cast, in soft large patches + fine grain
          float fpatch = smoothstep(0.35, 0.7, fbm(vObj * 22.0 + 5.0));
          float grain = smoothstep(0.5, 0.75, fbm(vObj * 160.0 + 2.0));
          vec3 fatC = mix(vec3(0.66, 0.42, 0.18), vec3(0.82, 0.6, 0.3), lob);
          float cover = clamp(0.3 * fk + 0.32 * fk * fpatch + 0.12 * fk * grain, 0.0, 0.7);
          diffuseColor.rgb = mix(healthy, fatC, cover);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.38, 0.55, fk);`)
        .replace('#include <opaque_fragment>', `
          { float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
            vec3 gc = mix(vec3(1.0, 0.3, 0.2), vec3(1.0, 0.72, 0.3), fk);
            outgoingLight += gc * glow * (0.02 + 0.45 * fres);
            float sl = exp(-pow((vObj.x - scan) / 0.004, 2.0)); outgoingLight += vec3(0.5, 1.0, 0.85) * sl * 2.0 * step(-0.2, scan) * step(scan, 0.2); }
          #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'liver';
  return m;
}

export function makeLiver() {
  const grp = new THREE.Group();
  const mat = liverMaterial();
  const liver = new THREE.Mesh(liverGeometry(), mat); grp.add(liver);
  // gallbladder: small, matte olive, tucked under the right lobe
  const gb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshStandardMaterial({ color: 0x5d6b2c, roughness: 0.62, emissive: 0x0d1205 }));
  gb.scale.set(0.012, 0.011, 0.023); gb.position.set(-0.03, -0.03, 0.03); gb.rotation.x = 0.55; grp.add(gb);
  // vessels at the underside / back: inferior vena cava (blue), portal vein (purple), hepatic artery (red)
  const tube = (pts, r, col) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 24, r, 10, false),
    new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, emissive: col, emissiveIntensity: 0.12 })); grp.add(m); return m; };
  const cap = (q, r, col) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })); s.position.set(...q); grp.add(s); };
  tube([[-0.012, 0.03, -0.05], [-0.014, -0.01, -0.048], [-0.015, -0.045, -0.044]], 0.008, 0x34407a); cap([-0.015, -0.045, -0.044], 0.008, 0x34407a); cap([-0.012, 0.03, -0.05], 0.008, 0x34407a);
  tube([[0.0, -0.02, 0.0], [0.006, -0.038, 0.006]], 0.005, 0x6a3a7a); cap([0.006, -0.038, 0.006], 0.005, 0x6a3a7a);
  grp.userData = { mat, U: mat.userData.U, liver, gb };
  grp.setFat = (k) => { mat.userData.U.fat.value = k; const s = 1 + 0.1 * k; liver.scale.set(s, s * 1.04, s); };
  grp.setGlow = (k) => { mat.userData.U.glow.value = k; };
  grp.setScan = (x, after = 0.25) => { mat.userData.U.scan.value = x; mat.userData.U.fatAfter.value = after; };
  return grp;
}

// faint ghost organs: so the X-ray reads as a body; only the liver is in colour
export function makeGhostOrgans() {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x8fb8ff, emissive: 0x3b6fd0, emissiveIntensity: 0.35, roughness: 0.6, transparent: true, opacity: 0.08, depthWrite: false });
  const blob = (sx, sy, sz, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); grp.add(m); return m; };
  blob(0.075, 0.12, 0.085, -0.085, 1.5, 0.04, 0, 0.08); blob(0.07, 0.115, 0.085, 0.085, 1.5, 0.04, 0, -0.08);   // lungs
  blob(0.05, 0.06, 0.045, 0.025, 1.43, 0.08, 0, -0.5);                                                         // heart
  blob(0.06, 0.035, 0.045, 0.075, 1.29, 0.08, 0, 0.5);                                                         // stomach (his left)
  grp.userData.mat = mat;
  return grp;
}

export function bindToBone(obj, bone) {
  bone.updateMatrixWorld(true); obj.updateMatrix();
  const k = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(obj.matrix);
  obj.matrixAutoUpdate = false;
  return () => { obj.matrix.multiplyMatrices(bone.matrixWorld, k); obj.matrixWorldNeedsUpdate = true; };
}
export const makeSkeleton = makeGhostOrgans;   // v2 scene name
