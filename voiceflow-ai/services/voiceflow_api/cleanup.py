"""Deletes what the server no longer needs. It runs once a day and with `voiceflow-admin cleanup`."""

import asyncio
import logging
from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, sessionmaker

from .models import SYNCED, AuditEvent, Recording, RefreshToken, Transcription, User, utcnow
from .plans import history_cutoff, plan_of

log = logging.getLogger("voiceflow")
# A device that was off for longer than this keeps rows that were deleted elsewhere.
TOMBSTONES = timedelta(days=180)
AUDIT = timedelta(days=365)


def run(db: Session) -> dict[str, int]:
    now = utcnow()
    n = {
        "sessions": db.execute(delete(RefreshToken).where(RefreshToken.expires_at < now)).rowcount,
        "deleted_rows": 0,
        "expired_transcripts": 0,
    }
    for model, _ in SYNCED.values():
        n["deleted_rows"] += db.execute(delete(model).where(model.deleted_at < now - TOMBSTONES)).rowcount
    for user_id in db.scalars(select(User.id)).all():
        cutoff = history_cutoff(plan_of(db, user_id))
        if cutoff:
            # Removed without a trace, so that the user's own computers keep their copies.
            n["expired_transcripts"] += db.execute(
                delete(Transcription).where(Transcription.user_id == user_id, Transcription.created_at < cutoff)
            ).rowcount
    db.execute(delete(Recording).where(Recording.created_at < now - AUDIT))
    n["audit_events"] = db.execute(delete(AuditEvent).where(AuditEvent.created_at < now - AUDIT)).rowcount
    db.commit()
    return n


async def every_day(sessions: sessionmaker[Session]) -> None:
    def once():
        with sessions() as db:
            return run(db)

    while True:
        try:
            log.info("cleanup %s", await asyncio.to_thread(once))
        except Exception:
            log.exception("cleanup failed")
        await asyncio.sleep(86_400)
