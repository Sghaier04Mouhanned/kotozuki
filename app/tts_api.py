import asyncio

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from starlette.concurrency import run_in_threadpool
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import audio, english_voice, limits, tts
from .db import connect, get_setting, set_setting

router = APIRouter(prefix="/api/tts", tags=["tts"])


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
