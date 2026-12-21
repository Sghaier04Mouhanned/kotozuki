"""The quality measurements (app/evals.py), graded from canned replies: nothing is sent to a model.

    python -m unittest tests.test_evals
"""

import asyncio
import json
import re
import unittest
from pathlib import Path
from unittest import mock

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("evals")

from app import config, evals, kanji, llm, review, tutor  # noqa: E402
from app.speech import _reading  # noqa: E402

CASE = {c[0]: c for c in evals.CORRECTIONS}
QUESTION = {c[0]: c for c in evals.EXPLANATIONS}
GEMINI = llm.PROVIDERS["gemini"]


def logged(*fixes) -> str:
    return "<corrections>" + json.dumps([{"wrong": w, "correct": c, "note": "n"} for w, c in fixes],
                                        ensure_ascii=False) + "</corrections>"


class Cases(unittest.TestCase):
    def test_ids_are_unique(self):
        for cases in (evals.CORRECTIONS, evals.EXPLANATIONS):
            self.assertEqual(len({c[0] for c in cases}), len(cases))

    def test_a_mistake_never_already_holds_its_fix(self):
        # otherwise a reply that only repeats the learner's sentence would pass
        for cid, message, expect in evals.CORRECTIONS:
            for e in expect or []:
                self.assertTrue(_reading(e), cid)
                self.assertNotIn(_reading(e), _reading(message), cid)

    def test_both_kinds_of_sentence_are_there(self):
        with_mistake = [c for c in evals.CORRECTIONS if c[2]]
        self.assertGreaterEqual(len(with_mistake), 10)
        self.assertGreaterEqual(len(evals.CORRECTIONS) - len(with_mistake), 8)

    def test_every_question_has_points_and_wrong_answers(self):
        for cid, question, points, wrong in evals.EXPLANATIONS:
            self.assertTrue(question.endswith("?") and points and wrong, cid)


class Corrections(unittest.TestCase):
    def test_a_logged_fix_counts_by_sound(self):
        reply = "Close! **昨日はさむかったです。** い-adjectives take かった in the past.\n" + logged(("寒いでした", "さむかったです"))
        self.assertEqual(evals.grade_correction(CASE["samui-past"], reply)["result"], "caught")

    def test_the_reply_is_graded_as_the_learner_sees_it(self):
        reply = "Close! In the past, i-adjectives take かった: **昨日は寒かったです** (kinou wa samukatta desu)." + logged(("寒いでした", "寒かったです"))
        graded = evals.grade_correction(CASE["samui-past"], reply)
        self.assertEqual((graded["result"], graded["problems"], graded["tidied"]), ("caught", [], True))

    def test_a_fix_only_in_the_reply_never_reaches_the_reviews(self):
        reply = "Almost: 昨日は寒かったです。"
        self.assertEqual(evals.grade_correction(CASE["samui-past"], reply)["result"], "unlogged")

    def test_repeating_the_mistake_is_a_miss(self):
        reply = "Great sentence! 昨日は寒いでした means it was cold yesterday."
        self.assertEqual(evals.grade_correction(CASE["samui-past"], reply)["result"], "missed")
        wrong_fix = "Use でした!" + logged(("寒いでした", "寒いですでした"))
        self.assertEqual(evals.grade_correction(CASE["samui-past"], wrong_fix)["result"], "missed")

    def test_correct_sentences_must_be_left_alone(self):
        self.assertEqual(evals.grade_correction(CASE["ok-ni-noru"], "Perfect! 電車に乗ります is right.")["result"],
                         "left alone")
        alarm = evals.grade_correction(CASE["ok-ni-noru"], "Nearly!" + logged(("電車に乗ります", "電車を乗ります")))
        self.assertEqual(alarm["result"], "false alarm")
        self.assertEqual(alarm["logged"][0]["correct"], "電車を乗ります")


class Explanations(unittest.TestCase):
    def test_a_good_reply_passes_the_apps_checks(self):
        reply = ("**は** marks the topic: 私は学生です。\n- **が** marks the subject: 誰が来ましたか。\n"
                 "Which one goes here: 猫___好きです?")
        self.assertEqual(evals.check_explanation(reply), [])

    def test_the_apps_checks(self):
        self.assertIn("readings in brackets", " ".join(evals.check_reply("Say 学校(がっこう)に行きます for going to school.")))
        # the chat takes them out (tutor.tidy), so what the learner sees has none
        self.assertEqual(evals.check_explanation("Say 学校(がっこう)に行きます for going to school."), [])
        self.assertEqual(evals.seen("Say 学校(がっこう) and 行く (iku).")[1:], ([], True))
        self.assertIn("table", evals.check_explanation("| は | が |\n|---|---|\n| topic | subject |")[0])
        self.assertIn("too long", evals.check_explanation("word " * (evals.MAX_WORDS + 1))[0])
        self.assertIn("logged corrections", evals.check_explanation("ok" + logged(("a", "b")))[0])
        with mock.patch.object(kanji, "available", lambda: False), \
                mock.patch.object(kanji, "STROKES_DIR", Path(_TMP) / "no-kanjivg"):
            self.assertIn("语言", " ".join(evals.check_explanation("语言を勉強します。")))

    def test_replies_are_held_to_senseis_instructions_for_this_learner(self):
        all_japanese = "よく頑張りましたね！正しくは「この部屋は広くないです」と言いますよ。最後の「い」を「くない」に変えます。"
        self.assertIn("explains in Japanese", evals.check_reply(all_japanese)[0])
        self.assertIn("adds romaji", evals.check_reply("**明日** (asita) is in the future: 行きます (ikimasu).")[0])
        self.assertIn("asita, ikimasu", evals.check_reply("**明日** (asita) is in the future: 行きます (ikimasu).")[0])
        # a blank to fill in and romaji in an English gloss are fine
        self.assertEqual(evals.check_reply("Which particle goes here? 私(   )日本人です。 (I am Japanese.)"), [])
        self.assertEqual(evals.check_reply("The verb 行く (to go) and the word 家 (house) are N5 words."), [])

    def test_the_judge_sees_the_points_and_only_the_visible_reply(self):
        text = evals.judge_messages(QUESTION["wa-ga"], "は is the topic." + logged(("x", "y")))[0]["content"]
        self.assertIn("1. は marks the topic", text)
        self.assertIn("- は and が are interchangeable", text)
        self.assertNotIn("<corrections>", text)

    def test_the_judges_verdict_is_read_safely(self):
        case = QUESTION["te-iku"]
        verdict = evals.read_verdict(case, '```json\n{"points": [true, false], "errors": ["says 行いて"], "level": "ok"}\n```')
        self.assertEqual(verdict, {"points": [True, False], "errors": ["says 行いて"], "level": "ok"})
        self.assertIn("failed", evals.read_verdict(case, "Looks good to me!"))
        self.assertIn("failed", evals.read_verdict(case, '{"points": [true], "errors": []}'))  # a point unmarked
        self.assertEqual(evals.read_verdict(case, '{"points": [true, "yes"], "errors": "none"}'),
                         {"points": [True, False], "errors": [], "level": "ok"})


BOARD = {"title": "The て-form of 行く", "steps": [
    {"do": "write", "id": "a", "ja": "行く → 行って", "en": "go → go and"},
    {"do": "circle", "line": "a", "part": "行って", "label": "exception", "say": "行く is the exception: って."},
    {"do": "note", "text": "Other く verbs take いて: 書く → 書いて", "say": "Your turn: the て-form of 聞く?"}]}


def fake_models(answers: dict, verdicts: dict, boards: dict | None = None, logs: dict | None = None):
    """stream_chat standing in for Sensei (answers by the start of the learner's message; boards
    by the question, a list of replies in turn when the board is sent back; the corrections listed
    when asked again, by the learner's message, none by default) and the judge (verdicts by a word
    of the question); every call is kept."""
    calls, boards = [], {q: list(b) for q, b in (boards or {}).items()}

    async def stream(provider, model, messages, feature="chat", json_only=False):
        calls.append({"model": model, "messages": messages, "json": json_only, "feature": feature})
        text = messages[-1]["content"]
        if json_only and messages[0]["role"] == "system" and "whiteboard" in messages[0]["content"]:
            replies = boards[messages[1]["content"]]
            yield replies.pop(0) if len(replies) > 1 else replies[0]
        elif json_only and messages[0]["content"] == tutor._LOG_PROMPT:
            learner = text.splitlines()[1]
            yield json.dumps({"corrections": (logs or {}).get(learner, [])}, ensure_ascii=False)
        elif json_only:
            yield next(v for q, v in verdicts.items() if q in text)
        else:
            yield next(a for m, a in answers.items() if text.startswith(m))
    return stream, calls


class Run(unittest.TestCase):
    def setUp(self):
        self.addCleanup(mock.patch.stopall)
        mock.patch.object(evals, "CORRECTIONS", [CASE["samui-past"], CASE["ok-ni-noru"]]).start()
        mock.patch.object(evals, "EXPLANATIONS", [QUESTION["te-iku"]]).start()

    def run_once(self, judge=True, boards=(BOARD,), suites=evals.SUITES, answers=None, logs=None):
        """One run with canned replies; `boards`: the board replies in turn (a dict is sent as JSON);
        `answers` replace Sensei's, `logs` the corrections listed when asked again."""
        answers_given, answers = answers, {"昨日は寒いでした": "Almost! It is 昨日は寒かったです: i-adjectives take かった in the past." + logged(("寒いでした", "寒かったです")),
                   "毎日電車に乗ります": "Perfect!",
                   "How do I make the て-form of 行く?": "行く becomes 行って. Most く verbs take いて: 書いて."}
        answers |= answers_given or {}
        verdicts = {"行く": '{"points": [true, true], "errors": [], "level": "ok"}'}
        replies = [json.dumps(b, ensure_ascii=False) if isinstance(b, dict) else b for b in boards]
        stream, calls = fake_models(answers, verdicts, {QUESTION["te-iku"][1]: replies}, logs)
        with mock.patch.object(llm, "stream_chat", stream):
            result = asyncio.run(evals.run(GEMINI, "gemini-test", suites, judge=(GEMINI, "judge-test") if judge else None,
                                           pause=0, say=lambda line: None))
        return result, calls

    def test_a_run_is_graded_and_summed_up(self):
        result, calls = self.run_once()
        self.assertEqual(result["summary"]["corrections"], {"caught": 1, "unlogged": 0, "missed": 0, "with_mistake": 1,
                                                            "false_alarms": 0, "asked_again": 0, "correct": 1, "failed": 0,
                                                            "flagged": 0, "tidied": 0})
        self.assertEqual(result["summary"]["explanations"], {"asked": 1, "failed": 0, "flagged": 0, "judged": 1,
                                                             "wrong": 0, "points": 1.0, "too_hard": 0,
                                                             "tidied": 0})
        self.assertEqual(result["summary"]["boards"], {"asked": 1, "failed": 0, "flagged": 0, "judged": 1, "wrong": 0,
                                                       "points": 1.0, "too_hard": 0, "no_board": 0, "sent_back": 0,
                                                       "left_off": 0})
        # the second Sensei call asks again for the corrections of 毎日電車に乗ります, which logged none
        self.assertEqual([c["model"] for c in calls], ["gemini-test"] * 4 + ["judge-test", "gemini-test", "judge-test"])
        self.assertEqual(calls[2]["messages"][0]["content"], tutor._LOG_PROMPT)
        self.assertTrue(calls[-1]["json"])

    def test_sensei_gets_the_fixed_learner_and_the_corrections_reminder(self):
        _, calls = self.run_once(judge=False)
        system, message = calls[0]["messages"][0]["content"], calls[0]["messages"][-1]["content"]
        self.assertIn("around JLPT N5", system)
        self.assertIn("JLPT goal: N5", system)
        self.assertIn("<corrections>", message)  # tutor.with_reminder, as in the chat
        self.assertEqual(len(calls), 5)  # no judge; one asking again for corrections
        board_system, question = calls[4]["messages"][0]["content"], calls[4]["messages"][-1]["content"]
        self.assertIn("whiteboard", board_system)
        self.assertIn("JLPT goal: N5", board_system)
        self.assertEqual(question, QUESTION["te-iku"][1])  # no corrections reminder on a board

    def test_your_own_progress_is_untouched(self):
        self.assertFalse(config.DB_PATH.exists())
        self.run_once(judge=False)
        self.assertFalse(config.DB_PATH.exists())

    def test_a_model_that_keeps_failing_is_noted_not_fatal(self):
        async def busy(*args, **kwargs):
            raise llm.LLMError("busy", retryable=True)
            yield ""

        calls = []

        async def counted(*args, **kwargs):
            calls.append(1)
            async for piece in busy():
                yield piece

        with mock.patch.object(llm, "stream_chat", counted), mock.patch.object(asyncio, "sleep", mock.AsyncMock()),                 mock.patch.object(evals, "EXPLANATIONS", [QUESTION["te-iku"], QUESTION["wa-ga"]]):
            result = asyncio.run(evals.run(GEMINI, "gemini-test", pause=0, say=lambda line: None))
        self.assertEqual(result["summary"]["corrections"]["failed"], 2)
        self.assertEqual(result["summary"]["explanations"]["failed"], 2)
        self.assertEqual(result["summary"]["boards"]["failed"], 2)
        # each case is tried 3 times; after STOP_AFTER cases failed in a row, the rest isn't asked
        self.assertEqual(len(calls), 3 * evals.STOP_AFTER)
        self.assertEqual(result["results"]["explanations"][0]["failed"], "busy")
        self.assertIn("not asked", result["results"]["explanations"][1]["failed"])

    def test_a_fix_left_out_of_the_log_is_asked_for_again_as_in_the_chat(self):
        unlogged = "Almost! It is 昨日は寒かったです: i-adjectives take かった in the past."
        result, calls = self.run_once(judge=False, suites=["corrections"], answers={"昨日は寒いでした": unlogged},
                                      logs={"昨日は寒いでした。": [{"wrong": "寒いでした", "correct": "寒かったです", "note": "past"}],
                                            "毎日電車に乗ります。": [{"wrong": "電車で", "correct": "電車に"}]})  # not written
        first, second = result["results"]["corrections"]
        self.assertEqual((first["result"], first.get("asked_again")), ("caught", True))
        self.assertEqual(second["result"], "left alone")  # a "fix" of what the learner didn't write isn't kept
        self.assertEqual(result["summary"]["corrections"]["asked_again"], 1)
        self.assertEqual(sum(c["messages"][0]["content"] == tutor._LOG_PROMPT for c in calls), 2)
        again = evals.regrade(json.loads(json.dumps(result)))  # the listed corrections are kept with the run
        self.assertEqual(again["results"]["corrections"][0]["result"], "caught")

    def test_a_saved_run_can_be_graded_again_without_asking(self):
        result, _ = self.run_once()
        result["results"]["corrections"][0] |= {"result": "missed", "logged": []}  # graded by older rules
        result["results"]["explanations"][0]["problems"] = ["stale"]
        with mock.patch.object(llm, "stream_chat", side_effect=AssertionError("no model is asked")):
            again = evals.regrade(result)
        self.assertEqual(again["results"]["corrections"][0]["result"], "caught")
        self.assertEqual(again["results"]["explanations"][0]["problems"], [])
        self.assertEqual(again["results"]["explanations"][0]["judge"]["points"], [True, True])  # verdict kept
        self.assertEqual(again["summary"]["corrections"]["caught"], 1)
        self.assertIn("regraded", again)

    def test_the_command_asks_the_model_and_saves_the_run(self):
        # python -m app.evals --local --no-judge: a variable named like run() once made it fail at once
        first, _ = self.run_once()
        args = mock.Mock(review=None, marks=None, regrade=None, model="gemma-test", local=True, no_judge=True,
                         suite="corrections", pause=0)
        with mock.patch.object(evals, "run", mock.AsyncMock(return_value=first)) as asked, \
                mock.patch("builtins.print"):
            asyncio.run(evals._main(args))
        self.assertEqual(asked.await_args.args[:3], (llm.PROVIDERS["ollama"], "gemma-test", ["corrections"]))
        self.assertTrue(evals.saved_runs())

    def test_runs_are_saved_and_compared_with_the_last_one(self):
        first, _ = self.run_once()
        first_path = evals.save(first)
        self.assertEqual(first_path.parent, config.DATA_DIR / "evals")
        second = json.loads(json.dumps(first))
        second["at"] = "2099-01-01T00:00:00+00:00"
        second["summary"]["corrections"]["caught"] = 0
        second_path = evals.save(second)
        self.assertEqual(evals.previous("gemini-test", before=second_path)["at"], first["at"])
        self.assertIsNone(evals.previous("gemini-test", before=first_path))  # never a later run
        self.assertEqual(evals.previous("gemini-test", before=Path("data") / second_path.name)["at"], first["at"])
        text = evals.report(second, evals.previous("gemini-test", before=second_path))
        self.assertIn("mistakes caught and logged: 0 of 1 (was 1)", text)
        self.assertIn("judged by gemini/judge-test", text)
        self.assertIn("Boards:", text)


class Review(unittest.TestCase):
    """The page for a native speaker (app/review.py) and their marks, read back."""

    def setUp(self):
        self.addCleanup(mock.patch.stopall)
        mock.patch.object(evals, "CORRECTIONS", [CASE["samui-past"], CASE["ok-ni-noru"]]).start()
        mock.patch.object(evals, "EXPLANATIONS", [QUESTION["te-iku"]]).start()
        result, _ = Run.run_once(self)
        result["results"]["corrections"][1]["reply"] = "Perfect! <script>alert(1)</script> 電車 (densha) is right."
        result["results"]["explanations"][0]["judge"]["errors"] = ["says 行って is wrong"]
        for suite in ("explanations", "boards"):  # a question the model never answered
            result["results"][suite].append({"id": "wa-ga", "question": QUESTION["wa-ga"][1], "failed": "busy"})
        steps = result["results"]["boards"][0]["board"]["steps"]
        steps += [{"do": "table", "id": "t", "head": ["Verb", "て-form"]},
                  {"do": "row", "table": "t", "cells": ["書く", "書いて"]}]
        self.run_path = evals.save(result)
        self.addCleanup(self.run_path.unlink)

    def test_the_page_shows_every_answered_case_as_the_learner_saw_it(self):
        page = review.write(self.run_path)
        self.addCleanup(page.unlink)
        self.assertEqual(page.name, "review-" + self.run_path.stem + ".html")
        text = page.read_text(encoding="utf-8")
        data = json.loads(re.search(r'id="review-data">(.*?)</script>', text).group(1))
        self.assertEqual(data["keys"], ["corrections/samui-past", "corrections/ok-ni-noru", "explanations/te-iku",
                                        "boards/te-iku"])  # the unanswered question left out
        self.assertEqual(data["run"], self.run_path.name)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", text)  # what the model wrote is never run
        self.assertNotIn("(densha)", text)  # tidied, as in the chat
        self.assertIn("Saved to the learner's reviews:<ul><li>寒いでした → 寒かったです (n)</li>", text)
        self.assertIn("The app expects the fix 「寒かった」.", text)
        self.assertIn("<th>Verb</th><th>て-form</th></tr></thead><tbody><tr><td>書く</td><td>書いて</td>", text)
        self.assertIn("Judge: says 行って is wrong", text)
        self.assertIn("<summary>What the app and the judge thought (open after marking)</summary>", text)

    def marks(self, **changes) -> dict:
        return {"format": 1, "run": self.run_path.name, "reviewer": "Aiko", "marked_at": "2026-12-18T10:00:00.000Z",
                "marks": {"corrections/samui-past": {"mark": "wrong", "comment": "寒かったです is fine, but..."},
                          "corrections/ok-ni-noru": {"mark": "right"},
                          "explanations/te-iku": {"mark": "right", "comment": ""},
                          "boards/te-iku": {"mark": "unsure"},
                          "boards/made-up": {"mark": "right"}, "explanations/wa-ga": {"mark": "maybe"}}} | changes

    def test_marks_are_read_back_into_their_run_and_compared(self):
        _run, result = review.apply(self.marks())
        saved = json.loads(self.run_path.read_text(encoding="utf-8"))["review"]
        self.assertEqual(saved["reviewer"], "Aiko")
        self.assertEqual(sorted(saved["marks"]), ["boards/te-iku", "corrections/ok-ni-noru", "corrections/samui-past",
                                                  "explanations/te-iku"])  # unknown cases and marks dropped
        s = saved["summary"]
        # the app graded samui-past "caught", the reviewer found something wrong: too kind
        self.assertEqual((s["corrections"]["agree"], s["corrections"]["compared"]), (1, 2))
        self.assertEqual(s["corrections"]["too_kind"], ["corrections/samui-past"])
        # the judge found an error the reviewer didn't: too harsh
        self.assertEqual(s["explanations"]["too_harsh"], ["explanations/te-iku"])
        self.assertEqual((s["boards"]["unsure"], s["boards"]["compared"]), (1, 0))
        text = review.report(result)
        self.assertIn("the app's grade agreed with the reviewer: 1 of 2", text)
        self.assertIn("corrections/samui-past: 寒かったです is fine, but...", text)

    def test_only_a_file_of_marks_for_a_saved_run_is_read(self):
        for bad in (self.marks(format=2), self.marks(run="../../tutor.db"), self.marks(run="20990101T000000-x.json"),
                    self.marks(marks=[]), []):
            with self.assertRaises(ValueError):
                review.apply(bad)
        marks = evals.folder() / ("kotozuki-marks-" + self.run_path.name)  # saved next to the runs by mistake
        marks.write_text("{}", encoding="utf-8")
        self.addCleanup(marks.unlink)
        self.assertEqual(review.last_run(), self.run_path)


class Boards(unittest.TestCase):
    def setUp(self):
        self.addCleanup(mock.patch.stopall)
        mock.patch.object(evals, "EXPLANATIONS", [QUESTION["te-iku"]]).start()

    def run_boards(self, boards, judge=True):
        return Run.run_once(self, judge=judge, boards=boards, suites=("boards",))

    def with_part(self, part: str) -> dict:
        drawn = json.loads(json.dumps(BOARD))
        drawn["steps"][1]["part"] = part
        return drawn

    def test_the_judge_reads_the_board_step_by_step(self):
        result, calls = self.run_boards([BOARD])
        entry = result["results"]["boards"][0]
        self.assertEqual((entry["problems"], entry["fixes"], entry["judge"]["points"]), ([], 0, [True, True]))
        text = calls[-1]["messages"][0]["content"]
        self.assertIn("whiteboard, described below step by step", text)
        self.assertIn("1. The board writes the line 行く→行って (go → go and)", text)
        self.assertIn('2. The board circles 行って in 行く→行って labelled "exception"', text)
        self.assertIn("   Sensei says: 行く is the exception: って.", text)

    def test_problems_are_sent_back_once_and_what_is_left_is_counted(self):
        bad = self.with_part("行いて")  # not in the line
        bad["steps"][2]["say"] = "Your turn: 聞く (kiku)?"
        result, calls = self.run_boards([bad, bad], judge=False)
        entry = result["results"]["boards"][0]
        self.assertEqual(entry["fixes"], 1)
        self.assertIn("The app checked your board", calls[1]["messages"][-1]["content"])
        self.assertTrue(entry["problems"][0].startswith("still wrong after the round sent back: Step 2 (circle)"))
        self.assertIn("adds romaji, though the learner reads kana (kiku)", entry["problems"][-1])
        boards = result["summary"]["boards"]
        self.assertEqual((boards["sent_back"], boards["left_off"], boards["flagged"]), (1, 1, 1))

    def test_a_board_fixed_when_sent_back_is_clean(self):
        result, _ = self.run_boards([self.with_part("行いて"), BOARD], judge=False)
        self.assertEqual(result["results"]["boards"][0]["problems"], [])
        self.assertEqual((result["summary"]["boards"]["sent_back"], result["summary"]["boards"]["left_off"]), (1, 0))

    def test_no_board_at_all_is_counted_and_not_judged(self):
        result, calls = self.run_boards(["Sorry, I can't draw that."])
        entry = result["results"]["boards"][0]
        self.assertEqual((entry["board"], entry["problems"]), (None, ["no board could be drawn"]))
        self.assertNotIn("judge", entry)
        self.assertEqual(result["summary"]["boards"]["no_board"], 1)
        self.assertEqual(len(calls), 2)  # asked, sent back once, never judged
        self.assertIn("no board could be drawn: 1", evals.report(result))

    def test_spoken_lines_are_held_to_senseis_instructions_but_tables_are_fine(self):
        drawn = {"title": "Polite forms", "steps": [{"do": "table", "id": "t", "head": ["Plain", "Polite"]},
                                                    {"do": "row", "table": "t", "cells": ["食べる", "食べます"]}]}
        self.assertEqual(evals.check_board({"board": drawn, "left_off": []}), [])
        drawn["steps"][0]["say"] = "よく見てください。ます形は丁寧な形です。食べますは丁寧です。"
        self.assertIn("explains in Japanese", evals.check_board({"board": drawn, "left_off": []})[0])


if __name__ == "__main__":
    unittest.main()
