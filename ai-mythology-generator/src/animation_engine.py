"""Turns scene images into moving clips, falling back to FFmpeg when AI video cannot run."""

import logging
from collections.abc import Callable
from pathlib import Path

from providers.base import AnimationProvider, AnimationRequest
from src.assets import AssetStore, fingerprint
from src.errors import AppError, JobCancelledError, MediaError
from src.ffmpeg_utils import probe
from src.models import Asset, AssetKind, JobConfig, Scene
from src.style import load_prompt

logger = logging.getLogger(__name__)


def validate_clip(path: Path, width: int, height: int, frames: int, fps: int) -> None:
    info = probe(path)
    if (info.width, info.height) != (width, height):
        raise MediaError(f"{path.name} is {info.width}x{info.height} instead of {width}x{height}.")
    if info.frames is not None and info.frames < frames:
        raise MediaError(f"{path.name} has {info.frames} frames instead of {frames}.")
    if info.fps is None or abs(info.fps - fps) > 0.01:
        raise MediaError(f"{path.name} runs at {info.fps} FPS instead of {fps}.")


class AnimationEngine:
    def __init__(self, store: AssetStore, default: AnimationProvider, optional: dict[str, AnimationProvider]):
        self.store = store
        self.default = default
        self.optional = optional
        self.motion_prompt = load_prompt("animation_prompt")

    def choose_provider(self, config: JobConfig) -> tuple[AnimationProvider, str | None]:
        """The provider to use, plus the reason when the requested one is not available."""
        requested = self.optional.get(config.animation_mode)
        if requested is None:
            return self.default, None
        try:
            requested.check_available()
            return requested, None
        except AppError as exc:
            return self.default, str(exc)

    def provider_for(self, provider: AnimationProvider, scene: Scene, image: Asset) -> AnimationProvider:
        """The chosen provider, or a camera move for shots it cannot do and for the person's own pictures."""
        if not provider.supports(scene) or (provider.makes_own_pictures and image.provider == "user"):
            return self.default
        return provider

    def animate_scene(self, job_id: str, scene: Scene, image: Asset, frames: int, size: tuple[int, int], fps: int,
                      seed: int, provider: AnimationProvider, on_progress: Callable[[float], None] | None = None,
                      mouth: list[float] | None = None) -> tuple[Asset, str | None]:
        """Return (clip, reason the optional provider was skipped). `mouth` is how loud the visible speaker is, per frame."""
        provider, mouth = self.provider_for(provider, scene, image), mouth or []
        existing = self._reusable(job_id, scene, image, frames, size, fps, provider, mouth)
        if existing:
            return existing, None
        reason = None
        if provider is not self.default:
            try:
                return self._render(job_id, scene, image, frames, size, fps, seed, provider, on_progress, mouth), None
            except JobCancelledError:
                raise
            except AppError as exc:
                reason = str(exc)
                logger.warning("%s failed for %s, using FFmpeg: %s", provider.name, scene.scene_id, exc)
        return self._render(job_id, scene, image, frames, size, fps, seed, self.default, on_progress, mouth), reason

    def prepare(self, job_id: str, shots: list[tuple[Scene, Asset, int, int, list[float]]], size: tuple[int, int], fps: int, provider: AnimationProvider,
                on_progress: Callable[[float], None]) -> None:
        """Let the provider work on all missing clips together. A shot is (scene, picture, frames, seed, mouth)."""
        waiting = [self._request(job_id, scene, image, frames, size, fps, seed, None, mouth) for scene, image, frames, seed, mouth in shots
                   if self.provider_for(provider, scene, image) is provider
                   and not self._reusable(job_id, scene, image, frames, size, fps, provider, mouth)]
        if waiting and provider is not self.default:
            provider.prepare(waiting, on_progress)

    def _key(self, scene: Scene, image: Asset, size: tuple[int, int], fps: int, provider: AnimationProvider, mouth: list[float]) -> str:
        return fingerprint(provider.name, provider.settings_key(), size, fps,
                           *provider.shot_key(scene, (image.fingerprint, image.size), mouth))

    def _reusable(self, job_id, scene, image, frames, size, fps, provider, mouth) -> Asset | None:
        clip = self.store.reusable(job_id, AssetKind.CLIP, scene.scene_id, self._key(scene, image, size, fps, provider, mouth))
        return clip if clip and clip.meta.get("frames", 0) >= frames else None

    def _request(self, job_id, scene, image, frames, size, fps, seed, on_progress, mouth) -> AnimationRequest:
        prompt = self.motion_prompt.substitute(
            visual_description=scene.visual_description, animation_instructions=scene.animation_instructions,
            camera_movement=scene.camera_movement.replace("_", " "))
        return AnimationRequest(
            image_path=self.store.absolute(image), output_path=self.store.directory("clips", job_id) / f"{scene.scene_id}.mp4", frames=frames, fps=fps, width=size[0],
            height=size[1], movement=scene.camera_movement, motion_prompt=prompt,
            negative_prompt=scene.negative_prompt, seed=seed, on_progress=on_progress, shot=scene, mouth=mouth)

    def _render(self, job_id, scene, image, frames, size, fps, seed, provider, on_progress, mouth) -> Asset:
        request = self._request(job_id, scene, image, frames, size, fps, seed, on_progress, mouth)
        path, result = request.output_path, provider.animate(request)
        validate_clip(path, *size, frames, fps)
        return self.store.register(job_id, AssetKind.CLIP, path, self._key(scene, image, size, fps, provider, mouth),
                                   provider.name, scene.scene_id, image.is_placeholder and not provider.makes_own_pictures,
                                   {**result.meta, "frames": frames})
