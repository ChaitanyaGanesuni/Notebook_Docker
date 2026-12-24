"""What routes share: the session, the signed-in account and rate limits."""

import uuid
from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import Settings
from .db import get_db
from .models import AuditEvent, User
from .security import read_access_token, signed_out

_bearer = HTTPBearer(auto_error=False, description="The access token from /auth/login")


def settings(request: Request) -> Settings:
    return request.app.state.settings


Db = Annotated[Session, Depends(get_db)]
Config = Annotated[Settings, Depends(settings)]


def current_user(db: Db, config: Config, token: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]) -> User:
    if token is None:
        raise signed_out()
    # The account is looked up each time, so that a deleted one stops working at once.
    user = db.get(User, read_access_token(token.credentials, config))
    if user is None:
        raise signed_out()
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def client_ip(request: Request) -> str:
    """The address of the caller. X-Forwarded-For is believed only behind a proxy that the operator runs."""
    if request.app.state.settings.trust_proxy:
        # The last entry is the one that the trusted proxy added itself.
        last = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
        if last:
            return last
    return request.client.host if request.client else "unknown"


def limit_ip(name: str, count: int, seconds: int = 60) -> Callable:
    def check(request: Request) -> None:
        request.app.state.limiter.check(f"{name}:{client_ip(request)}", count, seconds)

    return Depends(check)


def limit_user(name: str, count: int, seconds: int = 60) -> Callable:
    def check(request: Request, user: CurrentUser) -> None:
        request.app.state.limiter.check(f"{name}:{user.id}", count, seconds)

    return Depends(check)


def audit(db: Session, user_id: uuid.UUID, action: str, detail: str | None = None) -> None:
    db.add(AuditEvent(user_id=user_id, action=action, detail=detail))
