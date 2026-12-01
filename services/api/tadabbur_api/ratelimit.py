"""Sliding-window rate limits (§5.1). In-memory per instance: fine for one Cloud Run instance in
the MVP; move to Postgres or Redis before scaling out (OPEN_ITEMS)."""

import time
from collections import defaultdict, deque

from fastapi import HTTPException


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit: int, window_s: float = 3600) -> None:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > window_s:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(429, "Too many questions. Please try again later.")
        q.append(now)

    def reset(self) -> None:
        self._hits.clear()


limiter = RateLimiter()
