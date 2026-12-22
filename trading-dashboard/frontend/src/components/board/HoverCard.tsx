"use client";
import type { Signal } from "@/lib/types";
import { compact, money, pct, price, signed } from "@/lib/format";
import { MiniChart } from "./MiniChart";
import { Monogram } from "./Monogram";
import { Dots } from "./PickCard";
import type { Geo } from "./geometry";
import type { Palette } from "./palette";

/** Detail popup that follows the hovered instrument. Picks get a chart, the rest get the summary. */
export function HoverCard({ sig, geo, pal, simulated }: { sig: Signal; geo: Geo; pal: Palette; simulated: boolean }) {
  const up = sig.dir > 0;
  const k = Math.max(0.92, Math.min(1.3, geo.k));
  const slot = geo.cards.find((c) => c.sig.id === sig.id);
  const wide = Boolean(slot);
  const W = (wide ? 330 : 236) * k;
  const H = (wide ? 334 : 122) * k;
  let left: number;
  let top: number;
  if (slot) {
    left = Math.max(8, Math.min(geo.w - W - 8, slot.x + slot.w - W));
    top = up ? slot.y + slot.h + 6 : slot.y - H - 6;
    if (top + H > geo.h - 4) top = Math.max(4, slot.y - H - 6);
    if (top < 4) top = Math.min(geo.h - H - 4, slot.y + slot.h + 6);
    if (top < slot.y + slot.h && top + H > slot.y) {
      // No room above or below, so sit beside the card instead.
      left = slot.x - W - 8;
      top = Math.max(4, Math.min(geo.h - H - 4, slot.y));
    }
  } else {
    const y = geo.rowY(sig);
    left = geo.spine.x1 + 12;
    top = Math.max(4, Math.min(geo.h - H - 4, y < geo.zeroY ? y + 12 : y - H - 12));
  }
  const f = (n: number) => `${n * k}px`;
  const z = sig.zone;
  const lv = (n: number) => price(n, sig.inst);
  const stop = up ? "S" : "R";
  const tgt = up ? "R" : "S";
  const side = up ? "BULLISH" : "BEARISH";
  const vwapSide = sig.ltp >= sig.vwap ? "▲ above VWAP" : "▼ below VWAP";
  return (
    <div className={`hovercard ${up ? "is-bull" : "is-bear"}`} style={{ left, top, width: W, height: H, borderRadius: f(5), padding: `${f(9)} ${f(11)}` }} role="status">
      <div className="flex items-center" style={{ gap: f(7) }}>
        <Monogram inst={sig.inst} size={(wide ? 24 : 18) * k} />
        <div className="min-w-0 flex-1">
          <div className="tk truncate" style={{ fontSize: f(wide ? 14.5 : 12.5), lineHeight: 1 }}>{sig.inst.symbol}</div>
          <div className="sub2 truncate" style={{ fontSize: f(7.8), lineHeight: 1.35 }}>{sig.inst.name.toUpperCase()} · {sig.inst.sector}{simulated && <span className="simchip"> SIMULATED</span>}</div>
        </div>
        <Spark sig={sig} w={(wide ? 78 : 54) * k} h={(wide ? 20 : 14) * k} />
      </div>
      <div className="rule" style={{ margin: `${f(wide ? 6 : 5)} 0` }} />
      <div className="num flex justify-between" style={{ fontSize: f(9.6), fontWeight: 700 }}>
        <span>{money(sig.ltp, sig.inst)}</span>
        <span className="tint">{pct(sig.pct)} · {signed(sig.chg, sig.inst.decimals)}</span>
      </div>
      {wide && z ? (
        <>
          <div className="grid2 num" style={{ fontSize: f(8.5), lineHeight: f(14.6), marginTop: f(2) }}>
            <div className="colA" style={{ paddingRight: f(7) }}>
              <Row k="RANK" v={`p${sig.pctile.toFixed(1)} · #${sig.rank}/${sig.sideCount}`} />
              {sig.oiPct !== null ? <Row k="OI" v={`${signed(sig.oiPct, 1)}% · ${sig.tag}`} /> : <Row k="FLOW" v={sig.tag} />}
              <Row k="VWAP" v={lv(sig.vwap)} />
              <Row k={`Z/${stop}1`} v={<>{lv(z.mid)} · <b className="amber">{lv(z.stop)}</b></>} />
              <Row k="R:R" v={`1:${sig.rr.toFixed(1)}`} />
            </div>
            <div style={{ paddingLeft: f(7) }}>
              <Row k="CONV" v={<span className="inline-flex items-center" style={{ gap: f(4) }}>{sig.conv} <Dots n={sig.dots} k={k * 1.3} /></span>} />
              <Row k="Δ" v={`${compact(sig.delta, sig.inst.currency, true)} · ${vwapSide}`} />
              <Row k="OB" v={`${lv(z.lo)}–${lv(z.hi)}`} />
              <Row k={`${tgt}1/${tgt}2`} v={<span className="tint">{lv(z.t1)} · {lv(z.t2)}</span>} />
              <Row k="RULE" v={<b>PICK · {side} #{sig.rank}</b>} />
            </div>
          </div>
          <div style={{ marginTop: f(4) }}>
            <MiniChart sig={sig} pal={pal} w={W - 22 * k - 2} h={H - (wide ? 144 : 0) * k} k={k} variant="popup" />
          </div>
        </>
      ) : (
        <div className="num" style={{ fontSize: f(8.3), lineHeight: f(13.4), marginTop: f(1) }}>
          <Row k="RANK" v={`p${sig.pctile.toFixed(1)} · #${sig.rank}/${sig.sideCount}`} />
          {sig.oiPct !== null ? <Row k="OI" v={`${signed(sig.oiPct, 1)}% · ${sig.tag}`} /> : <Row k="FLOW" v={sig.tag} />}
          <Row k="Δ" v={`${compact(sig.delta, sig.inst.currency, true)} · ${vwapSide} ${lv(sig.vwap)}`} />
          <Row k="RULE" v={sig.pick ? `PICK · ${side} #${sig.rank}` : "below cut · no signal"} />
        </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 whitespace-nowrap">
      <span className="rk">{k}</span>
      <span>{v}</span>
    </div>
  );
}

export function Spark({ sig, w, h }: { sig: Signal; w: number; h: number }) {
  const c = sig.candles;
  let lo = Infinity;
  let hi = -Infinity;
  for (const k of c) {
    lo = Math.min(lo, k.c);
    hi = Math.max(hi, k.c);
  }
  const pts = c.map((k, i) => `${((i / Math.max(1, c.length - 1)) * w).toFixed(1)},${(h - 2 - ((k.c - lo) / (hi - lo || 1)) * (h - 4)).toFixed(1)}`);
  const up = sig.pct >= 0;
  return (
    <svg width={w} height={h} className={up ? "spark-up" : "spark-dn"} aria-hidden>
      <polygon points={`0,${up ? h : 0} ${pts.join(" ")} ${w},${up ? h : 0}`} className="fill" />
      <polyline points={pts.join(" ")} className="line" />
    </svg>
  );
}
