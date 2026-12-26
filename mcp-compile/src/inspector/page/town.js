import { bump, BLUE, cloud, colour, group, house, hut, island, PINK, RED, road, seg, SKY, tree, trip, van, YELLOW } from "./parts.js";

const LANES = [-6.4, -3.2, 0, 3.2, 6.4];
const [HOME, CROSS, DOOR] = [-6.2, -2, 3.6];

/** Claude's house, and a village that stands for the API. Every tool call is a van that drives over and comes back with something. */
export function createTown() {
  const set = group();
  island(set, 19.5, 17.4, -0.6, 0);
  const clouds = [[-11, -7, -9, 1.4], [6, -9, -13, 1.7], [11, -6, 3, 1.3], [-9, -8, 9, 1.3]].map((at) => cloud(set, ...at));
  road(set, 1.7, 14.6, CROSS, 0);
  road(set, 3, 1.7, -3.4, 0);
  for (const z of LANES) road(set, 6, 1.7, 0.9, z);
  const home = house(set, HOME, 0);
  const huts = [BLUE, YELLOW, RED, SKY, PINK].map((value, index) => hut(set, 4.9, LANES[index], value, index));
  for (const at of [[-8.6, -6.4, 1.2], [-5, -7, 0.9], [-8.4, 6.2, 1], [-5.2, 6.8, 1.15], [7.9, -7.6, 0.8], [7.8, 1.6, 0.85], [7.9, 7.7, 0.9]]) tree(set, ...at);
  const garage = [];

  let now, calls, lanes, thinking, happy, sad;
  function reset() {
    for (const call of calls?.values() ?? []) call.trip.end();
    now = 0;
    calls = new Map();
    lanes = LANES.map(() => ({ used: -1, gulp: -9 }));
    thinking = false;
    happy = sad = -9;
  }
  reset();

  /** Calls to the same tool go to the same door; a new tool gets the door that's been quiet longest. */
  function laneFor(name) {
    const mine = lanes.findIndex((lane) => lane.name === name);
    if (mine >= 0) return mine;
    // Middle first, so one or two calls look balanced.
    return [2, 1, 3, 0, 4].reduce((best, index) => (lanes[index].used < lanes[best].used ? index : best), 2);
  }

  return {
    group: set,
    angle: -0.4,
    reset,
    think: (on) => (thinking = on),
    /** Send a van. Returns the lane it took. */
    call(id, name, path) {
      const index = laneFor(name);
      Object.assign(lanes[index], { name, used: now + calls.size / 1000 });
      const value = colour(path);
      huts[index].repaint(value);
      const free = garage.find((item) => !item.node.visible) ?? garage[garage.push(van(set, value)) - 1];
      const z = LANES[index];
      const route = z ? [[HOME + 2.6, 0], [CROSS, 0], [CROSS, z], [DOOR - 0.9, z]] : [[HOME + 2.6, 0], [DOOR - 0.9, 0]];
      // Vans that left before this one and are still at the door keep their place.
      const queue = [...calls.values()].filter((call) => call.lane === index && !call.trip.home).length;
      route.at(-1)[0] -= Math.min(queue, 2) * 1.75;
      calls.set(id, { lane: index, trip: trip(free, route, value), seen: false });
      return index;
    },
    result: (id, ok) => calls.get(id)?.trip.answer(ok),
    done: (ok) => ((thinking = false), ok ? (happy = now) : (sad = now)),
    step(dt) {
      now += dt;
      for (const call of calls.values()) {
        const waited = call.trip.waiting;
        call.trip.step(dt);
        if (!waited && call.trip.waiting) lanes[call.lane].gulp = now;
        if (call.trip.home && !call.seen) (call.seen = true), (call.homeAt = now), call.trip.end();
      }
    },
    settle() {
      for (let tick = 0; tick < 120; tick++) this.step(0.05);
    },
    draw(t) {
      const all = [...calls.values()];
      clouds.forEach((node, index) => (node.position.x += Math.sin(t * 0.1 + index) * 0.0025));
      huts.forEach((item, index) => item.draw(t, all.some((call) => call.lane === index && call.trip.waiting) ? 1 : 0, bump(seg(now, lanes[index].gulp, lanes[index].gulp + 0.4)), 1));
      const gulp = Math.max(0, ...all.map((call) => bump(seg(now, call.homeAt ?? 99999, (call.homeAt ?? 99999) + 0.45))));
      const out = all.some((call) => !call.trip.home);
      home.draw(t, { thinking: thinking && !out ? 1 : 0, gulp, gaze: out ? [0.7, 0.1] : thinking ? [Math.sin(t * 3.2) * 0.5, 0.75] : undefined, mood: now - sad < 6 ? -1 : 1 });
      home.node.position.y = now - happy < 1.2 ? Math.abs(Math.sin((now - happy) * 7)) * 0.5 * (1 - (now - happy) / 1.2) : 0;
      for (const call of all) if (!call.seen) call.trip.draw(t);
    },
    busy: () => thinking || [...calls.values()].some((call) => !call.trip.home) || now - Math.max(happy, sad) < 2,
    view(width, height) {
      if (width > 820) return { x: 0, y: 0.6, zoom: Math.max(19.5, (29.5 * height) / width), sx: 0.2, sy: 0.02 };
      return { x: -0.6, y: 0.5, zoom: Math.max(26, (20.5 * height) / width), sx: 0, sy: -0.29 };
    },
    /** Where to hold a label for a lane. */
    spot: (lane) => [5.1, lane === 0 ? 4.1 : 3.3, LANES[lane]],
    get now() {
      return now;
    },
  };
}
