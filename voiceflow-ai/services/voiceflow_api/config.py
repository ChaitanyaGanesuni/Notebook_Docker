"""Settings from environment variables. Every one is listed in .env.example."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET = "development-only-secret-do-not-use-in-production"  # noqa: S105


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="VOICEFLOW_", env_file=(Path(__file__).resolve().parents[2] / ".env", ".env"), extra="ignore"
    )

    env: Literal["development", "production"] = "development"
    # Used by `python -m voiceflow_api`. In a container the host must be 0.0.0.0.
    host: str = "127.0.0.1"
    port: int = 8000
    database_url: str = "sqlite:///voiceflow-cloud.db"
    secret_key: SecretStr = SecretStr(DEV_SECRET)
    access_token_minutes: int = 15
    refresh_token_days: int = 60
    registration_open: bool = True
    # Browser origins that may call the API, separated by commas. The desktop app does not need one.
    cors_origins: str = "http://localhost:5173"
    # Set this only when a reverse proxy you control adds X-Forwarded-For.
    trust_proxy: bool = False

    # Folders that are found by themselves when the service runs from the repository.
    web_dir: Path | None = None
    migrations_dir: Path | None = None

    max_upload_mb: int = 100
    max_audio_minutes: int = 180

    stt_provider: Literal["none", "openai", "local"] = "none"
    stt_name: str = "The transcription service"
    stt_base_url: str = "https://api.openai.com/v1"
    stt_api_key: SecretStr | None = None
    stt_model: str = "whisper-1"

    llm_provider: Literal["none", "openai"] = "none"
    llm_name: str = "The AI service"
    llm_base_url: str = "https://api.openai.com/v1"
    llm_api_key: SecretStr | None = None
    llm_model: str = "gpt-4o-mini"

    @model_validator(mode="after")
    def _safe_in_production(self):
        if self.env == "production":
            if len(self.secret_key.get_secret_value()) < 32 or self.secret_key.get_secret_value() == DEV_SECRET:
                raise ValueError("Set VOICEFLOW_SECRET_KEY to a random value of at least 32 characters.")
            if "*" in self.cors_origins:
                raise ValueError("VOICEFLOW_CORS_ORIGINS must list exact origins in production.")
        if self.database_url.startswith(("postgres://", "postgresql://")):
            self.database_url = "postgresql+psycopg://" + self.database_url.split("://", 1)[1]
        return self

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
