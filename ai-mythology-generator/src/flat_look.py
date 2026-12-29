"""A flat cartoon look for ready-made clips: areas of one colour with hard edges, glowing orange against blue. Also moves the view.

Clip makers tend to shade cartoons softly, like toys. This filter (after Kuwahara) gives every pixel the average of the calmest wedge around
it: soft shading becomes flat planes, while edges stay sharp. Every picture is treated alone, and mixing in the original keeps it from flickering.

"clear" keeps every detail: only calm places become a little flatter, and lines are drawn crisp in the size of the finished video. Small faces keep
their eyes. Together with held drawings (12 a second, still where nothing acts) a clip looks as if it had been animated by hand.
"""

import subprocess
from pathlib import Path

import cv2
import numpy as np

from src.errors import MediaError
from src.ffmpeg_utils import probe, require_tool

LOOKS = {"flat_close": (6, 0.65), "flat_wide": (3, 0.4)}  # radius at a width of 768, share of the filtered picture; wide: small faces keep their eyes
WEDGES = 8
SUM = np.ones((1, 3), np.float32)
GREY = np.float32([[0.114, 0.587, 0.299]])
STRIP = 32  # rows that are painted together: they fit into the fast memory of the processor, which makes the looks twice as fast
VALUES = np.arange(256, dtype=np.float32)
BRIGHTER = ((VALUES / 255) ** 0.86).astype(np.float32)
LINE_SHARE = np.clip((VALUES - 3) / 9, 0, 0.9).astype(np.float32)  # how much of the crisp drawing a place gets, by the strength of its line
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
    radius = max(1, radius)
    wedges, rows = _wedges(radius), len(picture)
    for _ in range(rounds):
        painted = np.empty_like(picture)
        for top in range(0, rows, STRIP):
            first, last = max(0, top - radius), min(rows, top + STRIP)
            source = picture[first:min(rows, last + radius)].astype(np.float32) / 255
            squares = cv2.transform(source * source, SUM)
            total, weights = np.zeros_like(source), np.zeros(source.shape[:2], np.float32)
            for wedge in wedges:
                mean = cv2.filter2D(source, -1, wedge)
                calm = cv2.filter2D(squares, -1, wedge) - cv2.transform(mean * mean, SUM)
                np.maximum(calm, 1e-6, out=calm)
                calm *= 85 ** 2
                calm *= calm
                calm *= calm  # the 4th power: a wedge with an edge in it counts for almost nothing
                calm += 1
                np.divide(1, calm, out=calm)
                calm += 1e-9
                mean *= calm[..., None]
                total += mean
                weights += calm
            total *= 255 / weights[..., None]
            painted[top:last] = np.clip(total[top - first:last - first], 0, 255).astype(np.uint8)
        picture = painted
    return cv2.addWeighted(picture, 1.5, cv2.GaussianBlur(picture, (0, 0), 2.0), -0.5, 0)


def glow(picture: np.ndarray) -> np.ndarray:
    """Brighter and more colourful; warm places a little warmer, cold places a little colder."""
    bright = np.empty_like(picture)
    for top in range(0, len(picture), STRIP):
        x = cv2.LUT(picture[top:top + STRIP], BRIGHTER)
        grey = cv2.transform(x, GREY)[..., None]
        x = grey + (x - grey) * 1.22
        warmth = (x[..., 2] - x[..., 0]) * 2
        warm, cold = np.clip(warmth, 0, 1), np.clip(-warmth, 0, 1)
        x[..., 0] *= 1 - 0.08 * warm + 0.06 * cold
        x[..., 1] *= 1 + 0.01 * cold
        x[..., 2] *= 1 + 0.07 * warm - 0.06 * cold
        bright[top:top + STRIP] = (np.clip(x, 0, 1) * 255).astype(np.uint8)
    return bright


def clean(picture: np.ndarray) -> np.ndarray:
    """Removes the faint squares that compression leaves in dark places, before more light would make them visible. Lines stay as they are."""
    for _ in range(2):
        picture = cv2.bilateralFilter(picture, 7, 7, 3)
    return picture


def clear(picture: np.ndarray) -> np.ndarray:
    """Clean areas and crisp lines. Nothing gets darker or brighter than its neighbours, so the lines have no rims, and grain is not sharpened."""
    bright = glow(picture)
    calm = cv2.addWeighted(flatten(bright, round(3 * picture.shape[1] / 1080)), 0.35, bright, 0.65, 0)
    near = np.ones((3, 3), np.uint8)
    dark, light = cv2.erode(calm, near), cv2.dilate(calm, near)
    crisp = cv2.min(cv2.max(cv2.addWeighted(calm, 2.8, cv2.GaussianBlur(calm, (0, 0), 1.6), -1.8, 0), dark), light)
    blue, green, red = cv2.split(cv2.subtract(light, dark))
    share = cv2.LUT(cv2.GaussianBlur(cv2.max(cv2.max(blue, green), red), (0, 0), 1.2), LINE_SHARE)
    drawn = np.empty_like(calm)
    for top in range(0, len(calm), STRIP):
        rows = slice(top, top + STRIP)
        below = calm[rows].astype(np.float32)
        drawn[rows] = ((crisp[rows] - below) * share[rows][..., None] + below + 0.5).astype(np.uint8)
    return drawn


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
                change = np.abs(cv2.GaussianBlur(fresh - self.kept, (0, 0), 2)).max(axis=2)
                change = cv2.GaussianBlur(cv2.dilate(change, np.ones((9, 9), np.uint8)), (0, 0), 4)
                share = np.clip((change - STILL) / (MOVING - STILL), 0, 1)[..., None]
                self.kept = self.kept * (1 - share) + fresh * share
        return np.clip(self.kept, 0, 255).astype(np.uint8), new


def restyle(picture: np.ndarray, look: str) -> np.ndarray:
    if look == "clear":
        return clear(picture)
    radius, share = LOOKS[look]
    bright = glow(picture)
    return cv2.addWeighted(flatten(bright, round(radius * picture.shape[1] / 768)), share, bright, 1 - share, 0)


def view(picture: np.ndarray, camera: list[tuple[float, float, float, float]], seconds: float, size: tuple[int, int] | None = None) -> np.ndarray:
    """Shows a part of the picture: (seconds, left, top, width), the last three as shares of the picture. Glides from one entry to the next.
    With `size` (width, height) the part is enlarged to it in the same step and fills it; what sticks out is cut off evenly."""
    times, places = [c[0] for c in camera], [c[1:] for c in camera]
    after = next((i for i, t in enumerate(times) if t > seconds), len(times))
    if after in (0, len(times)):
        left, top, width = places[min(after, len(times) - 1)]
    else:
        share = (seconds - times[after - 1]) / (times[after] - times[after - 1])
        share *= share * (3 - 2 * share)
        left, top, width = ((1 - share) * a + share * b for a, b in zip(places[after - 1], places[after], strict=True))
    high, wide = picture.shape[:2]
    to_wide, to_high = size or (wide, high)
    larger = max(to_wide / wide, to_high / high) / width
    move = np.array([[larger, 0, (to_wide - width * wide * larger) / 2 - left * wide * larger],
                     [0, larger, (to_high - width * high * larger) / 2 - top * high * larger]], np.float32)
    return cv2.warpAffine(picture, move, (to_wide, to_high), flags=cv2.INTER_LANCZOS4 if size else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def restyle_clip(clip: Path, start: float, end: float, target: Path, look: str | None, camera: list[tuple[float, float, float, float]],
                 drawings: float | None = None, light: float = 1.0, size: tuple[int, int] | None = None) -> None:
    """Writes the part of the clip from `start` to `end` with the look, the camera, the light and, if wished, only so many new drawings a second.
    The look "clear" draws in the `size` (width, height) of the video if that is larger than the clip."""
    info = probe(clip)
    size = size if size and look == "clear" and size[1] > info.height else None
    wide, high = size or (info.width, info.height)
    fps, length = info.fps, info.width * info.height * 3
    read = subprocess.Popen([require_tool("ffmpeg"), "-v", "error", "-i", str(clip), "-an", "-vf", f"trim={start:.4f}:{end:.4f},setpts=PTS-STARTPTS",
                             "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    write = subprocess.Popen([require_tool("ffmpeg"), "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{wide}x{high}", "-r", f"{fps:.6f}",
                              "-i", "-", "-c:v", "libx264", "-crf", "12", "-preset", "fast", "-threads", "1", "-pix_fmt", "yuv420p", str(target)],
                             stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    number, ready = 0, b""
    hold = HeldDrawings(drawings, fps) if drawings else None
    try:
        while len(data := read.stdout.read(length)) == length:
            picture = np.frombuffer(data, np.uint8).reshape(info.height, info.width, 3)
            picture, new = hold(picture, number) if hold else (picture, True)
            if new:  # a camera move also waits for the next drawing
                picture = clean(picture) if look == "clear" else picture
                picture = lighten(picture, light) if light != 1 else picture
                picture = view(picture, camera or [(0, 0, 0, 1)], number / fps, size) if camera or size else picture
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
