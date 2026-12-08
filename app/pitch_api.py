"""Pitch-accent shadowing (app/pitch.py): word pairs and lesson examples to copy, with the
learner's melody compared to the model voice's."""

import time

import httpx
from fastapi import APIRouter, File, HTTPException, UploadFile

from . import furigana, lessons, limits, pitch, tts
from .db import connect
from .lessons_api import _progress
from .speech_api import MAX_AUDIO_BYTES
from .tts_api import _settings

router = APIRouter(prefix="/api/pitch", tags=["pitch"])

NO_ENGINE = "Pitch practice needs the VOICEVOX voice engine, which isn't running. Restart the app, or check data/voicevox."

# Everything that can be recorded, by key: pair words "ame-0", lesson examples "n5-03-1".
UNITS: dict[str, dict] = {}
for _pair in pitch.PAIRS:
    for _i, (_text, _en) in enumerate(_pair["words"]):
        UNITS[f"{_pair['id']}-{_i}"] = {"text": _text, "en": _en, "set": _pair["id"]}
for _les in lessons.LESSONS:
    for _i, _e in enumerate(_les["examples"]):
        UNITS[f"{_les['id']}-{_i}"] = {"text": _e["jp"], "en": _e["en"], "romaji": _e["romaji"], "set": _les["id"]}
PAIR_IDS = {p["id"]: p for p in pitch.PAIRS}


def _best(conn) -> dict[str, int]:
    return {r[0]: r[1] for r in conn.execute("SELECT ref, MAX(score) FROM pitch_attempts GROUP BY ref")}


def _units_of(set_id: str) -> list[str]:
    return [key for key, u in UNITS.items() if u["set"] == set_id]


@router.get("")
def overview():
    with connect() as conn:
        best = _best(conn)
        progress = _progress(conn)

    def summary(keys: list[str]) -> dict:
        scores = [best[k] for k in keys if k in best]
        return {"count": len(keys), "practised": len(scores), "best": round(sum(scores) / len(scores)) if scores else None}

    return {
        "pairs": [{"id": p["id"], "title": p["title"], "words": [w for w, _ in p["words"]], **summary(_units_of(p["id"]))}
                  for p in pitch.PAIRS],
        "lessons": [{"id": les["id"], "title": les["title"], "jp_title": les["jp_title"], "level": lessons.level(les),
                     "number": lessons.number(les), "status": progress.get(les["id"], "new"),
                     **summary(_units_of(les["id"]))}
                    for les in lessons.LESSONS],
    }


async def _speaker() -> tuple[int, float]:
    speaker, speed = _settings()
    if speaker is None:
        speaker = await tts.default_speaker()
    return speaker, speed


def _drawable(phrases: list[dict]) -> list[dict]:
    """What the page draws: each mora's kana, textbook high/low and the model's pitch."""
    return [{"accent": ph["accent"], "flat": ph["flat"],
             "moras": [{"kana": m["kana"], "high": m["high"], "st": m["st"]} for m in ph["moras"]]}
            for ph in phrases]


@router.get("/set/{set_id}")
async def get_set(set_id: str):
    keys = _units_of(set_id)
    if not keys:
        raise HTTPException(404, "nothing to practise here")
    if set_id in PAIR_IDS:
        title, kind, back = PAIR_IDS[set_id]["title"], "pair", None
    else:
        les = lessons.get(set_id)
        title, kind = f"{lessons.level(les)} · Lesson {lessons.number(les)}: {les['title']}", "lesson"
        back = les["id"]
    try:
        speaker, _speed = await _speaker()
        targets = [await pitch.target(UNITS[k]["text"], speaker) for k in keys]
    except httpx.HTTPError as err:
        raise HTTPException(503, NO_ENGINE) from err
    with connect() as conn:
        best = _best(conn)
    return {
        "id": set_id, "kind": kind, "title": title, "lesson": back,
        "units": [{"key": k, "text": UNITS[k]["text"], "en": UNITS[k]["en"], "romaji": UNITS[k].get("romaji"),
                   "segments": furigana.annotate(UNITS[k]["text"]), "phrases": _drawable(t["phrases"]),
                   "best": best.get(k)}
                  for k, t in zip(keys, targets)],
    }


@router.post("/{key}/check", dependencies=[limits.limit("pitch")])
async def check(key: str, audio: UploadFile = File(...)):
    unit = UNITS.get(key)
    if unit is None:
        raise HTTPException(404, "unknown line")
    data = audio.file.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Recording is too long.")
    if not data:
        raise HTTPException(400, "Empty recording.")
    try:
        speaker, speed = await _speaker()
        # the model reading is the very audio the page plays (same voice, speed and cache)
        t = pitch.scaled(await pitch.target(unit["text"], speaker), speed)
        ref_wav = await tts.synthesize(unit["text"], speaker, speed)
    except httpx.HTTPError as err:
        raise HTTPException(503, NO_ENGINE) from err
    try:
        result = pitch.analyse(t, ref_wav, data)
    except ValueError as err:
        raise HTTPException(422, str(err)) from err
    except Exception as err:  # noqa: BLE001 - undecodable audio
        raise HTTPException(400, f"Couldn't read the recording: {err}") from err
    with connect() as conn:
        if result["score"] is not None:
            conn.execute("INSERT INTO pitch_attempts (ref, score, created_at) VALUES (?, ?, ?)",
                         (key, result["score"], time.time()))
        best = _best(conn).get(key)
    phrases = [{"accent": ph["accent"], "flat": ph["flat"], "verdict": ph["verdict"], "diff": ph["diff"],
                "too_flat": ph["too_flat"],
                "moras": [{"kana": m["kana"], "high": m["high"], "st": m["st"], "you": m["you"], "off": m["off"],
                           "start": round(m["start"], 3), "end": round(m["end"], 3)} for m in ph["moras"]]}
               for ph in result["phrases"]]
    return {"score": result["score"], "best": best, "phrases": phrases, "contour": result["contour"]}
