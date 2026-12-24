"""Documents. They are the same ones that the desktop syncs."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import security
from ..db import like
from ..deps import CurrentUser, Db, limit_user
from ..errors import not_found
from ..models import Document, User, utcnow
from ..schemas import DocumentIn, DocumentOut
from .speech import forget

router = APIRouter(prefix="/documents", tags=["Documents"])


def _find(db: Session, user: User, id: uuid.UUID) -> Document:
    row = db.get(Document, (user.id, id))
    if row is None or row.deleted_at:
        raise not_found("That document")
    return row


@router.get("")
def recent(
    user: CurrentUser, db: Db, query: Annotated[str, Query(max_length=200)] = "", limit: Annotated[int, Query(ge=1, le=200)] = 100
) -> list[DocumentOut]:
    q = select(Document).where(Document.user_id == user.id, Document.deleted_at.is_(None))
    if query.strip():
        q = q.where(or_(Document.title.ilike(like(query), escape="\\"), Document.content.ilike(like(query), escape="\\")))
    return [DocumentOut.model_validate(d) for d in db.scalars(q.order_by(Document.updated_at.desc()).limit(limit))]


@router.post("", status_code=201, dependencies=[limit_user("write", 120)])
def create(body: DocumentIn, user: CurrentUser, db: Db) -> DocumentOut:
    row = Document(user_id=user.id, rev=security.next_rev(db, user.id), **body.model_dump())
    db.add(row)
    db.commit()
    return DocumentOut.model_validate(row)


@router.get("/{id}")
def one(id: uuid.UUID, user: CurrentUser, db: Db) -> DocumentOut:
    return DocumentOut.model_validate(_find(db, user, id))


@router.put("/{id}", dependencies=[limit_user("write", 120)])
def update(id: uuid.UUID, body: DocumentIn, user: CurrentUser, db: Db) -> DocumentOut:
    security.lock_account(db, user.id)
    row = _find(db, user, id)
    row.title, row.content = body.title, body.content
    row.updated_at, row.rev = utcnow(), security.next_rev(db, user.id)
    db.commit()
    return DocumentOut.model_validate(row)


@router.delete("/{id}", status_code=204)
def remove(id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    security.lock_account(db, user.id)
    forget(db, _find(db, user, id), "documents")
    db.commit()
