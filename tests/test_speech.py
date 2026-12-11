"""Speech recognition per edition (app/speech_api.py, llm.transcribe): the local app keeps Whisper;
on the website the 🎤 buttons use the browser's recognition and Talk sends its recordings to Gemini.

A fake Gemini answers over httpx's MockTransport: nothing leaves the computer.

    python -m unittest
"""

import base64
import io
import json
import os
import time
import unittest
import wave
from unittest import mock

import httpx
import numpy as np

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("speech")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, limits, llm, membership, usage  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"
_RealClient = httpx.AsyncClient


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


def recording(seconds: float = 1.0, rate: int = 48000) -> bytes:
    """A WAV like a browser's microphone: 48 kHz, which the server turns into 16 kHz."""
    t = np.arange(int(seconds * rate)) / rate
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes((np.sin(2 * np.pi * 200 * t) * 8000).astype("<i2").tobytes())
    return out.getvalue()


class FakeGemini:
    def __init__(self, reply="田中 さん です か ?", status=200):
        self.reply, self.status, self.payloads = reply, status, []

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.payloads.append(json.loads(request.content))
        if request.url.path.endswith("/models"):
            return httpx.Response(200, json={"data": [{"id": "models/gemini-flash-latest"}]})
        if self.status != 200:
            return httpx.Response(self.status, json={"error": {"message": "overloaded"}})
        return httpx.Response(200, json={"choices": [{"message": {"content": self.reply}}],
                                         "usage": {"prompt_tokens": 150, "completion_tokens": 6}})

    def client(self, **kwargs):
        return _RealClient(transport=httpx.MockTransport(self.handler), **kwargs)


class Base(unittest.TestCase):
    cloud = True
    reply = "田中 さん です か ?"
    status = 200

    def setUp(self):
        limits.LIMITER.reset()
        with accounts.connect() as conn:
            conn.execute("DELETE FROM ai_usage")
        self.gemini = FakeGemini(self.reply, self.status)
        for patcher in (mock.patch.object(config, "CLOUD", self.cloud),
                        mock.patch.object(llm, "_server_model", "gemini-flash-latest"),
                        mock.patch.object(llm.httpx, "AsyncClient", self.gemini.client),
                        mock.patch.dict(os.environ, {"GEMINI_API_KEY": "test-key", llm.HEAR_MODEL_ENV: ""})):
            patcher.start()
            self.addCleanup(patcher.stop)

    def learner(self, email: str | None = None) -> tuple[TestClient, str]:
        email = email or f"learner-{time.time_ns()}@example.com"
        client = TestClient(app, base_url=SITE)
        client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(accounts.find_or_create_user(email)))
        return client, email

    def hear(self, client: TestClient, audio: bytes | None = None):
        return client.post("/api/speech/hear", files={"audio": ("speech.webm", audio or recording(), "audio/webm")})


class Website(Base):
    def test_the_page_is_told_who_listens(self):
        client, _ = self.learner()
        status = client.get("/api/speech/status").json()
        self.assertEqual((status["mic"], status["talk"]), ("browser", "gemini"))

    def test_talk_turns_are_written_down_by_gemini(self):
        client, email = self.learner()
        r = self.hear(client, recording(2.0))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["text"], "田中さんですか？")  # spaced-out words joined up again
        self.assertTrue(r.json()["segments"])
        payload = self.gemini.payloads[-1]
        self.assertEqual(payload["model"], "gemini-flash-lite-latest")  # quick: no thinking first
        part = payload["messages"][1]["content"][0]
        self.assertEqual(part["input_audio"]["format"], "wav")
        with wave.open(io.BytesIO(base64.b64decode(part["input_audio"]["data"]))) as w:
            self.assertEqual((w.getframerate(), w.getnchannels()), (16000, 1))
            self.assertAlmostEqual(w.getnframes() / 16000, 2.0, delta=0.05)
        self.assertIn("Never correct", payload["messages"][0]["content"])  # the learner's mistakes stay

        with accounts.connect() as conn:
            [row] = [dict(x) for x in conn.execute("SELECT * FROM ai_usage")]
        self.assertEqual((row["feature"], row["prompt_tokens"], row["who"]), ("hear", 150, accounts.usage_key(email)))
        user = accounts.find_or_create_user(email)
        self.assertEqual(usage.allowance(user)["sensei"]["used"], 0)  # writing down isn't a reply
        self.assertEqual(usage.allowance(user)["tokens"]["used"], 156)

    def test_silence_costs_nothing(self):
        client, _ = self.learner()
        self.assertEqual(self.hear(client, recording(0.05)).json()["text"], "")
        self.assertEqual(self.gemini.payloads, [])

    def test_long_recordings_are_cut(self):
        client, _ = self.learner()
        self.hear(client, recording(40))
        data = self.gemini.payloads[-1]["messages"][1]["content"][0]["input_audio"]["data"]
        with wave.open(io.BytesIO(base64.b64decode(data))) as w:
            self.assertEqual(w.getnframes(), 30 * 16000)

    def test_bad_audio_and_signed_out_visitors(self):
        client, _ = self.learner()
        self.assertEqual(self.hear(client, b"not audio at all").status_code, 400)
        self.assertEqual(self.hear(TestClient(app, base_url=SITE)).status_code, 401)
        self.assertEqual(self.gemini.payloads, [])

    def test_free_learners_out_of_replies_get_the_upgrade_card(self):
        client, email = self.learner()
        for _ in range(membership.PLANS["free"]["sensei"]):
            usage.record("talk", "gemini", "m", 10, 10, estimated=False, ms=1, ok=True, who=accounts.usage_key(email))
        r = self.hear(client)
        self.assertEqual(r.status_code, 429)
        self.assertEqual(r.headers[usage.UPGRADE_HEADER], "plus")
        self.assertEqual(self.gemini.payloads, [])


class Overloaded(Base):
    status = 503

    def test_plain_words_when_gemini_is_overloaded(self):
        client, _ = self.learner()
        r = self.hear(client)
        self.assertEqual(r.status_code, 503)
        self.assertNotIn("overloaded", r.json()["detail"])  # Google's words stay in the server's log
        models = [p["model"] for p in self.gemini.payloads if "model" in p]
        self.assertEqual(models, ["gemini-flash-lite-latest", "gemini-flash-latest"])  # tried once more


class LocalApp(Base):
    cloud = False

    def test_local_app_keeps_whisper(self):
        local = TestClient(app, base_url="http://127.0.0.1:8000")
        status = local.get("/api/speech/status").json()
        self.assertEqual((status["mic"], status["talk"]), ("server", "whisper"))
        self.assertEqual(self.hear(local).status_code, 404)
        self.assertEqual(self.gemini.payloads, [])


class Tidy(unittest.TestCase):
    def test_spacing(self):
        self.assertEqual(llm._tidy('"えーと、 私は 学生 です 。"'), "えーと、私は学生です。")
        self.assertEqual(llm._tidy("I like 寿司 です !"), "I like 寿司です！")
        self.assertEqual(llm._tidy("hello world?"), "hello world?")


if __name__ == "__main__":
    unittest.main()
