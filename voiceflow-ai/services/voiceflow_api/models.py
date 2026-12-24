"""Tables. The twelve that the desktop also has share their names and columns with database/local.

Rows that sync have the key (user_id, id). The desktop chooses their ids, so one account can never
reach or block a row of another by sending its id.
"""

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    Uuid,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.types import TypeDecorator


def utcnow() -> datetime:
    return datetime.now(UTC)


class UtcDateTime(TypeDecorator):
    """SQLite drops the time zone. This puts it back."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_result_value(self, value, dialect):
        return value.replace(tzinfo=UTC) if value is not None and value.tzinfo is None else value


class Base(DeclarativeBase):
    type_annotation_map = {uuid.UUID: Uuid(), datetime: UtcDateTime(), dict[str, Any]: JSON(), list[Any]: JSON()}  # noqa: RUF012


class Stamped:
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=utcnow)


def _user_fk(**kw) -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), **kw)


class Owned(Stamped):
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = _user_fk()


class Synced(Stamped):
    """`rev` counts up for each account. A device asks for everything after the last one it saw."""

    user_id: Mapped[uuid.UUID] = _user_fk(primary_key=True)
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    deleted_at: Mapped[datetime | None]
    rev: Mapped[int] = mapped_column(BigInteger)


class User(Stamped, Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(10), default="cloud")
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    sync_rev: Mapped[int] = mapped_column(BigInteger, default=0)


class RefreshToken(Owned, Base):
    """Only a hash is stored. Tokens from one sign-in share a family, which ends if one is stolen and reused."""

    __tablename__ = "refresh_tokens"
    __table_args__ = (Index("refresh_tokens_family", "family"),)
    family: Mapped[uuid.UUID]
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime]
    used_at: Mapped[datetime | None]


class UserSettings(Owned, Base):
    __tablename__ = "user_settings"
    user_id: Mapped[uuid.UUID] = _user_fk(unique=True)
    data: Mapped[dict[str, Any]]


class ProviderSettings(Owned, Base):
    """Which provider served an account. The server's own keys come from its environment and are never stored here."""

    __tablename__ = "provider_settings"
    __table_args__ = (Index("provider_settings_kind", "user_id", "kind", unique=True),)
    kind: Mapped[str] = mapped_column(String(10))
    preset: Mapped[str] = mapped_column(String(40))
    base_url: Mapped[str] = mapped_column(String(500))
    model: Mapped[str] = mapped_column(String(200))


class Recording(Owned, Base):
    """Facts about audio that was processed. The audio itself is deleted as soon as it was transcribed."""

    __tablename__ = "recordings"
    __table_args__ = (Index("recordings_user", "user_id", "created_at"),)
    source: Mapped[str] = mapped_column(String(20))
    file_path: Mapped[str | None] = mapped_column(String(500))
    duration_ms: Mapped[int] = mapped_column(BigInteger)
    expires_at: Mapped[datetime | None]


class Transcription(Synced, Base):
    __tablename__ = "transcriptions"
    __table_args__ = (Index("transcriptions_recent", "user_id", "created_at"), Index("transcriptions_rev", "user_id", "rev"))
    recording_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("recordings.id", ondelete="SET NULL"))
    raw_text: Mapped[str] = mapped_column(Text)
    final_text: Mapped[str] = mapped_column(Text)
    mode: Mapped[str] = mapped_column(String(40))
    language: Mapped[str | None] = mapped_column(String(20))
    segments: Mapped[list[Any]] = mapped_column(default=list)
    provider: Mapped[str] = mapped_column(String(200))
    model: Mapped[str] = mapped_column(String(200))
    word_count: Mapped[int]
    duration_ms: Mapped[int] = mapped_column(BigInteger)
    target_app: Mapped[str | None] = mapped_column(String(200))


class TransformationJob(Owned, Base):
    __tablename__ = "transformation_jobs"
    __table_args__ = (
        ForeignKeyConstraint(["user_id", "transcription_id"], ["transcriptions.user_id", "transcriptions.id"], ondelete="CASCADE"),
        CheckConstraint("status IN ('succeeded', 'failed')", name="transformation_jobs_status"),
        Index("transformation_jobs_user", "user_id", "created_at"),
    )
    transcription_id: Mapped[uuid.UUID | None]
    mode: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(20))
    error_code: Mapped[str | None] = mapped_column(String(60))
    provider: Mapped[str | None] = mapped_column(String(200))
    model: Mapped[str | None] = mapped_column(String(200))
    elapsed_ms: Mapped[int]


class Document(Synced, Base):
    __tablename__ = "documents"
    __table_args__ = (Index("documents_recent", "user_id", "updated_at"), Index("documents_rev", "user_id", "rev"))
    title: Mapped[str] = mapped_column(String(500))
    content: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(String(20), default="document")


class Template(Synced, Base):
    __tablename__ = "templates"
    __table_args__ = (Index("templates_rev", "user_id", "rev"),)
    name: Mapped[str] = mapped_column(String(200))
    mode: Mapped[str] = mapped_column(String(40))
    instructions: Mapped[str] = mapped_column(Text)


class DictionaryEntry(Synced, Base):
    __tablename__ = "personal_dictionary"
    __table_args__ = (Index("personal_dictionary_rev", "user_id", "rev"),)
    term: Mapped[str] = mapped_column(String(200))
    aliases: Mapped[list[Any]] = mapped_column(default=list)


class UsageEvent(Owned, Base):
    """Counts only, never text, so that limits and statistics survive deleting history."""

    __tablename__ = "usage_events"
    __table_args__ = (Index("usage_events_time", "user_id", "kind", "created_at"),)
    kind: Mapped[str] = mapped_column(String(20))
    words: Mapped[int] = mapped_column(default=0)
    audio_ms: Mapped[int] = mapped_column(BigInteger, default=0)
    language: Mapped[str | None] = mapped_column(String(20))
    mode: Mapped[str | None] = mapped_column(String(40))


class Subscription(Owned, Base):
    __tablename__ = "subscriptions"
    user_id: Mapped[uuid.UUID] = _user_fk(unique=True)
    plan: Mapped[str] = mapped_column(String(20), default="free")
    status: Mapped[str] = mapped_column(String(20), default="active")
    provider: Mapped[str | None] = mapped_column(String(40))
    provider_ref: Mapped[str | None] = mapped_column(String(200))
    period_end: Mapped[datetime | None]


class AuditEvent(Owned, Base):
    __tablename__ = "audit_events"
    __table_args__ = (Index("audit_events_time", "user_id", "created_at"),)
    action: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str | None] = mapped_column(String(500))


class Workspace(Stamped, Base):
    __tablename__ = "workspaces"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100))
    owner_id: Mapped[uuid.UUID] = _user_fk()


class WorkspaceMember(Stamped, Base):
    __tablename__ = "workspace_members"
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[uuid.UUID] = _user_fk(primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(10))
    # Nobody joins a team without agreeing to it.
    accepted: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))


class WorkspaceTemplate(Stamped, Base):
    __tablename__ = "workspace_templates"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    mode: Mapped[str] = mapped_column(String(40))
    instructions: Mapped[str] = mapped_column(Text)


SYNCED: dict[str, tuple[type[Synced], tuple[str, ...]]] = {
    "documents": (Document, ("title", "content", "kind")),
    "templates": (Template, ("name", "mode", "instructions")),
    "personal_dictionary": (DictionaryEntry, ("term", "aliases")),
    "transcriptions": (
        Transcription,
        ("raw_text", "final_text", "mode", "language", "segments", "provider", "model", "word_count", "duration_ms", "target_app"),
    ),
}
BLANK: dict[str, dict[str, Any]] = {
    "documents": {"title": "", "content": ""},
    "templates": {"instructions": ""},
    "personal_dictionary": {"aliases": []},
    "transcriptions": {"raw_text": "", "final_text": "", "segments": [], "target_app": None},
}
