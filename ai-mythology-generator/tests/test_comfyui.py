import time

import pytest

from providers.base import ImageRequest
from providers.comfyui_provider import ComfyUIImageProvider
from src.comfyui_client import ComfyUIClient, ComfyUIError, ComfyUIOutOfMemoryError
from src.container import build_app
from src.errors import InputError, JobCancelledError, ProviderUnavailableError, TransientError
from src.image_engine import validate_image
from src.models import AssetKind, JobStatus
from tests.conftest import make_settings
from tests.fake_comfyui import CHECKPOINT, IPADAPTER
from tests.test_images_and_animation import picture_bytes


@pytest.fixture
def provider(comfyui, tmp_path):
    return ComfyUIImageProvider(make_settings(tmp_path, COMFYUI_URL=comfyui.url).comfyui)


def request(tmp_path, **changes):
    return ImageRequest(**{"output_path": tmp_path / "out.png", "positive_prompt": "shiva", "negative_prompt": "blurry", "seed": 5,
                           "width": 512, "height": 768, **changes})


def test_renders_one_image_with_the_configured_settings(provider, comfyui, tmp_path):
    provider.check_available()
    result = provider.generate(request(tmp_path))
    assert validate_image(result.path) == (512, 768)
    workflow = comfyui.prompts[0]
    assert workflow["latent"]["inputs"] == {"width": 512, "height": 768, "batch_size": 1}
    sampler = workflow["sampler"]["inputs"]
    assert (sampler["seed"], sampler["steps"], sampler["sampler_name"]) == (5, provider.settings.steps, provider.settings.sampler)
    assert workflow["checkpoint"]["inputs"]["ckpt_name"] == CHECKPOINT
    assert workflow["positive"]["inputs"]["text"] == "shiva" and not [k for k in workflow if k.startswith("_")]
    assert result.meta["character_conditioning"] == "prompt only"


def test_problems_are_explained_before_production(provider, comfyui, tmp_path):
    comfyui.nodes["CheckpointLoaderSimple"] = ("ckpt_name", ["other.safetensors"])
    with pytest.raises(ProviderUnavailableError, match=r"does not have the checkpoint .* Installed: other\.safetensors"):
        provider.check_available()
    offline = ComfyUIImageProvider(make_settings(tmp_path, COMFYUI_URL="http://127.0.0.1:9").comfyui)
    with pytest.raises(ProviderUnavailableError, match="ComfyUI is not running at http://127.0.0.1:9"):
        offline.check_available()


def test_z_image_uses_its_three_files(comfyui, tmp_path):
    settings = make_settings(tmp_path, COMFYUI_URL=comfyui.url, COMFYUI_MODEL="z_image").comfyui
    provider = ComfyUIImageProvider(settings)
    comfyui.nodes.update({"UNETLoader": ("unet_name", [settings.unet]), "CLIPLoader": ("clip_name", ["other.safetensors"]),
                          "VAELoader": ("vae_name", [settings.vae])})
    with pytest.raises(ProviderUnavailableError, match="does not have the text encoder .* ComfyUI/models/text_encoders"):
        provider.check_available()
    comfyui.nodes["CLIPLoader"] = ("clip_name", [settings.text_encoder])
    provider.check_available()
    for reference in (False, True):
        result = provider.generate(request(tmp_path, width=576, height=1024, is_character_reference=reference))
        assert validate_image(result.path) == (576, 1024) and result.meta["model"] == settings.unet
        workflow = comfyui.prompts[-1]
        assert workflow["unet"]["inputs"]["unet_name"] == settings.unet and workflow["sampler"]["inputs"]["steps"] == 8
        assert "checkpoint" not in workflow


def test_unknown_model_name_is_explained(tmp_path):
    with pytest.raises(InputError, match="COMFYUI_MODEL is 'flux'. Use one of: z_image, sdxl_lightning, sd15"):
        make_settings(tmp_path, COMFYUI_MODEL="flux")


def test_character_references_are_used_only_when_ipadapter_is_installed(provider, comfyui, tmp_path):
    (tmp_path / "shiva").mkdir()
    reference = tmp_path / "shiva" / "comfyui.png"
    reference.write_bytes(picture_bytes())
    provider.generate(request(tmp_path, reference_images=[reference]))
    assert comfyui.uploads == [] and "ip_loader" not in comfyui.prompts[-1]

    comfyui.nodes.update(IPADAPTER)
    provider.check_available()
    result = provider.generate(request(tmp_path, reference_images=[reference, reference]))
    workflow = comfyui.prompts[-1]
    assert result.meta["character_conditioning"] == "reference image (IPAdapter)" and comfyui.uploads
    assert workflow["sampler"]["inputs"]["model"] == ["ip_apply_1", 0]
    assert workflow["ip_apply_1"]["inputs"]["model"] == ["ip_apply_0", 0]
    provider.generate(request(tmp_path, reference_images=[reference], is_character_reference=True))
    assert "ip_loader" not in comfyui.prompts[-1], "a reference must not be steered by an older reference"


def test_failures_are_classified(provider, comfyui, tmp_path):
    comfyui.failures = ["reject", "error", "oom", "drop"]
    with pytest.raises(ComfyUIError, match=r"KSampler: Value not in list \(sampler_name\)"):
        provider.generate(request(tmp_path))
    with pytest.raises(ComfyUIError, match="KSampler: bad tensor"):
        provider.generate(request(tmp_path))
    with pytest.raises(ComfyUIOutOfMemoryError, match="--lowvram"):
        provider.generate(request(tmp_path))
    assert "POST /free" in comfyui.calls
    with pytest.raises(TransientError):
        provider.generate(request(tmp_path))


def test_timeout_and_cancel_stop_the_server_too(comfyui):
    client = ComfyUIClient(comfyui.url, 0.01)
    workflow = {"latent": {"inputs": {"width": 8, "height": 8}}, "sampler": {"inputs": {"seed": 1}}}
    comfyui.failures = ["hang", "hang"]
    with pytest.raises(ComfyUIError, match="did not finish"):
        client.wait(client.submit(workflow), timeout=0.05)
    assert "POST /interrupt" in comfyui.calls and comfyui.running == []

    def cancel():
        raise JobCancelledError

    prompt_id = client.submit(workflow)
    with pytest.raises(JobCancelledError):
        client.wait(prompt_id, 5, cancel)
    assert comfyui.running == []


def test_lost_connection_is_noticed(comfyui):
    client = ComfyUIClient(comfyui.url, 0.01)
    comfyui.failures = ["hang"]
    prompt_id = client.submit({"latent": {"inputs": {"width": 8, "height": 8}}, "sampler": {"inputs": {"seed": 1}}})
    client.url = "http://127.0.0.1:9"
    started = time.monotonic()
    with pytest.raises(TransientError):
        client.wait(prompt_id, 30)
    assert time.monotonic() - started < 5


def test_production_with_comfyui_retries_and_reports_ai_images(comfyui, tmp_path, shiva_config):
    app = build_app(make_settings(tmp_path, COMFYUI_URL=comfyui.url))
    job = app.orchestrator.create_job(shiva_config.model_copy(update={"image_provider": "comfyui"}))
    app.orchestrator.generate_story(job.job_id)
    app.orchestrator.approve_story(job.job_id)
    app.orchestrator.run(job.job_id, until=JobStatus.CHARACTER_GENERATION)
    comfyui.failures = ["", "blank", "oom", "", "drop"]
    job = app.orchestrator.run(job.job_id, until=JobStatus.IMAGE_GENERATION)
    assert job.error is None
    images = app.db.list_assets(job.job_id, AssetKind.IMAGE)
    assert {a.provider for a in images} == {"comfyui"} and not any(a.is_placeholder for a in images)
    assert not any("placeholder" in w for w in job.warnings)
    assert app.orchestrator.quality.provenance(job)["ai_generated_images"] == len(images)
