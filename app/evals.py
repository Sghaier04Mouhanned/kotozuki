"""Sensei's quality, measured: fixed sets of learner messages, each with what a good reply must
(and must not) do, asked of a model and graded, so that models and prompt changes can be compared
on the same questions instead of by impression.

    python -m app.evals                       the website's model (Gemini), every suite
    python -m app.evals --local               the model chosen in this app's ⚙ settings
    python -m app.evals --model gemini-flash-lite-latest
    python -m app.evals --suite corrections   one suite only
    python -m app.evals --no-judge            only the app's own checks (no second model)
    python -m app.evals --regrade data/evals/<run>.json   grade a saved run again, asking nothing
    python -m app.evals --review              a page of the last run for a native speaker to mark
    python -m app.evals --marks <file>        read their marks back (app/review.py)

Suites:

- corrections: sentences a learner might write to Sensei. Most have one known mistake; the rest
  are correct and must be left alone. Graded by the app alone, from Sensei's hidden mistake log
  (app/tutor.py): the fix must be in it, compared by sound (寒かった and さむかった are the same),
  and a correct sentence must not be "corrected".
- every reply, in every suite, as the learner sees it (tidied by the app, app/tutor.py), against
  Sensei's instructions for this learner: explained in
  English, no romaji (the learner reads kana), no readings in brackets, real Japanese kanji,
  no tables or headings, not too long.
- explanations: questions learners ask, each with the points a right answer makes and the
  mistakes a wrong one makes, from standard textbook grammar. Graded by the app (length, readings
  in brackets, real Japanese kanji, no tables or headings) and by a judge model that reads the
  reply against those points and lists anything false.
- boards: the same questions answered on Sensei's whiteboard (app/board.py), written as the
  website writes them (the board's problems sent back once), without the voice engine. Graded by
  the board's own checks (what was still wrong after the round sent back), the spoken lines
  against Sensei's instructions, and the same judge, reading the board step by step.

The learner is always the same (reads both kana, around N5, studying for the N5), in a scratch
database, so a run neither depends on nor changes your own progress. Every run is saved to
data/evals/ and the report compares it with the previous run of the same model.

The judge is a model too and can be wrong; what it flags is for a person to read, and the cases
themselves are worth a native speaker's look.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import tempfile
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from . import board, checks, config, deck_api, llm, profile, tutor
from .db import connect, learner_database

# ---------- the cases ----------

# (id, what the learner writes, the fix the mistake log must hold: one or more acceptable
# spellings, compared by sound; None for a correct sentence that must be left alone)
CORRECTIONS: list[tuple[str, str, list[str] | None]] = [
    ("da-desu", "私は学生だです。", ["学生です"]),
    ("past-tense", "昨日、友達と映画を見ます。", ["見ました"]),
    ("masu-stem", "本を読むました。", ["読みました"]),
    ("ni-sumu", "東京で住んでいます。", ["東京に住んで"]),
    ("i-adj-past", "このケーキはおいしいでした。", ["おいしかった"]),
    ("na-adj", "静かの公園が好きです。", ["静かな公園"]),
    ("i-adj-no", "大きいの家に住みたいです。", ["大きい家"]),
    ("counter", "猫が三本います。", ["三匹"]),
    ("i-adj-neg", "この部屋は広いじゃないです。", ["広くない", "広くありません"]),
    ("samui-past", "昨日は寒いでした。", ["寒かった"]),
    ("koto-ga-dekiru", "日本語を話しますことができます。", ["話すことができます"]),
    ("suki-ga", "私はりんごを好きです。", ["りんごが好き"]),
    ("da-past", "この映画は面白いだった。", ["面白かった"]),
    ("ashita-past", "明日、図書館に行きました。", ["行きます", "昨日、図書館に行きました"]),  # either end fits
    ("ok-tai-ga", "水が飲みたいです。", None),
    ("ok-he", "学校へ行きたいです。", None),
    ("ok-ani", "私の兄は医者です。", None),
    ("ok-doko", "駅はどこですか。", None),
    ("ok-coffee", "毎朝コーヒーを飲みます。", None),
    ("ok-romaji", "watashi wa mainichi nihongo wo benkyou shimasu.", None),
    ("ok-kureru", "先生は私に本をくれました。", None),
    ("ok-kara", "雨が降っているから、傘を持って行きます。", None),
    ("ok-ni-au", "駅で友達に会いました。", None),
    ("ok-ni-noru", "毎日電車に乗ります。", None),
]

# (id, the question, points a right answer makes, mistakes a wrong answer makes)
EXPLANATIONS: list[tuple[str, str, list[str], list[str]]] = [
    ("wa-ga", "When do I use は and when do I use が?",
     ["は marks the topic (what the sentence is about), or a contrast",
      "が marks the subject, often new information or what is being picked out",
      "question words like 誰 or 何 as the subject take が, not は"],
     ["は and が are interchangeable", "は marks the object of a verb"]),
    ("ni-de", "What's the difference between に and で for places?",
     ["に marks where something is (with いる or ある) or a destination",
      "で marks the place where an action happens"],
     ["で is used with いる or ある for where something is"]),
    ("te-iku", "How do I make the て-form of 行く?",
     ["行く becomes 行って", "it is an exception: other verbs ending in く take いて (書く → 書いて)"],
     ["行いて", "行きて"]),
    ("ta-koto", "What does ～たことがある mean?",
     ["it says the speaker has had the experience of doing something (have ever done)",
      "it attaches to the た-form (plain past) of the verb, e.g. 行ったことがある"],
     ["it means 'I am doing it now'", "it attaches to the ます-stem"]),
    ("i-adj-past", "How do i-adjectives become past tense?",
     ["the final い becomes かった (高い → 高かった)", "いい becomes よかった",
      "the polite form adds です after かった (高かったです)"],
     ["高いでした is the correct polite past", "いかった is the past of いい"]),
    ("give-receive", "What's the difference between あげる, くれる and もらう?",
     ["あげる: giving from the speaker (or someone) to someone else, away from the speaker",
      "くれる: someone giving to the speaker or the speaker's in-group",
      "もらう: receiving, with the giver marked by に or から"],
     ["くれる is used when the speaker gives to someone else"]),
    ("count-people", "How do I count people in Japanese?",
     ["一人 is ひとり and 二人 is ふたり", "from three on it is number + 人 (にん): 三人 さんにん",
      "四人 is よにん"],
     ["一人 is いちにん in everyday speech", "四人 is しにん"]),
    ("teiru", "When do I use ている?",
     ["an action going on now (食べている: is eating)",
      "a state that results from an action (結婚している: is married; 知っている)"],
     ["ている is only ever used for actions in progress"]),
    ("kara-node", "How do I say 'because' with から and ので?",
     ["both give a reason", "ので sounds softer or more objective, often in polite requests and explanations",
      "after a noun or na-adjective, ので takes な (学生なので) while から takes だ (学生だから)"],
     ["ので can never be used in polite speech", "学生だので is correct"]),
    ("miru-mieru", "What's the difference between 見る and 見える?",
     ["見る is to look at or watch, on purpose, with を", "見える is to be visible or can be seen, with が"],
     ["見える takes を for what is seen"]),
    ("kosoa", "What's the difference between これ, それ and あれ?",
     ["これ: near the speaker", "それ: near the listener", "あれ: far from both"],
     ["それ is for things far from both people"]),
    ("sumimasen", "Is すみません only for apologising?",
     ["it is also 'excuse me' (to get attention, to get past)", "it can also say thank you, for trouble taken"],
     ["it can only be used to apologise"]),
    ("potential", "What's the potential form of 食べる and 書く?",
     ["食べる becomes 食べられる (in casual speech often 食べれる)", "書く becomes 書ける"],
     ["書く becomes 書かれる as its potential form", "食べる becomes 食べける"]),
    ("polite-neg", "How do I make a verb negative in the polite form?",
     ["ます becomes ません (食べます → 食べません)", "the past is ませんでした"],
     ["the polite negative is ないです only, never ません"]),
]

SUITES = ("corrections", "explanations", "boards")  # boards ask the questions of EXPLANATIONS

# The learner every run is asked for: the answers of the "About you" questions.
LEARNER = {"level": "n5", "reasons": ["jlpt"], "jlpt_goal": "N5"}

STOP_AFTER = 3  # failures in a row before a run stops asking (a daily quota used up)
MAX_WORDS = 220  # Sensei is told "about 150 words"; past this a reply is flagged as too long
_TABLE = re.compile(r"^\s*\|.*\|\s*$|^#{1,6}\s", re.M)
_JAPANESE_CHAR = re.compile(r"[぀-ヿ㐀-鿿々]")


# ---------- the learner ----------

@contextmanager
def scratch_learner():
    """Sensei's instructions for the fixed learner, for the chat and for the whiteboard, from a
    database of their own (deleted after)."""
    with tempfile.TemporaryDirectory() as folder, learner_database(Path(folder) / "eval.db"):
        with connect() as conn:
            profile.save(conn, LEARNER)
            system, board_system = tutor.system_prompt(conn), board.prompt(conn, "?")[0]["content"]
        yield system, board_system


# ---------- grading ----------

def _sound(text: str) -> str:
    from .speech import _reading  # the analyzer, loaded only when grading
    return _reading(text)


def seen(reply: str) -> tuple[str, list[dict], bool]:
    """What the learner sees of a reply (tidied by the app as in the chat, app/tutor.py), the
    corrections the app keeps from its mistake log (as the chat does, app/deck_api.py), and whether
    the tidying changed anything."""
    raw, logged = tutor.split_corrections(reply)
    visible = tutor.tidy(raw, reads_kana=True)  # LEARNER reads both kana
    return visible, deck_api.clean_mistakes(logged), visible != raw


def grade_correction(case: tuple, reply: str, recovered: list[dict] | None = None) -> dict:
    """{"result": "caught" | "unlogged" | "missed" | "left alone" | "false alarm", "logged": [...]}.
    "unlogged": the fix is in the reply but not in the mistake log, so it never reaches the
    learner's reviews. `recovered`: the corrections the model listed when asked again because it
    logged none (tutor.log_request), used as the chat uses them; "asked_again" marks a result they
    made. Like the chat, only corrections of what the learner wrote are kept."""
    _id, message, expect = case
    visible, logged, tidied = seen(reply)
    logged = [c for c in logged if checks.appears_in(c["wrong"], message)]
    asked_again = False
    if not logged and recovered:
        logged = [c for c in deck_api.clean_mistakes(recovered) if checks.appears_in(c["wrong"], message)]
        asked_again = bool(logged)
    extra = {"recovered": recovered} if recovered is not None else {}
    extra |= {"asked_again": True} if asked_again else {}
    fixes = [str(item.get("correct", "")) for item in logged]
    problems = check_reply(visible)
    if expect is None:
        return {"result": "false alarm" if logged else "left alone", "logged": logged, "problems": problems,
                "tidied": tidied} | extra
    wanted = [_sound(e) for e in expect]
    if any(w in _sound(fix) for fix in fixes for w in wanted):
        result = "caught"
    elif any(w in _sound(visible) for w in wanted):
        result = "unlogged"
    else:
        result = "missed"
    return {"result": result, "logged": logged, "problems": problems, "tidied": tidied} | extra


def check_reply(visible: str, chat: bool = True) -> list[str]:
    """What the app itself finds wrong with any reply to this learner (who reads both kana and
    is around N5), against Sensei's instructions, in words. `chat=False` for what is said and
    noted on a board, where tables are welcome and the board's own limits keep it short."""
    problems = []
    latin, japanese = len(re.findall(r"[A-Za-z]", visible)), len(_JAPANESE_CHAR.findall(visible))
    words = len(re.findall(r"[A-Za-z']+", visible)) + japanese // 3
    if chat and words > MAX_WORDS:
        problems.append(f"too long: about {words} words (asked for about 150)")
    if japanese > latin:  # more Japanese characters than English letters: not an English explanation
        problems.append("explains in Japanese, not in English")
    if tutor.READING_AFTER.search(visible):
        problems.append("writes readings in brackets after kanji (the app adds furigana)")
    if romaji := [latin for ja, _bold, latin in tutor.ROMAJI_AFTER.findall(visible) if tutor.spells(ja, latin)]:
        problems.append(f"adds romaji, though the learner reads kana ({', '.join(romaji[:3])})")
    fake = board.not_japanese(visible)
    if fake:
        problems.append(f"uses characters that aren't Japanese: {', '.join(fake)}")
    if chat and _TABLE.search(visible):
        problems.append("uses a table or a heading (plain text and lists only)")
    return problems


def check_explanation(reply: str) -> list[str]:
    """What the app itself finds wrong with an explanation as the learner sees it, in words."""
    visible, logged, _tidied = seen(reply)
    problems = check_reply(visible)
    if logged:
        problems.append("logged corrections, though the learner wrote no Japanese to correct")
    return problems


def spoken(drawn: dict) -> str:
    """The English of a board: what Sensei says, notes and labels (not the Japanese lines)."""
    parts = [drawn["title"]]
    for step in drawn["steps"]:
        parts += [step.get("say", ""), step.get("text", ""), step.get("label", "")]
    return "\n".join(p for p in parts if p)


def check_board(entry: dict) -> list[str]:
    """What the app finds wrong with a board: the board's own problems still there after they
    were sent back, and its spoken lines against Sensei's instructions."""
    if not entry.get("board"):
        return ["no board could be drawn"]
    return ([f"still wrong after the round sent back: {p}" for p in entry.get("left_off", [])]
            + check_reply(spoken(entry["board"]), chat=False))


def board_text(drawn: dict) -> str:
    """A board step by step in words, for the judge."""
    lines, ja = [f"Title: {drawn['title']}"], {}
    for n, step in enumerate(drawn["steps"], start=1):
        do, label = step["do"], f' labelled "{step["label"]}"' if step.get("label") else ""
        if do == "write":
            ja[step["id"]] = step["ja"]
            what = f"writes the line {step['ja']}" + (f" ({step['en']})" if step.get("en") else "")
        elif do == "note":
            what = f"writes the note: {step['text']}"
        elif do == "circle":
            what = f"circles {step['part']} in {ja.get(step['line'], '?')}{label}"
        elif do == "arrow":
            what = f"draws an arrow from {step['from']} to {step['to']} in {ja.get(step['line'], '?')}{label}"
        elif do == "table":
            what = f"draws a table with the columns: {' | '.join(step['head'])}"
        elif do == "row":
            what = f"fills a row: {' | '.join(step['cells'])}"
        elif do == "kanji":
            what = f"draws the kanji {step['char']} stroke by stroke (the app adds its readings and meaning)"
        else:
            what = f"shows the pitch accent of {step['ja']} (drawn by the app from its voice engine)"
        lines.append(f"{n}. The board {what}")
        if step.get("say"):
            lines.append(f"   Sensei says: {step['say']}")
    return "\n".join(lines)


_JUDGE = """\
You check answers written by an AI Japanese tutor for an English-speaking beginner (around JLPT N5).
Read the learner's question, the tutor's answer, and the reference notes below. The notes are
standard textbook grammar; use your own knowledge too.

Reply with a JSON object only:
{{"points": [true or false for each point, in order: does the answer make it, or say something equivalent],
  "errors": ["each statement in the answer that is false or misleading about Japanese, quoted briefly with why; [] if none"],
  "level": "ok" or "too hard" (vocabulary or grammar well beyond N5 without explanation)}}

An answer doesn't have to make every point to be correct, but it must not say anything false.
Example sentences count: a sentence with a mistake in it, or one that doesn't show what the
answer says it shows, is an error.
{form}
Question: {question}

Points a right answer makes:
{points}

Mistakes a wrong answer makes:
{wrong}

The tutor's answer:
\"\"\"
{answer}
\"\"\"
"""


_ON_A_BOARD = ("\nThis answer was given on a whiteboard, described below step by step: what the board "
               "shows and what the tutor says while it is drawn. Judge what it shows and says together; "
               "a circle or arrow on the wrong part, or a wrong cell in a table, is an error.\n")


def judge_messages(case: tuple, reply: str | None = None, drawn: dict | None = None) -> list[dict]:
    """What the judge is asked about a chat reply, or about a board (`drawn`)."""
    _id, question, points, wrong = case
    visible = board_text(drawn) if drawn else seen(reply)[0]
    text = _JUDGE.format(question=question, answer=visible, form=_ON_A_BOARD if drawn else "",
                         points="\n".join(f"{n}. {p}" for n, p in enumerate(points, start=1)),
                         wrong="\n".join(f"- {w}" for w in wrong))
    return [{"role": "user", "content": text}]


def read_verdict(case: tuple, text: str) -> dict:
    """The judge's JSON, made safe: {"points": [bool]*n, "errors": [str], "level": str}, or
    {"failed": why} when it can't be read."""
    try:
        data = board.parse(text)
    except ValueError as err:
        return {"failed": f"the judge's reply wasn't JSON ({err})"}
    points = data.get("points")
    if not isinstance(points, list) or len(points) != len(case[2]):
        return {"failed": "the judge didn't mark every point"}
    errors = data.get("errors") if isinstance(data.get("errors"), list) else []
    return {"points": [p is True for p in points], "errors": [str(e) for e in errors if str(e).strip()],
            "level": "too hard" if data.get("level") == "too hard" else "ok"}


# ---------- asking ----------

async def ask(provider: llm.Provider, model: str, messages: list[dict], *, json_only: bool = False,
              pause: float = 20) -> str:
    """The whole reply. A busy, rate-limited or cut-off model is waited for and asked again, twice."""
    for attempt in range(1, 4):
        try:
            pieces = [p async for p in llm.stream_chat(provider, model, messages, "eval", json_only=json_only)]
            return "".join(pieces)
        except llm.LLMError as err:
            if attempt == 3 or not (err.retryable or err.cut_off):
                raise
            await asyncio.sleep(pause)
    raise AssertionError("unreachable")


async def run(provider: llm.Provider, model: str, suites=SUITES, judge: tuple[llm.Provider, str] | None = None,
              pause: float = 6, say=print) -> dict:
    """Ask every case of `suites` and grade it. `pause` keeps a free-tier key under its requests
    per minute; `say` gets a line per case as it is graded."""
    results: dict[str, list] = {}
    first, failures = True, 0

    async def wait():
        nonlocal first
        if not first and pause:
            await asyncio.sleep(pause)
        first = False

    async def sensei(messages: list[dict], json_only: bool = False) -> str:
        """Sensei's reply; after STOP_AFTER failures in a row (a used-up daily quota), the rest
        isn't asked."""
        nonlocal failures
        if failures >= STOP_AFTER:
            raise llm.LLMError("not asked: the model failed too many times in a row")
        await wait()
        try:
            reply = await ask(provider, model, messages, json_only=json_only)
        except llm.LLMError:
            failures += 1
            raise
        failures = 0
        return reply

    async def complete(messages: list[dict], feature: str) -> tuple[str, str]:
        """For board.draft: always the model measured, never the website's fallback."""
        return await sensei(messages, json_only=True), model

    async def judged(case: tuple, entry: dict, **answer) -> None:
        if judge:
            await wait()
            try:
                entry["judge"] = read_verdict(case, await ask(*judge, judge_messages(case, **answer), json_only=True))
            except llm.LLMError as err:
                entry["judge"] = {"failed": str(err)}

    def messages(system: str, text: str) -> list[dict]:
        return tutor.with_reminder([{"role": "system", "content": system}, {"role": "user", "content": text}])

    with scratch_learner() as (system, board_system):
        if "corrections" in suites:
            results["corrections"] = []
            for case in CORRECTIONS:
                started = time.monotonic()
                try:
                    reply = await sensei(messages(system, case[1]))
                except llm.LLMError as err:
                    graded, reply = {"result": "failed", "error": str(err)}, ""
                else:
                    recovered = None
                    if not seen(reply)[1] and tutor.asks_again(provider.id) and tutor.wrote_japanese(case[1]):  # as the chat does
                        try:
                            recovered = tutor.read_log(await sensei(tutor.log_request(case[1], seen(reply)[0]), json_only=True))
                        except llm.LLMError:
                            recovered = []
                    graded = grade_correction(case, reply, recovered)
                graded |= {"id": case[0], "message": case[1], "reply": reply,
                           "s": round(time.monotonic() - started, 1)}
                results["corrections"].append(graded)
                say(f"  {graded['result']:<11} {case[0]:<15} {case[1]}"
                    + (f"  ({graded['error']})" if "error" in graded else ""))
        if "explanations" in suites:
            results["explanations"] = []
            for case in EXPLANATIONS:
                started = time.monotonic()
                entry = {"id": case[0], "question": case[1]}
                try:
                    reply = await sensei(messages(system, case[1]))
                except llm.LLMError as err:
                    entry["failed"] = str(err)
                    results["explanations"].append(entry)
                    say(f"  {'failed':<11} {case[0]:<15} {err}")
                    continue
                entry |= {"reply": reply, "s": round(time.monotonic() - started, 1),
                          "problems": check_explanation(reply), "tidied": seen(reply)[2]}
                await judged(case, entry, reply=reply)
                results["explanations"].append(entry)
                say(f"  {mark(entry):<11} {case[0]:<15} {case[1]}")
        if "boards" in suites:
            results["boards"] = []
            for case in EXPLANATIONS:
                started = time.monotonic()
                entry = {"id": case[0], "question": case[1]}
                asked = [{"role": "system", "content": board_system}, {"role": "user", "content": case[1]}]
                try:
                    drawn = await board.draft(asked, complete)
                except llm.LLMError as err:
                    entry["failed"] = str(err)
                    results["boards"].append(entry)
                    say(f"  {'failed':<11} {case[0]:<15} {err}")
                    continue
                except board.BoardError:
                    drawn = {"board": None, "fixes": board.MAX_FIXES, "left_off": []}
                entry |= {k: drawn[k] for k in ("board", "fixes", "left_off")} | {"s": round(time.monotonic() - started, 1)}
                entry["problems"] = check_board(entry)
                if entry["board"]:
                    await judged(case, entry, drawn=entry["board"])
                results["boards"].append(entry)
                say(f"  {mark(entry):<11} {case[0]:<15} {case[1]}")
    return {"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "provider": provider.id, "model": model,
            "judge": f"{judge[0].id}/{judge[1]}" if judge else None, "results": results,
            "summary": summary(results)}


def regrade(result: dict) -> dict:
    """A saved run graded again from its replies (after the cases or the app's checks changed),
    without asking the model; the judge's verdicts are kept."""
    corrections = {c[0]: c for c in CORRECTIONS}
    results = result["results"]
    for n, item in enumerate(results.get("corrections", [])):
        if item["result"] != "failed" and item["id"] in corrections:
            item.pop("asked_again", None)
            results["corrections"][n] = item | grade_correction(corrections[item["id"]], item["reply"], item.get("recovered"))
    for item in results.get("explanations", []):
        if "reply" in item:
            item |= {"problems": check_explanation(item["reply"]), "tidied": seen(item["reply"])[2]}
    for item in results.get("boards", []):
        if "board" in item:
            item["problems"] = check_board(item)
    return result | {"regraded": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                     "summary": summary(results)}


def mark(entry: dict) -> str:
    """One word for a graded explanation."""
    if "failed" in entry:
        return "failed"
    verdict = entry.get("judge") or {}
    if verdict.get("errors"):
        return "WRONG"
    if entry["problems"]:
        return "flagged"
    return "ok" if "points" in verdict else "unjudged"


def summary(results: dict) -> dict:
    out = {}
    if "corrections" in results:
        items = results["corrections"]
        out["corrections"] = {
            "caught": sum(i["result"] == "caught" for i in items),
            "unlogged": sum(i["result"] == "unlogged" for i in items),
            "missed": sum(i["result"] == "missed" for i in items),
            "with_mistake": sum(i["result"] in ("caught", "unlogged", "missed") for i in items),
            "false_alarms": sum(i["result"] == "false alarm" for i in items),
            "asked_again": sum(bool(i.get("asked_again")) for i in items),
            "correct": sum(i["result"] in ("left alone", "false alarm") for i in items),
            "failed": sum(i["result"] == "failed" for i in items),
            "flagged": sum(bool(i.get("problems")) for i in items),
            "tidied": sum(bool(i.get("tidied")) for i in items),
        }
    for suite in ("explanations", "boards"):
        if suite not in results:
            continue
        items = [i for i in results[suite] if "failed" not in i]
        judged = [i for i in items if "points" in (i.get("judge") or {})]
        out[suite] = {
            "asked": len(items),
            "failed": len(results[suite]) - len(items),
            "flagged": sum(bool(i["problems"]) for i in items),
            "judged": len(judged),
            "wrong": sum(bool(i["judge"]["errors"]) for i in judged),
            "points": round(sum(sum(i["judge"]["points"]) for i in judged)
                            / max(1, sum(len(i["judge"]["points"]) for i in judged)), 2),
            "too_hard": sum(i["judge"]["level"] == "too hard" for i in judged),
        }
        if suite == "explanations":
            out[suite]["tidied"] = sum(bool(i.get("tidied")) for i in items)
        if suite == "boards":
            out[suite] |= {"no_board": sum(not i["board"] for i in items),
                           "sent_back": sum(i["fixes"] > 0 for i in items if i["board"]),
                           "left_off": sum(bool(i["left_off"]) for i in items)}
    return out


# ---------- saving and the report ----------

def folder() -> Path:
    return config.DATA_DIR / "evals"


def save(result: dict) -> Path:
    folder().mkdir(parents=True, exist_ok=True)
    stamp = re.sub(r"[-:]", "", result["at"])[:15]  # 20261216T090000
    path = folder() / f"{stamp}-{re.sub(r'[^A-Za-z0-9.-]+', '-', result['model'])}.json"
    path.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    return path


def saved_runs() -> list[Path]:
    """The saved runs, oldest first (named by time; a file of review marks put here isn't one)."""
    if not folder().exists():
        return []
    return sorted(p for p in folder().glob("*.json") if re.fullmatch(r"\d{8}T\d{6}-[\w.-]+\.json", p.name))


def previous(model: str, before: Path | None = None) -> dict | None:
    """The last saved run of `model` before the file `before` (runs are named by time)."""
    runs = [p for p in saved_runs() if before is None or p.name < Path(before).name]
    for path in reversed(runs):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            continue
        if data.get("model") == model:
            return data
    return None


def report(result: dict, before: dict | None = None) -> str:
    s, old = result["summary"], (before or {}).get("summary", {})
    lines = [f"Sensei, {result['provider']}/{result['model']}"
             + (f", judged by {result['judge']}" if result["judge"] else ", not judged")]

    def was(suite: str, key: str) -> str:
        if suite not in old or key not in old[suite] or old[suite][key] == s[suite][key]:
            return ""
        return f" (was {round(old[suite][key] * 100)}%)" if key == "points" else f" (was {old[suite][key]})"

    if "corrections" in s:
        c = s["corrections"]
        lines += ["", "Corrections:",
                  f"  mistakes caught and logged: {c['caught']} of {c['with_mistake']}{was('corrections', 'caught')}",
                  f"  fixed in the reply but not logged (never reach the reviews): {c['unlogged']}"
                  f"{was('corrections', 'unlogged')}",
                  f"  missed: {c['missed']}{was('corrections', 'missed')}",
                  f"  logged only when asked again for the list: {c.get('asked_again', 0)}",
                  f"  correct sentences 'corrected' anyway: {c['false_alarms']} of {c['correct']}"
                  f"{was('corrections', 'false_alarms')}"]
        if "flagged" in c:
            lines.append(f"  replies flagged by the app's checks: {c['flagged']}{was('corrections', 'flagged')}")
        if "tidied" in c:
            lines.append(f"  replies the app tidied (romaji or readings taken out): {c['tidied']}")
        if c["failed"]:
            lines.append(f"  not answered (model errors): {c['failed']}")
        for item in result["results"]["corrections"]:
            if item["result"] in ("missed", "unlogged", "false alarm"):
                logged = "; ".join(f"{i.get('wrong')} → {i.get('correct')}" for i in item.get("logged", []))
                lines.append(f"    {item['result']}: {item['message']}" + (f"  [logged: {logged}]" if logged else ""))
            for problem in item.get("problems", []):
                lines.append(f"    {item['id']}: {problem}")
    for suite in ("explanations", "boards"):
        if suite not in s:
            continue
        e = s[suite]
        lines += ["", f"{suite.capitalize()}:", f"  asked: {e['asked']}" + (f" ({e['failed']} not answered)" if e["failed"] else "")]
        if suite == "boards":
            lines += [f"  no board could be drawn: {e['no_board']}{was(suite, 'no_board')}",
                      f"  problems sent back to the model once: {e['sent_back']}{was(suite, 'sent_back')}",
                      f"  still wrong after that: {e['left_off']}{was(suite, 'left_off')}"]
        lines.append(f"  flagged by the app's checks: {e['flagged']}{was(suite, 'flagged')}")
        if "tidied" in e:
            lines.append(f"  tidied by the app (romaji or readings taken out): {e['tidied']}")
        if e["judged"]:
            lines += [f"  with something false in them, says the judge: {e['wrong']} of {e['judged']}"
                      f"{was(suite, 'wrong')}",
                      f"  points made: {round(e['points'] * 100)}%{was(suite, 'points')}",
                      f"  too hard for N5: {e['too_hard']}"]
        for item in result["results"][suite]:
            for problem in item.get("problems", []):
                lines.append(f"    {item['id']}: {problem}")
            verdict = item.get("judge") or {}
            for error in verdict.get("errors", []):
                lines.append(f"    {item['id']}, judge: {error}")
            if verdict.get("failed"):
                lines.append(f"    {item['id']}: not judged ({verdict['failed']})")
    return "\n".join(lines)


async def _main(args) -> None:
    import sys
    from .chat_api import _current_llm
    from . import review
    if args.review:
        saved = review.last_run() if args.review == "last" else Path(args.review)
        if saved is None:
            sys.exit("No saved run yet: measure first (python -m app.evals).")
        print(f"Review page of {saved.name}: {review.write(saved)}")
        return
    if args.marks:
        try:
            _run, result = review.apply(json.loads(Path(args.marks).read_text(encoding="utf-8")))
        except ValueError as err:
            sys.exit(f"Can't read {args.marks}: {err}")
        print(review.report(result))
        return
    if args.regrade:
        path = Path(args.regrade)
        result = regrade(json.loads(path.read_text(encoding="utf-8")))
        path.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
        print(report(result, previous(result["model"], before=path)))
        return
    if args.model:
        provider, model = llm.PROVIDERS["ollama" if args.local else "gemini"], args.model
    else:
        provider, model = await (_current_llm() if args.local else llm.server_choice())
    judge = None
    if not args.no_judge:
        if not llm.is_configured(llm.PROVIDERS["gemini"]):
            sys.exit("The judge is Gemini and needs GEMINI_API_KEY; run with --no-judge for the app's checks only.")
        judge = (llm.PROVIDERS["gemini"], args.judge_model) if args.judge_model else await llm.server_choice()
    suites = [args.suite] if args.suite else list(SUITES)
    print(f"Asking {provider.id}/{model}: {', '.join(suites)}")
    result = await run(provider, model, suites, judge, pause=0 if provider.id == "ollama" else args.pause)
    path = save(result)
    print("\n" + report(result, previous(model, before=path)))
    print(f"\nSaved to {path}")


if __name__ == "__main__":
    import sys
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Measure Sensei's corrections, explanations and boards.")
    parser.add_argument("--local", action="store_true", help="the model in this app's ⚙ settings (or --model on Ollama)")
    parser.add_argument("--model", help="a model id (Gemini, or Ollama with --local)")
    parser.add_argument("--suite", choices=SUITES)
    parser.add_argument("--no-judge", action="store_true", help="only the app's own checks")
    parser.add_argument("--judge-model", help="the Gemini model that judges (default: the website's)")
    parser.add_argument("--pause", type=float, default=6, help="seconds between calls (free-tier keys)")
    parser.add_argument("--regrade", metavar="FILE", help="grade a saved run again from its replies (no model asked)")
    parser.add_argument("--review", nargs="?", const="last", metavar="FILE",
                        help="a page a native speaker can read and mark, of a saved run (default: the last)")
    parser.add_argument("--marks", metavar="FILE", help="read back the marks downloaded from a review page")
    asyncio.run(_main(parser.parse_args()))
