import asyncio
import logging
import time

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from starlette.concurrency import run_in_threadpool
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import audio, config, edition, english_voice, limits, reply_voice, tts, usage
from .db import connect, get_setting, set_setting

router = APIRouter(prefix="/api/tts", tags=["tts"])
log = logging.getLogger("kotozuki.tts")


def _english_voice() -> str:
    with connect() as conn:
        voice = get_setting(conn, "tts.en_voice")
    return voice if voice in english_voice.VOICES else english_voice.DEFAULT_VOICE


def _settings() -> tuple[int | None, float]:
    with connect() as conn:
        speaker = get_setting(conn, "tts.speaker")
        speed = get_setting(conn, "tts.speed", "1.0")
    return (int(speaker) if speaker else None), float(speed)


@router.get("/status")
async def status():
    speaker, speed = _settings()
    running = await tts.running()
    name = None
    if running:
        try:
            if speaker is None:
                speaker = await tts.default_speaker()
            name = next((f"{v['name']} ({v['style']})" for v in await tts.speakers() if v["id"] == speaker), None)
        except httpx.HTTPError:
            running = False
    # prerendered: fixed content (lessons, listening, words...) plays even without the engine
    # english: Sensei's English made here (Kokoro) instead of the browser's voice
    if english_voice.installed():  # pages ask for this first: get the model ready meanwhile
        asyncio.get_running_loop().run_in_executor(None, english_voice.warm_up)
    english = {"available": english_voice.installed(), "voice": _english_voice(),
               "voices": [{"id": k, "name": v} for k, v in english_voice.VOICES.items()]}
    return {"installed": tts.installed(), "running": running, "prerendered": audio.available(),
            "speaker": speaker, "speaker_name": name, "speed": speed, "english": english}


@router.get("/speakers")
async def speakers():
    try:
        return {"speakers": await tts.speakers()}
    except httpx.HTTPError as err:
        raise HTTPException(503, "The VOICEVOX engine isn't running.") from err


class TTSSettings(BaseModel):
    speaker: int
    speed: float = Field(default=1.0, ge=0.5, le=1.5)


@router.put("/settings")
def save_settings(body: TTSSettings):
    with connect() as conn:
        set_setting(conn, "tts.speaker", str(body.speaker))
        set_setting(conn, "tts.speed", f"{body.speed:.2f}")
    return {"ok": True}


class EnglishVoice(BaseModel):
    voice: str


@router.put("/english")
def save_english_voice(body: EnglishVoice):
    if body.voice not in english_voice.VOICES:
        raise HTTPException(400, f"voice must be one of {list(english_voice.VOICES)}")
    with connect() as conn:
        set_setting(conn, "tts.en_voice", body.voice)
    return {"ok": True}


@router.get("/en")
async def speak_english(request: Request, text: str, voice: str | None = None,
                        speed: float = Query(1.0, ge=0.5, le=1.5)):
    """Sensei's English, said by Kokoro (WAV); 503 when it isn't installed (the page uses the browser's voice)."""
    text = text.strip()
    if not text or len(text) > 300:
        raise HTTPException(400, "text must be 1-300 characters")
    if not english_voice.installed():
        raise HTTPException(503, "The English voice isn't installed.")
    voice = voice if voice in english_voice.VOICES else _english_voice()
    if not english_voice.is_cached(text, voice, speed):  # like Japanese: only new audio counts
        limits.enforce("voice", request)
    sound = await run_in_threadpool(english_voice.synthesize, text, voice, speed)
    return Response(sound, media_type="audio/wav", headers={"Cache-Control": "max-age=86400"})


# ---------- a reply read by Sensei's bilingual voice (app/reply_voice.py) ----------

def _reply_parts(message_id: int) -> list[str]:
    with connect() as conn:
        row = conn.execute("SELECT content FROM chat_messages WHERE id = ? AND role = 'assistant'",
                           (message_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "reply not found")
    return reply_voice.parts(row["content"])


def _may_record() -> bool:
    """New recordings: locally whenever the voice is available; on the website, while the
    learner's plan has some of today's allowance left (free learners hear the app's voices)."""
    if not reply_voice.available():
        return False
    user = edition.current_user() if config.CLOUD else None
    if user is None:
        return not config.CLOUD
    left = usage.allowance(user)
    return left["listen"]["used"] < left["listen"]["limit"] and left["tokens"]["used"] < left["tokens"]["limit"]


@router.get("/reply/{message_id}")
def reply_plan(message_id: int):
    """How the page reads this reply: {"voice": "bilingual" | "app", "parts": [text, ...]}; with
    "bilingual" it asks for each part's recording, with "app" it reads the text with its own voices."""
    parts = _reply_parts(message_id)
    bilingual = parts and (_may_record() or all(reply_voice.is_cached(p) for p in parts))
    return {"voice": "bilingual" if bilingual else "app", "parts": parts}


@router.get("/reply/{message_id}/{part}")
async def reply_part(request: Request, message_id: int, part: int):
    """One part of the reply, recorded (WAV); 503 when it can't be made now (the page then reads
    that part with its own voices)."""
    parts = _reply_parts(message_id)
    if not 0 <= part < len(parts):
        raise HTTPException(404, "no such part")
    text = parts[part]
    if not reply_voice.is_cached(text):  # playing a recording again costs nothing
        limits.enforce("voice", request)
        usage.enforce("listen")
    started = time.monotonic()
    try:
        sound, tokens = await reply_voice.record(text)
    except reply_voice.Unavailable as err:
        log.info("reply not recorded: %s", err)
        raise HTTPException(503, "Sensei's voice isn't available right now.") from err
    if tokens:
        usage.record("listen", "gemini", reply_voice.model(), tokens["prompt"], tokens["completion"],
                     estimated=False, ms=int((time.monotonic() - started) * 1000), ok=True)
    return Response(sound, media_type="audio/wav", headers={"Cache-Control": "private, max-age=86400"})


@router.get("")
async def speak(request: Request, text: str, speaker: int | None = None, speed: float | None = None):
    text = text.strip()
    if not text or len(text) > 300:
        raise HTTPException(400, "text must be 1-300 characters")
    saved_speaker, saved_speed = _settings()
    try:
        speaker = speaker if speaker is not None else saved_speaker
        if speaker is None:
            speaker = await tts.default_speaker()
        speed = speed if speed is not None else saved_speed
        if not tts.is_cached(text, speaker, speed):  # cached audio costs nothing: only new audio counts
            limits.enforce("voice", request)
        sound = await tts.synthesize(text, speaker, speed)
    except httpx.HTTPError as err:
        raise HTTPException(503, "The VOICEVOX engine isn't available.") from err
    return Response(sound, media_type=tts.media_type(sound), headers={"Cache-Control": "max-age=86400"})
