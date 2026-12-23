"""Offline narration with Piper. Uses only voices that are already installed."""

import hashlib
import json
import logging
from pathlib import Path

import numpy as np
import requests

from providers.base import SpeechResult, TTSProvider, VoiceInfo
from src.config import PROJECT_ROOT
from src.errors import InputError, MissingVoiceModelError, ProviderUnavailableError, TransientError
from src.models import Language, NarrationSegment
from src.speech import split_sentences
from src.speech_timing import word_times

logger = logging.getLogger(__name__)


def voice_catalogue() -> dict[str, dict]:
    data = json.loads((PROJECT_ROOT / "config" / "voices.json").read_text(encoding="utf-8"))
    return {v["voice_id"]: v for v in data["voices"]}


def install_voice(voice_id: str, directory: Path) -> Path:
    """Download one voice. Only ever called because the user asked for it."""
    data = json.loads((PROJECT_ROOT / "config" / "voices.json").read_text(encoding="utf-8"))
    entry = voice_catalogue().get(voice_id)
    if entry is None:
        raise InputError(f"Unknown voice '{voice_id}'. Known voices: {', '.join(voice_catalogue())}")
    directory.mkdir(parents=True, exist_ok=True)
    try:
        index = requests.get(f"{data['source']}/voices.json", timeout=30)
        index.raise_for_status()
        files = index.json()[voice_id]["files"]
        for suffix in (".onnx.json", ".onnx"):
            relative = f"{entry['path']}/{voice_id}{suffix}"
            digest = hashlib.md5(usedforsecurity=False)
            partial = directory / f"{voice_id}{suffix}.part"
            with requests.get(f"{data['source']}/{relative}", stream=True, timeout=60) as response:
                response.raise_for_status()
                with partial.open("wb") as handle:
                    for chunk in response.iter_content(1 << 20):
                        handle.write(chunk)
                        digest.update(chunk)
            if digest.hexdigest() != files[relative]["md5_digest"]:
                partial.unlink()
                raise TransientError(f"The download of {voice_id} was damaged. Try again.")
            partial.replace(directory / f"{voice_id}{suffix}")
    except (requests.RequestException, KeyError, ValueError) as exc:
        raise TransientError(f"Could not download {voice_id}: {exc}") from exc
    return directory / f"{voice_id}.onnx"


class PiperTTSProvider(TTSProvider):
    name = "piper"

    def __init__(self, model_dir: Path):
        self.model_dir = model_dir
        self._loaded: tuple[str, object] | None = None

    def list_voices(self, language: Language | None = None) -> list[VoiceInfo]:
        catalogue = voice_catalogue()
        voices = []
        for model in sorted(self.model_dir.glob("**/*.onnx")):
            try:
                config = json.loads(Path(f"{model}.json").read_text(encoding="utf-8"))
                code = config["language"]["code"].split("_")[0]
            except (OSError, ValueError, KeyError):
                logger.warning("Ignoring %s: its .onnx.json file is missing or unreadable.", model.name)
                continue
            if code not in set(Language) or language not in (None, code):
                continue
            known = catalogue.get(model.stem, {})
            voices.append(VoiceInfo(model.stem, Language(code), known.get("description", model.stem),
                                    known.get("licence", "Unknown; check the voice's model card")))
        order = list(catalogue)
        return sorted(voices, key=lambda v: order.index(v.voice_id) if v.voice_id in order else len(order))

    def resolve_voice(self, language: Language, voice_id: str | None) -> str:
        installed = {v.voice_id: v for v in self.list_voices()}
        if voice_id:
            voice = installed.get(voice_id)
            if voice is None:
                raise MissingVoiceModelError(self._missing(f"The voice '{voice_id}' is not installed.", language))
            if voice.language != language:
                raise MissingVoiceModelError(
                    f"'{voice_id}' speaks {voice.language.label}, but this video is in {language.label}. Choose another voice.")
            return voice_id
        match = next((v for v in installed.values() if v.language == language), None)
        if match is None:
            raise MissingVoiceModelError(self._missing(f"No {language.label} voice is installed.", language))
        return match.voice_id

    @staticmethod
    def _missing(problem: str, language: Language) -> str:
        suggestion = next(v["voice_id"] for v in voice_catalogue().values() if v["language"] == language)
        return (f"{problem} Install one in Settings, or run: python -m src.main voices --install {suggestion}. "
                "You can also import your own recordings or use the placeholder guide tone.")

    def _voice(self, voice_id: str):
        if self._loaded and self._loaded[0] == voice_id:
            return self._loaded[1]
        try:
            from piper_tts import PiperVoice
        except ImportError:
            try:
                from piper import PiperVoice  # releases before the package was renamed
            except ImportError as exc:
                raise ProviderUnavailableError("Piper is not installed. Run: pip install piper-tts") from exc
        path = next(p for p in self.model_dir.glob("**/*.onnx") if p.stem == voice_id)
        try:
            voice = PiperVoice.load(str(path))
        except Exception as exc:  # onnxruntime raises its own exception types
            raise ProviderUnavailableError(f"The voice file {path.name} could not be loaded: {exc}") from exc
        self._loaded = (voice_id, voice)
        return voice

    def synthesize(self, text: str, language: Language, voice_id: str, speed: float,
                   sentence_gap: float) -> SpeechResult:
        voice = self._voice(voice_id)
        config_module = __import__(type(voice).__module__.split(".")[0], fromlist=["SynthesisConfig"])
        settings = config_module.SynthesisConfig(length_scale=(voice.config.length_scale or 1.0) / speed)
        rate = voice.config.sample_rate
        pieces, segments, clock = [], [], 0.0
        for sentence in split_sentences(text):  # one call per sentence gives exact subtitle timing
            chunks = [chunk.audio_float_array for chunk in voice.synthesize(sentence, syn_config=settings)]
            if not chunks:
                raise ProviderUnavailableError(f"Piper produced no audio for: {sentence}")
            if pieces:
                pieces.append(np.zeros(int(sentence_gap * rate), np.float32))
                clock += len(pieces[-1]) / rate
            samples = np.concatenate(chunks).astype(np.float32)
            pieces.append(samples)
            words = [(clock + a, clock + b) for a, b in word_times(samples, rate, sentence)]
            segments.append(NarrationSegment(text=sentence, start=clock, end=clock + len(samples) / rate, words=words))
            clock = segments[-1].end
        return SpeechResult(np.concatenate(pieces), rate, segments)
