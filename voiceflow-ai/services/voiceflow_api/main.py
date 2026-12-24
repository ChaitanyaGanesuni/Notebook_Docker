"""The application."""

import asyncio
import json
import logging
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from voiceflow_ai import OpenAiChat
from voiceflow_ai.providers import ChatModel
from voiceflow_stt import FasterWhisper, OpenAiTranscriber, Transcriber

from . import __version__, cleanup, errors
from .config import Settings, get_settings
from .db import make_engine, make_sessions
from .payments import PaymentProvider, get_payments
from .ratelimit import RateLimiter
from .routes import router
from .schemas import Error, Health, ProviderStatus

log = logging.getLogger("voiceflow")
PREFIX = "/api/v1"
MB = 1_000_000


class JsonLines(logging.Formatter):
    def format(self, r: logging.LogRecord) -> str:
        d = {"time": self.formatTime(r), "level": r.levelname, "message": r.getMessage(), **getattr(r, "fields", {})}
        if r.exc_info:
            d["trace"] = self.formatException(r.exc_info)
        return json.dumps(d, ensure_ascii=False)


def configure_logging(production: bool) -> None:
    h = logging.StreamHandler()
    h.setFormatter(JsonLines() if production else logging.Formatter("%(levelname)s %(message)s"))
    log.handlers, log.propagate = [h], False
    log.setLevel(logging.INFO)


def build_stt(s: Settings) -> Transcriber | None:
    if s.stt_provider == "openai":
        return OpenAiTranscriber(s.stt_name, s.stt_base_url, s.stt_api_key.get_secret_value() if s.stt_api_key else None, s.stt_model)
    return FasterWhisper(s.stt_model) if s.stt_provider == "local" else None


def build_llm(s: Settings) -> ChatModel | None:
    if s.llm_provider == "openai":
        return OpenAiChat(s.llm_name, s.llm_base_url, s.llm_api_key.get_secret_value() if s.llm_api_key else None, s.llm_model)
    return None


class SizeLimit:
    """Refuses a body that is too large before reading it. The server itself holds a body to its declared length."""

    def __init__(self, app, upload_mb: int):
        self.app, self.upload_mb = app, upload_mb

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in ("POST", "PUT", "PATCH"):
            return await self.app(scope, receive, send)
        headers = dict(scope["headers"])
        upload = scope["path"].endswith("/upload")
        limit = self.upload_mb + 1 if upload else 25
        try:
            length = int(headers.get(b"content-length", b"-1" if b"transfer-encoding" in headers else b"0"))
        except ValueError:
            length = -1
        if length < 0:
            return await errors.body(411, "length_required", "Send the request with a Content-Length.")(scope, receive, send)
        if length > limit * MB:
            return await errors.body(413, "too_large", f"This request is larger than the limit of {self.upload_mb if upload else 25} MB.")(
                scope, receive, send
            )
        await self.app(scope, receive, send)


def create_app(
    settings: Settings | None = None,
    *,
    stt: Transcriber | None = None,
    llm: ChatModel | None = None,
    payments: PaymentProvider | None = None,
    web_dir: Path | None = None,
) -> FastAPI:
    s = settings or get_settings()
    configure_logging(s.env == "production")
    engine = make_engine(s.database_url)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        task = asyncio.create_task(cleanup.every_day(app.state.sessions))
        yield
        task.cancel()
        engine.dispose()

    app = FastAPI(
        title="VoiceFlow Cloud",
        version=__version__,
        description="Accounts, sync, plans and hosted processing for VoiceFlow AI. The desktop app also works without this service.",
        lifespan=lifespan,
        docs_url=f"{PREFIX}/docs",
        redoc_url=None,
        openapi_url=f"{PREFIX}/openapi.json",
    )
    app.state.settings, app.state.sessions, app.state.limiter = s, make_sessions(engine), RateLimiter()
    app.state.stt, app.state.llm, app.state.payments = stt or build_stt(s), llm or build_llm(s), payments or get_payments()
    errors.install(app)

    @app.middleware("http")
    async def observe(request: Request, call_next):
        rid, started = uuid.uuid4().hex[:12], time.monotonic()
        response = await call_next(request)
        ms = int((time.monotonic() - started) * 1000)
        # The path can hold an id, but never text, an email or a token. Query strings are left out.
        fields = {"request_id": rid, "method": request.method, "path": request.url.path, "status": response.status_code, "ms": ms}
        if request.url.path.startswith(PREFIX):
            log.info("%s %s %s %sms", request.method, request.url.path, response.status_code, ms, extra={"fields": fields})
            response.headers.setdefault("Cache-Control", "no-store")
        response.headers["X-Request-Id"] = rid
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        if s.env == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        if not request.url.path.startswith(f"{PREFIX}/docs"):
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"
            )
        return response

    app.add_middleware(SizeLimit, upload_mb=s.max_upload_mb)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-VoiceFlow-Client"],
    )

    @app.get(f"{PREFIX}/health", tags=["Service"])
    def health() -> Health:
        """Whether the service works, and which kinds of processing its administrator has set up."""
        try:
            with app.state.sessions() as db:
                db.execute(text("SELECT 1"))
            ok = True
        except Exception:
            log.exception("database check failed")
            ok = False
        return Health(
            status="ok" if ok else "degraded",
            version=__version__,
            database=ok,
            registration_open=s.registration_open,
            providers=ProviderStatus(transcription=app.state.stt is not None, ai=app.state.llm is not None),
        )

    failures = {
        401: "Not signed in",
        402: "Not part of the plan, or its limit is reached",
        404: "Does not exist",
        422: "Not valid",
        429: "Too many requests",
    }
    app.include_router(router, prefix=PREFIX, responses={code: {"model": Error, "description": d} for code, d in failures.items()})

    # The built web dashboard, when there is one.
    web = web_dir or s.web_dir or Path(__file__).resolve().parents[2] / "apps" / "web" / "dist"
    if (web / "index.html").is_file():
        app.mount("/", StaticFiles(directory=web, html=True), name="web")
    return app
