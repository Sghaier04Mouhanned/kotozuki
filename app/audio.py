"""Pre-rendered audio: every fixed sentence and word the app reads aloud, recorded once with
VOICEVOX and kept as small MP3 files, so the website plays them without running the engine.

    python -m app.audio --dry-run     what would be recorded, by kind
    python -m app.audio               record what's missing (the engine starts by itself if it's installed)
    python -m app.audio --prune       also delete files nothing uses any more (after content changes)

Fixed content means kana, lesson examples and vocabulary, reading passages, listening scripts
(each role in its own voice), word readings and examples, kanji readings and example words, and
the pitch-accent lines, for which the engine's accent analysis is kept too. What Sensei says,
stories and corrections are new every time and still need the engine (or the browser's voice).

Files live in data/audio/ (git-ignored, about 6 KB each): <key[:2]>/<key>.mp3, named by the same
key as the engine's cache (voice, speed and the text the engine reads), query/<key>.json for the
pitch lines, and manifest.json with the engine version and its voice list, so the app can name
voices without the engine. Copy the folder to the server's data volume (or re-run it there).
The default voice is recorded at speed 1.0; a learner who picks another voice or speed gets
the engine, when it's running.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import io
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from . import config

MAX_TEXT = 300  # what /api/tts accepts
KINDS = ("kana", "lessons", "reading", "listening", "pitch", "words", "kanji")
BITRATE = 48_000
RATE = 24_000  # the engine's own sampling rate


def folder() -> Path:
    return config.DATA_DIR / "audio"


def key(text: str, speaker: int, speed: float = 1.0) -> str:
    """The same key the engine's disk cache uses (tts._cache_path)."""
    from .tts import _for_engine
    return hashlib.sha256(f"{speaker}|{speed:.2f}|{_for_engine(text)}".encode()).hexdigest()


def path(text: str, speaker: int, speed: float = 1.0) -> Path:
    k = key(text, speaker, speed)
    return folder() / k[:2] / f"{k}.mp3"


def query_path(text: str, speaker: int) -> Path:
    from .tts import _for_engine
    k = hashlib.sha256(f"query|{speaker}|{_for_engine(text)}".encode()).hexdigest()
    return folder() / "query" / f"{k}.json"


_manifest: tuple[float, dict] | None = None


def manifest() -> dict | None:
    """manifest.json, or None when nothing was pre-rendered (re-read when the file changes)."""
    global _manifest
    file = folder() / "manifest.json"
    try:
        mtime = file.stat().st_mtime
    except OSError:
        return None
    if _manifest is None or _manifest[0] != mtime:
        _manifest = (mtime, json.loads(file.read_text(encoding="utf-8")))
    return _manifest[1]


def available() -> bool:
    return manifest() is not None


def read(text: str, speaker: int, speed: float = 1.0) -> bytes | None:
    file = path(text, speaker, speed)
    return file.read_bytes() if file.exists() else None


def read_query(text: str, speaker: int) -> dict | None:
    file = query_path(text, speaker)
    return json.loads(file.read_text(encoding="utf-8")) if file.exists() else None


# ---------- what to record ----------

def _kun(reading: str) -> str:
    return reading.replace("(", "").replace(")", "")  # as the kanji page reads it


def fixed_texts() -> dict[str, list[tuple[str, str]]]:
    """{kind: [(text, role)]}: every fixed text the pages read aloud, exactly as they send it.
    `role` is "" for the default voice or a listening role (listening.VOICES)."""
    from . import kana, kanji, lessons, listening, pitch, reading, words

    out: dict[str, list[tuple[str, str]]] = {k: [] for k in KINDS}
    for script in kana.SCRIPTS:
        for group in kana.groups(script):
            out["kana"] += [(item["kana"], "") for item in group["items"]]
    for les in lessons.LESSONS:
        out["lessons"] += [(e["jp"], "") for e in les["examples"]]
        out["lessons"] += [(v["reading"], "") for v in les["vocab"]]
    for p in reading.PASSAGES:
        out["reading"] += [(t.replace("\n", "。"), "") for t in p["text"]]
        out["reading"] += [(v["reading"], "") for v in p["vocab"]]
    for item in listening.ITEMS:
        out["listening"] += [(line["text"], line["who"]) for line in listening.script(item)]
        out["listening"] += [(v["reading"], "") for v in item.get("vocab", [])]
    out["pitch"] += [(text, "") for p in pitch.PAIRS for text, _en in p["words"]]
    out["pitch"] += [(e["jp"], "") for les in lessons.LESSONS for e in les["examples"]]
    for w in words.all_words():
        out["words"].append((w["reading"], ""))
        out["words"] += [(e["jp"], "") for e in words.examples(w)]
    if kanji.available():
        for ch, e in kanji.all_kanji().items():
            out["kanji"].append((ch, ""))
            if e["on"]:
                out["kanji"].append((e["on"][0], ""))
            if e["kun"]:
                out["kanji"].append((_kun(e["kun"][0]), ""))
            out["kanji"] += [(x["word"], "") for x in e["examples"]]
    return {kind: [(t.strip(), role) for t, role in items if t and t.strip() and len(t.strip()) <= MAX_TEXT]
            for kind, items in out.items()}


def plan(speakers: list[dict], only: set[str] | None = None) -> tuple[list[tuple[str, int]], list[str]]:
    """(unique (text, speaker) recordings, pitch lines needing the accent analysis), for every
    kind of content or `only` some."""
    from . import listening, tts

    ids = {(v["name"], v["style"]): v["id"] for v in speakers}
    default = ids.get((tts.DEFAULT_SPEAKER_NAME, "ノーマル"), speakers[0]["id"] if speakers else 0)
    voice = {"": default, **{role: ids.get(ns, default) for role, ns in listening.VOICES.items()}}
    texts = {kind: items for kind, items in fixed_texts().items() if not only or kind in only}
    todo = list(dict.fromkeys((t, voice[role]) for items in texts.values() for t, role in items))
    return todo, list(dict.fromkeys(t for t, _ in texts.get("pitch", [])))


# ---------- recording ----------

def to_mp3(wav: bytes) -> bytes:
    """Mono MP3 at the engine's rate. LAME's padding is marked in the file, so decoders return
    exactly the original samples (the pitch check lines its timings up with them)."""
    import av

    out = io.BytesIO()
    with av.open(io.BytesIO(wav)) as src, av.open(out, "w", format="mp3") as dst:
        stream = dst.add_stream("libmp3lame", rate=RATE)
        stream.bit_rate = BITRATE
        stream.layout = "mono"
        resample = av.AudioResampler(format=stream.format.name, layout="mono", rate=RATE)
        for frame in src.decode(audio=0):
            for f in resample.resample(frame):
                for packet in stream.encode(f):
                    dst.mux(packet)
        for f in resample.resample(None):
            for packet in stream.encode(f):
                dst.mux(packet)
        for packet in stream.encode(None):
            dst.mux(packet)
    return out.getvalue()


def _write(file: Path, data: bytes) -> None:
    file.parent.mkdir(parents=True, exist_ok=True)
    tmp = file.with_suffix(file.suffix + ".part")
    tmp.write_bytes(data)
    tmp.replace(file)


async def render(prune: bool = False, only: set[str] | None = None) -> None:
    import httpx

    from . import tts

    await tts.start()
    for _ in range(60):  # the engine takes a while to load its voices
        if await tts.running():
            break
        await asyncio.sleep(2)
    else:
        raise SystemExit(f"The VOICEVOX engine isn't running at {tts.ENGINE_URL}. Install it (see README) or start it.")

    async with httpx.AsyncClient(base_url=tts.ENGINE_URL, timeout=120) as client:
        version = (await client.get("/version")).json()
        speakers = await tts.speakers()
        todo, pitch_lines = plan(speakers, only)
        default = plan_default(speakers)
        missing = [(t, s) for t, s in todo if not path(t, s).exists()]
        queries = [t for t in pitch_lines if not query_path(t, default).exists()]
        print(f"{len(todo)} recordings ({len(todo) - len(missing)} already done), "
              f"{len(pitch_lines)} pitch analyses ({len(pitch_lines) - len(queries)} already done)")

        for text in queries:
            r = await client.post("/audio_query", params={"text": tts._for_engine(text), "speaker": default})
            r.raise_for_status()
            _write(query_path(text, default), json.dumps(r.json(), ensure_ascii=False).encode())

        started, failed = time.monotonic(), 0
        for n, (text, speaker) in enumerate(missing, 1):
            try:
                cached = tts._cache_path(text, speaker, 1.0)  # already made by the app: no need to ask again
                if cached.exists():
                    wav = cached.read_bytes()
                else:
                    q = await client.post("/audio_query", params={"text": tts._for_engine(text), "speaker": speaker})
                    q.raise_for_status()
                    query = q.json()
                    query["speedScale"] = 1.0
                    r = await client.post("/synthesis", params={"speaker": speaker}, json=query)
                    r.raise_for_status()
                    wav = r.content
                _write(path(text, speaker), to_mp3(wav))
            except (httpx.HTTPError, ValueError) as err:
                failed += 1
                print(f"  couldn't record {text[:40]!r}: {err}", file=sys.stderr)
            if n % 200 == 0 or n == len(missing):
                rate = n / max(1e-6, time.monotonic() - started)
                print(f"  {n}/{len(missing)} ({rate:.1f}/s, about {(len(missing) - n) / rate / 60:.0f} min left)", flush=True)

    _write(folder() / "manifest.json", json.dumps({
        "engine": version, "made": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "default_speaker": default, "recordings": len(todo) - failed, "speakers": speakers,
    }, ensure_ascii=False, indent=1).encode())

    if prune and not only:
        keep = {path(t, s) for t, s in todo} | {query_path(t, default) for t in pitch_lines}
        gone = [f for f in folder().glob("*/*") if f.suffix in (".mp3", ".json") and f not in keep]
        for f in gone:
            f.unlink()
        print(f"Deleted {len(gone)} files nothing uses any more.")
    size = sum(f.stat().st_size for f in folder().rglob("*") if f.is_file())
    print(f"Done: {folder()} holds {size / 1e6:.0f} MB." + (f" {failed} failed: run again to retry." if failed else ""))


def plan_default(speakers: list[dict]) -> int:
    from . import tts
    return next((v["id"] for v in speakers if v["name"] == tts.DEFAULT_SPEAKER_NAME and v["style"] == "ノーマル"),
                speakers[0]["id"] if speakers else 0)


def _dry_run() -> None:
    texts = fixed_texts()
    unique = set()
    for kind, items in texts.items():
        unique.update(items)
        print(f"{kind:>10}: {len(items):6} lines, {len(set(items)):6} different")
    print(f"{'in all':>10}: {len(unique):6} recordings (about {len(unique) * 6 / 1000:.0f} MB)")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Record the app's fixed audio with VOICEVOX, for the website.")
    parser.add_argument("--dry-run", action="store_true", help="only count what would be recorded")
    parser.add_argument("--prune", action="store_true", help="delete files nothing uses any more")
    parser.add_argument("--only", help="some kinds only, e.g. kana,lessons (" + ", ".join(KINDS) + ")")
    args = parser.parse_args()
    only = set(args.only.split(",")) if args.only else None
    if only and only - set(KINDS):
        parser.error(f"unknown kinds: {', '.join(sorted(only - set(KINDS)))}")
    if args.dry_run:
        _dry_run()
    else:
        try:
            asyncio.run(render(args.prune, only))
        finally:
            from . import tts
            tts.stop()
