"""Sensei's whiteboard: an answer drawn step by step while Sensei speaks.

The model never draws. It writes a short list of board steps in JSON (a Japanese line, a circle
around part of it, an arrow, a note, a table filled a row at a time, a kanji, a pitch accent),
and the app checks every step before anything is shown:

- every kanji must be a real Japanese one (in KANJIDIC2 or KanjiVG, and known to the analyzer);
- readings are never the model's: the furigana and romaji come from the same analyzer and
  dictionary as everywhere else, kanji facts and strokes from KANJIDIC2 and KanjiVG, pitch
  patterns from the voice engine;
- circles and arrows must point at text that is really in their line, rows must fit their table;
- next to a pitch step, the model may not describe high and low itself (asked live, it once gave
  雨 and 飴 the wrong way round): the pattern drawn is the engine's;
- sizes are limited (steps, lines, characters), so a board stays one idea on one screen;
- no leftover JSON or HTML in what is shown or said, and no table left without rows (a small
  local model did both).

A board with problems goes back to the model once with the list; whatever is still wrong after
that is left off the board. One board costs one text answer (two when it goes back), counted
as one Sensei reply; on the website, asking for boards is part of Plus (the "board" allowance in
app/membership.py). Anyone can play the sample boards in app/board_samples.json, and learners
can save boards to their notebook (app/board_api.py).

    python -m app.board            asks the website's model (Gemini) the twenty typical questions and
                                   reports what the checks found
    python -m app.board --local    the same with the model chosen in this app's ⚙ settings
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path

import httpx

from . import furigana, kanji, llm, profile, story, tutor

STEP_TYPES = ("write", "note", "circle", "arrow", "table", "row", "kanji", "pitch")
MAX_STEPS = 14
MAX_LINES = 6           # Japanese lines written on one board
MAX_LINE = 40           # characters in one Japanese line
MAX_EN = 120            # an English translation under a line
MAX_NOTE = 90
MAX_SAY = 300           # what Sensei says during one step
MAX_TITLE = 60
MAX_LABEL = 24
MAX_TABLES = 2
COLUMNS = (2, 4)
MAX_ROWS = 8
MAX_CELL = 24
MAX_KANJI = 3
MAX_PITCH = 3
MAX_PITCH_TEXT = 12
MAX_QUESTION = 500
MAX_FIXES = 1           # times a board goes back to the model with its problems
DRAWN = ("write", "note", "table")  # a board needs at least one of these

QUESTIONS = [  # typical questions, checked live by `python -m app.board` and in tests/test_board.py
    "Why is it は and not が in 私は学生です?",
    "What's the difference between に and で for places?",
    "How do I make the て-form of 行く?",
    "How do I write 曜?",
    "Is 雨 (rain) said differently from 飴 (candy)?",
    "How do I conjugate 食べる into the polite forms?",
    "What does の do in 私の本?",
    "When do I use を?",
    "What's the difference between 見る and 見える?",
    "How do I count people in Japanese?",
    "Why is it 一つ but 一人?",
    "How do I say 'I want to eat sushi'?",
    "What's the difference between これ, それ and あれ?",
    "How do i-adjectives become past tense?",
    "How does the potential form work, like 話せる?",
    "What's the difference between あげる, くれる and もらう?",
    "How do I read 生 in 先生, 生きる and 生まれる?",
    "When do I use ている?",
    "How do I say 'because' with から and ので?",
    "What does ～たことがある mean?",
]

_JAPANESE = re.compile(r"[぀-ヿ㐀-䶿一-鿿々]")
_KANJI = re.compile(r"[㐀-䶿一-鿿豈-﫿]")  # not 々, which repeats the kanji before it
_ASCII_LETTER = re.compile(r"[A-Za-z]")
# 学校(がっこう), 学校（gakkou）: the app adds readings and romaji itself.
_READING = re.compile(r"(?<=[㐀-䶿一-鿿々ぁ-ゖァ-ヺー])\s*[（(][ぁ-ゖァ-ヺー・\s]+[)）]")
_ROMAJI = re.compile(r"(?<=[^\x00-\x7F])\s*[（(][A-Za-zāīūēōÂâÎîÛûÊêÔô' .,\-]+[)）]")
# Words that describe a pitch pattern: on a board with a pitch step, only the engine's pattern is shown.
_PITCH_WORDS = re.compile(r"\b(high|low|rises?|rising|drops?|dropping|falls?|falling|goes up|goes down)\b", re.I)
_PITCH_WORDS_PROBLEM = ("describes the pitch in words; leave high and low to the pitch steps, which the app draws "
                        "from its voice engine")
# Pieces of JSON or HTML left in a text (`"}, <li>{` at the end of a spoken line, from a small local model).
_DEBRIS = re.compile(r"[{}]|</?[A-Za-z][^<>]*>")  # "->" is a fine arrow


class BoardError(Exception):
    """A board that couldn't be drawn, in words for the learner."""


class _Bad(Exception):
    """One step that can't go on the board."""


# ---------- checking ----------

def _kanji_data() -> bool:
    return kanji.available() or kanji.STROKES_DIR.exists()


def _is_real(ch: str) -> bool:
    return (kanji.available() and kanji.get(ch) is not None) or bool(kanji.strokes(ch))


def not_japanese(text: str) -> list[str]:
    """Kanji in `text` that aren't Japanese (not in KANJIDIC2 or KanjiVG, like the Chinese 语),
    and words with kanji the analyzer doesn't know."""
    if not _KANJI.search(text):
        return []
    bad = [ch for ch in dict.fromkeys(_KANJI.findall(text)) if not _is_real(ch)] if _kanji_data() else []
    for word in furigana._tagger()(text):
        if word.is_unk and _KANJI.search(word.surface) and not any(ch in word.surface for ch in bad):
            bad.append(word.surface)
    return bad


def _text(value, limit: int, what: str, *, required: bool = False) -> str:
    text = " ".join(str(value).split()) if isinstance(value, (str, int, float)) else ""
    if required and not text:
        raise _Bad(f"{what} is missing")
    if len(text) > limit:
        raise _Bad(f"{what} is {len(text)} characters long; at most {limit}")
    if _DEBRIS.search(text):
        raise _Bad(f"{what} has pieces of JSON or HTML in it (braces or tags); write plain text")
    fake = not_japanese(text)
    if fake:
        raise _Bad(f"{what} uses {', '.join(fake)}, which {'is' if len(fake) == 1 else 'are'}n't standard Japanese")
    return text


def _ja(value, limit: int, what: str) -> str:
    """Japanese for the board: no readings or romaji in brackets, no Markdown, no spaces
    between Japanese words."""
    text = str(value) if isinstance(value, str) else ""
    text = _ROMAJI.sub("", _READING.sub("", text))
    text = re.sub(r"[*_`#]", "", text)
    text = re.sub(r"(?<=[^\x00-\x7F])\s+(?=[^\x00-\x7F])", "", text.strip())
    text = _text(text, limit, what, required=True)
    if not _JAPANESE.search(text):
        raise _Bad(f"{what} has no Japanese in it")
    return text


def _find(line: str, part: str, nth: int, what: str) -> tuple[int, int]:
    """Where the nth `part` is in `line`, as (start, end) character offsets."""
    start = -1
    for _ in range(nth):
        start = line.find(part, start + 1)
        if start < 0:
            break
    if start < 0:
        times = line.count(part)
        raise _Bad(f'{what} "{part}" is not in the line "{line}"' if not times else
                   f'{what} "{part}" appears {times} time(s) in "{line}", not {nth}')
    return start, start + len(part)


def _nth(value) -> int:
    try:
        n = int(value or 1)
    except (TypeError, ValueError):
        raise _Bad('"nth" must be a number') from None
    if n < 1:
        raise _Bad('"nth" starts at 1')
    return n


def _join_lone_words(steps: list) -> list:
    """Words to say written as a step of their own ({"do": "say", "say": ...}, or a step with only
    "say"; a small local model does it) are said with the step before, or the first one."""
    out: list = []
    waiting = ""  # words before any step that draws
    for step in steps:
        lone = (isinstance(step, dict) and step.get("do") in (None, "", "say")
                and isinstance(step.get("say") or step.get("text"), str)
                and not set(step) - {"do", "say", "text", "id"})
        if not lone:
            if waiting and isinstance(step, dict):
                step = {**step, "say": " ".join(w for w in (waiting, str(step.get("say") or "")) if w)}
                waiting = ""
            out.append(step)
            continue
        words = str(step.get("say") or step.get("text")).strip()
        if out and isinstance(out[-1], dict):
            out[-1] = {**out[-1], "say": " ".join(w for w in (str(out[-1].get("say") or ""), words) if w)}
        else:
            waiting = " ".join(w for w in (waiting, words) if w)
    return out


def check(raw: dict) -> tuple[dict, list[str]]:
    """The board with every step that passed, and the problems found, in words for the model."""
    problems: list[str] = []
    try:
        title = _text(raw.get("title"), MAX_TITLE, "The title") or "Sensei's board"
    except _Bad as bad:
        problems.append(f"{bad}.")
        title = "Sensei's board"
    steps = raw.get("steps")
    if not isinstance(steps, list):
        return {"title": title, "steps": []}, ['"steps" must be a list of steps.']
    steps = _join_lone_words(steps)
    if len(steps) > MAX_STEPS:
        problems.append(f"The board has {len(steps)} steps; at most {MAX_STEPS}.")
        steps = steps[:MAX_STEPS]

    lines: dict[str, str] = {}     # line id -> its Japanese
    tables: dict[str, int] = {}    # table id -> number of columns
    rows: dict[str, int] = {}
    count = {"write": 0, "kanji": 0, "pitch": 0}
    shows_pitch = any(isinstance(s, dict) and s.get("do") == "pitch" for s in steps)
    out: list[dict] = []
    for n, step in enumerate(steps, start=1):
        try:
            if not isinstance(step, dict):
                raise _Bad("is not an object")
            do = step.get("do")
            if do not in STEP_TYPES:
                raise _Bad(f'has an unknown "do": {do!r}; use one of {", ".join(STEP_TYPES)}')
            clean = {"do": do}
            try:
                say = _text(step.get("say"), MAX_SAY, '"say"')
            except _Bad as bad:
                if not _DEBRIS.search(str(step.get("say"))):
                    raise
                problems.append(f"Step {n} ({do}) {bad}.")
                say = ""  # the step stays, silent
            if do == "write":
                count["write"] += 1
                if count["write"] > MAX_LINES:
                    raise _Bad(f"is line {count['write']}; a board has at most {MAX_LINES}")
                line_id = str(step.get("id") or f"line{n}")
                if line_id in lines:
                    raise _Bad(f'uses the line id "{line_id}" twice')
                clean |= {"id": line_id, "ja": _ja(step.get("ja"), MAX_LINE, '"ja"'),
                          "en": _text(step.get("en"), MAX_EN, '"en"')}
                lines[line_id] = clean["ja"]
            elif do == "note":
                clean["text"] = _text(step.get("text"), MAX_NOTE, '"text"', required=True)
                if shows_pitch and _PITCH_WORDS.search(clean["text"]):
                    raise _Bad(_PITCH_WORDS_PROBLEM)
            elif do in ("circle", "arrow"):
                line_id = str(step.get("line") or "")
                if line_id not in lines:
                    raise _Bad(f'points at line "{line_id}", which isn\'t on the board before it')
                line = lines[line_id]
                clean |= {"line": line_id, "label": _text(step.get("label"), MAX_LABEL, '"label"')}
                if do == "circle":
                    part = _ja(step.get("part"), MAX_LINE, '"part"')
                    clean |= {"part": part}
                    nth = _nth(step.get("nth"))
                    clean["start"], clean["end"] = _find(line, part, nth, '"part"')
                    if nth > 1:  # kept, so a saved board checks the same again
                        clean["nth"] = nth
                else:
                    ends = {}
                    for end in ("from", "to"):
                        part = _ja(step.get(end), MAX_LINE, f'"{end}"')
                        ends[end] = (part, _find(line, part, 1, f'"{end}"'))
                    if ends["from"][1] == ends["to"][1]:
                        raise _Bad('has the same "from" and "to"')
                    clean |= {"from": ends["from"][0], "to": ends["to"][0],
                              "from_span": list(ends["from"][1]), "to_span": list(ends["to"][1])}
            elif do == "table":
                table_id = str(step.get("id") or f"table{n}")
                if table_id in tables:
                    raise _Bad(f'uses the table id "{table_id}" twice')
                if len(tables) >= MAX_TABLES:
                    raise _Bad(f"is table {len(tables) + 1}; a board has at most {MAX_TABLES}")
                head = step.get("head")
                if not isinstance(head, list) or not COLUMNS[0] <= len(head) <= COLUMNS[1]:
                    raise _Bad(f'needs "head": a list of {COLUMNS[0]} to {COLUMNS[1]} column headings')
                clean |= {"id": table_id, "head": [_text(h, MAX_CELL, "A heading", required=True) for h in head]}
                tables[table_id], rows[table_id] = len(head), 0
            elif do == "row":
                table_id = str(step.get("table") or "")
                if table_id not in tables:
                    raise _Bad(f'fills table "{table_id}", which isn\'t on the board before it')
                cells = step.get("cells")
                if not isinstance(cells, list) or len(cells) != tables[table_id]:
                    raise _Bad(f'needs "cells": one per column ({tables[table_id]})')
                if rows[table_id] >= MAX_ROWS:
                    raise _Bad(f"is row {rows[table_id] + 1} of its table; at most {MAX_ROWS}")
                clean |= {"table": table_id,
                          "cells": [_ja(c, MAX_CELL, "A cell") if _JAPANESE.search(str(c)) else
                                    _text(c, MAX_CELL, "A cell", required=True) for c in cells]}
                rows[table_id] += 1
            elif do == "kanji":
                ch = str(step.get("char") or "").strip()
                if len(ch) != 1 or not _KANJI.fullmatch(ch):
                    raise _Bad(f'needs "char": one kanji, not {ch!r}')
                if not _is_real(ch):
                    raise _Bad(f"draws {ch}, which isn't a Japanese kanji")
                if not kanji.strokes(ch):
                    raise _Bad(f"draws {ch}, which the app has no stroke order for")
                count["kanji"] += 1
                if count["kanji"] > MAX_KANJI:
                    raise _Bad(f"is kanji {count['kanji']}; a board draws at most {MAX_KANJI}")
                clean["char"] = ch
            elif do == "pitch":
                ja = _ja(step.get("ja"), MAX_PITCH_TEXT, '"ja"')
                if _ASCII_LETTER.search(ja):
                    raise _Bad('"ja" must be Japanese only')
                count["pitch"] += 1
                if count["pitch"] > MAX_PITCH:
                    raise _Bad(f"is pitch accent {count['pitch']}; a board shows at most {MAX_PITCH}")
                clean["ja"] = ja
            if shows_pitch and _PITCH_WORDS.search(say):
                problems.append(f"Step {n} ({do}) \"say\" {_PITCH_WORDS_PROBLEM}.")
                say = ""  # the step stays, without those words
            if say:
                clean["say"] = say
            out.append(clean)
        except _Bad as bad:
            problems.append(f"Step {n} ({step.get('do') if isinstance(step, dict) else '?'}) {bad}.")
    for table_id, count_rows in rows.items():
        if not count_rows:  # an empty table teaches nothing
            problems.append(f'The table "{table_id}" has no rows: add "row" steps or leave it out.')
            out = [s for s in out if not (s["do"] == "table" and s["id"] == table_id)]
    board = {"title": title, "steps": out}
    if not drawable(board):
        problems.append("Nothing is written on the board: it needs a write, note or table step.")
    return board, problems


def drawable(board: dict) -> bool:
    return any(s["do"] in DRAWN for s in board["steps"])


def parse(text: str) -> dict:
    """The JSON object in a reply (models sometimes wrap it in ``` fences or add words)."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("no JSON object in the reply")
    data = json.loads(text[start:end + 1])
    if not isinstance(data, dict):
        raise ValueError("the reply isn't a JSON object")
    return data


# ---------- what the page needs ----------

async def _pitch(ja: str, own_voice: bool = True) -> list[dict] | None:
    """The word's accent phrases from the voice engine, or None when it isn't running; in the
    learner's chosen voice, or the default one (`own_voice=False`: nobody may be signed in)."""
    from .pitch_api import _drawable, _speaker
    from . import pitch, tts
    try:
        speaker = (await _speaker())[0] if own_voice else await tts.default_speaker()
        if speaker is None:
            return None
        return _drawable((await pitch.target(ja, speaker))["phrases"])
    except (httpx.HTTPError, KeyError, ValueError):
        return None


async def resolve(board: dict, own_voice: bool = True) -> dict:
    """A checked board with everything the page draws: furigana and romaji from the analyzer,
    kanji strokes and facts from KanjiVG and KANJIDIC2, pitch patterns from the voice engine
    (in the learner's voice, or the default one with `own_voice=False`)."""
    steps = []
    for step in board["steps"]:
        step = dict(step)
        if step["do"] == "write":
            step["segments"] = furigana.annotate(step["ja"])
            step["romaji"] = story.romaji(step["segments"])
        elif step["do"] == "note":
            step["segments"] = furigana.annotate(step["text"])
        elif step["do"] == "row":
            step["segments"] = [furigana.annotate(c) for c in step["cells"]]
        elif step["do"] == "kanji":
            step["strokes"] = kanji.strokes(step["char"])
            facts = kanji.get(step["char"]) if kanji.available() else None
            if facts:
                step |= {"meanings": facts["meanings"][:3], "on": facts["on"], "kun": facts["kun"],
                         "level": facts["group"] if facts["group"] != "lessons" else None}
        elif step["do"] == "pitch":
            step["segments"] = furigana.annotate(step["ja"])
            step["phrases"] = await _pitch(step["ja"], own_voice)
        steps.append(step)
    return {**board, "steps": steps}


# ---------- sample boards ----------

SAMPLES_FILE = Path(__file__).with_name("board_samples.json")
_samples: list[dict] | None = None


def sample_boards() -> list[dict]:
    """The hand-read sample boards: [{"id", "question", "board"}], checked, not yet resolved."""
    data = json.loads(SAMPLES_FILE.read_text(encoding="utf-8"))
    return [{**s, "board": check(s["board"])[0]} for s in data["samples"]]


async def samples() -> list[dict]:
    """The sample boards ready to play, kept once every pitch line came from the engine. They
    are the same for everyone, signed in or not, so their pitch lines are in the default voice."""
    global _samples
    if _samples is not None:
        return _samples
    ready = [{**s, "board": await resolve(s["board"], own_voice=False)} for s in sample_boards()]
    if all(step.get("phrases") is not None for s in ready for step in s["board"]["steps"] if step["do"] == "pitch"):
        _samples = ready
    return ready


# ---------- asking Sensei ----------

_PROMPT = """\
You are Sensei, a warm, patient Japanese tutor inside a study app. This time you answer on a \
whiteboard: the app draws your answer step by step while you say each step's "say" line aloud.

## The learner
{learner}
{progress}
{level_rule}
{romaji_rule}

## The board
Answer the learner's question with one idea, as a teacher would at a real whiteboard: write an \
example, mark it up, explain. Use 4 to 10 steps (never more than {max_steps}). The step types:
- write: a Japanese line, with its English. {{"do": "write", "id": "a", "ja": "私は学生です。", "en": "I am a student.", "say": "Here's a simple sentence."}}
  At most {max_lines} lines on a board, each at most {max_line} characters. Normal Japanese script with kanji where a \
textbook uses them; the app adds the furigana and romaji, so never put readings or romaji in brackets.
- circle: a circle around part of a line written before. {{"do": "circle", "line": "a", "part": "は", "label": "topic", "say": "は marks the topic: what we talk about."}}
  Copy "part" exactly from that line; add "nth": 2 for its second appearance in the line.
- arrow: an arrow between two parts of one line. {{"do": "arrow", "line": "a", "from": "私", "to": "学生", "label": "私 = 学生"}}
- note: a short English note on the board, Japanese words welcome. {{"do": "note", "text": "は marks the topic"}}
  At most {max_note} characters.
- table: an empty table with {min_cols} to {max_cols} column headings, then one "row" step per row, so the table \
fills in a row at a time; at most {max_rows} rows. Good for conjugations and comparisons.
  {{"do": "table", "id": "t", "head": ["Dictionary form", "ます form"]}} then {{"do": "row", "table": "t", "cells": ["食べる", "食べます"]}}
{kanji_line}- pitch: a word's pitch accent, drawn from the app's voice engine (at most {max_pitch}, each at most \
{max_pitch_text} characters). {{"do": "pitch", "ja": "雨"}} The drawing shows which moras are high and low, so \
never describe them yourself (no "high", "low", "rises" or "drops" anywhere on a board with a pitch step): say \
"listen to the pattern" instead.
Every step can have "say": what you say while it's drawn, one or two short sentences (at most {max_say} \
characters) in English, with Japanese words in Japanese script. "say" goes inside the step it explains; there is \
no "say" step. Labels at most {max_label} characters, cells {max_cell}.

## Rules
- Only real, standard Japanese. If something depends on context or region, say so; never invent rules.
- Circles and arrows must point at text that is really in their line.
- The last step's "say" gives the learner one small question or task to try.
- If the question isn't about Japanese, answer with a single note saying you can only help with Japanese.

Return only the JSON object, no other text:
{{"title": "a short English title", "steps": [ ... ]}}
"""

_KANJI_LINE = ("- kanji: one kanji drawn stroke by stroke (at most {max_kanji}); the app adds its readings and "
               'meaning. {{"do": "kanji", "char": "曜"}}\n')


def prompt(conn, question: str) -> list[dict]:
    progress, romaji_rule = tutor._progress(conn)
    limits = {"max_steps": MAX_STEPS, "max_lines": MAX_LINES, "max_line": MAX_LINE, "max_note": MAX_NOTE,
              "min_cols": COLUMNS[0], "max_cols": COLUMNS[1], "max_rows": MAX_ROWS, "max_pitch": MAX_PITCH,
              "max_pitch_text": MAX_PITCH_TEXT, "max_say": MAX_SAY, "max_label": MAX_LABEL, "max_cell": MAX_CELL,
              "max_kanji": MAX_KANJI}
    system = _PROMPT.format(learner=profile.learner_lines(conn), progress=progress, romaji_rule=romaji_rule,
                            level_rule=tutor._level_rule(conn),
                            kanji_line=_KANJI_LINE.format(**limits) if _kanji_data() else "", **limits)
    return [{"role": "system", "content": system}, {"role": "user", "content": question.strip()}]


def _fix_request(problems: list[str]) -> str:
    return ("The app checked your board and found these problems:\n" + "\n".join(f"- {p}" for p in problems)
            + "\nFix them and return the whole board again as the JSON object only.")


async def _complete(messages: list[dict], feature: str, choose=None) -> tuple[str, str]:
    """The whole reply from Sensei's model. A reply cut off halfway is asked for once more; an
    overloaded model, or one cut off twice, hands over to the lighter fallback. `feature` is the
    usage record's: "board" counts as a Sensei reply (failed calls never do), "board-fix" only in
    tokens."""
    from .chat_api import _busy_until, _current_llm, BUSY_COOLDOWN
    provider, model = await (choose or _current_llm)()
    if provider.fallback and _busy_until.get((provider.id, model), 0) > time.time():
        model = provider.fallback
    for attempt in range(1, 4):
        try:
            pieces = [p async for p in llm.stream_chat(provider, model, messages, feature, json_only=True)]
            return "".join(pieces), model
        except llm.LLMError as err:
            if attempt == 3 or not err.retryable:
                raise
            if err.cut_off and attempt == 1:
                continue
            if provider.fallback and model != provider.fallback:
                _busy_until[(provider.id, model)] = time.time() + BUSY_COOLDOWN
                model = provider.fallback
            elif not err.cut_off:
                raise
    raise AssertionError("unreachable")


async def write(messages: list[dict], choose=None) -> dict:
    """A checked, resolved board for `prompt(conn, question)`:
    {"board": ..., "model": ..., "fixes": rounds sent back, "left_off": problems still there at the end}.
    `choose` picks the model (Sensei's, chat_api._current_llm, by default)."""
    result = await draft(messages, lambda m, feature: _complete(m, feature, choose))
    return result | {"board": await resolve(result["board"])}


async def draft(messages: list[dict], complete) -> dict:
    """write() without resolving: the checked board, as the model wrote it after at most
    MAX_FIXES rounds of its problems sent back. `complete(messages, feature)` returns
    (reply, model); app/evals.py passes its own, to measure one model."""
    reply, model = await complete(messages, "board")
    fixes = 0
    while True:
        try:
            board, problems = check(parse(reply))
        except ValueError as err:
            board, problems = None, [f"The reply wasn't the JSON object asked for ({err})."]
        if not problems or fixes >= MAX_FIXES:
            break
        fixes += 1
        messages = messages + [{"role": "assistant", "content": reply},
                               {"role": "user", "content": _fix_request(problems)}]
        reply, model = await complete(messages, "board-fix")
    if board is None or not drawable(board):
        raise BoardError("Sensei couldn't draw a board for that. Try asking again, or ask in the chat.")
    return {"board": board, "model": model, "fixes": fixes, "left_off": problems}


# ---------- the live check ----------

async def _live(choose=llm.server_choice, pause: float = 6) -> int:
    """Ask the model each typical question and report what the checks found. The pause keeps a
    free-tier key under its requests per minute."""
    import asyncio
    from .db import connect
    clean = 0
    for n, question in enumerate(QUESTIONS, start=1):
        if n > 1:
            await asyncio.sleep(pause)
        with connect() as conn:
            messages = prompt(conn, question)
        started = time.monotonic()
        try:
            result = await write(messages, choose)
        except (BoardError, llm.LLMError) as err:
            print(f"{n:2}. FAILED  {question}\n    {err}")
            continue
        board = result["board"]
        kinds = " ".join(s["do"] for s in board["steps"])
        ok = not result["left_off"]
        clean += ok
        print(f"{n:2}. {'ok' if ok else 'PARTLY'}  {question}  ({time.monotonic() - started:.0f} s, "
              f"{result['fixes']} fix, {result['model']})\n    {board['title']}: {kinds}")
        for problem in result["left_off"]:
            print(f"    left off: {problem}")
    print(f"\n{clean} of {len(QUESTIONS)} boards came out with nothing left off.")
    return clean


if __name__ == "__main__":
    import asyncio
    import sys
    sys.stdout.reconfigure(encoding="utf-8")
    asyncio.run(_live(None if "--local" in sys.argv else llm.server_choice))
