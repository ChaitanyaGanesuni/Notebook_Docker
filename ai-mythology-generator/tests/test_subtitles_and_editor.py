import json
import re
import shutil

import cv2
import numpy as np
import pytest

from src.errors import InputError
from src.ffmpeg_utils import run_ffmpeg
from src.models import AssetKind, JobStatus, NarrationSegment, Timeline, TimelineEntry
from src.subtitle_engine import (
    SubtitleEngine,
    balance,
    clean_text,
    missing_glyphs,
    visible_length,
)


def timeline_for(text, seconds=6.0):
    segment = NarrationSegment(text=text, start=0, end=seconds)
    entry = TimelineEntry(scene_id="scene_01", start_frame=0, frames=300, narration_start=0.25, narration_duration=seconds, segments=[segment])
    return Timeline(fps=30, total_frames=300, crossfade_frames=0, entries=[entry], cuts=[])


LONG = "उस रात रास्ते में उसे एक घायल बैल मिला, जो बारिश में काँप रहा था और उठ भी नहीं पा रहा था।"


def test_long_sentences_become_short_readable_cues(settings, app):
    engine = SubtitleEngine(settings, app.store)
    cues = engine.cues(timeline_for(LONG))
    assert len(cues) >= 2
    assert " ".join(" ".join(c.lines) for c in cues) == LONG, "no word may be lost"
    for cue in cues:
        assert len(cue.lines) <= settings.subtitles.max_lines
        assert all(visible_length(line) <= settings.subtitles.max_chars_per_line for line in cue.lines)
    assert all(a.end <= b.start + 1e-6 for a, b in zip(cues, cues[1:], strict=False))


def test_lines_are_balanced():
    assert balance("one two three four", 15) == ["one two", "three four"]


def test_markup_and_stray_spaces_are_removed():
    assert clean_text(r"{\b1}Om  Namah \N Shivaya ।") == "b1Om Namah N Shivaya।"


def test_bundled_font_covers_hindi_and_english(settings):
    consonants = "".join(chr(c) for c in range(0x0905, 0x093A))
    signs = "".join(chr(c) for c in range(0x093E, 0x094E)) + "ँंः़।॥०१२३४५६७८९"
    assert missing_glyphs(consonants + signs + "AZaz09,.!?'\"“”‘’–—", settings.font_path) == set()
    assert missing_glyphs("शिव 🙏", settings.font_path) == {"🙏"}


def test_unsupported_characters_stop_the_job_instead_of_showing_boxes(app, shiva_config):
    job = app.orchestrator.create_job(shiva_config)
    story = app.orchestrator.generate_story(job.job_id).story
    story.beats[1].narration += " 🙏"
    app.orchestrator.update_story(job.job_id, story)
    with pytest.raises(InputError, match="cannot show: 🙏"):
        app.orchestrator.approve_story(job.job_id)
    with pytest.raises(InputError, match="cannot show: 🙏"):
        SubtitleEngine(app.settings, app.store).build(job.job_id, timeline_for(story.beats[1].narration), story, shiva_config)


def test_srt_format(settings, app):
    engine = SubtitleEngine(settings, app.store)
    text = engine.srt(engine.cues(timeline_for("शिव आए।", 2.0)))
    assert re.fullmatch(r"1\n00:00:00,250 --> 00:00:02,370\nशिव आए।\n", text)


def _shown(settings, tmp_path, text):
    """Pixels libass draws for `text` in the subtitle font."""
    from src.ffmpeg_utils import filter_path

    ass = tmp_path / "t.ass"
    ass.write_text("[Script Info]\nPlayResX: 800\nPlayResY: 200\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, Alignment\n"
                   f"Style: D,{settings.subtitles.font_name},100,&H00FFFFFF,5\n\n[Events]\n"
                   f"Format: Start, End, Style, Text\nDialogue: 0:00:00.00,0:00:05.00,D,{text}\n", encoding="utf-8")
    log = run_ffmpeg(["-loglevel", "verbose", "-f", "lavfi", "-i", "color=black:s=800x200:d=1", "-vf",
                      f"ass=filename={filter_path(ass)}:fontsdir={filter_path(settings.font_path.parent)}", "-frames:v", 1, tmp_path / "t.png"])
    return cv2.imread(str(tmp_path / "t.png"), cv2.IMREAD_GRAYSCALE), log


@pytest.mark.render
def test_devanagari_is_shaped_not_just_drawn(settings, tmp_path):
    joined, log = _shown(settings, tmp_path, "क्ष")
    apart, _ = _shown(settings, tmp_path, "क्\u200cष")  # a non-joiner forces the unshaped form
    assert "Mukta" in log
    widths = [np.ptp(np.nonzero(image > 128)[1]) for image in (joined, apart)]
    assert widths[0] < widths[1] * 0.8


@pytest.mark.render
def test_job_runs_from_an_awkward_folder(tmp_path, shiva_config):
    """Windows user folders often contain spaces and apostrophes, which FFmpeg filters treat as syntax."""
    from src.container import build_app
    from tests.conftest import make_settings

    app = build_app(make_settings(tmp_path / "Ravi's files, [new]: 100%"))
    job = app.orchestrator.create_job(shiva_config)
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    job = app.orchestrator.run(job.job_id)
    assert job.status == JobStatus.COMPLETED, job.error


@pytest.mark.render
def test_scenes_can_be_blended(tmp_path, shiva_config):
    """The default is hard cuts; the crossfade setting has to keep working next to them."""
    from src.container import build_app
    from tests.conftest import make_settings

    settings = make_settings(tmp_path)
    settings.video.crossfade_seconds = 0.4
    app = build_app(settings)
    job = app.orchestrator.create_job(shiva_config.model_copy(update={"shots_per_scene": 2, "show_title": True, "show_cta": True}))
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    job = app.orchestrator.run(job.job_id)
    assert job.status == JobStatus.COMPLETED, job.error
    assert sum(c.fade_out for c in job.timeline.cuts) == 5
    ass = app.store.absolute(app.store.get(job.job_id, AssetKind.SUBTITLES_ASS)).read_text(encoding="utf-8")
    assert ",Title," in ass and ",Cta," in ass


@pytest.mark.render
def test_subtitles_are_burned_in_only_when_asked(finished, tmp_path):
    app, job = finished
    ass = app.store.absolute(app.store.get(job.job_id, AssetKind.SUBTITLES_ASS)).read_text(encoding="utf-8")
    assert "Style: Narration,Mukta" in ass and "\nLanguage: hi\n" in ass
    engine = SubtitleEngine(app.settings, app.store)
    hidden = engine.ass([], job.timeline, job.story, job.config.model_copy(update={"show_title": False, "show_cta": False}))
    assert "Dialogue" not in hidden


@pytest.mark.render
def test_metadata_is_ready_for_youtube(finished):
    app, job = finished
    asset = app.store.get(job.job_id, AssetKind.METADATA)
    data = json.loads(app.store.absolute(asset).read_text(encoding="utf-8"))
    assert len(data["title"]) <= 100 and "#Shorts" in data["title"]
    assert len(data["description"]) <= 5000 and job.story.source_note in data["description"]
    assert data["uses_placeholders"] is True and "made with AI" not in data["description"]
    assert data["thumbnail_concept"]["text"]
    thumbnail = cv2.imread(str(app.settings.data_path(data["thumbnail_concept"]["image"])))
    assert thumbnail.shape[:2] == (1920, 1080)


def test_ffmpeg_is_available():
    assert shutil.which("ffmpeg") and shutil.which("ffprobe")
