"use client";
import { memo, useEffect, useRef } from "react";
import type { Signal } from "@/lib/types";
import { vwapSeries } from "@/lib/analytics/indicators";
import { hhmm, MARKETS } from "@/lib/markets";
import { price } from "@/lib/format";
import { MONO, rgba, type Palette } from "./palette";

interface Props {
  sig: Signal;
  pal: Palette;
  w: number;
  h: number;
  k: number;
  /** hero: over the tinted hero card. popup: the larger chart in the hover card. */
  variant: "hero" | "heroSmall" | "popup";
}

/** Candles with order-block zones, targets, stop and VWAP, drawn the way the reference draws them. */
export const MiniChart = memo(function MiniChart({ sig, pal, w, h, k, variant }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || w < 20 || h < 20) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, sig, pal, w, h, k, variant);
  }, [sig, pal, w, h, k, variant]);
  return <canvas ref={ref} style={{ width: w, height: h }} className="block" aria-hidden />;
});

function draw(ctx: CanvasRenderingContext2D, s: Signal, pal: Palette, w: number, h: number, k: number, variant: Props["variant"]) {
  const popup = variant === "popup";
  const small = variant === "heroSmall";
  const cs = s.candles;
  const z = s.zone;
  const up = s.dir > 0;
  const main = up ? pal.green : pal.red;
  const depthW = popup ? 0 : 14 * k;
  const padB = small ? 4 : 13 * k;
  const padT = 4 * k;
  const x0 = depthW + (popup ? 6 : 8 * k);
  const future = popup ? 0.045 : small ? 0.09 : 0.07;
  const x1 = w - 4 * k;
  const now = x0 + (x1 - x0) * (1 - future);

  let lo = Infinity;
  let hi = -Infinity;
  for (const c of cs) {
    lo = Math.min(lo, c.l);
    hi = Math.max(hi, c.h);
  }
  if (z) {
    lo = Math.min(lo, z.stop, z.t2);
    hi = Math.max(hi, z.stop, z.t2);
  }
  const pad = (hi - lo) * 0.05 || hi * 0.001;
  lo -= pad;
  hi += pad;
  const Y = (p: number) => padT + ((hi - p) / (hi - lo)) * (h - padT - padB);
  const X = (i: number) => x0 + ((i + 0.5) / cs.length) * (now - x0);
  const floor = h - padB;

  ctx.lineWidth = 1;
  // Panel
  ctx.strokeStyle = rgba(pal.ink, popup ? 0.12 : 0.1);
  ctx.strokeRect(x0 + 0.5, 0.5, x1 - x0 - 1, h - padB);
  for (let i = 1; i < 5; i++) {
    ctx.strokeStyle = rgba(popup ? pal.blue : pal.ink, popup ? 0.13 : 0.05);
    const gx = x0 + ((now - x0) * i) / 5;
    seg(ctx, gx, 0, gx, floor);
  }

  // Price area
  const area = ctx.createLinearGradient(0, up ? padT : floor, 0, up ? floor : padT);
  area.addColorStop(0, rgba(main, popup ? 0.42 : 0.3));
  area.addColorStop(1, rgba(main, popup ? 0.1 : 0.02));
  ctx.beginPath();
  ctx.moveTo(X(0), up ? floor : padT);
  cs.forEach((c, i) => ctx.lineTo(X(i), Y(up ? Math.min(c.o, c.c) : Math.max(c.o, c.c))));
  ctx.lineTo(X(cs.length - 1), up ? floor : padT);
  ctx.fillStyle = area;
  ctx.fill();

  // Order-block steps
  for (const q of s.zones) {
    const live = q === z;
    const xa = X(q.from);
    const xb = live ? x1 : X(Math.min(q.to, cs.length - 1));
    const ya = Y(q.hi);
    const yb = Y(q.lo);
    ctx.fillStyle = rgba(main, live ? 0.42 : popup ? 0.4 : 0.26);
    ctx.fillRect(xa, ya, xb - xa, yb - ya);
    ctx.strokeStyle = rgba(up ? pal.greenHi : pal.redHi, live ? 0.7 : 0.4);
    ctx.strokeRect(xa, ya, xb - xa, yb - ya);
    ctx.strokeStyle = rgba(pal.amber, live ? 0.95 : 0.8);
    ctx.setLineDash([3, 2.2]);
    seg(ctx, xa, Y(q.stop), xb, Y(q.stop));
    ctx.setLineDash([]);
    const reach = Math.max(xb, xa + (now - x0) * 0.2);
    ctx.strokeStyle = rgba(up ? pal.greenHi : pal.red, 0.9);
    ctx.lineWidth = popup ? 1.5 : 1.1;
    seg(ctx, xa, Y(q.t2), Math.min(reach, x1), Y(q.t2));
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(up ? pal.ink : pal.redHi, 0.6);
    ctx.setLineDash(live ? [] : [1.4, 1.6]);
    seg(ctx, xa, Y(q.t1), Math.min(reach, x1), Y(q.t1));
    ctx.setLineDash([]);
    if (!live) {
      ctx.strokeStyle = rgba(pal.ink, 0.28);
      ctx.setLineDash([1.4, 2]);
      seg(ctx, xb, Y(q.mid), now, Y(q.mid));
      ctx.setLineDash([]);
    }
  }

  // VWAP
  const vw = vwapSeries(cs);
  ctx.strokeStyle = rgba(pal.vwap, 0.85);
  ctx.setLineDash([2.4, 1.8]);
  ctx.beginPath();
  vw.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
  ctx.stroke();
  ctx.setLineDash([]);

  // Candles
  const bw = Math.max(1.4, ((now - x0) / cs.length) * 0.62);
  cs.forEach((c, i) => {
    const rise = c.c >= c.o;
    const withTrend = rise === up;
    const col = withTrend ? (up ? (pal.dark ? "196,255,206" : pal.green) : pal.dark ? "255,122,104" : pal.red) : pal.dark ? "186,196,214" : pal.dim;
    ctx.fillStyle = rgba(col, withTrend ? 0.98 : 0.85);
    const x = X(i);
    ctx.fillRect(x - 0.45, Y(c.h), 0.9, Math.max(1, Y(c.l) - Y(c.h)));
    const a = Y(Math.max(c.o, c.c));
    ctx.fillRect(x - bw / 2, a, bw, Math.max(1, Y(Math.min(c.o, c.c)) - a));
  });

  // Projection column and last price
  ctx.fillStyle = rgba(pal.ink, 0.07);
  ctx.fillRect(now, 0, x1 - now, floor);
  ctx.strokeStyle = rgba(pal.ink, 0.5);
  ctx.setLineDash([1.4, 1.8]);
  seg(ctx, now, 0, now, floor);
  ctx.setLineDash([]);
  const ly = Y(s.ltp);
  ctx.strokeStyle = rgba(pal.ink, 0.85);
  seg(ctx, now, ly, x1, ly);
  ctx.fillStyle = rgba(pal.ink);
  circle(ctx, now, ly, popup ? 3 * k : 2.2 * k);
  ctx.fill();
  if (popup) {
    circle(ctx, now, ly, 6 * k);
    ctx.stroke();
  }

  // Level labels, nudged apart so they never collide
  if (z) {
    const fs = (popup ? 8.4 : 7) * k;
    ctx.font = `700 ${fs}px ${MONO}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    const a = up ? "R" : "S";
    const b = up ? "S" : "R";
    type L = { t: string; y: number; c: string; plate?: string };
    const labels: L[] = [
      { t: `${a}2 ${price(z.t2, s.inst)}`, y: Y(z.t2), c: up ? pal.greenHi : pal.redHi },
      { t: `${a}1 ${price(z.t1, s.inst)}`, y: Y(z.t1), c: pal.ink },
      { t: `Z ${price(z.mid, s.inst)}`, y: Y(z.mid), c: pal.ink },
      { t: `${b}1 ${price(z.stop, s.inst)}`, y: Y(z.stop), c: pal.amber, plate: pal.amber },
    ];
    if (!small) labels.push({ t: `VWAP ${price(s.vwap, s.inst)}`, y: Y(s.vwap), c: pal.vwap, plate: pal.vwap });
    labels.sort((p, q) => p.y - q.y);
    const gap = fs * 1.28;
    const minY = padT + fs * 0.5;
    const maxY = floor - fs * 0.6;
    labels.forEach((l, i) => (l.y = Math.max(l.y, i ? labels[i - 1].y + gap : minY)));
    for (let i = labels.length - 1; i >= 0; i--) labels[i].y = Math.min(labels[i].y, i === labels.length - 1 ? maxY : labels[i + 1].y - gap);
    const lx = now - 5 * k;
    for (const l of labels) {
      const tw = ctx.measureText(l.t).width;
      ctx.fillStyle = l.plate ? rgba(pal.dark ? "20,22,30" : "255,255,255", 0.78) : rgba(pal.dark ? "4,8,10" : "255,255,255", 0.42);
      ctx.fillRect(lx - tw - 2, l.y - fs * 0.62, tw + 4, fs * 1.24);
      ctx.fillStyle = rgba(l.c);
      ctx.fillText(l.t, lx, l.y + 0.4);
    }
  }

  // Time axis
  if (!small) {
    ctx.font = `500 ${(popup ? 7.6 : 6.6) * k}px ${MONO}`;
    ctx.fillStyle = rgba(pal.ink, 0.6);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tz = MARKETS[s.inst.market].tz;
    const step = Math.max(12, Math.round(cs.length / 4 / 12) * 12);
    let last = -99;
    cs.forEach((c, i) => {
      const t = hhmm(c.t, tz);
      if (t.endsWith(":00") && i - last >= step && X(i) < now - 8 * k && i > 2) {
        last = i;
        ctx.fillText(t, X(i), h - padB / 2 + 0.5);
      }
    });
  }

  // Session depth profile on the left edge of the hero charts
  if (depthW) {
    const rows = s.profile.rows;
    const n = Math.max(1, Math.floor((floor - 4) / (2.6 * k)));
    for (let i = 0; i < n; i++) {
      const y = floor - ((i + 0.5) / n) * floor;
      const p = hi - ((y - padT) / (h - padT - padB)) * (hi - lo);
      const r = rows[Math.floor(((p - s.profile.lo) / (s.profile.hi - s.profile.lo)) * rows.length)];
      if (!r) continue;
      const v = (r.buy + r.sell) / (s.profile.max * 1.6 || 1);
      ctx.fillStyle = rgba(up ? pal.greenHi : pal.redHi, 0.5);
      ctx.fillRect(0, y, Math.min(1, v) * depthW * 0.8, 1.3 * k);
    }
    ctx.fillStyle = rgba(pal.ink, 0.95);
    ctx.fillRect(0, Y(s.ltp) - 1, depthW * 0.95, 2);
  }
}

function seg(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
}
