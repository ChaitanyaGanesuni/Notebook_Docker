import time

import pytest

from src.assets import AssetStore, fingerprint
from src.config import load_settings
from src.database import Database
from src.errors import InputError
from src.models import AssetKind, Job, JobStatus


def test_environment_overrides_settings():
    settings = load_settings(env={"COMFYUI_URL": "http://gpu:8188", "ENABLE_WAN_ANIMATION": "true"})
    assert settings.comfyui.url == "http://gpu:8188"
    assert settings.wan.enabled is True


def test_wan_is_off_by_default():
    assert load_settings(env={}).wan.enabled is False


def test_bad_setting_is_reported():
    with pytest.raises(InputError, match="Invalid settings"):
        load_settings(env={"ENABLE_WAN_ANIMATION": "maybe"})


@pytest.fixture
def db(settings, shiva_config):
    database = Database(settings.database)
    database.create_job(Job(job_id="job1", config=shiva_config))
    return database


def test_job_round_trip(db, shiva_config):
    db.update_job("job1", status=JobStatus.ANIMATION, progress=42.0, warnings=["सावधान"])
    job = Database(db.path).get_job("job1")  # a new instance, as after a restart
    assert (job.status, job.progress, job.warnings, job.config) == (JobStatus.ANIMATION, 42.0, ["सावधान"], shiva_config)


def test_unknown_columns_are_rejected(db):
    with pytest.raises(ValueError):
        db.update_job("job1", **{"status=1; DROP TABLE jobs; --": 1})


def test_only_one_worker_can_claim_a_job(db):
    assert db.claim_job("job1", "a", stale_after=30)
    assert not db.claim_job("job1", "b", stale_after=30)
    db.release_job("job1", "a")
    assert db.claim_job("job1", "b", stale_after=30)


def test_stale_worker_is_replaced(db):
    assert db.claim_job("job1", "crashed", stale_after=30)
    time.sleep(0.05)
    assert db.claim_job("job1", "new", stale_after=0.01)


def test_asset_reuse_needs_same_fingerprint_and_intact_file(settings, db):
    store = AssetStore(settings, db)
    path = store.directory("images", "job1") / "scene_01.png"
    path.write_bytes(b"complete")
    key = fingerprint("prompt", 1)
    store.register("job1", AssetKind.IMAGE, path, key, "mock", scene_id="scene_01")
    assert store.reusable("job1", AssetKind.IMAGE, "scene_01", key)
    assert store.reusable("job1", AssetKind.IMAGE, "scene_01", fingerprint("prompt", 2)) is None
    path.write_bytes(b"cut")
    assert store.reusable("job1", AssetKind.IMAGE, "scene_01", key) is None


def test_deleting_a_job_removes_its_assets_and_events(settings, db):
    path = settings.output_dir("images", "job1") / "a.png"
    path.write_bytes(b"x")
    AssetStore(settings, db).register("job1", AssetKind.IMAGE, path, "f", "mock")
    db.add_event("job1", "PENDING", "hello")
    db.delete_job("job1")
    assert db.list_assets("job1") == [] and db.list_events("job1") == []
