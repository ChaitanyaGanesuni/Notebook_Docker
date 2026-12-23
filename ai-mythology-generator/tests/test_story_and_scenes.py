import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

import pytest

from providers.story_provider import LocalLLMStoryProvider, TemplateStoryProvider
from src.config import LocalLLMSettings
from src.errors import InputError, ProviderUnavailableError
from src.models import CAMERA_ANGLES, CAMERA_MOVEMENTS, MIN_SCENES, JobConfig, Language, StoryCategory
from src.music_engine import sound_names
from src.scene_planner import ScenePlanner
from src.speech import estimate_seconds, split_sentences
from src.story_engine import StoryEngine, speech_budget
from src.style import StyleGuide

STYLE = StyleGuide()
TEMPLATES = TemplateStoryProvider()


@pytest.fixture
def engine(settings):
    return StoryEngine({"template": TEMPLATES}, settings.narration)


@pytest.fixture
def planner(settings):
    return ScenePlanner(STYLE, settings.narration)


def test_every_category_has_a_story():
    assert {t["category"] for t in TEMPLATES.templates} == set(StoryCategory)


@pytest.mark.parametrize("template", TEMPLATES.templates, ids=lambda t: t["id"])
def test_templates_are_complete(template, characters):
    assert template["source_note"]["hi"] and template["source_note"]["en"]
    assert [b["role"] for b in template["beats"]].count("climax") == 1
    assert template["beats"][0]["role"] == "hook" and template["beats"][-1]["role"] == "ending"
    optional = sorted(b["drop"] for b in template["beats"] if "drop" in b)
    assert optional == list(range(1, len(optional) + 1))
    assert len(template["beats"]) - len(optional) == MIN_SCENES  # every story can shrink to the shortest video
    for beat in template["beats"]:
        assert beat["env"] in STYLE.environments and beat["light"] in STYLE.lighting
        assert beat["move"] in CAMERA_MOVEMENTS and beat["angle"] in CAMERA_ANGLES
        assert set(beat["who"]) <= set(characters) and {name.split("@")[0] for name in beat["sfx"]} <= set(sound_names())
        assert len(beat["hi"]) == len(beat["en"]) == 2


@pytest.mark.parametrize("template", TEMPLATES.templates, ids=lambda t: t["id"])
@pytest.mark.parametrize("language", list(Language))
@pytest.mark.parametrize(("duration", "scenes"), [(30, 6), (45, 8), (45, 10), (60, 7), (90, 10)])
def test_every_template_fits_every_length(template, language, duration, scenes, engine, planner, characters, settings):
    config = JobConfig(topic="any topic", language=language, duration_seconds=duration, scene_count=scenes)
    story = engine.generate(config, template_id=template["id"])
    plan = planner.plan(story, config, characters)
    assert len(plan.scenes) == scenes
    assert sum(s.duration for s in plan.scenes) == pytest.approx(duration, abs=0.01)
    spoken = sum(estimate_seconds(s.narration, language) for s in plan.scenes)
    assert spoken <= speech_budget(duration, scenes, settings.narration) * settings.narration.max_speedup
    assert not [w for w in plan.warnings if "too long" in w or "same shot" in w]


def test_topic_picks_the_matching_story(engine, shiva_config):
    story = engine.generate(shiva_config)
    assert story.provider == "template:shiva_markandeya"
    assert story.source_type == "traditional_retelling"
    assert story.hook and story.climax and story.ending and story.call_to_action
    assert "शरण" in story.climax and story.beats[4].speaker == "shiva"


@pytest.mark.parametrize(("topic", "expected"), [
    ("Create a 45-second video about Krishna lifting Govardhan", "krishna_govardhan"),
    ("अर्जुन और चिड़िया की आँख", "mahabharata_birds_eye"),
    ("The squirrel who helped Rama", "ramayana_squirrel"),
    ("Why is Shiva called Neelkanth", "shiva_neelkanth"),
])
def test_topic_matching(topic, expected):
    assert TEMPLATES.match(topic, None).template["id"] == expected


def test_unknown_topic_is_admitted_not_hidden(engine):
    story = engine.generate(JobConfig(topic="Ganesha and the moon", duration_seconds=45, scene_count=8))
    assert any("cannot write new stories" in w for w in story.warnings)


def test_too_many_scenes_for_the_duration(engine):
    with pytest.raises(InputError, match="do not fit"):
        engine.generate(JobConfig(topic="Shiva", duration_seconds=30, scene_count=10))


def test_edited_story_in_the_wrong_language_is_rejected(engine, shiva_config):
    story = engine.generate(shiva_config)
    story.beats[1].narration = "This is English"
    with pytest.raises(InputError, match="Scene 2 is not written in Hindi"):
        engine.check(story, shiva_config)


def test_scene_json_has_the_agreed_fields(engine, planner, shiva_config, characters):
    plan = planner.plan(engine.generate(shiva_config), shiva_config, characters)
    assert set(json.loads(plan.scenes[0].model_dump_json())) >= {
        "scene_id", "duration", "narration", "visual_description", "positive_prompt", "negative_prompt",
        "character_ids", "environment", "camera_angle", "camera_movement", "lighting", "animation_instructions",
        "sound_effects"}
    assert "Lord Shiva, ash-blue skin" in plan.scenes[4].positive_prompt


def test_unknown_character_is_rejected(engine, planner, shiva_config, characters):
    story = engine.generate(shiva_config)
    story.beats[0].character_ids = ["ganesha"]
    with pytest.raises(InputError, match="unknown characters: ganesha"):
        planner.plan(story, shiva_config, characters)


def test_sentence_split_handles_danda():
    assert split_sentences("तूफ़ानी रात। बस एक दीपक।") == ["तूफ़ानी रात।", "बस एक दीपक।"]
    assert split_sentences("One. Two? Three") == ["One.", "Two?", "Three"]


# --- local language model --------------------------------------------------------------------------

@pytest.fixture
def fake_ollama():
    """A minimal Ollama server; `state['content']` is what the model 'writes'."""
    state = {"content": "", "requests": []}

    class Handler(BaseHTTPRequestHandler):
        def _send(self, payload):
            body = json.dumps(payload).encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            self._send({"models": [{"name": "test-model:latest"}]})

        def do_POST(self):
            state["requests"].append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            self._send({"message": {"content": state["content"]}})

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    Thread(target=server.serve_forever, daemon=True).start()
    state["url"] = f"http://127.0.0.1:{server.server_port}"
    yield state
    server.shutdown()


def _llm_engine(settings, url, model="test-model"):
    llm = LocalLLMStoryProvider(LocalLLMSettings(url=url, model=model, timeout_seconds=5), STYLE,
                                ["shiva", "devotee"], ["bell"])
    return StoryEngine({"template": TEMPLATES, "local_llm": llm}, settings.narration)


def _llm_story(scenes):
    beat = {"role": "setup", "narration": "Ganesha looked at the moon.", "visual_description": "a moonlit hill",
            "animation_instructions": "", "environment": "himalaya", "lighting": "moonlit_night",
            "camera_angle": "wide shot", "camera_movement": "zoom_in", "character_ids": [], "sound_effects": []}
    return json.dumps({"title": "The Moon's Lesson", "story": "A story.", "call_to_action": "Follow.",
                       "source_note": "Invented.", "source_type": "original_fiction", "category": "folklore",
                       "beats": [beat] * scenes})


def test_local_model_story_is_used(settings, fake_ollama):
    fake_ollama["content"] = _llm_story(6)
    config = JobConfig(topic="Ganesha and the moon", language="en", duration_seconds=30, scene_count=6,
                       story_provider="local_llm")
    story = _llm_engine(settings, fake_ollama["url"]).generate(config)
    assert story.provider == "local_llm:test-model" and story.title == "The Moon's Lesson"
    prompt = fake_ollama["requests"][0]["messages"][0]["content"]
    assert "Ganesha and the moon" in prompt and "$" not in prompt


@pytest.mark.parametrize("content", ["not json", _llm_story(3)])
def test_bad_model_output_falls_back_and_says_so(settings, fake_ollama, content):
    fake_ollama["content"] = content
    config = JobConfig(topic="Shiva devotion", language="en", duration_seconds=30, scene_count=6,
                       story_provider="local_llm")
    story = _llm_engine(settings, fake_ollama["url"]).generate(config)
    assert story.provider.startswith("template:") and "was not used" in story.warnings[0]


def test_unconfigured_model_is_reported():
    provider = LocalLLMStoryProvider(LocalLLMSettings(url="", model="", timeout_seconds=1), STYLE, [], [])
    with pytest.raises(ProviderUnavailableError, match="LOCAL_LLM_URL"):
        provider.check_available()
