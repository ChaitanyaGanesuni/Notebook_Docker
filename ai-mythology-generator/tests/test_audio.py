import json

import numpy as np
import pytest

from providers.base import SpeechResult
from providers.mock_provider import PlaceholderTTSProvider
from providers.tts_provider import PiperTTSProvider, voice_catalogue
from src.audio_synth import SOUND_EFFECTS, background_music, sound_effect
from src.errors import InputError, MediaError, MissingVoiceModelError, NarrationTooLongError
from src.ffmpeg_utils import probe, read_audio, run_ffmpeg, write_wav
from src.models import AssetKind, JobStatus, Language, NarrationSegment
from src.timeline import ENDING_HOLD_SECONDS, build_timeline, planned_frames, shot_lengths

RATE = 22050


@pytest.fixture
def planned(app, shiva_config):
    """A job with an approved story and a scene plan."""
    job = app.orchestrator.create_job(shiva_config)
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    return app.orchestrator.run(job.job_id, until=JobStatus.SCENE_PLANNING)


def fake_voice(directory, voice_id, code):
    directory.mkdir(parents=True, exist_ok=True)
    (directory / f"{voice_id}.onnx").write_bytes(b"not a real model")
    (directory / f"{voice_id}.onnx.json").write_text(json.dumps({"language": {"code": code}}))


def tone(seconds, rate=48000, level=0.4):
    return (level * np.sin(2 * np.pi * 220 * np.arange(int(seconds * rate)) / rate)).astype(np.float32)


# --- timeline -----------------------------------------------------------------------------------------------


def _speech(plan, seconds):
    return {s.scene_id: (d, [NarrationSegment(text=s.narration, start=0, end=d)]) for s, d in zip(plan.scenes, seconds, strict=True)}


def test_timeline_moves_time_to_scenes_that_need_it(planned, settings):
    seconds = [2.0, 6.5, 3.0, 3.0, 5.5, 4.0]
    timeline = build_timeline(planned.plan, _speech(planned.plan, seconds), settings.video, settings.narration)
    assert timeline.total_frames == sum(e.frames for e in timeline.entries) == 900
    assert timeline.entries[0].start_frame == 0
    for entry, spoken in zip(timeline.entries, seconds, strict=True):
        end = entry.start_frame + entry.frames
        assert entry.narration_start + spoken <= end / 30 + 1e-6, "narration must finish inside its scene"
    last = timeline.entries[-1]
    assert 30 - (last.narration_start + last.narration_duration) >= ENDING_HOLD_SECONDS


def test_timeline_keeps_the_plan_when_everything_fits(planned, settings):
    timeline = build_timeline(planned.plan, _speech(planned.plan, [1.0] * 6), settings.video, settings.narration)
    assert [e.frames for e in timeline.entries] == planned_frames(planned.plan, 30)


def test_timeline_refuses_narration_longer_than_the_video(planned, settings):
    with pytest.raises(NarrationTooLongError):
        build_timeline(planned.plan, _speech(planned.plan, [6.0] * 6), settings.video, settings.narration)


def test_shots_fill_their_scene_and_cut_where_a_sentence_starts(planned, settings):
    timeline = build_timeline(planned.plan, _speech(planned.plan, [3.0] * 6), settings.video, settings.narration)
    assert len(timeline.cuts) == len(planned.plan.shots) > 12
    clock = 0
    for cut in timeline.cuts:
        assert cut.start_frame == clock and cut.frames >= 30 and not cut.fade_out
        clock += cut.frames
    assert clock == 900
    assert shot_lengths(150, 2, 30, (3.0,)) == [90, 60]
    assert sum(shot_lengths(151, 3, 30)) == 151
    assert shot_lengths(150, 2, 30, (9.0,)) == shot_lengths(150, 2, 30)


def test_scenes_can_blend_when_a_crossfade_is_set(planned, settings):
    settings.video.crossfade_seconds = 0.5
    timeline = build_timeline(planned.plan, _speech(planned.plan, [3.0] * 6), settings.video, settings.narration)
    last_of_scene = [scene.shots[-1].scene_id for scene in planned.plan.scenes[:-1]]
    assert [c.shot_id for c in timeline.cuts if c.fade_out] == last_of_scene
    assert timeline.footage(timeline.cuts[-1]) == timeline.cuts[-1].frames


# --- choosing a voice --------------------------------------------------------------------------------------


def test_missing_voice_is_reported_with_the_install_command(tmp_path):
    with pytest.raises(MissingVoiceModelError, match=r"No Hindi voice is installed.*voices --install hi_IN"):
        PiperTTSProvider(tmp_path).resolve_voice(Language.HINDI, None)


def test_never_falls_back_to_another_language(tmp_path):
    fake_voice(tmp_path, "en_US-john-medium", "en_US")
    provider = PiperTTSProvider(tmp_path)
    with pytest.raises(MissingVoiceModelError, match="No Hindi voice"):
        provider.resolve_voice(Language.HINDI, None)
    with pytest.raises(MissingVoiceModelError, match="speaks English, but this video is in Hindi"):
        provider.resolve_voice(Language.HINDI, "en_US-john-medium")
    with pytest.raises(MissingVoiceModelError, match="not installed"):
        provider.resolve_voice(Language.HINDI, "hi_IN-rohan-medium")
    assert provider.resolve_voice(Language.ENGLISH, None) == "en_US-john-medium"


def test_voices_without_a_config_file_are_ignored(tmp_path):
    fake_voice(tmp_path, "hi_IN-rohan-medium", "hi_IN")
    (tmp_path / "hi_IN-rohan-medium.onnx.json").unlink()
    assert PiperTTSProvider(tmp_path).list_voices() == []


def test_every_catalogue_voice_states_its_licence():
    for voice in voice_catalogue().values():
        assert voice["licence"] and voice["commercial"] in ("yes", "no", "check")


def test_production_stops_before_rendering_when_the_voice_is_missing(app, shiva_config):
    job = app.orchestrator.create_job(shiva_config.model_copy(update={"voice_provider": "piper"}))
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    job = app.orchestrator.run(job.job_id)
    assert (job.status, job.failed_stage) == (JobStatus.FAILED, JobStatus.CHARACTER_GENERATION)
    assert "No Hindi voice is installed" in job.error
    assert app.db.list_assets(job.job_id, AssetKind.IMAGE) == []


# --- narration ---------------------------------------------------------------------------------------------


class SlowReader(PlaceholderTTSProvider):
    """Speaks for a fixed time per scene at normal speed, so the pacing logic can be tested exactly."""

    is_placeholder = False

    def __init__(self, seconds):
        self.seconds, self.speeds = seconds, []

    def synthesize(self, text, language, voice_id, speed, sentence_gap):
        self.speeds.append(speed)
        samples = tone(self.seconds / speed, RATE)
        return SpeechResult(samples, RATE, [NarrationSegment(text=text, start=0, end=len(samples) / RATE)])


def total(assets):
    return sum(a.meta["duration"] for a in assets)


def test_narration_that_fits_keeps_its_natural_pace(app, planned, shiva_config):
    reader = app.voice.providers["placeholder"] = SlowReader(3.0)
    assets = app.voice.generate(planned.job_id, planned.plan, shiva_config)
    assert total(assets) == pytest.approx(18, abs=0.05) and set(reader.speeds) == {1.0}


def test_long_narration_is_sped_up_evenly(app, planned, shiva_config):
    app.voice.providers["placeholder"] = SlowReader(5.0)
    assets = app.voice.generate(planned.job_id, planned.plan, shiva_config)
    assert total(assets) <= 26.1
    speeds = {a.meta["speed"] for a in assets}
    assert len(speeds) == 1 and 1.1 < speeds.pop() <= 1.3


def test_narration_that_cannot_fit_is_refused(app, planned, shiva_config):
    app.voice.providers["placeholder"] = SlowReader(8.0)
    with pytest.raises(NarrationTooLongError, match="Shorten the script by about"):
        app.voice.generate(planned.job_id, planned.plan, shiva_config)


def test_narration_is_reused_until_the_text_changes(app, planned, shiva_config):
    reader = app.voice.providers["placeholder"] = SlowReader(3.0)
    app.voice.generate(planned.job_id, planned.plan, shiva_config)
    app.voice.generate(planned.job_id, planned.plan, shiva_config)
    assert len(reader.speeds) == 6
    planned.plan.scenes[2].narration = "नई पंक्ति।"
    app.voice.generate(planned.job_id, planned.plan, shiva_config)
    assert len(reader.speeds) == 12


def test_silent_voice_output_is_an_error(app, planned, shiva_config):
    class Mute(SlowReader):
        def synthesize(self, *args):
            result = super().synthesize(*args)
            result.samples[:] = 0
            return result

    app.voice.providers["placeholder"] = Mute(3.0)
    with pytest.raises(Exception, match="scene_01 is silent"):
        app.voice.generate(planned.job_id, planned.plan, shiva_config)


def test_characters_get_their_own_voice(app, planned, shiva_config):
    app.voice.providers["placeholder"] = SlowReader(3.0)
    planned.plan.scenes[1].speaker = "shiva"
    cast = app.characters.all()
    assets = app.voice.generate(planned.job_id, planned.plan, shiva_config, cast)
    narrator, shiva = (read_audio(app.store.absolute(a), RATE)[:, 0] for a in assets[:2])

    def pitch(samples):
        spectrum = np.abs(np.fft.rfft(samples * np.hanning(len(samples))))
        return np.argmax(spectrum) * RATE / len(samples)

    assert pitch(narrator) == pytest.approx(220, abs=2)
    assert pitch(shiva) == pytest.approx(220 * cast["shiva"].voice_pitch, abs=4) and cast["shiva"].voice_pitch < 0.95
    assert len(shiva) == len(narrator), "subtitle timing must not move"


def test_recordings_can_replace_the_voice(app, planned, shiva_config, tmp_path):
    recording = tmp_path / "phone recording.m4a"
    padded = np.concatenate([np.zeros(48000, np.float32), tone(2.5, level=0.1), np.zeros(24000, np.float32)])
    write_wav(tmp_path / "raw.wav", padded, 48000)
    run_ffmpeg(["-i", tmp_path / "raw.wav", recording])
    config = shiva_config.model_copy(update={"voice_provider": "imported"})
    with pytest.raises(InputError, match="Upload a recording for: scene_01, .*scene_06"):
        app.voice.preflight(config, planned.plan, planned.job_id)
    for scene in planned.plan.scenes:
        app.voice.import_recording(planned.job_id, scene.scene_id, recording)
    assets = app.voice.generate(planned.job_id, planned.plan, config)
    assert {a.provider for a in assets} == {"user"} and not any(a.is_placeholder for a in assets)
    assert assets[0].meta["duration"] == pytest.approx(2.6, abs=0.15)  # leading and trailing silence removed
    assert np.abs(read_audio(app.store.absolute(assets[0]), 48000)).max() > 0.8  # quiet recording brought up


def test_bad_recordings_are_explained(app, planned, tmp_path):
    text = tmp_path / "notes.mp3"
    text.write_text("not audio")
    with pytest.raises(InputError, match="not audio"):
        app.voice.import_recording(planned.job_id, "scene_01", text)
    silent = tmp_path / "silent.wav"
    write_wav(silent, np.zeros(48000, np.float32), 48000)
    with pytest.raises(InputError, match="silent"):
        app.voice.import_recording(planned.job_id, "scene_01", silent)


# --- music and effects ---------------------------------------------------------------------------------------


@pytest.mark.parametrize("name", SOUND_EFFECTS)
def test_every_sound_effect_is_audible_and_clean(name):
    clip = sound_effect(name, 3.0, 48000, 1)
    assert np.isfinite(clip).all() and np.abs(clip).max() > 0.01


def test_music_is_original_and_repeatable():
    first, second = background_music(6, 48000, 5), background_music(6, 48000, 5)
    assert np.array_equal(first, second) and not np.array_equal(first, background_music(6, 48000, 6))
    assert first.shape[1] == 2 and np.isfinite(first).all() and np.abs(first).max() > 0.01


def test_music_needs_a_declared_licence(app, tmp_path):
    write_wav(tmp_path / "t.wav", tone(1), 48000)
    data = (tmp_path / "t.wav").read_bytes()
    with pytest.raises(InputError, match="licence"):
        app.music.add_file(app.music.music_dir, "song.wav", data, "  ", "")
    with pytest.raises(InputError, match="formats"):
        app.music.add_file(app.music.music_dir, "song.exe", data, "CC0", "")
    with pytest.raises(InputError, match="not audio"):
        app.music.add_file(app.music.music_dir, "song.mp3", b"text", "CC0", "")
    path = app.music.add_file(app.music.music_dir, "../../my song!.wav", data, "CC0", "https://example.org")
    assert path == app.music.music_dir / "my_song.wav" and app.music.list_music() == [path]
    assert app.music.licence_of(path)["licence"] == "CC0"


def test_unlicensed_music_blocks_the_mix(app, planned, shiva_config):
    app.music.music_dir.mkdir(parents=True, exist_ok=True)
    write_wav(app.music.music_dir / "found.wav", tone(1), 48000)
    app.orchestrator.update_config(planned.job_id, music="found.wav")
    job = app.orchestrator.run(planned.job_id, until=JobStatus.AUDIO_MIXING)
    assert job.failed_stage == JobStatus.AUDIO_MIXING and "no licence information" in job.error


@pytest.mark.render
def test_finished_soundtrack(finished):
    app, job = finished
    mix = app.store.get(job.job_id, AssetKind.MIX)
    path = app.store.absolute(mix)
    assert probe(path).duration == pytest.approx(30, abs=0.01)
    assert mix.meta["loudness_lufs"] == pytest.approx(-14, abs=1)
    samples = read_audio(path, 48000, 2)
    assert np.abs(samples).max() <= 0.9
    assert all(t["licence"].startswith(("Original", "CC0")) for t in mix.meta["tracks"])


@pytest.mark.render
def test_hard_hits_do_not_distort_once_the_sound_is_encoded(app, tmp_path):
    """AAC adds peaks of its own: a soundtrack that is fine as WAV can still crackle in the finished video."""
    rate, rng = 48000, np.random.default_rng(1)
    time = np.arange(rate) / rate
    hit = np.clip(np.sin(2 * np.pi * 55 * time) * 2 + rng.normal(0, 0.9, rate), -1, 1) * np.exp(-time * 4)
    track = np.repeat(np.tile(hit, 8)[:, None] * 0.8, 2, axis=1).astype(np.float32)
    write_wav(tmp_path / "hits.wav", track, rate)
    wanted = app.settings.audio.true_peak_db
    app.music._normalise(tmp_path / "hits.wav", tmp_path / "plain.wav", 8.0, wanted)
    assert app.music._encoded_peak(tmp_path / "plain.wav") > wanted + 0.5, "this sound is too easy for the test"
    loudness = app.music._master(tmp_path / "hits.wav", tmp_path / "out.wav", 8.0)
    assert app.music._encoded_peak(tmp_path / "out.wav") <= wanted + 0.5
    assert loudness == pytest.approx(-14, abs=2.5) and not list(tmp_path.glob("*.m4a"))


@pytest.mark.render
def test_silence_is_not_accepted_as_a_soundtrack(app, tmp_path):
    write_wav(tmp_path / "silent.wav", np.zeros((48000, 2), np.float32), 48000)
    with pytest.raises(MediaError, match="silent"):
        app.music._master(tmp_path / "silent.wav", tmp_path / "out.wav", 1.0)


@pytest.mark.piper
@pytest.mark.parametrize("language, text", [("hi", "भगवान शिव ध्यान में थे। तभी आकाश चमक उठा।"), ("en", "Shiva sat in silence. The sky began to glow.")])
def test_piper_speaks_the_requested_language(language, text):
    from src.config import load_settings

    settings = load_settings()
    provider = PiperTTSProvider(settings.data_path(settings.paths.piper_models))
    try:
        voice = provider.resolve_voice(Language(language), None)
    except MissingVoiceModelError as exc:
        pytest.skip(str(exc))
    slow, fast = (provider.synthesize(text, Language(language), voice, speed, 0.2) for speed in (1.0, 1.3))
    assert [s.text for s in slow.segments] == text.replace("। ", "।|").replace(". ", ".|").split("|")
    assert 2 < slow.duration < 12 and fast.duration < slow.duration
    assert np.abs(slow.samples).max() > 0.1
