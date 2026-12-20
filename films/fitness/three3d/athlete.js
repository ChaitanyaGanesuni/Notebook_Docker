// Realistic athlete: loads human/athlete.glb (MakeHuman CC0 body + rig + Day 30 morph) and gives it
// physically based materials, an X-ray muscle shader and a pose API (aim bones at world points).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const tl = new THREE.TextureLoader();
const tex = (p, srgb = true) => new Promise((res) => tl.load(p, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; res(t); }));

// skin: physical material + a cheap subsurface look (wrap lighting that lets warm red light bleed past the
// shadow terminator) + an X-ray muscle patch painted in rest-pose object space.
function skinMaterial(map) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.56, metalness: 0, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffd8c8),
    clearcoat: 0.08, clearcoatRoughness: 0.45, color: new THREE.Color(0xf0d0bc), roughnessMap: null });
  const U = { xk: { value: 0 }, xc: { value: new THREE.Vector3(0.095, 1.43, 0.1) }, xr: { value: new THREE.Vector3(0.115, 0.08, 0.14) },
    xa: { value: new THREE.Vector2(0.2, 1.49) }, sweat: { value: 0 }, tan: { value: 0.0 }, def: { value: 0.0 }, tk: { value: 0 }, fk: { value: 0 }, tw: { value: 1 },
    fatC: { value: new THREE.Vector3(0.0, 1.33, 0.08) }, fatS: { value: new THREE.Vector3(0.21, 0.27, 0.12) }, xray: { value: 0 }, faK: { value: 0 }, faA: { value: new THREE.Vector3(0.42, 1.39, 0.02) }, faB: { value: new THREE.Vector3(0.6, 1.15, 0.05) }, lgK: { value: 0 }, fatHue: { value: 0 }, glassA: { value: 0 }, lgA: { value: new THREE.Vector3(0.1, 0.98, 0.0) }, lgB: { value: new THREE.Vector3(0.12, 0.55, 0.03) } };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = 'uniform float xk; uniform vec3 xc; uniform vec3 xr; uniform vec2 xa; uniform float sweat; uniform float tan; uniform float def; uniform float tk; uniform float fk; uniform float tw; uniform vec3 fatC; uniform vec3 fatS; uniform float xray; uniform float faK; uniform vec3 faA; uniform vec3 faB; uniform float lgK; uniform float fatHue; uniform float glassA; uniform vec3 lgA; uniform vec3 lgB; varying vec3 vRest;\n' +
      sh.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          float fatAmt = 0.0; float musAmt = 0.0;
          // natural colour variation: warmer, redder skin on knees, elbows, knuckles, cheeks, nose and ears
          { float ax = abs(vRest.x);
            float red = exp(-pow(length(vec3(ax - 0.17, vRest.y - 0.6, max(0.0, 0.06 - vRest.z) * 0.0)) / 0.05, 2.0))          // knees
                      + exp(-pow(length(vec2(ax - 0.42, vRest.y - 1.39)) / 0.05, 2.0)) * 0.8                                     // elbows
                      + exp(-pow(length(vec2(ax - 0.05, vRest.y - 1.83)) / 0.03, 2.0)) * smoothstep(0.08, 0.13, vRest.z) * 0.7    // cheeks
                      + exp(-pow(length(vec2(ax, vRest.y - 1.85)) / 0.015, 2.0)) * smoothstep(0.12, 0.16, vRest.z) * 0.5          // nose
                      + exp(-pow(length(vec2(ax - 0.075, vRest.y - 1.86)) / 0.025, 2.0)) * (1.0 - smoothstep(0.02, 0.06, vRest.z)) * 0.6; // ears
            diffuseColor.rgb *= mix(vec3(1.0), vec3(1.04, 0.9, 0.86), clamp(red, 0.0, 1.0)); }
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.68, 0.52), tan);
          { float lm = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(vec3(lm), diffuseColor.rgb, 0.82) * vec3(1.0, 0.985, 0.99);
            float bl = sin(vRest.x * 37.0 + sin(vRest.y * 23.0) * 2.0) * sin(vRest.y * 41.0 + sin(vRest.z * 29.0) * 2.0);
            diffuseColor.rgb *= 1.0 + 0.045 * bl; }
          // muscle definition (Day 30): abs grooves, the pec underline and the delt/biceps split, as soft shading
          { float ax = abs(vRest.x), ay = vRest.y, fr = smoothstep(0.0, 0.07, vRest.z);
            float absR = smoothstep(1.12, 1.15, ay) * (1.0 - smoothstep(1.35, 1.37, ay)) * (1.0 - smoothstep(0.095, 0.11, ax));
            float g = exp(-pow(ax / 0.011, 2.0)) * smoothstep(1.1, 1.16, ay) * (1.0 - smoothstep(1.36, 1.4, ay));
            g += (exp(-pow((ay - 1.215) / 0.011, 2.0)) + exp(-pow((ay - 1.27) / 0.011, 2.0)) + 0.8 * exp(-pow((ay - 1.325) / 0.011, 2.0))) * absR;
            g += 0.6 * exp(-pow((ax - 0.1) / 0.014, 2.0)) * smoothstep(1.1, 1.16, ay) * (1.0 - smoothstep(1.34, 1.37, ay));
            float yl = 1.372 + 0.45 * max(0.0, ax - 0.07);
            g += 1.0 * exp(-pow((ay - yl) / 0.016, 2.0)) * smoothstep(0.012, 0.03, ax) * (1.0 - smoothstep(0.19, 0.22, ax));
            float hl = absR * (1.0 - clamp(g, 0.0, 1.0)) * 0.08;
            diffuseColor.rgb *= 1.0 - 0.2 * clamp(g, 0.0, 1.0) * fr * def;
            diffuseColor.rgb *= 1.0 + hl * fr * def; }
          // X-ray muscle: pectoralis major as a fan in armpit-polar coordinates (rest pose, metres).
          // fibres run radially from the armpit insertion (tendon, white) to the sternum and collarbone.
          vec2 fa = vec2(abs(vRest.x), vRest.y) - xa;
          float ang = atan(fa.y, -fa.x), rr = length(fa);
          float rmax = (xa.x - 0.004) / max(0.2, cos(ang));
          float front = smoothstep(-0.02, 0.05, vRest.z);
          float inA = smoothstep(-0.66, -0.56, ang) * (1.0 - smoothstep(0.62, 0.72, ang)) * (1.0 - smoothstep(1.55, 1.575, vRest.y));
          float inR = smoothstep(0.012, 0.03, rr) * (1.0 - smoothstep(rmax - 0.012, rmax, rr));
          float lower = 1.0 - smoothstep(0.0, 0.03, (1.43 - 0.35 * (xa.x - abs(vRest.x))) - vRest.y + 0.0);
          float reg = inA * inR * front;
          float xd = 1.0 - reg;
          float xin = reg * xk;
          float fs = ang * 260.0 + 3.0 * sin(rr * 90.0);
          float fib = 0.5 + 0.5 * sin(fs);
          float grain = 0.5 + 0.5 * sin(ang * 1100.0 + rr * 40.0);
          vec3 mus = mix(vec3(0.38, 0.03, 0.06), vec3(0.92, 0.28, 0.3), smoothstep(0.15, 0.95, fib) * (0.8 + 0.2 * grain));
          float tendon = (1.0 - smoothstep(0.018, 0.032, rr)) * tw;          // a thin tendon at the armpit insertion
          mus = mix(mus, vec3(0.9, 0.84, 0.8), tendon * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, mus, xin);
          // triceps X-ray: the back of the upper arm, fibres running along the arm
          { vec3 sa = vec3(0.25, 1.62, 0.02), sb = vec3(0.43, 1.39, 0.02);
            vec3 q = vec3(abs(vRest.x), vRest.y, vRest.z); vec3 ab = sb - sa;
            float h = clamp(dot(q - sa, ab) / dot(ab, ab), 0.0, 1.0); vec3 c = sa + ab * h; vec3 d = q - c;
            float inT = smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.6, 0.75, h)) * (1.0 - smoothstep(0.058, 0.072, length(d))) * smoothstep(0.035, -0.015, d.z);
            float tf = 0.5 + 0.5 * sin(atan(d.z, d.x * 0.7 + d.y * 0.7) * 34.0 + h * 6.0);
            vec3 tm = mix(vec3(0.38, 0.03, 0.06), vec3(0.92, 0.28, 0.3), smoothstep(0.15, 0.95, tf));
            tm = mix(tm, vec3(0.9, 0.84, 0.8), smoothstep(0.62, 0.74, h) * 0.6);
            float tin = inT * tk; xin = max(xin, tin); mus = mix(mus, tm, step(0.001, tin));
            diffuseColor.rgb = mix(diffuseColor.rgb, tm, tin); }
          // fat X-ray: a soft yellow layer over the chest and belly (for "you can't spot-reduce")
          { vec3 fq = (vec3(vRest.x, vRest.y, vRest.z) - fatC) / max(fatS, vec3(0.01));
            float inF = (1.0 - smoothstep(0.75, 1.0, length(fq))) * smoothstep(-0.02, 0.06, vRest.z) * fk;
            float blob = 0.5 + 0.5 * sin(vRest.x * 140.0 + sin(vRest.y * 120.0) * 2.0) * sin(vRest.y * 130.0 + sin(vRest.x * 110.0) * 2.0);
            vec3 fat = mix(vec3(0.98, 0.7, 0.16), vec3(1.0, 0.86, 0.42), smoothstep(0.3, 0.8, blob));
            fat = mix(fat, mix(vec3(0.62, 0.12, 0.1), vec3(0.8, 0.22, 0.16), blob), fatHue);   // fatty (yellow) -> healthy liver (red-brown)
            diffuseColor.rgb = mix(diffuseColor.rgb, fat, inF * 0.72); fatAmt = inF;
            // forearm X-ray: the grip muscles (forearm flexors) along each forearm, fibres running down the arm
            { vec3 q = vec3(abs(vRest.x), vRest.y, vRest.z); vec3 ab = faB - faA;
              float h = clamp(dot(q - faA, ab) / dot(ab, ab), 0.0, 1.0); float d = length(q - (faA + ab * h));
              float inM = (1.0 - smoothstep(0.052, 0.068, d)) * smoothstep(0.0, 0.1, h) * (1.0 - smoothstep(0.9, 1.0, h)) * faK;
              vec3 m2 = mix(vec3(0.38, 0.03, 0.06), vec3(0.95, 0.3, 0.32), smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(h * 95.0 + d * 260.0)));
              m2 = mix(m2, vec3(0.92, 0.86, 0.82), smoothstep(0.72, 0.9, h) * 0.6);            // the tendons toward the wrist
              diffuseColor.rgb = mix(diffuseColor.rgb, m2, inM * 0.85); musAmt = inM; }
            // leg X-ray: quadriceps on the front of the thigh, gluteus maximus on the back of the hips
            { vec3 q = vec3(abs(vRest.x), vRest.y, vRest.z); vec3 ab = lgB - lgA;
              float h = clamp(dot(q - lgA, ab) / dot(ab, ab), 0.0, 1.0); vec3 c = lgA + ab * h; vec3 dd = q - c; float d = length(dd);
              float quad = (1.0 - smoothstep(0.075, 0.095, d)) * smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.86, 0.98, h)) * smoothstep(-0.01, 0.03, dd.z);
              float glute = (1.0 - smoothstep(0.08, 0.11, length((q - vec3(0.085, 1.0, -0.06)) / vec3(1.0, 0.9, 0.8)))) * smoothstep(0.0, -0.05, vRest.z - 0.0);
              float inL = max(quad, glute) * lgK;
              vec3 m3 = mix(vec3(0.38, 0.03, 0.06), vec3(0.95, 0.3, 0.32), smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(h * 70.0 + dd.x * 160.0)));
              diffuseColor.rgb = mix(diffuseColor.rgb, m3, inL * 0.85); musAmt = max(musAmt, inL); } xin = max(xin, inF * 0.6); mus = mix(mus, fat, step(0.001, inF)); }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          // pores: a faint high-frequency normal wobble (skin, not plastic)
          { vec3 pp = vRest * 420.0; vec3 pn = vec3(sin(pp.x * 1.3 + sin(pp.y * 1.7)), sin(pp.y * 1.1 + sin(pp.z * 1.9)), sin(pp.z * 1.5 + sin(pp.x * 1.2)));
            normal = normalize(normal + pn * 0.018); }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.28, max(sweat * 0.8, xin * 0.7));`)
        .replace('#include <opaque_fragment>', `
          // subsurface bleed: warm light past the terminator, strongest where the surface faces away
          float sssK = 0.05;
          outgoingLight += diffuseColor.rgb * vec3(0.9, 0.28, 0.16) * sssK * (1.0 - xin);
          // X-ray rim: a thin glowing outline around the muscle and a faint inner glow
          float rim = reg * (1.0 - smoothstep(0.0, 0.25, reg * (1.0 - reg) * 4.0 > 0.5 ? 1.0 - reg : 1.0)) * xk;
          outgoingLight += mus * xin * 0.45 + vec3(1.0, 0.2, 0.25) * xin * 0.06;
          // X-ray mode: the body turns into dark glass with a blue rim; the deep fat glows through it
          { float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.6);
            vec3 glass = vec3(0.015, 0.035, 0.08) + vec3(0.2, 0.55, 1.0) * fres * 0.9;
            outgoingLight = mix(outgoingLight, glass, xray * (1.0 - max(fatAmt, musAmt) * 0.9));
            outgoingLight += vec3(1.0, 0.22, 0.28) * musAmt * xray * 0.9;
            outgoingLight += mix(vec3(1.0, 0.62, 0.12), vec3(0.9, 0.18, 0.14), fatHue) * fatAmt * xray * 0.9;
            diffuseColor.a = mix(diffuseColor.a, clamp(0.1 + 0.85 * fres, 0.0, 1.0), xray * glassA); }
          #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'athlete-skin';
  return m;
}

// shorts: the hem and waistband are cut in the shader from rest-pose positions, so the edges are smooth curves
function shortsMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x141b38, roughness: 0.72, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x3a4a9a), side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = 'varying vec3 vRest;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 hip = vec3(sign(vRest.x) * 0.121, 1.099, -0.004), kn = vec3(sign(vRest.x) * 0.165, 0.593, 0.034);
      float t = dot(vRest - hip, kn - hip) / dot(kn - hip, kn - hip);
      if (vRest.y < 1.099 && t > 0.5 + 0.02 * sin(atan(vRest.z - hip.z, vRest.x - hip.x))) discard;
      if (vRest.y > 1.13 + 0.025 * vRest.z) discard;
      // waistband: a slightly lighter stripe
      float band = smoothstep(1.095, 1.105, vRest.y + 0.025 * vRest.z);
      `).replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 1.0 + 1.4 * band * 0.0;');
  };
  m.customProgramCacheKey = () => 'shorts-cut';
  return m;
}

export async function loadAthlete(base = '../human/', file = 'athlete.glb') {
  const gltf = await new GLTFLoader().loadAsync(base + file);
  const [skin, hairD, hairN, brow, lash, eye, shoe] = await Promise.all([
    tex(base + 'tex/skin_diffuse.jpg'), tex(base + 'tex/short02_diffuse.png'), tex(base + 'tex/short02_normal.png', false),
    tex(base + 'tex/eyebrow001.png'), tex(base + 'tex/eyelashes01.png'), tex(base + 'tex/brown_eye.png'), tex(base + 'tex/shoes06_diffuse.png')]);
  const root = gltf.scene;
  const parts = {};
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    parts[o.name] = o; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    if (o.name === 'body') o.material = skinMaterial(skin);
    else if (o.name === 'shorts') o.material = shortsMaterial();
    else if (o.name === 'hair') o.material = new THREE.MeshStandardMaterial({ map: hairD, normalMap: hairN, alphaTest: 0.18, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.82, color: 0x4a3c33 });
    else if (o.name === 'eyebrows') o.material = new THREE.MeshStandardMaterial({ map: brow, transparent: true, depthWrite: false, roughness: 0.8, color: 0x3a2a22 });
    else if (o.name === 'eyelashes') o.material = new THREE.MeshStandardMaterial({ map: lash, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0x0a0605, roughness: 1, opacity: 0.85 });
    else if (o.name === 'eyes') o.material = new THREE.MeshPhysicalMaterial({ map: eye, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.05, alphaTest: 0.5, envMapIntensity: 0.4 });
    else if (o.name === 'shoes') o.material = new THREE.MeshStandardMaterial({ map: shoe, roughness: 0.6, alphaTest: 0.5 });
    o.castShadow = !['eyebrows', 'eyelashes'].includes(o.name);
  });
  const skel = parts.body.skeleton;
  // GLTFLoader strips dots from node names (upperarm01.L -> upperarm01L); accept either spelling
  const K = (n) => n.replace(/[.]/g, '');
  const B = {}; for (const b of skel.bones) B[b.name] = b;
  const A = { root, parts, B, skin: parts.body.material };
  // rest-pose world head positions (rest rotations are identity, so these are fixed)
  root.updateMatrixWorld(true);
  const rest = {}; for (const b of skel.bones) rest[b.name] = b.getWorldPosition(new THREE.Vector3());
  A.rest = new Proxy(rest, { get: (o, k) => o[K(String(k))] });
  { const U = parts.body.material.userData.U, la = rest[K('lowerarm01.L')], wr = rest[K('wrist.L')];
    U.faA.value.set(Math.abs(la.x), la.y, la.z); U.faB.value.set(Math.abs(wr.x), wr.y, wr.z);
    const ul = rest[K('upperleg01.L')], ll = rest[K('lowerleg01.L')]; U.lgA.value.set(Math.abs(ul.x), ul.y, ul.z); U.lgB.value.set(Math.abs(ll.x), ll.y, ll.z); }
  A.bone = (n) => B[K(n)];
  A.setDay = (k) => { for (const p of Object.values(parts)) if (p.morphTargetInfluences) p.morphTargetInfluences[0] = k; };
  const pos0 = new Map(skel.bones.map((b) => [b, b.position.clone()]));
  A.reset = () => { for (const b of skel.bones) { b.quaternion.identity(); b.position.copy(pos0.get(b)); } root.updateMatrixWorld(true); };
  A.set = (o) => { for (const k in o) { const u = A.skin.userData.U[k]; if (u.value && u.value.isVector3) u.value.set(...o[k]); else u.value = o[k]; } };
  // face (call after the pose): blink 0..1, squint 0..1 (effort), brow 0..1 (furrow), lips 0..1 (parted)
  // smile 0..1: mouth corners out and up, cheeks lift (bone moves found by test, see 05-sugar-v3/project); open 0..1: jaw drop
  const SMILE = [['oris07', [0.012, 0.014, -0.006]], ['oris03', [0.006, 0.004, 0]], ['risorius03', [0.016, 0.014, -0.006]], ['levator05', [0.003, 0.006, 0]]];
  A.face = ({ blink = 0, squint = 0, brow = 0, lips = 0, smile = 0, open = 0 } = {}) => {
    for (const s of ['L', 'R']) {
      B[K('orbicularis03.' + s)].rotation.x = 0.5 * Math.max(blink, 0.38 * squint, 0.22 * smile);
      B[K('orbicularis04.' + s)].rotation.x = -0.14 * Math.max(squint, 0.6 * smile);
      B[K('oculi01.' + s)].rotation.x = 0.3 * brow;
      if (smile) { const sg = s === 'L' ? 1 : -1; for (const [b, v] of SMILE) { const bn = B[K(b + '.' + s)]; if (bn) bn.position.add(new THREE.Vector3(v[0] * sg * smile, v[1] * smile, v[2] * smile)); } }
    }
    B.jaw.rotation.x = 0.05 * lips + 0.2 * open;
  };
  // fist 0..1: curl fingers 2-5 into the palm, thumb across
  A.fist = (k) => {
    for (const s of ['L', 'R']) for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) {
      const b = B[K(`finger${f}-${j}.${s}`)]; if (!b) continue;
      b.rotation.x = f === 1 ? -0.45 * k : -1.15 * k;
    }
  };
  A.relax = (k = 1) => {
    for (const s of ['L', 'R']) for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) {
      const b = B[K(`finger${f}-${j}.${s}`)]; if (!b) continue;
      b.rotation.x = f === 1 ? -0.18 * k : -k * [0.3, 0.42, 0.32][j - 1] * (0.85 + 0.12 * (f - 2));
    }
  };
  // aim a bone so that the rest direction (bone head -> child head) points at world point P
  const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _v = new THREE.Vector3(), _d0 = new THREE.Vector3();
  A.aim = (name, child, P) => {
    name = K(name); child = K(child); const b = B[name]; b.parent.updateMatrixWorld(true);
    _d0.copy(rest[child]).sub(rest[name]).normalize();                // rest dir (also the local dir, since rest rot = I)
    const hp = b.getWorldPosition(new THREE.Vector3());
    _v.copy(P).sub(hp).normalize();
    b.parent.getWorldQuaternion(_pq); _v.applyQuaternion(_pq.invert());
    b.quaternion.setFromUnitVectors(_d0, _v); b.updateMatrixWorld(true);
  };
  // two-vector aim: the rest dir (head -> child) goes to world dir D, and the rest vector `up0` (local) goes as
  // close as possible to world vector U. Fixes twist (palms down, chest facing the floor).
  const _m0 = new THREE.Matrix4(), _m1 = new THREE.Matrix4();
  const basis = (d, u, m) => { const x = d.clone().normalize(); const z = new THREE.Vector3().crossVectors(x, u).normalize(); const y = new THREE.Vector3().crossVectors(z, x); return m.makeBasis(x, y, z); };
  A.aim2 = (name, child, D, up0, U) => {
    name = K(name); child = K(child); const b = B[name]; b.parent.updateMatrixWorld(true);
    _d0.copy(rest[child]).sub(rest[name]);
    basis(_d0, up0, _m0); basis(D.clone(), U, _m1);
    const qw = new THREE.Quaternion().setFromRotationMatrix(_m1.multiply(_m0.transpose()));
    b.parent.getWorldQuaternion(_pq); b.quaternion.copy(_pq.invert().multiply(qw)); b.updateMatrixWorld(true);
  };
  A.world = (name) => B[K(name)].getWorldPosition(new THREE.Vector3());
  return A;
}

// -------- poses --------
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export function ik2(S, T, a, b, hint) {
  const d = Math.min(a + b - 1e-4, S.distanceTo(T));
  const u = T.clone().sub(S).normalize();
  const n = hint.clone().sub(u.clone().multiplyScalar(hint.dot(u))).normalize();
  const c = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
  return S.clone().addScaledVector(u, a * c).addScaledVector(n, a * Math.sqrt(1 - c * c));
}
const len = (A, a, b) => A.rest[a].distanceTo(A.rest[b]);
// body lies along +X (head end), faces the floor; the camera side (+Z) is the athlete's RIGHT.
// k: 0 = arms straight (top), 1 = chest near the floor. sag: hips drop (0..1). handX: where the hands are planted.
export function pushup(A, { k = 0, sag = 0, pike = 0, look = 0, knees = false } = {}) {
  A.root.userData.k = k;
  if (knees) return kneePushup(A, { k, look });
  A.reset();
  const root = A.bone('root');
  const ankY = 0.1, ankX = 0.0;
  const Lsh = A.rest['upperarm01.L'].y - A.rest['foot.L'].y;   // ankle -> shoulder along the body
  const Lhip = A.rest['root'].y - A.rest['foot.L'].y;
  const shH = 0.62 - 0.36 * k;
  const th = Math.asin((shH - ankY) / Lsh);
  const dir = V3(Math.cos(th), Math.sin(th), 0), down = V3(Math.sin(th), -Math.cos(th), 0);
  const ank = V3(ankX, ankY, 0);
  const shC = ank.clone().addScaledVector(dir, Lsh);
  const pel = ank.clone().addScaledVector(dir, Lhip).addScaledVector(down, 0.13 * sag - 0.1 * pike);
  // root: up -> pelvis->shoulders, front -> the floor
  const up = shC.clone().sub(pel).normalize();
  const front = down.clone().sub(up.clone().multiplyScalar(down.dot(up))).normalize();
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, front), up, front);
  root.quaternion.setFromRotationMatrix(m);
  // root head sits at the pelvis (rest root head is 8 cm behind the hip line)
  const off = A.rest['root'].clone().sub(V3(0, A.rest['upperleg01.L'].y, 0.0)); off.x = 0;
  root.position.copy(pel).add(off.applyQuaternion(root.quaternion.clone())).sub(V3(0, 0, 0));
  root.updateMatrixWorld(true);
  // legs: straight to the ankles, feet on the balls of the toes
  for (const s of ['L', 'R']) {
    const z = s === 'L' ? -1 : 1;
    const hip = A.world('upperleg01.' + s);
    const ankT = V3(ankX, ankY, z * 0.12);
    const kn = ik2(hip, ankT, len(A, 'upperleg01.' + s, 'lowerleg01.' + s), len(A, 'lowerleg01.' + s, 'foot.' + s), V3(-0.2, -1, 0));
    A.aim('upperleg01.' + s, 'lowerleg01.' + s, kn);
    A.aim('lowerleg01.' + s, 'foot.' + s, ankT);
    A.aim2('foot.' + s, 'toe3-1.' + s, V3(-0.35, -1, 0).normalize(), V3(0, 1, 0), V3(1, 0.2, 0));
  }
  // arms: hands planted under the shoulders, elbows back and a little out
  for (const s of ['L', 'R']) {
    const z = s === 'L' ? -1 : 1;
    const S = A.world('upperarm01.' + s);
    const T = V3(A.rest['upperarm01.L'].y - A.rest['foot.L'].y + ankX - 0.02, 0.045, z * 0.3);
    const a = len(A, 'upperarm01.' + s, 'lowerarm01.' + s), b = len(A, 'lowerarm01.' + s, 'wrist.' + s);
    const E = ik2(S, T, a, b, V3(-0.9, 0.25, z * 0.7));
    A.aim('upperarm01.' + s, 'lowerarm01.' + s, E);
    A.aim('lowerarm01.' + s, 'wrist.' + s, T);
    // hand flat: fingers forward (+X), back of the hand up
    A.aim2('wrist.' + s, 'finger3-1.' + s, V3(1, -0.05, z * 0.25).normalize(), V3(s === 'L' ? 1 : -1, 0, 0), V3(0, 1, 0));
  }
  // head: neutral spine, gaze a little ahead of the hands (look > 0 turns the face toward the camera)
  const hd = V3(Math.cos(th), Math.sin(th) + 0.15, 0.6 * look).normalize();
  A.aim2('neck01', 'head', hd, V3(0, 0, 1), V3(0.3, -1, 0.5 * look));
  A.root.updateMatrixWorld(true);
}

// knee push-up: knees on the floor, shins up behind, the body line pivots at the knees
export function kneePushup(A, { k = 0, look = 0 } = {}) {
  A.reset();
  const root = A.bone('root');
  const kneY = 0.07, kneX = 0.45;
  const Lsh = A.rest['upperarm01.L'].y - A.rest['lowerleg01.L'].y;
  const Lhip = A.rest['root'].y - A.rest['lowerleg01.L'].y;
  const shH = 0.6 - 0.33 * k;
  const th = Math.asin((shH - kneY) / Lsh);
  const dir = V3(Math.cos(th), Math.sin(th), 0), down = V3(Math.sin(th), -Math.cos(th), 0);
  const kn = V3(kneX, kneY, 0);
  const shC = kn.clone().addScaledVector(dir, Lsh);
  const pel = kn.clone().addScaledVector(dir, Lhip);
  const up = shC.clone().sub(pel).normalize();
  const front = down.clone().sub(up.clone().multiplyScalar(down.dot(up))).normalize();
  root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, front), up, front));
  const off = A.rest['root'].clone().sub(V3(0, A.rest['upperleg01.L'].y, 0.0)); off.x = 0;
  root.position.copy(pel).add(off.applyQuaternion(root.quaternion.clone()));
  root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const z = s === 'L' ? -1 : 1;
    const knT = V3(kneX, kneY, z * 0.12);
    A.aim('upperleg01.' + s, 'lowerleg01.' + s, knT);
    const ank = V3(kneX - 0.36, 0.26, z * 0.13);
    A.aim('lowerleg01.' + s, 'foot.' + s, ank);
    A.aim2('foot.' + s, 'toe3-1.' + s, V3(-0.6, -0.3, 0).normalize(), V3(0, 1, 0), V3(0.2, 1, 0));
  }
  for (const s of ['L', 'R']) {
    const z = s === 'L' ? -1 : 1;
    const S = A.world('upperarm01.' + s);
    const T = V3(kneX + Lsh * Math.cos(Math.asin((0.6 - kneY) / Lsh)) - 0.02, 0.045, z * 0.3);
    const a = len(A, 'upperarm01.' + s, 'lowerarm01.' + s), b = len(A, 'lowerarm01.' + s, 'wrist.' + s);
    const E = ik2(S, T, a, b, V3(-0.9, 0.25, z * 0.7));
    A.aim('upperarm01.' + s, 'lowerarm01.' + s, E);
    A.aim('lowerarm01.' + s, 'wrist.' + s, T);
    A.aim2('wrist.' + s, 'finger3-1.' + s, V3(1, -0.05, z * 0.25).normalize(), V3(s === 'L' ? 1 : -1, 0, 0), V3(0, 1, 0));
  }
  A.aim2('neck01', 'head', V3(Math.cos(th), Math.sin(th) + 0.15, 0.6 * look).normalize(), V3(0, 0, 1), V3(0.3, -1, 0.5 * look));
  A.root.updateMatrixWorld(true);
}

// standing. flex: 0 = relaxed arms, 1 = double-biceps pose. turn: yaw of the whole body.
export function stand(A, { t = 0, flex = 0, turn = 0, gaze = V3(0, 0, 1), back = 0 } = {}) {
  A.reset();
  A.bone('root').rotation.y = turn; A.root.updateMatrixWorld(true);
  const breathe = 0.5 + 0.5 * Math.sin(t * 2.4);
  const yaw = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), turn);
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    const sh = A.world('upperarm01.' + s);   // world (works wherever the athlete stands)
    const a = len(A, 'upperarm01.' + s, 'lowerarm01.' + s), b = len(A, 'lowerarm01.' + s, 'wrist.' + s);
    const E0 = sh.clone().add(V3(sg * (0.05 + 0.008 * breathe), -a * 0.97, 0.02 - 0.09 * back).applyQuaternion(yaw));
    const E1 = sh.clone().add(V3(sg * a * 0.95, 0.06, -0.02).applyQuaternion(yaw));
    const E = E0.lerp(E1, flex);
    A.aim('upperarm01.' + s, 'lowerarm01.' + s, E);
    const el = A.world('lowerarm01.' + s);
    const W0 = el.clone().add(V3(sg * 0.005, -b * 0.96, 0.06 - 0.03 * back).applyQuaternion(yaw));
    const W1 = el.clone().add(V3(-sg * 0.06, b * 0.93, 0.08).applyQuaternion(yaw));
    A.aim('lowerarm01.' + s, 'wrist.' + s, W0.lerp(W1, flex));
  }
  A.aim2('neck01', 'head', V3(0.012 * Math.sin(t * 0.7), 1, 0.08 + 0.01 * Math.sin(t * 2.4)).normalize(), V3(0, 0, 1), gaze.clone().applyAxisAngle(V3(0, 1, 0), -turn * 0.5));
  A.relax(1 - flex);
  A.root.updateMatrixWorld(true);
}

// turn the forearm about its own axis (palms toward the thighs)
function twistForearm(A, s, ang) {
  if (!ang) return; const b = A.bone('lowerarm01.' + s);
  const d0 = A.rest['wrist.' + s].clone().sub(A.rest['lowerarm01.' + s]).normalize();
  b.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(d0, ang)); b.updateMatrixWorld(true);
}
// walking toward +Z. phase in cycles (1 = two steps); dist = metres walked so far (root z). Feet plant and swing,
// knees bend forward, the pelvis bobs and sways, the arms swing opposite to the legs.
export function walk(A, { phase = 0, dist = 0, turn = 0, armSwing = 1, cyc = 1.3 } = {}) {
  A.reset(); A.root.userData.k = 0;
  const root = A.bone('root');
  const stride = 0.6 * cyc, hipH = A.rest['upperleg01.L'].y, TAU = Math.PI * 2;   // stance lasts 60 % of a cycle: the planted foot stays still
  const p = phase * TAU;
  const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  // 1) the feet: stance for 60 % of the cycle (heel strike, flat, heel rise), swing for the rest
  const F = {};
  for (const s of ['L', 'R']) {
    const off = s === 'L' ? 0 : Math.PI, q = ((p + off) % TAU + TAU) % TAU;
    const x = A.rest['foot.' + s].x;
    let fz, fy, pitch, stance;
    if (q < 0.6 * TAU) { const u = q / (0.6 * TAU); stance = true;
      fz = stride * (0.5 - u); const rise = sm(0.72, 1, u); fy = 0.083 + 0.055 * rise;
      pitch = 0.28 * (1 - sm(0, 0.14, u)) - 0.75 * rise; }                  // toe up at heel strike, toe down at push-off
    else { const u = (q - 0.6 * TAU) / (0.4 * TAU); stance = false;
      fz = stride * (-0.5 + u); fy = 0.083 + 0.055 * (1 - sm(0, 0.3, u)) + 0.07 * Math.sin(Math.PI * Math.min(1, u * 1.15));
      pitch = -0.75 * (1 - sm(0, 0.35, u)) + 0.28 * sm(0.7, 1, u); }
    F[s] = { x, fz, fy, pitch, stance, ank: V3(x, fy, dist + A.rest['foot.' + s].z + fz) };
  }
  // 2) the pelvis: one smooth curve per step (no jumps), lowest at double support (heel strike), highest mid-stance
  const Lleg = len(A, 'upperleg01.L', 'lowerleg01.L') + len(A, 'lowerleg01.L', 'foot.L');
  const Hmax = 0.083 + 0.975 * Lleg, Hc = 0.083 + Math.sqrt((0.99 * Lleg) ** 2 - (stride / 2) ** 2);
  const amp = Math.min(0.032, Hmax - Hc), top = Math.min(hipH, Hc + amp);   // a real walk bobs about 3-4 cm
  const hy = top - amp * (0.5 + 0.5 * Math.cos(2 * p));
  root.position.copy(A.rest['root']); root.position.z += dist;
  root.position.y += hy - hipH;
  root.position.x += 0.012 * Math.sin(p);                       // sway toward the stance leg
  root.rotation.set(0.035, turn + 0.05 * Math.sin(p), 0.015 * Math.sin(p));
  root.updateMatrixWorld(true);
  // the chest turns against the pelvis (shoulders oppose hips), the spine keeps the head over the feet
  for (const n of ['spine02', 'spine03']) A.bone(n).rotation.y = -0.06 * Math.sin(p);
  A.bone('spine04').rotation.x = -0.02;
  root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const { ank, pitch } = F[s];
    const hip = A.world('upperleg01.' + s);
    const kn = ik2(hip, ank, len(A, 'upperleg01.' + s, 'lowerleg01.' + s), len(A, 'lowerleg01.' + s, 'foot.' + s), V3(0, 0, 1));
    A.aim('upperleg01.' + s, 'lowerleg01.' + s, kn);
    A.aim('lowerleg01.' + s, 'foot.' + s, ank);
    A.aim2('foot.' + s, 'toe3-1.' + s, V3(0, -0.05 + pitch, 1).normalize(), V3(0, 1, 0), V3(0, 1, 0.1));
  }
  const yawQ = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), turn);
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1, sw = Math.sin(p + (s === 'L' ? Math.PI : 0)) * armSwing;   // opposite to the same-side leg
    const sh = A.world('upperarm01.' + s);
    const a = len(A, 'upperarm01.' + s, 'lowerarm01.' + s), b = len(A, 'lowerarm01.' + s, 'wrist.' + s);
    const E = sh.clone().add(V3(sg * 0.055, -a * 0.97, 0.2 * a * sw - 0.01).applyQuaternion(yawQ));
    A.aim('upperarm01.' + s, 'lowerarm01.' + s, E);
    const el = A.world('lowerarm01.' + s);
    A.aim('lowerarm01.' + s, 'wrist.' + s, el.clone().add(V3(-sg * 0.01, -b * 0.9, b * (0.28 + 0.24 * Math.max(sw, -0.4))).applyQuaternion(yawQ)));
    twistForearm(A, s, -1.4);                         // palms toward the thighs, not facing out
  }
  A.relax(1);
  // the head stays level and steady while the body bobs (the eyes keep on the path ahead)
  A.aim2('neck01', 'head', V3(0, 1, 0.06).normalize(), V3(0, 0, 1), V3(0, -0.06, 1).applyQuaternion(yawQ));
  A.root.updateMatrixWorld(true);
}

// dead hang from a bar at height barY (the grip line), hands +-grip from the centre, the bar along X at z = barZ.
// shrug 0..1 = shoulders up by the ears (bad form); fail 0..1 = a grip-failure tremor; drop = metres fallen
// after letting go (hands open, the whole body falls); sway = a small pendulum angle (radians).
// overhand grip: the bar in the palm, the knuckles over the top, the fingertips down the front; the thumb tucked under
const GRIP = { j: [1.3, 1.6, 1.3], th: [-0.6, 0.0, -1.0], k: 1, hz: -0.022, hy: -0.06 };
export function hang(A, { t = 0, barY = 2.3, barZ = 0, grip = 0.3, shrug = 0, fail = 0, drop = 0, sway = 0, release = 0, lower = 0 } = {}) {
  A.reset(); A.root.userData.k = 0;
  const root = A.bone('root');
  for (const s of ['L', 'R']) { const c = A.bone('clavicle.' + s); c.position.y += 0.045 * shrug; }
  root.updateMatrixWorld(true);
  const sh0 = A.world('upperarm01.L');
  const a = len(A, 'upperarm01.L', 'lowerarm01.L'), b = len(A, 'lowerarm01.L', 'wrist.L'), hnd = 0.075;
  const reach = 0.985 * (a + b) + hnd, dx = grip - Math.abs(sh0.x - A.root.position.x);
  const armL = 0.985 * (a + b); void reach;
  const shY = barY + GRIP.hy - hnd * 0.55 - Math.sqrt(Math.max(0.01, armL * armL - dx * dx));
  root.position.y += shY - sh0.y - drop;
  root.position.z += barZ - A.root.position.z;
  const tr = fail * 0.006;                                       // tremor: tiny, fast, not a shake of the frame
  root.rotation.set(sway + tr * Math.sin(t * 61), 0, 0.4 * tr * Math.sin(t * 47 + 1));
  root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    const H = V3(A.root.position.x + sg * grip, barY + GRIP.hy - drop + 0.12 * release, barZ + GRIP.hz);   // the hand sits behind the bar, the fingers come over the top   // the hand target (wrist end), on the bar
    const S = A.world('upperarm01.' + s);
    let W = H.clone().sub(V3(0, hnd * 0.55, 0));
    if (lower > 0) { const th = Math.PI * 0.92 * lower, L2 = 0.97 * (a + b);     // overhead -> out to the side -> down by the hips
      const Wd = S.clone().add(V3(sg * Math.sin(th) * L2 * 0.55 + sg * 0.05, Math.cos(th) * L2, 0.06 * Math.sin(th)));
      W = W.lerp(Wd, Math.min(1, lower * 1.3)); }
    const E = ik2(S, W, a, b, V3(sg * 0.6, 0, -0.8));
    A.aim('upperarm01.' + s, 'lowerarm01.' + s, E);
    A.aim('lowerarm01.' + s, 'wrist.' + s, W);
    // overhand grip: fingers up and over the bar, the back of the hand toward the body
    A.aim2('wrist.' + s, 'finger3-1.' + s, V3(0, 1, -0.1).normalize(), V3(sg, 0, 0), V3(0, 0, 1));
  }
  // grip: the fingers drape over the bar and curl down its front; the thumb tucks under
  { const G = GRIP; const k = G.k * (1 - release);   // thumb tucked under the bar
    for (const s of ['L', 'R']) for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) {
      const b = A.bone(`finger${f}-${j}.${s}`); if (!b) continue;
      if (f === 1) { const sg = s === 'L' ? 1 : -1, w = j === 1 ? 1 : 0.6; b.rotation.set(G.th[0] * k * w, sg * (G.th[2] || 0) * k * w, sg * G.th[1] * k * w); }
      else b.rotation.x = -G.j[j - 1] * k;
    } }
  const thigh = len(A, 'upperleg01.L', 'lowerleg01.L'), shin = len(A, 'lowerleg01.L', 'foot.L');
  for (const s of ['L', 'R']) {
    const hip = A.world('upperleg01.' + s);
    const FLOOR = 0.083;                                      // ankle height when standing
    if (hip.y - 0.985 * (thigh + shin) < FLOOR + 0.004) {
      const ank = V3(hip.x, FLOOR, hip.z + 0.03);
      const kn = ik2(hip, ank, thigh, shin, V3(0, 0, 1));
      A.aim('upperleg01.' + s, 'lowerleg01.' + s, kn); A.aim('lowerleg01.' + s, 'foot.' + s, ank);
    } else {
      const kn = hip.clone().add(V3(0, -thigh * 0.995, 0.05));
      A.aim('upperleg01.' + s, 'lowerleg01.' + s, kn);
      const an = A.world('lowerleg01.' + s).add(V3(0, -shin * 0.99, -0.025));
      A.aim('lowerleg01.' + s, 'foot.' + s, an);
    }
    A.aim2('foot.' + s, 'toe3-1.' + s, V3(0, -0.75, 0.66).normalize(), V3(0, 1, 0), V3(0, 0.6, 0.8));
  }
  A.aim2('neck01', 'head', V3(0, 1, 0.04).normalize(), V3(0, 0, 1), V3(0, -0.08, 1));
  A.root.updateMatrixWorld(true);
}


// bodyweight squat. k 0..1 = depth (1 = thighs parallel); shake 0..1 = a fatigue tremor; kneel 0..1 = drop onto the
// right knee (Day 1 failure); the feet stay planted, the hips go back and down, the knees track over the toes,
// the chest stays up, the arms reach forward for balance.
export function squat(A, { t = 0, k = 0, shake = 0, kneel = 0 } = {}) {
  A.reset(); A.root.userData.k = 0;
  const root = A.bone('root');
  const hipH = A.rest['upperleg01.L'].y;
  const thigh = len(A, 'upperleg01.L', 'lowerleg01.L'), shin = len(A, 'lowerleg01.L', 'foot.L');
  const tr = shake * 0.004 * Math.sin(t * 57);
  const dropS = 0.4 * k, backS = 0.17 * k;                          // pelvis path in the squat
  const dropK = hipH - (0.06 + thigh * 0.97), backK = 0.06;          // pelvis over the kneeling knee
  const drop = lerp3(dropS, dropK, kneel), back = lerp3(backS, backK, kneel);
  root.position.y -= drop - tr; root.position.z -= back;
  root.rotation.set(0.5 * k * (1 - kneel) + 0.15 * kneel, 0, 0);     // the torso leans forward with depth
  root.updateMatrixWorld(true);
  A.bone('spine03').rotation.x = -0.18 * k * (1 - kneel);           // ...but the chest stays proud
  root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    const hip = A.world('upperleg01.' + s);
    const foot = A.rest['foot.' + s], ox = A.root.position.x, oz = A.root.position.z;
    let ank = V3(ox + foot.x * 1.12, 0.083, oz + foot.z + 0.02);      // feet just outside hip width
    let hint = V3(sg * 0.14, 0, 1);                                    // knees track over the toes
    if (kneel > 0) {
      if (s === 'R') { const knT = V3(ox + foot.x * 1.12, 0.06, hip.z + 0.02), ankK = V3(ox + foot.x * 1.12, 0.11, hip.z - shin * 0.93);
        const kn0 = ik2(hip, ank, thigh, shin, hint); const kn = kn0.lerp(knT, kneel); const an = ank.clone().lerp(ankK, kneel);
        A.aim('upperleg01.' + s, 'lowerleg01.' + s, kn); A.aim('lowerleg01.' + s, 'foot.' + s, an);
        A.aim2('foot.' + s, 'toe3-1.' + s, V3(0, -0.2 - 0.6 * kneel, 1 - 0.7 * kneel).normalize(), V3(0, 1, 0), V3(0, 1, 0.1)); continue; }
      ank = ank.lerp(V3(ox + foot.x * 1.12, 0.083, hip.z + 0.42), kneel);
    }
    const kn = ik2(hip, ank, thigh, shin, hint);
    A.aim('upperleg01.' + s, 'lowerleg01.' + s, kn);
    A.aim('lowerleg01.' + s, 'foot.' + s, ank);
    A.aim2('foot.' + s, 'toe3-1.' + s, V3(sg * 0.18, -0.05, 1).normalize(), V3(0, 1, 0), V3(0, 1, 0.1));
  }
  // arms: forward to shoulder height as the hips go down (counterbalance); on the knee, a hand on the front thigh
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    const sh = A.world('upperarm01.' + s);
    const a = len(A, 'upperarm01.' + s, 'lowerarm01.' + s), b = len(A, 'lowerarm01.' + s, 'wrist.' + s);
    const reach = Math.min(1, k * 1.3) * (1 - kneel);
    const down = V3(sg * 0.05, -1, 0.05).normalize(), fwd = V3(sg * 0.08, -0.05, 1).normalize();
    const dir = down.clone().lerp(fwd, reach).normalize();
    let W = sh.clone().addScaledVector(dir, 0.97 * (a + b));
    if (kneel > 0 && s === 'L') W = W.lerp(A.world('lowerleg01.L').add(V3(0, 0.06, 0.02)), kneel);
    const E = ik2(sh, W, a, b, V3(sg * 0.5, -0.3, -0.6));
    A.aim('upperarm01.' + s, 'lowerarm01.' + s, E); A.aim('lowerarm01.' + s, 'wrist.' + s, W);
  }
  A.relax(1);
  // head: eyes forward, slightly down when kneeling (exhausted)
  A.aim2('neck01', 'head', V3(0, 1, 0.1 + 0.3 * kneel).normalize(), V3(0, 0, 1), V3(0, -0.1 - 0.4 * kneel, 1));
  A.root.updateMatrixWorld(true);
}
const lerp3 = (a, b, k) => a + (b - a) * k;
