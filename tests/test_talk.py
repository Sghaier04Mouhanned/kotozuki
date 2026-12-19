"""Talk replies split into their parts (app/talk.py): the TIP is for the learner, never Sensei's own note.

    python -m unittest
"""

import unittest

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("talk")

from app import talk  # noqa: E402


def tip(line: str) -> str:
    return talk.parse(f"JA: いいですね。\nEN: That's nice.\nTIP: {line}")["tip"]


class Tips(unittest.TestCase):
    def test_a_tip_for_the_learner_is_kept(self):
        for line in ("For 'I'm fine', say 元気です.", "Did you mean 好きな食べ物, favourite food?",
                     "学生 (gakusei) means student.", "Use は (wa) for the topic."):
            self.assertEqual(tip(line), line)

    def test_a_note_about_the_learner_is_left_out(self):
        # As gemma3:4b wrote them in a real conversation.
        for line in ("(Learner said “アンボーガスケース” - unclear. Likely intended to say “好きな食べ物” - “What is your favorite food?”)",
                     "(Learner used “元気です” - “I am fine”)", "(New conversation starting)",
                     "The user probably meant 好きです.", "[Conversation begins]"):
            self.assertEqual(tip(line), "", line)

    def test_the_rest_of_the_reply_is_unchanged(self):
        parts = talk.parse("JA: いいですね。\nEN: That's nice.\nSAY: はい、そうです。\nTIP: (Learner used 元気です)")
        self.assertEqual((parts["ja"], parts["en"], parts["say"], parts["tip"]), ("いいですね。", "That's nice.", "はい、そうです。", ""))

    def test_the_prompt_asks_for_tips_said_to_the_learner(self):
        self.assertIn('said to the learner as "you"', talk._PROMPT)
        self.assertIn("never in brackets", talk._PROMPT)


if __name__ == "__main__":
    unittest.main()
