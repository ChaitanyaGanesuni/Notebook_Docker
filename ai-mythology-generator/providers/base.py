"""Interfaces every backend implements. Engines depend only on these."""

from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from src.models import CharacterProfile, Language, NarrationSegment, Story, StoryCategory


@dataclass
class StoryRequest:
    topic: str
    language: Language
    duration_seconds: int
    scene_count: int
    category: StoryCategory | None
    audience: str
    tone: str
    seed: int
    speech_seconds: float  # time available for speaking once pauses are removed
    speaking_speed: float = 1.0
    template_id: str | None = None


class StoryProvider(ABC):
    name: str

    @abstractmethod
    def generate(self, request: StoryRequest) -> Story: ...


@dataclass
class ImageRequest:
    output_path: Path
    positive_prompt: str
    negative_prompt: str
    seed: int
    width: int
    height: int
    environment: str = ""
    lighting: str = ""
    camera_angle: str = "medium shot"
    visual_style: str = "golden_temple"
    characters: list[CharacterProfile] = field(default_factory=list)
    reference_images: list[Path] = field(default_factory=list)
    is_character_reference: bool = False


@dataclass
class ImageResult:
    path: Path
    meta: dict = field(default_factory=dict)


class ImageProvider(ABC):
    name: str
    is_placeholder: bool = False

    @abstractmethod
    def check_available(self) -> None:
        """Raise ProviderUnavailableError with instructions when images cannot be generated."""

    @abstractmethod
    def settings_key(self) -> dict:
        """Everything besides the request that changes the output; part of the cache fingerprint."""

    def output_size(self, target: tuple[int, int]) -> tuple[int, int]:
        """The size this provider renders at when the video needs `target`."""
        return target

    @abstractmethod
    def generate(self, request: ImageRequest) -> ImageResult: ...

    def release(self) -> None:  # noqa: B027 - optional hook
        """Free model memory once a batch is finished."""


@dataclass
class AnimationRequest:
    image_path: Path
    output_path: Path
    frames: int
    fps: int
    width: int
    height: int
    movement: str
    motion_prompt: str = ""
    negative_prompt: str = ""
    seed: int = 0
    crf: int = 14
    on_progress: Callable[[float], None] | None = None


@dataclass
class AnimationResult:
    path: Path
    meta: dict = field(default_factory=dict)


class AnimationProvider(ABC):
    name: str

    @abstractmethod
    def check_available(self) -> None: ...

    @abstractmethod
    def settings_key(self) -> dict: ...

    @abstractmethod
    def animate(self, request: AnimationRequest) -> AnimationResult: ...


@dataclass
class VoiceInfo:
    voice_id: str
    language: Language
    description: str
    licence: str = ""


@dataclass
class SpeechResult:
    samples: np.ndarray  # mono float32, -1..1
    sample_rate: int
    segments: list[NarrationSegment]

    @property
    def duration(self) -> float:
        return len(self.samples) / self.sample_rate


class TTSProvider(ABC):
    name: str
    is_placeholder: bool = False

    @abstractmethod
    def list_voices(self, language: Language | None = None) -> list[VoiceInfo]: ...

    @abstractmethod
    def resolve_voice(self, language: Language, voice_id: str | None) -> str:
        """The voice to use, or MissingVoiceModelError. Never falls back to another language."""

    @abstractmethod
    def synthesize(self, text: str, language: Language, voice_id: str, speed: float,
                   sentence_gap: float) -> SpeechResult: ...
