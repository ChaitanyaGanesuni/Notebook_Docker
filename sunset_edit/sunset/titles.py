"""Typography: words fade up one after another with a small rise, over a soft shadow for legibility."""
from __future__ import annotations
from functools import lru_cache
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from .camera import OH, OW


def prepare_font(woff2: Path, out: Path) -> Path:
    if not out.exists():
        from fontTools.ttLib import TTFont
        f = TTFont(woff2)
        f.flavor = None
        f.save(out)
    return out


@lru_cache(maxsize=32)
def _font(path, size):
    return ImageFont.truetype(path, size)


class Title:
    def __init__(self, spec: dict, fonts: dict):
        self.t0, self.t1 = spec["out"]
        self.lines, self.y, self.size = spec["lines"], spec["y"], spec["size"]
        self.font = fonts[spec.get("font", "italic")]
        self.stagger, self.rise = spec.get("stagger", 5), spec.get("rise", 14)
        self.fin, self.fout = spec.get("fade", (22, 20))
        self.track = spec.get("tracking", 0)
        self.words = None
        self.box = None

    def _layout(self):
        f = _font(str(self.font), self.size)
        self.words, n = [], 0
        lead = int(self.size * 1.16)
        x0, x1 = OW, 0
        for r, line in enumerate(self.lines):
            adv = lambda s: f.getlength(s) + self.track * len(s)
            x = (OW - adv(line)) / 2
            for w in line.split(" "):
                im = Image.new("L", (int(adv(w)) + 120, int(self.size * 1.9)), 0)
                d = ImageDraw.Draw(im)
                cx = 60.0
                if self.track:
                    for ch in w:
                        d.text((cx, self.size * .3), ch, 255, f)
                        cx += f.getlength(ch) + self.track
                else:
                    d.text((cx, self.size * .3), w, 255, f)
                bb = im.getbbox()
                x0, x1 = min(x0, int(x) - 60 + bb[0]), max(x1, int(x) - 60 + bb[2])
                self.words.append((np.asarray(im, np.float32) / 255, int(x) - 60, self.y + r * lead, n))
                n += 1
                x += adv(w + " ")
        self.box = (x0, self.y, x1, self.y + lead * len(self.lines) + int(self.size * .3))

    def draw(self, img: np.ndarray, f: float):
        """Composite onto float RGB [0,1] in place."""
        if not (self.t0 <= f < self.t1):
            return
        if self.words is None:
            self._layout()
        m = np.zeros((OH, OW), np.float32)
        ease = lambda v: v * v * (3 - 2 * v)
        gone = ease(float(np.clip((self.t1 - f) / self.fout, 0, 1)))
        for a, x, y, n in self.words:
            k = ease(float(np.clip((f - self.t0 - n * self.stagger) / self.fin, 0, 1)))
            if k <= 0:
                continue
            dy = (1 - k) ** 1.5 * self.rise
            iy, fr = int(np.floor(y + dy)), (y + dy) % 1
            h, w = a.shape
            s = np.zeros((h + 1, w), np.float32)
            s[:-1] += a * (1 - fr)
            s[1:] += a * fr
            xa, xb = max(0, x), min(OW, x + w)
            np.maximum(m[iy:iy + h + 1, xa:xb], s[:, xa - x:xb - x] * k, out=m[iy:iy + h + 1, xa:xb])
        m *= gone
        y0, y1 = max(0, self.box[1] - 90), min(OH, self.box[3] + 130)
        sub = m[y0:y1]
        sh = Image.fromarray((np.clip(sub, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(16))
        sh = np.asarray(sh, np.float32)[..., None] / 255
        r = img[y0:y1]
        r *= 1 - .42 * np.clip(sh * 1.3, 0, 1)
        r += (np.array([1.0, .965, .925], np.float32) - r) * (sub[..., None] * .96)
