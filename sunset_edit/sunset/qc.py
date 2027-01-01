"""Automated checks on a finished file. Every frame is decoded; nothing is sampled."""
from __future__ import annotations
import json, logging, re, subprocess
from pathlib import Path
import cv2
import numpy as np

log = logging.getLogger("sunset.qc")


def _ff(args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True, text=True)


def scan(path: Path):
    """Per-frame luma, frame-to-frame change, and change measured in the sky only (where nothing should jump)."""
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-vf", "scale=108:192:flags=area", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
    p = subprocess.run(cmd, capture_output=True)
    f = np.frombuffer(p.stdout, np.uint8).reshape(-1, 192, 108, 3).astype(np.float32)
    d = np.zeros(len(f))
    d[1:] = np.abs(np.diff(f, axis=0)).mean((1, 2, 3))
    sky = f[:, 4:36].mean((1, 2))
    return f.mean((1, 2, 3)), d, sky, p.stderr.decode().strip()


def beats(path: Path, cuts, bpm=72.0, fps=30):
    """Distance from each edit point to the nearest beat, and to the strongest note attack within 150 ms."""
    sr = 16000
    x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True).stdout, np.float32)
    n, h = 1024, 80                                                   # 5 ms steps
    fr = np.lib.stride_tricks.sliding_window_view(np.pad(x, n // 2), n)[::h] * np.hanning(n)
    mag = np.log1p(30 * np.abs(np.fft.rfft(fr, axis=1))[:, 12:200])   # 190 Hz - 3 kHz: piano attacks, not surf
    flux = np.maximum(mag[6:] - mag[:-6], 0).mean(1)                  # rise over 30 ms
    t = (np.arange(len(flux)) + 3) * h / sr
    near = lambda s: t[(k := np.where(np.abs(t - s) < .15)[0])][np.argmax(flux[k])] if s > .15 else 0.0
    out = []
    for c in cuts:
        s = c / fps
        b = round(s * bpm / 60) * 60 / bpm
        out.append((c, s, (s - b) * 1000, float(near(s) - s) * 1000))
    return out


def check(path: Path, cfg: dict, edit: str, lufs: float) -> dict:
    e = cfg["edits"][edit]
    r, fails = {"file": Path(path).name}, []
    need = lambda ok, msg: None if ok else fails.append(msg)
    pr = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", str(path)], capture_output=True, text=True).stdout)
    v = next(s for s in pr["streams"] if s["codec_type"] == "video")
    a = next((s for s in pr["streams"] if s["codec_type"] == "audio"), None)
    r.update(size=f'{v["width"]}x{v["height"]}', fps=v["avg_frame_rate"], frames=int(v["nb_read_frames"]), codec=f'{v["codec_name"]} {v["profile"]} {v["pix_fmt"]}',
             seconds=round(float(pr["format"]["duration"]), 2), mbps=round(int(pr["format"]["bit_rate"]) / 1e6, 1), megabytes=round(int(pr["format"]["size"]) / 1e6, 1))
    size = tuple(e.get("size", (1080, 1920)))
    need((v["width"], v["height"]) == size, "resolution is not {}x{}".format(*size))
    need(r["frames"] == e["frames"], f'expected {e["frames"]} frames, found {r["frames"]}')
    need(v["avg_frame_rate"] == "30/1", "not constant 30 fps")
    need(v["pix_fmt"] == "yuv420p", "pixel format is not yuv420p")
    need(a is not None, "no audio stream")
    err = _ff(["-v", "error", "-xerror", "-i", str(path), "-f", "null", "-"]).stderr.strip()
    need(not err, "decode errors: " + err[:200])
    lum, d, sky, _ = scan(path)
    tail = e.get("fade_out", 0)
    body = lum[: len(lum) - tail] if tail else lum
    r["luma_range"] = [round(float(body.min()), 1), round(float(body.max()), 1)]
    need(body.min() > 25, f"dark frame at {int(body.argmin())}")
    cuts = [s["out"][0] for s in e["shots"][1:]]
    soft = [(s["out"][0] - s.get("dissolve", 0) / 2 - 1, s["out"][0] + s.get("dissolve", 0) / 2 + 1) for s in e["shots"][1:]]
    mask = np.ones(len(d), bool)
    for x, y in soft:
        mask[int(max(0, x)): int(y) + 2] = False
    mask[0] = False
    if tail:
        mask[-tail:] = False                                          # the fade to black is intended
    if e.get("loop"):
        mask[-e["loop"] - 1:] = False
    js = np.abs(np.diff(sky, axis=0, prepend=sky[:1])).max(1)
    r["max_sky_step"] = round(float(js[mask].max()), 2)
    need(js[mask].max() < 1.6, f"brightness/colour pop in the sky at frame {int(np.where(mask, js, 0).argmax())}")
    frozen = int(((d < .02) & mask).sum())
    r["frozen_frames"] = frozen
    need(frozen == 0, f"{frozen} frozen frames")
    o = _ff(["-i", str(path), "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"]).stderr
    g = lambda k: float(re.findall(k + r":\s+(-?[\d.]+|-inf)", o)[-1])
    r.update(lufs=g("I"), lra=g("LRA"), true_peak=g("Peak"))
    need(abs(r["lufs"] - lufs) < .7, f'loudness {r["lufs"]} LUFS, wanted {lufs}')
    need(r["true_peak"] <= -.9, f'true peak {r["true_peak"]} dBTP')
    r["cuts"] = [dict(frame=c, time=round(s, 3), off_beat_ms=round(b, 1), nearest_attack_ms=round(n, 1)) for c, s, b, n in beats(path, cuts)]
    need(all(abs(c["off_beat_ms"]) < 1 for c in r["cuts"]), "an edit point is off the beat")
    from .render import Renderer
    boxes = []
    rr = Renderer(cfg, edit)
    for t in rr.titles:
        t._layout()
        x0, y0, x1, y1 = t.box
        boxes.append(dict(text=" ".join(t.lines), box=[x0, y0, x1, y1]))
        need(x0 >= 80 and x1 <= 1000 and y0 >= 250 and y1 <= 1340, f'title outside safe area: {" ".join(t.lines)}')
    r["titles"] = boxes
    r["max_overshoot_px"] = round(max(s.check() for s in rr.shots), 2)
    need(r["max_overshoot_px"] < 1.0, "a shot looks past the source edge")
    r["dissolves"] = rr.dissolves()
    for x in r["dissolves"]:                                          # two suns must land on each other, or the viewer sees a ghost
        need(x.get("framing_px", 0) < 2 and x["sun_px"] < 16, f'ghost sun in the dissolve at frame {x["frame"]}: {x}')
    r["result"] = "PASS" if not fails else "FAIL"
    r["problems"] = fails
    for m in fails:
        log.error("%s: %s", Path(path).name, m)
    log.info("%s %s", Path(path).name, r["result"])
    return r


def sheet(path: Path, out: Path, cols: int = 12, rows: int = 4):
    """Contact sheet for eyes-on review."""
    n = int(json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=nb_frames", "-of", "json", str(path)], capture_output=True, text=True).stdout)["streams"][0]["nb_frames"])
    k = max(1, n // (cols * rows))
    _ff(["-y", "-i", str(path), "-vf", f"select=not(mod(n\\,{k})),scale=180:-1,drawtext=text='%{{n}}x{k}':fontsize=15:fontcolor=white:x=4:y=4,tile={cols}x{rows}", "-fps_mode", "vfr", "-frames:v", "1", str(out)])
