// Anatomy for X-ray shots: a sculpted liver (fatty <-> healthy shader), gallbladder, ribcage and spine.
// All built in the athlete's rest space (metres, he faces +Z, his right is -X) and carried by a bone each frame
// like skinning: M(t) = boneWorld(t) * boneWorldRest^-1 * M_rest.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
// a cheap smooth 3D noise for organic surface bumps
function vnoise(x, y, z) {
  const h = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), u), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
           L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}

// liver: a wedge. Big domed right lobe (his right, -X), thin left lobe tapering across to his left (+X),
// a flatter underside, a groove where the two lobes meet. Size ~22 x 14 x 15 cm.
export function liverGeometry() {
  const g0 = new THREE.IcosahedronGeometry(1, 6); g0.deleteAttribute('normal'); g0.deleteAttribute('uv'); const g = mergeVertices(g0), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    const u = x;                                   // -1 his right ... +1 his left
    const thick = 1.0 - 0.7 * ss(-0.55, 1.0, u);   // the left lobe is thin
    y *= thick; z *= 1.0 - 0.45 * ss(-0.3, 1.0, u);
    if (y < 0) y *= 0.55;                          // flatter underside (the visceral surface)
    y -= 0.22 * ss(0.25, 1.0, u) * (u - 0.25);     // the left lobe's tip dips down
    y += 0.12 * ss(0.2, -1.0, u) * (1 - Math.abs(y)); // the right lobe is the tallest part
    x *= 1.0 + 0.08 * (y > 0 ? y : 0);
    const groove = Math.exp(-Math.pow((u - 0.2) / 0.07, 2)) * (y > 0 ? 1 : 0.4) * 0.06;
    y -= groove * Math.sign(y || 1); z -= groove * 0.5 * Math.sign(z || 1);
    const n = vnoise(x * 3 + 7, y * 3, z * 3) - 0.5;
    const r = 1 + n * 0.05;
    p.setXYZ(i, x * 0.112 * r, y * 0.072 * r, z * 0.078 * r);
  }
  g.computeVertexNormals();
  return g;
}

// liver material: wet red-brown tissue, or (fat=1) pale, yellow-tan and mottled with fat droplets
export function liverMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.3,
    sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff9a7a) });
  const U = { fat: { value: 0 }, glow: { value: 0 }, scan: { value: -9 } };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = 'uniform float fat; uniform float glow; uniform float scan; varying vec3 vObj;\n' +
      `float hsh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
       float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
         return mix(mix(mix(hsh(i), hsh(i + vec3(1,0,0)), f.x), mix(hsh(i + vec3(0,1,0)), hsh(i + vec3(1,1,0)), f.x), f.y),
                    mix(mix(hsh(i + vec3(0,0,1)), hsh(i + vec3(1,0,1)), f.x), mix(hsh(i + vec3(0,1,1)), hsh(i + vec3(1,1,1)), f.x), f.y), f.z); }
       float fbm(vec3 p){ return 0.5 * vn(p) + 0.25 * vn(p * 2.03) + 0.125 * vn(p * 4.01) + 0.0625 * vn(p * 8.1); }\n` +
      sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float fk = clamp(fat + step(vObj.x, scan) * 0.0, 0.0, 1.0);
          // local fat: to the left of the scan line the liver is healthy (scan sweeps from -X to +X)
          float healthyHere = step(vObj.x, scan);
          fk = mix(fk, 0.0, healthyHere);
          float lob = fbm(vObj * 60.0);                         // lobules: fine mottling
          vec3 healthy = mix(vec3(0.26, 0.045, 0.035), vec3(0.46, 0.1, 0.075), lob);
          float drop = smoothstep(0.55, 0.72, fbm(vObj * 110.0 + 3.0));   // fat droplets
          vec3 fatty = mix(vec3(0.4, 0.12, 0.065), vec3(0.56, 0.22, 0.1), lob);
          fatty = mix(fatty, vec3(0.86, 0.66, 0.3), drop * 0.95);
          diffuseColor.rgb = mix(healthy, fatty, fk);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(0.36, 0.5, fk);`)
        .replace('#include <opaque_fragment>', `
          { float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
            vec3 gc = mix(vec3(1.0, 0.25, 0.18), vec3(1.0, 0.72, 0.25), fk);
            outgoingLight += gc * glow * (0.03 + 0.55 * fres);
            float sl = exp(-pow((vObj.x - scan) / 0.004, 2.0)); outgoingLight += vec3(0.5, 1.0, 0.85) * sl * 2.5; }
          #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'liver';
  return m;
}

export function makeLiver() {
  const grp = new THREE.Group();
  const mat = liverMaterial();
  const liver = new THREE.Mesh(liverGeometry(), mat); liver.castShadow = false; grp.add(liver);
  // gallbladder: a small green pear tucked under the right lobe
  const gb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0x4f7a2a, roughness: 0.3, clearcoat: 0.8, transmission: 0, emissive: 0x112a08 }));
  gb.scale.set(0.017, 0.016, 0.03); gb.position.set(-0.035, -0.038, 0.035); gb.rotation.x = 0.5; grp.add(gb);
  grp.userData = { mat, U: mat.userData.U, liver, gb };
  grp.setFat = (k) => { mat.userData.U.fat.value = k; const s = 1 + 0.12 * k; liver.scale.set(s, s * 1.04, s); };
  grp.setGlow = (k) => { mat.userData.U.glow.value = k; gb.material.emissiveIntensity = 1 + k; };
  grp.setScan = (x) => { mat.userData.U.scan.value = x; };
  return grp;
}

// ribcage + sternum + spine, faint glowing bone for the X-ray
export function makeSkeleton() {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xdfe8ff, emissive: 0x5a7fb8, emissiveIntensity: 0.25, roughness: 0.5, transparent: true, opacity: 0.22, depthWrite: false });
  for (let i = 0; i < 10; i++) {
    const yb = 1.6 - i * 0.032, drop = 0.07 + 0.006 * i, Rx = 0.118 + 0.028 * Math.sin(Math.min(1, (i + 1) / 6) * Math.PI / 2) - (i > 6 ? 0.008 * (i - 6) : 0);
    const thMax = i < 7 ? Math.PI * 0.9 : Math.PI * [0.72, 0.6, 0.5][i - 7], zc = 0.035, Rz = 0.105;
    for (const s of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= 24; k++) { const th = 0.12 + (thMax - 0.12) * k / 24; pts.push(new THREE.Vector3(s * Rx * Math.sin(th), yb - drop * (1 - Math.cos(th)) / 2, zc - Rz * Math.cos(th))); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0042, 6, false), mat); grp.add(tube);
    }
  }
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.012), mat); st.position.set(0, 1.52, 0.14); st.rotation.x = 0.18; /* sternum left out: it read as a solid box */
  for (let y = 1.04; y < 1.66 && false; y += 0.03) { const vb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.018, 12), mat); vb.position.set(0, y, -0.058); grp.add(vb); }
  grp.userData.mat = mat;
  return grp;
}

// carry an object made in rest space with a bone (call bind once at rest, then follow every frame)
export function bindToBone(obj, bone) {
  bone.updateMatrixWorld(true); obj.updateMatrix();
  const k = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(obj.matrix);
  obj.matrixAutoUpdate = false;
  return () => { obj.matrix.multiplyMatrices(bone.matrixWorld, k); obj.matrixWorldNeedsUpdate = true; };
}
