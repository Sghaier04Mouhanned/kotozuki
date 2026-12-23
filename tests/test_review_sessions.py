"""Review sessions: the order cards come in (the likeliest to be remembered first, which saves the
most after days away), recall cards waiting while there's a backlog, and undoing the last answer.

    python -m unittest
"""

import json
import time
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("review_sessions")

from fastapi.testclient import TestClient  # noqa: E402
from fsrs import Card, State  # noqa: E402

from app import db, deck_api, kanji_api, srs  # noqa: E402
from app.main import app  # noqa: E402


def client() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


def reviewed(stability: float, days_ago: float) -> str:
    """A card last reviewed `days_ago` days ago, remembered for `stability` days: due now."""
    now = datetime.now(timezone.utc)
    return Card(state=State.Review, stability=stability, difficulty=5.0, last_review=now - timedelta(days=days_ago),
                due=now - timedelta(hours=1)).to_json()


def add_word(conn, word: str, fsrs: str, state: int = int(State.Review), stability: float | None = 5.0,
             due: float | None = None) -> int:
    vocab_id = conn.execute("INSERT INTO vocab (word, reading, meaning, source, created_at) VALUES (?, ?, ?, 'jlpt', ?)",
                            (word, word, f"meaning of {word}", time.time())).lastrowid
    return conn.execute("""INSERT INTO deck_cards (kind, ref_id, state, stability, due_ts, fsrs, created_at)
                           VALUES ('vocab', ?, ?, ?, ?, ?, ?)""",
                        (vocab_id, state, stability, time.time() - 60 if due is None else due, fsrs, time.time())).lastrowid


def clear(conn):
    for table in ("deck_reviews", "deck_cards", "vocab", "mistakes", "kana_reviews", "kana_cards",
                  "kanji_reviews", "kanji_cards"):
        conn.execute(f"DELETE FROM {table}")


class Order(unittest.TestCase):
    def test_the_likeliest_to_be_remembered_come_first_and_new_cards_last(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            slipping = add_word(conn, "あめ", reviewed(stability=2, days_ago=20))    # long overdue: mostly forgotten
            fresh = add_word(conn, "かさ", reviewed(stability=30, days_ago=10))      # still well known
            new = add_word(conn, "くも", srs.new_card().to_json(), state=int(State.Learning), stability=None)
            between = add_word(conn, "そら", reviewed(stability=5, days_ago=6))
        cards = c.get("/api/deck/review").json()["cards"]
        self.assertEqual([card["id"] for card in cards if card["kind"] == "vocab"], [fresh, between, slipping, new])
        self.assertEqual({card["kind"] for card in cards[4:]}, {"recall"})  # started today: new, so after them
        self.assertEqual([card["id"] for card in c.get("/api/deck/review?limit=2").json()["cards"]], [fresh, between])

    def test_kana_and_kanji_come_in_the_same_order(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            for kana, fsrs in (("あ", reviewed(2, 20)), ("い", reviewed(30, 10))):
                conn.execute("""INSERT INTO kana_cards (script, kana, group_id, state, stability, due_ts, fsrs, created_at)
                                VALUES ('hiragana', ?, 'a', 2, 1, ?, ?, ?)""", (kana, time.time() - 60, fsrs, time.time()))
            for ch, fsrs in (("山", reviewed(2, 20)), ("川", reviewed(30, 10))):
                kanji_api.add_card(conn, ch)
                conn.execute("UPDATE kanji_cards SET fsrs = ?, due_ts = ? WHERE kanji = ?", (fsrs, time.time() - 60, ch))
        self.assertEqual([card["kana"] for card in c.get("/api/kana/review").json()["cards"]], ["い", "あ"])
        # a stand-in for KANJIDIC2 (not on GitHub's runners): only the order is checked here
        entry = lambda ch: {"kanji": ch, "meanings": ["x"], "on": [], "kun": [], "examples": []}  # noqa: E731
        with mock.patch.object(kanji_api.kanji, "get", side_effect=entry), \
                mock.patch.object(kanji_api.kanji, "strokes", return_value=[]), \
                mock.patch.object(kanji_api, "cue", return_value=["x"]):
            self.assertEqual([card["kanji"] for card in c.get("/api/kanji/review").json()["cards"]], ["川", "山"])


class Backlog(unittest.TestCase):
    def test_recall_cards_wait_until_the_backlog_is_cleared(self):
        with db.connect() as conn:
            clear(conn)
            add_word(conn, "はな", reviewed(5, 1), due=time.time() + 5 * 86400)  # known: ready for its recall card
            behind = [add_word(conn, f"語{n}", reviewed(2, 6), stability=2.0)  # not known long enough for theirs
                      for n in range(deck_api.RECALL_BACKLOG + 1)]
            self.assertEqual(deck_api.add_recall_cards(conn), 0)  # catching up comes first
            conn.execute(f"UPDATE deck_cards SET due_ts = ? WHERE id IN ({','.join('?' * len(behind))})",
                         (time.time() + 86400, *behind))
            self.assertEqual(deck_api.add_recall_cards(conn), 1)


class Undo(unittest.TestCase):
    def card(self, conn, table: str, card_id: int) -> dict:
        return dict(conn.execute(f"SELECT state, stability, due_ts, fsrs FROM {table} WHERE id = ?", (card_id,)).fetchone())

    def test_the_last_answer_to_a_word_can_be_taken_back(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            card_id = add_word(conn, "あめ", reviewed(10, 9))
            before = self.card(conn, "deck_cards", card_id)
        answer = c.post("/api/deck/review", json={"card_id": card_id, "rating": "again"}).json()
        with db.connect() as conn:
            self.assertNotEqual(self.card(conn, "deck_cards", card_id), before)
        self.assertEqual(c.post("/api/review/undo", json={"kind": "deck", "review_id": answer["review_id"]}).json(),
                         {"card_id": card_id})
        with db.connect() as conn:
            self.assertEqual(self.card(conn, "deck_cards", card_id), before)  # as it was: same schedule, same memory
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM deck_reviews").fetchone()[0], 0)  # no longer counted
        # once only
        self.assertEqual(c.post("/api/review/undo", json={"kind": "deck", "review_id": answer["review_id"]}).status_code, 409)

    def test_only_a_cards_latest_answer_and_only_answers_saved_with_their_schedule(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            card_id = add_word(conn, "かさ", reviewed(10, 9))
        first = c.post("/api/deck/review", json={"card_id": card_id, "rating": "good"}).json()["review_id"]
        c.post("/api/deck/review", json={"card_id": card_id, "rating": "good"})
        self.assertEqual(c.post("/api/review/undo", json={"kind": "deck", "review_id": first}).status_code, 409)
        with db.connect() as conn:  # an answer from before undo existed
            old = conn.execute("INSERT INTO deck_reviews (card_id, rating, reviewed_at) VALUES (?, 3, ?)",
                               (card_id, time.time())).lastrowid
        self.assertEqual(c.post("/api/review/undo", json={"kind": "deck", "review_id": old}).status_code, 409)
        self.assertEqual(c.post("/api/review/undo", json={"kind": "vocab", "review_id": old}).status_code, 400)

    def test_a_kana_typo_and_a_kanji_grade_can_be_taken_back_too(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            kana_id = conn.execute("""INSERT INTO kana_cards (script, kana, group_id, state, stability, due_ts, fsrs, created_at)
                                      VALUES ('hiragana', 'し', 's', 2, 10, ?, ?, ?)""",
                                   (time.time() - 60, reviewed(10, 9), time.time())).lastrowid
            kanji_api.add_card(conn, "山")
            kanji_id = conn.execute("SELECT id FROM kanji_cards WHERE kanji = '山'").fetchone()[0]
            kana_before, kanji_before = self.card(conn, "kana_cards", kana_id), self.card(conn, "kanji_cards", kanji_id)
        typo = c.post("/api/kana/review", json={"card_id": kana_id, "answer": "sho"}).json()
        self.assertFalse(typo["correct"])
        self.assertEqual(c.post("/api/review/undo", json={"kind": "kana", "review_id": typo["review_id"]}).status_code, 200)
        graded = c.post("/api/kanji/review", json={"card_id": kanji_id, "rating": "easy"}).json()
        self.assertEqual(c.post("/api/review/undo", json={"kind": "kanji", "review_id": graded["review_id"]}).status_code, 200)
        with db.connect() as conn:
            self.assertEqual(self.card(conn, "kana_cards", kana_id), kana_before)
            self.assertEqual(self.card(conn, "kanji_cards", kanji_id), kanji_before)
            self.assertEqual(conn.execute("SELECT (SELECT COUNT(*) FROM kana_reviews) + (SELECT COUNT(*) FROM kanji_reviews)").fetchone()[0], 0)
        # the snapshot kept with a review is the card's schedule, nothing else
        self.assertEqual(set(json.loads(srs.snapshot(kana_before))), {"state", "stability", "due_ts", "fsrs"})


class CardCare(unittest.TestCase):
    def test_a_words_meaning_and_a_correction_can_be_edited_without_touching_their_schedule(self):
        c = client()
        chat_id = c.post("/api/chats").json()["id"]
        with db.connect() as conn:
            clear(conn)
            card_id = add_word(conn, "あめ", reviewed(10, 9))
            vocab_id = conn.execute("SELECT ref_id FROM deck_cards WHERE id = ?", (card_id,)).fetchone()[0]
            deck_api.save_mistakes(conn, chat_id, [{"wrong": "寒いでした", "correct": "寒いだった", "note": "wrong fix"}])
            mistake_id = conn.execute("SELECT id FROM mistakes").fetchone()[0]
            before = dict(conn.execute("SELECT due_ts, fsrs FROM deck_cards WHERE id = ?", (card_id,)).fetchone())
        self.assertEqual(c.patch(f"/api/vocab/{vocab_id}", json={"meaning": "  rain  "}).json()["meaning"], "rain")
        self.assertEqual(c.patch(f"/api/vocab/{vocab_id}", json={"meaning": " "}).status_code, 422)
        self.assertEqual(c.patch("/api/vocab/99999", json={"meaning": "x"}).status_code, 404)
        # Sensei's version put right (a teacher's), and a "fix" that is what you wrote refused
        self.assertEqual(c.patch(f"/api/mistakes/{mistake_id}", json={"correct": "寒かったです", "note": ""}).status_code, 200)
        self.assertEqual(c.patch(f"/api/mistakes/{mistake_id}", json={"correct": "寒いでした。"}).status_code, 422)
        with db.connect() as conn:
            self.assertEqual(conn.execute("SELECT meaning FROM vocab WHERE id = ?", (vocab_id,)).fetchone()[0], "rain")
            self.assertEqual(tuple(conn.execute("SELECT correct, note FROM mistakes").fetchone()), ("寒かったです", ""))
            self.assertEqual(dict(conn.execute("SELECT due_ts, fsrs FROM deck_cards WHERE id = ?", (card_id,)).fetchone()), before)

    def test_a_paused_word_never_comes_up_both_ways_until_resumed_as_it_was(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            card_id = add_word(conn, "あめ", reviewed(10, 9))
            vocab_id = conn.execute("SELECT ref_id FROM deck_cards WHERE id = ?", (card_id,)).fetchone()[0]
        self.assertEqual(len(c.get("/api/deck/review").json()["cards"]), 2)  # its meaning, and the word from its meaning
        with db.connect() as conn:
            before = [dict(r) for r in conn.execute("SELECT id, due_ts, fsrs FROM deck_cards ORDER BY id")]
        self.assertEqual(c.post("/api/deck/suspend", json={"card_id": card_id}).json(), {"cards": 2, "suspended": True})
        review = c.get("/api/deck/review").json()
        self.assertEqual((review["cards"], review["due_count"], review["next_due"]), ([], 0, None))
        self.assertEqual(c.get("/api/kana/stats").json()["due_count"], 0)
        self.assertTrue(next(w for w in c.get("/api/vocab").json()["words"] if w["id"] == vocab_id)["suspended"])
        c.post("/api/deck/suspend", json={"card_id": card_id, "suspended": False})
        with db.connect() as conn:
            self.assertEqual([dict(r) for r in conn.execute("SELECT id, due_ts, fsrs FROM deck_cards ORDER BY id")], before)
        self.assertEqual(c.get("/api/deck/review").json()["due_count"], 2)
        self.assertEqual(c.post("/api/deck/suspend", json={"card_id": 99999}).status_code, 404)

    def test_a_word_started_again_is_a_new_card_without_its_recall_card(self):
        c = client()
        with db.connect() as conn:
            clear(conn)
            card_id = add_word(conn, "あめ", reviewed(10, 9))
        c.get("/api/deck/review")  # starts its recall card
        answer = c.post("/api/deck/review", json={"card_id": card_id, "rating": "good"}).json()
        c.post("/api/deck/suspend", json={"card_id": card_id})
        c.post("/api/deck/reset", json={"card_id": card_id})
        with db.connect() as conn:
            self.assertEqual([tuple(r) for r in conn.execute("SELECT kind, state, suspended FROM deck_cards")],
                             [("vocab", int(State.Learning), 0)])
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM deck_reviews WHERE card_id = ?", (card_id,)).fetchone()[0], 1)
        cards = c.get("/api/deck/review").json()["cards"]
        self.assertEqual([card["id"] for card in cards], [card_id])  # due now
        # the answer from before can't be undone over the fresh start
        self.assertEqual(c.post("/api/review/undo", json={"kind": "deck", "review_id": answer["review_id"]}).status_code, 409)


class Filters(unittest.TestCase):
    def test_words_corrections_or_one_levels_words_alone(self):
        c = client()
        chat_id = c.post("/api/chats").json()["id"]
        with db.connect() as conn:
            clear(conn)
            rain = add_word(conn, "あめ", reviewed(2, 9), stability=2.0)
            umbrella = add_word(conn, "かさ", reviewed(2, 9), stability=2.0)
            deck_api.save_mistakes(conn, chat_id, [{"wrong": "寒いでした", "correct": "寒かったです", "note": ""}])
        levels = {"あめ": {"level": "N5"}, "かさ": {"level": "N4"}}
        with mock.patch.object(deck_api, "_level", side_effect=lambda r: levels.get(r["word"], {}).get("level")):
            kinds = lambda query: [card["kind"] for card in c.get(f"/api/deck/review{query}").json()["cards"]]  # noqa: E731
            self.assertEqual(sorted(kinds("")), ["mistake", "vocab", "vocab"])
            self.assertEqual(kinds("?only=words"), ["vocab", "vocab"])
            self.assertEqual(kinds("?only=mistakes"), ["mistake"])
            n5 = c.get("/api/deck/review?only=words&level=N5").json()
            self.assertEqual(([card["id"] for card in n5["cards"]], n5["due_count"]), ([rain], 1))
            self.assertEqual([card["id"] for card in c.get("/api/deck/review?level=N4").json()["cards"]], [umbrella])
        self.assertEqual(c.get("/api/deck/review?only=kana").status_code, 400)
        self.assertEqual(c.get("/api/deck/review?level=N6").status_code, 400)


if __name__ == "__main__":
    unittest.main()
