"""Deterministic sanity checks on the tutor's replies.

While the learner can't read kana yet, the tutor writes pairs like
わたしは がくせいです (watashi wa gakusei desu). The model occasionally gets
the kana and the romaji out of sync (がいしゃいん next to "kaishain"), which a
beginner can't spot. We convert the kana ourselves and flag disagreements.
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher
from functools import lru_cache

from . import kana

_EXTRA = {
    "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o", "ゎ": "wa", "ゔ": "vu",
    "ゃ": "ya", "ゅ": "yu", "ょ": "yo",
    # combinations used for loanwords (mostly written in katakana)
    "てぃ": "ti", "でぃ": "di", "とぅ": "tu", "どぅ": "du",
    "ふぁ": "fa", "ふぃ": "fi", "ふぇ": "fe", "ふぉ": "fo",
    "うぃ": "wi", "うぇ": "we", "うぉ": "wo",
    "しぇ": "she", "ちぇ": "che", "じぇ": "je", "つぁ": "tsa",
    "ゔぁ": "va", "ゔぃ": "vi", "ゔぇ": "ve", "ゔぉ": "vo",
}

_KANA = r"ぁ-ゖァ-ヺー"
# A kana-only phrase (spaces and punctuation allowed inside) followed by (romaji).
# It must not continue a kanji word or a bracketed reading: in 何(なに)をしましたか
# the kana after ")" belong to a longer phrase, so they can't be checked alone.
_PAIR = re.compile(
    rf"(?<![㐀-鿿々{_KANA})）])([{_KANA}][{_KANA}\s、。！？!?]*?)\s*[（(]([A-Za-zāīūēōÂâÔô' \-.,!?]+)[)）]"
)


@lru_cache(maxsize=1)
def _table() -> dict[str, str]:
    table = {i["kana"]: i["romaji"] for g in kana.groups("hiragana") for i in g["items"]}
    table.update(_EXTRA)
    return table


def kana_to_romaji(text: str) -> str | None:
    """Hepburn romaji for a kana string, or None if it holds anything else."""
    table = _table()
    hira = "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" or c == "ヴ" else c for c in text)
    out: list[str] = []
    double_next = False
    i = 0
    while i < len(hira):
        c = hira[i]
        if c in " 　、。！？!?…":
            i += 1
            continue
        if c == "っ":
            double_next = True
            i += 1
            continue
        if c == "ー":
            vowel = next((ch for ch in reversed("".join(out)) if ch in "aeiou"), "")
            out.append(vowel)
            i += 1
            continue
        syllable = table.get(hira[i:i + 2]) if i + 1 < len(hira) else None
        step = 2
        if syllable is None:
            syllable, step = table.get(c), 1
        if syllable is None:
            return None
        if double_next:
            syllable = syllable[0] + syllable
            double_next = False
        out.append(syllable)
        i += step
    return "".join(out)


def _canonical(romaji: str, strict: bool = False) -> str:
    """Erase spelling differences that don't change the word (ou/ō/oo, shi/si, wa/ha…).

    strict=True keeps long vowels and particles meaningful, for grading a typed
    reading (おばさん "obasan" is not おばあさん "obaasan").
    """
    s = romaji.lower()
    for macron, plain in {"ā": "aa", "ī": "ii", "ū": "uu", "ē": "ee", "ō": "ou", "â": "aa", "ô": "ou"}.items():
        s = s.replace(macron, plain)
    s = re.sub(r"[^a-z]", "", s)
    s = re.sub(r"m(?=[bpm])", "n", s)          # shimbun -> shinbun
    s = s.replace("tch", "cch")                 # matcha / maccha
    for a, b in (("shi", "si"), ("sh", "sy"), ("chi", "ti"), ("ch", "ty"),
                 ("tsu", "tu"), ("fu", "hu"), ("ji", "zi"), ("j", "zy")):
        s = s.replace(a, b)
    if strict:
        return s.replace("oo", "ou")  # おお and おう are both written "ō"
    # Particles first (は is "wa", へ is "e", を is "o"), so りんごを (ringo o)
    # collapses the same way on both sides in the long-vowel step below.
    s = s.replace("wa", "ha").replace("he", "e").replace("wo", "o")
    s = s.replace("ou", "o").replace("ei", "e")
    s = re.sub(r"([aeiou])\1+", r"\1", s)       # long vowels
    return s


_NOISE = re.compile(r"[\s、。，,.！？!?「」『』()（）…~〜ー\-]")


def appears_in(phrase: str, message: str) -> bool:
    """Did the learner actually write this phrase? Used to reject "mistakes"
    the model invents (small models sometimes log corrections for Japanese the
    learner never wrote). Compares by sound, so a correction written in kana
    still matches a message typed in romaji."""
    p, m = _NOISE.sub("", phrase), _NOISE.sub("", message)
    if len(p) < 2:
        return False  # a lone particle like は matches almost any message
    if p in m:
        return True
    p_romaji = kana_to_romaji(p)
    if p_romaji is None:
        return False
    m_romaji = kana_to_romaji(m) if kana_to_romaji(m) is not None else m
    return _canonical(p_romaji) in _canonical(m_romaji)


def transcribed(wrong: str, correct: str) -> bool:
    """Is this "correction" only the learner's romaji written again in Japanese script, with the
    same sounds (watashi wa gakusei desu -> 私は学生です)? Then nothing was wrong. A real fix
    of romaji (gakou -> 学校, gakkou) still differs by sound."""
    if not re.search(r"[A-Za-z]", wrong) or re.search(r"[぀-ヿ㐀-鿿]", wrong):
        return False
    from .speech import _reading  # the analyzer, loaded only when needed
    spoken = kana_to_romaji(_reading(correct))
    written = re.sub(r"[^a-zāīūēōâô]", "", wrong.lower())
    return spoken is not None and bool(written) and _canonical(spoken) == _canonical(written)


def same_reading(kana_text: str, romaji: str) -> bool:
    """Does typed romaji spell this kana? Accepts ō/ou/oo, shi/si and friends,
    but a missing long vowel or small っ is a real mistake."""
    expected = kana_to_romaji(kana_text)
    return expected is not None and _canonical(expected, strict=True) == _canonical(romaji, strict=True)


def reading_answer(reading: str, answer: str, word: str = "") -> bool:
    """Is a typed answer this word? In romaji (as strict as same_reading), in kana, or the word
    itself as written (a Japanese keyboard turns たべる into 食べる)."""
    answer = re.sub(r"[\s　]+", "", answer)
    if not answer:
        return False
    if answer in (word, reading):
        return True
    if re.fullmatch(f"[{_KANA}]+", answer):
        answer = kana_to_romaji(answer) or ""
    reading = reading.strip("～")  # ～円 is read en
    # A final は is the particle, read wa: こんにちは is konnichiwa (and こんにちわ is a common spelling).
    spoken = [reading] + ([reading[:-1] + "わ"] if reading.endswith("は") else [])
    return any(same_reading(r, answer) for r in spoken)


# What a corrected sentence may change without changing anything (a small model "corrected" 。 to ？).
# The long-vowel mark ー isn't in it: コヒー → コーヒー is a real fix.
NOT_A_FIX = re.compile(r"[\s。、．，,.！？!?「」『』\"'“”‘’・…-]+")
_JAPANESE = re.compile(r"[぀-ヿ㐀-鿿々]")
_KANJI = re.compile(r"[㐀-鿿々]")


def same_sentence(answer: str, correct: str) -> str:
    """How a learner's corrected sentence compares with the right version: "same" (punctuation and
    spaces aside), "same sounds" (kana where it has kanji, or romaji with the same sounds) or
    "different". Kanji the right version doesn't have make it different, even when they sound the
    same: choosing the right kanji can be the fix."""
    a, c = NOT_A_FIX.sub("", answer), NOT_A_FIX.sub("", correct)
    if not a:
        return "different"
    if a == c:
        return "same"
    if not _JAPANESE.search(a):
        return "same sounds" if transcribed(answer, correct) else "different"
    if set(_KANJI.findall(a)) <= set(_KANJI.findall(c)):
        from .speech import _reading  # the analyzer, loaded only when needed
        if _reading(a) == _reading(c):
            return "same sounds"
    return "different"


def sentence_diff(answer: str, correct: str) -> list[list[str]]:
    """A learner's corrected sentence against the right version, character by character:
    [["same", "私"], ["extra", "わ"], ["missing", "は"], ...]: "extra" is only in the answer,
    "missing" only in the right version; punctuation and spaces are left out, as they don't count.
    Empty when the answer isn't in Japanese script."""
    a, c = NOT_A_FIX.sub("", answer), NOT_A_FIX.sub("", correct)
    if not _JAPANESE.search(a):
        return []
    out = []
    for tag, i1, i2, j1, j2 in SequenceMatcher(None, a, c, autojunk=False).get_opcodes():
        if tag == "equal":
            out.append(["same", a[i1:i2]])
            continue
        if i2 > i1:
            out.append(["extra", a[i1:i2]])
        if j2 > j1:
            out.append(["missing", c[j1:j2]])
    return out


def _spaced_like(expected: str, written: str) -> str:
    """Copy the word breaks of `written` onto `expected` so the two line up:
    ("watashihagaishaindesu", "watashi wa kaishain desu") -> "watashi wa gaishain desu"."""
    words = written.lower().split()
    flat = "".join(words)
    breaks, pos = [], 0
    for w in words[:-1]:
        pos += len(w)
        breaks.append(pos)

    ops = SequenceMatcher(None, flat, expected, autojunk=False).get_opcodes()
    cuts = set()
    for p in breaks:
        for _tag, i1, i2, j1, j2 in ops:
            if i1 <= p < i2 or (p == i2 and i1 == i2):
                cuts.add(j1 + min(p - i1, j2 - j1))
                break
    spaced = "".join((" " if n in cuts else "") + ch for n, ch in enumerate(expected)).split()

    # Show particles the way they're pronounced: は "wa", へ "e", を "o".
    if len(spaced) == len(words):
        spaced = [w if (s, w) in {("ha", "wa"), ("he", "e"), ("wo", "o")} else s
                  for s, w in zip(spaced, words, strict=True)]
    return " ".join(spaced)


def romaji_mismatches(text: str) -> list[dict]:
    """[{"kana": "がいしゃいん", "expected": "gaishain", "written": "kaishain"}, ...]"""
    found = []
    for m in _PAIR.finditer(text):
        phrase, written = m.group(1).strip(), m.group(2).strip()
        expected = kana_to_romaji(phrase)
        if not expected:
            continue
        a, b = _canonical(expected), _canonical(written)
        if a == b:
            continue
        # Very different means the brackets hold a translation, not romaji.
        if SequenceMatcher(None, a, b).ratio() < 0.6:
            continue
        found.append({"kana": phrase, "expected": _spaced_like(expected, written), "written": written})
    return found
