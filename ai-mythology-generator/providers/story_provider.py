"""Story providers: the built-in template library and an optional local language model."""

import json
import logging
import re
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path

import requests
import yaml
from pydantic import ValidationError

from providers.base import StoryProvider, StoryRequest
from src.config import PROJECT_ROOT, LocalLLMSettings
from src.errors import InputError, ProviderUnavailableError, TransientError
from src.models import CAMERA_ANGLES, CAMERA_MOVEMENTS, Insert, Language, Story, StoryBeat, StoryCategory
from src.speech import CHARS_PER_SECOND, estimate_seconds
from src.style import StyleGuide, load_prompt

logger = logging.getLogger(__name__)

TEMPLATE_DIR = PROJECT_ROOT / "config" / "story_templates"
_WORD = re.compile(r"[\w\u0900-\u097F]+")

# A split beat becomes two shots; the second one uses a contrasting view.
_ALTERNATE_ANGLE = {"wide shot": "close-up", "medium shot": "close-up", "close-up": "wide shot",
                    "low angle": "medium shot", "high angle": "medium shot"}
_ALTERNATE_MOVE = {"zoom_in": "pan_right", "zoom_out": "zoom_in", "pan_left": "zoom_in", "pan_right": "zoom_in",
                   "tilt_up": "zoom_out", "tilt_down": "zoom_out", "drift": "zoom_in"}


def _insert(text: str) -> Insert:
    """Templates write a cutaway as "angle | movement | characters | what we see | 3D scene | what moves"; the last two are optional."""
    angle, movement, who, description, *rest = (part.strip() for part in text.split("|"))
    stage, motion = [*rest, "", ""][:2]
    return Insert(visual_description=description, camera_angle=angle, camera_movement=movement,
                  character_ids=[c.strip() for c in who.split(",") if c.strip()], stage=stage, animation_instructions=motion)


@dataclass
class TopicMatch:
    template: dict
    matched: list[str]
    unmatched: list[str]


class TemplateStoryProvider(StoryProvider):
    """Picks the closest hand-written story and fits it to the requested length.

    It does not write new stories: a topic outside the library gets the nearest story plus a warning.
    """

    name = "template"

    def __init__(self, directory: Path = TEMPLATE_DIR):
        self.directory = directory

    @cached_property
    def shared(self) -> dict:
        return yaml.safe_load((self.directory / "_shared.yaml").read_text(encoding="utf-8"))

    @cached_property
    def templates(self) -> list[dict]:
        files = sorted(p for p in self.directory.glob("*.yaml") if not p.name.startswith("_"))
        return [story for file in files for story in yaml.safe_load(file.read_text(encoding="utf-8"))]

    def topic_words(self, topic: str) -> list[str]:
        ignored = set(self.shared["ignored_topic_words"])
        words = (w.lower() for w in _WORD.findall(topic))
        return list(dict.fromkeys(w for w in words if w not in ignored and len(w) > 1 and not w.isdigit()))

    def match(self, topic: str, category: StoryCategory | None, template_id: str | None = None,
              seed: int = 0, visual_style: str = "") -> TopicMatch:
        words = self.topic_words(topic)
        candidates = [t for t in self.templates if (category is None or t["category"] == category) and t.get("look") in (None, visual_style)]
        if template_id:
            candidates = [t for t in self.templates if t["id"] == template_id]
            if not candidates:
                raise InputError(f"There is no story template called '{template_id}'.")

        def matched_by(template: dict) -> list[str]:
            keywords = template["keywords"]
            return [w for w in words
                    if any(w == k or (min(len(w), len(k)) >= 4 and (w.startswith(k) or k.startswith(w)))
                           for k in keywords)]

        scored = [(matched_by(t), t) for t in candidates]
        best = max(len(m) for m, _ in scored)
        tied = [(m, t) for m, t in scored if len(m) == best]
        tied = [(m, t) for m, t in tied if best and t.get("look")] or tied  # written for this very look
        matched, template = tied[seed % len(tied)]
        return TopicMatch(template, matched, [w for w in words if w not in matched])

    def generate(self, request: StoryRequest) -> Story:
        match = self.match(request.topic, request.category, request.template_id, request.seed, request.visual_style)
        template, language = match.template, request.language
        title_options = template["title"][language]
        ctas = self.shared["call_to_action"][language]
        cta = ctas[request.seed % len(ctas)]
        beats = self._fit(template["beats"], request, cta)
        for beat in beats:
            beat.complete = "look" in template
        story = Story(
            title=title_options[request.seed % len(title_options)], story=template["story"][language], beats=beats,
            call_to_action=cta, language=language, category=template["category"],
            source_type=template["source_type"], source_note=template["source_note"][language],
            provider=f"{self.name}:{template['id']}",
        )
        story.warnings = self._warnings(match, story, request)
        return story

    def _fit(self, raw_beats: list[dict], request: StoryRequest, cta: str) -> list[StoryBeat]:
        language = request.language
        beats = [dict(beat, lines=[beat[language][0]], extra=beat[language][1], tones=list(beat.get("tone", []))) for beat in raw_beats]

        for order in sorted({b["drop"] for b in beats if "drop" in b}):
            if len(beats) > request.scene_count:
                beats = [b for b in beats if b.get("drop") != order]

        while len(beats) < request.scene_count:
            splittable = [i for i, b in enumerate(beats) if b["extra"] and b["role"] != "hook"]
            if not splittable:
                raise InputError(f"This story has {len(beats)} scenes at most. Choose fewer scenes.")
            index = max(splittable, key=lambda i: len(beats[i]["extra"]))
            beat = beats[index]
            own = [_insert(text) for text in beat.get("detail", [])]  # what the story shows with its second line
            second = dict(beat, lines=[beat["extra"]], extra="", hold=0, role=f"{beat['role']}_detail", tones=beat["tones"][1:],
                          angle=_ALTERNATE_ANGLE.get(beat["angle"], "medium shot"),
                          move=_ALTERNATE_MOVE.get(beat["move"], "zoom_in"), sfx=[],
                          cuts=beat.get("cuts", [])[1:], stage="")
            if own:
                view, *_ = own
                second.update(angle=view.camera_angle, move=view.camera_movement, who=view.character_ids, visual=view.visual_description,
                              stage=view.stage, cuts=beat["detail"][1:])
            beat["cuts"] = beat.get("cuts", [])[:1]
            beat["extra"] = ""
            beats.insert(index + 1, second)

        # Fill the remaining speaking time with the optional second lines, most important beats first.
        def spoken(text: str) -> float:
            return estimate_seconds(text, language, request.speaking_speed) + 0.18

        remaining = request.speech_seconds - sum(spoken(b["lines"][0]) + b.get("hold", 0) for b in beats)
        priority = {"climax": 0, "ending": 1, "setup": 2, "trial": 3, "hook": 9}
        for beat in sorted(beats, key=lambda b: priority.get(b["role"], 5)):
            if beat["extra"] and spoken(beat["extra"]) <= remaining:
                beat["lines"].append(beat["extra"])
                remaining -= spoken(beat["extra"])
        if spoken(cta) <= remaining:
            beats[-1]["lines"].append(cta)

        # Silent moments shrink when time is short. Voices speak a little faster than the estimate, so they may borrow some.
        silence = sum(b.get("hold", 0) for b in beats)
        spare = 1.15 * request.speech_seconds - sum(spoken(line) for b in beats for line in b["lines"])
        quiet = min(1.0, max(0.0, spare / silence)) if silence else 1.0

        return [
            StoryBeat(role=b["role"], narration=("\n" if b["tones"] else " ").join(b["lines"]), delivery="\n".join(b["tones"][:len(b["lines"])]), visual_description=b["visual"],
                      environment=b["env"], character_ids=b["who"], camera_angle=b["angle"],
                      camera_movement=b["move"], lighting=b["light"], animation_instructions=b["motion"],
                      sound_effects=b["sfx"], stage=b.get("stage", ""), speaker=b.get("say"), hold=round(quiet * b.get("hold", 0), 2), inserts=[_insert(c) for c in b.get("cuts", [])])
            for b in beats
        ]

    @staticmethod
    def _warnings(match: TopicMatch, story: Story, request: StoryRequest) -> list[str]:
        warnings = []
        if request.template_id is None and not match.matched:
            warnings.append(
                f"No built-in story matches this topic, so the closest one was used: '{story.title}'. Template mode "
                "cannot write new stories. Edit the scenes below, or connect a local language model in Settings."
            )
        elif request.template_id is None and match.unmatched:
            warnings.append("Not covered by the chosen built-in story: " + ", ".join(match.unmatched) + ".")
        spoken = sum(estimate_seconds(b.narration, story.language, request.speaking_speed) for b in story.beats)
        if spoken < 0.6 * (request.speech_seconds - sum(b.hold for b in story.beats)):
            warnings.append(
                f"The story has about {spoken:.0f} s of narration for {request.duration_seconds} s of video, so there "
                "will be long pauses. Choose a shorter duration or add lines."
            )
        return warnings


class LocalLLMStoryProvider(StoryProvider):
    """Writes a story with a model served by Ollama (or any server with the same /api/chat endpoint)."""

    name = "local_llm"

    def __init__(self, settings: LocalLLMSettings, style: StyleGuide, character_ids: list[str],
                 sound_effects: list[str]):
        self.settings = settings
        self.style = style
        self.character_ids = character_ids
        self.sound_effects = sound_effects

    def check_available(self) -> None:
        if not self.settings.url or not self.settings.model:
            raise ProviderUnavailableError(
                "No local language model is configured. Set LOCAL_LLM_URL and LOCAL_LLM_MODEL in .env.")
        try:
            response = requests.get(f"{self.settings.url.rstrip('/')}/api/tags", timeout=5)
            response.raise_for_status()
            names = [m["name"] for m in response.json().get("models", [])]
        except (requests.RequestException, ValueError, KeyError) as exc:
            raise ProviderUnavailableError(f"The local language model at {self.settings.url} did not answer.") from exc
        wanted = self.settings.model
        if wanted not in names and f"{wanted}:latest" not in names:
            raise ProviderUnavailableError(f"The model '{wanted}' is not installed. Available: {', '.join(names) or 'none'}")

    def _schema(self, request: StoryRequest) -> dict:
        text = {"type": "string"}

        def choice(options) -> dict:
            return {"type": "string", "enum": list(options)}

        beat = {
            "role": text, "narration": text, "visual_description": text, "animation_instructions": text,
            "environment": choice(self.style.environments), "lighting": choice(self.style.lighting),
            "camera_angle": choice(CAMERA_ANGLES), "camera_movement": choice(CAMERA_MOVEMENTS),
            "character_ids": {"type": "array", "items": choice(self.character_ids)},
            "sound_effects": {"type": "array", "items": choice(self.sound_effects)},
            "inserts": {"type": "array", "minItems": 2, "maxItems": 2, "items": {
                "type": "object", "required": ["visual_description", "camera_angle", "camera_movement", "character_ids"],
                "properties": {"visual_description": text, "camera_angle": choice(CAMERA_ANGLES),
                               "camera_movement": choice(CAMERA_MOVEMENTS),
                               "character_ids": {"type": "array", "items": choice(self.character_ids)}}}},
        }
        properties = {
            "title": text, "story": text, "call_to_action": text, "source_note": text,
            "source_type": choice(["original_fiction", "traditional_retelling"]),
            "category": choice(StoryCategory),
            "beats": {"type": "array", "minItems": request.scene_count, "maxItems": request.scene_count,
                      "items": {"type": "object", "properties": beat, "required": list(beat)}},
        }
        return {"type": "object", "properties": properties, "required": list(properties)}

    def _prompt(self, request: StoryRequest) -> str:
        characters_per_word = 4.2 if request.language == Language.HINDI else 4.6
        words = int(request.speech_seconds * CHARS_PER_SECOND[request.language] * request.speaking_speed
                    / characters_per_word)
        return load_prompt("story_prompt").substitute(
            topic=request.topic, language_name=request.language.label,
            category=request.category.label if request.category else "choose the best fit",
            audience=request.audience, tone=request.tone, scene_count=request.scene_count, word_budget=words,
            words_per_scene=words // request.scene_count, character_ids=", ".join(self.character_ids),
            environments=", ".join(self.style.environments), lighting=", ".join(self.style.lighting),
            camera_movements=", ".join(CAMERA_MOVEMENTS), sound_effects=", ".join(self.sound_effects),
        )

    def generate(self, request: StoryRequest) -> Story:
        self.check_available()
        body = {
            "model": self.settings.model, "stream": False, "format": self._schema(request),
            "messages": [{"role": "user", "content": self._prompt(request)}],
            "options": {"seed": request.seed, "temperature": 0.8},
        }
        try:
            response = requests.post(f"{self.settings.url.rstrip('/')}/api/chat", json=body,
                                     timeout=self.settings.timeout_seconds)
            response.raise_for_status()
            data = json.loads(response.json()["message"]["content"])
        except requests.RequestException as exc:
            raise TransientError(f"The local language model failed: {exc}") from exc
        except (ValueError, KeyError) as exc:
            raise TransientError("The local language model did not return valid JSON.") from exc
        if request.category:
            data["category"] = request.category
        try:
            story = Story(**data, language=request.language, provider=f"{self.name}:{self.settings.model}")
        except (ValidationError, TypeError) as exc:
            raise TransientError(f"The local language model returned an unusable story: {exc}") from exc
        if len(story.beats) != request.scene_count:
            raise TransientError(f"The model wrote {len(story.beats)} scenes instead of {request.scene_count}.")
        story.warnings = ["Written by a local language model. Check facts, names and language before approving."]
        return story
