import re
import time
from datetime import date, datetime, timedelta

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from . import kana, kanji, srs, words
from .db import connect
from .deck_api import start_new_cards

router = APIRouter(prefix="/api/kana", tags=["kana"])


def _check_script(script: str) -> None:
    if script not in kana.SCRIPTS:
        raise HTTPException(400, f"script must be one of {kana.SCRIPTS}")


def _unlocked_groups(conn, script: str) -> set[str]:
    rows = conn.execute(
        "SELECT DISTINCT group_id FROM kana_cards WHERE script = ?", (script,)
    ).fetchall()
    return {r["group_id"] for r in rows}


def _start_of_today() -> float:
    now = datetime.now().astimezone()
    return now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()


@router.get("/groups")
def get_groups(script: str = "hiragana"):
    """Every group with its kana and how far along you are with each one: its status, and for
    kana in your reviews how many times you answered it, how many were right, how many it was
    missed in the last seven days, when it's due and how many right answers it is from being known. next_group is the first set not learned yet, the suggested next one (any set can be learned)."""
    _check_script(script)
    with connect() as conn:
        rows = conn.execute(
            f"""SELECT c.kana, c.state, c.stability, c.due_ts, c.fsrs, {srs.streak_sql("kana")},
                      COUNT(r.id) AS reviews, COALESCE(SUM(r.correct), 0) AS right,
                      COALESCE(SUM(r.correct = 0 AND r.reviewed_at >= ?), 0) AS missed_week
               FROM kana_cards c LEFT JOIN kana_reviews r ON r.card_id = c.id
               WHERE c.script = ? GROUP BY c.id""", (time.time() - 7 * 86400, script)
        ).fetchall()
    cards = {r["kana"]: r for r in rows}

    groups = kana.groups(script)
    next_group = None
    for g in groups:
        for item in g["items"]:
            card = cards.get(item["kana"])
            item["status"] = srs.status(card["state"], card["stability"], card["streak"]) if card else "locked"
            if card:
                item.update(reviews=card["reviews"], right=card["right"], due=card["due_ts"],
                            missed_week=card["missed_week"], to_known=srs.rights_to_known(card["fsrs"]))
        g["unlocked"] = any(i["status"] != "locked" for i in g["items"])
        if not g["unlocked"] and next_group is None:
            next_group = g["id"]
    return {"script": script, "groups": groups, "next_group": next_group}


class UnlockRequest(BaseModel):
    script: str
    group: str


@router.post("/unlock")
def unlock(req: UnlockRequest):
    """Add a group's kana to your reviews. Any group, in any order: the chart suggests one."""
    _check_script(req.script)
    if req.group not in kana.group_ids():
        raise HTTPException(404, "unknown group")

    with connect() as conn:
        if req.group in _unlocked_groups(conn, req.script):
            return {"added": 0}

        group = next(g for g in kana.groups(req.script) if g["id"] == req.group)
        now = time.time()
        for item in group["items"]:
            row = srs.to_row(srs.new_card())
            conn.execute(
                """INSERT INTO kana_cards
                   (script, kana, group_id, state, stability, due_ts, fsrs, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (req.script, item["kana"], req.group, row["state"], row["stability"],
                 row["due_ts"], row["fsrs"], now),
            )
    return {"added": len(group["items"])}


@router.get("/examples")
def get_examples(script: str, kana_text: str = Query(alias="kana", max_length=2), limit: int = Query(3, ge=1, le=6)):
    """A few JLPT words with this kana, lowest level first: words that start with it, then words
    that have it. Hiragana is matched in the reading; katakana in the written word (loanwords)."""
    _check_script(script)
    if kana_text not in kana.lookup(script):
        raise HTTPException(404, "unknown kana")
    hira = lambda t: "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in t)
    katakana = lambda t: any("ァ" <= c <= "ヶ" for c in t)
    # all_words() runs N5 to N1; a hiragana kana isn't shown with a loanword written in katakana
    pool = [(w, w["word"] if script == "katakana" else hira(w["reading"])) for w in words.all_words()
            if "～" not in w["word"] and (script == "katakana" or not katakana(w["word"]))]
    # き on its own, not the き of きょう (a combo is its own sound)
    sound = re.compile(re.escape(kana_text) + "(?![ゃゅょャュョァィゥェォ])")
    found = [w for w, text in pool if sound.match(text)][:limit]
    found += [w for w, text in pool if not sound.match(text) and sound.search(text, 1)]
    return {"words": [{"id": w["id"], "word": w["word"], "reading": w["reading"], "meaning": w["meaning"],
                       "level": w["level"]} for w in found[:limit]]}


SOON = 20 * 60  # seconds: longer than the ten minutes a kana being learned waits


@router.get("/review")
def get_review(limit: int = 50, soon: bool = False):
    """Cards due now (both scripts), the likeliest to be remembered first. almost_known counts the
    kana due within minutes that one more right answer makes known; soon=1 gives those instead, for
    another round without the wait."""
    now = time.time()
    with connect() as conn:
        almost = [r for r in conn.execute(
            "SELECT id, script, kana, fsrs FROM kana_cards WHERE state != ? AND due_ts > ? AND due_ts <= ? ORDER BY due_ts, id",
            (int(srs.State.Review), now, now + SOON)) if srs.rights_to_known(r["fsrs"]) == 1]
        rows = almost[:limit] if soon else srs.most_remembered_first(conn.execute(
            "SELECT id, script, kana, fsrs FROM kana_cards WHERE due_ts <= ?", (now,)).fetchall(), limit)
        due_count = conn.execute(
            "SELECT COUNT(*) FROM kana_cards WHERE due_ts <= ?", (now,)
        ).fetchone()[0]
        next_due = conn.execute(
            "SELECT MIN(due_ts) FROM kana_cards WHERE due_ts > ?", (now,)
        ).fetchone()[0]

    lookups = {s: kana.lookup(s) for s in kana.SCRIPTS}
    cards = []
    for r in rows:
        item = lookups[r["script"]][r["kana"]]
        cards.append({"id": r["id"], "script": r["script"], **item})
    return {"cards": cards, "due_count": due_count, "next_due": next_due, "almost_known": len(almost)}


class ReviewAnswer(BaseModel):
    card_id: int
    answer: str = Field(max_length=20)
    elapsed_ms: int | None = Field(default=None, ge=0)


@router.post("/review")
def post_review(ans: ReviewAnswer):
    with connect() as conn:
        row = conn.execute(
            "SELECT id, script, kana, state, stability, due_ts, fsrs FROM kana_cards WHERE id = ?", (ans.card_id,)
        ).fetchone()
        if row is None:
            raise HTTPException(404, "card not found")

        item = kana.lookup(row["script"])[row["kana"]]
        correct = kana.is_correct(item["romaji"], ans.answer)
        rating = srs.rating_for(correct, ans.elapsed_ms, row["state"])
        card = srs.review(row["fsrs"], rating, ans.elapsed_ms)
        new = srs.to_row(card)

        conn.execute(
            "UPDATE kana_cards SET state = ?, stability = ?, due_ts = ?, fsrs = ? WHERE id = ?",
            (new["state"], new["stability"], new["due_ts"], new["fsrs"], row["id"]),
        )
        review_id = conn.execute(
            """INSERT INTO kana_reviews (card_id, answer, correct, rating, elapsed_ms, reviewed_at, before)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (row["id"], ans.answer.strip().lower(), int(correct), int(rating),
             ans.elapsed_ms, time.time(), srs.snapshot(row)),
        ).lastrowid

    return {
        "review_id": review_id,
        "correct": correct,
        "romaji": item["romaji"],
        "accept": item["accept"],
        "rating": rating.name,
        "next_due": new["due_ts"],
    }


@router.get("/strokes")
def get_strokes(text: str = Query(max_length=300), with_kanji: bool = Query(False, alias="kanji")):
    """Stroke order of each kana in `text` (and each kanji with kanji=1: the whiteboard writes its
    lines by hand), from KanjiVG: SVG path data per stroke on a 109×109 canvas. Empty when KanjiVG
    isn't installed."""
    chars = dict.fromkeys(c for c in text if "\u3041" <= c <= "\u30ff"
                          or (with_kanji and ("\u4e00" <= c <= "\u9fff" or c == "々")))
    strokes = {c: kanji.strokes(c) for c in chars}
    return {"strokes": {c: paths for c, paths in strokes.items() if paths}}


@router.get("/stats")
def get_stats():
    now = time.time()
    today = _start_of_today()
    with connect() as conn:
        per_script = {}
        for script in kana.SCRIPTS:
            rows = conn.execute(
                f"SELECT state, stability, {srs.streak_sql('kana')} FROM kana_cards c WHERE script = ?", (script,)
            ).fetchall()
            counts = {"learning": 0, "known": 0, "mastered": 0}
            for r in rows:
                counts[srs.status(r["state"], r["stability"], r["streak"])] += 1
            total = sum(len(g["items"]) for g in kana.groups(script))
            per_script[script] = {**counts, "unlocked": len(rows), "total": total}

        # Due counts cover everything in the Review tab: kana, words (both ways), mistakes and kanji.
        start_new_cards(conn)
        now = time.time()  # after them: they're due from the moment they're added
        due_count = conn.execute(
            """SELECT (SELECT COUNT(*) FROM kana_cards WHERE due_ts <= :now)
                    + (SELECT COUNT(*) FROM deck_cards WHERE NOT suspended AND due_ts <= :now)
                    + (SELECT COUNT(*) FROM kanji_cards WHERE due_ts <= :now)""", {"now": now}
        ).fetchone()[0]
        due_next_day = conn.execute(
            """SELECT (SELECT COUNT(*) FROM kana_cards WHERE due_ts <= :day)
                    + (SELECT COUNT(*) FROM deck_cards WHERE NOT suspended AND due_ts <= :day)
                    + (SELECT COUNT(*) FROM kanji_cards WHERE due_ts <= :day)""", {"day": now + 86400}
        ).fetchone()[0]
        next_due = conn.execute(
            """SELECT MIN(t) FROM (SELECT MIN(due_ts) AS t FROM kana_cards WHERE due_ts > :now
                                  UNION ALL SELECT MIN(due_ts) FROM deck_cards WHERE NOT suspended AND due_ts > :now
                                  UNION ALL SELECT MIN(due_ts) FROM kanji_cards WHERE due_ts > :now)""",
            {"now": now},
        ).fetchone()[0]
        reviews_today, correct_today = conn.execute(
            "SELECT COUNT(*), COALESCE(SUM(correct), 0) FROM kana_reviews WHERE reviewed_at >= ?",
            (today,),
        ).fetchone()
        review_days = [
            r[0] for r in conn.execute(
                """SELECT DISTINCT date(reviewed_at, 'unixepoch', 'localtime') AS d FROM (
                       SELECT reviewed_at FROM kana_reviews
                       UNION ALL SELECT reviewed_at FROM deck_reviews
                       UNION ALL SELECT reviewed_at FROM kanji_reviews)
                   ORDER BY d DESC"""
            ).fetchall()
        ]
        words = conn.execute("SELECT COUNT(*) FROM vocab").fetchone()[0]

    return {
        "scripts": per_script,
        "due_count": due_count,
        "due_next_day": due_next_day,  # due now or within 24 hours
        "next_due": next_due,
        "reviews_today": reviews_today,
        "accuracy_today": round(correct_today / reviews_today, 3) if reviews_today else None,
        "streak_days": _streak(review_days),
        "streak_best": _best_streak(review_days),
        "words": words,
    }


def _best_streak(days_desc: list[str]) -> int:
    """The longest run of consecutive days with a review, ever."""
    days = sorted(date.fromisoformat(d) for d in days_desc)
    best = run = 0
    for i, day in enumerate(days):
        run = run + 1 if i and day - days[i - 1] == timedelta(days=1) else 1
        best = max(best, run)
    return best


def _streak(days_desc: list[str]) -> int:
    """Consecutive days with at least one review, ending today or yesterday."""
    if not days_desc:
        return 0
    seen = {date.fromisoformat(d) for d in days_desc}
    day = date.today()
    if day not in seen:
        day -= timedelta(days=1)
    streak = 0
    while day in seen:
        streak += 1
        day -= timedelta(days=1)
    return streak
