import ast
import json
import sys
from itertools import product
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from providers.base import AnimationRequest, ImageRequest
from providers.blender_provider import (
    CAST,
    STAGES,
    Blender,
    BlenderAnimationProvider,
    BlenderImageProvider,
    stage_for,
)
from src.animation_engine import validate_clip
from src.config import PROJECT_ROOT, load_settings
from src.container import build_app
from src.errors import JobCancelledError, MediaError, ProviderUnavailableError, TransientError
from src.ffmpeg_utils import write_wav
from src.models import AssetKind, JobStatus, Language, Scene
from src.voice_engine import loudness
from tests.conftest import make_settings

FAKE = Path(__file__).with_name("fake_blender.py")


@pytest.fixture
def fake(tmp_path, monkeypatch):
    """Settings that use the stand-in, and the jobs it was given."""
    launcher = tmp_path / "blender"
    launcher.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{FAKE}" "$@"\n')
    launcher.chmod(0o755)
    monkeypatch.setenv("FAKE_BLENDER_LOG", str(tmp_path / "jobs"))
    settings = make_settings(tmp_path / "data", BLENDER_PATH=str(launcher))
    return settings, lambda: [json.loads(p.read_text()) for p in sorted((tmp_path / "jobs").glob("*.json"))]


def shot(stage="", who=("shiva",), angle="medium shot"):
    return Scene(scene_id="scene_01", duration=3, narration="x", visual_description="x", positive_prompt="", negative_prompt="",
                 character_ids=list(who), environment="temple_sanctum", camera_angle=angle, camera_movement="zoom_in",
                 lighting="", animation_instructions="", sound_effects=[], stage=stage)


def clip_request(path, **changes):
    return AnimationRequest(**{"image_path": path, "output_path": path / "clip.mp4", "frames": 31, "fps": 30, "width": 270, "height": 480,
                               "movement": "zoom_in", "shot": shot("demand", ("yama",)), **changes})


def test_blender_is_offered_only_when_it_works(tmp_path, fake, monkeypatch):
    app = build_app(make_settings(tmp_path / "none", BLENDER_PATH=str(tmp_path / "missing")))
    with pytest.raises(ProviderUnavailableError, match="does not exist"):
        app.blender.check_available()
    assert app.default_look() == ("mock", "ffmpeg")
    assert build_app(fake[0]).default_look() == ("blender", "blender")
    monkeypatch.setenv("FAKE_BLENDER_VERSION", "3.6.0")
    with pytest.raises(ProviderUnavailableError, match=r"3\.6 is installed"):
        Blender(fake[0].blender).check_available()


def test_shots_find_a_3d_scene():
    assert stage_for(shot("lamp", ())) == "lamp"
    assert stage_for(shot()) == "shiva_appears" and stage_for(shot(angle="extreme close-up")) == "shiva_face"
    assert stage_for(shot(who=("yama", "markandeya"))) == "noose_falls"
    assert stage_for(shot(who=("devotee",))) is None and stage_for(shot("unknown", ())) is None


def test_every_listed_scene_and_character_exists_in_the_blender_scripts(app):
    scripts = PROJECT_ROOT / "blender"
    trees = [ast.parse(p.read_text(encoding="utf-8")) for p in scripts.glob("stages*.py")]
    built = {f.name for tree in trees for f in tree.body if isinstance(f, ast.FunctionDef) and any(getattr(d, "id", "") == "stage" for d in f.decorator_list)}
    assert built == {*STAGES, "portrait"}
    cast = next(n.value for n in ast.parse((scripts / "cast.py").read_text(encoding="utf-8")).body if isinstance(n, ast.Assign) and n.targets[0].id == "CAST")
    assert {k.value for k in cast.keys} == set(CAST)
    assert {c for _, who in STAGES.values() for c in who} <= set(CAST)


@pytest.mark.parametrize("template", ["shiva_markandeya", "shiva_nandanar"])
def test_two_stories_are_fully_3d(fake, shiva_config, template):
    app = build_app(fake[0])
    for scenes, language in product(range(6, 11), Language):
        job = app.orchestrator.create_job(shiva_config.model_copy(update={"scene_count": scenes, "duration_seconds": 60, "image_provider": "blender", "language": language}))
        job = app.orchestrator.generate_story(job.job_id, template)
        assert not any("3D model" in w for w in job.story.warnings)
        plan = app.orchestrator.planner.plan(job.story, job.config, app.characters.all())
        shown = [stage_for(s) for s in plan.shots]
        assert None not in shown and len(set(shown)) == len(shown), f"{scenes} scenes in {language}: {shown}"
    job = app.orchestrator.generate_story(job.job_id, "shiva_last_lamp")
    assert any("There is no 3D model of" in w for w in job.story.warnings)


def test_still_picture(fake, tmp_path):
    settings, jobs = fake
    provider = BlenderImageProvider(Blender(settings.blender))
    result = provider.generate(ImageRequest(tmp_path / "a.png", "", "", 1, 1080, 1920, shot=shot("prayer", ("markandeya",))))
    with Image.open(result.path) as image:
        assert image.size == (1080, 1920)
    assert jobs()[0]["stage"] == "prayer" and (jobs()[0]["width"], jobs()[0]["height"]) == (540, 960)
    assert not provider.is_placeholder and "Blender" in result.meta["method"]


def test_clip_has_the_exact_length_and_follows_the_voice(fake, tmp_path):
    settings, jobs = fake
    done = []
    request = clip_request(tmp_path, mouth=[0.5] * 31, on_progress=done.append)
    BlenderAnimationProvider(Blender(settings.blender)).animate(request)
    validate_clip(request.output_path, 270, 480, 31, 30)
    job = jobs()[0]
    assert (job["stage"], job["frames"], job["fps"], job["mouth_fps"]) == ("demand", 17, 15, 30) and job["mouth"] == [0.5] * 31
    assert (job["width"], job["height"]) == (270, 480), "never rendered larger than the video"
    assert done == sorted(done) and done[-1] == 1.0


def test_failures_are_explained(fake, tmp_path, monkeypatch):
    settings, _ = fake
    provider = BlenderAnimationProvider(Blender(settings.blender))
    monkeypatch.setenv("FAKE_BLENDER", "fail")
    with pytest.raises(MediaError, match="no such stage"):
        provider.animate(clip_request(tmp_path))
    monkeypatch.setenv("FAKE_BLENDER", "hang")
    settings.blender.timeout_seconds = 0.5
    with pytest.raises(TransientError, match="produced nothing"):
        provider.animate(clip_request(tmp_path))


def test_stop_ends_blender_at_once(fake, tmp_path, monkeypatch):
    settings, _ = fake
    monkeypatch.setenv("FAKE_BLENDER", "slow")
    seen = []

    def stop(share):
        seen.append(share)
        if len(seen) == 3:
            raise JobCancelledError

    with pytest.raises(JobCancelledError):
        BlenderAnimationProvider(Blender(settings.blender)).animate(clip_request(tmp_path, frames=300, on_progress=stop))
    assert len(seen) == 3


def test_loudness_follows_the_recording(tmp_path):
    rate = 16000
    voice = np.concatenate([np.zeros(rate // 2), 0.5 * np.sin(np.arange(rate) * 0.2), np.zeros(rate // 2)]).astype(np.float32)
    write_wav(tmp_path / "v.wav", voice, rate)
    levels = loudness(tmp_path / "v.wav", 30, -0.5, 90)
    assert len(levels) == 90 and max(levels[:28]) == 0 and min(levels[33:58]) > 0.8 and max(levels[62:]) == 0


@pytest.mark.render
def test_full_3d_production_is_reported_and_reused(fake, shiva_config, tmp_path):
    settings, jobs = fake
    app = build_app(settings)
    job = app.orchestrator.create_job(shiva_config.model_copy(update={"animation_mode": "blender"}))
    assert job.config.image_provider == "blender", "3D animation brings 3D pictures"
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    job = app.orchestrator.run(job.job_id)
    assert job.status == JobStatus.COMPLETED, job.error
    shots = len(job.plan.shots)
    clips = app.db.list_assets(job.job_id, AssetKind.CLIP)
    assert {c.provider for c in clips} == {"blender"} and not any(c.is_placeholder for c in clips)
    report = json.loads((settings.reports_dir / f"{job.job_id}.json").read_text(encoding="utf-8"))
    assert report["provenance"]["3d_clips"] == shots and any("Blender" in n for n in report["provenance"]["notes"])
    spoken = report["provenance"] | {"narration": {"placeholder": False}}  # the same video with a real voice
    for provenance, placeholders in ((report["provenance"], True), (spoken, False)):
        assert app.orchestrator.metadata.build(job, job.plan, provenance).meta["uses_placeholders"] is placeholders
    speaking = [j for j in jobs() if j["stage"] == "demand" and not j.get("only")]
    assert max(speaking[0]["mouth"]) > 0.5, "Yama's mouth moves while he speaks"

    before = len(jobs())
    app.orchestrator.run(job.job_id)
    assert len(jobs()) == before, "nothing is rendered twice"
    picture = tmp_path / "mine.png"
    Image.linear_gradient("L").resize((540, 960)).convert("RGB").save(picture)
    app.orchestrator.use_picture(job.job_id, "scene_01", picture.read_bytes())
    scene = app.orchestrator.job(job.job_id).plan.scenes[1]
    scene.stage = "boy_eyes"
    app.orchestrator.update_scene(job.job_id, scene)
    job = app.orchestrator.run(job.job_id)
    assert job.status == JobStatus.COMPLETED, job.error
    assert [j["stage"] for j in jobs()[before:]] == ["boy_eyes"] * 2, "one new still and one new clip"
    assert app.store.get(job.job_id, AssetKind.CLIP, "scene_01").provider == "ffmpeg", "the user's own picture is kept"


def _real_blender():
    try:
        blender = Blender(load_settings(env={}).blender)
        blender.check_available()
        return blender
    except ProviderUnavailableError:
        return None


@pytest.mark.render
@pytest.mark.skipif(_real_blender() is None, reason="Blender is not in tools/ or on PATH")
@pytest.mark.parametrize("stage", ["prayer", "demand", "blessing", "nandi_moves", "shiva_listens"])
def test_real_blender_renders_a_scene(stage, tmp_path):
    blender = _real_blender()
    blender.settings = blender.settings.model_copy(update={"width": 90, "height": 160, "samples": 1})
    path = BlenderImageProvider(blender).generate(ImageRequest(tmp_path / "a.png", "", "", 1, 270, 480, shot=shot(stage, ()))).path
    assert np.asarray(Image.open(path).convert("L")).std() > 15
