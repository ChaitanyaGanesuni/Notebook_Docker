"""Mixes narration, music and sound effects into one levelled soundtrack."""

import json
import logging
import re
from functools import cached_property
from pathlib import Path

import numpy as np

from src.assets import AssetStore, fingerprint
from src.audio_fx import compress, echo, shape_tone
from src.audio_synth import SOUND_EFFECTS, background_music, sound_effect
from src.config import PROJECT_ROOT, Settings
from src.errors import InputError, MediaError
from src.ffmpeg_utils import read_audio, run_ffmpeg, write_wav
from src.models import Asset, AssetKind, JobConfig, ScenePlan, Timeline, TimelineEntry

logger = logging.getLogger(__name__)

AUDIO_SUFFIXES = (".wav", ".mp3", ".ogg", ".flac", ".m4a")
ORIGINAL = "Original: synthesised by this app, no third-party material"
# Ambience runs through the whole scene; the others are accents near its start.
AMBIENCE = {"rain", "wind", "river", "ocean", "fire", "birds", "temple_ambience", "heartbeat"}
SOUND_LIBRARY = PROJECT_ROOT / "assets" / "sound_library"
SCORE = PROJECT_ROOT / "assets" / "score" / "cinematic.ogg"  # the music that comes with the app
# A voice that is easy to follow on a phone speaker: less rumble, a warm chest, clear consonants, softer hiss.
VOICE_TONE = ((20, -30), (60, -12), (90, 0), (170, 1.0), (320, -1.5), (700, 0), (2500, 3.5), (5500, 3.0), (9000, 1), (20000, -4))
HITS = {"boom": 0.45, "step": 0.6, "stone_break": 0.8, "explosion": 1.0}
NARRATOR_ECHO, TEMPLE_ECHO = (0.9, 0.06), (2.4, 0.20)  # (seconds, how much)


def recordings() -> dict[str, dict]:
    """The recorded sounds that come with the app: {name: {"kind", "lead", "licence", "title", "source"}}."""
    path = SOUND_LIBRARY / "library.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def sound_names() -> list[str]:
    return sorted({*SOUND_EFFECTS, *recordings()})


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

    @cached_property
    def recordings(self) -> dict[str, dict]:
        return recordings()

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
        key = fingerprint("mix-3", timeline.model_dump(), [(v.fingerprint, v.size) for v in voices], config.music, config.seed,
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

        mix = np.repeat(narration[:, None], 2, axis=1) + self._echo(narration, plan, timeline, voices)
        duck = self._ducking(narration, rate, db(audio.ducking_db))[:, None]
        climax = next((e.start_frame / timeline.fps for s, e in zip(plan.scenes, timeline.entries, strict=True) if s.role == "climax"), None)
        music = self._music(config, timeline.duration, length, credits, climax)
        background = np.zeros((length, 2), np.float32)
        if music is not None:
            music *= db(audio.music_db) / max(_rms(music), 1e-6)
            background += _fade(music, rate, audio.fade_in_seconds, audio.fade_out_seconds)
        background += self._effects(plan, timeline, config.seed, length, credits)
        mix += self._make_room(background, duck, rate)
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

    def _track(self, config: JobConfig) -> Path | None:
        if config.music in ("procedural", "none"):
            return None
        return SCORE if config.music == "cinematic" else self.music_dir / Path(config.music).name

    def _files_key(self, plan: ScenePlan, config: JobConfig) -> list:
        files = [track] if (track := self._track(config)) else []
        files += [p for s in plan.scenes for name in s.sound_effects if (p := self._recording(name.split("@")[0])[0])]
        return [(p.name, p.stat().st_size, p.stat().st_mtime_ns) for p in files if p.exists()]

    def _narration(self, timeline: Timeline, voices: list[Asset], length: int) -> np.ndarray:
        rate = self.settings.audio.sample_rate
        track = np.zeros(length, np.float32)
        clips = {v.scene_id: read_audio(self.store.absolute(v), rate)[:, 0] for v in voices}
        level = _rms(np.concatenate(list(clips.values())))
        for entry in timeline.entries:
            clip = compress(shape_tone(clips[entry.scene_id] * (db(-18) / level), rate, VOICE_TONE), rate)
            clip = _fade(clip * (db(-18) / max(_rms(clip), 1e-6)) ** 0.7, rate, 0.008, 0.02)  # most of the way to one loudness
            start = round(entry.narration_start * rate)
            clip = clip[:length - start]
            track[start:start + len(clip)] += clip
        # Tame isolated peaks so the voice can sit well above the music without clipping.
        return np.tanh(track * 1.1) / 1.1

    def _echo(self, narration: np.ndarray, plan: ScenePlan, timeline: Timeline, voices: list[Asset]) -> np.ndarray:
        """The hall around the voices: hardly any for the narrator, a lot for the gods."""
        rate, wet = self.settings.audio.sample_rate, np.zeros((len(narration), 2), np.float32)
        if any(v.is_placeholder for v in voices):
            return wet
        divine = {v.scene_id for v in voices if v.meta.get("echo")}
        for (seconds, amount), wanted in ((NARRATOR_ECHO, False), (TEMPLE_ECHO, True)):
            send = np.zeros_like(narration)
            for entry in timeline.entries:
                if (entry.scene_id in divine) == wanted:
                    start = round(entry.narration_start * rate)
                    stop = start + round(entry.narration_duration * rate)
                    send[start:stop] = narration[start:stop]
            if send.any():
                wet += amount * echo(send, rate, seconds)
        return wet

    @staticmethod
    def _make_room(background: np.ndarray, duck: np.ndarray, rate: int) -> np.ndarray:
        """Turn music and effects down under the voice, most of all where consonants live: blows keep their weight, words stay clear."""
        size = len(background) + rate // 10
        spectrum = np.fft.rfft(background, size, axis=0)
        hz = np.log10(np.maximum(np.fft.rfftfreq(size, 1 / rate), 1.0))
        spectrum *= db(np.interp(hz, np.log10([25, 45, 110]), [-24, -3, 0]))[:, None]  # phones cannot play the lowest notes, they only use up loudness
        speech = np.interp(hz, np.log10([350, 900, 5000, 9000]), [0, 1, 1, 0])[:, None]
        words = np.fft.irfft(spectrum * speech, size, axis=0)[:len(background)]
        rest = np.fft.irfft(spectrum, size, axis=0)[:len(background)] - words
        return ((rest + words * duck) * duck).astype(np.float32)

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
        ahead = 8  # steps of 10 ms: make room just before the voice starts
        return np.interp(np.arange(len(narration)) / hop + ahead, np.arange(frames), gain).astype(np.float32)

    def _music(self, config: JobConfig, seconds: float, length: int, credits: list[dict], climax: float | None = None) -> np.ndarray | None:
        rate = self.settings.audio.sample_rate
        if config.music == "none":
            return None
        if config.music == "procedural":
            credits.append({"use": "music", "title": "Tanpura and bansuri bed", "licence": ORIGINAL})
            track = background_music(seconds, rate, config.seed)
        else:
            path = self._track(config)
            if not path.exists():
                raise InputError(f"The music file '{config.music}' is not in {self.settings.paths.music}.")
            licence = self.licence_of(path)
            if licence is None:
                raise InputError(f"'{path.name}' has no licence information. Add it in Settings before using this track.")
            credits.append({"use": "music", **{k: v for k, v in licence.items() if k != "climax_at"}})
            track = read_audio(path, rate, 2)
            start = 0
            if climax is not None and "climax_at" in licence:  # let the music burst out exactly when the story does
                start = max(0, round((float(licence["climax_at"]) - climax) * rate))
            track = np.tile(track, ((start + length) // len(track) + 1, 1))[start:]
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

    def _recording(self, name: str) -> tuple[Path | None, dict]:
        """(file, details) of a sound: the user's own recording first, then the one that comes with the app."""
        custom = self._custom_effect(name)
        if custom:
            return custom, self.licence_of(custom)
        if name in self.recordings:
            return SOUND_LIBRARY / f"{name}.ogg", self.recordings[name]
        return None, {"title": name, "licence": ORIGINAL}

    @staticmethod
    def _span(entry: TimelineEntry, shots: list, fps: int, number: str) -> tuple[float, float]:
        """(start, end) in seconds of the whole scene, or from its shot `number` on."""
        end = (entry.start_frame + entry.frames) / fps
        first = min(int(number or 1), len(shots)) - 1
        return (entry.start_frame if not first else shots[first].start_frame) / fps, end

    @staticmethod
    def hits(plan: ScenePlan) -> dict[str, float]:
        """Shots that begin with a blow the picture should feel, and how hard it is."""
        found: dict[str, float] = {}
        for scene in plan.scenes:
            for wanted in scene.sound_effects:
                name, _, number = wanted.partition("@")
                shot = scene.shots[min(int(number or 1), len(scene.shots)) - 1].scene_id
                if name in HITS:
                    found[shot] = max(found.get(shot, 0), HITS[name])
        return found

    def _effects(self, plan: ScenePlan, timeline: Timeline, seed: int, length: int, credits: list[dict]) -> np.ndarray:
        """Place every sound. "boom" starts with its scene, "boom@2" with the second shot; a riser ends where the scene ends."""
        rate, bus = self.settings.audio.sample_rate, np.zeros((length, 2), np.float32)
        credited = set()
        for index, (scene, entry) in enumerate(zip(plan.scenes, timeline.entries, strict=True)):
            shots = [c for c in timeline.cuts if c.shot_id.startswith(scene.scene_id)]
            for slot, wanted in enumerate(scene.sound_effects):
                name, _, number = wanted.partition("@")
                begin, end = self._span(entry, shots, timeline.fps, number)
                path, info = self._recording(name)
                kind = info.get("kind") or ("ambience" if name in AMBIENCE else "accent")
                seconds = end - begin + (0.4 if kind == "ambience" or not path else 3.0)  # let sounds ring past the cut
                if path:
                    clip = read_audio(path, rate)[:, 0]
                    if kind == "riser":
                        clip = clip[-round((end - begin) * rate):]
                        begin = end - len(clip) / rate
                    elif kind == "ambience":
                        clip = np.tile(clip, int(seconds * rate) // len(clip) + 1)
                    begin -= float(info.get("lead", 0))
                    clip = clip[:int(seconds * rate)]
                elif name in SOUND_EFFECTS:
                    clip = sound_effect(name, seconds, rate, seed * 100 + index * 10 + slot)
                else:
                    logger.warning("Unknown sound effect '%s' skipped", name)
                    continue
                if name not in credited:
                    credited.add(name)
                    credits.append({"use": "sound effect", **{k: v for k, v in info.items() if k not in ("kind", "lead")}})
                gain = db(self.settings.audio.sfx_db - (6 if kind == "ambience" else 0) - (0 if path else 2 * slot))
                fades = {"ambience": (0.35, 0.5), "riser": (0.2, 0.01), "accent": (0.005, 0.5)}[kind]
                clip = _fade(clip / max(np.abs(clip).max(), 1e-6), rate, *fades) * gain
                start = max(0, round(begin * rate))
                clip = clip[:length - start]
                pan = 0.5 + (0.12 if slot % 2 else -0.12) * (kind == "ambience" or not path)
                bus[start:start + len(clip)] += np.stack([clip * (1 - pan) * 2, clip * pan * 2], axis=1)
        return bus

    def _master(self, source: Path, target: Path, seconds: float) -> float:
        """Bring the sound to the streaming loudness. Returns the measured result.

        AAC adds peaks of its own to hard hits, so the encoded sound is measured too and gets more room if it would distort.
        """
        ceiling = wanted = self.settings.audio.true_peak_db
        for _ in range(3):
            loudness = self._normalise(source, target, seconds, ceiling)
            too_high = self._encoded_peak(target) - (wanted + 0.5)
            if too_high <= 0:
                break
            ceiling = max(-9.0, ceiling - too_high - 0.2)
        return loudness

    def _normalise(self, source: Path, target: Path, seconds: float, ceiling: float) -> float:
        """Two-pass loudness normalisation with no peak above the ceiling."""
        audio = self.settings.audio
        goal = f"loudnorm=I={audio.loudness_lufs}:TP={ceiling:.2f}:LRA=11"
        first = self._loudnorm_stats(run_ffmpeg(["-i", source, "-af", f"{goal}:print_format=json", "-f", "null", "-"]))
        measured = ":".join(f"measured_{name}={first[key]}" for name, key in
                            (("I", "input_i"), ("TP", "input_tp"), ("LRA", "input_lra"), ("thresh", "input_thresh")))
        second = run_ffmpeg(["-i", source, "-af",
                             f"{goal}:{measured}:offset={first['target_offset']}:linear=true:print_format=json,"
                             f"aresample={audio.sample_rate},apad,atrim=0:{seconds:.6f}",
                             "-ar", audio.sample_rate, "-c:a", "pcm_s16le", target])
        return float(self._loudnorm_stats(second)["output_i"])

    def _encoded_peak(self, sound: Path) -> float:
        """The highest true peak (dB) once the sound is AAC, as it is in the video."""
        encoded = sound.with_suffix(".check.m4a")
        try:
            run_ffmpeg(["-i", sound, "-c:a", "aac", "-b:a", self.settings.video.audio_bitrate, encoded])
            report = run_ffmpeg(["-i", encoded, "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"])
        finally:
            encoded.unlink(missing_ok=True)
        return float(re.findall(r"Peak:\s+(-?[\d.]+|-inf) dBFS", report)[-1])

    @staticmethod
    def _loudnorm_stats(stderr: str) -> dict:
        match = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", stderr)
        if not match:
            raise MediaError("Loudness could not be measured.")
        stats = json.loads(match.group())
        if "inf" in stats["input_i"]:
            raise MediaError("The soundtrack is silent.")
        return stats
