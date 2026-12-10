"""Pitch-accent shadowing: the model's melody from VOICEVOX, the learner's from their recording.

Tokyo Japanese marks words with high and low pitch, not stress: 雨 (あ\\め, "rain") falls after
its first mora, 飴 (あめ, "candy") rises and stays up. VOICEVOX's audio_query splits a sentence
into accent phrases and gives each one its moras (with their lengths and pitch) and its accent
core: the last high mora before the fall, or the mora count when nothing falls inside the phrase.
The core gives the textbook high/low pattern shown to the learner; the mora pitches are the melody
the model voice actually sings, which the learner copies.

The learner's recording is lined up with the engine's own reading by dynamic time warping over
MFCCs, so every mora finds its stretch of the learner's audio; their pitch comes from a YIN
tracker. Each accent phrase is then compared mora by mora with the model, both in semitones
around their own average, so only the shape of the melody counts, not how high the voice is.

Why the model's melody and not the textbook pattern: checking each textbook rise and fall on
the engine's own speech failed too often (inside a sentence the start of a phrase often doesn't
rise, and the engine's peak comes a mora late), while the mora-by-mora comparison told right
from wrong well: over 60 lesson sentences and three other voices, 89% of phrases said right
and 25% said with the accent moved came within MATCH_ST.

    python -m app.pitch   checks the analysis on the engine's other voices, saying lines right
                          and with the accent moved (needs VOICEVOX running)
"""

from __future__ import annotations

import io
from functools import lru_cache

import httpx
import numpy as np

from . import audio, furigana, tts
from .speech import _decode

SR = 16000
HOP = SR // 100          # 10 ms frames for pitch and alignment

# A phrase matches when the learner's melody is on average within MATCH_ST semitones of the
# model's (both centred), or has the same shape (correlation SHAPE_R) with at least SHAPE_RANGE
# of the model's range; within CLOSE_ST it's close. A mora OFF_ST away is marked too high or low.
MATCH_ST = 1.5
CLOSE_ST = 2.5
SHAPE_R = 0.8
SHAPE_RANGE = 0.4
OFF_ST = 2.0
POINTS = {"match": 1.0, "close": 0.5, "off": 0.0}

# Word pairs that differ only in pitch, said with が so the fall after a final high mora shows.
PAIRS = [
    {"id": "ame", "title": "Rain or candy", "words": [("雨が", "rain"), ("飴が", "candy")]},
    {"id": "hashi", "title": "Chopsticks, bridge or edge", "words": [("箸が", "chopsticks"), ("橋が", "bridge"), ("端が", "edge")]},
    {"id": "hana", "title": "Flower or nose", "words": [("花が", "flower"), ("鼻が", "nose")]},
    {"id": "sake", "title": "Sake or salmon", "words": [("酒が", "sake (rice wine)"), ("鮭が", "salmon")]},
    {"id": "kaki", "title": "Persimmon or oyster", "words": [("柿が", "persimmon"), ("牡蠣が", "oyster")]},
]


# ---------- the target ----------

def _hiragana(kata: str) -> str:
    return furigana._to_hiragana(kata)


def _phrases(query: dict) -> tuple[list[dict], float]:
    """Accent phrases with each mora's time span (seconds, at speed 1), high/low and pitch."""
    t = query["prePhonemeLength"]
    phrases = []
    for ph in query["accent_phrases"]:
        n, accent = len(ph["moras"]), ph["accent"]
        moras = []
        for i, m in enumerate(ph["moras"], start=1):
            start = t
            vowel_start = t + (m["consonant_length"] or 0)
            t = vowel_start + m["vowel_length"]
            voiced = m["pitch"] > 0  # devoiced vowels (す in です) and っ have no pitch
            moras.append({
                "kana": _hiragana(m["text"]), "start": start, "vowel_start": vowel_start, "end": t,
                "high": (i == 1) if accent == 1 else (i >= 2 and i <= accent),
                "voiced": voiced, "ln_hz": m["pitch"] if voiced else None,
            })
        if ph.get("pause_mora"):
            t += ph["pause_mora"]["vowel_length"]
        phrases.append({"accent": accent, "flat": accent == n, "moras": moras,
                        "question": bool(ph.get("is_interrogative"))})
    # Pitch in semitones around the sentence's middle, for drawing the engine's own melody.
    ln = [m["ln_hz"] for ph in phrases for m in ph["moras"] if m["voiced"]]
    mid = float(np.median(ln)) if ln else 0.0
    for ph in phrases:
        for m in ph["moras"]:
            m["st"] = round(12 * (m.pop("ln_hz") - mid) / np.log(2), 2) if m["voiced"] else None
    return phrases, t + query["postPhonemeLength"]


async def _query(text: str, speaker: int) -> dict:
    recorded = audio.read_query(text, speaker)  # pre-rendered with the model audio (app/audio.py)
    if recorded is not None:
        return recorded
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(f"{tts.ENGINE_URL}/audio_query",
                              params={"text": tts._for_engine(text), "speaker": speaker})
        r.raise_for_status()
        return r.json()


_targets: dict[tuple[str, int], dict] = {}


async def target(text: str, speaker: int) -> dict:
    """The sentence's accent phrases (see _phrases) and its length in seconds at speed 1."""
    key = (text, speaker)
    if key not in _targets:
        phrases, duration = _phrases(await _query(text, speaker))
        _targets[key] = {"phrases": phrases, "duration": duration}
    return _targets[key]


def scaled(t: dict, speed: float) -> dict:
    """The same target with times for audio made at another speed (VOICEVOX divides every length)."""
    out = {"duration": t["duration"] / speed, "phrases": []}
    for ph in t["phrases"]:
        moras = [{**m, "start": m["start"] / speed, "vowel_start": m["vowel_start"] / speed, "end": m["end"] / speed}
                 for m in ph["moras"]]
        out["phrases"].append({**ph, "moras": moras})
    return out


# ---------- signal processing ----------

def _frames(x: np.ndarray, size: int, hop: int = HOP, offset: int | None = None) -> np.ndarray:
    """Overlapping frames; frame i starts `offset` samples (default half a frame) before i·hop."""
    offset = size // 2 if offset is None else offset
    x = np.pad(x, (offset, size))
    n = max(1, (len(x) - size) // hop)
    idx = np.arange(size)[None, :] + hop * np.arange(n)[:, None]
    return x[idx]


def pitch_track(x: np.ndarray, fmin: float = 65, fmax: float = 650, threshold: float = 0.15) -> np.ndarray:
    """F0 in Hz every 10 ms (nan where unvoiced), by YIN (de Cheveigné & Kawahara 2002)."""
    w = int(SR * 0.025)                       # integration window
    tmin, tmax = int(SR / fmax), int(SR / fmin)
    frames = _frames(x, w + tmax, offset=w // 2)
    n_fft = 1 << int(np.ceil(np.log2(2 * w + tmax)))
    a = frames[:, :w]
    # d(τ) = Σ (x_j - x_{j+τ})² = E(window) + E(window shifted by τ) - 2·r(τ)
    spec_a = np.fft.rfft(a, n_fft)
    spec_b = np.fft.rfft(frames, n_fft)
    r = np.fft.irfft(np.conj(spec_a) * spec_b, n_fft)[:, :tmax + 1]
    sq = np.cumsum(np.pad(frames ** 2, ((0, 0), (1, 0))), axis=1)
    e0 = sq[:, w:w + 1]
    taus = np.arange(tmax + 1)
    e_tau = sq[:, taus + w] - sq[:, taus]
    d = np.maximum(e0 + e_tau - 2 * r, 0)
    # cumulative mean normalised difference
    cum = np.cumsum(d[:, 1:], axis=1)
    cmnd = np.ones_like(d)
    cmnd[:, 1:] = d[:, 1:] * taus[1:] / np.maximum(cum, 1e-12)

    f0 = np.full(len(frames), np.nan)
    rms = np.sqrt(e0[:, 0] / w)
    loud = rms > max(rms.max() * 0.04, 1e-4)
    for i in np.flatnonzero(loud):
        c = cmnd[i, tmin:tmax + 1]
        below = np.flatnonzero(c < threshold)
        if below.size:
            k = below[0]
            while k + 1 < len(c) and c[k + 1] < c[k]:   # walk down to the local minimum
                k += 1
        else:
            k = int(np.argmin(c))
            if c[k] > 0.45:                               # too aperiodic to be voice
                continue
        tau = k + tmin
        if 0 < k < len(c) - 1:                            # parabolic interpolation
            y0, y1, y2 = c[k - 1], c[k], c[k + 1]
            den = y0 - 2 * y1 + y2
            if den:
                tau += 0.5 * (y0 - y2) / den
        f0[i] = SR / tau
    return _clean(f0)


def _clean(f0: np.ndarray) -> np.ndarray:
    """Fix octave jumps against the speaker's median and drop one-frame blips."""
    voiced = ~np.isnan(f0)
    if voiced.sum() < 3:
        return f0
    med = np.median(f0[voiced])
    f0 = np.where(f0 > 1.8 * med, f0 / 2, f0)
    f0 = np.where(f0 < 0.56 * med, f0 * 2, f0)
    out = f0.copy()
    for i in range(1, len(f0) - 1):
        if not np.isnan(f0[i]) and np.isnan(f0[i - 1]) and np.isnan(f0[i + 1]):
            out[i] = np.nan
    # 5-frame median over voiced neighbours, against single-frame octave slips
    smooth = out.copy()
    for i in np.flatnonzero(~np.isnan(out)):
        near = out[max(0, i - 2):i + 3]
        smooth[i] = np.median(near[~np.isnan(near)])
    return smooth


def _mel_filters(n_fft: int, n_mels: int = 26, fmin: float = 80, fmax: float = 7600) -> np.ndarray:
    mel = lambda f: 2595 * np.log10(1 + f / 700)            # noqa: E731
    hz = lambda m: 700 * (10 ** (m / 2595) - 1)              # noqa: E731
    points = hz(np.linspace(mel(fmin), mel(fmax), n_mels + 2))
    bins = np.fft.rfftfreq(n_fft, 1 / SR)
    fb = np.zeros((n_mels, len(bins)))
    for i in range(n_mels):
        lo, mid, hi = points[i:i + 3]
        fb[i] = np.clip(np.minimum((bins - lo) / (mid - lo), (hi - bins) / (hi - mid)), 0, None)
    return fb


_FILTERS = _mel_filters(512)
_DCT = np.cos(np.pi / 26 * (np.arange(26)[None, :] + 0.5) * np.arange(1, 13)[:, None])  # c1..c12


def mfcc(x: np.ndarray) -> np.ndarray:
    """12 MFCCs every 10 ms, mean-normalised so two different voices can be compared."""
    x = np.append(x[0], x[1:] - 0.97 * x[:-1])
    frames = _frames(x, 400) * np.hanning(400)
    power = np.abs(np.fft.rfft(frames, 512)) ** 2
    feats = np.log(power @ _FILTERS.T + 1e-8) @ _DCT.T
    return feats - feats.mean(axis=0)


def speech_span(x: np.ndarray) -> tuple[int, int]:
    """First and last 10 ms frame that is clearly louder than the background."""
    rms = np.sqrt((_frames(x, 400) ** 2).mean(axis=1))
    floor = np.percentile(rms, 10)
    loud = np.flatnonzero(rms > max(floor * 4, rms.max() * 0.05))
    if not loud.size:
        return 0, 0
    return max(0, loud[0] - 3), min(len(rms), loud[-1] + 4)


def dtw(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Cheapest monotonic path through the cosine-distance grid of two feature sequences:
    an array of (i, j) pairs from (0, 0) to the last frame of both."""
    an = a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-8)
    bn = b / (np.linalg.norm(b, axis=1, keepdims=True) + 1e-8)
    cost = 1 - an @ bn.T
    n, m = cost.shape
    acc = np.empty((n, m))
    s = np.cumsum(cost[0])
    acc[0] = s
    for i in range(1, n):
        # from above or diagonal, then the best run along the row:
        # acc[i, j] = S_j + min over k <= j of (from_prev_k - S_{k-1})
        prev = acc[i - 1]
        from_prev = cost[i] + np.minimum(prev, np.concatenate(([np.inf], prev[:-1])))
        s = np.cumsum(cost[i])
        acc[i] = s + np.minimum.accumulate(from_prev - s)
    i, j = n - 1, m - 1
    path = [(i, j)]
    while i or j:
        options = []
        if i and j:
            options.append((acc[i - 1, j - 1], i - 1, j - 1))
        if i:
            options.append((acc[i - 1, j], i - 1, j))
        if j:
            options.append((acc[i, j - 1], i, j - 1))
        _, i, j = min(options)
        path.append((i, j))
    return np.array(path[::-1])


# ---------- comparing ----------

@lru_cache(maxsize=64)
def _reference(wav: bytes) -> np.ndarray:
    """MFCCs of the model reading."""
    return mfcc(_decode(io.BytesIO(wav)))


def analyse(t: dict, ref_wav: bytes, learner_audio: bytes) -> dict:
    """Line up the learner's recording with the model reading (made at the same speed as `t`)
    and compare their melodies phrase by phrase. See the module docstring."""
    t = _copy(t)  # targets are cached; the learner's pitch goes on a copy
    ref_feats = _reference(ref_wav)
    x = _decode(io.BytesIO(learner_audio))
    if x.size < SR * 0.3:
        raise ValueError("The recording is too short. Press 🎤, say the whole line, then press ■.")
    x = x / (np.abs(x).max() + 1e-8)
    lo, hi = speech_span(x)
    if hi - lo < 15:
        raise ValueError("I couldn't hear your voice. Check the microphone and speak a little louder.")

    # Model frames from the first mora to the last; learner frames where they speak.
    moras = [m for ph in t["phrases"] for m in ph["moras"]]
    r0 = int(moras[0]["start"] * 100)
    r1 = min(len(ref_feats), int(np.ceil(moras[-1]["end"] * 100)) + 1)
    path = dtw(ref_feats[r0:r1], mfcc(x)[lo:hi])
    path[:, 0] += r0
    path[:, 1] += lo

    f0 = pitch_track(x)
    voiced = ~np.isnan(f0)
    if voiced[lo:hi].sum() < 10:
        raise ValueError("I couldn't find the pitch of your voice. Speak a little louder, in one breath.")
    st = 12 * np.log2(f0 / np.median(f0[lo:hi][voiced[lo:hi]]))

    def learner_st(t0: float, t1: float) -> float | None:
        frames = path[(path[:, 0] >= int(t0 * 100)) & (path[:, 0] <= int(t1 * 100)), 1]
        values = st[np.unique(frames)]
        values = values[~np.isnan(values)]
        return float(np.median(values)) if values.size >= 2 else None

    for m in moras:
        m["you"] = None
        if m["voiced"]:
            # the vowel carries the pitch; fall back to the whole mora when the vowel is too short
            m["you"] = learner_st(m["vowel_start"], m["end"])
            if m["you"] is None:
                m["you"] = learner_st(m["start"], m["end"])
            if m["you"] is not None:
                m["you"] = round(m["you"], 2)
    voiced_moras = sum(m["voiced"] for m in moras)
    if sum(m["you"] is not None for m in moras) < max(1, voiced_moras / 2):
        raise ValueError("Too much of the line was silent or unclear. Try again, a little louder and in one breath.")

    for ph in t["phrases"]:
        compare(ph)

    # The learner's pitch over time for drawing, on the model's timeline.
    contour = []
    for j in range(lo, hi):
        if voiced[j]:
            refs = path[path[:, 1] == j, 0]
            contour.append([round(float(refs.mean()) / 100, 3), round(float(st[j]), 2)])
    return {"phrases": t["phrases"], "contour": contour, "score": score(t["phrases"])}


def compare(ph: dict) -> None:
    """Set the phrase's verdict ("match", "close", "off", or None when too little was heard),
    its average distance from the model (`diff`, semitones) and each mora's `off`: how far the
    learner was above (+) or below (-) the model there, both melodies centred on their average."""
    for m in ph["moras"]:
        m["off"] = None
    ph.update(verdict=None, diff=None, too_flat=False)
    heard = [m for m in ph["moras"] if m["st"] is not None and m["you"] is not None]
    voiced = sum(m["st"] is not None for m in ph["moras"])
    if len(heard) < 2 or len(heard) < voiced / 2:
        return
    model = np.array([m["st"] for m in heard])
    you = np.array([m["you"] for m in heard])
    model, you = model - model.mean(), you - you.mean()
    for m, d in zip(heard, you - model):
        m["off"] = round(float(d), 1)
    diff = float(np.abs(you - model).mean())
    spread = np.sqrt((model ** 2).sum() * (you ** 2).sum())
    r = float((model * you).sum() / spread) if spread else 0.0
    range_ok = np.ptp(you) >= SHAPE_RANGE * np.ptp(model)
    same_shape = r >= SHAPE_R and range_ok
    ph["verdict"] = "match" if diff <= MATCH_ST or same_shape else "close" if diff <= CLOSE_ST else "off"
    ph["diff"] = round(diff, 1)
    ph["too_flat"] = bool(not range_ok and np.ptp(model) >= 2)   # the model moves; the learner hardly does


def score(phrases: list[dict]) -> int | None:
    """0-100: phrases that match count fully, close ones half, weighted by their moras."""
    judged = [ph for ph in phrases if ph["verdict"]]
    if not judged:
        return None
    weight = sum(len(ph["moras"]) for ph in judged)
    return round(100 * sum(POINTS[ph["verdict"]] * len(ph["moras"]) for ph in judged) / weight)


def _copy(t: dict) -> dict:
    return {"duration": t["duration"], "phrases": [{**ph, "moras": [dict(m) for m in ph["moras"]]} for ph in t["phrases"]]}


# ---------- self-check ----------

def _with_query_pitch(t: dict, query: dict) -> dict | None:
    """The target with another reading's own mora pitches as the learner's (what it really sang)."""
    if [len(p["moras"]) for p in query["accent_phrases"]] != [len(p["moras"]) for p in t["phrases"]]:
        return None
    ln = [m["pitch"] for ph in query["accent_phrases"] for m in ph["moras"] if m["pitch"] > 0]
    mid = np.median(ln)
    t = _copy(t)
    for ph, qph in zip(t["phrases"], query["accent_phrases"]):
        for m, qm in zip(ph["moras"], qph["moras"]):
            m["you"] = 12 * (qm["pitch"] - mid) / np.log(2) if qm["pitch"] > 0 and m["voiced"] else None
        compare(ph)
    return t


async def _self_check() -> None:
    """Other voices say each line as the engine does and with every accent moved. The verdicts
    from their audio should agree with the verdicts from the pitches they were given, the right
    readings should match and the moved ones shouldn't."""
    from . import lessons

    async with httpx.AsyncClient(timeout=60, base_url=tts.ENGINE_URL) as client:
        voices = {v["name"]: v["id"] for v in await tts.speakers() if v["style"] == "ノーマル"}
        model_voice = voices[tts.DEFAULT_SPEAKER_NAME]
        learners = [(voices[n], 1.0) for n in ("春日部つむぎ", "ずんだもん") if n in voices] + [(model_voice, 0.75)]

        async def query(text: str, speaker: int, move: bool) -> dict:
            q = (await client.post("/audio_query", params={"text": tts._for_engine(text), "speaker": speaker})).json()
            if move:
                for ph in q["accent_phrases"]:
                    ph["accent"] = 1 if ph["accent"] != 1 else len(ph["moras"])
                q["accent_phrases"] = (await client.post("/mora_pitch", params={"speaker": speaker},
                                                         json=q["accent_phrases"])).json()
            return q

        texts = [w for p in PAIRS for w, _ in p["words"]] + [e["jp"] for les in lessons.LESSONS[:8] for e in les["examples"][:1]]
        agree = total = 0
        passed = {False: [0, 0], True: [0, 0]}
        for text in texts:
            t = await target(text, model_voice)
            ref_wav = await tts.synthesize(text, model_voice, 1.0)
            for voice, speed in learners:
                for move in (False, True):
                    q = await query(text, voice, move)
                    truth = _with_query_pitch(t, q)
                    if truth is None:
                        continue
                    audio = (await client.post("/synthesis", params={"speaker": voice}, json={**q, "speedScale": speed})).content
                    try:
                        heard = analyse(scaled(t, 1.0), ref_wav, audio)
                    except ValueError as err:
                        print(f"  {text} voice {voice} x{speed}{' moved' if move else ''}: {err}")
                        continue
                    for a, b in zip(heard["phrases"], truth["phrases"]):
                        if a["verdict"] and b["verdict"]:
                            total += 1
                            agree += a["verdict"] == b["verdict"]
                    passed[move][0] += heard["score"] == 100
                    passed[move][1] += 1
                    if (heard["score"] == 100) == move:
                        print(f"  {text} voice {voice} x{speed}{' moved' if move else ''}: score {heard['score']}, "
                              f"from its pitches {score(truth['phrases'])}; "
                              + " ".join(f"{ph['verdict']}:{ph['diff']}" for ph in heard["phrases"]))
        print(f"verdicts from audio agree with verdicts from the voice's own pitches: {agree}/{total}")
        print(f"said right, every phrase matched: {passed[False][0]}/{passed[False][1]}; "
              f"accent moved, caught: {passed[True][1] - passed[True][0]}/{passed[True][1]}")


if __name__ == "__main__":
    import asyncio
    asyncio.run(_self_check())
