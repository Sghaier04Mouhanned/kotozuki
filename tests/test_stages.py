"""How a kana goes from not learned to learning, known and mastered: each stage in turn, never
stuck because an answer was slow, and back to learning after a miss.

    python -m unittest
"""

import time
import unittest
from datetime import timedelta
from unittest import mock

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("stages")

from fastapi.testclient import TestClient  # noqa: E402
from fsrs import Card  # noqa: E402

from app import db, kanji, srs  # noqa: E402
from app.main import app  # noqa: E402

QUICK, SLOW = 1500, 9000


class Stages(unittest.TestCase):
    def setUp(self):
        self.c = TestClient(app, base_url="http://127.0.0.1:8000")
        with db.connect() as conn:
            conn.execute("DELETE FROM kana_reviews")
            conn.execute("DELETE FROM kana_cards")
        self.assertEqual(self.item()["status"], "locked")
        self.c.post("/api/kana/unlock", json={"script": "hiragana", "group": "a"})

    def item(self, kana: str = "あ") -> dict:
        groups = self.c.get("/api/kana/groups?script=hiragana").json()["groups"]
        return next(i for g in groups for i in g["items"] if i["kana"] == kana)

    def answer(self, text: str = "a", ms: int = QUICK, kana: str = "あ") -> str:
        with db.connect() as conn:
            card_id = conn.execute("SELECT id FROM kana_cards WHERE kana = ?", (kana,)).fetchone()[0]
        res = self.c.post("/api/kana/review", json={"card_id": card_id, "answer": text, "elapsed_ms": ms})
        self.assertEqual(res.status_code, 200)
        return self.item(kana)["status"]

    def wait(self, days: float) -> None:
        """As if the last answers were `days` days ago."""
        with db.connect() as conn:
            for r in conn.execute("SELECT id, fsrs FROM kana_cards").fetchall():
                card = Card.from_json(r["fsrs"])
                card.due -= timedelta(days=days)
                if card.last_review:
                    card.last_review -= timedelta(days=days)
                row = srs.to_row(card)
                conn.execute("UPDATE kana_cards SET due_ts = ?, fsrs = ? WHERE id = ?", (row["due_ts"], row["fsrs"], r["id"]))

    def test_each_stage_in_turn(self):
        self.assertEqual((self.item()["status"], self.item()["to_known"]), ("learning", 2))
        self.assertEqual((self.answer(), self.item()["to_known"]), ("learning", 1))
        self.assertEqual((self.answer(), self.item()["to_known"]), ("known", 0))
        self.wait(2)
        self.assertEqual(self.answer(), "known")  # expected to last eleven days
        self.wait(11)
        self.assertEqual(self.answer(), "mastered")

    def test_a_late_review_doesnt_skip_known(self):
        self.answer()
        self.wait(9)
        self.assertEqual(self.answer(), "known")  # was mastered, after two right answers
        with db.connect() as conn:
            self.assertGreaterEqual(conn.execute("SELECT stability FROM kana_cards WHERE kana = 'あ'").fetchone()[0], srs.MASTERED_DAYS)
        counts = self.c.get("/api/kana/stats").json()["scripts"]["hiragana"]
        self.assertEqual((counts["learning"], counts["known"], counts["mastered"]), (4, 1, 0))
        self.wait(24)
        self.assertEqual(self.answer(), "mastered")

    def test_slow_right_answers_move_it_on_too(self):
        self.assertEqual(self.answer(ms=SLOW), "learning")
        self.assertEqual(self.answer(ms=SLOW), "known")
        self.wait(3)
        self.assertEqual(self.answer("x"), "learning")  # a miss
        self.wait(1)
        self.assertEqual(self.answer(ms=SLOW), "known")  # stayed on learning however often it was right
        # once known, a slow answer is still a hard one: it comes back sooner
        self.assertEqual(srs.rating_for(True, SLOW, int(srs.State.Review)), srs.Rating.Hard)

    def test_after_a_miss_mastered_is_earned_again(self):
        for days in (0, 9, 24):
            self.wait(days)
            self.answer()
        self.assertEqual(self.item()["status"], "mastered")
        self.wait(100)
        self.assertEqual((self.answer("x"), self.item()["to_known"]), ("learning", 1))
        self.assertEqual(self.answer(), "known")

    def test_another_round_without_waiting(self):
        self.answer()
        self.answer("wrong", kana="い")
        with db.connect() as conn:  # nothing else is due
            conn.execute("UPDATE kana_cards SET due_ts = ? WHERE kana NOT IN ('あ', 'い')", (time.time() + 86400,))
        review = self.c.get("/api/kana/review").json()
        self.assertEqual((review["cards"], review["due_count"], review["almost_known"]), ([], 0, 1))
        soon = self.c.get("/api/kana/review?soon=1").json()["cards"]
        self.assertEqual([card["kana"] for card in soon], ["あ"])  # い needs two right answers
        self.assertEqual(self.answer(), "known")
        self.assertEqual(self.c.get("/api/kana/review?soon=1").json()["cards"], [])

    def test_undo_takes_the_stage_back(self):
        for days in (0, 9, 24):
            self.wait(days)
            self.answer()
        with db.connect() as conn:
            last = conn.execute("SELECT MAX(id) FROM kana_reviews").fetchone()[0]
        self.assertEqual(self.c.post("/api/review/undo", json={"kind": "kana", "review_id": last}).status_code, 200)
        self.assertEqual(self.item()["status"], "known")


class KanjiStages(unittest.TestCase):
    """The kanji lists: five learned at a time, each with its record (with a stand-in for the kanji
    data, which isn't in the repository)."""

    def setUp(self):
        data = {ch: {"kanji": ch, "group": "N5", "lesson": None, "grade": 1, "freq": i, "strokes": 4, "meanings": [ch],
                     "on": [], "kun": [], "examples": []} for i, ch in enumerate("日月火水木金土", 1)}
        for name, value in (("available", lambda: True), ("all_kanji", lambda: data), ("get", data.get), ("strokes", lambda ch: ["M10,10 L90,90"])):
            patcher = mock.patch.object(kanji, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        with db.connect() as conn:
            conn.execute("DELETE FROM kanji_reviews")
            conn.execute("DELETE FROM kanji_cards")
        self.c = TestClient(app, base_url="http://127.0.0.1:8000")

    def detail(self, ch: str) -> dict:
        return self.c.get(f"/api/kanji/{ch}").json()

    def test_a_lesson_adds_its_kanji_once(self):
        self.c.post("/api/kanji/火/learn", json={})
        learn = lambda *chars: self.c.post("/api/kanji/learn", json={"kanji": list(chars)})
        self.assertEqual(learn("日", "月", "火", "水", "木").json()["added"], 4)
        self.assertEqual(learn("日", "月").json()["added"], 0)
        self.assertEqual(learn("金", "猫").status_code, 404)  # not one of the lists: nothing is added
        listed = {k["kanji"]: k["status"] for k in self.c.get("/api/kanji").json()["groups"]["N5"]}
        self.assertEqual([ch for ch, status in listed.items() if status == "locked"], ["金", "土"])

    def test_a_kanji_shows_its_record(self):
        self.assertEqual(self.detail("日")["status"], "locked")
        self.assertNotIn("due", self.detail("日"))
        self.c.post("/api/kanji/日/learn", json={})
        now = self.detail("日")
        self.assertEqual((now["status"], now["reviews"], now["to_known"]), ("learning", 0, 2))
        self.c.post("/api/kanji/日/written", json={"mistakes": 0, "hinted": False, "elapsed_ms": 4000})
        now = self.detail("日")
        self.assertEqual((now["status"], now["reviews"], now["right"], now["to_known"]), ("learning", 1, 1, 1))
        self.assertGreater(now["due"], time.time())


if __name__ == "__main__":
    unittest.main()
