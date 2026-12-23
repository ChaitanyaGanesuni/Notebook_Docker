"""Acted narration with VoxCPM2 (Apache-2.0): every character has a voice of their own and follows directions such as "whispering".

VoxCPM2 needs its own Python environment, so `studio/speak.py` runs as a separate program. It is slow without a graphics
card (about 5 s of work for 1 s of speech), so finished lines are kept in a cache and a whole video is spoken in one run.
"""

import hashlib
import json
import tempfile
from collections.abc import Callable
from pathlib import Path

import numpy as np

from providers.base import Direction, SpeechResult, TTSProvider, VoiceInfo
from src.assets import fingerprint
from src.config import PROJECT_ROOT, StudioVoiceSettings
from src.errors import MissingVoiceModelError
from src.ffmpeg_utils import read_audio, run_ffmpeg, write_wav
from src.models import Language, NarrationSegment
from src.speech import split_sentences
from src.speech_timing import tighten_pauses, trim_silence, word_times
from src.subprocess_tools import run_tool

SCRIPT = PROJECT_ROOT / "studio" / "speak.py"
VOICE_ID = "voxcpm2"
RATE = 48000
NARRATOR_STYLE = "A deep, warm, mature male storyteller, slow and suspenseful, cinematic film narration"


class StudioVoiceProvider(TTSProvider):
    name = "studio"
    follows_directions = True

    def __init__(self, settings: StudioVoiceSettings, cache: Path, references: Path):
        self.settings = settings
        self.cache = cache
        self.references = references

    # --- availability ---------------------------------------------------------------------------------

    @property
    def model(self) -> Path:
        return Path(self.settings.model_dir).expanduser()

    def installed(self) -> bool:
        return bool(self.settings.python) and Path(self.settings.python).expanduser().is_file() and (self.model / "config.json").is_file()

    def list_voices(self, language: Language | None = None) -> list[VoiceInfo]:
        if not self.installed():
            return []
        return [VoiceInfo(VOICE_ID, lang, "Acted voices, one for every character (VoxCPM2)", "Apache-2.0")
                for lang in Language if language in (None, lang)]

    def resolve_voice(self, language: Language, voice_id: str | None) -> str:
        if not self.installed():
            raise MissingVoiceModelError("The acted voices are not installed. Follow docs/studio_voices.md (free, about 5 GB), "
                                         "or choose the Piper voice.")
        return VOICE_ID

    # --- speaking -------------------------------------------------------------------------------------

    def reference(self, name: str) -> Path | None:
        """A short recording that fixes how a character sounds, so that the voice is the same in every line and video."""
        return next((p for suffix in (".flac", ".wav") if (p := self.references / f"{name}{suffix}").is_file()), None)

    def _line(self, text: str, tone: str, speaker) -> dict:
        reference = self.reference(speaker.character_id if speaker else "narrator")
        character = speaker.voice_style if speaker else NARRATOR_STYLE
        style = tone if reference else ", ".join(part for part in (character, tone) if part)
        line = {"text": text, "style": style, "reference": str(reference) if reference else None, "seed": self.settings.seed,
                "steps": self.settings.steps, "cfg": self.settings.cfg}
        sound = hashlib.sha256(reference.read_bytes()).hexdigest() if reference else ""
        line["output"] = str(self.cache / f"{fingerprint(self.model.name, sound, *(line[k] for k in ('text', 'style', 'seed', 'steps', 'cfg')))}.wav")
        return line

    def _lines(self, text: str, direction: Direction | None) -> list[dict]:
        tones = direction.delivery.split("\n") if direction and direction.delivery else [""]
        speaker = direction.speaker if direction else None
        texts = [part.strip() for part in text.split("\n") if part.strip()]
        return [self._line(part, tones[min(i, len(tones) - 1)].strip(), speaker) for i, part in enumerate(texts)]

    def prepare(self, scripts: list[tuple[str, Direction | None]], on_progress: Callable[[float], None]) -> None:
        self._speak([line for text, direction in scripts for line in self._lines(text, direction)], on_progress)

    def _speak(self, lines: list[dict], on_progress: Callable[[float], None]) -> None:
        waiting = {line["output"]: line for line in lines if not Path(line["output"]).exists()}
        if not waiting:
            return
        self.cache.mkdir(parents=True, exist_ok=True)
        done = 0

        def on_line(line: str) -> bool:
            nonlocal done
            if line.startswith("LINE "):
                done += 1
                on_progress(done / len(waiting))
            return line.startswith(("LINE ", "READY"))

        with tempfile.TemporaryDirectory(prefix="voice_") as folder:
            job = Path(folder) / "job.json"
            job.write_text(json.dumps({"model": str(self.model), "threads": self.settings.threads, "lines": list(waiting.values())}, ensure_ascii=False),
                           encoding="utf-8")
            run_tool("The voice studio", [str(Path(self.settings.python).expanduser()), "-u", str(SCRIPT), str(job)], self.settings.timeout_seconds, on_line)

    def synthesize(self, text: str, language: Language, voice_id: str, speed: float, sentence_gap: float,
                   direction: Direction | None = None) -> SpeechResult:
        lines = self._lines(text, direction)
        self._speak(lines, lambda share: None)
        pieces, segments, clock = [], [], 0.0
        for line in lines:
            samples = trim_silence(read_audio(Path(line["output"]), RATE)[:, 0], RATE)
            samples = self._at_speed(tighten_pauses(samples, RATE, self.settings.longest_pause_seconds), speed)
            if pieces:
                pieces.append(np.zeros(round(sentence_gap * RATE), np.float32))
                clock += len(pieces[-1]) / RATE
            words = word_times(samples, RATE, line["text"])
            for sentence in split_sentences(line["text"]):
                mine, words = words[:len(sentence.split())], words[len(sentence.split()):]
                segments.append(NarrationSegment(text=sentence, start=clock + mine[0][0], end=clock + mine[-1][1],
                                                 words=[(clock + a, clock + b) for a, b in mine]))
            pieces.append(samples)
            clock += len(samples) / RATE
        return SpeechResult(np.concatenate(pieces), RATE, segments)

    @staticmethod
    def _at_speed(samples: np.ndarray, speed: float) -> np.ndarray:
        if abs(speed - 1) < 0.01:
            return samples
        with tempfile.TemporaryDirectory(prefix="voice_") as folder:
            source, target = Path(folder) / "in.wav", Path(folder) / "out.wav"
            write_wav(source, samples, RATE)
            run_ffmpeg(["-i", source, "-af", f"atempo={speed:.5f}", target])
            return read_audio(target, RATE)[:, 0]
