import json

import pytest
from PIL import Image

from providers.base import AnimationRequest
from providers.wan_provider import WanAnimationProvider
from src.animation_engine import validate_clip
from src.comfyui_client import ComfyUIClient
from src.container import build_app
from src.errors import ProviderUnavailableError
from src.hardware import HardwareReport
from src.models import AssetKind, JobStatus
from tests.conftest import make_settings
from tests.fake_comfyui import WAN_FILES


@pytest.fixture
def wan(comfyui, tmp_path, monkeypatch):
    """A provider whose every requirement is met except the hardware test."""
    monkeypatch.setattr("providers.wan_provider.detect_hardware",
                        lambda: HardwareReport(os="Windows 11", cpu_threads=8, ram_total_mb=16000, ram_available_mb=9000, gpus=[]))
    comfyui.nodes.update(WAN_FILES, WanFunInpaintToVideo=("length", [33]))
    settings = make_settings(tmp_path, COMFYUI_URL=comfyui.url, ENABLE_WAN_ANIMATION="true").wan
    return WanAnimationProvider(settings, ComfyUIClient(comfyui.url, 0.01), tmp_path / "reports")


def unmet(wan):
    return [label for label, met, _ in wan.requirements() if not met]


def test_off_by_default(app):
    assert app.settings.wan.enabled is False
    with pytest.raises(ProviderUnavailableError, match="ENABLE_WAN_ANIMATION"):
        app.wan.check_available()


def test_every_requirement_is_checked(wan, comfyui, monkeypatch):
    assert unmet(wan) == []
    comfyui.vram_mb = 2048
    assert unmet(wan) == ["Graphics card"]
    comfyui.vram_mb = None
    assert unmet(wan) == ["Graphics card"]
    comfyui.vram_mb = 4096
    del comfyui.nodes["WanFunInpaintToVideo"]
    comfyui.nodes["VAELoader"] = ("vae_name", [])
    assert unmet(wan) == ["Wan video node", "VAE"]
    monkeypatch.setattr("providers.wan_provider.detect_hardware",
                        lambda: HardwareReport(os="", cpu_threads=4, ram_total_mb=8000, ram_available_mb=1, gpus=[]))
    assert "System memory" in unmet(wan)


def test_needs_a_passing_hardware_test_for_this_exact_setup(wan, comfyui):
    with pytest.raises(ProviderUnavailableError, match="wan-test"):
        wan.check_available()
    comfyui.failures = ["oom"]
    report = wan.run_hardware_test()
    assert not report["passed"] and "out of memory" in report["error"]
    with pytest.raises(ProviderUnavailableError):
        wan.check_available()
    assert wan.run_hardware_test()["passed"]
    wan.check_available()
    wan.settings.width = 480  # a different setup has not been tested
    with pytest.raises(ProviderUnavailableError, match="wan-test"):
        wan.check_available()


def test_gguf_model_uses_the_gguf_loader(wan):
    wan.settings.unet_gguf = "wan-q4.gguf"
    assert unmet(wan) == ["Video model"]
    assert wan.build_workflow("a.png", "p", "n", 1, 33)["unet"] == {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": "wan-q4.gguf"}}


@pytest.mark.render
@pytest.mark.parametrize("seconds, method", [(1.5, "slowed 1.00x"), (3.0, "slowed 1.45x"), (6.0, "back and forth")])
def test_short_wan_clips_are_fitted_to_the_scene(wan, tmp_path, seconds, method):
    Image.effect_noise((512, 768), 80).convert("RGB").save(tmp_path / "in.png")
    seen, frames = [], round(seconds * 30)
    result = wan.animate(AnimationRequest(tmp_path / "in.png", tmp_path / "out.mp4", frames, 30, 270, 480, "zoom_in", "flame flickers",
                                          on_progress=seen.append))
    validate_clip(result.path, 270, 480, frames, 30)
    assert method in result.meta["extension"] and seen == sorted(seen) and seen[-1] == 1.0


@pytest.mark.render
def test_production_falls_back_to_ffmpeg(comfyui, tmp_path, shiva_config, wan, monkeypatch):
    app = build_app(make_settings(tmp_path, COMFYUI_URL=comfyui.url, ENABLE_WAN_ANIMATION="true"))
    job = app.orchestrator.create_job(shiva_config.model_copy(update={"animation_mode": "wan"}))
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    job = app.orchestrator.run(job.job_id, until=JobStatus.ANIMATION)
    assert job.error is None and any("Wan 2.1 was not used" in w and "wan-test" in w for w in job.warnings)
    assert {a.provider for a in app.db.list_assets(job.job_id, AssetKind.CLIP)} == {"ffmpeg"}

    app.wan.run_hardware_test()
    comfyui.failures = ["", "oom"]
    app.orchestrator.run(job.job_id, until=JobStatus.ANIMATION)
    job = app.orchestrator.job(job.job_id)
    providers = [a.provider for a in app.db.list_assets(job.job_id, AssetKind.CLIP)]
    assert providers[0] == "wan" and set(providers[1:]) == {"ffmpeg"}
    assert any("stopped working at scene_01_b" in w for w in job.warnings)
    assert json.loads((tmp_path / "reports" / "wan_hardware_test.json").read_text())["passed"]
