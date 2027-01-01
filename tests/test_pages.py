"""The public kanji, word and grammar pages (app/pages.py): readable without signing in or
JavaScript, one page for every list word, kanji and lesson, all of them in the sitemap, links into
the app, and nothing a visitor types reaches the page unescaped. The kanji data isn't in the
repository (data/dict), so a few kanji are made up here. Also: the analyzer and the dictionary
give the same answers when many requests use them at once.

    python -m unittest
"""

import re
import unittest
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest import mock
from urllib.parse import quote, unquote

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("pages")

from fastapi.testclient import TestClient  # noqa: E402

from app import config, credits, dictionary, furigana, kanji, lessons, pages, words  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"


def fake(ch, group, meanings, on, kun, strokes, freq, examples=()):
    return {"kanji": ch, "group": group, "on": on, "kun": kun, "meanings": meanings, "strokes": strokes,
            "grade": 1, "freq": freq, "lesson": None, "examples": list(examples)}


KANJI = {
    "日": fake("日", "N5", ["day", "sun"], ["ニチ"], ["ひ"], 4, 1,
              [{"word": "毎日", "reading": "まいにち", "meaning": "every day"}]),
    "本": fake("本", "N5", ["book", "origin"], ["ホン"], ["もと"], 5, 10),
    "食": fake("食", "N5", ["eat", "food"], ["ショク"], ["た(べる)"], 9, 300),
    "政": fake("政", "N2", ["politics"], ["セイ"], ["まつりごと"], 9, 100),
}
STROKES = ["M30,20 C30,50 30,70 30,90", "M30,20 L80,20 L80,90", "M30,55 L80,55", "M30,88 L80,88"]


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


def links(html: str, prefix: str) -> list[str]:
    return [unquote(h) for h in re.findall(rf'href="({re.escape(prefix)}[^"]*)"', html)]


class Base(unittest.TestCase):
    cloud = True

    def setUp(self):
        patchers = [mock.patch.object(config, "CLOUD", self.cloud),
                    mock.patch.object(kanji, "available", lambda: True),
                    mock.patch.object(kanji, "all_kanji", lambda: KANJI),
                    mock.patch.object(kanji, "get", KANJI.get),
                    mock.patch.object(kanji, "strokes", lambda ch: STROKES if ch == "日" else [])]
        for patcher in patchers:
            patcher.start()
            self.addCleanup(patcher.stop)
        self.visitor = TestClient(app, base_url=SITE if self.cloud else "http://127.0.0.1:8000")  # never signed in

    def get(self, path, status=200):
        r = self.visitor.get(path)
        self.assertEqual(r.status_code, status, path)
        self.assertTrue(r.headers["content-type"].startswith("text/html"))
        return r


class Visitors(Base):
    def test_every_page_is_public_and_needs_no_javascript(self):
        for path in ("/kanji", "/kanji/n5", "/kanji/" + quote("日"), "/words", "/words/n5", "/words/" + quote("食べる"),
                     "/grammar", "/grammar/n4", "/grammar/n4-21"):
            r = self.get(path)
            self.assertEqual(r.headers["cache-control"], pages.CACHE)
            scripts = re.findall(r"<script([^>]*)>(.*?)</script>", r.text, re.S)
            # Data for search engines, and the one line that applies the theme chosen in the app (night
            # without it): nothing on the page needs JavaScript.
            self.assertEqual([attrs for attrs, _ in scripts], ["", ' type="application/ld+json"'], path)
            self.assertNotIn("fetch", scripts[0][1])
            self.assertIn('dataset.theme = "daylight"', scripts[0][1])
            self.assertIn(f'<link rel="canonical" href="{SITE}{quote(unquote(path), safe="/")}">', r.text)
            self.assertIn('<meta name="description"', r.text)
            self.assertNotIn('name="robots"', r.text)
        self.assertEqual(self.visitor.get("/api/kanji").status_code, 401)  # the app itself still needs an account

    def test_canonical_addresses_use_the_public_url(self):
        with mock.patch.dict("os.environ", {"TUTOR_PUBLIC_URL": "https://kotozuki.com"}):
            html = self.get("/words/n5").text
        self.assertIn('<link rel="canonical" href="https://kotozuki.com/words/n5">', html)
        self.assertIn('"item": "https://kotozuki.com/words"', html)

    def test_unknown_pages_say_so_and_stay_out_of_search(self):
        for path in ("/kanji/zz", "/words/nope", "/words/n1?page=99", "/words/n1?page=x", "/words/n5?page=0", "/grammar/n9-01"):
            r = self.get(path, 404)
            self.assertIn('<meta name="robots" content="noindex">', r.text)
            self.assertNotIn("cache-control", r.headers)

    def test_every_page_links_its_source_code(self):  # the AGPL: users of the website are offered it
        for path in ("/", "/kanji", "/grammar/n5-01"):
            self.assertIn(f'href="{credits.SOURCE}"', self.get(path, 200).text, path)

    def test_the_fonts_are_the_apps_own(self):  # a slice of fonts.css: every file it names is served
        html = self.get("/kanji").text
        self.assertIn('<link rel="stylesheet" href="/static/fonts/pages-fonts.css">', html)
        fonts = Path(pages.__file__).parent / "static" / "fonts"
        css = (fonts / "pages-fonts.css").read_text(encoding="utf-8")
        files = re.findall(r"url\(([^)]+)\)", css)
        self.assertGreater(len(files), 100)  # Klee One whole, cut by unicode-range
        self.assertEqual([f for f in files if not (fonts / f).is_file()], [])
        self.assertEqual([f for f in files if f not in (fonts / "fonts.css").read_text(encoding="utf-8")], [])
        self.assertEqual(self.visitor.get("/static/fonts/" + files[0]).status_code, 200)

    def test_what_a_visitor_types_is_escaped(self):
        r = self.get("/words/" + quote('<img src=x onerror="alert(1)">'), 404)
        self.assertNotIn("<img src=x", r.text)
        self.assertIn("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;", r.text)


class Words(Base):
    def test_every_list_word_has_a_page_listed_on_its_level(self):
        listed = set()
        for level in words.LEVELS:
            html = self.get(f"/words/{level.lower()}").text
            count = -(-len(words.by_level(level)) // pages.WORDS_PER_PAGE)
            self.assertIn(f"page 1 of {count}" if count > 1 else f"JLPT {level} words</h1>", html)
            for n in range(2, count + 1):
                html += self.get(f"/words/{level.lower()}?page={n}").text
            listed |= {h.removeprefix("/words/") for h in links(html, "/words/")}
        forms = {w["word"] for w in words.all_words()}
        self.assertEqual(forms - listed, set())

    def test_a_word(self):
        html = self.get("/words/" + quote("食べる")).text
        self.assertIn("<title>食べる (たべる) meaning: to eat – JLPT N5 · Kotozuki</title>", html)
        self.assertIn("<ruby>食<rp>(</rp><rt>た</rt><rp>)</rp></ruby>べる", html)
        self.assertIn("Example sentences", html)
        self.assertRegex(html, r'<p class="jp" lang="ja">.*<ruby>')  # furigana over the sentence
        self.assertIn('href="/kanji/%E9%A3%9F"', html)                # its kanji, 食
        w = next(w for w in words.all_words() if w["word"] == "食べる")
        self.assertIn(f'href="/#words/{w["id"]}"', html)               # study it in the app
        self.assertIn('rel="next"', html)
        self.assertIn(f'href="/grammar/{w["lesson"]}"', html)           # the lesson that teaches it

    def test_words_written_the_same_way_share_a_page(self):
        html = self.get("/words/" + quote("来る")).text
        self.assertIn("2 words written this way", html)
        self.assertIn("くる", html)
        self.assertIn("きたる", html)
        self.assertEqual(html.count("<h1>"), 1)

    def test_words_in_kana_dont_repeat_their_reading(self):
        html = self.get("/words/" + quote("すみません")).text
        self.assertIn("<title>すみません meaning:", html)
        self.assertNotIn(">Reading<", html)


class Kanji(Base):
    def test_a_kanji(self):
        html = self.get("/kanji/" + quote("日")).text
        self.assertIn("<title>日 kanji: day, sun – readings and stroke order · Kotozuki</title>", html)
        self.assertIn("ニチ", html)
        self.assertIn("ひ", html)
        self.assertEqual(html.count("<figure>"), len(STROKES))       # a frame per stroke
        self.assertIn('<circle cx="30" cy="20"', html)               # where the first stroke starts
        self.assertIn('href="/words/%E6%AF%8E%E6%97%A5"', html)      # 毎日, a list word
        self.assertIn('href="/#kanji/%E6%97%A5"', html)              # study it in the app
        self.assertIn(f'href="/kanji/{quote("本")}"', html)           # the next N5 kanji

    def test_the_lists(self):
        html = self.get("/kanji").text
        self.assertIn('href="/kanji/n5"', html)
        n5 = self.get("/kanji/n5").text
        self.assertEqual(sorted(links(n5, "/kanji/%")), ["/kanji/日", "/kanji/本", "/kanji/食"])
        self.assertIn("/kanji/政", links(self.get("/kanji/n2").text, "/kanji/%"))

    def test_without_the_kanji_data(self):
        with mock.patch.object(kanji, "available", lambda: False):
            self.assertIn("installed on this server", self.get("/kanji", 404).text)
            self.get("/kanji/" + quote("日"), 404)
            self.assertNotIn("/kanji/%", self.get("/words/" + quote("食べる")).text)  # no links to missing pages


class Grammar(Base):
    def test_a_lesson(self):
        les = lessons.get("n4-21")
        html = self.get("/grammar/n4-21").text
        self.assertIn(f"<title>{les['jp_title']}: {les['title']} – JLPT N4 grammar · Kotozuki</title>", html)
        self.assertIn("<strong>", html)                                  # **bold** in the points
        self.assertNotIn("**", html)
        self.assertEqual(html.count('<p class="jp" lang="ja">'), len(les["examples"]))
        self.assertIn(les["examples"][0]["en"].replace("'", "&#x27;"), html)
        self.assertRegex(html, r'<ul class="words">.*href="/words/')  # its words, linked to their pages
        self.assertIn('href="/#lessons/n4-21"', html)                   # practise it in the app
        self.assertIn('href="/grammar/n4-20"', html)
        self.assertIn('href="/grammar/n4-22"', html)

    def test_every_lesson_is_listed_on_its_level(self):
        listed = set()
        for level in lessons.LEVELS:
            listed |= set(links(self.get(f"/grammar/{level.lower()}").text, "/grammar/n"))
        self.assertEqual({pages.grammar_href(les) for les in lessons.LESSONS} - listed, set())


class SearchEngines(Base):
    def test_a_level_is_introduced_as_in_the_app(self):
        script = (Path(pages.__file__).parent / "static" / "js" / "practice.js").read_text(encoding="utf-8")
        for level, intro in pages.LEVEL_INTROS.items():
            self.assertIn(f'{level}: "{intro}"', script)

    def test_the_sitemap_lists_every_page(self):
        with mock.patch.dict("os.environ", {"TUTOR_PUBLIC_URL": "https://kotozuki.com"}):
            r = self.visitor.get("/sitemap.xml")
        self.assertEqual(r.headers["content-type"], "application/xml")
        ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        urls = [u.text for u in ET.fromstring(r.content).findall("s:url/s:loc", ns)]
        self.assertLess(len(urls), 50_000)                               # one sitemap's limit
        self.assertEqual(len(urls), len(set(urls)))
        self.assertTrue(all(u.startswith("https://kotozuki.com/") for u in urls))
        paths = {u.removeprefix("https://kotozuki.com") for u in urls}
        expected = ({"/", "/kanji/n5", "/words/n1?page=7", "/grammar/n3"} | {pages.grammar_href(les) for les in lessons.LESSONS}
                    | {pages.word_href(w["word"]) for w in words.all_words()} | {pages.kanji_href(ch) for ch in KANJI})
        self.assertEqual(expected - paths, set())
        for path in ("/", "/words/n1?page=7", "/grammar/n3", pages.kanji_href("政"), pages.word_href("来る")):
            self.get(path)                                               # each one is a page

    def test_robots(self):
        r = self.visitor.get("/robots.txt")
        self.assertTrue(r.headers["content-type"].startswith("text/plain"))
        lines = r.text.splitlines()
        self.assertIn("Disallow: /api/", lines)
        self.assertIn("Allow: /api/welcome", lines)  # the landing page draws itself from it
        self.assertIn(f"Sitemap: {SITE}/sitemap.xml", r.text)


class Concurrency(unittest.TestCase):
    """The server answers requests in worker threads at the same time (FastAPI's thread pool)."""

    def same_answers(self, fn, items):
        alone = [repr(fn(x)) for x in items]
        with ThreadPoolExecutor(16) as pool:
            together = [repr(r) for r in pool.map(fn, items * 2)]
        self.assertEqual(together, alone * 2)

    def test_furigana(self):  # a shared analyzer gave wrong readings now and then
        self.same_answers(furigana.annotate, [x["jp"] for les in lessons.LESSONS for x in les["examples"]])

    @unittest.skipUnless(dictionary.available(), "JMdict isn't installed (data/dict)")
    def test_dictionary(self):  # a shared connection failed: "bad parameter or other API misuse"
        self.same_answers(dictionary.lookup, ["食べる", "行く", "生", "来る", "日本", "学校", "は", "見る"] * 50)


class LocalEdition(Base):
    cloud = False

    def test_the_local_app_has_them_too(self):
        self.get("/kanji/" + quote("日"))
        self.get("/words/n5")


if __name__ == "__main__":
    unittest.main()
