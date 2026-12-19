import React from "react";
import { useCurrentFrame } from "remotion";
import { COLORS, LAYOUT, WORLD, rand } from "./constants";

const OUT = { stroke: COLORS.ink, strokeWidth: 4, strokeLinejoin: "round" as const };
const G = WORLD.ground;
const D = LAYOUT.digester;

export const DIGESTER_PATH = `M ${D.left} 2250 C ${D.left} 2060 ${D.cx - 220} ${D.top} ${D.cx} ${D.top} C ${D.cx + 220} ${D.top} ${D.right} 2060 ${D.right} 2250 L ${D.right} 2640 Q ${D.right} ${D.bottom} ${D.right - 100} ${D.bottom} L ${D.left + 100} ${D.bottom} Q ${D.left} ${D.bottom} ${D.left} 2640 Z`;
export const INLET_PIPE = { x1: LAYOUT.inlet.x, y1: G - 4, x2: D.left + 70, y2: 2560 };
export const OUTLET_PIPE = { x1: D.right - 70, y1: 2580, x2: LAYOUT.outlet.x0 + 70, y2: LAYOUT.outlet.bottom - 10 };
export const GAS_PIPE = `M ${D.cx} ${D.top + 4} L ${D.cx} 1770 L 1650 1770 L 1650 1610 L 1700 1610 L 1700 1580`;

const BACTERIA = Array.from({ length: 10 }).map((_, i) => ({
  x: D.left + 110 + (i % 5) * 125 + (Math.floor(i / 5) % 2) * 55,
  y: 2440 + Math.floor(i / 5) * 140 + rand(i) * 30,
  r: 30 + rand(i + 5) * 10,
}));

const Pipe: React.FC<{ x1: number; y1: number; x2: number; y2: number; w?: number; flow: number; flowColor: string }> = ({ x1, y1, x2, y2, w = 44, flow, flowColor }) => {
  const f = useCurrentFrame();
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={COLORS.ink} strokeWidth={w + 8} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={COLORS.pipe} strokeWidth={w} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#c6cdd1" strokeWidth={w * 0.25} strokeLinecap="round" transform="translate(-8 0)" />
      {flow > 0.01 && (
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={flowColor} strokeWidth={w * 0.55} strokeLinecap="round" strokeDasharray="34 26" strokeDashoffset={-f * 7} opacity={flow} />
      )}
    </g>
  );
};

export interface DigesterState {
  reveal: number; // outline glow
  inletFill: number; // mix visible in inlet tank
  inFlow: number; // slurry travelling down inlet pipe
  outFlow: number; // slurry pushed up outlet pipe
  outletLevel: number; // 0..1
  bacteria: number; // 0..1 visible
  happy: number; // 0..1 mood
  bubbles: number; // 0..1 biogas bubbles
  gasFill: number; // 0..1 gas layer in dome
  gasFlow: number; // 0..1 gas moving in pipe
  channel: number; // 0..1 slurry flowing to field
}

export const Digester: React.FC<{ s: DigesterState }> = ({ s }) => {
  const f = useCurrentFrame();
  const gasBottom = D.top + s.gasFill * (D.slurryLevel - D.top - 6);
  const { x0: ox0, x1: ox1, bottom: ob } = LAYOUT.outlet;
  const outletY = ob - 20 - s.outletLevel * (ob - G - 40);
  return (
    <g>
      <defs>
        <clipPath id="digClip">
          <path d={DIGESTER_PATH} />
        </clipPath>
        <linearGradient id="gasG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff4a3" stopOpacity={0.95} />
          <stop offset="1" stopColor="#ffd84d" stopOpacity={0.55} />
        </linearGradient>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
      </defs>

      {/* excavation shadow */}
      <path d={DIGESTER_PATH} fill="#5b2f14" opacity={0.35} transform="translate(0 18) scale(1.03)" style={{ transformOrigin: `${D.cx}px 2350px` }} />

      {/* pipes behind the vessel */}
      <Pipe {...INLET_PIPE} flow={s.inFlow} flowColor="#7b6430" />
      <Pipe {...OUTLET_PIPE} flow={s.outFlow} flowColor="#6d5b2c" />

      {/* vessel interior */}
      <g clipPath="url(#digClip)">
        <rect x={D.left} y={D.top} width={D.right - D.left} height={D.bottom - D.top} fill="#efe6d3" />
        <rect x={D.left} y={D.top} width={D.right - D.left} height={Math.max(0, gasBottom - D.top)} fill="url(#gasG)" opacity={Math.min(1, s.gasFill * 1.6)} />
        <path
          d={`M ${D.left} ${D.slurryLevel} ${Array.from({ length: 12 })
            .map((_, i) => `q 30 ${Math.sin(f / 8 + i) * 8} 60 0`)
            .join(" ")} L ${D.right} ${D.bottom} L ${D.left} ${D.bottom} Z`}
          fill={COLORS.slurry}
        />
        {Array.from({ length: 40 }).map((_, i) => (
          <circle key={i} cx={D.left + rand(i + 300) * (D.right - D.left)} cy={D.slurryLevel + 30 + rand(i + 400) * 380} r={4 + rand(i) * 6} fill={COLORS.slurryDark} opacity={0.7} />
        ))}
        {/* bubbles */}
        {s.bubbles > 0.01 &&
          Array.from({ length: 22 }).map((_, i) => {
            const period = 50 + (i % 5) * 9;
            const t = ((f + i * 23) % period) / period;
            const bx = D.left + 90 + rand(i + 50) * (D.right - D.left - 180) + Math.sin(t * 7 + i) * 10;
            const by = 2700 - t * (2700 - Math.max(D.top + 60, gasBottom - 20));
            return <circle key={i} cx={bx} cy={by} r={(7 + (i % 4) * 4) * s.bubbles} fill="#fff6c9" stroke="#c9a531" strokeWidth={3} opacity={Math.sin(Math.PI * t)} />;
          })}
        {/* bacteria */}
        {s.bacteria > 0.01 &&
          BACTERIA.map((b, i) => {
            const k = Math.max(0, Math.min(1, s.bacteria * 1.6 - i * 0.06));
            const bounce = s.happy * Math.abs(Math.sin(f / 6 + i)) * 16;
            const col = s.happy > 0.5 ? "#59cf4e" : "#9aa3ad";
            const sad = 1 - s.happy;
            return (
              <g key={i} transform={`translate(${b.x} ${b.y - bounce}) scale(${k}) rotate(${Math.sin(f / 14 + i) * 8})`}>
                {Array.from({ length: 8 }).map((_, c) => (
                  <line key={c} x1={0} y1={0} x2={Math.cos((c / 8) * Math.PI * 2) * (b.r + 12)} y2={Math.sin((c / 8) * Math.PI * 2) * (b.r + 12)} stroke={COLORS.ink} strokeWidth={4} />
                ))}
                <ellipse cx={0} cy={0} rx={b.r * 1.15} ry={b.r} fill={col} {...OUT} />
                <circle cx={-10} cy={-6} r={5} fill={COLORS.ink} />
                <circle cx={10} cy={-6} r={5} fill={COLORS.ink} />
                <path d={`M -12 ${10} Q 0 ${10 + (s.happy - sad) * 12} 12 ${10}`} stroke={COLORS.ink} strokeWidth={4} fill="none" strokeLinecap="round" />
                {sad > 0.5 && <path d="M -18 -16 l 10 4 M 18 -16 l -10 4" stroke={COLORS.ink} strokeWidth={3} />}
              </g>
            );
          })}
      </g>

      {/* brick shell */}
      <path d={DIGESTER_PATH} fill="none" stroke={COLORS.ink} strokeWidth={54} />
      <path d={DIGESTER_PATH} fill="none" stroke={COLORS.brick} strokeWidth={44} />
      <path d={DIGESTER_PATH} fill="none" stroke={COLORS.mortar} strokeWidth={44} strokeDasharray="4 46" />
      <path d={DIGESTER_PATH} fill="none" stroke={COLORS.mortar} strokeWidth={3} transform="translate(0 0)" opacity={0.8} />
      {s.reveal > 0.01 && (
        <path d={DIGESTER_PATH} fill="none" stroke="#fff27a" strokeWidth={34} opacity={s.reveal * 0.9} filter="url(#glow)" />
      )}

      {/* inlet tank (above ground) */}
      <g>
        <rect x={LAYOUT.inlet.x - 90} y={LAYOUT.inlet.top} width={180} height={G - LAYOUT.inlet.top + 6} fill={COLORS.brick} {...OUT} />
        {Array.from({ length: 4 }).map((_, r) => (
          <path key={r} d={`M ${LAYOUT.inlet.x - 90} ${LAYOUT.inlet.top + 26 + r * 26} h 180`} stroke={COLORS.mortar} strokeWidth={3} />
        ))}
        <rect x={LAYOUT.inlet.x - 74} y={LAYOUT.inlet.top + 8} width={148} height={26} fill={s.inletFill > 0.01 ? "#7b6430" : "#3a2a1d"} {...OUT} />
        <rect x={LAYOUT.inlet.x - 100} y={LAYOUT.inlet.top - 10} width={200} height={20} rx={4} fill="#d9d2c3" {...OUT} />
      </g>

      {/* outlet tank (sunken) */}
      <g>
        <rect x={ox0} y={G - 6} width={ox1 - ox0} height={ob - G + 6} fill="#e9dfc9" {...OUT} />
        <rect x={ox0 + 12} y={outletY} width={ox1 - ox0 - 24} height={ob - 12 - outletY} fill={COLORS.slurry} />
        <path d={`M ${ox0 + 12} ${outletY} ${Array.from({ length: 6 }).map((_, i) => `q 18 ${Math.sin(f / 7 + i) * 6} 36 0`).join(" ")}`} stroke="#8a7440" strokeWidth={5} fill="none" />
        <rect x={ox0} y={G - 6} width={ox1 - ox0} height={ob - G + 6} fill="none" stroke={COLORS.brick} strokeWidth={22} />
        <rect x={ox0 - 14} y={G - 18} width={ox1 - ox0 + 28} height={22} rx={4} fill="#d9d2c3" {...OUT} />
      </g>

      {/* overflow channel to the field */}
      <path d={`M ${ox1 + 6} ${G + 2} C 2340 ${G + 4} 2380 ${G - 6} ${LAYOUT.field.x0 + 40} ${G - 10} L ${LAYOUT.field.x1} ${G - 10}`} stroke="#5d4a22" strokeWidth={18} fill="none" strokeLinecap="round" />
      {s.channel > 0.01 && (
        <path
          d={`M ${ox1 + 6} ${G + 2} C 2340 ${G + 4} 2380 ${G - 6} ${LAYOUT.field.x0 + 40} ${G - 10} L ${LAYOUT.field.x1} ${G - 10}`}
          stroke="#8f7a3e"
          strokeWidth={12}
          fill="none"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${s.channel} 2`}
        />
      )}

      {/* gas pipe up to the kitchen */}
      <path d={GAS_PIPE} fill="none" stroke={COLORS.ink} strokeWidth={22} strokeLinejoin="round" />
      <path d={GAS_PIPE} fill="none" stroke={COLORS.gasPipe} strokeWidth={14} strokeLinejoin="round" />
      {s.gasFlow > 0.01 && (
        <path d={GAS_PIPE} fill="none" stroke="#fffbe0" strokeWidth={8} strokeDasharray="18 22" strokeDashoffset={-f * 6} opacity={s.gasFlow} strokeLinejoin="round" />
      )}
      <g transform={`translate(${D.cx} 1735)`}>
        <rect x={-20} y={-14} width={40} height={28} rx={6} fill="#d14b2c" {...OUT} />
        <rect x={-6} y={-30} width={12} height={18} fill="#d14b2c" {...OUT} />
      </g>
      {/* dome cap */}
      <rect x={D.cx - 50} y={D.top - 30} width={100} height={28} rx={6} fill="#d9d2c3" {...OUT} />
    </g>
  );
};
