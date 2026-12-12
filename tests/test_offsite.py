"""Off-site backups (app/offsite.py): the copy that is sent, its checks, the nightly timing and
what /api/health says. restic itself is checked by CI's Docker job (a real backup and drill).

    python -m unittest
"""

import json
import sqlite3
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("offsite")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, health_api, offsite, tts  # noqa: E402
from app.main import app  # noqa: E402

UTC = timezone.utc


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


def at(text: str) -> datetime:
    return datetime.fromisoformat(text).replace(tzinfo=UTC)


class Base(unittest.TestCase):
    def setUp(self):
        self.data = _TMP / self.id().rsplit(".", 1)[-1]
        self.data.mkdir()
        for patcher in (mock.patch.multiple(config, CLOUD=True, DATA_DIR=self.data, USERS_DIR=self.data / "users",
                                            ACCOUNTS_DB=self.data / "accounts.db"),
                        mock.patch.object(offsite, "SNAPSHOT_DIR", self.data / "staging" / "data")):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.sent = self.data / "sent"

    def learner(self, email: str, note: str, keep_open: bool = True) -> int:
        """A learner with an account and a database holding a note, written in WAL mode as the
        app writes (so part of it may still be in the -wal file when the copy is made)."""
        user_id = accounts.find_or_create_user(email)
        config.USERS_DIR.mkdir(exist_ok=True)
        conn = sqlite3.connect(accounts.database_for(user_id))
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("CREATE TABLE IF NOT EXISTS notes (text TEXT)")
        conn.execute("INSERT INTO notes VALUES (?)", (note,))
        conn.commit()
        if keep_open:  # as the app would: the copy mustn't need it to stop
            self.addCleanup(conn.close)
        else:
            conn.close()
        return user_id


class TheCopy(Base):
    def test_holds_accounts_learners_and_the_key(self):
        first, second = self.learner("a@example.com", "first's note"), self.learner("b@example.com", "second's note")
        accounts.usage_key("a@example.com")  # makes secret.key
        (config.USERS_DIR / f"{first}.db-shm").touch()  # SQLite's side files and other files aren't copied
        (config.USERS_DIR / "notes.txt").write_text("x")
        manifest = offsite.snapshot(self.sent)
        self.assertEqual(sorted(manifest["files"]), ["accounts.db", "secret.key", f"users/{first}.db", f"users/{second}.db"])
        self.assertEqual(manifest["learners"], 2)
        self.assertEqual((self.sent / "secret.key").read_bytes(), accounts.secret_path().read_bytes())
        conn = sqlite3.connect(self.sent / "users" / f"{second}.db")
        self.assertEqual(conn.execute("SELECT text FROM notes").fetchall(), [("second's note",)])
        conn.close()
        self.assertEqual(offsite.verify(self.sent), {"made": manifest["made"], "files": 4, "learners": 2, "accounts": 2})

    def test_an_account_deleted_meanwhile_is_skipped_not_recreated(self):
        gone = config.USERS_DIR / "99.db"
        real_glob = type(config.USERS_DIR).glob
        with mock.patch.object(type(config.USERS_DIR), "glob", lambda self, p: [*real_glob(self, p), gone]):
            manifest = offsite.snapshot(self.sent)
        self.assertNotIn("users/99.db", manifest["files"])
        self.assertFalse(gone.exists())

    def test_a_fresh_server_has_nothing_to_send_yet(self):
        manifest = offsite.snapshot(self.sent)
        self.assertEqual((manifest["files"], manifest["learners"]), ({}, 0))
        self.assertEqual(offsite.verify(self.sent)["accounts"], None)


class TheChecks(Base):
    def setUp(self):
        super().setUp()
        self.user_id = self.learner("c@example.com", "a note")
        offsite.snapshot(self.sent)

    def test_a_missing_or_changed_file_is_caught(self):
        (self.sent / "users" / f"{self.user_id}.db").unlink()
        with open(self.sent / "accounts.db", "r+b") as f:
            f.seek(200)
            f.write(b"\x55" * 64)
        with self.assertRaises(ValueError) as caught:
            offsite.verify(self.sent)
        self.assertIn(f"users/{self.user_id}.db is missing", str(caught.exception))
        self.assertIn("accounts.db differs", str(caught.exception))

    def test_a_damaged_database_is_caught(self):
        path = self.sent / "users" / f"{self.user_id}.db"
        data = bytearray(path.read_bytes())
        data[4096:4200] = b"\xff" * 104  # the notes table's page
        path.write_bytes(bytes(data))
        manifest = json.loads((self.sent / offsite.MANIFEST).read_text())
        manifest["files"][f"users/{self.user_id}.db"] = offsite._sha256(path)  # damaged before it was sent
        (self.sent / offsite.MANIFEST).write_text(json.dumps(manifest))
        with self.assertRaisesRegex(ValueError, "integrity check"):
            offsite.verify(self.sent)


class Restic(Base):
    """run() and drill() with restic replaced: which commands, and what they record."""

    def setUp(self):
        super().setUp()
        self.learner("d@example.com", "a note", keep_open=False)  # restore moves it (Windows can't move open files)
        env = mock.patch.dict("os.environ", RESTIC_REPOSITORY="/nowhere", RESTIC_PASSWORD="test")
        env.start()
        self.addCleanup(env.stop)
        self.calls = []

    def fake(self, *args, cwd=None):
        self.calls.append(args)
        if args[0] == "cat":
            raise offsite.BackupError("restic cat failed: repository does not exist")
        if args[0] == "backup":
            self.assertTrue((cwd / "data" / offsite.MANIFEST).exists())
            return '{"message_type":"status"}\n{"message_type":"summary","snapshot_id":"0123456789ab","data_added":1234}\n'
        return ""

    def test_a_first_run_creates_the_repository_and_keeps_30_days(self):
        with mock.patch.object(offsite, "_restic", self.fake):
            result = offsite.run()
        self.assertEqual([c[0] for c in self.calls], ["cat", "init", "backup", "forget"])
        self.assertEqual(self.calls[3], ("forget", "--host", "kotozuki", "--keep-within", "30d", "--prune"))
        self.assertEqual((result["snapshot"], result["learners"], result["added_bytes"]), ("01234567", 1, 1234))
        self.assertFalse(offsite.SNAPSHOT_DIR.exists())  # the plain copy doesn't stay on disk
        status = offsite.read_status()
        self.assertIsNone(status["error"])
        self.assertTrue(status["last_success"])

    def test_a_failure_is_recorded(self):
        def failing(*args, cwd=None):
            if args[0] == "backup":
                raise offsite.BackupError("restic backup failed: connection refused")
            return ""
        with mock.patch.object(offsite, "_restic", failing), self.assertRaises(offsite.BackupError):
            offsite.run()
        self.assertIn("connection refused", offsite.read_status()["error"])
        self.assertFalse(offsite.SNAPSHOT_DIR.exists())

    def test_the_drill_restores_and_verifies(self):
        def restoring(*args, cwd=None):
            self.calls.append(args)
            if args[0] == "restore":
                target = offsite.Path(args[args.index("--target") + 1])
                offsite.snapshot(target)  # what restic would bring back
            return ""
        with mock.patch.object(offsite, "_restic", restoring):
            result = offsite.drill()
        self.assertEqual([c[0] for c in self.calls], ["check", "restore"])
        self.assertTrue(self.calls[1][1].startswith("latest:"))
        self.assertEqual(result["learners"], 1)
        self.assertTrue(offsite.read_status()["drill"]["ok"])

    def test_restore_with_replace_keeps_the_old_data(self):
        def restoring(*args, cwd=None):
            if args[0] == "restore":
                offsite.snapshot(offsite.Path(args[args.index("--target") + 1]))
            return ""
        before = sorted(p.name for p in config.USERS_DIR.iterdir())
        with mock.patch.object(offsite, "_restic", restoring):
            message = offsite.restore(replace=True)
        aside = next(self.data.glob("before-restore-*"))
        self.assertIn(str(aside), message)
        self.assertEqual(sorted(p.name for p in (aside / "users").iterdir()), before)
        self.assertTrue(config.ACCOUNTS_DB.exists())
        self.assertFalse((self.data / "restore").exists())

    def test_off_until_configured(self):
        with mock.patch.dict("os.environ", RESTIC_REPOSITORY=""), self.assertRaisesRegex(offsite.BackupError, "off"):
            offsite.run()

    def test_the_local_app_has_its_own_backups(self):
        with mock.patch.object(config, "CLOUD", False):
            self.assertEqual(offsite.main(["run"]), 2)


class Timing(unittest.TestCase):
    def test_nightly(self):
        self.assertTrue(offsite.due({}, at("2026-12-18T12:00:00")))  # never backed up: at once
        done = {"last_success": "2026-12-18T03:04:00+00:00", "last_attempt": "2026-12-18T03:00:00+00:00"}
        self.assertFalse(offsite.due(done, at("2026-12-18T23:59:00")))
        self.assertTrue(offsite.due(done, at("2026-12-19T03:00:00")))
        late = {"last_success": "2026-12-18T01:00:00+00:00"}  # e.g. first run before 03:00
        self.assertTrue(offsite.due(late, at("2026-12-18T03:00:00")))

    def test_a_failure_is_retried_an_hour_later(self):
        failed = {"last_success": "2026-12-18T03:04:00+00:00", "last_attempt": "2026-12-19T03:00:00+00:00"}
        self.assertFalse(offsite.due(failed, at("2026-12-19T03:30:00")))
        self.assertTrue(offsite.due(failed, at("2026-12-19T04:00:00")))

    def test_drill_weekly(self):
        self.assertTrue(offsite.drill_due({}, at("2026-12-18T03:00:00")))
        week = {"drill": {"at": "2026-12-18T03:05:00+00:00"}}
        self.assertFalse(offsite.drill_due(week, at("2026-12-24T03:05:00")))
        self.assertTrue(offsite.drill_due(week, at("2026-12-25T03:05:00")))


class Health(Base):
    def ask(self):
        health_api._cache = None
        self.addCleanup(setattr, health_api, "_cache", None)
        with mock.patch.object(tts, "running", mock.AsyncMock(return_value=False)):
            site = "https://kotozuki.test" if config.CLOUD else "http://127.0.0.1:8000"
            return TestClient(app, base_url=site).get("/api/health").json()

    def test_reported_without_failing(self):
        body = self.ask()
        self.assertFalse(body["checks"]["backup"]["ok"])
        self.assertFalse(body["checks"]["backup"]["essential"])
        self.assertNotEqual(body["status"], "failing")

    def test_a_backup_in_the_last_day(self):
        offsite._write_status(last_success=(datetime.now(UTC) - timedelta(hours=20)).isoformat(), error=None)
        self.assertTrue(self.ask()["checks"]["backup"]["ok"])
        offsite._write_status(last_success=(datetime.now(UTC) - timedelta(hours=30)).isoformat())
        check = self.ask()["checks"]["backup"]
        self.assertFalse(check["ok"])
        self.assertIn("no backup in the last 26 hours", check["error"])

    def test_not_on_the_local_app(self):
        with mock.patch.object(config, "CLOUD", False):
            self.assertNotIn("backup", self.ask()["checks"])


if __name__ == "__main__":
    unittest.main()
