"""Colour.

1. normalise(): per-frame gains in linear light that remove auto-exposure and auto-white-balance jumps by holding the haze
   just above the horizon on one slow path. Dusk is still allowed to fall; only the camera's own corrections are removed.
2. build_lut(): the look, designed in OKLab so that hue stays put while contrast and colour are shaped.
"""
from __future__ import annotations
import numpy as np
from numba import njit
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d

M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]])
M2 = np.array([[.2104542553, .7936177850, -.0040720468], [1.9779984951, -2.4285922050, .4505937099], [.0259040371, .7827717662, -.8086757660]])
lin = lambda v: np.where(v <= .04045, v / 12.92, ((np.maximum(v, 0) + .055) / 1.055) ** 2.4)
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)


def normalise(haze_bgr: np.ndarray, keys) -> np.ndarray:
    """keys: [[source frame, R, G, B], ...] target haze colour in 8-bit sRGB. Returns per-frame RGB gains in linear light."""
    k = np.array(keys, float)
    f = np.arange(len(haze_bgr))
    tgt = np.stack([PchipInterpolator(k[:, 0], k[:, c])(np.clip(f, k[0, 0], k[-1, 0])) for c in (1, 2, 3)], 1)
    got = haze_bgr[:, ::-1]                                       # unsmoothed: these jumps happen in one frame, and the reading is good to 0.2/255
    return (lin(tgt / 255) / lin(got / 255)).astype(np.float32)


class SkyProfile:
    """Holds the sky's vertical brightness profile steady.

    The haze anchor fixes the horizon, but a phone tone-maps the upper sky separately: when exposure dips, the top of the
    frame brightens against the horizon in visible steps. The sky-to-haze ratio is measured at fixed heights above the
    horizon in every frame, and the correction moves it onto a slow path. Nothing is invented; it is a smooth gain."""
    STEP = 40                                                       # px above the horizon, at the wide zoom

    def __init__(self, frames, track, runs, sigma: float = 45):
        h = np.arange(0, 721, self.STEP)
        raw = np.full((track.n, len(h), 3), np.nan)
        for a, b in runs:
            for i in range(a, b + 1):
                hy, s, sx = track.hy[i], track.scale[i], track.sx[i]
                keep = np.abs(np.arange(frames.shape[2]) - sx) > 72 * s
                keep[:20] = keep[-20:] = False
                for k, y in enumerate(np.round(hy - h * s).astype(int)):
                    if k and y >= 8:
                        raw[i, k] = frames[i, y - 8:y + 8][:, keep].mean((0, 1))
        self.log = np.log(np.maximum(raw, 1) / np.maximum(track.haze[:, None], 1))
        self.log[:, 0] = 0                                          # the horizon itself is already held by the haze gains
        ok = np.isfinite(self.log)
        self.slow = np.zeros_like(self.log)
        for a, b in runs:
            v, w = (gaussian_filter1d(x, sigma, axis=0, mode="nearest") for x in
                    (np.where(ok, self.log, 0)[a:b + 1], ok[a:b + 1].astype(float)))
            self.slow[a:b + 1] = np.where(w > .02, v / np.maximum(w, 1e-6), 0)
        self.h = h

    def gain(self, idx, w, p: float, height: np.ndarray) -> np.ndarray:
        """Gain per output row, for a plate blended from frames idx with weights w and centred on frame p."""
        g = self.log[idx]
        ok = np.isfinite(g[..., 0])
        q = w[:, None] * ok
        now = (np.where(ok[..., None], g, 0) * q[..., None]).sum(0) / np.maximum(q.sum(0), 1e-9)[:, None]
        i = int(p)
        slow = self.slow[i] + (self.slow[min(i + 1, len(self.slow) - 1)] - self.slow[i]) * (p - i)
        use = q.sum(0) > .3                                         # heights this plate really saw
        return np.exp(np.stack([np.interp(height, self.h[use], np.clip(slow - now, -.3, .3)[use, c]) for c in range(3)], 1)).astype(np.float32)


def build_lut(p: dict, n: int = 49) -> np.ndarray:
    g = np.linspace(0, 1, n)
    rgb = np.stack(np.meshgrid(g, g, g, indexing="ij"), -1).reshape(-1, 3)
    lab = np.cbrt(lin(rgb) @ M1.T) @ M2.T
    L, a, b = lab.T
    c, h = np.hypot(a, b), np.degrees(np.arctan2(b, a))
    L2 = PchipInterpolator(*zip(*p["tone"]))(np.clip(L, 0, 1))
    warm = np.exp(-(((h - p["warm_hue"] + 180) % 360 - 180) / 48) ** 2)                # pinks, corals, peaches
    gain = p["cool_chroma"] + (p["warm_chroma"] - p["cool_chroma"]) * warm
    c2 = c * gain
    c2 = p["chroma_max"] * np.tanh(c2 / p["chroma_max"])                               # shoulder: rich, never neon
    h2 = h + p["warm_shift"] * warm * np.clip(c / .08, 0, 1)
    a2, b2 = c2 * np.cos(np.radians(h2)), c2 * np.sin(np.radians(h2))
    hi = np.clip((L2 - .45) / .45, 0, 1) ** 1.2                                        # split tone
    lo = np.clip((.62 - L2) / .5, 0, 1)
    a2 += hi * p["high_ab"][0] + lo * p["low_ab"][0]
    b2 += hi * p["high_ab"][1] + lo * p["low_ab"][1]
    out = (np.stack([L2, a2, b2], 1) @ np.linalg.inv(M2).T) ** 3 @ np.linalg.inv(M1).T
    return np.clip(enc(out), 0, 1).reshape(n, n, n, 3).astype(np.float32)


@njit(cache=True, fastmath=True, nogil=True)
def finish(bgr, gain, lut, enc_t, lin_t, glow, glow_k, hy, grad, vig, grain, gx, gy, grain_k, out):
    """Gain -> LUT (trilinear) -> glow -> graduated sea -> vignette -> grain. One pass, float in, 16-bit RGB out."""
    H, W = bgr.shape[:2]
    n = lut.shape[0]
    gh, gw = glow.shape[:2]
    sy, sx = gh / H, gw / W
    r = np.zeros(3, np.float32)                                         # scratch, allocated once
    p = np.zeros(3, np.float32)
    for y in range(H):
        dy = y - hy
        gr = 1.0
        if dy > 0:
            u = min(1.0, dy / (H * .55))
            gr = 1.0 - grad * u * (2 - u) * .5 * (1 + u)
        vy = (y / H - .52) * 1.0
        fy = min(max((y + .5) * sy - .5, 0.0), gh - 1.001)
        iy = int(fy); ty = fy - iy
        for x in range(W):
            for c in range(3):
                v = bgr[y, x, 2 - c]
                v = 0.0 if v < 0 else (255.0 if v > 255 else v)
                q = v * 16; k = int(q); k = min(k, 4079)
                l = (lin_t[k] + (lin_t[k + 1] - lin_t[k]) * (q - k)) * gain[c]
                l = l / (1 + max(0.0, l - .9) * .6)                     # soft shoulder so gained highlights roll off instead of clipping
                q = min(max(l, 0.0), .9999) ** .5 * 4095; k = int(q)
                p[c] = min(max(enc_t[k] + (enc_t[k + 1] - enc_t[k]) * (q - k), 0.0), 1.0) * (n - 1)
            i0, i1, i2 = min(int(p[0]), n - 2), min(int(p[1]), n - 2), min(int(p[2]), n - 2)
            f0, f1, f2 = p[0] - i0, p[1] - i1, p[2] - i2
            fx = min(max((x + .5) * sx - .5, 0.0), gw - 1.001)
            ix = int(fx); tx = fx - ix
            vx = (x / W - .5) * .62
            v = 1.0 - vig * min(1.0, (vx * vx + vy * vy) * 3.1) ** 1.3
            for c in range(3):
                a = ((lut[i0, i1, i2, c] * (1 - f2) + lut[i0, i1, i2 + 1, c] * f2) * (1 - f1) + (lut[i0, i1 + 1, i2, c] * (1 - f2) + lut[i0, i1 + 1, i2 + 1, c] * f2) * f1) * (1 - f0) \
                  + ((lut[i0 + 1, i1, i2, c] * (1 - f2) + lut[i0 + 1, i1, i2 + 1, c] * f2) * (1 - f1) + (lut[i0 + 1, i1 + 1, i2, c] * (1 - f2) + lut[i0 + 1, i1 + 1, i2 + 1, c] * f2) * f1) * f0
                e = ((glow[iy, ix, c] * (1 - tx) + glow[iy, ix + 1, c] * tx) * (1 - ty) + (glow[iy + 1, ix, c] * (1 - tx) + glow[iy + 1, ix + 1, c] * tx) * ty) * glow_k
                a = 1 - (1 - a) * (1 - min(e, .9))                       # screen
                r[c] = a * gr * v
            lum = .2126 * r[0] + .7152 * r[1] + .0722 * r[2]
            g = grain[(y + gy) % grain.shape[0], (x + gx) % grain.shape[1]] * grain_k * (.35 + 2.6 * lum * (1 - lum))
            for c in range(3):
                out[y, x, c] = min(max(r[c] + g, 0.0), 1.0)


def tables():
    x = np.arange(4082) / 16 / 255
    e = (np.arange(4097) / 4095.0) ** 2
    return enc(e).astype(np.float32), lin(x).astype(np.float32)


@njit(cache=True, fastmath=True, nogil=True)
def accumulate(acc, img, b, g, r):
    """acc += img * (b, g, r) in one pass, straight from 8-bit."""
    for y in range(img.shape[0]):
        for x in range(img.shape[1]):
            acc[y, x, 0] += img[y, x, 0] * b
            acc[y, x, 1] += img[y, x, 1] * g
            acc[y, x, 2] += img[y, x, 2] * r
