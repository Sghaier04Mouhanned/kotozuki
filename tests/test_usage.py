"""AI usage records, daily fair-use caps and the cost report (app/usage.py, app/llm.py).

A fake Gemini answers over httpx's MockTransport: nothing leaves the computer.

    python -m unittest
"""

import json
import os
import time
import unittest
from unittest import mock

import httpx

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("usage")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, chat_api, config, limits, llm, membership, usage  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"
MODEL = "gemini-flash-test"
_RealClient = httpx.AsyncClient


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


class FakeGemini:
    """Answers chat completions as a stream, optionally with token counts in the last chunk."""

    def __init__(self, with_usage=True):
        self.with_usage = with_usage
        self.cut = False  # close the stream before the end, as Gemini sometimes does
        self.payloads = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.payloads.append(json.loads(request.content))
        chunks = [{"choices": [{"delta": {"content": "こんにちは。"}}]}]
        if self.cut:
            body = "".join(f"data: {json.dumps(c)}\n\n" for c in chunks)
            return httpx.Response(200, text=body, headers={"content-type": "text/event-stream"})
        chunks.append({"choices": [{"delta": {"content": "よろしく。"}, "finish_reason": "stop"}]})
        if self.with_usage:
            chunks.append({"choices": [], "usage": {"prompt_tokens": 1200, "completion_tokens": 40}})
        body = "".join(f"data: {json.dumps(c)}\n\n" for c in chunks) + "data: [DONE]\n\n"
        return httpx.Response(200, text=body, headers={"content-type": "text/event-stream"})

    def client(self, **kwargs):
        return _RealClient(transport=httpx.MockTransport(self.handler), **kwargs)


async def _model():
    return llm.PROVIDERS["gemini"], MODEL


def rows(where: str = "1", args: tuple = ()) -> list:
    with accounts.connect() as conn:
        return [dict(r) for r in conn.execute(f"SELECT * FROM ai_usage WHERE {where} ORDER BY id", args)]


class Base(unittest.TestCase):
    cloud = True
    with_usage = True

    def setUp(self):
        limits.LIMITER.reset()
        with accounts.connect() as conn:
            conn.execute("DELETE FROM ai_usage")
        self.gemini = FakeGemini(self.with_usage)
        for patcher in (mock.patch.object(config, "CLOUD", self.cloud),
                        mock.patch.object(chat_api, "_current_llm", _model),
                        mock.patch.object(llm.httpx, "AsyncClient", self.gemini.client),
                        mock.patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"})):
            patcher.start()
            self.addCleanup(patcher.stop)

    def learner(self, email: str | None = None) -> tuple[TestClient, str]:
        email = email or f"learner-{time.time_ns()}@example.com"
        client = TestClient(app, base_url=SITE)
        client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(accounts.find_or_create_user(email)))
        return client, email

    def ask(self, client: TestClient):
        chat = client.post("/api/chats").json()["id"]
        return client.post(f"/api/chats/{chat}/messages", json={"content": "はじめまして"})


class Records(Base):
    def test_each_call_is_recorded_with_its_tokens(self):
        client, email = self.learner()
        self.assertIn('"type": "done"', self.ask(client).text)
        self.assertEqual(self.gemini.payloads[0]["stream_options"], {"include_usage": True})
        # the reply, then (はじめまして is Japanese and nothing was logged) the corrections asked for again
        row, again = rows()
        self.assertEqual((row["feature"], row["model"], row["prompt_tokens"], row["completion_tokens"],
                          row["estimated"], row["ok"]), ("chat", MODEL, 1200, 40, 0, 1))
        self.assertEqual(again["feature"], "chat-log")  # tokens only, not one of the day's replies
        self.assertEqual(row["who"], accounts.usage_key(email))
        self.assertNotIn("@", row["who"])  # never the address itself

    def test_a_reply_cut_off_is_an_error_and_not_counted(self):
        self.gemini.cut = True
        client, _ = self.learner()
        reply = self.ask(client).text
        self.assertIn("cut off", reply)
        self.assertNotIn('"type": "done"', reply)  # nothing half-finished is saved as Sensei's answer
        self.assertTrue(rows())
        self.assertEqual({r["ok"] for r in rows()}, {0})  # not one of the day's replies

    def test_who_is_forgotten_after_a_week(self):
        usage.record("chat", "gemini", MODEL, 10, 10, estimated=False, ms=1, ok=True, who="old", at=time.time() - 8 * 86400)
        usage.record("chat", "gemini", MODEL, 10, 10, estimated=False, ms=1, ok=True, who="new")
        self.assertEqual([r["who"] for r in rows()], [None, "new"])

    def test_every_form_of_one_inbox_counts_as_one(self):
        same = ["Name@gmail.com", "n.a.m.e+kotozuki@gmail.com", "name@googlemail.com", " NAME@GMAIL.COM "]
        self.assertEqual(len({accounts.usage_key(e) for e in same}), 1)
        self.assertEqual(accounts.normalise_email("first.last+x@example.com"), "first.last@example.com")
        self.assertNotEqual(accounts.usage_key("a@example.com"), accounts.usage_key("b@example.com"))


class Estimated(Base):
    with_usage = False

    def test_counts_are_estimated_when_the_provider_sends_none(self):
        client, _ = self.learner()
        self.ask(client)
        [row] = rows("feature = 'chat'")
        self.assertEqual(row["estimated"], 1)
        self.assertGreater(row["prompt_tokens"], 100)  # Sensei's instructions are long
        self.assertGreater(row["completion_tokens"], 0)


class LocalApp(Base):
    cloud = False

    def test_local_app_records_nothing_and_asks_for_nothing(self):
        local = TestClient(app, base_url="http://127.0.0.1:8000")
        self.ask(local)
        self.assertEqual(rows(), [])
        self.assertNotIn("stream_options", self.gemini.payloads[0])  # the same request as before


PLUS = membership.PLANS["plus"]


class Caps(Base):
    """The Plus allowance; the free one is in test_membership."""

    def learner(self, email: str | None = None) -> tuple[TestClient, str]:
        client, email = super().learner(email)
        membership.set_plan(email, "plus")
        return client, email

    def fill(self, email: str, calls: int = PLUS["sensei"], tokens: int = 10):
        for _ in range(calls):
            usage.record("chat", "gemini", MODEL, tokens, 0, estimated=False, ms=1, ok=True,
                         who=accounts.usage_key(email))

    def test_daily_replies_are_capped(self):
        client, email = self.learner()
        self.fill(email)
        refused = self.ask(client)
        self.assertEqual(refused.status_code, 429)
        self.assertIn("today's fair-use limit for Sensei (100 replies)", refused.json()["detail"])
        self.assertIn("midnight UTC", refused.json()["detail"])
        self.assertTrue(0 < int(refused.headers["retry-after"]) <= 86400)
        self.assertNotIn(usage.UPGRADE_HEADER, refused.headers)  # already on Plus
        self.assertEqual(len(self.gemini.payloads), 0)  # the AI wasn't asked

        other, _ = self.learner()
        self.assertEqual(self.ask(other).status_code, 200)

    def test_daily_tokens_are_capped(self):
        client, email = self.learner()
        self.fill(email, calls=1, tokens=PLUS["tokens"])
        self.assertEqual(self.ask(client).status_code, 429)

    def test_failed_calls_dont_use_up_replies(self):
        client, email = self.learner()
        for _ in range(PLUS["sensei"]):
            usage.record("chat", "gemini", MODEL, 0, 0, estimated=True, ms=1, ok=False, who=accounts.usage_key(email))
        self.assertEqual(self.ask(client).status_code, 200)

    def test_deleting_the_account_does_not_reset_the_allowance(self):
        client, email = self.learner("Mina.Test@gmail.com")
        self.fill(email)
        self.assertEqual(client.post("/api/account/delete", json={"email": email}).status_code, 200)
        again, _ = self.learner("minatest+new@googlemail.com")  # same inbox, written differently
        self.assertEqual(self.ask(again).status_code, 429)


class Report(Base):
    def test_report_adds_up_the_cost(self):
        now = time.time()
        usage.record("chat", "gemini", "gemini-flash-latest", 1_000_000, 0, estimated=False, ms=1, ok=True, who="a", at=now)
        usage.record("story", "gemini", "gemini-flash-lite-latest", 0, 1_000_000, estimated=True, ms=1, ok=True, who="b", at=now)
        text = usage.report(days=7, now=now)
        self.assertIn("Total: 2 calls, $4.0000", text)  # $1.50 input (Flash) + $2.50 output (Flash-Lite)
        self.assertIn("gemini-flash-latest: 1 calls, $1.5000", text)
        self.assertIn("story: 1 calls, $2.5000", text)
        self.assertIn("1 calls had no token counts", text)

    def test_prices_can_be_set(self):
        with mock.patch.dict(os.environ, {"TUTOR_AI_PRICES": '{"flash": [1, 2]}'}):
            self.assertEqual(usage.cost("gemini-flash-latest", 1_000_000, 1_000_000), 3.0)
        with mock.patch.dict(os.environ, {"TUTOR_AI_PRICES": "nonsense"}):
            self.assertEqual(usage.cost("gemini-flash-latest", 1_000_000, 0), 1.5)  # falls back to the defaults

    def test_learners_see_plain_words_when_the_key_is_missing(self):
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            with self.assertRaises(llm.LLMError) as caught:
                llm._headers(llm.PROVIDERS["gemini"])
        self.assertEqual(str(caught.exception), llm.WEBSITE_UNAVAILABLE)


if __name__ == "__main__":
    unittest.main()
