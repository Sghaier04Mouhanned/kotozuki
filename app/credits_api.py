"""The Credits page: what the app is built on (app/credits.py) and the voices it speaks with."""

import httpx
from fastapi import APIRouter

from . import credits, db, tts, tts_api

router = APIRouter(prefix="/api/credits", tags=["credits"])


@router.get("")
async def get_credits():
    speaker = tts_api._settings()[0] if db.has_database() else None
    selected = None
    if speaker is not None:
        try:
            if await tts.running():
                selected = next((v["name"] for v in await tts.speakers() if v["id"] == speaker), None)
        except httpx.HTTPError:
            pass
    return {"intro": credits.INTRO, "licence": credits.LICENCE, "source": credits.SOURCE, "sections": credits.SECTIONS,
            "voices": credits.voice_names(selected)}
