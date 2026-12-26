import * as T from "./vendor/three.module.min.js";
import { RoundedBoxGeometry } from "./vendor/rounded-box.js";

/** Building blocks for the 3D sets: colours, simple solids, faces, vehicles, and the easing they all move with. */
export const [RED, YELLOW, NAVY, WHITE, CREAM, BLUE, SKY, PINK, GREEN] = [0xff5a36, 0xffc52e, 0x24345c, 0xffffff, 0xfff4e2, 0x2f7cf6, 0x8fcfff, 0xff93b8, 0x35d07f];
const PAINTS = [BLUE, YELLOW, RED, SKY, PINK];

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, k) => a + (b - a) * k;
export const seg = (t, from, to) => clamp((t - from) / (to - from));
export const out = (k) => 1 - (1 - k) ** 4;
export const inout = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
export const pop = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.cos(k * 9) * Math.exp(-5.5 * k) * (1 - k));
export const bump = (k) => (k <= 0 || k >= 1 ? 0 : Math.sin(k * Math.PI));
export const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** Colour shows what an endpoint is about: the last fixed part of its path. The same path gets the same colour everywhere. */
const topics = new Map();
const topic = (path) => path.split("?")[0].split("/").filter((part) => part && !part.includes("{")).at(-1) ?? "";
export function learnColours(paths) {
  topics.clear();
  for (const path of paths) if (!topics.has(topic(path))) topics.set(topic(path), topics.size % PAINTS.length);
}
export const colourIndex = (path = "") => topics.get(topic(path)) ?? topic(path).length % PAINTS.length;
export const colour = (path) => PAINTS[colourIndex(path)];

const paints = new Map();
export const paint = (value) => paints.get(value) ?? paints.set(value, new T.MeshStandardMaterial({ color: value, roughness: 0.55 })).get(value);
export const group = (parent, x = 0, y = 0, z = 0) => {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent?.add(node);
  return node;
};
export function put(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geometry, typeof material === "number" ? paint(material) : material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = !mesh.material.transparent;
  parent.add(mesh);
  return mesh;
}
export const rounded = (w, h, d, r = 0.16, detail = 4) => new RoundedBoxGeometry(w, h, d, detail, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
export const block = (parent, w, h, d, material, x, y, z, r) => put(parent, rounded(w, h, d, r), material, x, y, z);
export const tube = (parent, r1, r2, h, material, x, y, z, sides = 32) => put(parent, new T.CylinderGeometry(r1, r2, h, sides), material, x, y, z);
export const ball = (parent, r, material, x, y, z) => put(parent, new T.SphereGeometry(r, 28, 20), material, x, y, z);

/** Eyes that blink and look around. Every set updates its own with `look`. */
export function face(parent, x, y, z, size, smile = 1) {
  const eyes = [-1, 1].map((side) => {
    const at = x + side * size * 1.12;
    const white = ball(parent, size, eyeWhite, at, y, z);
    white.scale.z = 0.55;
    const dot = ball(parent, size * 0.5, NAVY, at, y, z + size * 0.4);
    dot.scale.z = 0.6;
    return { white, dot, at };
  });
  const mouth = smile && put(parent, new T.TorusGeometry(size * 1.15 * smile, size * 0.17, 10, 28, Math.PI * 0.72), NAVY, x, y - size * 1.7 + size * 0.45, z + 0.02);
  if (mouth) mouth.rotation.z = Math.PI * 1.14;
  const seed = x * 3.1 + y;
  return {
    /** `gaze` is where to look, from -1 to 1 each way; without it the eyes wander. `mood`: 1 happy, 0 asleep, -1 sad. */
    look(t, gaze, mood = 1) {
      const lid = mood === 0 ? 0.12 : Math.abs(((t + seed * 1.7 + 50) % 3.7) - 0.1) < 0.09 ? 0.12 : mood < 0 ? 0.62 : 1;
      const [gx, gy] = gaze ?? [Math.sin(t * 0.9 + seed) * 0.32, -0.18];
      for (const { white, dot, at } of eyes) {
        white.scale.y = dot.scale.y = lid;
        dot.position.x += (at + gx * size * 0.42 - dot.position.x) * 0.2;
        dot.position.y += (y + gy * size * 0.42 - dot.position.y) * 0.2;
      }
      if (mouth) mouth.rotation.z = mood < 0 ? Math.PI * 0.14 : Math.PI * 1.14, (mouth.position.y = y - size * (mood < 0 ? 2.5 : 1.25));
    },
  };
}
const eyeWhite = new T.MeshStandardMaterial({ color: WHITE, roughness: 0.4, emissive: WHITE, emissiveIntensity: 0.08 });

export function tree(parent, x, z, size = 1) {
  const node = group(parent, x, 0, z);
  tube(node, 0.12, 0.16, 0.9, 0x8a5a3c, 0, 0.45, 0, 12);
  ball(node, 0.75, 0x3fae6a, 0, 1.5, 0);
  ball(node, 0.5, 0x56c27f, 0.35, 2.05, 0.15);
  node.scale.setScalar(size);
}
/** Land floating in the sky, with earth underneath. */
export function island(parent, w, d, x, z) {
  block(parent, w, 0.7, d, CREAM, x, -0.35, z, 0.34);
  block(parent, w - 1.6, 1.1, d - 1.6, 0xe3b27c, x, -1.15, z, 0.5);
  block(parent, w * 0.8, 1, d * 0.66, 0xc98f5a, x, -2.05, z, 0.48);
}
const mist = new T.MeshStandardMaterial({ color: WHITE, roughness: 1, emissive: 0xdcefff, emissiveIntensity: 0.45 });
export function cloud(parent, x, y, z, size = 1) {
  const node = group(parent, x, y, z);
  for (const [cx, cy, r] of [[-1.5, 0, 0.9], [0, 0.35, 1.35], [1.5, 0.05, 1], [2.5, -0.15, 0.6]]) {
    const puff = ball(node, r, mist, cx, cy, 0);
    puff.castShadow = puff.receiveShadow = false;
    puff.scale.y = 0.75;
  }
  node.scale.setScalar(size);
  return node;
}
export const cloudGlow = (night) => (mist.emissive.set(night ? 0x32407e : 0xdcefff), mist.color.set(night ? 0x6c7cb8 : WHITE), (eyeWhite.emissiveIntensity = night ? 0.4 : 0.08));

/** Many copies of one shape, drawn in one go. */
export function swarm(parent, geometry, material, size) {
  const mesh = new T.InstancedMesh(geometry, typeof material === "number" ? paint(material) : material, Math.max(1, size));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  parent.add(mesh);
  const pose = new T.Object3D();
  const tone = new T.Color();
  return {
    mesh,
    set(index, x, y, z, scale, rx = 0, ry = 0, rz = 0) {
      pose.position.set(x, y, z);
      pose.rotation.set(rx, ry, rz);
      pose.scale.setScalar(Math.max(0.0001, scale));
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    },
    tint(index, value) {
      mesh.setColorAt(index, tone.set(value));
      mesh.instanceColor.needsUpdate = true;
    },
    remove() {
      parent.remove(mesh);
      mesh.dispose();
      geometry.dispose();
    },
  };
}
export const instanced = () => new T.MeshStandardMaterial({ roughness: 0.5 });

/** Shelf positions for `count` boxes in a `w` × `h` space, as big as will fit. Filled from the bottom row up. */
export function shelve(count, w, h, biggest = 1.1) {
  let rows = 1;
  let cell = Math.min(biggest, h);
  let columns = Math.floor(w / cell);
  while (rows * columns < count) {
    rows++;
    cell = Math.min(biggest, h / rows);
    columns = Math.floor(w / cell);
  }
  const used = Math.min(columns, count);
  return { cell, spots: Array.from({ length: count }, (_, index) => [(used / 2 - 0.5 - (index % columns)) * cell, (Math.floor(index / columns) + 0.5) * cell]) };
}

/** Boxes with a paper label and, once tested, a green tick. */
export function boxes(parent, count) {
  const body = swarm(parent, rounded(1, 0.94, 1, 0.13, 3), instanced(), count);
  const label = swarm(parent, rounded(0.66, 0.46, 0.04, 0.019, 2), instanced(), count);
  const shape = new T.Shape([[-0.17, 0.01], [-0.1, 0.08], [-0.03, 0.01], [0.13, 0.17], [0.2, 0.1], [-0.03, -0.13]].map(([x, y]) => new T.Vector2(x, y)));
  const tick = swarm(parent, new T.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false }), WHITE, count);
  for (const part of [body, label, tick]) part.mesh.count = count;
  return {
    mesh: body.mesh,
    /** `ticked` runs from 0 to 1 as the label turns green. */
    set(index, x, y, z, size, value, ticked = 0, tilt = 0) {
      body.set(index, x, y, z, size, 0, 0, tilt);
      label.set(index, x, y, z + size * 0.51, size * (1 + bump(ticked) * 0.5), 0, 0, tilt);
      tick.set(index, x, y - size * 0.02, z + size * 0.54, size * pop(ticked) * 1.1, 0, 0, tilt);
      if (value !== undefined) body.tint(index, value), label.tint(index, ticked > 0.3 ? 0x17a35b : WHITE);
    },
    remove: () => [body, label, tick].forEach((part) => part.remove()),
  };
}

export function van(parent, value) {
  const node = group(parent);
  const paintwork = new T.MeshStandardMaterial({ color: value, roughness: 0.5 });
  block(node, 1.5, 0.75, 0.95, paintwork, -0.12, 0.66, 0, 0.18);
  block(node, 0.66, 0.55, 0.9, WHITE, 0.5, 1.16, 0, 0.15);
  block(node, 0.05, 0.3, 0.66, NAVY, 0.83, 1.2, 0, 0.02);
  const wheels = [-0.46, 0.44].flatMap((x) => [-0.48, 0.48].map((z) => {
    const wheel = tube(node, 0.25, 0.25, 0.18, 0x1a2340, x, 0.27, z, 20);
    wheel.rotation.x = Math.PI / 2;
    block(wheel, 0.09, 0.2, 0.3, WHITE, 0, 0, 0, 0.03);
    return wheel;
  }));
  const load = new T.MeshStandardMaterial({ color: WHITE, roughness: 0.5 });
  const parcel = block(node, 0.7, 0.62, 0.7, load, -0.42, 1.36, 0, 0.1);
  return {
    node,
    parcel,
    repaint: (next) => paintwork.color.set(next),
    /** What's in the back: a colour, or nothing. */
    carry: (next) => ((parcel.visible = next !== undefined), next !== undefined && load.color.set(next)),
    drive(x, z, turn, rolled, t, moving) {
      node.position.set(x, moving ? Math.abs(Math.sin(t * 17)) * 0.05 : 0, z);
      node.rotation.set(0, turn, moving ? Math.sin(t * 17) * 0.02 : 0);
      for (const wheel of wheels) wheel.rotation.y = -rolled / 0.25;
    },
  };
}

/** A small building that stands for a part of the API. */
export function hut(parent, x, z, value, kind) {
  const node = group(parent, x, 0, z);
  const walls = new T.MeshStandardMaterial({ color: value, roughness: 0.55 });
  block(node, 2, 1.7, 1.9, walls, 0, 0.85, 0, 0.3);
  block(node, 0.1, 1, 1.05, NAVY, -1, 0.62, 0, 0.05);
  block(node, 2.2, 0.26, 2.1, WHITE, 0, 1.78, 0, 0.12);
  const eyes = face(node, 0.1, 1.05, 0.95, 0.25, 0);
  const top = group(node, 0.1, 1.9, 0);
  if (kind === 0) {
    tube(node, 0.08, 0.08, 1.3, WHITE, 0.1, 2.5, 0, 12);
    top.position.y = 3.15;
    for (let arm = 0; arm < 3; arm++) {
      const spoke = group(top);
      spoke.rotation.y = arm * 2.094;
      block(spoke, 0.85, 0.08, 0.08, WHITE, 0.42, 0, 0, 0.03);
      ball(spoke, 0.24, RED, 0.85, 0, 0);
    }
  }
  if (kind === 1) tube(top, 0.62, 0.62, 0.9, YELLOW, 0, 0.45, 0), tube(top, 0.7, 0.7, 0.14, NAVY, 0, 0.95, 0);
  if (kind === 2) put(top, new T.SphereGeometry(0.72, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), SKY, 0, 0, 0);
  if (kind === 3) tube(top, 0.2, 0.26, 1.3, WHITE, -0.4, 0.6, -0.3), tube(top, 0.28, 0.28, 0.18, RED, -0.4, 1.25, -0.3);
  if (kind === 4) tube(top, 0.06, 0.06, 1.5, WHITE, 0, 0.75, 0, 12), block(top, 0.9, 0.5, 0.05, RED, 0.45, 1.2, 0, 0.02);
  let worked = 0;
  return {
    node,
    repaint: (next) => walls.color.set(next),
    /** `working` from 0 to 1; `gulp` is a short squash when something arrives or leaves. */
    draw(t, working, gulp = 0, mood = 1) {
      worked += (working - worked) * 0.15;
      const shake = Math.sin(t * 19) * 0.035 * worked;
      node.scale.set(1 - shake + gulp * 0.1, 1 + shake - gulp * 0.14, 1 - shake + gulp * 0.1);
      if (kind === 0) top.rotation.y += 0.012 + worked * 0.2;
      eyes.look(t, working ? [Math.sin(t * 6) * 0.6, 0.5] : undefined, mood);
    },
  };
}

/** Claude's house. The same one in the town and beside the tools. */
export function house(parent, x, z) {
  const node = group(parent, x, 0, z);
  block(node, 3.4, 3, 3.4, WHITE, 0, 1.5, 0, 0.4);
  block(node, 3.9, 0.6, 3.9, RED, 0, 3.2, 0, 0.26);
  tube(node, 0.9, 1.35, 0.8, RED, 0, 3.8, 0);
  block(node, 0.14, 1.5, 1.2, NAVY, 1.7, 0.8, 0, 0.06);
  const eyes = face(node, 0, 2, 1.7, 0.46);
  return {
    node,
    draw(t, { thinking = 0, gulp = 0, gaze, mood = 1 } = {}) {
      const hum = Math.sin(t * 15) * 0.022 * thinking;
      node.scale.set(1 - hum + gulp * 0.07, 1 + hum - gulp * 0.1, 1 - hum + gulp * 0.07);
      eyes.look(t, gaze, mood);
    },
  };
}
export const road = (parent, w, d, x, z) => (block(parent, w, 0.06, d, 0x5a6a94, x, 0.02, z, 0.028).castShadow = false);

/** Where you are after going a share `k` of the way along straight stretches, and which way you're facing. */
export function along(path, k) {
  const lengths = path.slice(1).map(([x, z], index) => Math.hypot(x - path[index][0], z - path[index][1]));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let left = clamp(k) * total;
  let at = 0;
  while (at < lengths.length - 1 && left > lengths[at]) left -= lengths[at++];
  const [[x1, z1], [x2, z2]] = [path[at], path[at + 1]];
  const part = left / lengths[at];
  return { x: mix(x1, x2, part), z: mix(z1, z2, part), turn: Math.atan2(z1 - z2, x2 - x1), total };
}

const TRIP = 1.05; // seconds one way, at least
/** One van's round trip: out with a request, wait at the door, back with the answer. */
export function trip(vehicle, path, value) {
  const { total } = along(path, 0);
  let [out, back, turned] = [0, 0, 0];
  let answer;
  let heading;
  vehicle.repaint(value);
  vehicle.node.visible = true;
  vehicle.carry();
  return {
    answer: (ok) => (answer ??= { ok }),
    get waiting() {
      return out >= 1 && !back;
    },
    get home() {
      return back >= 1;
    },
    get ok() {
      return answer?.ok;
    },
    step(dt) {
      if (out < 1) out = Math.min(1, out + dt / TRIP);
      else if (answer && !turned) (turned = 0.01), vehicle.carry(answer.ok ? value : RED);
      else if (turned && back < 1) back = Math.min(1, back + dt / TRIP);
    },
    draw(t) {
      const k = inout(out) - inout(back);
      const { x, z, turn } = along(path, k);
      const facing = turn + (turned ? Math.PI : 0);
      // Turn corners the short way round, over a moment.
      heading ??= facing;
      heading += (((facing - heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 0.22;
      // Keep to the right, so vans pass each other.
      vehicle.drive(x + Math.sin(heading) * 0.3, z + Math.cos(heading) * 0.3, heading, (inout(out) + inout(back)) * total, t, (out > 0 && out < 1) || (back > 0 && back < 1));
      vehicle.node.scale.setScalar(Math.max(0.001, seg(out, 0, 0.12) * (1 - seg(back, 0.92, 1))));
    },
    end: () => (vehicle.node.visible = false),
  };
}
