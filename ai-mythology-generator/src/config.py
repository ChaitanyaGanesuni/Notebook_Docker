"""Settings: config/settings.yaml, overridden by .env and environment variables."""

import os
from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.errors import InputError

PROJECT_ROOT = Path(__file__).resolve().parents[1]

# Environment variable -> dotted settings key
ENV_OVERRIDES = {
    "LOG_LEVEL": "log_level",
    "COMFYUI_URL": "comfyui.url",
    "COMFYUI_MODEL": "comfyui.model",
    "COMFYUI_CHECKPOINT": "comfyui.checkpoint",
    "BLENDER_PATH": "blender.executable",
    "BLENDER_DEVICE": "blender.device",
    "FILM_COMFYUI_DIR": "film.comfyui_dir",
    "FILM_PYTHON": "film.python",
    "FILM_DEVICE": "film.device",
    "STUDIO_VOICE_PYTHON": "studio_voice.python",
    "STUDIO_VOICE_MODEL": "studio_voice.model_dir",
    "ENABLE_WAN_ANIMATION": "wan.enabled",
    "LOCAL_LLM_URL": "local_llm.url",
    "LOCAL_LLM_MODEL": "local_llm.model",
    "PIPER_MODEL_DIR": "paths.piper_models",
}


class _Section(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Defaults(_Section):
    language: str
    duration_seconds: int
    scene_count: int
    image_provider: str
    animation_mode: str
    voice_provider: str
    render_profile: str


class RenderProfile(_Section):
    width: int = Field(gt=0, multiple_of=2)
    height: int = Field(gt=0, multiple_of=2)


class VideoSettings(_Section):
    fps: int = Field(gt=0, le=60)
    crossfade_seconds: float = Field(ge=0, le=2)
    crf: int = Field(ge=0, le=40)
    preset: str
    audio_bitrate: str
    profiles: dict[str, RenderProfile]


class NarrationSettings(_Section):
    lead_seconds: float = Field(ge=0)
    tail_seconds: float = Field(ge=0)
    sentence_gap_seconds: float = Field(ge=0)
    max_speedup: float = Field(ge=1, le=2)


class AudioSettings(_Section):
    sample_rate: int
    loudness_lufs: float
    true_peak_db: float
    music_db: float
    ducking_db: float
    sfx_db: float
    fade_in_seconds: float
    fade_out_seconds: float


class SubtitleSettings(_Section):
    font_file: str
    font_name: str
    font_size: int
    margin_bottom: int
    margin_side: int
    max_chars_per_line: int
    max_lines: int
    outline: float = 6
    moving_font_size: int
    moving_margin_bottom: int
    moving_words: int = Field(ge=1, le=8)
    moving_chars_per_line: int = Field(ge=8, le=30)
    moving_colour: str = Field(pattern=r"^&H[0-9A-F]{8}$")  # ASS order: alpha, blue, green, red


class ComfyUISettings(_Section):
    url: str
    model: str
    workflow: str
    checkpoint: str = ""  # one file holding everything (SD 1.5, SDXL)
    unet: str = ""  # or separate files (Z-Image)
    text_encoder: str = ""
    vae: str = ""
    shift: float = 3.0
    width: int = Field(multiple_of=8)
    height: int = Field(multiple_of=8)
    steps: int = Field(ge=1, le=60)
    cfg: float
    sampler: str
    scheduler: str
    timeout_seconds: float
    poll_seconds: float
    reference_weight: float = Field(ge=0, le=1.5)


class BlenderSettings(_Section):
    executable: str
    width: int = Field(gt=0, multiple_of=2)
    height: int = Field(gt=0, multiple_of=2)
    fps: int = Field(ge=5, le=60)
    smooth: bool
    samples: int = Field(ge=1, le=512)
    device: Literal["cpu", "gpu"]
    threads: int = Field(ge=0)
    timeout_seconds: float = Field(gt=0)


class FilmModels(_Section):
    model: str
    text_encoder: str
    vae: str
    shift: float
    steps: int = Field(ge=1, le=60)
    width: int = Field(multiple_of=32)
    height: int = Field(multiple_of=32)


class FilmMotionModels(FilmModels):
    frames: int

    @field_validator("frames")
    @classmethod
    def _wan_frame_count(cls, value: int) -> int:
        if value < 5 or value % 4 != 1:
            raise ValueError("film.motion.frames must be 4n+1 (for example 33, 49, 81)")
        return value


class FilmSettings(_Section):
    comfyui_dir: str
    python: str
    device: Literal["cpu", "gpu"]
    min_ram_mb: int
    timeout_seconds: float = Field(gt=0)
    picture: FilmModels
    motion: FilmMotionModels


class StudioVoiceSettings(_Section):
    python: str
    model_dir: str
    steps: int = Field(ge=4, le=50)
    cfg: float = Field(ge=1, le=5)
    seed: int
    longest_pause_seconds: float = Field(gt=0.16, le=3)
    threads: int = Field(ge=0)
    timeout_seconds: float = Field(gt=0)


class WanSettings(_Section):
    enabled: bool
    min_vram_mb: int
    min_ram_mb: int
    unet: str
    unet_gguf: str
    text_encoder: str
    vae: str
    clip_vision: str
    width: int = Field(multiple_of=16)
    height: int = Field(multiple_of=16)
    frames: int
    source_fps: int
    steps: int
    cfg: float
    timeout_seconds: float

    @field_validator("frames")
    @classmethod
    def _wan_frame_count(cls, value: int) -> int:
        if value < 5 or value % 4 != 1:
            raise ValueError("wan.frames must be 4n+1 (for example 17, 33, 49, 81)")
        return value


class LocalLLMSettings(_Section):
    url: str
    model: str
    timeout_seconds: float


class JobSettings(_Section):
    max_retries: int = Field(ge=0, le=5)
    retry_delay_seconds: float
    heartbeat_seconds: float
    stale_after_seconds: float


class PathSettings(_Section):
    database: str
    output: str
    reports: str
    character_refs: str
    music: str
    sound_effects: str
    piper_models: str
    film_cache: str
    voice_cache: str
    voice_references: str


class Settings(_Section):
    log_level: str
    defaults: Defaults
    video: VideoSettings
    narration: NarrationSettings
    audio: AudioSettings
    subtitles: SubtitleSettings
    comfyui: ComfyUISettings
    blender: BlenderSettings
    film: FilmSettings
    studio_voice: StudioVoiceSettings
    wan: WanSettings
    local_llm: LocalLLMSettings
    jobs: JobSettings
    paths: PathSettings
    # Files the app writes live under data_root; config, prompts and fonts always come from the project.
    data_root: Path = PROJECT_ROOT

    def data_path(self, relative: str) -> Path:
        path = Path(relative)
        return path if path.is_absolute() else self.data_root / path

    @property
    def database(self) -> Path:
        return self.data_path(self.paths.database)

    @property
    def reports_dir(self) -> Path:
        return self.data_path(self.paths.reports)

    def output_dir(self, kind: str, job_id: str) -> Path:
        """output/<kind>/<job_id>, created on demand."""
        directory = self.data_path(self.paths.output) / kind / job_id
        directory.mkdir(parents=True, exist_ok=True)
        return directory

    @property
    def font_path(self) -> Path:
        return PROJECT_ROOT / self.subtitles.font_file


def _read_dotenv(path: Path) -> dict[str, str]:
    if not path.exists():
        return {}
    values = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip("\"'")
    return values


def load_settings(data_root: Path | None = None, env: dict[str, str] | None = None) -> Settings:
    data = yaml.safe_load((PROJECT_ROOT / "config" / "settings.yaml").read_text(encoding="utf-8"))
    merged_env = env if env is not None else {**_read_dotenv(PROJECT_ROOT / ".env"), **os.environ}
    comfyui, models = data["comfyui"], data["comfyui"].pop("models")
    model = merged_env.get("COMFYUI_MODEL") or comfyui["model"]
    if model not in models:
        raise InputError(f"COMFYUI_MODEL is '{model}'. Use one of: {', '.join(models)}.")
    comfyui.update(models[model])
    for variable, dotted in ENV_OVERRIDES.items():
        value = merged_env.get(variable)
        if value is None or value == "":
            continue
        target = data
        *parents, leaf = dotted.split(".")
        for key in parents:
            target = target[key]
        target[leaf] = value
    data_root = data_root or merged_env.get("MYTHOLOGY_DATA_ROOT")
    if data_root:
        data["data_root"] = data_root
    try:
        return Settings.model_validate(data)
    except ValueError as exc:
        raise InputError(f"Invalid settings: {exc}") from exc
