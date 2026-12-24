"""Sliding-window limits, kept in memory. With several server processes each one counts for itself;
put a limit in the reverse proxy as well in that case (see docs/DEPLOYMENT.md)."""

import threading
import time
from collections import deque

from .errors import ApiError


class RateLimiter:
    def __init__(self, clock=time.monotonic):
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()
        self._clock = clock

    def check(self, key: str, limit: int, seconds: int) -> None:
        now = self._clock()
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and hits[0] <= now - seconds:
                hits.popleft()
            if len(hits) >= limit:
                wait = max(1, int(hits[0] + seconds - now) + 1)
                raise ApiError(429, "rate_limited", f"Too many requests. Try again in {wait} seconds.", {"Retry-After": str(wait)})
            hits.append(now)
            if len(self._hits) > 10_000:
                self._hits = {k: h for k, h in self._hits.items() if h and h[-1] > now - 3600}
