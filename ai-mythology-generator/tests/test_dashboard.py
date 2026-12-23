"""Runs the real dashboard pages without a browser."""

import pytest
import streamlit as st
from streamlit.testing.v1 import AppTest

import dashboard.common as common
from src.config import PROJECT_ROOT
from src.models import AssetKind, JobStatus

PAGES = sorted(p.name for p in (PROJECT_ROOT / "dashboard" / "pages").glob("*.py"))


def open_page(app, monkeypatch, name="home.py", job_id=None):
    monkeypatch.setattr(common, "build_app", lambda: app)
    monkeypatch.setattr(common, "start_worker", lambda app, job_id, until: app.orchestrator.run(job_id, until))
    st.cache_resource.clear()
    at = AppTest.from_file(str(PROJECT_ROOT / "dashboard" / "app.py"), default_timeout=90)
    if job_id:
        at.session_state["job_id"] = job_id
    at.run()
    if name != "home.py":
        at.switch_page(f"pages/{name}").run()
    assert not at.exception, at.exception
    return at


def press(at, label):
    matches = [b for b in at.button if b.label == label]
    assert matches, f"no button '{label}', only {[b.label for b in at.button]}"
    matches[0].click().run()
    assert not at.exception, at.exception
    return at


def test_every_required_page_exists():
    assert PAGES == ["animation.py", "characters.py", "create.py", "history.py", "home.py", "images.py", "scenes.py", "settings.py",
                     "story.py", "video.py", "voice.py"]


@pytest.mark.parametrize("page", PAGES)
def test_pages_open_without_any_video(app, monkeypatch, page):
    at = open_page(app, monkeypatch, page)
    assert at.title and not at.error


@pytest.mark.render
@pytest.mark.parametrize("page", PAGES)
def test_pages_show_a_finished_video(finished, monkeypatch, page):
    app, job = finished
    at = open_page(app, monkeypatch, page, job.job_id)
    assert at.title and not at.error
    if page in ("home.py", "images.py", "video.py"):
        assert any("not AI images" in w.value for w in at.warning), "placeholders must be labelled"


@pytest.mark.render
def test_topic_to_exported_video(app, monkeypatch):
    at = open_page(app, monkeypatch, "create.py")
    at.text_input[0].set_value("Lord Shiva and the Power of Devotion")
    at.slider[0].set_value(30)
    at.slider[1].set_value(6)
    press(at, "Generate Story")
    job = app.db.list_jobs()[0]
    assert job.story and not job.approved and job.config.duration_seconds == 30

    at = open_page(app, monkeypatch, "scenes.py", job.job_id)
    assert not [b for b in at.button if b.label == "Start Production"], "nothing starts before approval"
    press(open_page(app, monkeypatch, "story.py", job.job_id), "Approve Story")
    press(open_page(app, monkeypatch, "scenes.py", job.job_id), "Generate Scenes")
    assert len(app.orchestrator.job(job.job_id).plan.scenes) == 6

    app.orchestrator.update_config(job.job_id, voice_provider="placeholder", render_profile="draft")
    press(open_page(app, monkeypatch, "images.py", job.job_id), "Generate Characters")
    assert app.orchestrator.job(job.job_id).status == JobStatus.CHARACTER_GENERATION
    at = press(open_page(app, monkeypatch, "video.py", job.job_id), "Start Production")
    job = app.orchestrator.job(job.job_id)
    assert job.status == JobStatus.COMPLETED, job.error
    assert [d.label for d in at.get("download_button")] == ["Export MP4", "Save Thumbnail"]

    old = app.store.get(job.job_id, AssetKind.IMAGE, "scene_02").fingerprint
    press(open_page(app, monkeypatch, "images.py", job.job_id), "Regenerate Scene")
    assert app.orchestrator.job(job.job_id).status == JobStatus.SCENE_PLANNING
    at = open_page(app, monkeypatch, "video.py", job.job_id)
    assert any("previous version" in i.value for i in at.info)
    assert app.store.get(job.job_id, AssetKind.IMAGE, "scene_02").fingerprint == old


def test_problems_are_shown_as_messages(app, monkeypatch):
    at = open_page(app, monkeypatch, "create.py")
    at.text_input[0].set_value("Shiva")
    at.slider[0].set_value(30)
    at.slider[1].set_value(10)
    press(at, "Generate Story")
    assert "Use at most 8 scenes" in at.error[0].value and not app.db.list_jobs()


def test_worker_runs_in_its_own_process(tmp_path, monkeypatch, shiva_config):
    from src.container import build_app
    from src.main import start_worker
    from tests.conftest import make_settings

    monkeypatch.setenv("MYTHOLOGY_DATA_ROOT", str(tmp_path))
    app = build_app(make_settings(tmp_path))
    job = app.orchestrator.create_job(shiva_config)
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    worker = start_worker(app, job.job_id, JobStatus.SCENE_PLANNING)
    assert worker.wait(60) == 0, (tmp_path / "data/worker.log").read_text()
    assert app.orchestrator.job(job.job_id).plan is not None
