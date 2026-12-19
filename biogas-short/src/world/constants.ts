/** World-space layout (SVG units). The virtual camera frames regions of this single diorama. */
export const WORLD = {
  minX: -1600,
  minY: -3200,
  width: 6400,
  height: 8800,
  ground: 1700,
  soilTop: 1728,
} as const;

export const LAYOUT = {
  shed: { x0: 30, x1: 660 },
  cows: [
    { x: 190, color: "white" as const },
    { x: 470, color: "brown" as const },
  ],
  farmer: { x: 790 },
  pile: { x: 935 },
  inlet: { x: 1085, top: 1590 },
  digester: { cx: 1600, top: 1965, left: 1240, right: 1960, bottom: 2745, slurryLevel: 2330 },
  house: { x0: 1300, x1: 1960, kitchenX0: 1460 },
  stove: { x: 1730, y: 1560 },
  cook: { x: 1585 },
  outlet: { x0: 2060, x1: 2300, top: 1700, bottom: 1905 },
  field: { x0: 2400, x1: 3000 },
} as const;

export const COLORS = {
  ink: "#1d1a17",
  grass: "#7cc444",
  grassDark: "#4f9a2a",
  yard: "#8fd052",
  soil: "#b4622c",
  soil2: "#a1552a",
  soil3: "#8c4824",
  soil4: "#773d1f",
  brick: "#c4472f",
  brickDark: "#8e2f1f",
  mortar: "#f3e3c8",
  slurry: "#6d5b2c",
  slurryDark: "#54461f",
  gasPipe: "#f2c230",
  pipe: "#9aa3a8",
  pipeDark: "#6c757a",
  gold: "#ffd23f",
} as const;

/** Deterministic pseudo-random for textures (no Math.random in renders). */
export const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
