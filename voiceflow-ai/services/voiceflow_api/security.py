"""Passwords, access tokens and refresh tokens."""

import hashlib
import secrets
import uuid
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from .config import Settings
from .errors import ApiError
from .models import RefreshToken, User, utcnow

_hasher = PasswordHasher()
# Checked when the account does not exist, so that both cases take the same time.
_DUMMY = _hasher.hash(secrets.token_hex(16))
# Two requests of one app can refresh at the same moment. That is not theft.
REUSE_GRACE = timedelta(seconds=30)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def check_password(user: User | None, password: str) -> bool:
    try:
        return _hasher.verify(user.password_hash if user else _DUMMY, password) and user is not None
    except (Argon2Error, InvalidHashError):
        return False


def access_token(user_id: uuid.UUID, s: Settings) -> str:
    now = utcnow()
    claims = {"sub": str(user_id), "iat": now, "exp": now + timedelta(minutes=s.access_token_minutes), "typ": "access"}
    return jwt.encode(claims, s.secret_key.get_secret_value(), "HS256")


def read_access_token(token: str, s: Settings) -> uuid.UUID:
    try:
        claims = jwt.decode(token, s.secret_key.get_secret_value(), ["HS256"], options={"require": ["exp", "sub"]})
        if claims.get("typ") != "access":
            raise ValueError
        return uuid.UUID(claims["sub"])
    except (jwt.PyJWTError, ValueError):
        raise signed_out() from None


def signed_out() -> ApiError:
    return ApiError(401, "not_authenticated", "Sign in to continue.", {"WWW-Authenticate": "Bearer"})


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_refresh_token(db: Session, user_id: uuid.UUID, s: Settings, family: uuid.UUID | None = None) -> str:
    token = secrets.token_urlsafe(48)
    expires = utcnow() + timedelta(days=s.refresh_token_days)
    db.add(RefreshToken(user_id=user_id, family=family or uuid.uuid4(), token_hash=_digest(token), expires_at=expires))
    return token


def rotate(db: Session, token: str, s: Settings) -> tuple[User, str]:
    """Exchanges a refresh token for a new one. Using an old one again ends every session of that sign-in."""
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == _digest(token)).with_for_update())
    now = utcnow()
    if row is None or row.expires_at < now:
        raise signed_out()
    if row.used_at and now - row.used_at > REUSE_GRACE:
        db.execute(delete(RefreshToken).where(RefreshToken.family == row.family))
        db.commit()
        raise signed_out()
    row.used_at = row.used_at or now
    user = db.get_one(User, row.user_id)
    return user, new_refresh_token(db, user.id, s, row.family)


def end_session(db: Session, token: str) -> None:
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == _digest(token)))
    if row:
        db.execute(delete(RefreshToken).where(RefreshToken.family == row.family))


def end_all_sessions(db: Session, user_id: uuid.UUID) -> None:
    db.execute(delete(RefreshToken).where(RefreshToken.user_id == user_id))


def lock_account(db: Session, user_id: uuid.UUID) -> None:
    """Makes requests of one account that count or number something wait for each other."""
    db.execute(select(User.id).where(User.id == user_id).with_for_update())


def next_rev(db: Session, user_id: uuid.UUID, count: int = 1) -> int:
    """Reserves `count` numbers and returns the first. Locks the account's row, so changes from two
    devices get their numbers in the order they commit."""
    last = db.scalar(update(User).where(User.id == user_id).values(sync_rev=User.sync_rev + count).returning(User.sync_rev))
    return last - count + 1
