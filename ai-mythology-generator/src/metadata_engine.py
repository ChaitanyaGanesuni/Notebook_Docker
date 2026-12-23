"""YouTube title, description, hashtags and a thumbnail concept."""

import json
import logging
from pathlib import Path

from providers.tts_provider import voice_catalogue
from src.assets import AssetStore, fingerprint
from src.config import Settings
from src.ffmpeg_utils import filter_path, run_ffmpeg
from src.models import Asset, AssetKind, Job, Language, ScenePlan, StoryCategory
from src.style import StyleGuide
from src.subtitle_engine import balance, clean_text

logger = logging.getLogger(__name__)

TITLE_LIMIT = 100
_SUFFIX = {
    StoryCategory.SHIVA: ("शिव कथा", "Shiva Story"), StoryCategory.VISHNU: ("विष्णु कथा", "Vishnu Story"),
    StoryCategory.KRISHNA: ("कृष्ण लीला", "Krishna Story"), StoryCategory.RAMAYANA: ("रामायण कथा", "Ramayana Story"),
    StoryCategory.MAHABHARATA: ("महाभारत कथा", "Mahabharata Story"), StoryCategory.DEVOTIONAL: ("भक्ति कथा", "Devotional Story"),
    StoryCategory.FOLKLORE: ("लोककथा", "Indian Folk Tale"), StoryCategory.MORAL: ("नीति कथा", "Moral Story"),
    StoryCategory.SPIRITUAL: ("आध्यात्मिक कथा", "Spiritual Story"),
}
_HASHTAGS = {
    StoryCategory.SHIVA: ["#Mahadev", "#Shiva", "#HarHarMahadev"], StoryCategory.VISHNU: ["#Vishnu", "#Narayan"],
    StoryCategory.KRISHNA: ["#Krishna", "#RadheRadhe"], StoryCategory.RAMAYANA: ["#Ramayana", "#JaiShriRam"],
    StoryCategory.MAHABHARATA: ["#Mahabharata", "#Arjuna"], StoryCategory.DEVOTIONAL: ["#Bhakti", "#Devotion"],
    StoryCategory.FOLKLORE: ["#Folklore", "#Lokkatha"], StoryCategory.MORAL: ["#MoralStory", "#LifeLessons"],
    StoryCategory.SPIRITUAL: ["#Spirituality", "#Meditation"],
}


class MetadataEngine:
    def __init__(self, settings: Settings, store: AssetStore, style: StyleGuide):
        self.settings = settings
        self.store = store
        self.style = style

    def build(self, job: Job, plan: ScenePlan, provenance: dict) -> Asset:
        story = job.story
        hindi = story.language == Language.HINDI
        suffix = _SUFFIX[story.category][0 if hindi else 1]
        title = f"{story.title} | {suffix} #Shorts"
        if len(title) > TITLE_LIMIT:
            title = f"{story.title[:TITLE_LIMIT - 9].rstrip()} #Shorts"
        hashtags = ["#Shorts", *_HASHTAGS[story.category], "#IndianMythology", "#HindiStories" if hindi else "#MythologyStories"]

        climax = next((i for i, beat in enumerate(story.beats) if beat.role == "climax"), len(story.beats) - 1)
        scene = plan.scenes[min(climax, len(plan.scenes) - 1)]
        text = " ".join(clean_text(story.title).split()[:5])
        thumbnail = self.thumbnail(job, scene.scene_id, text)
        concept = {
            "scene": scene.scene_id, "text": text,
            "composition": f"{scene.camera_angle}: {scene.visual_description}",
            "lighting": self.style.lighting.get(scene.lighting, scene.lighting),
            "advice": "Keep the face in the upper two thirds and the text to five words or fewer, in gold on a dark area.",
            "image": thumbnail.path,
        }
        placeholders = any(provenance[part]["placeholder"] for part in ("images", "animation", "narration"))
        data = {"title": title, "description": self._description(job, provenance, hashtags, hindi), "hashtags": hashtags,
                "tags": [t.lstrip("#") for t in hashtags] + [job.config.topic], "language": story.language,
                "thumbnail_concept": concept, "uses_placeholders": placeholders}
        path = self.store.directory("scripts", job.job_id) / "youtube.json"
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        return self.store.register(job.job_id, AssetKind.METADATA, path, "", "metadata", meta=data)

    def _description(self, job: Job, provenance: dict, hashtags: list[str], hindi: bool) -> str:
        story = job.story
        lines = [story.hook, "", story.story, "", story.source_note, "", story.call_to_action]
        credits = []
        known = voice_catalogue()
        voices = self.store.db.list_assets(job.job_id, AssetKind.VOICE)
        for voice_id in sorted({a.meta.get("voice_id") for a in voices if a.meta.get("voice_id") in known}):
            credits.append(f"Voice: Piper {voice_id} - {known[voice_id]['licence']}")
        for track in provenance["audio_tracks"]:
            if not track["licence"].startswith("Original"):
                credits.append(f"{track['use'].capitalize()}: {track['title']} - {track['licence']} {track.get('source', '')}".strip())
        if provenance["ai_generated_images"] or provenance["ai_generated_clips"]:
            credits.append("इस वीडियो के दृश्य AI से बनाए गए हैं।" if hindi else "The visuals in this video were made with AI.")
        if credits:
            lines += ["", *credits]
        return "\n".join([*lines, "", " ".join(hashtags)])

    def thumbnail(self, job: Job, scene_id: str, text: str) -> Asset:
        """A vertical cover: the climax image, darkened at the top, with a short gold title."""
        s = self.settings.subtitles
        image = self.store.get(job.job_id, AssetKind.IMAGE, scene_id)
        directory = self.store.directory("final", job.job_id)
        path, ass = directory / "thumbnail.jpg", directory / "thumbnail.ass"
        key = fingerprint(image.fingerprint, image.size, text)
        reusable = self.store.reusable(job.job_id, AssetKind.THUMBNAIL, "", key)
        if reusable:
            return reusable
        ass.write_text(f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
Language: {job.story.language}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cover,{s.font_name},158,&H0078D2FF,&H0078D2FF,&H000C0C22,&HA0000000,-1,0,0,0,100,100,0,0,1,11,6,8,60,60,130,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:10.00,Cover,,0,0,0,,""" + r"\N".join(balance(text, 11)) + "\n", encoding="utf-8")
        run_ffmpeg(["-i", self.store.absolute(image), "-vf",
                    "scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,format=yuv444p,"
                    "eq=contrast=1.08:saturation=1.15,vignette=PI/4.5,"
                    f"ass=filename={filter_path(ass)}:fontsdir={filter_path(self.settings.font_path.parent)}",
                    "-frames:v", 1, "-q:v", 2, "-pix_fmt", "yuvj420p", path])
        ass.unlink()
        return self.store.register(job.job_id, AssetKind.THUMBNAIL, Path(path), key, "ffmpeg", scene_id="",
                                   is_placeholder=image.is_placeholder)
