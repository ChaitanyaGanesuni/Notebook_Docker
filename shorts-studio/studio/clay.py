"""A small drawing kit for storyboards: flat shapes are inflated and lit so they read as soft clay."""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

W, H = 1080, 1920


def rgb(h: str) -> np.ndarray:
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


class Board:
    def __init__(self, *stops: str, light=(-.45, -.7, .55), warm="#ffd9a0", ambient="#5a5080", rim="#ff9a50", seed=3):
        """Vertical gradient background from colour stops, plus the scene's light."""
        ys, cols = np.linspace(0, 1, H), np.stack([rgb(s) for s in stops])
        self.im = np.repeat(np.stack([np.interp(ys, np.linspace(0, 1, len(stops)), cols[:, c]) for c in range(3)], 1)[:, None], W, 1).astype(np.float32)
        self.l, self.warm, self.amb, self.rim = np.array(light) / np.linalg.norm(light), rgb(warm), rgb(ambient), rgb(rim)
        self.r = np.random.default_rng(seed)
        self.grain = cv2.GaussianBlur(self.r.standard_normal((H, W)).astype(np.float32), (0, 0), 1.6)

    # masks -------------------------------------------------------------
    def poly(self, pts, smooth=0):
        m = np.zeros((H, W), np.uint8)
        cv2.fillPoly(m, [np.array(pts, np.float32).round().astype(np.int32)], 255, cv2.LINE_AA)
        return self.soft(m, smooth) if smooth else m

    def oval(self, x, y, a, b, rot=0, start=0, end=360):
        m = np.zeros((H, W), np.uint8)
        cv2.ellipse(m, (int(x), int(y)), (max(1, int(a)), max(1, int(b))), rot, start, end, 255, -1, cv2.LINE_AA)
        return m

    def limb(self, pts, w0, w1=None):
        """A tapering tube through points, smoothed."""
        w1, m, p = w0 if w1 is None else w1, np.zeros((H, W), np.uint8), np.array(pts, float)
        t = np.linspace(0, len(p) - 1, 60)
        k = np.ones(9) / 9
        xs, ys = (np.convolve(np.pad(np.interp(t, range(len(p)), p[:, i]), 4, "edge"), k, "valid") for i in (0, 1))
        for x, y, w in zip(xs, ys, np.linspace(w0, w1, 60)):
            cv2.circle(m, (int(x), int(y)), max(1, int(w / 2)), 255, -1, cv2.LINE_AA)
        return m

    def soft(self, m, s):
        return ((cv2.GaussianBlur(m, (0, 0), s) > 127) * 255).astype(np.uint8)

    # painting ----------------------------------------------------------
    def clay(self, mask, color, puff=40, tex=.05, shadow=.35, blur=0.0, light=1.0, rim=.55):
        mask = np.maximum.reduce(mask) if isinstance(mask, (list, tuple)) else mask
        if shadow:
            sh = cv2.GaussianBlur(np.roll(mask, (18, 12), (0, 1)), (0, 0), 22).astype(np.float32) / 255 * shadow
            self.im *= (1 - sh)[..., None]
        d = np.clip(cv2.distanceTransform((mask > 100).astype(np.uint8), cv2.DIST_L2, 5) / puff, 0, 1)
        h = cv2.GaussianBlur(puff * np.sqrt(1 - (1 - d) ** 2), (0, 0), max(1.5, puff / 12))
        nx, ny = -cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / 8, -cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / 8
        nz = 1 / np.sqrt(nx ** 2 + ny ** 2 + 1)
        lam = np.clip((nx * self.l[0] + ny * self.l[1] + self.l[2]) * nz, 0, 1)[..., None]
        base = (rgb(color) if isinstance(color, str) else color) * (1 + self.grain[..., None] * tex * 5)
        out = base * (self.amb * .75 + self.warm * lam * 1.05) * light + self.rim * ((1 - nz) ** 2.2 * np.clip(-ny * .7 + .5, 0, 1) * rim)[..., None]
        self.paint(mask, out, blur)

    def paint(self, mask, color, blur=0.0, a=1.0):
        al = (cv2.GaussianBlur(mask, (0, 0), blur) if blur else mask).astype(np.float32)[..., None] / 255 * a
        self.im = self.im * (1 - al) + (rgb(color) if isinstance(color, str) else color) * al

    def glow(self, x, y, r, color, a=.8, squash=1.0):
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        self.im += rgb(color) * (np.exp(-(((xx - x) / r) ** 2 + ((yy - y) / (r * squash)) ** 2)) * a)[..., None]

    def line(self, pts, color, w=6, blur=0.0, a=1.0):
        m = np.zeros((H, W), np.uint8)
        cv2.polylines(m, [np.array(pts, np.int32)], False, 255, int(w), cv2.LINE_AA)
        self.paint(m, color, blur, a)

    def ridge(self, y, amp, color, blur=0.0, rough=5):
        n = np.interp(np.arange(W), np.linspace(0, W, rough + 2), self.r.uniform(-1, 1, rough + 2)) * amp + np.convolve(self.r.standard_normal(W + 40), np.hanning(41) / 6, "valid") * amp * .06
        self.paint(self.poly([(0, H), *[(x, y + n[x]) for x in range(0, W, 6)], (W, H)]), color, blur)

    def defocus(self, s):
        self.im = cv2.GaussianBlur(self.im, (0, 0), s)

    def dust(self, n=60, color="#ffc98a", size=(1, 4), a=.5):
        m = np.zeros((H, W), np.uint8)
        for x, y, r in zip(self.r.integers(0, W, n), self.r.integers(0, H, n), self.r.integers(*size, n)):
            cv2.circle(m, (int(x), int(y)), int(r), 255, -1, cv2.LINE_AA)
        self.im += rgb(color) * (cv2.GaussianBlur(m, (0, 0), 1.5).astype(np.float32)[..., None] / 255 * a)

    # finishing ---------------------------------------------------------
    def save(self, path: Path, vignette=.45):
        yy, xx = np.mgrid[-1:1:H * 1j, -1:1:W * 1j]
        im = self.im * (1 - vignette * np.clip((xx ** 2 * .7 + yy ** 2 * .8) - .15, 0, 1))[..., None]
        im = im / (1 + np.maximum(0, im - .8)) + self.grain[..., None] * .012
        cv2.imwrite(str(path), (np.clip(im[..., ::-1], 0, 1) * 255).astype(np.uint8))
