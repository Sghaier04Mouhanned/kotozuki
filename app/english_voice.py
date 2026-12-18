"""Natural English speech, made on this computer with Kokoro.

Sensei's whiteboard explains in English with Japanese in between: VOICEVOX says the Japanese, and
this module the English. Without it the page falls back to the browser's English voice, which in
some browsers (Brave, or Chrome without Google's online voices) is Windows' old robotic one.

Kokoro-82M (hexgrad, Apache-2.0) runs with onnxruntime through kokoro-onnx; it needs two files in
data/kokoro/ (git-ignored), from https://github.com/thewh1teagle/kokoro-onnx/releases
(model-files-v1.0): kokoro-v1.0.onnx (325 MB) and voices-v1.0.bin (28 MB). The model loads on
first use (a few seconds) and stays loaded; each sentence is made once and cached on disk.
"""

from __future__ import annotations

import hashlib
import io
import threading
import wave
from pathlib import Path

from . import config

MODEL_FILE = "kokoro-v1.0.onnx"
VOICES_FILE = "voices-v1.0.bin"
# The voices offered, a calm one first: the learner picks one in Sensei's settings.
VOICES = {
    "af_heart": "Heart (American)",
    "af_bella": "Bella (American)",
    "bf_emma": "Emma (British)",
    "am_michael": "Michael (American)",
    "bm_george": "George (British)",
}
DEFAULT_VOICE = "af_heart"

_lock = threading.Lock()
_engine = None
_warm = False


def folder() -> Path:
    return config.DATA_DIR / "kokoro"


def cache_dir() -> Path:
    return config.DATA_DIR / "tts_cache"


def installed() -> bool:
    """Both model files are there and the package is installed."""
    if not ((folder() / MODEL_FILE).exists() and (folder() / VOICES_FILE).exists()):
        return False
    try:
        import kokoro_onnx  # noqa: F401
    except ImportError:
        return False
    return True


def _load():
    global _engine
    if _engine is None:
        from kokoro_onnx import Kokoro
        _engine = Kokoro(str(folder() / MODEL_FILE), str(folder() / VOICES_FILE))
    return _engine


def warm_up() -> None:
    """Load the model and say one word, so the first real sentence doesn't wait (~5 s on a laptop CPU)."""
    global _warm
    with _lock:
        if _warm or not installed():
            return
        _warm = True
        _load().create("Hello.", voice=DEFAULT_VOICE, speed=1.0, lang="en-us")


def _cache_path(text: str, voice: str, speed: float) -> Path:
    key = hashlib.sha256(f"kokoro|{voice}|{speed:.2f}|{text}".encode()).hexdigest()
    return cache_dir() / f"en-{key}.wav"


def is_cached(text: str, voice: str, speed: float = 1.0) -> bool:
    return _cache_path(text, voice, speed).exists()


def _wav(samples, rate: int) -> bytes:
    import numpy as np
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes()
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return out.getvalue()


def synthesize(text: str, voice: str = DEFAULT_VOICE, speed: float = 1.0) -> bytes:
    """WAV of `text` said by `voice`: from the cache, or made now (blocking: call it off the event loop)."""
    if voice not in VOICES:
        voice = DEFAULT_VOICE
    path = _cache_path(text, voice, speed)
    if path.exists():
        return path.read_bytes()
    with _lock:  # one sentence at a time: the model already uses every core
        samples, rate = _load().create(text, voice=voice, speed=speed, lang="en-gb" if voice.startswith("b") else "en-us")
    data = _wav(samples, rate)
    cache_dir().mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return data
