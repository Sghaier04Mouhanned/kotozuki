"""Sensei's reply read by one voice that speaks English and Japanese (Gemini's speech model), as
a bilingual teacher would: the chat's Listen button. Without it (no key, no Internet, the free
allowance used up, or not in the learner's plan on the website) the page uses the app's own two
voices, English and Japanese, one after the other.

Tried on real replies (December 2026, gemini-3.8-flash-tts): voice Charon chosen by ear over Kore
and Sulafat. The model says aloud anything it is given: a style instruction before the text was
read out, and one in a separate "director's notes" section made it read the reply twice and change
the learner's name, so it gets the reply alone. A reply of 30-45 s took 11-14 s to make, so it is
made in parts (the first paragraph alone, so the reading starts sooner); a recording much longer
or shorter than its text (read twice, or cut) is refused.

Recordings are kept in data/tts_cache: playing a reply again costs nothing.
"""

from __future__ import annotations

import base64
import hashlib
import io
import os
import re
import time
import wave

import httpx

from . import tts

MODEL_ENV, VOICE_ENV = "GEMINI_TTS_MODEL", "GEMINI_TTS_VOICE"
DEFAULT_MODEL, DEFAULT_VOICE = "gemini-3.8-flash-tts", "Charon"
_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
FIRST_PART, PART = 300, 700  # characters: the first part is one paragraph unless it is very short
RESTING = 600  # seconds without asking again after the service refused or couldn't be reached

_resting_until = 0.0


class Unavailable(Exception):
    """No recording now: the page reads the reply with the app's own voices."""


def model() -> str:
    return os.getenv(MODEL_ENV) or DEFAULT_MODEL


def voice() -> str:
    return os.getenv(VOICE_ENV) or DEFAULT_VOICE


def available() -> bool:
    """A key, and the service didn't just refuse or fail."""
    return bool(os.getenv("GEMINI_API_KEY")) and time.monotonic() >= _resting_until


# ---------- the text ----------

def spoken(content: str) -> str:
    """What the learner reads in a reply: without the hidden corrections, Markdown, and romaji in
    brackets after Japanese (said already: 大丈夫 (daijoubu))."""
    text = re.sub(r"<corrections>[\s\S]*?(</corrections>|$)", "", content)
    text = re.sub(r"([぀-ヿ㐀-鿿々ー。！？])\s*[（(][A-Za-zāīūēōâîûêô' .,\-]+[)）]", r"\1", text)
    text = re.sub(r"[*_`#]+", "", text)
    text = re.sub(r"^\s*[-•>]\s+", "", text, flags=re.M)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def parts(content: str) -> list[str]:
    """The reply in the parts it is made in: the first paragraph alone (or two, when the first is
    very short), then paragraphs together up to PART characters; a paragraph longer than that is
    cut between sentences."""
    paragraphs = []
    for p in re.split(r"\n\s*\n", spoken(content)):
        p = p.strip()
        while len(p) > PART:
            cut = max(p.rfind(m, 0, PART) for m in (". ", "! ", "? ", "。", "！", "？", "\n"))
            cut = cut + 1 if cut > 0 else PART
            paragraphs.append(p[:cut].strip())
            p = p[cut:].strip()
        if p:
            paragraphs.append(p)
    out: list[str] = []
    for p in paragraphs:
        if len(out) == 1:  # the first part: one paragraph, or two when the first is only a word or two
            joins = len(out[0]) < 25 and "\n\n" not in out[0] and len(out[0]) + len(p) + 2 <= FIRST_PART
        else:
            joins = len(out) > 1 and len(out[-1]) + len(p) + 2 <= PART
        if joins:
            out[-1] += "\n\n" + p
        else:
            out.append(p)
    return out


def expected_seconds(text: str) -> float:
    """About how long the text takes to say (measured on the samples): English letters, Japanese
    characters and the pause at each line."""
    english = len(re.findall(r"[A-Za-z]", text))
    japanese = len(re.findall(r"[぀-ヿ㐀-鿿々ー]", text))
    return english * 0.055 + japanese * 0.17 + text.count("\n") * 0.8 + 0.5


def plausible(seconds: float, text: str) -> bool:
    """A recording as long as its text: not read twice, not cut."""
    expected = expected_seconds(text)
    return expected * 0.45 <= seconds <= expected * 1.9 + 1.5


# ---------- the recording ----------

def _cache_path(text: str) -> "os.PathLike":
    key = hashlib.sha256(f"gemini|{model()}|{voice()}|{text}".encode()).hexdigest()
    return tts.CACHE_DIR / f"gemini-{key}.wav"


def is_cached(text: str) -> bool:
    return _cache_path(text).exists()


def _rest() -> None:
    global _resting_until
    _resting_until = time.monotonic() + RESTING


def _wav(pcm: bytes, rate: int) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return out.getvalue()


async def record(text: str) -> tuple[bytes, dict]:
    """A WAV of `text` and the call's token counts ({} when it came from the cache). Unavailable
    when it can't be made now."""
    path = _cache_path(text)
    if path.exists():
        return path.read_bytes(), {}
    if not available():
        raise Unavailable("the bilingual voice isn't available now")
    body = {"contents": [{"parts": [{"text": text}]}],  # the text alone: any instruction is said aloud
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice()}}}}}
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(connect=5, read=60, write=10, pool=5)) as client:
            r = await client.post(_URL.format(model=model()), json=body,
                                  headers={"x-goog-api-key": os.getenv("GEMINI_API_KEY", "")})
    except httpx.HTTPError as err:  # offline, or the service didn't answer
        _rest()
        raise Unavailable(f"the speech service couldn't be reached: {type(err).__name__}") from err
    if r.status_code in (401, 403, 404, 429) or r.status_code >= 500:
        _rest()  # no key, no such model, or the allowance is used up: don't ask again for a while
    if r.status_code >= 400:
        raise Unavailable(f"the speech service answered {r.status_code}")
    try:
        data = r.json()
        inline = data["candidates"][0]["content"]["parts"][0]["inlineData"]
        pcm = base64.b64decode(inline["data"])
        found = re.search(r"rate=(\d+)", inline.get("mimeType", ""))
        rate = int(found.group(1)) if found else 24000
    except (ValueError, KeyError, IndexError, TypeError) as err:
        raise Unavailable("the speech service sent no audio") from err
    seconds = len(pcm) / 2 / rate
    if not plausible(seconds, text):
        raise Unavailable(f"a recording of {seconds:.0f} s for about {expected_seconds(text):.0f} s of text")
    sound = _wav(pcm, rate)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(sound)
    usage = data.get("usageMetadata") or {}
    return sound, {"prompt": usage.get("promptTokenCount", 0), "completion": usage.get("candidatesTokenCount", 0)}
