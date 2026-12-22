"""Thin wrappers around the ffmpeg and ffprobe command-line tools."""

import json
import logging
import shutil
import subprocess
from fractions import Fraction
from pathlib import Path

import numpy as np
from pydantic import BaseModel

from src.errors import MediaError, ProviderUnavailableError

logger = logging.getLogger(__name__)


class MediaInfo(BaseModel):
    duration: float
    width: int | None = None
    height: int | None = None
    fps: float | None = None
    frames: int | None = None
    video_codec: str | None = None
    pixel_format: str | None = None
    audio_codec: str | None = None
    sample_rate: int | None = None
    channels: int | None = None


def require_tool(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise ProviderUnavailableError(f"{name} was not found. Install FFmpeg and make sure it is on PATH.")
    return path


def ffmpeg_version() -> str | None:
    path = shutil.which("ffmpeg")
    if not path:
        return None
    first_line = subprocess.run([path, "-version"], capture_output=True, text=True).stdout.splitlines()[0]
    return first_line.split(" Copyright")[0].removeprefix("ffmpeg version ")


def run_ffmpeg(args: list[str], timeout: float = 1800) -> str:
    """Run ffmpeg and return its stderr (where filters such as loudnorm print results)."""
    command = [require_tool("ffmpeg"), "-hide_banner", "-nostdin", "-y", *map(str, args)]
    logger.debug("ffmpeg %s", " ".join(command[4:]))
    try:
        result = subprocess.run(command, capture_output=True, timeout=timeout)
    except subprocess.TimeoutExpired as exc:
        raise MediaError(f"FFmpeg took longer than {timeout:.0f} s and was stopped.") from exc
    stderr = result.stderr.decode("utf-8", "replace")
    if result.returncode != 0:
        raise MediaError("FFmpeg failed: " + "\n".join(stderr.strip().splitlines()[-6:]))
    return stderr


def probe(path: Path) -> MediaInfo:
    command = [require_tool("ffprobe"), "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)]
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", timeout=60)
    if result.returncode != 0:
        raise MediaError(f"{path.name} is not a readable media file: {result.stderr.strip()[:300]}")
    data = json.loads(result.stdout)
    video = next((s for s in data["streams"] if s["codec_type"] == "video"), {})
    audio = next((s for s in data["streams"] if s["codec_type"] == "audio"), {})
    duration = data.get("format", {}).get("duration") or video.get("duration") or audio.get("duration")
    if duration is None:
        raise MediaError(f"{path.name} has no duration.")
    rate = video.get("avg_frame_rate", "0/0")
    return MediaInfo(
        duration=float(duration), width=video.get("width"), height=video.get("height"),
        fps=float(Fraction(rate)) if video and not rate.endswith("/0") else None,
        frames=int(video["nb_frames"]) if "nb_frames" in video else None,
        video_codec=video.get("codec_name"), pixel_format=video.get("pix_fmt"),
        audio_codec=audio.get("codec_name"),
        sample_rate=int(audio["sample_rate"]) if audio else None, channels=audio.get("channels"),
    )


def decode_errors(path: Path) -> str:
    """Decode the whole file; returns whatever the decoder complains about (empty when clean)."""
    command = [require_tool("ffmpeg"), "-v", "error", "-nostdin", "-i", str(path), "-f", "null", "-"]
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", timeout=600)
    return result.stderr.strip() or ("" if result.returncode == 0 else f"exit code {result.returncode}")


def read_audio(path: Path, sample_rate: int, channels: int = 1) -> np.ndarray:
    """Decode any audio file to float32 with shape (samples, channels)."""
    command = [require_tool("ffmpeg"), "-v", "error", "-nostdin", "-i", str(path), "-vn", "-f", "f32le",
               "-ac", str(channels), "-ar", str(sample_rate), "-"]
    result = subprocess.run(command, capture_output=True, timeout=300)
    if result.returncode != 0 or not result.stdout:
        raise MediaError(f"Could not read audio from {path.name}: {result.stderr.decode('utf-8', 'replace')[:300]}")
    return np.frombuffer(result.stdout, dtype=np.float32).reshape(-1, channels).copy()


def write_wav(path: Path, samples: np.ndarray, sample_rate: int) -> None:
    """Write float samples in -1..1, shape (n,) or (n, channels), as 16-bit PCM."""
    import wave

    if samples.ndim == 1:
        samples = samples[:, None]
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(samples.shape[1])
        handle.setsampwidth(2)
        handle.setframerate(sample_rate)
        handle.writeframes(pcm.tobytes())


def filter_path(path: Path) -> str:
    """Quote a path for use as a filter option, including Windows drive letters."""
    text = str(path.resolve()).replace("\\", "/")
    # Two parsing levels: the option value (escape \ : ') and the filtergraph (quote what is left).
    for char in ("\\", ":", "'"):
        text = text.replace(char, "\\" + char)
    return "'" + text.replace("'", "'\\''") + "'"
