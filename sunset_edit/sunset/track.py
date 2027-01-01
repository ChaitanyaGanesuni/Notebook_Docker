"""Frame analysis.

Decodes the source to a memory-mapped frame store, then measures every frame:
  * the horizon line (sub-pixel height and tilt),
  * the sun (position, width, how far it stands out from the haze),
  * exposure / white balance sampled in zones that are fixed relative to the horizon,
  * sharpness and global motion, used for the usable / unusable decision.

General-purpose stabilisers lock on to texture, and here the only texture is moving water.
The horizon and the sun are the two things that are really still, so those are tracked instead.
"""
from __future__ import annotations
import json, logging, subprocess
import multiprocessing as mp
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import cv2
import numpy as np

log = logging.getLogger("sunset.track")
W, H = 576, 1024


def decode(src: Path, store: Path) -> int:
    """Decode once to raw BGR (display orientation) so every later stage has random access."""
    if not store.exists():
        tmp = store.with_suffix(".part")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-an", "-fps_mode", "passthrough",
                        "-sws_flags", "lanczos+accurate_rnd+full_chroma_int+full_chroma_inp",
                        "-f", "rawvideo", "-pix_fmt", "bgr24", str(tmp)], check=True)
        tmp.rename(store)
    return store.stat().st_size // (W * H * 3)


def open_store(store: Path) -> np.memmap:
    n = store.stat().st_size // (W * H * 3)
    return np.memmap(store, np.uint8, "r", shape=(n, H, W, 3))


def _sun(lab_a: np.ndarray):
    """Sun = blob that is redder than its surroundings."""
    sky = lab_a - cv2.GaussianBlur(lab_a, (0, 0), 45)
    d = cv2.GaussianBlur(sky, (0, 0), 2)
    d[:150] = 0
    d[760:] = 0
    peak = float(d.max())
    if peak < 3.5:
        return None
    m = (d > 0.45 * peak).astype(np.uint8)
    k, _, st, c = cv2.connectedComponentsWithStats(m)
    if k < 2:
        return None
    j = 1 + int(np.argmax(st[1:, 4]))
    x0, y0, w, h, _ = st[j]
    pad = 8
    ys, xs = slice(max(0, y0 - pad), y0 + h + pad), slice(max(0, x0 - pad), x0 + w + pad)
    wt = np.clip(d[ys, xs] - 0.3 * peak, 0, 0.4 * peak)       # clipped, so the faded lower limb does not pull the centre
    gx = np.arange(xs.start, xs.start + wt.shape[1])
    gy = np.arange(ys.start, ys.start + wt.shape[0])
    s = wt.sum()
    return float((wt.sum(0) * gx).sum() / s), float((wt.sum(1) * gy).sum() / s), float(w), float(h), peak


def _horizon(g: np.ndarray, sun):
    """Line fit to the sky->sea luminance step, in 16px column groups."""
    cols = g.reshape(H, W // 16, 16).mean(2)
    c = np.cumsum(np.vstack([np.zeros((1, cols.shape[1])), cols]), 0)
    box = lambda a, b: (c[b] - c[a]) / (b - a)
    rows = np.arange(360, 760)
    step = np.stack([box(y - 9, y - 1) - box(y + 1, y + 9) for y in rows])
    above = np.stack([np.abs(box(y - 24, y - 12) - box(y - 12, y - 1)) for y in rows])   # sky is flat, water is not
    score = step - 0.7 * above
    xs = np.arange(W // 16) * 16 + 7.5
    ok = np.ones(len(xs), bool)
    if sun:
        ok &= np.abs(xs - sun[0]) > sun[2] * 0.5 + 18
    best = None                                                                          # coarse search over tilt
    for slope in np.linspace(-0.09, 0.05, 29):
        off = slope * (xs - W / 2)
        for yi in range(30, len(rows) - 30, 3):
            idx = np.clip(np.round(yi + off).astype(int), 0, len(rows) - 1)
            v = np.minimum(score[idx, np.arange(len(xs))], 12)[ok].mean()
            if best is None or v > best[0]:
                best = (v, slope, rows[yi])
    _, slope, y0 = best
    for radius in (12, 7, 5):
        py, px = [], []
        for i in np.where(ok)[0]:
            yc = y0 + slope * (xs[i] - W / 2) - rows[0]
            a, b = int(max(1, yc - radius)), int(min(len(rows) - 2, yc + radius + 1))
            if b <= a:
                continue
            k = a + int(np.argmax(step[a:b, i]))
            p, q, r = step[k - 1, i], step[k, i], step[k + 1, i]
            den = p - 2 * q + r
            py.append(rows[k] + (0.5 * (p - r) / den if abs(den) > 1e-6 and a < k < b - 1 else 0))
            px.append(xs[i] - W / 2)
        px, py = np.array(px), np.array(py)
        wt = np.ones_like(px)
        for _ in range(8):
            A = np.stack([px, np.ones_like(px)], 1) * wt[:, None]
            (slope, y0), *_ = np.linalg.lstsq(A, py * wt, rcond=None)
            wt = 1 / (1 + ((py - slope * px - y0) / 1.5) ** 2)
    return float(y0), float(slope), float(best[0])


def _measure(job):
    store, a, b = job
    cv2.setNumThreads(1)
    fr = open_store(Path(store))
    out, prev = [], None
    for n in range(a, b):
        f = fr[n]
        g8 = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        g = g8.astype(np.float32)
        la = cv2.cvtColor(f, cv2.COLOR_BGR2LAB)[..., 1].astype(np.float32)
        small = cv2.resize(g, (144, 256), interpolation=cv2.INTER_AREA)
        if prev is None and n:
            prev = cv2.resize(cv2.cvtColor(fr[n - 1], cv2.COLOR_BGR2GRAY).astype(np.float32), (144, 256), interpolation=cv2.INTER_AREA)
        mot = 0.0 if prev is None else 4 * float(np.hypot(*cv2.phaseCorrelate(prev, small, cv2.createHanningWindow((144, 256), cv2.CV_32F))[0]))
        prev = small
        sharp = float(cv2.Laplacian(g8[650:], cv2.CV_32F).var())
        sun = _sun(la)
        hy, sl, conf = _horizon(g, sun)
        z = []
        for lo, hi in ((-45, -12), (-330, -270), (60, 200)):                            # haze, upper sky, sea
            ya, yb = int(np.clip(hy + lo, 0, H - 2)), int(np.clip(hy + hi, 1, H))
            z += list(f[ya:yb, 20:120].reshape(-1, 3).mean(0)) if yb > ya else [0, 0, 0]
        out.append([n, hy, sl, conf, *(sun or (np.nan,) * 5), mot, sharp, *z])
    return out


COLS = ["n", "hy", "slope", "hconf", "sx", "sy", "sw", "sh", "speak", "motion", "sharp",
        "hazeB", "hazeG", "hazeR", "topB", "topG", "topR", "seaB", "seaG", "seaR"]


def measure(store: Path, out: Path, last: int, workers: int = 4) -> np.ndarray:
    edges = np.linspace(0, last, workers * 4 + 1).astype(int)
    with ProcessPoolExecutor(workers, mp_context=mp.get_context("spawn")) as ex:   # fork deadlocks once OpenCV threads exist
        rows = sum(ex.map(_measure, [(str(store), a, b) for a, b in zip(edges, edges[1:])]), [])
    arr = np.array(rows, np.float64)
    np.savetxt(out, arr, delimiter=",", header=",".join(COLS), comments="", fmt="%.4f")
    log.info("measured %d frames -> %s", len(arr), out.name)
    return arr
