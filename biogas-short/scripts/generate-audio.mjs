#!/usr/bin/env node
/**
 * Audio + timing pipeline.
 *
 *  script/storyboard.json
 *    -> per-scene TTS (edge-tts or ElevenLabs) with word-level timestamps
 *    -> trims lead/tail silence, snaps every scene to whole frames, concatenates
 *    -> public/voiceover.mp3            (voice only)
 *    -> public/mix.mp3                  (voice + procedural music @ -18 dB + procedural SFX)
 *    -> src/data/captions.json          (every word with seconds + frames)
 *    -> src/data/timeline.ts            (scene frames, cue frames, camera keyframes, SFX list)
 *
 * Usage: node scripts/generate-audio.mjs [--reuse-tts]
 *   Style B (3D):  BOARD=script/storyboard_3d.json DATA_DIR=src/data3d AUDIO_DIR=public/3d node scripts/generate-audio.mjs
 *   TTS provider comes from storyboard meta.tts.provider ("edge-tts" | "elevenlabs");
 *   override with TTS_PROVIDER=elevenlabs (needs ELEVENLABS_API_KEY, optional ELEVENLABS_VOICE_ID).
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SR = 48000;
const BOARD = path.resolve(ROOT, process.env.BOARD || "script/storyboard.json");
const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || "src/data");
const AUDIO_DIR = path.resolve(ROOT, process.env.AUDIO_DIR || "public");
const board = JSON.parse(fs.readFileSync(BOARD, "utf8"));
const FPS = board.meta.fps;
const SPF = SR / FPS; // samples per frame (1600)
const TMP = path.join(ROOT, "public/_tmp", path.basename(BOARD, ".json"));
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });
const reuse = process.argv.includes("--reuse-tts");
const provider = process.env.TTS_PROVIDER || board.meta.tts.provider || "edge-tts";

const dB = (d) => Math.pow(10, d / 20);
const norm = (w) => w.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]/g, "");

// ---------------------------------------------------------------- 1. TTS
async function ttsElevenLabs() {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set");
  const voice = process.env.ELEVENLABS_VOICE_ID || "pNInz6obpgDQGcFmaJgB";
  for (const scene of board.scenes) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text: scene.text, model_id: "eleven_multilingual_v2", output_format: "mp3_44100_128" }),
    });
    if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`);
    const j = await res.json();
    fs.writeFileSync(path.join(TMP, `${scene.id}.mp3`), Buffer.from(j.audio_base64, "base64"));
    const { characters: ch, character_start_times_seconds: st, character_end_times_seconds: en } = j.alignment;
    const words = [];
    let cur = null;
    ch.forEach((c, i) => {
      if (/\s/.test(c)) { if (cur) words.push(cur); cur = null; return; }
      if (!cur) cur = { text: "", start: st[i], end: en[i] };
      cur.text += c; cur.end = en[i];
    });
    if (cur) words.push(cur);
    words.forEach((w) => (w.text = w.text.replace(/^[^\w]+|[^\w]+$/g, "")));
    fs.writeFileSync(path.join(TMP, `${scene.id}.words.json`), JSON.stringify(words.filter((w) => w.text), null, 1));
    console.log(`  tts ${scene.id}: ${words.length} words (elevenlabs)`);
  }
}

async function runTTS() {
  const have = board.scenes.every((s) => fs.existsSync(path.join(TMP, `${s.id}.words.json`)));
  if (reuse && have) return console.log("• Reusing cached TTS in public/_tmp");
  console.log(`• Synthesizing voice with ${provider}`);
  if (provider === "elevenlabs") return ttsElevenLabs();
  const r = spawnSync("python3", [path.join(ROOT, "scripts/tts_edge.py"), BOARD, TMP], { stdio: "inherit" });
  if (r.status !== 0) throw new Error("edge-tts failed (pip install edge-tts)");
}

// ---------------------------------------------------------------- helpers
function decode(file) {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"], { maxBuffer: 1 << 30 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4).slice();
}
function writeWav(file, chans) {
  const n = chans[0].length, c = chans.length;
  const b = Buffer.alloc(44 + n * c * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * c * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, chans[k][i])) * 32767), o); o += 2; }
  fs.writeFileSync(file, b);
}
function encodeMp3(wav, mp3, loudnorm) {
  const af = loudnorm ? ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"] : [];
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, ...af, "-ar", String(SR), "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k", mp3]);
}
let seed = 1337;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;

// ---------------------------------------------------------------- 2. assemble VO + timing
/** Shorten pauses between words to at most maxGap seconds (cut from the middle of the gap, 6 ms crossfade). */
function compactPauses(pcm, words, maxGap) {
  const out = [], nw = words.map((x) => ({ ...x }));
  let src = 0, removed = 0;
  const XF = Math.round(0.006 * SR);
  for (let i = 0; i < words.length - 1; i++) {
    const gap = words[i + 1].start - words[i].end;
    if (gap > maxGap) {
      const cutLen = Math.round((gap - maxGap) * SR);
      const cutAt = Math.round((words[i].end + maxGap / 2) * SR);
      const keep = pcm.slice(src, cutAt);
      const after = pcm.subarray(cutAt + cutLen, cutAt + cutLen + XF);
      for (let k = 0; k < XF && k < keep.length && k < after.length; k++) {
        const t = k / XF, j = keep.length - XF + k;
        keep[j] = keep[j] * (1 - t) + after[k] * t;
      }
      out.push(keep);
      src = cutAt + cutLen + XF;
      removed += (cutLen + XF) / SR;
    }
    nw[i + 1].start = +(words[i + 1].start - removed).toFixed(3);
    nw[i + 1].end = +(words[i + 1].end - removed).toFixed(3);
  }
  out.push(pcm.slice(src));
  const total = out.reduce((n, a) => n + a.length, 0);
  const res = new Float32Array(total);
  let o = 0;
  for (const a of out) { res.set(a, o); o += a.length; }
  return { pcm: res, w: nw };
}

function assemble() {
  console.log("• Trimming, frame-snapping and concatenating scenes");
  const parts = [], words = [], scenes = [], cues = {}, camera = [], sfx = [];
  let cursor = 0; // samples
  board.scenes.forEach((scene, si) => {
    const raw = decode(path.join(TMP, `${scene.id}.mp3`));
    const w0 = JSON.parse(fs.readFileSync(path.join(TMP, `${scene.id}.words.json`), "utf8"));
    const { pcm, w } = compactPauses(raw, w0, board.meta.maxPauseSec ?? 0.3);
    const lead = si === 0 ? 0.03 : 0.05;
    const tail = scene.tailSec ?? 0.22;
    const t0 = Math.max(0, w[0].start - lead);
    const t1 = w[w.length - 1].end + tail;
    let len = Math.round((t1 - t0) * SR);
    len = Math.ceil(len / SPF) * SPF; // whole frames => zero drift between audio and visuals
    const seg = new Float32Array(len);
    const s0 = Math.round(t0 * SR);
    seg.set(pcm.subarray(s0, Math.min(pcm.length, s0 + len)));
    for (let i = 0; i < 240 && i < len; i++) seg[len - 1 - i] *= i / 240; // de-click tail
    parts.push(seg);

    const startSec = cursor / SR;
    const startFrame = cursor / SPF;
    const endFrame = (cursor + len) / SPF;
    const sw = w.map((x, i) => {
      const start = startSec + (x.start - t0), end = startSec + (x.end - t0);
      return { text: x.text, start: +start.toFixed(3), end: +end.toFixed(3), startFrame: Math.round(start * FPS), endFrame: Math.max(Math.round(start * FPS) + 1, Math.round(end * FPS)), scene: scene.id, index: i, keyword: (scene.captionKeywords || []).map(norm).includes(norm(x.text)) };
    });
    // recover punctuation from the script so captions can break on sentence/clause ends
    const tokens = scene.text.split(/\s+/);
    let j = 0;
    for (const x of sw) {
      let k = j;
      while (k < tokens.length && !norm(tokens[k]).startsWith(norm(x.text))) k++;
      if (k < tokens.length) {
        const tok = tokens[k];
        x.display = norm(tok) === norm(x.text) ? tok.replace(/[.,!?;:]+$/, "") : x.text;
        const p = (tok.match(/[.,!?;:]+$/) || [""])[0];
        x.punct = p;
        x.breakAfter = /[.!?]/.test(p) ? 2 : /[,;:]/.test(p) ? 1 : 0;
        j = k + 1;
      } else { x.display = x.text; x.punct = ""; x.breakAfter = 0; }
    }
    words.push(...sw);
    scenes.push({ id: scene.id, beat: scene.beat ?? "", stop: scene.stop ?? 0, header: scene.header ?? "", time: scene.time ?? "", startFrame, endFrame, durationInFrames: endFrame - startFrame });

    const find = (word, nth = 1) => {
      const hits = sw.filter((x) => norm(x.text) === norm(word));
      if (!hits.length) throw new Error(`Scene "${scene.id}": cue word "${word}" not spoken. Words: ${sw.map((x) => x.text).join(" ")}`);
      return hits[Math.min(nth, hits.length) - 1];
    };
    const LEAD = 2; // visuals land ~2 frames before the syllable: reads as perfectly in sync
    for (const c of scene.cues || []) {
      const f = Math.max(startFrame, find(c.word, c.nth).startFrame - LEAD);
      cues[c.id] = f;
      const type = c.sfx ?? board.meta.defaultCueSfx;
      if (type && type !== "none") sfx.push({ frame: f, type, soft: board.meta.music === "cinematic" });
    }
    for (const k of scene.camera || []) {
      const f = k.at === "start" ? startFrame : Math.max(startFrame, find(k.at, k.nth).startFrame - 4);
      camera.push({ frame: f, x: k.x, y: k.y, scale: k.scale, scene: scene.id });
      if (si > 0 || k.at !== "start") sfx.push({ frame: f, type: "whoosh", soft: true });
    }
    if (board.meta.music === "cinematic" && si > 0) sfx.push({ frame: startFrame, type: "whoosh" });
    cursor += len;
  });
  for (const e of board.meta.openSfx || []) sfx.push({ frame: e.frame ?? 0, type: e.type });
  const vo = new Float32Array(cursor);
  let o = 0;
  for (const p of parts) { vo.set(p, o); o += p.length; }
  // de-duplicate SFX that would stack within 6 frames (keep the explicit one)
  sfx.sort((a, b) => a.frame - b.frame || (a.soft ? 1 : -1));
  const sfxClean = sfx.filter((s, i) => !sfx.slice(0, i).some((p) => Math.abs(p.frame - s.frame) < 6 && (s.soft || p.type === s.type)));
  return { vo, words, scenes, cues, camera, sfx: sfxClean, totalFrames: cursor / SPF };
}

// ---------------------------------------------------------------- 3. procedural music
function karplus(freq, dur, amp, bright = 0.5) {
  const n = Math.round(dur * SR), out = new Float32Array(n), p = Math.max(2, Math.round(SR / freq));
  const buf = new Float32Array(p);
  for (let i = 0; i < p; i++) buf[i] = rnd() * amp;
  let idx = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const cur = buf[idx];
    const next = 0.5 * (cur + buf[(idx + 1) % p]) * 0.996;
    buf[idx] = bright * next + (1 - bright) * (0.5 * (next + prev));
    prev = next;
    out[i] = cur;
    idx = (idx + 1) % p;
  }
  return out;
}
function music(totalSec) {
  console.log("• Composing procedural background music");
  const n = Math.round(totalSec * SR), L = new Float32Array(n), R = new Float32Array(n);
  const bpm = 108, beat = 60 / bpm;
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // D - A - Bm - G (I V vi IV), two bars each
  const chords = [[62, 66, 69, 74], [57, 61, 64, 69], [59, 62, 66, 71], [55, 59, 62, 67]];
  const add = (sig, at, gl, gr) => { const s = Math.round(at * SR); for (let i = 0; i < sig.length && s + i < n; i++) { L[s + i] += sig[i] * gl; R[s + i] += sig[i] * gr; } };
  const pattern = [0, 2, 1, 3, 2, 1, 3, 2];
  for (let b = 0, t = 0; t < totalSec; b++, t = b * beat) {
    const bar = Math.floor(b / 4), ch = chords[Math.floor(bar / 2) % 4];
    // eighth-note pluck arpeggio
    for (let e = 0; e < 2; e++) {
      const note = ch[pattern[(b * 2 + e) % 8]] + 12;
      add(karplus(midi(note), beat * 1.6, 0.32, 0.55), t + e * beat / 2, e ? 0.55 : 0.85, e ? 0.85 : 0.55);
    }
    // bass on 1 and 3
    if (b % 2 === 0) {
      const f = midi(ch[0] - 24), d = beat * 1.8, s = new Float32Array(Math.round(d * SR));
      for (let i = 0; i < s.length; i++) { const tt = i / SR; s[i] = (Math.sin(2 * Math.PI * f * tt) + 0.25 * Math.sin(4 * Math.PI * f * tt)) * Math.exp(-tt * 3) * Math.min(1, tt * 200) * 0.5; }
      add(s, t, 0.8, 0.8);
      // soft kick
      const k = new Float32Array(Math.round(0.25 * SR));
      let ph = 0;
      for (let i = 0; i < k.length; i++) { const tt = i / SR; ph += 2 * Math.PI * (45 + 90 * Math.exp(-tt * 35)) / SR; k[i] = Math.sin(ph) * Math.exp(-tt * 14) * 0.75; }
      add(k, t, 0.7, 0.7);
    }
    // off-beat shaker + clap on 2/4
    const sh = new Float32Array(Math.round(0.06 * SR));
    let lp = 0;
    for (let i = 0; i < sh.length; i++) { const x = rnd(); lp += 0.5 * (x - lp); sh[i] = (x - lp) * Math.exp(-i / SR * 70) * 0.22; }
    add(sh, t + beat / 2, 0.5, 0.7);
    if (b % 2 === 1) {
      const cl = new Float32Array(Math.round(0.14 * SR));
      let l2 = 0;
      for (let i = 0; i < cl.length; i++) { const x = rnd(); l2 += 0.25 * (x - l2); cl[i] = l2 * Math.exp(-i / SR * 28) * 0.45; }
      add(cl, t, 0.6, 0.6);
    }
  }
  // warm pad
  for (let i = 0; i < n; i++) {
    const t = i / SR, bar = Math.floor(t / beat / 4), ch = chords[Math.floor(bar / 2) % 4];
    let v = 0;
    for (const m of ch.slice(0, 3)) v += Math.sin(2 * Math.PI * midi(m) * t + m) * 0.035;
    v *= 0.8 + 0.2 * Math.sin(t * 1.3);
    L[i] += v; R[i] += v;
  }
  const fadeIn = 0.4 * SR, fadeOut = 1.8 * SR;
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, i / fadeIn, (n - i) / fadeOut) / peak;
    L[i] *= g; R[i] *= g;
  }
  return [L, R];
}

// cinematic score for Style B: felt-piano arpeggios, warm pad, sub drone and shimmer, ~78 BPM
function musicCinematic(totalSec) {
  console.log("• Composing procedural cinematic score");
  const n = Math.round(totalSec * SR), L = new Float32Array(n), R = new Float32Array(n);
  const beat = 60 / 78;
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // Dmaj9 - Bm7 - Gmaj7 - Asus4, one bar each
  const chords = [[50, 57, 62, 66, 69, 76], [47, 54, 59, 62, 66, 73], [43, 50, 59, 62, 66, 71], [45, 52, 57, 62, 64, 69]];
  const add = (sig, at, gl, gr) => { const s0 = Math.round(at * SR); for (let i = 0; i < sig.length && s0 + i < n; i++) { L[s0 + i] += sig[i] * gl; R[s0 + i] += sig[i] * gr; } };
  const piano = (f, dur, amp) => {
    const s = new Float32Array(Math.round(dur * SR));
    for (let i = 0; i < s.length; i++) {
      const t = i / SR;
      const env = Math.min(1, t * 300) * (0.65 * Math.exp(-t * 2.2) + 0.35 * Math.exp(-t * 0.6));
      s[i] = (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 3) + 0.12 * Math.sin(6 * Math.PI * f * t) * Math.exp(-t * 5)) * env * amp;
    }
    return s;
  };
  const arp = [3, 4, 5, 4, 3, 5, 4, 2];
  for (let b = 0, t = 0; t < totalSec; b++, t = b * beat / 2) {
    const ch = chords[Math.floor(b / 8) % 4];
    const note = ch[arp[b % 8]];
    const pan = 0.5 + 0.3 * Math.sin(b * 0.9);
    add(piano(midi(note), beat * 3, 0.22), t, 1 - pan * 0.6, 0.4 + pan * 0.6);
    if (b % 8 === 0) { add(piano(midi(ch[0]), beat * 6, 0.35), t, 0.8, 0.8); add(piano(midi(ch[1]), beat * 6, 0.18), t + 0.02, 0.7, 0.9); }
  }
  for (let i = 0; i < n; i++) {
    const t = i / SR, ch = chords[Math.floor(t / (beat * 4)) % 4];
    const tb = (t % (beat * 4)) / (beat * 4);
    const swell = 0.6 + 0.4 * Math.sin(Math.PI * tb);
    let v = 0;
    for (const m of ch.slice(1, 4)) v += (Math.sin(2 * Math.PI * midi(m) * t) + 0.5 * Math.sin(2 * Math.PI * midi(m) * 1.003 * t + 1)) * 0.03;
    v += Math.sin(2 * Math.PI * midi(ch[0] - 12) * t) * 0.07; // sub drone
    v += Math.sin(2 * Math.PI * midi(ch[5] + 12) * t + Math.sin(t * 5)) * 0.008 * (0.5 + 0.5 * Math.sin(t * 0.7)); // shimmer
    v *= swell;
    L[i] += v; R[i] += v * 0.98;
  }
  // soft heartbeat pulse
  for (let b = 0, t = 0; t < totalSec; b += 2, t = b * beat) {
    const k = new Float32Array(Math.round(0.3 * SR));
    let ph = 0;
    for (let i = 0; i < k.length; i++) { const tt = i / SR; ph += 2 * Math.PI * (48 + 30 * Math.exp(-tt * 25)) / SR; k[i] = Math.sin(ph) * Math.exp(-tt * 10) * 0.35; }
    add(k, t, 0.7, 0.7);
  }
  const fadeIn = 0.8 * SR, fadeOut = 2.2 * SR;
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  for (let i = 0; i < n; i++) { const g = Math.min(1, i / fadeIn, (n - i) / fadeOut) / peak; L[i] *= g; R[i] *= g; }
  return [L, R];
}

// ---------------------------------------------------------------- 4. procedural SFX
function sfxSample(type) {
  const mk = (d) => new Float32Array(Math.round(d * SR));
  if (type === "whoosh") {
    const d = 0.5, s = mk(d); let lp = 0, lp2 = 0;
    for (let i = 0; i < s.length; i++) { const t = i / s.length; const fc = 300 + 3500 * Math.sin(Math.PI * t); const a = 1 - Math.exp(-2 * Math.PI * fc / SR); const x = rnd(); lp += a * (x - lp); lp2 += a * (lp - lp2); s[i] = lp2 * Math.pow(Math.sin(Math.PI * t), 2) * 1.6; }
    return s;
  }
  if (type === "pop") {
    const s = mk(0.12); let ph = 0;
    for (let i = 0; i < s.length; i++) { const t = i / SR; ph += 2 * Math.PI * (380 + 900 * Math.min(1, t / 0.04)) / SR; s[i] = Math.sin(ph) * Math.exp(-t * 38) * Math.min(1, t * 2000); }
    return s;
  }
  if (type === "click") {
    const s = mk(0.05);
    for (let i = 0; i < s.length; i++) { const t = i / SR; s[i] = (Math.sin(2 * Math.PI * 2400 * t) * 0.6 + rnd() * 0.4) * Math.exp(-t * 140); }
    return s;
  }
  if (type === "ding") {
    const s = mk(0.8);
    for (let i = 0; i < s.length; i++) { const t = i / SR; s[i] = (Math.sin(2 * Math.PI * 1318.5 * t) + 0.45 * Math.sin(2 * Math.PI * 1975.5 * t) + 0.2 * Math.sin(2 * Math.PI * 2637 * t)) * Math.exp(-t * 6) * Math.min(1, t * 1500) * 0.55; }
    return s;
  }
  if (type === "buzz") {
    const s = mk(0.22);
    for (let i = 0; i < s.length; i++) { const t = i / SR; const sq = Math.sign(Math.sin(2 * Math.PI * 140 * t)) * 0.5 + Math.sin(2 * Math.PI * 147 * t) * 0.5; s[i] = sq * Math.exp(-t * 9) * Math.min(1, t * 800) * 0.35; }
    return s;
  }
  if (type === "bloop") {
    const s = mk(0.2); let ph = 0;
    for (let i = 0; i < s.length; i++) { const t = i / SR; ph += 2 * Math.PI * (220 + 520 * (t / 0.2)) / SR; s[i] = Math.sin(ph) * Math.exp(-t * 16) * Math.min(1, t * 900); }
    return s;
  }
  if (type === "hiss") {
    // gas rushing through a pipe: band-passed noise that swells and fades
    const d = 1.4, s = mk(d); let lp = 0, hp = 0;
    for (let i = 0; i < s.length; i++) { const t = i / s.length; const x = rnd(); lp += 0.35 * (x - lp); hp = lp - (hp * 0.995 + lp * 0.005); s[i] = (x - lp) * 0.9 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.6)), 1.5) * (1 - 0.4 * t); }
    return s;
  }
  if (type === "ignite" || type === "flame") {
    // stove ignition: low 'whoomp' + soft burner roar that settles
    const d = 1.8, s = mk(d); let lp = 0, lp2 = 0, ph = 0;
    for (let i = 0; i < s.length; i++) {
      const t = i / SR, x = rnd();
      lp += 0.08 * (x - lp); lp2 += 0.3 * (x - lp2);
      const roar = (lp * 2.2 + (lp2 - lp) * 0.5) * Math.min(1, t * 30) * (0.55 + 0.45 * Math.exp(-t * 3)) * Math.min(1, (d - t) * 2.5);
      ph += 2 * Math.PI * (70 + 120 * Math.exp(-t * 18)) / SR;
      const whoomp = type === "ignite" ? Math.sin(ph) * Math.exp(-t * 9) * Math.min(1, t * 400) * 0.9 : 0;
      s[i] = roar + whoomp;
    }
    return s;
  }
  return mk(0.01);
}

// ---------------------------------------------------------------- main
await runTTS();
const T = assemble();
const totalSec = T.totalFrames / FPS;
console.log(`• Voice length ${totalSec.toFixed(2)}s = ${T.totalFrames} frames @ ${FPS}fps`);

// normalise VO peak to -1 dBFS
let vp = 0;
for (const v of T.vo) vp = Math.max(vp, Math.abs(v));
for (let i = 0; i < T.vo.length; i++) T.vo[i] *= dB(-1) / vp;

const [mL, mR] = board.meta.music === "cinematic" ? musicCinematic(totalSec) : music(totalSec);
const sL = new Float32Array(T.vo.length), sR = new Float32Array(T.vo.length);
const sfxGain = { whoosh: -6, pop: -4, click: -6, ding: -7, buzz: -8, bloop: -5, hiss: -4, ignite: 0, flame: -2 };
for (const e of T.sfx) {
  const smp = sfxSample(e.type), g = dB(sfxGain[e.type] ?? -6) * (e.soft ? 0.55 : 1), at = Math.round((e.frame / FPS) * SR);
  const pan = e.type === "whoosh" ? 0.25 : 0;
  for (let i = 0; i < smp.length && at + i < sL.length; i++) { sL[at + i] += smp[i] * g * (1 - pan); sR[at + i] += smp[i] * g * (1 + pan) * 0.85; }
}
// Bed levels relative to the voice: music -18 dB, SFX -12 dB
const MUSIC = dB(-18), SFX = dB(-12);
const outL = new Float32Array(T.vo.length), outR = new Float32Array(T.vo.length);
for (let i = 0; i < T.vo.length; i++) {
  outL[i] = T.vo[i] + mL[i] * MUSIC + sL[i] * SFX;
  outR[i] = T.vo[i] + mR[i] * MUSIC + sR[i] * SFX;
}
writeWav(path.join(TMP, "voiceover.wav"), [T.vo]);
writeWav(path.join(TMP, "mix.wav"), [outL, outR]);
writeWav(path.join(TMP, "music.wav"), [mL, mR]);
console.log(`• Encoding ${path.relative(ROOT, AUDIO_DIR)}/voiceover.mp3 + mix.mp3`, " (loudness-normalised to -14 LUFS)");
encodeMp3(path.join(TMP, "voiceover.wav"), path.join(AUDIO_DIR, "voiceover.mp3"), true);
encodeMp3(path.join(TMP, "mix.wav"), path.join(AUDIO_DIR, "mix.mp3"), true);

fs.writeFileSync(path.join(DATA_DIR, "captions.json"), JSON.stringify({ fps: FPS, words: T.words }, null, 1));
const ts = `// AUTO-GENERATED by scripts/generate-audio.mjs from script/storyboard.json — do not edit by hand.
// Every frame below is derived from the real voiceover word timestamps.
export const FPS = ${FPS};
export const DURATION_IN_FRAMES = ${T.totalFrames};
export const HANDLE = ${JSON.stringify(board.meta.handle)};

export type SceneId = ${T.scenes.map((s) => JSON.stringify(s.id)).join(" | ")};
export interface SceneTiming { id: SceneId; beat: string; stop: number; header: string; time: string; startFrame: number; endFrame: number; durationInFrames: number }
export interface CameraKey { frame: number; x: number; y: number; scale: number; scene: SceneId }

export const SCENES: SceneTiming[] = ${JSON.stringify(T.scenes, null, 2)};

/** Absolute frame at which each named visual cue fires (locked to a spoken word). */
export const CUES = ${JSON.stringify(T.cues, null, 2)} as const;
export type CueId = keyof typeof CUES;

/** Virtual-camera keyframes (world coordinates of the view centre + zoom). */
export const CAMERA_KEYS: CameraKey[] = ${JSON.stringify(T.camera, null, 2)};

/** SFX that were mixed into public/mix.mp3 (for reference / debugging). */
export const SFX_EVENTS = ${JSON.stringify(T.sfx)};

export const sceneById = (id: SceneId) => SCENES.find((s) => s.id === id)!;
`;
fs.writeFileSync(path.join(DATA_DIR, "timeline.ts"), ts);
console.log(`• Wrote ${path.relative(ROOT, DATA_DIR)}/captions.json (${T.words.length} words) and timeline.ts (${T.scenes.length} scenes, ${Object.keys(T.cues).length} cues, ${T.camera.length} camera keys, ${T.sfx.length} sfx)`);
