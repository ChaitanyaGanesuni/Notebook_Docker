"""Data passed between pipeline stages."""

from datetime import UTC, datetime
from enum import StrEnum
from typing import Literal, get_args

from pydantic import BaseModel, ConfigDict, Field, computed_field, model_validator

MIN_SCENES, MAX_SCENES = 6, 12
MIN_DURATION, MAX_DURATION = 30, 90
SHOT_ID_PATTERN = r"^scene_\d{2}(_[bc])?$"
MAX_SHOTS_PER_SCENE = 3
CHARACTER_ID_PATTERN = r"^[a-z][a-z0-9_]{1,40}$"

CameraMovement = Literal["zoom_in", "zoom_out", "pan_left", "pan_right", "tilt_up", "tilt_down", "drift"]
CAMERA_MOVEMENTS: tuple[str, ...] = get_args(CameraMovement)
CAMERA_ANGLES = ("wide shot", "medium shot", "close-up", "extreme close-up", "low angle", "high angle", "over the shoulder")


class Language(StrEnum):
    HINDI = "hi"
    ENGLISH = "en"

    @property
    def label(self) -> str:
        return {"hi": "Hindi", "en": "English"}[self.value]


class StoryCategory(StrEnum):
    SHIVA = "shiva"
    VISHNU = "vishnu"
    KRISHNA = "krishna"
    RAMAYANA = "ramayana"
    MAHABHARATA = "mahabharata"
    DEVOTIONAL = "devotional"
    FOLKLORE = "folklore"
    MORAL = "moral"
    SPIRITUAL = "spiritual"

    @property
    def label(self) -> str:
        return {
            "shiva": "Shiva mythology", "vishnu": "Vishnu mythology", "krishna": "Krishna stories",
            "ramayana": "Ramayana", "mahabharata": "Mahabharata", "devotional": "Devotional stories",
            "folklore": "Indian folklore", "moral": "Moral stories", "spiritual": "Spiritual stories",
        }[self.value]


class JobStatus(StrEnum):
    PENDING = "PENDING"
    STORY_GENERATION = "STORY_GENERATION"
    SCENE_PLANNING = "SCENE_PLANNING"
    CHARACTER_GENERATION = "CHARACTER_GENERATION"
    IMAGE_GENERATION = "IMAGE_GENERATION"
    ANIMATION = "ANIMATION"
    VOICE_GENERATION = "VOICE_GENERATION"
    AUDIO_MIXING = "AUDIO_MIXING"
    SUBTITLE_GENERATION = "SUBTITLE_GENERATION"
    VIDEO_ASSEMBLY = "VIDEO_ASSEMBLY"
    QUALITY_CHECK = "QUALITY_CHECK"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


# Working stages in execution order, with their share of the progress bar.
STAGE_WEIGHTS: dict[JobStatus, int] = {
    JobStatus.STORY_GENERATION: 3,
    JobStatus.SCENE_PLANNING: 2,
    JobStatus.CHARACTER_GENERATION: 5,
    JobStatus.IMAGE_GENERATION: 20,
    JobStatus.VOICE_GENERATION: 8,  # before the animation, which needs exact lengths and follows the speech
    JobStatus.ANIMATION: 35,
    JobStatus.AUDIO_MIXING: 5,
    JobStatus.SUBTITLE_GENERATION: 2,
    JobStatus.VIDEO_ASSEMBLY: 15,
    JobStatus.QUALITY_CHECK: 5,
}
STAGES: tuple[JobStatus, ...] = tuple(STAGE_WEIGHTS)


class AssetKind(StrEnum):
    IMAGE = "image"
    CLIP = "clip"
    VOICE = "voice"
    IMPORTED_VOICE = "imported_voice"
    NARRATION = "narration"
    MIX = "mix"
    SUBTITLES_SRT = "subtitles_srt"
    SUBTITLES_ASS = "subtitles_ass"
    VIDEO = "video"
    THUMBNAIL = "thumbnail"
    METADATA = "metadata"
    REPORT = "report"


# Looks made for the film pictures, which need whole sentences instead of a list of 3D words.
FILM_STYLES = ("realistic", "painted")


class JobConfig(BaseModel):
    """Everything the user picks on the Create Video form."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    topic: str = Field(min_length=3, max_length=300)
    language: Language = Language.HINDI
    duration_seconds: int = Field(45, ge=MIN_DURATION, le=MAX_DURATION)
    scene_count: int = Field(8, ge=MIN_SCENES, le=MAX_SCENES)
    category: StoryCategory | None = None  # None: detect from the topic
    audience: str = "general"
    tone: str = "devotional"
    visual_style: str = "golden_temple"
    narration_style: Literal["storyteller", "devotional", "energetic"] = "storyteller"
    story_provider: Literal["template", "local_llm"] = "template"
    image_provider: Literal["mock", "blender", "comfyui", "film"] = "mock"
    animation_mode: Literal["ffmpeg", "blender", "wan", "film"] = "ffmpeg"
    voice_provider: Literal["piper", "studio", "placeholder", "imported"] = "piper"
    voice_id: str | None = None  # None: first installed voice for the language
    speaking_speed: float = Field(1.0, ge=0.7, le=1.4)
    shots_per_scene: int = Field(3, ge=1, le=MAX_SHOTS_PER_SCENE)  # 3 cuts about every two seconds
    music: str = "cinematic"  # "cinematic", "procedural", "none" or a file name in assets/music
    burn_subtitles: bool = True
    caption_style: Literal["moving", "sentence"] = "moving"  # moving: the spoken word lights up
    show_title: bool = False
    show_cta: bool = False
    render_profile: str = "final"
    seed: int = Field(8, ge=0, le=2**31 - 1)

    @model_validator(mode="after")
    def _pictures_match_animation(self) -> "JobConfig":
        if self.animation_mode == "blender" and self.image_provider == "mock":
            self.image_provider = "blender"  # the same 3D scenes, as stills
        if self.image_provider == "film" and self.visual_style not in FILM_STYLES:
            self.visual_style = "realistic"
        return self


class Insert(BaseModel):
    """A quick cutaway inside a scene, such as hands, eyes or a lamp."""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    visual_description: str = Field(min_length=1)
    camera_angle: str = "extreme close-up"
    camera_movement: CameraMovement = "zoom_in"
    character_ids: list[str] = Field(default_factory=list)
    positive_prompt: str = ""  # filled in by the scene planner
    stage: str = ""  # which 3D scene shows this; empty lets the app choose
    animation_instructions: str = ""  # empty: the same movement as the main shot


class StoryBeat(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    role: str
    narration: str = Field(min_length=1)
    speaker: str | None = None  # a character who says the line aloud; None is the narrator
    delivery: str = ""  # how each line of the narration is said, one per line; only studio voices can follow it
    hold: float = Field(0.0, ge=0, le=8)  # seconds after the words in which only pictures and sounds tell the story
    visual_description: str = Field(min_length=1)
    environment: str = "ancient_temple"
    character_ids: list[str] = Field(default_factory=list)
    camera_angle: str = "medium shot"
    camera_movement: str = "zoom_in"
    lighting: str = ""
    animation_instructions: str = ""
    sound_effects: list[str] = Field(default_factory=list)
    stage: str = ""
    inserts: list[Insert] = Field(default_factory=list, max_length=MAX_SHOTS_PER_SCENE - 1)
    complete: bool = False  # True: these are all the shots; no cutaways are invented


class Story(BaseModel):
    """Edits only need to touch `beats`; narration, hook, climax and ending are derived from them."""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=100)
    story: str
    beats: list[StoryBeat] = Field(min_length=1)
    call_to_action: str
    language: Language
    category: StoryCategory
    source_type: Literal["original_fiction", "traditional_retelling"]
    source_note: str
    provider: str
    warnings: list[str] = Field(default_factory=list)

    @computed_field
    @property
    def hook(self) -> str:
        return self.beats[0].narration

    @computed_field
    @property
    def narration(self) -> str:
        return " ".join(beat.narration for beat in self.beats)

    @computed_field
    @property
    def climax(self) -> str:
        return next((b.narration for b in self.beats if b.role == "climax"), self.beats[-1].narration)

    @computed_field
    @property
    def ending(self) -> str:
        return self.beats[-1].narration


class Scene(BaseModel):
    """One narrated moment. Its own fields describe the main shot; `inserts` are the cutaways after it."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    scene_id: str = Field(pattern=SHOT_ID_PATTERN)
    role: str = ""  # hook, climax, ending, ...
    duration: float = Field(gt=0, le=30)
    narration: str = Field(min_length=1)
    speaker: str | None = None
    delivery: str = ""
    hold: float = Field(0.0, ge=0, le=8)
    visual_description: str = Field(min_length=1)
    positive_prompt: str
    negative_prompt: str
    character_ids: list[str]
    environment: str
    camera_angle: str
    camera_movement: CameraMovement
    lighting: str
    animation_instructions: str
    motion_style: str = ""  # the look in words for AI motion; filled in by the scene planner
    sound_effects: list[str]
    stage: str = ""
    inserts: list[Insert] = Field(default_factory=list, max_length=MAX_SHOTS_PER_SCENE - 1)

    @property
    def shots(self) -> list["Scene"]:
        """Every picture this scene needs, each as a scene of its own: scene_01, scene_01_b, scene_01_c."""
        main = self.model_copy(update={"inserts": []})
        cutaways = []
        for letter, insert in zip("bc", self.inserts, strict=False):
            own = {k: v for k, v in dict(insert).items() if v or k != "animation_instructions"}
            cutaways.append(main.model_copy(update={**own, "scene_id": f"{self.scene_id}_{letter}"}))
        return [main, *cutaways]


class ScenePlan(BaseModel):
    language: Language
    total_duration: float
    scenes: list[Scene] = Field(min_length=MIN_SCENES, max_length=MAX_SCENES)
    seeds: dict[str, int]  # one image seed per shot, changed by "Regenerate"
    warnings: list[str] = Field(default_factory=list)

    @property
    def shots(self) -> list[Scene]:
        return [shot for scene in self.scenes for shot in scene.shots]

    def scene(self, scene_id: str) -> Scene:
        for scene in self.scenes:
            if scene.scene_id == scene_id:
                return scene
        raise KeyError(scene_id)


class CharacterProfile(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    character_id: str = Field(pattern=CHARACTER_ID_PATTERN)
    name: str = Field(min_length=1)
    appearance: str
    facial_features: str
    hairstyle: str
    clothing: str
    body_proportions: str
    accessories: str
    colour_palette: list[str]
    # Short form used inside scene prompts, where SD 1.5 has little room.
    prompt_tag: str = Field(min_length=1)
    # Full sentences for realistic pictures, clothes left out of close-ups; empty: put together from the fields above.
    realistic_face: str = ""
    realistic_clothes: str = ""
    # How the character sounds when the voice can be described in words (studio voices), for example "old, rough, slow".
    voice_style: str = ""
    # How this character sounds when speaking a line, relative to the narrator.
    voice_pitch: float = Field(1.0, ge=0.7, le=1.5)
    voice_echo: bool = False
    # Which built-in placeholder figure the mock image provider draws.
    placeholder_figure: str = "devotee"
    reference_image_path: str | None = None


class NarrationSegment(BaseModel):
    """One spoken sentence, timed from the start of its scene's narration."""

    text: str
    start: float
    end: float
    words: list[tuple[float, float]] = Field(default_factory=list)  # one per word of `text`, when known


class TimelineEntry(BaseModel):
    scene_id: str
    start_frame: int
    frames: int
    narration_start: float  # seconds from the start of the video
    narration_duration: float
    segments: list[NarrationSegment] = Field(default_factory=list)


class Cut(BaseModel):
    """One shot on the timeline."""

    shot_id: str
    start_frame: int
    frames: int
    fade_out: bool = False  # crossfade into the next shot instead of a hard cut


class Timeline(BaseModel):
    fps: int
    total_frames: int
    crossfade_frames: int
    entries: list[TimelineEntry]
    cuts: list[Cut]

    def footage(self, cut: Cut) -> int:
        """Frames of its clip a cut uses, including the part under a crossfade."""
        return cut.frames + (self.crossfade_frames if cut.fade_out else 0)

    @property
    def duration(self) -> float:
        return self.total_frames / self.fps

    def start_seconds(self, entry: TimelineEntry) -> float:
        return entry.start_frame / self.fps


class Asset(BaseModel):
    kind: AssetKind
    scene_id: str = ""
    path: str  # relative to data_root, POSIX separators
    fingerprint: str
    size: int
    provider: str
    is_placeholder: bool = False
    meta: dict = Field(default_factory=dict)


class Job(BaseModel):
    job_id: str
    status: JobStatus = JobStatus.PENDING
    progress: float = 0.0
    config: JobConfig
    story: Story | None = None
    plan: ScenePlan | None = None
    timeline: Timeline | None = None
    approved: bool = False
    failed_stage: JobStatus | None = None
    error: str | None = None
    message: str = ""
    warnings: list[str] = Field(default_factory=list)
    heartbeat: float | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
