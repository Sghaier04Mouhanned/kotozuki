"""The Practice page: what is due in each part, the week ahead, this week's misses, the grade
buttons' waits, and what a quiz was on.

    python -m unittest
"""

import time
import unittest

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("practice")

from fastapi.testclient import TestClient  # noqa: E402

from app import db, srs  # noqa: E402
from app.main import app  # noqa: E402

DAY = 86400


def client() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


def clear(conn):
    for table in ("deck_reviews", "deck_cards", "vocab", "mistakes", "kana_reviews", "kana_cards",
                  "kanji_reviews", "kanji_cards", "quiz_sessions", "mock_tests"):
        conn.execute(f"DELETE FROM {table}")


def add_kana(conn, kana: str, due: float) -> int:
    return conn.execute("""INSERT INTO kana_cards (script, kana, group_id, state, stability, due_ts, fsrs, created_at)
                           VALUES ('hiragana', ?, 'a', 1, NULL, ?, ?, ?)""",
                        (kana, due, srs.new_card().to_json(), time.time())).lastrowid


def add_word(conn, word: str, reading: str, due: float) -> int:
    vocab_id = conn.execute("INSERT INTO vocab (word, reading, meaning, source, created_at) VALUES (?, ?, 'umbrella', 'jlpt', ?)",
                            (word, reading, time.time())).lastrowid
    return conn.execute("""INSERT INTO deck_cards (kind, ref_id, state, stability, due_ts, fsrs, created_at)
                           VALUES ('vocab', ?, 1, NULL, ?, ?, ?)""",
                        (vocab_id, due, srs.new_card().to_json(), time.time())).lastrowid


class Overview(unittest.TestCase):
    def test_nothing_yet(self):
        with db.connect() as conn:
            clear(conn)
        ov = client().get("/api/practice").json()
        self.assertEqual(ov["due_count"], 0)
        self.assertEqual(ov["week"], [0] * 7)
        self.assertEqual((ov["missed"], ov["missed_count"], ov["mock"]), ([], 0, None))

    def test_due_by_part_and_the_week_ahead(self):
        now = time.time()
        with db.connect() as conn:
            clear(conn)
            add_kana(conn, "あ", now - 60)
            add_kana(conn, "い", now - 3600)
            add_word(conn, "傘", "かさ", now - 60)
            add_word(conn, "雨", "あめ", now + 3 * DAY)
        ov = client().get("/api/practice?tz=0").json()
        self.assertEqual(ov["due"], {"kana": 2, "words": 1, "sentences": 0, "corrections": 0, "kanji": 0})
        self.assertEqual(ov["due_count"], 3)
        self.assertEqual(sum(ov["week"]), 4)        # what's waiting, and the word due in three days
        self.assertEqual(ov["week"][0], 3)          # today's bar holds what's already waiting
        self.assertEqual(ov["next_day"], 0)
        self.assertEqual(ov["face"], "傘")          # a word on top of the pile
        self.assertEqual(client().get("/api/practice?tz=9999").status_code, 422)

    def test_misses_of_this_week_each_once(self):
        now = time.time()
        with db.connect() as conn:
            clear(conn)
            kana_id = add_kana(conn, "ぬ", now + DAY)
            word_id = add_word(conn, "駅", "えき", now + DAY)
            old_id = add_word(conn, "猫", "ねこ", now + DAY)
            for when in (now - 600, now - 300):  # missed twice: shown once
                conn.execute("INSERT INTO kana_reviews (card_id, answer, correct, rating, reviewed_at) VALUES (?, 'mu', 0, 1, ?)",
                             (kana_id, when))
            conn.execute("INSERT INTO deck_reviews (card_id, rating, reviewed_at) VALUES (?, 1, ?)", (word_id, now - 60))
            conn.execute("INSERT INTO deck_reviews (card_id, rating, reviewed_at) VALUES (?, 1, ?)", (old_id, now - 9 * DAY))
            conn.execute("INSERT INTO deck_reviews (card_id, rating, reviewed_at) VALUES (?, 3, ?)", (old_id, now - 60))
        ov = client().get("/api/practice").json()
        self.assertEqual(ov["missed_count"], 2)
        self.assertEqual(ov["missed"][0], {"part": "word", "ask": "駅", "reading": "えき", "answer": "umbrella", "say": "えき"})  # latest first
        self.assertEqual(ov["missed"][1], {"part": "kana", "ask": "ぬ", "answer": "nu", "say": "ぬ"})


class Waits(unittest.TestCase):
    def test_each_grade_button_says_when_the_card_comes_back(self):
        with db.connect() as conn:
            clear(conn)
            add_word(conn, "傘", "かさ", time.time() - 60)
        after = client().get("/api/deck/review").json()["cards"][0]["after"]
        self.assertEqual(set(after), {"again", "hard", "good", "easy"})
        self.assertLessEqual(after["again"], after["hard"])
        self.assertLessEqual(after["hard"], after["good"])
        self.assertLess(after["good"], after["easy"])
        self.assertEqual(after["again"], 60)  # a new card's "Again": a minute

    def test_the_preview_leaves_the_card_as_it_was(self):
        card = srs.new_card().to_json()
        srs.intervals(card)
        self.assertEqual(srs.intervals(card), srs.intervals(card))


class Pages(unittest.TestCase):
    def test_the_longest_streak_beside_this_one(self):
        from app.kana_api import _best_streak
        self.assertEqual(_best_streak([]), 0)
        self.assertEqual(_best_streak(["2026-12-24", "2026-12-23", "2026-12-10", "2026-12-09", "2026-12-08"]), 3)
        self.assertIn("streak_best", client().get("/api/kana/stats").json())

    def test_a_saved_word_opened_in_the_notebook(self):
        now = time.time()
        with db.connect() as conn:
            clear(conn)
            card = add_word(conn, "傘", "かさ", now + DAY)
            vocab_id = conn.execute("SELECT ref_id FROM deck_cards WHERE id = ?", (card,)).fetchone()[0]
            for rating in (3, 1):
                conn.execute("INSERT INTO deck_reviews (card_id, rating, reviewed_at) VALUES (?, ?, ?)", (card, rating, now))
        word = client().get(f"/api/vocab/{vocab_id}").json()
        self.assertEqual((word["word"], word["kanji"], word["reviews"], word["right"]), ("傘", ["傘"], 2, 1))
        self.assertIn("example", word)
        self.assertEqual(client().get("/api/vocab/999999").status_code, 404)

    def test_the_kana_missed_this_week(self):
        now = time.time()
        with db.connect() as conn:
            clear(conn)
            card = add_kana(conn, "あ", now + DAY)
            for correct, when in ((0, now), (0, now - 10 * DAY), (1, now)):
                conn.execute("""INSERT INTO kana_reviews (card_id, answer, correct, rating, reviewed_at)
                                VALUES (?, 'a', ?, 3, ?)""", (card, correct, when))
        groups = client().get("/api/kana/groups?script=hiragana").json()["groups"]
        a = next(i for g in groups for i in g["items"] if i["kana"] == "あ")
        self.assertEqual((a["reviews"], a["missed_week"]), (3, 1))  # the miss ten days ago is not this week's

    def test_a_studied_word_says_when_it_is_due(self):
        now = time.time()
        with db.connect() as conn:
            clear(conn)
            add_word(conn, "傘", "かさ", now + DAY)
        words = client().get("/api/words?level=N5").json()["words"]
        umbrella = next(w for w in words if w["word"] == "傘")
        self.assertAlmostEqual(umbrella["due"], now + DAY, delta=5)
        self.assertTrue(all(w["due"] is None for w in words if w["status"] == "locked"))

    def test_the_pace_of_the_last_four_weeks(self):
        with db.connect() as conn:
            clear(conn)
            add_word(conn, "傘", "かさ", time.time())
        data = client().get("/api/progress").json()
        self.assertEqual((data["pace"]["days"], data["pace"]["words"]), (28, 1))
        self.assertEqual(data["totals"]["mock_tests"], 0)

    def test_a_lesson_knows_its_neighbours_and_its_level(self):
        from app import lessons
        first, second = lessons.LESSONS[0], lessons.LESSONS[1]
        one = client().get(f"/api/lessons/{first['id']}").json()
        two = client().get(f"/api/lessons/{second['id']}").json()
        self.assertEqual((one["prev_id"], one["next_id"], one["next_title"]), (None, second["id"], second["title"]))
        self.assertEqual((two["prev_id"], two["prev_title"]), (first["id"], first["title"]))
        self.assertEqual(one["level_size"], sum(1 for les in lessons.LESSONS if lessons.level(les) == one["level"]))

    def test_a_lessons_words_without_finishing_it(self):
        from app import lessons
        lesson = lessons.LESSONS[2]
        with db.connect() as conn:
            clear(conn)
        c = client()
        added = c.post(f"/api/lessons/{lesson['id']}/words").json()["words_added"]
        self.assertEqual(added, len(lesson["vocab"]))
        after = c.get(f"/api/lessons/{lesson['id']}").json()
        self.assertTrue(all(v["saved"] for v in after["vocab"]))
        self.assertNotEqual(after["status"], "done")
        self.assertEqual(c.post(f"/api/lessons/{lesson['id']}/words").json()["words_added"], 0)

    def test_the_last_mock_test_with_its_sections(self):
        from unittest.mock import AsyncMock, patch
        with db.connect() as conn:
            clear(conn)
        c = client()
        self.assertIsNone(c.get("/api/mock").json()["latest"])
        with patch("app.mock_api.voices", AsyncMock(return_value=None)):
            test = c.post("/api/mock/N5/start").json()
        c.post(f"/api/mock/{test['id']}/submit", json={"answers": {}})
        latest = c.get("/api/mock").json()["latest"]
        self.assertEqual((latest["id"], latest["level"], latest["score"], latest["passed"]), (test["id"], "N5", 0, False))
        self.assertEqual([s["minimum"] for s in latest["sections"]], [38, 19])
        self.assertTrue(latest["groups"] and all(g["correct"] == 0 for g in latest["groups"].values()))

    def test_every_scene_has_its_goal_as_steps_and_phrases(self):
        for scene in client().get("/api/talk/scenarios").json()["scenarios"]:
            self.assertTrue(scene["role"].startswith("Sensei"), scene["id"])
            self.assertTrue(scene["steps"] and all(s["label"] and s["words"] for s in scene["steps"]), scene["id"])
            self.assertTrue(all(len(p) == 2 for p in scene["phrases"]), scene["id"])

    def test_a_mistake_answered_right_shows_under_cleared_lately(self):
        from app import reading
        passage = reading.PASSAGES[0]
        with db.connect() as conn:
            conn.execute("DELETE FROM question_attempts")
            db.record_attempts(conn, "reading", "practice", [(passage["id"], 0, False)])
        c = client()
        before = c.get("/api/missed").json()
        self.assertEqual((len(before["questions"]), before["cleared"], before["cleared_recent"]), (1, 0, []))
        right = passage["questions"][0]["answer"]
        self.assertTrue(c.post(f"/api/missed/reading/{passage['id']}/0", json={"answer": right}).json()["results"][0]["correct"])
        after = c.get("/api/missed").json()
        self.assertEqual((after["questions"], after["cleared"]), ([], 1))
        lately = after["cleared_recent"][0]
        self.assertEqual((lately["ref"], lately["question"], lately["prompt"]), (passage["id"], 0, passage["questions"][0]["q"]))

    def test_a_word_with_its_kanji_and_when_it_comes_back(self):
        from app import kanji, words
        with db.connect() as conn:
            clear(conn)
        w = next(x for x in words.by_level("N5") if x["word"] == "雨")
        c = client()
        detail = c.get(f"/api/words/{w['id']}").json()
        self.assertEqual((detail["status"], detail["due"]), ("locked", None))
        self.assertEqual([k["kanji"] for k in detail["kanji"]], ["雨"] if kanji.available() else [])
        c.post(f"/api/words/{w['id']}/learn")
        self.assertIsNotNone(c.get(f"/api/words/{w['id']}").json()["due"])

    def test_a_words_pitch_comes_from_the_voice_engine(self):
        from unittest.mock import AsyncMock, patch
        from app import words
        w = next(x for x in words.by_level("N5") if x["word"] == "雨")
        phrases = [{"accent": 1, "flat": False, "moras": [{"kana": "ア", "high": True, "st": 2.0}, {"kana": "メ", "high": False, "st": -1.0}]}]
        with patch("app.board._pitch", AsyncMock(return_value=None)):
            self.assertIsNone(client().get(f"/api/words/{w['id']}/pitch").json()["phrases"])
        with patch("app.board._pitch", AsyncMock(return_value=phrases)) as engine:
            self.assertEqual(client().get(f"/api/words/{w['id']}/pitch").json()["phrases"], phrases)
        engine.assert_awaited_once_with("雨")
        self.assertEqual(client().get("/api/words/nope/pitch").status_code, 404)


class QuizAbout(unittest.TestCase):
    def test_what_a_quiz_was_on_comes_back_with_its_result(self):
        with db.connect() as conn:
            clear(conn)
        c = client()
        c.post("/api/quiz/results", json={"results": [{"type": "reading", "correct": True}], "about": "N5 lessons 4 to 6"})
        self.assertEqual(c.get("/api/quiz/options").json()["recent"][0]["about"], "N5 lessons 4 to 6")
        c.post("/api/quiz/results", json={"results": [{"type": "reading", "correct": False}]})  # an older page: no label
        self.assertIsNone(c.get("/api/quiz/options").json()["recent"][0]["about"])
        self.assertEqual(c.post("/api/quiz/results", json={"results": [], "about": "x" * 81}).status_code, 422)


if __name__ == "__main__":
    unittest.main()
