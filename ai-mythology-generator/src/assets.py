"""Registers generated files and decides when an existing one can be reused.

Each asset stores a fingerprint of everything that went into it. A stage regenerates a file only
when the fingerprint changes, so resuming skips finished work and an edit redoes only what it affects.
"""

import hashlib
import json
from pathlib import Path

from src.config import Settings
from src.database import Database
from src.models import Asset, AssetKind


def fingerprint(*parts) -> str:
    payload = json.dumps(parts, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(payload.encode()).hexdigest()[:24]


class AssetStore:
    def __init__(self, settings: Settings, db: Database):
        self.settings = settings
        self.db = db

    def directory(self, kind: str, job_id: str) -> Path:
        return self.settings.output_dir(kind, job_id)

    def absolute(self, asset: Asset) -> Path:
        return self.settings.data_path(asset.path)

    def get(self, job_id: str, kind: AssetKind, scene_id: str = "") -> Asset | None:
        """The registered asset, or None when its file is gone or was cut short."""
        asset = self.db.get_asset(job_id, kind, scene_id)
        if asset is None:
            return None
        path = self.absolute(asset)
        return asset if path.is_file() and path.stat().st_size == asset.size else None

    def reusable(self, job_id: str, kind: AssetKind, scene_id: str, expected: str) -> Asset | None:
        asset = self.get(job_id, kind, scene_id)
        return asset if asset and asset.fingerprint == expected else None

    def register(self, job_id: str, kind: AssetKind, path: Path, fingerprint: str, provider: str,
                 scene_id: str = "", is_placeholder: bool = False, meta: dict | None = None) -> Asset:
        try:
            stored = path.resolve().relative_to(self.settings.data_root.resolve()).as_posix()
        except ValueError:
            stored = path.resolve().as_posix()
        asset = Asset(kind=kind, scene_id=scene_id, path=stored, fingerprint=fingerprint,
                      size=path.stat().st_size, provider=provider, is_placeholder=is_placeholder, meta=meta or {})
        self.db.put_asset(job_id, asset)
        return asset
