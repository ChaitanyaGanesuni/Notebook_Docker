import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import photos from "../data3d/photos.json";
import { CUES, HANDLE, SCENES } from "../data3d/timeline";
import { ease, fadeWindow, GOLD, pop, SANS, SERIF, shadow } from "./style";

type Photo = { file: string; credit: string; page?: string; title?: string };
const PH = photos as Record<string, Photo>;
const S = (id: string) => SCENES.find((s) => s.id === id)!;

/** Tilted Polaroid "proof" card with a real photo and its attribution line. Skipped if the photo wasn't fetched. */
const Polaroid: React.FC<{ k: string; at: number; until: number; x: number; y: number; rot: number; caption: string }> = ({ k, at, until, x, y, rot, caption }) => {
  const f = useCurrentFrame();
  const ph = PH[k];
  const vis = fadeWindow(f, at, until, 6, 10);
  if (!ph || vis <= 0) return null;
  const sp = pop(f, at, 11);
  const drift = (f - at) * 0.03;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 430,
        padding: "20px 20px 18px",
        background: "#f6f1e7",
        borderRadius: 6,
        boxShadow: "0 30px 60px rgba(0,0,0,0.5), 0 6px 14px rgba(0,0,0,0.35)",
        transform: `translateY(${(1 - sp) * 220}px) rotate(${rot + (1 - sp) * 9 + drift * 0.1}deg) scale(${0.9 + 0.1 * sp})`,
        opacity: vis,
      }}
    >
      <div style={{ width: 390, height: 300, overflow: "hidden", background: "#222" }}>
        <Img src={staticFile(ph.file)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.06 + drift * 0.002})`, filter: "saturate(1.05) contrast(1.04)" }} />
      </div>
      <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 700, fontSize: 32, color: "#1f1a14", marginTop: 12, textAlign: "center" }}>{caption}</div>
      <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 15, color: "#6b6357", marginTop: 4, textAlign: "center", lineHeight: 1.25 }}>
        {ph.credit}
      </div>
    </div>
  );
};

/** CTA: share + follow pill buttons. */
const CTA: React.FC = () => {
  const f = useCurrentFrame();
  const c = S("cta");
  if (f < c.startFrame) return null;
  const a = pop(f, CUES.ctaSend - 2);
  const b = pop(f, CUES.ctaFollow - 2);
  const pulse = 1 + 0.03 * Math.sin((f - CUES.ctaFollow) / 5);
  const pill = (txt: string, k: number, gold: boolean, extra = 1) => (
    <div
      style={{
        transform: `translateY(${(1 - k) * 60}px) scale(${(0.8 + 0.2 * k) * extra})`,
        opacity: Math.min(1, k * 1.4),
        padding: "26px 54px",
        borderRadius: 60,
        background: gold ? GOLD : "rgba(14,22,36,0.75)",
        border: gold ? "none" : `2px solid ${GOLD}`,
        color: gold ? "#1b1408" : "#fff",
        fontFamily: SANS,
        fontWeight: 800,
        fontSize: 40,
        letterSpacing: 2,
        boxShadow: gold ? "0 0 40px rgba(245,176,65,0.6), 0 14px 30px rgba(0,0,0,0.45)" : "0 14px 30px rgba(0,0,0,0.45)",
        whiteSpace: "nowrap",
      }}
    >
      {txt}
    </div>
  );
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 1110, display: "flex", flexDirection: "column", alignItems: "center", gap: 28 }}>
      {pill("➤  SEND TO A FARMER", a, false)}
      {pill(`FOLLOW ${HANDLE}`, b, true, b > 0.95 ? pulse : 1)}
    </div>
  );
};

/** Dip to black that hides the hard camera cut into NO.5, plus a thin film grain-free letterbox fade at the end. */
const Dips: React.FC = () => {
  const f = useCurrentFrame();
  const s5 = S("s5").startFrame;
  const dip = interpolate(f, [s5 - 9, s5 - 1, s5 + 1, s5 + 12], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const startFade = 1 - ease(f, 0, 14);
  const a = Math.max(dip, startFade);
  return a > 0 ? <AbsoluteFill style={{ background: "#000", opacity: a }} /> : null;
};

export const Overlay3D: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* bottom gradient so widgets read over bright ground */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 900, background: "linear-gradient(0deg, rgba(5,9,16,0.55) 0%, rgba(5,9,16,0.2) 50%, rgba(5,9,16,0) 100%)" }} />
      <Polaroid k="plant" at={CUES.hkPaid + 6} until={CUES.hkFive + 40} x={470} y={1080} rot={5} caption="A real home biogas plant" />
      <Polaroid k="cows" at={CUES.s1Cows} until={CUES.s1Kg - 2} x={470} y={1100} rot={-4} caption="Zebu cattle, India" />
      <Polaroid k="digester" at={CUES.s3Under + 4} until={CUES.s3Bact - 2} x={470} y={1120} rot={4} caption="Building the dome" />
      <Polaroid k="gobar" at={CUES.s4Pipe - 10} until={CUES.s4Flame - 4} x={80} y={1110} rot={-4} caption="Gobar gas, in use" />
      <CTA />
      {/* handle watermark */}
      <div style={{ position: "absolute", left: 0, right: 0, textAlign: "center", top: 112, fontFamily: SANS, fontWeight: 700, fontSize: 22, color: "rgba(255,255,255,0.5)", letterSpacing: 1, textShadow: shadow, opacity: f > 30 ? 1 : 0 }}>{HANDLE}</div>
      <Dips />
    </AbsoluteFill>
  );
};
