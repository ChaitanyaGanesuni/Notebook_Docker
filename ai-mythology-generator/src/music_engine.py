"""Mixes narration, music and sound effects into one levelled soundtrack."""

import json
import logging
import re
from pathlib import Path

import numpy as np

from src.assets import AssetStore, fingerprint
from src.audio_synth import SOUND_EFFECTS, background_music, sound_effect
from src.config import Settings
from src.errors import InputError, MediaError
from src.ffmpeg_utils import read_audio, run_ffmpeg, write_wav
from src.models import Asset, AssetKind, JobConfig, ScenePlan, Timeline

logger = logging.getLogger(__name__)

AUDIO_SUFFIXES = (".wav", ".mp3", ".ogg", ".flac", ".m4a")
ORIGINAL = "Original: synthesised by this app, no third-party material"
# Ambience runs through the whole scene; the others are accents near its start.
AMBIENCE = {"rain", "wind", "river", "ocean", "fire", "birds", "temple_ambience"}


def db(value: float) -> float:
    return 10 ** (value / 20)


def _rms(samples: np.ndarray) -> float:
    active = samples[np.abs(samples) > 1e-3]
    return float(np.sqrt(np.mean(active**2))) if len(active) else 1e-9


def _fade(samples: np.ndarray, rate: int, fade_in: float, fade_out: float) -> np.ndarray:
    out = samples.copy()
    shape = (-1,) + (1,) * (out.ndim - 1)
    for seconds, at_end in ((fade_in, False), (fade_out, True)):
        n = min(len(out), int(seconds * rate))
        if n:
            ramp = (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))).astype(np.float32).reshape(shape)
            if at_end:
                out[-n:] *= ramp[::-1]
            else:
                out[:n] *= ramp
    return out


class MusicEngine:
    def __init__(self, settings: Settings, store: AssetStore):
        self.settings = settings
        self.store = store
        self.music_dir = settings.data_path(settings.paths.music)
        self.effects_dir = settings.data_path(settings.paths.sound_effects)

    # --- library -------------------------------------------------------------------------------------

    @staticmethod
    def licence_of(path: Path) -> dict | None:
        """Licence details stored beside a file as <name>.json."""
        try:
            info = json.loads(path.with_suffix(".json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        return info if info.get("licence") else None

    def list_music(self) -> list[Path]:
        if not self.music_dir.exists():
            return []
        return sorted(p for p in self.music_dir.iterdir() if p.suffix.lower() in AUDIO_SUFFIXES)

    def add_file(self, folder: Path, name: str, data: bytes, licence: str, source: str) -> Path:
        """Store an uploaded track together with the licence the user declared."""
        if not licence.strip():
            raise InputError("Say which licence covers this audio, for example 'My own recording' or 'CC BY 4.0'.")
        suffix = Path(name).suffix.lower()
        if suffix not in AUDIO_SUFFIXES:
            raise InputError(f"Use one of these formats: {', '.join(AUDIO_SUFFIXES)}")
        stem = re.sub(r"[^\w-]+", "_", Path(name).stem).strip("_") or "track"
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{stem}{suffix}"
        path.write_bytes(data)
        try:
            read_audio(path, 8000)
        except MediaError as exc:
            path.unlink()
            raise InputError("That file is not audio this app can read.") from exc
        info = {"title": stem, "licence": licence.strip(), "source": source.strip()}
        path.with_suffix(".json").write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
        return path

    # --- mixing ----------------------------------------------------------------------------------------

    def build(self, job_id: str, plan: ScenePlan, timeline: Timeline, voices: list[Asset], config: JobConfig) -> tuple[Asset, bool]:
        """Return (mixed soundtrack, whether it was built now)."""
        audio = self.settings.audio
        key = fingerprint(timeline.model_dump(), [(v.fingerprint, v.size) for v in voices], config.music, config.seed,
                          audio.model_dump(), [s.sound_effects for s in plan.scenes], self._files_key(plan, config))
        reusable = self.store.reusable(job_id, AssetKind.MIX, "", key)
        if reusable:
            return reusable, False
        rate = audio.sample_rate
        length = round(timeline.duration * rate)
        credits: list[dict] = []

        narration = self._narration(timeline, voices, length)
        directory = self.store.directory("audio", job_id)
        narration_path = directory / "narration.wav"
        write_wav(narration_path, narration, rate)
        self.store.register(job_id, AssetKind.NARRATION, narration_path, key, voices[0].provider,
                            is_placeholder=any(v.is_placeholder for v in voices))

        mix = np.repeat(narration[:, None], 2, axis=1)
        duck = self._ducking(narration, rate, db(audio.ducking_db))[:, None]
        music = self._music(config, timeline.duration, length, credits)
        if music is not None:
            music *= db(audio.music_db) / max(_rms(music), 1e-6)
            mix += _fade(music, rate, audio.fade_in_seconds, audio.fade_out_seconds) * duck
        mix += self._effects(plan, timeline, config.seed, length, credits) * (0.35 + 0.65 * duck)
        mix = _fade(mix, rate, 0.02, 0.35)

        raw = directory / "mix_raw.wav"
        peak = np.abs(mix).max()
        write_wav(raw, mix / max(1.0, peak / 0.98), rate)  # keep headroom; loudness is set next
        path = directory / "mix.wav"
        loudness = self._master(raw, path, length / rate)
        raw.unlink()
        details = {"loudness_lufs": loudness, "tracks": credits}
        (directory / "audio_metadata.json").write_text(json.dumps(details, ensure_ascii=False, indent=2), encoding="utf-8")
        return self.store.register(job_id, AssetKind.MIX, path, key, "mixer", meta=details), True

    def _files_key(self, plan: ScenePlan, config: JobConfig) -> list:
        files = [self.music_dir / config.music] if config.music not in ("procedural", "none") else []
        files += [p for s in plan.scenes for name in s.sound_effects if (p := self._custom_effect(name))]
        return [(p.name, p.stat().st_size, p.stat().st_mtime_ns) for p in files if p.exists()]

    def _narration(self, timeline: Timeline, voices: list[Asset], length: int) -> np.ndarray:
        rate = self.settings.audio.sample_rate
        track = np.zeros(length, np.float32)
        clips = {v.scene_id: read_audio(self.store.absolute(v), rate)[:, 0] for v in voices}
        level = _rms(np.concatenate(list(clips.values())))
        for entry in timeline.entries:
            clip = _fade(clips[entry.scene_id], rate, 0.008, 0.02) * (db(-18) / level)
            start = round(entry.narration_start * rate)
            clip = clip[:length - start]
            track[start:start + len(clip)] += clip
        # Tame isolated peaks so the voice can sit well above the music without clipping.
        return np.tanh(track * 1.1) / 1.1

    @staticmethod
    def _ducking(narration: np.ndarray, rate: int, depth: float) -> np.ndarray:
        """Gain for everything under the voice: down quickly when it speaks, back up slowly."""
        hop = rate // 100
        frames = len(narration) // hop + 1
        padded = np.pad(np.abs(narration), (0, frames * hop - len(narration)))
        speaking = padded.reshape(frames, hop).max(axis=1) > 0.02
        gain, current = np.empty(frames), 1.0
        for i, voice in enumerate(speaking):
            target = depth if voice else 1.0
            current += (target - current) * (0.18 if target < current else 0.035)
            gain[i] = current
        return np.interp(np.arange(len(narration)) / hop, np.arange(frames), gain).astype(np.float32)

    def _music(self, config: JobConfig, seconds: float, length: int, credits: list[dict]) -> np.ndarray | None:
        rate = self.settings.audio.sample_rate
        if config.music == "none":
            return None
        if config.music == "procedural":
            credits.append({"use": "music", "title": "Tanpura and bansuri bed", "licence": ORIGINAL})
            track = background_music(seconds, rate, config.seed)
        else:
            path = self.music_dir / Path(config.music).name
            if not path.exists():
                raise InputError(f"The music file '{config.music}' is not in {self.settings.paths.music}.")
            licence = self.licence_of(path)
            if licence is None:
                raise InputError(f"'{path.name}' has no licence information. Add it in Settings before using this track.")
            credits.append({"use": "music", **licence})
            track = read_audio(path, rate, 2)
            track = np.tile(track, (length // len(track) + 1, 1))
        if len(track) < length:
            track = np.pad(track, ((0, length - len(track)), (0, 0)))
        return track[:length].copy()

    def _custom_effect(self, name: str) -> Path | None:
        """A user file named after an effect replaces the synthesised one, if its licence is recorded."""
        for suffix in AUDIO_SUFFIXES:
            path = self.effects_dir / f"{name}{suffix}"
            if path.exists() and self.licence_of(path):
                return path
        return None

    def _effects(self, plan: ScenePlan, timeline: Timeline, seed: int, length: int, credits: list[dict]) -> np.ndarray:
        rate, bus = self.settings.audio.sample_rate, np.zeros((length, 2), np.float32)
        credited = set()
        for index, (scene, entry) in enumerate(zip(plan.scenes, timeline.entries, strict=True)):
            seconds = entry.frames / timeline.fps + 0.4  # let effects ring past the cut
            for slot, name in enumerate(scene.sound_effects):
                custom = self._custom_effect(name)
                if custom:
                    clip = read_audio(custom, rate)[:int(seconds * rate), 0]
                    info = self.licence_of(custom)
                elif name in SOUND_EFFECTS:
                    clip = sound_effect(name, seconds, rate, seed * 100 + index * 10 + slot)
                    info = {"title": name, "licence": ORIGINAL}
                else:
                    logger.warning("Unknown sound effect '%s' skipped", name)
                    continue
                if name not in credited:
                    credited.add(name)
                    credits.append({"use": "sound effect", **info})
                gain = db(self.settings.audio.sfx_db - (6 if name in AMBIENCE else 0) - 2 * slot)
                clip = _fade(clip / max(np.abs(clip).max(), 1e-6), rate, 0.35 if name in AMBIENCE else 0.005, 0.5) * gain
                start = round(entry.start_frame / timeline.fps * rate)
                clip = clip[:length - start]
                pan = 0.5 + (0.12 if slot % 2 else -0.12)
                bus[start:start + len(clip)] += np.stack([clip * (1 - pan) * 2, clip * pan * 2], axis=1)
        return bus

    def _master(self, source: Path, target: Path, seconds: float) -> float:
        """Two-pass loudness normalisation to the streaming target. Returns the measured result."""
        audio = self.settings.audio
        goal = f"loudnorm=I={audio.loudness_lufs}:TP={audio.true_peak_db}:LRA=11"
        first = self._loudnorm_stats(run_ffmpeg(["-i", source, "-af", f"{goal}:print_format=json", "-f", "null", "-"]))
        measured = ":".join(f"measured_{name}={first[key]}" for name, key in
                            (("I", "input_i"), ("TP", "input_tp"), ("LRA", "input_lra"), ("thresh", "input_thresh")))
        second = run_ffmpeg(["-i", source, "-af",
                             f"{goal}:{measured}:offset={first['target_offset']}:linear=true:print_format=json,"
                             f"aresample={audio.sample_rate},apad,atrim=0:{seconds:.6f}",
                             "-ar", audio.sample_rate, "-c:a", "pcm_s16le", target])
        return float(self._loudnorm_stats(second)["output_i"])

    @staticmethod
    def _loudnorm_stats(stderr: str) -> dict:
        match = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", stderr)
        if not match:
            raise MediaError("Loudness could not be measured.")
        stats = json.loads(match.group())
        if "inf" in stats["input_i"]:
            raise MediaError("The soundtrack is silent.")
        return stats
