#!/usr/bin/env node
/**
 * Visual QA: bundles once and renders keyframe stills into out/previews/.
 * Default = 6 frames across hook, middle scenes and CTA. Extra frames: node scripts/render-previews.mjs 120 900 ...
 * Add --safe to overlay TikTok/Reels/Shorts UI safe-zone guides on the PNGs.
 */
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "out/previews");
fs.mkdirSync(OUT, { recursive: true });
const ts = fs.readFileSync(path.join(ROOT, "src/data/timeline.ts"), "utf8");
const scenes = JSON.parse(ts.match(/export const SCENES: SceneTiming\[\] = (\[[\s\S]*?\]);/)[1]);
const at = (id, t) => { const s = scenes.find((x) => x.id === id); return Math.round(s.startFrame + (s.endFrame - s.startFrame) * t); };

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const frames = args.length
  ? args.map((a) => ({ name: `f${a.padStart(4, "0")}`, frame: Number(a) }))
  : [
      { name: "1_hook", frame: at("hook", 0.55) },
      { name: "2_problem", frame: at("problem", 0.85) },
      { name: "3_bacteria", frame: at("bacteria", 0.8) },
      { name: "4_gas", frame: at("gas", 0.92) },
      { name: "5_summary", frame: at("summary", 0.95) },
      { name: "6_cta", frame: at("cta", 0.97) },
    ];

const browserExecutable = fs.existsSync("/opt/pw-browsers/chromium_headless_shell") ? "/opt/pw-browsers/chromium_headless_shell" : null;
const serveUrl = await bundle({ entryPoint: path.join(ROOT, "src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Main", inputProps: { withAudio: false }, browserExecutable });
for (const f of frames) {
  const output = path.join(OUT, `${f.name}.png`);
  await renderStill({ composition, serveUrl, output, frame: f.frame, inputProps: { withAudio: false }, browserExecutable, imageFormat: "png" });
  console.log(`  still ${f.name} (frame ${f.frame}) -> ${path.relative(ROOT, output)}`);
}
