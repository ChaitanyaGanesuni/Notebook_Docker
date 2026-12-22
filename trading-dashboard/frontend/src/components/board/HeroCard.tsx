"use client";
import { memo, useEffect, useState } from "react";
import type { Signal } from "@/lib/types";
import { compact, money, pct, price, signed } from "@/lib/format";
import { useUi } from "@/lib/store/ui";
import { Monogram } from "./Monogram";
import { MiniChart } from "./MiniChart";
import { Dots } from "./PickCard";
import type { Palette } from "./palette";

interface Props {
  sig: Signal;
  w: number;
  h: number;
  k: number;
  primary: boolean;
  pal: Palette;
  chart: boolean;
  /** Milliseconds before this card appears during the opening animation. */
  delay: number | null;
  style?: React.CSSProperties;
}

export const HeroCard = memo(function HeroCard({ sig, w, h, k, primary, pal, chart, delay, style }: Props) {
  const up = sig.dir > 0;
  const f = (n: number) => `${n * k}px`;
  const shown = useCountUp(sig.pct, delay);
  const z = sig.zone;
  const split = Math.min(w * 0.385, 168 * k);
  const chartW = Math.max(60, w - split - 8 * k);
  const chartH = primary ? h - 47 * k : h - 25 * k;
  const stop = up ? "S" : "R";
  const tgt = up ? "R" : "S";
  const lv = (n: number) => price(n, sig.inst);
  const wide = w > 300;
  return (
    <button
      type="button"
      data-id={sig.id}
      className={`hero ${up ? "is-bull" : "is-bear"} ${primary ? "is-primary" : ""} ${delay !== null ? "intro-hero" : ""}`}
      style={{ ...style, width: w, height: h, borderRadius: f(6), animationDelay: delay !== null ? `${delay}ms` : undefined }}
      onPointerEnter={(e) => e.pointerType !== "touch" && useUi.getState().set({ hover: sig.id })}
      onPointerLeave={() => useUi.getState().set({ hover: null })}
      onClick={() => useUi.getState().set({ open: sig.id, hover: null })}
      aria-label={`${sig.inst.symbol} ${sig.inst.name}, ${up ? "bullish" : "bearish"}, conviction ${sig.conv}, ${pct(sig.pct)}, last price ${lv(sig.ltp)}${z ? `, zone ${lv(z.lo)} to ${lv(z.hi)}, reward to risk ${sig.rr.toFixed(1)}` : ""}`}
    >
      <span className="ruler" style={{ width: f(16) }} aria-hidden />
      {chart && (
        <span className="hero-chart" style={{ left: split, top: f(primary ? 6 : 5), width: chartW, height: chartH }}>
          <MiniChart sig={sig} pal={pal} w={chartW} h={chartH} k={k} variant={primary ? "hero" : "heroSmall"} />
          <span className="flowbox" style={{ left: f(20), top: f(3), padding: f(2.5), fontSize: f(7.4) }}>
            <span className="flowtag" style={{ fontSize: f(6.9), padding: `${f(1.2)} ${f(3)}` }}>{sig.tag}</span>
            <span className="num block whitespace-nowrap" style={{ marginTop: f(1.5) }}>
              {sig.oiPct !== null && <>OI {signed(sig.oiPct, 1)}% · </>}Δ {compact(sig.delta, sig.inst.currency, true)}
            </span>
          </span>
        </span>
      )}
      <span className="hero-main" style={{ left: f(21), top: f(primary ? 9 : 8), width: split - 24 * k }}>
        <span className="flex items-center" style={{ gap: f(6) }}>
          <Monogram inst={sig.inst} size={(primary ? 21 : 15) * k} />
          <span className="min-w-0">
            <span className="tk block truncate" style={{ fontSize: f(primary ? 18.6 : 15.4), lineHeight: 0.98 }}>{sig.inst.symbol}</span>
            {primary && <span className="sub block truncate" style={{ fontSize: f(6.9), lineHeight: 1.2 }}>{sig.inst.name} · {sig.inst.sector}</span>}
          </span>
        </span>
        <span className="flex items-center" style={{ gap: f(5.5), marginTop: f(primary ? 4 : 6) }}>
          <span className="pill" style={{ fontSize: f(primary ? 9.6 : 8.6), height: f(primary ? 18.5 : 17), width: f(primary ? 68 : 62), borderRadius: f(2.5) }}>{up ? "BULLISH" : "BEARISH"}</span>
          <Ring value={sig.conv} size={(primary ? 25 : 20) * k} />
          <Dots n={sig.dots} k={k} vertical />
        </span>
      </span>
      {primary ? (
        <>
          <span className="hero-pct num" style={{ left: f(20), top: f(64.5), fontSize: f(29), lineHeight: 1 }}>{pct(shown)}</span>
          <span className="num hero-px" style={{ left: f(21), top: f(94), fontSize: f(9.1), gap: f(5) }}>
            <b>{money(sig.ltp, sig.inst)}</b>
            <span className="tint">{signed(sig.chg, sig.inst.decimals)}</span>
            <span className="pbox" style={{ fontSize: f(7.4), padding: `0 ${f(3)}` }}>P{sig.pctile.toFixed(1)}</span>
          </span>
          {z && (
            <span className="levels" style={{ left: f(21), right: f(8), bottom: f(13.5) }}>
              <Level k={k} label={up ? "SUPPORT 1" : "RESISTANCE 1"} value={lv(z.stop)} tone="amber" />
              <Level k={k} label="ZONE" value={`${lv(z.lo)}–${lv(z.hi)}`} />
              <Level k={k} label={up ? "RESISTANCE 1" : "SUPPORT 1"} value={lv(z.t1)} tone="tint" />
              {wide && <Level k={k} label={up ? "RESISTANCE 2" : "SUPPORT 2"} value={lv(z.t2)} tone="tint" />}
              <Level k={k} label={`RISK ${sig.riskPct.toFixed(2)}%`} value={`1:${sig.rr.toFixed(1)}`} end />
            </span>
          )}
          {z && <LevelBar sig={sig} k={k} />}
        </>
      ) : (
        <>
          <span className="num hero-px" style={{ left: f(21), bottom: f(22), fontSize: f(8.8), gap: f(5) }}>
            <span className="hero-pct2" style={{ fontSize: f(17.6), lineHeight: 1 }}>{pct(shown)}</span>
            <span style={{ lineHeight: 1.15 }}>
              <b className="block">{money(sig.ltp, sig.inst)}</b>
              <span className="tint block" style={{ fontSize: f(7.8) }}>{signed(sig.chg, sig.inst.decimals)}</span>
            </span>
          </span>
          {z && (
            <span className="num minirow" style={{ left: f(21), right: f(10), bottom: f(6), fontSize: f(8.2) }}>
              <span><i>{sig.ltp >= 1000 ? "Z" : "ZONE"}</i> {lv(z.lo)}–{lv(z.hi)}</span>
              <span className="amber"><i>{stop}1</i> {lv(z.stop)}</span>
              <span><i>{tgt}1</i> {lv(z.t1)}</span>
              {wide && <span><i>{tgt}2</i> {lv(z.t2)}</span>}
              {w > 250 && <span><i>R:R</i> 1:{sig.rr.toFixed(1)}</span>}
            </span>
          )}
        </>
      )}
    </button>
  );
});

function Level({ k, label, value, tone, end }: { k: number; label: string; value: string; tone?: "amber" | "tint"; end?: boolean }) {
  return (
    <span className={`${tone ?? ""} ${end ? "text-right" : ""}`}>
      <span className="lbl block" style={{ fontSize: 6.7 * k, lineHeight: 1.3 }}>{label}</span>
      <span className="num block" style={{ fontSize: 10 * k, fontWeight: 700, lineHeight: 1.15 }}>{value}</span>
    </span>
  );
}

/** Stop, zone and second target on one track, with the last price marked. */
function LevelBar({ sig, k }: { sig: Signal; k: number }) {
  const z = sig.zone!;
  const span = z.t2 - z.stop || 1;
  const at = (p: number) => Math.max(0, Math.min(100, ((p - z.stop) / span) * 100));
  const a = at(z.dir > 0 ? z.lo : z.hi);
  const b = at(z.dir > 0 ? z.hi : z.lo);
  return (
    <span className="lvlbar" style={{ left: 21 * k, right: 8 * k, bottom: 7 * k, height: 3.4 * k }} aria-hidden>
      <i className="stop" style={{ left: 0, width: `${a}%` }} />
      <i className="zone" style={{ left: `${a}%`, width: `${Math.max(1, b - a)}%` }} />
      <i className="reach" style={{ left: `${b}%`, right: 0 }} />
      <i className="mark" style={{ left: `${at(sig.ltp)}%`, height: 8 * k, top: -2.5 * k }} />
      <i className="tick" style={{ left: `${at(z.t1)}%`, height: 7 * k, top: -2 * k }} />
    </span>
  );
}

export function Ring({ value, size }: { value: number; size: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <span className="conv-ring" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden>
        <circle cx="18" cy="18" r={r} className="ring-bg" />
        <circle cx="18" cy="18" r={r} className="ring-fg" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 18 18)" />
      </svg>
      <span className="num">{value}</span>
    </span>
  );
}

/** Counts up once when the card enters, then follows the live value. */
function useCountUp(value: number, delay: number | null): number {
  const [p, setP] = useState(delay === null ? 1 : 0);
  useEffect(() => {
    if (delay === null) return;
    let raf = 0;
    const t0 = performance.now() + delay + 60;
    const loop = (t: number) => {
      const q = Math.max(0, Math.min(1, (t - t0) / 520));
      setP(1 - Math.pow(1 - q, 3));
      if (q < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [delay]);
  return value * (delay === null ? 1 : p);
}
