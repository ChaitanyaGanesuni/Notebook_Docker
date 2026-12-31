"""Where things live. Everything private sits under data/, projects/ and secrets/ (git-ignored)."""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(os.environ.get("STUDIO_HOME", Path(__file__).resolve().parent.parent))
ASSETS = Path(__file__).resolve().parent.parent / "assets"
DATA = ROOT / "data"
PROJECTS = ROOT / "projects"
SECRETS = ROOT / "secrets"
DB = DATA / "studio.db"


def project(slug: str) -> Path:
    if not slug or "/" in slug or slug.startswith("."):
        raise ValueError(f"Bad project name: {slug!r}")
    return PROJECTS / slug
