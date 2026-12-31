"""A free moving storyboard: checks story, timing, captions and sound before paying for animation.

Give each shot a drawing at projects/<slug>/boards/<shot>.png. Shots without one get a text card.
A board may also have <shot>.fg.png, a transparent layer that moves separately for depth.
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

from . import assemble, paths
from . import story as st

MOVES = {                      # camera words: (start zoom, end zoom, x drift, y drift) in picture fractions
    "locked": (1.03, 1.03, 0, 0), "slow push-in": (1.02, 1.12, 0, 0), "push-in": (1.02, 1.22, 0, 0), "pull-back": (1.3, 1.0, 0, 0), "tilt up": (1.22, 1.22, 0, -.16),
    "tilt down": (1.22, 1.22, 0, .16), "track left": (1.16, 1.16, -.1, 0), "track right": (1.16, 1.16, .1, 0), "handheld": (1.08, 1.1, 0, 0),
}


def card(shot: dict) -> np.ndarray:
    im = Image.new("RGB", (assemble.W, assemble.H), (38, 26, 22))
    d, y = ImageDraw.Draw(im), 560
    for text, size, col in ((f"{shot['id']}  {shot['beat']}", 60, (240, 160, 80)), (shot["action"], 48, (240, 230, 215)), (f"{shot['frame']}, {shot['camera']}", 38, (170, 150, 140))):
        for row in assemble.wrap(text, assemble.font(size), 860):
            d.text((110, y), row, font=assemble.font(size), fill=col)
            y += int(size * 1.4)
        y += 30
    return np.array(im)[:, :, ::-1]


def _view(img, u, move, depth=1.0, shake=0.0):
    z0, z1, dx, dy = MOVES.get(move, MOVES["locked"])
    e = u * u * (3 - 2 * u)
    z = 1 + (z0 + (z1 - z0) * e - 1) * depth
    cx, cy = .5 + dx * (e - .5) * depth, .5 + dy * (e - .5) * depth
    if move == "handheld":
        cx, cy = cx + .006 * np.sin(u * 17), cy + .006 * np.sin(u * 23 + 1)
    h, w = img.shape[:2]
    s = z * assemble.W / w
    m = np.float32([[s, 0, assemble.W / 2 - s * cx * w], [0, s, assemble.H / 2 - s * cy * h]])
    return cv2.warpAffine(img, m, (assemble.W, assemble.H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE if img.shape[2] == 3 else cv2.BORDER_CONSTANT)


def frames(slug: str, overlay=None):
    """`overlay(frame, shot, seconds_in, progress)` may draw moving details such as a falling drop."""
    story, boards = st.load(slug), paths.project(slug) / "boards"
    done = 0
    for s in st.timeline(story):
        f = boards / f"{s['id']}.png"
        back = cv2.imread(str(f)) if f.exists() else card(s)
        front = cv2.imread(str(boards / f"{s['id']}.fg.png"), cv2.IMREAD_UNCHANGED) if (boards / f"{s['id']}.fg.png").exists() else None
        n = round(s["end"] * assemble.FPS) - done
        done += n
        for i in range(n):
            u = i / max(1, n - 1)
            out = _view(back, u, s["camera"])
            if front is not None:
                g = _view(front, u, s["camera"], 1.7).astype(np.float32)
                a = g[..., 3:] / 255
                out = (out * (1 - a) + g[..., :3] * a).astype(np.uint8)
            yield overlay(out, s, i / assemble.FPS, u) if overlay else out


def build(slug: str) -> dict:
    drawer = paths.project(slug) / "boards.py"
    overlay = None
    if drawer.exists():                      # project-specific moving details, written by us
        import importlib.util
        spec = importlib.util.spec_from_file_location("boards", drawer)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        overlay = getattr(mod, "overlay", None)
    return assemble.build(slug, frames=frames(slug, overlay), name="animatic")
