import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CUES, SCENES } from "../data3d/timeline";
import { project } from "../three/cameraPath";
import { FRONT, L3, STOPS } from "../three/layout";
import { stopReached } from "../three/Route";
import { clamp01, ease, fadeWindow, glass, GOLD, pop, SANS, SERIF, shadow } from "./style";

const S = (id: string) => SCENES.find((s) => s.id === id)!;

const Label: React.FC<{ children: React.ReactNode; size?: number; color?: string; serif?: boolean }> = ({ children, size = 26, color = "rgba(255,255,255,0.8)", serif }) => (
  <div style={{ fontFamily: serif ? SERIF : SANS, fontStyle: serif ? "italic" : "normal", fontWeight: serif ? 700 : 700, fontSize: size, color, letterSpacing: serif ? 0 : 4, textTransform: serif ? "none" : "uppercase", textShadow: shadow }}>{children}</div>
);

/** Semicircular speedometer-style gauge with a sweeping needle and a counting value. */
const Gauge: React.FC<{ value: number; max: number; unit: string; title: string; at: number; until: number; x: number; y: number; decimals?: number; ticks?: number }> = ({ value, max, unit, title, at, until, x, y, decimals = 0, ticks = 10 }) => {
  const f = useCurrentFrame();
  const vis = fadeWindow(f, at - 4, until, 10, 12);
  if (vis <= 0) return null;
  const sp = pop(f, at - 4);
  const sweep = ease(f, at, 34);
  const v = value * sweep;
  const R = 150;
  const a0 = Math.PI * 0.85, a1 = Math.PI * 2.15;
  const ang = a0 + (a1 - a0) * (v / max);
  const arc = (from: number, to: number) => {
    const p = (a: number) => [R + 22 + Math.cos(a) * R, R + 22 + Math.sin(a) * R];
    const [sx, sy] = p(from), [ex, ey] = p(to);
    return `M ${sx} ${sy} A ${R} ${R} 0 ${to - from > Math.PI ? 1 : 0} 1 ${ex} ${ey}`;
  };
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 380, padding: "18px 0 22px", ...glass, opacity: vis, transform: `scale(${0.85 + 0.15 * sp})`, transformOrigin: "left bottom", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <Label>{title}</Label>
      <svg width={344} height={270} viewBox="0 0 344 300" style={{ marginTop: 4 }}>
        <path d={arc(a0, a1)} stroke="rgba(255,255,255,0.15)" strokeWidth={18} fill="none" strokeLinecap="round" />
        <path d={arc(a0, Math.max(a0 + 0.001, ang))} stroke={GOLD} strokeWidth={18} fill="none" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 10px rgba(245,176,65,0.8))" }} />
        {Array.from({ length: ticks + 1 }).map((_, i) => {
          const a = a0 + ((a1 - a0) * i) / ticks;
          const c = R + 22;
          return <line key={i} x1={c + Math.cos(a) * (R - 26)} y1={c + Math.sin(a) * (R - 26)} x2={c + Math.cos(a) * (R - (i % 5 === 0 ? 46 : 36))} y2={c + Math.sin(a) * (R - (i % 5 === 0 ? 46 : 36))} stroke="rgba(255,255,255,0.55)" strokeWidth={i % 5 === 0 ? 4 : 2} />;
        })}
        <line x1={R + 22} y1={R + 22} x2={R + 22 + Math.cos(ang) * (R - 40)} y2={R + 22 + Math.sin(ang) * (R - 40)} stroke="#fff" strokeWidth={6} strokeLinecap="round" />
        <circle cx={R + 22} cy={R + 22} r={12} fill={GOLD} />
      </svg>
      <div style={{ marginTop: -96, display: "flex", alignItems: "baseline", gap: 10 }}>
        <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 84, color: "#fff", textShadow: shadow, fontVariantNumeric: "tabular-nums" }}>{v.toFixed(decimals)}</span>
        <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 30, color: GOLD, letterSpacing: 2 }}>{unit}</span>
      </div>
    </div>
  );
};

/** 1 : 1 ratio bars for dung and water. */
const RatioBars: React.FC = () => {
  const f = useCurrentFrame();
  const at = CUES.s2Water;
  const vis = fadeWindow(f, at - 4, CUES.s2Dark + 10, 10, 12);
  if (vis <= 0) return null;
  const sp = pop(f, at - 4);
  const a = ease(f, at, 24);
  const b = ease(f, CUES.s2Ratio - 8, 24);
  const bar = (label: string, fill: number, color: string) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
      <div style={{ width: 92, height: 250, borderRadius: 18, background: "rgba(255,255,255,0.12)", position: "relative", overflow: "hidden", border: "1.5px solid rgba(255,255,255,0.25)" }}>
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: `${fill * 100}%`, background: color, boxShadow: "inset 0 6px 14px rgba(255,255,255,0.25)" }} />
      </div>
      <Label size={24}>{label}</Label>
    </div>
  );
  return (
    <div style={{ position: "absolute", left: 70, top: 1130, padding: "26px 40px", ...glass, opacity: vis, transform: `scale(${0.85 + 0.15 * sp})`, transformOrigin: "left bottom", display: "flex", alignItems: "center", gap: 28 }}>
      {bar("Dung", a, "linear-gradient(180deg,#9b7646,#5b4022)")}
      <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 700, fontSize: 96, color: GOLD, opacity: b, textShadow: "0 0 24px rgba(245,176,65,0.5)" }}>1:1</div>
      {bar("Water", b, "linear-gradient(180deg,#7cc4ff,#2f7fd0)")}
    </div>
  );
};

/** Vertical depth ruler anchored to the digester in 3D (projected each frame): 0 → 8 FT. */
const DepthBar: React.FC = () => {
  const f = useCurrentFrame();
  const at = CUES.s3Under - 18;
  const vis = fadeWindow(f, at, S("s3").endFrame - 4, 10, 12);
  if (vis <= 0) return null;
  const xw = L3.dig.x - (L3.dig.r + L3.dig.wall) - 0.55;
  const top = project(f, [xw, 0, FRONT + 0.05]);
  const bot = project(f, [xw, L3.dig.wellBottom, FRONT + 0.05]);
  const grow = ease(f, at + 4, 30);
  const h = (bot.y - top.y) * grow;
  const ft = 8 * grow;
  const x = Math.max(70, Math.min(860, top.x - 30));
  return (
    <div style={{ position: "absolute", left: x, top: top.y, opacity: vis }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 10, height: h, borderRadius: 5, background: `linear-gradient(180deg, ${GOLD}, #f08a24)`, boxShadow: "0 0 18px rgba(245,176,65,0.8)" }} />
      {Array.from({ length: 9 }).map((_, i) => {
        const y = ((bot.y - top.y) * i) / 8;
        if (y > h + 1) return null;
        return <div key={i} style={{ position: "absolute", left: -10, top: y - 2, width: i % 4 === 0 ? 34 : 22, height: 4, background: "rgba(255,255,255,0.85)", borderRadius: 2 }} />;
      })}
      <div style={{ position: "absolute", left: 40, top: h - 64, whiteSpace: "nowrap", display: "flex", alignItems: "baseline", gap: 8, padding: "6px 18px", ...glass, borderRadius: 18 }}>
        <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 64, color: "#fff", fontVariantNumeric: "tabular-nums" }}>{ft.toFixed(0)}</span>
        <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 28, color: GOLD, letterSpacing: 2 }}>FT DEEP</span>
      </div>
    </div>
  );
};

/** Floating world-anchored chip (e.g. "CH₄ METHANE"). */
const WorldChip: React.FC<{ at: number; until: number; world: [number, number, number]; text: string; sub?: string; dx?: number; dy?: number }> = ({ at, until, world, text, sub, dx = 0, dy = -40 }) => {
  const f = useCurrentFrame();
  const vis = fadeWindow(f, at - 3, until, 8, 10);
  if (vis <= 0) return null;
  const p = project(f, world);
  if (!p.visible) return null;
  const sp = pop(f, at - 3);
  const x = Math.max(230, Math.min(780, p.x + dx));
  const top = Math.max(760, Math.min(1420, p.y + dy));
  return (
    <div style={{ position: "absolute", left: x, top, transform: `translate(-50%, -100%) scale(${0.7 + 0.3 * sp})`, opacity: vis, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ padding: "10px 24px", ...glass, borderRadius: 40, whiteSpace: "nowrap", display: "flex", alignItems: "baseline", gap: 12 }}>
        <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 36, color: GOLD, letterSpacing: 3 }}>{text}</span>
        {sub && <span style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 600, fontSize: 30, color: "#fff" }}>{sub}</span>}
      </div>
      <div style={{ width: 3, height: Math.max(0, p.y - top - 6), background: `linear-gradient(180deg, ${GOLD}, rgba(245,176,65,0))` }} />
    </div>
  );
};

/** Numbered glowing pin labels projected from the 3D pins (shown on wide shots). */
const PinLabels: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <>
      {STOPS.map((s, i) => {
        const p = project(f, [s[0], 2.25, s[2]]);
        if (!p.visible || p.y < 280 || p.y > 1700 || p.x < 30 || p.x > 1050) return null;
        const pf = project(f, [s[0], 0, s[2]]);
        const px = Math.abs(pf.y - p.y); // apparent pin height in px → only label pins seen from afar
        const vis = clamp01((260 - px) / 80) * clamp01((px - 30) / 20);
        if (vis <= 0.02) return null;
        const on = stopReached(f, i);
        const size = 54;
        return (
          <div key={i} style={{ position: "absolute", left: p.x - size / 2, top: p.y - size - 6, width: size, height: size, borderRadius: size / 2, background: on ? GOLD : "rgba(20,26,38,0.85)", border: `3px solid ${on ? "#fff3d6" : GOLD}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontWeight: 800, fontSize: 28, color: on ? INKC : GOLD, boxShadow: on ? "0 0 26px rgba(245,176,65,0.9)" : "0 4px 10px rgba(0,0,0,0.5)", opacity: vis }}>
            {i + 1}
          </div>
        );
      })}
    </>
  );
};
const INKC = "#1b1408";

/** Mini route map: 5 numbered stops on a stylised path, lighting up as they are reached; loop arrow at the end. */
const RouteMap: React.FC<{ at: number; until: number; loop: number }> = ({ at, until, loop }) => {
  const f = useCurrentFrame();
  const vis = fadeWindow(f, at - 4, until, 12, 10);
  if (vis <= 0) return null;
  const sp = pop(f, at - 4);
  const pts = [
    [60, 150],
    [180, 70],
    [300, 150],
    [420, 70],
    [540, 150],
  ];
  const d = `M ${pts.map((p) => p.join(" ")).join(" L ")}`;
  const len = 4 * Math.hypot(120, 80);
  const draw = ease(f, at, 40);
  const loopT = ease(f, loop, 26);
  const names = ["Cowshed", "Tank", "Digester", "Kitchen", "Fields"];
  return (
    <div style={{ position: "absolute", left: 70, top: 1190, width: 680, height: 300, ...glass, opacity: vis, transform: `scale(${0.88 + 0.12 * sp})`, transformOrigin: "left bottom" }}>
      <div style={{ position: "absolute", left: 30, top: 18 }}>
        <Label size={22}>Route · 5 stops</Label>
      </div>
      <svg width={680} height={300} viewBox="0 0 600 260" style={{ position: "absolute", left: 0, top: 20 }}>
        <path d={d} stroke="rgba(255,255,255,0.18)" strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} stroke={GOLD} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} style={{ filter: "drop-shadow(0 0 8px rgba(245,176,65,0.9))" }} />
        {/* loop return arc */}
        <path d="M 540 150 C 560 250, 40 250, 60 150" stroke={GOLD} strokeWidth={5} fill="none" strokeDasharray="14 12" opacity={loopT} strokeDashoffset={-f * 1.2} />
        {pts.map(([x, y], i) => {
          const on = draw >= i / 4 - 0.001;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={on ? 26 : 22} fill={on ? GOLD : "rgba(20,26,38,0.9)"} stroke={on ? "#fff3d6" : GOLD} strokeWidth={3} style={{ filter: on ? "drop-shadow(0 0 10px rgba(245,176,65,0.95))" : "none" }} />
              <text x={x} y={y + 9} textAnchor="middle" fontFamily="Inter" fontWeight={800} fontSize={26} fill={on ? INKC : GOLD}>{i + 1}</text>
              <text x={x} y={y + (y < 100 ? -38 : 50)} textAnchor="middle" fontFamily="Inter" fontWeight={700} fontSize={17} fill="rgba(255,255,255,0.85)" letterSpacing={1.5}>{names[i].toUpperCase()}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const Widgets3D: React.FC = () => {
  const s4 = S("s4");
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <PinLabels />
      {/* NO.1: 25 kg/day weight gauge */}
      <Gauge title="Dung per day" value={25} max={30} unit="KG" at={CUES.s1Kg} until={CUES.s1Fuel - 6} x={70} y={1130} />
      <WorldChip at={CUES.s1Fuel} until={S("s1").endFrame} world={[L3.heap.x, 0.9, L3.heap.z]} text="FREE FUEL" sub="not waste" dy={-70} />
      {/* NO.2: 1:1 ratio */}
      <RatioBars />
      {/* NO.3: depth ruler + methane chip */}
      <DepthBar />
      <WorldChip at={CUES.s3Bact} until={CUES.s3Methane - 4} world={[0.35, -2.0, FRONT + 0.1]} text="BACTERIA" sub="no oxygen" dy={-190} />
      <WorldChip at={CUES.s3Methane} until={S("s3").endFrame - 2} world={[0, -0.9, FRONT + 0.1]} text="CH₄" sub="methane gas" dy={-170} />
      {/* NO.4: cooking-hours gauge */}
      <WorldChip at={CUES.s4Flame} until={CUES.s4Hours - 2} world={[L3.stove.x, L3.stove.y + 0.22, L3.stove.z]} text="BLUE FLAME" sub="clean burn" dy={-120} />
      <Gauge title="Cooking per day" value={2} max={3} unit="HRS" at={CUES.s4Hours} until={s4.endFrame - 2} x={70} y={1130} decimals={1} ticks={6} />
      {/* NO.5 + CTA: route map */}
      <WorldChip at={CUES.s5Fert} until={CUES.s5Fodder - 4} world={[L3.field.x - 2, 0.3, L3.field.z + 2]} text="FERTILIZER" sub="from slurry" dy={-120} />
      <RouteMap at={CUES.s5Loop - 30} until={S("cta").startFrame + 40} loop={CUES.s5Loop} />
    </AbsoluteFill>
  );
};

