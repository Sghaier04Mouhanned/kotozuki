"""Other websites can't make the app change anything (app/security.py), and the website edition
keeps its API docs and the speech-model download to itself.

    python -m unittest
"""

import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_TMP = Path(tempfile.mkdtemp(prefix="kotozuki-security-"))
if "TUTOR_DB_PATH" not in os.environ:  # run on its own: same isolation as test_editions
    os.environ.update(TUTOR_MODE="local", TUTOR_DATA_DIR=str(_TMP), TUTOR_DB_PATH=str(_TMP / "local.db"))

from fastapi.testclient import TestClient  # noqa: E402

from app import config, speech  # noqa: E402
from app.main import app  # noqa: E402

LOCAL = "http://127.0.0.1:8000"


_paths = mock.patch.multiple(config, DB_PATH=_TMP / "local.db", USERS_DIR=_TMP / "users",
                             ACCOUNTS_DB=_TMP / "accounts.db")


def setUpModule():
    _paths.start()  # our own files, whichever test module imported the app first


def tearDownModule():
    _paths.stop()
    shutil.rmtree(_TMP, ignore_errors=True)


class CrossSiteRequests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app, base_url=LOCAL)

    def test_other_websites_cannot_change_anything(self):
        for headers in ({"Origin": "https://evil.example"}, {"Origin": "null"},
                        {"Sec-Fetch-Site": "cross-site"}, {"Sec-Fetch-Site": "same-site"},
                        {"Origin": "http://127.0.0.1:3000"}):  # another app on the same computer
            self.assertEqual(self.client.post("/api/chats", headers=headers).status_code, 403, headers)
        # The dangerous ones from finding S0: a raw-body restore and a daily-copy restore.
        evil = {"Origin": "https://evil.example", "Content-Type": "text/plain"}
        self.assertEqual(self.client.post("/api/backup/restore", content=b"SQLite format 3\x00", headers=evil).status_code, 403)
        self.assertEqual(self.client.post("/api/backup/restore/tutor-2026-01-01.db", headers=evil).status_code, 403)
        self.assertEqual(self.client.delete("/api/chats/1", headers=evil).status_code, 403)

    def test_the_app_itself_still_works(self):
        same = {"Origin": LOCAL, "Sec-Fetch-Site": "same-origin"}
        self.assertEqual(self.client.post("/api/chats", headers=same).status_code, 200)
        self.assertEqual(self.client.post("/api/chats").status_code, 200)  # scripts send neither header
        # Reading is allowed from anywhere: CORS already stops other sites from seeing the answer.
        self.assertEqual(self.client.get("/api/app", headers={"Sec-Fetch-Site": "cross-site"}).status_code, 200)

    def test_foreign_host_names_are_refused(self):
        # DNS rebinding: an attacker's domain pointed at 127.0.0.1.
        rebound = TestClient(app, base_url="http://attacker.example:8000")
        self.assertEqual(rebound.get("/api/app").status_code, 400)
        for base in ("http://localhost:8000", "http://[::1]:8000"):
            self.assertEqual(TestClient(app, base_url=base).get("/api/app").status_code, 200, base)

    def test_website_host_names(self):
        site = TestClient(app, base_url="https://kotozuki.com")
        with mock.patch.object(config, "CLOUD", True):
            self.assertEqual(site.get("/api/app").status_code, 200)  # no list configured: any name
            with mock.patch.dict(os.environ, {"TUTOR_ALLOWED_HOSTS": "kotozuki.com, www.kotozuki.com"}):
                self.assertEqual(site.get("/api/app").status_code, 200)
                other = TestClient(app, base_url="https://kotozuki.example")
                self.assertEqual(other.get("/api/app").status_code, 400)
                health = TestClient(app, base_url="http://127.0.0.1:8000")  # the container's health check
                self.assertEqual(health.get("/api/app").status_code, 200)


class SmallThings(unittest.TestCase):
    def test_favicon(self):
        r = TestClient(app, base_url=LOCAL).get("/favicon.ico")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers["content-type"], "image/svg+xml")

    def test_website_visitors_do_not_start_the_speech_download(self):
        with mock.patch.object(config, "CLOUD", True), mock.patch.object(speech, "prepare_in_background") as start:
            from app import speech_api
            speech_api._prepare()
            start.assert_not_called()
        with mock.patch.object(speech, "prepare_in_background") as start:
            speech_api._prepare()
            start.assert_called_once()


if __name__ == "__main__":
    unittest.main()
