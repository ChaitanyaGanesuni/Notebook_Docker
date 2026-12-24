"""A flat cartoon look for ready-made clips: areas of one colour with hard edges, glowing orange against blue. Also moves the view.

Clip makers tend to shade cartoons softly, like toys. This filter (after Kuwahara) gives every pixel the average of the calmest wedge around
it: soft shading becomes flat planes, while edges stay sharp. Every picture is treated alone, and mixing in the original keeps it from flickering.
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


def restyle(picture: np.ndarray, look: str) -> np.ndarray:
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


def restyle_clip(clip: Path, start: float, end: float, target: Path, look: str | None, camera: list[tuple[float, float, float, float]]) -> None:
    """Writes the part of the clip from `start` to `end` with the look and the camera."""
    info = probe(clip)
    fps, size = info.fps, info.width * info.height * 3
    read = subprocess.Popen([require_tool("ffmpeg"), "-v", "error", "-i", str(clip), "-an", "-vf", f"trim={start:.4f}:{end:.4f},setpts=PTS-STARTPTS",
                             "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    write = subprocess.Popen([require_tool("ffmpeg"), "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{info.width}x{info.height}", "-r", f"{fps:.6f}",
                              "-i", "-", "-c:v", "libx264", "-crf", "12", "-preset", "fast", "-threads", "1", "-pix_fmt", "yuv420p", str(target)],
                             stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    number = 0
    try:
        while len(data := read.stdout.read(size)) == size:
            picture = np.frombuffer(data, np.uint8).reshape(info.height, info.width, 3)
            if camera:
                picture = view(picture, camera, number / fps)
            write.stdin.write((restyle(picture, look) if look else picture).tobytes())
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
