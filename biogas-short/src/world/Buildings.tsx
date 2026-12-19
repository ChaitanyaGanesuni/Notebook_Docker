import React from "react";
import { useCurrentFrame } from "remotion";
import { COLORS, LAYOUT, WORLD, rand } from "./constants";

const OUT = { stroke: COLORS.ink, strokeWidth: 4, strokeLinejoin: "round" as const };
const G = WORLD.ground;

export const CowShed: React.FC<{ milkCans: number }> = ({ milkCans }) => {
  const { x0, x1 } = LAYOUT.shed;
  return (
    <g>
      <rect x={x0 + 20} y={1450} width={x1 - x0 - 40} height={G - 1450} fill="#d39a5b" />
      {Array.from({ length: 12 }).map((_, i) => (
        <rect key={i} x={x0 + 20} y={1460 + i * 20} width={x1 - x0 - 40} height={3} fill="#bb8048" opacity={0.6} />
      ))}
      <rect x={x0 + 20} y={1610} width={x1 - x0 - 40} height={G - 1610} fill="#c4874c" />
      {[x0 + 30, (x0 + x1) / 2 - 11, x1 - 52].map((px) => (
        <rect key={px} x={px} y={1330} width={22} height={G - 1330} fill="#8b5a2b" {...OUT} />
      ))}
      {/* thatched roof */}
      <path d={`M ${x0 - 40} 1345 L ${x1 + 40} 1345 L ${x1 - 40} 1185 L ${x0 + 40} 1185 Z`} fill="#dcb45c" {...OUT} />
      {Array.from({ length: 34 }).map((_, i) => {
        const t = i / 33;
        const xb = x0 - 40 + t * (x1 - x0 + 80);
        const xt = x0 + 40 + t * (x1 - x0 - 80);
        return <path key={i} d={`M ${xt} 1188 L ${xb} 1342`} stroke="#b98f3c" strokeWidth={4} />;
      })}
      <path
        d={`M ${x0 - 40} 1345 ${Array.from({ length: 36 })
          .map((_, i) => `l ${(x1 - x0 + 80) / 72} 20 l ${(x1 - x0 + 80) / 72} -20`)
          .join(" ")}`}
        fill="#c9a04a"
        stroke={COLORS.ink}
        strokeWidth={3}
      />
      <path d={`M ${x0 + 40} 1185 L ${x1 - 40} 1185`} stroke="#9c7630" strokeWidth={14} />
      {/* creeper */}
      {Array.from({ length: 10 }).map((_, i) => (
        <ellipse key={i} cx={x0 + 70 + i * 55} cy={1200 + (i % 3) * 14} rx={16} ry={9} fill="#4f9a2a" transform={`rotate(${i * 37} ${x0 + 70 + i * 55} ${1200 + (i % 3) * 14})`} />
      ))}
      {/* trough */}
      <path d={`M 300 ${G - 60} L 400 ${G - 60} L 392 ${G} L 308 ${G} Z`} fill="#9aa0a6" {...OUT} />
      {Array.from({ length: 9 }).map((_, i) => (
        <path key={i} d={`M ${306 + i * 11} ${G - 58} l ${-6 + (i % 3) * 6} -26`} stroke="#3f8f2a" strokeWidth={6} strokeLinecap="round" />
      ))}
      {/* milk cans */}
      {Array.from({ length: milkCans }).map((_, i) => (
        <g key={i} transform={`translate(${590 + i * 52} ${G})`}>
          <path d="M -20 0 L 20 0 L 22 -50 L 12 -62 L 12 -72 L -12 -72 L -12 -62 L -22 -50 Z" fill="#cfd6dc" {...OUT} />
          <rect x={-15} y={-80} width={30} height={10} rx={4} fill="#aeb6bd" {...OUT} />
          <rect x={-20} y={-36} width={40} height={6} fill="#aeb6bd" />
        </g>
      ))}
    </g>
  );
};

/** House with kitchen cutaway. flame 0..1, steam 0..1 */
export const House: React.FC<{ flame: number; steam: number }> = ({ flame, steam }) => {
  const f = useCurrentFrame();
  const { x0, x1, kitchenX0 } = LAYOUT.house;
  const { x: sx, y: sy } = LAYOUT.stove;
  return (
    <g>
      {/* exterior left */}
      <rect x={x0} y={1320} width={kitchenX0 - x0} height={G - 1320} fill="#f1d3a1" {...OUT} />
      <rect x={x0} y={1630} width={kitchenX0 - x0} height={G - 1630} fill="#b23b2c" />
      <rect x={x0 + 40} y={1460} width={86} height={G - 1460} rx={6} fill="#2c6e8f" {...OUT} />
      <rect x={x0 + 50} y={1472} width={30} height={90} fill="#3a86aa" />
      <rect x={x0 + 86} y={1472} width={30} height={90} fill="#3a86aa" />
      <path d={`M ${x0 + 30} 1452 h 106`} stroke="#d64d3a" strokeWidth={10} />
      {Array.from({ length: 6 }).map((_, i) => (
        <circle key={i} cx={x0 + 44 + i * 16} cy={1446} r={5} fill={i % 2 ? "#f2b632" : "#e1562c"} />
      ))}
      {/* kitchen interior */}
      <rect x={kitchenX0} y={1320} width={x1 - kitchenX0} height={G - 1320} fill="#f8f0de" {...OUT} />
      <rect x={kitchenX0} y={1640} width={x1 - kitchenX0} height={G - 1640} fill="#e7d3ac" />
      <rect x={x1 - 18} y={1320} width={18} height={G - 1320} fill="#e2c08c" {...OUT} />
      {/* window */}
      <rect x={1812} y={1380} width={100} height={100} rx={6} fill="#a9dcf3" {...OUT} />
      {[1835, 1860, 1885].map((wx) => (
        <rect key={wx} x={wx} y={1380} width={6} height={100} fill="#3a2a1d" />
      ))}
      {/* shelf */}
      <rect x={1490} y={1420} width={210} height={12} fill="#8b5a2b" {...OUT} />
      {[1510, 1560, 1610, 1660].map((px, i) => (
        <g key={px} transform={`translate(${px} 1420)`}>
          {i % 2 ? (
            <path d="M -16 0 L 16 0 L 12 -36 L -12 -36 Z" fill="#c9c9c9" {...OUT} />
          ) : (
            <path d="M -18 0 Q -24 -26 -10 -38 L 10 -38 Q 24 -26 18 0 Z" fill="#c8693a" {...OUT} />
          )}
        </g>
      ))}
      {/* counter */}
      <rect x={1630} y={1585} width={290} height={G - 1585} fill="#f3e3c2" {...OUT} />
      <rect x={1620} y={1578} width={310} height={16} fill="#3b3b3b" {...OUT} />
      <rect x={1630} y={1600} width={290} height={8} fill="#c4472f" />
      {[1680, 1740, 1800, 1860].map((px) => (
        <path key={px} d={`M ${px} 1640 h 14 m -7 -7 v 14`} stroke="#c4472f" strokeWidth={4} />
      ))}
      {/* stove */}
      <rect x={sx - 62} y={sy - 4} width={124} height={22} rx={4} fill="#2b2b2b" {...OUT} />
      <circle cx={sx + 46} cy={sy + 7} r={6} fill="#c9c9c9" />
      <rect x={sx - 34} y={sy - 12} width={68} height={10} rx={3} fill="#444" />
      {/* flame */}
      {flame > 0.01 && (
        <g transform={`translate(${sx} ${sy - 12}) scale(${flame} ${flame * (1 + Math.sin(f / 2) * 0.08)})`}>
          {[-24, -12, 0, 12, 24].map((fx, i) => {
            const h = 26 + Math.sin(f / 2 + i * 1.7) * 6;
            return (
              <g key={fx}>
                <path d={`M ${fx - 7} 0 Q ${fx} ${-h * 1.4} ${fx + 7} 0 Z`} fill="#ff9d2e" opacity={0.85} />
                <path d={`M ${fx - 5} 0 Q ${fx} ${-h} ${fx + 5} 0 Z`} fill="#3d8bff" />
              </g>
            );
          })}
        </g>
      )}
      {/* pot */}
      <path d={`M ${sx - 52} ${sy - 30} L ${sx + 52} ${sy - 30} L ${sx + 46} ${sy - 92} L ${sx - 46} ${sy - 92} Z`} fill="#c3cacf" {...OUT} transform={`translate(0 ${-8})`} />
      <ellipse cx={sx} cy={sy - 100} rx={50} ry={10} fill="#9aa3a8" {...OUT} />
      <rect x={sx - 10} y={sy - 116} width={20} height={10} rx={4} fill="#555" />
      {/* steam */}
      {steam > 0.01 &&
        [0, 1, 2].map((i) => {
          const t = ((f + i * 20) % 60) / 60;
          return (
            <path
              key={i}
              d={`M ${sx - 30 + i * 30} ${sy - 120 - t * 140} q 16 -22 0 -44 q -16 -22 0 -44`}
              stroke="#ffffff"
              strokeWidth={10}
              strokeLinecap="round"
              fill="none"
              opacity={steam * Math.sin(Math.PI * t) * 0.9}
            />
          );
        })}
      {/* roof */}
      <path d={`M ${x0 - 60} 1335 L ${x1 + 50} 1335 L ${x1 - 60} 1140 L ${x0 + 50} 1140 Z`} fill="#c63f2c" {...OUT} />
      {Array.from({ length: 5 }).map((_, r) => {
        const y = 1160 + r * 38;
        const t = (y - 1140) / 195;
        const xa = x0 + 50 - t * 110;
        const xb = x1 - 60 + t * 110;
        return (
          <g key={r}>
            <path d={`M ${xa} ${y} L ${xb} ${y}`} stroke="#8e2f1f" strokeWidth={5} />
            {Array.from({ length: 22 }).map((_, k) => (
              <path key={k} d={`M ${xa + (k + 0.5) * ((xb - xa) / 22) - 12} ${y + 2} q 12 24 24 0`} fill="none" stroke="#a8341f" strokeWidth={4} />
            ))}
          </g>
        );
      })}
      <rect x={x0 - 64} y={1330} width={x1 - x0 + 118} height={16} fill="#8e2f1f" {...OUT} />
    </g>
  );
};

/** Dung pile with flies, stink lines and methane puffs. size 0..1.3 */
export const DungPile: React.FC<{ size: number; flies: number; stink: number; methane: number }> = ({ size, flies, stink, methane }) => {
  const f = useCurrentFrame();
  const x = LAYOUT.pile.x;
  return (
    <g>
      <g transform={`translate(${x} ${G + 6}) scale(${size})`}>
        <path d="M -95 0 Q -90 -40 -50 -52 Q -30 -90 10 -78 Q 50 -96 70 -52 Q 104 -36 96 0 Z" fill="#5a3d1f" {...OUT} />
        {[
          [-50, -40, 22],
          [0, -60, 26],
          [44, -36, 22],
          [-14, -24, 20],
          [58, -14, 16],
          [-66, -14, 16],
        ].map(([cx, cy, r], i) => (
          <ellipse key={i} cx={cx} cy={cy} rx={r} ry={r * 0.7} fill={i % 2 ? "#6e4b25" : "#4b3219"} />
        ))}
        <path d="M -40 -64 q 20 -10 30 0" stroke="#8a6030" strokeWidth={5} fill="none" />
      </g>
      {stink > 0.01 &&
        [-50, 0, 50].map((sx, i) => {
          const t = ((f + i * 14) % 42) / 42;
          return (
            <path
              key={i}
              d={`M ${x + sx} ${G - 90 - t * 120} q 18 -20 0 -40 q -18 -20 0 -40 q 18 -20 0 -40`}
              stroke="#6c8f2e"
              strokeWidth={9}
              strokeLinecap="round"
              fill="none"
              opacity={stink * Math.sin(Math.PI * t)}
            />
          );
        })}
      {flies > 0.01 &&
        Array.from({ length: 6 }).map((_, i) => {
          const a = f / (6 + i) + i * 2;
          const fx = x + Math.cos(a) * (60 + i * 14) + Math.sin(a * 2.3) * 20;
          const fy = G - 110 + Math.sin(a * 1.7) * 50 - i * 8;
          return (
            <g key={i} transform={`translate(${fx} ${fy}) scale(${flies})`}>
              <ellipse cx={-8} cy={-8} rx={11} ry={7} fill="#e6f2ff" opacity={0.85} transform={`rotate(${Math.sin(f * 2 + i) * 30} -8 -8)`} />
              <ellipse cx={8} cy={-8} rx={11} ry={7} fill="#e6f2ff" opacity={0.85} transform={`rotate(${-Math.sin(f * 2 + i) * 30} 8 -8)`} />
              <ellipse cx={0} cy={0} rx={9} ry={7} fill="#1c1c1c" />
            </g>
          );
        })}
      {methane > 0.01 &&
        Array.from({ length: 7 }).map((_, i) => {
          const t = ((f * 0.8 + i * 18) % 120) / 120;
          return (
            <circle
              key={i}
              cx={x + Math.sin(i * 2.1 + t * 4) * 50}
              cy={G - 80 - t * 520}
              r={30 + t * 50}
              fill="#9bb07a"
              opacity={methane * 0.45 * Math.sin(Math.PI * t)}
            />
          );
        })}
    </g>
  );
};

/** Fodder field that grows with `grow` (0..1) plus fence. */
export const Field: React.FC<{ grow: number }> = ({ grow }) => {
  const f = useCurrentFrame();
  const { x0, x1 } = LAYOUT.field;
  return (
    <g>
      <path d={`M ${x0} ${G} L ${x1 + 200} ${G} L ${x1 + 200} ${G - 30} L ${x0 + 20} ${G - 30} Z`} fill="#7b4a22" />
      {Array.from({ length: 13 }).map((_, i) => {
        const cx = x0 + 40 + i * 52;
        const g = Math.max(0.12, Math.min(1, grow * 1.2 - (i / 13) * 0.2));
        const h = 70 + g * 220 + rand(i) * 40 * g;
        const col = g > 0.5 ? "#3f9b2f" : "#9cbf4a";
        return (
          <g key={i} transform={`translate(${cx} ${G - 24}) rotate(${Math.sin(f / 20 + i) * 3})`}>
            {[-3, -1.5, 0, 1.5, 3].map((k) => (
              <path key={k} d={`M 0 0 Q ${k * 8} ${-h * 0.6} ${k * 18} ${-h}`} stroke={col} strokeWidth={9} fill="none" strokeLinecap="round" />
            ))}
          </g>
        );
      })}
      {/* fence */}
      {Array.from({ length: 10 }).map((_, i) => (
        <rect key={i} x={x0 - 30 + i * 72} y={G - 120} width={12} height={120} fill="#9b6b3d" {...OUT} />
      ))}
      <path d={`M ${x0 - 30} ${G - 96} H ${x0 + 650} M ${x0 - 30} ${G - 50} H ${x0 + 650}`} stroke="#9b6b3d" strokeWidth={9} />
    </g>
  );
};
