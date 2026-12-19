import React, { useMemo } from "react";
import { interpolate, spring, useCurrentFrame } from "remotion";
import captions from "../data/captions.json";
import { FPS } from "../data/timeline";
import { FONT, textOutline } from "./CalloutBadge";

interface Word {
  text: string;
  display: string;
  punct: string;
  breakAfter: number;
  startFrame: number;
  endFrame: number;
  scene: string;
  keyword: boolean;
}

const WORDS = captions.words as Word[];
const MAX_WORDS = 3;
const MAX_CHARS = 17;

/** Group words into short punchy chunks, breaking on punctuation and scene changes. */
function buildChunks(words: Word[]) {
  const chunks: Word[][] = [];
  let cur: Word[] = [];
  const len = (c: Word[]) => c.reduce((n, w) => n + w.display.length + 1, 0);
  words.forEach((w, i) => {
    const next = words[i + 1];
    if (cur.length && (cur.length >= MAX_WORDS || len(cur) + w.display.length > MAX_CHARS)) {
      chunks.push(cur);
      cur = [];
    }
    cur.push(w);
    if (w.breakAfter > 0 || !next || next.scene !== w.scene) {
      chunks.push(cur);
      cur = [];
    }
  });
  if (cur.length) chunks.push(cur);
  return chunks;
}

/** Lower-third, thick-outlined bold captions; active word scale-pops and keywords glow yellow. */
export const AnimatedCaptions: React.FC<{ y?: number }> = ({ y = 1405 }) => {
  const frame = useCurrentFrame();
  const chunks = useMemo(() => buildChunks(WORDS), []);
  let idx = -1;
  for (let i = 0; i < chunks.length; i++) if (chunks[i][0].startFrame <= frame) idx = i;
  if (idx < 0) return null;
  const chunk = chunks[idx];
  const next = chunks[idx + 1];
  const last = chunk[chunk.length - 1];
  const hideAt = next ? Math.min(next[0].startFrame, last.endFrame + 18) : last.endFrame + 30;
  if (frame >= hideAt) return null;

  const enter = spring({ frame: frame - chunk[0].startFrame, fps: FPS, config: { damping: 14, stiffness: 220, mass: 0.6 } });
  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        width: 880,
        top: y,
        transform: `translate(0, -50%) scale(${0.9 + 0.1 * enter})`,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "baseline",
        columnGap: 0,
        rowGap: 0,
        fontFamily: FONT,
        fontWeight: 900,
        fontSize: 92,
        lineHeight: 1.12,
        textAlign: "center",
        opacity: Math.min(1, enter * 2),
      }}
    >
      {chunk.map((w, i) => {
        const active = frame >= w.startFrame && (i === chunk.length - 1 || frame < chunk[i + 1].startFrame);
        const spoken = frame >= w.startFrame;
        const t = frame - w.startFrame;
        const scale = active ? interpolate(t, [0, 3, 9], [1, 1.18, 1.05], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
        const lift = active ? interpolate(t, [0, 3, 9], [0, -10, -4], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
        const color = w.keyword && spoken ? "#ffe14d" : "#ffffff";
        return (
          <span
            key={`${w.startFrame}-${i}`}
            style={{
              display: "inline-block",
              margin: "0 16px",
              transformOrigin: "50% 80%",
              color,
              transform: `translateY(${lift}px) scale(${scale})`,
              opacity: spoken ? 1 : 0.82,
              ...textOutline(18, "#111"),
              textShadow: "0 7px 0 rgba(0,0,0,0.45)",
            }}
          >
            {w.display}
            {w.punct.replace(/[.,;:]/g, "")}
          </span>
        );
      })}
    </div>
  );
};
