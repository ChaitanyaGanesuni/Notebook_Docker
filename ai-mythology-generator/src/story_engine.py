"""Turns a topic into a reviewed story ready for scene planning."""

import logging
import re

from providers.base import StoryProvider, StoryRequest
from src.config import NarrationSettings
from src.errors import AppError, InputError
from src.models import JobConfig, Language, Story
from src.speech import estimate_seconds, split_sentences

logger = logging.getLogger(__name__)

MIN_SECONDS_PER_SCENE = 3.6
_DEVANAGARI = re.compile(r"[\u0900-\u097F]")
_LATIN = re.compile(r"[A-Za-z]")


def speech_budget(duration: float, scenes: int, narration: NarrationSettings) -> float:
    """Seconds available for speaking after the pauses around each scene are removed."""
    return duration - scenes * (narration.lead_seconds + narration.tail_seconds)


class StoryEngine:
    def __init__(self, providers: dict[str, StoryProvider], narration: NarrationSettings):
        self.providers = providers
        self.narration = narration

    @staticmethod
    def check_length(config: JobConfig) -> None:
        if config.duration_seconds / config.scene_count < MIN_SECONDS_PER_SCENE:
            most = int(config.duration_seconds // MIN_SECONDS_PER_SCENE)
            raise InputError(f"{config.scene_count} scenes do not fit in {config.duration_seconds} s. "
                             f"Use at most {most} scenes or a longer duration.")

    def generate(self, config: JobConfig, template_id: str | None = None) -> Story:
        self.check_length(config)
        request = StoryRequest(
            topic=config.topic, language=config.language, duration_seconds=config.duration_seconds,
            scene_count=config.scene_count, category=config.category, audience=config.audience, tone=config.tone,
            seed=config.seed, template_id=template_id, speaking_speed=config.speaking_speed, visual_style=config.visual_style,
            speech_seconds=speech_budget(config.duration_seconds, config.scene_count, self.narration),
        )
        name = "template" if template_id else config.story_provider
        try:
            story = self.providers[name].generate(request)
        except AppError as exc:
            if name == "template":
                raise
            logger.warning("Story provider %s failed, using templates: %s", name, exc)
            story = self.providers["template"].generate(request)
            story.warnings.insert(0, f"The local language model was not used ({exc}). This is a built-in story.")
        self.check(story, config)
        return story

    def check(self, story: Story, config: JobConfig) -> None:
        """Reject a story that cannot be narrated; add warnings for anything the user should look at."""
        for number, beat in enumerate(story.beats, 1):
            script = _DEVANAGARI if story.language == Language.HINDI else _LATIN
            if not script.search(beat.narration):
                raise InputError(f"Scene {number} is not written in {story.language.label}.")
        fixed = [w for w in story.warnings if not w.startswith("Check:")]
        hook = split_sentences(story.hook)[0]
        if estimate_seconds(hook, story.language, config.speaking_speed) > 4.5:
            fixed.append("Check: the first sentence is long. Shorts work best when it lands within two or three seconds.")
        budget = speech_budget(config.duration_seconds, len(story.beats), self.narration) - sum(b.hold for b in story.beats)
        spoken = sum(estimate_seconds(b.narration, story.language, config.speaking_speed) for b in story.beats)
        if spoken > budget * self.narration.max_speedup:
            fixed.append(f"Check: about {spoken:.0f} s of narration will not fit in {config.duration_seconds} s. "
                         "Shorten some scenes.")
        story.warnings = fixed
