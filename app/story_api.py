"""Daily stories (app/story.py): write one, read it with furigana, audio and romaji,
answer the questions, and put its new words into the reviews."""

import json
import random
import time

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from . import config, disconnect, furigana, limits, llm, story, usage, words
from .db import connect, get_setting, set_setting
from .edition import local_only
from .lessons_api import add_words
from .listening_api import voices
from .plan_api import _level, _start_of_today
from .reading_api import _annotate, _known_kanji
from .words_api import _ruby_parts, _save, statuses

router = APIRouter(prefix="/api/story", tags=["story"])


def _done_ids(conn) -> set[str]:
    return {r[0] for r in conn.execute("SELECT lesson_id FROM lesson_progress WHERE status = 'done'")}


def _row_or_404(conn, story_id: int):
    row = conn.execute("SELECT * FROM stories WHERE id = ?", (story_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "story not found")
    return row


def _summary(row) -> dict:
    data = json.loads(row["data"])
    return {"id": row["id"], "title": data["title"], "title_jp": data["title_jp"], "level": row["level"],
            "coverage": row["coverage"], "created_at": row["created_at"], "read_at": row["read_at"],
            "correct": row["correct"], "total": row["total"], "new_words": len(data["new_words"])}


def status(conn) -> dict:
    """Whether stories can be written yet, and today's story if there is one."""
    k = story.known(conn)
    chat = llm.PROVIDERS.get(get_setting(conn, "llm.provider", "gemini"), llm.PROVIDERS["gemini"])
    gemini_ready = llm.is_configured(llm.PROVIDERS["gemini"])
    choice = get_setting(conn, "story.writer", "gemini")
    today = conn.execute("SELECT * FROM stories WHERE created_at >= ? ORDER BY created_at DESC",
                         (_start_of_today(),)).fetchone()
    return {"known": k.count, "needed": story.MIN_KNOWN, "ready": k.count >= story.MIN_KNOWN,
            "ai": gemini_ready or llm.is_configured(chat),
            "writer": "gemini" if choice == "gemini" and gemini_ready else "chat",
            "gemini_ready": gemini_ready,
            "chat_model": get_setting(conn, "llm.model") or chat.label,
            "choose_writer": not config.CLOUD,
            "today": _summary(today) if today else None}


@router.get("")
def overview():
    with connect() as conn:
        out = status(conn)
        rows = conn.execute("SELECT * FROM stories ORDER BY created_at DESC LIMIT 60").fetchall()
    out["stories"] = [_summary(r) for r in rows]
    out["topics"] = random.sample(story.TOPICS, 6)
    return out


class NewStory(BaseModel):
    topic: str | None = Field(default=None, max_length=120)


@router.post("", dependencies=[limits.limit("story"), usage.daily_cap("story")])
async def new_story(body: NewStory, request: Request):
    """Stopped from the page (its Stop button), the story stops being written and isn't saved."""
    with connect() as conn:
        info = status(conn)
        if not info["ready"]:
            raise HTTPException(400, f"Save at least {story.MIN_KNOWN} words first ({info['known']} so far).")
        done = _done_ids(conn)
        level, _ = _level(done)
        k = story.known(conn)
        new = story.pick_new_words(level, statuses(conn))
    try:
        data = await disconnect.unless_gone(request, story.write(k, new, level, done, (body.topic or "").strip() or None))
    except llm.LLMError as err:
        raise HTTPException(502, str(err))
    except (ValueError, json.JSONDecodeError) as err:
        raise HTTPException(502, f"Sensei's story couldn't be read ({err}). Try again, or pick another model in ⚙.")
    with connect() as conn:
        cur = conn.execute("INSERT INTO stories (level, data, coverage, created_at) VALUES (?, ?, ?, ?)",
                           (level, json.dumps(data, ensure_ascii=False), data["coverage"], time.time()))
        return {"id": cur.lastrowid}


class Writer(BaseModel):
    writer: str = Field(pattern="^(gemini|chat)$")


@router.post("/writer", dependencies=[Depends(local_only)])
def set_writer(body: Writer):
    with connect() as conn:
        set_setting(conn, "story.writer", body.writer)
    return {"ok": True}


def _word_out(w: dict, saved: set[str], saved_pairs: set[tuple[str, str]]) -> dict:
    is_saved = (w["id"] in saved) if w["id"] else ((w["word"], w["reading"]) in saved_pairs)
    return {"word": w["word"], "reading": w["reading"], "meaning": w["meaning"],
            "parts": _ruby_parts(w["word"], w["reading"]), "saved": is_saved}


@router.get("/{story_id}")
async def get_story(story_id: int):
    with connect() as conn:
        row = _row_or_404(conn, story_id)
        saved = set(statuses(conn))
        saved_pairs = {(r[0], r[1]) for r in conn.execute("SELECT word, reading FROM vocab")}
    data = json.loads(row["data"])
    known_kanji = _known_kanji(row["level"])
    new_keys = {key for w in data["new_words"] + data["extra_words"] for key in words._keys(w["word"], w["reading"])}
    lines = []
    for ln in data["lines"]:
        segments = story.mark_new(_annotate(ln["jp"], known_kanji), new_keys)
        lines.append({"who": ln["who"], "name": ln["name"], "jp": ln["jp"], "en": ln["en"],
                      "segments": segments, "romaji": story.romaji(segments)})
    return {
        "id": row["id"], "title": data["title"], "title_jp": data["title_jp"], "topic": data["topic"],
        "level": row["level"], "coverage": row["coverage"], "known": data["known"], "total": data["total"],
        "model": data["model"],
        "created_at": row["created_at"], "read_at": row["read_at"], "correct": row["correct"],
        "lines": lines,
        "questions": [{"q": q["q"], "choices": q["choices"]} for q in data["questions"]],
        "new_words": [_word_out(w, saved, saved_pairs) for w in data["new_words"]],
        "extra_words": [_word_out(w, saved, saved_pairs) for w in data["extra_words"] if w["meaning"]],
        "voices": await voices(fixed=False),
    }


class Answers(BaseModel):
    answers: list[int] = Field(max_length=10)


@router.post("/{story_id}/answers")
def check_answers(story_id: int, body: Answers):
    """Check the answers (an empty list just marks a story without questions as read)."""
    with connect() as conn:
        row = _row_or_404(conn, story_id)
        questions = json.loads(row["data"])["questions"]
        if len(body.answers) != len(questions):
            raise HTTPException(400, f"expected {len(questions)} answers")
        results = [{"chosen": a, "answer": q["answer"], "correct": a == q["answer"], "why": q["why"]}
                   for a, q in zip(body.answers, questions)]
        correct = sum(r["correct"] for r in results)
        conn.execute("UPDATE stories SET read_at = ?, correct = ?, total = ? WHERE id = ?",
                     (time.time(), correct, len(results), story_id))
    return {"results": results, "correct": correct, "total": len(results)}


@router.post("/{story_id}/words")
def add_new_words(story_id: int):
    """Put the story's new words into the reviews."""
    with connect() as conn:
        data = json.loads(_row_or_404(conn, story_id)["data"])
        known_ids = set(statuses(conn))
        added = 0
        for w in data["new_words"]:
            listed = words.get(w["id"]) if w["id"] else None
            if listed and listed["id"] not in known_ids:
                _save(conn, listed)
                added += 1
        added += add_words(conn, [{"word": w["word"], "reading": furigana._to_hiragana(w["reading"]),
                                   "meaning": w["meaning"]} for w in data["extra_words"] if w["meaning"]],
                           source="story")
    return {"words_added": added}


@router.delete("/{story_id}")
def delete_story(story_id: int):
    with connect() as conn:
        _row_or_404(conn, story_id)
        conn.execute("DELETE FROM stories WHERE id = ?", (story_id,))
    return {"ok": True}
