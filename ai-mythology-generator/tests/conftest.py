import json

import pytest

from src.config import PROJECT_ROOT, load_settings
from src.models import CharacterProfile, JobConfig


@pytest.fixture
def settings(tmp_path):
    """Real settings with every generated file redirected to a temporary folder."""
    return load_settings(data_root=tmp_path, env={})


@pytest.fixture(scope="session")
def characters():
    raw = json.loads((PROJECT_ROOT / "config" / "characters.json").read_text(encoding="utf-8"))
    return {c["character_id"]: CharacterProfile(**c) for c in raw}


@pytest.fixture
def shiva_config():
    """The acceptance-test project from the brief."""
    return JobConfig(topic="Lord Shiva and the Power of Devotion", language="hi", duration_seconds=30, scene_count=6,
                     voice_provider="placeholder", render_profile="draft")
