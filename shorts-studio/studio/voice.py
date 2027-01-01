"""Free local Hindi narration (Kokoro, Apache-2.0) for drafts, or a recorded/generated file per line.

Put a finished recording at projects/<slug>/voice/<shot>.wav (or .mp3) and it is used instead.
"""
from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np

from . import paths

SR = 48000
MODEL_DIR = paths.DATA / "voices"
VOICES = {"child": "hf_beta", "woman": "hf_alpha", "man": "hm_omega", "deep man": "hm_psi"}
_engine = None


def read(path: Path, sr: int = SR) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def install() -> None:
    """Fetch the free voice model (about 330 MB) once."""
    from urllib.request import urlopen
    base = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main"
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    packs = {v: np.frombuffer(urlopen(f"{base}/voices/{v}.bin").read(), np.float32).reshape(-1, 1, 256) for v in VOICES.values()}
    np.savez(MODEL_DIR / "voices.npz", **packs)
    part = MODEL_DIR / "kokoro.part"
    with urlopen(f"{base}/onnx/model.onnx") as r, part.open("wb") as f:
        while block := r.read(1 << 20):
            f.write(block)
    part.rename(MODEL_DIR / "kokoro.onnx")


def available() -> bool:
    try:
        import kokoro_onnx  # noqa: F401
    except ImportError:
        return False
    return (MODEL_DIR / "kokoro.onnx").exists() and (MODEL_DIR / "voices.npz").exists()


def speak(text: str, voice: str = "man", speed: float = .85, pitch: float = 1.0) -> np.ndarray:
    global _engine
    if _engine is None:
        from kokoro_onnx import Kokoro
        _engine = Kokoro(str(MODEL_DIR / "kokoro.onnx"), str(MODEL_DIR / "voices.npz"))
    a, sr = _engine.create(text.replace("…", ","), voice=VOICES.get(voice, voice), speed=speed / pitch, lang="hi")
    n = int(len(a) * SR / sr / pitch)                         # pitch > 1 gives a smaller, younger voice at the same pace
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)


def even_out(a: np.ndarray) -> np.ndarray:
    """Lift the quiet syllables so soft, emotional takes stay clear over the music. Pauses are left quiet."""
    k, g = int(.03 * SR), int(.02 * SR)
    if len(a) < k:
        return a
    loud = np.sqrt(np.convolve(a ** 2, np.ones(k) / k, "same")) + 1e-6
    top = np.percentile(loud, 90)
    gain = np.clip(top / loud, .4, 8) ** .55
    gain = np.where(loud < top * .03, np.minimum(gain, 1), gain)
    return (a * np.convolve(gain, np.ones(g) / g, "same")).astype(np.float32)


def line_audio(project: Path, line: dict, cast: dict) -> tuple[np.ndarray | None, str]:
    for ext in ("wav", "mp3", "m4a"):
        if (f := project / "voice" / f"{line['shot']}.{ext}").exists():
            return read(f), "recorded"
    if available():
        v = cast[line["who"]].get("draft_voice", {})
        return speak(line["text"], v.get("voice", "man"), v.get("speed", .85), v.get("pitch", 1.0)), "draft voice"
    return None, "silent"
