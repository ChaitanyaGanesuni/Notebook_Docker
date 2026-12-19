import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { HANDLE, SCENES } from "../data/timeline";
import { fadeAfter, ramp, springAt } from "../lib/anim";
import { FONT, textOutline } from "./CalloutBadge";
import { CheckIcon } from "./Icons";

const BEATS: Record<string, { label: string; bg: string } | undefined> = {
  PROBLEM: { label: "THE PROBLEM", bg: "#e8262a" },
  SOLUTION: { label: "THE FIX", bg: "#2bb24c" },
  BUT: { label: "BUT…", bg: "#ff8a1f" },
  THEREFORE: { label: "SO…", bg: "#2f80ed" },
  "CLOSED LOOP": { label: "THE CLOSED LOOP", bg: "#c79a00" },
};

/** Top-centre story-beat tag: makes the Problem → Fix → But → So causality explicit. */
export const BeatTag: React.FC = () => {
  const frame = useCurrentFrame();
  const scene = [...SCENES].reverse().find((s) => s.startFrame <= frame);
  if (!scene) return null;
  const b = BEATS[scene.beat];
  if (!b) return null;
  // don't re-animate when consecutive scenes share a beat
  let j = SCENES.indexOf(scene);
  while (j > 0 && SCENES[j - 1].beat === scene.beat) j--;
  const k = springAt(frame, SCENES[j].startFrame, { damping: 12, stiffness: 160 });
  const out = fadeAfter(frame, scene.endFrame - 6, 6);
  const nextSame = SCENES[SCENES.indexOf(scene) + 1]?.beat === scene.beat;
  return (
    <div
      style={{
        position: "absolute",
        top: 228,
        left: 540,
        transform: `translate(-50%, 0) translateY(${(1 - k) * -60}px) scale(${0.7 + 0.3 * k})`,
        opacity: nextSame ? k : k * out,
        background: b.bg,
        color: "#fff",
        fontFamily: FONT,
        fontWeight: 900,
        fontSize: 40,
        letterSpacing: 3,
        padding: "12px 30px",
        borderRadius: 999,
        border: "5px solid #111",
        boxShadow: "0 8px 0 rgba(0,0,0,0.3)",
        whiteSpace: "nowrap",
      }}
    >
      {b.label}
    </div>
  );
};

/** Day counter used while the bacteria colony grows. */
export const DayCounter: React.FC<{ at: number; countFrom: number; countTo: number; until: number }> = ({ at, countFrom, countTo, until }) => {
  const frame = useCurrentFrame();
  if (frame < at) return null;
  const k = springAt(frame, at);
  const out = fadeAfter(frame, until, 8);
  const day = Math.round(interpolate(frame, [countFrom, countTo], [1, 21], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const prog = (day - 1) / 20;
  const pulse = frame >= countFrom && frame <= countTo ? 1 + 0.06 * Math.sin(frame) : 1;
  return (
    <div
      style={{
        position: "absolute",
        top: 330,
        left: 70,
        transform: `scale(${k * pulse})`,
        transformOrigin: "left top",
        opacity: out,
        width: 300,
        background: "#ffffff",
        border: "6px solid #111",
        borderRadius: 34,
        padding: "16px 22px",
        fontFamily: FONT,
        boxShadow: "0 10px 0 rgba(0,0,0,0.25)",
      }}
    >
      <div style={{ fontSize: 30, fontWeight: 800, color: "#666", letterSpacing: 4 }}>DAY</div>
      <div style={{ fontSize: 110, fontWeight: 900, lineHeight: 1, color: day >= 21 ? "#2bb24c" : "#111" }}>{day}</div>
      <div style={{ height: 18, borderRadius: 9, background: "#eee", border: "3px solid #111", marginTop: 10, overflow: "hidden" }}>
        <div style={{ width: `${prog * 100}%`, height: "100%", background: day >= 21 ? "#2bb24c" : "#ffb020" }} />
      </div>
    </div>
  );
};

/** Circular biogas gauge. */
export const GasGauge: React.FC<{ at: number; fillFrom: number; until: number }> = ({ at, fillFrom, until }) => {
  const frame = useCurrentFrame();
  if (frame < at) return null;
  const k = springAt(frame, at);
  const out = fadeAfter(frame, until, 8);
  const v = ramp(frame, fillFrom, 45);
  const R = 92;
  const C = Math.PI * 1.5 * R;
  const angle = -135 + v * 270;
  return (
    <div style={{ position: "absolute", top: 320, right: 70, transform: `scale(${k})`, transformOrigin: "right top", opacity: out }}>
      <svg width={260} height={250} viewBox="0 0 260 250">
        <circle cx={130} cy={130} r={118} fill="#ffffff" stroke="#111" strokeWidth={6} />
        <path d={describeArc(130, 130, R, -135, 135)} stroke="#e7e7e7" strokeWidth={26} fill="none" strokeLinecap="round" />
        <path d={describeArc(130, 130, R, -135, 135)} stroke="#ffc21a" strokeWidth={26} fill="none" strokeLinecap="round" strokeDasharray={`${C * v} ${C}`} />
        <g transform={`rotate(${angle} 130 130)`}>
          <path d="M 126 130 L 130 52 L 134 130 Z" fill="#e8262a" />
        </g>
        <circle cx={130} cy={130} r={13} fill="#111" />
        <text x={130} y={196} textAnchor="middle" fontFamily="Poppins" fontWeight={900} fontSize={30} fill="#111">BIOGAS</text>
        <text x={130} y={226} textAnchor="middle" fontFamily="Poppins" fontWeight={800} fontSize={24} fill="#777">{Math.round(v * 100)}% FULL</text>
      </svg>
    </div>
  );
};

function describeArc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.cos(((a - 90) * Math.PI) / 180), cy + r * Math.sin(((a - 90) * Math.PI) / 180)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/** Checklist card for the closed-loop summary. */
export const Checklist: React.FC<{ at: number; until: number; items: { label: string; at: number }[] }> = ({ at, until, items }) => {
  const frame = useCurrentFrame();
  if (frame < at) return null;
  const k = springAt(frame, at, { damping: 13, stiffness: 150 });
  const out = fadeAfter(frame, until, 8);
  return (
    <div
      style={{
        position: "absolute",
        top: 330,
        left: 90,
        width: 900,
        transform: `translateY(${(1 - k) * -80}px)`,
        opacity: Math.min(1, k * 1.4) * out,
        background: "rgba(255,255,255,0.97)",
        border: "6px solid #111",
        borderRadius: 40,
        padding: "22px 34px",
        fontFamily: FONT,
        boxShadow: "0 12px 0 rgba(0,0,0,0.25)",
      }}
    >
      {items.map((it, i) => {
        const done = frame >= it.at;
        const c = springAt(frame, it.at, { damping: 8, stiffness: 220 });
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 20, height: 74, fontSize: 46, fontWeight: 800, color: done ? "#111" : "#9a9a9a" }}>
            <div style={{ width: 56, height: 56, borderRadius: 14, border: "4px solid #111", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              {done && (
                <div style={{ transform: `scale(${c})` }}>
                  <CheckIcon size={52} />
                </div>
              )}
            </div>
            <span style={{ textDecoration: "none" }}>{it.label}</span>
          </div>
        );
      })}
    </div>
  );
};

/** Subtle handle watermark, bottom-left of centre, clear of the action rail. */
export const HandleWatermark: React.FC = () => (
  <div
    style={{
      position: "absolute",
      left: 0,
      width: 1000,
      top: 1636,
      textAlign: "center",
      fontFamily: FONT,
      fontWeight: 800,
      fontSize: 30,
      color: "rgba(255,255,255,0.85)",
      ...textOutline(6, "rgba(0,0,0,0.55)"),
      letterSpacing: 1,
    }}
  >
    {HANDLE}
  </div>
);
