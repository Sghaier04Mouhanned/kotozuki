"""Sensei's whiteboard (app/board.py): ask a question, get a checked board to play; the sample
boards anyone can play; boards the learner saved to their notebook."""

import json
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from . import board, disconnect, limits, llm, usage
from .db import connect

router = APIRouter(prefix="/api", tags=["board"])

MAX_SAVED = 200


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=board.MAX_QUESTION)


# On the website, boards are part of Plus (the "board" allowance) and each is a Sensei reply too.
@router.post("/board", dependencies=[limits.limit("sensei"), usage.daily_cap("board"), usage.daily_cap("sensei")])
async def ask(body: Question, request: Request):
    """One board counts as one Sensei reply on the website (usage feature "board"). Stopped from
    the page, the board stops being written."""
    if not body.question.strip():
        raise HTTPException(400, "Ask a question first.")
    with connect() as conn:
        messages = board.prompt(conn, body.question)
    try:
        return await disconnect.unless_gone(request, board.write(messages))
    except llm.LLMError as err:
        raise HTTPException(502, str(err)) from err
    except board.BoardError as err:
        raise HTTPException(502, str(err)) from err


@router.get("/board/samples")
async def samples():
    """The sample boards, ready to play: public on the website (the landing page shows them)."""
    return {"samples": await board.samples()}


# ---------- saved boards ----------

class Saved(BaseModel):
    question: str = Field(min_length=1, max_length=board.MAX_QUESTION)
    board: dict


@router.get("/boards")
def saved_boards():
    with connect() as conn:
        rows = conn.execute("SELECT id, question, title, created_at FROM boards ORDER BY created_at DESC").fetchall()
    return {"boards": [dict(r) for r in rows]}


@router.post("/boards")
def save_board(body: Saved):
    """Keeps a board the learner was shown: checked again, so only a real board is stored."""
    checked, problems = board.check(body.board)
    if problems or not board.drawable(checked):
        raise HTTPException(400, "That isn't a board the app can save.")
    with connect() as conn:
        if conn.execute("SELECT COUNT(*) FROM boards").fetchone()[0] >= MAX_SAVED:
            raise HTTPException(400, f"Your notebook holds {MAX_SAVED} boards: delete some to save more.")
        cur = conn.execute("INSERT INTO boards (question, title, board, created_at) VALUES (?, ?, ?, ?)",
                           (body.question.strip(), checked["title"], json.dumps(checked, ensure_ascii=False),
                            time.time()))
    return {"id": cur.lastrowid}


@router.get("/boards/{board_id}")
async def saved_board(board_id: int):
    with connect() as conn:
        row = conn.execute("SELECT * FROM boards WHERE id = ?", (board_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "That board isn't in your notebook.")
    return {"id": row["id"], "question": row["question"], "created_at": row["created_at"],
            "board": await board.resolve(json.loads(row["board"]))}


@router.delete("/boards/{board_id}")
def delete_board(board_id: int):
    with connect() as conn:
        if not conn.execute("DELETE FROM boards WHERE id = ?", (board_id,)).rowcount:
            raise HTTPException(404, "That board isn't in your notebook.")
    return {"ok": True}
