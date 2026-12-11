import asyncio
import io

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from . import config, furigana, lessons, limits, llm, speech, usage

router = APIRouter(prefix="/api/speech", tags=["speech"])

MAX_AUDIO_BYTES = 10 * 1024 * 1024  # ~10 minutes of compressed speech; far more than a sentence
HEAR_SECONDS = 30  # a Talk turn stops by itself after 25 s


@router.get("/status")
def status():
    # mic: who turns the page's 🎤 buttons into text ("browser" on the website, Whisper as a
    # fallback; "server" = Whisper in the local app). talk: who writes down Talk turns.
    return {**speech.status(), "mic": "browser" if config.CLOUD else "server",
            "talk": "gemini" if config.CLOUD else "whisper"}


def _prepare() -> None:
    # On the website the operator installs the model; a visitor must not start a 480 MB download.
    if not config.CLOUD:
        speech.prepare_in_background()


@router.post("/prepare")
def prepare():
    _prepare()
    return speech.status()


def _read(audio: UploadFile) -> bytes:
    data = audio.file.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Recording is too long.")
    if not data:
        raise HTTPException(400, "Empty recording.")
    return data


@router.post("/transcribe", dependencies=[limits.limit("speech")])
def transcribe(audio: UploadFile = File(...)):
    if not speech.available():
        raise HTTPException(503, "Speech recognition isn't installed yet.")
    if not speech.status()["model_ready"]:
        _prepare()
        raise HTTPException(503, "Speech recognition isn't ready yet. Try again in a few minutes.")
    data = _read(audio)
    try:
        text = speech.transcribe(io.BytesIO(data))
    except Exception as err:  # noqa: BLE001 - bad audio, decoder errors
        raise HTTPException(400, f"Couldn't understand the recording: {err}") from err
    return {"text": text, "segments": furigana.annotate(text) if text else []}


@router.post("/hear", dependencies=[limits.limit("speech"), usage.daily_cap("sensei")])
async def hear(audio: UploadFile = File(...)):
    """A Talk turn on the website, written down by Gemini (no speech model on the server).
    It belongs to a reply, so it needs Sensei replies left today; its tokens count too."""
    if not config.CLOUD:
        raise HTTPException(404, "The local app writes down Talk with Whisper (/api/speech/transcribe).")
    data = _read(audio)
    try:
        samples = await asyncio.to_thread(speech._decode, io.BytesIO(data))
    except Exception as err:  # noqa: BLE001 - bad audio, decoder errors
        raise HTTPException(400, "Couldn't understand the recording. Try again.") from err
    if samples.size < 1600:  # under 0.1 s: nothing to hear, nothing to pay for
        return {"text": "", "segments": []}
    samples = samples[:HEAR_SECONDS * 16000]
    try:
        text = await llm.transcribe(speech.to_wav(samples), samples.size / 16000)
    except llm.LLMError as err:
        raise HTTPException(503, str(err)) from err
    return {"text": text, "segments": furigana.annotate(text) if text else []}


class Compare(BaseModel):
    target: str = Field(max_length=300)
    heard: str = Field(max_length=500)


@router.post("/compare")
def compare(body: Compare):
    return speech.compare(body.target, body.heard)


@router.get("/sentences")
def sentences():
    """Shadowing material: every verified lesson example."""
    return {"sentences": [
        {"lesson": les["id"], "lesson_title": les["title"], "jp": e["jp"], "romaji": e["romaji"], "en": e["en"],
         "segments": furigana.annotate(e["jp"])}
        for les in lessons.LESSONS for e in les["examples"]
    ]}
