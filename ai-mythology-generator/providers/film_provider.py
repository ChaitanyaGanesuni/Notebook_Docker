"""Realistic pictures and moving clips, made on this computer by `studio/realistic.py` (Z-Image Turbo and Wan 2.2 5B Turbo).

Works without a graphics card, slowly: about 5 minutes for a picture and 7 for a two-second clip on four cores with
bfloat16 support. Every result is kept in a cache under its own description, so nothing is ever made twice.
"""

import hashlib
import json
import logging
import shutil
import tempfile
from collections.abc import Callable
from pathlib import Path

from providers.base import (
    AnimationProvider,
    AnimationRequest,
    AnimationResult,
    ImageProvider,
    ImageRequest,
    ImageResult,
)
from src.assets import fingerprint
from src.config import PROJECT_ROOT, FilmSettings
from src.errors import ProviderUnavailableError
from src.ffmpeg_utils import run_ffmpeg
from src.hardware import detect_hardware
from src.models import Scene
from src.subprocess_tools import run_tool

logger = logging.getLogger(__name__)
SCRIPT = PROJECT_ROOT / "studio" / "realistic.py"
SOURCE_FPS = 24
BACKWARDS = "backwards: "  # a movement that starts like this is filmed as described and then played in reverse
OPPOSITE = {a: b for pair in (("zoom_in", "zoom_out"), ("pan_left", "pan_right"), ("tilt_up", "tilt_down")) for a, b in (pair, pair[::-1])}
MAX_SLOWDOWN = 1.6
Progress = Callable[[float], None]
# (share of the time, program phase)
PICTURE_PHASES = ((0.06, "picture-text"), (0.90, "picture-draw"), (0.04, "picture-decode"))
MOTION_PHASES = ((0.04, "motion-text"), (0.86, "motion-draw"), (0.10, "motion-decode"))


class FilmStudio:
    """Finds ComfyUI, its Python and the models, and runs one batch at a time."""

    def __init__(self, settings: FilmSettings, cache: Path):
        self.settings = settings
        self.cache = cache

    @property
    def comfyui(self) -> Path:
        return Path(self.settings.comfyui_dir).expanduser()

    @property
    def python(self) -> Path:
        if self.settings.python:
            return Path(self.settings.python).expanduser()
        choices = [self.comfyui / folder / inside for folder in (".venv", "venv", "../python_embeded", "../env") for inside in ("bin/python", "Scripts/python.exe", "python.exe")]
        return next((p for p in choices if p.is_file()), Path("python"))

    def check(self, motion: bool) -> None:
        s = self.settings
        if not s.comfyui_dir:
            raise ProviderUnavailableError("The realistic look needs ComfyUI. Install it and set FILM_COMFYUI_DIR in .env; see docs/realistic_look.md.")
        if not (self.comfyui / "comfy" / "sd.py").is_file():
            raise ProviderUnavailableError(f"FILM_COMFYUI_DIR points to {self.comfyui}, but ComfyUI is not there.")
        models = s.motion if motion else s.picture
        files = (("diffusion_models", models.model), ("text_encoders", models.text_encoder), ("vae", models.vae))
        missing = [f"models/{folder}/{name}" for folder, name in files if not (self.comfyui / "models" / folder / name).is_file()]
        if missing:
            raise ProviderUnavailableError("ComfyUI is missing " + ", ".join(missing) + ". The download links are in docs/realistic_look.md.")
        memory = detect_hardware().ram_total_mb
        if memory < s.min_ram_mb:
            raise ProviderUnavailableError(f"The realistic look needs {s.min_ram_mb // 1000} GB of memory; this computer has {memory / 1000:.0f} GB.")

    def make(self, motion: bool, items: list[dict], on_progress: Progress) -> None:
        """Make every item that is not in the cache yet. An item has "text", "seed", "output" and, for motion, "image" and "frames"."""
        waiting = {i["output"]: i for i in items if not Path(i["output"]).exists()}
        if not waiting:
            return
        self.cache.mkdir(parents=True, exist_ok=True)
        models = self.settings.motion if motion else self.settings.picture
        for item in waiting.values():
            item["text_file"] = str(self.cache / f"{fingerprint(models.text_encoder, item['text'])}.text")
            item["latent_file"] = str(Path(item["output"]).with_suffix(".latent"))
        job = {**models.model_dump(), "comfyui": str(self.comfyui.resolve()), "cpu": self.settings.device == "cpu", "items": list(waiting.values())}
        before = 0.0
        with tempfile.TemporaryDirectory(prefix="film_") as folder:
            job_file = Path(folder) / "job.json"
            job_file.write_text(json.dumps(job, ensure_ascii=False), encoding="utf-8")
            for share, phase in MOTION_PHASES if motion else PICTURE_PHASES:
                self._phase(phase, job_file, len(waiting), models.steps, lambda part, a=before, b=share: on_progress(a + b * part))
                before += share
        for item in waiting.values():
            Path(item["text_file"]).unlink(missing_ok=True)

    def _phase(self, phase: str, job_file: Path, count: int, steps: int, on_progress: Progress) -> None:
        done = 0

        def on_line(line: str) -> bool:
            nonlocal done
            word, *rest = line.split(" ")
            if word == "STEP":
                on_progress((done + int(rest[0]) / steps) / count)
            elif word in ("TEXT", "DRAWN", "DONE"):
                done += 1
                on_progress(min(1.0, done / count))
            else:
                return False
            return True

        run_tool("The realistic look", [str(self.python), "-u", str(SCRIPT), phase, str(job_file)], self.settings.timeout_seconds, on_line)


class FilmImageProvider(ImageProvider):
    name = "film"
    uses_character_pictures = False

    def __init__(self, studio: FilmStudio):
        self.studio = studio

    def check_available(self) -> None:
        self.studio.check(motion=False)

    def settings_key(self) -> dict:
        return self.studio.settings.picture.model_dump()

    def output_size(self, target: tuple[int, int]) -> tuple[int, int]:
        return self.studio.settings.picture.width, self.studio.settings.picture.height

    def _item(self, request: ImageRequest) -> dict:
        name = fingerprint(self.settings_key(), request.positive_prompt, request.seed)
        return {"text": request.positive_prompt, "seed": request.seed, "output": str(self.studio.cache / f"{name}.png")}

    def prepare(self, requests: list[ImageRequest], on_progress: Progress) -> None:
        self.studio.make(False, [self._item(r) for r in requests], on_progress)

    def generate(self, request: ImageRequest) -> ImageResult:
        item = self._item(request)
        self.studio.make(False, [item], lambda share: None)
        shutil.copyfile(item["output"], request.output_path)
        return ImageResult(request.output_path, {"method": "AI picture made on this computer", "model": self.studio.settings.picture.model,
                                                 "character_conditioning": "prompt only"})


class FilmAnimationProvider(AnimationProvider):
    name = "film"

    def __init__(self, studio: FilmStudio, motion_style: str = ""):
        self.studio = studio
        self.motion_style = motion_style

    def check_available(self) -> None:
        self.studio.check(motion=True)

    def settings_key(self) -> dict:
        return {**self.studio.settings.motion.model_dump(), "style": self.motion_style}

    def shot_key(self, shot: Scene, picture: tuple, mouth: list[float]) -> tuple:
        return (*picture, shot.animation_instructions, shot.camera_movement, shot.motion_style)

    def _item(self, request: AnimationRequest) -> dict:
        moves = request.shot.animation_instructions or "lively natural movements, wind in hair and cloth, drifting dust"
        movement = request.movement
        if moves.startswith(BACKWARDS):  # the camera, too, has to move the other way so that it is right in the end
            moves, movement = moves.removeprefix(BACKWARDS), OPPOSITE.get(movement, movement)
        camera = "The camera " + {"zoom_in": "pushes in", "zoom_out": "pulls back", "pan_left": "pans left", "pan_right": "pans right",
                                  "tilt_up": "rises", "tilt_down": "tilts down", "drift": "is handheld and drifts slightly"}[movement]
        style = request.shot.motion_style or self.motion_style
        text = f"{moves[0].upper()}{moves[1:]}. {camera}. {style}".strip()
        frames = self._source_frames(request.frames / request.fps)
        name = fingerprint({**self.settings_key(), "style": style}, text, request.seed, frames, hashlib.sha256(request.image_path.read_bytes()).hexdigest())
        return {"text": text, "seed": request.seed, "image": str(request.image_path), "frames": frames, "output": str(self.studio.cache / f"{name}.mp4")}

    def _source_frames(self, seconds: float) -> int:
        """Frames to draw for a shot, in the 4n+1 steps the model works in: enough to play at natural speed, up to the longest clip."""
        steps = max(4, -(-round(seconds * SOURCE_FPS) // 4))
        return min(4 * steps + 1, self.studio.settings.motion.frames)

    def prepare(self, requests: list[AnimationRequest], on_progress: Progress) -> None:
        self.studio.make(True, [self._item(r) for r in requests], on_progress)

    def animate(self, request: AnimationRequest) -> AnimationResult:
        item = self._item(request)
        self.studio.make(True, [item], request.on_progress or (lambda share: None))
        frames = item["frames"]
        slowdown = min(MAX_SLOWDOWN, max(1.0, request.frames / request.fps * SOURCE_FPS / (frames - 1)))
        size = f"{request.width}:{request.height}"
        reverse = "reverse," if request.shot.animation_instructions.startswith(BACKWARDS) else ""
        run_ffmpeg(["-i", item["output"], "-vf",
                    f"{reverse}setpts={slowdown:.5f}*PTS,minterpolate=fps={request.fps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1:scd=none,"
                    f"scale={size}:force_original_aspect_ratio=increase:flags=lanczos,crop={size},unsharp=5:5:0.7:3:3:0,"
                    "tpad=stop_mode=clone:stop_duration=3,format=yuv420p",
                    "-frames:v", request.frames, "-r", request.fps, "-an", "-c:v", "libx264", "-crf", request.crf, "-preset", "veryfast", request.output_path])
        if request.on_progress:
            request.on_progress(1.0)
        return AnimationResult(request.output_path, {"method": "AI motion made on this computer", "model": self.studio.settings.motion.model,
                                                     "source_frames": frames, "slowed": round(slowdown, 2)})
