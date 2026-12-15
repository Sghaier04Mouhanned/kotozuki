"""Rate limits for the website: how often one learner, and one network address, may use the
routes that cost money (Sensei's AI) or a lot of server time (speech recognition, the voice
engine, pitch checks), and how often an address may ask for sign-in links.

These stop bursts and scripts; the daily fair-use caps per learner come with usage records
(roadmap Day 7). The local app has no limits. Counts live in this process's memory: a restart
clears them, and they assume one server process (Article 17.1 of the technical annex).

On the server the app sits behind Caddy, so the address is the visitor's own only because
uvicorn trusts Caddy's X-Forwarded-For header (--forwarded-allow-ips in the Dockerfile).
"""

from __future__ import annotations

import math
import threading
import time
from collections import deque

from fastapi import Depends, HTTPException, Request

from . import config, edition

# bucket: (who, how many, per how many seconds), ...   who = "learner" or "ip"
RULES: dict[str, tuple[tuple[str, int, int], ...]] = {
    # Asking for sign-in links (each address also gets at most 5 links an hour, app/accounts.py).
    "signin": (("ip", 10, 600), ("ip", 50, 86400)),
    "signin-link": (("ip", 30, 600),),
    "signin-code": (("ip", 10, 600), ("ip", 50, 86400)),
    # One Sensei reply each (chat, Talk, a lesson's practice chat).
    "sensei": (("learner", 8, 60), ("learner", 120, 3600), ("ip", 20, 60), ("ip", 400, 3600)),
    # A daily story: several AI calls each.
    "story": (("learner", 3, 600), ("ip", 10, 600)),
    "speech": (("learner", 12, 60), ("ip", 30, 60)),
    "voice": (("learner", 40, 60), ("ip", 100, 60)),  # only audio not already in the cache
    "pitch": (("learner", 12, 60), ("ip", 30, 60)),
}

MESSAGES = {
    "signin": "Too many sign-in requests from your network. Try again in {wait}.",
    "signin-link": "Too many sign-in attempts from your network. Try again in {wait}.",
    "signin-code": "Too many sign-in attempts from your network. Try again in {wait}.",
}
DEFAULT_MESSAGE = "You're going a little fast. Try again in {wait}."


class Limiter:
    def __init__(self):
        self._hits: dict[tuple, deque] = {}
        self._lock = threading.Lock()
        self._checks = 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def hit(self, bucket: str, learner: int | None, ip: str | None, now: float | None = None) -> int:
        """Count one request; 0 if allowed, else the seconds to wait (and nothing is counted)."""
        now = time.time() if now is None else now
        keys = []
        for who, count, seconds in RULES[bucket]:
            ident = learner if who == "learner" else ip
            if ident is not None:
                keys.append(((bucket, who, seconds, ident), count, seconds))
        with self._lock:
            wait = 0.0
            for key, count, seconds in keys:
                recent = self._hits.get(key)
                # Only the last `count` times are kept: full and the oldest still in the window = blocked.
                if recent is not None and len(recent) == count and recent[0] > now - seconds:
                    wait = max(wait, recent[0] + seconds - now)
            if wait:
                return max(1, math.ceil(wait))
            for key, count, _seconds in keys:
                self._hits.setdefault(key, deque(maxlen=count)).append(now)
            self._checks += 1
            if self._checks % 1000 == 0:
                self._forget_old(now)
        return 0

    def _forget_old(self, now: float) -> None:
        for key in [k for k, v in self._hits.items() if v[-1] < now - k[2]]:
            del self._hits[key]


LIMITER = Limiter()


def _wait_text(seconds: int) -> str:
    if seconds < 60:
        return f"{seconds} second{'s' if seconds != 1 else ''}"
    minutes = math.ceil(seconds / 60)
    return f"{minutes} minute{'s' if minutes != 1 else ''}"


def enforce(bucket: str, request: Request) -> None:
    """Refuse the request with 429 when it goes over a limit (website only)."""
    if not config.CLOUD:
        return
    ip = request.client.host if request.client else None
    wait = LIMITER.hit(bucket, edition.current_user(), ip)
    if wait:
        raise HTTPException(429, MESSAGES.get(bucket, DEFAULT_MESSAGE).format(wait=_wait_text(wait)),
                            headers={"Retry-After": str(wait)})


def limit(bucket: str):
    """A route dependency: `dependencies=[limits.limit("sensei")]`."""
    def check(request: Request) -> None:
        enforce(bucket, request)
    return Depends(check)
