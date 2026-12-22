"use client";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { Signal } from "@/lib/types";
import { useUi } from "@/lib/store/ui";
import { bez, drawChart, drawCounts, drawFrame, drawLinks, drawSpine, drawStrip, linkCurve, trace, zeroRoute, type FlowModel } from "./drawFlow";
import { rgba } from "./palette";

/** Opening sequence in ms, timed from the reference recording. */
export const INTRO = { sweep: [250, 1450], spine: [1420, 1880], links: [1820, 2280], cards: 2220, heroes: 3000, end: 3900 } as const;

const phase = (t: number, [a, b]: readonly [number, number]) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const ease = (p: number) => 1 - Math.pow(1 - p, 2.4);

function fit(c: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(w * dpr);
  const H = Math.round(h * dpr);
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const ctx = c.getContext("2d");
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

interface Props {
  model: FlowModel;
  now: number;
  /** performance.now() at which the opening animation began, or null when it is over. */
  introAt: number | null;
  strip: boolean;
  particles: boolean;
  fontsReady: boolean;
}

export function FlowCanvas({ model, now, introAt, strip, particles, fontsReady }: Props) {
  const base = useRef<HTMLCanvasElement>(null);
  const fx = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ model, now, strip });
  const layers = useRef<{ chart: HTMLCanvasElement; spine: HTMLCanvasElement; links: HTMLCanvasElement } | null>(null);
  useLayoutEffect(() => {
    latest.current = { model, now, strip };
  });

  const compose = useCallback((elapsed: number) => {
    const c = base.current;
    const L = layers.current;
    if (!c || !L) return;
    const { model: m, now: clock, strip: showStrip } = latest.current;
    const g = m.geo;
    const ctx = fit(c, g.w, g.h);
    if (!ctx) return;
    ctx.clearRect(0, 0, g.w, g.h);
    const sweep = ease(phase(elapsed, INTRO.sweep));
    const spine = ease(phase(elapsed, INTRO.spine));
    const links = ease(phase(elapsed, INTRO.links));
    const put = (layer: HTMLCanvasElement, x0: number, x1: number) => {
      if (x1 <= x0) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 0, x1 - x0, g.h);
      ctx.clip();
      ctx.drawImage(layer, 0, 0, g.w, g.h);
      ctx.restore();
    };
    if (g.hasFlow) {
      const sx = g.gaugeX + (g.chart.x1 - g.gaugeX) * sweep;
      put(L.chart, 0, sx);
      if (spine > 0) put(L.spine, g.spine.x0 - 30, g.spine.x0 + 1 + (g.spine.x1 + 4 - g.spine.x0) * spine);
      if (elapsed > INTRO.sweep[0]) drawFrame(ctx, m, clock, spine >= 1);
      if (sweep > 0 && sweep < 1) {
        const grad = ctx.createLinearGradient(sx - 26, 0, sx, 0);
        grad.addColorStop(0, "rgba(255,255,255,0)");
        grad.addColorStop(1, "rgba(214,226,255,.26)");
        ctx.fillStyle = grad;
        ctx.fillRect(sx - 26, g.top, 26, g.bottom - g.top);
        ctx.fillStyle = rgba(m.pal.ink, 0.95);
        ctx.fillRect(sx - 1, g.top - 4, 1.8, g.bottom - g.top + 8);
      }
      if (showStrip) drawStrip(ctx, m, Math.max(0.02, sweep));
      drawCounts(ctx, m, sweep);
    }
    if (links > 0) put(L.links, g.hasFlow ? g.spine.x1 - 4 : 0, g.hasFlow ? g.spine.x1 + (g.w - g.spine.x1) * Math.min(1, links) : g.w);
  }, []);

  // Rebuild the static layers when data, size or theme changes.
  useEffect(() => {
    const g = model.geo;
    const make = (draw: (ctx: CanvasRenderingContext2D) => void, old?: HTMLCanvasElement) => {
      const c = old ?? document.createElement("canvas");
      const ctx = fit(c, g.w, g.h);
      if (ctx) {
        ctx.clearRect(0, 0, g.w, g.h);
        draw(ctx);
      }
      return c;
    };
    const L = layers.current;
    layers.current = {
      chart: make((ctx) => g.hasFlow && drawChart(ctx, model), L?.chart),
      spine: make((ctx) => g.hasFlow && drawSpine(ctx, model), L?.spine),
      links: make((ctx) => drawLinks(ctx, model), L?.links),
    };
    compose(introAt === null ? 1e9 : performance.now() - introAt);
  }, [model, compose, introAt, fontsReady, strip, now]);

  useEffect(() => {
    if (introAt === null) return;
    let raf = 0;
    const loop = () => {
      const t = performance.now() - introAt;
      compose(t);
      if (t < INTRO.links[1] + 50) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [introAt, compose]);

  // Moving parts: particles, the pulse on the zero line, and the highlighted path on hover.
  useEffect(() => {
    const c = fx.current;
    if (!c) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = 0;
    let drawnHover: string | null = "init";
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const { hover, hoverSector } = useUi.getState();
      const animate = particles && !still;
      const key = hover ?? (hoverSector && `sector ${hoverSector}`);
      if (!animate && key === drawnHover) return;
      if (t - last < 30) return; // about 30 fps is plenty for ambient motion
      last = t;
      drawnHover = key;
      if (introAt !== null && performance.now() - introAt < INTRO.links[1]) return;
      const m = latest.current.model;
      const ctx = fit(c, m.geo.w, m.geo.h);
      if (!ctx) return;
      ctx.clearRect(0, 0, m.geo.w, m.geo.h);
      if (animate) drawParticles(ctx, m, t, hover !== null);
      const s = hover ? m.board.byId.get(hover) : undefined;
      if (s) drawHighlight(ctx, m, s, still ? 0 : t);
      else if (hoverSector && m.geo.hasFlow) drawSector(ctx, m, hoverSector);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [particles, introAt]);

  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "touch" && e.type === "pointermove") return;
    const r = e.currentTarget.getBoundingClientRect();
    const id = nearest(latest.current.model, e.clientX - r.left, e.clientY - r.top);
    const ui = useUi.getState();
    if (ui.hover !== id) ui.set({ hover: id });
    return id;
  };

  return (
    <>
      <canvas
        ref={base}
        className="board-base absolute inset-0 h-full w-full"
        role="img"
        aria-label={`Market flow: ${model.board.bulls.length} bullish and ${model.board.bears.length} bearish instruments. The Signals panel lists the same data as a table.`}
        onPointerMove={pick}
        onPointerLeave={() => useUi.getState().set({ hover: null })}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const id = nearest(model, e.clientX - r.left, e.clientY - r.top);
          if (id) useUi.getState().set({ open: id, hover: null });
        }}
        style={{ cursor: "crosshair" }}
      />
      <canvas ref={fx} className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden />
    </>
  );
}

function nearest(m: FlowModel, x: number, y: number): string | null {
  const g = m.geo;
  if (!g.hasFlow || y < g.top - 4 || y > g.bottom + 4) return null;
  if (x >= g.spine.x0 - 4 && x <= g.spine.x1 + 8) {
    let best: [number, string | null] = [12, null];
    for (const s of m.board.signals) {
      const d = Math.abs(g.rowY(s) - y);
      if (d < best[0]) best = [d, s.id];
    }
    return best[1];
  }
  if (x < g.chart.x0 + 60 || x > g.spine.x0) return null;
  let best: [number, string | null] = [7, null];
  for (const [id, p] of m.paths) {
    for (let i = 1; i < p.length; i++) {
      if (p[i][0] < x) continue;
      const [ax, ay] = p[i - 1];
      const [bx, by] = p[i];
      const d = Math.abs(ay + ((by - ay) * (x - ax)) / (bx - ax || 1) - y);
      if (d < best[0]) best = [d, id];
      break;
    }
  }
  return best[1];
}

function drawParticles(ctx: CanvasRenderingContext2D, m: FlowModel, t: number, dimmed: boolean) {
  const { geo: g, pal } = m;
  if (!g.hasFlow) return;
  ctx.save();
  if (pal.dark) ctx.globalCompositeOperation = "lighter";
  const left = g.cards.length ? Math.min(...g.cards.map((c) => c.x)) : g.spine.x1;
  for (const slot of g.cards) {
    const c = linkCurve(g, slot.sig);
    if (!c) continue;
    const col = slot.sig.dir > 0 ? pal.greenHi : pal.redHi;
    const seed = slot.sig.rank * 0.137 + (slot.sig.dir > 0 ? 0 : 0.37);
    for (let j = 0; j < 2; j++) {
      const p = (t / (3400 + slot.sig.rank * 60) + seed + j * 0.5) % 1;
      const [x, y] = bez(c, p);
      if (x > left - 2) continue;
      ctx.fillStyle = rgba(col, dimmed ? 0.95 : 0.8);
      ctx.beginPath();
      ctx.arc(x, y, (dimmed ? 1.7 : 1.25) * g.k, 0, 7);
      ctx.fill();
    }
  }
  // Sparks drifting through the two selected blocks
  const w = g.spine.x1 - g.spine.x0;
  for (let i = 0; i < 26; i++) {
    const up = i % 2 === 0;
    const [a, b] = up ? [g.top, g.pickBottom] : [g.pickTop, g.bottom];
    if (b - a < 4) continue;
    const p = (t / (2600 + (i % 7) * 340) + i * 0.173) % 1;
    const y = a + ((i * 0.618) % 1) * (b - a);
    ctx.fillStyle = rgba(up ? pal.greenHi : pal.redHi, 0.9 * Math.sin(p * Math.PI));
    ctx.beginPath();
    ctx.arc(g.spine.x0 + p * w, y, 1.1 * g.k, 0, 7);
    ctx.fill();
  }
  // Pulse along the white route
  const r = zeroRoute(g);
  const p = (t / 5200) % 1;
  const legs = [r.flat - g.axisX, r.curve ? r.curve[3][0] - r.curve[0][0] : 0, r.curve ? r.end[0] - r.curve[3][0] : 0];
  const total = legs[0] + legs[1] + legs[2];
  let d = p * total;
  let at: [number, number];
  if (d < legs[0]) at = [g.axisX + d, g.zeroY];
  else if ((d -= legs[0]) < legs[1] && r.curve) at = bez(r.curve, d / legs[1]);
  else at = [(r.curve?.[3][0] ?? r.flat) + (d - legs[1]), r.end[1]];
  const len = 24 * g.k;
  const grad = ctx.createLinearGradient(at[0] - len, 0, at[0], 0);
  grad.addColorStop(0, rgba(pal.ink, 0));
  grad.addColorStop(1, rgba(pal.ink, 0.95));
  ctx.fillStyle = grad;
  if (Math.abs(at[1] - g.zeroY) < 1 || Math.abs(at[1] - g.splitY) < 1) ctx.fillRect(at[0] - len, at[1] - 1.6, len, 3.2);
  ctx.beginPath();
  ctx.fillStyle = rgba(pal.ink);
  ctx.arc(at[0], at[1], 2.3 * g.k, 0, 7);
  ctx.fill();
  // Pulses crossing to the hero cards
  for (const h of g.heroes) {
    const slot = g.cards.find((c) => c.sig.id === h.sig.id);
    if (!slot) continue;
    const y = slot.y + Math.min(slot.h * 0.52, slot.h - 12);
    const xa = slot.x + slot.w;
    const q = (t / 1500 + h.sig.rank * 0.31) % 1;
    ctx.fillStyle = rgba(h.sig.dir > 0 ? pal.greenHi : pal.redHi, 0.95);
    ctx.shadowColor = rgba(h.sig.dir > 0 ? pal.green : pal.red, pal.dark ? 1 : 0);
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(xa + (h.x - xa) * q, y, 1.9 * g.k, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

/** Every member of the hovered sector, traced across the chart. */
function drawSector(ctx: CanvasRenderingContext2D, m: FlowModel, sector: string) {
  const { geo: g, pal } = m;
  ctx.save();
  ctx.lineWidth = 1.5 * g.k;
  for (const s of m.board.signals) {
    if (s.inst.sector !== sector) continue;
    ctx.strokeStyle = rgba(s.dir > 0 ? pal.greenHi : pal.redHi, 0.95);
    ctx.shadowColor = rgba(s.dir > 0 ? pal.green : pal.red, pal.dark ? 0.9 : 0);
    ctx.shadowBlur = 8;
    ctx.beginPath();
    trace(ctx, m.paths.get(s.id)!);
    ctx.lineTo(g.spine.x1, g.rowY(s));
    ctx.stroke();
  }
  ctx.restore();
}

/** The hovered instrument, lit from its opening price through the spine to its cards. */
function drawHighlight(ctx: CanvasRenderingContext2D, m: FlowModel, s: Signal, t: number) {
  const { geo: g, pal } = m;
  const col = s.dir > 0 ? pal.greenHi : "255,196,204";
  const glow = s.dir > 0 ? pal.green : pal.red;
  const ink = pal.dark ? col : glow;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = rgba(glow, pal.dark ? 1 : 0.35);
  ctx.shadowBlur = 14;
  ctx.strokeStyle = rgba(ink, 0.97);
  ctx.lineWidth = 2.5 * g.k;
  const slot = g.cards.find((c) => c.sig.id === s.id);
  const hero = g.heroes.find((h) => h.sig.id === s.id);
  if (g.hasFlow) {
    ctx.beginPath();
    trace(ctx, m.paths.get(s.id)!);
    ctx.stroke();
    const y = g.rowY(s);
    ctx.beginPath();
    ctx.moveTo(g.spine.x0, y);
    ctx.lineTo(g.spine.x1, y);
    ctx.stroke();
    if (!slot) {
      ctx.shadowBlur = 6;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(g.spine.x1, y, 3.6 * g.k, 0, 7);
      ctx.fillStyle = rgba(pal.bg);
      ctx.fill();
      ctx.stroke();
    }
    const c = slot && linkCurve(g, s);
    if (c) {
      ctx.beginPath();
      ctx.moveTo(...c[0]);
      ctx.bezierCurveTo(...c[1], ...c[2], ...c[3]);
      ctx.stroke();
    }
  }
  if (slot) {
    const y = slot.y + slot.h / 2;
    const x2 = hero ? hero.x + 12 * g.k : slot.x + slot.w;
    if (hero) {
      ctx.beginPath();
      ctx.moveTo(slot.x, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
    }
    // Bright beads travelling along the beam
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba(pal.dark ? pal.ink : glow, 0.95);
    ctx.lineWidth = 1.5 * g.k;
    ctx.setLineDash([2, 5]);
    ctx.lineDashOffset = -t / 28;
    if (hero) {
      ctx.beginPath();
      ctx.moveTo(slot.x, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
    }
    const c = g.hasFlow && linkCurve(g, s);
    if (c) {
      ctx.beginPath();
      ctx.moveTo(...c[0]);
      ctx.bezierCurveTo(...c[1], ...c[2], ...c[3]);
      ctx.stroke();
    }
  }
  ctx.restore();
}
