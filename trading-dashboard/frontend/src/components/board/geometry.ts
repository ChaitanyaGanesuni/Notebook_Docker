import type { Board, Signal } from "@/lib/types";
import type { LayoutId } from "@/lib/store/prefs";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface CardSlot extends Rect {
  sig: Signal;
  /** 1 = narrowest (ranks 13-20) … 4 = widest (ranks 1-3). */
  col: 1 | 2 | 3 | 4;
}
export interface HeroSlot extends Rect {
  sig: Signal;
  primary: boolean;
}

export type BoardMode = "desktop" | "tablet" | "mobile";

export interface Geo {
  mode: BoardMode;
  w: number;
  h: number;
  /** Type and stroke scale relative to the 1512px reference. */
  k: number;
  hasFlow: boolean;
  strip: { x0: number; x1: number; y: number; labelY: number };
  countX: number;
  gaugeX: number;
  axisX: number;
  sector: { x: number; w: number };
  chart: { x0: number; x1: number };
  spine: { x0: number; x1: number };
  top: number;
  bottom: number;
  zeroY: number;
  timeY: number;
  splitY: number;
  cards: CardSlot[];
  heroes: HeroSlot[];
  colRight: number;
  rowY: (s: Signal) => number;
  pickBottom: number;
  pickTop: number;
}

/**
 * Proportions measured from the rectified reference (1512 x 832 viewport, 68px rail).
 * All x values are in a 1444-unit wide content area, all y values in 792 units below the header.
 */
const REF = {
  W: 1444,
  H: 792,
  gauge: 47,
  axis: 82,
  sectorX: 93,
  sectorW: 96,
  chart0: 93,
  spine0: 498,
  spine1: 577,
  cols: [
    [660, 71],
    [735, 80],
    [820, 91],
    [916, 125],
  ] as [number, number][],
  hero: 1058,
  right: 8,
  cardTop: 8,
  spineTop: 72,
  bottom: 26,
};

/** Column split of the 20 picks, widest column first. */
const SPLIT = [3, 4, 5, 8];
export const HERO_COUNT = 3;

const weight = (s: Signal) => 1 + 0.34 * Math.min(3, Math.abs(s.pct));

function stack(list: Signal[], y0: number, y1: number, gap: number, weights: number[]): { sig: Signal; y: number; h: number }[] {
  const room = y1 - y0 - gap * (list.length - 1);
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  let y = y0;
  return list.map((sig, i) => {
    const h = (room * weights[i]) / sum;
    const out = { sig, y, h };
    y += h + gap;
    return out;
  });
}

const heroWeights = (n: number) => Array.from({ length: n }, (_, i) => (i === 0 ? 1.44 : 1));

export function computeGeo(board: Board, w: number, h: number, mode: BoardMode, layout: LayoutId): Geo {
  const kx = w / REF.W;
  const k = mode === "desktop" ? Math.max(0.74, Math.min(1.75, Math.min(kx, h / REF.H))) : mode === "tablet" ? Math.max(0.86, Math.min(1.1, w / 900)) : 0.95;
  const bulls = board.bulls.length;
  const n = Math.max(1, board.signals.length);

  // Horizontal bands. The three layouts only move these boundaries.
  let sx = kx;
  let hero = REF.hero * kx;
  let cols = REF.cols.map(([x, cw]) => [x * kx, cw * kx] as [number, number]);
  let chart0 = REF.chart0 * kx;
  let spine0 = REF.spine0 * kx;
  let spine1 = REF.spine1 * kx;
  const right = w - REF.right;
  const hasFlow = !(layout === "cards" && mode !== "mobile");

  if (mode === "desktop" && layout === "cards") {
    const x0 = 14;
    const span = hero - 17 * kx - x0;
    const from = REF.cols[0][0];
    const total = REF.cols[3][0] + REF.cols[3][1] - from;
    cols = REF.cols.map(([x, cw]) => [x0 + ((x - from) / total) * span, (cw / total) * span]);
  } else if (mode === "desktop" && layout === "flow") {
    spine1 = (REF.hero - 190) * kx;
    spine0 = spine1 - (REF.spine1 - REF.spine0) * kx;
    cols = [[0, 0], [0, 0], [0, 0], [(REF.hero - 142) * kx, 125 * kx]];
  } else if (mode === "tablet") {
    // Heroes drop below the board, so the flow chart and cards share the full width.
    sx = w / (REF.cols[3][0] + REF.cols[3][1] + 14);
    cols = REF.cols.map(([x, cw]) => [x * sx, cw * sx]);
    chart0 = REF.chart0 * sx;
    spine0 = REF.spine0 * sx;
    spine1 = REF.spine1 * sx;
    if (layout === "cards") {
      const from = REF.cols[0][0];
      const total = REF.cols[3][0] + REF.cols[3][1] - from;
      cols = REF.cols.map(([x, cw]) => [8 + ((x - from) / total) * (w - 16), (cw / total) * (w - 16)]);
    }
    hero = w;
  } else if (mode === "mobile") {
    sx = 0.5;
    chart0 = 74;
    spine1 = w - 14;
    spine0 = spine1 - Math.max(44, w * 0.13);
    cols = [];
    hero = w;
  }

  const cardTop = REF.cardTop;
  const top = mode === "mobile" ? 66 : REF.spineTop * Math.max(0.86, Math.min(1.25, k));
  const bottom = h - REF.bottom;
  const share = Math.max(0.24, Math.min(0.76, bulls / n));
  const zeroY = top + (bottom - top) * share;
  const splitY = cardTop + (bottom - cardTop) * (bulls === 0 ? 0.02 : bulls === n ? 0.98 : 0.5);

  const cards: CardSlot[] = [];
  const heroes: HeroSlot[] = [];
  let colRight = spine1;
  if (cols.length) {
    const halves: [Signal[], number, number][] = [
      [board.bulls.filter((s) => s.pick), cardTop, splitY - 8],
      [board.bears.filter((s) => s.pick), splitY + 8, bottom],
    ];
    const used = layout === "flow" && mode === "desktop" ? 1 : 4;
    for (const [picks, y0, y1] of halves) {
      if (!picks.length) continue;
      let at = 0;
      // Small markets fill the wide columns first and leave the narrow ones out.
      for (let c = 0; c < used; c++) {
        // A lone leftover joins this column instead of filling the next one by itself.
        const take = SPLIT[c] + (used > 1 && picks.length - at - SPLIT[c] === 1 ? 1 : 0);
        const list = picks.slice(at, at + take);
        at += take;
        if (!list.length) break;
        const [x, cw] = cols[3 - c];
        const wts = c === 0 ? heroWeights(list.length) : list.map(weight);
        for (const s of stack(list, y0, y1, c === 0 ? 5 : 4, wts)) cards.push({ ...s, x, w: cw, col: (4 - c) as CardSlot["col"] });
      }
      if (mode === "desktop") {
        const list = picks.slice(0, HERO_COUNT);
        stack(list, y0, y1, 5, heroWeights(list.length)).forEach((s, i) => heroes.push({ ...s, x: hero, w: right - hero, primary: i === 0 }));
      }
    }
    colRight = cols[3][0] + cols[3][1];
  }

  const bearsN = Math.max(1, n - bulls);
  const bullsN = Math.max(1, bulls);
  const picksUp = board.bulls.filter((s) => s.pick).length;
  const picksDn = board.bears.filter((s) => s.pick).length;
  const gaugeX = mode === "mobile" ? 6 : mode === "tablet" ? 12 : REF.gauge * sx;
  return {
    mode, w, h, k, hasFlow,
    strip: { x0: gaugeX, x1: spine0 + (spine1 - spine0) * (mode === "mobile" ? -0.35 : 0.3), y: mode === "mobile" ? 40 : 34 * Math.max(0.9, k), labelY: mode === "mobile" ? 12 : 10 * k },
    countX: spine1,
    gaugeX,
    axisX: mode === "mobile" ? 40 : REF.axis * sx,
    sector: { x: mode === "mobile" ? 0 : REF.sectorX * sx, w: REF.sectorW * sx },
    chart: { x0: chart0, x1: spine0 },
    spine: { x0: spine0, x1: spine1 },
    top, bottom, zeroY, timeY: h - 12, splitY, cards, heroes, colRight,
    rowY: (s) => (s.dir > 0 ? top + ((s.rank - 0.5) / bullsN) * (zeroY - top) : bottom - ((s.rank - 0.5) / bearsN) * (bottom - zeroY)),
    pickBottom: top + (picksUp / bullsN) * (zeroY - top),
    pickTop: bottom - (picksDn / bearsN) * (bottom - zeroY),
  };
}

export const AXIS_TICKS = [5, 3, 2, 1, 0.5, 0.2, -0.2, -0.5, -0.75, -1, -1.25, -1.5, -2, -3];
export const FINE_TICKS = [0.5, 0.3, 0.2, 0.1, 0.05, -0.05, -0.1, -0.2, -0.3, -0.5];

/**
 * Percent change to y. The scale follows the market's own distribution, so instruments spread
 * evenly over the height, which is why the axis labels are not evenly spaced.
 */
export function makePctScale(board: Board, g: Pick<Geo, "top" | "bottom" | "zeroY">): (p: number) => number {
  const side = (vals: number[]) => {
    vals.sort((a, b) => a - b);
    const max = Math.max(vals[vals.length - 1] ?? 1, 0.05);
    const K = 22;
    const xs = [0];
    const ys = [0];
    for (let i = 1; i <= K; i++) {
      const x = max * Math.pow(i / K, 2.1);
      let below = 0;
      while (below < vals.length && vals[below] <= x) below++;
      const ecdf = vals.length ? below / vals.length : i / K;
      const log = Math.asinh((x / max) * 9) / Math.asinh(9);
      xs.push(x);
      ys.push(Math.max(ys[i - 1] + 0.004, 0.72 * ecdf + 0.28 * log));
    }
    const top = ys[K];
    return (v: number) => {
      if (v >= max) return Math.min(1.02, 1 + (v / max - 1) * 0.02);
      let i = 1;
      while (xs[i] < v) i++;
      return (ys[i - 1] + ((ys[i] - ys[i - 1]) * (v - xs[i - 1])) / (xs[i] - xs[i - 1])) / top;
    };
  };
  const up = side(board.signals.filter((s) => s.pct > 0).map((s) => s.pct));
  const dn = side(board.signals.filter((s) => s.pct < 0).map((s) => -s.pct));
  return (p) => (p >= 0 ? g.zeroY - up(p) * (g.zeroY - g.top - 3) : g.zeroY + dn(-p) * (g.bottom - g.zeroY - 3));
}
