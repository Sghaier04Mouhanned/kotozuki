"""The learner's answers about themselves, which shape Sensei (app/profile.py).

    GET /api/profile   {"profile": answers | {} (skipped) | null (never asked),
                        "ask": true when the website should ask before Sensei opens}
    PUT /api/profile   save the answers (all optional; send {} to skip the questions)
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from . import config, profile
from .db import connect

router = APIRouter(prefix="/api/profile", tags=["profile"])


class Answers(BaseModel):
    name: str = Field("", max_length=40)
    level: Literal[tuple(profile.LEVELS)] | None = None
    reasons: list[Literal[tuple(profile.REASONS)]] = Field(default_factory=list, max_length=len(profile.REASONS))
    jlpt_goal: Literal[profile.GOALS] | None = None
    interests: str = Field("", max_length=200)


@router.get("")
def get_profile():
    with connect() as conn:
        answers = profile.get(conn)
    return {"profile": answers, "ask": config.CLOUD and answers is None}


@router.put("")
def put_profile(answers: Answers):
    with connect() as conn:
        return {"profile": profile.save(conn, answers.model_dump())}
