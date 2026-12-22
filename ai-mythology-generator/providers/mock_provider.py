"""Offline stand-ins: procedurally drawn images and a non-speech guide voice.

Everything made here is flagged `is_placeholder`, and that flag is carried into the quality report.
"""

import numpy as np
from PIL import Image

from providers.base import ImageProvider, ImageRequest, ImageResult, SpeechResult, TTSProvider, VoiceInfo
from providers.placeholder_scenes import paint_character_reference, paint_scene
from src.models import Language, NarrationSegment
from src.speech import estimate_seconds, split_sentences


class MockImageProvider(ImageProvider):
    name = "mock"
    is_placeholder = True

    def check_available(self) -> None:
        return None

    def settings_key(self) -> dict:
        return {"art_version": 1}

    def generate(self, request: ImageRequest) -> ImageResult:
        if request.is_character_reference:
            pixels = paint_character_reference(request.width, request.height, request.characters[0], request.seed)
        else:
            pixels = paint_scene(request.width, request.height, request.environment, request.lighting,
                                 request.camera_angle, request.characters, request.seed)
        Image.fromarray(pixels).save(request.output_path)
        return ImageResult(request.output_path, {"method": "procedural drawing, not AI-generated"})


class PlaceholderTTSProvider(TTSProvider):
    """Hums at the pace of the text so timing can be judged. It is not speech and does not pretend to be."""

    name = "placeholder"
    is_placeholder = True
    sample_rate = 22050

    def list_voices(self, language: Language | None = None) -> list[VoiceInfo]:
        return [VoiceInfo("guide-tone", lang, "Guide tone (not speech)", "original")
                for lang in Language if language in (None, lang)]

    def resolve_voice(self, language: Language, voice_id: str | None) -> str:
        return "guide-tone"

    def synthesize(self, text: str, language: Language, voice_id: str, speed: float,
                   sentence_gap: float) -> SpeechResult:
        pieces, segments, clock = [], [], 0.0
        gap = np.zeros(int(sentence_gap * self.sample_rate), np.float32)
        for sentence in split_sentences(text):
            if pieces:
                pieces.append(gap)
                clock += len(gap) / self.sample_rate
            tone = self._hum(estimate_seconds(sentence, language, speed), seed=len(sentence))
            pieces.append(tone)
            end = clock + len(tone) / self.sample_rate
            segments.append(NarrationSegment(text=sentence, start=clock, end=end))
            clock = end
        return SpeechResult(np.concatenate(pieces), self.sample_rate, segments)

    def _hum(self, seconds: float, seed: int) -> np.ndarray:
        rng = np.random.default_rng(seed)
        t = np.arange(int(seconds * self.sample_rate)) / self.sample_rate
        syllables = max(1, round(seconds * 4.5))
        pitch = np.interp(t, np.linspace(0, seconds, syllables + 1), 150 + rng.uniform(-14, 22, syllables + 1))
        phase = 2 * np.pi * np.cumsum(pitch) / self.sample_rate
        envelope = 0.25 + 0.75 * np.abs(np.sin(np.pi * t * syllables / seconds)) ** 0.7
        edge = np.minimum(1, np.minimum(t, seconds - t) / 0.03)
        return (0.32 * envelope * edge * (np.sin(phase) + 0.4 * np.sin(2 * phase) + 0.2 * np.sin(3 * phase))).astype(np.float32)
