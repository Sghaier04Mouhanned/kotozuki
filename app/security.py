"""Requests from other websites are refused.

Any page open in the learner's browser can send "simple" requests (forms, text or file bodies,
no CORS preflight) to the local app at 127.0.0.1:8000. CORS stops that page from reading the
answer, but not the request itself, so without this guard a malicious page could restore an
old backup or upload a database over the learner's progress.

`RequestGuard` refuses, for every method that changes something (POST, PUT, PATCH, DELETE):

- requests whose `Origin` is not this app's own address, and
- requests the browser marks as `Sec-Fetch-Site: cross-site` or `same-site`.

Requests without either header (curl, scripts, tests) are allowed: browsers always send them.

It also checks the `Host` header, which stops DNS rebinding (an attacker's domain pointed at
127.0.0.1): the local app answers only to localhost names, the website only to the names in
TUTOR_ALLOWED_HOSTS when that is set (plus the loopback names, which only the server itself can
use: Docker's health check calls http://127.0.0.1:8000).
"""

from __future__ import annotations

import os
from urllib.parse import urlsplit

from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from . import config

UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
LOCAL_HOSTS = {"127.0.0.1", "localhost", "[::1]"}


def allowed_hosts() -> set[str] | None:
    """Host names the app answers to; None = any (the website without TUTOR_ALLOWED_HOSTS)."""
    if not config.CLOUD:
        return LOCAL_HOSTS
    names = {h.strip().lower() for h in os.getenv("TUTOR_ALLOWED_HOSTS", "").split(",") if h.strip()}
    return names | LOCAL_HOSTS if names else None


def _host_name(host: str) -> str:
    host = host.strip().lower()
    if host.startswith("["):  # [::1]:8000
        return host[:host.index("]") + 1]
    return host.rsplit(":", 1)[0] if ":" in host else host


def refusal(headers: Headers, method: str) -> tuple[int, str] | None:
    """(status, reason) when a request must be refused, else None."""
    host = headers.get("host", "")
    names = allowed_hosts()
    if names is not None and _host_name(host) not in names:
        return 400, "Unknown host."
    if method not in UNSAFE_METHODS:
        return None
    origin = headers.get("origin")
    # "null" comes from sandboxed frames and file:// pages: never this app.
    foreign_origin = origin is not None and (origin == "null" or urlsplit(origin).netloc.lower() != host.lower())
    if foreign_origin or headers.get("sec-fetch-site") in ("cross-site", "same-site"):
        return 403, "Requests from other websites aren't allowed."
    return None


class RequestGuard:
    """ASGI middleware applying `refusal` to every HTTP request."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            refused = refusal(Headers(scope=scope), scope["method"])
            if refused:
                status, reason = refused
                await JSONResponse({"detail": reason}, status_code=status)(scope, receive, send)
                return
        await self.app(scope, receive, send)
