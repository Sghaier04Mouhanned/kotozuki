"""The quality measurements (app/evals.py), graded from canned replies: nothing is sent to a model.

    python -m unittest tests.test_evals
"""

import asyncio
import json
import unittest
from pathlib import Path
from unittest import mock

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("evals")

from app import config, evals, kanji, llm  # noqa: E402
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
        self.assertIn("readings in brackets", " ".join(evals.check_explanation("Say 学校(がっこう)に行きます for going to school.")))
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


def fake_models(answers: dict, verdicts: dict):
    """stream_chat standing in for Sensei (answers by the start of the learner's message) and the
    judge (verdicts by a word of the question); every call is kept."""
    calls = []

    async def stream(provider, model, messages, feature="chat", json_only=False):
        calls.append({"model": model, "messages": messages, "json": json_only, "feature": feature})
        text = messages[-1]["content"]
        if json_only:
            yield next(v for q, v in verdicts.items() if q in text)
        else:
            yield next(a for m, a in answers.items() if text.startswith(m))
    return stream, calls


class Run(unittest.TestCase):
    def setUp(self):
        self.addCleanup(mock.patch.stopall)
        mock.patch.object(evals, "CORRECTIONS", [CASE["samui-past"], CASE["ok-ni-noru"]]).start()
        mock.patch.object(evals, "EXPLANATIONS", [QUESTION["te-iku"]]).start()

    def run_once(self, judge=True):
        answers = {"昨日は寒いでした": "Almost! It is 昨日は寒かったです: i-adjectives take かった in the past." + logged(("寒いでした", "寒かったです")),
                   "毎日電車に乗ります": "Perfect!",
                   "How do I make the て-form of 行く?": "行く becomes 行って. Most く verbs take いて: 書いて."}
        verdicts = {"行く": '{"points": [true, true], "errors": [], "level": "ok"}'}
        stream, calls = fake_models(answers, verdicts)
        with mock.patch.object(llm, "stream_chat", stream):
            result = asyncio.run(evals.run(GEMINI, "gemini-test", judge=(GEMINI, "judge-test") if judge else None,
                                           pause=0, say=lambda line: None))
        return result, calls

    def test_a_run_is_graded_and_summed_up(self):
        result, calls = self.run_once()
        self.assertEqual(result["summary"]["corrections"], {"caught": 1, "unlogged": 0, "missed": 0, "with_mistake": 1,
                                                            "false_alarms": 0, "correct": 1, "failed": 0,
                                                            "flagged": 0})
        self.assertEqual(result["summary"]["explanations"], {"asked": 1, "failed": 0, "flagged": 0, "judged": 1,
                                                             "wrong": 0, "points": 1.0, "too_hard": 0})
        self.assertEqual([c["model"] for c in calls], ["gemini-test"] * 3 + ["judge-test"])
        self.assertTrue(calls[-1]["json"])

    def test_sensei_gets_the_fixed_learner_and_the_corrections_reminder(self):
        _, calls = self.run_once(judge=False)
        system, message = calls[0]["messages"][0]["content"], calls[0]["messages"][-1]["content"]
        self.assertIn("around JLPT N5", system)
        self.assertIn("JLPT goal: N5", system)
        self.assertIn("<corrections>", message)  # tutor.with_reminder, as in the chat
        self.assertEqual(len(calls), 3)  # no judge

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
        # each case is tried 3 times; after STOP_AFTER cases failed in a row, the rest isn't asked
        self.assertEqual(len(calls), 3 * evals.STOP_AFTER)
        self.assertEqual(result["results"]["explanations"][0]["failed"], "busy")
        self.assertIn("not asked", result["results"]["explanations"][1]["failed"])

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

    def test_runs_are_saved_and_compared_with_the_last_one(self):
        first, _ = self.run_once()
        first_path = evals.save(first)
        self.assertEqual(first_path.parent, config.DATA_DIR / "evals")
        second = json.loads(json.dumps(first))
        second["at"] = "2099-01-01T00:00:00+00:00"
        second["summary"]["corrections"]["caught"] = 0
        second_path = evals.save(second)
        self.assertEqual(evals.previous("gemini-test", before=second_path)["at"], first["at"])
        text = evals.report(second, evals.previous("gemini-test", before=second_path))
        self.assertIn("mistakes caught and logged: 0 of 1 (was 1)", text)
        self.assertIn("judged by gemini/judge-test", text)


if __name__ == "__main__":
    unittest.main()
