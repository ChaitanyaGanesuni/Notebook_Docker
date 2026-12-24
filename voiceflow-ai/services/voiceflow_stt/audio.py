"""Decoding and speech detection. All audio becomes mono 16 kHz, whatever the upload was."""

import io
import wave

import av
import numpy as np

SAMPLE_RATE = 16_000
FRAME = SAMPLE_RATE * 30 // 1000


class BadAudio(ValueError):
    """The upload is not usable audio. Safe to show to the user."""


def decode(data: bytes, max_seconds: int) -> np.ndarray:
    """Decodes an upload to int16 samples. The content decides the format, not the file name."""
    if not data:
        raise BadAudio("This file is empty.")
    pieces: list[np.ndarray] = []
    total = 0
    try:
        with av.open(io.BytesIO(data), metadata_errors="ignore") as f:
            if not f.streams.audio:
                raise BadAudio("This file has no audio in it.")
            resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
            for frame in _frames(f):
                for out in resampler.resample(frame):
                    a = out.to_ndarray().reshape(-1)
                    pieces.append(a)
                    total += len(a)
                # Checked while decoding, so a small file that expands to days of silence cannot fill the memory.
                if total > max_seconds * SAMPLE_RATE:
                    raise BadAudio(f"This recording is longer than the limit of {max_seconds // 60} minutes.")
    except av.FFmpegError:
        raise BadAudio("This file can’t be read as audio.") from None
    if not total:
        raise BadAudio("This file has no audio in it.")
    return np.concatenate(pieces).astype(np.int16)


def _frames(f):
    for packet in f.demux(audio=0):
        try:
            yield from packet.decode()
        except av.InvalidDataError:
            continue  # One damaged packet does not spoil the rest.
    yield None  # Flushes the resampler.


def to_wav(samples: np.ndarray) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(samples.astype("<i2").tobytes())
    return buf.getvalue()


def has_speech(samples: np.ndarray) -> bool:
    """The desktop's test (crates/vf-core/src/audio/vad.rs): level against the recording's own noise floor."""
    n = len(samples) // FRAME
    if n < 5:
        return False
    frames = samples[: n * FRAME].reshape(n, FRAME).astype(np.float32) / 32768
    levels = np.sqrt((frames**2).mean(axis=1))
    noise, loud = np.sort(levels)[[n // 10, n * 95 // 100]]
    threshold = max(min(noise * 2.8, loud * 0.5), 0.0004)
    if loud < threshold or loud < noise * (4.0 if loud < 0.0025 else 1.6):
        return False
    busy = np.convolve((levels >= threshold).astype(int), np.ones(5, int), "valid")
    return bool((busy >= 4).any())


def split(samples: np.ndarray, max_seconds: int) -> list[tuple[int, np.ndarray]]:
    """Cuts long audio at the quietest moment before each limit. Returns (offset in ms, samples)."""
    limit, window = max_seconds * SAMPLE_RATE, SAMPLE_RATE // 10
    out, start = [], 0
    while len(samples) - start > limit:
        search = samples[start + limit - min(15 * SAMPLE_RATE, limit // 2) : start + limit]
        n = len(search) // window
        energy = np.abs(search[: n * window].reshape(n, window).astype(np.int32)).sum(axis=1)
        cut = start + limit - len(search) + int(energy.argmin()) * window + window // 2
        out.append((start * 1000 // SAMPLE_RATE, samples[start:cut]))
        start = cut
    out.append((start * 1000 // SAMPLE_RATE, samples[start:]))
    return out
