"""Voice polish: equaliser, compressor and the echo of a stone hall. Everything works on float arrays."""

from functools import lru_cache

import numpy as np


def shape_tone(samples: np.ndarray, rate: int, points: tuple[tuple[float, float], ...]) -> np.ndarray:
    """An equaliser: `points` are (frequency in Hz, gain in dB), with smooth lines between them."""
    size = 1 << int(np.ceil(np.log2(max(2, len(samples) + rate // 10))))
    spectrum = np.fft.rfft(samples, size)
    frequency = np.fft.rfftfreq(size, 1 / rate)
    hz, gain = zip(*points, strict=True)
    curve = np.interp(np.log10(np.maximum(frequency, 1.0)), np.log10(hz), gain)
    return np.fft.irfft(spectrum * 10 ** (curve / 20), size)[:len(samples)].astype(np.float32)


def compress(samples: np.ndarray, rate: int, threshold: float = 0.10, ratio: float = 3.0) -> np.ndarray:
    """Even out loud and quiet syllables, so that a whisper stays clear on a phone speaker."""
    hop = rate // 200
    count = len(samples) // hop + 1
    level = np.sqrt((np.pad(samples, (0, count * hop - len(samples))).reshape(count, hop) ** 2).mean(axis=1))
    smooth, current = np.empty(count), 0.0
    for i, value in enumerate(level):
        current += (value - current) * (0.5 if value > current else 0.06)
        smooth[i] = current
    gain = np.minimum(1.0, (threshold / np.maximum(smooth, 1e-6)) ** (1 - 1 / ratio))
    return (samples * np.interp(np.arange(len(samples)) / hop, np.arange(count), gain)).astype(np.float32)


@lru_cache(maxsize=4)
def _hall(rate: int, seconds: float) -> np.ndarray:
    """The echo of an imagined stone hall: a few early reflections, then dense decaying noise, different in each ear."""
    rng = np.random.default_rng(7)
    length = int(rate * seconds)
    time = np.arange(length) / rate
    sides = []
    for side in range(2):
        noise = np.fft.irfft(np.fft.rfft(rng.normal(size=length)) / (1 + np.fft.rfftfreq(length, 1 / rate) / 2600), length)
        tail = noise / np.abs(noise).max() * np.exp(-6.9 * time / seconds) * np.minimum(1, time / 0.03)
        for delay, strength in ((0.017, 0.5), (0.029, 0.42), (0.043, 0.33), (0.061, 0.27)):
            tail[int((delay + 0.004 * side) * rate)] += strength
        sides.append(tail / np.sqrt((tail**2).sum()))
    return np.stack(sides, axis=1).astype(np.float32)


def echo(samples: np.ndarray, rate: int, seconds: float) -> np.ndarray:
    """Only the stereo echo of a mono recording, as long as the recording itself."""
    hall = _hall(rate, seconds)
    size = 1 << int(np.ceil(np.log2(len(samples) + len(hall))))
    spectrum = np.fft.rfft(samples, size)
    return np.stack([np.fft.irfft(spectrum * np.fft.rfft(hall[:, side], size), size)[:len(samples)] for side in range(2)], axis=1).astype(np.float32)
