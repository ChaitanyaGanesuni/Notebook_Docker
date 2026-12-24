"""What the API accepts and returns."""

import uuid
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    StringConstraints,
)

LONG = 2_000_000


def _clean(v: Any) -> Any:
    # PostgreSQL cannot store NUL characters in text.
    return v.replace("\x00", "") if isinstance(v, str) else v


def _cut(limit: int):
    """Shortens a label instead of refusing it, so that one long title cannot stop a device from syncing."""
    return BeforeValidator(lambda v: _clean(v)[:limit] if isinstance(v, str) else v)


def _stamp(d: datetime) -> str:
    # The desktop compares these as text, so every one must have the same shape.
    return f"{d.astimezone(UTC):%Y-%m-%dT%H:%M:%S.%f}Z"


Time = Annotated[AwareDatetime, PlainSerializer(_stamp, return_type=str)]
Long = Annotated[str, BeforeValidator(_clean), StringConstraints(max_length=LONG)]
Dictated = Annotated[str, BeforeValidator(_clean), StringConstraints(min_length=1, max_length=200_000)]
Instructions = Annotated[str, BeforeValidator(_clean), StringConstraints(max_length=8_000)]
Label = Annotated[str, _cut(200)]
Short = Annotated[str, _cut(40)]
Title = Annotated[str, _cut(500)]
Name = Annotated[str, BeforeValidator(_clean), StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Email = Annotated[EmailStr, StringConstraints(max_length=320), AfterValidator(str.lower)]
Password = Annotated[str, StringConstraints(min_length=10, max_length=200)]


class In(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# Accounts


class Credentials(In):
    email: Email
    password: Annotated[str, StringConstraints(max_length=200)]


class NewAccount(In):
    email: Email
    password: Password


class RefreshIn(In):
    refresh_token: Annotated[str, StringConstraints(max_length=200)] | None = None


class Tokens(Out):
    access_token: str
    # Left out for browsers, which get it as a cookie that scripts cannot read.
    refresh_token: str | None = None
    token_type: str = "bearer"  # noqa: S105


class Account(Out):
    id: uuid.UUID
    email: str
    created_at: Time


class PasswordChange(In):
    current_password: Annotated[str, StringConstraints(max_length=200)]
    new_password: Password


class DeleteAccount(In):
    password: Annotated[str, StringConstraints(max_length=200)]


class Activity(Out):
    action: str
    detail: str | None
    created_at: Time


# Speech and text


class SegmentModel(In):
    start_ms: Annotated[int, Field(ge=0)]
    end_ms: Annotated[int, Field(ge=0)]
    text: Long


class TranscriptionIn(In):
    """A transcript that was made elsewhere, such as on the user's computer."""

    raw_text: Dictated
    final_text: Long | None = None
    mode: Short = "raw"
    language: Annotated[str, _cut(20)] | None = None
    segments: Annotated[list[SegmentModel], Field(max_length=50_000)] = []
    provider: Label = "Imported"
    model: Label = ""
    duration_ms: Annotated[int, Field(ge=0, le=10**10)] = 0


class TranscriptionOut(Out):
    id: uuid.UUID
    raw_text: str
    final_text: str
    mode: str
    language: str | None
    segments: list[Any]
    provider: str
    model: str
    word_count: int
    duration_ms: int
    target_app: str | None
    created_at: Time
    updated_at: Time


class UploadOut(Out):
    """`id` is null when the caller asked the server not to keep the transcript."""

    id: uuid.UUID | None
    raw_text: str
    language: str | None
    segments: list[SegmentModel]
    provider: str
    model: str
    duration_ms: int


class TransformationIn(In):
    mode: Short
    text: Dictated
    tone: Short | None = None
    length: Short | None = None
    target_language: Short | None = None
    instructions: Instructions | None = None
    vocabulary: Annotated[list[Label], Field(max_length=500)] = []


class TransformationOut(Out):
    text: str
    subject: str | None
    provider: str
    model: str
    used_ai: bool
    unsupported: list[str]
    shortened: bool


# Documents and settings


class DocumentIn(In):
    title: Title = ""
    content: Long = ""


class DocumentOut(Out):
    id: uuid.UUID
    title: str
    content: str
    kind: str
    created_at: Time
    updated_at: Time


class Preferences(In):
    """What the web dashboard remembers. The desktop keeps its own settings on the computer."""

    theme: Literal["paper", "dark", "system"] = "system"


# Sync


class Row(In):
    id: uuid.UUID
    created_at: Time
    updated_at: Time
    deleted_at: Time | None = None


class DocumentRow(Row):
    title: Title
    content: Long
    kind: Annotated[str, _cut(20)] = "document"


class TemplateRow(Row):
    name: Label
    mode: Short
    instructions: Long


class TermRow(Row):
    term: Label
    aliases: Annotated[list[Label], Field(max_length=100)] = []


class TranscriptionRow(Row):
    raw_text: Long
    final_text: Long
    mode: Short
    language: Annotated[str, _cut(20)] | None = None
    segments: Annotated[list[SegmentModel], Field(max_length=50_000)] = []
    provider: Label = ""
    model: Label = ""
    word_count: Annotated[int, Field(ge=0, le=2**31 - 1)] = 0
    duration_ms: Annotated[int, Field(ge=0, le=2**53)] = 0
    target_app: Label | None = None


Rows = Field(max_length=500)


class Changes(In):
    documents: Annotated[list[DocumentRow], Rows] = []
    templates: Annotated[list[TemplateRow], Rows] = []
    personal_dictionary: Annotated[list[TermRow], Rows] = []
    transcriptions: Annotated[list[TranscriptionRow], Rows] = []


class Pushed(Out):
    accepted: int


class Pulled(Out):
    changes: Changes
    cursor: str
    has_more: bool


# Plans


class Used(Out):
    transcription_minutes: float
    transformations: int


class Limits(Out):
    transcription_minutes: int
    transformations: int
    history_days: int | None
    all_modes: bool
    custom_instructions: bool
    workspaces: bool


class PlanOut(Out):
    id: str
    name: str
    limits: Limits
    price: str | None


class Usage(Out):
    plan: str
    status: str
    period_start: Time
    period_end: Time
    used: Used
    plans: list[PlanOut]
    payments_available: bool


class CheckoutIn(In):
    plan: Literal["pro", "business"]


class CheckoutOut(Out):
    url: str


# Teams


class WorkspaceIn(In):
    name: Name


class MemberIn(In):
    email: Email
    role: Literal["admin", "member"] = "member"


class RoleIn(In):
    role: Literal["admin", "member"]


class MemberOut(Out):
    user_id: uuid.UUID
    email: str
    role: str
    accepted: bool


class WorkspaceOut(Out):
    id: uuid.UUID
    name: str
    role: str
    accepted: bool
    created_at: Time


class TemplateIn(In):
    name: Name
    mode: Short
    instructions: Annotated[str, BeforeValidator(_clean), StringConstraints(strip_whitespace=True, min_length=1, max_length=8_000)]


class TemplateOut(Out):
    id: uuid.UUID
    name: str
    mode: str
    instructions: str
    updated_at: Time


class MemberUsage(Out):
    email: str
    transcription_minutes: float
    transformations: int


class ProviderStatus(Out):
    transcription: bool
    ai: bool


class Health(Out):
    status: Literal["ok", "degraded"]
    version: str
    database: bool
    providers: ProviderStatus
    registration_open: bool


class ErrorBody(Out):
    code: str
    message: str


class Error(Out):
    error: ErrorBody
