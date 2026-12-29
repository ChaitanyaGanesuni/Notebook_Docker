"""Creates one checked image per scene through whichever provider is selected."""

import hashlib
import io
import logging
from collections.abc import Callable
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from providers.base import ImageProvider, ImageRequest
from src.assets import AssetStore, fingerprint
from src.errors import InputError, MediaError, TransientError
from src.models import Asset, AssetKind, CharacterProfile, JobConfig, Scene

logger = logging.getLogger(__name__)

MIN_SIDE = 256
MAX_PIXELS = 50_000_000


def validate_image(path: Path) -> tuple[int, int]:
    """Check that a file is a complete picture and not a blank frame. Returns its size."""
    try:
        with Image.open(path) as image:
            image.load()
            size = image.size
            sample = np.asarray(image.convert("L").resize((64, 64)), np.float32)
    except (OSError, UnidentifiedImageError) as exc:
        raise TransientError(f"{path.name} is not a complete image.") from exc
    if min(size) < MIN_SIDE:
        raise MediaError(f"{path.name} is only {size[0]}x{size[1]}; the smallest side must be {MIN_SIDE} px.")
    if sample.std() < 2.0:
        raise TransientError(
            f"{path.name} is a blank image. On GTX 16-series cards this usually means half precision is failing: "
            "start ComfyUI with --force-fp32 --fp32-vae.")
    return size


def import_image(data: bytes, path: Path) -> None:
    """Store an uploaded picture as a clean RGB PNG."""
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.width * image.height > MAX_PIXELS:
                raise InputError("That picture is too large. Use one below 50 megapixels.")
            picture = ImageOps.exif_transpose(image).convert("RGB")
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as exc:
        raise InputError("That file is not a picture this app can read. Use PNG, JPEG or WebP.") from exc
    if min(picture.size) < MIN_SIDE:
        raise InputError(f"That picture is too small. The smallest side must be at least {MIN_SIDE} px.")
    picture.save(path)


class ImageEngine:
    def __init__(self, store: AssetStore, providers: dict[str, ImageProvider]):
        self.store = store
        self.providers = providers

    def provider(self, config: JobConfig) -> ImageProvider:
        return self.providers[config.image_provider]

    def provider_for(self, config: JobConfig, scene: Scene) -> ImageProvider:
        """The chosen provider, or drawings for a shot it has nothing for."""
        provider = self.provider(config)
        return provider if provider.supports(scene) else self.providers["mock"]

    def _request(self, job_id: str, scene: Scene, seed: int, config: JobConfig, target: tuple[int, int], characters: list[CharacterProfile],
                 references: list[Path]) -> tuple[ImageProvider, str, ImageRequest]:
        """(who makes this picture, its fingerprint, the order)"""
        provider = self.provider_for(config, scene)
        width, height = provider.output_size(target)
        key = fingerprint(provider.name, provider.settings_key(), width, height,
                          *provider.shot_key(scene, seed, config.visual_style, characters, references))
        return provider, key, ImageRequest(
            output_path=self.store.directory("images", job_id) / f"{scene.scene_id}.png", positive_prompt=scene.positive_prompt,
            negative_prompt=scene.negative_prompt, seed=seed, width=width, height=height, environment=scene.environment, lighting=scene.lighting,
            camera_angle=scene.camera_angle, visual_style=config.visual_style, characters=characters, reference_images=references, shot=scene)

    def prepare(self, job_id: str, shots: list[tuple[Scene, int, list[CharacterProfile], list[Path]]], config: JobConfig, target: tuple[int, int],
                on_progress: Callable[[float], None]) -> None:
        """Let the provider work on all missing pictures together."""
        waiting = []
        for scene, seed, characters, references in shots:
            existing = self.store.get(job_id, AssetKind.IMAGE, scene.scene_id)
            provider, key, request = self._request(job_id, scene, seed, config, target, characters, references)
            if provider is self.provider(config) and not (existing and existing.provider == "user") \
                    and not self.store.reusable(job_id, AssetKind.IMAGE, scene.scene_id, key):
                waiting.append(request)
        if waiting:
            self.provider(config).prepare(waiting, on_progress)

    def generate_scene(self, job_id: str, scene: Scene, seed: int, config: JobConfig, target: tuple[int, int],
                       characters: list[CharacterProfile], references: list[Path]) -> tuple[Asset, bool]:
        """Return (image, whether it was generated now). Uploaded pictures always win over generated ones."""
        existing = self.store.get(job_id, AssetKind.IMAGE, scene.scene_id)
        if existing and existing.provider == "user":
            return existing, False
        provider, key, request = self._request(job_id, scene, seed, config, target, characters, references)
        reusable = self.store.reusable(job_id, AssetKind.IMAGE, scene.scene_id, key)
        if reusable:
            return reusable, False
        path = request.output_path
        result = provider.generate(request)
        size = validate_image(path)
        asset = self.store.register(job_id, AssetKind.IMAGE, path, key, provider.name, scene.scene_id,
                                    provider.is_placeholder, {**result.meta, "size": list(size), "seed": seed})
        return asset, True

    def use_uploaded(self, job_id: str, scene_id: str, data: bytes) -> Asset:
        path = self.store.directory("images", job_id) / f"{scene_id}.png"
        import_image(data, path)
        size = validate_image(path)
        return self.store.register(job_id, AssetKind.IMAGE, path, fingerprint("user", hashlib.sha256(data).hexdigest()), "user", scene_id,
                                   meta={"size": list(size), "method": "provided by the user"})

    def remove_uploaded(self, job_id: str, scene_id: str) -> None:
        self.store.db.delete_asset(job_id, AssetKind.IMAGE, scene_id)
