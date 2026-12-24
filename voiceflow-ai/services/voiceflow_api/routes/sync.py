"""Sync between a user's computers. The newer edit of a row wins."""

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from .. import plans, security
from ..deps import CurrentUser, Db, limit_user
from ..models import BLANK, SYNCED, Transcription, utcnow
from ..schemas import Changes, Pulled, Pushed

router = APIRouter(prefix="/sync", tags=["Sync"])
PAGE = 200


@router.post("/push", dependencies=[limit_user("push", 120)])
def push(body: Changes, user: CurrentUser, db: Db) -> Pushed:
    """Takes changes from one device. Rows that are older than the server's are ignored."""
    cutoff = plans.history_cutoff(plans.plan_of(db, user.id))
    # A computer with a wrong clock must not win against every later edit.
    latest = utcnow() + timedelta(days=1)
    total = sum(len(getattr(body, name)) for name in SYNCED)
    rev = security.next_rev(db, user.id, total) if total else 0
    accepted = 0
    for name, (model, cols) in SYNCED.items():
        incoming = getattr(body, name)
        ids = [r.id for r in incoming]
        known = {r.id: r for r in db.scalars(select(model).where(model.user_id == user.id, model.id.in_(ids)))} if ids else {}
        for r in incoming:
            row = known.get(r.id)
            if row is None:
                if r.deleted_at or (model is Transcription and cutoff and r.created_at < cutoff):
                    continue
                row = known[r.id] = model(user_id=user.id, id=r.id, created_at=r.created_at)
                db.add(row)
            elif row.updated_at >= r.updated_at:
                continue
            values = r.model_dump(include=set(cols))
            if r.deleted_at:
                values |= BLANK[name]
            for k, v in values.items():
                setattr(row, k, v)
            row.updated_at, row.deleted_at, row.rev = min(r.updated_at, latest), r.deleted_at, rev
            rev += 1
            accepted += 1
    db.commit()
    return Pushed(accepted=accepted)


@router.get("/pull")
def pull(user: CurrentUser, db: Db, since: Annotated[int, Query(ge=0, le=2**62)] = 0, transcripts: bool = False) -> Pulled:
    """Everything that changed after the cursor `since`. Call it again with the new cursor while `has_more` is true."""
    cutoff = plans.history_cutoff(plans.plan_of(db, user.id))
    found = []
    for name, (model, _) in SYNCED.items():
        q = select(model).where(model.user_id == user.id, model.rev > since)
        if model is Transcription:
            if not transcripts:
                continue
            if cutoff:
                q = q.where(Transcription.created_at >= cutoff)
        found += [(row.rev, name, row) for row in db.scalars(q.order_by(model.rev).limit(PAGE + 1))]
    found.sort(key=lambda x: x[0])
    page = found[:PAGE]
    changes: dict[str, list] = {}
    for _, name, row in page:
        fields = ("id", "created_at", "updated_at", "deleted_at", *SYNCED[name][1])
        changes.setdefault(name, []).append({f: getattr(row, f) for f in fields})
    return Pulled(changes=Changes.model_validate(changes), cursor=str(page[-1][0] if page else since), has_more=len(found) > PAGE)
