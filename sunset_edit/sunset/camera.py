"""Virtual camera.

Every source frame is mapped into one levelled "scene" space whose origin is the point on the horizon directly
below the sun. One unit is one source pixel at the normal (wide) zoom. Shots are then framed by saying where that
origin sits on screen and how far to zoom, so handheld shake, drift and tilt cancel out by construction.
"""
from __future__ import annotations
import logging
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, median_filter
from .track import H, W

log = logging.getLogger("sunset.camera")
OW, OH = 1080, 1920
BASE = OW / W                                   # 1.875: full source width fills the output at zoom 1


class Track:
    def __init__(self, arr: np.ndarray, tight_last: int, wide_first: int, scale_keys, usable: int):
        self.n = usable
        g = {k: arr[:usable, i].copy() for i, k in enumerate(
            ["n", "hy", "slope", "hconf", "sx", "sy", "sw", "sh", "speak", "motion", "sharp",
             "hazeB", "hazeG", "hazeR", "topB", "topG", "topR", "seaB", "seaG", "seaR"])}
        i = np.arange(usable)
        bad = np.isnan(g["sx"])
        for k in ("sx", "speak"):
            g[k][bad] = np.interp(i[bad], i[~bad], g[k][~bad])
        # Smoothing is per steady run, so the re-zoom does not leak into its neighbours. It is wider once the sun is faint.
        self.sx, self.hy, self.slope = (np.empty(usable) for _ in range(3))
        for a, b in ((0, tight_last + 1), (tight_last + 1, wide_first), (wide_first, usable)):
            x = median_filter(g["sx"][a:b], 5, mode="nearest")
            fine, coarse = gaussian_filter1d(x, 1.6, mode="nearest"), gaussian_filter1d(x, 7, mode="nearest")
            faint = np.clip((20 - gaussian_filter1d(g["speak"][a:b], 15, mode="nearest")) / 8, 0, 1)
            self.sx[a:b] = fine * (1 - faint) + coarse * faint
            self.hy[a:b] = gaussian_filter1d(median_filter(g["hy"][a:b], 3, mode="nearest"), 1.3, mode="nearest")
            self.slope[a:b] = gaussian_filter1d(median_filter(g["slope"][a:b], 5, mode="nearest"), 4, mode="nearest")
        # The phone's own zoom, measured from the sun-to-horizon distance; it lingers at 1.09x before settling.
        self.scale = gaussian_filter1d(np.interp(i, *zip(*scale_keys)), 1.0)
        self.sunh = gaussian_filter1d(g["hy"] - g["sy"], 6) / self.scale
        self.speak = gaussian_filter1d(g["speak"], 10)
        self.haze = np.stack([g["hazeB"], g["hazeG"], g["hazeR"]], 1)
        self.raw = g

    def matrix(self, i: int, zoom: float, ox: float, oy: float) -> np.ndarray:
        """2x3 matrix taking source frame i to the output frame, with the scene origin at screen (ox, oy)."""
        th = np.arctan(self.slope[i])
        k = zoom * BASE / self.scale[i]
        c, s = np.cos(-th) * k, np.sin(-th) * k
        ax, ay = self.sx[i], self.hy[i] + self.slope[i] * (self.sx[i] - W / 2)
        return np.array([[c, -s, ox - c * ax + s * ay], [s, c, oy - s * ax - c * ay]])

    def overshoot(self, i: int, zoom: float, ox: float, oy: float) -> float:
        """How far (source px) the output frame would look past the edge of source frame i. 0 means fully covered."""
        m = np.vstack([self.matrix(i, zoom, ox, oy), [0, 0, 1]])
        c = (np.linalg.inv(m) @ np.array([[0, OW, OW, 0], [0, 0, OH, OH], [1, 1, 1, 1.0]]))[:2]
        return float(max(0, -c[0].min(), -c[1].min(), c[0].max() - (W - 1), c[1].max() - (H - 1)))


class Shot:
    """A piece of source on the timeline: a time map (out frame -> source frame) and a framing move."""
    def __init__(self, spec: dict, track: Track):
        self.name, self.a, self.b = spec["name"], spec["out"][0], spec["out"][1]
        self.fade_in = spec.get("dissolve", 0)
        self.track, self.note = track, spec.get("why", "")
        t, s = zip(*spec["source"])
        self.src = PchipInterpolator(t, s) if len(t) > 2 else (lambda x, t=t, s=s: np.interp(x, t, s))
        if "ramp" in spec:                                       # smooth speed ramp: 1x -> peak -> 1x
            self.src = self._ramp(spec)
        k = np.array(spec["camera"], float)                      # [out frame, zoom, sun x, horizon y]
        self._cam = [PchipInterpolator(k[:, 0], np.log(k[:, 1])), PchipInterpolator(k[:, 0], k[:, 2]), PchipInterpolator(k[:, 0], k[:, 3])] if len(k) > 1 else None
        self._k = k
        self.ease = spec.get("ease", True)

    @staticmethod
    def _ramp(spec):
        (a, s0), (b, s1) = spec["source"][0], spec["source"][-1]
        r, n = spec["ramp"], b - a
        x = np.arange(n + 1) / n
        up = np.clip(x / r["in"], 0, 1)
        dn = np.clip((1 - x) / r["out"], 0, 1)
        sm = lambda v: v * v * v * (v * (6 * v - 15) + 10)
        shape = sm(up) * sm(dn)
        peak = ((s1 - s0) - n) / (shape[:-1].sum() + 1e-9)
        pos = s0 + np.concatenate([[0], np.cumsum(1 + peak * shape[:-1])])
        return lambda f: np.interp(f, a + np.arange(n + 1), pos)

    def view(self, f: float):
        if self._cam is None:
            return tuple(self._k[0, 1:])
        k0, k1 = self._k[0, 0], self._k[-1, 0]
        x = np.clip((f - k0) / (k1 - k0), 0, 1)
        if self.ease and len(self._k) == 2:                      # two keys: one continuous eased move, never fully stopping
            x = .35 * x + .65 * (x * x * (3 - 2 * x))
        g = k0 + x * (k1 - k0)
        return float(np.exp(self._cam[0](g))), float(self._cam[1](g)), float(self._cam[2](g))

    def speed(self, f: float) -> float:
        return float(self.src(min(f + .5, self.b)) - self.src(max(f - .5, self.a - self.fade_in))) 

    def check(self) -> float:
        worst = 0.0
        for f in np.arange(self.a - self.fade_in / 2, self.b, 4):
            i = int(np.clip(round(float(self.src(f))), 0, self.track.n - 1))
            worst = max(worst, self.track.overshoot(i, *self.view(f)))
        return worst
