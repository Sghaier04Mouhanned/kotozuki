"""The page (app/static): every view has its place, the script parses, and the whiteboard's voice
splits what Sensei says between the English and the Japanese voices.

The script tests need Node.js (GitHub's runners have it) and are skipped without it.

    python -m unittest
"""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

STATIC = Path(__file__).resolve().parent.parent / "app" / "static"
SCRIPT = (STATIC / "app.js").read_text(encoding="utf-8")
PAGE = (STATIC / "index.html").read_text(encoding="utf-8")
NODE = shutil.which("node")


def node(code: str) -> str:
    done = subprocess.run([NODE, "-e", code], capture_output=True, text=True, encoding="utf-8", timeout=30)
    if done.returncode:
        raise AssertionError(done.stderr)
    return done.stdout


class Page(unittest.TestCase):
    def test_every_view_has_its_section(self):
        start = SCRIPT.index("const views = {")
        names = re.findall(r"^\s+(\w+):", SCRIPT[start:SCRIPT.index("};", start)], re.M)
        self.assertIn("board", names)
        for name in names:
            self.assertIn(f'id="view-{name}"', PAGE, name)

    def test_sensei_can_be_asked_for_a_board_from_the_chat(self):
        self.assertIn('href="#board"', PAGE)

    def test_the_fonts_come_from_the_app_itself(self):
        self.assertNotIn("fonts.googleapis", PAGE)
        self.assertIn('href="/static/fonts/fonts.css"', PAGE)
        fonts = STATIC / "fonts"
        css = (fonts / "fonts.css").read_text(encoding="utf-8")
        files = re.findall(r"url\(([^)]+)\)", css)
        self.assertGreater(len(files), 900)
        self.assertNotIn("http", css)
        for name in set(files):
            self.assertTrue((fonts / name).is_file(), name)
        for family in {name.split("/")[0] for name in files}:
            self.assertTrue((fonts / family / "OFL.txt").is_file(), family)  # the licence goes with each font


@unittest.skipUnless(NODE, "Node.js isn't installed")
class Script(unittest.TestCase):
    def test_the_script_parses(self):
        done = subprocess.run([NODE, "--check", str(STATIC / "app.js")], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stderr)

    def runs(self, say: str) -> list[list[str]]:
        start, end = SCRIPT.index("const JA_RUN"), SCRIPT.index("let enVoice")
        code = SCRIPT[start:end] + f"console.log(JSON.stringify(speechRuns({json.dumps(say)})));"
        return [[r["lang"], r["text"]] for r in json.loads(node(code))]

    def test_english_and_japanese_go_to_their_own_voices(self):
        self.assertEqual(self.runs("Let's look at your sentence: 私は学生です (watashi wa gakusei desu)."),
                         [["en", "Let's look at your sentence:"], ["ja", "私は学生です"]])
        self.assertEqual(self.runs("食べます is polite; 食べる is plain."),
                         [["ja", "食べます"], ["en", "is polite;"], ["ja", "食べる"], ["en", "is plain."]])

    def test_a_lone_wa_or_e_is_said_as_the_particle(self):
        self.assertEqual(self.runs("は (wa) marks the topic, へ the direction."),
                         [["ja", "わ"], ["en", "marks the topic,"], ["ja", "え"], ["en", "the direction."]])
        self.assertEqual(self.runs("はな is a flower."), [["ja", "はな"], ["en", "is a flower."]])

    def voiced(self, say: str) -> list[list[str]]:
        start, end = SCRIPT.index("const JA_RUN"), SCRIPT.index("let enVoice")
        code = SCRIPT[start:end] + f"console.log(JSON.stringify(voiceRuns(speechRuns({json.dumps(say)}))));"
        return [[r["lang"], r["text"]] for r in json.loads(node(code))]

    def test_a_word_stays_in_the_english_sentence_and_a_sentence_switches_voice(self):
        self.assertEqual(self.voiced("Here, は is written with the kana ha, but said 'wa'."),
                         [["en", "Here, わ is written with the kana ha, but said 'wa'."]])
        self.assertEqual(self.voiced("Let's look at your sentence: 私は学生です (watashi wa gakusei desu). It's polite."),
                         [["en", "Let's look at your sentence:"], ["ja", "私は学生です"], ["en", "It's polite."]])
        self.assertEqual(self.voiced("Say 行きます。 when you're going."),
                         [["en", "Say"], ["ja", "行きます。"], ["en", "when you're going."]])
        self.assertEqual(self.voiced("私は学生です。"), [["ja", "私は学生です。"]])  # Japanese only

    def test_marks_without_words_are_not_said(self):
        self.assertEqual(self.runs("～たことがある means 'have done'."),
                         [["ja", "たことがある"], ["en", "means 'have done'."]])
        self.assertEqual(self.runs("「」 …"), [])

    def test_the_board_puts_notes_beside_their_line(self):
        """The sample boards laid out: rows down the board, notes, kanji and short pitches on the right."""
        samples = json.loads((STATIC.parent / "board_samples.json").read_text(encoding="utf-8"))["samples"]
        code = SCRIPT[SCRIPT.index("const BOARD_SIDE"):SCRIPT.index("// Puts what a step drew")] + f"""
const samples = {json.dumps({s["id"]: s["board"]["steps"] for s in samples}, ensure_ascii=False)};
const out = {{}};
for (const [id, steps] of Object.entries(samples)) {{
  const {{ place }} = boardLayout(steps);
  out[id] = steps.map((s, i) => place[i] ? `${{s.do}} ${{place[i].row}}${{place[i].side ? " beside" : ""}}` : null).filter(Boolean);
}}
console.log(JSON.stringify(out));"""
        layout = json.loads(node(code))
        self.assertEqual(layout["wa-ga"], ["write 0", "note 0 beside", "write 1", "note 1 beside"])
        self.assertEqual(layout["kanji-you"], ["kanji 0", "note 0 beside", "write 1", "note 1 beside"])
        self.assertEqual(layout["hashi-hashi"], ["write 0", "pitch 0 beside", "write 1", "pitch 1 beside", "note 1 beside"])
        self.assertEqual(layout["kore-sore-are"], ["write 0", "write 1", "write 2", "table 3"])
        steps = [{"do": "write", "ja": "a"}, {"do": "note", "text": "Compare:"}, {"do": "note", "text": "one"},
                 {"do": "note", "text": "two"}, {"do": "note", "text": "three"}]
        code = SCRIPT[SCRIPT.index("const BOARD_SIDE"):SCRIPT.index("// Puts what a step drew")] +             f"console.log(JSON.stringify(boardLayout({json.dumps(steps)}).place));"
        self.assertEqual(json.loads(node(code)), [  # an introduction gets its own row; two at most beside a row
            {"row": 0, "side": False}, {"row": 1, "side": False}, {"row": 1, "side": True},
            {"row": 1, "side": True}, {"row": 2, "side": False}])

    def practice(self, steps: str) -> dict:
        """Run free practice's picker over ten kana (a, i, … ko) with a fixed random sequence."""
        start, end = SCRIPT.index("const PRACTICE_WEIGHT"), SCRIPT.index("function runPractice")
        code = SCRIPT[start:end] + """
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pool = "あいうえおかきくけこ".split("").map(kana => ({ script: "hiragana", kana }));
const deck = practiceDeck(pool, {}, random);
const picks = [];
""" + steps + "\nconsole.log(JSON.stringify({ picks, weights: deck.weights() }));"
        return json.loads(node(code))

    def test_practice_shows_every_kana_once_before_any_comes_back(self):
        picks = self.practice("for (let i = 0; i < 10; i++) picks.push(deck.next().kana);")["picks"]
        self.assertEqual(sorted(picks), sorted("あいうえおかきくけこ"))

    def test_practice_asks_more_what_you_miss_and_less_what_you_know(self):
        done = self.practice("""
for (let i = 0; i < 3000; i++) {
  const item = deck.next();
  picks.push(item.kana);
  deck.record(item, !"あい".includes(item.kana));  // あ and い always missed
}""")
        picks = done["picks"]
        count = {k: picks.count(k) for k in "あいうえおかきくけこ"}
        self.assertGreater(count["あ"], 3 * count["う"])
        self.assertGreater(count["い"], 3 * count["こ"])
        self.assertTrue(all(n >= 20 for n in count.values()), count)  # a known kana still comes up
        self.assertFalse(any(a == b for a, b in zip(picks, picks[1:])))  # never twice in a row
        self.assertEqual(done["weights"]["hiragana:あ"], 8)
        self.assertEqual(done["weights"]["hiragana:う"], 0.2)

    def test_practice_starts_a_kana_you_often_miss_higher(self):
        code = SCRIPT[SCRIPT.index("const PRACTICE_WEIGHT"):SCRIPT.index("function runPractice")] + """
const pool = [{ script: "katakana", kana: "シ", reviews: 4, right: 1 }, { script: "katakana", kana: "ツ", reviews: 4, right: 4 },
              { script: "katakana", kana: "ソ" }, { script: "katakana", kana: "ン" }];
console.log(JSON.stringify(practiceDeck(pool, { "katakana:ン": 0.5 }).weights()));"""
        self.assertEqual(json.loads(node(code)),
                         {"katakana:シ": 2.5, "katakana:ツ": 1, "katakana:ソ": 1, "katakana:ン": 0.5})


if __name__ == "__main__":
    unittest.main()
