"""Loads packages/shared/transformations.json, the one definition of every mode and prompt."""

import json
import os
from dataclasses import dataclass, field
from pathlib import Path


def shared_dir() -> Path:
    """The shared folder of the repository, or VOICEFLOW_SHARED_DIR when it was installed elsewhere."""
    custom = os.environ.get("VOICEFLOW_SHARED_DIR")
    return Path(custom) if custom else Path(__file__).resolve().parents[2] / "packages" / "shared"


class UnknownChoice(ValueError):
    """A mode or language that does not exist, or instructions that are missing. Safe to show to the user."""


@dataclass(frozen=True)
class Mode:
    id: str
    label: str
    needs_ai: bool
    format: str
    instruction: str
    strict: bool = False
    own_words: bool = False
    translates: bool = False
    needs_instructions: bool = False
    guard: dict | None = None


@dataclass(frozen=True)
class Catalog:
    preamble: list[str]
    missing_marker: str
    tones: dict[str, str]
    lengths: dict[str, str]
    languages: dict[str, str]
    modes: dict[str, Mode]
    raw: dict = field(repr=False)

    def mode(self, id: str) -> Mode:
        try:
            return self.modes[id]
        except KeyError:
            raise UnknownChoice(f"Unknown mode “{id}”.") from None

    def language(self, id: str) -> str:
        try:
            return self.languages[id]
        except KeyError:
            raise UnknownChoice(f"Unsupported language “{id}”.") from None


def _load() -> Catalog:
    d = json.loads((shared_dir() / "transformations.json").read_text(encoding="utf-8"))
    fields = Mode.__dataclass_fields__
    return Catalog(
        preamble=d["preamble"],
        missing_marker=d["missing_marker"],
        tones={t["id"]: t["instruction"] for t in d["tones"]},
        lengths={t["id"]: t["instruction"] for t in d["lengths"]},
        languages={x["id"]: x["label"] for x in d["languages"]},
        modes={m["id"]: Mode(**{k: v for k, v in m.items() if k in fields}) for m in d["modes"]},
        raw=d,
    )


CATALOG = _load()
