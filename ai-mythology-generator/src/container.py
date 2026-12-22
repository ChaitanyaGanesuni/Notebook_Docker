"""Builds the application: the one place that knows which concrete classes are used."""

from dataclasses import dataclass

from providers.comfyui_provider import ComfyUIImageProvider
from providers.ffmpeg_provider import FFmpegAnimationProvider
from providers.mock_provider import MockImageProvider, PlaceholderTTSProvider
from providers.story_provider import LocalLLMStoryProvider, TemplateStoryProvider
from providers.tts_provider import PiperTTSProvider
from providers.wan_provider import WanAnimationProvider
from src.animation_engine import AnimationEngine
from src.assets import AssetStore
from src.audio_synth import SOUND_EFFECTS
from src.character_engine import CharacterEngine
from src.config import Settings, load_settings
from src.database import Database
from src.image_engine import ImageEngine
from src.metadata_engine import MetadataEngine
from src.music_engine import MusicEngine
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
    comfyui: ComfyUIImageProvider
    wan: WanAnimationProvider
    orchestrator: Orchestrator


def build_app(settings: Settings | None = None) -> App:
    settings = settings or load_settings()
    style = StyleGuide()
    db = Database(settings.database)
    store = AssetStore(settings, db)
    characters = CharacterEngine(settings, style)
    templates = TemplateStoryProvider()
    local_llm = LocalLLMStoryProvider(settings.local_llm, style, list(characters.all()), list(SOUND_EFFECTS))
    piper = PiperTTSProvider(settings.data_path(settings.paths.piper_models))
    comfyui = ComfyUIImageProvider(settings.comfyui)
    wan = WanAnimationProvider(settings.wan, comfyui.client, settings.reports_dir)
    images = ImageEngine(store, {"mock": MockImageProvider(), "comfyui": comfyui})
    animation = AnimationEngine(store, FFmpegAnimationProvider(), {"wan": wan})
    voice = VoiceEngine(settings, store, {"piper": piper, "placeholder": PlaceholderTTSProvider()})
    music = MusicEngine(settings, store)
    orchestrator = Orchestrator(
        settings, db, store, StoryEngine({"template": templates, "local_llm": local_llm}, settings.narration),
        ScenePlanner(style, settings.narration), characters, images, animation, voice, music,
        SubtitleEngine(settings, store), VideoEditor(settings, store, style), QualityChecker(settings, store),
        MetadataEngine(settings, store, style))
    return App(settings, style, db, store, characters, images, animation, voice, music, templates, local_llm, piper, comfyui, wan,
               orchestrator)
