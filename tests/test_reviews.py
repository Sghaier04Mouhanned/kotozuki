"""The Review tab: words asked the other way round once they're known, typed answers checked
(a word's reading, your own fix of a mistake), and the numbers the end of a session shows.

    python -m unittest
"""

import sqlite3
import time
import unittest
from unittest import mock

from tests.support import _BASE, isolate

_TMP, setUpModule, tearDownModule = isolate("reviews")

from fastapi.testclient import TestClient  # noqa: E402

from app import checks, db, deck_api, srs  # noqa: E402
from app.main import app  # noqa: E402

KNOWN = int(srs.State.Review)


def client() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


def add_word(conn, word: str, reading: str, meaning: str, state: int = KNOWN, stability: float = 5.0,
             due: float | None = None) -> int:
    vocab_id = conn.execute("INSERT INTO vocab (word, reading, meaning, source, created_at) VALUES (?, ?, ?, 'jlpt', ?)",
                            (word, reading, meaning, time.time())).lastrowid
    conn.execute("""INSERT INTO deck_cards (kind, ref_id, state, stability, due_ts, fsrs, created_at)
                    VALUES ('vocab', ?, ?, ?, ?, ?, ?)""",
                 (vocab_id, state, stability, due or time.time() + 5 * 86400, srs.new_card().to_json(), time.time()))
    return vocab_id


def clear(conn):
    for table in ("deck_reviews", "deck_cards", "vocab", "mistakes"):
        conn.execute(f"DELETE FROM {table}")


class Answers(unittest.TestCase):
    def test_a_word_can_be_typed_in_romaji_kana_or_as_written(self):
        right = [("たべる", "taberu", "食べる"), ("たべる", "たべる", "食べる"), ("たべる", "食べる", "食べる"),
                 ("がっこう", "gakkou", ""), ("がっこう", "ガッコウ", ""), ("コーヒー", "こーひー", ""), ("～えん", "en", "～円"),
                 ("こんにちは", "konnichiwa", ""), ("こんにちは", "konnichiha", ""), ("こんばんは", "こんばんわ", "")]
        wrong = [("がっこう", "gakou", ""), ("おばあさん", "obasan", ""), ("たべる", "", "食べる"), ("たべる", "のむ", "食べる")]
        for reading, answer, word in right:
            self.assertTrue(checks.reading_answer(reading, answer, word), (reading, answer))
        for reading, answer, word in wrong:
            self.assertFalse(checks.reading_answer(reading, answer, word), (reading, answer))

    def test_your_fix_of_a_mistake_is_compared_with_senseis(self):
        cases = {("私は学生です", "私は学生です。"): "same",                      # punctuation doesn't count
                 ("わたしはがくせいです", "私は学生です。"): "same sounds",       # kana for its kanji
                 ("watashi wa gakusei desu", "私は学生です。"): "same sounds",
                 ("わたしわがくせいです", "私は学生です。"): "different",
                 ("寒いでした", "寒かったです"): "different",
                 ("会いました", "合いました"): "different",                       # the kanji was the fix
                 ("コヒー", "コーヒー"): "different",                             # ー is a real fix
                 ("", "コーヒー"): "different"}
        for (answer, correct), verdict in cases.items():
            self.assertEqual(checks.same_sentence(answer, correct), verdict, answer)
        self.assertEqual(checks.sentence_diff("寒いでした。", "寒かったです"),
                         [["same", "寒"], ["extra", "い"], ["missing", "かった"], ["same", "で"], ["extra", "した"],
                          ["missing", "す"]])
        self.assertEqual(checks.sentence_diff("watashi", "私"), [])  # romaji: nothing to line up

    def test_the_check_of_a_fix_reads_senseis_version_from_the_card(self):
        c = client()
        chat_id = c.post("/api/chats").json()["id"]
        with db.connect() as conn:
            clear(conn)
            deck_api.save_mistakes(conn, chat_id, [{"wrong": "寒いでした", "correct": "寒かったです", "note": ""}])
            card_id = conn.execute("SELECT id FROM deck_cards WHERE kind = 'mistake'").fetchone()[0]
        self.assertEqual(c.post("/api/deck/check-correction", json={"card_id": card_id, "answer": "寒かったです！"}).json(),
                         {"verdict": "same", "diff": [["same", "寒かったです"]]})
        self.assertEqual(c.post("/api/deck/check-correction", json={"card_id": card_id, "answer": "寒いだった"}).json()["verdict"],
                         "different")
        self.assertEqual(c.post("/api/deck/check-correction", json={"card_id": 99999, "answer": "x"}).status_code, 404)
        # A word's reading may be typed in kana too (it had to be romaji)
        self.assertTrue(c.post("/api/deck/check-reading", json={"reading": "がっこう", "answer": "がっこう"}).json()["correct"])


class RecallCards(unittest.TestCase):
    def test_a_known_word_is_also_asked_from_its_meaning(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            known = add_word(conn, "食べる", "たべる", "to eat")
            add_word(conn, "飲む", "のむ", "to drink", state=int(srs.State.Learning), stability=1.0)  # still learning
            add_word(conn, "見る", "みる", "to see", stability=1.5)  # known, but not for long yet
        example = {"jp": "毎日パンを食べる。", "en": "I eat bread every day.", "segments": []}
        with mock.patch.object(deck_api, "_word_context", return_value={"level": "N5", "example": example}):
            cards = c.get("/api/deck/review").json()["cards"]
        recall = [card for card in cards if card["kind"] == "recall"]
        self.assertEqual(len(recall), 1)
        self.assertEqual((recall[0]["word"], recall[0]["reading"], recall[0]["meaning"]), ("食べる", "たべる", "to eat"))
        # the example sentence with the word left out, to tell it from words that mean the same
        self.assertEqual("".join(s["t"] for s in recall[0]["cloze"]), "毎日パンを＿＿。")
        # asked once: the next look doesn't add it again
        with mock.patch.object(deck_api, "_word_context", return_value={"level": None, "example": None}):
            again = [card for card in c.get("/api/deck/review").json()["cards"] if card["kind"] == "recall"]
        self.assertEqual(len(again), 1)
        self.assertIsNone(again[0]["cloze"])

        # graded like any card; deleting the word deletes both its cards
        self.assertIn("next_due", c.post("/api/deck/review", json={"card_id": recall[0]["id"], "rating": "good"}).json())
        c.delete(f"/api/vocab/{known}")
        with db.connect() as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM deck_cards WHERE ref_id = ? AND kind != 'mistake'",
                                          (known,)).fetchone()[0], 0)

    def test_only_a_few_start_each_day(self):
        with db.connect() as conn:
            clear(conn)
            for n in range(deck_api.RECALL_PER_DAY + 5):
                add_word(conn, f"語{n}", f"ご{n}", f"word {n}")
        # the home page starts them and counts them at once, as the Review tab will show them
        stats = client().get("/api/kana/stats").json()
        self.assertEqual(stats["due_count"], deck_api.RECALL_PER_DAY)
        self.assertEqual(stats["due_next_day"], deck_api.RECALL_PER_DAY)  # the meaning cards are due in 5 days
        with db.connect() as conn:
            self.assertEqual(deck_api.add_recall_cards(conn), 0)  # no more today


class Upgrade(unittest.TestCase):
    def test_a_deck_made_before_recall_cards_is_upgraded_with_its_reviews(self):
        path = _BASE / "reviews" / "older.db"
        conn = sqlite3.connect(path)
        # deck_cards and deck_reviews as an older version made them
        conn.executescript("""
            CREATE TABLE deck_cards (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                kind        TEXT    NOT NULL CHECK (kind IN ('vocab', 'mistake')),
                ref_id      INTEGER NOT NULL,
                state       INTEGER NOT NULL,
                stability   REAL,
                due_ts      REAL    NOT NULL,
                fsrs        TEXT    NOT NULL,
                created_at  REAL    NOT NULL,
                UNIQUE (kind, ref_id)
            );
            CREATE TABLE deck_reviews (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                card_id     INTEGER NOT NULL REFERENCES deck_cards (id) ON DELETE CASCADE,
                rating      INTEGER NOT NULL,
                elapsed_ms  INTEGER,
                reviewed_at REAL    NOT NULL
            );
            INSERT INTO deck_cards VALUES (7, 'vocab', 1, 2, 5.0, 100, '{}', 1);
            INSERT INTO deck_cards VALUES (9, 'mistake', 1, 1, 1.0, 200, '{}', 2);
            INSERT INTO deck_reviews (card_id, rating, reviewed_at) VALUES (7, 3, 50), (9, 1, 60);""")
        conn.commit()
        conn.close()

        db.init_db(path)
        db.init_db(path)  # again: nothing more to do
        conn = db._open(path)
        try:
            self.assertEqual([tuple(r) for r in conn.execute("SELECT id, kind, due_ts FROM deck_cards ORDER BY id")],
                             [(7, "vocab", 100.0), (9, "mistake", 200.0)])
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM deck_reviews").fetchone()[0], 2)
            conn.execute("INSERT INTO deck_cards (kind, ref_id, state, due_ts, fsrs, created_at) VALUES ('recall', 1, 0, 1, '{}', 1)")
            self.assertEqual(conn.execute("PRAGMA foreign_key_check").fetchall(), [])
            # still tied together: deleting a card deletes its reviews
            conn.execute("DELETE FROM deck_cards WHERE id = 7")
            self.assertEqual(conn.execute("SELECT card_id FROM deck_reviews").fetchall()[0][0], 9)
            self.assertIn("idx_deck_cards_due", [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'index'")])
        finally:
            conn.close()


if __name__ == "__main__":
    unittest.main()
