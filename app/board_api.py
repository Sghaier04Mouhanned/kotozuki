"""Sensei's whiteboard (app/board.py): ask a question, get a checked board to play."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import board, limits, llm, usage
from .db import connect

router = APIRouter(prefix="/api", tags=["board"])


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=board.MAX_QUESTION)


@router.post("/board", dependencies=[limits.limit("sensei"), usage.daily_cap("sensei")])
async def ask(body: Question):
    """One board counts as one Sensei reply on the website (usage feature "board")."""
    if not body.question.strip():
        raise HTTPException(400, "Ask a question first.")
    with connect() as conn:
        messages = board.prompt(conn, body.question)
    try:
        return await board.write(messages)
    except llm.LLMError as err:
        raise HTTPException(502, str(err)) from err
    except board.BoardError as err:
        raise HTTPException(502, str(err)) from err
