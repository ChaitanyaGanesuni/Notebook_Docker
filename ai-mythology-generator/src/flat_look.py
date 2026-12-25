"""A flat cartoon look for ready-made clips: areas of one colour with hard edges, glowing orange against blue. Also moves the view.

Clip makers tend to shade cartoons softly, like toys. This filter (after Kuwahara) gives every pixel the average of the calmest wedge around
it: soft shading becomes flat planes, while edges stay sharp. Every picture is treated alone, and mixing in the original keeps it from flickering.

"painted" goes further: no gloss, few tones, brush marks. Together with held drawings (12 a second, still where nothing acts) a clip looks as if it
had been painted and animated by hand.
"""

import subprocess
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

from src.errors import MediaError
from src.ffmpeg_utils import probe, require_tool

LOOKS = {"flat_close": (6, 0.65), "flat_wide": (3, 0.4)}  # radius at a width of 768, share of the filtered picture; wide: small faces keep their eyes
WEDGES = 8
SUM = np.ones((1, 3), np.float32)
TONES = 9  # steps from black to white in the painted look
STILL, MOVING = 5.0, 12.0  # difference from the last drawing (0-255) up to which a place keeps its old paint, and from which it is drawn anew


def _wedges(radius: int) -> list[np.ndarray]:
    y, x = np.mgrid[-radius:radius + 1, -radius:radius + 1].astype(np.float32)
    distance, angle, wedges = np.hypot(x, y), np.arctan2(y, x), []
    for number in range(WEDGES):
        away = np.angle(np.exp(1j * (angle - 2 * np.pi * number / WEDGES)))
        weight = np.exp(-(distance / (radius * 0.6)) ** 2) * np.clip(np.cos(away), 0, 1) ** 4 * (distance <= radius)
        weight[radius, radius] = 0.3
        wedges.append((weight / weight.sum()).astype(np.float32))
    return wedges


def flatten(picture: np.ndarray, radius: int, rounds: int = 2) -> np.ndarray:
    wedges = _wedges(max(1, radius))
    for _ in range(rounds):
        source = picture.astype(np.float32) / 255
        squares = source * source
        total, weights = np.zeros_like(source), np.zeros(source.shape[:2], np.float32)
        for wedge in wedges:
            mean = cv2.filter2D(source, -1, wedge)
            unrest = cv2.transform(cv2.filter2D(squares, -1, wedge) - mean * mean, SUM)
            calm = np.maximum(unrest, 1e-6, out=unrest) * 85 ** 2
            calm *= calm
            calm *= calm  # the 4th power: a wedge with an edge in it counts for almost nothing
            calm = 1 / (1 + calm) + 1e-9
            total += mean * calm[..., None]
            weights += calm
        picture = np.clip(total / weights[..., None] * 255, 0, 255).astype(np.uint8)
    return cv2.addWeighted(picture, 1.5, cv2.GaussianBlur(picture, (0, 0), 2.0), -0.5, 0)


def glow(picture: np.ndarray) -> np.ndarray:
    """Brighter and more colourful; warm places a little warmer, cold places a little colder."""
    x = (picture.astype(np.float32) / 255) ** 0.86
    grey = (x @ np.array([0.114, 0.587, 0.299], np.float32))[..., None]
    x = grey + (x - grey) * 1.22
    warm = np.clip((x[..., 2:] - x[..., :1]) * 2, 0, 1)
    cold = np.clip((x[..., :1] - x[..., 2:]) * 2, 0, 1)
    x *= 1 + warm * np.array([-0.08, 0, 0.07], np.float32) + cold * np.array([0.06, 0.01, -0.06], np.float32)
    return (np.clip(x, 0, 1) * 255).astype(np.uint8)


def _matte(picture: np.ndarray) -> np.ndarray:
    """Takes away small shining spots: glints in the eyes, wet lines, gloss on skin."""
    lab = cv2.cvtColor(picture, cv2.COLOR_BGR2LAB)
    size = 2 * round(3 * picture.shape[1] / 768) + 1
    light = lab[..., 0]
    spots = cv2.subtract(light, cv2.morphologyEx(light, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size)))).astype(np.float32)
    lab[..., 0] = np.clip(light - spots * np.clip((spots - 12) / 25, 0, 1) * 0.75, 0, 255).astype(np.uint8)
    return cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)


def _few_tones(picture: np.ndarray, share: float = 0.45) -> np.ndarray:
    """Steps instead of gradients, but not in soft backgrounds, where the steps would show as rings."""
    lab = cv2.cvtColor(picture, cv2.COLOR_BGR2LAB).astype(np.float32)
    light = lab[..., 0]
    shape = cv2.GaussianBlur(np.abs(light - cv2.GaussianBlur(light, (0, 0), 14)), (0, 0), 18)
    share = share * np.clip((shape - 1.5) / 5, 0, 1)
    tone = cv2.GaussianBlur(light, (0, 0), 1.2) / 255 * TONES
    whole = np.floor(tone)
    lab[..., 0] = light * (1 - share) + (whole + np.clip((tone - whole - 0.5) * 6 + 0.5, 0, 1)) / TONES * 255 * share
    return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)


@lru_cache(maxsize=2)
def _brush_marks(high: int, wide: int) -> np.ndarray:
    noise = np.random.default_rng(3).standard_normal((high, wide)).astype(np.float32)
    marks = sum(m / m.std() for m in (cv2.GaussianBlur(noise, (0, 0), sigmaX=7, sigmaY=0.8), cv2.GaussianBlur(noise[::-1], (0, 0), sigmaX=1.2, sigmaY=5)))
    return marks / marks.std()


def paint(picture: np.ndarray) -> np.ndarray:
    high, wide = picture.shape[:2]
    bright = glow(_matte(picture))
    areas = cv2.pyrMeanShiftFiltering(cv2.resize(bright, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA), 9, 16, maxLevel=1)
    areas = cv2.resize(areas, (wide, high), interpolation=cv2.INTER_CUBIC)
    flat = _few_tones(flatten(cv2.addWeighted(areas, 0.6, bright, 0.4, 0), max(2, round(4 * wide / 768))))
    edges = np.clip(np.abs(cv2.Laplacian(cv2.GaussianBlur(cv2.cvtColor(flat, cv2.COLOR_BGR2GRAY), (0, 0), 3), cv2.CV_32F)) * 1.5, 0, 1)
    marks = _brush_marks(high, wide) * (0.009 + 0.03 * edges)  # the brush shows where two colours meet
    return np.clip(flat * (1 + marks[..., None]), 0, 255).astype(np.uint8)


def lighten(picture: np.ndarray, light: float) -> np.ndarray:
    """Lifts the middle tones of night scenes for small screens. Black stays black, and lifted colours get calmer, not neon."""
    value = picture.max(axis=2)
    levels = np.arange(256, dtype=np.float32) / 255
    lifted = np.clip((levels - 0.08) / 0.22, 0, 1)  # nothing below 20 of 255, everything above 77
    gain = 1 + (levels ** (1 / light) / np.maximum(levels, 1 / 255) - 1) * lifted
    bright = picture * gain[value][..., None]
    grey = bright @ np.float32([0.114, 0.587, 0.299])
    return np.clip(grey[..., None] + (bright - grey[..., None]) * light ** -0.6, 0, 255).astype(np.uint8)


class HeldDrawings:
    """Shows each drawing for a moment, like animation by hand. Places in which nothing really moves keep their old paint, so they do not shimmer."""

    def __init__(self, a_second: float, fps: float) -> None:
        self.a_second, self.fps = a_second, fps
        self.kept: np.ndarray | None = None
        self.number = -1

    def __call__(self, picture: np.ndarray, frame: int) -> tuple[np.ndarray, bool]:
        """The picture to show, and whether it is a new drawing."""
        number = int(frame * self.a_second / self.fps + 1e-6)
        new = number != self.number
        if new:
            self.number, fresh = number, picture.astype(np.float32)
            if self.kept is None:
                self.kept = fresh
            else:
                change = np.abs(cv2.GaussianBlur(fresh, (0, 0), 2) - cv2.GaussianBlur(self.kept, (0, 0), 2)).max(axis=2)
                change = cv2.GaussianBlur(cv2.dilate(change, np.ones((9, 9), np.uint8)), (0, 0), 4)
                share = np.clip((change - STILL) / (MOVING - STILL), 0, 1)[..., None]
                self.kept = self.kept * (1 - share) + fresh * share
        return np.clip(self.kept, 0, 255).astype(np.uint8), new


def restyle(picture: np.ndarray, look: str) -> np.ndarray:
    if look == "painted":
        return paint(picture)
    radius, share = LOOKS[look]
    bright = glow(picture)
    return cv2.addWeighted(flatten(bright, round(radius * picture.shape[1] / 768)), share, bright, 1 - share, 0)


def view(picture: np.ndarray, camera: list[tuple[float, float, float, float]], seconds: float) -> np.ndarray:
    """Shows a part of the picture: (seconds, left, top, width), the last three as shares of the picture. Glides from one entry to the next."""
    times, places = [c[0] for c in camera], [c[1:] for c in camera]
    after = next((i for i, t in enumerate(times) if t > seconds), len(times))
    if after in (0, len(times)):
        left, top, width = places[min(after, len(times) - 1)]
    else:
        share = (seconds - times[after - 1]) / (times[after] - times[after - 1])
        share *= share * (3 - 2 * share)
        left, top, width = ((1 - share) * a + share * b for a, b in zip(places[after - 1], places[after], strict=True))
    high, wide = picture.shape[:2]
    move = np.array([[1 / width, 0, -left * wide / width], [0, 1 / width, -top * high / width]], np.float32)
    return cv2.warpAffine(picture, move, (wide, high), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def restyle_clip(clip: Path, start: float, end: float, target: Path, look: str | None, camera: list[tuple[float, float, float, float]],
                 drawings: float | None = None, light: float = 1.0) -> None:
    """Writes the part of the clip from `start` to `end` with the look, the camera, the light and, if wished, only so many new drawings a second."""
    info = probe(clip)
    fps, size = info.fps, info.width * info.height * 3
    read = subprocess.Popen([require_tool("ffmpeg"), "-v", "error", "-i", str(clip), "-an", "-vf", f"trim={start:.4f}:{end:.4f},setpts=PTS-STARTPTS",
                             "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    write = subprocess.Popen([require_tool("ffmpeg"), "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{info.width}x{info.height}", "-r", f"{fps:.6f}",
                              "-i", "-", "-c:v", "libx264", "-crf", "12", "-preset", "fast", "-threads", "1", "-pix_fmt", "yuv420p", str(target)],
                             stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    number, ready = 0, b""
    hold = HeldDrawings(drawings, fps) if drawings else None
    try:
        while len(data := read.stdout.read(size)) == size:
            picture = np.frombuffer(data, np.uint8).reshape(info.height, info.width, 3)
            picture, new = hold(picture, number) if hold else (picture, True)
            if new:  # a camera move also waits for the next drawing
                picture = view(picture, camera, number / fps) if camera else picture
                picture = lighten(picture, light) if light != 1 else picture
                ready = (restyle(picture, look) if look else picture).tobytes()
            write.stdin.write(ready)
            number += 1
        write.stdin.close()
    except BrokenPipeError:  # the writing program has ended early
        number = 0
    finally:
        read.stdout.close()
        read.wait()
        failed = write.wait() if number else write.kill() or write.wait()
    if failed or not number:
        raise MediaError(f"The look could not be added to {clip.name}.")
