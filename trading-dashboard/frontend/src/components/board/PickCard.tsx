"use client";
import { memo, useEffect, useRef } from "react";
import type { Signal } from "@/lib/types";
import { pad2, pct, price } from "@/lib/format";
import { useUi } from "@/lib/store/ui";
import { Monogram } from "./Monogram";
import { MONO, rgba, type Palette } from "./palette";

interface Props {
  sig: Signal;
  x: number;
  y: number;
  w: number;
  h: number;
  col: 1 | 2 | 3 | 4;
  k: number;
  pal: Palette;
  intro: boolean;
}

/** When the first column appears in the opening sequence, ms. */
const INTRO_CARDS = 2220;

const NAME = { 1: 12.4, 2: 14.2, 3: 14.6, 4: 16.6 } as const;
const PCT = { 1: 8, 2: 8.4, 3: 9, 4: 12 } as const;

/** One pick: name plate over the session's volume-by-price profile. */
export const PickCard = memo(function PickCard({ sig, x, y, w, h, col, k, pal, intro }: Props) {
  const up = sig.dir > 0;
  const big = col === 4;
  const roomForTag = col >= 3 && h > (big ? 76 : 62) * k && w > 70;
  const f = (n: number) => `${n * k}px`;
  // Long tickers shrink a little before they are cut. 0.47em is this face's average capital.
  const room = w * 0.92 - (big ? 36 : 9) * k;
  const nameSize = Math.max(NAME[col] * 0.76 * k, Math.min(NAME[col] * k, room / (sig.inst.symbol.length * 0.475)));
  return (
    <button
      type="button"
      data-id={sig.id}
      className={`pick ${up ? "is-bull" : "is-bear"} ${big ? "is-big" : ""} ${intro ? "intro-card" : ""}`}
      style={{ left: x, top: y, width: w, height: h, animationDelay: intro ? `${INTRO_CARDS + (col - 1) * 170 + (sig.rank % 5) * 40}ms` : undefined }}
      onPointerEnter={(e) => e.pointerType !== "touch" && useUi.getState().set({ hover: sig.id })}
      onPointerLeave={() => useUi.getState().set({ hover: null })}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && useUi.getState().set({ hover: sig.id })}
      onBlur={() => useUi.getState().set({ hover: null })}
      onClick={() => useUi.getState().set({ open: sig.id, hover: null })}
      aria-label={`${sig.inst.symbol}, ${up ? "bullish" : "bearish"} rank ${sig.rank}, ${pct(sig.pct)}, last price ${price(sig.ltp, sig.inst)}, ${sig.tag.toLowerCase()}`}
    >
      <ProfileCanvas sig={sig} w={w} h={h} k={k} pal={pal} col={col} />
      <span className="plate" style={{ padding: big ? `${f(6)} ${f(5)} ${f(3)} ${f(4)}` : `${f(2.5)} ${f(4)} ${f(2)}`, maxWidth: "92%", gap: f(4.5) }}>
        {big && <Monogram inst={sig.inst} size={22 * k} />}
        <span className="block min-w-0">
          <span className="tk block truncate" style={{ fontSize: nameSize, lineHeight: `${NAME[col] * k * 0.98}px` }}>{sig.inst.symbol}</span>
          <span className="num up-dn block" style={{ fontSize: f(PCT[col]), lineHeight: 1.12 }}>{pct(sig.pct)}</span>
        </span>
      </span>
      {roomForTag && (
        <span className="tagrow" style={{ top: f(big ? 38 : 30), left: f(4), gap: f(4) }}>
          <span className="flowtag" style={{ fontSize: f(big ? 6.9 : 6.5), padding: `${f(1.4)} ${f(3)}` }}>{sig.tag}</span>
          {big && <Dots n={sig.dots} k={k} />}
        </span>
      )}
      <span className="rank num" style={{ top: f(big ? 22 : 14), right: f(3), fontSize: f(big ? 7.4 : 6.8), padding: `0 ${f(2.4)}`, lineHeight: f(10) }}>{pad2(sig.rank)}</span>
    </button>
  );
});

export function Dots({ n, k, vertical }: { n: number; k: number; vertical?: boolean }) {
  return (
    <span className={`dots ${vertical ? "flex-col" : ""}`} style={{ gap: 2 * k }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} style={{ width: 2.5 * k, height: 2.5 * k, opacity: i < n ? 1 : 0.25 }} />
      ))}
    </span>
  );
}

function ProfileCanvas({ sig, w, h, k, pal, col }: { sig: Signal; w: number; h: number; k: number; pal: Palette; col: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const up = sig.dir > 0;
    const { rows, lo, hi, max } = sig.profile;
    if (!rows.length || !max) return;
    const Y = (p: number) => 2 + ((hi - p) / (hi - lo)) * (h - 4);
    const z = sig.zone;
    const za = z ? Math.max(1, Y(z.hi)) : 0;
    const zb = z ? Math.min(h - 1, Y(z.lo)) : 0;
    const band = z && zb > za;
    const mainC = up ? pal.green : pal.red;
    if (band) {
      ctx.fillStyle = rgba(mainC, pal.dark ? 0.32 : 0.2);
      ctx.fillRect(1, za, w - 2, zb - za);
    }
    const pitch = 3.55 * k;
    const n = Math.max(4, Math.floor((h - 4) / pitch));
    const th = pitch * 0.66;
    // The dominant side fills the card, the other keeps its true proportion to it.
    for (let i = 0; i < n; i++) {
      const y = 2 + ((i + 0.5) / n) * (h - 4);
      const idx = ((n - 1 - i) / (n - 1 || 1)) * (rows.length - 1);
      const a = rows[Math.floor(idx)];
      const b = rows[Math.min(rows.length - 1, Math.ceil(idx))];
      const m = idx - Math.floor(idx);
      const buy = (a.buy + (b.buy - a.buy) * m) / max;
      const sell = (a.sell + (b.sell - a.sell) * m) / max;
      const inZone = band && y >= za - 1 && y <= zb + 1;
      const bl = buy * w * 0.92;
      const sl = sell * w * 0.92;
      ctx.fillStyle = up ? rgba(inZone ? pal.greenHi : pal.green, inZone ? 0.88 : 0.74) : rgba(pal.barUp, 0.78);
      ctx.fillRect(1, y - th / 2, Math.min(bl, w - 2), th);
      const x = Math.max(1 + bl + 1, w - 1 - sl);
      ctx.fillStyle = up ? rgba(pal.dark ? (inZone ? "206,132,122" : "164,60,68") : pal.redLo, 0.82) : rgba(inZone ? pal.redHi : pal.red, inZone ? 0.86 : 0.76);
      if (w - 1 - x > 0) ctx.fillRect(x, y - th / 2, w - 1 - x, th);
    }
    if (band) {
      ctx.fillStyle = rgba(mainC, 0.95);
      ctx.fillRect(w - 2.4, za, 1.6, zb - za);
      ctx.strokeStyle = rgba(up ? pal.greenHi : pal.redHi, 0.6);
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(1, za);
      ctx.lineTo(w - 1, za);
      ctx.moveTo(1, zb);
      ctx.lineTo(w - 1, zb);
      ctx.stroke();
      ctx.fillStyle = rgba(pal.ink, 0.92);
      const tx = w * 0.17;
      ctx.fillRect(tx, za + 1, 1.2, Math.max(4, zb - za - 2));
      ctx.fillRect(tx - 1.8, (za + zb) / 2 - 0.5, 5, 1);
    }
    // Last price: dotted line and tag
    const ly = Math.max(6 * k, Math.min(h - 6 * k, Y(sig.ltp)));
    const showTag = col >= 3 && h > 46 * k;
    ctx.font = `600 ${7.4 * k}px ${MONO}`;
    const text = price(sig.ltp, sig.inst);
    const tw = showTag ? ctx.measureText(text).width + 6 * k : 0;
    ctx.strokeStyle = rgba(pal.ink, 0.9);
    ctx.lineWidth = 1;
    ctx.setLineDash([1.4, 1.5]);
    ctx.beginPath();
    ctx.moveTo(w * (showTag ? 0.36 : 0.12), ly);
    ctx.lineTo(w - tw - 3, ly);
    ctx.stroke();
    ctx.setLineDash([]);
    if (showTag) {
      const th2 = 10.5 * k;
      // The name plate covers the top of the card. A price up there gets its tag just below the plate.
      const big = col === 4;
      const plate = (h > (big ? 76 : 62) * k && w > 70 ? (big ? 52 : 43) : big ? 40 : 31) * k;
      const ty = Math.max(ly, Math.min(h - 6 * k, plate + th2 / 2));
      ctx.fillStyle = rgba(pal.tagBg, 0.96);
      ctx.beginPath();
      ctx.roundRect(w - tw - 3, ty - th2 / 2, tw, th2, 1.6);
      ctx.fill();
      ctx.fillStyle = rgba(pal.tagInk);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w - 3 - tw / 2, ty + 0.6);
    } else {
      ctx.fillStyle = rgba(pal.ink, 0.95);
      ctx.beginPath();
      ctx.moveTo(w - 5, ly);
      ctx.lineTo(w - 1, ly - 2.6);
      ctx.lineTo(w - 1, ly + 2.6);
      ctx.fill();
    }
  }, [sig, w, h, k, pal, col]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />;
}
