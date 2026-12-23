"""Sentence cards: the example sentences of finished lessons, heard (listening cards) and with a
particle or verb ending left out (grammar cards), started a few a day, checked, paused and started
again like any card; and a deck made before them upgraded with what it had.

    python -m unittest
"""

import sqlite3
import time
import unittest

from tests.support import _BASE, isolate

_TMP, setUpModule, tearDownModule = isolate("sentence_cards")

from fastapi.testclient import TestClient  # noqa: E402

from app import db, deck_api, furigana, lessons, sentence_cards  # noqa: E402
from app.main import app  # noqa: E402


def client() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


def clear(conn):
    for table in ("deck_reviews", "deck_cards", "sentences", "lesson_progress", "vocab", "mistakes"):
        conn.execute(f"DELETE FROM {table}")


def finish(conn, *lesson_ids):
    for lesson_id in lesson_ids:
        conn.execute("INSERT INTO lesson_progress (lesson_id, status, updated_at) VALUES (?, 'done', ?)",
                     (lesson_id, time.time()))


def gap(jp: str, lesson_id: str | None = None) -> tuple[str, str] | None:
    segments = furigana.annotate(jp)
    b = sentence_cards.blank(segments, sentence_cards.lesson_focus(lessons.get(lesson_id) if lesson_id else None))
    return b and ("".join(s["t"] for s in sentence_cards.blanked(segments, b)), b["answer"])


class Blanks(unittest.TestCase):
    def test_the_part_left_out_is_the_lessons_point_when_the_sentence_has_it(self):
        polite_past = next(les for les in lessons.LESSONS if "ました" in sentence_cards.lesson_focus(les))
        self.assertEqual(gap("先週、京都に行きました。", polite_past["id"]), ("先週、京都に行き（　）。", "ました"))
        # otherwise a particle that carries meaning, before a verb ending, before は or の
        self.assertEqual(gap("先週、京都に行きました。"), ("先週、京都（　）行きました。", "に"))
        self.assertEqual(gap("昨日、勉強しました。"), ("昨日、勉強し（　）。", "ました"))
        self.assertEqual(gap("これは私の本です。"), ("これは私（　）本です。", "の"))
        self.assertIsNone(gap("こんにちは。"))  # nothing to leave out: a listening card only

    def test_only_a_whole_ending_the_sentence_ends_on(self):
        self.assertEqual(gap("食べませんでした。")[1], "ませんでした")
        self.assertNotEqual(gap("行かなければなりません。")[1], "なけれ")
        self.assertEqual(gap("雨が降っています。")[1], "が")  # not the ます of the い of ている

    def test_a_particle_typed_as_said_and_one_that_fits_too(self):
        right = [("は", "wa"), ("は", "は"), ("を", "o"), ("を", "wo"), ("へ", "e"), ("ました", "mashita"), ("ました", "ました")]
        for answer, typed in right:
            self.assertTrue(sentence_cards.check(answer, typed)["correct"], (answer, typed))
        self.assertEqual(sentence_cards.check("が", "wa"), {"correct": False, "fits": True, "answer": "が"})
        self.assertEqual(sentence_cards.check("で", "ni"), {"correct": False, "fits": False, "answer": "で"})


class Cards(unittest.TestCase):
    def test_a_finished_lessons_sentences_come_a_few_a_day_in_order(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
        self.assertEqual(c.get("/api/sentences").json()["sentences"], [])  # no lesson finished: none
        first, second = lessons.LESSONS[2], lessons.LESSONS[3]
        with db.connect() as conn:
            finish(conn, first["id"], second["id"])
        review = c.get("/api/deck/review?only=sentences").json()
        with db.connect() as conn:
            rows = conn.execute("SELECT lesson_id, idx FROM sentences ORDER BY id").fetchall()
            self.assertEqual(deck_api.add_sentence_cards(conn), 0)  # no more today
        examples = [(les["id"], i) for les in (first, second) for i in range(len(les["examples"]))]
        self.assertEqual([tuple(r) for r in rows], examples[:deck_api.SENTENCES_PER_DAY])
        listening = [card for card in review["cards"] if card["kind"] == "listen"]
        self.assertEqual(len(listening), deck_api.SENTENCES_PER_DAY)
        self.assertEqual(listening[0]["jp"], first["examples"][0]["jp"])
        self.assertIn(first["title"], listening[0]["lesson"])
        grammar = [card for card in review["cards"] if card["kind"] == "grammar"]
        self.assertTrue(grammar and all("（　）" in "".join(s["t"] for s in g["blanked"]) for g in grammar))
        # counted on the home page as due, as the Review tab shows them
        self.assertEqual(c.get("/api/kana/stats").json()["due_count"], review["due_count"])

    def test_answers_are_checked_and_a_sentence_is_paused_and_restarted_whole(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            sentence_id = conn.execute("""INSERT INTO sentences (lesson_id, idx, jp, kana, romaji, en, created_at)
                                          VALUES ('n5-08', 0, '昨日、勉強しました。', 'きのう、べんきょうしました',
                                                  'kinou, benkyou shimashita', 'I studied yesterday.', ?)""",
                                       (time.time(),)).lastrowid
            deck_api.add_card(conn, "listen", sentence_id)
            deck_api.add_card(conn, "grammar", sentence_id)
            ids = {r["kind"]: r["id"] for r in conn.execute("SELECT id, kind FROM deck_cards")}
        heard = lambda answer: c.post("/api/deck/check-correction", json={"card_id": ids["listen"], "answer": answer}).json()  # noqa: E731
        self.assertEqual(heard("きのう、べんきょうしました")["verdict"], "same sounds")
        self.assertEqual(heard("kinou benkyou shimashita")["verdict"], "same sounds")
        wrong = heard("きのう、べんきょうします")
        self.assertEqual(wrong["verdict"], "different")
        self.assertIn("missing", [part for part, _ in wrong["diff"]])  # against the kana, as typed
        blank = lambda answer: c.post("/api/deck/check-blank", json={"card_id": ids["grammar"], "answer": answer}).json()  # noqa: E731
        self.assertTrue(blank("mashita")["correct"])
        self.assertEqual(blank("masu"), {"correct": False, "fits": False, "answer": "ました"})
        self.assertEqual(c.post("/api/deck/check-blank", json={"card_id": ids["listen"], "answer": "x"}).status_code, 404)

        self.assertEqual(c.post("/api/deck/suspend", json={"card_id": ids["grammar"]}).json()["cards"], 2)
        self.assertEqual(c.get("/api/deck/review?only=sentences").json()["cards"], [])
        self.assertTrue(c.get("/api/sentences").json()["sentences"][0]["suspended"])
        c.post("/api/deck/reset", json={"card_id": ids["listen"]})
        kinds = sorted(card["kind"] for card in c.get("/api/deck/review?only=sentences").json()["cards"])
        self.assertEqual(kinds, ["grammar", "listen"])  # both back, new
        self.assertEqual(c.get("/api/deck/review?only=words").json()["cards"], [])


class Upgrade(unittest.TestCase):
    def test_a_deck_made_before_sentence_cards_keeps_its_cards_paused_or_not(self):
        path = _BASE / "sentence_cards" / "older.db"
        conn = sqlite3.connect(path)
        conn.executescript("""
            CREATE TABLE deck_cards (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                kind        TEXT    NOT NULL CHECK (kind IN ('vocab', 'mistake', 'recall')),
                ref_id      INTEGER NOT NULL,
                state       INTEGER NOT NULL,
                stability   REAL,
                due_ts      REAL    NOT NULL,
                fsrs        TEXT    NOT NULL,
                created_at  REAL    NOT NULL,
                suspended   INTEGER NOT NULL DEFAULT 0,
                UNIQUE (kind, ref_id)
            );
            INSERT INTO deck_cards VALUES (4, 'vocab', 1, 2, 5.0, 100, '{}', 1, 1);
            INSERT INTO deck_cards VALUES (5, 'recall', 1, 0, NULL, 200, '{}', 2, 0);""")
        conn.commit()
        conn.close()
        db.init_db(path)
        conn = db._open(path)
        try:
            self.assertEqual([tuple(r) for r in conn.execute("SELECT id, kind, suspended FROM deck_cards ORDER BY id")],
                             [(4, "vocab", 1), (5, "recall", 0)])
            conn.execute("INSERT INTO deck_cards (kind, ref_id, state, due_ts, fsrs, created_at) VALUES ('listen', 1, 0, 1, '{}', 1)")
        finally:
            conn.close()


if __name__ == "__main__":
    unittest.main()
