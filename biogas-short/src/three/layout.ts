/** World layout in metres (Y up). Camera mostly looks from +Z toward -Z; the soil cutaway face is the plane z = FRONT. */
export const FRONT = 6;
export const L3 = {
  shed: { x: -11, z: -1 },
  heap: { x: -7.6, z: 2.6 },
  tank: { x: -4.4, z: 5.0, r: 0.72, h: 0.85 },
  dig: { x: 0, wellBottom: -2.45, springY: -1.6, r: 1.25, wall: 0.22, slurryY: -1.45 } /* bottom 2.45 m = 8 ft below ground */,
  outlet: { x: 3.7, z: 5.0, w: 1.5, d: 1.1, h: 0.6 },
  house: { x: 8.6, z: -1.2, w: 5.4, d: 4.2, h: 3.0 },
  window: { x: 9.3, y: 1.55, w: 1.25, h: 1.05 },
  stove: { x: 9.6, y: 0.98, z: -2.4 },
  field: { x: 14.5, z: 0.5, w: 6, d: 7 },
} as const;

/** Positions of the five numbered stops (pins + route path). */
export const STOPS: [number, number, number][] = [
  [L3.shed.x + 1.5, 0, L3.shed.z + 3.2],
  [L3.tank.x, 0, L3.tank.z - 1.2],
  [L3.dig.x, 0, 3.4],
  [L3.house.x - 1.2, 0, L3.house.z + 3.4],
  [L3.field.x, 0, L3.field.z + 3],
];
