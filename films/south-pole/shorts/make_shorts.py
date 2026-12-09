#!/usr/bin/env python3
"""Cut the Shorts out of the vertical render, each with a new first line, its own mix and burned captions.

  python3 shorts/make_shorts.py                 (from the project folder, after the vertical render)
  python3 shorts/make_shorts.py S1 S3           (only these)

Needs out/vertical.mp4 (SP_PORTRAIT=1.75 render.py --size 1080x1920 --out out/vertical.mp4, no audio needed),
audio/narration.m4a, audio/sfx_ducked.wav, audio/score.wav, audio/timing.json and the hook takes in audio/new/.

Every Short is one stretch of the vertical film (S3 is two), so the picture and its sound effects stay in sync.
The narration under the opening seconds is replaced by the Short's own hook line, read by the same voice, and
the whole thing is re-mixed with the film's settings. Captions sit at 68% of the height, clear of the YouTube
buttons on the right and the title block at the bottom; the on-screen hook text sits at the top for 2.2 s.
"""
import json
import pathlib
import re
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent.parent
SK = HERE.parent.parent / ".claude" / "skills" / "cinematic-film" / "scripts"
OUT = HERE / "out" / "shorts"
WORK = HERE / "out" / "shorts" / "work"
SR, FPS, W, H = 48000, 30, 1080, 1920
COND = str(HERE / "fonts" / "cond.ttf")
YELLOW, INK, WHITE = (244, 196, 48), (20, 18, 16), (250, 247, 240)
MIX = ["--music-db", "-4", "--sfx-db", "-3", "--duck-ratio", "3", "--duck-threshold", "0.03", "--music-level", "0.07",
       "--music-eq-dip", "4"]

TIM = json.loads((HERE / "audio" / "timing.json").read_text())
SEG = {s["id"]: s for s in TIM["segments"]}
L = lambda i: SEG[i]["start"]
E = lambda i: SEG[i]["end"]

# id: hook take, hook caption, on-screen text, body lines, optional separate stretch of film for the hook
SHORTS = {
    "S1": dict(name="black_flag", hook="hook_s1", body=(17, 23), top=["WHO GOT THERE", "FIRST?"],
               text="You walk nearly 900 miles to be the first person at the South Pole. But one day before you get there, you see a flag."),
    "S2": dict(name="oates", hook="hook_s2", body=(26, 29), top=["LEAVE HIM", "BEHIND?"],
               text="You lost the race to the South Pole. On the way home, one of your men says 10 words nobody has forgotten."),
    "S3": dict(name="eleven_miles", hook="hook_s3", body=(30, 37), top=["11 MILES", "TO LIVE"], hook_film=lambda: L(2) - 0.25,
               text="You lost the race to the South Pole. Now there is a second race: to the food that could save you."),
    "S4": dict(name="the_race", hook="hook_s4", body=(6, 15), top=["THE RACE", "BEGINS"],
               text="October 1910. You plan to be the first person at the South Pole. But then, a telegram arrives."),
}
FULL = dict(name="full_film", top=["NONE OF THEM", "CAME HOME"], end=E(37) + 2.4)


def run(cmd):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"FAILED: {' '.join(map(str, cmd))}\n{r.stderr[-2000:]}")
    return r.stdout


def load(path, ch=1):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", str(ch), "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).copy()


def save(path, x):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", str(x.shape[1]), "-ar", str(SR), "-i", "-",
                    "-c:a", "pcm_s24le", str(path)], input=x.astype(np.float32).tobytes(), check=True)


def speech_bounds(x, thr_db=-40):
    fr = int(0.01 * SR)
    e = np.array([20 * np.log10(np.sqrt(np.mean(x[i:i + fr, 0] ** 2)) + 1e-9) for i in range(0, len(x) - fr, fr)])
    on = np.where(e > thr_db)[0]
    return on[0] * 0.01, (on[-1] + 1) * 0.01


def span(x, t0, t1):
    a, b = int(round(t0 * SR)), int(round(t1 * SR))
    out = np.zeros((b - a, x.shape[1]), np.float32)
    s0, s1 = max(0, a), min(len(x), b)
    if s1 > s0:
        out[s0 - a:s1 - a] = x[s0:s1]
    return out


def fade(x, fin=0.0, fout=0.0):
    x = x.copy()
    if fin > 0:
        n = int(fin * SR); x[:n] *= np.linspace(0, 1, n)[:, None]
    if fout > 0:
        n = int(fout * SR); x[-n:] *= np.linspace(1, 0, n)[:, None]
    return x


# ---------------------------------------------------------------- captions
def words_with_times(text, t0, t1):
    disp = text.replace('"', "").split()
    lens = []
    for w in disp:
        n = len(re.sub(r"[^A-Za-z]", "", w))
        if re.search(r"\d", w):
            n = max(n, 6 * len(re.sub(r"[^0-9]", "", w)) // 2 + 4)
        lens.append(max(1, n))
    s, acc, out = sum(lens), 0, []
    for w, n in zip(disp, lens):
        out.append((w, t0 + (t1 - t0) * acc / s)); acc += n
    return out


def chunks(lines, mx=3):
    """lines: [(text, t0, t1)] in Short time -> [{'words': [(w, t)], 't0', 't1'}], three words at most."""
    out = []
    for text, t0, t1 in lines:
        ws = words_with_times(text, t0, t1)
        cur, part = [], []
        for i, (w, t) in enumerate(ws):
            cur.append((w, t))
            if len(cur) >= mx or w[-1] in ".,?!;:" or i == len(ws) - 1:
                part.append({"words": cur, "t0": cur[0][1]}); cur = []
        for a, b in zip(part, part[1:]):
            a["t1"] = b["t0"]
        part[-1]["t1"] = t1 + 0.3
        out += part
    return out


class Overlay:
    """Draws the caption band and the top hook text; caches the layer until what it shows changes."""

    def __init__(self, caps, top, top_until=2.2):
        self.caps, self.top, self.top_until = caps, top, top_until
        self.f_cap, self.f_top = ImageFont.truetype(COND, 104), ImageFont.truetype(COND, 128)
        self.key, self.layer = None, None

    def state(self, t):
        cap = None
        for k, c in enumerate(self.caps):
            if c["t0"] - 0.04 <= t < c["t1"]:
                cur = max([i for i, (_, wt) in enumerate(c["words"]) if wt <= t + 0.03] or [0])
                cap = (k, cur)
                break
        top = None
        if self.top and t < self.top_until + 0.3:
            top = round(min(1.0, t / 0.15, max(0.0, (self.top_until + 0.3 - t) / 0.3)), 2)
        return cap, top

    def draw(self, t):
        cap, top = self.state(t)
        if (cap, top) == self.key:
            return self.layer
        self.key = (cap, top)
        if cap is None and not top:
            self.layer = None
            return None
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        if top:
            a = int(255 * top)
            y = 300
            # dark backing so board labels behind never read through the hook text
            boxes, yy = [], y
            for line in self.top:
                l, tt, r, b = d.textbbox((0, 0), line, font=self.f_top)
                boxes.append(((W - (r - l)) / 2, yy + tt, (W + (r - l)) / 2, yy + b))
                yy += (b - tt) + 44
            half = max(W * 0.42, (max(b[2] for b in boxes) - min(b[0] for b in boxes)) / 2 + 56)
            bx0, by0 = W / 2 - half, boxes[0][1] - 40
            bx1, by1 = W / 2 + half, boxes[-1][3] + 40
            d.rounded_rectangle((bx0, by0, bx1, by1), radius=28, fill=(10, 9, 8, int(0.92 * a)))
            for k, line in enumerate(self.top):
                l, tt, r, b = d.textbbox((0, 0), line, font=self.f_top)
                x = (W - (r - l)) / 2
                if k == len(self.top) - 1:
                    d.rectangle((x - 24, y + tt - 16, x + (r - l) + 24, y + b + 16), fill=YELLOW + (int(0.95 * a),))
                    d.text((x - l, y), line, font=self.f_top, fill=INK + (a,))
                else:
                    d.text((x - l, y), line, font=self.f_top, fill=WHITE + (a,), stroke_width=7, stroke_fill=(0, 0, 0, int(0.8 * a)))
                y += (b - tt) + 44
        if cap is not None:
            c = self.caps[cap[0]]
            words = [w.upper() for w, _ in c["words"]]
            sp = 26
            widths = [d.textbbox((0, 0), w, font=self.f_cap)[2] - d.textbbox((0, 0), w, font=self.f_cap)[0] for w in words]
            total = sum(widths) + sp * (len(words) - 1)
            x = (W - total) / 2
            y = int(H * 0.68)
            l0, t0, _, b0 = d.textbbox((0, 0), "AG", font=self.f_cap)
            d.rounded_rectangle((x - 34, y + t0 - 26, x + total + 34, y + b0 + 26), radius=24, fill=(10, 9, 8, 175))
            for i, (w, wd) in enumerate(zip(words, widths)):
                l = d.textbbox((0, 0), w, font=self.f_cap)[0]
                col = YELLOW if i == cap[1] else WHITE
                d.text((x - l, y), w, font=self.f_cap, fill=col + (255,), stroke_width=8, stroke_fill=(0, 0, 0, 235))
                x += wd + sp
        arr = np.asarray(im, np.float32)
        ys = np.where(arr[..., 3].max(axis=1) > 0)[0]
        self.layer = (ys[0], ys[-1] + 1, arr[ys[0]:ys[-1] + 1, :, :3], arr[ys[0]:ys[-1] + 1, :, 3:4] / 255.0)
        return self.layer


def burn(video, audio, ov, out, fade_out=0.0, crf=19):
    dur = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video]).strip())
    n = int(round(dur * FPS))
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(video), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    vf = f"fade=t=out:st={dur - fade_out:.3f}:d={fade_out:.3f}" if fade_out else "null"
    af = f"afade=t=out:st={dur - fade_out:.3f}:d={fade_out:.3f}" if fade_out else "anull"
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-i", str(audio), "-map", "0:v", "-map", "1:a", "-vf", vf, "-af", af, "-c:v", "libx264", "-preset", "medium",
                            "-crf", str(crf), "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart",
                            str(out)], stdin=subprocess.PIPE)
    size = W * H * 3
    for i in range(n):
        buf = dec.stdout.read(size)
        if len(buf) < size:
            break
        lay = ov.draw(i / FPS)
        if lay is None:
            enc.stdin.write(buf); continue
        f = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy()
        y0, y1, rgb, a = lay
        band = f[y0:y1].astype(np.float32)
        f[y0:y1] = (band * (1 - a) + rgb * a).astype(np.uint8)
        enc.stdin.write(f.tobytes())
    enc.stdin.close(); enc.wait(); dec.wait()


def cut_video(src, windows, out):
    """Concatenate film-time windows [(t0, t1)] of the vertical render into one silent clip (frame-accurate)."""
    parts = []
    for k, (a, b) in enumerate(windows):
        p = WORK / f"{out.stem}_v{k}.mp4"
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-i", src, "-t", f"{b - a:.3f}", "-an", "-c:v", "libx264", "-preset", "fast",
             "-crf", "14", "-r", str(FPS), "-pix_fmt", "yuv420p", p])
        parts.append(p)
    lst = WORK / f"{out.stem}_list.txt"
    lst.write_text("".join(f"file '{p}'\n" for p in parts))
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", out])


def mix(voice, sfx, music, out, fade_out):
    vp, sp, mp_ = WORK / f"{out.stem}_voice.wav", WORK / f"{out.stem}_sfx.wav", WORK / f"{out.stem}_music.wav"
    save(vp, voice); save(sp, sfx); save(mp_, music)
    raw = WORK / f"{out.stem}_mix.m4a"
    run([sys.executable, SK / "mix_soundtrack.py", "--project", HERE, "--voice", vp, "--sfx", sp, "--music", mp_, "--out", raw,
         "--fade-in", "0.05", "--fade-out", str(fade_out), *MIX])
    lim = WORK / f"{out.stem}_lim.wav"
    run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", "alimiter=limit=0.708:attack=3:release=60:level=disabled:asc=1", "-c:a", "pcm_s24le", lim])
    run(["ffmpeg", "-v", "error", "-y", "-i", lim, "-c:a", "aac", "-b:a", "256k", out])


def make_short(key, cfg, src, narr, sfx, music):
    hook = load(HERE / "audio" / "new" / f"{cfg['hook']}.wav")
    h0, h1 = speech_bounds(hook)
    hook = hook[int(max(0, h0 - 0.03) * SR):int(min(len(hook) / SR, h1 + 0.1) * SR)]
    hl = len(hook) / SR
    first, last = cfg["body"]
    tb = L(first)                                   # the body's first word
    lead, gap, cut = 0.30, 0.45, 0.12               # silence before the hook, after it; body starts this far before tb
    alen = lead + hl + gap - cut                    # the hook stretch, up to the body cut
    end = E(last) + 0.55                            # end on the line: the loop point
    if "hook_film" in cfg:                          # hook over a different stretch of the film
        a0 = cfg["hook_film"]()
        windows = [(a0, a0 + alen), (tb - cut, end)]
    else:
        windows = [(tb - cut - alen, end)]
    total = sum(b - a for a, b in windows)

    # voice: the hook, then the film's own narration from the body cut on
    v = np.zeros((int(round(total * SR)), 1), np.float32)
    i0 = int(lead * SR); v[i0:i0 + len(hook)] = hook
    body = span(narr, tb - cut, end)
    v[int(alen * SR):int(alen * SR) + len(body)] = body[:len(v) - int(alen * SR)]
    # effects and music follow the picture, stretch by stretch (a short crossfade where S3 cuts)
    def stems(x):
        parts = [span(x, a, b) for a, b in windows]
        if len(parts) > 1:
            parts = [fade(parts[0], 0, 0.25), fade(parts[1], 0.25, 0)]
        y = np.concatenate(parts)
        return y[:len(v)] if len(y) >= len(v) else np.pad(y, ((0, len(v) - len(y)), (0, 0)))
    s_, m_ = stems(sfx), stems(music)

    vid = WORK / f"{key}_video.mp4"
    cut_video(src, windows, vid)
    aud = WORK / f"{key}_audio.m4a"
    mix(v, s_, m_, aud, 0.25)

    # captions in Short time
    off = windows[-1][0] - (total - (windows[-1][1] - windows[-1][0]))   # film time -> Short time, body stretch
    lines = [(cfg["text"], lead + 0.02, lead + hl - 0.12)]
    for i in range(first, last + 1):
        lines.append((SEG[i]["caption"], L(i) - off, E(i) - off))
    ov = Overlay(chunks(lines), cfg["top"])
    out = OUT / f"{key}_{cfg['name']}.mp4"
    burn(vid, aud, ov, out)
    print(f"{out}  {total:.1f}s  windows {[(round(a, 2), round(b, 2)) for a, b in windows]}")


def make_full(src, mix_path):
    end = FULL["end"]
    vid = WORK / "FULL_video.mp4"
    cut_video(src, [(0.0, end)], vid)
    aud = WORK / "FULL_audio.m4a"
    run(["ffmpeg", "-v", "error", "-y", "-i", mix_path, "-t", f"{end:.3f}", "-c:a", "aac", "-b:a", "256k", aud])
    lines = [(SEG[i]["caption"], L(i), E(i)) for i in range(0, 38)]
    ov = Overlay(chunks(lines), FULL["top"], top_until=2.4)
    out = OUT / f"S0_{FULL['name']}.mp4"
    burn(vid, aud, ov, out, fade_out=1.4)
    print(f"{out}  {end:.1f}s")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True); WORK.mkdir(parents=True, exist_ok=True)
    src = HERE / "out" / "vertical.mp4"
    if not src.exists():
        sys.exit(f"{src} not found: render it first (see the docstring)")
    want = sys.argv[1:] or ["S0", *SHORTS]
    if "S0" in want:
        make_full(src, HERE / "audio" / "mix_final.m4a")
    narr = load(HERE / "audio" / "narration.m4a")
    sfx = load(HERE / "audio" / "sfx_ducked.wav", 2)
    music = load(HERE / "audio" / "score.wav", 2)
    for k in SHORTS:
        if k in want:
            make_short(k, SHORTS[k], src, narr, sfx, music)
