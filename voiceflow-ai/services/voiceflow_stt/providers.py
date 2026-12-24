"""Speech-to-text providers."""

import threading
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Protocol

import httpx
import numpy as np

from voiceflow_ai.providers import AiError, error_for, with_retry

from .audio import BadAudio, has_speech, split, to_wav

LANGUAGE_NAMES = {
    "english": "en",
    "hindi": "hi",
    "telugu": "te",
    "urdu": "ur",
    "tamil": "ta",
    "kannada": "kn",
    "marathi": "mr",
    "bengali": "bn",
}


@dataclass(frozen=True)
class Segment:
    start_ms: int
    end_ms: int
    text: str


@dataclass
class Transcript:
    text: str = ""
    language: str | None = None
    segments: list[Segment] = field(default_factory=list)
    model: str = ""


class Transcriber(Protocol):
    name: str
    max_seconds: int

    def transcribe(self, samples: np.ndarray, language: str | None, vocabulary: str | None) -> Transcript: ...


def transcribe(t: Transcriber, samples: np.ndarray, language: str | None, vocabulary: str | None) -> Transcript:
    """Transcribes audio of any length and keeps the time of each segment."""
    out = Transcript(language=language)
    texts = []
    for offset, part in split(samples, t.max_seconds):
        # Speech models invent text for silence.
        if not has_speech(part):
            continue
        r = with_retry(lambda part=part: t.transcribe(part, out.language, vocabulary))
        if r.text.strip():
            texts.append(r.text.strip())
        out.segments += [Segment(s.start_ms + offset, s.end_ms + offset, s.text.strip()) for s in r.segments]
        out.language, out.model = out.language or r.language, r.model
    out.text = " ".join(texts)
    if not out.text:
        raise BadAudio("No speech was heard in this recording.")
    return out


class OpenAiTranscriber:
    """Any service with an OpenAI-compatible /audio/transcriptions endpoint."""

    max_seconds = 600  # 16 kHz WAV of this length stays under the usual 25 MB limit.

    def __init__(self, name: str, base_url: str, api_key: str | None, model: str, client: httpx.Client | None = None):
        self.name, self.model = name, model
        self._url = base_url.rstrip("/") + "/audio/transcriptions"
        self._headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        self._client = client or httpx.Client(timeout=httpx.Timeout(300, connect=10))

    def transcribe(self, samples: np.ndarray, language: str | None, vocabulary: str | None) -> Transcript:
        # Only Whisper models return segments and the language.
        verbose = "whisper" in self.model
        data = {"model": self.model, "response_format": "verbose_json" if verbose else "json"}
        if language:
            data["language"] = language
        if vocabulary:
            data["prompt"] = vocabulary
        try:
            r = self._client.post(self._url, data=data, files={"file": ("audio.wav", to_wav(samples), "audio/wav")}, headers=self._headers)
        except httpx.TimeoutException:
            raise AiError("provider_timeout", f"{self.name} did not answer in time.", True) from None
        except httpx.HTTPError:
            raise AiError("provider_unreachable", f"{self.name} could not be reached.", True) from None
        if r.is_error:
            raise error_for(self.name, r)
        try:
            d = r.json()
            found = (d.get("language") or "").lower()
            return Transcript(
                text=d["text"],
                language=language or LANGUAGE_NAMES.get(found, found) or None,
                segments=[Segment(int(s["start"] * 1000), int(s["end"] * 1000), s["text"]) for s in d.get("segments") or []],
                model=self.model,
            )
        except (ValueError, LookupError, TypeError, AttributeError):
            raise AiError("provider_error", f"{self.name} sent an answer that can’t be read.") from None


class FasterWhisper:
    """Transcribes on the server itself. Loads the model on first use and runs one recording at a time."""

    name = "faster-whisper"
    max_seconds = 1800

    def __init__(self, model: str, load: Callable | None = None):
        self.model = model
        self._load, self._loaded, self._lock = load, None, threading.Lock()

    def _get(self):
        if self._loaded is None:
            if self._load is None:
                try:
                    from faster_whisper import WhisperModel
                except ImportError:
                    raise AiError("stt_not_configured", "This server is missing faster-whisper. Install the local-stt extra.") from None
                self._load = lambda name: WhisperModel(name, device="auto", compute_type="int8")
            self._loaded = self._load(self.model)
        return self._loaded

    def transcribe(self, samples: np.ndarray, language: str | None, vocabulary: str | None) -> Transcript:
        with self._lock:
            found, info = self._get().transcribe(
                samples.astype(np.float32) / 32768,
                language=language,
                initial_prompt=vocabulary,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            segments = [Segment(int(s.start * 1000), int(s.end * 1000), s.text) for s in found]
        return Transcript(" ".join(s.text.strip() for s in segments), info.language, segments, self.model)
