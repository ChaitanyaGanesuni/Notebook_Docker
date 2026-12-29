import json

import pytest

from src.config import PROJECT_ROOT, RenderProfile, load_settings
from src.container import build_app
from src.models import CharacterProfile, JobConfig, JobStatus
from tests.fake_comfyui import FakeComfyUI


def make_settings(root, **env):
    """Real settings with every generated file redirected to `root`, small frames and no waiting between retries."""
    settings = load_settings(data_root=root, env={"COMFYUI_MODEL": "sd15", "BLENDER_PATH": str(root / "no-blender"), **env})
    settings.video.profiles["draft"] = RenderProfile(width=270, height=480)
    settings.video.preset = "ultrafast"
    settings.jobs.retry_delay_seconds = 0
    settings.comfyui.poll_seconds = 0.01
    return settings


@pytest.fixture
def settings(tmp_path):
    return make_settings(tmp_path)


@pytest.fixture
def app(settings):
    return build_app(settings)


@pytest.fixture(scope="session")
def characters():
    raw = json.loads((PROJECT_ROOT / "config" / "characters.json").read_text(encoding="utf-8"))
    return {c["character_id"]: CharacterProfile(**c) for c in raw}


@pytest.fixture(scope="session")
def shiva_config():
    """The acceptance-test project from the brief."""
    return JobConfig(topic="Lord Shiva and the Power of Devotion", language="hi", duration_seconds=30, scene_count=6,
                     voice_provider="placeholder", render_profile="draft")


@pytest.fixture(scope="session")
def finished(tmp_path_factory, shiva_config):
    """One complete production shared by the tests that inspect results. Treat it as read-only."""
    app = build_app(make_settings(tmp_path_factory.mktemp("finished")))
    job = app.orchestrator.create_job(shiva_config)
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    job = app.orchestrator.run(job.job_id)
    assert job.status == JobStatus.COMPLETED, job.error
    return app, job


@pytest.fixture
def comfyui():
    with FakeComfyUI() as server:
        yield server
