"""Website edition: learners and their sign-in sessions, kept in data/accounts.db.

Each learner's progress lives in a database of its own (data/users/<id>.db) with the same
tables as the local app's tutor.db, so one learner's data can never show up for another, and
exporting or deleting someone's data is one file.

Signing in is passwordless (app/auth_api.py): the learner asks for a link, the email holds a
single-use token valid for 15 minutes, and opening it starts a 30-day session for their cookie.
Tokens of both kinds are stored only as SHA-256 hashes.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path

from . import config, db

log = logging.getLogger("kotozuki.accounts")

SESSION_COOKIE = "kotozuki_session"
SESSION_DAYS = 30
LINK_MINUTES = 15
LINKS_PER_HOUR = 5  # per email address; more requests are accepted but send nothing
CODE_ATTEMPTS = 5   # wrong codes before a link's code stops working (the link itself still works)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    email       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    created_at  REAL    NOT NULL,
    plan        TEXT    NOT NULL DEFAULT 'free'   -- free or plus (app/membership.py)
);

-- Only a hash of each session token is kept, so a copy of this file can't sign anyone in.
CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT    PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at  REAL    NOT NULL,
    expires_at  REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);

-- Sign-in links sent by email: single use (used_at), short-lived (expires_at). The email also
-- has a 6-digit code for typing into an installed app, which on iPhones keeps its cookies apart
-- from the browser the link opens in; attempts counts wrong codes.
CREATE TABLE IF NOT EXISTS sign_in_links (
    token_hash  TEXT    PRIMARY KEY,
    email       TEXT    NOT NULL COLLATE NOCASE,
    created_at  REAL    NOT NULL,
    expires_at  REAL    NOT NULL,
    used_at     REAL,
    code_hash   TEXT,
    attempts    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sign_in_links_email ON sign_in_links (email, created_at);

-- One row per AI call (app/usage.py). `who` is usage_key(email), cleared after a week; it is
-- not tied to the users table, so it outlives a deleted account.
CREATE TABLE IF NOT EXISTS ai_usage (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    at                 REAL    NOT NULL,
    day                TEXT    NOT NULL,            -- UTC date, YYYY-MM-DD
    who                TEXT,
    feature            TEXT    NOT NULL,            -- chat, talk, lesson, story
    provider           TEXT    NOT NULL,
    model              TEXT    NOT NULL,
    prompt_tokens      INTEGER NOT NULL,
    completion_tokens  INTEGER NOT NULL,
    estimated          INTEGER NOT NULL DEFAULT 0,  -- 1 = the provider sent no counts
    ms                 INTEGER NOT NULL,
    ok                 INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_who ON ai_usage (who, day);
CREATE INDEX IF NOT EXISTS idx_ai_usage_at ON ai_usage (at);

-- Plus subscriptions, from Polar's webhook (app/billing.py).
CREATE TABLE IF NOT EXISTS subscriptions (
    id                    TEXT    PRIMARY KEY,               -- Polar's subscription id
    user_id               INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status                TEXT    NOT NULL,                  -- Polar's: active, canceled, past_due, ...
    period                TEXT,                              -- month or year
    current_period_end    REAL,
    cancel_at_period_end  INTEGER NOT NULL DEFAULT 0,
    ends_at               REAL,
    updated_at            REAL    NOT NULL                   -- the event's time: older events don't overwrite
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions (user_id);
CREATE TABLE IF NOT EXISTS billing_events (
    id           TEXT PRIMARY KEY,                           -- webhook-id: the same on Polar's retries
    received_at  REAL NOT NULL
);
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
                _upgrade(conn)
            conn.close()
            _ready.add(path)
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA secure_delete = ON")  # deleted accounts and links are overwritten, not just unlinked
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def _upgrade(conn: sqlite3.Connection) -> None:
    """Add columns that came after a file was made (CREATE TABLE IF NOT EXISTS skips them)."""
    columns = {row[1] for row in conn.execute("PRAGMA table_info(users)")}
    if "plan" not in columns:
        conn.execute("ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'")
    columns = {row[1] for row in conn.execute("PRAGMA table_info(sign_in_links)")}
    if "code_hash" not in columns:
        conn.execute("ALTER TABLE sign_in_links ADD COLUMN code_hash TEXT")
        conn.execute("ALTER TABLE sign_in_links ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0")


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
        conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now,))  # tidy up as we go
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


def email_of(user_id: int) -> str | None:
    with connect() as conn:
        row = conn.execute("SELECT email FROM users WHERE id = ?", (user_id,)).fetchone()
    return row["email"] if row else None


def account_info(user_id: int, token: str | None) -> dict | None:
    """What the account page shows: address, when the account was made, and how many other
    devices (sessions besides this one) are signed in."""
    with connect() as conn:
        user = conn.execute("SELECT email, created_at, plan FROM users WHERE id = ?", (user_id,)).fetchone()
        if user is None:
            return None
        others = conn.execute("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND token_hash != ? AND expires_at > ?",
                              (user_id, _hash(token or ""), time.time())).fetchone()[0]
    return {"email": user["email"], "created_at": user["created_at"], "plan": user["plan"], "other_sessions": others}


def end_other_sessions(user_id: int, token: str | None) -> int:
    """Sign the learner out everywhere except this device; returns how many sessions ended."""
    with connect() as conn:
        return conn.execute("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?",
                            (user_id, _hash(token or ""))).rowcount


def delete_user(user_id: int) -> None:
    """Delete a learner for good: their sessions, pending sign-in links, account row and
    progress database. Signing in again with the same address starts a new, empty account."""
    with connect() as conn:
        row = conn.execute("SELECT email FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            return
        conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM sign_in_links WHERE email = ?", (row["email"],))
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    path = database_for(user_id)
    db.forget(path)
    for leftover in (path, path.with_name(path.name + "-wal"), path.with_name(path.name + "-shm")):
        try:
            leftover.unlink(missing_ok=True)
        except OSError as e:  # e.g. still open on Windows; the account itself is already gone
            log.warning("Could not delete %s: %s", leftover, e)


def create_sign_in_link(email: str) -> tuple[str, str] | None:
    """(token, code) for a sign-in email to `email`: the link's token and the 6-digit code that
    can be typed instead. None when this address already had LINKS_PER_HOUR links in the last
    hour (so nobody can flood an inbox)."""
    email, now = email.strip().lower(), time.time()
    with connect() as conn:
        conn.execute("DELETE FROM sign_in_links WHERE expires_at < ?", (now - 86400,))
        recent = conn.execute("SELECT COUNT(*) FROM sign_in_links WHERE email = ? AND created_at > ?",
                              (email, now - 3600)).fetchone()[0]
        if recent >= LINKS_PER_HOUR:
            return None
        token, code = secrets.token_urlsafe(32), f"{secrets.randbelow(10**6):06d}"
        conn.execute("INSERT INTO sign_in_links (token_hash, email, created_at, expires_at, code_hash) "
                     "VALUES (?, ?, ?, ?, ?)", (_hash(token), email, now, now + LINK_MINUTES * 60, _hash(code)))
    return token, code


def redeem_sign_in_link(token: str | None) -> int | None:
    """The learner (created on first sign-in) for a valid, unused, unexpired link token, which
    is used up; None otherwise."""
    if not token:
        return None
    now = time.time()
    with connect() as conn:
        used = conn.execute("UPDATE sign_in_links SET used_at = ? WHERE token_hash = ? AND used_at IS NULL "
                            "AND expires_at > ? RETURNING email", (now, _hash(token), now)).fetchone()
    return find_or_create_user(used["email"]) if used else None


def redeem_sign_in_code(email: str, code: str) -> int | None:
    """The learner for the code in the newest sign-in email to `email`, while that link is unused
    and unexpired; the link is then used up. Only the newest email's code counts, and after
    CODE_ATTEMPTS wrong codes it stops working, so guessing gets a handful of tries per email
    (and emails are limited to LINKS_PER_HOUR)."""
    email, code, now = email.strip().lower(), "".join(code.split()), time.time()
    with connect() as conn:
        newest = conn.execute("SELECT token_hash, code_hash, used_at, expires_at, attempts FROM sign_in_links "
                              "WHERE email = ? ORDER BY created_at DESC LIMIT 1", (email,)).fetchone()
        if (newest is None or newest["code_hash"] is None or newest["used_at"] is not None
                or newest["expires_at"] <= now or newest["attempts"] >= CODE_ATTEMPTS):
            return None
        if not (len(code) == 6 and code.isdigit() and hmac.compare_digest(_hash(code), newest["code_hash"])):
            conn.execute("UPDATE sign_in_links SET attempts = attempts + 1 WHERE token_hash = ?", (newest["token_hash"],))
            return None
        used = conn.execute("UPDATE sign_in_links SET used_at = ? WHERE token_hash = ? AND used_at IS NULL RETURNING email",
                            (now, newest["token_hash"])).fetchone()
    return find_or_create_user(used["email"]) if used else None


def normalise_email(email: str) -> str:
    """One form per inbox: lower case, no +tag, and for Gmail no dots (n.ame+1@gmail.com and
    name@googlemail.com reach the same inbox as name@gmail.com)."""
    local, _, domain = email.strip().lower().rpartition("@")
    local = local.split("+", 1)[0]
    if domain in ("gmail.com", "googlemail.com"):
        local, domain = local.replace(".", ""), "gmail.com"
    return f"{local}@{domain}"


_secret_lock = threading.Lock()


def secret_path() -> Path:
    return config.DATA_DIR / "secret.key"  # backed up with the databases (app/offsite.py)


def _secret() -> bytes:
    """A random key made on first use and kept in data/secret.key, so usage keys can't be
    turned back into addresses by hashing guesses."""
    path = secret_path()
    with _secret_lock:
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(secrets.token_bytes(32))
            try:
                path.chmod(0o600)
            except OSError:
                pass
        return path.read_bytes()


def usage_key(email: str) -> str:
    """Who made an AI call, for counting daily allowances: the same for every form of one
    inbox, and not the address itself."""
    return hmac.new(_secret(), normalise_email(email).encode(), hashlib.sha256).hexdigest()[:32]


def database_for(user_id: int) -> Path:
    return config.USERS_DIR / f"{int(user_id)}.db"
