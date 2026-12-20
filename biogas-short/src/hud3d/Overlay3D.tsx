import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import photos from "../data3d/photos.json";
import { CUES, HANDLE } from "../data3d/timeline";
import { fadeWindow, pop, SANS, SERIF, shadow } from "./style";

type Photo = { file: string; credit: string; page?: string; title?: string };
const PH = photos as Record<string, Photo>;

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

/** Comment trigger over the loop line (no voice, no "follow me"): a polarizing yes/no question. */
const CommentBait: React.FC = () => {
  const f = useCurrentFrame();
  const at = CUES.s5Cows - 6;
  if (f < at) return null;
  const k = pop(f, at, 12);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 300, display: "flex", justifyContent: "center" }}>
      <div
        style={{
          transform: `translateY(${(1 - k) * -40}px) scale(${0.85 + 0.15 * k})`,
          opacity: Math.min(1, k * 1.4),
          padding: "24px 40px",
          borderRadius: 34,
          background: "rgba(255,255,255,0.94)",
          color: "#111",
          fontFamily: SANS,
          fontWeight: 800,
          fontSize: 50,
          lineHeight: 1.15,
          textAlign: "center",
          maxWidth: 860,
          boxShadow: "0 18px 40px rgba(0,0,0,0.45)",
        }}
      >
        Would you cook on <span style={{ color: "#d9801a" }}>cow-dung gas?</span> 👇
      </div>
    </div>
  );
};

export const Overlay3D: React.FC = () => {
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* light bottom gradient so captions read over bright ground */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 900, background: "linear-gradient(0deg, rgba(5,9,16,0.35) 0%, rgba(5,9,16,0.1) 50%, rgba(5,9,16,0) 100%)" }} />
      <Polaroid k="plant" at={CUES.hkFive - 4} until={CUES.hkThree + 10} x={560} y={300} rot={5} caption="A real home biogas plant" />
      <CommentBait />
      {HANDLE ? (
        <div style={{ position: "absolute", left: 0, right: 0, textAlign: "center", top: 112, fontFamily: SANS, fontWeight: 700, fontSize: 22, color: "rgba(255,255,255,0.5)", letterSpacing: 1, textShadow: shadow }}>{HANDLE}</div>
      ) : null}
    </AbsoluteFill>
  );
};
