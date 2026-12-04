"""Website edition: learners and their sign-in sessions, kept in data/accounts.db.

Each learner's progress lives in a database of its own (data/users/<id>.db) with the same
tables as the local app's tutor.db, so one learner's data can never show up for another, and
exporting or deleting someone's data is one file. Signing in (email links, Google) builds on
this module: it finds or creates the learner, then starts a session for their cookie.
"""

from __future__ import annotations

import hashlib
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path

from . import config

SESSION_COOKIE = "kotozuki_session"
SESSION_DAYS = 30

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    email       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    created_at  REAL    NOT NULL
);

-- Only a hash of each session token is kept, so a copy of this file can't sign anyone in.
CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT    PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at  REAL    NOT NULL,
    expires_at  REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
"""

_ready: set[Path] = set()
_ready_lock = threading.Lock()


@contextmanager
def connect():
    path = config.ACCOUNTS_DB
    if path not in _ready:
        with _ready_lock:
            path.parent.mkdir(parents=True, exist_ok=True)
            with sqlite3.connect(path) as conn:
                conn.execute("PRAGMA journal_mode = WAL")
                conn.executescript(SCHEMA)
            conn.close()
            _ready.add(path)
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def find_or_create_user(email: str) -> int:
    """The learner with this email address, created on first sign-in."""
    email = email.strip()
    with connect() as conn:
        row = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if row:
            return row["id"]
        return conn.execute("INSERT INTO users (email, created_at) VALUES (?, ?)",
                            (email, time.time())).lastrowid


def start_session(user_id: int) -> str:
    """A session for a learner who just signed in. The returned token goes in their cookie."""
    token = secrets.token_urlsafe(32)
    now = time.time()
    with connect() as conn:
        conn.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                     (_hash(token), user_id, now, now + SESSION_DAYS * 86400))
    return token


def end_session(token: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash(token),))


def user_for_session(token: str | None) -> int | None:
    """The learner signed in with this cookie, or None for no, unknown or expired sessions."""
    if not token:
        return None
    with connect() as conn:
        row = conn.execute("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?",
                           (_hash(token),)).fetchone()
    if row is None or row["expires_at"] < time.time():
        return None
    return row["user_id"]


def database_for(user_id: int) -> Path:
    return config.USERS_DIR / f"{int(user_id)}.db"
