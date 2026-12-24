"""Language model providers."""

import time
from typing import Protocol

import httpx


class AiError(Exception):
    """A provider failure. `code` is stable; `message` is safe to show and never holds a key."""

    def __init__(self, code: str, message: str, transient: bool = False):
        super().__init__(message)
        self.code, self.message, self.transient = code, message, transient


class ChatModel(Protocol):
    name: str
    model: str

    def complete(self, system: str, user: str) -> str: ...


def error_for(who: str, r: httpx.Response) -> AiError:
    """Turns an HTTP error from any OpenAI-compatible service into a typed error."""
    if r.status_code in (401, 403):
        return AiError("provider_auth", f"The server’s key for {who} was refused. Tell your administrator.")
    if r.status_code == 429:
        return AiError("provider_busy", f"{who} is busy or out of credit. Try again in a moment.", True)
    if r.status_code >= 500:
        return AiError("provider_error", f"{who} had a problem. Try again.", True)
    return AiError("provider_error", f"{who} refused the request ({r.status_code}).")


def with_retry[T](call, attempts: int = 3, delay: float = 0.6) -> T:
    for n in range(1, attempts + 1):
        try:
            return call()
        except AiError as e:
            if not e.transient or n == attempts:
                raise
            time.sleep(delay * 3 ** (n - 1))
    raise AssertionError("unreachable")


class OpenAiChat:
    """Any service with an OpenAI-compatible /chat/completions endpoint."""

    def __init__(self, name: str, base_url: str, api_key: str | None, model: str, client: httpx.Client | None = None):
        self.name, self.model = name, model
        self._url = base_url.rstrip("/") + "/chat/completions"
        self._headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        self._client = client or httpx.Client(timeout=httpx.Timeout(120, connect=10))

    def complete(self, system: str, user: str) -> str:
        body = {
            "model": self.model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "temperature": 0.2,
        }
        try:
            r = self._client.post(self._url, json=body, headers=self._headers)
            if r.status_code == 400 and "temperature" in r.text:
                # Reasoning models accept only the default temperature.
                del body["temperature"]
                r = self._client.post(self._url, json=body, headers=self._headers)
        except httpx.TimeoutException:
            raise AiError("provider_timeout", f"{self.name} did not answer in time.", True) from None
        except httpx.HTTPError:
            raise AiError("provider_unreachable", f"{self.name} could not be reached.", True) from None
        if r.is_error:
            raise error_for(self.name, r)
        try:
            choice = r.json()["choices"][0]
            text = (choice["message"]["content"] or "").strip()
        except (ValueError, LookupError, TypeError, AttributeError):
            raise AiError("provider_error", f"{self.name} sent an answer that can’t be read.") from None
        if choice.get("finish_reason") == "length":
            raise AiError("provider_error", f"{self.name} stopped before it finished. Try a shorter text.")
        if not text:
            raise AiError("provider_error", f"{self.name} sent an empty answer.", True)
        return text
