"""Builds the application: the one place that knows which concrete classes are used."""

from dataclasses import dataclass

from providers.blender_provider import Blender, BlenderAnimationProvider, BlenderImageProvider
from providers.comfyui_provider import ComfyUIImageProvider
from providers.ffmpeg_provider import FFmpegAnimationProvider
from providers.film_provider import FilmAnimationProvider, FilmImageProvider, FilmStudio
from providers.mock_provider import MockImageProvider, PlaceholderTTSProvider
from providers.story_provider import LocalLLMStoryProvider, TemplateStoryProvider
from providers.studio_voice import StudioVoiceProvider
from providers.tts_provider import PiperTTSProvider
from providers.wan_provider import WanAnimationProvider
from src.animation_engine import AnimationEngine
from src.assets import AssetStore
from src.character_engine import CharacterEngine
from src.config import PROJECT_ROOT, Settings, load_settings
from src.database import Database
from src.errors import AppError
from src.film_cutter import FilmCutter
from src.image_engine import ImageEngine
from src.metadata_engine import MetadataEngine
from src.music_engine import MusicEngine, sound_names
from src.orchestrator import Orchestrator
from src.quality_checker import QualityChecker
from src.scene_planner import ScenePlanner
from src.story_engine import StoryEngine
from src.style import StyleGuide
from src.subtitle_engine import SubtitleEngine
from src.video_editor import VideoEditor
from src.voice_engine import VoiceEngine


@dataclass
class App:
    settings: Settings
    style: StyleGuide
    db: Database
    store: AssetStore
    characters: CharacterEngine
    images: ImageEngine
    animation: AnimationEngine
    voice: VoiceEngine
    music: MusicEngine
    templates: TemplateStoryProvider
    local_llm: LocalLLMStoryProvider
    piper: PiperTTSProvider
    studio_voice: StudioVoiceProvider
    blender: Blender
    comfyui: ComfyUIImageProvider
    film: FilmStudio
    wan: WanAnimationProvider
    cutter: FilmCutter
    orchestrator: Orchestrator

    def default_look(self) -> tuple[str, str]:
        """(pictures, animation) to offer first: 3D when Blender is installed, otherwise drawings and camera moves."""
        images, animation = self.settings.defaults.image_provider, self.settings.defaults.animation_mode
        if images == "auto":
            try:
                self.blender.check_available()
                images = "blender"
            except AppError:
                images = "mock"
        if animation == "auto":
            animation = "blender" if images == "blender" else "ffmpeg"
        return images, animation


def build_app(settings: Settings | None = None) -> App:
    settings = settings or load_settings()
    style = StyleGuide()
    db = Database(settings.database)
    store = AssetStore(settings, db)
    characters = CharacterEngine(settings, style)
    templates = TemplateStoryProvider()
    local_llm = LocalLLMStoryProvider(settings.local_llm, style, list(characters.all()), sound_names())
    piper = PiperTTSProvider(settings.data_path(settings.paths.piper_models))
    studio_voice = StudioVoiceProvider(settings.studio_voice, settings.data_path(settings.paths.voice_cache), PROJECT_ROOT / settings.paths.voice_references)
    blender = Blender(settings.blender)
    comfyui = ComfyUIImageProvider(settings.comfyui)
    wan = WanAnimationProvider(settings.wan, comfyui.client, settings.reports_dir)
    film = FilmStudio(settings.film, settings.data_path(settings.paths.film_cache))
    images = ImageEngine(store, {"mock": MockImageProvider(), "blender": BlenderImageProvider(blender), "comfyui": comfyui, "film": FilmImageProvider(film)})
    animation = AnimationEngine(store, FFmpegAnimationProvider(), {
        "blender": BlenderAnimationProvider(blender), "wan": wan, "film": FilmAnimationProvider(film, style.visual_styles["realistic"]["motion"])})
    voice = VoiceEngine(settings, store, {"piper": piper, "studio": studio_voice, "placeholder": PlaceholderTTSProvider()})
    music = MusicEngine(settings, store)
    orchestrator = Orchestrator(
        settings, db, store, StoryEngine({"template": templates, "local_llm": local_llm}, settings.narration),
        ScenePlanner(style, settings.narration), characters, images, animation, voice, music,
        SubtitleEngine(settings, store), VideoEditor(settings, store, style), QualityChecker(settings, store),
        MetadataEngine(settings, store, style))
    return App(settings, style, db, store, characters, images, animation, voice, music, templates, local_llm, piper, studio_voice, blender, comfyui, film, wan,
               FilmCutter(settings, store, studio_voice, music, characters), orchestrator)
