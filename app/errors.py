"""Error tracking for the website, on our own server: every error the app logs (unhandled
exceptions, failed AI calls, emails that couldn't be sent) is grouped by its cause in
data/errors.db, with how often and when it happened, the request and the latest traceback.
Reports are deleted KEEP_DAYS after the error was last seen, as the privacy policy says.

    python -m app.errors [--days 7]     what went wrong, most frequent first; on the server:
                                        docker compose exec app python -m app.errors
    python -m app.errors --show 3       the full report of one error

With ERROR_ALERT_EMAIL set (and Resend, app/mailer.py), a new error, or one back after a quiet
day, is emailed to that address: at most once a day per error and MAX_ALERTS_A_DAY in all.
"""

from __future__ import annotations

import argparse
import hashlib
import logging
import os
import sqlite3
import threading
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

from . import config

KEEP_DAYS = 30           # the privacy policy promises this number: change both together
ALERT_EVERY_HOURS = 24
MAX_ALERTS_A_DAY = 20
_APP = Path(__file__).resolve().parent
_local = threading.local()  # set while recording, so an error inside recording isn't recorded
_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS errors (
    id          INTEGER PRIMARY KEY,
    fingerprint TEXT NOT NULL UNIQUE,   -- the kind of error and where it happened
    kind        TEXT NOT NULL,          -- exception type, or "logged" for an error message
    message     TEXT NOT NULL,          -- the latest occurrence's
    place       TEXT NOT NULL,          -- app/llm.py:353 in record
    request     TEXT,                   -- GET /api/chats/3/stream
    details     TEXT,                   -- the latest traceback
    version     TEXT,
    count       INTEGER NOT NULL,
    first_seen  REAL NOT NULL,
    last_seen   REAL NOT NULL,
    alerted_at  REAL
);
"""


def database() -> Path:
    return config.DATA_DIR / "errors.db"


def _connect() -> sqlite3.Connection:
    database().parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(database(), timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA secure_delete = ON")  # expired reports are overwritten, not just unlinked
    conn.executescript(SCHEMA)
    return conn


def _place(record: logging.LogRecord) -> str:
    """Where it went wrong: the innermost frame in the app's own code (else the innermost), or
    for a logged message without an exception, the line that logged it."""
    if record.exc_info and record.exc_info[2]:
        frames = traceback.extract_tb(record.exc_info[2])
        ours = [f for f in frames if Path(f.filename).resolve().is_relative_to(_APP)
                and Path(f.filename).name != "logs.py"] or frames  # not the access log that caught it
        frame = ours[-1]
        filename, line, function = frame.filename, frame.lineno, frame.name
    else:
        filename, line, function = record.pathname, record.lineno, record.funcName
    path = Path(filename).resolve()
    shown = path.relative_to(config.ROOT).as_posix() if path.is_relative_to(config.ROOT) else path.name
    return f"{shown}:{line} in {function}"


def record(rec: logging.LogRecord, request: str | None = None) -> tuple[int, bool]:
    """Store one error; (its id, whether to send an alert)."""
    if rec.exc_info and rec.exc_info[1] is not None:
        kind = type(rec.exc_info[1]).__name__
        message = str(rec.exc_info[1]) or rec.getMessage()
        details = "".join(traceback.format_exception(*rec.exc_info))
    else:
        kind, message, details = "logged", rec.getMessage(), None
    place = _place(rec)
    fingerprint = hashlib.sha256(f"{kind}|{place}".encode()).hexdigest()[:16]
    now = time.time()
    with _lock, _connect() as conn:
        conn.execute("DELETE FROM errors WHERE last_seen < ?", (now - KEEP_DAYS * 86400,))
        row = conn.execute("""INSERT INTO errors (fingerprint, kind, message, place, request, details, version,
                                                  count, first_seen, last_seen)
                              VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                              ON CONFLICT (fingerprint) DO UPDATE SET
                                  message = excluded.message, request = excluded.request,
                                  details = excluded.details, version = excluded.version,
                                  count = count + 1, last_seen = excluded.last_seen
                              RETURNING id, alerted_at""",
                           (fingerprint, kind, message[:1000], place, request, (details or "")[-20000:] or None,
                            os.getenv("KOTOZUKI_VERSION", "dev"), now, now)).fetchone()
        alert = False
        if os.getenv("ERROR_ALERT_EMAIL") and (row["alerted_at"] or 0) < now - ALERT_EVERY_HOURS * 3600:
            sent_today = conn.execute("SELECT count(*) FROM errors WHERE alerted_at > ?", (now - 86400,)).fetchone()[0]
            if sent_today < MAX_ALERTS_A_DAY:
                conn.execute("UPDATE errors SET alerted_at = ? WHERE id = ?", (now, row["id"]))
                alert = True
    conn.close()
    return row["id"], alert


def prune() -> int:
    """Delete reports past KEEP_DAYS; returns how many."""
    if not database().exists():
        return 0
    with _lock, _connect() as conn:
        gone = conn.execute("DELETE FROM errors WHERE last_seen < ?", (time.time() - KEEP_DAYS * 86400,)).rowcount
    conn.close()
    return gone


def recent(hours: float = 24) -> int:
    """How many errors happened in the last hours (each occurrence of a group counts once)."""
    if not database().exists():
        return 0
    with _connect() as conn:
        found = conn.execute("SELECT count(*) FROM errors WHERE last_seen > ?", (time.time() - hours * 3600,)).fetchone()[0]
    conn.close()
    return found


def _alert(error_id: int) -> None:
    from . import mailer

    _local.busy = True  # a failure to send must not alert again
    try:
        with _connect() as conn:
            e = conn.execute("SELECT * FROM errors WHERE id = ?", (error_id,)).fetchone()
        conn.close()
        mailer.send_alert(os.environ["ERROR_ALERT_EMAIL"], f"Kotozuki error: {e['kind']} at {e['place']}",
                          f"{e['message']}\n\nRequest: {e['request'] or '-'}\nSeen {e['count']} time(s), version "
                          f"{e['version']}.\n\nOn the server: docker compose exec app python -m app.errors --show {e['id']}\n\n"
                          f"{e['details'] or ''}")
    except Exception:  # noqa: BLE001 - an alert is best effort
        pass
    finally:
        _local.busy = False


def _start(target, *args) -> None:
    threading.Thread(target=target, args=args, daemon=True).start()  # never makes a request wait


class Recorder(logging.Handler):
    """A logging handler that records every ERROR (logs.setup adds it on the website)."""

    def __init__(self):
        super().__init__(level=logging.ERROR)

    def emit(self, rec: logging.LogRecord) -> None:
        if getattr(_local, "busy", False):
            return
        exc = rec.exc_info[1] if rec.exc_info else None
        if exc is not None and getattr(exc, "kotozuki_recorded", False):
            return  # logged again by uvicorn after AccessLog recorded it
        from .logs import current_request

        _local.busy = True
        try:
            error_id, alert = record(rec, current_request.get())
            rec.error_id = error_id  # shows in the JSON log line when this handler runs first
            if alert:
                _start(_alert, error_id)
        except Exception:  # noqa: BLE001 - recording must never break the app
            pass
        finally:
            _local.busy = False


def _when(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


def report(days: int = 7) -> str:
    if not database().exists():
        return "No errors recorded."
    with _connect() as conn:
        rows = conn.execute("SELECT * FROM errors WHERE last_seen > ? ORDER BY count DESC, last_seen DESC",
                            (time.time() - days * 86400,)).fetchall()
    conn.close()
    if not rows:
        return f"No errors in the last {days} days."
    lines = [f"Errors seen in the last {days} days (reports are kept {KEEP_DAYS} days):", ""]
    for e in rows:
        lines.append(f"#{e['id']}  {e['count']}x  last {_when(e['last_seen'])}  first {_when(e['first_seen'])}")
        lines.append(f"     {e['kind']}: {e['message'][:200]}")
        lines.append(f"     at {e['place']}" + (f"  ({e['request']})" if e["request"] else ""))
    lines += ["", "Details: python -m app.errors --show <number>"]
    return "\n".join(lines)


def show(error_id: int) -> str:
    with _connect() as conn:
        e = conn.execute("SELECT * FROM errors WHERE id = ?", (error_id,)).fetchone()
    conn.close()
    if not e:
        return f"No error #{error_id}."
    return (f"#{e['id']} {e['kind']} at {e['place']}\n{e['message']}\n\nRequest: {e['request'] or '-'}\n"
            f"Seen {e['count']} time(s), first {_when(e['first_seen'])}, last {_when(e['last_seen'])}, "
            f"version {e['version']}\n\n{e['details'] or '(no traceback: a logged message)'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(prog="python -m app.errors", description="Errors on the Kotozuki website.")
    parser.add_argument("--days", type=int, default=7)
    parser.add_argument("--show", type=int, metavar="NUMBER")
    args = parser.parse_args()
    print(show(args.show) if args.show else report(args.days))
