"""The local app and the website run the same code (app/edition.py). These tests check that the
local app needs no sign-in, that each website learner only ever sees their own data, and that
settings which only make sense on your own computer are refused on the website.

    python -m unittest

Everything runs in a temporary folder, never in data/.
"""

import os
import shutil
import sqlite3
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

_TMP = Path(tempfile.mkdtemp(prefix="kotozuki-tests-"))
os.environ["TUTOR_MODE"] = "local"
os.environ["TUTOR_DATA_DIR"] = str(_TMP)
os.environ["TUTOR_DB_PATH"] = str(_TMP / "local.db")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, llm  # noqa: E402
from app.main import app  # noqa: E402

# Without `with TestClient(...)`, the app's startup (VOICEVOX, daily backups) doesn't run.


def local_client(**kwargs) -> TestClient:
    """A test client at the local app's own address (the Host check refuses other names)."""
    return TestClient(app, base_url="http://127.0.0.1:8000", **kwargs)


def tearDownModule():
    shutil.rmtree(_TMP, ignore_errors=True)


def _rows(path: Path, sql: str) -> list[tuple]:
    conn = sqlite3.connect(path)
    try:
        return conn.execute(sql).fetchall()
    finally:
        conn.close()


class LocalEdition(unittest.TestCase):
    def test_works_without_signing_in(self):
        client = local_client()
        chat = client.post("/api/chats").json()
        self.assertIn(chat["id"], [c["id"] for c in client.get("/api/chats").json()["chats"]])
        self.assertEqual(client.get("/api/app").json(), {"edition": "local", "signed_in": True})
        # Everything lands in the local database.
        self.assertTrue(_rows(config.DB_PATH, f"SELECT 1 FROM chats WHERE id = {chat['id']}"))

    def test_local_settings_still_work(self):
        client = local_client()
        self.assertFalse(client.get("/api/llm/status").json()["locked"])
        self.assertEqual(client.put("/api/llm/settings", json={"provider": "gemini", "model": "x"}).status_code, 200)
        self.assertEqual(client.post("/api/story/writer", json={"writer": "gemini"}).status_code, 200)
        backups = client.get("/api/backup").json()
        self.assertFalse(backups["website"])
        self.assertIn("folder", backups)


@mock.patch.object(config, "CLOUD", True)
class WebsiteEdition(unittest.TestCase):
    def learner(self, name: str) -> tuple[TestClient, int]:
        """A signed-in learner with a fresh account."""
        user = accounts.find_or_create_user(f"{name}-{time.time_ns()}@example.com")
        client = local_client(cookies={accounts.SESSION_COOKIE: accounts.start_session(user)})
        return client, user

    def test_api_needs_signing_in(self):
        client = local_client()
        for path in ("/api/chats", "/api/plan", "/api/vocab", "/api/backup/download"):
            self.assertEqual(client.get(path).status_code, 401, path)
        self.assertEqual(client.post("/api/chats").status_code, 401)
        # The page, its files, the credits and the app info are public.
        self.assertEqual(client.get("/").status_code, 200)
        self.assertEqual(client.get("/static/app.js").status_code, 200)
        self.assertEqual(client.get("/api/credits").status_code, 200)
        self.assertEqual(client.get("/api/app").json(), {"edition": "website", "signed_in": False})

    def test_bad_sessions_are_refused(self):
        _client, user = self.learner("sam")
        for token in ("", "not-a-session"):
            client = local_client(cookies={accounts.SESSION_COOKIE: token})
            self.assertEqual(client.get("/api/chats").status_code, 401)

        token = accounts.start_session(user)
        client = local_client(cookies={accounts.SESSION_COOKIE: token})
        self.assertEqual(client.get("/api/chats").status_code, 200)
        accounts.end_session(token)  # signed out
        self.assertEqual(client.get("/api/chats").status_code, 401)

        token = accounts.start_session(user)
        with accounts.connect() as conn:
            conn.execute("UPDATE sessions SET expires_at = ? WHERE token_hash = ?", (time.time() - 1, accounts._hash(token)))
        client = local_client(cookies={accounts.SESSION_COOKIE: token})
        self.assertEqual(client.get("/api/chats").status_code, 401)

    def test_learners_only_see_their_own_data(self):
        aiko, aiko_id = self.learner("aiko")
        ben, ben_id = self.learner("ben")
        self.assertEqual(aiko.get("/api/app").json(), {"edition": "website", "signed_in": True})

        chat = aiko.post("/api/chats").json()
        self.assertEqual(len(aiko.get("/api/chats").json()["chats"]), 1)
        self.assertEqual(ben.get("/api/chats").json()["chats"], [])
        self.assertEqual(ben.get(f"/api/chats/{chat['id']}").status_code, 404)

        # Kana unlocked by one learner (a worker-thread endpoint) aren't unlocked for the other.
        self.assertEqual(aiko.post("/api/kana/unlock", json={"script": "hiragana", "group": "a"}).status_code, 200)
        self.assertGreater(aiko.get("/api/kana/stats").json()["scripts"]["hiragana"]["unlocked"], 0)
        self.assertEqual(ben.get("/api/kana/stats").json()["scripts"]["hiragana"]["unlocked"], 0)

        # Settings are per learner too, also in async endpoints.
        aiko.put("/api/tts/settings", json={"speaker": 3, "speed": 0.9})
        self.assertEqual(aiko.get("/api/tts/status").json()["speed"], 0.9)
        self.assertEqual(ben.get("/api/tts/status").json()["speed"], 1.0)

        # Each learner has a database file of their own; the local one is untouched.
        self.assertEqual(len(_rows(accounts.database_for(aiko_id), "SELECT * FROM chats")), 1)
        self.assertEqual(_rows(accounts.database_for(ben_id), "SELECT * FROM chats"), [])
        self.assertEqual(_rows(config.DB_PATH, "SELECT * FROM kana_cards"), [])

    def test_streamed_reply_is_saved_for_its_learner(self):
        async def fake_model():
            return llm.PROVIDERS["gemini"], "test-model"

        async def fake_stream(provider, model, messages):
            for piece in ("こんにちは。", "元気ですか？"):
                yield piece

        aiko, aiko_id = self.learner("aiko")
        ben, ben_id = self.learner("ben")
        chat = aiko.post("/api/chats").json()
        self.assertEqual(ben.get("/api/chats").json()["chats"], [])
        with mock.patch.object(llm, "server_choice", fake_model), mock.patch.object(llm, "stream_chat", fake_stream):
            reply = aiko.post(f"/api/chats/{chat['id']}/messages", json={"content": "はじめまして"}).text
        self.assertIn('"type": "done"', reply)
        saved = _rows(accounts.database_for(aiko_id), "SELECT role, content, model FROM chat_messages ORDER BY id")
        self.assertEqual(saved, [("user", "はじめまして", None), ("assistant", "こんにちは。元気ですか？", "test-model")])
        self.assertEqual(_rows(accounts.database_for(ben_id), "SELECT * FROM chat_messages"), [])

    def test_download_is_your_own_data(self):
        aiko, _ = self.learner("aiko")
        ben, _ = self.learner("ben")
        aiko.post("/api/chats")
        backup = _TMP / "download.db"
        backup.write_bytes(ben.get("/api/backup/download").content)
        self.assertEqual(_rows(backup, "SELECT * FROM chats"), [])
        backup.write_bytes(aiko.get("/api/backup/download").content)
        self.assertEqual(len(_rows(backup, "SELECT * FROM chats")), 1)

    def test_local_only_settings_are_refused(self):
        client, _ = self.learner("chen")
        status = client.get("/api/llm/status").json()
        self.assertTrue(status["locked"])
        self.assertEqual([p["id"] for p in status["providers"]], ["gemini"])
        self.assertEqual(client.put("/api/llm/settings", json={"provider": "ollama", "model": "x"}).status_code, 403)
        self.assertEqual(client.get("/api/llm/models", params={"provider": "ollama"}).status_code, 403)
        self.assertEqual(client.post("/api/story/writer", json={"writer": "chat"}).status_code, 403)
        self.assertEqual(client.post("/api/backup/restore", content=b"SQLite format 3").status_code, 403)
        self.assertEqual(client.post("/api/backup/restore/tutor-2026-01-01.db").status_code, 403)
        backups = client.get("/api/backup").json()
        self.assertTrue(backups["website"])
        self.assertNotIn("folder", backups)  # no server paths on the website
        self.assertFalse(client.get("/api/story").json()["choose_writer"])


if __name__ == "__main__":
    unittest.main()
