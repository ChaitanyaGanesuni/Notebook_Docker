"""Reusable character profiles and their reference images."""

import hashlib
import json
import logging
from pathlib import Path

from providers.base import ImageProvider, ImageRequest
from src.assets import fingerprint
from src.config import PROJECT_ROOT, Settings
from src.errors import InputError
from src.image_engine import import_image, validate_image
from src.models import CharacterProfile
from src.style import StyleGuide, load_prompt

logger = logging.getLogger(__name__)


class CharacterEngine:
    """Built-in profiles come from config/characters.json; edits are kept in data/characters.json."""

    def __init__(self, settings: Settings, style: StyleGuide):
        self.settings = settings
        self.style = style
        self.prompt = load_prompt("character_prompt")
        self.defaults_path = PROJECT_ROOT / "config" / "characters.json"
        self.overrides_path = settings.data_path("data/characters.json")
        self.references = settings.data_path(settings.paths.character_refs)

    @staticmethod
    def _read(path: Path) -> dict[str, CharacterProfile]:
        if not path.exists():
            return {}
        profiles = (CharacterProfile(**raw) for raw in json.loads(path.read_text(encoding="utf-8")))
        return {p.character_id: p for p in profiles}

    def all(self) -> dict[str, CharacterProfile]:
        return {**self._read(self.defaults_path), **self._read(self.overrides_path)}

    def built_in(self) -> list[str]:
        return list(self._read(self.defaults_path))

    def is_edited(self, character_id: str) -> bool:
        return character_id in self._read(self.overrides_path)

    def get(self, character_id: str) -> CharacterProfile:
        try:
            return self.all()[character_id]
        except KeyError:
            raise InputError(f"There is no character called '{character_id}'.") from None

    def _write_overrides(self, overrides: dict[str, CharacterProfile]) -> None:
        self.overrides_path.parent.mkdir(parents=True, exist_ok=True)
        payload = [p.model_dump() for p in overrides.values()]
        self.overrides_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    def save(self, profile: CharacterProfile) -> None:
        self._write_overrides({**self._read(self.overrides_path), profile.character_id: profile})

    def reset(self, character_id: str) -> None:
        """Drop edits. A character that has no built-in version is removed."""
        overrides = self._read(self.overrides_path)
        overrides.pop(character_id, None)
        self._write_overrides(overrides)

    def set_reference(self, character_id: str, data: bytes) -> CharacterProfile:
        """Use the person's own picture as this character's reference."""
        profile = self.get(character_id)
        path = self.references / character_id / "custom.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        import_image(data, path)
        stored = path.resolve().relative_to(self.settings.data_root.resolve()).as_posix()
        profile = profile.model_copy(update={"reference_image_path": stored})
        self.save(profile)
        return profile

    @staticmethod
    def profile_key(profile: CharacterProfile) -> dict:
        """The parts of a profile that change how it is drawn."""
        return profile.model_dump(exclude={"reference_image_path", "name", "realistic_face", "realistic_clothes", "voice_style"})

    def reference_prompt(self, profile: CharacterProfile) -> str:
        text = self.prompt.substitute(profile.model_dump(), reference_style=self.style.character_reference_prompt,
                                      base_prompt=self.style.base_prompt)
        return ", ".join(part.strip() for part in text.split(",") if part.strip() and part.strip() != "none")

    def existing_reference(self, profile: CharacterProfile, provider_name: str) -> Path | None:
        if profile.reference_image_path:
            path = self.settings.data_path(profile.reference_image_path)
            return path if path.exists() else None
        path = self.references / profile.character_id / f"{provider_name}.png"
        return path if path.exists() else None

    def ensure_reference(self, profile: CharacterProfile, provider: ImageProvider) -> tuple[Path, bool]:
        """Return (reference image, whether it was generated now). Generated once per look and provider."""
        if profile.reference_image_path:
            custom = self.settings.data_path(profile.reference_image_path)
            if not custom.exists():
                raise InputError(f"The reference image for {profile.name} is missing: {profile.reference_image_path}")
            return custom, False
        width, height = provider.output_size((540, 960))
        prompt = self.reference_prompt(profile)
        key = fingerprint(self.profile_key(profile), prompt, provider.name, provider.settings_key(), width, height)
        path = self.references / profile.character_id / f"{provider.name}.png"
        key_path = path.with_suffix(".key")
        if path.exists() and key_path.exists() and key_path.read_text() == key:
            return path, False
        path.parent.mkdir(parents=True, exist_ok=True)
        seed = int(hashlib.sha256(profile.character_id.encode()).hexdigest()[:7], 16)
        provider.generate(ImageRequest(
            output_path=path, positive_prompt=prompt, negative_prompt=self.style.negative_prompt, seed=seed,
            width=width, height=height, characters=[profile], is_character_reference=True))
        validate_image(path)
        key_path.write_text(key)
        logger.info("Generated %s reference for %s", provider.name, profile.character_id)
        return path, True
