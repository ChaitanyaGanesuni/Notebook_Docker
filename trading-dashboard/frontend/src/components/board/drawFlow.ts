import type { Board, Signal } from "@/lib/types";
import { hhmm, MARKETS } from "@/lib/markets";
import { pct as fmtPct } from "@/lib/format";
import { AXIS_TICKS, FINE_TICKS, makePctScale, type Geo } from "./geometry";
import { COND, MONO, SANS, rgba, type Palette } from "./palette";

type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

export interface FlowModel {
  board: Board;
  geo: Geo;
  pal: Palette;
  y: (p: number) => number;
  x: (t: number) => number;
  /** Screen path of every instrument, ending on its row of the spine. */
  paths: Map<string, Pt[]>;
  tail: number;
}

export function makeModel(board: Board, geo: Geo, pal: Palette): FlowModel {
  const y = makePctScale(board, geo);
  const tail = Math.min(34 * geo.k, (geo.chart.x1 - geo.chart.x0) * 0.09);
  const span = Math.max(300, board.t1 - board.t0);
  const x = (t: number) => geo.chart.x0 + ((t - board.t0) / span) * (geo.chart.x1 - geo.chart.x0 - tail);
  const paths = new Map<string, Pt[]>();
  for (const s of board.signals) {
    const pts: Pt[] = [[geo.chart.x0, geo.zeroY]];
    // The left axis is % change, the spine is signal rank. Each path keeps its own ups and downs
    // but is eased from one to the other, so it arrives on its row instead of jumping to it.
    const row = geo.rowY(s);
    const shift = row - y(s.pct);
    const step = Math.max(1, s.candles.length / 15);
    for (let q = 0; q < s.candles.length - 1; q += step) {
      const from = Math.floor(q);
      const to = Math.max(from + 1, Math.min(s.candles.length, Math.floor(q + step)));
      let sum = 0;
      for (let i = from; i < to; i++) sum += s.candles[i].c;
      const u = (s.candles[from].t - board.t0) / span;
      const ease = u * u * (3 - 2 * u);
      const at = y((sum / (to - from) / s.prevClose - 1) * 100) + shift * ease;
      pts.push([x((s.candles[from].t + s.candles[to - 1].t) / 2), soft(at, geo.top + 1, geo.bottom - 1, 26 * geo.k)]);
    }
    pts.push([geo.chart.x1, row]);
    paths.set(s.id, pts);
  }
  return { board, geo, pal, y, x, paths, tail };
}

/** Compresses values near the edges instead of cutting them, so lines there stay apart. */
function soft(y: number, lo: number, hi: number, r: number): number {
  if (y < lo + r) return lo + r * Math.exp((y - lo - r) / r);
  if (y > hi - r) return hi - r * Math.exp((hi - r - y) / r);
  return y;
}

/** Smooth curve through points using horizontal-tangent segments, so it never overshoots. */
export function trace(ctx: Ctx, p: Pt[]) {
  ctx.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1];
    const [x1, y1] = p[i];
    const mx = (x0 + x1) / 2;
    ctx.bezierCurveTo(mx, y0, mx, y1, x1, y1);
  }
}

export function linkCurve(g: Geo, s: Signal): [Pt, Pt, Pt, Pt] | null {
  const card = g.cards.find((c) => c.sig.id === s.id);
  if (!card) return null;
  const x0 = g.spine.x1;
  const y0 = g.rowY(s);
  const x1 = card.x;
  const y1 = card.y + card.h / 2;
  const gutter = (g.cards[0] ? Math.min(...g.cards.map((c) => c.x)) : x1) - x0;
  const reach = Math.max(gutter * 0.55, (x1 - x0) * 0.42);
  return [[x0, y0], [x0 + reach, y0], [x1 - reach, y1], [x1, y1]];
}

export const bez = ([a, b, c, d]: [Pt, Pt, Pt, Pt], t: number): Pt => {
  const u = 1 - t;
  const f = (i: 0 | 1) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  return [f(0), f(1)];
};

/** White line from the zero level of the chart to the split between the two halves of the cards. */
export function zeroRoute(g: Geo): { flat: number; curve: [Pt, Pt, Pt, Pt] | null; end: Pt } {
  if (!g.cards.length) return { flat: g.spine.x1, curve: null, end: [g.spine.x1, g.zeroY] };
  const x0 = g.spine.x1;
  const x1 = Math.min(...g.cards.map((c) => c.x)) - 1;
  const m = (x1 - x0) * 0.5;
  return { flat: x0, curve: [[x0, g.zeroY], [x0 + m, g.zeroY], [x1 - m, g.splitY], [x1, g.splitY]], end: [g.colRight + 9 * g.k, g.splitY] };
}

export function drawChart(ctx: Ctx, m: FlowModel) {
  const { geo: g, pal, board } = m;
  const { x0, x1 } = g.chart;
  const listRight = g.sector.w ? g.sector.x + g.sector.w : x0;

  // Glowing blue level lines
  const maxAbs = Math.max(...board.signals.map((s) => Math.abs(s.pct)), 0.01);
  const ticks = maxAbs < 0.9 ? FINE_TICKS : AXIS_TICKS;
  ctx.save();
  for (const t of ticks) {
    const y = m.y(t);
    if (y < g.top || y > g.bottom - 4) continue;
    const a = Math.abs(t);
    const strong = t > 0 ? a === 0.5 || a === 1 : a === 0.5 || a === 1 || a === 1.5 || a === 2;
    const grad = ctx.createLinearGradient(listRight - 20, 0, listRight + 60, 0);
    grad.addColorStop(0, rgba(pal.blue, 0));
    grad.addColorStop(1, rgba(pal.blue, strong ? (t > 0 ? 0.8 : 0.95) : 0.3));
    ctx.strokeStyle = grad;
    ctx.lineWidth = strong ? (t > 0 ? 1.6 : 2.4) : 1;
    ctx.shadowColor = rgba(pal.blue, pal.dark ? 0.9 : 0);
    ctx.shadowBlur = t < 0 ? 7 : 4;
    line(ctx, listRight - 20, y, x1, y);
  }
  ctx.restore();

  // Opening fan: the area between zero and the typical advancing / declining path
  for (const dir of [1, -1] as const) {
    const side = board.signals.filter((s) => (dir > 0 ? s.pct > 0 : s.pct < 0));
    if (!side.length) continue;
    const bars = Math.min(14, side[0].candles.length);
    const env: Pt[] = [[x0, g.zeroY]];
    for (let i = 0; i < bars; i++) {
      const v = side.map((s) => ((s.candles[Math.min(i, s.candles.length - 1)].c / s.prevClose - 1) * 100) * dir).sort((a, b) => a - b);
      const q = Math.max(0, v[Math.floor(v.length * 0.62)]);
      env.push([m.x(side[0].candles[i].t) + (i ? 0 : 3), m.y(q * dir)]);
    }
    const end = env[env.length - 1][0];
    const grad = ctx.createLinearGradient(x0, 0, end, 0);
    const c = dir > 0 ? pal.green : pal.red;
    grad.addColorStop(0, rgba(c, dir > 0 ? 0.62 : 0.4));
    grad.addColorStop(0.45, rgba(c, dir > 0 ? 0.5 : 0.28));
    grad.addColorStop(1, rgba(c, 0));
    ctx.beginPath();
    trace(ctx, env);
    ctx.lineTo(end, g.zeroY);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // Dotted order-block levels, from the bar that formed them to the spine
  ctx.save();
  for (const s of board.signals) {
    const z = s.zone;
    if (!z) continue;
    const xs = Math.max(m.x(s.candles[Math.min(z.from, s.candles.length - 1)].t), listRight + 2);
    const ya = m.y((z.hi / s.prevClose - 1) * 100);
    const yb = m.y((z.lo / s.prevClose - 1) * 100);
    const h = Math.min(Math.max(1.5, yb - ya), 11 * g.k);
    const yt = (ya + yb) / 2 - h / 2;
    const c = s.dir > 0 ? pal.green : pal.red;
    const key = s.pick && s.rank <= 7;
    ctx.fillStyle = rgba(c, key ? 0.3 : s.pick ? 0.12 : 0.03);
    ctx.fillRect(xs, yt, x1 - xs, h);
    ctx.setLineDash(key ? [] : [1.3, 1.9]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(c, key ? 0.85 : s.pick ? 0.42 : 0.13);
    line(ctx, xs, yt, x1, yt);
    if (h > 3) line(ctx, xs, yt + h, x1, yt + h);
    if (key) {
      ctx.setLineDash([]);
      const q = 6 * g.k;
      ctx.fillStyle = rgba(pal.bg, 0.7);
      ctx.fillRect(xs - q / 2, yt + h / 2 - q / 2, q, q);
      ctx.strokeStyle = rgba(c, 0.95);
      ctx.strokeRect(xs - q / 2, yt + h / 2 - q / 2, q, q);
      ctx.beginPath();
      ctx.moveTo(xs, yt + h / 2 - q * 0.28);
      ctx.lineTo(xs, yt + h / 2 + q * 0.28);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Every instrument's path
  ctx.save();
  ctx.lineJoin = "round";
  const order = [...board.signals].sort((a, b) => Number(a.pick) - Number(b.pick));
  for (const s of order) {
    const p = m.paths.get(s.id)!;
    const agrees = Math.sign(s.pct) === s.dir;
    const up = s.dir > 0;
    const c = up ? (agrees ? (s.pick ? pal.path : pal.green) : pal.dark ? "168,186,128" : pal.greenLo) : agrees ? pal.red : pal.dark ? "214,112,92" : pal.redLo;
    const grad = ctx.createLinearGradient(x0, 0, x1, 0);
    const a = s.pick ? (s.rank <= 10 ? 0.78 : 0.5) : up ? 0.3 : 0.4;
    grad.addColorStop(0, rgba(c, 0));
    grad.addColorStop(0.3, rgba(c, a * (s.pick ? 0.8 : 0.32)));
    grad.addColorStop(1, rgba(c, a));
    ctx.strokeStyle = grad;
    ctx.lineWidth = (s.pick ? 1.3 : 0.8) * Math.max(0.85, Math.min(1.25, g.k));
    ctx.beginPath();
    trace(ctx, p);
    ctx.stroke();
  }
  ctx.restore();

  // Axis labels
  ctx.save();
  ctx.font = `500 ${7.2 * g.k}px ${MONO}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = rgba(pal.dim, 0.95);
  let lastY = -99;
  for (const t of [...ticks].sort((a, b) => b - a)) {
    const y = m.y(t);
    if (y < g.top || y > g.bottom || y - lastY < 8 * g.k) continue;
    if (Math.abs(y - g.zeroY) < 9 * g.k) continue;
    lastY = y;
    ctx.fillText(`${t > 0 ? "+" : ""}${t}`, g.axisX - 7 * g.k, y);
    ctx.fillRect(g.axisX - 5 * g.k, y - 0.5, 5 * g.k, 1);
  }
  ctx.restore();
}

function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** Gauge on the far left, time axis, and the white zero line. */
export function drawFrame(ctx: Ctx, m: FlowModel, now: number, counts: boolean) {
  const { geo: g, pal, board } = m;
  const gw = 5 * g.k;
  ctx.save();
  ctx.fillStyle = rgba(pal.green);
  ctx.fillRect(g.gaugeX, g.top, gw, g.zeroY - g.top - 1);
  ctx.fillStyle = rgba(pal.red);
  ctx.fillRect(g.gaugeX, g.zeroY + 1, gw, g.bottom - g.zeroY - 1);
  ctx.fillStyle = rgba(pal.ink);
  ctx.fillRect(g.gaugeX - 2, g.zeroY - 1, gw + 4, 2);

  const tz = MARKETS[board.market].tz;
  ctx.font = `600 ${7.6 * g.k}px ${MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const endX = g.chart.x1;
  ctx.fillStyle = rgba(pal.dim, 0.95);
  const hours: number[] = [board.t0];
  const span = board.t1 - board.t0;
  const every = span > 6 * 3600 ? 7200 : 3600;
  for (let t = Math.ceil((board.t0 + 600) / every) * every - (tz === "Asia/Kolkata" ? 1800 : 0); t < board.t1; t += every) if (t > board.t0 + 1200) hours.push(t);
  let prev = -999;
  for (const t of hours) {
    const x = Math.max(m.x(t), g.gaugeX + 14 * g.k);
    if (x > endX - 34 * g.k || x - prev < 34 * g.k) continue;
    prev = x;
    ctx.fillText(hhmm(t, tz), x, g.timeY);
  }
  ctx.fillStyle = rgba(pal.ink);
  ctx.font = `700 ${7.8 * g.k}px ${MONO}`;
  ctx.fillText(hhmm(now, tz), endX, g.timeY);

  const r = zeroRoute(g);
  ctx.strokeStyle = rgba(pal.ink, 0.95);
  ctx.lineWidth = 1.5;
  ctx.shadowColor = rgba(pal.ink, pal.dark ? 0.8 : 0);
  ctx.shadowBlur = 5;
  line(ctx, g.axisX - 4 * g.k, g.zeroY, g.spine.x1, g.zeroY);
  // Arrowhead at the origin
  ctx.fillStyle = rgba(pal.ink);
  ctx.beginPath();
  ctx.moveTo(g.axisX - 9 * g.k, g.zeroY);
  ctx.lineTo(g.axisX + 1 * g.k, g.zeroY - 3.2 * g.k);
  ctx.lineTo(g.axisX + 1 * g.k, g.zeroY + 3.2 * g.k);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.font = `700 ${7.4 * g.k}px ${MONO}`;
  ctx.textAlign = "right";
  ctx.fillText("0", g.axisX - 12 * g.k, g.zeroY);
  if (counts) {
    label(ctx, String(board.signals.length), g.spine.x0 - 4 * g.k, g.zeroY - 7 * g.k, "right", m);
    const picks = g.cards.length;
    if (picks && r.curve) label(ctx, String(picks), g.spine.x1 + 6 * g.k, g.zeroY + (r.curve[3][1] < g.zeroY ? (r.curve[3][0] - r.curve[0][0] < 60 * g.k ? 9 : -8) : -8) * g.k, "left", m);
  }
  ctx.restore();
}

function label(ctx: Ctx, text: string, x: number, y: number, align: CanvasTextAlign, m: FlowModel) {
  ctx.save();
  ctx.font = `700 ${8 * m.geo.k}px ${MONO}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  const w = ctx.measureText(text).width;
  ctx.fillStyle = rgba(m.pal.bg, 0.75);
  ctx.fillRect(align === "right" ? x - w - 2 : x - 2, y - 5 * m.geo.k, w + 4, 10 * m.geo.k);
  ctx.fillStyle = rgba(m.pal.ink);
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawSpine(ctx: Ctx, m: FlowModel) {
  const { geo: g, pal, board } = m;
  const { x0, x1 } = g.spine;
  const w = x1 - x0;
  ctx.save();

  // Soft light spilling to the left of the spine
  if (pal.dark) {
    const glow = ctx.createLinearGradient(x0 - 22 * g.k, 0, x0 + 10 * g.k, 0);
    glow.addColorStop(0, "rgba(255,255,255,0)");
    glow.addColorStop(0.7, "rgba(220,232,255,.1)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x0 - 22 * g.k, g.top, 32 * g.k, g.bottom - g.top);
  }

  // One bar per instrument. Length is its turnover rank.
  for (const s of board.signals) {
    if (s.pick) continue;
    const up = s.dir > 0;
    const rowH = up ? (g.zeroY - g.top) / Math.max(1, board.bulls.length) : (g.bottom - g.zeroY) / Math.max(1, board.bears.length);
    const y = g.rowY(s);
    const len = w * (up ? 0.34 + 0.64 * s.activity : 0.16 + 0.72 * s.activity * s.activity + 0.12 * s.activity);
    const grad = ctx.createLinearGradient(x0, 0, x0 + len, 0);
    grad.addColorStop(0, rgba(up ? pal.greenHi : pal.redHi, up ? 0.72 : 0.5));
    grad.addColorStop(0.4, rgba(up ? pal.barUp : pal.barDn, 0.9));
    grad.addColorStop(1, rgba(up ? pal.barUp : pal.barDn, up ? 0.8 : 0.66));
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y - rowH * 0.34, len, Math.max(0.9, rowH * 0.66));
  }

  // Selected blocks
  for (const [ya, yb, c, hi, list] of [
    [g.top, g.pickBottom, pal.green, pal.greenHi, board.bulls] as const,
    [g.pickTop, g.bottom, pal.red, pal.redHi, board.bears] as const,
  ]) {
    if (yb - ya < 2) continue;
    const grad = ctx.createLinearGradient(x0, 0, x1, 0);
    grad.addColorStop(0, rgba(c, 0.34));
    grad.addColorStop(0.5, rgba(c, 0.72));
    grad.addColorStop(1, rgba(c, 0.62));
    ctx.fillStyle = grad;
    ctx.fillRect(x0, ya, w, yb - ya);
    ctx.strokeStyle = rgba(hi, 0.55);
    ctx.lineWidth = 0.8;
    for (const s of list) if (s.pick) line(ctx, x0, g.rowY(s), x1, g.rowY(s));
    ctx.strokeStyle = rgba(hi, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, ya, w, yb - ya);
    ctx.strokeStyle = rgba(pal.ink, 0.92);
    ctx.lineWidth = 1.6;
    line(ctx, x1, ya, x1, yb);
    ctx.fillStyle = rgba(pal.ink);
    const q = 3.4 * g.k;
    for (const [cx, cy] of [[x0, ya], [x1, ya], [x0, yb], [x1, yb]]) ctx.fillRect(cx - q / 2, cy - q / 2, q, q);
  }

  // Dotted right edge through the unselected middle
  ctx.setLineDash([1.5, 2.6]);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = rgba(pal.greenHi, 0.7);
  line(ctx, x1, g.pickBottom, x1, g.zeroY);
  ctx.strokeStyle = rgba(pal.redHi, 0.5);
  line(ctx, x1, g.zeroY, x1, g.pickTop);
  ctx.setLineDash([]);

  // The spine itself
  ctx.strokeStyle = rgba(pal.ink, 0.98);
  ctx.lineWidth = 2;
  ctx.shadowColor = pal.dark ? "rgba(214,226,255,.95)" : "rgba(0,0,0,0)";
  ctx.shadowBlur = 11;
  line(ctx, x0, g.top - 2, x0, g.bottom + 2);
  ctx.restore();
}

export function drawLinks(ctx: Ctx, m: FlowModel) {
  const { geo: g, pal } = m;
  if (!g.cards.length) return;
  ctx.save();
  if (g.hasFlow) {
    if (pal.dark) ctx.globalCompositeOperation = "lighter";
    for (const slot of g.cards) {
      const c = linkCurve(g, slot.sig);
      if (!c) continue;
      const col = slot.sig.dir > 0 ? pal.green : pal.red;
      const strong = slot.sig.rank <= 5;
      ctx.strokeStyle = rgba(col, strong ? 0.92 : 0.6);
      ctx.lineWidth = strong ? 1.5 : 1.1;
      ctx.beginPath();
      ctx.moveTo(...c[0]);
      ctx.bezierCurveTo(...c[1], ...c[2], ...c[3]);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
    // Edge ticks at the left of the first column
    const left = Math.min(...g.cards.map((c) => c.x));
    for (const [y, col] of [[g.cards[0].y, pal.green], [g.bottom, pal.red]] as const) {
      ctx.fillStyle = rgba(col, 0.95);
      ctx.fillRect(left - 3, y === g.bottom ? y - 5 * g.k : y - 1, 6 * g.k, 5 * g.k * 0.6);
    }
  }

  // Bridges between the widest column and the hero cards
  for (const h of g.heroes) {
    const slot = g.cards.find((c) => c.sig.id === h.sig.id);
    if (!slot) continue;
    const y = slot.y + Math.min(slot.h * 0.52, slot.h - 12);
    const xa = slot.x + slot.w;
    const col = h.sig.dir > 0 ? pal.green : pal.red;
    const hh = 6 * g.k;
    const grad = ctx.createLinearGradient(xa, 0, h.x, 0);
    grad.addColorStop(0, rgba(col, 0.55));
    grad.addColorStop(1, rgba(col, 0.25));
    ctx.fillStyle = grad;
    ctx.fillRect(xa, y - hh, h.x - xa, hh * 2);
    ctx.strokeStyle = rgba(col, 0.8);
    ctx.lineWidth = 1;
    line(ctx, xa, y - hh, h.x, y - hh);
    line(ctx, xa, y + hh, h.x, y + hh);
  }

  // Split line and its end node
  const r = zeroRoute(g);
  ctx.strokeStyle = rgba(pal.ink, 0.92);
  ctx.lineWidth = 1.5;
  ctx.shadowColor = rgba(pal.ink, pal.dark ? 0.7 : 0);
  ctx.shadowBlur = 5;
  ctx.beginPath();
  if (g.hasFlow && r.curve) {
    ctx.moveTo(...r.curve[0]);
    ctx.bezierCurveTo(...r.curve[1], ...r.curve[2], ...r.curve[3]);
  } else ctx.moveTo(Math.min(...g.cards.map((c) => c.x)), g.splitY);
  ctx.lineTo(...r.end);
  ctx.stroke();
  ctx.fillStyle = rgba(pal.ink);
  if (g.hasFlow && r.curve) {
    dot(ctx, r.curve[0], 2.6 * g.k);
    dot(ctx, r.curve[3], 3.4 * g.k);
  }
  if (g.heroes.length) {
    const [ex, ey] = r.end;
    const halo = ctx.createRadialGradient(ex, ey, 0, ex, ey, 11 * g.k);
    halo.addColorStop(0, rgba(pal.ink, 0.95));
    halo.addColorStop(0.35, rgba("170,184,220", 0.75));
    halo.addColorStop(1, rgba("170,184,220", 0));
    ctx.shadowBlur = 0;
    ctx.fillStyle = halo;
    dot(ctx, [ex, ey], 11 * g.k);
    ctx.fillStyle = rgba(pal.ink, 0.9);
    line(ctx, ex, ey, ex + 13 * g.k, ey);
    ctx.font = `700 ${8 * g.k}px ${MONO}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(String(g.heroes.length), ex + 16 * g.k, ey);
  }
  ctx.restore();
}

function dot(ctx: Ctx, [x, y]: Pt, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
}

/** Distribution of % changes across the market: green above the line, red below. */
export function drawStrip(ctx: Ctx, m: FlowModel, grow: number) {
  const { geo: g, pal, board } = m;
  const { x0, x1, y } = g.strip;
  const max = Math.max(...board.signals.map((s) => Math.abs(s.pct)), 0.1);
  const cx = (x0 + x1) / 2;
  const half = (x1 - x0) / 2;
  const pos = (p: number) => cx + Math.sign(p) * Math.pow(Math.min(1, Math.abs(p) / max), 0.52) * half * 0.97 * grow;
  ctx.save();
  ctx.strokeStyle = rgba(pal.ink, 0.5);
  ctx.lineWidth = 1;
  line(ctx, x0, y, x1, y);

  const cols = new Map<number, number[]>();
  const unit = 2.1 * g.k;
  for (const s of board.signals) {
    const x = pos(s.pct);
    const key = Math.round(x / unit) * (s.dir > 0 ? 1 : -1);
    const n = cols.get(key) ?? [];
    n.push(x);
    cols.set(key, n);
    const depth = (3 + s.activity * 9 + n.length * 1.8) * g.k * grow;
    const c = s.dir > 0 ? pal.green : pal.red;
    ctx.strokeStyle = rgba(c, 0.85);
    ctx.lineWidth = 1.1 * g.k;
    line(ctx, x, y, x, y - s.dir * depth);
    if (s.rank % 3 === 0 || s.pick) {
      ctx.fillStyle = rgba(s.dir > 0 ? pal.greenHi : pal.redHi, 0.95);
      dot(ctx, [x, y - s.dir * depth], 1.1 * g.k);
    }
    if (Math.abs(s.pct) > max * 0.22) {
      ctx.strokeStyle = rgba(c, 0.55);
      line(ctx, cx, y - s.dir * 1.6, x, y - s.dir * 1.6);
      ctx.shadowColor = rgba(c, pal.dark ? 1 : 0);
      ctx.shadowBlur = 8;
      ctx.fillStyle = rgba(pal.dark ? "255,226,214" : c, 0.95);
      dot(ctx, [x, y], (1.8 + s.activity) * g.k);
      ctx.shadowBlur = 0;
    }
  }
  // Flash at zero
  const fl = ctx.createLinearGradient(0, y - 22 * g.k, 0, y + 22 * g.k);
  fl.addColorStop(0, rgba(pal.ink, 0));
  fl.addColorStop(0.5, rgba(pal.ink, 0.95));
  fl.addColorStop(1, rgba(pal.ink, 0));
  ctx.fillStyle = fl;
  ctx.fillRect(cx - 0.8, y - 22 * g.k, 1.6, 44 * g.k);

  if (grow > 0.9 && board.sectors.length > 1 && g.mode !== "mobile") {
    const best = board.sectors[0];
    const worst = board.sectors[board.sectors.length - 1];
    const fs = 8.4 * g.k;
    ctx.textBaseline = "middle";
    const ly = g.strip.labelY;
    for (const [sec, up] of [[worst, false], [best, true]] as const) {
      const px = pos(sec.pct);
      const c = up ? pal.green : pal.red;
      ctx.font = `700 ${fs * 1.12}px ${COND}`;
      const nw = ctx.measureText(sec.name).width;
      ctx.font = `600 ${fs * 0.95}px ${MONO}`;
      const vw = ctx.measureText(fmtPct(sec.pct)).width;
      const total = nw + 5 + vw + 12;
      const lx = up ? Math.min(px + 4, x1 - total) : Math.max(x0 + 6, px - total);
      ctx.textAlign = "left";
      ctx.fillStyle = rgba(pal.ink);
      ctx.font = `700 ${fs * 1.12}px ${COND}`;
      ctx.fillText(sec.name, lx + (up ? 12 : 0), ly);
      ctx.fillStyle = rgba(c);
      ctx.font = `600 ${fs * 0.95}px ${MONO}`;
      ctx.fillText(fmtPct(sec.pct), lx + (up ? 12 : 0) + nw + 5, ly);
      // Trend arrow
      const ax = up ? lx + 4 : lx + nw + vw + 11;
      ctx.strokeStyle = rgba(c);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ax - 4, ly + (up ? 3 : -3));
      ctx.lineTo(ax - 1, ly);
      ctx.lineTo(ax + 1, ly + (up ? 1 : -1));
      ctx.lineTo(ax + 4, ly + (up ? -3 : 3));
      ctx.stroke();
      ctx.setLineDash([1.2, 2]);
      ctx.strokeStyle = rgba(pal.ink, 0.65);
      line(ctx, px, ly + 7 * g.k, px, y - 3);
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

/** Bullish and bearish counts to the right of the strip. */
export function drawCounts(ctx: Ctx, m: FlowModel, p: number) {
  const { geo: g, pal, board } = m;
  const x = g.countX;
  const mob = g.mode === "mobile";
  const fs = mob ? 15 : 17 * g.k;
  ctx.save();
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const rows: [string, number, string, number][] = [
    ["BULLISH", board.bulls.length, pal.green, mob ? 8 : 9 * g.k],
    ["BEARISH", board.bears.length, pal.red, mob ? 36 : 39 * g.k],
  ];
  for (const [t, n, c, y] of rows) {
    ctx.font = `700 ${(mob ? 6.8 : 7 * g.k)}px ${SANS}`;
    ctx.fillStyle = rgba(pal.ink, 0.82);
    ctx.letterSpacing = "0.6px";
    ctx.fillText(t, x, y);
    const w = ctx.measureText(t).width;
    ctx.letterSpacing = "0px";
    ctx.fillStyle = rgba(c);
    const ax = x - w - 5;
    const s = 2.4 * g.k;
    const d = t === "BULLISH" ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(ax - s, y + s * d);
    ctx.lineTo(ax + s, y + s * d);
    ctx.lineTo(ax, y - s * d);
    ctx.fill();
    ctx.font = `700 ${fs}px ${MONO}`;
    ctx.fillText(String(Math.round(n * p)), x, y + (mob ? 13 : 14.5 * g.k));
  }
  ctx.restore();
}
