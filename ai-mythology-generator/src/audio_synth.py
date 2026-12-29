"""Original background music and sound effects, synthesised from scratch with NumPy.

Nothing here is sampled or downloaded, so the results carry no third-party licence.
"""

from collections.abc import Callable

import numpy as np

Synth = Callable[[float, int, np.random.Generator], np.ndarray]


def _time(seconds: float, rate: int) -> np.ndarray:
    return np.arange(int(seconds * rate)) / rate


def _band_noise(seconds: float, rate: int, rng: np.random.Generator, low: float, high: float,
                tilt: float = 0.0) -> np.ndarray:
    """Noise limited to low..high Hz with soft edges; tilt > 0 darkens it."""
    n = int(seconds * rate)
    freqs = np.fft.rfftfreq(n, 1 / rate)
    spectrum = np.fft.rfft(rng.standard_normal(n))
    gain = 1 / (1 + (low / np.maximum(freqs, 1e-3)) ** 4) / (1 + (freqs / high) ** 4)
    gain *= (np.maximum(freqs, low) / low) ** -tilt
    noise = np.fft.irfft(spectrum * gain, n)
    return noise / (np.abs(noise).max() + 1e-9)


def _slow_wave(seconds: float, rate: int, rng: np.random.Generator, period: float, low: float) -> np.ndarray:
    """A smooth random envelope between low and 1 that changes about every `period` seconds."""
    points = rng.uniform(low, 1, int(seconds / period) + 3)
    x = _time(seconds, rate) / period
    index = x.astype(int)
    blend = (1 - np.cos((x - index) * np.pi)) / 2
    return points[index] * (1 - blend) + points[index + 1] * blend


def _fade(signal: np.ndarray, rate: int, fade_in: float, fade_out: float) -> np.ndarray:
    out = signal.copy()
    a, b = min(len(out), int(fade_in * rate)), min(len(out), int(fade_out * rate))
    if a:
        out[:a] *= np.linspace(0, 1, a)
    if b:
        out[-b:] *= np.linspace(1, 0, b)
    return out


def _bell_strike(seconds: float, rate: int, pitch: float) -> np.ndarray:
    t = _time(seconds, rate)
    partials = [(0.5, 0.35, 1.0), (1.0, 1.0, 1.6), (1.19, 0.5, 2.2), (1.5, 0.35, 2.8), (2.0, 0.6, 3.0),
                (2.74, 0.3, 4.5), (3.76, 0.18, 6.0), (5.4, 0.1, 9.0)]
    tone = sum(a * np.exp(-d * t) * np.sin(2 * np.pi * pitch * r * t) for r, a, d in partials)
    return tone / np.abs(tone).max()


def bell(seconds, rate, rng):
    out = np.zeros(int(seconds * rate))
    for start in np.arange(0, max(seconds - 0.8, 0.1), 2.6):
        at = int(start * rate)
        strike = _bell_strike(min(3.5, seconds - start), rate, 620 * rng.choice([1.0, 1.0, 1.125]))
        out[at:at + len(strike)] += strike[:len(out) - at] * (0.9 if start == 0 else 0.5)
    return out


def conch(seconds, rate, rng):
    length = min(seconds, 3.6)
    t = _time(length, rate)
    pitch = 233 * (1 + 0.03 * np.minimum(t / 0.5, 1) + 0.004 * np.sin(2 * np.pi * 5 * t))
    phase = 2 * np.pi * np.cumsum(pitch) / rate
    tone = sum(np.sin(phase * k) / k**1.25 for k in range(1, 9))
    breath = _band_noise(length, rate, rng, 300, 2500) * 0.12
    return _pad(_fade(tone / np.abs(tone).max() + breath, rate, 0.35, 0.9), seconds, rate)


def _pad(signal: np.ndarray, seconds: float, rate: int) -> np.ndarray:
    n = int(seconds * rate)
    return np.pad(signal, (0, max(0, n - len(signal))))[:n]


def thunder(seconds, rate, rng):
    out = np.zeros(int(seconds * rate))
    for start in np.arange(rng.uniform(0, 0.15), max(seconds - 1.5, 0.2), 4.2):
        length = min(3.8, seconds - start)
        t = _time(length, rate)
        crack = _band_noise(length, rate, rng, 90, 2200, 0.7) * np.exp(-6 * t)
        rumble = _band_noise(length, rate, rng, 28, 160, 0.4) * np.exp(-1.0 * t) * _slow_wave(length, rate, rng, 0.25, 0.3)
        at = int(start * rate)
        strike = _fade(0.6 * crack + rumble, rate, 0.01, 0.3)
        out[at:at + len(strike)] += strike[:len(out) - at]
    return out


def rain(seconds, rate, rng):
    drops = _band_noise(seconds, rate, rng, 1200, 9000, 0.4)
    body = _band_noise(seconds, rate, rng, 250, 1800, 0.5)
    return (0.6 * drops + 0.5 * body) * _slow_wave(seconds, rate, rng, 1.5, 0.75)


def wind(seconds, rate, rng):
    low = _band_noise(seconds, rate, rng, 120, 500, 0.5) * _slow_wave(seconds, rate, rng, 1.4, 0.25)
    whistle = _band_noise(seconds, rate, rng, 500, 1100, 0.5) * _slow_wave(seconds, rate, rng, 0.9, 0.05)
    return low + 0.35 * whistle


def fire(seconds, rate, rng):
    out = _band_noise(seconds, rate, rng, 80, 600, 0.6) * 0.35 * _slow_wave(seconds, rate, rng, 0.4, 0.5)
    for _ in range(int(seconds * 14)):
        at = rng.integers(0, max(1, len(out) - rate // 50))
        pop = rng.standard_normal(rate // 90) * np.exp(-np.linspace(0, 7, rate // 90))
        out[at:at + len(pop)] += pop * rng.uniform(0.05, 0.45)
    return out


def river(seconds, rate, rng):
    flow = _band_noise(seconds, rate, rng, 350, 2600, 0.6) * _slow_wave(seconds, rate, rng, 0.35, 0.55)
    return flow + 0.4 * _band_noise(seconds, rate, rng, 100, 500, 0.4)


def ocean(seconds, rate, rng):
    t = _time(seconds, rate)
    swell = (0.5 + 0.5 * np.sin(2 * np.pi * t / 5.5 - 0.6)) ** 1.8 * 0.85 + 0.15
    return _band_noise(seconds, rate, rng, 90, 1400, 0.6) * swell


def birds(seconds, rate, rng):
    out = np.zeros(int(seconds * rate))
    for start in np.arange(0.2, max(seconds - 0.7, 0.3), 1.1):
        base = rng.uniform(2300, 3400)
        for note in range(rng.integers(2, 5)):
            t = _time(0.09, rate)
            chirp = np.sin(2 * np.pi * (base * t + rng.uniform(-3000, 5000) * t**2)) * np.hanning(len(t))
            at = int((start + note * 0.13 + rng.uniform(0, 0.25)) * rate)
            if at + len(chirp) < len(out):
                out[at:at + len(chirp)] += chirp * rng.uniform(0.3, 0.8)
    return out


def drum(seconds, rate, rng):
    """A slow damaru-like pattern: one deep stroke and two light ones."""
    out = np.zeros(int(seconds * rate))
    for start in np.arange(0, max(seconds - 0.4, 0.1), 1.2):
        for offset, pitch, level in ((0, 72, 1.0), (0.6, 110, 0.45), (0.9, 110, 0.55)):
            t = _time(0.55, rate)
            stroke = np.sin(2 * np.pi * (pitch * t + 14 * (1 - np.exp(-18 * t)))) * np.exp(-8 * t)
            at = int((start + offset) * rate)
            if at + len(stroke) < len(out):
                out[at:at + len(stroke)] += stroke * level
    return out


def _flute_note(frequency: float, seconds: float, rate: int, rng: np.random.Generator) -> np.ndarray:
    t = _time(seconds, rate)
    vibrato = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(t / 0.4, 1)
    phase = 2 * np.pi * np.cumsum(frequency * vibrato) / rate
    tone = np.sin(phase) + 0.28 * np.sin(2 * phase) + 0.1 * np.sin(3 * phase)
    return _fade(tone + 0.06 * _band_noise(seconds, rate, rng, 1000, 5000), rate, 0.09, 0.22)


# Raga Bhupali (Sa Re Ga Pa Dha): calm and devotional, five notes that always sit together.
_BHUPALI = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2]


def flute(seconds, rate, rng):
    out, at, step = np.zeros(int(seconds * rate)), 0.1, 3
    while at < seconds - 0.8:
        length = float(rng.choice([0.6, 0.9, 1.4]))
        step = int(np.clip(step + rng.choice([-2, -1, 1, 1, 2]), 0, 5))
        note = _flute_note(277.2 * 1.5 * _BHUPALI[step], min(length, seconds - at), rate, rng)
        start = int(at * rate)
        out[start:start + len(note)] += note[:len(out) - start]
        at += length * 0.92
    return out


def temple_ambience(seconds, rate, rng):
    murmur = _band_noise(seconds, rate, rng, 140, 700, 0.7) * _slow_wave(seconds, rate, rng, 0.8, 0.5)
    return 0.7 * murmur + 0.3 * bell(seconds, rate, rng)


SOUND_EFFECTS: dict[str, Synth] = {
    "bell": bell, "birds": birds, "conch": conch, "drum": drum, "fire": fire, "flute": flute, "ocean": ocean,
    "rain": rain, "river": river, "temple_ambience": temple_ambience, "thunder": thunder, "wind": wind,
}


def sound_effect(name: str, seconds: float, rate: int, seed: int) -> np.ndarray:
    signal = SOUND_EFFECTS[name](seconds, rate, np.random.default_rng(seed))
    return (signal / (np.abs(signal).max() + 1e-9)).astype(np.float32)


def _pluck(frequency: float, seconds: float, rate: int) -> np.ndarray:
    """A tanpura-like string: many slowly decaying harmonics with a buzzing onset."""
    t = _time(seconds, rate)
    tone = np.zeros_like(t)
    for k in range(1, 15):
        bloom = 1 - np.exp(-t * (2.0 + 0.6 * k))
        tone += bloom * np.exp(-t * (0.45 + 0.1 * k)) * np.sin(2 * np.pi * frequency * k * t + k) / k**0.85
    return tone


def background_music(seconds: float, rate: int, seed: int) -> np.ndarray:
    """A stereo bed: tanpura drone, soft pad and a sparse bansuri-like melody in raga Bhupali."""
    rng = np.random.default_rng(seed)
    n = int(seconds * rate)
    sa = 138.6  # C#3, a common tanpura tonic
    left, right = np.zeros(n), np.zeros(n)

    strings = [sa * 0.75, sa, sa, sa * 0.5]  # Pa Sa Sa Sa(low)
    for i, start in enumerate(np.arange(0, seconds, 0.95)):
        note = _pluck(strings[i % 4], min(5.0, seconds - start), rate)
        at = int(start * rate)
        pan = 0.35 + 0.3 * (i % 2)
        left[at:at + len(note)] += note[:n - at] * (1 - pan)
        right[at:at + len(note)] += note[:n - at] * pan

    t = _time(seconds, rate)[:n]
    pad = sum(np.sin(2 * np.pi * sa * r * (1 + d) * t) / (i + 1)
              for i, r in enumerate((1, 1.5, 2)) for d in (-0.0015, 0.0015))
    pad = pad * _slow_wave(seconds, rate, rng, 4.0, 0.45)[:n]

    melody, at, step = np.zeros(n), 1.5, 3
    while at < seconds - 2.0:
        for _ in range(int(rng.integers(3, 6))):
            length = float(rng.choice([0.7, 1.0, 1.6]))
            if at + length > seconds - 0.5:
                break
            step = int(np.clip(step + rng.choice([-2, -1, -1, 1, 1, 2]), 0, 5))
            note = _flute_note(sa * 2 * _BHUPALI[step], length, rate, rng)
            start = int(at * rate)
            melody[start:start + len(note)] += note[:n - start]
            at += length * 0.9
        at += float(rng.uniform(1.5, 3.0))
    delay = int(0.31 * rate)  # one soft echo gives the dry synth some space
    echo = np.concatenate([np.zeros(delay), melody[:-delay]]) if n > delay else np.zeros(n)

    def level(signal: np.ndarray, gain: float) -> np.ndarray:
        return gain * signal / (np.abs(signal).max() + 1e-9)

    drone = np.abs(np.stack([left, right])).max() + 1e-9
    centre = level(pad, 0.22) + level(melody, 0.42)
    mix = np.stack([0.5 * left / drone + centre + level(echo, 0.16),
                    0.5 * right / drone + centre + level(echo, 0.24)], axis=1)
    return (mix / np.abs(mix).max()).astype(np.float32)
