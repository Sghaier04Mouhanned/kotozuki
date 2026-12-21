"""Sensei's corrections stay with the reply that made them: a chat opened again shows them under it.

    python -m unittest
"""

import unittest

from tests.support import _BASE, isolate

_TMP, setUpModule, tearDownModule = isolate("corrections")

from fastapi.testclient import TestClient  # noqa: E402

from app import db, deck_api  # noqa: E402
from app.main import app  # noqa: E402


def client() -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


def add_message(conn, chat_id: int, role: str, content: str, at: float) -> int:
    return conn.execute("INSERT INTO chat_messages (chat_id, role, content, created_at) VALUES (?, ?, ?, ?)",
                        (chat_id, role, content, at)).lastrowid


class Corrections(unittest.TestCase):
    def test_a_correction_that_changes_nothing_but_punctuation_is_not_kept(self):
        # a small local model logged 駅はどこですか。 → 駅はどこですか？ and 学校へ行きたいです → itself
        kept = deck_api.clean_mistakes([
            {"wrong": "駅はどこですか。", "correct": "駅はどこですか？", "note": "n"},
            {"wrong": "学校へ行きたいです", "correct": "学校へ行きたいです"}, {"wrong": None, "correct": None}, "x",
            {"wrong": "コヒー", "correct": "コーヒー", "note": "a long vowel"},
            {"wrong": "寒いでした", "correct": "寒かったです", "note": "past of an i-adjective"},
            # romaji written again in Japanese script (Gemini logged it): the same sounds, nothing wrong
            {"wrong": "watashi wa mainichi nihongo wo benkyou shimasu", "correct": "私は毎日日本語を勉強します"},
            {"wrong": "watashi wa gakou e ikimasu", "correct": "私は学校へ行きます", "note": "gakkou"}])
        self.assertEqual([m["correct"] for m in kept], ["コーヒー", "寒かったです", "私は学校へ行きます"])

    def test_a_chat_opened_again_shows_each_replys_corrections(self):
        c = client()
        chat_id = c.post("/api/chats").json()["id"]
        with db.connect() as conn:
            add_message(conn, chat_id, "user", "わたしわ学生です。", 1.0)
            reply = add_message(conn, chat_id, "assistant", "Almost! 私は学生です。", 2.0)
            add_message(conn, chat_id, "user", "ありがとう", 3.0)
            other = add_message(conn, chat_id, "assistant", "どういたしまして。", 4.0)
            deck_api.save_mistakes(conn, chat_id, [{"wrong": "わたしわ", "correct": "わたしは", "note": "は is read wa"}], reply)

        messages = {m["id"]: m for m in c.get(f"/api/chats/{chat_id}").json()["messages"]}
        self.assertEqual(messages[reply]["mistakes"], [{"wrong": "わたしわ", "correct": "わたしは", "note": "は is read wa"}])
        self.assertNotIn("mistakes", messages[other])

        # Deleted from the notebook, it's no longer shown either.
        mistake_id = c.get("/api/mistakes").json()["mistakes"][0]["id"]
        c.delete(f"/api/mistakes/{mistake_id}")
        self.assertNotIn("mistakes", {m["id"]: m for m in c.get(f"/api/chats/{chat_id}").json()["messages"]}[reply])

    def test_corrections_saved_before_the_link_find_their_reply(self):
        path = _BASE / "corrections" / "older.db"
        db.init_db(path)
        conn = db._open(path)
        conn.execute("ALTER TABLE mistakes DROP COLUMN message_id")  # as an older version made it
        chat_id = conn.execute("INSERT INTO chats (title, created_at, updated_at) VALUES ('Chat', 1, 1)").lastrowid
        first = add_message(conn, chat_id, "assistant", "First reply", 10.0)
        second = add_message(conn, chat_id, "assistant", "Second reply", 20.0)
        for at in (10.001, 20.002, 20.003):  # each saved just after its reply
            conn.execute("INSERT INTO mistakes (chat_id, wrong, correct, created_at) VALUES (?, 'a', 'b', ?)", (chat_id, at))
        conn.execute("INSERT INTO mistakes (chat_id, wrong, correct, created_at) VALUES (NULL, 'c', 'd', 30)")  # chat deleted
        conn.commit()
        conn.close()

        db.init_db(path)
        conn = db._open(path)
        linked = [r["message_id"] for r in conn.execute("SELECT message_id FROM mistakes ORDER BY id")]
        conn.close()
        self.assertEqual(linked, [first, second, second, None])


if __name__ == "__main__":
    unittest.main()
