"""The landing page for signed-out visitors on the website: how much there is to study, and what
the plans give and cost (app/membership.py), so the page never disagrees with the limits.

    GET /api/welcome    public: no sign-in needed
"""

from __future__ import annotations

from functools import lru_cache

from fastapi import APIRouter

from . import billing, credits, kanji, lessons, listening, membership, reading, talk, words

router = APIRouter(prefix="/api/welcome", tags=["welcome"])


@lru_cache(maxsize=1)
def counts() -> dict[str, int]:
    """Fixed content only, so it is counted once per process."""
    return {"lessons": len(lessons.LESSONS), "words": len(words.all_words()),
            "kanji": len(kanji.all_kanji()) if kanji.available() else 0,
            "reading": len(reading.PASSAGES), "listening": len(listening.ITEMS),
            "scenes": len(talk.SCENARIOS)}


@router.get("")
def welcome():
    return {"counts": counts(), "plans": membership.PLANS, "prices": membership.PRICES, "source": credits.SOURCE,
            "checkout": billing.enabled()}
