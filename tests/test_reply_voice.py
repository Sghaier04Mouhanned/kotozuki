"""Sensei's bilingual voice for the chat's Listen button (app/reply_voice.py, /api/tts/reply/...):
the reply in parts, recordings checked and kept, the app's own voices when it can't be used, and
on the website part of Plus.

A fake Gemini answers over httpx's MockTransport: nothing leaves the computer.

    python -m unittest
"""

import base64
import os
import time
import unittest
from unittest import mock

import httpx

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("reply_voice")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, db, membership, reply_voice, tts, usage  # noqa: E402
from app.main import app  # noqa: E402

_RealClient = httpx.AsyncClient
REPLY = ("**Excellent!** That’s perfect. 大丈夫 (daijoubu)!\n\n"
         "Try saying: “モハネドです。よろしくおねがいします。”\n\n"
         "Can you say that out loud for me?\n"
         '<corrections>[{"wrong": "a", "correct": "b"}]</corrections>')


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


class FakeGemini:
    """Answers speech requests with silence `factor` times as long as the text takes to say."""

    def __init__(self, factor: float = 1.0, status: int = 200):
        self.factor, self.status, self.texts = factor, status, []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        import json
        body = json.loads(request.content)
        text = body["contents"][0]["parts"][0]["text"]
        self.texts.append(text)
        assert body["generationConfig"]["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"] == "Charon"
        if self.status != 200:
            return httpx.Response(self.status, json={"error": {"code": self.status}})
        pcm = bytes(int(reply_voice.expected_seconds(text) * self.factor * 24000) * 2)
        return httpx.Response(200, json={
            "candidates": [{"content": {"parts": [{"inlineData": {"mimeType": "audio/L16;codec=pcm;rate=24000",
                                                                  "data": base64.b64encode(pcm).decode()}}]}}],
            "usageMetadata": {"promptTokenCount": 40, "candidatesTokenCount": 500}})


class Case(unittest.TestCase):
    def setUp(self):
        reply_voice._resting_until = 0.0
        self.cache = _TMP / f"cache-{time.time_ns()}"
        for patcher in (mock.patch.object(tts, "CACHE_DIR", self.cache),
                        mock.patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"})):
            patcher.start()
            self.addCleanup(patcher.stop)

    def gemini(self, fake: FakeGemini):
        return mock.patch.object(reply_voice.httpx, "AsyncClient",
                                 lambda **kw: _RealClient(transport=httpx.MockTransport(fake)))

    def reply(self, client: TestClient, content: str = REPLY, user: int | None = None) -> int:
        chat_id = client.post("/api/chats").json()["id"]
        learner = db.learner_database(accounts.database_for(user)) if user else mock.MagicMock()
        with learner, db.connect() as conn:
            return conn.execute("INSERT INTO chat_messages (chat_id, role, content, created_at) VALUES (?, 'assistant', ?, ?)",
                                (chat_id, content, time.time())).lastrowid


class Parts(unittest.TestCase):
    def test_the_reply_is_said_as_the_learner_reads_it_first_paragraph_alone(self):
        parts = reply_voice.parts(REPLY)
        self.assertEqual(parts, ["Excellent! That’s perfect. 大丈夫!",
                                 "Try saying: “モハネドです。よろしくおねがいします。”\n\nCan you say that out loud for me?"])

    def test_a_very_short_first_paragraph_goes_with_the_next_and_long_ones_are_cut_between_sentences(self):
        self.assertEqual(reply_voice.parts("はい!\n\nThat's right.\n\nNext.")[0], "はい!\n\nThat's right.")
        long = "This is one sentence of the reply. " * 40
        parts = reply_voice.parts(long)
        self.assertTrue(all(len(p) <= reply_voice.PART for p in parts))
        self.assertTrue(all(p.endswith(".") for p in parts))
        self.assertEqual(" ".join(parts).split(), long.split())

    def test_a_recording_read_twice_or_cut_is_refused(self):
        text = reply_voice.parts(REPLY)[1]
        expected = reply_voice.expected_seconds(text)
        self.assertTrue(reply_voice.plausible(expected, text))
        self.assertFalse(reply_voice.plausible(expected * 2.6, text))  # read twice (seen with a style note)
        self.assertFalse(reply_voice.plausible(expected * 0.3, text))
        # the samples Gemini made of real replies (44 s, 39 s for the same reply; 30 s for another)
        greetings = "That is absolutely correct! こんばんは is the correct answer." + "\nおはようございます – Good morning" * 7
        self.assertTrue(reply_voice.plausible(39.4, greetings) and reply_voice.plausible(45.5, greetings))


class Local(Case):
    def test_listen_gets_the_reply_recorded_part_by_part_and_kept(self):
        client = TestClient(app, base_url="http://127.0.0.1:8000")
        message = self.reply(client)
        fake = FakeGemini()
        with self.gemini(fake):
            plan = client.get(f"/api/tts/reply/{message}").json()
            self.assertEqual(plan, {"voice": "bilingual", "parts": reply_voice.parts(REPLY)})
            first = client.get(f"/api/tts/reply/{message}/0")
            self.assertEqual((first.status_code, first.headers["content-type"], first.content[:4]), (200, "audio/wav", b"RIFF"))
            self.assertEqual(client.get(f"/api/tts/reply/{message}/0").content, first.content)  # played again: kept
            self.assertEqual(client.get(f"/api/tts/reply/{message}/1").status_code, 200)
            self.assertEqual(client.get(f"/api/tts/reply/{message}/2").status_code, 404)
        self.assertEqual(fake.texts, plan["parts"])  # the text alone: no instruction to be read out
        self.assertEqual(client.get("/api/tts/reply/999999").status_code, 404)

    def test_a_recording_read_twice_is_refused_and_the_app_reads_it(self):
        client = TestClient(app, base_url="http://127.0.0.1:8000")
        message = self.reply(client)
        with self.gemini(FakeGemini(factor=2.6)):
            self.assertEqual(client.get(f"/api/tts/reply/{message}/0").status_code, 503)
        self.assertFalse(any(self.cache.glob("gemini-*")))  # nothing kept

    def test_when_the_service_refuses_it_isnt_asked_again_for_a_while(self):
        client = TestClient(app, base_url="http://127.0.0.1:8000")
        message = self.reply(client)
        fake = FakeGemini(status=429)  # the free allowance used up
        with self.gemini(fake):
            self.assertEqual(client.get(f"/api/tts/reply/{message}/0").status_code, 503)
            self.assertEqual(client.get(f"/api/tts/reply/{message}").json()["voice"], "app")
            self.assertEqual(client.get(f"/api/tts/reply/{message}/1").status_code, 503)
        self.assertEqual(len(fake.texts), 1)

    def test_without_a_key_the_app_reads_it(self):
        client = TestClient(app, base_url="http://127.0.0.1:8000")
        message = self.reply(client)
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            self.assertEqual(client.get(f"/api/tts/reply/{message}").json()["voice"], "app")


class Website(Case):
    def test_sensei_s_voice_is_part_of_plus_and_counted(self):
        email = f"learner-{time.time_ns()}@example.com"
        with mock.patch.object(config, "CLOUD", True):
            client = TestClient(app, base_url="https://kotozuki.test")
            user = accounts.find_or_create_user(email)
            client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(user))
            message = self.reply(client, user=user)
            fake = FakeGemini()
            with self.gemini(fake):
                self.assertEqual(client.get(f"/api/tts/reply/{message}").json()["voice"], "app")  # free: the app's voices
                r = client.get(f"/api/tts/reply/{message}/0")
                self.assertEqual((r.status_code, r.headers.get(usage.UPGRADE_HEADER)), (403, "plus"))
                self.assertEqual(fake.texts, [])

                membership.set_plan(email, "plus")
                self.assertEqual(client.get(f"/api/tts/reply/{message}").json()["voice"], "bilingual")
                self.assertEqual(client.get(f"/api/tts/reply/{message}/0").status_code, 200)
                self.assertEqual(client.get(f"/api/tts/reply/{message}/0").status_code, 200)  # again: not counted
                left = client.get("/api/account/allowance").json()
                self.assertEqual(left["listen"], {"used": 1, "limit": membership.PLANS["plus"]["listen"]})
                self.assertEqual(left["tokens"]["used"], 540)
                self.assertEqual(left["sensei"]["used"], 0)  # not a reply
        self.assertGreater(usage.cost(reply_voice.model(), 0, 1_000_000), 9)  # priced as speech, not as chat


if __name__ == "__main__":
    unittest.main()
