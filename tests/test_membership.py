"""Website plans: free learners get a daily taste of Sensei, Plus learners the full allowance
(app/membership.py, app/usage.py).

    python -m unittest
"""

import sqlite3
import time
import unittest
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("membership")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, limits, llm, membership, usage  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"
FREE, PLUS = membership.PLANS["free"], membership.PLANS["plus"]


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


async def fake_model():
    return llm.PROVIDERS["gemini"], "test-model"


async def fake_stream(provider, model, messages, feature="chat"):
    yield "はい。"


class Plans(unittest.TestCase):
    def setUp(self):
        limits.LIMITER.reset()
        for patcher in (mock.patch.object(config, "CLOUD", True), mock.patch.object(llm, "server_choice", fake_model),
                        mock.patch.object(llm, "stream_chat", fake_stream)):
            patcher.start()
            self.addCleanup(patcher.stop)

    def learner(self, email: str | None = None, plan: str | None = None) -> tuple[TestClient, str]:
        email = email or f"learner-{time.time_ns()}@example.com"
        client = TestClient(app, base_url=SITE)
        client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(accounts.find_or_create_user(email)))
        if plan:
            membership.set_plan(email, plan)
        return client, email

    def use(self, email: str, feature: str = "chat", calls: int = 1):
        for _ in range(calls):
            usage.record(feature, "gemini", "test-model", 100, 10, estimated=False, ms=1, ok=True,
                         who=accounts.usage_key(email))

    def ask(self, client: TestClient):
        chat = client.post("/api/chats").json()["id"]
        return client.post(f"/api/chats/{chat}/messages", json={"content": "はじめまして"})

    def test_new_learners_are_on_the_free_plan(self):
        client, email = self.learner()
        self.assertEqual(client.get("/api/app").json()["plan"], "free")
        self.assertEqual(client.get("/api/account").json()["plan"], "free")
        membership.set_plan(email, "plus")
        self.assertEqual(client.get("/api/app").json()["plan"], "plus")

    def test_free_learners_get_a_daily_taste_of_sensei(self):
        client, email = self.learner()
        self.use(email, calls=FREE["sensei"] - 1)
        self.assertEqual(self.ask(client).status_code, 200)  # the last free reply
        self.use(email)
        refused = self.ask(client)
        self.assertEqual(refused.status_code, 429)
        self.assertEqual(refused.headers[usage.UPGRADE_HEADER], "plus")
        detail = refused.json()["detail"]
        self.assertIn(f"today's {FREE['sensei']} free Sensei replies", detail)
        self.assertIn(f"up to {PLUS['sensei']} a day", detail)
        self.assertIn("Your free replies come back at midnight UTC", detail)

    def test_talk_and_lesson_practice_count_towards_the_same_taste(self):
        client, email = self.learner()
        self.use(email, "talk", FREE["sensei"] // 2)
        self.use(email, "lesson", FREE["sensei"] - FREE["sensei"] // 2)
        self.assertEqual(self.ask(client).status_code, 429)

    def test_plus_learners_get_the_full_allowance(self):
        client, email = self.learner(plan="plus")
        self.use(email, calls=FREE["sensei"])
        self.assertEqual(self.ask(client).status_code, 200)

    def test_deleting_the_account_mid_day_does_not_give_a_new_taste(self):
        client, email = self.learner()
        self.use(email, calls=FREE["sensei"])
        self.assertEqual(client.post("/api/account/delete", json={"email": email}).status_code, 200)
        again, _ = self.learner(email)  # a new, empty account on the same address
        self.assertEqual(again.get("/api/app").json()["plan"], "free")
        self.assertEqual(again.get("/api/account/allowance").json()["sensei"]["used"], FREE["sensei"])
        refused = self.ask(again)
        self.assertEqual(refused.status_code, 429)
        self.assertEqual(refused.headers[usage.UPGRADE_HEADER], "plus")

    def test_free_learners_get_one_story_a_day(self):
        client, email = self.learner()
        self.use(email, "story")
        refused = client.post("/api/story", json={"topic": None})
        self.assertEqual(refused.status_code, 429)
        self.assertEqual(refused.headers[usage.UPGRADE_HEADER], "plus")
        self.assertIn("today's free story", refused.json()["detail"])

    def test_the_page_can_show_what_is_left(self):
        client, email = self.learner()
        self.use(email, calls=3)
        left = client.get("/api/account/allowance").json()
        self.assertEqual(left["plan"], "free")
        self.assertEqual(left["sensei"], {"used": 3, "limit": FREE["sensei"]})
        self.assertEqual(left["story"], {"used": 0, "limit": FREE["story"]})
        self.assertEqual(left["tokens"]["used"], 330)
        self.assertTrue(0 < left["resets_in"] <= 86400)
        self.assertEqual(left["plans"]["plus"]["sensei"], PLUS["sensei"])

    def test_setting_plans(self):
        _, email = self.learner()
        self.assertTrue(membership.set_plan(email, "plus"))
        self.assertFalse(membership.set_plan("nobody@example.com", "plus"))
        with self.assertRaises(ValueError):
            membership.set_plan(email, "gold")

    def test_the_local_app_has_no_plans(self):
        with mock.patch.object(config, "CLOUD", False):
            local = TestClient(app, base_url="http://127.0.0.1:8000")
            self.assertIsNone(local.get("/api/app").json()["plan"])
            self.assertEqual(local.get("/api/account/allowance").status_code, 404)


class OlderAccountsFile(unittest.TestCase):
    def test_a_file_from_before_plans_gets_the_plan_column(self):
        path = _TMP / "old-accounts.db"
        with sqlite3.connect(path) as conn:
            conn.execute("CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, "
                         "email TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at REAL NOT NULL)")
            conn.execute("INSERT INTO users (email, created_at) VALUES ('early@example.com', 0)")
        conn.close()
        with mock.patch.object(config, "ACCOUNTS_DB", path):
            user = accounts.find_or_create_user("early@example.com")
            self.assertEqual(membership.plan_of(user), "free")
            self.assertTrue(membership.set_plan("early@example.com", "plus"))
            self.assertEqual(membership.plan_of(user), "plus")


if __name__ == "__main__":
    unittest.main()
