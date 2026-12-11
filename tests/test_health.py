"""The health route (app/health_api.py): what Docker, uptime monitors and the deploy ask.

    python -m unittest
"""

import sqlite3
import unittest
from collections import namedtuple
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("health")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, health_api, tts  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"
Usage = namedtuple("Usage", "total used free")


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


class Base(unittest.TestCase):
    cloud = True

    def setUp(self):
        health_api._cache = None  # every test asks afresh
        for patcher in (mock.patch.object(config, "CLOUD", self.cloud),
                        mock.patch.object(tts, "running", mock.AsyncMock(return_value=False))):  # no voice engine
            patcher.start()
            self.addCleanup(patcher.stop)
        self.addCleanup(setattr, health_api, "_cache", None)

    def ask(self):
        client = TestClient(app, base_url=SITE if self.cloud else "http://127.0.0.1:8000")
        return client.get("/api/health")


class Website(Base):
    def test_public_and_healthy_on_a_fresh_server(self):
        r = self.ask()  # nobody signed in, no accounts database yet
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual((body["edition"], body["status"]), ("website", "degraded"))
        self.assertTrue(body["checks"]["database"]["ok"])
        self.assertTrue(config.ACCOUNTS_DB.exists())
        self.assertEqual(r.headers["cache-control"], "no-store")

    def test_a_stopped_voice_engine_is_reported_but_not_fatal(self):
        body = self.ask().json()
        self.assertFalse(body["checks"]["voicevox"]["ok"])
        self.assertFalse(body["checks"]["voicevox"]["essential"])
        self.assertNotEqual(body["status"], "failing")  # Docker mustn't restart the app over it

    def test_a_broken_database_fails(self):
        with mock.patch.object(accounts, "connect", side_effect=sqlite3.DatabaseError("file is not a database")):
            r = self.ask()
        self.assertEqual(r.status_code, 503)
        self.assertEqual(r.json()["status"], "failing")

    def test_a_full_disk_fails(self):
        with mock.patch.object(health_api.shutil, "disk_usage", return_value=Usage(10**10, 10**10, 10**8)):
            r = self.ask()
        self.assertEqual(r.status_code, 503)
        self.assertEqual(r.json()["checks"]["storage"]["free_mb"], 100)

    def test_answers_are_cached_for_a_few_seconds(self):
        self.ask()
        with mock.patch.object(health_api, "_checks") as checks:
            self.ask()
        checks.assert_not_called()


class LocalApp(Base):
    cloud = False

    def test_local_app(self):
        r = self.ask()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["edition"], "local")


if __name__ == "__main__":
    unittest.main()
