"""Narration for every scene, spoken at one steady pace that fits the video."""

import hashlib
import logging
import tempfile
from collections.abc import Callable
from pathlib import Path

import numpy as np

from providers.base import SpeechResult, TTSProvider
from src.assets import AssetStore, fingerprint
from src.config import Settings
from src.errors import InputError, MediaError, NarrationTooLongError, ProviderUnavailableError
from src.ffmpeg_utils import probe, read_audio, run_ffmpeg, write_wav
from src.models import Asset, AssetKind, CharacterProfile, JobConfig, NarrationSegment, Scene, ScenePlan
from src.speech import split_sentences
from src.timeline import ENDING_HOLD_SECONDS

logger = logging.getLogger(__name__)

# Speaking pace and pause between sentences for each narration style.
NARRATION_STYLES = {"storyteller": (1.0, 1.0), "devotional": (0.92, 1.5), "energetic": (1.1, 0.7)}
MAX_IMPORT_STRETCH = 1.15
MAX_IMPORT_SECONDS = 60


def trim_silence(samples: np.ndarray, rate: int, threshold: float = 0.01, keep: float = 0.05) -> np.ndarray:
    loud = np.flatnonzero(np.abs(samples) > threshold)
    if not len(loud):
        return samples[:0]
    pad = int(keep * rate)
    return samples[max(0, loud[0] - pad):loud[-1] + pad]


def share_segments(text: str, seconds: float) -> list[NarrationSegment]:
    """Estimate sentence timing in a recording from sentence lengths."""
    sentences = split_sentences(text)
    weights = np.array([max(1, len(s.replace(" ", ""))) for s in sentences], float)
    edges = np.concatenate([[0], np.cumsum(weights) / weights.sum()]) * seconds
    return [NarrationSegment(text=s, start=a, end=b) for s, a, b in zip(sentences, edges, edges[1:], strict=False)]


def loudness(path: Path, fps: int, start: float, frames: int) -> list[float]:
    """How loud a recording is on every video frame from `start` seconds on, 0 to 1, so a mouth can follow it."""
    rate = 16000
    samples = np.abs(read_audio(path, rate)[:, 0])
    peak = max(1e-6, float(np.percentile(samples, 98))) if len(samples) else 1.0
    levels = []
    for index in range(frames):
        begin = round((start + index / fps) * rate)
        part = samples[max(0, begin):max(0, begin + round(rate / fps))]
        levels.append(round(min(1.0, float(part.mean()) * 2.2 / peak), 3) if len(part) else 0.0)
    return levels


class VoiceEngine:
    def __init__(self, settings: Settings, store: AssetStore, providers: dict[str, TTSProvider]):
        self.settings = settings
        self.store = store
        self.providers = providers

    def preflight(self, config: JobConfig, plan: ScenePlan | None = None, job_id: str | None = None) -> str | None:
        """Raise early when narration cannot work; returns the voice that will be used."""
        if config.voice_provider == "imported":
            if plan and job_id:
                missing = [s.scene_id for s in plan.scenes if not self.store.get(job_id, AssetKind.IMPORTED_VOICE, s.scene_id)]
                if missing:
                    raise InputError("Upload a recording for: " + ", ".join(missing))
            return None
        return self.providers[config.voice_provider].resolve_voice(config.language, config.voice_id)

    def import_recording(self, job_id: str, scene_id: str, source: Path) -> Asset:
        """Clean up a recorded narration (any audio format) and attach it to a scene."""
        rate = self.settings.audio.sample_rate
        try:
            seconds = probe(source).duration
        except MediaError as exc:
            raise InputError("That file is not audio this app can read.") from exc
        if seconds > MAX_IMPORT_SECONDS:
            raise InputError(f"That recording is {seconds:.0f} s long. One scene can hold {MAX_IMPORT_SECONDS} s at most.")
        samples = trim_silence(read_audio(source, rate)[:, 0], rate)
        if len(samples) < 0.3 * rate:
            raise InputError("That recording is silent.")
        samples = samples * (0.9 / np.abs(samples).max())
        path = self.store.directory("audio", job_id) / f"{scene_id}_imported.wav"
        write_wav(path, samples, rate)
        return self.store.register(job_id, AssetKind.IMPORTED_VOICE, path, fingerprint(hashlib.sha256(samples.tobytes()).hexdigest()),
                                   "user", scene_id, meta={"duration": len(samples) / rate})

    def generate(self, job_id: str, plan: ScenePlan, config: JobConfig, cast: dict[str, CharacterProfile] | None = None,
                 on_progress: Callable[[float], None] = lambda done: None) -> list[Asset]:
        voice_id = self.preflight(config, plan, job_id)
        provider = self.providers.get(config.voice_provider)
        narration = self.settings.narration
        pace, gap_factor = NARRATION_STYLES[config.narration_style]
        base_speed = config.speaking_speed * pace
        gap = narration.sentence_gap_seconds * gap_factor
        imported = {s.scene_id: self.store.get(job_id, AssetKind.IMPORTED_VOICE, s.scene_id) for s in plan.scenes}

        speakers = {s.scene_id: (cast or {}).get(s.speaker or "") for s in plan.scenes}

        key = fingerprint(config.voice_provider, voice_id, base_speed, gap, plan.total_duration, narration.model_dump(),
                          [s.narration for s in plan.scenes], [a.fingerprint if a else None for a in imported.values()],
                          [(c.voice_pitch, c.voice_echo) if c else None for c in speakers.values()])
        cached = [self.store.reusable(job_id, AssetKind.VOICE, s.scene_id, key) for s in plan.scenes]
        if all(cached):
            return cached

        budget = (plan.total_duration - ENDING_HOLD_SECONDS
                  - len(plan.scenes) * (narration.lead_seconds + narration.tail_seconds + 1 / self.settings.video.fps))

        def speak(speed: float) -> dict[str, SpeechResult]:
            spoken = {}
            for index, scene in enumerate(plan.scenes, 1):
                recording = imported[scene.scene_id]
                if recording:
                    spoken[scene.scene_id] = self._recording(scene, recording)
                else:
                    spoken[scene.scene_id] = provider.synthesize(scene.narration, config.language, voice_id, speed, gap)
                on_progress(index / len(plan.scenes))
            return spoken

        speed = base_speed
        speech = speak(speed)
        # Piper's pace is not proportional to the requested speed, so measure and correct.
        for _ in range(4):
            total = sum(s.duration for s in speech.values())
            if total <= budget or all(imported.values()):
                break
            speed = min(speed * (total / budget) ** 1.4, base_speed * narration.max_speedup)
            speech = speak(speed)
            if speed >= base_speed * narration.max_speedup:
                break
        speech = self._close_gap(speech, budget, bool(all(imported.values())))
        applied = speed / base_speed
        if applied > 1.01:
            logger.info("Narration sped up %.2fx to fit %s s", applied, plan.total_duration)

        assets = []
        directory = self.store.directory("audio", job_id)
        for scene in plan.scenes:
            result, speaker = speech[scene.scene_id], speakers[scene.scene_id]
            self._validate(scene, result)
            if speaker and not imported[scene.scene_id]:
                result = self._in_character(result, speaker)
            path = directory / f"{scene.scene_id}_voice.wav"
            write_wav(path, result.samples, result.sample_rate)
            recording = imported[scene.scene_id]
            assets.append(self.store.register(
                job_id, AssetKind.VOICE, path, key, "user" if recording else provider.name, scene.scene_id,
                is_placeholder=not recording and provider.is_placeholder,
                meta={"duration": result.duration, "segments": [s.model_dump() for s in result.segments],
                      "voice_id": None if recording else voice_id, "speed": round(speed, 3), "speaker": scene.speaker}))
        return assets

    def _recording(self, scene: Scene, asset: Asset) -> SpeechResult:
        rate = self.settings.audio.sample_rate
        samples = read_audio(self.store.absolute(asset), rate)[:, 0]
        return SpeechResult(samples, rate, share_segments(scene.narration, len(samples) / rate))

    @staticmethod
    def _in_character(result: SpeechResult, speaker: CharacterProfile) -> SpeechResult:
        """Give a character their own sound from the one installed voice: higher or deeper, with an optional temple echo."""
        rate, pitch = result.sample_rate, speaker.voice_pitch
        filters = []
        if pitch != 1:  # playing faster raises pitch and formants together; atempo then restores the timing
            filters.append(f"asetrate={round(rate * pitch)},aresample={rate},atempo={1 / pitch:.5f}")
        if speaker.voice_echo:
            filters.append("aecho=0.9:0.75:45|95|160:0.30|0.20|0.12")
        if not filters:
            return result
        with tempfile.TemporaryDirectory() as folder:
            source, target = Path(folder) / "in.wav", Path(folder) / "out.wav"
            write_wav(source, result.samples, rate)
            run_ffmpeg(["-i", source, "-af", ",".join(filters), target])
            samples = read_audio(target, rate)[:, 0]
        length = len(result.samples)  # subtitles rely on the timing staying the same
        samples = np.pad(samples[:length], (0, max(0, length - len(samples))))
        return SpeechResult(samples, rate, result.segments)

    def _close_gap(self, speech: dict[str, SpeechResult], budget: float, only_recordings: bool) -> dict[str, SpeechResult]:
        """Remove the last few percent with a pitch-preserving stretch, or explain that the text is too long."""
        total = sum(s.duration for s in speech.values())
        if total <= budget:
            return speech
        ratio = total / budget * 1.005
        limit = MAX_IMPORT_STRETCH if only_recordings else 1.06
        if ratio > limit:
            raise NarrationTooLongError(
                f"The narration is {total:.0f} s long at the fastest natural pace, but only {budget:.0f} s are free for "
                f"speech. Shorten the script by about {100 * (1 - budget / total):.0f}% or choose a longer video.")
        return {scene_id: self._stretch(result, ratio) for scene_id, result in speech.items()}

    def _stretch(self, result: SpeechResult, ratio: float) -> SpeechResult:
        with tempfile.TemporaryDirectory() as folder:
            source, target = Path(folder) / "in.wav", Path(folder) / "out.wav"
            write_wav(source, result.samples, result.sample_rate)
            run_ffmpeg(["-i", source, "-af", f"atempo={ratio:.5f}", target])
            samples = read_audio(target, result.sample_rate)[:, 0]
        scale = len(samples) / len(result.samples)
        segments = [s.model_copy(update={"start": s.start * scale, "end": s.end * scale}) for s in result.segments]
        return SpeechResult(samples, result.sample_rate, segments)

    @staticmethod
    def _validate(scene: Scene, result: SpeechResult) -> None:
        if result.duration < 0.3:
            raise ProviderUnavailableError(f"The narration for {scene.scene_id} is empty.")
        if np.abs(result.samples).max() < 0.02:
            raise ProviderUnavailableError(f"The narration for {scene.scene_id} is silent.")
