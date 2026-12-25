"""The realistic look, the acted voices, recorded sounds and moving captions."""

import json
import sys
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from PIL import Image

from providers.base import AnimationRequest, Direction
from providers.film_provider import FilmAnimationProvider, FilmStudio
from src import music_engine
from src.audio_fx import compress, echo, shape_tone
from src.config import PROJECT_ROOT
from src.container import build_app
from src.errors import MediaError, MissingVoiceModelError, NarrationTooLongError, ProviderUnavailableError
from src.ffmpeg_utils import probe, run_ffmpeg
from src.models import AssetKind, Cut, JobConfig, JobStatus, NarrationSegment, Timeline, TimelineEntry
from src.music_engine import SOUND_LIBRARY, MusicEngine, recordings
from src.speech_timing import tighten_pauses, word_times
from src.subtitle_engine import SubtitleEngine, visible_length
from src.timeline import build_timeline
from tests.conftest import make_settings

FAKE = Path(__file__).with_name("fake_studio.py")
RATE = 48000


@pytest.fixture
def studio(tmp_path, monkeypatch):
    """An app whose picture, motion and voice programs are stand-ins, and the jobs they were given."""
    comfyui, voices = tmp_path / "comfyui", tmp_path / "voxcpm2"
    settings = make_settings(tmp_path / "data", FILM_COMFYUI_DIR=str(comfyui), FILM_PYTHON=sys.executable,
                             STUDIO_VOICE_PYTHON=sys.executable, STUDIO_VOICE_MODEL=str(voices))
    settings.film.min_ram_mb = 1
    settings.film.picture.width, settings.film.picture.height = 288, 512
    settings.film.motion.width, settings.film.motion.height = 160, 288
    models = (settings.film.picture, settings.film.motion)
    for file in [comfyui / "comfy/sd.py", voices / "config.json", *(comfyui / "models" / folder / name for m in models for folder, name in (
            ("diffusion_models", m.model), ("text_encoders", m.text_encoder), ("vae", m.vae)))]:
        file.parent.mkdir(parents=True, exist_ok=True)
        file.touch()
    monkeypatch.setattr("providers.film_provider.SCRIPT", FAKE)
    monkeypatch.setattr("providers.studio_voice.SCRIPT", FAKE)
    log = tmp_path / "studio.jsonl"
    monkeypatch.setenv("FAKE_STUDIO_LOG", str(log))
    return build_app(settings), lambda: [json.loads(line) for line in log.read_text(encoding="utf-8").splitlines()] if log.exists() else []


def film_config(**changes):
    return JobConfig(**{"topic": "Lord Shiva and Markandeya", "duration_seconds": 52, "scene_count": 11, "image_provider": "film", "animation_mode": "film",
                        "voice_provider": "studio", "render_profile": "draft", **changes})


# --- realistic pictures and motion ------------------------------------------------------------------------------


def test_missing_parts_are_named(tmp_path, app):
    with pytest.raises(ProviderUnavailableError, match="FILM_COMFYUI_DIR"):
        app.film.check(motion=False)
    settings = app.settings.film.model_copy(update={"comfyui_dir": str(tmp_path)})
    with pytest.raises(ProviderUnavailableError, match="ComfyUI is not there"):
        FilmStudio(settings, tmp_path).check(motion=False)
    (tmp_path / "comfy").mkdir()
    (tmp_path / "comfy/sd.py").touch()
    with pytest.raises(ProviderUnavailableError, match="wan2.2_vae"):
        FilmStudio(settings, tmp_path).check(motion=True)
    with pytest.raises(MissingVoiceModelError, match="not installed"):
        app.studio_voice.resolve_voice("hi", None)


def test_a_story_that_is_too_long_for_the_video_is_pointed_out_before_anything_is_drawn(app):
    def warnings(**changes):
        return [n for n in app.orchestrator.stories.generate(film_config(**changes)).warnings if "will not fit" in n]
    assert warnings(duration_seconds=42) and not warnings() and not warnings(duration_seconds=45, scene_count=8)


@pytest.mark.render
def test_a_whole_realistic_video(studio):
    app, jobs = studio
    job = app.orchestrator.create_job(film_config())
    assert job.config.visual_style == "realistic"
    story = app.orchestrator.generate_story(job.job_id).story
    assert story.provider == "template:shiva_markandeya_film"
    app.orchestrator.approve_story(job.job_id)
    job = app.orchestrator.run(job.job_id)
    assert job.status == JobStatus.COMPLETED, job.error
    assert not [w for w in job.warnings if "placeholder" in w or "not used" in w]
    assert len(job.plan.shots) == 17 and all(not s.positive_prompt.count("low poly") for s in job.plan.shots)

    phases = [j["phase"] for j in jobs()]
    assert phases == ["picture-text", "picture-draw", "picture-decode", "speak", "motion-text", "motion-draw", "motion-decode"], "one run for all shots"
    motion = next(j for j in jobs() if j["phase"] == "motion-draw")
    assert len(motion["items"]) == 17 and all(i["frames"] % 4 == 1 for i in motion["items"])
    assert len({i["text"] for i in motion["items"]}) == 17, "every shot moves in its own way"
    spoken = next(j for j in jobs() if j["phase"] == "speak")["lines"]
    assert len(spoken) == 16 and len({line["reference"] for line in spoken}) == 4, "four different voices"
    assert spoken[0]["style"] == "whispering, full of suspense"

    video = app.store.get(job.job_id, AssetKind.VIDEO)
    assert probe(app.store.absolute(video)).duration == pytest.approx(52, abs=0.05) and not video.is_placeholder
    subtitles = app.store.absolute(app.store.get(job.job_id, AssetKind.SUBTITLES_ASS)).read_text(encoding="utf-8")
    assert subtitles.count("Dialogue: 0") == sum(len(b.narration.split()) for b in story.beats), "one event per spoken word"

    # A second video with the same shots costs nothing.
    again = app.orchestrator.create_job(film_config())
    app.orchestrator.generate_story(again.job_id)
    app.orchestrator.approve_story(again.job_id)
    assert app.orchestrator.run(again.job_id, until=JobStatus.ANIMATION).error is None
    assert len(jobs()) == 7


@pytest.mark.render
def test_broken_motion_falls_back_to_camera_moves_and_says_so(studio, monkeypatch):
    app, _ = studio
    job = app.orchestrator.create_job(film_config(voice_provider="placeholder"))
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    app.orchestrator.run(job.job_id, until=JobStatus.VOICE_GENERATION)
    monkeypatch.setenv("FAKE_STUDIO", "fail")
    job = app.orchestrator.run(job.job_id, until=JobStatus.ANIMATION)
    assert job.error is None and any("FFmpeg was used instead" in w and "out of paint" in w for w in job.warnings)
    with pytest.raises(MediaError, match="out of paint"):
        app.film.make(False, [{"text": "x", "seed": 1, "output": str(app.film.cache / "new.png")}], lambda share: None)


def test_a_backwards_shot_is_filmed_forwards_and_played_in_reverse(studio, tmp_path):
    app, jobs = studio
    run_ffmpeg(["-f", "lavfi", "-i", "color=gray:s=288x512", "-frames:v", 1, tmp_path / "start.png"])

    def film(name, words):
        """Make the shot and return an early and a late frame of it."""
        clip, frames = tmp_path / f"{name}.mp4", []
        FilmAnimationProvider(app.film, "").animate(AnimationRequest(tmp_path / "start.png", clip, 30, 30, 160, 288, "zoom_out",
                                                                     shot=SimpleNamespace(motion_style="", animation_instructions=words)))
        for number in (1, 28):
            picture = tmp_path / f"{name}{number}.png"
            run_ffmpeg(["-i", clip, "-vf", f"select=eq(n\\,{number})", "-frames:v", 1, picture])
            frames.append(np.asarray(Image.open(picture).convert("L"), float))
        return frames

    (start, end), (first, last) = film("forwards", "the giant flies away"), film("reversed", "backwards: the giant flies closer")
    assert np.abs(first - end).mean() < np.abs(first - start).mean() / 2 and np.abs(last - start).mean() < np.abs(last - end).mean() / 2
    away, closer = [job["items"][0]["text"] for job in jobs() if job["phase"] == "motion-draw"]
    assert away.startswith("The giant flies away. The camera pulls back.") and closer.startswith("The giant flies closer. The camera pushes in.")


def test_realistic_prompts_are_sentences_and_close_ups_leave_clothes_out(app, characters):
    story = app.orchestrator.stories.generate(film_config())
    plan = app.orchestrator.planner.plan(story, film_config(), characters)
    eyes, wide = plan.shots[0].positive_prompt, plan.shots[1].positive_prompt
    assert eyes.startswith("Extreme close-up of the two terrified eyes and the nose bridge of the boy") and "He wears" not in eyes and "The place" not in eyes
    assert "He wears a long full-sleeved saffron cotton kurta" in wide and "The place" in wide
    assert "faceted" not in eyes and "photorealistic" not in plan.shots[0].negative_prompt


def painted_config(**changes):
    return film_config(**{"topic": "Shiva and Kannappa the hunter", "visual_style": "painted", "duration_seconds": 48, "scene_count": 9, **changes})


def test_the_painted_look_has_its_own_story_words_and_movement(app, characters):
    config = painted_config()
    story = app.orchestrator.stories.generate(config)
    assert story.provider == "template:kannappa_painted" and not story.warnings
    plan = app.orchestrator.planner.plan(story, config, characters)
    assert len(plan.shots) == 22 and not plan.warnings
    look = app.style.visual_styles["painted"]
    for shot in plan.shots:
        assert shot.positive_prompt.startswith(look["opening"]) and "ARRI" not in shot.positive_prompt
        assert shot.motion_style == look["motion"] and "Photorealistic" not in shot.motion_style
    real = app.orchestrator.planner.plan(app.orchestrator.stories.generate(film_config()), film_config(), characters)
    assert real.shots[0].motion_style.startswith("Photorealistic")
    assert film_config(visual_style="golden_temple").visual_style == "realistic", "film pictures need a film look"


def test_a_silent_moment_makes_its_scene_longer(app, characters):
    story = app.orchestrator.stories.generate(painted_config())
    held = [i for i, beat in enumerate(story.beats) if beat.hold]
    assert len(held) == 5
    plan = app.orchestrator.planner.plan(story, painted_config(), characters)
    speech = {s.scene_id: (2.5, []) for s in plan.scenes}
    narration, video = app.settings.narration, app.settings.video
    timeline = build_timeline(plan, speech, video, narration)
    for entry, scene in zip(timeline.entries, plan.scenes, strict=True):
        quiet = (entry.start_frame + entry.frames) / timeline.fps - entry.narration_start - entry.narration_duration
        assert quiet >= scene.hold + narration.tail_seconds - 0.05
    with pytest.raises(NarrationTooLongError):
        build_timeline(plan, {k: (4.6, []) for k in speech}, video, narration)


def test_film_stories_are_only_for_the_film_look(app):
    drawn = app.orchestrator.stories.generate(film_config(image_provider="mock", animation_mode="ffmpeg", scene_count=8))
    assert drawn.provider == "template:shiva_markandeya"


# --- voices ---------------------------------------------------------------------------------------------------------


def bursts(*parts):
    """Sound and silence: positive seconds are a tone, negative seconds a pause."""
    return np.concatenate([np.sin(np.arange(int(abs(p) * RATE)) * 0.03) * (0.3 if p > 0 else 0) for p in parts]).astype(np.float32)


def test_words_are_found_between_pauses():
    times = word_times(bursts(0.5, -0.4, 1.0, -0.3, 0.6), RATE, "रुको... यह मेरा है। जाओ!")
    assert len(times) == 5
    assert times[0] == pytest.approx((0, 0.5), abs=0.03) and times[1][0] == pytest.approx(0.9, abs=0.03)
    assert times[3][1] == pytest.approx(1.9, abs=0.03) and times[4] == pytest.approx((2.2, 2.8), abs=0.03)
    assert all(a[1] <= b[0] + 1e-6 for a, b in zip(times, times[1:], strict=False))


@pytest.mark.parametrize(("sound", "text"), [
    (bursts(1.0), "एक, दो, तीन।"), (bursts(0.3, -0.3, 0.3, -0.3, 0.3), "एक दो"), (np.zeros(RATE, np.float32), "कुछ नहीं"), (bursts(0.4), "ॐ")])
def test_every_word_gets_a_time_even_when_pauses_do_not_match(sound, text):
    times = word_times(sound, RATE, text)
    assert len(times) == len(text.split()) and all(b >= a for a, b in times)


def test_long_pauses_are_shortened_and_short_ones_kept():
    tight = tighten_pauses(bursts(0.5, -1.2, 0.5, -0.3, 0.5), RATE, 0.4)
    assert len(tight) / RATE == pytest.approx(0.5 + 0.4 + 0.5 + 0.3 + 0.5, abs=0.04)
    assert np.array_equal(tighten_pauses(bursts(0.5), RATE, 0.4), bursts(0.5))


def test_each_line_is_acted_as_written(studio, characters):
    app, jobs = studio
    provider = app.studio_voice
    result = provider.synthesize("यम!\nलौट जाओ।", "hi", "voxcpm2", 1.0, 0.25, Direction("furious\ncalm", characters["shiva"]))
    lines = jobs()[0]["lines"]
    assert [line["style"] for line in lines] == ["furious", "calm"] and all(line["reference"].endswith("shiva.flac") for line in lines)
    assert [s.text for s in result.segments] == ["यम!", "लौट जाओ।"] and len(result.segments[1].words) == 2
    assert result.segments[1].start > result.segments[0].end
    provider.synthesize("राम", "hi", "voxcpm2", 1.0, 0.25, Direction("", characters["rama"]))
    assert jobs()[1]["lines"][0]["reference"] is None, "a character without a recorded voice is described in words"


def test_voice_polish_keeps_length_and_evens_out_loudness():
    quiet_then_loud = np.concatenate([bursts(0.5) * 0.3, bursts(0.5) * 2])
    even = compress(quiet_then_loud, RATE)
    before, after = (np.abs(x[-RATE // 4:]).max() / np.abs(x[:RATE // 4]).max() for x in (quiet_then_loud, even))
    assert len(even) == len(quiet_then_loud) and after < before * 0.6
    assert len(shape_tone(quiet_then_loud, RATE, ((20, 0), (20000, 0)))) == len(quiet_then_loud)
    assert np.allclose(shape_tone(quiet_then_loud, RATE, ((20, 0), (20000, 0))), quiet_then_loud, atol=1e-3)
    hall = echo(np.concatenate([bursts(0.2), np.zeros(RATE, np.float32)]), RATE, 1.0)
    assert hall.shape == (RATE + int(0.2 * RATE), 2) and np.abs(hall[int(0.4 * RATE):int(0.6 * RATE)]).max() > 1e-3


# --- sounds ------------------------------------------------------------------------------------------------------------


def test_recorded_sounds_are_free_to_use_and_complete():
    library = recordings()
    assert {"boom", "heartbeat", "riser", "explosion"} <= set(library)
    for name, info in library.items():
        assert (SOUND_LIBRARY / f"{name}.ogg").stat().st_size < 300_000
        assert info["licence"].startswith("CC0") and info["kind"] in ("accent", "ambience", "riser")
        assert "freesound.org/s/" in info["source"] or info["source"].startswith("Calculated for this project"), f"where does {name} come from?"
    assert {p.stem for p in SOUND_LIBRARY.glob("*.ogg")} == set(library)


def test_sounds_land_on_their_shot(app, characters):
    story = app.orchestrator.stories.generate(film_config())
    plan = app.orchestrator.planner.plan(story, film_config(), characters)
    scene = plan.scenes[5].model_copy(update={"scene_id": "scene_01", "sound_effects": ["boom@2", "riser"]})
    plan = plan.model_construct(scenes=[scene])
    entry = TimelineEntry(scene_id="scene_01", start_frame=30, frames=150, narration_start=1, narration_duration=4)
    cuts = [Cut(shot_id="scene_01", start_frame=30, frames=60), Cut(shot_id="scene_01_b", start_frame=90, frames=90)]
    timeline = Timeline(fps=30, total_frames=300, crossfade_frames=0, entries=[entry], cuts=cuts)
    only = {name: np.abs(app.music._effects(plan.model_construct(scenes=[scene.model_copy(update={"sound_effects": [name]})]), timeline, 1, 10 * RATE, [])[:, 0])
            for name in ("boom@2", "riser")}
    assert np.flatnonzero(only["boom@2"] > 0.02)[0] / RATE == pytest.approx(3.0, abs=0.05)  # frame 90
    assert only["riser"][int(6.05 * RATE):].max() < 1e-4, "a riser is over when the scene is"
    assert only["riser"][int(5.7 * RATE):6 * RATE].max() > 3 * only["riser"][int(3.7 * RATE):int(4.0 * RATE)].max()
    assert MusicEngine.hits(plan) == {"scene_01_b": music_engine.HITS["boom"]}


def test_music_peaks_when_the_story_does(app, tmp_path):
    from src.ffmpeg_utils import write_wav

    track = np.zeros((60 * RATE, 2), np.float32)
    track[30 * RATE:31 * RATE] = 0.5
    app.music.music_dir.mkdir(parents=True, exist_ok=True)
    write_wav(app.music.music_dir / "epic.wav", track, RATE)
    (app.music.music_dir / "epic.json").write_text(json.dumps({"title": "Epic", "licence": "CC0", "climax_at": 30}), encoding="utf-8")
    credits = []
    music = app.music._music(film_config(music="epic.wav"), 40, 40 * RATE, credits, climax=24.0)
    assert np.flatnonzero(music[:, 0] > 0.1)[0] / RATE == pytest.approx(24.0, abs=0.01)
    assert credits == [{"use": "music", "title": "Epic", "licence": "CC0"}]


def test_the_background_steps_aside_most_where_words_are():
    time = np.arange(RATE) / RATE
    tones = {hz: np.repeat((0.3 * np.sin(2 * np.pi * hz * time))[:, None], 2, axis=1).astype(np.float32) for hz in (30, 150, 2500)}
    duck = np.full((RATE, 1), 0.4, np.float32)
    kept = {hz: float(np.abs(MusicEngine._make_room(tone, duck, RATE)[RATE // 4:-RATE // 4]).max()) / 0.3 for hz, tone in tones.items()}
    assert kept[150] == pytest.approx(0.4, abs=0.03) and kept[2500] == pytest.approx(0.16, abs=0.03) and kept[30] < 0.25
    untouched = MusicEngine._make_room(tones[2500], np.ones((RATE, 1), np.float32), RATE)
    assert np.allclose(untouched, tones[2500], atol=0.01), "nothing changes while nobody speaks"


def test_the_built_in_score_is_the_default_and_free_to_use(app):
    config, credits = film_config(), []
    assert config.music == "cinematic"
    music = app.music._music(config, 50, 50 * RATE, credits, climax=33.0)
    loudness = [float(np.sqrt((music[int(a * RATE):int(b * RATE)] ** 2).mean())) for a, b in ((5, 30), (33, 38), (45, 50))]
    assert loudness[1] > 2.5 * loudness[0] and loudness[1] > loudness[2], "tension, climax, calm"
    assert credits[0]["licence"].startswith("Original") and "climax_at" not in credits[0]


# --- captions ------------------------------------------------------------------------------------------------------------


def test_moving_captions_show_every_word_once_and_never_overlap(settings, app):
    text = "उसे पता था... आज रात वह मर जाएगा।"
    words = text.split()
    segment = NarrationSegment(text=text, start=0, end=4, words=[(i * 0.5, i * 0.5 + 0.5) for i in range(len(words))])
    entry = TimelineEntry(scene_id="scene_01", start_frame=0, frames=300, narration_start=0.25, narration_duration=4, segments=[segment])
    timeline = Timeline(fps=30, total_frames=300, crossfade_frames=0, entries=[entry], cuts=[])
    cues = SubtitleEngine(settings, app.store).moving_cues(timeline)
    assert [w for c in cues for line in c.lines for w, _ in line] == words
    assert cues[0].lines[-1][-1][0] == "था...", "a pause starts a new caption"
    assert all(len(c.lines) <= 2 and visible_length(" ".join(w for w, _ in line)) <= settings.subtitles.moving_chars_per_line for c in cues for line in c.lines)
    assert all(a.end <= b.start + 1e-6 for a, b in zip(cues, cues[1:], strict=False))
    assert cues[1].start == pytest.approx(0.25 + 3 * 0.5)
    assert [sum(len(line) for line in c.lines) for c in cues] == [3, 2, 3], "no word is left alone at the end"


def test_studio_scripts_do_not_break(tmp_path):
    for name in ("realistic.py", "speak.py"):
        compile((PROJECT_ROOT / "studio" / name).read_text(encoding="utf-8"), name, "exec")
