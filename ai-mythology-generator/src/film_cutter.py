"""Cuts ready-made clips (from Canva, Kling or a phone) into a finished short, with acted voices, music, real sounds and captions.

The cut is a YAML file, for example config/films/nandanar.yaml. Times inside a clip are seconds of the clip. Everything else is placed
relative to a shot ("0.4 s after `gate` begins"), so a shot can be made longer without moving anything by hand.
"""

import json
import os
import tempfile
from collections.abc import Callable
from concurrent.futures import Executor, ProcessPoolExecutor, ThreadPoolExecutor
from contextlib import nullcontext
from dataclasses import dataclass
from multiprocessing import get_context
from pathlib import Path
from typing import Literal, Self

import numpy as np
import yaml
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from providers.base import Direction, SpeechResult, TTSProvider
from src.assets import AssetStore, fingerprint
from src.audio_fx import compress, echo, shape_tone
from src.character_engine import CharacterEngine
from src.config import Settings
from src.errors import InputError
from src.ffmpeg_utils import filter_path, probe, read_audio, run_ffmpeg, write_wav
from src.flat_look import restyle_clip
from src.models import CharacterProfile, Cut, JobConfig, Language, NarrationSegment, Timeline, TimelineEntry
from src.music_engine import SCORE, VOICE_TONE, MusicEngine, db
from src.speech_timing import tighten_pauses, trim_silence, word_times
from src.subtitle_engine import SubtitleEngine

VOICE_LEVEL, BED_LEVEL = -18, -20  # dB, before the final loudness is set
PICTURE_VERSION = 1  # raise it when `picture` draws differently
QUOTE = "'\\''"  # an apostrophe in a file name, as FFmpeg's list format wants it
CARDS = Path(__file__).resolve().parent.parent / "assets" / "cards"
PLAIN_BOTTOM = 680  # Shorts and Reels cover about the lowest 670 of 1920 with the name, the title and buttons
SLOWEST, FASTEST = 0.5, 2.0  # beyond this, slow motion smears and fast motion looks like a mistake


class _Part(BaseModel):
    model_config = ConfigDict(extra="forbid")


class FilmShot(_Part):
    name: str = Field(pattern=r"^[a-z][a-z0-9_]*$")
    clip: str
    start: float = Field(0, ge=0)
    end: float = Field(gt=0)
    seconds: float | None = Field(None, gt=0)  # time on screen; None: normal speed
    fade_in: float = 0  # from black
    fade_out: float = 0  # to black
    look: Literal["flat_close", "flat_wide", "clear"] | None = None  # flat planes of colour instead of soft shading, or crisp lines
    light: float = Field(1.0, ge=0.5, le=2)  # above 1 lifts the middle tones of dark scenes
    drawings: int | None = Field(None, ge=4, le=30)  # new drawings a second (12: like animation by hand); None: as smooth as possible
    camera: list[tuple[float, float, float, float]] = Field(default_factory=list)  # (seconds of the shot's footage, left, top, width): shows a part

    @property
    def footage(self) -> float:
        return self.end - self.start

    @model_validator(mode="after")
    def _possible(self) -> Self:
        if self.footage <= 0:
            raise ValueError(f"Shot '{self.name}' ends before it starts.")
        if not SLOWEST <= self.footage / (self.seconds or self.footage) <= FASTEST:
            raise ValueError(f"Shot '{self.name}' would play at {self.footage / self.seconds:.2f}x speed. Keep it between {SLOWEST} and {FASTEST}.")
        if any(min(left, top) < 0 or width < 0.3 or max(left, top) + width > 1.0001 for _, left, top, width in self.camera):
            raise ValueError(f"The camera of shot '{self.name}' leaves the picture. Left, top and width are shares of the picture; the width is at least 0.3.")
        if any(a[0] >= b[0] for a, b in zip(self.camera, self.camera[1:], strict=False)):
            raise ValueError(f"The camera times of shot '{self.name}' must go up.")
        return self


class _Placed(_Part):
    shot: str
    at: float = 0  # seconds after the shot begins; may be negative


class FilmLine(_Placed):
    text: str = Field(min_length=1)
    voice: str = "narrator"  # or a character_id
    tone: str = ""
    speed: float = Field(1.0, ge=0.7, le=1.5)
    longest_pause: float = Field(0.3, ge=0.1)
    db: float = 0
    recording: str | None = None  # a finished recording; without the file, the line is acted
    pitch: float = Field(0, ge=-6, le=6)  # semitones; -2 makes a voice larger and older
    hall: tuple[float, float] | None = None  # (seconds, dB) of the echo; None: a large hall for gods, a small room for everybody else
    caption_bottom: int | None = Field(None, ge=0, le=1500)  # plain captions: another height for this line, so that it does not lie on a mouth


class FilmSound(_Placed):
    sound: str
    db: float = -10
    start: float = Field(0, ge=0)  # skip the beginning of the recording
    seconds: float | None = Field(None, gt=0)
    loop: bool = False  # needs `seconds`
    levels: list[tuple[str, float, float]] = Field(default_factory=list)  # (shot, seconds, dB): the volume over time

    @model_validator(mode="after")
    def _finite(self) -> Self:
        if self.loop and not self.seconds:
            raise ValueError(f"The looping sound '{self.sound}' needs `seconds`.")
        return self


class FilmMusic(_Placed):
    file: str
    start: float = Field(0, ge=0)
    seconds: float = Field(gt=0)
    db: float = -4
    fade_in: float = 0.5
    fade_out: float = 1.5


class FilmCaptions(_Part):
    style: Literal["moving", "plain"] = "moving"  # plain: small white lines, as in a film with dialogue
    size: int = Field(132, ge=40, le=200)
    words: int = Field(5, ge=1, le=8)  # at most this many at once
    bottom: int | None = Field(None, ge=0, le=1500)  # distance from the lower edge at a height of 1920; None: PLAIN_BOTTOM for plain captions


class FilmCard(_Placed):
    file: str  # a picture with a transparent background, 9:16; from your folder or from assets/cards
    seconds: float = Field(gt=0)
    fade: float = Field(0.4, gt=0)  # appears softly and then stays until `seconds` are over
    up: float = Field(0, ge=-0.8, le=0.8)  # moves it up by this part of the height, for example away from a face


class Film(_Part):
    title: str
    language: Language
    source_type: str
    source_note: str
    shots: list[FilmShot] = Field(min_length=1)
    lines: list[FilmLine] = Field(default_factory=list)
    sounds: list[FilmSound] = Field(default_factory=list)
    music: list[FilmMusic] = Field(default_factory=list)
    captions: FilmCaptions = Field(default_factory=FilmCaptions)
    cards: list[FilmCard] = Field(default_factory=list)
    youtube: str = ""

    @model_validator(mode="after")
    def _connected(self) -> Self:
        names = [s.name for s in self.shots]
        if len(set(names)) != len(names):
            raise ValueError("Two shots have the same name.")
        used = {p.shot for p in [*self.lines, *self.sounds, *self.music, *self.cards]} | {shot for s in self.sounds for shot, _, _ in s.levels}
        if unknown := used - set(names):
            raise ValueError(f"There is no shot called {', '.join(sorted(unknown))}.")
        return self


def load_film(path: Path) -> Film:
    if not path.is_file():
        raise InputError(f"There is no film file {path}.")
    try:
        return Film.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
    except (ValidationError, yaml.YAMLError) as exc:
        raise InputError(f"{path.name} has a mistake: {exc}") from exc


@dataclass
class CutReport:
    video: Path
    seconds: float
    loudness: float
    warnings: list[str]


class FilmCutter:
    def __init__(self, settings: Settings, store: AssetStore, voices: TTSProvider, music: MusicEngine, characters: CharacterEngine):
        self.settings, self.store, self.voices, self.music, self.characters = settings, store, voices, music, characters
        self.fps, self.rate = settings.video.fps, settings.audio.sample_rate

    # --- timing ---------------------------------------------------------------------------------------

    def cuts(self, film: Film) -> list[Cut]:
        """Whole frames per shot. Rounded on the running total, so that errors do not add up."""
        cuts, clock, begin = [], 0.0, 0
        for shot in film.shots:
            clock += shot.seconds or shot.footage
            end = max(begin + 1, round(clock * self.fps))
            cuts.append(Cut(shot_id=shot.name, start_frame=begin, frames=end - begin))
            begin = end
        return cuts

    def timeline(self, film: Film, speech: list[SpeechResult]) -> Timeline:
        cuts = self.cuts(film)
        begins = {c.shot_id: c.start_frame / self.fps for c in cuts}
        entries = []
        for number, (line, spoken) in enumerate(zip(film.lines, speech, strict=True), 1):
            begin = begins[line.shot] + line.at
            entries.append(TimelineEntry(scene_id=f"line_{number:02d}", start_frame=round(begin * self.fps), frames=round(spoken.duration * self.fps),
                                         narration_start=begin, narration_duration=spoken.duration, segments=spoken.segments))
        entries.sort(key=lambda e: e.narration_start)
        return Timeline(fps=self.fps, total_frames=cuts[-1].start_frame + cuts[-1].frames, crossfade_frames=0, entries=entries, cuts=cuts)

    @staticmethod
    def timing_problems(timeline: Timeline) -> list[str]:
        """Lines that start before the video, talk over each other or are cut off at the end."""
        problems = []
        for entry, following in zip(timeline.entries, [*timeline.entries[1:], None], strict=True):
            text, end = entry.segments[0].text if entry.segments else entry.scene_id, entry.narration_start + entry.narration_duration
            if entry.narration_start < 0:
                problems.append(f"'{text}' starts before the video.")
            if following and end > following.narration_start:
                problems.append(f"'{text}' is still being spoken when the next line starts ({end - following.narration_start:.1f} s too long).")
            if not following and end > timeline.duration:
                problems.append(f"'{text}' is cut off at the end ({end - timeline.duration:.1f} s too long).")
        return problems

    # --- voices ---------------------------------------------------------------------------------------

    @staticmethod
    def _is_recorded(line: FilmLine, folder: Path) -> bool:
        return bool(line.recording) and (folder / line.recording).is_file()

    def speak(self, film: Film, folder: Path, on_progress: Callable[[float], None]) -> list[SpeechResult]:
        acted = [line for line in film.lines if not self._is_recorded(line, folder)]
        directions = {id(line): Direction(line.tone, self._speaker(line.voice)) for line in acted}
        voice = ""
        if acted:
            voice = self.voices.resolve_voice(film.language, None)
            self.voices.prepare([(line.text, directions[id(line)]) for line in acted], on_progress)
        spoken = []
        for line in film.lines:
            if self._is_recorded(line, folder):
                spoken.append(self._recorded(line, folder))
            elif self.voices.follows_directions:
                spoken.append(self.voices.synthesize(line.text, film.language, voice, line.speed, 0.3, directions[id(line)]))
            else:
                spoken.append(self.voices.synthesize(line.text, film.language, voice, line.speed, 0.3))
        return spoken

    def _speaker(self, voice: str) -> CharacterProfile | None:
        if voice == "narrator":
            return None
        return self.characters.get(voice)

    def _recorded(self, line: FilmLine, folder: Path) -> SpeechResult:
        path = self._file(folder, line.recording)
        with tempfile.TemporaryDirectory(prefix="film_") as temporary:
            copy = Path(temporary) / "line.wav"
            tight = tighten_pauses(trim_silence(read_audio(path, self.rate)[:, 0], self.rate), self.rate, line.longest_pause)
            if not len(tight):
                raise InputError(f"The recording {path.name} is silent.")
            if line.speed != 1 or line.pitch:
                length = round(len(tight) / line.speed)
                write_wav(copy, tight, self.rate)
                changed, ratio = Path(temporary) / "changed.wav", 2 ** (line.pitch / 12)  # played slower and then sped up again: the chest grows with it; atempo swallows the end, hence the padding
                run_ffmpeg(["-i", copy, "-af", f"apad=pad_dur=0.3,asetrate={round(self.rate * ratio)},aresample={self.rate},atempo={line.speed / ratio:.5f}", changed])
                tight = read_audio(changed, self.rate)[:length, 0]
        words = word_times(tight, self.rate, line.text)
        return SpeechResult(tight, self.rate, [NarrationSegment(text=line.text, start=words[0][0], end=words[-1][1], words=words)])

    # --- pictures -------------------------------------------------------------------------------------

    @staticmethod
    def _file(folder: Path, name: str) -> Path:
        path = (folder / name).resolve()
        if not path.is_relative_to(folder.resolve()) or not path.is_file():
            raise InputError(f"'{name}' is missing. Put it into {folder}.")
        return path

    def check_clips(self, film: Film, folder: Path) -> None:
        for shot in film.shots:
            info = probe(self._file(folder, shot.clip))
            if info.width is None:
                raise InputError(f"'{shot.clip}' has no picture.")
            if shot.end > info.duration + 0.1:
                raise InputError(f"Shot '{shot.name}' needs {shot.clip} up to {shot.end:.1f} s, but the clip is only {info.duration:.1f} s long.")

    def picture(self, shot: FilmShot, frames: int, folder: Path, size: tuple[int, int], painters: Executor | None = None) -> Path:
        """One shot in its final size and length, kept for the next time. In-between pictures are calculated, so that slow motion and
        24 fps clips run smoothly. The look is painted by one of the `painters`, if there are any."""
        clip, (width, height) = self._file(folder, shot.clip), size
        about = clip.stat()
        key = fingerprint(PICTURE_VERSION, clip.name, about.st_size, about.st_mtime_ns, shot.model_dump(exclude={"name"}), frames, self.fps, size)
        target = self.settings.data_path(self.settings.paths.film_cache) / f"cut_{key}.mp4"
        if target.exists():
            return target
        fit = [f"scale={width}:{height}:force_original_aspect_ratio=increase:flags=lanczos", f"crop={width}:{height}"]
        target.parent.mkdir(parents=True, exist_ok=True)
        start, end, restyled = shot.start, shot.end, target.with_suffix(".look.mp4")
        if shot.look or shot.camera or shot.drawings or shot.light != 1:
            slowed = (shot.seconds or shot.footage) / shot.footage
            order = (clip, start, end, restyled, shot.look, shot.camera, shot.drawings * slowed if shot.drawings else None, shot.light, size)
            painters.submit(restyle_clip, *order).result() if painters else restyle_clip(*order)
            clip, start, end = restyled, 0.0, shot.footage
        smooth = [f"fps={self.fps}" if shot.drawings else f"minterpolate=fps={self.fps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1:scd=none"]
        larger = (probe(clip).height or height) < height
        steps = [f"trim={start:.4f}:{end:.4f}", f"setpts=(PTS-STARTPTS)*{frames / self.fps / shot.footage:.6f}",
                 *([*smooth, *fit, "unsharp=5:5:0.45:5:5:0"] if larger else [*fit, *smooth]),  # calculate in the smaller size: much faster
                 "tpad=stop_mode=clone:stop_duration=2", f"trim=end_frame={frames}", f"setpts=N/{self.fps}/TB"]  # exact times: a shot must not gain a frame
        if shot.fade_in:
            steps.append(f"fade=t=in:d={shot.fade_in}")
        if shot.fade_out:
            steps.append(f"fade=t=out:st={max(0.0, frames / self.fps - shot.fade_out):.3f}:d={shot.fade_out}")
        unfinished = target.with_suffix(".part.mp4")
        run_ffmpeg(["-i", clip, "-an", "-filter_threads", "1", "-vf", ",".join([*steps, "format=yuv420p"]),
                    "-r", str(self.fps), "-frames:v", str(frames), "-c:v", "libx264", "-preset", "fast", "-crf", "14", "-threads", "1", unfinished])
        unfinished.replace(target)
        restyled.unlink(missing_ok=True)
        return target

    # --- sound ----------------------------------------------------------------------------------------

    def soundtrack(self, film: Film, timeline: Timeline, speech: list[SpeechResult], folder: Path) -> np.ndarray:
        length = round(timeline.duration * self.rate)
        begins = {c.shot_id: c.start_frame / self.fps for c in timeline.cuts}
        voice, halls = self._voice_bus(film, begins, speech, length)
        bed = np.zeros((length, 2), np.float32)
        for sound in film.sounds:
            self._add(bed, self._sound(sound, begins), begins[sound.shot] + sound.at)
        for piece in film.music:
            self._add(bed, self._music(piece, folder), begins[piece.shot] + piece.at)
        duck = MusicEngine._ducking(voice, self.rate, db(-7.5))[:, None]
        mixed = MusicEngine._make_room(bed, duck, self.rate) + voice[:, None] + halls * np.maximum(duck, 0.5)
        ending = min(length, round(0.35 * self.rate))
        mixed[-ending:] *= np.linspace(1, 0, ending)[:, None]
        peak = float(np.abs(mixed).max())
        return (np.tanh(mixed / peak * 1.25) / 1.25 if peak > 1 else mixed).astype(np.float32)

    def _voice_bus(self, film: Film, begins: dict[str, float], speech: list[SpeechResult], length: int) -> tuple[np.ndarray, np.ndarray]:
        dry, halls = np.zeros(length, np.float32), np.zeros((length, 2), np.float32)
        for line, spoken in zip(film.lines, speech, strict=True):
            samples, active = spoken.samples, np.abs(spoken.samples) > 0.02
            level = np.sqrt(np.mean(samples[active] ** 2)) if active.any() else 1.0
            samples = compress(shape_tone(samples * (db(VOICE_LEVEL) / level), self.rate, VOICE_TONE), self.rate) * db(line.db)
            speaker = self._speaker(line.voice)
            seconds, amount = line.hall or ((3.2, -7) if speaker and speaker.voice_echo else (1.0, -15))  # gods speak in a large hall
            begin = begins[line.shot] + line.at
            self._add(dry, samples, begin)
            self._add(halls, echo(np.pad(samples, (0, round(seconds * self.rate))), self.rate, seconds) * db(amount), begin)
        return dry, halls

    def _add(self, bus: np.ndarray, samples: np.ndarray, begin: float) -> None:
        """Mix a sound in; whatever lies before the start or after the end of the video is left out."""
        first = round(begin * self.rate)
        samples, first = samples[max(0, -first):], max(0, first)
        samples = samples[:max(0, len(bus) - first)]
        bus[first:first + len(samples)] += samples

    def _sound(self, sound: FilmSound, begins: dict[str, float]) -> np.ndarray:
        path, _ = self.music._recording(sound.sound)
        if path is None:
            raise InputError(f"There is no recording of '{sound.sound}' in the sound library.")
        samples = read_audio(path, self.rate, 2)[round(sound.start * self.rate):]
        if sound.loop:
            samples = self._loop(samples, round(sound.seconds * self.rate))
        elif sound.seconds:
            samples = samples[:round(sound.seconds * self.rate)]
        samples = samples / max(1e-6, float(np.abs(samples).max())) * db(sound.db)
        ending = min(len(samples), round(0.25 * self.rate))
        samples[-ending:] *= np.linspace(1, 0, ending)[:, None]
        if sound.levels:
            points = sorted((begins[shot] + at - begins[sound.shot] - sound.at, db(level)) for shot, at, level in sound.levels)
            samples = samples * np.interp(np.arange(len(samples)) / self.rate, *zip(*points, strict=True))[:, None]
        return samples.astype(np.float32)

    def _loop(self, samples: np.ndarray, length: int) -> np.ndarray:
        """Repeat a sound with soft joins."""
        join = min(len(samples) // 4, round(1.5 * self.rate))
        ramp = np.sqrt(np.linspace(0, 1, join))[:, None]
        piece = samples.copy()
        piece[:join] *= ramp
        piece[-join:] *= ramp[::-1]
        out = np.zeros((length + len(piece), 2), np.float32)
        for begin in range(0, length, len(piece) - join):
            out[begin:begin + len(piece)] += piece
        out[:join] += samples[:join] * (1 - ramp)  # the very first beginning is not a join
        return out[:length]

    def _music_file(self, name: str, folder: Path) -> Path:
        """Your own music, or else a piece that comes with the app."""
        bundled = SCORE.parent / Path(name).name
        return bundled if bundled.is_file() and not (folder / name).is_file() else self._file(folder, name)

    def _card(self, name: str, folder: Path) -> Path:
        bundled = CARDS / Path(name).name
        return bundled if bundled.is_file() and not (folder / name).is_file() else self._file(folder, name)

    def _music(self, piece: FilmMusic, folder: Path) -> np.ndarray:
        samples = read_audio(self._music_file(piece.file, folder), self.rate, 2)
        samples = samples * (db(BED_LEVEL) / max(1e-6, float(np.sqrt(np.mean(samples**2)))))
        samples = samples[round(piece.start * self.rate):][:round(piece.seconds * self.rate)]
        if len(samples) < round(piece.seconds * self.rate):
            raise InputError(f"{piece.file} is too short for {piece.seconds:.1f} s from {piece.start:.1f} s on.")
        for seconds, at_end in ((piece.fade_in, False), (piece.fade_out, True)):
            count = min(len(samples), round(seconds * self.rate))
            if count:
                ramp = np.sin(np.linspace(0, np.pi / 2, count))[:, None]
                if at_end:
                    samples[-count:] *= ramp[::-1]
                else:
                    samples[:count] *= ramp
        return (samples * db(piece.db)).astype(np.float32)

    # --- everything together --------------------------------------------------------------------------

    def cut(self, film: Film, folder: Path, target: Path, profile: str = "final",
            on_progress: Callable[[float, str], None] = lambda share, step: None) -> CutReport:
        size, subtitles = self.settings.video.profiles[profile], self._subtitles(film)
        subtitles.check_text("".join(line.text for line in film.lines))
        self.check_clips(film, folder)
        for card in film.cards:
            self._card(card.file, folder)
        on_progress(0.0, "Voices")
        speech = self.speak(film, folder, lambda share: on_progress(share * 0.4, "Voices"))
        timeline = self.timeline(film, speech)
        missing = [line.recording for line in film.lines if line.recording and not self._is_recorded(line, folder)]
        warnings = [f"{name} is not in {folder}, so an acted voice speaks that line." for name in missing] + self.timing_problems(timeline)
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="film_", dir=target.parent) as temporary:
            work = Path(temporary)
            on_progress(0.4, "Sound")
            write_wav(work / "mix.wav", self.soundtrack(film, timeline, speech, folder), self.rate)
            loudness = self.music._master(work / "mix.wav", work / "sound.wav", timeline.duration)
            hands = os.cpu_count() or 1
            # every painter is a process of its own: threads of one Python program would wait for each other half of the time
            painting = ProcessPoolExecutor(hands, mp_context=get_context("spawn")) if any(shot.look for shot in film.shots) else nullcontext()
            with painting as painters, ThreadPoolExecutor(hands) as pool:
                jobs = [pool.submit(self.picture, shot, cut.frames, folder, (size.width, size.height), painters)
                        for shot, cut in zip(film.shots, timeline.cuts, strict=True)]
                pictures = []
                for number, job in enumerate(jobs, 1):
                    pictures.append(job.result())
                    on_progress(0.45 + 0.45 * number / len(jobs), "Pictures")
            on_progress(0.9, "Joining")
            self._captions(subtitles, film, timeline, work / "captions.ass", target.with_suffix(".srt"))
            (work / "list.txt").write_text("".join(f"file 'file:{str(p.resolve()).replace(chr(39), QUOTE)}'\n" for p in pictures), encoding="utf-8")
            style = f"ass={filter_path(work / 'captions.ass')}:fontsdir={filter_path(self.settings.font_path.parent)}"
            begins, cards, steps, picture = {c.shot_id: c.start_frame / self.fps for c in timeline.cuts}, [], [], "[0:v]"
            for number, card in enumerate(film.cards):
                begin = begins[card.shot] + card.at
                shown = card.seconds + (1 if begin + card.seconds > timeline.duration - 0.2 else 0)  # at the end it must not vanish one picture too early
                cards += ["-loop", "1", "-framerate", str(self.fps), "-t", f"{shown:.3f}", "-i", self._card(card.file, folder)]
                steps += [f"[{number + 2}:v]scale={size.width}:{size.height}:flags=lanczos,format=rgba,fade=t=in:d={card.fade}:alpha=1,"
                          f"setpts=PTS+{begin:.4f}/TB[card{number}]", f"{picture}[card{number}]overlay=y={-round(card.up * size.height)}:eof_action=pass[with{number}]"]
                picture = f"[with{number}]"
            run_ffmpeg(["-f", "concat", "-safe", "0", "-i", work / "list.txt", "-i", work / "sound.wav", *cards,
                        "-filter_complex", ";".join([*steps, f"{picture}{style},format=yuv420p[out]"]), "-map", "[out]", "-map", "1:a", "-r", str(self.fps), "-frames:v", str(timeline.total_frames), "-c:v", "libx264",
                        "-preset", "medium", "-crf", "18", "-c:a", "aac", "-b:a", self.settings.video.audio_bitrate, "-movflags", "+faststart", target])
        on_progress(1.0, "Finished")
        target.with_suffix(".json").write_text(json.dumps(self._record(film, folder, timeline, loudness, warnings), ensure_ascii=False, indent=2), encoding="utf-8")
        return CutReport(target, timeline.duration, loudness, warnings)

    def _subtitles(self, film: Film) -> SubtitleEngine:
        style = self.settings.subtitles.model_copy(update={"moving_font_size": film.captions.size, "moving_words": film.captions.words})
        if film.captions.style == "plain":
            style = style.model_copy(update={"font_size": film.captions.size, "outline": 3.5, "margin_bottom": PLAIN_BOTTOM})
        if film.captions.bottom is not None:
            style = style.model_copy(update={"margin_bottom": film.captions.bottom, "moving_margin_bottom": film.captions.bottom})
        return SubtitleEngine(self.settings.model_copy(update={"subtitles": style}), self.store)

    @staticmethod
    def _captions(subtitles: SubtitleEngine, film: Film, timeline: Timeline, ass: Path, srt: Path) -> None:
        config = JobConfig(topic=film.title, language=film.language, show_title=False, show_cta=False)
        cues, plain = subtitles.cues(timeline), film.captions.style == "plain"
        begins = {cut.shot_id: cut.start_frame / timeline.fps for cut in timeline.cuts}
        lines = sorted((begins[line.shot] + line.at, line.caption_bottom or 0) for line in film.lines)
        for cue in cues:
            cue.bottom = next((bottom for begin, bottom in reversed(lines) if begin <= cue.start + 0.05), 0)
        srt.write_text(subtitles.srt(cues), encoding="utf-8")
        ass.write_text(subtitles.ass(cues if plain else [], timeline, film, config, [] if plain else subtitles.moving_cues(timeline)), encoding="utf-8")

    def _record(self, film: Film, folder: Path, timeline: Timeline, loudness: float, warnings: list[str]) -> dict:
        music = []
        for name in sorted({m.file for m in film.music}):
            about = self._music_file(name, folder).with_suffix(".json")
            info = json.loads(about.read_text(encoding="utf-8")) if about.is_file() else {"licence": "Your own file: check that you may use it"}
            music.append({"use": "music", "name": name, **info})
        credits = [{"use": "sound effect", "name": name, **self.music._recording(name)[1]} for name in sorted({s.sound for s in film.sounds})]
        return {"title": film.title, "source_type": film.source_type, "source_note": film.source_note, "seconds": timeline.duration,
                "loudness_lufs": loudness, "clips": sorted({s.clip for s in film.shots}), "music": music,
                "sounds": credits, "warnings": warnings, "youtube": film.youtube}
