"""Moves the camera through ready-made clips: flights, tilts, shakes, slow motion, racing and running backwards.

Every move becomes a new clip with 30 pictures a second, which a film file then uses like any other (with `drawings: 30`).
All times of a move are seconds on the screen; only the second number in `time` is a second of the original clip.
"""

import subprocess
from pathlib import Path
from typing import Self

import cv2
import numpy as np
import yaml
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from src.errors import InputError, MediaError
from src.ffmpeg_utils import probe, require_tool

FPS = 30
MOST_EXPOSURES = 14


class Move(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(pattern=r"^[a-z][a-z0-9_]*$")
    clip: str
    time: list[tuple[float, float]] = Field(min_length=2)  # (second on screen, second of the clip); the clip may stand still or run backwards
    camera: list[tuple[float, float, float, float, float]] = Field(default_factory=lambda: [(0, 0.5, 0.5, 1, 0)], min_length=1)  # (second, x, y, width, tilt)
    shake: list[tuple[float, float, float]] = Field(default_factory=list)  # (second, pixels, seconds until it is gone)
    flash: list[tuple[float, float, tuple[int, int, int]]] = Field(default_factory=list)  # (second, strength 0-1, (red, green, blue))
    drawings: int = Field(12, ge=4, le=30)  # new pictures of the clip a second; the camera always moves smoothly
    between: bool = False  # slow motion with newly drawn pictures between those of the clip, instead of showing each one several times
    shutter: float = Field(0.5, ge=0, le=1)  # share of a picture's time in which it is exposed: 0.5 blurs fast moves like film, 0.1 keeps them sharp

    @property
    def seconds(self) -> float:
        return self.time[-1][0]

    @model_validator(mode="after")
    def _possible(self) -> Self:
        for what, points in (("time", self.time), ("camera", self.camera)):
            moments = [p[0] for p in points]
            if moments != sorted(set(moments)):
                raise ValueError(f"The seconds in `{what}` of '{self.name}' must grow from entry to entry.")
        if self.time[0][0] != 0 or min(p[1] for p in self.time) < 0:
            raise ValueError(f"`time` of '{self.name}' must begin at second 0 and stay inside the clip.")
        if any(not 0.1 <= width <= 1 for _, _, _, width, _ in self.camera):
            raise ValueError(f"The camera of '{self.name}' can show between 0.1 and 1 of the width.")
        return self


class _Moves(BaseModel):
    model_config = ConfigDict(extra="forbid")
    moves: list[Move] = Field(min_length=1)


def load_moves(path: Path) -> list[Move]:
    try:
        return _Moves.model_validate(yaml.safe_load(path.read_text(encoding="utf-8"))).moves
    except (OSError, yaml.YAMLError, ValidationError) as error:
        raise InputError(f"{path.name} cannot be used: {error}") from error


def glide(points: list[tuple[float, ...]], second: float) -> np.ndarray:
    """The values at `second` on a smooth path through all points: it rests at both ends and does not stop in between."""
    table = np.array(points, float)
    moments, values = table[:, 0], table[:, 1:]
    second = float(np.clip(second, moments[0], moments[-1]))
    if len(table) == 1:
        return values[0]
    k = min(max(int(np.searchsorted(moments, second)) - 1, 0), len(table) - 2)
    span = moments[k + 1] - moments[k]
    u = (second - moments[k]) / span

    def slope(i: int) -> np.ndarray:
        return np.zeros(values.shape[1]) if i in (0, len(table) - 1) else (values[i + 1] - values[i - 1]) / (moments[i + 1] - moments[i - 1])

    return ((2 * u**3 - 3 * u**2 + 1) * values[k] + (u**3 - 2 * u**2 + u) * span * slope(k)
            + (3 * u**2 - 2 * u**3) * values[k + 1] + (u**3 - u**2) * span * slope(k + 1))


def view(move: Move, second: float, width: int, height: int) -> tuple[float, float, float, float]:
    """(x, y, width, tilt) of the camera, shaken, and never beyond the edge of the picture."""
    x, y, zoom, tilt = glide(move.camera, second)
    dx = dy = 0.0
    for begin, pixels, seconds in move.shake:
        since = second - begin
        if since >= 0:
            force = pixels * np.exp(-3.2 * since / seconds)
            dx, dy, tilt = dx + force * np.sin(41 * since + 1), dy + force * np.sin(53 * since + 2.5), tilt + force * 0.035 * np.sin(37 * since)
    zoom = max(0.05, min(zoom, 1 - 2 * max(abs(dx) / width, abs(dy) / height) - abs(tilt) * 0.03))
    return float(np.clip(x + dx / width, zoom / 2, 1 - zoom / 2)), float(np.clip(y + dy / height, zoom / 2, 1 - zoom / 2)), float(zoom), float(tilt)


def _shot(picture: np.ndarray, seen: tuple[float, float, float, float]) -> np.ndarray:
    height, width = picture.shape[:2]
    x, y, zoom, tilt = seen
    matrix = cv2.getRotationMatrix2D((x * width, y * height), tilt, 1 / zoom)
    matrix[:, 2] += (width / 2 - x * width, height / 2 - y * height)
    return cv2.warpAffine(picture, matrix, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT).astype(np.float32)


def expose(move: Move, picture: np.ndarray, second: float) -> np.ndarray:
    """What the camera sees at `second`. While it moves fast, several views are laid over each other, as on film."""
    height, width = picture.shape[:2]
    first, last = (view(move, t, width, height) for t in (second, second + move.shutter / FPS))
    way = np.hypot((last[0] - first[0]) * width, (last[1] - first[1]) * height) / first[2] + abs(last[2] - first[2]) * width / first[2] / 2
    count = int(np.clip(way / 3, 1, MOST_EXPOSURES))
    seen = sum(_shot(picture, view(move, second + move.shutter / FPS * i / count, width, height)) for i in range(count)) / count
    for begin, strength, (red, green, blue) in move.flash:
        if second >= begin:
            light = strength * np.exp(-9 * (second - begin))
            seen = seen * (1 - 0.2 * light) + np.float32((blue, green, red)) * 0.55 * light
    return np.clip(seen, 0, 255).astype(np.uint8)


def _pictures(clip: Path, begin: float, end: float) -> tuple[list[np.ndarray], int, float]:
    """The pictures of the clip between two seconds, the number of the first one, and the clip's pictures a second."""
    video = cv2.VideoCapture(str(clip))
    fps = video.get(cv2.CAP_PROP_FPS) or 24.0
    first, last, found = int(begin * fps), int(np.ceil(end * fps)), []
    try:
        for number in range(last + 1):  # read from the start: jumping is not exact in every clip
            good, picture = video.read()
            if not good:
                break
            if number >= first:
                found.append(picture)
    finally:
        video.release()
    if not found:
        raise MediaError(f"{clip.name} has no pictures at second {begin:g}.")
    return found, first, fps


class Between:
    """Draws the pictures between two neighbours of a clip: everything travels a part of its way from the first to the second."""

    def __init__(self, pictures: list[np.ndarray]):
        self.pictures = pictures
        self.flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
        self.pair, self.ways = -1, ()
        height, width = pictures[0].shape[:2]
        self.x, self.y = np.meshgrid(np.arange(width, dtype=np.float32), np.arange(height, dtype=np.float32))

    def at(self, place: float) -> np.ndarray:
        """The picture at `place`: 3 is the fourth picture of the clip, 3.5 the one halfway to the fifth."""
        place = float(np.clip(place, 0, len(self.pictures) - 1))
        number, share = int(place), place % 1
        if share < 0.02 or number == len(self.pictures) - 1:
            return self.pictures[number]
        pair = self.pictures[number:number + 2]
        if self.pair != number:
            grey = [cv2.cvtColor(p, cv2.COLOR_BGR2GRAY) for p in pair]
            self.pair, self.ways = number, (self.flow.calc(*grey, None), self.flow.calc(*grey[::-1], None))
        moved = [cv2.remap(p, self.x - part * way[..., 0], self.y - part * way[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                 for p, way, part in zip(pair, self.ways, (share, 1 - share), strict=True)]
        return cv2.addWeighted(moved[0], 1 - share, moved[1], share, 0)


def bake(move: Move, clips: Path, target: Path) -> Path:
    """Write the moved clip. It has no sound: voices and noises are placed by the film file."""
    source = clips / move.clip
    if not source.is_file():
        raise InputError(f"There is no clip '{move.clip}' in {clips}.")
    moments, places = zip(*move.time, strict=True)
    if max(places) > (length := probe(source).duration) + 0.05:
        raise InputError(f"'{move.name}' uses second {max(places):g} of {move.clip}, which is only {length:.2f} s long.")
    pictures, first, fps = _pictures(source, min(places), max(places))
    height, width = pictures[0].shape[:2]
    command = [require_tool("ffmpeg"), "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{width}x{height}", "-r", str(FPS), "-i", "-",
               "-c:v", "libx264", "-crf", "8", "-preset", "fast", "-pix_fmt", "yuv420p", str(target)]
    writer = subprocess.Popen(command, stdin=subprocess.PIPE)
    between = Between(pictures) if move.between else None
    for number in range(round(move.seconds * FPS)):
        second = number / FPS
        drawn = int(second * move.drawings + 1e-6) / move.drawings if move.drawings < FPS else second
        place = float(np.interp(drawn, moments, places)) * fps
        picture = between.at(place - first) if between else pictures[int(np.clip(round(place) - first, 0, len(pictures) - 1))]
        writer.stdin.write(expose(move, picture, second).tobytes())
    writer.stdin.close()
    if writer.wait():
        raise MediaError(f"'{move.name}' could not be written to {target}.")
    return target
