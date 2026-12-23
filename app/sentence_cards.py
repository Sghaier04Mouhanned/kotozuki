"""Sentence cards: the example sentences of the lessons you finished, reviewed two ways.

A listening card plays the sentence: you may type what you heard (checked by its sounds), then see
it with furigana and its English, and grade how well you understood. A grammar card shows the
sentence with a particle or a verb ending left out, and its English: you type what goes there.

The part left out is the lesson's own point when the sentence has it (the bold words of the
lesson's points and its Japanese title: を in a lesson on を, ました in one on the polite past),
then a particle that carries meaning (を, に, で...), then a verb ending, then any other particle.
Particles that would fit as well (は for が) count as "fits too", as in the practice quiz.
"""

from __future__ import annotations

import re

from . import checks, quiz

# Particles a grammar card may leave out, the ones that carry the most meaning first.
PARTICLES = ("を", "に", "で", "へ", "と", "から", "まで", "が", "の", "も", "か", "は")
_TELLING = 8  # を ... が: the first eight; の, も, か, は come after verb endings
ALSO_OK = quiz._ALSO_OK
_KANA_ONLY = re.compile(r"^[ぁ-ゖー]+$")
_SPOKEN = {"は": "わ", "へ": "え", "を": "お"}  # particles said differently from their kana
_FINAL = ("か", "よ", "ね", "よね", "な")  # particles that close a sentence after its ending


def lesson_focus(lesson: dict | None) -> str:
    """The words a lesson is about: its Japanese title and the bold words of its points."""
    if not lesson:
        return ""
    bold = [m for p in lesson.get("points", []) for m in re.findall(r"\*\*(.+?)\*\*", p)]
    return " ".join([lesson.get("jp_title", ""), *bold])


def blank(segments: list[dict], focus: str = "") -> dict | None:
    """The part of a sentence a grammar card leaves out: {"start", "end"} (segment indexes, end
    excluded), "answer" (its kana) and "kind" ("particle" or "ending"); None when there is none."""
    candidates = []  # (group, rank, start, end, answer, kind)
    for i, s in enumerate(segments):
        if s.get("p") == "particle" and s["t"] in PARTICLES:
            rank = PARTICLES.index(s["t"])
            candidates.append((1 if rank < _TELLING else 3, rank, i, i + 1, s["t"], "particle"))
        # a verb's ending: the auxiliaries after it (見 + まし + た), not after the い of ている
        if s.get("p") == "verb" and i + 1 < len(segments) and segments[i + 1].get("p") == "auxiliary" \
                and not (i > 0 and segments[i - 1]["t"] in ("て", "で")):
            j = i + 1
            while j < len(segments) and segments[j].get("p") == "auxiliary":
                j += 1
            answer = "".join(x["t"] for x in segments[i + 1:j])
            # only a whole ending, the one the sentence ends on (not なけれ of なければ)
            ends = j == len(segments) or segments[j]["t"] in _FINAL or segments[j]["t"][:1] in "。？！?!"
            # not in set phrases: おはようございます, いただきます, よろしくお願いします
            set_phrase = s.get("b") == "ござる" or (answer == "ます" and not any(x.get("p") == "particle" for x in segments))
            if _KANA_ONLY.match(answer) and ends and not set_phrase:
                candidates.append((2, 0, i + 1, j, answer, "ending"))
    if not candidates:
        return None

    def taught(c) -> bool:  # the lesson's point: the part, standing alone in its bold words
        if c[5] == "particle":
            return bool(re.search(rf"(?<![ぁ-ゖ]){re.escape(c[4])}(?![ぁ-ゖ])", focus))
        return c[4] in focus

    best = min(candidates, key=lambda c: (not taught(c), c[0], c[1], c[2]))
    return {"start": best[2], "end": best[3], "answer": best[4], "kind": best[5]}


def blanked(segments: list[dict], b: dict) -> list[dict]:
    return [*segments[:b["start"]], {"t": "（　）"}, *segments[b["end"]:]]


def _says(answer: str, typed: str) -> bool:
    readings = {answer} | ({_SPOKEN[answer]} if answer in _SPOKEN else set())
    return any(checks.reading_answer(r, typed) for r in readings)


def check(answer: str, typed: str) -> dict:
    """A typed answer for the blank (kana or romaji: を as o or wo, は as wa): right, or another
    particle that fits there too."""
    if _says(answer, typed):
        return {"correct": True, "fits": False, "answer": answer}
    fits = any(_says(other, typed) for other in ALSO_OK.get(answer, ()))
    return {"correct": False, "fits": fits, "answer": answer}
