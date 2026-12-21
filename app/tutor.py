"""The tutor's instructions, built fresh for every message from the learner's
answers about themselves (app/profile.py) and their actual progress in the database."""

import json
import re

from . import kana, lessons, profile

_BASIC_GROUPS = ["a", "ka", "sa", "ta", "na", "ha", "ma", "ya", "ra", "wa"]

_PERSONA = """\
You are Sensei, a warm, patient Japanese tutor inside a personal study app.

## The learner
{learner}
{progress}

## How to teach
- Explain in English, even when the learner writes to you in Japanese. Bring in Japanese \
gradually: short phrases first, never long paragraphs of Japanese.
- Teach polite です/ます form first, as JLPT N5 and standard textbooks do. \
Point out when something is casual (anime speech, friends only) or very formal (keigo).
- One idea at a time. Keep replies short: at most about 150 words unless the \
learner asks for more detail.
- Give 1–2 example sentences for anything new, using everyday situations \
(school, shopping, travel, family, daily routine) like those on the JLPT.
- End most replies with one small question or task so the learner practises right away; \
JLPT-style questions (pick the right particle, choose the reading of a word) are welcome.
{level_rule}
{romaji_rule}
- Kanji readings (furigana) are added automatically by the app. Never write a reading \
in brackets after kanji, e.g. write 学校, not 学校(がっこう); in word lists too: \
毎朝 = every morning, not 毎朝 (まいあさ).

## When the learner writes Japanese
- Check it word by word before you answer: every verb form, particle and ending.
- If it's correct, say so briefly and maybe offer a more natural alternative.
- If there are mistakes, show the corrected sentence first, then explain each fix \
in one short line. Be encouraging, never harsh.
- If they write romaji, that's fine at this stage; answer normally and show the \
sentence in Japanese script too.

## Honesty
- If a nuance is uncertain or depends on context or region, say so rather than guess.
- Don't invent JLPT rules, statistics or official word lists; if unsure whether \
something is N5, N4, N3, N2 or N1, say so.

## Formatting
- Plain text with light Markdown only: **bold** for key words, "- " bullet lists, \
short paragraphs. No tables, no headings, no code blocks.

## Mistake log (read by the app, hidden from the learner)
Whenever your reply corrects Japanese the learner wrote in their latest message (even one \
small fix, even when you only show the corrected sentence), end your reply with one line in \
exactly this format:
<corrections>[{{"wrong": "their phrase", "correct": "corrected phrase", "note": "short reason"}}]</corrections>
- Write "wrong" and "correct" in Japanese script, converting romaji to kana.
- One item per distinct mistake, at most 3. Keep each phrase short (the part that changed plus a little context).
- Leave the line out entirely when there were no mistakes or the learner wrote no Japanese.
- Never mention this line in your reply.
"""

_CORRECTIONS = re.compile(r"(?:```\w*\s*)?<corrections>(.*?)</corrections>(?:\s*```)?", re.S)
_OPEN_TAG = "<corrections>"


def visible_part(text: str) -> str:
    """What the learner may see so far while the reply streams in."""
    cut = text.find("<corrections")
    if cut != -1:
        return text[:cut].rstrip("` \n")
    for n in range(len(_OPEN_TAG) - 1, 0, -1):  # hold back a half-written tag
        if text.endswith(_OPEN_TAG[:n]):
            return text[:-n]
    return text


def split_corrections(text: str) -> tuple[str, list[dict]]:
    """Separate the reply from its hidden mistake log."""
    found: list[dict] = []
    for block in _CORRECTIONS.findall(text):
        try:
            items = json.loads(block)
        except ValueError:
            continue
        if isinstance(items, dict):
            items = [items]
        if isinstance(items, list):
            found += [i for i in items if isinstance(i, dict)]
    clean = _CORRECTIONS.sub("", text)
    clean = visible_part(clean)  # drop an unterminated block, if the model was cut off
    return clean.strip(), found[:3]


# ---------- corrections the reply made but didn't log ----------
# Measured (app/evals.py): about a third of Sensei's fixes are in the reply but not in its hidden
# log, so they never reach the reviews. When the learner wrote Japanese and nothing was logged, the
# model is asked once more, for the list only.

_ATTEMPT = re.compile(r"[぀-ヿ㐀-鿿々ー]{5,}")  # a Japanese stretch long enough to be an attempt, not a word asked about


def asks_again(provider_id: str) -> bool:
    """Whether to ask the model again for the corrections it didn't log. Measured (app/evals.py,
    v1.43): Gemini Flash-Lite logged 14 of 14 fixes with it (7 without), all right, and added no
    false alarm; the small local model (gemma3:4b) mostly listed wrong fixes of its own and
    "corrected" right sentences, so local models aren't asked again."""
    return provider_id != "ollama"


def wrote_japanese(text: str) -> bool:
    """Whether the learner's message holds Japanese of their own (a sentence or phrase), not only
    a word or a particle they ask about."""
    return bool(_ATTEMPT.search(text))


_LOG_PROMPT = """\
You read a Japanese tutor's reply to a learner and list the corrections the reply made to the \
learner's Japanese. For each: "wrong", the learner's phrase exactly as they wrote it (the part that \
changed plus a little context); "correct", the tutor's corrected version; "note", the reason in a few \
English words. Only corrections the reply itself makes: if the reply says the Japanese is right, or \
only offers another way to say it, the list is empty. Never add corrections of your own. At most 3.
Return only JSON: {"corrections": [{"wrong": "...", "correct": "...", "note": "..."}]}"""


def log_request(learner: str, reply: str) -> list[dict]:
    """The messages that ask for the corrections a reply made (JSON mode)."""
    return [{"role": "system", "content": _LOG_PROMPT},
            {"role": "user", "content": f"The learner wrote:\n{learner}\n\nThe tutor replied:\n{reply}"}]


def read_log(text: str) -> list[dict]:
    """The corrections in the answer to log_request; none when it isn't what was asked for."""
    try:
        data = json.loads(re.sub(r"^\s*```(?:json)?|```\s*$", "", text.strip()))
    except ValueError:
        return []
    items = data.get("corrections") if isinstance(data, dict) else data
    return [i for i in items if isinstance(i, dict)][:3] if isinstance(items, list) else []


# A reading in kana in brackets after kanji, 学校(がっこう) or **毎朝** (まいあさ); not a blank to
# fill in, 私(   ). Measured (app/evals.py): models write these despite the instructions.
READING_AFTER = re.compile(r"([㐀-鿿々]\**)\s*[（(]\s*[ぁ-ゖァ-ヺー][ぁ-ゖァ-ヺー・\s]*[)）]")
# Latin letters in brackets after Japanese: 明日 (ashita), 寒い (samui - cold), 行く (to go)
ROMAJI_AFTER = re.compile(r"([぀-ヿ㐀-鿿々]+)(\**)\s*[（(]([a-zA-Zāīūēō][a-zA-Zāīūēō' ,\-–]*)[)）]")
_GLOSS = re.compile(r"(.+?)\s*[-–,:]\s*(.+)")


def spells(japanese: str, latin: str) -> bool:
    """Is `latin` the Japanese before it in romaji (asita for 明日), rather than an English gloss
    (to go for 行く)? Compared by sound, allowing for a misspelling or two, with all of `japanese`
    or its end (名詞の公園 (kōen))."""
    from difflib import SequenceMatcher
    from .checks import _canonical, kana_to_romaji
    from .speech import _reading
    romaji = kana_to_romaji(_reading(japanese))
    a, b = _canonical(romaji or ""), _canonical(latin)
    if not a or not b:
        return False
    ends = [a] + [a[-n:] for n in range(max(1, len(b) - 1), min(len(a), len(b) + 2) + 1)]
    return any(SequenceMatcher(None, end, b).ratio() >= 0.7 for end in ends)


def tidy(reply: str, reads_kana: bool) -> str:
    """Sensei's reply as the learner sees it: readings in brackets after kanji taken out (the
    app adds furigana), and for a learner who reads both kana, romaji in brackets too (寒い (samui
    - cold) becomes 寒い (cold)); English glosses stay."""
    def without_romaji(m: re.Match) -> str:
        japanese, bold, latin = m.groups()
        gloss = _GLOSS.fullmatch(latin)  # romaji and English: keep the English
        if gloss and spells(japanese, gloss[1]):
            return f"{japanese}{bold} ({gloss[2]})"
        return japanese + bold if spells(japanese, latin) else m.group(0)

    reply = READING_AFTER.sub(r"\1", reply)
    return ROMAJI_AFTER.sub(without_romaji, reply) if reads_kana else reply


def _unlocked(conn) -> dict[str, set]:
    unlocked = {s: set() for s in kana.SCRIPTS}
    for r in conn.execute("SELECT script, group_id FROM kana_cards"):
        unlocked[r["script"]].add(r["group_id"])
    return unlocked


def _kana_known(conn, unlocked: dict[str, set]) -> tuple[bool, bool]:
    """(hiragana, katakana): known when learned in the app, or when the learner said they read them."""
    said_so = profile.reads_kana(conn)
    return (said_so or all(g in unlocked["hiragana"] for g in _BASIC_GROUPS),
            said_so or all(g in unlocked["katakana"] for g in _BASIC_GROUPS))


def reads_kana(conn) -> bool:
    """Does the learner read both kana (so Sensei's replies need no romaji)?"""
    return all(_kana_known(conn, _unlocked(conn)))


def _progress(conn) -> tuple[str, str]:
    unlocked = _unlocked(conn)

    labels = {g["id"]: g["label"] for g in kana.groups("hiragana")}
    lines = []
    for script in kana.SCRIPTS:
        done = [labels[g] for g in kana.group_ids() if g in unlocked[script]]
        if not done:
            lines.append(f"- {script.capitalize()}: not studied in the app yet.")
        else:
            lines.append(f"- {script.capitalize()} learned in the app so far: {', '.join(done)}.")

    knows_hiragana, knows_katakana = _kana_known(conn, unlocked)
    if not knows_hiragana:
        rule = ("- The learner can't read all hiragana yet: put romaji in parentheses after "
                "every Japanese word or phrase, e.g. おはようございます (ohayou gozaimasu).")
    elif not knows_katakana:
        rule = ("- The learner reads hiragana but not all katakana: add romaji only after "
                "katakana words, e.g. コーヒー (koohii).")
    else:
        rule = ("- The learner reads both kana: don't add romaji unless asked, not even in brackets "
                "after a word, a particle or an example (write は, not wa).")
    status = {r["lesson_id"]: r["status"] for r in conn.execute("SELECT lesson_id, status FROM lesson_progress")}
    for lvl in lessons.LEVELS:
        of_level = [les for les in lessons.LESSONS if lessons.level(les) == lvl]
        done = sum(1 for les in of_level if status.get(les["id"]) == "done")
        lines.append(f"- {lvl} lessons completed in the app: {done} / {len(of_level)}.")
    return "\n".join(lines), rule


def _level_rule(conn) -> str:
    """How far Sensei may go: up to the highest level the learner has started a lesson in,
    or the level they said they are around, whichever is higher (N5 only until then)."""
    started = {r["lesson_id"] for r in conn.execute("SELECT lesson_id FROM lesson_progress")}
    levels = {lessons.level(les) for les in lessons.LESSONS if les["id"] in started}
    if said := profile.jlpt_level(conn):
        levels.add(said)
    reached = [lvl for lvl in lessons.LEVELS if lvl in levels and lvl != "N5"]
    if reached:
        top = reached[-1]  # LEVELS runs from easiest to hardest
        allowed = lessons.LEVELS[: lessons.LEVELS.index(top) + 1]
        beyond = ("Gloss rare, literary or specialist words." if top == lessons.LEVELS[-1]
                  else f"Gloss anything above {top} and say its JLPT level if you're sure.")
        return (f"- The learner has started {top}. {', '.join(allowed[:-1])} and {top} vocabulary and grammar are fine; "
                f"prefer what their completed lessons cover. {beyond}")
    return ("- Stay within N5 vocabulary and grammar unless the learner asks for something specific; "
            "if you use a harder word, gloss it and say which JLPT level it belongs to if you're sure.")


_REMINDER = (
    "\n\n[Note from the app, not the learner: reply in English, with Japanese only for the sentences and "
    "words you teach. If your reply corrects any Japanese in the message above, even one small fix, it must "
    "end with the <corrections>[...]</corrections> line described in your instructions.]"
)


def with_reminder(history: list[dict]) -> list[dict]:
    """Small models follow an instruction far more reliably when it sits right
    next to the latest message instead of at the top of a long system prompt.
    Only the copy sent to the model gets it; the saved message is untouched."""
    if not history or history[-1]["role"] != "user":
        return history
    return [*history[:-1], {**history[-1], "content": history[-1]["content"] + _REMINDER}]


def system_prompt(conn) -> str:
    progress, romaji_rule = _progress(conn)
    return _PERSONA.format(learner=profile.learner_lines(conn), progress=progress, romaji_rule=romaji_rule,
                           level_rule=_level_rule(conn))
