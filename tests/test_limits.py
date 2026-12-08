"""Rate limits on the website (app/limits.py).

    python -m unittest
"""

import time
import unittest
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("limits")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, limits, llm, tts  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


async def fake_model():
    return llm.PROVIDERS["gemini"], "test-model"


async def fake_stream(provider, model, messages, feature="chat"):
    yield "はい。"


class Counting(unittest.TestCase):
    """The limiter on its own, with a clock the test controls."""

    def setUp(self):
        self.limiter = limits.Limiter()
        rules = {"test": (("learner", 3, 60), ("ip", 5, 60))}
        patcher = mock.patch.dict(limits.RULES, rules)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_allows_up_to_the_limit_then_says_how_long_to_wait(self):
        hits = [self.limiter.hit("test", 1, "1.1.1.1", now=100 + i) for i in range(4)]
        self.assertEqual(hits, [0, 0, 0, 57])  # the first of the 3 frees up at 160
        self.assertEqual(self.limiter.hit("test", 1, "1.1.1.1", now=159), 1)
        self.assertEqual(self.limiter.hit("test", 1, "1.1.1.1", now=160), 0)  # a sliding window

    def test_blocked_requests_are_not_counted(self):
        for i in range(3):
            self.limiter.hit("test", 1, "1.1.1.1", now=100)
        for i in range(20):  # hammering while blocked doesn't make the wait longer
            self.limiter.hit("test", 1, "1.1.1.1", now=110)
        self.assertEqual(self.limiter.hit("test", 1, "1.1.1.1", now=161), 0)

    def test_learners_and_addresses_are_counted_separately(self):
        for user in (1, 2, 3, 4, 5):  # five learners on one network: the address limit is 5
            self.assertEqual(self.limiter.hit("test", user, "1.1.1.1", now=100), 0)
        self.assertGreater(self.limiter.hit("test", 6, "1.1.1.1", now=100), 0)
        self.assertEqual(self.limiter.hit("test", 6, "2.2.2.2", now=100), 0)  # another network

    def test_old_counts_are_forgotten(self):
        self.limiter.hit("test", 1, "1.1.1.1", now=100)
        self.limiter._forget_old(now=1000)
        self.assertEqual(self.limiter._hits, {})


class Website(unittest.TestCase):
    def setUp(self):
        limits.LIMITER.reset()
        for patcher in (mock.patch.object(config, "CLOUD", True), mock.patch.object(llm, "server_choice", fake_model),
                        mock.patch.object(llm, "stream_chat", fake_stream)):
            patcher.start()
            self.addCleanup(patcher.stop)

    def learner(self) -> tuple[TestClient, int]:
        user = accounts.find_or_create_user(f"learner-{time.time_ns()}@example.com")
        client = TestClient(app, base_url=SITE)
        client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(user))
        return client, user

    def test_sensei_messages_are_limited_per_learner(self):
        client, _ = self.learner()
        chat = client.post("/api/chats").json()["id"]
        send = lambda: client.post(f"/api/chats/{chat}/messages", json={"content": "こんにちは"})  # noqa: E731
        self.assertEqual([send().status_code for _ in range(8)], [200] * 8)
        refused = send()
        self.assertEqual(refused.status_code, 429)
        self.assertTrue(0 < int(refused.headers["retry-after"]) <= 60)
        self.assertRegex(refused.json()["detail"], r"^You're going a little fast\. Try again in (\d+ seconds?|1 minute)\.$")
        messages = client.get(f"/api/chats/{chat}").json()["messages"]
        self.assertEqual(sum(m["role"] == "user" for m in messages), 8)  # the refused one wasn't saved

        other, _ = self.learner()  # another learner isn't affected
        other_chat = other.post("/api/chats").json()["id"]
        self.assertEqual(other.post(f"/api/chats/{other_chat}/messages", json={"content": "はい"}).status_code, 200)

    def test_sign_in_requests_are_limited_per_address(self):
        client = TestClient(app, base_url=SITE)
        with mock.patch("app.mailer.send_sign_in_link"):
            codes = [client.post("/api/auth/request", json={"email": f"a{i}@example.com"}).status_code for i in range(11)]
        self.assertEqual(codes, [200] * 10 + [429])

    def test_only_new_voice_audio_counts(self):
        client, _ = self.learner()

        async def fake_synthesize(text, speaker, speed=1.0):
            return b"RIFF"

        with mock.patch.object(tts, "synthesize", fake_synthesize), mock.patch.object(tts, "is_cached", lambda *a: True):
            self.assertEqual({client.get("/api/tts", params={"text": "はい", "speaker": 1}).status_code
                              for _ in range(60)}, {200})  # cached: as often as you like
        with mock.patch.object(tts, "synthesize", fake_synthesize), mock.patch.object(tts, "is_cached", lambda *a: False):
            codes = [client.get("/api/tts", params={"text": f"文{i}", "speaker": 1}).status_code for i in range(41)]
        self.assertEqual(codes, [200] * 40 + [429])

    def test_local_app_has_no_limits(self):
        with mock.patch.object(config, "CLOUD", False):
            local = TestClient(app, base_url="http://127.0.0.1:8000")
            chat = local.post("/api/chats").json()["id"]
            codes = {local.post(f"/api/chats/{chat}/messages", json={"content": "はい"}).status_code for _ in range(12)}
        self.assertEqual(codes, {200})


if __name__ == "__main__":
    unittest.main()
