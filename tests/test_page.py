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
PAGE = (STATIC / "index.html").read_text(encoding="utf-8")
# The page's script, in the parts index.html loads in order (they share one scope, as one file would).
PARTS = [STATIC / "js" / name for name in re.findall(r'<script src="/static/js/([\w.]+)"></script>', PAGE)]
SCRIPT = "\n".join(part.read_text(encoding="utf-8") for part in PARTS)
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

    def test_a_review_session_has_a_size_and_the_last_answer_can_be_undone(self):
        start = PAGE.index('id="opt-session-size"')
        sizes = re.findall(r'<option value="(\d+)">', PAGE[start:PAGE.index("</select>", start)])
        self.assertEqual(sizes, ["10", "20", "50", "0"])  # 0: every card due
        start = PAGE.index('id="opt-review-what"')
        parts = re.findall(r'<option value="(\w+)">', PAGE[start:PAGE.index("</select>", start)])
        self.assertEqual(parts, ["all", "kana", "words", "N5", "N4", "N3", "N2", "N1", "mistakes", "sentences", "kanji"])
        for path in ("/api/deck/suspend", "/api/deck/reset", "/api/deck/check-blank", "/api/sentences", "api.patch(`/api/vocab/", "api.patch(`/api/mistakes/"):
            self.assertIn(path, SCRIPT)
        self.assertIn('prefs.get("review.size", 20)', SCRIPT)
        self.assertEqual(SCRIPT.count("answered(q, "), 4)  # defined once; a typed kana, a graded card, a drawn kanji
        self.assertIn('api.post("/api/review/undo"', SCRIPT)

    def test_the_review_session_has_every_part_it_draws_in(self):
        start = PAGE.index('id="view-review"')
        section = PAGE[start:PAGE.index("</section>", start)]
        names = set(re.findall(r'\$\("#(review-[\w-]+)"\)', SCRIPT[SCRIPT.index("async function renderReview"):]))
        self.assertGreater(len(names), 10)
        for name in names:
            self.assertIn(f'id="{name}"', section, name)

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
        for part in PARTS:
            done = subprocess.run([NODE, "--check", str(part)], capture_output=True, text=True)
            self.assertEqual(done.returncode, 0, done.stderr)

    def test_the_parts_load_in_order_and_none_is_left_out(self):
        self.assertEqual(sorted(p.name for p in PARTS), sorted(p.name for p in (STATIC / "js").glob("*.js")))
        self.assertEqual((PARTS[0].name, PARTS[-1].name), ("base.js", "boot.js"))
        # Run in order against a stand-in for the browser: code that runs while the page loads may
        # only use what an earlier part (or its own) defines, as in the browser.
        done = subprocess.run([NODE, str(Path(__file__).parent / "page_load.js"), *map(str, PARTS)],
                              capture_output=True, text=True, timeout=60)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)

    def test_no_two_parts_define_the_same_name(self):
        # The parts share one scope: a function a later part defines again silently replaces the
        # earlier one (a whiteboard's inkIn once replaced the chat's).
        where = {}
        for part in PARTS:
            top = r"^(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)"
            for name in re.findall(top, part.read_text(encoding="utf-8"), re.M):
                where.setdefault(name, []).append(part.name)
        self.assertEqual({n: parts for n, parts in where.items() if len(parts) > 1}, {})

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

    def read_aloud(self, reply: str) -> list[list]:
        start, end = SCRIPT.index("const JA_RUN"), SCRIPT.index("let enVoice")
        reader = SCRIPT[SCRIPT.index("/* ---------- a whole reply read aloud"):SCRIPT.index("// The English voice is a little louder")]
        code = SCRIPT[start:end] + reader + f"console.log(JSON.stringify(replySegments({json.dumps(reply)})));"
        return [[s["lang"], s["gap"], s["text"]] for s in json.loads(node(code))]

    def test_listen_reads_the_whole_reply_in_order_in_both_voices(self):
        # a reply gemma3:4b wrote, as the chat keeps it
        reply = ("大丈夫 (daijoubu)! – Don’t worry! It’s okay to struggle sometimes.\n\n"
                 "Let’s try this again. You said “モハネドです”。 That’s fantastic! Now, add “よろしくおねがいします” to the end.\n\n"
                 "**Repeat after me**, slowly: “モハネドです。よろしくおねがいします。”\n"
                 '<corrections>[{"wrong": "x", "correct": "y"}]</corrections>')
        self.assertEqual(self.read_aloud(reply), [
            ["en", 0, "大丈夫 ! – Don’t worry! It’s okay to struggle sometimes."],  # 大丈夫: said in romaji
            ["en", 550, "Let’s try this again. You said"],
            ["ja", 300, "モハネドです"],
            ["en", 300, "That’s fantastic! Now, add"],  # not the 。 left after the quote
            ["ja", 300, "よろしくおねがいします"],
            ["en", 300, "to the end."],
            ["en", 550, "Repeat after me, slowly:"],  # no Markdown, no hidden corrections
            ["ja", 300, "モハネドです。よろしくおねがいします。"]])

    def test_a_long_reply_is_read_in_growing_pieces_each_short_enough_for_the_voice(self):
        sentence = "This sentence is about forty characters. "
        pieces = [s[2] for s in self.read_aloud(sentence * 20)]
        self.assertEqual("".join(pieces).replace(" ", ""), (sentence * 20).replace(" ", ""))  # all of it, in order
        self.assertLessEqual(len(pieces[0]), 80)
        self.assertLessEqual(len(pieces[1]), 110)
        self.assertTrue(all(len(p) <= 220 for p in pieces))
        self.assertGreater(len(pieces[2]), 110)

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

    def review(self, say: str):
        start, end = SCRIPT.index("function daysAhead"), SCRIPT.index("// The gap of a sentence")
        return json.loads(node(SCRIPT[start:end] + f"console.log(JSON.stringify({say}));"))

    def test_a_correction_marks_only_the_part_that_changed(self):
        part = lambda wrong, right: list(self.review(f"changedPart({json.dumps(wrong)}, {json.dumps(right)})").values())
        self.assertEqual(part("学校に勉強します。", "学校で勉強します。"), ["学校", "に", "で", "勉強します。"])
        self.assertEqual(part("水飲みます", "水を飲みます"), ["水", "", "を", "飲みます"])  # something was missing
        self.assertEqual(part("ははは", "はは"), ["はは", "は", "", ""])  # what both share is counted once
        self.assertEqual(part("行く", "食べた"), ["", "行く", "食べた", ""])

    def test_a_card_comes_back_on_a_day_of_the_calendar(self):
        # Late in the evening, a card due in two hours comes back tomorrow; one from earlier is due today.
        days = self.review("""[1, 2, 26, -5].map(h => {
            const now = new Date(2026, 11, 30, 22, 30).getTime();
            return daysAhead(now / 1000 + h * 3600, now);
        })""")
        self.assertEqual(days, [0, 1, 2, 0])

    def lanterns(self, call: str):
        """Run the kana page's own rules, which need no page."""
        start, end = SCRIPT.index("function lanternStart"), SCRIPT.index("const kanaPercent")
        ropes = SCRIPT[SCRIPT.index("const ropesOf"):SCRIPT.index("// The evening a lesson is held in")]
        return json.loads(node(SCRIPT[start:end] + ropes + f"\nconsole.log(JSON.stringify({call}));"))

    def test_only_the_lanterns_that_changed_light_up_after_the_first_time_in_a_day(self):
        now = '{ "あ": 3, "い": 2, "う": 1 }'
        self.assertEqual(self.lanterns(f"lanternStart(null, {now}, 'today')"), {"あ": 0, "い": 0, "う": 0})
        seen = '{ day: "%s", stages: { "あ": 3, "い": 1 } }'
        self.assertEqual(self.lanterns(f"lanternStart({seen % 'yesterday'}, {now}, 'today')"), {"あ": 0, "い": 0, "う": 0})
        # あ stays as it was, い was Learning and う wasn't on the chart yet
        self.assertEqual(self.lanterns(f"lanternStart({seen % 'today'}, {now}, 'today')"), {"あ": 3, "い": 1, "う": 0})

    def test_every_step_of_the_plan_has_its_lantern(self):
        plan = (STATIC.parent / "plan_api.py").read_text(encoding="utf-8")
        steps = set(re.findall(r'"id": "(\w+)", "title"', plan))
        lamps = SCRIPT[SCRIPT.index("const PLAN_LAMPS"):SCRIPT.index("// Some steps open a page whose level")]
        self.assertEqual(len(steps), 8)
        self.assertEqual(steps, set(re.findall(r"^  (\w+): \[", lamps, re.M)))

    def test_the_lanterns_of_the_day_fit_any_width_with_room_for_the_house(self):
        start, end = SCRIPT.index("function cordsFor"), SCRIPT.index("let dayDrawn")
        rows = json.loads(node(SCRIPT[start:end] + """
            console.log(JSON.stringify([[8, 1017], [7, 760], [7, 640], [7, 375], [8, 375], [8, 320], [2, 375], [1, 320]].map(a => cordsFor(...a))));"""))
        self.assertEqual(rows, [[8], [7], [7], [4, 3], [5, 3], [3, 3, 2], [2], [1]])
        for n in range(1, 9):  # none left out, and the house always has a place at the end of the last cord
            for width in (320, 360, 375, 414, 600, 759):
                cords = json.loads(node(SCRIPT[start:end] + f"console.log(JSON.stringify(cordsFor({n}, {width})));"))
                self.assertEqual(sum(cords), n)
                self.assertTrue(len(cords) == 1 or cords[-1] < cords[0], (n, width, cords))

    def test_every_kana_has_its_place_on_a_cord(self):
        row = self.lanterns("""kanaRows({ items: [["わ", "wa"], ["を", "wo"], ["ん", "n"]].map(([kana, romaji]) => ({ kana, romaji })) },
            ["a", "i", "u", "e", "o"]).map(([head, cells]) => [head, cells.map(c => c && c.kana)])""")
        self.assertEqual(row, [["わ", ["わ", None, "ん", None, "を"]]])
        sizes = "[3, 5, 6, 9, 12].map(n => ropesOf(Array.from({ length: n }, (_, i) => i)).map(r => r.length))"
        self.assertEqual(self.lanterns(sizes), [[3], [5], [6], [5, 4], [6, 6]])

    def test_every_question_of_a_quiz_has_its_lantern_on_one_cord_or_two(self):
        counts = json.loads(re.search(r"const QUIZ_COUNTS = (\[.*?\]);", SCRIPT)[1])
        sizes = self.lanterns(f"{[5, *counts]}.map(n => ropesOf(Array.from({{ length: n }}, (_, i) => i), 15).map(r => r.length))")
        self.assertEqual(sizes, [[5], [10], [15], [10, 10], [15, 15]])

    def trail(self, code: str):
        """Run the rules of the lessons' trail, which need no page."""
        levels = re.search(r"const LEVELS = .*?;", SCRIPT)[0]
        start, end = SCRIPT.index("const TRAIL_LAND"), SCRIPT.index("// The hills of a plan")
        return json.loads(node(f"{levels}\n{SCRIPT[start:end]}\nconsole.log(JSON.stringify((() => {{ {code} }})()));"))

    def test_a_levels_trail_passes_every_lesson_and_ends_at_the_gate_at_any_width(self):
        self.assertEqual(self.trail("""
            const wrong = [], tall = Array.from({ length: 30 }, (_, i) => 19 * (1 + i * 7 % 4));  // names of one to four lines
            for (const level of LEVELS) for (const [w, out] of [[280, 0], [320, 0], [375, 0], [699, 0], [700, 0], [959, 0], [960, 0], [1017, 0], [1180, 0], [1180, 240]]) {
              const plan = trailPlan(30, w, level, out, tall), { spots, gate: [gate, foot, wide], h, per, rows } = plan;
              const no = what => wrong.push(`${level} ${w}+${out}: ${what}`), walk = Array.from({ length: 31 }, (_, i) => plan.place(i));
              if (spots.length !== 30 || per * rows < 30) no("a lesson is missing");
              spots.forEach(([x, y, r, s], i) => {
                const [sw, sh] = plan.stone(r);
                if (x - sw / 2 < 0 || x + sw / 2 > w || y - sh < 0 || y + tall[i] > h) no(`lantern ${i + 1} leaves the page`);
                if (i && s <= spots[i - 1][3]) no(`lantern ${i + 1} comes too early`);
                if (r < rows - 1 && y + tall[i] + 9 > plan.crest(r + 1, x) - plan.stone(r + 1)[1]) no(`name ${i + 1} reaches the ridge below`);
              });
              if (walk.some((s, i) => i && s <= walk[i - 1])) no("the traveller goes back");
              if (gate - wide / 2 < -out || gate + wide / 2 > w + out || foot > h) no("the gate leaves the page");
            }
            return wrong;"""), [])

    def test_only_what_changed_on_the_trail_moves_after_the_first_time_in_a_day(self):
        news = lambda seen, done, at: self.trail(f"return trailNews({seen}, 'today', {json.dumps(done)}, {at});")
        seen = "{ day: '%s', at: 1, done: ['n5-01'] }"
        self.assertEqual(news("undefined", ["n5-01"], 1), {"opening": True, "fresh": [], "from": 1})
        self.assertEqual(news(seen % "yesterday", ["n5-01", "n5-02"], 2), {"opening": True, "fresh": ["n5-02"], "from": 1})
        self.assertEqual(news(seen % "today", ["n5-01", "n5-02"], 2), {"opening": False, "fresh": ["n5-02"], "from": 1})
        self.assertEqual(news(seen % "today", ["n5-01"], 1), {"opening": False, "fresh": [], "from": 1})

    def lake(self, code: str):
        """Run the rules of Talk's lake and its voices, which need no page."""
        start, end = SCRIPT.index("function lakePlan"), SCRIPT.index("const TALK_MOON")
        return json.loads(node(f"{SCRIPT[start:end]}\nconsole.log(JSON.stringify((() => {{ {code} }})()));"))

    def test_talks_moon_water_and_lanterns_have_their_own_room_at_any_size(self):
        self.assertEqual(self.lake("""
            const wrong = [];
            for (const n of [1, 2, 3, 4]) for (const [w, h, stacked] of [[320, 340, true], [375, 340, true], [885, 340, true], [425, 540, false], [435, 620, false], [611, 800, false], [1100, 800, false]]) {
              const p = lakePlan(w, h, stacked, n), no = what => wrong.push(`${w}x${h} with ${n}: ${what}`);
              if (p.lamps.length !== n) no("a lantern is missing");
              if (p.cy - p.r < 0 || p.cx - p.r < 0 || p.cx + p.r > w) no("the moon leaves the lake");
              if (p.cy + p.r + 17 > p.water || p.water + 40 > p.shore) no("the moon or the shore is in the water");
              p.lamps.forEach(([x, y], i) => {
                if (x - p.label / 2 < 0 || x + p.label / 2 > w) no(`label ${i + 1} leaves the lake`);
                if (i && x - p.lamps[i - 1][0] < p.label) no(`labels ${i} and ${i + 1} touch`);
                if (y - p.tall * 1.6 < p.water || y + 9 + 33 > h - (stacked ? 50 : 60)) no(`lantern ${i + 1} is not on the shore`);
              });
            }
            return wrong;"""), [])

    def test_a_replys_words_light_up_sentence_by_sentence_as_they_are_said(self):
        said = self.lake('return whenSaid(["はい", "、", "ホット", "ですね", "。", "「", "ほか", "に", "？」", "いかが", "ですか"]);')
        self.assertEqual([s for s, _ in said], [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2])  # a closing bracket stays with its sentence
        self.assertEqual([at for s, at in said if s == 0], [0, .2, .3, .6, .9])
        self.assertEqual(said[-1], [2, .5])

    def test_the_water_follows_how_loud_the_voice_is(self):
        loud = self.lake("const rate = 1000; return loudnessOf(Array.from({ length: 3 * rate }, (_, i) => (i < rate || i >= 2 * rate ? 0 : i % 2 ? .5 : -.5)), rate);")
        self.assertEqual((len(loud), loud[0], loud[40], loud[-1]), (75, 0, 1, 0))
        self.assertEqual(self.lake("return loudnessOf([0, 0, 0, 0], 100);"), [0])  # silence, not a division by zero

    def test_the_kanji_check_never_offers_two_right_meanings_or_gives_the_kanji_away(self):
        start, end = SCRIPT.index("const plainMeaning"), SCRIPT.index("// #kanji/learn: the next five")
        code = "const shuffle = list => [...list].reverse();\n" + SCRIPT[start:end] + """
const lesson = [["鬱", ["gloom", "depression (憂鬱)"]], ["大", ["large", "big"]], ["斉", ["all together (一斉)"]]].map(([kanji, meanings]) => ({ kanji, meanings }));
const list = ["Depression", "big", "all together", "gloom", "see", "go"].map(meaning => ({ meaning }));
console.log(JSON.stringify(lesson.map(k => meaningChoices(k, lesson, list).sort())));"""
        gloom, large, together = json.loads(node(code))
        self.assertEqual(gloom, ["all together", "gloom", "go", "large"])  # not "Depression", its other meaning
        self.assertEqual(large, ["all together", "gloom", "go", "large"])  # not "big"
        self.assertEqual(together, ["all together", "gloom", "go", "large"])  # without 一斉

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
