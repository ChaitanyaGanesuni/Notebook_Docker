import React from "react";
import { useCurrentFrame } from "remotion";
import { COLORS, WORLD, rand } from "./constants";

const Cloud: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx={0} cy={0} rx={120} ry={46} fill="#ffffff" />
    <circle cx={-50} cy={-28} r={50} fill="#ffffff" />
    <circle cx={30} cy={-44} r={64} fill="#ffffff" />
    <circle cx={90} cy={-12} r={40} fill="#ffffff" />
    <ellipse cx={0} cy={22} rx={120} ry={18} fill="#e3f1f8" />
  </g>
);

export const PalmTree: React.FC<{ x: number; h: number; sway: number; s?: number }> = ({ x, h, sway, s = 1 }) => {
  const top = { x: 60 * s + sway * 6, y: -h };
  return (
    <g transform={`translate(${x} ${WORLD.ground})`}>
      <path d={`M -16 0 Q ${30 * s} ${-h * 0.55} ${top.x} ${top.y} L ${top.x + 18} ${top.y + 8} Q ${44 * s} ${-h * 0.5} 16 0 Z`} fill="#9b6b3d" />
      {Array.from({ length: 9 }).map((_, i) => (
        <path key={i} d={`M -12 ${-i * (h / 9) - 10} q 14 -6 26 0`} transform={`translate(${(i * (h / 9)) * 0.12 * s} 0)`} stroke="#7a512b" strokeWidth={4} fill="none" />
      ))}
      <g transform={`translate(${top.x + 9} ${top.y + 4}) rotate(${sway * 3})`}>
        {[-160, -125, -90, -55, -20, 15, 200, 160].map((a, i) => (
          <path
            key={i}
            transform={`rotate(${a + sway * (i % 2 ? 2 : -2)})`}
            d="M 0 0 Q 90 -40 190 18 Q 100 -8 0 10 Z"
            fill={i % 2 ? "#3f9a35" : "#2f7f2a"}
          />
        ))}
        <circle cx={-6} cy={8} r={13} fill="#6b4a22" />
        <circle cx={12} cy={10} r={12} fill="#7a5426" />
      </g>
    </g>
  );
};

/** Sky, sun, drifting clouds, layered hills, palms and the green yard. */
export const Landscape: React.FC = () => {
  const f = useCurrentFrame();
  const sway = Math.sin(f / 22);
  return (
    <g>
      <defs>
        <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f9fdc" />
          <stop offset="0.62" stopColor="#8fd0f0" />
          <stop offset="1" stopColor="#e6f6fc" />
        </linearGradient>
        <radialGradient id="sunG">
          <stop offset="0" stopColor="#fff6c4" />
          <stop offset="0.45" stopColor="#ffe27a" stopOpacity={0.9} />
          <stop offset="1" stopColor="#ffe27a" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={WORLD.minX} y={WORLD.minY} width={WORLD.width} height={WORLD.ground + 40 - WORLD.minY} fill="url(#skyG)" />
      <circle cx={2700} cy={760} r={330} fill="url(#sunG)" />
      <circle cx={2700} cy={760} r={105} fill="#fff1a8" />
      {[
        [-600, 300, 1.4, 0.25],
        [300, 700, 1.0, 0.35],
        [1300, 420, 1.3, 0.2],
        [2100, 1000, 0.8, 0.4],
        [3300, 500, 1.2, 0.3],
        [800, -400, 1.6, 0.15],
        [2600, -900, 1.8, 0.12],
      ].map(([x, y, s, v], i) => {
        const span = 6200;
        const px = ((x + f * v * 3 + 1600) % span) - 1600;
        return <Cloud key={i} x={px} y={y} s={s} />;
      })}
      {/* far hills */}
      <path
        d={`M ${WORLD.minX} 1560 C -900 1320 -300 1300 300 1480 C 800 1300 1400 1260 2000 1450 C 2500 1290 3100 1300 3600 1470 C 4000 1380 4400 1420 4800 1500 L 4800 1720 L ${WORLD.minX} 1720 Z`}
        fill="#b5dc7d"
      />
      <path
        d={`M ${WORLD.minX} 1610 C -800 1470 -200 1480 500 1580 C 1100 1470 1700 1480 2300 1570 C 2900 1470 3500 1480 4800 1590 L 4800 1720 L ${WORLD.minX} 1720 Z`}
        fill="#97cc56"
      />
      {/* distant tree line */}
      {Array.from({ length: 30 }).map((_, i) => {
        const x = -1400 + i * 210 + rand(i) * 80;
        const r = 40 + rand(i + 9) * 40;
        return <circle key={i} cx={x} cy={1600 - rand(i + 3) * 30} r={r} fill={i % 2 ? "#6fb240" : "#5fa437"} />;
      })}
      <PalmTree x={-160} h={760} sway={sway} s={1.1} />
      <PalmTree x={1190} h={640} sway={sway * 0.8} s={-0.9} />
      <PalmTree x={2340} h={700} sway={sway * 1.1} s={1} />
      <PalmTree x={3180} h={820} sway={sway * 0.9} s={-1.1} />
      {/* yard */}
      <rect x={WORLD.minX} y={1640} width={WORLD.width} height={80} fill={COLORS.yard} />
      <path d={`M ${WORLD.minX} 1640 L 4800 1640`} stroke="#a6dd6a" strokeWidth={6} />
    </g>
  );
};

/** Grass lip + textured soil cutaway with strata, pebbles and roots. */
export const SoilCutaway: React.FC = () => {
  const { soilTop } = WORLD;
  const bottom = WORLD.minY + WORLD.height;
  const strata = [
    { y: 2250, c: COLORS.soil2 },
    { y: 2950, c: COLORS.soil3 },
    { y: 3650, c: COLORS.soil4 },
  ];
  return (
    <g>
      <rect x={WORLD.minX} y={soilTop} width={WORLD.width} height={bottom - soilTop} fill={COLORS.soil} />
      {strata.map((s, i) => (
        <path
          key={i}
          d={`M ${WORLD.minX} ${s.y} ${Array.from({ length: 33 })
            .map((_, k) => `Q ${WORLD.minX + k * 200 + 100} ${s.y + (rand(k + i * 40) - 0.5) * 90} ${WORLD.minX + (k + 1) * 200} ${s.y}`)
            .join(" ")} L 4800 ${bottom} L ${WORLD.minX} ${bottom} Z`}
          fill={s.c}
        />
      ))}
      {Array.from({ length: 420 }).map((_, i) => {
        const x = WORLD.minX + rand(i) * WORLD.width;
        const y = soilTop + 40 + rand(i + 1000) * 2800;
        const r = 4 + rand(i + 2000) * 12;
        const big = rand(i + 3000) > 0.88;
        return big ? (
          <ellipse key={i} cx={x} cy={y} rx={r * 2.2} ry={r * 1.4} fill="#c98b58" stroke="#8a4a24" strokeWidth={3} />
        ) : (
          <circle key={i} cx={x} cy={y} r={r * 0.6} fill={rand(i + 4000) > 0.5 ? "#8f4b22" : "#cf9564"} opacity={0.85} />
        );
      })}
      {/* roots */}
      {Array.from({ length: 40 }).map((_, i) => {
        const x = WORLD.minX + i * 165 + rand(i + 77) * 60;
        return (
          <path
            key={i}
            d={`M ${x} ${soilTop} q ${10 - rand(i) * 20} 30 ${-6 + rand(i + 1) * 12} 60 m 0 -30 q 12 10 22 20`}
            stroke="#e2b07c"
            strokeWidth={4}
            fill="none"
            opacity={0.8}
          />
        );
      })}
      {/* grass lip */}
      <rect x={WORLD.minX} y={WORLD.ground} width={WORLD.width} height={soilTop - WORLD.ground + 6} fill={COLORS.grass} />
      <path
        d={`M ${WORLD.minX} ${soilTop + 6} ${Array.from({ length: 160 })
          .map((_, k) => `l 20 ${k % 2 ? -14 : 14}`)
          .join(" ")}`}
        stroke={COLORS.grassDark}
        strokeWidth={8}
        fill="none"
      />
      {Array.from({ length: 140 }).map((_, i) => {
        const x = WORLD.minX + i * 46 + rand(i + 55) * 30;
        return <path key={i} d={`M ${x} ${WORLD.ground + 2} l 6 -22 l 4 20 l 8 -16 l 2 18`} fill="#5fae34" />;
      })}
    </g>
  );
};
