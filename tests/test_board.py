"""Sensei's whiteboard (app/board.py, app/board_api.py): the board format, its checks, the fix-up
round with the model, and the route.

tests/boards.json holds the model's replies to the twenty typical questions (board.QUESTIONS),
recorded from Gemini on 15 December 2026: every one must pass the checks untouched. They test the
format and the checks, not the teaching: they were not reviewed as lessons.

    python -m unittest
"""

import asyncio
import json
import time
import unittest
from pathlib import Path
from unittest import mock

import httpx

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("board")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, board, config, furigana, kanji, limits, llm, membership, story, usage  # noqa: E402
from app.main import app  # noqa: E402

RECORDED = json.loads((Path(__file__).with_name("boards.json")).read_text(encoding="utf-8"))
NOT_JAPANESE = set("语习这们说")  # simplified Chinese: not in KANJIDIC2 or KanjiVG
REAL_DATA = kanji.available() and kanji.STROKES_DIR.exists()


def fake_kanji(test: unittest.TestCase) -> None:
    """KANJIDIC2 and KanjiVG aren't in the repository (nor in CI): every CJK character is real
    here except the Chinese ones above."""
    def get(ch):
        if ch in NOT_JAPANESE:
            return None
        return {"kanji": ch, "group": "N5", "on": ["ヨウ"], "kun": [], "meanings": ["weekday", "day"]}

    for patcher in (mock.patch.object(kanji, "available", lambda: True), mock.patch.object(kanji, "get", get),
                    mock.patch.object(kanji, "strokes", lambda ch: [] if get(ch) is None else ["M10,10 L90,90"])):
        patcher.start()
        test.addCleanup(patcher.stop)


def problems_of(steps, title="Test") -> list[str]:
    return board.check({"title": title, "steps": steps})[1]


def kept(steps) -> list[dict]:
    return board.check({"title": "Test", "steps": steps})[0]["steps"]


LINE = {"do": "write", "id": "a", "ja": "私は学生です。", "en": "I am a student."}


class Typical(unittest.TestCase):
    """The twenty typical questions, as the model really answered them."""

    def setUp(self):
        fake_kanji(self)

    def test_there_are_twenty_and_each_has_its_recorded_reply(self):
        self.assertEqual(len(board.QUESTIONS), 20)
        self.assertEqual(sorted(RECORDED), sorted(board.QUESTIONS))

    def test_every_recorded_board_passes_the_checks_untouched(self):
        for question, reply in RECORDED.items():
            with self.subTest(question):
                raw = board.parse(reply)
                checked, problems = board.check(raw)
                self.assertEqual(problems, [])
                self.assertEqual(len(checked["steps"]), len(raw["steps"]))
                self.assertLessEqual(len(checked["steps"]), board.MAX_STEPS)

    def test_circles_and_arrows_land_on_their_text(self):
        for reply in RECORDED.values():
            checked, _ = board.check(board.parse(reply))
            lines = {s["id"]: s["ja"] for s in checked["steps"] if s["do"] == "write"}
            for step in checked["steps"]:
                if step["do"] == "circle":
                    self.assertEqual(lines[step["line"]][step["start"]:step["end"]], step["part"])
                if step["do"] == "arrow":
                    self.assertEqual(lines[step["line"]][slice(*step["from_span"])], step["from"])
                    self.assertEqual(lines[step["line"]][slice(*step["to_span"])], step["to"])

    def test_the_page_gets_readings_from_the_app(self):
        for reply in RECORDED.values():
            resolved = asyncio.run(board.resolve(board.check(board.parse(reply))[0]))
            for step in resolved["steps"]:
                if step["do"] == "write":
                    self.assertEqual("".join(s["t"] for s in step["segments"]), step["ja"])
                    self.assertTrue(step["romaji"])
                if step["do"] == "kanji":
                    self.assertTrue(step["strokes"])
                    self.assertTrue(step["meanings"])



@unittest.skipUnless(REAL_DATA, "needs data/dict and data/kanjivg")
class TypicalWithRealDictionaries(unittest.TestCase):
    def test_every_recorded_board_passes_with_kanjidic_and_kanjivg(self):
        for question, reply in RECORDED.items():
            with self.subTest(question):
                self.assertEqual(board.check(board.parse(reply))[1], [])


class RealKanji(unittest.TestCase):
    def setUp(self):
        fake_kanji(self)

    def test_chinese_characters_are_refused(self):
        found = problems_of([LINE, {"do": "write", "id": "b", "ja": "我学习汉语。"}])
        self.assertEqual(len(found), 1)
        self.assertIn("习, 语", found[0])
        self.assertEqual([s["id"] for s in kept([LINE, {"do": "write", "id": "b", "ja": "我学习汉语。"}])], ["a"])

    def test_the_analyzer_catches_them_without_the_dictionaries(self):
        with mock.patch.object(kanji, "available", lambda: False), \
                mock.patch.object(kanji, "STROKES_DIR", Path(_TMP) / "no-kanjivg"):
            self.assertEqual(board.not_japanese("语言を勉強します"), ["语言"])
            self.assertEqual(board.not_japanese("日本語を勉強します"), [])

    def test_everything_on_the_board_is_checked(self):
        for step in ({"do": "note", "text": "语 means word"}, {**LINE, "say": "这 is wrong"},
                     {**LINE, "en": "说"}, {"do": "pitch", "ja": "汉语"}):
            self.assertEqual(len(problems_of([step, {"do": "note", "text": "ok"}])), 1, step)

    def test_a_kanji_step_draws_one_real_kanji_with_strokes(self):
        self.assertEqual(problems_of([{"do": "kanji", "char": "曜"}, LINE]), [])
        for char in ("语", "あ", "曜日", "", None, "A"):
            self.assertEqual(len(problems_of([{"do": "kanji", "char": char}, LINE])), 1, char)
        with mock.patch.object(kanji, "strokes", lambda ch: []):
            self.assertIn("no stroke order", problems_of([{"do": "kanji", "char": "曜"}, LINE])[0])


class Readings(unittest.TestCase):
    """Readings come from the app, never from the model."""

    def setUp(self):
        fake_kanji(self)

    def test_readings_and_romaji_in_brackets_are_taken_out(self):
        step = kept([{"do": "write", "id": "a", "ja": "学校(がっこう)に行(い)きます（ikimasu）。"}])[0]
        self.assertEqual(step["ja"], "学校に行きます。")
        cell = kept([{"do": "table", "id": "t", "head": ["A", "B"]},
                     {"do": "row", "table": "t", "cells": ["食べる（たべる）", "to eat"]}])[1]
        self.assertEqual(cell["cells"], ["食べる", "to eat"])

    def test_spaces_between_japanese_words_are_closed(self):
        self.assertEqual(kept([{"do": "write", "id": "a", "ja": "これは ほん です。"}])[0]["ja"], "これはほんです。")

    def test_furigana_and_romaji_are_the_analyzers(self):
        step = asyncio.run(board.resolve(board.check({"title": "t", "steps": [LINE]})[0]))["steps"][0]
        self.assertEqual(step["romaji"], "watashi wa gakusei desu.")
        self.assertIn({"t": "学生", "r": "がくせい"}, step["segments"][2]["parts"])

    def test_a_small_tsu_ending_a_word_doubles_the_next_sound(self):
        # The analyzer splits 行った as 行っ + た: romaji is "itta", not "ita" (the board showed it).
        for ja, romaji in (("日本に行った。", "nihon ni itta."), ("待ってください", "matte kudasai"),
                           ("買ったことがある", "katta koto ga aru"), ("ちょっと", "chotto")):
            with self.subTest(ja):
                self.assertEqual(story.romaji(furigana.annotate(ja)), romaji)

    def test_next_to_a_pitch_step_the_model_doesnt_describe_the_pattern(self):
        steps = [{"do": "write", "id": "a", "ja": "雨", "say": "雨 starts low and goes high."},  # it doesn't
                 {"do": "pitch", "ja": "雨", "say": "Listen to the pattern."},
                 {"do": "note", "text": "雨: low-high"}]
        checked, problems = board.check({"title": "t", "steps": steps})
        self.assertEqual(len(problems), 2)
        self.assertEqual([s["do"] for s in checked["steps"]], ["write", "pitch"])
        self.assertNotIn("say", checked["steps"][0])  # the line stays, without those words
        self.assertEqual(checked["steps"][1]["say"], "Listen to the pattern.")
        self.assertEqual(problems_of([{**LINE, "say": "は is pronounced wa; a high school student."}]), [])

    def test_pitch_comes_from_the_voice_engine_or_not_at_all(self):
        async def no_engine():
            raise httpx.ConnectError("no engine")

        with mock.patch("app.pitch_api._speaker", no_engine):
            step = asyncio.run(board.resolve({"title": "t", "steps": [{"do": "pitch", "ja": "雨"}]}))["steps"][0]
        self.assertIsNone(step["phrases"])

        async def speaker():
            return 2, 1.0

        async def target(text, spk):
            return {"phrases": [{"accent": 1, "flat": False, "moras": [
                {"kana": "あ", "high": True, "st": 1.0}, {"kana": "め", "high": False, "st": -1.0}]}]}

        with mock.patch("app.pitch_api._speaker", speaker), mock.patch("app.pitch.target", target):
            step = asyncio.run(board.resolve({"title": "t", "steps": [{"do": "pitch", "ja": "雨"}]}))["steps"][0]
        self.assertEqual([m["high"] for m in step["phrases"][0]["moras"]], [True, False])


class Pointing(unittest.TestCase):
    def setUp(self):
        fake_kanji(self)

    def test_a_circle_needs_its_text_in_its_line(self):
        self.assertEqual(kept([LINE, {"do": "circle", "line": "a", "part": "は"}])[1]["start"], 1)
        self.assertIn("not in the line", problems_of([LINE, {"do": "circle", "line": "a", "part": "が"}])[0])
        self.assertIn("isn't on the board", problems_of([LINE, {"do": "circle", "line": "b", "part": "は"}])[0])
        later = [{"do": "circle", "line": "a", "part": "は"}, LINE]  # a line must be written first
        self.assertEqual(len(problems_of(later)), 1)

    def test_nth_picks_the_second_one(self):
        line = {"do": "write", "id": "a", "ja": "私は日本の大学の学生です。"}
        second = kept([line, {"do": "circle", "line": "a", "part": "の", "nth": 2}])[1]
        self.assertEqual((second["start"], second["end"]), (7, 8))
        self.assertIn("appears 2 time(s)", problems_of([line, {"do": "circle", "line": "a", "part": "の", "nth": 3}])[0])
        self.assertEqual(len(problems_of([line, {"do": "circle", "line": "a", "part": "の", "nth": "x"}])), 1)

    def test_an_arrow_joins_two_different_parts(self):
        arrow = kept([LINE, {"do": "arrow", "line": "a", "from": "私", "to": "学生", "label": "私 = 学生"}])[1]
        self.assertEqual((arrow["from_span"], arrow["to_span"]), ([0, 1], [2, 4]))
        self.assertEqual(len(problems_of([LINE, {"do": "arrow", "line": "a", "from": "私", "to": "私"}])), 1)
        self.assertEqual(len(problems_of([LINE, {"do": "arrow", "line": "a", "from": "私", "to": "先生"}])), 1)

    def test_rows_fill_a_table_written_before_them(self):
        table = {"do": "table", "id": "t", "head": ["Dictionary form", "ます form"]}
        good = {"do": "row", "table": "t", "cells": ["食べる", "食べます"]}
        self.assertEqual(problems_of([table, good, good]), [])
        self.assertEqual(len(problems_of([table, {"do": "row", "table": "t", "cells": ["食べる"]}, good])), 1)
        self.assertEqual(len(problems_of([good, table, good])), 1)
        self.assertEqual(len(problems_of([{**table, "head": ["only one"]}])), 2)  # and nothing is drawn


class Leftovers(unittest.TestCase):
    """What a small local model (gemma3:4b) left on a board, asked live on 15 December 2026."""

    def setUp(self):
        fake_kanji(self)

    def test_json_left_in_a_spoken_line_is_not_said(self):
        steps = [{**LINE, "say": "It's a common point of confusion!\u201d}, <li>{"}]
        checked, problems = board.check({"title": "t", "steps": steps})
        self.assertEqual(len(problems), 1)
        self.assertIn("JSON or HTML", problems[0])
        self.assertEqual(checked["steps"][0]["ja"], "私は学生です。")  # the line stays, silent
        self.assertNotIn("say", checked["steps"][0])
        self.assertEqual(problems_of([{"do": "note", "text": "<b>は</b> marks the topic"}])[0][:16], "Step 1 (note) \"t")

    def test_a_table_without_rows_is_left_off(self):
        checked, problems = board.check({"title": "t", "steps": [
            LINE, {"do": "table", "id": "t", "head": ["Dictionary form", "ます form"]}]})
        self.assertEqual([s["do"] for s in checked["steps"]], ["write"])
        self.assertEqual(problems, ['The table "t" has no rows: add "row" steps or leave it out.'])


class Sizes(unittest.TestCase):
    def setUp(self):
        fake_kanji(self)

    def test_limits(self):
        note = {"do": "note", "text": "ok"}
        self.assertIn(f"at most {board.MAX_STEPS}", problems_of([note] * (board.MAX_STEPS + 1))[0])
        self.assertEqual(len(board.check({"title": "t", "steps": [note] * 30})[0]["steps"]), board.MAX_STEPS)
        lines = [{"do": "write", "id": str(n), "ja": "はい。"} for n in range(board.MAX_LINES + 1)]
        self.assertEqual(len(problems_of(lines)), 1)
        self.assertEqual(len(problems_of([{**LINE, "ja": "あ" * (board.MAX_LINE + 1)}, note])), 1)
        self.assertEqual(len(problems_of([{**note, "say": "a" * (board.MAX_SAY + 1)}, note])), 1)
        self.assertEqual(len(problems_of([{**note, "text": "a" * (board.MAX_NOTE + 1)}, note])), 1)
        self.assertEqual(len(problems_of([note, {"do": "kanji", "char": "日"}, {"do": "kanji", "char": "月"},
                                          {"do": "kanji", "char": "火"}, {"do": "kanji", "char": "水"}])), 1)
        self.assertEqual(len(problems_of([note] + [{"do": "pitch", "ja": "雨"}] * (board.MAX_PITCH + 1))), 1)
        self.assertEqual(len(problems_of([note, {"do": "pitch", "ja": "ame"}])), 1)
        tables = [step for t in "abc" for step in ({"do": "table", "id": t, "head": ["A", "B"]},
                                                   {"do": "row", "table": t, "cells": ["a", "b"]})]
        self.assertEqual(len(problems_of(tables[:5])), 1)  # three tables is one too many
        rows = [{"do": "table", "id": "t", "head": ["A", "B"]}] + [{"do": "row", "table": "t", "cells": ["a", "b"]}] * 9
        self.assertEqual(len(problems_of(rows)), 1)

    def test_words_written_as_a_step_of_their_own_are_said_with_the_step_before(self):
        # a small local model (gemma3:4b) wrote what to say as {"do": "say"} steps, or steps with only "say"
        steps = [{"do": "say", "say": "Look at this."}, LINE, {"do": "say", "say": "は is the topic."},
                 {"say": "Now you try."}, {"do": "note", "text": "は = topic", "say": "Remember:"}, {"text": "it's said wa."}]
        checked, problems = board.check({"title": "t", "steps": steps})
        self.assertEqual(problems, [])
        self.assertEqual([s.get("say") for s in checked["steps"]],
                         ["Look at this. は is the topic. Now you try.", "Remember: it's said wa."])
        self.assertIn("unknown", problems_of([LINE, {"do": "say", "say": "x", "ja": "日"}])[0])  # more than words

    def test_shapes_the_page_cant_draw(self):
        self.assertEqual(board.check({"title": "t", "steps": "write it"})[1], ['"steps" must be a list of steps.'])
        self.assertIn("unknown", problems_of([LINE, {"do": "dance"}])[0])
        self.assertIn("Nothing is written", problems_of([{"do": "kanji", "char": "日"}])[0])
        self.assertEqual(board.check({"title": "x" * 99, "steps": [LINE]})[0]["title"], "Sensei's board")
        with self.assertRaises(ValueError):
            board.parse("Sorry, I can't.")
        self.assertEqual(board.parse('```json\n{"title": "t", "steps": []}\n```')["title"], "t")


def replies(*texts, cut=()):
    """A fake stream_chat answering with `texts` in turn; calls numbered in `cut` are cut off."""
    calls = []

    async def stream(provider, model, messages, feature="chat", json_only=False):
        calls.append({"feature": feature, "model": model, "json": json_only, "messages": messages})
        if len(calls) in cut:
            raise llm.LLMError("cut off", retryable=True, cut_off=True)
        yield texts[min(len(calls), len(texts)) - 1]
    return stream, calls


async def _model():
    return llm.PROVIDERS["gemini"], "gemini-main"


GOOD = json.dumps({"title": "は", "steps": [LINE, {"do": "circle", "line": "a", "part": "は", "label": "topic"}]},
                  ensure_ascii=False)
WRONG = json.dumps({"title": "は", "steps": [LINE, {"do": "circle", "line": "a", "part": "が"}]}, ensure_ascii=False)


class Asking(unittest.TestCase):
    def setUp(self):
        fake_kanji(self)

    def write(self, stream):
        with mock.patch.object(llm, "stream_chat", stream):
            return asyncio.run(board.write([{"role": "user", "content": "?"}], _model))

    def test_a_good_board_takes_one_call_in_json_mode(self):
        stream, calls = replies(GOOD)
        result = self.write(stream)
        self.assertEqual((result["fixes"], result["left_off"]), (0, []))
        self.assertEqual([(c["feature"], c["json"]) for c in calls], [("board", True)])

    def test_problems_go_back_once_with_the_list(self):
        stream, calls = replies(WRONG, GOOD)
        result = self.write(stream)
        self.assertEqual((result["fixes"], result["left_off"]), (1, []))
        self.assertEqual([c["feature"] for c in calls], ["board", "board-fix"])
        self.assertIn('"part" "が" is not in the line', calls[1]["messages"][-1]["content"])
        self.assertEqual(calls[1]["messages"][-2], {"role": "assistant", "content": WRONG})

    def test_what_is_still_wrong_after_that_is_left_off(self):
        stream, calls = replies(WRONG, WRONG)
        result = self.write(stream)
        self.assertEqual(len(calls), 2)
        self.assertEqual([s["do"] for s in result["board"]["steps"]], ["write"])
        self.assertEqual(len(result["left_off"]), 1)

    def test_a_board_that_cant_be_drawn_is_an_error(self):
        stream, _ = replies("no", "still no")
        with self.assertRaises(board.BoardError):
            self.write(stream)

    def test_a_reply_cut_off_is_asked_for_again_then_the_lighter_model(self):
        stream, calls = replies(GOOD, cut=(1,))
        self.assertEqual(self.write(stream)["fixes"], 0)
        self.assertEqual([(c["feature"], c["model"]) for c in calls], [("board", "gemini-main")] * 2)
        stream, calls = replies(GOOD, cut=(1, 2))
        self.assertEqual(self.write(stream)["model"], llm.PROVIDERS["gemini"].fallback)
        self.assertEqual([c["feature"] for c in calls], ["board"] * 3)  # failed calls never count

    def test_one_board_is_one_reply_of_the_day(self):
        self.assertIn("board", usage.FEATURES["sensei"])
        self.assertNotIn("board-fix", usage.FEATURES["sensei"])

    def test_the_prompt(self):
        from app.db import connect
        with connect() as conn:
            messages = board.prompt(conn, "  How do I write 曜?  ")
        system = messages[0]["content"]
        self.assertEqual(messages[1], {"role": "user", "content": "How do I write 曜?"})
        for words in ("## The learner", '"do": "kanji"', f"never more than {board.MAX_STEPS}", "never put readings"):
            self.assertIn(words, system)
        with mock.patch.object(kanji, "available", lambda: False), \
                mock.patch.object(kanji, "STROKES_DIR", Path(_TMP) / "no-kanjivg"), connect() as conn:
            self.assertNotIn('"do": "kanji"', board.prompt(conn, "?")[0]["content"])  # nothing to draw it with


class Route(unittest.TestCase):
    def setUp(self):
        fake_kanji(self)
        limits.LIMITER.reset()

    def test_local_app(self):
        stream, calls = replies(GOOD)
        local = TestClient(app, base_url="http://127.0.0.1:8000")
        with mock.patch.object(llm, "stream_chat", stream), \
                mock.patch("app.chat_api._current_llm", _model):
            r = local.post("/api/board", json={"question": "Why は?"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["board"]["steps"][0]["romaji"], "watashi wa gakusei desu.")
        self.assertEqual(local.post("/api/board", json={"question": ""}).status_code, 422)
        self.assertEqual(local.post("/api/board", json={"question": "x" * (board.MAX_QUESTION + 1)}).status_code, 422)
        self.assertEqual(local.post("/api/board", json={"question": "   "}).status_code, 400)

    def test_model_trouble_is_a_502_in_plain_words(self):
        async def busy(*args, **kwargs):
            raise llm.LLMError("Sensei is very busy right now. Try again in a minute.")
            yield ""

        local = TestClient(app, base_url="http://127.0.0.1:8000")
        with mock.patch.object(llm, "stream_chat", busy), mock.patch("app.chat_api._current_llm", _model):
            r = local.post("/api/board", json={"question": "Why は?"})
        self.assertEqual((r.status_code, r.json()["detail"]), (502, "Sensei is very busy right now. Try again in a minute."))

    def test_website_needs_a_learner_and_counts_the_allowance(self):
        site = "https://kotozuki.test"
        with mock.patch.object(config, "CLOUD", True):
            self.assertEqual(TestClient(app, base_url=site).post("/api/board", json={"question": "?"}).status_code, 401)
            client = TestClient(app, base_url=site)
            client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(
                accounts.find_or_create_user(f"learner-{time.time_ns()}@example.com")))
            with mock.patch.object(usage, "enforce") as enforce:
                stream, _ = replies(GOOD)
                with mock.patch.object(llm, "stream_chat", stream), mock.patch.object(llm, "server_choice", _model):
                    self.assertEqual(client.post("/api/board", json={"question": "Why は?"}).status_code, 200)
            self.assertEqual([c.args for c in enforce.call_args_list], [("board",), ("sensei",)])

    def test_on_the_website_boards_are_part_of_plus(self):
        site = "https://kotozuki.test"
        email = f"learner-{time.time_ns()}@example.com"
        with mock.patch.object(config, "CLOUD", True):
            client = TestClient(app, base_url=site)
            client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(accounts.find_or_create_user(email)))
            stream, calls = replies(GOOD, GOOD)
            with mock.patch.object(llm, "stream_chat", stream), mock.patch.object(llm, "server_choice", _model):
                r = client.post("/api/board", json={"question": "Why は?"})
                self.assertEqual((r.status_code, r.headers.get(usage.UPGRADE_HEADER)), (403, "plus"))
                self.assertIn("part of Plus", r.json()["detail"])
                self.assertEqual(calls, [])  # refused before asking the model
                self.assertEqual(client.get("/api/account/allowance").json()["board"],
                                 {"used": 0, "limit": membership.PLANS["free"]["board"]})

                membership.set_plan(email, "plus")
                self.assertEqual(client.post("/api/board", json={"question": "Why は?"}).status_code, 200)
                for _ in range(membership.PLANS["plus"]["board"]):  # (the model's stand-in records nothing)
                    usage.record("board", "gemini", "test-model", 100, 10, estimated=False, ms=1, ok=True,
                                 who=accounts.usage_key(email))
                left = client.get("/api/account/allowance").json()
                self.assertEqual(left["sensei"]["used"], left["board"]["used"])  # a board is a Sensei reply too
                r = client.post("/api/board", json={"question": "Why は?"})
                self.assertEqual(r.status_code, 429)
                self.assertIn(f"limit of {membership.PLANS['plus']['board']} whiteboards", r.json()["detail"])
                self.assertIsNone(r.headers.get(usage.UPGRADE_HEADER))


class Samples(unittest.TestCase):
    """The sample boards anyone can play (app/board_samples.json)."""

    def setUp(self):
        fake_kanji(self)
        board._samples = None
        self.addCleanup(setattr, board, "_samples", None)

    def test_the_samples_pass_the_checks_untouched(self):
        raw = json.loads(board.SAMPLES_FILE.read_text(encoding="utf-8"))["samples"]
        self.assertGreaterEqual(len(raw), 3)
        self.assertEqual(len({s["id"] for s in raw}), len(raw))
        for s in raw:
            checked, problems = board.check(s["board"])
            self.assertEqual(problems, [], s["id"])
            self.assertEqual(len(checked["steps"]), len(s["board"]["steps"]), s["id"])
            self.assertTrue(s["question"].strip())
        shown = {step["do"] for s in raw for step in s["board"]["steps"]}
        self.assertLessEqual({"write", "circle", "note", "table", "row", "kanji", "pitch"}, shown)  # what a board can do

    def test_a_checked_board_checks_the_same_again(self):
        # what saving relies on: the page sends back the board it was given (resolved), and the
        # server checks it again before keeping it
        async def no_engine():
            raise httpx.ConnectError("no engine")

        boards = [board.check(board.parse(raw))[0] for raw in RECORDED.values()]
        boards.append(board.check({"title": "t", "steps": [
            {"do": "write", "id": "a", "ja": "私は日本の大学の学生です。"},
            {"do": "circle", "line": "a", "part": "の", "nth": 2}]})[0])
        with mock.patch("app.pitch_api._speaker", no_engine):
            for checked in boards:
                self.assertEqual(board.check(checked), (checked, []))
                self.assertEqual(board.check(asyncio.run(board.resolve(checked))), (checked, []))

    def test_samples_are_public_on_the_website(self):
        async def no_engine():
            raise httpx.ConnectError("no engine")

        # nobody is signed in, so the pitch lines can't be in a learner's chosen voice
        with mock.patch.object(config, "CLOUD", True), mock.patch("app.tts.default_speaker", no_engine):
            r = TestClient(app, base_url="https://kotozuki.test").get("/api/board/samples")
        self.assertEqual(r.status_code, 200, r.text)
        samples = r.json()["samples"]
        self.assertEqual(samples[0]["question"], "Why is it は and not が in 私は学生です?")
        self.assertEqual(samples[0]["board"]["steps"][0]["romaji"], "watashi wa gakusei desu.")
        self.assertIsNone(board._samples)  # without the engine's pitch lines they are made again next time

        async def default_voice():
            return 2

        async def target(text, speaker):
            self.assertEqual(speaker, 2)
            return {"phrases": [{"accent": 1, "flat": False, "moras": [
                {"kana": "は", "high": True, "st": 1.0}, {"kana": "し", "high": False, "st": -1.0}]}]}

        with mock.patch.object(config, "CLOUD", True), mock.patch("app.tts.default_speaker", default_voice), \
                mock.patch("app.pitch.target", target):
            first = TestClient(app, base_url="https://kotozuki.test").get("/api/board/samples").json()
        self.assertIsNotNone(board._samples)  # kept from now on
        pitch = [s for sample in first["samples"] for s in sample["board"]["steps"] if s["do"] == "pitch"]
        self.assertTrue(pitch and all(s["phrases"] for s in pitch))


class Saved(unittest.TestCase):
    """Boards kept in the learner's notebook."""

    def setUp(self):
        fake_kanji(self)

    def resolved(self):
        return asyncio.run(board.resolve(board.check(json.loads(GOOD))[0]))

    def test_save_open_and_delete(self):
        local = TestClient(app, base_url="http://127.0.0.1:8000")
        saved = local.post("/api/boards", json={"question": "Why は?", "board": self.resolved()})
        self.assertEqual(saved.status_code, 200, saved.text)
        board_id = saved.json()["id"]
        listed = local.get("/api/boards").json()["boards"]
        self.assertEqual([(b["id"], b["title"], b["question"]) for b in listed][0], (board_id, "は", "Why は?"))
        opened = local.get(f"/api/boards/{board_id}").json()
        self.assertEqual(opened["board"]["steps"][0]["romaji"], "watashi wa gakusei desu.")  # made again on opening
        self.assertEqual(local.delete(f"/api/boards/{board_id}").json(), {"ok": True})
        self.assertEqual(local.get(f"/api/boards/{board_id}").status_code, 404)
        self.assertEqual(local.delete(f"/api/boards/{board_id}").status_code, 404)

    def test_only_a_real_board_is_kept(self):
        local = TestClient(app, base_url="http://127.0.0.1:8000")
        changed = self.resolved()
        changed["steps"][1]["part"] = "が"  # not in its line
        self.assertEqual(local.post("/api/boards", json={"question": "?", "board": changed}).status_code, 400)
        chinese = {"title": "t", "steps": [{"do": "write", "id": "a", "ja": "学习"}]}
        self.assertEqual(local.post("/api/boards", json={"question": "?", "board": chinese}).status_code, 400)
        self.assertEqual(local.post("/api/boards", json={"question": "?", "board": {"title": "t"}}).status_code, 400)

    def test_on_the_website_each_learner_has_their_own(self):
        site = "https://kotozuki.test"
        with mock.patch.object(config, "CLOUD", True):
            self.assertEqual(TestClient(app, base_url=site).get("/api/boards").status_code, 401)
            a, b = TestClient(app, base_url=site), TestClient(app, base_url=site)
            for client in (a, b):
                client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(
                    accounts.find_or_create_user(f"learner-{time.time_ns()}@example.com")))
            board_id = a.post("/api/boards", json={"question": "Why は?", "board": self.resolved()}).json()["id"]
            self.assertEqual(len(a.get("/api/boards").json()["boards"]), 1)
            self.assertEqual(b.get("/api/boards").json()["boards"], [])
            self.assertEqual(b.get(f"/api/boards/{board_id}").status_code, 404)


if __name__ == "__main__":
    unittest.main()
