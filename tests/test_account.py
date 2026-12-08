"""The website's account page: other devices, and deleting an account (app/account_api.py).

    python -m unittest
"""

import time
import unittest
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("account")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"
_cloud = mock.patch.object(config, "CLOUD", True)


def setUpModule():
    _paths_on()
    _cloud.start()


def tearDownModule():
    _cloud.stop()
    _paths_off()


def signed_in(user: int) -> TestClient:
    """A browser signed in as `user` (a session of its own, like another device)."""
    client = TestClient(app, base_url=SITE)
    client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(user))
    return client


class Account(unittest.TestCase):
    def setUp(self):
        self.email = f"learner-{time.time_ns()}@example.com"
        self.user = accounts.find_or_create_user(self.email)

    def test_page_shows_the_account(self):
        phone = signed_in(self.user)
        phone.post("/api/kana/unlock", json={"script": "hiragana", "group": "a"})
        info = signed_in(self.user).get("/api/account").json()
        self.assertEqual(info["email"], self.email)
        self.assertEqual(info["other_sessions"], 1)  # the phone
        self.assertGreater(info["data_size"], 0)
        self.assertAlmostEqual(info["created_at"], time.time(), delta=60)
        download = phone.get("/api/backup/download")
        self.assertIn('filename="kotozuki-data-', download.headers["content-disposition"])
        self.assertTrue(download.content.startswith(b"SQLite format 3\x00"))

    def test_sign_out_other_devices(self):
        phone, tablet, laptop = signed_in(self.user), signed_in(self.user), signed_in(self.user)
        self.assertEqual(laptop.post("/api/account/sign-out-others").json(), {"ended": 2})
        self.assertEqual(phone.get("/api/plan").status_code, 401)
        self.assertEqual(tablet.get("/api/plan").status_code, 401)
        self.assertEqual(laptop.get("/api/plan").status_code, 200)  # this device stays signed in
        self.assertEqual(laptop.get("/api/account").json()["other_sessions"], 0)

    def test_delete_needs_the_address_typed(self):
        client = signed_in(self.user)
        for wrong in ("", "someone-else@example.com"):
            self.assertEqual(client.post("/api/account/delete", json={"email": wrong}).status_code, 400)
        self.assertEqual(accounts.email_of(self.user), self.email)

    def test_delete_removes_everything(self):
        laptop, phone = signed_in(self.user), signed_in(self.user)
        laptop.post("/api/kana/unlock", json={"script": "hiragana", "group": "a"})
        accounts.create_sign_in_link(self.email)  # a link still waiting in the inbox
        path = accounts.database_for(self.user)
        self.assertTrue(path.exists())

        r = laptop.post("/api/account/delete", json={"email": f"  {self.email.upper()} "})
        self.assertEqual(r.status_code, 200)
        self.assertIn(f'{accounts.SESSION_COOKIE}=""', r.headers["set-cookie"])  # cookie cleared
        self.assertFalse(path.exists())
        self.assertIsNone(accounts.email_of(self.user))
        with accounts.connect() as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM sessions WHERE user_id = ?", (self.user,)).fetchone()[0], 0)
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM sign_in_links WHERE email = ?", (self.email,)).fetchone()[0], 0)
        self.assertEqual(phone.get("/api/plan").status_code, 401)  # signed out everywhere

        # The same address can sign up again, and starts from nothing.
        again = accounts.find_or_create_user(self.email)
        self.assertNotEqual(again, self.user)
        stats = signed_in(again).get("/api/kana/stats").json()
        self.assertEqual(stats["scripts"]["hiragana"]["unlocked"], 0)

    def test_expired_sessions_are_tidied_up(self):
        old = accounts.start_session(self.user)
        with accounts.connect() as conn:
            conn.execute("UPDATE sessions SET expires_at = ? WHERE token_hash = ?", (time.time() - 1, accounts._hash(old)))
        accounts.start_session(self.user)
        with accounts.connect() as conn:
            self.assertIsNone(conn.execute("SELECT 1 FROM sessions WHERE token_hash = ?", (accounts._hash(old),)).fetchone())

    def test_needs_signing_in_and_the_website(self):
        self.assertEqual(TestClient(app, base_url=SITE).get("/api/account").status_code, 401)
        with mock.patch.object(config, "CLOUD", False):
            local = TestClient(app, base_url="http://127.0.0.1:8000")
            self.assertEqual(local.get("/api/account").status_code, 404)
            self.assertEqual(local.post("/api/account/delete", json={"email": "x@y.z"}).status_code, 404)


if __name__ == "__main__":
    unittest.main()
