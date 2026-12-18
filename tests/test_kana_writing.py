"""Stroke order for writing kana (GET /api/kana/strokes, from the KanjiVG files).

    python -m unittest
"""

import unittest
from unittest import mock

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("kana_writing")

from fastapi.testclient import TestClient  # noqa: E402

from app import kana, kanji  # noqa: E402
from app.main import app  # noqa: E402

FAKE = {"あ": ["M1,1L2,2", "M3,3L4,4", "M5,5L6,6"], "き": ["M1,1"], "ゃ": ["M2,2"]}


def client() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


class KanaStrokes(unittest.TestCase):
    def test_returns_each_kana_once_and_ignores_the_rest(self):
        asked = []

        def strokes(ch):
            asked.append(ch)
            return FAKE.get(ch, [])

        with mock.patch.object(kanji, "strokes", strokes):
            r = client().get("/api/kana/strokes", params={"text": "ああきゃ漢a<"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["strokes"], {"あ": FAKE["あ"], "き": FAKE["き"], "ゃ": FAKE["ゃ"]})
        self.assertEqual(asked, ["あ", "き", "ゃ"])  # kana only (no kanji, no letters), each once

    def test_kanji_too_for_the_whiteboard(self):
        with mock.patch.object(kanji, "strokes", lambda ch: FAKE.get(ch, ["M1,1"])):
            r = client().get("/api/kana/strokes", params={"text": "漢あa", "kanji": 1})
        self.assertEqual(set(r.json()["strokes"]), {"漢", "あ"})

    def test_empty_without_kanjivg(self):
        with mock.patch.object(kanji, "strokes", lambda ch: []):
            self.assertEqual(client().get("/api/kana/strokes", params={"text": "あ"}).json(), {"strokes": {}})

    def test_long_text_is_refused(self):
        self.assertEqual(client().get("/api/kana/strokes", params={"text": "あ" * 301}).status_code, 422)

    @unittest.skipUnless(kanji.STROKES_DIR.exists(), "KanjiVG isn't installed (data/kanjivg)")
    def test_every_kana_taught_has_stroke_order(self):
        chars = {c for s in kana.SCRIPTS for g in kana.groups(s) for item in g["items"] for c in item["kana"]}
        self.assertEqual([c for c in sorted(chars) if not kanji.strokes(c)], [])


if __name__ == "__main__":
    unittest.main()
