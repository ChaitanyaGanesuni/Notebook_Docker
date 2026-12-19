import React from "react";
import { useCurrentFrame } from "remotion";
import { COLORS, WORLD } from "./constants";

const OUT = { stroke: COLORS.ink, strokeWidth: 4, strokeLinejoin: "round" as const };

/** Zebu cow facing left, origin at ground under the body. */
export const Cow: React.FC<{ x: number; color: "white" | "brown"; happy?: number; phase?: number }> = ({ x, color, happy = 0, phase = 0 }) => {
  const f = useCurrentFrame() + phase;
  const body = color === "white" ? "#f5f1e8" : "#a4552c";
  const shade = color === "white" ? "#d9d2c3" : "#83411f";
  const tail = Math.sin(f / 9) * 14;
  const chew = Math.sin(f / 5) * 3;
  const bob = Math.sin(f / 30) * 4 - happy * Math.abs(Math.sin(f / 5)) * 16;
  return (
    <g transform={`translate(${x} ${WORLD.ground})`}>
      {/* back legs */}
      <rect x={58} y={-110} width={22} height={110} rx={8} fill={shade} {...OUT} />
      <rect x={-78} y={-110} width={22} height={110} rx={8} fill={shade} {...OUT} />
      <g transform={`translate(0 ${bob * 0.3})`}>
        {/* tail */}
        <path d={`M 112 -150 Q ${140 + tail} -100 ${128 + tail * 1.4} -60`} stroke={COLORS.ink} strokeWidth={7} fill="none" />
        <ellipse cx={128 + tail * 1.4} cy={-56} rx={9} ry={15} fill="#3a2a1d" />
        {/* body */}
        <ellipse cx={0} cy={-150} rx={124} ry={64} fill={body} {...OUT} />
        <path d="M -60 -205 Q -40 -240 -10 -210" fill={body} {...OUT} />
        {color === "white" ? (
          <ellipse cx={40} cy={-165} rx={34} ry={22} fill="#ddd6c8" />
        ) : (
          <ellipse cx={30} cy={-170} rx={44} ry={24} fill="#8b4421" />
        )}
        <ellipse cx={38} cy={-92} rx={24} ry={14} fill="#f3b3b3" {...OUT} />
      </g>
      {/* front legs */}
      <rect x={24} y={-110} width={22} height={110} rx={8} fill={body} {...OUT} />
      <rect x={-108} y={-110} width={22} height={110} rx={8} fill={body} {...OUT} />
      {[-108, -78, 24, 58].map((lx) => (
        <rect key={lx} x={lx} y={-14} width={22} height={14} rx={4} fill="#2e241c" />
      ))}
      {/* head */}
      <g transform={`translate(-128 ${-170 + bob}) rotate(${Math.sin(f / 40) * 4})`}>
        <path d="M 10 -20 Q -20 -60 -55 -40 Q -78 0 -64 40 Q -44 64 -20 50 Q 6 30 10 -20 Z" fill={body} {...OUT} />
        <path d="M -30 -48 Q -24 -86 -6 -96" stroke="#e8dcc0" strokeWidth={10} fill="none" strokeLinecap="round" />
        <path d="M -46 -46 Q -60 -82 -78 -88" stroke="#e8dcc0" strokeWidth={10} fill="none" strokeLinecap="round" />
        <ellipse cx={8} cy={-26} rx={26} ry={11} fill={shade} {...OUT} transform="rotate(20 8 -26)" />
        <ellipse cx={-58} cy={46 + chew} rx={22} ry={16} fill="#f0b6b0" {...OUT} />
        <circle cx={-62} cy={42 + chew} r={3} fill={COLORS.ink} />
        <circle cx={-50} cy={44 + chew} r={3} fill={COLORS.ink} />
        {happy > 0.5 ? (
          <path d="M -44 -8 q 8 -10 16 0" stroke={COLORS.ink} strokeWidth={5} fill="none" strokeLinecap="round" />
        ) : (
          <circle cx={-36} cy={-6} r={6} fill={COLORS.ink} />
        )}
      </g>
    </g>
  );
};

/** Ravi: older farmer, white shirt, checked blue lungi. Origin at feet. */
export const Farmer: React.FC<{ x: number; pose: number; carry: number; flip?: boolean }> = ({ x, pose, carry, flip }) => {
  const f = useCurrentFrame();
  const breathe = Math.sin(f / 18) * 2;
  // pose 0 = idle, 1 = arms raised tipping bucket to the right
  const armA = -20 - pose * 95;
  return (
    <g transform={`translate(${x} ${WORLD.ground}) scale(${flip ? -1 : 1} 1)`}>
      <defs>
        <pattern id="lungi" width="22" height="22" patternUnits="userSpaceOnUse">
          <rect width="22" height="22" fill="#2f6fb5" />
          <rect width="22" height="5" fill="#9cc4ec" opacity={0.7} />
          <rect width="5" height="22" fill="#9cc4ec" opacity={0.7} />
        </pattern>
      </defs>
      <ellipse cx={0} cy={2} rx={46} ry={8} fill="#000" opacity={0.15} />
      <rect x={-26} y={-22} width={18} height={20} fill="#7a4a24" />
      <rect x={8} y={-22} width={18} height={20} fill="#7a4a24" />
      <path d="M -34 -20 L 34 -20 L 40 -160 L -40 -160 Z" fill="url(#lungi)" {...OUT} />
      <g transform={`translate(0 ${breathe})`}>
        <path d="M -44 -150 L 44 -150 L 40 -262 Q 0 -280 -40 -262 Z" fill="#fbfaf6" {...OUT} />
        <path d="M 0 -262 L 0 -160" stroke="#d6d2c6" strokeWidth={3} />
        {/* back arm */}
        <g transform={`translate(-36 -252) rotate(${-armA * 0.25})`}>
          <rect x={-12} y={0} width={24} height={110} rx={12} fill="#fbfaf6" {...OUT} />
          <circle cx={0} cy={116} r={13} fill="#8a5a33" {...OUT} />
        </g>
        {/* head */}
        <rect x={-11} y={-282} width={22} height={22} fill="#8a5a33" />
        <circle cx={0} cy={-312} r={36} fill="#8a5a33" {...OUT} />
        <path d="M -36 -322 Q -30 -356 0 -352 Q 32 -356 36 -322 Q 22 -338 0 -336 Q -22 -338 -36 -322 Z" fill="#e9e6df" {...OUT} />
        <path d="M 6 -296 q 14 6 26 -2" stroke="#e9e6df" strokeWidth={7} fill="none" strokeLinecap="round" />
        <circle cx={22} cy={-316} r={4} fill={COLORS.ink} />
        {/* front arm (animated) */}
        <g transform={`translate(34 -252) rotate(${armA})`}>
          <rect x={-12} y={0} width={24} height={110} rx={12} fill="#fbfaf6" {...OUT} />
          <circle cx={0} cy={116} r={13} fill="#8a5a33" {...OUT} />
          {carry > 0.01 && (
            <g transform={`translate(0 128) rotate(${-armA - pose * 40}) scale(${carry})`}>
              <path d="M -42 -6 L 42 -6 L 32 52 L -32 52 Z" fill="#5c6670" {...OUT} />
              <ellipse cx={0} cy={-6} rx={42} ry={10} fill="#6b5326" {...OUT} />
              <path d="M -40 -6 Q 0 -60 40 -6" stroke={COLORS.ink} strokeWidth={4} fill="none" />
            </g>
          )}
        </g>
      </g>
    </g>
  );
};

/** Lakshmi cooking at the stove, facing right. Origin at feet. */
export const Cook: React.FC<{ x: number; stir: number }> = ({ x, stir }) => {
  const f = useCurrentFrame();
  const arm = -70 + Math.sin(f / 6) * 12 * stir;
  return (
    <g transform={`translate(${x} ${WORLD.ground})`}>
      <ellipse cx={0} cy={2} rx={46} ry={8} fill="#000" opacity={0.15} />
      <path d="M -40 0 L 44 0 L 34 -170 L -30 -170 Z" fill="#159a86" {...OUT} />
      <path d="M -40 0 L 44 0 L 42 -16 L -38 -16 Z" fill="#e3b23c" />
      <path d="M -30 -170 L 34 -170 L 44 -40 Q 10 -120 -26 -140 Z" fill="#0f7f6e" />
      <path d="M -34 -168 L 34 -168 L 30 -250 Q 0 -266 -30 -250 Z" fill="#f2b632" {...OUT} />
      <path d="M -30 -250 Q 20 -220 34 -170 L 16 -170 Q 6 -220 -30 -236 Z" fill="#159a86" />
      {/* braid */}
      <path d="M -26 -296 Q -50 -230 -38 -160" stroke="#1b1410" strokeWidth={16} fill="none" strokeLinecap="round" />
      {[0, 1, 2, 3].map((i) => (
        <circle key={i} cx={-44 + i * 1.5} cy={-270 + i * 28} r={9} fill="#2a1e17" />
      ))}
      <rect x={-10} y={-272} width={20} height={22} fill="#9a6440" />
      <circle cx={0} cy={-300} r={32} fill="#9a6440" {...OUT} />
      <path d="M -32 -304 Q -30 -340 4 -336 Q 30 -332 32 -306 Q 14 -326 -10 -322 Z" fill="#1b1410" />
      <circle cx={18} cy={-304} r={4} fill={COLORS.ink} />
      <circle cx={6} cy={-318} r={3.5} fill="#d0312d" />
      <g transform={`translate(22 -240) rotate(${arm})`}>
        <rect x={-10} y={0} width={20} height={100} rx={10} fill="#9a6440" {...OUT} />
        <path d="M 0 96 L 0 150" stroke="#6b4b2a" strokeWidth={8} strokeLinecap="round" />
      </g>
    </g>
  );
};
