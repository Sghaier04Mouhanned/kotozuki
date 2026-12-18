"""The kana chart: any set can be learned at any time, each kana shows how it's going, and a few words with it.

    python -m unittest
"""

import unittest

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("kana_chart")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


def client() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


def item(groups: dict, kana: str) -> dict:
    return next(i for g in groups["groups"] for i in g["items"] if i["kana"] == kana)


class KanaChart(unittest.TestCase):
    def test_any_set_can_be_learned_in_any_order(self):
        c = client()
        r = c.post("/api/kana/unlock", json={"script": "katakana", "group": "y2"})  # the combos, first
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["added"], 12)
        groups = c.get("/api/kana/groups", params={"script": "katakana"}).json()
        self.assertEqual(item(groups, "ニャ")["status"], "learning")
        self.assertEqual(groups["next_group"], "a")  # the suggestion stays the first set not learned
        self.assertEqual(c.post("/api/kana/unlock", json={"script": "katakana", "group": "y2"}).json()["added"], 0)
        self.assertEqual(c.post("/api/kana/unlock", json={"script": "katakana", "group": "zz"}).status_code, 404)

    def test_each_kana_shows_its_record(self):
        c = client()
        c.post("/api/kana/unlock", json={"script": "hiragana", "group": "ka"})
        cards = {card["kana"]: card["id"] for card in c.get("/api/kana/review").json()["cards"]
                 if card["script"] == "hiragana"}
        c.post("/api/kana/review", json={"card_id": cards["か"], "answer": "ka"})
        c.post("/api/kana/review", json={"card_id": cards["か"], "answer": "ga"})
        groups = c.get("/api/kana/groups", params={"script": "hiragana"}).json()
        ka = item(groups, "か")
        self.assertEqual((ka["reviews"], ka["right"]), (2, 1))
        self.assertIsInstance(ka["due"], float)
        self.assertEqual((item(groups, "き")["reviews"], item(groups, "き")["right"]), (0, 0))
        self.assertNotIn("reviews", item(groups, "さ"))  # not learned: no record yet

    def test_words_with_the_kana(self):
        c = client()
        found = c.get("/api/kana/examples", params={"script": "hiragana", "kana": "か"}).json()["words"]
        self.assertTrue(found)
        self.assertTrue(all(w["reading"].startswith("か") for w in found))
        self.assertLessEqual(len(found), 3)
        ki = c.get("/api/kana/examples", params={"script": "hiragana", "kana": "き"}).json()["words"]
        self.assertTrue(ki and not any(w["reading"][1] in "ゃゅょ" for w in ki))  # きょう is きょ, not き
        loans = c.get("/api/kana/examples", params={"script": "katakana", "kana": "カ"}).json()["words"]
        self.assertTrue(loans and all("カ" in w["word"] for w in loans))
        wo = c.get("/api/kana/examples", params={"script": "hiragana", "kana": "ん"}).json()["words"]
        self.assertTrue(wo and all("ん" in w["reading"] for w in wo))  # nothing starts with ん: words that have it
        self.assertEqual(c.get("/api/kana/examples", params={"script": "hiragana", "kana": "x"}).status_code, 404)
        self.assertEqual(c.get("/api/kana/examples", params={"script": "kanji", "kana": "か"}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
