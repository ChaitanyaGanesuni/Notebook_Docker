"""Build the finished 9:16 file: picture + burned captions + mastered sound."""
from __future__ import annotations

import hashlib
import json
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from . import audio, paths, reference, voice
from . import story as st

W, H, FPS = 1080, 1920, 30
SAFE = dict(top=.12, bottom=.27, side=.09)          # keep text clear of the Shorts and Reels buttons and captions
FONTS = paths.ASSETS / "fonts"


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / "Baloo2-Bold.ttf"), size, layout_engine=ImageFont.Layout.RAQM)      # RAQM joins Devanagari letters correctly


def wrap(text: str, f, width: int) -> list[str]:
    out, cur = [], ""
    for w in text.split():
        if cur and f.getlength(f"{cur} {w}") > width:
            out, cur = out + [cur], w
        else:
            cur = f"{cur} {w}".strip()
    return out + [cur]


def caption(hindi: str, english: str | None = None) -> tuple[np.ndarray, tuple[int, int, int, int]]:
    """Transparent RGBA frame with the line, and the box it fills. Hindi large, English small beneath."""
    im = Image.new("RGBA", (W, H))
    d, room = ImageDraw.Draw(im), int(W * (1 - 2 * SAFE["side"]))
    rows = [(r, font(78), (255, 246, 226)) for r in wrap(hindi, font(78), room)]
    if english:
        rows += [(r, font(46), (232, 222, 206)) for r in wrap(english, font(46), room)]
    hs = [int(f.size * 1.32) for _, f, _ in rows]
    y = int(H * (1 - SAFE["bottom"])) - sum(hs)
    box = [W, y, 0, y + sum(hs)]
    for (r, f, col), h in zip(rows, hs):
        x = (W - f.getlength(r)) / 2
        d.text((x, y), r, font=f, fill=col, stroke_width=max(3, f.size // 14), stroke_fill=(24, 12, 8, 235))
        box[0], box[2] = min(box[0], int(x)), max(box[2], int(x + f.getlength(r)))
        y += h
    return np.array(im), tuple(box)


def srt(story: dict, key: str) -> str:
    ts = lambda t: f"{int(t // 3600):02}:{int(t // 60 % 60):02}:{int(t % 60):02},{int(round(t % 1 * 1000)) % 1000:03}"
    return "\n".join(f"{i}\n{ts(l['start'])} --> {ts(min(l['end'], l['start'] + 4))}\n{l[key]}\n" for i, l in enumerate(st.lines(story), 1) if l.get(key))


def fit(f: np.ndarray) -> np.ndarray:
    """Fill 9:16 by centre-cropping; never stretch or add bars."""
    h, w = f.shape[:2]
    s = max(W / w, H / h)
    f = cv2.resize(f, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
    y, x = (f.shape[0] - H) // 2, (f.shape[1] - W) // 2
    return f[y:y + H, x:x + W]


def clip_frames(path: Path, total: float, skip: float = 0):
    """Read a finished clip at a steady 30 fps, whatever rate it was made at."""
    cap = cv2.VideoCapture(str(path))
    src = cap.get(cv2.CAP_PROP_FPS) or FPS
    ok, cur = cap.read()
    at = 0
    for i in range(round(total * FPS)):
        want = int((i / FPS + skip) * src + .05)          # the nudge stops rounding from landing one frame early
        while at < want:
            good, nxt = cap.read()
            if not good:
                break
            cur, at = nxt, at + 1
        yield fit(cur)


def encode(frames, wav: Path, out: Path, captions: list[tuple[float, float, np.ndarray]]) -> None:
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", str(wav),
           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709",
           "-color_trc", "bt709", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-shortest", "-f", "mp4", str(part := out.with_suffix(".part"))]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    prepared = [(a, b, c[y0:y1, :, 2::-1].astype(np.float32), c[y0:y1, :, 3:].astype(np.float32) / 255, y0, y1)
                for a, b, c in captions for y0, y1 in [(int(np.nonzero(c[..., 3].any(1))[0][0]), int(np.nonzero(c[..., 3].any(1))[0][-1]) + 1)]]
    try:
        for i, f in enumerate(frames):
            t = i / FPS
            for a, b, rgb, al, y0, y1 in prepared:
                if a <= t < b:
                    k = al * min(1, (t - a) / .12 + .3, (b - t) / .12 + .1)
                    f = f.copy()
                    f[y0:y1] = (f[y0:y1] * (1 - k) + rgb * k).astype(np.uint8)
            p.stdin.write(f.tobytes())
        p.stdin.close()
        if p.wait():
            raise RuntimeError("ffmpeg could not write the film")
        part.replace(out)                                    # a stopped run never leaves a broken film behind
    finally:
        if p.poll() is None:
            p.kill()
            p.wait()
        part.unlink(missing_ok=True)


def build(slug: str, clip: Path | None = None, frames=None, skip: float = 0, native_audio: bool = False, english: bool = True, name: str = "film") -> dict:
    """Make projects/<slug>/<name>.mp4 from one generated clip, or from an iterable of frames."""
    p, story = paths.project(slug), st.load(slug)
    native = None
    if native_audio and clip:
        native = voice.read(clip)[int(skip * voice.SR):]
    mix, spoken = audio.compose(story, p, native)
    raw, wav, out = p / f"{name}-mix.wav", p / f"{name}-master.wav", p / f"{name}.mp4"
    audio.save(mix, raw)
    audio.master(raw, wav)
    caps = [(l["start"], min(l["end"] + .15, l["start"] + 4), caption(l["text"], l.get("en") if english else None)[0]) for l in st.lines(story)]
    encode(clip_frames(clip, st.duration(story), skip) if clip else frames, wav, out, caps)
    raw.unlink()
    (p / "captions.hi.srt").write_text(srt(story, "text"), encoding="utf-8")
    (p / "captions.en.srt").write_text(srt(story, "en"), encoding="utf-8")
    return dict(file=str(out), sha256=sha(out), lines=spoken)


def sha(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def sheet_frames(clip: Path, sheet: Path, look: int = 24) -> float:
    """Seconds to trim when a generated clip opens on its own reference sheet."""
    cap, ref = cv2.VideoCapture(str(clip)), cv2.imread(str(sheet))
    fps, last = cap.get(cv2.CAP_PROP_FPS) or 24, -1
    for i in range(look):
        ok, f = cap.read()
        if ok and reference.similarity(f, ref) > .8:
            last = i
    return round((last + 1) / fps, 3)


def reference_sheet(images: list[Path], out: Path, size=(1440, 2560)) -> Path:
    """Join approved designs into one unlabelled 9:16 sheet: characters large on top, places below."""
    ims = [cv2.imread(str(i)) for i in images]
    cols = 1 if len(ims) == 1 else 2
    rows = -(-len(ims) // cols)
    w, h = size[0] // cols, size[1] // rows
    canvas = np.zeros((size[1], size[0], 3), np.uint8)
    for i, im in enumerate(ims):
        s = min(w / im.shape[1], h / im.shape[0])
        im = cv2.resize(im, (int(im.shape[1] * s), int(im.shape[0] * s)), interpolation=cv2.INTER_AREA)
        y, x = (i // cols) * h + (h - im.shape[0]) // 2, (i % cols) * w + (w - im.shape[1]) // 2
        canvas[y:y + im.shape[0], x:x + im.shape[1]] = im
    cv2.imwrite(str(out), canvas, [cv2.IMWRITE_JPEG_QUALITY, 93])
    return out
