import { bump, BLUE, cloud, group, house, hut, island, road, seg, tree, trip, van } from "./parts.js";

/** One straight road from you to the API, for trying a single tool. */
export function createLane() {
  const set = group();
  island(set, 17, 5.6, 0, 0);
  cloud(set, -7, -4.6, -5, 1);
  cloud(set, 6, -5, 4, 0.9);
  road(set, 12, 1.8, 0, 0);
  const corner = group(set, -6, 0, -0.2);
  corner.scale.setScalar(0.8);
  const home = house(corner, 0, 0);
  const door = hut(set, 6, 0, BLUE, 4);
  for (const at of [[-3, -1.9, 0.8], [2.2, -2, 0.95], [0, 2, 0.6]]) tree(set, ...at);
  const vehicle = van(set, BLUE);
  vehicle.node.visible = false;
  let current, now = 0, arrived = -9, returned = -9, resolve;
  return {
    group: set,
    angle: -0.3,
    paint: (value) => door.repaint(value),
    send(value) {
      resolve?.();
      current = trip(vehicle, [[-3.6, 0], [3.9, 0]], value);
    },
    /** Resolves once the van is back with it. */
    answer(ok) {
      current?.answer(ok);
      return new Promise((next) => (resolve = next));
    },
    step(dt) {
      now += dt;
      if (!current) return;
      const waited = current.waiting;
      current.step(dt);
      if (!waited && current.waiting) arrived = now;
      if (!current.home) return;
      returned = now;
      current.end();
      current = undefined;
      resolve?.();
    },
    settle() {
      for (let tick = 0; tick < 80; tick++) this.step(0.05);
    },
    draw(t) {
      door.draw(t, current?.waiting ? 1 : 0, bump(seg(now, arrived, arrived + 0.4)));
      home.draw(t, { gulp: bump(seg(now, returned, returned + 0.45)), gaze: current ? [0.75, 0] : undefined });
      current?.draw(t);
    },
    busy: () => Boolean(current) || now - returned < 1,
    view: (width, height) => ({ x: 0, y: 1.35, zoom: Math.max(6.6, (17.4 * height) / width) }),
  };
}
