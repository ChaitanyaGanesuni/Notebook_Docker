"""Optional image-to-video with Wan 2.1 through ComfyUI.

Used only when it is switched on, every model is present, the machine is large enough and a test render has
succeeded on this exact setup. Anything else falls back to FFmpeg camera moves.
"""

import json
import logging
import tempfile
import time
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

from PIL import Image

from providers.base import AnimationProvider, AnimationRequest, AnimationResult
from src.assets import fingerprint
from src.comfyui_client import ComfyUIClient, load_workflow, output_images
from src.config import PROJECT_ROOT, WanSettings
from src.errors import AppError, MediaError, ProviderUnavailableError
from src.ffmpeg_utils import run_ffmpeg
from src.hardware import detect_hardware

logger = logging.getLogger(__name__)
WORKFLOW = PROJECT_ROOT / "workflows" / "wan_image_to_video.json"
TEST_FRAMES = 5
MAX_SLOWDOWN = 1.6


class WanAnimationProvider(AnimationProvider):
    name = "wan"

    def __init__(self, settings: WanSettings, client: ComfyUIClient, reports_dir: Path):
        self.settings = settings
        self.client = client
        self.test_report = reports_dir / "wan_hardware_test.json"

    # --- eligibility ------------------------------------------------------------------------------------

    def requirements(self) -> list[tuple[str, bool, str]]:
        """(requirement, met, explanation) for everything Wan needs, cheapest checks first."""
        s = self.settings
        results = [("Enabled in settings", s.enabled, "Set ENABLE_WAN_ANIMATION=true in .env")]
        try:
            gpu = self.client.gpu()
        except ProviderUnavailableError as exc:
            return [*results, ("ComfyUI running", False, str(exc))]
        results.append(("ComfyUI running", True, self.client.url))
        vram = gpu.vram_total_mb if gpu else 0
        results.append(("Graphics card", vram >= s.min_vram_mb,
                        f"{gpu.name}, {vram} MB; needs {s.min_vram_mb} MB" if gpu else "ComfyUI is running without an NVIDIA GPU"))
        ram = detect_hardware().ram_total_mb
        results.append(("System memory", ram >= s.min_ram_mb, f"{ram} MB; needs {s.min_ram_mb} MB"))
        loader, field, model = (("UnetLoaderGGUF", "unet_name", s.unet_gguf) if s.unet_gguf else ("UNETLoader", "unet_name", s.unet))
        needed = [("Wan video node", "WanFunInpaintToVideo", None, None), ("Video model", loader, field, model),
                  ("Text encoder", "CLIPLoader", "clip_name", s.text_encoder), ("VAE", "VAELoader", "vae_name", s.vae),
                  ("Image encoder", "CLIPVisionLoader", "clip_name", s.clip_vision)]
        for label, node, name, file in needed:
            if file is None:
                results.append((label, self.client.node_info(node) is not None, f"ComfyUI node {node}"))
            else:
                results.append((label, file in self.client.choices(node, name), f"{file} (loaded by {node})"))
        return results

    def _setup_key(self) -> str:
        """Changes when the card, models or render size change, which makes an old test result invalid."""
        gpu = self.client.gpu()
        return fingerprint(gpu.name if gpu else None, gpu.vram_total_mb if gpu else 0, self.settings.model_dump(exclude={"enabled"}),
                           WORKFLOW.read_text(encoding="utf-8"))

    def hardware_test_passed(self) -> bool:
        try:
            report = json.loads(self.test_report.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return False
        return bool(report.get("passed")) and report.get("setup") == self._setup_key()

    def check_available(self) -> None:
        for label, met, explanation in self.requirements():
            if not met:
                raise ProviderUnavailableError(f"{label}: {explanation}")
        if not self.hardware_test_passed():
            raise ProviderUnavailableError("No successful hardware test for this setup. Run: python -m src.main wan-test")

    def run_hardware_test(self) -> dict:
        """Render a few real frames and record whether it worked and how long it took."""
        for label, met, explanation in self.requirements():
            if not met:
                raise ProviderUnavailableError(f"{label}: {explanation}")
        started, error, frames = time.monotonic(), None, 0
        with tempfile.TemporaryDirectory() as folder:
            image = Path(folder) / "wan_test.png"
            Image.linear_gradient("L").resize((self.settings.width, self.settings.height)).convert("RGB").save(image)
            try:
                frames = len(self._render_frames(image, Path(folder), "gentle light moving over a temple wall", "", 1, TEST_FRAMES))
            except AppError as exc:
                error = str(exc)
        report = {
            "passed": error is None and frames == TEST_FRAMES, "error": error, "frames": frames, "setup": self._setup_key(),
            "seconds": round(time.monotonic() - started, 1), "tested_at": datetime.now(UTC).isoformat(),
            "size": [self.settings.width, self.settings.height],
        }
        self.test_report.parent.mkdir(parents=True, exist_ok=True)
        self.test_report.write_text(json.dumps(report, indent=2), encoding="utf-8")
        return report

    # --- rendering ----------------------------------------------------------------------------------------

    def settings_key(self) -> dict:
        return self.settings.model_dump(exclude={"enabled", "timeout_seconds", "min_vram_mb", "min_ram_mb"})

    def build_workflow(self, image_name: str, prompt: str, negative: str, seed: int, frames: int) -> dict:
        s = self.settings
        workflow = load_workflow(WORKFLOW, {
            "unet": s.unet, "text_encoder": s.text_encoder, "vae": s.vae, "clip_vision": s.clip_vision, "image": image_name,
            "positive": prompt, "negative": negative, "width": s.width, "height": s.height, "frames": frames, "seed": seed,
            "steps": s.steps, "cfg": s.cfg})
        if s.unet_gguf:
            workflow["unet"] = {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": s.unet_gguf}}
        return workflow

    def _render_frames(self, image: Path, folder: Path, prompt: str, negative: str, seed: int, frames: int,
                       on_progress: Callable[[float], None] | None = None) -> list[Path]:
        self.client.free_memory()  # the image model and Wan do not fit in 4 GB together
        name = self.client.upload_image(image, f"mythology_wan_{fingerprint(str(image), seed)}.png")
        prompt_id = self.client.submit(self.build_workflow(name, prompt, negative, seed, frames))
        started = time.monotonic()

        def poll() -> None:
            if on_progress:  # ComfyUI's history has no percentage, so ease towards 90% over the time allowed
                elapsed = time.monotonic() - started
                on_progress(0.9 * elapsed / (elapsed + self.settings.timeout_seconds / 6))

        images = output_images(self.client.wait(prompt_id, self.settings.timeout_seconds, poll), "save")
        paths = []
        for index, entry in enumerate(images):
            path = folder / f"frame_{index:04d}.png"
            self.client.download(entry, path)
            paths.append(path)
        return paths

    def animate(self, request: AnimationRequest) -> AnimationResult:
        s = self.settings
        with tempfile.TemporaryDirectory() as folder_name:
            folder = Path(folder_name)
            source = folder / "source.png"
            run_ffmpeg(["-i", request.image_path, "-vf",
                        f"scale={s.width}:{s.height}:force_original_aspect_ratio=increase:flags=lanczos,crop={s.width}:{s.height}",
                        "-frames:v", 1, source])
            frames = self._render_frames(source, folder, request.motion_prompt, request.negative_prompt, request.seed, s.frames,
                                         request.on_progress)
            if len(frames) < s.frames:
                raise MediaError(f"Wan returned {len(frames)} frames instead of {s.frames}.")
            method = self._extend(folder, len(frames), request)
        if request.on_progress:
            request.on_progress(1.0)
        return AnimationResult(request.output_path, {"model": s.unet_gguf or s.unet, "source_frames": s.frames, "extension": method})

    def _extend(self, folder: Path, count: int, request: AnimationRequest) -> str:
        """Fit a short Wan clip to the scene: slow it down a little, then play it back and forth if still short."""
        needed = request.frames / request.fps
        native = count / self.settings.source_fps
        slowdown = min(MAX_SLOWDOWN, max(1.0, needed / native))
        size = f"{request.width}:{request.height}"
        steps = [f"setpts={slowdown:.5f}*PTS"]
        method = f"slowed {slowdown:.2f}x"
        if native * slowdown < needed - 1 / request.fps:
            loop = 2 * count - 2  # forward then backward without repeating the end frames
            steps = [f"split[a][b];[b]reverse,trim=start_frame=1:end_frame={count - 1},setpts=PTS-STARTPTS[r];"
                     f"[a][r]concat=n=2:v=1:a=0,loop=-1:{loop}:0,setpts={slowdown:.5f}*N/{self.settings.source_fps}/TB"]
            method += ", played back and forth"
        graph = ",".join([*steps, f"minterpolate=fps={request.fps}:mi_mode=blend",
                          f"scale={size}:force_original_aspect_ratio=increase:flags=lanczos", f"crop={size}", "unsharp=5:5:0.6:3:3:0",
                          "tpad=stop_mode=clone:stop_duration=2", "format=yuv420p"])
        run_ffmpeg(["-framerate", self.settings.source_fps, "-i", folder / "frame_%04d.png", "-filter_complex", graph,
                    "-frames:v", request.frames, "-r", request.fps, "-c:v", "libx264", "-crf", request.crf, "-preset", "veryfast",
                    request.output_path])
        return method
