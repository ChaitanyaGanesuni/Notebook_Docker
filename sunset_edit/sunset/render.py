"""Frame synthesis and encoding.

For each output frame:
  sky  - stabilised neighbours are averaged on the sun/horizon lock. This recovers the gradient that the phone's 0.66 Mbit/s
         encoder broke into blocks. Birds are taken from the single sharp frame, so averaging does not erase them.
  sea  - a short shutter in real time. During speed ramps the shutter opens with the speed, which gives a true long-exposure
         look built only from frames that were filmed.
  then grade, glow, grain and titles in float, written as 10-bit intermediates and encoded once at the end.
"""
from __future__ import annotations
import logging, subprocess
import multiprocessing as mp
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import cv2
import numpy as np
from . import grade
from .camera import BASE, OH, OW, Shot, Track
from .titles import Title, prepare_font
from .track import H, W, open_store

log = logging.getLogger("sunset.render")
LOW = 6                                             # smooth-sky / glow working scale
sstep = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


class Renderer:
    def __init__(self, cfg: dict, edit: str):
        self.cfg, self.edit = cfg, cfg["edits"][edit]
        w = Path(cfg["work"])
        self.fr = open_store(w / "frames.bgr")
        arr = np.genfromtxt(w / "track.csv", delimiter=",", skip_header=1)
        s = cfg["source"]
        self.track = Track(arr, s["tight_last"], s["wide_first"], s["scale_keys"], s["usable_frames"])
        look = {**cfg["look"], **self.edit.get("look", {})}
        self.look = look
        self.haze = np.maximum(self.track.haze, 1.0)
        self.gain = grade.normalise(self.track.haze, look["haze_keys"])
        self.lut = grade.build_lut(look)
        self.enc, self.lin = grade.tables()
        self.shots = [Shot(x, self.track) for x in self.edit["shots"]]
        self.ranges = s["steady_runs"]
        self.profile = grade.SkyProfile(self.fr, self.track, self.ranges)
        fonts = {k: prepare_font(Path(v), w / (Path(v).stem + ".ttf")) for k, v in cfg["fonts"].items()}
        self.titles = [Title(t, fonts) for t in self.edit.get("titles", [])]
        self.frames = self.edit["frames"]
        rng = np.random.default_rng(3)
        g = cv2.GaussianBlur(rng.normal(size=(1400, 1400)).astype(np.float32), (0, 0), .75)
        self.grain = (g / g.std()).astype(np.float32)
        self.yy = np.arange(OH, dtype=np.float32)
        self.xx = np.arange(OW, dtype=np.float32)

    # ---- source access -------------------------------------------------------------------------------------------
    def _run(self, i):
        return next(((a, b) for a, b in self.ranges if a <= i <= b), (i, i))

    def _half(self, i):
        return cv2.resize(self.fr[i], (W // 2, H // 2), interpolation=cv2.INTER_AREA)

    def _match(self, i, c):
        """Per-channel factor that brings frame i to frame c's exposure and white balance, so averaging never mixes two."""
        return (self.haze[c] / self.haze[i]).astype(np.float32)

    def _stack(self, idx, wts, view, y0, y1, c):
        acc = np.zeros((y1 - y0, OW, 3), np.float32)
        z, ox, oy = view
        for i, w in zip(idx, wts):
            m = self.track.matrix(int(i), z, ox, oy - y0)
            t = cv2.warpAffine(self.fr[int(i)], m, (OW, y1 - y0), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            grade.accumulate(acc, t, *(self._match(int(i), c) * np.float32(w)))
        return acc

    def plate(self, shot: Shot, f: float):
        view = shot.view(f)
        z, ox, oy = view
        p = float(np.clip(shot.src(f), 0, self.track.n - 1))
        v = max(1.0, shot.speed(f))
        c = int(round(p))
        lo, hi = self._run(c)
        # --- sky
        # The locked sun moves ~0.01 px per frame, so the more the encoder mangles it as it fades, the longer it can be averaged.
        sg = max(float(np.interp(c, [1000, 1400, 2000, 2400], [3.6, 9, 22, 55])), 5 * min(v - 1, 4))
        k = 4 if sg < 6 else 7 if sg < 30 else 12
        idx = np.unique(np.clip(c + np.round(np.arange(-k, k + 1) * max(1.8, sg * 2 / k)).astype(int), lo, hi))
        w = np.exp(-.5 * ((idx - p) / sg) ** 2)
        yh = int(np.clip(oy + 40, 60, OH))
        w = sky_w = w / w.sum()
        sh = float(self.track.sunh[c]) * z * BASE
        rad = 26.5 * z * BASE
        y, x = self.yy[:yh, None], self.xx[None]
        d = np.sqrt(((x - ox) / rad) ** 2 + ((y - (oy - sh)) / (rad * .96)) ** 2)
        lh, lw = yh // LOW, OW // LOW
        small = np.zeros((lh, lw, 3), np.float32)                                       # open sky: averaged small, it is a pure gradient
        for i, q in zip(idx, w):
            m = self.track.matrix(int(i), z, ox, oy) / LOW
            m[:, 2] -= .5 - .5 / LOW
            t = cv2.warpAffine(self._half(int(i)), m @ np.array([[2, 0, .5], [0, 2, .5], [0, 0, 1.0]]), (lw, lh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            grade.accumulate(small, t, *(self._match(int(i), c) * np.float32(q)))
        ys0 = int(np.clip(min(oy - sh - 1.4 * rad, oy - 60), 0, yh - 8))                # sun and horizon: averaged at full output resolution
        strip = self._stack(idx, w, view, ys0, yh, c)
        ds = cv2.resize(d, (lw, lh), interpolation=cv2.INTER_AREA)
        ys = (np.arange(lh, dtype=np.float32)[:, None] + .5) * LOW
        mk = ((ds > 1.22) & (ys < oy - 12)).astype(np.float32)
        num = cv2.GaussianBlur(small * mk[..., None], (0, 0), 6.5, borderType=cv2.BORDER_REFLECT)
        den = cv2.GaussianBlur(mk, (0, 0), 6.5, borderType=cv2.BORDER_REFLECT)
        fill = num / (den[..., None] + 1e-4)
        hole = den < .02
        if hole.any():
            n2 = cv2.GaussianBlur(small * mk[..., None], (0, 0), 30)
            d2 = cv2.GaussianBlur(mk, (0, 0), 30)
            fill = np.where(hole[..., None], n2 / (d2[..., None] + 1e-5), fill)
        smooth = cv2.resize(fill, (OW, yh), interpolation=cv2.INTER_CUBIC)
        soft = cv2.GaussianBlur(strip, (0, 0), max(1.0, .62 * z))
        keep = np.maximum(1 - sstep(1.02, 1.30, d), sstep(oy - 44, oy - 16, y))
        sky_out = smooth
        sky_out[ys0:] += (soft - smooth[ys0:]) * keep[ys0:, :, None].astype(np.float32)
        glow = np.clip(small - fill, 0, 255) * (1 - mk)[..., None] * (ys < oy - 4)[..., None] / 255
        # --- sea
        y0 = int(np.clip(oy - 12, 0, OH - 2))
        mag = z / self.track.scale[c]                                                   # enlargement beyond the full frame
        ss = max(.85 + 1.3 * max(0, mag - 1.1), .42 * v + 7.5 * min(v - 1, 4))                                # closer framing -> slower shutter, hides codec blocks
                                                                                        # water here stays correlated ~18 frames; silk needs ~2 s
        ss = max(ss, self.look.get("sea_shutter", 0))
        j = np.arange(int(np.floor(p - 2.2 * ss)), int(np.ceil(p + 2.2 * ss)) + 1)
        if len(j) > 25:
            j = np.unique(np.round(np.linspace(j[0], j[-1], 25)).astype(int))
        j = np.unique(np.clip(j, lo, hi))
        w = np.exp(-.5 * ((j - p) / ss) ** 2)
        if (w > .015 * w.max()).sum() < len(w):
            j, w = j[w > .015 * w.max()], w[w > .015 * w.max()]
        if y0 < OH - 2:
            sea = self._stack(j, w / w.sum(), view, y0, OH, c)
            # Phone codecs store water colour in coarse blocks. Keep the fine brightness texture, rebuild colour as a smooth field.
            lum = sea @ np.array([.114, .587, .299], np.float32)
            dif = cv2.resize(sea - lum[..., None], (OW // 12, max(2, (OH - y0) // 12)), interpolation=cv2.INTER_AREA)
            dif = cv2.GaussianBlur(dif, (0, 0), 7, borderType=cv2.BORDER_REPLICATE)
            soft_px = max(1.25 * (mag - .9) if mag > 1.15 else 0, self.look.get("sea_soft", 0))
            if soft_px:
                lum = cv2.GaussianBlur(lum, (0, 0), soft_px)
            sea = lum[..., None] + cv2.resize(dif, (OW, OH - y0), interpolation=cv2.INTER_CUBIC)
            q = cv2.resize(sea, (OW // 8, max(2, (OH - y0) // 8)), interpolation=cv2.INTER_AREA)
            q = cv2.resize(cv2.GaussianBlur(q, (0, 0), 5), (OW, OH - y0), interpolation=cv2.INTER_LINEAR)
            k = self.look["sea_contrast"]
            far = sstep(0, 140, self.yy[y0:, None] - oy)[..., None].astype(np.float32)
            sea = q + (sea - q) * (1 + (k - 1) * far)
        # --- birds (real-time only)
        if v < 1.6:
            one = self._stack([c], [1.0], view, 0, max(8, min(yh, int(oy - 14))), c)
            n = one.shape[0]
            dark = (sky_out[:n] - one).mean(2)
            b = np.clip((cv2.GaussianBlur(dark, (0, 0), 1.2) - 9) / 10, 0, 1) * (d[:n] > 1.35)
            if b.max() > .3:
                b = np.clip(cv2.GaussianBlur(cv2.dilate(b.astype(np.float32), np.ones((7, 7))), (0, 0), 2), 0, 1)[..., None]
                sky_out[:n] += (one - sky_out[:n]) * b
        sky_out *= self.profile.gain(idx, sky_w, p, np.maximum(oy - self.yy[:yh], 0) / (z * BASE))[:, None]
        # --- join at the horizon
        out = np.empty((OH, OW, 3), np.float32)
        out[:yh] = sky_out
        if yh < OH:
            out[yh:] = sea[yh - y0:]
        if y0 < OH - 2:
            a = sstep(oy + 2, oy + 36, self.yy[y0:yh, None])[..., None].astype(np.float32)
            out[y0:yh] += (sea[: yh - y0] - out[y0:yh]) * a
        # --- glow map from the sun's own light
        g = np.zeros((OH // LOW, lw, 3), np.float32)
        g[:lh] = glow[..., ::-1]
        r = z * BASE / LOW
        g = .55 * cv2.GaussianBlur(g, (0, 0), 9 * r) + 1.6 * cv2.GaussianBlur(g, (0, 0), 30 * r)
        g *= np.array(self.look["glow_tint"], np.float32)
        return out, c, oy, g

    def graded(self, shot, f, gx, gy):
        bgr, c, oy, g = self.plate(shot, f)
        L = self.look
        out = np.empty((OH, OW, 3), np.float32)
        ex = float(np.interp(c, *zip(*L["exposure_keys"])))
        grade.finish(bgr, self.gain[c] * ex, self.lut, self.enc, self.lin, g, L["glow"], float(oy), L["sea_grad"], L["vignette"],
                     self.grain, gx, gy, L["grain"], out)
        return out

    def frame(self, f: int) -> np.ndarray:
        rng = np.random.default_rng(1000 + f)
        gx, gy = (int(v) for v in rng.integers(0, 1400, 2))
        img = None
        for s in self.shots:
            a = s.a - s.fade_in / 2
            nxt = next((t for t in self.shots if t.a == s.b), None)
            b = s.b + (nxt.fade_in / 2 if nxt else 0)
            if a <= f < b:
                x = self.graded(s, f, gx, gy)
                if img is None:
                    img = x
                else:
                    k = (f - a + .5) / s.fade_in
                    k = k * k * (3 - 2 * k)
                    img = np.sqrt(np.maximum(img * img * (1 - k) + x * x * k, 0))          # dissolve in near-linear light
        lp = self.edit.get("loop")
        if lp and f >= self.frames - lp:                                                   # last frames melt into the first shot
            k = (f - (self.frames - lp) + .5) / lp
            k = k * k * (3 - 2 * k)
            x = self.graded(self.shots[0], f - self.frames, gx, gy)
            img = np.sqrt(np.maximum(img * img * (1 - k) + x * x * k, 0))
        for t in self.titles:
            t.draw(img, f)
        fo = self.edit.get("fade_out", 0)
        if fo and f >= self.frames - fo:
            k = np.cos((f - (self.frames - fo) + 1) / fo * np.pi / 2)
            img *= k ** 1.5
        return img

    def dissolves(self):
        """For each dissolve, the largest distance on screen between the two shots' horizons and between their suns."""
        def at(s, f):
            z, x, y = s.view(f)
            i = int(np.clip(round(float(s.src(f))), 0, self.track.n - 1))
            return np.array([x, y, y - self.track.sunh[i] * z * BASE])
        out = []
        for p, q in zip(self.shots, self.shots[1:]):
            if q.fade_in:
                f = np.arange(q.a - q.fade_in // 2, q.a + q.fade_in // 2 + 1)
                d = np.abs([at(q, k) - at(p, k) for k in f]).max(0)
                out.append(dict(frame=q.a, framing_px=round(float(d[:2].max()), 1), sun_px=round(float(np.hypot(d[0], d[2])), 1)))
        lp = self.edit.get("loop")
        if lp:                                                      # the loop matches on the sun, not the horizon
            d = np.abs([at(self.shots[0], k - self.frames) - at(self.shots[-1], k) for k in range(self.frames - lp, self.frames)]).max(0)
            out.append(dict(frame=self.frames - lp, loop=True, sun_px=round(float(np.hypot(d[0], d[2])), 1)))
        return out

    def check(self):
        for s in self.shots:
            o = s.check()
            log.info("%-18s out %4d-%4d  src %6.1f-%6.1f s  overshoot %.2f px", s.name, s.a, s.b, s.src(s.a) / 30, s.src(s.b) / 30, o)
            if o > 1.0:
                log.warning("%s looks %.1f px past the source edge", s.name, o)


def _chunk(job):
    cfg, edit, a, b, path = job
    cv2.setNumThreads(1)
    r = Renderer(cfg, edit)
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", f"{OW}x{OH}", "-r", "30", "-i", "-",
                          "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int", "-pix_fmt", "yuv444p10le",
                          "-c:v", "libx264", "-preset", "ultrafast", "-qp", "8", "-threads", "1", str(path)], stdin=subprocess.PIPE)
    for f in range(a, b):
        p.stdin.write((r.frame(f) * 65535 + .5).astype(np.uint16).tobytes())
    p.stdin.close()
    if p.wait():
        raise RuntimeError(f"encoder failed on {path}")
    return path


def render(cfg: dict, edit: str, out: Path, audio: Path, workers: int = 4, a: int = 0, b: int | None = None):
    e = cfg["edits"][edit]
    b = b or e["frames"]
    tmp = Path(cfg["work"]) / f"chunks_{edit}"
    tmp.mkdir(exist_ok=True)
    for o in tmp.glob("*.mkv"):
        o.unlink()
    step = max(20, min(60, (b - a) // (workers * 4) or 20))
    jobs = [(cfg, edit, s, min(s + step, b), tmp / f"{s:05d}.mkv") for s in range(a, b, step)]
    with ProcessPoolExecutor(workers, mp_context=mp.get_context("spawn")) as ex:   # fork deadlocks once OpenCV threads exist
        parts = list(ex.map(_chunk, jobs))
    lst = tmp / "list.txt"
    lst.write_text("".join(f"file '{p}'\n" for p in parts))
    n = cfg["encode"]
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst)]
    if audio:
        cmd += ["-ss", f"{a / 30:.5f}", "-i", str(audio), "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", n["audio_bitrate"], "-ar", "48000"]
    if "size" in e:                                                             # the 1080p render already holds all the source detail, so 4K is a clean resize
        k = e.get("sharpen", 0)
        cmd += ["-vf", "scale={}:{}:flags=lanczos+accurate_rnd+full_chroma_int".format(*e["size"]) + (f",unsharp=7:7:{k}:7:7:0" if k else "")]
    cmd += ["-c:v", "libx264", "-preset", n["preset"], "-crf", str(e.get("crf", n["crf"])), "-maxrate", e.get("maxrate", n["maxrate"]),
            "-bufsize", e.get("bufsize", n["bufsize"]), "-profile:v", "high", "-level", e.get("level", "4.2"), "-pix_fmt", "yuv420p", "-g", "60", "-bf", "2", "-x264-params", "aq-mode=3:aq-strength=0.9:deblock=-1,-1",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-r", "30",
            "-t", f"{(b - a) / 30:.5f}", "-movflags", "+faststart", str(out)]
    subprocess.run(cmd, check=True)
    for p in parts:
        Path(p).unlink()
    log.info("rendered %s (%d frames)", out.name, b - a)
    return out


def thumbnail(cfg: dict, out: Path):
    """Full-quality still straight from the renderer (not a compressed video frame), with its own framing and no text."""
    t = cfg["thumbnail"]
    c = {**cfg, "edits": {"thumb": {"frames": 1, "look": t.get("look", {}), "shots": [
        {"name": "thumbnail", "out": [0, 1], "source": [[0, t["source_frame"]], [1, t["source_frame"] + 1]], "camera": [[0, *t["camera"]]]}]}}}
    r = Renderer(c, "thumb")
    r.check()
    x = (r.frame(0)[..., ::-1] * 255 + .5).clip(0, 255).astype(np.uint8)
    cv2.imwrite(str(out), x, [cv2.IMWRITE_JPEG_QUALITY, 95, cv2.IMWRITE_JPEG_OPTIMIZE, 1])
    log.info("thumbnail -> %s", out.name)
