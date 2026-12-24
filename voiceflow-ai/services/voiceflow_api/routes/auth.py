"""Signing in. The desktop keeps both tokens in the system's credential store. A browser gets the
refresh token as a cookie that scripts cannot read, and keeps the access token in memory."""

from typing import Annotated

from fastapi import APIRouter, Header, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .. import security
from ..deps import Config, CurrentUser, Db, audit, client_ip, limit_ip
from ..errors import ApiError
from ..models import User, utcnow
from ..schemas import Account, Credentials, NewAccount, PasswordChange, RefreshIn, Tokens

router = APIRouter(prefix="/auth", tags=["Accounts"])
COOKIE = "voiceflow_refresh"
PATH = "/api/v1/auth"
Client = Annotated[str | None, Header(alias="X-VoiceFlow-Client", description="Set to “web” to get the refresh token as a cookie")]


def _tokens(response: Response, config: Config, user: User, refresh: str, client: str | None) -> Tokens:
    access = security.access_token(user.id, config)
    if client != "web":
        return Tokens(access_token=access, refresh_token=refresh)
    response.set_cookie(
        COOKIE,
        refresh,
        max_age=config.refresh_token_days * 86_400,
        path=PATH,
        httponly=True,
        secure=config.env == "production",
        samesite="strict",
    )
    return Tokens(access_token=access)


@router.post("/register", status_code=201, response_model_exclude_none=True, dependencies=[limit_ip("register", 5, 600)])
def register(body: NewAccount, db: Db, config: Config, response: Response, client: Client = None) -> Tokens:
    if not config.registration_open:
        raise ApiError(403, "registration_closed", "This server does not accept new accounts.")
    user = User(email=body.email, password_hash=security.hash_password(body.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ApiError(409, "email_taken", "There is already an account with this email. Sign in instead.") from None
    refresh = security.new_refresh_token(db, user.id, config)
    audit(db, user.id, "account_created")
    db.commit()
    return _tokens(response, config, user, refresh, client)


@router.post("/login", response_model_exclude_none=True, dependencies=[limit_ip("login", 20)])
def login(body: Credentials, request: Request, db: Db, config: Config, response: Response, client: Client = None) -> Tokens:
    # Counted for each email as well, so that guessing from many addresses is slow too.
    request.app.state.limiter.check(f"login:{body.email}", 10, 300)
    user = db.scalar(select(User).where(User.email == body.email))
    if not security.check_password(user, body.password):
        if user:
            audit(db, user.id, "sign_in_failed", client_ip(request))
            db.commit()
        raise ApiError(401, "invalid_credentials", "The email or password is wrong.")
    refresh = security.new_refresh_token(db, user.id, config)
    audit(db, user.id, "signed_in", client_ip(request))
    db.commit()
    return _tokens(response, config, user, refresh, client)


@router.post("/refresh", response_model_exclude_none=True, dependencies=[limit_ip("refresh", 60)])
def refresh(body: RefreshIn, request: Request, db: Db, config: Config, response: Response) -> Tokens:
    cookie = request.cookies.get(COOKIE)
    token = body.refresh_token or cookie
    if not token:
        raise security.signed_out()
    user, new = security.rotate(db, token, config)
    db.commit()
    return _tokens(response, config, user, new, None if body.refresh_token else "web")


@router.post("/logout", status_code=204)
def logout(body: RefreshIn, request: Request, db: Db, response: Response) -> None:
    token = body.refresh_token or request.cookies.get(COOKIE)
    if token:
        security.end_session(db, token)
        db.commit()
    response.delete_cookie(COOKIE, path=PATH)


@router.get("/me")
def me(user: CurrentUser) -> Account:
    return Account.model_validate(user)


@router.put("/password", response_model_exclude_none=True, dependencies=[limit_ip("password", 10, 300)])
def change_password(body: PasswordChange, user: CurrentUser, db: Db, config: Config, response: Response, client: Client = None) -> Tokens:
    """Changes the password and signs out every other device."""
    if not security.check_password(user, body.current_password):
        raise ApiError(422, "wrong_password", "The current password is wrong.")
    user.password_hash, user.updated_at = security.hash_password(body.new_password), utcnow()
    security.end_all_sessions(db, user.id)
    new = security.new_refresh_token(db, user.id, config)
    audit(db, user.id, "password_changed")
    db.commit()
    return _tokens(response, config, user, new, client)
