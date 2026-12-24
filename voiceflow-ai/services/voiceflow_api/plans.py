"""Plans and their limits. They cover work done by this server, never work done on the user's computer."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .errors import ApiError
from .models import Subscription, UsageEvent, utcnow


@dataclass(frozen=True)
class Plan:
    id: str
    name: str
    transcription_minutes: int
    transformations: int
    history_days: int | None
    all_modes: bool
    custom_instructions: bool
    workspaces: bool


PLANS = {
    p.id: p
    for p in (
        Plan("free", "Free", 60, 200, 30, all_modes=False, custom_instructions=False, workspaces=False),
        Plan("pro", "Pro", 1_200, 5_000, 365, all_modes=True, custom_instructions=True, workspaces=False),
        Plan("business", "Business", 6_000, 25_000, None, all_modes=True, custom_instructions=True, workspaces=True),
    )
}
BASIC_MODES = {"raw", "clean", "summary", "bullets"}


def subscription(db: Session, user_id: uuid.UUID) -> Subscription | None:
    return db.scalar(select(Subscription).where(Subscription.user_id == user_id))


def plan_of(db: Session, user_id: uuid.UUID) -> Plan:
    """A plan that has ended, or whose payment failed, counts as Free."""
    s = subscription(db, user_id)
    if not s or s.status != "active" or (s.period_end and s.period_end < utcnow()):
        return PLANS["free"]
    return PLANS.get(s.plan, PLANS["free"])


def history_cutoff(plan: Plan) -> datetime | None:
    """Transcripts older than this are not kept on the server. The user's computer keeps its own copies."""
    return utcnow() - timedelta(days=plan.history_days) if plan.history_days else None


def period(now: datetime | None = None) -> tuple[datetime, datetime]:
    """Usage is counted by calendar month, in UTC."""
    now = now or utcnow()
    start = datetime(now.year, now.month, 1, tzinfo=UTC)
    return start, datetime(now.year + now.month // 12, now.month % 12 + 1, 1, tzinfo=UTC)


def used(db: Session, user_id: uuid.UUID) -> dict[str, float]:
    start, _ = period()
    base = select(func.coalesce(func.sum(UsageEvent.audio_ms), 0), func.count()).where(
        UsageEvent.user_id == user_id, UsageEvent.created_at >= start
    )
    audio_ms, _ = db.execute(base.where(UsageEvent.kind == "dictation")).one()
    _, count = db.execute(base.where(UsageEvent.kind == "transformation")).one()
    return {"transcription_minutes": round(int(audio_ms) / 60_000, 2), "transformations": count}


def require_minutes(db: Session, user_id: uuid.UUID, minutes: float) -> None:
    plan = plan_of(db, user_id)
    if used(db, user_id)["transcription_minutes"] + minutes > plan.transcription_minutes:
        raise ApiError(
            402,
            "quota_exceeded",
            f"This would go over the {plan.transcription_minutes} minutes of transcription in your {plan.name} plan this month.",
        )


def require_transformation(db: Session, user_id: uuid.UUID, mode: str, instructions: bool) -> None:
    plan = plan_of(db, user_id)
    if not plan.all_modes and mode not in BASIC_MODES:
        raise ApiError(
            402, "plan_required", f"The {plan.name} plan covers clean up, summaries and bullet points. This form needs the Pro plan."
        )
    if instructions and not plan.custom_instructions:
        raise ApiError(
            402, "plan_required", f"Templates and custom instructions are not part of the {plan.name} plan. They need the Pro plan."
        )
    if used(db, user_id)["transformations"] >= plan.transformations:
        raise ApiError(402, "quota_exceeded", f"You have used the {plan.transformations} AI rewrites in your {plan.name} plan this month.")
