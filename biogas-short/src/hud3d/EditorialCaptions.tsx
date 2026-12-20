import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import captions from "../data3d/captions.json";
import { GOLD, clamp01 } from "./style";

const CAP = "Poppins, Inter, sans-serif";

interface Word { display: string; punct: string; startFrame: number; endFrame: number; keyword: boolean; breakAfter: number; scene: string }
interface Page { lines: Word[][]; start: number; end: number }

/** Group words into short pages of at most 3 words. */
function buildPages(words: Word[]): Page[] {
  const pages: Page[] = [];
  let cur: Word[] = [];
  const close = () => {
    if (cur.length) pages.push({ lines: [cur], start: cur[0].startFrame, end: cur[cur.length - 1].endFrame });
    cur = [];
  };
  words.forEach((w, i) => {
    cur.push(w);
    const left = words.slice(i + 1).findIndex((x) => x.breakAfter === 2) + 1; // words until sentence end
    // VIRAL_RULES: max 3 words on screen; break at sentence ends, commas, or every 3rd word
    if (w.breakAfter >= 1) close();
    else if (cur.length >= 3 || (cur.length >= 2 && left === 1)) close();
  });
  close();
  return pages;
}

/** Kinetic captions: lower-middle (≈62% height, above the Shorts UI), ≤3 words, gold serif-italic keywords. */
export const EditorialCaptions: React.FC = () => {
  const f = useCurrentFrame();
  // the hook question is shown as the big title instead, so captions start with scene 2
  const pages = useMemo(() => buildPages((captions.words as Word[]).filter((w) => w.scene !== "hook")), []);
  const idx = pages.findIndex((p, i) => f >= p.start - 3 && f < (pages[i + 1]?.start ?? 1e9) - 3);
  if (idx < 0) return null;
  const page = pages[idx];
  const next = pages[idx + 1];
  const holdEnd = Math.min(page.end + 14, (next?.start ?? 1e9) - 2);
  const out = interpolate(f, [holdEnd - 6, holdEnd], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (out <= 0) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: 1180, left: 60, right: 140, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, opacity: out, transform: `translateY(${(1 - out) * -16}px)` }}>
        {page.lines.map((line, li) => (
          <div key={li} style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "baseline" }}>
            {line.map((w, wi) => {
              const t = clamp01((f - (w.startFrame - 2)) / 7);
              const active = f >= w.startFrame - 2 && f <= w.endFrame + 2;
              const kw = w.keyword;
              return (
                <span
                  key={wi}
                  style={{
                    fontFamily: CAP,
                    fontWeight: kw ? 900 : 800,
                    fontSize: kw ? 92 : 82,
                    textTransform: kw ? "uppercase" : "none",
                    WebkitTextStroke: "2px rgba(0,0,0,0.3)",
                    lineHeight: 1.12,
                    letterSpacing: kw ? -1 : -1.5,
                    color: kw ? GOLD : "#ffffff",
                    margin: "0 13px",
                    opacity: t,
                    filter: `blur(${(1 - t) * 14}px)`,
                    transform: `translateY(${(1 - t) * 22}px) scale(${1 + (active && kw ? 0.04 : 0)})`,
                    display: "inline-block",
                    textShadow: kw
                      ? "0 0 26px rgba(245,176,65,0.45), 0 4px 16px rgba(0,0,0,0.65)"
                      : "0 4px 18px rgba(0,0,0,0.6), 0 2px 4px rgba(0,0,0,0.7)",
                  }}
                >
                  {w.display}
                  {w.punct}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
