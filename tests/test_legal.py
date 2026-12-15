"""The privacy policy and terms of use (app/legal/*.md, app/legal_api.py): public on the website,
and the facts they state match what the code does, so a change to one shows up in the other.

    python -m unittest
"""

import time
import unittest
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("legal")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, db, legal_api, offsite, usage  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


def flat(name: str) -> str:
    """The text with its line breaks undone, as the page shows it."""
    return " ".join(legal_api.text(name).split())


class Pages(unittest.TestCase):
    def test_anyone_can_read_them_before_signing_up(self):
        with mock.patch.object(config, "CLOUD", True):
            visitor = TestClient(app, base_url=SITE)
            for name in legal_api.NAMES:
                r = visitor.get(f"/api/legal/{name}")
                self.assertEqual(r.status_code, 200, name)
                self.assertEqual(r.json()["draft"], legal_api.TO_FILL in r.json()["markdown"])

    def test_the_site_address_comes_from_the_settings(self):
        with mock.patch.object(config, "CLOUD", True), \
                mock.patch.dict("os.environ", {"TUTOR_PUBLIC_URL": "https://kotozuki.example"}):
            for name in legal_api.NAMES:
                markdown = TestClient(app, base_url=SITE).get(f"/api/legal/{name}").json()["markdown"]
                self.assertIn("kotozuki.example", markdown)
                self.assertNotIn(legal_api.SITE, markdown)

    def test_unknown_pages(self):
        local = TestClient(app, base_url="http://127.0.0.1:8000")
        self.assertEqual(local.get("/api/legal/cookies").status_code, 404)


class Deleting(unittest.TestCase):
    def test_a_deleted_chat_is_not_left_inside_the_downloaded_file(self):
        with mock.patch.object(config, "CLOUD", True):
            user = accounts.find_or_create_user(f"learner-{time.time_ns()}@example.com")
            client = TestClient(app, base_url=SITE)
            client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(user))
            secret = "my-very-private-conversation-" * 20
            with db.learner_database(accounts.database_for(user)), db.connect() as conn:
                chat = conn.execute("INSERT INTO chats (title, created_at, updated_at) VALUES (?, 0, 0)",
                                    (secret,)).lastrowid
            self.assertIn(secret.encode(), client.get("/api/backup/download").content)
            self.assertEqual(client.delete(f"/api/chats/{chat}").status_code, 200)
            self.assertNotIn(b"my-very-private-conversation", client.get("/api/backup/download").content)


class WhatTheyPromise(unittest.TestCase):
    """If one of these fails, the code changed: update the policy or terms with it."""

    def test_adults_only(self):
        self.assertIn("18 or older", flat("privacy"))
        self.assertIn("18 or older", flat("terms"))

    def test_sign_in_and_usage_numbers(self):
        privacy = flat("privacy")
        self.assertIn(f"works once, for {accounts.LINK_MINUTES} minutes", privacy)
        self.assertIn(f"stops working after {accounts.CODE_ATTEMPTS} wrong tries", privacy)
        self.assertIn(f"signed in for {accounts.SESSION_DAYS} days", privacy)
        self.assertIn(f"removed after {usage.KEEP_WHO_DAYS} days", privacy)
        self.assertIn(f"Backups are deleted after {offsite.KEEP_DAYS} days", privacy)

    def test_where_voices_and_messages_go(self):
        privacy = flat("privacy")
        for fact in ("We keep no recordings of your voice", "Talk:** each turn you speak is sent to Google's Gemini",
                     "Chrome sends your voice to Google", "Download my data", "Delete my account", "INPDP"):
            self.assertIn(fact, privacy)

    def test_links_between_the_pages_exist(self):
        terms = flat("terms")
        self.assertIn("(#privacy)", terms)
        self.assertIn("(#credits)", terms)


if __name__ == "__main__":
    unittest.main()
