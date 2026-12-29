"""Finds out when each word of a recording is spoken, without a speech recogniser."""

import re

import numpy as np

PHRASE_END = re.compile(r"(\.\.\.|[…।॥.!?,;:—])[\"'”’]*$")
MIN_PAUSE = 0.16


def trim_silence(samples: np.ndarray, rate: int, threshold: float = 0.01, keep: float = 0.05) -> np.ndarray:
    loud = np.flatnonzero(np.abs(samples) > threshold)
    if not len(loud):
        return samples[:0]
    pad = int(keep * rate)
    return samples[max(0, loud[0] - pad):loud[-1] + pad]


def _voiced(samples: np.ndarray, rate: int) -> tuple[np.ndarray, float]:
    """(is there sound?, seconds per step) in steps of 10 ms."""
    hop = max(1, rate // 100)
    count = max(1, len(samples) // hop)
    level = np.sqrt((samples[:count * hop].reshape(count, hop) ** 2).mean(axis=1) if len(samples) >= hop else np.zeros(1))
    level = np.convolve(level, np.ones(3) / 3, "same")
    return level > max(1e-4, 0.06 * float(np.percentile(level, 95))), hop / rate


def _chunks(voiced: np.ndarray, step: float) -> list[tuple[float, float]]:
    """Stretches of speech between audible pauses."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], voiced.astype(int), [0]])))
    spans = [(a * step, b * step) for a, b in zip(edges[::2], edges[1::2], strict=True)]
    joined: list[tuple[float, float]] = []
    for start, end in spans:
        if joined and start - joined[-1][1] < MIN_PAUSE:
            joined[-1] = (joined[-1][0], end)
        else:
            joined.append((start, end))
    return [s for s in joined if s[1] - s[0] > 0.05] or [(0.0, len(voiced) * step)]


def tighten_pauses(samples: np.ndarray, rate: int, longest: float) -> np.ndarray:
    """Shorten every pause inside a line to `longest` seconds. Viewers of short videos leave when nothing happens."""
    chunks = _chunks(*_voiced(samples, rate))
    pieces, position = [], 0
    for (_, end), (start, _) in zip(chunks, chunks[1:], strict=False):
        if start - end > longest:
            cut, resume = round((end + longest / 2) * rate), round((start - longest / 2) * rate)
            piece, fade = samples[position:cut].copy(), min(rate // 100, cut - position)
            piece[-fade:] *= np.linspace(1, 0, fade, dtype=piece.dtype)
            pieces.append(piece)
            position = resume
    return np.concatenate([*pieces, samples[position:]])


def word_times(samples: np.ndarray, rate: int, text: str) -> list[tuple[float, float]]:
    """(start, end) of every word of `text`, which is what the recording says.

    Pauses are matched to the punctuation. Between two pauses, words get time in proportion to their letters.
    """
    words = text.split()
    phrases: list[list[int]] = [[]]
    for index, word in enumerate(words):
        phrases[-1].append(max(1, sum(c.isalnum() or "\u0900" <= c <= "\u097f" for c in word)))
        if PHRASE_END.search(word) and index < len(words) - 1:
            phrases.append([])
    chunks = _chunks(*_voiced(samples, rate))
    while len(chunks) > len(phrases):  # a breath inside a phrase: close the shortest pause
        at = min(range(len(chunks) - 1), key=lambda i: chunks[i + 1][0] - chunks[i][1])
        chunks[at:at + 2] = [(chunks[at][0], chunks[at + 1][1])]
    while len(phrases) > len(chunks):  # a comma without a pause: join the phrases that fit their chunk worst
        at = min(range(len(phrases) - 1), key=lambda i: sum(phrases[i]) + sum(phrases[i + 1]))
        phrases[at:at + 2] = [phrases[at] + phrases[at + 1]]
    times = []
    for letters, (start, end) in zip(phrases, chunks, strict=True):
        marks = start + np.concatenate([[0], np.cumsum(letters) / sum(letters)]) * (end - start)
        times += [(float(a), float(b)) for a, b in zip(marks, marks[1:], strict=False)]
    return times
