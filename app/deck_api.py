"""Dictionary lookups, the learner's saved words and mistakes, and their reviews."""

import time
from datetime import date

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import checks, dictionary, furigana, lessons, sentence_cards, srs, words
from .db import connect
from .srs import Rating

router = APIRouter(prefix="/api", tags=["deck"])

_RATINGS = {"again": Rating.Again, "hard": Rating.Hard, "good": Rating.Good, "easy": Rating.Easy}


def _has_kanji(text: str) -> bool:
    return any("㐀" <= c <= "鿿" or c == "々" for c in text)


# ---------- dictionary ----------

@router.get("/dict/lookup")
def dict_lookup(q: str, k: str | None = None, next: str = "", p: str | None = None):
    """Look up a clicked word. `next` holds the following words' text so that
    図書 + 館 can be found as 図書館; the longest match wins."""
    if not dictionary.available():
        return {"available": False, "entries": []}
    q, nxt = q[:30], next[:30]
    entries, matched = [], q
    for n in range(len(nxt), 0, -1):
        candidate = q + nxt[:n]
        entries = dictionary.lookup(candidate)
        if entries:
            matched = candidate
            break
    if not entries:
        entries = dictionary.lookup(q, k, pos=p)

    with connect() as conn:
        saved = {r["entry_id"] for r in conn.execute("SELECT entry_id FROM vocab WHERE entry_id IS NOT NULL")}
    return {
        "available": True,
        "matched": matched,
        "entries": [{**e, "senses": e["senses"][:5], "saved": e["id"] in saved, "jlpt": words.level_of_entry(e["id"])}
                    for e in entries[:3]],
    }


# ---------- vocab ----------

class SaveWord(BaseModel):
    entry_id: int
    word: str = Field(max_length=50)       # the form the learner clicked, e.g. 日本人
    source: str = "chat"


def add_card(conn, kind: str, ref_id: int) -> None:
    row = srs.to_row(srs.new_card())
    conn.execute(
        """INSERT OR IGNORE INTO deck_cards (kind, ref_id, state, stability, due_ts, fsrs, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (kind, ref_id, row["state"], row["stability"], row["due_ts"], row["fsrs"], time.time()),
    )


@router.post("/vocab")
def save_word(body: SaveWord):
    e = dictionary.entry(body.entry_id)
    if e is None:
        raise HTTPException(404, "dictionary entry not found")
    # Prefer the spelling that was clicked; fall back to the entry's main form.
    forms = e["kanji"] + e["readings"]
    word = body.word if body.word in forms else forms[0]
    reading = e["readings"][0]
    with connect() as conn:
        conn.execute(
            """INSERT OR IGNORE INTO vocab (entry_id, word, reading, meaning, source, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (e["id"], word, reading, dictionary.short_meaning(e), body.source, time.time()),
        )
        vocab_id = conn.execute("SELECT id FROM vocab WHERE word = ? AND reading = ?",
                                (word, reading)).fetchone()["id"]
        add_card(conn, "vocab", vocab_id)
    return {"id": vocab_id, "word": word, "reading": reading}


@router.get("/vocab")
def list_vocab():
    with connect() as conn:
        rows = conn.execute(
            f"""SELECT v.*, c.id AS card_id, c.state, c.stability, c.due_ts, c.suspended, {srs.streak_sql("deck")} FROM vocab v
               LEFT JOIN deck_cards c ON c.kind = 'vocab' AND c.ref_id = v.id
               ORDER BY v.created_at DESC"""
        ).fetchall()
    return {"words": [{**dict(r), "suspended": bool(r["suspended"]), "status": srs.status(r["state"], r["stability"], r["streak"])}
                      for r in rows]}


@router.get("/vocab/{vocab_id}")
def vocab_detail(vocab_id: int):
    """One saved word for the Notebook: its level and an example, its kanji, and how its reviews
    went (both its cards: the meaning and, once known, the word from its meaning)."""
    with connect() as conn:
        row = conn.execute(
            f"""SELECT v.*, c.id AS card_id, c.state, c.stability, c.due_ts, c.suspended, {srs.streak_sql("deck")} FROM vocab v
               LEFT JOIN deck_cards c ON c.kind = 'vocab' AND c.ref_id = v.id WHERE v.id = ?""", (vocab_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "word not found")
        reviews, right = conn.execute(
            """SELECT COUNT(*), COALESCE(SUM(r.rating > 1), 0) FROM deck_reviews r JOIN deck_cards c ON c.id = r.card_id
               WHERE c.kind IN ('vocab', 'recall') AND c.ref_id = ?""", (vocab_id,)).fetchone()
    return {**dict(row), "suspended": bool(row["suspended"]), "status": srs.status(row["state"], row["stability"], row["streak"]),
            **_word_context(row["word"], row["reading"], row["entry_id"]),
            "kanji": [ch for ch in row["word"] if _has_kanji(ch)], "reviews": reviews, "right": right}


@router.delete("/vocab/{vocab_id}")
def delete_vocab(vocab_id: int):
    with connect() as conn:
        conn.execute("DELETE FROM deck_cards WHERE kind IN ('vocab', 'recall') AND ref_id = ?", (vocab_id,))
        conn.execute("DELETE FROM vocab WHERE id = ?", (vocab_id,))
    return {"ok": True}


class EditWord(BaseModel):
    meaning: str = Field(max_length=300)


@router.patch("/vocab/{vocab_id}")
def edit_word(vocab_id: int, body: EditWord):
    """Change a saved word's meaning, as its cards show it (the dictionary's can be long, or not the
    sense you meant). Its schedule doesn't change."""
    meaning = " ".join(body.meaning.split())
    if not meaning:
        raise HTTPException(422, "the meaning can't be empty")
    with connect() as conn:
        if conn.execute("UPDATE vocab SET meaning = ? WHERE id = ?", (meaning, vocab_id)).rowcount == 0:
            raise HTTPException(404, "word not found")
    return {"id": vocab_id, "meaning": meaning}


# ---------- mistakes ----------

def clean_mistakes(mistakes: list[dict]) -> list[dict]:
    """The corrections worth keeping: something wrong and a right version that differs by more than
    punctuation and spaces, and by more than romaji written again in Japanese script, trimmed."""
    out = []
    for m in mistakes:
        if not isinstance(m, dict):
            continue
        wrong, correct = (str(m.get(k) or "").strip()[:300] for k in ("wrong", "correct"))
        if (wrong and correct and checks.NOT_A_FIX.sub("", wrong) != checks.NOT_A_FIX.sub("", correct)
                and not checks.transcribed(wrong, correct)):
            out.append({"wrong": wrong, "correct": correct, "note": str(m.get("note", "")).strip()[:300]})
    return out


def save_mistakes(conn, chat_id: int, mistakes: list[dict], message_id: int | None = None) -> int:
    """Called by the chat when Sensei corrects the learner; message_id is the reply that corrected."""
    saved = 0
    for m in clean_mistakes(mistakes):
        cur = conn.execute(
            "INSERT INTO mistakes (chat_id, message_id, wrong, correct, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (chat_id, message_id, m["wrong"], m["correct"], m["note"], time.time()),
        )
        add_card(conn, "mistake", cur.lastrowid)
        saved += 1
    return saved


@router.get("/mistakes")
def list_mistakes():
    with connect() as conn:
        rows = conn.execute(
            f"""SELECT m.*, c.id AS card_id, c.state, c.stability, c.suspended, {srs.streak_sql("deck")} FROM mistakes m
               LEFT JOIN deck_cards c ON c.kind = 'mistake' AND c.ref_id = m.id
               ORDER BY m.created_at DESC"""
        ).fetchall()
    return {"mistakes": [{**dict(r), "suspended": bool(r["suspended"]), "status": srs.status(r["state"], r["stability"], r["streak"])}
                         for r in rows]}


@router.delete("/mistakes/{mistake_id}")
def delete_mistake(mistake_id: int):
    with connect() as conn:
        conn.execute("DELETE FROM deck_cards WHERE kind = 'mistake' AND ref_id = ?", (mistake_id,))
        conn.execute("DELETE FROM mistakes WHERE id = ?", (mistake_id,))
    return {"ok": True}


class EditMistake(BaseModel):
    correct: str = Field(max_length=300)
    note: str = Field(default="", max_length=500)


@router.patch("/mistakes/{mistake_id}")
def edit_mistake(mistake_id: int, body: EditMistake):
    """Change Sensei's version of a correction, or its note: Sensei can be wrong, and a teacher or
    a native speaker may say it better. Its schedule doesn't change."""
    correct, note = body.correct.strip(), body.note.strip()
    if not correct:
        raise HTTPException(422, "the corrected version can't be empty")
    with connect() as conn:
        row = conn.execute("SELECT wrong FROM mistakes WHERE id = ?", (mistake_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "mistake not found")
        if checks.NOT_A_FIX.sub("", correct) == checks.NOT_A_FIX.sub("", row["wrong"]):
            raise HTTPException(422, "that's what you wrote: if it was right, remove the card instead")
        conn.execute("UPDATE mistakes SET correct = ?, note = ? WHERE id = ?", (correct, note, mistake_id))
    return {"id": mistake_id, "correct": correct, "note": note}


# ---------- reviews ----------

def due_count(conn, now: float | None = None) -> int:
    return conn.execute("SELECT COUNT(*) FROM deck_cards WHERE NOT suspended AND due_ts <= ?",
                        (now or time.time(),)).fetchone()[0]


# A word is asked the other way (its meaning, for the word) once its meaning card is known: in the
# review state and remembered for this many days. At most RECALL_PER_DAY such cards start each day,
# so words known long ago don't all arrive at once; none start while more than RECALL_BACKLOG cards
# are due (after days away, catching up comes first).
RECALL_AFTER_DAYS = 3
RECALL_PER_DAY = 10
RECALL_BACKLOG = 30


def add_recall_cards(conn) -> int:
    """Start today's recall cards; returns how many were added."""
    if due_count(conn) > RECALL_BACKLOG:
        return 0
    today = time.mktime(date.today().timetuple())
    started = conn.execute("SELECT COUNT(*) FROM deck_cards WHERE kind = 'recall' AND created_at >= ?",
                           (today,)).fetchone()[0]
    if started >= RECALL_PER_DAY:
        return 0
    ready = conn.execute(
        """SELECT c.ref_id FROM deck_cards c JOIN vocab v ON v.id = c.ref_id
           WHERE c.kind = 'vocab' AND NOT c.suspended AND c.state = ? AND c.stability >= ?
             AND NOT EXISTS (SELECT 1 FROM deck_cards r WHERE r.kind = 'recall' AND r.ref_id = c.ref_id)
           ORDER BY c.created_at, c.id LIMIT ?""",
        (int(srs.State.Review), RECALL_AFTER_DAYS, RECALL_PER_DAY - started)).fetchall()
    for r in ready:
        add_card(conn, "recall", r["ref_id"])
    return len(ready)


# The example sentences of finished lessons become sentence cards, in lesson order, at most
# SENTENCES_PER_DAY sentences a day (each a listening card, and a grammar card when it has a part
# to leave out), and none while there's a backlog.
SENTENCES_PER_DAY = 5


def add_sentence_cards(conn) -> int:
    """Start today's sentence cards; returns how many sentences were added."""
    if due_count(conn) > RECALL_BACKLOG:
        return 0
    today = time.mktime(date.today().timetuple())
    left = SENTENCES_PER_DAY - conn.execute("SELECT COUNT(*) FROM sentences WHERE created_at >= ?",
                                            (today,)).fetchone()[0]
    done = {r[0] for r in conn.execute("SELECT lesson_id FROM lesson_progress WHERE status = 'done'")}
    if left <= 0 or not done:
        return 0
    have = {(r[0], r[1]) for r in conn.execute("SELECT lesson_id, idx FROM sentences")}
    added = 0
    for lesson in lessons.LESSONS:
        if lesson["id"] not in done:
            continue
        focus = sentence_cards.lesson_focus(lesson)
        for idx, ex in enumerate(lesson["examples"]):
            if (lesson["id"], idx) in have:
                continue
            if added == left:
                return added
            sentence_id = conn.execute(
                """INSERT INTO sentences (lesson_id, idx, jp, kana, romaji, en, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (lesson["id"], idx, ex["jp"], ex["kana"], ex["romaji"], ex["en"], time.time())).lastrowid
            add_card(conn, "listen", sentence_id)
            if sentence_cards.blank(furigana.annotate(ex["jp"]), focus):
                add_card(conn, "grammar", sentence_id)
            added += 1
    return added


def start_new_cards(conn) -> None:
    """Today's new cards that start on their own: recall cards and sentence cards."""
    add_recall_cards(conn)
    add_sentence_cards(conn)


# What the Review page may ask for alone: saved words (both ways) or corrections; a JLPT level
# means that level's words.
_ONLY = {None: ("vocab", "recall", "mistake", "listen", "grammar"), "words": ("vocab", "recall"),
         "mistakes": ("mistake",), "sentences": ("listen", "grammar")}
LEVELS = ("N5", "N4", "N3", "N2", "N1")


def _level(r) -> str | None:
    w = words.match(r["word"], r["reading"], r["entry_id"]) if r["word"] else None
    return w["level"] if w else None


@router.get("/deck/review")
def deck_review(limit: int = 50, only: str | None = None, level: str | None = None):
    """Due word, correction and sentence cards, the likeliest to be remembered first; paused ones
    never. `only=words`, `mistakes` or `sentences` asks for one kind, `level=N5` (...N1) for one
    level's words."""
    if only not in _ONLY or (level is not None and level not in LEVELS):
        raise HTTPException(400, f"only is words, mistakes or sentences; level one of {list(LEVELS)}")
    kinds = _ONLY["words" if level else only]
    with connect() as conn:
        start_new_cards(conn)
        now = time.time()  # after them: they're due from the moment they're added
        rows = conn.execute(
            f"""SELECT c.id, c.kind, c.ref_id, c.fsrs, c.due_ts,
                       v.word, v.reading, v.meaning, v.entry_id,
                       m.wrong, m.correct, m.note,
                       s.lesson_id, s.jp, s.kana, s.romaji, s.en
                FROM deck_cards c
                LEFT JOIN vocab v ON c.kind IN ('vocab', 'recall') AND v.id = c.ref_id
                LEFT JOIN mistakes m ON c.kind = 'mistake' AND m.id = c.ref_id
                LEFT JOIN sentences s ON c.kind IN ('listen', 'grammar') AND s.id = c.ref_id
                WHERE NOT c.suspended AND c.kind IN ({','.join('?' * len(kinds))})""",
            kinds,
        ).fetchall()
    if level:
        rows = [r for r in rows if _level(r) == level]
    due = [r for r in rows if r["due_ts"] <= now]
    count = len(due)
    next_due = min((r["due_ts"] for r in rows if r["due_ts"] > now), default=None)
    rows = srs.most_remembered_first(due, limit)

    cards = []
    for r in rows:
        after = {"after": srs.intervals(r["fsrs"])}  # what each grade would do, for its button
        if r["kind"] == "vocab" and r["word"]:
            cards.append({"id": r["id"], "kind": "vocab", "word": r["word"], "reading": r["reading"],
                          "meaning": r["meaning"], "ask_reading": _has_kanji(r["word"]),
                          **_word_context(r["word"], r["reading"], r["entry_id"]), **after})
        elif r["kind"] == "recall" and r["word"]:
            context = _word_context(r["word"], r["reading"], r["entry_id"])
            example = context["example"]
            # The example sentence with the word left out, when it holds the word as written: it
            # tells apart words with the same meaning (家 and うち are both "house").
            cloze = (furigana.annotate(example["jp"].replace(r["word"], "＿＿", 1))
                     if example and r["word"] in example["jp"] else None)
            cards.append({"id": r["id"], "kind": "recall", "word": r["word"], "reading": r["reading"],
                          "meaning": r["meaning"], **context, "cloze": cloze, **after})
        elif r["kind"] == "mistake" and r["wrong"]:
            cards.append({"id": r["id"], "kind": "mistake", "wrong": r["wrong"],
                          "correct": r["correct"], "note": r["note"], **after})
        elif r["kind"] in ("listen", "grammar") and r["jp"]:
            lesson = lessons.get(r["lesson_id"])
            segments = furigana.annotate(r["jp"])
            card = {"id": r["id"], "kind": r["kind"], "jp": r["jp"], "kana": r["kana"], "romaji": r["romaji"],
                    "en": r["en"], "segments": segments, "lesson": lesson and f"{lessons.label(lesson)}: {lesson['title']}",
                    **after}
            if r["kind"] == "grammar":
                b = sentence_cards.blank(segments, sentence_cards.lesson_focus(lesson))
                if b is None:  # the sentence was split differently since: nothing to leave out
                    continue
                card |= {"blanked": sentence_cards.blanked(segments, b), "blank": b["kind"]}
            cards.append(card)
    return {"cards": cards, "due_count": count, "next_due": next_due}


def _word_context(word: str, reading: str, entry_id: int | None) -> dict:
    """The JLPT level and one example sentence, shown with a word's answer."""
    w = words.match(word, reading, entry_id)
    if w is None:
        return {"level": None, "example": None}
    found = words.examples(w, 1)
    example = {**found[0], "segments": furigana.annotate(found[0]["jp"])} if found else None
    return {"level": w["level"], "example": example}


class ReadingCheck(BaseModel):
    reading: str = Field(max_length=50)
    answer: str = Field(max_length=50)
    word: str = Field(default="", max_length=50)  # the word as written, also a right answer


@router.post("/deck/check-reading")
def check_reading(body: ReadingCheck):
    return {"correct": checks.reading_answer(body.reading, body.answer, body.word)}


class CorrectionCheck(BaseModel):
    card_id: int
    answer: str = Field(max_length=300)


@router.post("/deck/check-correction")
def check_correction(body: CorrectionCheck):
    """The learner's own fix of a mistake card against Sensei's, or what they heard on a listening
    card against the sentence: "same", "same sounds" or "different" (a fix may still be right, said
    another way), and where they differ (against the sentence's kana when they typed kana)."""
    with connect() as conn:
        row = conn.execute("""SELECT c.kind, m.correct, s.jp, s.kana FROM deck_cards c
                              LEFT JOIN mistakes m ON c.kind = 'mistake' AND m.id = c.ref_id
                              LEFT JOIN sentences s ON c.kind = 'listen' AND s.id = c.ref_id
                              WHERE c.id = ? AND c.kind IN ('mistake', 'listen')""", (body.card_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "card not found")
    if row["kind"] == "mistake":
        return {"verdict": checks.same_sentence(body.answer, row["correct"]),
                "diff": checks.sentence_diff(body.answer, row["correct"])}
    heard = row["jp"] if any("㐀" <= ch <= "鿿" or ch == "々" for ch in body.answer) else row["kana"]
    return {"verdict": checks.same_sentence(body.answer, row["jp"]), "diff": checks.sentence_diff(body.answer, heard)}


class BlankCheck(BaseModel):
    card_id: int
    answer: str = Field(max_length=30)


@router.post("/deck/check-blank")
def check_blank(body: BlankCheck):
    """A grammar card's typed answer (kana or romaji): {correct, fits (another particle that fits
    there too), answer (what the sentence has)}."""
    with connect() as conn:
        row = conn.execute("""SELECT s.jp, s.lesson_id FROM deck_cards c JOIN sentences s ON s.id = c.ref_id
                              WHERE c.id = ? AND c.kind = 'grammar'""", (body.card_id,)).fetchone()
    b = row and sentence_cards.blank(furigana.annotate(row["jp"]),
                                     sentence_cards.lesson_focus(lessons.get(row["lesson_id"])))
    if not b:
        raise HTTPException(404, "card not found")
    return sentence_cards.check(b["answer"], body.answer)


class DeckAnswer(BaseModel):
    card_id: int
    rating: str
    elapsed_ms: int | None = Field(default=None, ge=0)


@router.post("/deck/review")
def deck_answer(ans: DeckAnswer):
    rating = _RATINGS.get(ans.rating)
    if rating is None:
        raise HTTPException(400, f"rating must be one of {list(_RATINGS)}")
    with connect() as conn:
        row = conn.execute("SELECT id, state, stability, due_ts, fsrs FROM deck_cards WHERE id = ?",
                           (ans.card_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "card not found")
        new = srs.to_row(srs.review(row["fsrs"], rating, ans.elapsed_ms))
        conn.execute(
            "UPDATE deck_cards SET state = ?, stability = ?, due_ts = ?, fsrs = ? WHERE id = ?",
            (new["state"], new["stability"], new["due_ts"], new["fsrs"], row["id"]),
        )
        review_id = conn.execute(
            "INSERT INTO deck_reviews (card_id, rating, elapsed_ms, reviewed_at, before) VALUES (?, ?, ?, ?, ?)",
            (row["id"], int(rating), ans.elapsed_ms, time.time(), srs.snapshot(row)),
        ).lastrowid
    return {"next_due": new["due_ts"], "review_id": review_id}


# The review tables behind each kind of card, for undo (fixed names: never taken from the request).
_REVIEW_TABLES = {"kana": ("kana_cards", "kana_reviews"), "deck": ("deck_cards", "deck_reviews"),
                  "kanji": ("kanji_cards", "kanji_reviews")}


class Undo(BaseModel):
    kind: str
    review_id: int


@router.post("/review/undo")
def undo_review(body: Undo):
    """Take back the last answer to a card (pressed the wrong grade, or a typo in a kana): the card's
    schedule goes back to what it was, and the review no longer counts."""
    tables = _REVIEW_TABLES.get(body.kind)
    if tables is None:
        raise HTTPException(400, f"kind must be one of {list(_REVIEW_TABLES)}")
    with connect() as conn:
        card_id = srs.undo(conn, *tables, body.review_id)
    if card_id is None:
        raise HTTPException(409, "this answer can't be undone any more")
    return {"card_id": card_id}


# ---------- card care: pause, start again ----------

# The cards that review the same thing: both of a word, the one of a correction, both of a sentence.
_ITEM_KINDS = {"vocab": ("vocab", "recall"), "recall": ("vocab", "recall"), "mistake": ("mistake",),
               "listen": ("listen", "grammar"), "grammar": ("listen", "grammar")}


def _item(conn, card_id: int) -> tuple[tuple[str, ...], int]:
    """What a card reviews: the kinds of its item's cards, and their ref_id."""
    row = conn.execute("SELECT kind, ref_id FROM deck_cards WHERE id = ?", (card_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "card not found")
    return _ITEM_KINDS[row["kind"]], row["ref_id"]


def _in(kinds: tuple[str, ...]) -> str:
    return f"kind IN ({','.join('?' * len(kinds))})"


class Suspend(BaseModel):
    card_id: int
    suspended: bool = True


@router.post("/deck/suspend")
def suspend_card(body: Suspend):
    """Pause a word or a sentence (both its cards) or a correction: it no longer comes up, until it is
    resumed with its schedule as it was (due at once if its day has passed meanwhile)."""
    with connect() as conn:
        kinds, ref_id = _item(conn, body.card_id)
        changed = conn.execute(f"UPDATE deck_cards SET suspended = ? WHERE ref_id = ? AND {_in(kinds)}",
                               (int(body.suspended), ref_id, *kinds)).rowcount
    return {"cards": changed, "suspended": body.suspended}


class CardRef(BaseModel):
    card_id: int


@router.post("/deck/reset")
def reset_card(body: CardRef):
    """Learn a word, a correction or a sentence again from the start: new cards, due now, and no
    longer paused. A word's recall card goes (with its reviews): it starts again once the word is
    known again. The cards' own past reviews stay in the statistics."""
    new = srs.to_row(srs.new_card())
    with connect() as conn:
        kinds, ref_id = _item(conn, body.card_id)
        if "recall" in kinds:
            conn.execute("DELETE FROM deck_cards WHERE kind = 'recall' AND ref_id = ?", (ref_id,))
            kinds = ("vocab",)
        conn.execute(f"""UPDATE deck_cards SET state = ?, stability = ?, due_ts = ?, fsrs = ?, suspended = 0
                         WHERE ref_id = ? AND {_in(kinds)}""",
                     (new["state"], new["stability"], new["due_ts"], new["fsrs"], ref_id, *kinds))
        # an answer from before can't be undone over it any more
        conn.execute(f"""UPDATE deck_reviews SET before = NULL
                         WHERE card_id IN (SELECT id FROM deck_cards WHERE ref_id = ? AND {_in(kinds)})""",
                     (ref_id, *kinds))
    return {"due_ts": new["due_ts"]}


@router.get("/sentences")
def list_sentences():
    """The sentences in the reviews (from finished lessons), newest first, for the Notebook."""
    with connect() as conn:
        rows = conn.execute(
            f"""SELECT s.*, c.id AS card_id, c.state, c.stability, c.suspended, {srs.streak_sql("deck")} FROM sentences s
               JOIN deck_cards c ON c.kind = 'listen' AND c.ref_id = s.id
               ORDER BY s.created_at DESC, s.id DESC""").fetchall()
    out = []
    for r in rows:
        lesson = lessons.get(r["lesson_id"])
        out.append({"id": r["id"], "card_id": r["card_id"], "jp": r["jp"], "romaji": r["romaji"], "en": r["en"],
                    "lesson": lesson and f"{lessons.label(lesson)}: {lesson['title']}",
                    "suspended": bool(r["suspended"]), "status": srs.status(r["state"], r["stability"], r["streak"])})
    return {"sentences": out}
