#!/usr/bin/env python3
"""Turn a script, one voice take and one picture per line into a finished vertical Short.

  python3 toon_short.py prompts --project P    # art/prompts.json: one picture prompt per line, from script.json
  python3 toon_short.py voice   --project P    # audio/takes/T01.wav -> per-line clips, tight pauses, audio/timing.json
  python3 toon_short.py audio   --project P    # sound effects, score and ambience, mixed under the voice
  python3 toon_short.py render  --project P    # out/short.mp4 (1080x1920, 30 fps); --draft for a fast 540x960 check
  python3 toon_short.py stills  --project P    # out/stills.jpg: a contact sheet of every shot at its hit word
  python3 toon_short.py all     --project P    # voice, audio, render

The picture for line N is art/NN.png (any size; 9:16 is best): AI pictures, or stick-figure scenes drawn in code
with stickdraw.py (a project's draw_scenes.py). A missing picture renders as a labelled card,
so a draft can be cut before every picture exists. See ../SKILL.md for the script.json fields.
"""
import argparse
import importlib.util
import json
import math
import multiprocessing
import os
import pathlib
import re
import subprocess
import sys
import unicodedata

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SK = pathlib.Path(__file__).resolve().parents[2] / "cinematic-film" / "scripts"
W, H, FPS, SR = 1080, 1920, 30, 48000
YELLOW, INK, WHITE, RED = (244, 196, 48), (20, 18, 16), (250, 247, 240), (196, 38, 38)
MONTHS = (r"^(January|February|March|April|May|June|July|August|September|October|November|December|\d{4}\b|\d+ (days|years|months) later"
          r"|जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर|\d+ (दिन|साल|महीने) बाद)")
STOPS = ".,:;?!।"


def norm(word):
    """A word reduced to its letters and digits, for matching: works for Hindi as well as English."""
    return "".join(ch for ch in word.lower() if ch.isalnum() or unicodedata.category(ch).startswith("M"))


def letters(text):
    """How many letters a word or line has: the basis of its timing.

    Devanagari and Latin: letters plus combining marks. Telugu: aksharas (spoken syllables), because one
    Telugu syllable is 1 to 3 code points (నువ్వు is 6 code points but 2 syllables)."""
    n, prev = 0, ""
    for ch in text:
        if is_telugu(ch):
            if unicodedata.category(ch) == "Lo" and prev != "\u0c4d":   # a consonant or vowel not joined by a virama
                n += 1
        elif unicodedata.category(ch)[0] in "LM":
            n += 1
        prev = ch
    return n


def is_hindi(text):
    return any("\u0900" <= ch <= "\u097f" for ch in text)


def is_telugu(text):
    return any("\u0c00" <= ch <= "\u0c7f" for ch in text)


def run(cmd, **kw):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit(f"FAILED: {' '.join(map(str, cmd))}\n{r.stderr[-2000:]}")
    return r.stdout


# ------------------------------------------------------------------ project
class Project:
    def __init__(self, path):
        self.dir = pathlib.Path(path).resolve()
        self.script = json.loads((self.dir / "script.json").read_text())
        self.lines = [l for t in self.script["takes"] for l in t["lines"]]
        tp = self.dir / "audio" / "timing.json"
        if tp.exists():
            tim = json.loads(tp.read_text())
            self.seg = {s["id"]: s for s in tim["segments"]}
            self.total = tim["total_duration"]
        font = self.dir / "fonts" / "cond.ttf"
        if not font.exists():
            sys.exit(f"{font} missing: run {SK / 'get_fonts.py'} --project {self.dir} (Bebas Neue, open licence)")
        self.font = str(font)
        hi = self.dir / "fonts" / "hindi.ttf"            # Devanagari captions and hook text (Mukta ExtraBold, OFL)
        self.font_hi = str(hi) if hi.exists() else None
        te = self.dir / "fonts" / "telugu.ttf"           # Telugu captions and hook text (Noto Sans Telugu ExtraBold, OFL)
        self.font_te = str(te) if te.exists() else None

    def L(self, i): return self.seg[i]["start"]
    def E(self, i): return self.seg[i]["end"]

    def words(self, line):
        """(word, time) for every caption word of a line, timed by each word's share of the letters.

        If audio/words.json exists (real word times from speech recognition: {"words": [{"text", "start"}, ...]} on
        the narration timeline), caption words that match a recognised word snap to its real start, and the words in
        between are spread between those anchors. The caption text itself always comes from the script."""
        L, E = self.L(line["id"]), self.E(line["id"])
        est = word_times(line["text"], L, E)
        asr = getattr(self, "asr", None)
        if asr is None:
            f = self.dir / "audio" / "words.json"
            self.asr = asr = json.loads(f.read_text())["words"] if f.exists() else []
        cand = [w for w in asr if L - 0.2 <= w["start"] <= E + 0.1]
        if not cand:
            return est
        spoken = {"1": "one", "2": "two", "5": "five", "6": "six", "7": "seven", "am": "am", "a.m.": "am"}
        key = lambda s: spoken.get(norm(s), norm(s))
        anchors, j = [(L, L)], 0
        for (w, te) in est:
            k = key(w)
            for jj in range(j, len(cand)):
                if key(cand[jj]["text"]) == k and k:
                    anchors.append((te, cand[jj]["start"]))
                    j = jj + 1
                    break
        anchors.append((E, max(E, anchors[-1][1] + 0.05)))
        out = []
        for (w, te) in est:
            for (a0, r0), (a1, r1) in zip(anchors, anchors[1:]):
                if a0 <= te <= a1:
                    out.append((w, r0 + (te - a0) / max(1e-6, a1 - a0) * (r1 - r0)))
                    break
            else:
                out.append((w, te))
        return out

    def W(self, line, word):
        """Time the narrator reaches `word` in `line` (first caption word that starts with it)."""
        key = norm(word)
        for w, t in self.words(line):
            if norm(w).startswith(key):
                return t
        return self.L(line["id"]) + 0.4 * (self.E(line["id"]) - self.L(line["id"]))

    def shots(self):
        """[(line, t0, t1)]: each picture is up from just before its line starts until the next one."""
        starts = [0.0] + [max(0.0, self.L(l["id"]) - 0.12) for l in self.lines[1:]]
        ends = starts[1:] + [self.total]
        return list(zip(self.lines, starts, ends))


def word_times(text, t0, t1):
    disp = text.replace('"', "").split()
    lens = []
    for w in disp:
        n = letters(w)
        digits = re.sub(r"[^0-9]", "", w)
        if digits:                       # "1944" is spoken as four syllables, not four letters
            n = max(n, 3 * len(digits) + 4)
        lens.append(max(1, n) + (3 if w[-1] in STOPS else 0))
    s, acc, out = sum(lens), 0, []
    for w, n in zip(disp, lens):
        out.append((w, t0 + (t1 - t0) * acc / s))
        acc += n
    return out


# ------------------------------------------------------------------ prompts
def cmd_prompts(p):
    st = p.script.get("style", {})
    chars = p.script.get("characters", {})
    head, tail = st.get("prompt_head", ""), st.get("prompt_tail", "")
    out = {}
    for l in p.lines:
        scene = l["picture"]
        for k, v in chars.items():
            scene = scene.replace(k, v["ref"])
        out[f"{l['id']:02d}"] = f"{head}{scene}{tail}"
    (p.dir / "art").mkdir(exist_ok=True)
    (p.dir / "art" / "prompts.json").write_text(json.dumps(out, indent=1))
    names = [n for v in chars.values() for n in v.get("names", [])]
    for k, v in out.items():
        left = [n for n in names if n in v]
        print(f"{k}  {len(v)} chars{'  <-- real name left in prompt: ' + ', '.join(left) if left else ''}")
    print(f"wrote {p.dir / 'art' / 'prompts.json'}")


# ------------------------------------------------------------------ voice
def tighten(path, maxp=0.26, thr=-42):
    """Trim a line clip to its speech and shorten any pause inside it to `maxp` seconds."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).copy()
    fr = int(0.01 * SR)
    e = np.array([20 * np.log10(np.sqrt(np.mean(x[i:i + fr] ** 2)) + 1e-9) for i in range(0, len(x) - fr, fr)])
    voiced = np.where(e > thr)[0]
    if len(voiced) == 0:
        return 0.0
    a, b = voiced[0], voiced[-1]
    keep, cut, i = np.ones(len(x), bool), 0.0, a
    while i <= b:
        if e[i] <= thr:
            j = i
            while j <= b and e[j] <= thr:
                j += 1
            if (j - i) * 0.01 > maxp:
                keep[int((i * 0.01 + maxp / 2) * SR):int((j * 0.01 - maxp / 2) * SR)] = False
                cut += (j - i) * 0.01 - maxp
            i = j
        else:
            i += 1
    keep[:max(0, int((a * 0.01 - 0.04) * SR))] = False
    keep[int(((b + 1) * 0.01 + 0.08) * SR):] = False
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-i", "-", "-c:a", "pcm_s24le", str(path)],
                   input=x[keep].astype(np.float32).tobytes(), check=True)
    return cut


def cmd_voice(p, a):
    print(run([sys.executable, SK / "split_takes.py", "--project", p.dir, "--gap", str(a.gap), "--take-gap", "0.5"]))
    saved = sum(tighten(f, maxp=a.max_pause) for f in sorted((p.dir / "audio" / "lines").glob("seg*.wav")))
    print(f"tightened pauses: -{saved:.2f}s")
    print(run([sys.executable, SK / "build_narration.py", "--project", p.dir, "--lead", "0.25", "--tail", str(a.tail),
               "--target", str(a.target)]))


# ------------------------------------------------------------------ audio
def cmd_audio(p):
    """Effects from the script's cues, a synthesised score and ambience, mixed under the voice."""
    cues = []
    for k, (line, t0, t1) in enumerate(p.shots()):
        if k:
            cues.append({"type": "whoosh", "t": t0 - 0.18, "gain": 0.32})
        for c in line.get("cues", []):
            t = p.W(line, c["word"]) if "word" in c else t0 + c.get("t", 0.0)
            cue = {"type": c["type"], "t": t + c.get("offset", 0.0), "gain": c.get("gain", 0.8)}
            if "dur" in c:
                cue["dur"] = c["dur"]
            cues.append(cue)
    (p.dir / "sfx_cues.json").write_text(json.dumps({"duration": p.total, "cues": cues}, indent=1))
    print(run([sys.executable, SK / "build_sfx.py", "--project", p.dir]))
    bed = make_bed(p)
    st = bed / (np.max(np.abs(bed)) + 1e-9) * 0.89
    from scipy.io import wavfile
    wavfile.write(p.dir / "audio" / "score.wav", SR, (st * 32767).astype(np.int16))
    mix = p.dir / "audio" / "mix.m4a"
    run([sys.executable, SK / "mix_soundtrack.py", "--project", p.dir, "--voice", p.dir / "audio" / "narration.m4a",
         "--sfx", p.dir / "audio" / "sfx.wav", "--music", p.dir / "audio" / "score.wav", "--out", mix,
         "--music-db", "-3", "--sfx-db", "-2", "--duck-ratio", "3", "--duck-threshold", "0.03", "--music-level", "0.08",
         "--music-eq-dip", "4", "--fade-in", "0.02", "--fade-out", str(p.script.get("fade_out", 0.3))])
    lim = p.dir / "audio" / "mix_lim.wav"
    run(["ffmpeg", "-v", "error", "-y", "-i", mix, "-af", "alimiter=limit=0.708:attack=3:release=60:level=disabled:asc=1", "-c:a", "pcm_s24le", lim])
    run(["ffmpeg", "-v", "error", "-y", "-i", lim, "-c:a", "aac", "-b:a", "256k", p.dir / "audio" / "mix_final.m4a"])
    print(f"mix: {p.dir / 'audio' / 'mix_final.m4a'}  ({len(cues)} effect cues)")


def hz(note):
    names = {"C": 0, "C#": 1, "Db": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "Ab": 8, "D#": 3, "A#": 10, "F#": 6, "A": 9, "Bb": 10, "B": 11}
    n, o = note[:-1], int(note[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o + 1) - 69) / 12)


def make_bed(p):
    """Stereo bed from script.json "score": held chords per section, an optional low pulse, and ambience."""
    from scipy import signal
    N = int(p.total * SR)
    t_all = np.arange(N) / SR
    rng = np.random.default_rng(7)
    sc = p.script.get("score", {})

    def at(ref):           # a section boundary: a line id (its start), "end", or seconds as a string "12.5s"
        if ref == "end":
            return p.total
        if isinstance(ref, str) and ref.endswith("s"):
            return float(ref[:-1])
        return max(0.0, p.L(int(ref)) - 0.3)

    def env(a, b, att, rel):
        g = np.zeros(N)
        ia, ib = int(a * SR), min(int(b * SR), N)
        if ib > ia:
            x = np.arange(ib - ia) / SR
            g[ia:ib] = np.minimum(np.clip(x / att, 0, 1), np.clip((b - a - x) / rel, 0, 1)) ** 1.6
        return g

    def pad(freq, a, b, gain, seed, bright=0.45):
        r = np.random.default_rng(seed)
        ia, ib = int(a * SR), min(int(b * SR), N)
        t = t_all[ia:ib]
        out = np.zeros(ib - ia)
        for d in (-0.07, 0.0, 0.06):
            f = freq * 2 ** (d / 12)
            ph = 2 * np.pi * np.cumsum(f * (1 + 0.0025 * np.sin(2 * np.pi * r.uniform(4.2, 5.0) * t))) / SR
            for h in range(1, 7):
                if f * h > 3500:
                    break
                out += bright ** (h - 1) / h * np.sin(h * ph + r.uniform(0, 6))
        res = np.zeros(N)
        res[ia:ib] = out * env(a, b, 1.6, 1.4)[ia:ib] * gain / 3
        return res

    m = np.zeros(N)
    secs = sc.get("sections", [])
    for k, s in enumerate(secs):
        a = at(s["from"])
        b = at(secs[k + 1]["from"]) + 0.6 if k + 1 < len(secs) else p.total
        for j, n in enumerate(s["chord"]):
            m += pad(hz(n), a, b, s.get("gain", 0.5) / len(s["chord"]) ** 0.5, seed=31 * k + j)
    for pl in sc.get("pulse", []):                 # {"from": id, "to": id|"end", "period": s, "note": "A1"}
        n = int(1.0 * SR); x = np.arange(n) / SR
        f = hz(pl.get("note", "A1")) * 2
        thump = np.sin(2 * np.pi * f * x * (1 + 0.6 * np.exp(-x * 30))) * np.exp(-x / 0.28) * (1 - np.exp(-x * 400))
        t, b = at(pl["from"]) + 0.3, at(pl["to"])
        while t < b - 0.4:
            i = int(t * SR); j = min(i + n, N)
            m[i:j] += thump[:j - i] * pl.get("gain", 0.5)
            t += pl["period"]
    m = signal.sosfilt(signal.butter(2, 2400, fs=SR, output="sos"), m)
    m /= np.max(np.abs(m)) + 1e-9

    def dhol(kind, seed):
        """One drum stroke, synthesised: "bass" (low skin, pitch drops), "slap" (high crack), "big" (nagara)."""
        r = np.random.default_rng(seed)
        n = int((0.9 if kind == "big" else 0.35) * SR)
        x = np.arange(n) / SR
        if kind == "slap":
            nz = signal.sosfilt(signal.butter(2, [1500, 5000], btype="band", fs=SR, output="sos"), r.standard_normal(n))
            return (0.7 * nz * np.exp(-x / 0.035) + 0.5 * np.sin(2 * np.pi * 420 * x) * np.exp(-x / 0.06))
        f0, f1, dec = (95, 58, 0.22) if kind == "bass" else (70, 40, 0.5)
        ph = 2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-x * 18)) / SR
        body = np.sin(ph) * np.exp(-x / dec) * (1 - np.exp(-x * 600))
        nz = signal.sosfilt(signal.butter(2, 900, fs=SR, output="sos"), r.standard_normal(n)) * np.exp(-x / 0.03)
        return body + 0.4 * nz

    drums = np.zeros(N)
    pattern = [("bass", 1.0), (None, 0), ("slap", 0.6), ("bass", 0.8), ("bass", 0.9), ("slap", 0.7), ("slap", 0.5), ("slap", 0.8)]
    for k, d in enumerate(sc.get("drums", [])):    # {"from": id, "to": id|"end", "beat": [s at start, s at end], "gain": g}
        a, b = at(d["from"]) + 0.3, at(d["to"])
        b0, b1 = d.get("beat", [0.3, 0.2])
        t, i = a, 0
        while t < b - 0.2:
            kind, g = pattern[i % len(pattern)]
            if kind:
                s_ = dhol(kind, 100 + i)
                j = int(t * SR); e = min(j + len(s_), N)
                drums[j:e] += s_[:e - j] * g * d.get("gain", 0.6)
            u = (t - a) / max(1e-6, b - a)
            t += b0 + (b1 - b0) * u
            i += 1
    for h in sc.get("hush", []):                   # {"line": id, "word": w, "dur": s}: silence, then a big drum on the word
        line = next(l for l in p.lines if l["id"] == h["line"])
        tw = p.W(line, h["word"])
        s_ = dhol("big", 7)
        j = int(tw * SR); e = min(j + len(s_), N)
        drums[j:e] += s_[:e - j] * h.get("gain", 1.0)
    if np.max(np.abs(drums)) > 0:
        drums = drums / np.max(np.abs(drums))

    amb = np.zeros(N)
    for s in sc.get("ambience", []):               # {"kind": "jungle"|"rain"|"wind", "from": id, "to": id|"end", "gain": g}
        a, b = at(s["from"]), at(s["to"])
        g = env(a, b, 1.0, 1.0) * s.get("gain", 0.3)
        noise = rng.standard_normal(N)
        if s["kind"] == "rain":
            x = signal.sosfilt(signal.butter(2, [900, 7000], btype="band", fs=SR, output="sos"), noise)
            x += 0.6 * signal.sosfilt(signal.butter(2, 400, fs=SR, output="sos"), rng.standard_normal(N))
        elif s["kind"] == "wind":
            x = signal.sosfilt(signal.butter(2, [200, 900], btype="band", fs=SR, output="sos"), noise)
            x *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.09 * t_all)
        else:                                       # jungle: cicada shimmer plus scattered bird chirps
            x = signal.sosfilt(signal.butter(4, [4200, 6800], btype="band", fs=SR, output="sos"), noise)
            x *= 0.35 + 0.65 * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * t_all)) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.13 * t_all))
            x *= 0.35
            t = a + rng.uniform(0.3, 1.2)
            while t < b - 0.5:
                f0 = rng.uniform(1800, 3600)
                for c in range(rng.integers(2, 5)):
                    n = int(rng.uniform(0.05, 0.11) * SR)
                    xx = np.arange(n) / SR
                    ch = np.sin(2 * np.pi * np.cumsum(np.linspace(f0, f0 * rng.uniform(1.2, 1.6), n)) / SR) * np.sin(np.pi * xx / xx[-1]) ** 2
                    i = int((t + c * 0.13) * SR)
                    if i + n < N:
                        x[i:i + n] += ch * 2.2
                t += rng.uniform(0.9, 2.6)
        x /= np.max(np.abs(x)) + 1e-9
        amb += x * g
    left = 0.8 * m + 0.6 * amb + 0.9 * drums
    right = 0.8 * np.roll(m, int(0.011 * SR)) + 0.6 * np.roll(amb, int(0.23 * SR)) + 0.9 * drums
    st = np.stack([left, right], 1)
    gate = np.ones(N)
    for h in sc.get("hush", []):                   # the bed drops out for `dur` before the word, comes back on it
        line = next(l for l in p.lines if l["id"] == h["line"])
        tw = p.W(line, h["word"])
        a, b = tw - h.get("dur", 0.5), tw
        ia, ib = int(a * SR), int(b * SR)
        f_ = int(0.08 * SR)
        gate[max(0, ia - f_):ia] = np.minimum(gate[max(0, ia - f_):ia], np.linspace(1, 0, ia - max(0, ia - f_)))
        gate[ia:ib] = 0
        st[ia:ib] = 0
    keep = gate.copy()
    st *= keep[:, None]
    f = int(0.05 * SR)
    st[:f] *= np.linspace(0, 1, f)[:, None]
    st[-f:] *= np.linspace(1, 0, f)[:, None]
    return st


# ------------------------------------------------------------------ picture
MOVES = {   # (zoom start, zoom end, (x, y) start, (x, y) end); x and y run -1..1 across the room the zoom leaves
    "in": (1.02, 1.14, (0, 0.1), (0, -0.15)),
    "out": (1.16, 1.03, (0, -0.2), (0, 0.05)),
    "up": (1.17, 1.17, (0, 0.85), (0, -0.85)),
    "down": (1.17, 1.17, (0, -0.85), (0, 0.85)),
    "left": (1.2, 1.2, (0.85, 0), (-0.85, 0)),
    "right": (1.2, 1.2, (-0.85, 0), (0.85, 0)),
    "hold": (1.06, 1.08, (0, 0), (0, 0)),
}
CYCLE = ["in", "up", "out", "right", "in", "down", "left", "out"]


def smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def load_scenes(p, static=False):
    """The project's draw_scenes.py, if it animates its scenes (ANIMATED = True and a draw(i, A, scale) function)."""
    f = p.dir / "draw_scenes.py"
    if static or not f.exists():
        return None
    spec = importlib.util.spec_from_file_location("draw_scenes", f)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m if getattr(m, "ANIMATED", False) else None


class Picture:
    def __init__(self, p, line, k, size, scenes=None):
        self.line = line
        self.scenes, self.im = None, None
        self.move = MOVES[line.get("move") or CYCLE[k % len(CYCLE)]]
        self.focus = line.get("focus", (0.0, 0.0))     # nudge the whole move toward a point (-1..1)
        if scenes is not None and scenes.animated(line["id"]):
            self.scenes = scenes                        # drawn fresh for every frame
            self.scale = 1.0 if size[0] > W * 0.6 else 0.5
            return
        f = p.dir / "art" / f"{line['id']:02d}.png"
        if f.exists():
            im = Image.open(f).convert("RGB")
        else:
            im = placeholder(p, line, size)
        w, h = size
        # cover the frame at zoom 1, with a little spare resolution for the moves
        s = max(w * 1.3 / im.width, h * 1.3 / im.height)
        s = max(s, w / im.width, h / im.height)
        if s < 1:
            im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        self.im = im

    def frame(self, u, extra_zoom, dx, dy, size, A=None):
        """u: 0..1 through the shot; A: the scene's animation time. Returns the frame as an RGB image of `size`."""
        w, h = size
        im = self.im if self.scenes is None else Image.fromarray(self.scenes.draw(self.line["id"], A, self.scale))
        z0, z1, (x0, y0), (x1, y1) = self.move
        e = smooth(u)
        z = (z0 + (z1 - z0) * e) * extra_zoom
        px = x0 + (x1 - x0) * e + self.focus[0]
        py = y0 + (y1 - y0) * e + self.focus[1]
        iw, ih = im.size
        ch = min(ih, iw * h / w) / z
        cw = ch * w / h
        cx = iw / 2 + max(-1, min(1, px)) * (iw - cw) / 2 + dx * cw / w
        cy = ih / 2 + max(-1, min(1, py)) * (ih - ch) / 2 + dy * ch / h
        cx = min(max(cx, cw / 2), iw - cw / 2)
        cy = min(max(cy, ch / 2), ih - ch / 2)
        return im.resize((w, h), Image.BICUBIC, box=(cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2))


def placeholder(p, line, size):
    w, h = W, H
    im = Image.new("RGB", (w, h), (38, 44, 40))
    d = ImageDraw.Draw(im)
    f1, f2 = ImageFont.truetype(p.font, 84), ImageFont.truetype(p.font, 44)
    d.text((w / 2, h * 0.3), f"PICTURE {line['id']:02d} MISSING", font=f1, fill=YELLOW, anchor="mm")
    y = h * 0.4
    for chunk in re.findall(r".{1,40}(?:\s|$)", line.get("picture", line["text"])):
        d.text((w / 2, y), chunk.strip().upper(), font=f2, fill=(200, 200, 190), anchor="mm")
        y += 56
    return im


class Overlay:
    """Top hook text, the year tag, the recreation label and word-by-word captions."""

    def __init__(self, p, scale):
        self.p, self.s = p, scale
        self.f_cap = ImageFont.truetype(p.font, round(104 * scale))
        self.f_top = ImageFont.truetype(p.font, round(128 * scale))
        self.f_tag = ImageFont.truetype(p.font, round(66 * scale))
        self.f_small = ImageFont.truetype(p.font, round(34 * scale))
        self._fonts = {}
        first = p.lines[0]
        self.top = first.get("top", [])
        self.top_until = p.script.get("top_until", 2.2)
        self.label = p.script.get("label", "ILLUSTRATION")
        self.series = p.script.get("series")      # a small badge, top right, all film long ("Part 1 · ...")
        self.caps = []
        for l in p.lines:
            ws = p.words(l)
            part, cur = [], []
            for i, (w, t) in enumerate(ws):
                cur.append((w, t))
                most = 2 if is_telugu(w) else 3       # Telugu words are long: two per caption
                if len(cur) >= most or w[-1] in STOPS or i == len(ws) - 1:
                    part.append({"words": cur, "t0": cur[0][1]})
                    cur = []
            for x, y in zip(part, part[1:]):
                x["t1"] = y["t0"]
            part[-1]["t1"] = p.E(l["id"]) + 0.25
            self.caps += part
        self.years = [(t0, l.get("year")) for l, t0, _ in p.shots()]
        self.key, self.layer = None, None

    def font(self, text, role, shrink=1.0):
        """The font for a piece of text: Bebas Neue for English, the project's Devanagari or Telugu font otherwise."""
        path, k = self.p.font, 1.0
        if is_telugu(text) and self.p.font_te:
            path, k = self.p.font_te, (1.0 if role == "small" else 0.7)   # Telugu letters are wide and stack; small text stays readable
        elif is_hindi(text) and self.p.font_hi:
            path, k = self.p.font_hi, 0.8
        size = {"cap": 104, "top": 128, "small": 34, "tag": 66}[role] * k * shrink
        key = (path, round(size * self.s))
        if key not in self._fonts:
            self._fonts[key] = ImageFont.truetype(path, key[1], layout_engine=ImageFont.Layout.RAQM)
        return self._fonts[key]

    def state(self, t):
        cap = None
        for k, c in enumerate(self.caps):
            if c["t0"] - 0.04 <= t < c["t1"]:
                cap = (k, max([i for i, (_, wt) in enumerate(c["words"]) if wt <= t + 0.03] or [0]))
                break
        top = None
        if self.top and t < self.top_until + 0.3:
            top = round(min(1.0, t / 0.12, max(0.0, (self.top_until + 0.3 - t) / 0.3)), 2)
        year = None
        for t0, y in self.years:
            if t >= t0:
                year = y
        return cap, top, year

    def draw(self, t, size):
        cap, top, year = self.state(t)
        if (cap, top, year) == self.key:
            return self.layer
        self.key = (cap, top, year)
        w, h = size
        s = self.s
        im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        if year:
            f_tag = self.font(year, "tag")
            l, tt, r, b = d.textbbox((0, 0), year, font=f_tag)
            x, y = round(56 * s), round(150 * s)
            d.rectangle((x, y, x + (r - l) + round(36 * s), y + (b - tt) + round(28 * s)), fill=YELLOW + (240,))
            d.text((x + round(18 * s) - l, y + round(14 * s) - tt), year, font=f_tag, fill=INK + (255,))
            d.text((x + 2, y + (b - tt) + round(40 * s)), self.label, font=self.font(self.label, "small"), fill=(255, 255, 255, 170),
                   stroke_width=round(3 * s), stroke_fill=(0, 0, 0, 120))
        if self.series:
            f_s = self.font(self.series, "small")
            l, tt, r, b = d.textbbox((0, 0), self.series, font=f_s)
            x1, y = w - round(56 * s), round(150 * s)
            x0 = x1 - (r - l) - round(32 * s)
            d.rounded_rectangle((x0, y, x1, y + (b - tt) + round(28 * s)), radius=round(12 * s), fill=(20, 16, 14, 190))
            d.text((x0 + round(16 * s) - l, y + round(14 * s) - tt), self.series, font=f_s, fill=YELLOW + (255,))
        if top:
            a = int(255 * top)
            y = round(330 * s)
            for k, line in enumerate(self.top):
                f_top = self.font(line, "top")
                l, tt, r, b = d.textbbox((0, 0), line, font=f_top)
                x = (w - (r - l)) / 2
                if k == len(self.top) - 1:
                    d.rectangle((x - 24 * s, y + tt - 16 * s, x + (r - l) + 24 * s, y + b + 16 * s), fill=YELLOW + (int(0.95 * a),))
                    d.text((x - l, y), line, font=f_top, fill=INK + (a,))
                else:
                    d.text((x - l, y), line, font=f_top, fill=WHITE + (a,), stroke_width=round(7 * s), stroke_fill=(0, 0, 0, int(0.8 * a)))
                y += (b - tt) + 44 * s
        if cap is not None:
            c = self.caps[cap[0]]
            words = [x.upper() for x, _ in c["words"]]
            sp = 26 * s
            f_cap = self.font(" ".join(words), "cap")
            boxes = [d.textbbox((0, 0), x, font=f_cap) for x in words]
            total = sum(b[2] - b[0] for b in boxes) + sp * (len(words) - 1)
            if total > 0.88 * w:              # a long caption shrinks to fit rather than running off the edge
                f_cap = self.font(" ".join(words), "cap", 0.88 * w / total)
                boxes = [d.textbbox((0, 0), x, font=f_cap) for x in words]
                total = sum(b[2] - b[0] for b in boxes) + sp * (len(words) - 1)
            x = (w - total) / 2
            y = int(h * 0.68)
            for i, (x_, bb) in enumerate(zip(words, boxes)):
                d.text((x - bb[0], y), x_, font=f_cap, fill=(YELLOW if i == cap[1] else WHITE) + (255,),
                       stroke_width=round(8 * s), stroke_fill=(0, 0, 0, 235))
                x += bb[2] - bb[0] + sp
        arr = np.asarray(im, np.float32)
        rows = np.where(arr[..., 3].max(axis=1) > 0)[0]
        self.layer = None if len(rows) == 0 else (rows[0], rows[-1] + 1, arr[rows[0]:rows[-1] + 1, :, :3], arr[rows[0]:rows[-1] + 1, :, 3:4] / 255.0)
        return self.layer


def vignette(size, strength=0.22):
    w, h = size
    y, x = np.mgrid[0:h, 0:w]
    r = np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2) / math.sqrt(2)
    return (1 - strength * np.clip(r - 0.35, 0, 1) ** 1.5 / 0.65 ** 1.5)[..., None].astype(np.float32)


TRANS = {"cut": 0.0, "whip": 0.36, "tilt": 0.42, "push": 0.45, "dissolve": 0.6, "flash": 0.42}
_GRAIN = {}


def is_date(line):
    return bool(line.get("flash") or (line.get("flash") is None and re.match(MONTHS, line["text"])))


def entry(shots, j):
    """How shot j comes in: {"type": cut|whip|tilt|push|dissolve|flash, "dir": left|right|up|down, "dur": s}."""
    tr = dict(shots[j][0].get("in") or {"type": "cut"})
    tr.setdefault("dur", TRANS.get(tr["type"], 0.0))
    return tr


def shot_frame(p, shots, pics, k, t, size, settle=True):
    """Shot k at time t (t may fall a little before or after the shot, inside a transition)."""
    line, t0, t1 = shots[k]
    u = (t - t0) / max(0.01, t1 - t0)
    ez = 1 + 0.045 * (1 - smooth((t - t0) / 0.32)) if (k and settle) else 1.0      # a hard cut lands with a settle
    dx = dy = 0.0
    hit = line.get("hit")
    if hit:
        th = p.W(line, hit)
        amp = line.get("punch", 0.05)
        if t >= th:
            x = t - th
            bump = x / 0.07 if x < 0.07 else math.exp(-(x - 0.07) / 0.4)
            ez *= 1 + amp * bump
            if line.get("shake"):
                dec = math.exp(-x / 0.22) * line["shake"]
                dx = dec * 14 * math.sin(x * 83.0)
                dy = dec * 10 * math.sin(x * 61.0 + 1.3)
    A = None
    if pics[k].scenes is not None:
        words = {}
        for w_, wt in reversed(p.words(line)):
            words[norm(w_)] = wt - t0
        A = pics[k].scenes.Anim(t - t0, t1 - t0, (p.W(line, hit) - t0) if hit else None, words)
    return np.asarray(pics[k].frame(u, ez, dx, dy, size, A), np.float32)


def blur_axis(f, L, axis):
    """Box blur of length L along one axis (the motion blur of a whip pan)."""
    L = int(L)
    if L < 3:
        return f
    pad = [(0, 0)] * 3
    pad[axis] = (L // 2 + 1, L - L // 2)
    c = np.cumsum(np.pad(f, pad, mode="edge"), axis=axis, dtype=np.float32)
    n = f.shape[axis]
    hi = np.take(c, np.arange(L, L + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return (hi - lo) / L


def zoom_center(f, z):
    if abs(z - 1) < 1e-3:
        return f
    h, w = f.shape[:2]
    im = Image.fromarray(np.clip(f, 0, 255).astype(np.uint8))
    cw, ch = w / z, h / z
    box = ((w - cw) / 2, (h - ch) / 2, (w + cw) / 2, (h + ch) / 2) if z > 1 else None
    if z > 1:
        return np.asarray(im.resize((w, h), Image.BICUBIC, box=box), np.float32)
    small = im.resize((max(1, round(w * z)), max(1, round(h * z))), Image.BICUBIC)
    out = Image.new("RGB", (w, h), (0, 0, 0))
    out.paste(im.resize((w, h)), (0, 0))
    out.paste(small, ((w - small.width) // 2, (h - small.height) // 2))
    return np.asarray(out, np.float32)


def compose(a, b, q, tr):
    """Mix outgoing frame a into incoming frame b; q runs 0..1 through the transition."""
    e = smooth(q)
    kind, d = tr["type"], tr.get("dir", "left")
    h, w = a.shape[:2]
    if kind in ("whip", "tilt"):
        vertical = kind == "tilt" or d in ("up", "down")
        n = h if vertical else w
        off = int(round(e * n))
        # the camera travels toward `dir`, so the picture slides the other way
        s = 1 if d in ("left", "up") else -1
        out = np.empty_like(a)
        if vertical:
            if s > 0:
                out[off:], out[:off] = a[:h - off], b[h - off:]
            else:
                out[:h - off], out[h - off:] = a[off:], b[:off]
        else:
            if s > 0:
                out[:, off:], out[:, :off] = a[:, :w - off], b[:, w - off:]
            else:
                out[:, :w - off], out[:, w - off:] = a[:, off:], b[:, :off]
        return blur_axis(out, 0.18 * n * math.sin(math.pi * q), 0 if vertical else 1)
    if kind == "push":
        m = smooth((q - 0.3) / 0.4)
        return zoom_center(a, 1 + 0.9 * e) * (1 - m) + zoom_center(b, 1 + 0.3 * (1 - e)) * m
    if kind == "dissolve":
        return a * (1 - e) + b * e
    if kind == "flash":
        wv = (1 - abs(2 * q - 1)) ** 0.6
        return (a if q < 0.5 else b) * (1 - wv) + 255 * wv
    return b if q >= 0.5 else a


def frame_at(p, shots, pics, ov, vig, t, size):
    k = max(i for i, (_, t0, _) in enumerate(shots) if t >= t0 or i == 0)
    f = None
    for j in (k, k + 1):                       # a transition straddles the start of shot j
        if 0 < j < len(shots):
            tr = entry(shots, j)
            d, tc = tr["dur"], shots[j][1]
            if tr["type"] != "cut" and d > 0 and tc - d / 2 <= t < tc + d / 2:
                q = (t - (tc - d / 2)) / d
                a = shot_frame(p, shots, pics, j - 1, t, size, settle=False)
                b = shot_frame(p, shots, pics, j, t, size, settle=False)
                f = compose(a, b, q, tr)
                if is_date(shots[j][0]) and tr["type"] != "flash":
                    f = f * (1 - 0.6 * (1 - abs(2 * q - 1)) ** 1.5) + 255 * 0.6 * (1 - abs(2 * q - 1)) ** 1.5
                break
    if f is None:
        line, t0, _ = shots[k]
        f = shot_frame(p, shots, pics, k, t, size, settle=entry(shots, k)["type"] == "cut" if k else False)
        if k and entry(shots, k)["type"] == "cut" and is_date(line):
            a = 0.7 * max(0.0, 1 - (t - t0) / 0.16)
            if a > 0:
                f = f * (1 - a) + 255 * a
    f = f * vig
    key = size
    if key not in _GRAIN:
        rnd = np.random.default_rng(11)
        _GRAIN[key] = [rnd.normal(0, 2.2, (size[1], size[0], 1)).astype(np.float32) for _ in range(3)]
    f += _GRAIN[key][int(t * FPS) % 3]
    lay = ov.draw(t, size)
    if lay is not None:
        y0, y1, rgb, al = lay
        f[y0:y1] = f[y0:y1] * (1 - al) + rgb * al
    return np.clip(f, 0, 255).astype(np.uint8)


_STATE = None


def _frame_bytes(i):
    p, shots, pics, ov, vig, size = _STATE
    return frame_at(p, shots, pics, ov, vig, i / FPS, size).tobytes()


def cmd_render(p, a):
    global _STATE
    size = (W // 2, H // 2) if a.draft else (W, H)
    shots = p.shots()
    scenes = load_scenes(p, a.static)
    pics = [Picture(p, l, k, size, scenes) for k, (l, _, _) in enumerate(shots)]
    if scenes is not None:
        print(f"animated scenes: {sum(1 for x in pics if x.scenes is not None)} of {len(pics)}")
    missing = [l["id"] for l, x in zip(p.lines, pics) if x.scenes is None and not (p.dir / "art" / f"{l['id']:02d}.png").exists()]
    if missing:
        print(f"missing pictures (placeholders used): {missing}")
    ov = Overlay(p, size[0] / W)
    vig = vignette(size)
    audio = p.dir / "audio" / ("mix_final.m4a" if (p.dir / "audio" / "mix_final.m4a").exists() else "narration.m4a")
    out = p.dir / (a.out or ("out/draft.mp4" if a.draft else "out/short.mp4"))
    out.parent.mkdir(parents=True, exist_ok=True)
    n = int(round(p.total * FPS))
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{size[0]}x{size[1]}",
                            "-r", str(FPS), "-i", "-", "-i", str(audio), "-map", "0:v", "-map", "1:a", "-c:v", "libx264",
                            "-preset", "veryfast" if a.draft else "medium", "-crf", "23" if a.draft else "18", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
    _STATE = (p, shots, pics, ov, vig, size)
    jobs = a.jobs or os.cpu_count() or 1
    if jobs > 1:                      # frames are independent: draw them on every core, write them in order
        with multiprocessing.get_context("fork").Pool(jobs) as pool:
            for i, buf in enumerate(pool.imap(_frame_bytes, range(n), chunksize=4)):
                enc.stdin.write(buf)
                if i % (FPS * 10) == 0:
                    print(f"  {i / FPS:5.1f}s / {p.total:.1f}s", flush=True)
    else:
        for i in range(n):
            enc.stdin.write(_frame_bytes(i))
            if i % (FPS * 10) == 0:
                print(f"  {i / FPS:5.1f}s / {p.total:.1f}s", flush=True)
    enc.stdin.close()
    enc.wait()
    print(f"wrote {out}  ({p.total:.1f}s, {size[0]}x{size[1]}, audio: {audio.name})")


def cmd_stills(p, a=None):
    size = (W // 3, H // 3)
    shots = p.shots()
    scenes = load_scenes(p, bool(a and a.static))
    pics = [Picture(p, l, k, size, scenes) for k, (l, _, _) in enumerate(shots)]
    ov, vig = Overlay(p, size[0] / W), vignette(size)
    cols = 5
    rows = math.ceil(len(shots) / cols)
    sheet = Image.new("RGB", (cols * (size[0] + 8), rows * (size[1] + 8)), (0, 0, 0))
    for k, (l, t0, t1) in enumerate(shots):
        t = p.W(l, l["hit"]) + 0.12 if l.get("hit") else (t0 + t1) / 2
        f = Image.fromarray(frame_at(p, shots, pics, ov, vig, min(t, t1 - 0.05), size))
        sheet.paste(f, ((k % cols) * (size[0] + 8), (k // cols) * (size[1] + 8)))
    out = p.dir / "out" / "stills.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, quality=85)
    print(f"wrote {out}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("step", choices=["prompts", "voice", "audio", "render", "stills", "all"])
    ap.add_argument("--project", required=True)
    ap.add_argument("--draft", action="store_true", help="half size, fast encode")
    ap.add_argument("--out", help="output path inside the project (default out/short.mp4)")
    ap.add_argument("--gap", type=float, default=0.32, help="silence between lines (s)")
    ap.add_argument("--max-pause", type=float, default=0.26,
                    help="longest pause kept inside a line (s); raise it (about 0.5) for emotional reads with dramatic beats")
    ap.add_argument("--tail", type=float, default=0.8, help="hold after the last word (s): the loop point")
    ap.add_argument("--target", type=float, default=0.0, help="finished length (s): speeds the read up to 15%% to fit; 0 keeps it")
    ap.add_argument("--jobs", type=int, default=0, help="render processes (default: one per CPU)")
    ap.add_argument("--static", action="store_true", help="use art/NN.png even when draw_scenes.py animates a scene")
    a = ap.parse_args()
    p = Project(a.project)
    if a.step == "prompts":
        return cmd_prompts(p)
    if a.step in ("voice", "all"):
        cmd_voice(p, a)
        p = Project(a.project)
    if a.step in ("audio", "all"):
        cmd_audio(p)
    if a.step in ("render", "all"):
        cmd_render(p, a)
    if a.step == "stills":
        cmd_stills(p, a)


if __name__ == "__main__":
    main()
