"""Interfaces every backend implements. Engines depend only on these."""

from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from src.models import CharacterProfile, Language, NarrationSegment, Scene, Story, StoryCategory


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
    visual_style: str = ""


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
    shot: Scene | None = None  # for providers that build the scene themselves


@dataclass
class ImageResult:
    path: Path
    meta: dict = field(default_factory=dict)


class ImageProvider(ABC):
    name: str
    is_placeholder: bool = False
    uses_character_pictures: bool = True  # False: works from descriptions only, so no reference pictures are made

    @abstractmethod
    def check_available(self) -> None:
        """Raise ProviderUnavailableError with instructions when images cannot be generated."""

    @abstractmethod
    def settings_key(self) -> dict:
        """Everything besides the request that changes the output; part of the cache fingerprint."""

    def output_size(self, target: tuple[int, int]) -> tuple[int, int]:
        """The size this provider renders at when the video needs `target`."""
        return target

    def supports(self, shot: Scene) -> bool:
        """False when this provider has nothing for a shot, so that a drawing is used instead."""
        return True

    def supports_character(self, character_id: str) -> bool:
        return True

    def shot_key(self, shot: Scene, seed: int, visual_style: str, characters: list[CharacterProfile], references: list[Path]) -> tuple:
        """What about a shot changes its picture; part of the cache fingerprint."""
        look = [c.model_dump(exclude={"reference_image_path", "name", "voice_style"}) for c in characters]
        used = [(p.name, p.stat().st_size, p.stat().st_mtime_ns) for p in references if not self.is_placeholder]
        return (seed, shot.positive_prompt, shot.negative_prompt, shot.environment, shot.lighting, shot.camera_angle, visual_style, look, used)

    def prepare(self, requests: list[ImageRequest], on_progress: Callable[[float], None]) -> None:  # noqa: B027 - optional hook
        """Do the slow work for many shots at once, for providers whose models take long to load."""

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
    shot: Scene | None = None  # for providers that build the scene themselves
    mouth: list[float] = field(default_factory=list)  # how loud the visible speaker is on every frame, 0..1
    on_progress: Callable[[float], None] | None = None


@dataclass
class AnimationResult:
    path: Path
    meta: dict = field(default_factory=dict)


class AnimationProvider(ABC):
    name: str
    makes_own_pictures: bool = False  # True when it films a 3D scene instead of moving a picture

    @abstractmethod
    def check_available(self) -> None: ...

    @abstractmethod
    def settings_key(self) -> dict: ...

    def supports(self, shot: Scene) -> bool:
        """False when this provider cannot animate a shot, so that the default camera move is used instead."""
        return True

    def shot_key(self, shot: Scene, picture: tuple, mouth: list[float]) -> tuple:
        """What about a shot changes its clip; part of the cache fingerprint."""
        return (*picture, shot.camera_movement, shot.animation_instructions)

    def prepare(self, requests: list[AnimationRequest], on_progress: Callable[[float], None]) -> None:  # noqa: B027 - optional hook
        """Do the slow work for many shots at once, for providers whose models take long to load."""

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


@dataclass
class Direction:
    """How a text is acted: one direction per line of the text, and who says it (None: the narrator)."""

    delivery: str = ""
    speaker: CharacterProfile | None = None


class TTSProvider(ABC):
    name: str
    is_placeholder: bool = False
    follows_directions: bool = False  # True: `synthesize` also takes a `direction`, and `prepare` speaks everything at once

    def prepare(self, scripts: list[tuple[str, Direction | None]], on_progress: Callable[[float], None]) -> None:  # noqa: B027 - optional hook
        """Do the slow work for a whole video at once."""

    @abstractmethod
    def list_voices(self, language: Language | None = None) -> list[VoiceInfo]: ...

    @abstractmethod
    def resolve_voice(self, language: Language, voice_id: str | None) -> str:
        """The voice to use, or MissingVoiceModelError. Never falls back to another language."""

    @abstractmethod
    def synthesize(self, text: str, language: Language, voice_id: str, speed: float,
                   sentence_gap: float) -> SpeechResult: ...
