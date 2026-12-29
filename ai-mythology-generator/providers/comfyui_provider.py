"""Image generation with Stable Diffusion 1.5 on a ComfyUI server."""

import hashlib
import logging

from providers.base import ImageProvider, ImageRequest, ImageResult
from src.comfyui_client import ComfyUIClient, ComfyUIOutOfMemoryError, load_workflow, output_images
from src.config import PROJECT_ROOT, ComfyUISettings
from src.errors import AppError, ProviderUnavailableError

logger = logging.getLogger(__name__)
WORKFLOWS = PROJECT_ROOT / "workflows"


class ComfyUIImageProvider(ImageProvider):
    """One image at a time, so a 4 GB card only ever holds one batch.

    When the IPAdapter nodes are installed, a character's reference image steers the scene. Without them only the
    prompt keeps characters alike, which is noticeably weaker; each image records which of the two was used.
    """

    name = "comfyui"

    def __init__(self, settings: ComfyUISettings, client: ComfyUIClient | None = None):
        self.settings = settings
        self.client = client or ComfyUIClient(settings.url, settings.poll_seconds)
        self._reference_support: bool | None = None

    def check_available(self) -> None:
        self.client.system_stats()
        self._reference_support = None  # look again: nodes may have been installed since
        for label, folder, node, field, file in self._files():
            available = self.client.choices(node, field)
            if file not in available:
                raise ProviderUnavailableError(
                    f"ComfyUI does not have the {label} '{file}'. Put it in ComfyUI/models/{folder}, or choose another model with "
                    f"COMFYUI_MODEL in .env. Installed: {', '.join(available) or 'none'}.")

    def _files(self) -> list[tuple[str, str, str, str, str]]:
        """(what it is, ComfyUI folder, node that loads it, node input, file name)"""
        s = self.settings
        if s.workflow == "z_image":
            return [("image model", "diffusion_models", "UNETLoader", "unet_name", s.unet),
                    ("text encoder", "text_encoders", "CLIPLoader", "clip_name", s.text_encoder),
                    ("VAE", "vae", "VAELoader", "vae_name", s.vae)]
        return [("checkpoint", "checkpoints", "CheckpointLoaderSimple", "ckpt_name", s.checkpoint)]

    @property
    def supports_references(self) -> bool:
        """True when the IPAdapter nodes and an SD 1.5 IPAdapter model are installed. No such add-on exists for the other models here."""
        if self.settings.model != "sd15":
            return False
        if self._reference_support is None:
            nodes = all(self.client.node_info(n) for n in ("IPAdapterUnifiedLoader", "IPAdapterAdvanced"))
            models = self.client.choices("IPAdapterModelLoader", "ipadapter_file") if nodes else []
            self._reference_support = any("sd15" in m.lower() for m in models)
        return self._reference_support

    def settings_key(self) -> dict:
        s = self.settings
        key = s.model_dump(include={"model", "checkpoint", "unet", "text_encoder", "vae", "shift", "steps", "cfg", "sampler", "scheduler", "reference_weight"})
        return {**key, "references": self.supports_references}

    def output_size(self, target: tuple[int, int]) -> tuple[int, int]:
        return self.settings.width, self.settings.height

    def build_workflow(self, request: ImageRequest, reference_names: list[str]) -> dict:
        s = self.settings
        template = "z_image_generation" if s.workflow == "z_image" else \
            "character_generation" if request.is_character_reference else "scene_generation"
        workflow = load_workflow(WORKFLOWS / f"{template}.json", {
            "checkpoint": s.checkpoint, "unet": s.unet, "text_encoder": s.text_encoder, "vae": s.vae, "shift": s.shift, "positive": request.positive_prompt, "negative": request.negative_prompt,
            "width": request.width, "height": request.height, "seed": request.seed, "steps": s.steps, "cfg": s.cfg,
            "sampler": s.sampler, "scheduler": s.scheduler})
        if reference_names:
            workflow["ip_loader"] = {"class_type": "IPAdapterUnifiedLoader",
                                     "inputs": {"model": ["checkpoint", 0], "preset": "STANDARD (medium strength)"}}
            model = ["ip_loader", 0]
            weight = s.reference_weight / len(reference_names) ** 0.5  # several full-strength references fight each other
            for index, name in enumerate(reference_names):
                workflow[f"reference_{index}"] = {"class_type": "LoadImage", "inputs": {"image": name}}
                workflow[f"ip_apply_{index}"] = {"class_type": "IPAdapterAdvanced", "inputs": {
                    "model": model, "ipadapter": ["ip_loader", 1], "image": [f"reference_{index}", 0],
                    "weight": round(weight, 2), "weight_type": "linear", "combine_embeds": "concat", "start_at": 0.0,
                    "end_at": 0.8, "embeds_scaling": "V only"}}
                model = [f"ip_apply_{index}", 0]
            workflow["sampler"]["inputs"]["model"] = model
        return workflow

    def generate(self, request: ImageRequest) -> ImageResult:
        names = []
        if request.reference_images and not request.is_character_reference and self.supports_references:
            for path in request.reference_images[:2]:  # more than two references blur together on SD 1.5
                digest = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
                names.append(self.client.upload_image(path, f"mythology_{path.parent.name}_{digest}.png"))
        prompt_id = self.client.submit(self.build_workflow(request, names))
        try:
            outputs = self.client.wait(prompt_id, self.settings.timeout_seconds)
        except ComfyUIOutOfMemoryError:
            self.release()  # start the retry with an empty card
            raise
        self.client.download(output_images(outputs, "save")[0], request.output_path)
        return ImageResult(request.output_path, {
            "method": "AI image through ComfyUI", "model": self.settings.unet or self.settings.checkpoint,
            "character_conditioning": "reference image (IPAdapter)" if names else "prompt only"})

    def release(self) -> None:
        try:
            self.client.free_memory()
        except AppError as exc:
            logger.warning("Could not free ComfyUI memory: %s", exc)
