"""Pre-rendered audio (app/audio.py): fixed content plays without the VOICEVOX engine.

No engine is needed: the tests record a made-up sound as "pre-rendered" and point the engine's
address at a port where nothing listens.

    python -m unittest
"""

import io
import json
import unittest
import wave
from unittest import mock

import numpy as np

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("audio")

from fastapi.testclient import TestClient  # noqa: E402

from app import audio, config, lessons, listening, listening_api, pitch, reading, story_api, tts  # noqa: E402
from app.main import app  # noqa: E402
from app.speech import _decode  # noqa: E402

SPEAKERS = [{"id": 2, "name": "四国めたん", "style": "ノーマル"}, {"id": 8, "name": "春日部つむぎ", "style": "ノーマル"},
            {"id": 11, "name": "玄野武宏", "style": "ノーマル"}, {"id": 16, "name": "九州そら", "style": "ノーマル"}]
_patches = [mock.patch.object(config, "DATA_DIR", _TMP), mock.patch.object(tts, "ENGINE_URL", "http://127.0.0.1:9"),
            mock.patch.object(tts, "CACHE_DIR", _TMP / "tts_cache")]


def setUpModule():
    _paths_on()
    for p in _patches:
        p.start()


def tearDownModule():
    for p in _patches:
        p.stop()
    _paths_off()


def tone(seconds: float = 0.5, rate: int = 24000) -> bytes:
    """A WAV like the engine's: mono, 16-bit, 24 kHz."""
    t = np.arange(int(seconds * rate)) / rate
    samples = (np.sin(2 * np.pi * 220 * t) * 12000).astype("<i2")
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(samples.tobytes())
    return out.getvalue()


def record(text: str, speaker: int = 2) -> None:
    file = audio.path(text, speaker)
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(audio.to_mp3(tone()))


def write_manifest() -> None:
    audio.folder().mkdir(parents=True, exist_ok=True)
    (audio.folder() / "manifest.json").write_text(json.dumps(
        {"engine": "0.26.2", "default_speaker": 2, "recordings": 1, "speakers": SPEAKERS}), encoding="utf-8")


def local() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


class WhatIsRecorded(unittest.TestCase):
    def test_fixed_texts_are_what_the_pages_send(self):
        texts = audio.fixed_texts()
        self.assertIn(("あ", ""), texts["kana"])
        self.assertIn((lessons.LESSONS[0]["examples"][0]["jp"], ""), texts["lessons"])
        line = listening.script(listening.ITEMS[0])[0]
        self.assertIn((line["text"], line["who"]), texts["listening"])  # each role in its own voice
        multi = next(t for p in reading.PASSAGES for t in p["text"] if "\n" in t)
        self.assertIn((multi.replace("\n", "。"), ""), texts["reading"])  # as the 🔊 button sends it
        self.assertTrue(all(0 < len(t) <= audio.MAX_TEXT for items in texts.values() for t, _ in items))

    def test_roles_get_their_voices(self):
        todo, pitch_lines = audio.plan(SPEAKERS, {"listening", "pitch"})
        line = listening.script(listening.ITEMS[0])[0]
        voice = dict(zip(("九州そら", "春日部つむぎ", "玄野武宏"), (16, 8, 11)))[listening.VOICES[line["who"]][0]]
        self.assertIn((line["text"], voice), todo)
        self.assertIn(lessons.LESSONS[0]["examples"][0]["jp"], pitch_lines)

    def test_mp3_keeps_every_sample_in_place(self):
        wav = tone(0.73)
        mp3 = audio.to_mp3(wav)
        self.assertLess(len(mp3), len(wav) / 4)
        a, b = _decode(io.BytesIO(wav)), _decode(io.BytesIO(mp3))
        self.assertEqual(len(a), len(b))  # the pitch check times its moras on this audio
        corr = np.correlate(b.astype(float), a.astype(float), "full")
        self.assertEqual(int(corr.argmax()) - (len(a) - 1), 0)


class WithoutTheEngine(unittest.TestCase):
    def setUp(self):
        write_manifest()

    def tearDown(self):
        (audio.folder() / "manifest.json").unlink(missing_ok=True)

    def test_recorded_text_plays_without_the_engine(self):
        record("こんにちは")
        client = local()
        self.assertTrue(client.get("/api/tts/status").json()["prerendered"])
        r = client.get("/api/tts", params={"text": "こんにちは"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers["content-type"], "audio/mpeg")
        self.assertTrue(tts.is_cached("こんにちは", 2))  # so it doesn't count against the voice limit

    def test_new_text_still_needs_the_engine(self):
        self.assertEqual(local().get("/api/tts", params={"text": "まだ録音していない文です"}).status_code, 503)

    def test_listening_has_voices_but_stories_dont(self):
        async def check():
            roles = await listening_api.voices()
            self.assertEqual(roles["F"], 8)
            self.assertIsNone(await story_api.voices(fixed=False))  # stories are new text every time
        import asyncio
        asyncio.run(check())

    def test_pitch_lines_use_the_recorded_analysis(self):
        text = lessons.LESSONS[0]["examples"][0]["jp"]
        query = {"accent_phrases": [], "postPhonemeLength": 0.1}
        file = audio.query_path(text, 2)
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps(query), encoding="utf-8")
        import asyncio
        self.assertEqual(asyncio.run(pitch._query(text, 2)), query)  # no engine was asked


class NothingRecorded(unittest.TestCase):
    def test_the_local_app_is_unchanged_without_recordings(self):
        status = local().get("/api/tts/status").json()
        self.assertFalse(status["prerendered"])
        self.assertFalse(status["running"])
        import asyncio
        self.assertIsNone(asyncio.run(listening_api.voices()))


if __name__ == "__main__":
    unittest.main()
