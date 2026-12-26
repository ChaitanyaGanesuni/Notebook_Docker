import * as T from "./vendor/three.module.min.js";
import { ball, block, BLUE, boxes, bump, clamp, cloud, colour, CREAM, face, GREEN, group, inout, instanced, island, mix, NAVY, out, paint, PINK, pop, put, random, RED, rounded, seg, shelve, SKY, swarm, tree, tube, WHITE, YELLOW } from "./parts.js";

const [READER, PICKER, WRITER, BED, CAB] = [-11, -5, 4.7, 13.1, 18.1];
const [PILE, BELT] = [1.7, 1.15];
const [CHUTE, INLET, OUTLET, DOCK] = [-2.1, 2.6, 6.4, 8.4];
const FLIGHT = 0.85;
const AMBER = 0xffb000;

/** Where the camera looks, by phase. */
const VIEWS = {
  idle: { x: READER + 1.4, y: 3.6, zoom: 14.5 },
  reading: { x: READER + 1.8, y: 3.5, zoom: 13.5 },
  counting: { x: PICKER - 2.2, y: 3.7, zoom: 14.5 },
  picking: { x: PICKER + 1.4, y: 3.5, zoom: 13.5 },
  clearing: { x: PICKER, y: 2, zoom: 15.5 },
  writing: { x: WRITER + 1.6, y: 3.3, zoom: 14.5 },
  trying: { x: BED - 1, y: 3.4, zoom: 14 },
  packing: { x: BED - 0.6, y: 3.2, zoom: 14 },
  testing: { x: BED - 0.4, y: 2.9, zoom: 13 },
  done: { x: 2.6, y: 1.8, zoom: 28.5 },
};

/**
 * The build as a small factory. Events from the compiler become work for the machines, which take as long as they need:
 * `phase` says which machine is busy, and the page's words follow that, so words and picture always agree.
 */
export function createFactory(world) {
  const set = group();
  island(set, 36, 12.6, 3.2, 0.5);
  const clouds = [[-15, -8, -9, 1.5], [-2, -10, -13, 1.9], [13, -7, -12, 1.4], [22, -9, 2, 1.6], [-10, -9, 9, 1.3], [8, -10, 9, 1.7]].map((at) => cloud(set, ...at));
  for (const at of [[-13.4, -3.9, 1.2], [-8.2, -4.4, 0.95], [-1.2, -4.3, 1.25], [1.8, -4.8, 0.85], [7.4, -4.2, 1.1], [19.6, -4, 1.15], [-13.2, 5.2, 0.9], [20.2, 5.2, 0.9]]) tree(set, ...at);

  // Belts: a wide one to the writer, a narrow one to the truck.
  const belt = (from, to, depth) => {
    const [middle, length] = [(from + to) / 2, to - from];
    block(set, length, 0.42, depth, NAVY, middle, BELT - 0.21, 0, 0.18);
    for (const z of [-1, 1]) block(set, length, 0.3, 0.16, YELLOW, middle, BELT + 0.02, z * (depth / 2 + 0.05), 0.07);
    for (let x = from + 0.5; x < to; x += 1.9) for (const z of [-1, 1]) tube(set, 0.12, 0.12, 0.9, WHITE, x, 0.42, z * (depth / 2 - 0.2), 12);
    const slats = Array.from({ length: Math.round(length / 0.62) }, () => block(set, 0.09, 0.03, depth - 0.15, 0x3b4d7d, 0, BELT + 0.012, 0, 0.01));
    slats.forEach((slat) => (slat.castShadow = false));
    return (moved) => slats.forEach((slat, index) => (slat.position.x = from + ((index * 0.62 + moved) % length)));
  };
  const belts = [belt(CHUTE - 0.6, INLET + 0.6, 2.5), belt(OUTLET - 0.4, DOCK + 0.5, 1.7)];

  // Reader
  const reader = group(set, READER);
  block(reader, 3.6, 3.2, 3.6, RED, 0, 1.8, 0, 0.42);
  block(reader, 2.8, 0.3, 1, NAVY, 0, 3.4, 0, 0.12);
  const nozzle = group(reader, 1.7, 2.5, 0);
  nozzle.rotation.z = -0.75;
  tube(nozzle, 0.62, 0.5, 1.3, NAVY, 0, 0.45, 0);
  tube(nozzle, 0.74, 0.74, 0.22, YELLOW, 0, 1.05, 0);
  tube(reader, 0.34, 0.4, 1.9, WHITE, -1.15, 4, -1.1);
  tube(reader, 0.42, 0.42, 0.24, RED, -1.15, 4.9, -1.1);
  const readerFace = face(reader, -0.25, 2.35, 1.8, 0.46);
  const page = group(reader);
  block(page, 2.3, 3.3, 0.09, WHITE, 0, 0, 0, 0.04);
  for (let line = 0; line < 9; line++) {
    const heading = line % 3 === 0;
    block(page, heading ? 1.1 : 1.7 - (line % 2) * 0.35, 0.1, 0.03, heading ? RED : 0xb9c5dd, heading ? -0.4 : -0.1 - (line % 2) * 0.17, 1.3 - line * 0.31, 0.055, 0.01);
  }
  const smoke = swarm(set, new T.SphereGeometry(0.5, 20, 14), new T.MeshStandardMaterial({ roughness: 1 }), 9);
  smoke.mesh.count = 9;
  smoke.mesh.castShadow = false;

  // Picker: a claw machine
  const picker = group(set, PICKER);
  block(picker, 4.5, 1.7, 4.5, BLUE, 0, 0.85, 0, 0.36);
  const pickerFace = face(picker, 0, 1.12, 2.26, 0.4, 0.9);
  for (const x of [-2, 2]) for (const z of [-2, 2]) block(picker, 0.26, 4.6, 0.26, WHITE, x, 3.7, z, 0.1);
  for (const z of [-2, 2]) block(picker, 7.6, 0.3, 0.3, RED, 1.55, 6.05, z, 0.12);
  for (const z of [-2, 2]) block(picker, 0.26, 6, 0.26, WHITE, 5.1, 3, z, 0.1);
  const glass = new T.MeshStandardMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.2, roughness: 0.1, depthWrite: false });
  const pane = (w, d, x, z) => put(picker, new T.BoxGeometry(w, 2.9, d), glass, x, 3.15, z);
  pane(3.8, 0.06, 0, -2), pane(0.06, 3.8, -2, 0), pane(0.06, 3.8, 2, 0);
  const door = pane(3.8, 0.06, 0, 2);
  const bridge = block(picker, 0.4, 0.34, 4.3, YELLOW, 0, 6.28, 0, 0.12);
  const claw = group(picker);
  const trolley = block(picker, 0.8, 0.5, 0.8, NAVY, 0, 6.3, 0, 0.14);
  const rope = tube(picker, 0.05, 0.05, 1, NAVY, 0, 0, 0, 10);
  tube(claw, 0.26, 0.34, 0.36, YELLOW, 0, 0.62, 0, 20);
  const fingers = [0, 1, 2].map((index) => {
    const arm = group(claw, 0, 0.55, 0);
    arm.rotation.y = index * 2.094 + 0.5;
    const joint = group(arm, 0.24, 0, 0);
    block(joint, 0.12, 0.6, 0.16, WHITE, 0.12, -0.22, 0, 0.05).rotation.z = 0.4;
    block(joint, 0.12, 0.42, 0.16, WHITE, 0.12, -0.6, 0, 0.05).rotation.z = -0.6;
    return joint;
  });

  // Writer
  const writer = group(set, WRITER);
  for (const z of [-1.75, 1.75]) block(writer, 3.6, 2.7, 0.7, YELLOW, 0, 1.35, z, 0.26);
  block(writer, 3.6, 1.7, 4.2, YELLOW, 0, 3.4, 0, 0.42);
  const writerFace = face(writer, 0, 3.55, 2.1, 0.44);
  block(writer, 2.3, 0.12, 2.3, WHITE, 0, 4.29, 0, 0.05);
  const scribbles = Array.from({ length: 5 }, (_, index) => {
    const line = block(writer, 1.6 - (index % 2) * 0.4, 0.02, 0.09, 0x9fb0d0, -0.05 - (index % 2) * 0.2, 4.36, -0.75 + index * 0.36, 0.009);
    line.castShadow = false;
    return line;
  });
  const pencil = group(writer);
  const hex = (r1, r2, tall, material, y) => tube(pencil, r1, r2, tall, material, 0, y, 0, 6);
  hex(0.4, 0.4, 2.5, BLUE, 2), hex(0.4, 0.09, 0.75, CREAM, 0.38), hex(0.15, 0.02, 0.28, NAVY, 0.13);
  tube(pencil, 0.42, 0.42, 0.26, WHITE, 0, 3.36, 0), tube(pencil, 0.38, 0.38, 0.4, RED, 0, 3.68, 0);

  // Truck, open on the side we see
  const truck = group(set, BED);
  block(truck, 8, 0.42, 2.5, NAVY, 0, 0.95, 0, 0.14);
  block(truck, 8, 3.9, 0.18, CREAM, 0, 3, -1.1, 0.08);
  block(truck, 8, 0.24, 2.5, RED, 0, 5, 0, 0.1);
  for (const x of [-3.88, 3.88]) block(truck, 0.22, 3.9, 2.4, RED, x, 3, 0, 0.09);
  const cab = group(truck, CAB - BED);
  block(cab, 1.9, 2.9, 2.5, RED, 0, 2.15, 0, 0.4);
  block(cab, 1.2, 0.8, 0.1, SKY, 0.05, 2.95, 1.24, 0.1);
  const truckFace = face(cab, 0, 1.95, 1.26, 0.27, 0.9);
  const wheels = [-2.7, -1.2, 4.9].flatMap((x) => [1.15, -1.15].map((z) => {
    const wheel = tube(truck, 0.62, 0.62, 0.42, 0x1a2340, x, 0.6, z);
    wheel.rotation.x = Math.PI / 2;
    block(wheel, 0.2, 0.44, 0.74, WHITE, 0, 0, 0, 0.05);
    return wheel;
  }));

  // Tester: a little robot with a lamp
  const tester = group(set, BED - 5, 0, 3.7);
  block(tester, 1.35, 1.05, 1.05, WHITE, 0, 0.95, 0, 0.3);
  block(tester, 1.2, 0.34, 1.2, NAVY, 0, 0.34, 0, 0.14);
  const testerFace = face(tester, 0, 1.12, 0.53, 0.24, 0.8);
  tube(tester, 0.05, 0.05, 0.6, NAVY, 0, 1.75, 0, 10);
  const lampPaint = new T.MeshStandardMaterial({ color: GREEN, emissive: GREEN, emissiveIntensity: 0.15 });
  ball(tester, 0.2, lampPaint, 0, 2.1, 0);
  const beamPaint = new T.MeshBasicMaterial({ color: 0x7dffb2, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
  const beam = put(set, new T.BoxGeometry(0.5, 3.5, 0.02), beamPaint, 0, 2.95, 1.35);

  const letters = Array.from({ length: 12 }, () => {
    const letter = group(set);
    block(letter, 1.05, 0.7, 0.07, WHITE, 0, 0, 0, 0.03);
    for (const side of [-1, 1]) block(letter, 0.62, 0.045, 0.03, 0xb9c5dd, side * 0.25, 0.13, 0.045, 0.01).rotation.z = side * 0.55;
    ball(letter, 0.1, RED, 0, -0.03, 0.05).scale.z = 0.4;
    letter.visible = false;
    return letter;
  });
  const confetti = swarm(set, new T.BoxGeometry(0.24, 0.02, 0.16), instanced(), 150);
  const flakes = Array.from({ length: 150 }, (_, index) => {
    const rnd = random(index * 97 + 13);
    rnd();
    confetti.tint(index, [BLUE, YELLOW, RED, SKY, PINK][index % 5]);
    return { x: BED - 3.5 + rnd() * 7, vx: (rnd() - 0.5) * 9, vy: 9 + rnd() * 8, vz: 1 + rnd() * 5, spin: 3 + rnd() * 8, wait: rnd() * 0.5 };
  });

  /** Everything below changes during a build. */
  let s, pile, loose, cargo;

  function reset() {
    for (const old of [pile, loose, cargo]) old?.remove();
    pile = loose = cargo = undefined;
    s = {
      now: 0, phase: "idle", cubes: [], tools: [], byTool: new Map(), queue: [], belt: [], leaping: [], boxes: [], toLabel: [], mail: [], flying: [], bumps: new Map(),
      job: undefined, landed: 0, nextLabel: 0, pressed: -9, moved: 0, wroteAt: -9, chewed: -9, picked: 0, sweep: 0, clawAt: [CHUTE - PICKER, 0, 5.1], open: 1, drained: -9, chosen: false, routed: false, hovered: -1,
    };
    truck.position.x = BED;
    tester.position.x = BED - 5;
    door.position.y = 3.15;
  }

  /** Stack the endpoints in the glass box, as big as they'll fit. */
  function stack(count) {
    let size = 0.62;
    while (Math.floor(3.5 / size) ** 2 * Math.floor(2.5 / size) < count) size *= 0.97;
    const across = Math.floor(3.5 / size);
    const rnd = random(count + 7);
    const spots = [];
    for (let layer = 0; spots.length < count; layer++) {
      const cells = Array.from({ length: across * across }, (_, index) => [index % across, Math.floor(index / across)]);
      // The last layer heaps up in the middle.
      if (count - spots.length < cells.length) cells.sort((a, b) => Math.hypot(a[0] - across / 2, a[1] - across / 2) + rnd() * 2 - Math.hypot(b[0] - across / 2, b[1] - across / 2) - rnd() * 2);
      for (const [column, row] of cells.slice(0, count - spots.length)) spots.push([(column - (across - 1) / 2) * size + (rnd() - 0.5) * size * 0.2, PILE + (layer + 0.5) * size, (row - (across - 1) / 2) * size + (rnd() - 0.5) * size * 0.2, (rnd() - 0.5) * 0.5, rnd() * 1.6, (rnd() - 0.5) * 0.5]);
    }
    return { size: size * 0.94, spots, top: PILE + Math.ceil(count / across ** 2) * size };
  }

  const on = {
    /** A document goes into the reader. */
    feed() {
      if (s.phase === "idle") s.phase = "reading";
      s.chewed = Math.max(s.now, s.chewed + 0.9);
    },
    /** `endpoints` are `[method, path]` pairs. */
    read(endpoints) {
      const { size, spots, top } = stack(endpoints.length);
      s.size = size;
      s.top = top;
      s.spray = clamp(endpoints.length / 480, 0.5, 2.7);
      s.sprayed = Math.max(s.now, s.chewed + 1) + 0.1;
      s.cubes = endpoints.map(([verb, path], index) => ({ index, verb, path, colour: colour(path), spot: spots[index], born: s.sprayed + (index / endpoints.length) * s.spray, high: 2.6 + ((index * 37) % 17) / 9 }));
      pile = swarm(set, rounded(1, 1, 1, 0.16, 1), instanced(), endpoints.length);
      pile.mesh.count = endpoints.length;
      s.cubes.forEach((cube) => pile.tint(cube.index, cube.colour));
      s.dirty = true;
    },
    pick(index) {
      const cube = s.cubes[index];
      if (!cube || cube.wanted) return;
      cube.wanted = true;
      s.queue.push(cube);
    },
    /** The final list. Anything still in the box after this isn't needed. */
    choose(tools) {
      s.tools = tools;
      for (const cube of s.cubes) cube.tool = undefined;
      for (const [slot, tool] of tools.entries()) {
        const cube = s.cubes[tool.endpoint];
        on.pick(tool.endpoint);
        s.byTool.set(tool.name, Object.assign(cube, { tool, slot }));
      }
      // Picked early on, then dropped from the final list.
      s.queue = s.queue.filter((cube) => cube.tool || ((cube.wanted = false), false));
      for (const cube of s.belt.filter((item) => !item.tool)) cube.gone = true;
      s.belt = s.belt.filter((cube) => cube.tool);
      loose = swarm(set, rounded(1, 1, 1, 0.16, 2), instanced(), tools.length);
      tools.forEach((tool, slot) => loose.tint(slot, s.cubes[tool.endpoint].colour));
      loose.mesh.count = tools.length;
      cargo = boxes(set, tools.length);
      s.shelf = shelve(tools.length, 7.3, 3.55);
      s.chosen = true;
    },
    write: () => (s.wroteAt = s.now),
    label(name) {
      const cube = s.byTool.get(name);
      if (cube && !cube.labelled) (cube.labelled = true), s.toLabel.push(cube);
    },
    /** A realistic request arrives for the tool Claude chose. */
    letter(name, ok, text) {
      const cube = s.byTool.get(name);
      if (cube) s.mail.push({ cube, ok, text });
    },
    expectMail: (wanted) => (s.wantsMail = wanted),
    routed: () => (s.routed = true),
    test: () => (s.testing = true),
    finish: () => (s.finished = true),
    fail: () => ((s.failedFrom = s.phase), (s.phase = "failed")),
    hover: (slot) => (s.hovered = slot),
  };

  const grip = (index, count) => (count === 1 ? [0, 0] : [Math.cos((index / count) * 6.283) * 0.3, Math.sin((index / count) * 6.283) * 0.3]);
  function release(cube, x, y, z) {
    Object.assign(cube, { x, y, z, vy: 0, picked: true, spinning: 0.4 });
    s.belt.push(cube);
    s.picked++;
  }

  function runClaw() {
    if (s.landed < s.cubes.length || !s.cubes.length) return;
    // With hundreds to move, most of them jump over by themselves.
    while (s.queue.length > (s.tools.length > 60 ? 8 : 45)) {
      const cube = s.queue.splice(8, 1)[0];
      Object.assign(cube, { taken: true, leapt: s.now + (s.leaping.length % 60) * 0.02 });
      s.leaping.push(cube);
      s.dirty = true;
    }
    s.leaping = s.leaping.filter((cube) => {
      if (s.now - cube.leapt < 0.7) return true;
      release(cube, CHUTE, BELT + 0.6, ((cube.index * 7) % 5 - 2) * 0.35);
      return false;
    });
    if (!s.job && s.queue.length) {
      const load = s.queue.splice(0, clamp(Math.ceil(s.queue.length / 4), Math.min(3, s.queue.length), 5));
      s.job = { load, at: s.now, takes: s.queue.length > 6 ? 0.66 : 0.8, x: clamp(load[0].spot[0], -1.35, 1.35), z: clamp(load[0].spot[2], -1.35, 1.35) };
    }
    if (!s.job) return;
    const { load, at, takes, x, z } = s.job;
    const k = (s.now - at) / takes;
    const over = inout(seg(k, 0, 0.3)) - inout(seg(k, 0.6, 0.92));
    const down = inout(seg(k, 0.26, 0.44)) - inout(seg(k, 0.46, 0.64));
    s.clawAt = [mix(CHUTE - PICKER, x, over), mix(0, z, over), mix(5.1, s.top + 0.35, down)];
    s.open = 1 - seg(k, 0.4, 0.47) + seg(k, 0.92, 1);
    if (k > 0.45 && !load[0].taken) for (const cube of load) (cube.taken = true), (s.dirty = true);
    if (k < 0.93 || s.job.empty) {
      if (k >= 1) s.job = undefined;
      return;
    }
    s.job.empty = true;
    load.forEach((cube, index) => release(cube, PICKER + s.clawAt[0] + grip(index, load.length)[0], s.clawAt[2] - 0.2, s.clawAt[1] + grip(index, load.length)[1]));
  }

  function runBelt(dt) {
    // Packed rows in front of the writer, as many across as it takes.
    const cell = Math.min(0.62, Math.sqrt((4.1 * 2.1) / Math.max(1, s.belt.length)));
    const across = Math.max(1, Math.floor(2.15 / cell));
    s.step = cell;
    let moving = false;
    s.belt.forEach((cube, index) => {
      const x = INLET - 0.35 - Math.floor(index / across) * cell;
      const z = ((index % across) - (across - 1) / 2) * cell;
      const rest = BELT + cell * 0.45;
      if (cube.y > rest) (cube.vy -= 30 * dt), (cube.y = Math.max(rest, cube.y + cube.vy * dt));
      else cube.y = rest;
      const step = Math.max(0, x - cube.x);
      if (step > 0.01) moving = true;
      cube.x = x < cube.x ? mix(cube.x, x, 0.2) : Math.min(x, cube.x + 4.4 * dt);
      cube.z = mix(cube.z, z, 1 - Math.exp(-dt * 9));
      cube.spinning = mix(cube.spinning, 0, 1 - Math.exp(-dt * 7));
      cube.wide = mix(cube.wide ?? 0.5, cell * 0.88, 1 - Math.exp(-dt * 6));
      cube.ready = cube.y === rest;
    });
    if (moving) s.moved += 4.4 * dt;
  }

  function runWriter() {
    while (s.toLabel.length && s.now >= s.nextLabel) {
      const at = s.toLabel.findIndex((cube) => cube.ready && s.belt.includes(cube));
      if (at < 0) break;
      const [cube] = s.toLabel.splice(at, 1);
      s.belt.splice(s.belt.indexOf(cube), 1);
      const [x, y] = s.shelf.spots[s.boxes.length];
      s.boxes.push(Object.assign(cube, { hopped: s.now, from: [cube.x, cube.y, cube.z], ready: false, home: [x, y + 1.17] }));
      s.nextLabel = Math.max(s.nextLabel, s.now - 0.05) + clamp(2.6 / (s.toLabel.length + 1), 0.012, 0.32);
    }
  }

  /** Box position, from the writer's mouth to its place in the truck. `aboard` runs 0 to 1. */
  function travel(cube) {
    const since = s.now - cube.hopped;
    const ride = seg(since, 0.42, 0.42 + (DOCK - OUTLET) / 5);
    const k = seg(since, 0.82, 1.42);
    const [hx, hy] = cube.home;
    return { since, k, x: mix(mix(OUTLET - 0.6, DOCK, ride), truck.position.x + hx, inout(k)), y: mix(BELT + 0.5, hy, k) + Math.sin(k * Math.PI) * 1.9, z: mix(0, 0.45, k) + Math.sin(k * Math.PI) * 2.4, size: mix(1, s.shelf.cell * 0.93, k) * pop(seg(since, 0.4, 0.75)) };
  }

  function runMail() {
    if (s.mail.length && aboard() === s.tools.length && s.now >= (s.nextMail ?? 0) && s.flying.length < letters.length) {
      s.flying.push({ ...s.mail.shift(), at: s.now, letter: letters.find((letter) => !s.flying.some((other) => other.letter === letter)) });
      s.sent = (s.sent ?? 0) + 1;
      s.nextMail = s.now + clamp(2.4 / (s.mail.length + 1), 0.09, 0.2);
    }
    s.flying = s.flying.filter((mail) => {
      if (s.now - mail.at < 0.8) return true;
      s.bumps.set(mail.cube, s.now);
      if (!mail.ok) mail.cube.wrong = true;
      s.delivered = (s.delivered ?? 0) + 1;
      return false;
    });
  }
  const aboard = () => s.boxes.filter((cube) => s.now - cube.hopped >= 1.42).length;

  function phase() {
    if (s.phase === "failed" || s.phase === "idle") return s.phase;
    if (!s.cubes.length || s.now < s.sprayed) return "reading";
    s.landed = s.now >= s.sprayed + s.spray + FLIGHT ? s.cubes.length : s.cubes.filter((cube) => s.now >= cube.born + FLIGHT).length;
    if (s.now < s.sprayed + s.spray + FLIGHT + 0.5) return "counting";
    if (!s.chosen || s.queue.length || s.job || s.leaping.length) return "picking";
    if (s.cubes.length > s.tools.length) {
      s.cleared ??= s.now;
      if (s.now < s.cleared + 2.5) return "clearing";
    }
    if (aboard() < s.tools.length) return "writing";
    s.loaded ??= s.now;
    if (s.now < s.loaded + 0.3) return "writing";
    if (s.wantsMail && !(s.routed && !s.mail.length && !s.flying.length)) return "trying";
    if (!s.testing) return "packing";
    s.swept ??= s.now + 0.35;
    s.sweep = inout(seg(s.now, s.swept, s.swept + 2.2));
    if (s.sweep < 1 || !s.finished) return "testing";
    s.partied ??= s.now + 0.2;
    return "done";
  }

  function step(dt) {
    s.now += dt;
    s.phase = phase();
    if (s.phase === "failed") return;
    runClaw();
    runBelt(dt);
    if (s.phase === "writing") runWriter();
    runMail();
  }

  const hidden = (mesh, index) => mesh.set(index, 0, -50, 0, 0);
  function drawPile() {
    if (!pile) return;
    const spraying = s.now < s.sprayed + s.spray + FLIGHT + 0.1;
    const clearing = s.cleared !== undefined && s.now < s.cleared + 3.2;
    if (s.cleared !== undefined && !clearing && !s.emptied) s.emptied = s.dirty = true;
    if (!spraying && !clearing && !s.dirty) return;
    s.dirty = spraying || clearing;
    const emptied = s.cleared !== undefined && !clearing;
    for (const cube of s.cubes) {
      const [x, y, z, rx, ry, rz] = cube.spot;
      const k = seg(s.now, cube.born, cube.born + FLIGHT);
      if (cube.taken || cube.picked || k === 0 || emptied) hidden(pile, cube.index);
      else if (k < 1) pile.set(cube.index, mix(READER + 2.55, PICKER + x, k), mix(3.3, y, k) + Math.sin(k * Math.PI) * cube.high, mix(0, z, k), s.size * Math.min(1, k * 6), rx + (1 - k) * 7, ry + (1 - k) * 5, rz);
      else if (!clearing) pile.set(cube.index, PICKER + x, y, z, s.size, rx, ry, rz);
      else {
        // Out through the front, one bounce, and over the edge of the island.
        const t = s.now - s.cleared - 0.25 - (1.8 - z) * 0.2 - (y - PILE) * 0.13 - ((cube.index * 13) % 10) * 0.012;
        if (t <= 0) {
          pile.set(cube.index, PICKER + x, y, z, s.size, rx, ry, rz);
          continue;
        }
        const speed = 5.5 + ((cube.index * 29) % 11) * 0.28;
        const ground = s.size / 2;
        const land = (1.2 + Math.sqrt(1.44 + 2 * 22 * (y - ground))) / 22;
        const hop = t - land;
        const falling = z + speed * t > 6.9;
        const height = t < land ? y + 1.2 * t - 11 * t * t : ground + Math.abs(Math.sin(hop * 7)) * 0.5 * Math.exp(-hop * 4);
        const edge = (6.9 - z) / speed;
        pile.set(cube.index, PICKER + x * (1 + t * 0.35), falling ? (t > land ? ground : height) - 14 * (t - Math.max(edge, land)) ** 2 : Math.max(height, ground), z + speed * t, s.size * (1 - seg(t, edge + 0.7, edge + 1.15)), rx + t * 6, ry + t * 2, rz);
      }
    }
  }
  function drawLoose() {
    if (!loose) return;
    for (let slot = 0; slot < s.tools.length; slot++) {
      const cube = s.cubes[s.tools[slot].endpoint];
      if (cube.leapt !== undefined && !cube.picked) {
        const k = seg(s.now, cube.leapt, cube.leapt + 0.7);
        loose.set(slot, mix(PICKER + cube.spot[0], CHUTE, k), mix(cube.spot[1], BELT + 0.6, k) + Math.sin(k * Math.PI) * 3.2, mix(cube.spot[2], 0, k), 0.4, k * 8, k * 5);
      } else if (cube.hopped !== undefined) {
        const k = seg(s.now, cube.hopped, cube.hopped + 0.36);
        if (k >= 1) hidden(loose, slot);
        else loose.set(slot, mix(cube.from[0], WRITER - 1.5, k), mix(cube.from[1], BELT + 0.7, k) + Math.sin(k * Math.PI) * 1.1, mix(cube.from[2], 0, k), cube.wide * (1 - seg(k, 0.8, 1)), k * 4);
      } else if (cube.picked) loose.set(slot, cube.x, cube.y, cube.z, cube.wide ?? 0.5, cube.spinning * 5, cube.spinning * 3);
      else hidden(loose, slot);
    }
  }
  /** Before the list is final there's no `loose` yet, so cubes in the claw or on the belt are drawn one by one. */
  const early = swarm(set, rounded(1, 1, 1, 0.16, 2), instanced(), 60);
  function drawEarly() {
    let used = 0;
    const show = (cube, ...place) => used < 60 && (early.set(used, ...place), early.tint(used++, cube.colour));
    if (s.job && !s.job.empty && s.job.load[0].taken) s.job.load.forEach((cube, index) => show(cube, PICKER + s.clawAt[0] + grip(index, s.job.load.length)[0], s.clawAt[2] - 0.15, s.clawAt[1] + grip(index, s.job.load.length)[1], 0.52, 0.2, index));
    if (!loose) for (const cube of s.belt) show(cube, cube.x, cube.y, cube.z, cube.wide ?? 0.5, cube.spinning * 5, cube.spinning * 3);
    if (!loose) for (const cube of s.leaping) {
      const k = seg(s.now, cube.leapt, cube.leapt + 0.7);
      show(cube, mix(PICKER + cube.spot[0], CHUTE, k), mix(cube.spot[1], BELT + 0.6, k) + Math.sin(k * Math.PI) * 3.2, mix(cube.spot[2], 0, k), 0.4, k * 8, k * 5);
    }
    early.mesh.count = used;
  }
  function drawCargo() {
    if (!cargo) return;
    const reach = BED - 3.6 + s.sweep * 7.4;
    for (let index = 0; index < s.tools.length; index++) {
      const cube = s.boxes[index];
      if (!cube) {
        cargo.set(index, 0, -50, 0, 0);
        continue;
      }
      const at = travel(cube);
      const hit = seg(s.now, s.bumps.get(cube) ?? -9, (s.bumps.get(cube) ?? -9) + 0.42);
      if (s.sweep > 0 && reach > truck.position.x + cube.home[0]) cube.ticked ??= s.now;
      const ticked = cube.ticked === undefined ? 0 : seg(s.now, cube.ticked, cube.ticked + 0.45);
      const cheer = s.partied ? bump(seg(s.now, s.partied + index * 0.012, s.partied + index * 0.012 + 0.45)) * 0.16 : 0;
      const lift = bump(hit) * 0.55 + (s.hovered === index ? 0.35 : 0);
      cube.lift = mix(cube.lift ?? 0, lift, 0.35);
      cargo.set(index, at.x, at.y + cheer, at.z + cube.lift, at.size * (1 + cube.lift * 0.16), cube.wrong && !ticked ? AMBER : cube.colour, ticked, at.k < 1 ? Math.sin(at.k * Math.PI) * -0.5 : 0);
    }
  }

  const NOSE = { counting: [0.9, 0.7], reading: [-0.1, 0.9], idle: [0.2, 0.9] };
  function draw(t) {
    const failed = s.phase === "failed";
    const mood = failed ? -1 : 1;
    const at = (phase) => s.phase === phase;
    clouds.forEach((node, index) => (node.position.x += Math.sin(t * 0.1 + index) * 0.0025));

    // Reader: the page hovers until there's something to read, then goes in.
    const eaten = inout(seg(s.now, s.chewed, s.chewed + 0.9));
    const wait = s.phase === "idle";
    page.visible = wait || eaten < 0.99;
    page.position.set(0, wait ? 6.5 + Math.sin(t * 2.2) * 0.1 : 6.5 - eaten * 4.2, 0);
    page.rotation.set(0, wait ? Math.sin(t * 1.3) * 0.08 : 0, wait ? Math.sin(t * 1.7) * 0.03 + (s.eager ?? 0) * Math.sin(t * 16) * 0.03 : 0);
    const spraying = s.sprayed !== undefined && s.now > s.sprayed && s.now < s.sprayed + s.spray;
    const chewing = (at("reading") && !wait) || spraying;
    const thump = chewing ? Math.abs(Math.sin(s.now * (spraying ? 17 : 8.5))) * 0.045 : 0;
    reader.scale.set(1 + thump * 0.5, 1 - thump, 1 + thump * 0.5);
    nozzle.scale.setScalar(1 + (spraying ? Math.abs(Math.sin(s.now * 17)) * 0.12 : 0));
    readerFace.look(t, NOSE[s.phase], mood);
    for (let index = 0; index < 9; index++) {
      const k = (t * 0.4 + index / 9) % 1;
      smoke.set(index, READER - 1.15 + k * 1.7 + Math.sin(index * 3) * 0.2, 5.1 + k * 3.2, -1.1, chewing || failed ? Math.sin(k * Math.PI) * (1.1 + (index % 3) * 0.4) : 0);
      smoke.tint(index, failed ? 0x59607a : WHITE);
    }

    // Picker
    const idle = !s.job;
    const [cx, cz, cy] = idle ? [mix(s.clawAt[0], CHUTE - PICKER - 1.2 + Math.sin(t * 1.1) * 1.1, at("picking") ? 0.6 : 0), s.clawAt[1] + (at("picking") ? Math.sin(t * 0.8) * 0.8 : 0), s.clawAt[2]] : s.clawAt;
    claw.position.x = mix(claw.position.x, cx, idle ? 0.08 : 1);
    claw.position.z = mix(claw.position.z, cz, idle ? 0.08 : 1);
    claw.position.y = cy;
    claw.rotation.z = idle ? Math.sin(t * 2.4) * 0.05 : (claw.userData.x - claw.position.x) * 0.5;
    claw.userData.x = claw.position.x;
    fingers.forEach((joint) => (joint.rotation.z = mix(-0.15, 0.55, s.open)));
    bridge.position.x = trolley.position.x = rope.position.x = claw.position.x;
    trolley.position.z = rope.position.z = claw.position.z;
    rope.scale.y = Math.max(0.1, 6.2 - cy - 0.75);
    rope.position.y = cy + 0.75 + rope.scale.y / 2;
    const opened = s.cleared === undefined ? 0 : inout(seg(s.now, s.cleared, s.cleared + 0.35)) - inout(seg(s.now, s.cleared + 2.4, s.cleared + 2.9));
    door.position.y = 3.15 - opened * 3;
    pickerFace.look(t, at("counting") ? [-0.9, 0.8] : at("picking") ? [claw.position.x * 0.5, 0.9] : at("clearing") ? [0, -0.9] : undefined, mood);

    // Belts, writer
    belts[0](s.moved);
    belts[1](s.now * (s.boxes.some((cube) => s.now - cube.hopped < 1) ? 5 : 0.001));
    const writing = !failed && (s.now - s.wroteAt < 0.9 || s.toLabel.length > 0 || s.boxes.some((cube) => s.now - cube.hopped < 0.6));
    s.effort = mix(s.effort ?? 0, writing ? 1 : 0, 0.12);
    pencil.position.set(-0.1 + Math.sin(t * 7) * 0.6 * s.effort, 4.34 + (1 - s.effort) * 0.02, Math.sin(t * 2.3) * 0.5 * s.effort);
    pencil.rotation.set(0.1 + Math.sin(t * 9) * 0.12 * s.effort, 0, -0.32 + Math.sin(t * 14) * 0.1 * s.effort);
    scribbles.forEach((line, index) => (line.scale.x = Math.max(0.01, writing ? seg((t * 1.6) % 5.5, index, index + 1) : 1)));
    const press = Math.max(0, ...s.boxes.slice(-14).map((cube) => bump(seg(s.now - cube.hopped, 0.26, 0.6))));
    writer.scale.set(1 + press * 0.03, 1 - press * 0.07, 1 + press * 0.03);
    writerFace.look(t, writing ? [Math.sin(t * 3.5) * 0.35, 0.8] : undefined, mood);

    // Truck, tester, post
    const joy = s.partied ? s.now - s.partied : -1;
    truck.position.y = joy > 0 ? bump(seg(joy, 0, 0.35)) * 0.4 + bump(seg(joy, 0.4, 0.68)) * 0.18 : 0;
    truckFace.look(t, at("trying") ? [-0.7, 0.8] : at("testing") ? [-0.8, 0] : undefined, mood);
    const patrol = at("testing") && s.sweep > 0 ? BED - 4 + s.sweep * 7.6 : s.sweep >= 1 ? BED + 3.6 : BED - 5 + Math.sin(t * 0.7) * 0.25;
    const roll = patrol - tester.position.x;
    tester.position.x += roll * 0.16;
    tester.position.y = Math.abs(Math.sin(t * 13)) * Math.min(0.09, Math.abs(roll) * 0.2) + (joy > 0 && joy < 2 ? Math.abs(Math.sin(joy * 7)) * 0.7 * (1 - joy / 2) : 0);
    tester.rotation.z = clamp(-roll * 0.05, -0.14, 0.14);
    testerFace.look(t, at("testing") ? [0.2, 0.9] : undefined, mood);
    beam.position.x = tester.position.x + 0.3;
    beamPaint.opacity = mix(beamPaint.opacity, at("testing") && s.sweep > 0 && s.sweep < 1 ? 0.55 : 0, 0.2);
    lampPaint.emissiveIntensity = 0.15 + beamPaint.opacity * 1.6;
    wheels.forEach((wheel) => (wheel.rotation.y = 0));
    letters.forEach((letter) => (letter.visible = false));
    for (const { letter, cube, at: sent } of s.flying) {
      const k = seg(s.now, sent, sent + 0.8);
      const [x, y] = [truck.position.x + cube.home[0], cube.home[1]];
      letter.visible = true;
      letter.position.set(mix(x - 10, x, out(k) * 0.4 + k * 0.6), mix(y + 5, y, k * k) + Math.sin(k * Math.PI) * 1.2, mix(6, 1.1, k));
      letter.rotation.set(0, (1 - k) * 2.6, (1 - k) * 0.7 - 0.05);
      letter.scale.setScalar(mix(1.25, Math.min(0.9, s.shelf.cell), k) * (1 - seg(k, 0.93, 1)));
    }
    confetti.mesh.count = joy > 0 && joy < 4 ? flakes.length : 0;
    if (confetti.mesh.count) flakes.forEach((flake, index) => {
      const time = Math.max(0, joy - flake.wait);
      const drag = (1 - Math.exp(-time * 1.4)) / 1.4;
      confetti.set(index, flake.x + flake.vx * drag, 5 + flake.vy * drag - 2.6 * time * time, flake.vz * drag, time ? 1.15 - seg(joy, 3, 4) * 1.15 : 0, time * flake.spin, time * flake.spin * 0.7, time * 2);
    });

    drawPile();
    drawLoose();
    drawEarly();
    drawCargo();
  }

  /** Is there anything left to show, given what has happened so far? */
  const busy = () => !["idle", "failed"].includes(s.phase) && (s.phase !== "done" || s.now < s.partied + 4.5);
  reset();
  return {
    group: set,
    on,
    reset,
    step,
    draw,
    busy,
    /** Jump to where everything ends up. */
    settle() {
      for (let turn = 0; turn < 4000; turn++) {
        const before = [s.phase, s.picked, s.boxes.length, s.delivered, s.queue.length].join();
        for (let tick = 0; tick < 70; tick++) step(0.05);
        if (before === [s.phase, s.picked, s.boxes.length, s.delivered, s.queue.length].join()) break;
      }
      s.dirty = true;
    },
    view(width, height) {
      const { x, y, zoom } = VIEWS[s.phase === "failed" ? s.failedFrom : s.phase];
      const wide = width > 820;
      if (wide && s.phase === "idle") return { x, y, zoom: zoom * 1.06, sx: width < 1250 ? 0.27 : 0.17, sy: 0.07 };
      if (wide) return { x, y, zoom: zoom * (width / height < 1.5 && s.phase === "done" ? 1.5 / (width / height) : 1), sx: s.phase === "done" ? 0.1 : 0.13, sy: s.phase === "done" ? 0.1 : 0.07 };
      if (s.phase === "done") return { x: 11, y, zoom: Math.max(25, (20.5 * height) / width), sx: 0, sy: 0.15 };
      if (s.phase === "idle") return { x: x - 0.6, y, zoom: Math.max(19, (12 * height) / width), sx: 0, sy: 0.3 };
      return { x, y, zoom: Math.max(zoom * 1.25, Math.min(zoom * 1.7, (10.5 * height) / width)), sx: 0, sy: 0.1 };
    },
    get state() {
      return s;
    },
    eager: (on) => (s.eager = on ? 1 : 0),
    /** Scene positions for the labels the page pins on top. */
    spots: {
      claw: () => [PICKER + claw.position.x, 6.9, claw.position.z],
      writer: () => [WRITER + 2, 7.4, 0],
      truck: () => [BED - 1.4, 5.4, 0.8],
      tester: () => [tester.position.x, 2.6, 3.7],
      heap: () => [PICKER, 0.2, 5],
      box: (slot) => [truck.position.x + s.boxes[slot].home[0], s.boxes[slot].home[1] + s.shelf.cell * 0.5, 1],
    },
    toolAt: (event) => (cargo && s.phase === "done" ? world.hit(event, cargo.mesh) : undefined),
  };
}
