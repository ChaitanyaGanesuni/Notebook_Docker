"""Every error leaves the API as {"error": {"code", "message"}}."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from voiceflow_ai import AiError, UnknownChoice
from voiceflow_stt import BadAudio

log = logging.getLogger("voiceflow")


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, headers: dict[str, str] | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.headers = status, code, message, headers


def not_found(what: str = "That item") -> ApiError:
    return ApiError(404, "not_found", f"{what} does not exist.")


def _body(status: int, code: str, message: str, headers=None) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status, headers)


def _ai_status(e: AiError) -> int:
    return {"ai_not_configured": 503, "stt_not_configured": 503, "provider_busy": 503, "provider_timeout": 504}.get(e.code, 502)


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, e: ApiError):
        return _body(e.status, e.code, e.message, e.headers)

    @app.exception_handler(AiError)
    async def ai_error(_: Request, e: AiError):
        return _body(_ai_status(e), e.code, e.message)

    @app.exception_handler(BadAudio)
    async def bad_audio(_: Request, e: BadAudio):
        return _body(422, "invalid_audio", str(e))

    @app.exception_handler(UnknownChoice)
    async def unknown_choice(_: Request, e: UnknownChoice):
        return _body(422, "invalid_input", str(e))

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, e: RequestValidationError):
        # The input is left out: it may be a password or private text.
        first = e.errors()[0]
        where = ".".join(str(p) for p in first["loc"] if p not in ("body", "query", "path"))
        return _body(422, "invalid_input", f"{where}: {first['msg']}" if where else first["msg"])

    @app.exception_handler(HTTPException)
    async def http(_: Request, e: HTTPException):
        code = {404: "not_found", 405: "method_not_allowed"}.get(e.status_code, "http_error")
        return _body(e.status_code, code, str(e.detail), e.headers)

    @app.exception_handler(Exception)
    async def crash(request: Request, e: Exception):
        log.error("unhandled error in %s %s", request.method, request.url.path, exc_info=e)
        return _body(500, "internal_error", "Something went wrong on the server. Try again.")
