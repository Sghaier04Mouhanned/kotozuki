"""Sensei's English voice (Kokoro, app/english_voice.py) through /api/tts/en, with a stand-in for
the model, so the tests run without the 350 MB of voice files.

    python -m unittest
"""

import unittest
from unittest import mock

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("english_voice")

import numpy as np  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import english_voice  # noqa: E402
from app.main import app  # noqa: E402


def client() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


class FakeKokoro:
    def __init__(self):
        self.calls = []

    def create(self, text, voice, speed, lang):
        self.calls.append((text, voice, speed, lang))
        return np.linspace(-1, 1, 2400, dtype=np.float32), 24000


class EnglishVoice(unittest.TestCase):
    def setUp(self):
        self.fake = FakeKokoro()
        patches = [mock.patch.object(english_voice, "installed", lambda: True),
                   mock.patch.object(english_voice, "_load", lambda: self.fake),
                   mock.patch.object(english_voice, "warm_up", lambda: None)]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def test_says_english_once_and_keeps_it(self):
        c = client()
        r = c.get("/api/tts/en", params={"text": "The particle wa marks the topic."})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers["content-type"], "audio/wav")
        self.assertEqual(r.content[:4], b"RIFF")
        again = c.get("/api/tts/en", params={"text": "The particle wa marks the topic."})
        self.assertEqual(again.content, r.content)
        self.assertEqual(len(self.fake.calls), 1)  # the second time came from the cache
        self.assertEqual(self.fake.calls[0][1:], ("af_heart", 1.0, "en-us"))

    def test_the_learners_voice_and_speed(self):
        c = client()
        self.assertEqual(c.put("/api/tts/english", json={"voice": "bm_george"}).status_code, 200)
        self.assertEqual(c.get("/api/tts/status").json()["english"]["voice"], "bm_george")
        c.get("/api/tts/en", params={"text": "Slowly, please.", "speed": 0.75})
        self.assertEqual(self.fake.calls[-1][1:], ("bm_george", 0.75, "en-gb"))
        self.assertEqual(c.put("/api/tts/english", json={"voice": "someone"}).status_code, 400)
        self.assertEqual(c.get("/api/tts/en", params={"text": "x", "speed": 3}).status_code, 422)
        self.assertEqual(c.get("/api/tts/en", params={"text": " "}).status_code, 400)
        self.assertEqual(c.get("/api/tts/en", params={"text": "a" * 301}).status_code, 400)

    def test_japanese_words_in_english_are_said_in_romaji(self):
        say = english_voice.speakable
        self.assertEqual(say("Here, は is the topic marker."), "Here, wa is the topic marker.")
        self.assertEqual(say("食べます is polite; 食べる is plain."), "tabemasu is polite; taberu is plain.")
        self.assertEqual(say("Think of 私は as a headline."), "Think of watashi wa as a headline.")
        self.assertEqual(say("学校で and 読んで differ."), "gakkou de and yonde differ.")
        self.assertEqual(say("先生、こんにちは!"), "sensei, konnichiwa!")
        self.assertEqual(say("No Japanese here."), "No Japanese here.")
        client().get("/api/tts/en", params={"text": "Use 行って here."})
        self.assertEqual(self.fake.calls[-1][0], "Use itte here.")

    def test_without_the_voice_files_the_page_uses_the_browser(self):
        with mock.patch.object(english_voice, "installed", lambda: False):
            c = client()
            self.assertFalse(c.get("/api/tts/status").json()["english"]["available"])
            self.assertEqual(c.get("/api/tts/en", params={"text": "Hello."}).status_code, 503)
        self.assertEqual(self.fake.calls, [])


if __name__ == "__main__":
    unittest.main()
