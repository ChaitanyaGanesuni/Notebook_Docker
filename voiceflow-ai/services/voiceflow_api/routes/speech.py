"""Transcriptions and transformations."""

import logging
import time
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, File, Form, Query, Request, UploadFile
from pydantic import AwareDatetime, StringConstraints
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from voiceflow_ai import AiError, engine
from voiceflow_ai.catalog import CATALOG
from voiceflow_stt import audio, transcribe

from .. import plans, security
from ..db import like
from ..deps import Config, CurrentUser, Db, limit_user
from ..errors import ApiError, not_found
from ..models import BLANK, Recording, Transcription, TransformationJob, UsageEvent, User, utcnow
from ..schemas import SegmentModel, TranscriptionIn, TranscriptionOut, TransformationIn, TransformationOut, UploadOut

router = APIRouter()
log = logging.getLogger("voiceflow")


@contextmanager
def reserve(db: Session, user: User, check: Callable[[], None], **event) -> Iterator[None]:
    """Counts the work before it starts, so that parallel requests cannot pass the limit together.
    The count is taken back if the work fails. No transaction stays open while a provider works."""
    security.lock_account(db, user.id)
    check()
    row = UsageEvent(user_id=user.id, **event)
    db.add(row)
    db.commit()
    try:
        yield
    except BaseException:
        db.rollback()
        db.execute(delete(UsageEvent).where(UsageEvent.id == row.id))
        db.commit()
        raise


def words(text: str) -> int:
    return len(text.split())


@router.post("/transcriptions/upload", tags=["Transcription"], dependencies=[limit_user("upload", 30)])
def upload(
    user: CurrentUser,
    db: Db,
    request: Request,
    config: Config,
    file: Annotated[UploadFile, File(description="Any common audio or video file")],
    language: Annotated[str | None, Form(description="The language spoken, such as “hi”. Leave it out to detect it.")] = None,
    vocabulary: Annotated[str | None, StringConstraints(max_length=2_000), Form(description="Names and terms to listen for")] = None,
    save: Annotated[bool, Form(description="Keep the transcript in the account’s history")] = True,
) -> UploadOut:
    """Transcribes a recording in the language that was spoken. It never translates. The audio is deleted afterwards."""
    stt = request.app.state.stt
    if stt is None:
        raise AiError("stt_not_configured", "This server has no transcription service. Ask its administrator to set one up.")
    if language in ("", "auto"):
        language = None
    if language:
        CATALOG.language(language)
    limit = config.max_upload_mb * 1_000_000
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise ApiError(413, "too_large", f"This file is larger than the limit of {config.max_upload_mb} MB.")
    samples = audio.decode(data, config.max_audio_minutes * 60)
    del data
    ms = len(samples) * 1000 // audio.SAMPLE_RATE
    with reserve(db, user, lambda: plans.require_minutes(db, user.id, ms / 60_000), kind="dictation", audio_ms=ms, language=language):
        t = transcribe(stt, samples, language, vocabulary)
    saved = None
    if save:
        rec = Recording(user_id=user.id, source="upload", duration_ms=ms)
        db.add(rec)
        db.flush()
        saved = Transcription(
            user_id=user.id,
            rev=security.next_rev(db, user.id),
            recording_id=rec.id,
            raw_text=t.text,
            final_text=t.text,
            mode="raw",
            language=t.language,
            segments=[{"start_ms": s.start_ms, "end_ms": s.end_ms, "text": s.text} for s in t.segments],
            provider=stt.name,
            model=t.model,
            word_count=words(t.text),
            duration_ms=ms,
        )
        db.add(saved)
        db.commit()
    return UploadOut(
        id=saved.id if saved else None,
        raw_text=t.text,
        language=t.language,
        provider=stt.name,
        model=t.model,
        duration_ms=ms,
        segments=[SegmentModel(start_ms=s.start_ms, end_ms=s.end_ms, text=s.text) for s in t.segments],
    )


@router.post("/transcriptions", status_code=201, tags=["Transcription"], dependencies=[limit_user("write", 120)])
def create(body: TranscriptionIn, user: CurrentUser, db: Db) -> TranscriptionOut:
    """Saves a transcript that was made elsewhere. Use /transcriptions/upload to transcribe audio."""
    final = body.final_text if body.final_text is not None else body.raw_text
    row = Transcription(
        user_id=user.id,
        rev=security.next_rev(db, user.id),
        word_count=words(final),
        final_text=final,
        **body.model_dump(exclude={"final_text"}),
    )
    db.add(row)
    db.commit()
    return TranscriptionOut.model_validate(row)


def _visible(db: Session, user: User):
    q = select(Transcription).where(Transcription.user_id == user.id, Transcription.deleted_at.is_(None))
    cutoff = plans.history_cutoff(plans.plan_of(db, user.id))
    return q.where(Transcription.created_at >= cutoff) if cutoff else q


@router.get("/transcriptions", tags=["Transcription"])
def recent(
    user: CurrentUser,
    db: Db,
    query: Annotated[str, Query(max_length=200)] = "",
    before: Annotated[AwareDatetime | None, Query(description="`created_at` of the last item you have")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[TranscriptionOut]:
    q = _visible(db, user)
    if query.strip():
        q = q.where(or_(Transcription.raw_text.ilike(like(query), escape="\\"), Transcription.final_text.ilike(like(query), escape="\\")))
    if before:
        q = q.where(Transcription.created_at < before)
    return [TranscriptionOut.model_validate(r) for r in db.scalars(q.order_by(Transcription.created_at.desc()).limit(limit))]


@router.get("/transcriptions/{id}", tags=["Transcription"])
def one(id: uuid.UUID, user: CurrentUser, db: Db) -> TranscriptionOut:
    row = db.scalar(_visible(db, user).where(Transcription.id == id))
    if row is None:
        raise not_found("That transcription")
    return TranscriptionOut.model_validate(row)


def forget(db: Session, row, table: str, now: datetime | None = None) -> None:
    """Clears the content and keeps an empty row, which tells the user's devices to delete theirs."""
    now = now or utcnow()
    for k, v in BLANK[table].items():
        setattr(row, k, v)
    row.deleted_at = row.updated_at = now
    row.rev = security.next_rev(db, row.user_id)


@router.delete("/transcriptions/{id}", status_code=204, tags=["Transcription"])
def remove(id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    security.lock_account(db, user.id)
    row = db.scalar(_visible(db, user).where(Transcription.id == id))
    if row is None:
        raise not_found("That transcription")
    forget(db, row, "transcriptions")
    db.commit()


@router.post("/transformations", tags=["Transformation"], dependencies=[limit_user("transform", 60)])
def transform(body: TransformationIn, user: CurrentUser, db: Db, request: Request) -> TransformationOut:
    """Rewrites text in one of the modes. `unsupported` lists names and numbers in the result that are not in the text.

    `shortened` is true when a mode that keeps everything has left a noticeable part out."""
    mode = CATALOG.mode(body.mode)
    req = engine.Request(**body.model_dump())
    # Refuses missing instructions and unknown languages before anything is counted.
    engine.build_prompt(req)
    if not mode.needs_ai:
        return TransformationOut.model_validate(engine.run(req, None))
    ai = request.app.state.llm
    started = time.monotonic()
    job = TransformationJob(
        user_id=user.id, mode=mode.id, status="succeeded", provider=ai.name if ai else None, model=ai.model if ai else None
    )
    try:
        with reserve(
            db,
            user,
            lambda: plans.require_transformation(db, user.id, mode.id, bool((body.instructions or "").strip())),
            kind="transformation",
            mode=mode.id,
            words=words(body.text),
        ):
            out = engine.run(req, ai)
    except AiError as e:
        job.status, job.error_code = "failed", e.code
        raise
    finally:
        if job.status == "failed" or "out" in locals():
            job.elapsed_ms = int((time.monotonic() - started) * 1000)
            db.add(job)
            db.commit()
    return TransformationOut.model_validate(out)
