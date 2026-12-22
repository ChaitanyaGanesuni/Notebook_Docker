"""The checker has to notice real damage, so each test breaks one thing in a finished production."""

import json
import shutil

import pytest

from src.ffmpeg_utils import run_ffmpeg
from src.models import AssetKind
from src.quality_checker import QualityChecker

pytestmark = pytest.mark.render


@pytest.fixture
def broken(finished, tmp_path):
    """Check a damaged copy of the finished video; returns the names of the failed checks."""
    app, job = finished
    good = app.store.absolute(app.store.get(job.job_id, AssetKind.VIDEO))

    def run(*ffmpeg_args, damage=None):
        path = tmp_path / "broken.mp4"
        if damage:
            shutil.copy(good, path)
            damage(path)
        else:
            run_ffmpeg(["-i", good, *ffmpeg_args, path])

        class Store:
            db = app.store.db
            register = staticmethod(lambda *a, **k: None)
            get = staticmethod(app.store.get)

            @staticmethod
            def absolute(asset):
                return path if asset.kind == AssetKind.VIDEO else app.store.absolute(asset)

        settings = app.settings.model_copy(update={"data_root": tmp_path})
        report, _ = QualityChecker(settings, Store()).check(job, job.plan, job.timeline)
        return {c.name for c in report.failures}

    return run


VIDEO_ONLY = ("-c:a", "copy", "-c:v", "libx264", "-preset", "ultrafast")
AUDIO_ONLY = ("-c:v", "copy", "-c:a", "aac")


def test_a_good_video_passes_every_check(finished):
    app, job = finished
    report = json.loads((app.settings.reports_dir / "video_quality_report.json").read_text(encoding="utf-8"))
    assert report["passed"] and len(report["checks"]) >= 15
    assert (report["media"]["width"], report["media"]["height"], report["media"]["fps"]) == (270, 480, 30)
    assert report["media"]["duration"] == pytest.approx(30, abs=0.05)


def test_placeholders_are_declared(finished):
    app, job = finished
    provenance = json.loads((app.settings.reports_dir / f"{job.job_id}.json").read_text(encoding="utf-8"))["provenance"]
    assert provenance["ai_generated_images"] == provenance["ai_generated_clips"] == 0
    assert set(provenance["images"]["by_scene"].values()) == {"mock"}
    assert len(provenance["notes"]) == 2 and "not AI-generated" in provenance["notes"][0]


def test_black_section_is_found(broken):
    failed = broken("-vf", "drawbox=enable='between(t,12,13)':color=black:t=fill", *VIDEO_ONLY)
    assert "no_black_frames" in failed


def test_missing_scene_is_found(broken, finished):
    entry = finished[1].timeline.entries[3]
    start, end = entry.start_frame, entry.start_frame + entry.frames
    # Freeze the picture just before scene 4 for as long as scene 4 should last.
    failed = broken("-vf", f"trim=end_frame={start},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop={900 - start}", *VIDEO_ONLY)
    assert "all_scenes_present" in failed and end <= 900


def test_wrong_size_and_shape_are_found(broken):
    assert {"dimensions", "aspect_ratio"} <= broken("-vf", "scale=480:480", *VIDEO_ONLY)


def test_wrong_length_is_found(broken):
    assert "duration" in broken("-t", "25", *VIDEO_ONLY)


def test_wrong_frame_rate_is_found(broken):
    assert "frame_rate" in broken("-r", "25", *VIDEO_ONLY)


def test_silent_missing_and_clipped_audio_are_found(broken):
    padding = {"duration"}  # re-encoding AAC here adds a few milliseconds
    assert broken("-af", "volume=0", *AUDIO_ONLY) - padding == {"audio_not_silent"}
    assert broken("-an", "-c:v", "copy") == {"audio_stream"}
    assert broken("-af", "volume=20dB", *AUDIO_ONLY) - padding == {"audio_not_clipping"}


def test_damaged_files_are_found(broken):
    def scramble(path):
        data = bytearray(path.read_bytes())
        middle = len(data) // 2
        data[middle:middle + 20_000] = bytes(20_000)
        path.write_bytes(data)

    assert "playable" in broken(damage=scramble)
    assert "playable" in broken(damage=lambda path: path.write_bytes(path.read_bytes()[:200_000]))
    assert "file_not_empty" in broken(damage=lambda path: path.write_bytes(b""))
