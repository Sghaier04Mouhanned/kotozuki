"""Off-site backups of the website's data: every night, a consistent copy of the accounts
database, the key behind the usage records (data/secret.key) and every learner's database,
encrypted and sent to storage away from the server with restic, and deleted after KEEP_DAYS
days, as the privacy policy says. The local app keeps its own daily copies (app/backup_api.py).

    python -m app.offsite run        back up now, then delete backups older than KEEP_DAYS
    python -m app.offsite daemon     run every night (docker-compose.yml's `backup` service)
    python -m app.offsite drill      restore the latest backup into a scratch folder and check it
    python -m app.offsite list       the backups in the storage
    python -m app.offsite restore [--snapshot ID] [--replace]
                                     restore into data/restore/, or with --replace put it in
                                     place of the live data (stop the app first; docs/RESTORE.md)

On the server, through the backup service:
    docker compose exec backup python -m app.offsite drill

Where the backups go is restic's own settings, in .env: RESTIC_REPOSITORY (for example
s3:https://s3.eu-central-003.backblazeb2.com/my-bucket), RESTIC_PASSWORD (encrypts everything:
without it the backups can't be read, so keep a copy away from the server) and the storage's
keys (AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY for S3-compatible storage).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from . import accounts, config

KEEP_DAYS = 30           # the privacy policy promises this number: change both together
HOUR_UTC = 3             # the nightly run starts after 03:00 UTC (04:00 in Tunisia)
RETRY_MINUTES = 60       # after a failed run
DRILL_EVERY_DAYS = 7     # the daemon restores and checks the latest backup once a week
STALE_HOURS = 26         # /api/health reports backups as missing after this long
HOST = "kotozuki"        # restic's name for this server, the same on a rebuilt one
STAGING = Path(tempfile.gettempdir()) / "kotozuki-backup"  # the same path every night, so
SNAPSHOT_DIR = STAGING / "data"                            # restic finds the previous backup
MANIFEST = "backup.json"
_LEARNER = re.compile(r"^\d+\.db$")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _log(message: str) -> None:
    print(f"{_now():%Y-%m-%d %H:%M:%S} backup: {message}", flush=True)


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def status_file() -> Path:
    return config.DATA_DIR / "backup-status.json"


def read_status() -> dict:
    try:
        return json.loads(status_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _write_status(**changes) -> dict:
    status = {**read_status(), **changes}
    tmp = status_file().with_suffix(".part")
    tmp.write_text(json.dumps(status, indent=2), encoding="utf-8")
    tmp.replace(status_file())
    return status


# --- The copy that is sent ---------------------------------------------------------------------

def _copy_database(src: Path, dest: Path) -> bool:
    """A consistent copy with SQLite's backup API, safe while the app writes. False when the
    database is gone (an account deleted meanwhile): mode=rw never creates a missing file."""
    try:
        source = sqlite3.connect(f"file:{src.as_posix()}?mode=rw", uri=True, timeout=30)
    except sqlite3.OperationalError:
        if src.exists():
            raise
        return False
    try:
        target = sqlite3.connect(dest)
        try:
            source.backup(target)
            # One self-contained file: reading it later (the drill) leaves no -wal or -shm
            # beside it; the app turns WAL back on when it opens a restored database.
            target.execute("PRAGMA journal_mode = DELETE")
        finally:
            target.close()
    finally:
        source.close()
    return True


def snapshot(dest: Path | None = None) -> dict:
    """Copy what a rebuilt server needs into dest (emptied first) and write its manifest."""
    dest = dest or SNAPSHOT_DIR
    if dest.exists():
        shutil.rmtree(dest)
    (dest / "users").mkdir(parents=True)
    files = {}
    if config.ACCOUNTS_DB.exists() and _copy_database(config.ACCOUNTS_DB, dest / "accounts.db"):
        files["accounts.db"] = _sha256(dest / "accounts.db")
    secret = accounts.secret_path()
    if secret.exists():
        shutil.copy2(secret, dest / "secret.key")
        files["secret.key"] = _sha256(dest / "secret.key")
    learners = sorted(config.USERS_DIR.glob("*.db")) if config.USERS_DIR.exists() else []
    for src in learners:
        if _LEARNER.match(src.name) and _copy_database(src, dest / "users" / src.name):
            files[f"users/{src.name}"] = _sha256(dest / "users" / src.name)
    manifest = {"made": _now().isoformat(timespec="seconds"), "version": os.getenv("KOTOZUKI_VERSION", "dev"),
                "learners": sum(name.startswith("users/") for name in files), "files": files}
    (dest / MANIFEST).write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def verify(folder: Path) -> dict:
    """Check a restored copy: every file the manifest lists is there and unchanged, every
    database passes SQLite's integrity check, and the accounts database has its learners.
    Raises ValueError with what is wrong."""
    try:
        manifest = json.loads((folder / MANIFEST).read_text(encoding="utf-8"))
    except (OSError, ValueError) as err:
        raise ValueError(f"no readable {MANIFEST}: {err}") from None
    problems = []
    for name, digest in manifest["files"].items():
        path = folder / name
        if not path.is_file():
            problems.append(f"{name} is missing")
        elif _sha256(path) != digest:
            problems.append(f"{name} differs from the copy that was sent")
        elif name.endswith(".db"):
            conn = sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)
            try:
                result = conn.execute("PRAGMA integrity_check").fetchone()[0]
            except sqlite3.DatabaseError as err:
                result = str(err)
            finally:
                conn.close()
            if result != "ok":
                problems.append(f"{name} fails SQLite's integrity check: {result}")
    if "secret.key" in manifest["files"] and (folder / "secret.key").is_file() \
            and len((folder / "secret.key").read_bytes()) != 32:
        problems.append("secret.key isn't 32 bytes")
    accounts_count = None
    if "accounts.db" in manifest["files"] and not problems:
        conn = sqlite3.connect(f"file:{(folder / 'accounts.db').as_posix()}?mode=ro", uri=True)
        try:
            accounts_count = conn.execute("SELECT count(*) FROM users").fetchone()[0]
        except sqlite3.DatabaseError as err:
            problems.append(f"accounts.db has no learners table: {err}")
        finally:
            conn.close()
    if problems:
        raise ValueError("; ".join(problems))
    return {"made": manifest["made"], "files": len(manifest["files"]), "learners": manifest["learners"],
            "accounts": accounts_count}


# --- restic ------------------------------------------------------------------------------------

class BackupError(Exception):
    pass


def configured() -> bool:
    return bool(os.getenv("RESTIC_REPOSITORY") and (os.getenv("RESTIC_PASSWORD") or os.getenv("RESTIC_PASSWORD_FILE")))


def _restic(*args: str, cwd: Path | None = None) -> str:
    try:
        done = subprocess.run(["restic", *args], cwd=cwd, capture_output=True, text=True, timeout=6 * 3600)
    except FileNotFoundError:
        raise BackupError("restic isn't installed (it comes with the Docker image)") from None
    if done.returncode != 0:
        tail = " ".join((done.stderr or done.stdout).strip().splitlines()[-3:])
        raise BackupError(f"restic {args[0]} failed: {tail}")
    return done.stdout


def _ensure_repository() -> None:
    """Create the encrypted repository the first time (a repository that exists answers `cat config`)."""
    try:
        _restic("cat", "config")
    except BackupError:
        _log("creating the backup repository")
        _restic("init")


def run() -> dict:
    """Back up now and delete backups older than KEEP_DAYS. Records the outcome for /api/health."""
    if not configured():
        raise BackupError("backups are off: set RESTIC_REPOSITORY and RESTIC_PASSWORD in .env")
    started = _now()
    _write_status(last_attempt=started.isoformat(timespec="seconds"))
    try:
        _ensure_repository()
        manifest = snapshot()
        summary = {}
        for line in _restic("backup", "--json", "--host", HOST, "--tag", "nightly", SNAPSHOT_DIR.name,
                            cwd=SNAPSHOT_DIR.parent).splitlines():
            try:
                message = json.loads(line)
            except ValueError:
                continue
            if message.get("message_type") == "summary":
                summary = message
        _restic("forget", "--host", HOST, "--keep-within", f"{KEEP_DAYS}d", "--prune")
    except (BackupError, OSError, sqlite3.Error) as err:
        _write_status(error=str(err))
        raise BackupError(str(err)) from err
    finally:
        shutil.rmtree(SNAPSHOT_DIR, ignore_errors=True)
    result = {"snapshot": summary.get("snapshot_id", "")[:8], "learners": manifest["learners"],
              "files": len(manifest["files"]), "added_bytes": summary.get("data_added", 0),
              "seconds": round((_now() - started).total_seconds(), 1)}
    _write_status(last_success=_now().isoformat(timespec="seconds"), error=None, last=result)
    return result


def _restore(target: Path, snapshot_id: str = "latest") -> Path:
    """Restore a backup into target (emptied first); returns the folder holding its data."""
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    # restic files the backed-up folder at the top of each snapshot, under its own name
    _restic("restore", f"{snapshot_id}:/{SNAPSHOT_DIR.name}", "--target", str(target))
    return target


def drill() -> dict:
    """The restore drill: check the repository, restore the latest backup into a scratch folder
    and verify it, as a real recovery would."""
    if not configured():
        raise BackupError("backups are off: set RESTIC_REPOSITORY and RESTIC_PASSWORD in .env")
    started = _now()
    scratch = Path(tempfile.mkdtemp(prefix="kotozuki-drill-"))
    try:
        _restic("check")
        try:
            result = verify(_restore(scratch / "data"))
        except ValueError as err:
            raise BackupError(f"the latest backup doesn't restore cleanly: {err}") from None
    except BackupError as err:
        _write_status(drill={"at": started.isoformat(timespec="seconds"), "ok": False, "error": str(err)})
        raise
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
    result["seconds"] = round((_now() - started).total_seconds(), 1)
    _write_status(drill={"at": started.isoformat(timespec="seconds"), "ok": True, **result})
    return result


def restore(snapshot_id: str = "latest", replace: bool = False) -> str:
    """Restore a backup into data/restore/ and check it; with replace, move today's data aside
    (data/before-restore-<time>/) and put the backup in its place. The app must be stopped."""
    folder = _restore(config.DATA_DIR / "restore", snapshot_id)
    try:
        checked = verify(folder)
    except ValueError as err:
        raise BackupError(f"this backup doesn't restore cleanly, nothing was replaced: {err}") from None
    made = f"backup made {checked['made']}: {checked['learners']} learner databases, {checked['accounts']} accounts"
    if not replace:
        return f"Restored and checked into {folder} ({made}). Nothing live was changed."
    aside = config.DATA_DIR / f"before-restore-{_now():%Y%m%d-%H%M%S}"
    aside.mkdir()
    live = [config.ACCOUNTS_DB, accounts.secret_path(), config.USERS_DIR]
    live += [config.ACCOUNTS_DB.with_name(config.ACCOUNTS_DB.name + end) for end in ("-wal", "-shm")]
    for path in live:
        if path.exists():
            shutil.move(str(path), str(aside / path.name))
    for name in ("accounts.db", "secret.key", "users"):
        if (folder / name).exists():
            shutil.move(str(folder / name), str(config.DATA_DIR / name))
    shutil.rmtree(folder, ignore_errors=True)
    return f"Restored the {made}. The data it replaced is in {aside}."


# --- Every night -------------------------------------------------------------------------------

def _when(status: dict, key: str) -> datetime | None:
    value = status.get(key)
    try:
        return datetime.fromisoformat(value) if value else None
    except ValueError:
        return None


def due(status: dict, now: datetime) -> bool:
    """A backup is due from the first HOUR_UTC after the last success (at once if there was
    none), but not within RETRY_MINUTES of a failed attempt."""
    attempt = _when(status, "last_attempt")
    if attempt and now - attempt < timedelta(minutes=RETRY_MINUTES):
        return False
    success = _when(status, "last_success")
    if not success:
        return True
    next_run = success.replace(hour=HOUR_UTC, minute=0, second=0, microsecond=0)
    if next_run <= success:
        next_run += timedelta(days=1)
    return now >= next_run


def drill_due(status: dict, now: datetime) -> bool:
    last = _when(status.get("drill") or {}, "at")
    return not last or now - last >= timedelta(days=DRILL_EVERY_DAYS)


def daemon() -> None:
    if not configured():
        _log("backups are off: set RESTIC_REPOSITORY and RESTIC_PASSWORD in .env, then "
             "`docker compose up -d backup`")
        while True:
            time.sleep(3600)
    _log(f"nightly backups after {HOUR_UTC:02d}:00 UTC, kept {KEEP_DAYS} days")
    while True:
        status = read_status()
        if due(status, _now()):
            try:
                _log(f"done: {run()}")
                if drill_due(read_status(), _now()):
                    _log(f"restore drill passed: {drill()}")
            except BackupError as err:
                _log(f"FAILED: {err}")
        time.sleep(300)


def health() -> dict:
    """For /api/health: was there a successful backup recently?"""
    status = read_status()
    success = _when(status, "last_success")
    check = {"ok": bool(success and _now() - success < timedelta(hours=STALE_HOURS)),
             "last_success": status.get("last_success")}
    if not configured() and not success:
        check["error"] = "not set up (RESTIC_REPOSITORY)"
    elif status.get("error"):
        check["error"] = status["error"]
    elif not check["ok"]:
        check["error"] = f"no backup in the last {STALE_HOURS} hours"
    return check


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.offsite", description="Kotozuki's off-site backups.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("run", help="back up now")
    commands.add_parser("daemon", help="back up every night")
    commands.add_parser("drill", help="restore the latest backup into a scratch folder and check it")
    commands.add_parser("list", help="the backups in the storage")
    restoring = commands.add_parser("restore", help="restore a backup (docs/RESTORE.md)")
    restoring.add_argument("--snapshot", default="latest", help="an ID from `list` (default: the latest)")
    restoring.add_argument("--replace", action="store_true", help="put it in place of the live data (stop the app first)")
    args = parser.parse_args(argv)
    if not config.CLOUD:
        print("Off-site backups are for the website (TUTOR_MODE=cloud). The local app keeps its "
              "own daily copies in data/backups.", file=sys.stderr)
        return 2
    try:
        if args.command == "run":
            _log(f"done: {run()}")
        elif args.command == "daemon":
            daemon()
        elif args.command == "drill":
            _log(f"restore drill passed: {drill()}")
        elif args.command == "list":
            print(_restic("snapshots", "--host", HOST), end="")
        else:
            print(restore(args.snapshot, args.replace))
    except BackupError as err:
        _log(f"FAILED: {err}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
