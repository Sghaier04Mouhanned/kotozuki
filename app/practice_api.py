"""The Practice page: what is due now in each part, the week ahead, what was answered wrong this
week, and the last mock test. The quiz shortcuts come from /api/quiz/options."""

import time

from fastapi import APIRouter, Query

from . import kana, kanji, mock
from .db import connect
from .deck_api import start_new_cards
from .plan_api import REVIEW_SECONDS

router = APIRouter(prefix="/api/practice", tags=["practice"])

DAY = 86400
WEEK_DAYS = 7
MISSED_DAYS = 7
MISSED_SHOWN = 8

# The parts of the Review page, with the cards each holds (deck kinds) or its own table.
_DECK_PARTS = {"words": ("vocab", "recall"), "sentences": ("listen", "grammar"), "corrections": ("mistake",)}


def _due_by(conn, ts: float) -> dict[str, int]:
    """Cards due at or before ts, per part."""
    due = {"kana": conn.execute("SELECT COUNT(*) FROM kana_cards WHERE due_ts <= ?", (ts,)).fetchone()[0]}
    for part, kinds in _DECK_PARTS.items():
        due[part] = conn.execute(
            f"SELECT COUNT(*) FROM deck_cards WHERE NOT suspended AND due_ts <= ? AND kind IN ({','.join('?' * len(kinds))})",
            (ts, *kinds)).fetchone()[0]
    due["kanji"] = conn.execute("SELECT COUNT(*) FROM kanji_cards WHERE due_ts <= ?", (ts,)).fetchone()[0]
    return due


def _week(conn, now: float, offset_min: int) -> list[int]:
    """Cards due on each of the next seven days in the learner's time (offset as from
    Date.getTimezoneOffset); today's bar includes the cards already waiting."""
    local = now - offset_min * 60
    end_of_today = now + (DAY - local % DAY)
    totals = [sum(_due_by(conn, end_of_today + i * DAY).values()) for i in range(WEEK_DAYS)]
    return [totals[0]] + [totals[i] - totals[i - 1] for i in range(1, WEEK_DAYS)]


def _face(conn, now: float) -> str | None:
    """Something due to show on top of the pile: a word, else a kana, else a kanji."""
    for sql in ("""SELECT v.word FROM deck_cards c JOIN vocab v ON v.id = c.ref_id
                   WHERE c.kind IN ('vocab', 'recall') AND NOT c.suspended AND c.due_ts <= ? ORDER BY c.due_ts LIMIT 1""",
                "SELECT kana FROM kana_cards WHERE due_ts <= ? ORDER BY due_ts LIMIT 1",
                "SELECT kanji FROM kanji_cards WHERE due_ts <= ? ORDER BY due_ts LIMIT 1"):
        row = conn.execute(sql, (now,)).fetchone()
        if row and row[0] and len(row[0]) <= 4:
            return row[0]
    return None


def _missed(conn, since: float) -> tuple[list[dict], int]:
    """Cards answered wrong since then, the latest first, each once: which part of the reviews
    (part), what was asked (ask), what it is (answer) and what to say aloud (say)."""
    rows = conn.execute(
        """SELECT 'kana' AS part, c.id, c.script, c.kana AS a, NULL AS b, NULL AS k, MAX(r.reviewed_at) AS at
             FROM kana_reviews r JOIN kana_cards c ON c.id = r.card_id
            WHERE r.correct = 0 AND r.reviewed_at >= :since GROUP BY c.id
           UNION ALL
           SELECT 'deck', c.id, c.kind, COALESCE(v.word, m.wrong, s.jp), COALESCE(v.reading, m.correct, s.kana),
                  COALESCE(v.meaning, s.en), MAX(r.reviewed_at)
             FROM deck_reviews r JOIN deck_cards c ON c.id = r.card_id
             LEFT JOIN vocab v ON c.kind IN ('vocab', 'recall') AND v.id = c.ref_id
             LEFT JOIN mistakes m ON c.kind = 'mistake' AND m.id = c.ref_id
             LEFT JOIN sentences s ON c.kind IN ('listen', 'grammar') AND s.id = c.ref_id
            WHERE r.rating = 1 AND r.reviewed_at >= :since AND NOT c.suspended GROUP BY c.id
           UNION ALL
           SELECT 'kanji', c.id, NULL, c.kanji, NULL, NULL, MAX(r.reviewed_at)
             FROM kanji_reviews r JOIN kanji_cards c ON c.id = r.card_id
            WHERE r.rating = 1 AND r.reviewed_at >= :since GROUP BY c.id
           ORDER BY at DESC""", {"since": since}).fetchall()
    items, seen = [], set()
    romaji = {script: kana.lookup(script) for script in kana.SCRIPTS}
    for r in rows:
        if r["part"] == "kana":
            item = {"part": "kana", "ask": r["a"], "answer": romaji[r["script"]].get(r["a"], {}).get("romaji", ""), "say": r["a"]}
        elif r["part"] == "kanji":
            e = kanji.get(r["a"]) if kanji.available() else None
            item = {"part": "kanji", "ask": r["a"], "answer": ", ".join(e["meanings"][:3]) if e else "", "say": None}
        elif r["script"] == "mistake":
            item = {"part": "correction", "ask": r["a"], "answer": r["b"], "say": r["b"]}
        elif r["script"] in ("listen", "grammar"):
            item = {"part": "sentence", "ask": r["a"], "answer": r["k"], "say": r["a"]}
        else:  # a word, either way round
            item = {"part": "word", "ask": r["a"], "reading": r["b"] if r["b"] != r["a"] else None, "answer": r["k"], "say": r["b"]}
        if item["ask"] and item["ask"] not in seen:  # a word missed both ways is one word
            seen.add(item["ask"])
            items.append(item)
    return items[:MISSED_SHOWN], len(items)


def _last_mock(conn) -> dict | None:
    row = conn.execute("""SELECT id, level, score, passed, finished_at FROM mock_tests
                          WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1""").fetchone()
    if row is None:
        return None
    rules = mock.SCORING[row["level"]]
    return {**dict(row), "passed": bool(row["passed"]), "pass_mark": rules["pass"],
            "max": sum(s[2] for s in rules["sections"])}


@router.get("")
def overview(tz: int = Query(0, ge=-840, le=840)):
    with connect() as conn:
        start_new_cards(conn)
        now = time.time()  # after them: they're due from the moment they're added
        due = _due_by(conn, now)
        total = sum(due.values())
        missed, missed_count = _missed(conn, now - MISSED_DAYS * DAY)
        return {
            "due": due,
            "due_count": total,
            "next_day": sum(_due_by(conn, now + DAY).values()) - total,  # more due in the next 24 hours
            "week": _week(conn, now, tz),
            "face": _face(conn, now),
            "seconds_per_card": REVIEW_SECONDS,
            "missed": missed,
            "missed_count": missed_count,
            "mock": _last_mock(conn),
        }
