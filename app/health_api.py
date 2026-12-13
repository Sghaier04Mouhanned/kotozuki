"""Is the server healthy? For Docker's health check, uptime monitors and the deploy (roadmap Day 15).

    GET /api/health    public; 200 when everything learners need works ("ok" or "degraded"),
                       503 when something essential is broken ("failing")

Essential: the databases answer and the data folder can be written, with room to spare.
Optional (reported, but they never make the server unhealthy, so a stopped voice engine doesn't
get the app restarted): VOICEVOX, the Gemini key, pre-rendered audio, dictionaries, Whisper,
and on the website a successful off-site backup in the last day (app/offsite.py) and email
sending (app/mailer.py).
Results are cached for a few seconds, so calling it often costs nothing.
"""

from __future__ import annotations

import os
import shutil
import sqlite3
import time
import uuid

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from . import accounts, audio, billing, config, dictionary, errors, kanji, llm, mailer, offsite, speech, tts

router = APIRouter(prefix="/api/health", tags=["health"])

MIN_FREE_MB = 500  # below this, new learners and backups may fail to write
CACHE_SECONDS = 5
VERSION = os.getenv("KOTOZUKI_VERSION", "dev")  # the git commit, set when the image is built

_cache: tuple[float, int, dict] | None = None


def _database() -> dict:
    """The website's accounts database (created on first use, as sign-in would), or the local
    app's database, read without creating it."""
    try:
        if config.CLOUD:
            with accounts.connect() as conn:
                conn.execute("SELECT count(*) FROM users").fetchone()
        elif config.DB_PATH.exists():
            conn = sqlite3.connect(f"file:{config.DB_PATH.as_posix()}?mode=ro", uri=True, timeout=3)
            try:
                conn.execute("SELECT count(*) FROM sqlite_master").fetchone()
            finally:
                conn.close()
    except sqlite3.Error as err:
        return {"ok": False, "error": str(err)}
    return {"ok": True}


def _storage() -> dict:
    folder = config.USERS_DIR if config.CLOUD else config.DATA_DIR
    try:
        folder.mkdir(parents=True, exist_ok=True)
        probe = folder / f".health-{uuid.uuid4().hex}"
        probe.write_bytes(b"ok")
        probe.unlink()
    except OSError as err:
        return {"ok": False, "error": f"can't write to the data folder: {err.strerror}"}
    free_mb = shutil.disk_usage(folder).free // 1_000_000
    return {"ok": free_mb >= MIN_FREE_MB, "free_mb": free_mb}


async def _checks() -> dict:
    checks = {
        "database": {**_database(), "essential": True},
        "storage": {**_storage(), "essential": True},
        "voicevox": {"ok": await tts.running(), "essential": False},
        "prerendered_audio": {"ok": audio.available(), "essential": False},
        "gemini_key": {"ok": llm.is_configured(llm.PROVIDERS["gemini"]), "essential": False},
        "dictionary": {"ok": dictionary.available(), "essential": False},
        "kanji_data": {"ok": kanji.available(), "essential": False},
        "whisper_model": {"ok": speech.available() and speech.model_downloaded(), "essential": False},
    }
    if config.CLOUD:
        checks["backup"] = {**offsite.health(), "essential": False}
        checks["payments"] = {"ok": billing.enabled(), "essential": False,
                              **({} if billing.enabled() else {"error": "POLAR_* not set: Plus can't be bought"})}
        checks["email"] = {"ok": mailer.configured(), "essential": False,
                           **({} if mailer.configured() else {"error": "RESEND_API_KEY not set: sign-in links go to the log"})}
    return checks


async def report() -> tuple[int, dict]:
    global _cache
    now = time.monotonic()
    if _cache and now - _cache[0] < CACHE_SECONDS:
        return _cache[1], _cache[2]
    checks = await _checks()
    if not all(c["ok"] for c in checks.values() if c["essential"]):
        status, code = "failing", 503
    elif not all(c["ok"] for c in checks.values()):
        status, code = "degraded", 200
    else:
        status, code = "ok", 200
    body = {"status": status, "edition": "website" if config.CLOUD else "local", "version": VERSION, "checks": checks}
    if config.CLOUD:
        body["errors_24h"] = errors.recent(24)  # kinds of error seen in the last day: python -m app.errors
    _cache = (now, code, body)
    return code, body


@router.get("")
async def health():
    code, body = await report()
    return JSONResponse(body, status_code=code, headers={"Cache-Control": "no-store"})
