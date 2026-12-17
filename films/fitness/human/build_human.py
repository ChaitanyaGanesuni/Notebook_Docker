#!/usr/bin/env python3
"""Build the realistic Day 30 Club athlete as one rigged GLB for three.js, from MakeHuman CC0 assets.

Inputs (MakeHuman, all released CC0 in 2020):
  base.obj, default.mhskel, default_weights.mhw  (github.com/makehumancommunity/makehuman, makehuman/data)
  macrodetails targets: caucasian-male-young, universal-male-young-*muscle-*weight, height, proportions
  makehuman_system_assets_cc0.zip (files2.makehumancommunity.org): skin, hair, eyebrows, eyelashes, eyes, shoes

Output: athlete.glb with
  - one skeleton (163 MakeHuman bones, rest rotations = identity, so a bone's local axes are the world axes)
  - skinned meshes: body, shorts (cropped from the helper-tights shell), eyes, eyebrows, eyelashes, hair, shoes
  - morph target 0 "day30": Day 1 (average muscle, a bit soft) -> Day 30 (lean and muscular)
Usage: python3 build_human.py <mh_dir> <out.glb>
"""
import json, struct, sys, os
import numpy as np

MH = sys.argv[1]; OUT = sys.argv[2]
SYS = os.path.join(MH, 'sys')
SCALE = 0.1  # decimetres -> metres

# ---------------- base mesh ----------------
def read_obj(path):
    V, VT, F = [], [], []  # F: (group, [(vi, ti), ...])
    g = None
    for l in open(path, encoding='utf-8', errors='ignore'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): VT.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): g = l.split()[1].strip()
        elif l.startswith('f '):
            pts = []
            for tok in l.split()[1:]:
                p = tok.split('/')
                pts.append((int(p[0]) - 1, int(p[1]) - 1 if len(p) > 1 and p[1] else -1))
            F.append((g, pts))
    return np.array(V, float), np.array(VT, float) if VT else np.zeros((0, 2)), F

V0, VT0, F0 = read_obj(os.path.join(MH, 'base.obj'))
N = len(V0)

def read_target(path):
    d = np.zeros((N, 3))
    for l in open(path):
        if l.startswith('#') or not l.strip(): continue
        p = l.split(); d[int(p[0])] = [float(x) for x in p[1:4]]
    return d
T = lambda n: read_target(os.path.join(MH, 't', n + '.target'))
male = T('caucasian-male-young')
height = T('height-max'); prop = T('prop-ideal')
def muscle_weight(m, w):
    """MakeHuman macro interpolation for muscle m and weight w in [0,1] (0.5 = average)."""
    ms = ('averagemuscle', m) if m == 0.5 else (('maxmuscle', (m - 0.5) * 2) if m > 0.5 else ('minmuscle', (0.5 - m) * 2))
    ws = ('averageweight', w) if w == 0.5 else (('maxweight', (w - 0.5) * 2) if w > 0.5 else ('minweight', (0.5 - w) * 2))
    d = np.zeros((N, 3))
    for mn, mk in (('averagemuscle', 1 - ms[1] if ms[0] != 'averagemuscle' else 1), (ms[0], ms[1] if ms[0] != 'averagemuscle' else 0)):
        for wn, wk in (('averageweight', 1 - ws[1] if ws[0] != 'averageweight' else 1), (ws[0], ws[1] if ws[0] != 'averageweight' else 0)):
            k = mk * wk
            if k > 1e-6: d += k * T(f'universal-male-young-{mn}-{wn}')
    return d
common = V0 + male + 0.35 * height + 0.6 * prop
DAY1 = common + muscle_weight(0.38, 0.8)
# Day 30: the macro "max muscle, low weight" body plus local muscle targets (all MakeHuman CC0)
DETAIL = {'torso-muscle-pectoral-incr': 1.0, 'torso-muscle-dorsi-incr': 0.9, 'torso-vshape-incr': 0.8,
          'r-upperarm-muscle-incr': 1.0, 'l-upperarm-muscle-incr': 1.0, 'r-lowerarm-muscle-incr': 0.8, 'l-lowerarm-muscle-incr': 0.8,
          'r-upperleg-muscle-incr': 0.7, 'l-upperleg-muscle-incr': 0.7, 'r-lowerleg-muscle-incr': 0.6, 'l-lowerleg-muscle-incr': 0.6,
          'measure-upperarm-circ-incr': 0.7, 'measure-waist-circ-decr': 0.6, 'stomach-pregnant-decr': 0.7,
          'r-upperarm-fat-decr': 1.0, 'l-upperarm-fat-decr': 1.0, 'measure-shoulder-dist-incr': 0.45,
          'neck-scale-horiz-incr': 0.35, 'measure-neck-circ-incr': 0.4, 'torso-scale-horiz-incr': 0.12}
DAY30 = common + muscle_weight(1.0, 0.25) + sum(k * T(n) for n, k in DETAIL.items())
PRESET = sys.argv[3] if len(sys.argv) > 3 else 'muscle'
if PRESET == 'belly':
    # Day 1: heavier, a round belly and soft waist. Day 30: lean, flat stomach, a little more muscle tone (walking,
    # not bodybuilding). The morph between them is linear, so every in-between day is a gradual step.
    DAY1 = common + muscle_weight(0.42, 0.9) + 0.75 * T('stomach-pregnant-incr') + 0.5 * T('measure-waist-circ-incr') + 0.25 * T('torso-scale-depth-incr')
    DAY30 = common + muscle_weight(0.6, 0.38) + 0.5 * T('stomach-pregnant-decr') + 0.4 * T('measure-waist-circ-decr') + 0.3 * T('torso-muscle-pectoral-incr') + 0.3 * T('torso-vshape-incr')

# ---------------- skeleton ----------------
skel = json.load(open(os.path.join(MH, 'default.mhskel')))
bones = skel['bones']
def joint_pos(X, name): return X[skel['joints'][name]].mean(0)
order = []  # parents before children
def visit(b):
    if b in order: return
    p = bones[b]['parent']
    if p: visit(p)
    order.append(b)
for b in sorted(bones): visit(b)
bidx = {b: i for i, b in enumerate(order)}
heads = np.array([joint_pos(DAY1, bones[b]['head']) for b in order])
tails = np.array([joint_pos(DAY1, bones[b]['tail']) for b in order])

wfile = json.load(open(os.path.join(MH, 'default_weights.mhw')))['weights']
W = [[] for _ in range(N)]
for b, lst in wfile.items():
    if b not in bidx: continue
    for vi, w in lst: W[vi].append((w, bidx[b]))
def top4(lst):
    lst = sorted(lst, reverse=True)[:4]
    s = sum(w for w, _ in lst) or 1
    j = [i for _, i in lst] + [0] * (4 - len(lst)); w = [x / s for x, _ in lst] + [0] * (4 - len(lst))
    return j, w
JW = [top4(l) if l else ([bidx['root']] + [0] * 3, [1, 0, 0, 0]) for l in W]

ground = DAY1[:, 1][[i for g, pts in F0 if g == 'body' for i, _ in pts]].min()
def to_m(X): Y = (X.copy()); Y[:, 1] -= ground; return Y * SCALE

# ---------------- proxies (mhclo) ----------------
def read_mhclo(path):
    refs, scales, delete = [], {}, []
    mode = None; obj = None
    for l in open(path, encoding='utf-8', errors='ignore'):
        s = l.strip()
        if not s or s.startswith('#'): continue
        p = s.split()
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): scales[p[0][0]] = (int(p[1]), int(p[2]), float(p[3])); continue
        if p[0] == 'obj_file': obj = p[1]; continue
        if p[0] == 'verts': mode = 'v'; continue
        if p[0] == 'delete_verts': mode = 'd'; continue
        if mode == 'v' and p[0].lstrip('-').isdigit():
            if len(p) == 1: refs.append(([int(p[0])] * 3, [1, 0, 0], [0, 0, 0]))
            elif len(p) >= 9: refs.append(([int(x) for x in p[0:3]], [float(x) for x in p[3:6]], [float(x) for x in p[6:9]]))
            continue
        if mode == 'd':
            for tok in p:
                if '-' in tok and tok[0] != '-': a, b = tok.split('-'); delete += list(range(int(a), int(b) + 1))
                elif tok.lstrip('-').isdigit(): delete.append(int(tok))
            continue
        pass  # other keywords (material, weights file) do not end the verts block
    return obj, refs, scales, delete
def fit(refs, scales, X):
    sc = np.array([abs(X[scales[a][0]][k] - X[scales[a][1]][k]) / scales[a][2] for k, a in enumerate('xyz')])
    out = np.zeros((len(refs), 3))
    for i, (r, w, o) in enumerate(refs): out[i] = sum(w[k] * X[r[k]] for k in range(3)) + np.array(o) * sc
    return out
def proxy_weights(refs):
    out = []
    for r, w, _ in refs:
        acc = {}
        for k in range(3):
            for ww, bi in W[r[k]]: acc[bi] = acc.get(bi, 0) + ww * w[k]
        out.append(top4([(v, b) for b, v in acc.items()]) if acc else ([bidx['root'], 0, 0, 0], [1, 0, 0, 0]))
    return out

# ---------------- mesh assembly (split vertices per (v, vt) pair) ----------------
def normals(X, tris):
    n = np.zeros_like(X); a, b, c = X[tris[:, 0]], X[tris[:, 1]], X[tris[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3): np.add.at(n, tris[:, k], fn)
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True))
def build(faces, VT, X1, X30, jw, keep=None):
    """faces: list of [(vi, ti)...]; returns dict with split arrays."""
    key = {}; pv, pt, tri = [], [], []
    for pts in faces:
        ids = []
        for vi, ti in pts:
            k = (vi, ti)
            if k not in key: key[k] = len(pv); pv.append(vi); pt.append(ti)
            ids.append(key[k])
        for i in range(1, len(ids) - 1): tri.append([ids[0], ids[i], ids[i + 1]])
    pv = np.array(pv); tri = np.array(tri, np.uint32)
    # normals on the welded mesh, then copied out
    orig_tris = np.array([[pv[t] for t in f] for f in tri])
    n1, n30 = normals(X1, orig_tris), normals(X30, orig_tris)
    uv = np.array([VT[t] if t >= 0 else [0, 0] for t in pt]); uv[:, 1] = 1 - uv[:, 1]
    return dict(pos=to_m(X1)[pv], d30=(to_m(X30) - to_m(X1))[pv], nrm=n1[pv], dn30=(n30 - n1)[pv], uv=uv,
                joints=np.array([jw[i][0] for i in pv], np.uint16), weights=np.array([jw[i][1] for i in pv], np.float32), idx=tri)

meshes = {}
body_faces = [pts for g, pts in F0 if g == 'body']
meshes['body'] = build(body_faces, VT0, DAY1, DAY30, JW)
# shorts: body faces between the waist and the upper thigh, pushed 7 mm out along the normal (dense, smooth hem)
waist = joint_pos(DAY1, bones['spine05']['head'])[1] + 0.35
hem = joint_pos(DAY1, bones['upperleg02.L']['head'])[1] - 0.05
def offset(X, d):
    tri = []
    for pts in body_faces:
        for i in range(1, len(pts) - 1): tri.append([pts[0][0], pts[i][0], pts[i + 1][0]])
    n = normals(X, np.array(tri)); Y = X.copy(); used = sorted({v for pts in body_faces for v, _ in pts}); Y[used] += n[used] * d; return Y
HIPB = {bidx[b] for b in ('root', 'spine05', 'spine04', 'pelvis.L', 'pelvis.R', 'upperleg01.L', 'upperleg01.R', 'upperleg02.L', 'upperleg02.R')}
def dom(v): return max(W[v])[1] if W[v] else -1
hipL, kneeL = joint_pos(DAY1, bones['upperleg01.L']['head']), joint_pos(DAY1, bones['lowerleg01.L']['head'])
def leg_t(x):  # 0 at the hip joint, 1 at the knee (mirror for the right leg)
    h = hipL * [np.sign(x[0]) or 1, 1, 1]; k = kneeL * [np.sign(x[0]) or 1, 1, 1]
    return np.dot(x - h, k - h) / np.dot(k - h, k - h)
ARMB = {bidx[b] for b in bidx if any(k in b for k in ('arm', 'wrist', 'finger', 'metacarpal', 'shoulder', 'clavicle'))}
def in_shorts(v):
    x = DAY1[v]
    if dom(v) in ARMB: return False
    if x[1] < hipL[1]: return leg_t(x) < 0.62   # generous: the shader cuts the exact hem
    return x[1] < waist + 0.3
sh = [pts for pts in body_faces if sum(in_shorts(v) for v, _ in pts) >= 3]
meshes['shorts'] = build(sh, VT0, offset(DAY1, 0.07), offset(DAY30, 0.07), JW)
# proxies
PROX = {'eyes': 'eyes/high-poly/high-poly.mhclo', 'eyebrows': 'eyebrows/eyebrow001/eyebrow001.mhclo',
        'eyelashes': 'eyelashes/eyelashes01/eyelashes01.mhclo', 'hair': 'hair/short02/short02.mhclo', 'shoes': 'clothes/shoes06/shoes06.mhclo'}
for name, rel in PROX.items():
    path = os.path.join(SYS, rel)
    obj, refs, scales, _ = read_mhclo(path)
    PV, PVT, PF = read_obj(os.path.join(os.path.dirname(path), obj))
    X1, X30 = fit(refs, scales, DAY1), fit(refs, scales, DAY30)
    jw = proxy_weights(refs)
    # proxies that ship their own skin weights (shoes): use them, so rigid parts do not stretch between bones
    for l in open(path, encoding='utf-8', errors='ignore'):
        if l.startswith('vertexboneweights_file'):
            ww = json.load(open(os.path.join(os.path.dirname(path), l.split()[1])))['weights']; acc = [[] for _ in range(len(PV))]
            for bn, lst in ww.items():
                if bn in bidx:
                    for vi, w in lst: acc[vi].append((w, bidx[bn]))
            jw = [top4(x) if x else jw[i] for i, x in enumerate(acc)]
    meshes[name] = build([pts for _, pts in PF], PVT, X1, X30, jw)
    print(name, len(PV), 'verts ->', len(meshes[name]['pos']))
print('body', len(meshes['body']['pos']), 'shorts tris', len(meshes['shorts']['idx']))

# ---------------- glTF writer ----------------
buf = bytearray(); views = []; accs = []
def add(arr, comp, typ, target=None, mm=False):
    arr = np.ascontiguousarray(arr)
    while len(buf) % 4: buf.append(0)
    off = len(buf); buf.extend(arr.tobytes())
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes}
    if target: v['target'] = target
    views.append(v)
    a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': typ}
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
F32, U16, U32 = 5126, 5123, 5125
nodes = []
for i, b in enumerate(order):
    p = bones[b]['parent']
    t = heads[i] - (heads[bidx[p]] if p else np.array([0, ground, 0]))
    nodes.append({'name': b, 'translation': (t * SCALE).tolist(), 'children': []})
for i, b in enumerate(order):
    p = bones[b]['parent']
    if p: nodes[bidx[p]]['children'].append(i)
for n in nodes:
    if not n['children']: del n['children']
ibm = np.zeros((len(order), 4, 4), np.float32)
for i in range(len(order)):
    m = np.eye(4, dtype=np.float32); m[:3, 3] = -to_m(heads[i:i + 1])[0]; ibm[i] = m.T  # column-major
skin = {'joints': list(range(len(order))), 'inverseBindMatrices': add(ibm.reshape(-1, 16), F32, 'MAT4'), 'skeleton': bidx['root']}
gmeshes = []; mesh_nodes = []
for name, m in meshes.items():
    prim = {'attributes': {'POSITION': add(m['pos'].astype(np.float32), F32, 'VEC3', 34962, True),
                           'NORMAL': add(m['nrm'].astype(np.float32), F32, 'VEC3', 34962),
                           'TEXCOORD_0': add(m['uv'].astype(np.float32), F32, 'VEC2', 34962),
                           'JOINTS_0': add(m['joints'], U16, 'VEC4', 34962),
                           'WEIGHTS_0': add(m['weights'], F32, 'VEC4', 34962)},
            'indices': add(m['idx'].reshape(-1), U32, 'SCALAR', 34963),
            'targets': [{'POSITION': add(m['d30'].astype(np.float32), F32, 'VEC3', 34962, True), 'NORMAL': add(m['dn30'].astype(np.float32), F32, 'VEC3', 34962)}]}
    gmeshes.append({'name': name, 'primitives': [prim], 'weights': [0.0], 'extras': {'targetNames': ['day30']}})
    nodes.append({'name': name, 'mesh': len(gmeshes) - 1, 'skin': 0}); mesh_nodes.append(len(nodes) - 1)
gltf = {'asset': {'version': '2.0', 'generator': 'build_human.py (MakeHuman CC0 assets)'},
        'scene': 0, 'scenes': [{'nodes': [bidx['root']] + mesh_nodes}], 'nodes': nodes, 'meshes': gmeshes, 'skins': [skin],
        'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
js = json.dumps(gltf).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
while len(buf) % 4: buf.append(0)
with open(OUT, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB', len(order), 'bones')
