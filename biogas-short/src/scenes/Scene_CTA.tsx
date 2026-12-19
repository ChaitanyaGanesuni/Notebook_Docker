import React from "react";
import { useCurrentFrame } from "remotion";
import { FONT, textOutline } from "../components/CalloutBadge";
import { FlameIcon, PlusIcon, SendIcon } from "../components/Icons";
import { CUES, HANDLE } from "../data/timeline";
import { ramp, sceneStart, springAt } from "../lib/anim";
import { SceneWindow } from "./SceneWindow";

const Option: React.FC<{ at: number; letter: string; title: string; bg: string; icon: React.ReactNode; tilt: number }> = ({ at, letter, title, bg, icon, tilt }) => {
  const f = useCurrentFrame();
  const k = springAt(f, at, { damping: 9, stiffness: 200 });
  if (f < at) return <div style={{ width: 400 }} />;
  return (
    <div
      style={{
        width: 400,
        height: 360,
        background: bg,
        border: "7px solid #111",
        borderRadius: 44,
        boxShadow: "0 14px 0 rgba(0,0,0,.35)",
        transform: `scale(${k}) rotate(${tilt}deg) translateY(${Math.sin((f - at) / 10) * 6}px)`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        fontFamily: FONT,
        color: "#fff",
      }}
    >
      <div style={{ fontSize: 46, fontWeight: 900, width: 76, height: 76, borderRadius: 38, background: "#111", display: "flex", alignItems: "center", justifyContent: "center" }}>{letter}</div>
      {icon}
      <div style={{ fontSize: 50, fontWeight: 900, textAlign: "center", lineHeight: 1.05, ...textOutline(10) }}>{title}</div>
    </div>
  );
};

const DigesterIcon: React.FC = () => (
  <svg width={110} height={90} viewBox="0 0 110 90">
    <path d="M 10 60 C 10 20 30 8 55 8 C 80 8 100 20 100 60 L 100 80 L 10 80 Z" fill="#f2e9d6" stroke="#111" strokeWidth={6} />
    <path d="M 14 58 L 96 58 L 96 78 L 14 78 Z" fill="#6d5b2c" />
    <circle cx={40} cy={40} r={7} fill="#fff6c9" stroke="#c9a531" strokeWidth={3} />
    <circle cx={64} cy={30} r={5} fill="#fff6c9" stroke="#c9a531" strokeWidth={3} />
  </svg>
);

/** Final beat: debate question (A vs B), share trigger and handle callout. */
export const Scene_CTA: React.FC = () => {
  const f = useCurrentFrame();
  const start = sceneStart("cta");
  const dim = ramp(f, start, 12);
  const q = springAt(f, start, { damping: 11, stiffness: 170 });
  const share = springAt(f, CUES.ctaSend, { damping: 10, stiffness: 190 });
  const follow = springAt(f, CUES.ctaFollow, { damping: 9, stiffness: 200 });
  return (
    <SceneWindow id="cta" tail={60}>
      <div style={{ position: "absolute", inset: 0, background: `linear-gradient(180deg, rgba(10,20,30,${0.78 * dim}) 0%, rgba(10,20,30,${0.45 * dim}) 55%, rgba(10,20,30,${0.7 * dim}) 100%)` }} />
      <div
        style={{
          position: "absolute",
          top: 270,
          width: 1080,
          textAlign: "center",
          fontFamily: FONT,
          fontWeight: 900,
          fontSize: 80,
          lineHeight: 1.05,
          color: "#fff",
          transform: `scale(${q})`,
          ...textOutline(18),
        }}
      >
        Would <span style={{ color: "#ffe14d" }}>YOU</span> build one?
      </div>
      <div style={{ position: "absolute", top: 450, left: 0, width: 1080, display: "flex", justifyContent: "center", alignItems: "center", gap: 40 }}>
        <Option at={CUES.ctaBuild} letter="A" title="BUILD ONE" bg="#2bb24c" icon={<DigesterIcon />} tilt={-3} />
        <div style={{ position: "absolute", left: 540, top: 180, transform: `translate(-50%,-50%) scale(${springAt(f, CUES.ctaLpg + 3)})`, fontFamily: FONT, fontWeight: 900, fontSize: 64, color: "#ffe14d", ...textOutline(14), zIndex: 2 }}>
          VS
        </div>
        <Option at={CUES.ctaLpg} letter="B" title="STICK WITH LPG" bg="#e8262a" icon={<FlameIcon size={90} />} tilt={3} />
      </div>
      {f >= CUES.ctaBuild + 20 && (
        <div style={{ position: "absolute", top: 850, width: 1080, textAlign: "center", fontFamily: FONT, fontWeight: 800, fontSize: 44, color: "#fff", opacity: ramp(f, CUES.ctaBuild + 20, 10), ...textOutline(9) }}>
          Comment <span style={{ color: "#ffe14d" }}>A</span> or <span style={{ color: "#ffe14d" }}>B</span> ↓
        </div>
      )}
      {f >= CUES.ctaSend && (
        <div
          style={{
            position: "absolute",
            top: 960,
            left: 500,
            transform: `translate(-50%,0) scale(${share})`,
            background: "#fff",
            border: "6px solid #111",
            borderRadius: 999,
            padding: "18px 38px",
            display: "flex",
            alignItems: "center",
            gap: 18,
            fontFamily: FONT,
            fontWeight: 800,
            fontSize: 44,
            color: "#111",
            whiteSpace: "nowrap",
            boxShadow: "0 10px 0 rgba(0,0,0,.3)",
          }}
        >
          <SendIcon size={52} /> Send to a farmer friend
        </div>
      )}
      {f >= CUES.ctaFollow && (
        <div
          style={{
            position: "absolute",
            top: 1120,
            left: 480,
            transform: `translate(-50%,0) scale(${follow})`,
            display: "flex",
            alignItems: "center",
            gap: 16,
            fontFamily: FONT,
            fontWeight: 900,
            fontSize: 56,
            color: "#fff",
            whiteSpace: "nowrap",
            ...textOutline(12),
          }}
        >
          <PlusIcon size={64} /> Follow {HANDLE}
        </div>
      )}
    </SceneWindow>
  );
};
