"""Loads the style guide and the prompt templates."""

import json
from functools import cached_property
from pathlib import Path
from string import Template

from src.config import PROJECT_ROOT


def load_prompt(name: str) -> Template:
    """The part of prompts/<name>.md below the `---` line."""
    text = (PROJECT_ROOT / "prompts" / f"{name}.md").read_text(encoding="utf-8")
    return Template(text.split("\n---\n", 1)[1].strip())


class StyleGuide:
    def __init__(self, path: Path = PROJECT_ROOT / "config" / "style_reference.json"):
        self.data = json.loads(path.read_text(encoding="utf-8"))

    @cached_property
    def environments(self) -> dict[str, str]:
        return self.data["environments"]

    @cached_property
    def lighting(self) -> dict[str, str]:
        return self.data["lighting"]

    @cached_property
    def visual_styles(self) -> dict[str, dict[str, str]]:
        return self.data["visual_styles"]

    @property
    def base_prompt(self) -> str:
        return self.data["base_prompt"]

    @property
    def negative_prompt(self) -> str:
        return self.data["negative_prompt"]

    @property
    def character_reference_prompt(self) -> str:
        return self.data["character_reference_prompt"]
