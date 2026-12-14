"""The website's logs: one JSON object per line on standard output, which Docker hands to the
server's journal (deleted after at most 30 days, as the privacy policy says: deploy/setup-server.sh).

    {"time": "2026-12-20T09:14:03.521Z", "level": "info", "logger": "kotozuki.access",
     "message": "GET /api/plan 200", "method": "GET", "path": "/api/plan", "status": 200,
     "ms": 12.4, "ip": "203.0.113.7", "ua": "Mozilla/5.0 ..."}

Each request gets one line (`AccessLog`), without its query string, so sign-in tokens never reach
the log; Docker's health check calls are left out. Uvicorn's own access log is turned off and its
messages use the same format. Errors also go to app/errors.py. The local app keeps uvicorn's
plain logs.

    docker compose logs app | grep '"level":"error"'
"""

from __future__ import annotations

import json
import logging
import sys
import time
from contextvars import ContextVar
from datetime import datetime, timezone

from starlette.datastructures import Headers

log = logging.getLogger("kotozuki.access")

# "GET /api/chats/3/stream" while a request is handled: error reports say which one failed.
current_request: ContextVar[str | None] = ContextVar("current_request", default=None)

EXTRA_FIELDS = ("method", "path", "status", "ms", "ip", "ua", "error_id")
QUIET_PATHS = {"/api/health"}  # asked every 30 s by Docker: logged only when it isn't 200


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line = {"time": datetime.fromtimestamp(record.created, timezone.utc).isoformat(timespec="milliseconds")
                .replace("+00:00", "Z"),
                "level": record.levelname.lower(), "logger": record.name, "message": record.getMessage()}
        for field in EXTRA_FIELDS:
            if field in record.__dict__:
                line[field] = record.__dict__[field]
        if record.exc_info:
            line["exception"] = self.formatException(record.exc_info)
        # ASCII only (Japanese is escaped, as JSON allows): no line is lost to a console that can't print Japanese.
        return json.dumps(line)


def setup() -> None:
    """JSON logs for the website, and errors recorded (app/errors.py)."""
    from . import errors

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers = [errors.Recorder(), handler]  # recorded first, so the line shows its error_id
    root.setLevel(logging.INFO)
    for name in ("uvicorn", "uvicorn.error"):
        logging.getLogger(name).handlers = []
        logging.getLogger(name).propagate = True
    logging.getLogger("uvicorn.access").disabled = True  # AccessLog replaces it
    logging.getLogger("httpx").setLevel(logging.WARNING)  # one line per outgoing call otherwise


class AccessLog:
    """ASGI middleware: one log line per request, and unhandled errors recorded with the request."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = time.perf_counter()
        method, path = scope["method"], scope["path"]
        current_request.set(f"{method} {path}")
        status = 500

        async def sending(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, sending)
        except Exception as err:
            log.error("Unhandled error in %s %s", method, path, exc_info=True)
            try:
                err.kotozuki_recorded = True  # uvicorn logs it again: count it once
            except AttributeError:
                pass
            raise
        finally:
            if not (path in QUIET_PATHS and status == 200):
                headers = Headers(scope=scope)
                client = scope.get("client")
                log.log(logging.WARNING if status >= 500 else logging.INFO, "%s %s %s", method, path, status,
                        extra={"method": method, "path": path, "status": status,
                               "ms": round((time.perf_counter() - started) * 1000, 1),
                               "ip": client[0] if client else None, "ua": headers.get("user-agent", "")[:200]})
