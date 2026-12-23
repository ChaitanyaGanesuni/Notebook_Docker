import threading
import time

import pytest

from providers.mock_provider import MockImageProvider
from src.container import build_app
from src.errors import InputError, JobBusyError, ProviderUnavailableError, TransientError
from src.models import AssetKind, JobStatus
from tests.conftest import make_settings
from tests.test_images_and_animation import picture_bytes


class CountingImages(MockImageProvider):
    """Draws real placeholders, but can be told to fail."""

    def __init__(self):
        self.made, self.released, self.failures = [], 0, []

    def generate(self, request):
        if not request.is_character_reference:
            self.made.append(request.output_path.stem)
            if self.failures:
                raise self.failures.pop(0)
        return super().generate(request)

    def release(self):
        self.released += 1


@pytest.fixture
def images(app):
    app.images.providers["mock"] = CountingImages()
    return app.images.providers["mock"]


@pytest.fixture
def approved(app, images, shiva_config):
    """One shot per scene, so picture counts are easy to follow."""
    job = app.orchestrator.create_job(shiva_config.model_copy(update={"shots_per_scene": 1}))
    app.orchestrator.generate_story(job.job_id)
    return app.orchestrator.approve_story(job.job_id)


# --- approval and editing -------------------------------------------------------------------------------------


def test_nothing_is_produced_before_approval(app, images, shiva_config):
    job = app.orchestrator.create_job(shiva_config)
    app.orchestrator.generate_story(job.job_id)
    job = app.orchestrator.run(job.job_id)
    assert job.status == JobStatus.FAILED and "Approve the story" in job.error and images.made == []


def test_editing_the_story_needs_a_new_approval(app, approved):
    approved.story.beats[0].narration = "एक अनोखी रात।"
    job = app.orchestrator.update_story(approved.job_id, approved.story)
    assert not job.approved and job.story.hook == "एक अनोखी रात।" and job.plan is None


def test_new_version_changes_the_story(app, approved):
    job = app.orchestrator.generate_story(approved.job_id, new_version=True)
    assert job.story != approved.story and not job.approved


def test_unknown_options_are_refused(app, shiva_config):
    for change in ({"render_profile": "imax"}, {"visual_style": "noir"}):
        with pytest.raises(InputError, match="Unknown"):
            app.orchestrator.create_job(shiva_config.model_copy(update=change))
    with pytest.raises(InputError, match="no job"):
        app.orchestrator.job("missing")


def test_story_settings_are_locked_but_production_settings_are_not(app, approved):
    with pytest.raises(InputError, match="language"):
        app.orchestrator.update_config(approved.job_id, language="en")
    job = app.orchestrator.update_config(approved.job_id, music="none", speaking_speed=1.1)
    assert (job.config.music, job.config.speaking_speed, job.approved) == ("none", 1.1, True)


# --- retry, resume, cancel -------------------------------------------------------------------------------------


def test_transient_failures_are_retried_and_finished_scenes_are_kept(app, approved, images):
    images.failures = [TransientError("connection dropped")] * 2
    job = app.orchestrator.run(approved.job_id, until=JobStatus.IMAGE_GENERATION)
    assert job.error is None
    assert images.made == ["scene_01"] * 3 + [f"scene_0{i}" for i in range(2, 7)]
    assert [e["message"] for e in app.db.list_events(job.job_id) if e["level"] == "WARNING"] == \
        ["Retry 2 of 2: connection dropped", "Retry 1 of 2: connection dropped"]


def test_gives_up_after_two_retries_then_resumes_where_it_stopped(app, approved, images):
    def fail_from_third_scene(request, original=images.generate):
        if request.output_path.stem == "scene_03":
            images.failures = [TransientError("ComfyUI did not answer")]
        return original(request)

    images.generate = fail_from_third_scene
    job = app.orchestrator.run(approved.job_id)
    assert (job.status, job.failed_stage, job.error) == (JobStatus.FAILED, JobStatus.IMAGE_GENERATION, "ComfyUI did not answer")
    assert images.made == ["scene_01", "scene_02", *["scene_03"] * 3] and images.released == 1
    assert 15 < job.progress < 40

    del images.generate
    images.made.clear()
    job = app.orchestrator.run(approved.job_id, until=JobStatus.IMAGE_GENERATION)
    assert job.error is None and images.made == ["scene_03", "scene_04", "scene_05", "scene_06"]


def test_configuration_problems_are_not_retried(app, approved, images):
    images.failures = [ProviderUnavailableError("model missing")]
    job = app.orchestrator.run(approved.job_id)
    assert job.error == "model missing" and images.made == ["scene_01"]


def test_unexpected_errors_are_recorded_not_raised(app, approved, images):
    images.failures = [RuntimeError("bug")]
    job = app.orchestrator.run(approved.job_id)
    assert job.status == JobStatus.FAILED and "RuntimeError: bug" in job.error and not app.orchestrator.is_running(job)


def test_cancel_stops_soon_and_can_be_resumed(app, approved, images):
    def cancel_during_second(request, original=images.generate):
        if request.output_path.stem == "scene_02":
            app.orchestrator.cancel(approved.job_id)
        return original(request)

    images.generate = cancel_during_second
    job = app.orchestrator.run(approved.job_id)
    assert job.status == JobStatus.IMAGE_GENERATION and "Stopped" in job.message and images.made == ["scene_01", "scene_02"]
    del images.generate
    app.orchestrator.run(approved.job_id, until=JobStatus.IMAGE_GENERATION)
    assert images.made == [f"scene_0{i}" for i in range(1, 7)]


def test_only_one_worker_at_a_time(app, approved, images):
    started, release = threading.Event(), threading.Event()

    def wait(request, original=images.generate):
        started.set()
        release.wait(10)
        return original(request)

    images.generate = wait
    worker = threading.Thread(target=app.orchestrator.run, args=(approved.job_id, JobStatus.CHARACTER_GENERATION))
    worker.start()
    try:
        assert started.wait(10)
        with pytest.raises(JobBusyError):
            app.orchestrator.run(approved.job_id)
        with pytest.raises(JobBusyError):
            app.orchestrator.delete_job(approved.job_id)
    finally:
        release.set()
        worker.join()
    assert not app.orchestrator.is_running(app.orchestrator.job(approved.job_id))


def test_a_crashed_worker_does_not_lock_the_job_forever(app, approved):
    assert app.db.claim_job(approved.job_id, "crashed", 30)
    assert app.orchestrator.is_running(app.orchestrator.job(approved.job_id))
    app.settings.jobs.stale_after_seconds = 0.05
    time.sleep(0.1)
    job = app.orchestrator.run(approved.job_id, until=JobStatus.SCENE_PLANNING)
    assert job.error is None and job.plan


# --- only the affected files are made again -------------------------------------------------------------------


def test_scene_changes_touch_only_that_scene(app, approved, images):
    job_id = approved.job_id
    job = app.orchestrator.run(job_id, until=JobStatus.IMAGE_GENERATION)
    images.made.clear()
    app.orchestrator.run(job_id, until=JobStatus.IMAGE_GENERATION)
    assert images.made == []

    app.orchestrator.regenerate_scene(job_id, "scene_03")
    app.orchestrator.run(job_id, until=JobStatus.IMAGE_GENERATION)
    assert images.made == ["scene_03"]

    images.made.clear()
    scene = job.plan.scenes[4].model_copy(update={"narration": "और फिर दीपक जल उठा।"})
    job = app.orchestrator.update_scene(job_id, scene)
    assert job.story.beats[4].narration == scene.narration and sum(s.duration for s in job.plan.scenes) == pytest.approx(30)
    app.orchestrator.run(job_id, until=JobStatus.IMAGE_GENERATION)
    assert images.made == [], "new words do not need a new picture"

    app.orchestrator.update_scene(job_id, scene.model_copy(update={"environment": "forest"}))
    app.orchestrator.run(job_id, until=JobStatus.IMAGE_GENERATION)
    assert images.made == ["scene_05"]


def test_one_shot_of_a_scene_can_be_replaced(app, images, shiva_config):
    job = app.orchestrator.create_job(shiva_config)
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    job = app.orchestrator.run(job.job_id, until=JobStatus.IMAGE_GENERATION)
    assert images.made == [shot.scene_id for shot in job.plan.shots] and "scene_02_b" in images.made
    prompts = [shot.positive_prompt for shot in job.plan.shots]
    assert len(set(prompts)) == len(prompts), "every shot needs its own picture"
    images.made.clear()
    app.orchestrator.regenerate_scene(job.job_id, "scene_02", "scene_02_b")
    app.orchestrator.run(job.job_id, until=JobStatus.IMAGE_GENERATION)
    assert images.made == ["scene_02_b"]


def test_uploaded_picture_replaces_the_generated_one(app, approved, images):
    job_id = approved.job_id
    app.orchestrator.run(job_id, until=JobStatus.IMAGE_GENERATION)
    app.images.use_uploaded(job_id, "scene_02", picture_bytes())
    images.made.clear()
    job = app.orchestrator.run(job_id, until=JobStatus.IMAGE_GENERATION)
    asset = app.store.get(job_id, AssetKind.IMAGE, "scene_02")
    assert images.made == [] and asset.provider == "user" and not asset.is_placeholder
    assert any(w.startswith("[IMAGE_GENERATION] 5 of 6") for w in job.warnings)


def test_a_deleted_file_is_made_again(app, approved, images):
    app.orchestrator.run(approved.job_id, until=JobStatus.IMAGE_GENERATION)
    app.store.absolute(app.store.get(approved.job_id, AssetKind.IMAGE, "scene_04")).unlink()
    images.made.clear()
    app.orchestrator.run(approved.job_id, until=JobStatus.IMAGE_GENERATION)
    assert images.made == ["scene_04"]


def test_deleting_a_job_removes_only_its_own_files(app, approved, shiva_config):
    other = app.orchestrator.create_job(shiva_config)
    app.orchestrator.generate_story(other.job_id)
    app.orchestrator.run(approved.job_id, until=JobStatus.IMAGE_GENERATION)
    app.orchestrator.delete_job(approved.job_id)
    left = {p.name for p in (app.settings.data_root / "output").glob("*/*")}
    assert left == {other.job_id} and [j.job_id for j in app.db.list_jobs()] == [other.job_id]


@pytest.mark.render
def test_finished_job_resumes_without_rendering_anything(finished):
    app, job = finished
    output = app.settings.data_root / "output"
    before = {p: p.stat().st_mtime_ns for p in output.rglob("*") if p.suffix in (".png", ".mp4", ".wav", ".jpg")}
    again = build_app(make_settings(app.settings.data_root)).orchestrator.run(job.job_id)
    assert again.status == JobStatus.COMPLETED and again.progress == 100
    assert {p: p.stat().st_mtime_ns for p in before} == before and len(before) >= 12 + 12 + 6 + 3
