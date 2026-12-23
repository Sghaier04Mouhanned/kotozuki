"""Public pages for every kanji, JLPT word and grammar lesson: plain HTML that needs no sign-in and
no JavaScript, so search engines can read them, each linking into the app to study it.

    /kanji                  the kanji lists, N5 to N1
    /kanji/n5               one list
    /kanji/日               one kanji: meanings, readings, stroke order, words that use it
    /words                  the word lists, N5 to N1
    /words/n5?page=2        one list, WORDS_PER_PAGE words a page
    /words/食べる            one written word (every list entry spelled so: 来る is くる and きたる)
    /grammar                the lessons' grammar points, N5 to N1
    /grammar/n5             one level's lessons
    /grammar/n5-22          one lesson: its points, examples and words
    /sitemap.xml            every page above, for search engines
    /robots.txt             what search engines may read, and where the sitemap is

The pages are built from the same data as the app (app/kanji.py, app/words.py, app/lessons.py) and change only
with it, so browsers and Caddy may keep them for an hour. Links into the app ("/#kanji/日") open
it there for signed-in learners; visitors see the landing page, and the app remembers where they
were going until they have signed in (static/js/account.js). Canonical addresses use TUTOR_PUBLIC_URL.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from html import escape
from urllib.parse import quote

from fastapi import APIRouter, Query, Request
from fastapi.responses import HTMLResponse, PlainTextResponse, Response

from . import credits, furigana, kanji, lessons, words
from .auth_api import public_url
from .kanji_api import _ordered as kanji_in_order
from .words_api import _ruby_parts

router = APIRouter(include_in_schema=False)

LEVELS = words.LEVELS            # N5 ... N1, for both kinds of page
WORDS_PER_PAGE = 400
LIST_WORDS_PER_KANJI = 12        # "JLPT words with 日" on a kanji page
CACHE = "public, max-age=3600"
SITE_NAME = "Kotozuki"
NOT_OFFICIAL = ("The JLPT has published no official kanji or word lists since 2010: these are the closest "
                "match, from the lists most teachers use.")
GRADES = {**{g: f"Grade {g} at school" for g in range(1, 7)}, 8: "Secondary school"}


# --- Small pieces ------------------------------------------------------------------------------

def e(value) -> str:
    return escape(str(value), quote=True)


def kanji_href(ch: str) -> str:
    return f"/kanji/{quote(ch, safe='')}"


def word_href(form: str) -> str:
    return f"/words/{quote(form, safe='')}"


def grammar_href(lesson: dict) -> str:
    return f"/grammar/{lesson['id']}"


def app_href(view: str, arg: str = "") -> str:
    return f"/#{view}" + (f"/{quote(arg, safe='')}" if arg else "")


def ja(text: str) -> str:
    return f'<span lang="ja">{e(text)}</span>'


def ruby(parts: list[dict] | None, fallback: str) -> str:
    """Furigana as <ruby> from furigana-style parts ({"t": text, "r": reading})."""
    if not parts:
        return e(fallback)
    return "".join(f"<ruby>{e(p['t'])}<rp>(</rp><rt>{e(p['r'])}</rt><rp>)</rp></ruby>" if p.get("r") else e(p["t"])
                   for p in parts)


def sentence(jp: str) -> str:
    """A sentence with furigana over its kanji."""
    out = []
    for seg in furigana.annotate(jp):
        out.append(ruby(seg.get("parts"), seg["t"]) if seg.get("parts") else e(seg["t"]))
    return "".join(out)


_LINKABLE_KANJI = re.compile(r"[一-鿿々]")


def source(example: dict) -> str:
    """Where an example sentence comes from: a lesson links to its public page."""
    lesson = lessons.get(example["href"].removeprefix("#lessons/")) if example["href"].startswith("#lessons/") else None
    return f'From <a href="{grammar_href(lesson)}">{e(example["source"])}</a>' if lesson else f'From {e(example["source"])}'


def kanji_links(text: str) -> str:
    """Each kanji of a word, linked to its page when it has one."""
    out = []
    for ch in dict.fromkeys(_LINKABLE_KANJI.findall(text)):
        entry = kanji.get(ch) if kanji.available() else None
        if entry:
            out.append(f'<a class="tile" href="{kanji_href(ch)}"><span lang="ja">{e(ch)}</span>'
                       f'<small>{e((entry["meanings"] or [""])[0])}</small></a>')
    return "".join(out)


def page(request: Request, *, title: str, description: str, path: str, body: str,
         crumbs: list[tuple[str, str]], status: int = 200, index: bool = True) -> HTMLResponse:
    """A whole page. `crumbs` are (label, path) from the site down to this page."""
    site = public_url(request)
    canonical = site + path
    trail = [{"@type": "ListItem", "position": i + 1, "name": label, "item": site + href}
             for i, (label, href) in enumerate(crumbs)]
    breadcrumbs = json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": trail},
                             ensure_ascii=False).replace("</", "<\\/")
    nav = " <span aria-hidden=\"true\">›</span> ".join(
        f'<a href="{e(href)}">{e(label)}</a>' if i < len(crumbs) - 1 else f'<span aria-current="page">{e(label)}</span>'
        for i, (label, href) in enumerate(crumbs))
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
{'' if index else '<meta name="robots" content="noindex">'}
<link rel="canonical" href="{e(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:url" content="{e(canonical)}">
<meta name="theme-color" content="#111221">
<script>try {{ if (JSON.parse(localStorage.getItem("theme")) === "daylight") {{ document.documentElement.dataset.theme = "daylight"; document.querySelector('meta[name="theme-color"]').content = "#f3eee3"; }} }} catch {{ /* night */ }}</script>
<link rel="icon" type="image/svg+xml" href="/static/logo.svg">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/static/icons/apple-touch-icon.png">
<link rel="stylesheet" href="/static/pages.css">
<script type="application/ld+json">{breadcrumbs}</script>
</head>
<body>
<header class="top">
  <a class="brand" href="/"><img src="/static/logo.svg" alt="" width="26" height="26"><span>Kotozuki <span lang="ja">言月</span></span></a>
  <nav aria-label="Main"><a href="/kanji">Kanji</a><a href="/words">Words</a><a href="/grammar">Grammar</a><a class="cta-small" href="/">Open the app</a></nav>
</header>
<main>
<nav class="crumbs" aria-label="Breadcrumb">{nav}</nav>
{body}
</main>
<footer>
  <p>Kanji readings and meanings from KANJIDIC2 and words from JMdict, © EDRDG (CC BY-SA 4.0) · stroke order
  from KanjiVG, © Ulrich Apel (CC BY-SA 3.0) · JLPT lists by Jonathan Waller (CC BY). These pages may be shared
  under the same licences.</p>
  <p><a href="/">Kotozuki</a> · <a href="/#privacy">Privacy</a> · <a href="/#terms">Terms</a> ·
  <a href="/#credits">Credits &amp; licences</a> · <a href="{e(credits.SOURCE)}">Source code</a></p>
</footer>
</body>
</html>
"""
    return HTMLResponse(html, status_code=status, headers={"Cache-Control": CACHE} if status == 200 else {})


def not_found(request: Request, what: str, back: str, back_label: str) -> HTMLResponse:
    body = f"""<h1>Not found</h1><p>{e(what)}</p><p><a class="btn" href="{e(back)}">{e(back_label)}</a></p>"""
    return page(request, title=f"Not found · {SITE_NAME}", description=what, path=back, body=body,
                crumbs=[(SITE_NAME, "/"), ("Not found", back)], status=404, index=False)


def study_box(text: str, href: str, label: str) -> str:
    return f"""<aside class="study"><p>{text}</p><a class="btn btn-primary" href="{e(href)}">{e(label)}</a></aside>"""


def prev_next(prev: tuple[str, str] | None, nxt: tuple[str, str] | None) -> str:
    """(href, label) of the neighbours in study order."""
    if not prev and not nxt:
        return ""
    left = f'<a class="btn" rel="prev" href="{e(prev[0])}">← {prev[1]}</a>' if prev else "<span></span>"
    right = f'<a class="btn" rel="next" href="{e(nxt[0])}">{nxt[1]} →</a>' if nxt else ""
    return f'<nav class="prevnext" aria-label="Neighbours">{left}{right}</nav>'


def level_from(slug: str) -> str | None:
    level = slug.upper()
    return level if level in LEVELS else None


# --- Kanji -------------------------------------------------------------------------------------

def stroke_order(paths: list[str]) -> str:
    """One small frame per stroke: the strokes so far, the new one highlighted, a dot where it starts."""
    if not paths:
        return ""
    frames = []
    for i in range(len(paths)):
        done = "".join(f'<path d="{e(d)}"/>' for d in paths[:i])
        start = re.match(r"\s*[Mm]\s*(-?[\d.]+)[,\s]*(-?[\d.]+)", paths[i])
        dot = f'<circle cx="{start.group(1)}" cy="{start.group(2)}" r="4.5"/>' if start else ""
        frames.append(f"""<figure><svg viewBox="0 0 109 109" role="img" aria-label="Stroke {i + 1}">
<path class="grid" d="M54.5 0V109M0 54.5H109"/><g class="done">{done}</g><g class="now"><path d="{e(paths[i])}"/>{dot}</g>
</svg><figcaption>{i + 1}</figcaption></figure>""")
    return f'<div class="strokes">{"".join(frames)}</div>'


@lru_cache(maxsize=1)
def _word_forms() -> dict[str, list[dict]]:
    """Written form -> its list entries, in study order."""
    forms: dict[str, list[dict]] = {}
    for w in words.all_words():
        forms.setdefault(w["word"], []).append(w)
    return forms


@lru_cache(maxsize=1)
def _words_with_kanji() -> dict[str, list[dict]]:
    found: dict[str, list[dict]] = {}
    for w in words.all_words():
        for ch in dict.fromkeys(_LINKABLE_KANJI.findall(w["word"])):
            found.setdefault(ch, []).append(w)
    return found


def word_row(w: dict) -> str:
    return (f'<li><a href="{word_href(w["word"])}"><span class="w" lang="ja">{e(w["word"])}</span>'
            f'<span class="r" lang="ja">{e(w["reading"]) if w["reading"] != w["word"] else ""}</span>'
            f'<span class="m">{e(w["meaning"])}</span></a></li>')


def level_label(group: str) -> str:
    return f"JLPT {group}" if group in LEVELS else "Lessons only"


@router.get("/kanji")
def kanji_index(request: Request):
    if not kanji.available():
        return not_found(request, "The kanji lists aren't installed on this server.", "/", "Home")
    cards = []
    for level in LEVELS:
        items = kanji_in_order(level)
        sample = "".join(f'<span lang="ja">{e(k["kanji"])}</span>' for k in items[:12])
        cards.append(f"""<a class="level-card" href="/kanji/{level.lower()}"><h2>{level} kanji</h2>
<p class="count">{len(items)} kanji</p><p class="sample">{sample}</p></a>""")
    body = f"""<h1>JLPT kanji, N5 to N1</h1>
<p class="lead">Every kanji you need for the Japanese-Language Proficiency Test, level by level, with meanings,
on and kun readings, stroke order and the JLPT words that use it.</p>
<div class="levels">{"".join(cards)}</div>
<p class="note">{NOT_OFFICIAL}</p>
{study_box("Learn them with spaced-repetition reviews, writing practice that checks your strokes, and lessons that use them. Free.", "/#kanji", "Study kanji in Kotozuki")}"""
    return page(request, title="JLPT kanji lists N5–N1 with readings and stroke order · Kotozuki",
                description="All JLPT kanji from N5 to N1 with meanings, on'yomi and kun'yomi readings, stroke order "
                            "diagrams and example words.",
                path="/kanji", body=body, crumbs=[(SITE_NAME, "/"), ("Kanji", "/kanji")])


def kanji_level(request: Request, level: str):
    items = kanji_in_order(level)
    tiles = "".join(f'<a class="tile" href="{kanji_href(k["kanji"])}"><span lang="ja">{e(k["kanji"])}</span>'
                    f'<small>{e((k["meanings"] or [""])[0])}</small></a>' for k in items)
    others = " · ".join(f'<a href="/kanji/{lv.lower()}">{lv}</a>' for lv in LEVELS if lv != level)
    body = f"""<h1>JLPT {level} kanji</h1>
<p class="lead">The {len(items)} kanji closest to the JLPT {level} list, in a good order to learn them. Open one for its
readings, stroke order and example words.</p>
<div class="tiles">{tiles}</div>
<p class="note">Other levels: {others}. {NOT_OFFICIAL}</p>
{study_box(f"Study the {level} kanji a few at a time, with reviews that come back just before you'd forget. Free.", "/#kanji", "Study them in Kotozuki")}"""
    first = "、".join(k["kanji"] for k in items[:8])
    return page(request, title=f"JLPT {level} kanji list: all {len(items)} kanji with meanings · Kotozuki",
                description=f"The {len(items)} JLPT {level} kanji ({first}…) with meanings, readings and stroke order.",
                path=f"/kanji/{level.lower()}", body=body,
                crumbs=[(SITE_NAME, "/"), ("Kanji", "/kanji"), (level, f"/kanji/{level.lower()}")])


@router.get("/kanji/{name}")
def kanji_page(name: str, request: Request):
    if not kanji.available():
        return not_found(request, "The kanji lists aren't installed on this server.", "/", "Home")
    level = level_from(name)
    if level:
        return kanji_level(request, level)
    k = kanji.get(name)
    if k is None:
        return not_found(request, f"{name} isn't one of the JLPT kanji here.", "/kanji", "All kanji")
    ch, group = k["kanji"], k["group"]
    order = [x["kanji"] for x in kanji_in_order(group)]
    i = order.index(ch)
    meanings = ", ".join(k["meanings"]) or "—"
    facts = [("Meanings", e(meanings)),
             ("On'yomi", ja("、".join(k["on"])) if k["on"] else "—"),
             ("Kun'yomi", ja("、".join(k["kun"])) if k["kun"] else "—"),
             ("Strokes", e(k["strokes"])),
             ("JLPT", f'<a href="/kanji/{group.lower()}">{group}</a>' if group in LEVELS else "Not on the lists"),
             ("Taught", GRADES.get(k["grade"], "Not a school kanji") if k["grade"] else "Not a school kanji")]
    if k["lesson"]:
        lesson = lessons.get(k["lesson"])
        if lesson:
            facts.append(("In the lessons", f'<a href="{grammar_href(lesson)}">{e(lessons.label(lesson))}: '
                                            f'{e(lesson["title"])}</a>'))
    rows = "".join(f"<tr><th scope=\"row\">{label}</th><td>{value}</td></tr>" for label, value in facts)
    forms = _word_forms()
    examples = []
    for x in k["examples"]:
        word = e(x["word"])  # the reading has its own column
        if x["word"] in forms:
            word = f'<a href="{word_href(x["word"])}">{word}</a>'
        examples.append(f'<li><span class="w" lang="ja">{word}</span><span class="r" lang="ja">{e(x["reading"])}</span>'
                        f'<span class="m">{e(x["meaning"])}</span></li>')
    list_words = sorted(_words_with_kanji().get(ch, []), key=lambda w: (LEVELS.index(w["level"]), w["priority"]))
    shown = [w for w in list_words if w["word"] not in {x["word"] for x in k["examples"]}][:LIST_WORDS_PER_KANJI]
    paths = kanji.strokes(ch)
    body = f"""<article class="entry">
<div class="hero"><p class="big" lang="ja">{e(ch)}</p><div><h1>Kanji <span lang="ja">{e(ch)}</span>: {e(", ".join(k["meanings"][:2]) or "kanji")}</h1>
<p class="tag">{e(level_label(group))} · {k["strokes"]} strokes · kanji {i + 1} of {len(order)}</p></div></div>
<table class="facts">{rows}</table>
{f'<h2>Stroke order</h2>{stroke_order(paths)}' if paths else ''}
{f'<h2>Words with <span lang="ja">{e(ch)}</span></h2><ul class="words">{"".join(examples)}</ul>' if examples else ''}
{f'<h2>More JLPT words with <span lang="ja">{e(ch)}</span></h2><ul class="words">{"".join(word_row(w) for w in shown)}</ul>' if shown else ''}
{study_box(f'Learn <span lang="ja">{e(ch)}</span> with reviews, writing practice that checks each stroke, and lessons that use it. Free.', app_href("kanji", ch), f"Study {ch} in Kotozuki")}
{prev_next((kanji_href(order[i - 1]), ja(order[i - 1])) if i > 0 else None,
           (kanji_href(order[i + 1]), ja(order[i + 1])) if i + 1 < len(order) else None)}
</article>"""
    readings = "、".join(k["on"][:2] + k["kun"][:2])
    crumbs = [(SITE_NAME, "/"), ("Kanji", "/kanji")]
    if group in LEVELS:
        crumbs.append((group, f"/kanji/{group.lower()}"))
    return page(request, title=f"{ch} kanji: {', '.join(k['meanings'][:3])} – readings and stroke order · Kotozuki",
                description=f"The kanji {ch} means {meanings}. Readings: {readings or '—'}. {k['strokes']} strokes, "
                            f"{level_label(group)}. Stroke order and example words.",
                path=kanji_href(ch), body=body, crumbs=crumbs + [(ch, kanji_href(ch))])


# --- Words -------------------------------------------------------------------------------------

@router.get("/words")
def words_index(request: Request):
    cards = []
    for level in LEVELS:
        items = words.by_level(level)
        sample = "、".join(w["word"] for w in items[:6])
        cards.append(f"""<a class="level-card" href="/words/{level.lower()}"><h2>{level} words</h2>
<p class="count">{len(items)} words</p><p class="sample" lang="ja">{e(sample)}</p></a>""")
    body = f"""<h1>JLPT vocabulary, N5 to N1</h1>
<p class="lead">The words each level of the Japanese-Language Proficiency Test expects, with readings, meanings and
example sentences.</p>
<div class="levels">{"".join(cards)}</div>
<p class="note">{NOT_OFFICIAL}</p>
{study_box("Add words to spaced-repetition reviews a few at a time, hear them, and meet them again in lessons and stories. Free.", "/#words", "Study words in Kotozuki")}"""
    return page(request, title="JLPT vocabulary lists N5–N1 with readings and meanings · Kotozuki",
                description="JLPT word lists from N5 to N1: every word with its reading, meaning and example sentences.",
                path="/words", body=body, crumbs=[(SITE_NAME, "/"), ("Words", "/words")])


def words_level(request: Request, level: str, page_no: int):
    items = words.by_level(level)
    pages = max(1, -(-len(items) // WORDS_PER_PAGE))
    base = f"/words/{level.lower()}"
    crumbs = [(SITE_NAME, "/"), ("Words", "/words"), (level, base)]
    if not 1 <= page_no <= pages:
        return not_found(request, f"The {level} list has {pages} pages.", base, f"{level} words")
    here = f"{base}?page={page_no}" if page_no > 1 else base
    chunk = items[(page_no - 1) * WORDS_PER_PAGE: page_no * WORDS_PER_PAGE]
    pager = ""
    if pages > 1:
        links = " ".join(f'<span aria-current="page">{n}</span>' if n == page_no else
                         f'<a href="{base}{f"?page={n}" if n > 1 else ""}">{n}</a>' for n in range(1, pages + 1))
        pager = f'<nav class="pager" aria-label="Pages">Page {links}</nav>'
    others = " · ".join(f'<a href="/words/{lv.lower()}">{lv}</a>' for lv in LEVELS if lv != level)
    start = (page_no - 1) * WORDS_PER_PAGE
    of = f", page {page_no} of {pages}" if pages > 1 else ""
    body = f"""<h1>JLPT {level} words{e(of)}</h1>
<p class="lead">The {len(items)} words closest to the JLPT {level} list, in a good order to learn them{f" (words {start + 1}–{start + len(chunk)} here)" if pages > 1 else ""}.</p>
{pager}<ul class="words">{"".join(word_row(w) for w in chunk)}</ul>{pager}
<p class="note">Other levels: {others}. {NOT_OFFICIAL}</p>
{study_box(f"Study the {level} words ten at a time, with reviews that come back just before you'd forget. Free.", "/#words", "Study them in Kotozuki")}"""
    return page(request, title=f"JLPT {level} vocabulary list: {len(items)} words{of} · Kotozuki",
                description=f"The {len(items)} JLPT {level} words with readings and meanings"
                            f"{f', page {page_no} of {pages}' if pages > 1 else ''}.",
                path=here, body=body, crumbs=crumbs)


def word_entry(w: dict, single: bool) -> str:
    """One list entry of a written form: the heading is the page's h1 when it is the only one."""
    heading = "h1" if single else "h2"
    lesson = lessons.get(w["lesson"]) if w["lesson"] else None
    facts = [("Reading", ja(w["reading"]))] if w["reading"] != w["word"] else []  # not for words in kana
    facts += [("Meaning", e(w["meaning"])), ("JLPT", f'<a href="/words/{w["level"].lower()}">{w["level"]}</a>')]
    if w["note"]:
        facts.append(("Note", e(w["note"])))
    if lesson:
        facts.append(("In the lessons", f'<a href="{grammar_href(lesson)}">{e(lessons.label(lesson))}: '
                                        f'{e(lesson["title"])}</a>'))
    rows = "".join(f"<tr><th scope=\"row\">{label}</th><td>{value}</td></tr>" for label, value in facts)
    shown = words.examples(w)
    examples = "".join(f'<li><p class="jp" lang="ja">{sentence(x["jp"])}</p>'
                       f'{f"<p>{e(x["en"])}</p>" if x["en"] else ""}'
                       f'<p class="source">{source(x)}</p></li>' for x in shown)
    tiles = kanji_links(w["word"])
    return f"""<section class="entry">
<div class="hero"><p class="big word" lang="ja">{ruby(_ruby_parts(w["word"], w["reading"]), w["word"])}</p>
<div><{heading}><span lang="ja">{e(w["word"])}</span>: {e(w["meaning"])}</{heading}><p class="tag">JLPT {w["level"]} word</p></div></div>
<table class="facts">{rows}</table>
{f'<h3>Example sentences</h3><ul class="sentences">{examples}</ul>' if examples else ''}
{f'<h3>Kanji in this word</h3><div class="tiles">{tiles}</div>' if tiles else ''}
</section>"""


@router.get("/words/{name}")
def word_page(name: str, request: Request, page_no: str = Query("1", alias="page")):
    level = level_from(name)
    if level:
        return words_level(request, level, int(page_no) if page_no.isdigit() else 0)
    entries = _word_forms().get(name)
    if not entries:
        return not_found(request, f"{name} isn't on the JLPT word lists here.", "/words", "All words")
    first = entries[0]
    order = [w["word"] for w in words.by_level(first["level"])]
    order = list(dict.fromkeys(order))  # a form listed twice in one level is one page
    i = order.index(name)
    single = len(entries) == 1
    readings = "、".join(w["reading"] for w in entries if w["reading"] != name)
    meanings = "; ".join(w["meaning"] for w in entries)
    intro = "" if single else (f'<h1><span lang="ja">{e(name)}</span>: {len(entries)} words written this way</h1>'
                               f'<p class="lead">On the JLPT lists, <span lang="ja">{e(name)}</span> is read '
                               f'{" or ".join(ja(w["reading"]) for w in entries)}, with different meanings.</p>')
    body = f"""<article>
{intro}{"".join(word_entry(w, single) for w in entries)}
{study_box(f'Add <span lang="ja">{e(name)}</span> to your reviews, hear it spoken, and meet it in lessons and stories. Free.', app_href("words", first["id"]), "Study it in Kotozuki")}
{prev_next((word_href(order[i - 1]), ja(order[i - 1])) if i > 0 else None,
           (word_href(order[i + 1]), ja(order[i + 1])) if i + 1 < len(order) else None)}
</article>"""
    levels = ", ".join(dict.fromkeys(w["level"] for w in entries))
    said = f"{name} ({readings})" if readings else name
    return page(request, title=f"{said} meaning: {meanings} – JLPT {levels} · Kotozuki",
                description=f"{said} means {meanings}. JLPT {levels} vocabulary with example sentences.",
                path=word_href(name), body=body,
                crumbs=[(SITE_NAME, "/"), ("Words", "/words"), (first["level"], f"/words/{first['level'].lower()}"),
                        (name, word_href(name))])


# --- Grammar (the lessons) ---------------------------------------------------------------------

LEVEL_INTROS = {  # as on the app's lesson list (static/js/practice.js, renderLessons)
    "N5": "The basics: polite sentences, particles, verbs, adjectives and counting.",
    "N4": "Builds on N5: plain forms, experience, ability, plans, obligations and conditions.",
    "N3": "Everyday intermediate grammar: timing, cause and effect, viewpoints, rules and decisions.",
    "N2": "Upper-intermediate grammar for news, notices and essays: formal contrasts, reasons, trends and certainty.",
    "N1": "Advanced, mostly written grammar for speeches, editorials and literature: emphasis, formal purpose, "
          "strong feeling.",
}


def rich(text: str) -> str:
    """A lesson point: furigana over its kanji, **bold** and *italic* as in the app (static/js/sensei.js, markdown)."""
    html = sentence(text)
    html = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", html)
    return re.sub(r"(^|[^*])\*([^*\n]+)\*", r"\1<em>\2</em>", html)


def plain(text: str) -> str:
    return text.replace("**", "").replace("*", "")


def lessons_of(level: str) -> list[dict]:
    return [les for les in lessons.LESSONS if lessons.level(les) == level]


def lesson_row(les: dict) -> str:
    return (f'<li><a href="{grammar_href(les)}"><span class="n">{lessons.number(les)}</span>'
            f'<span class="t"><strong lang="ja">{e(les["jp_title"])}</strong> {e(les["title"])}</span>'
            f'<span class="g">{e(les["goal"])}</span></a></li>')


@router.get("/grammar")
def grammar_index(request: Request):
    cards = []
    for level in LEVELS:
        items = lessons_of(level)
        sample = "、".join(les["jp_title"] for les in items[1:5])
        cards.append(f"""<a class="level-card" href="/grammar/{level.lower()}"><h2>{level} grammar</h2>
<p class="count">{len(items)} lessons</p><p class="sample" lang="ja">{e(sample)}</p></a>""")
    body = f"""<h1>JLPT grammar, N5 to N1</h1>
<p class="lead">{len(lessons.LESSONS)} short lessons, each on one grammar point: what it means, how it is built,
checked example sentences with readings and English, and the words it uses.</p>
<div class="levels">{"".join(cards)}</div>
{study_box("Practise each lesson with Sensei, who gives you one exercise at a time and explains your mistakes. Start free.", "/#lessons", "Study grammar in Kotozuki")}"""
    return page(request, title="JLPT grammar lessons N5–N1 with examples · Kotozuki",
                description=f"{len(lessons.LESSONS)} JLPT grammar lessons from N5 to N1: each point explained simply, "
                            "with example sentences, readings and English translations.",
                path="/grammar", body=body, crumbs=[(SITE_NAME, "/"), ("Grammar", "/grammar")])


def grammar_level(request: Request, level: str):
    items = lessons_of(level)
    others = " · ".join(f'<a href="/grammar/{lv.lower()}">{lv}</a>' for lv in LEVELS if lv != level)
    body = f"""<h1>JLPT {level} grammar</h1>
<p class="lead">{e(LEVEL_INTROS[level])} {len(items)} lessons, in the order to learn them.</p>
<ol class="lessons">{"".join(lesson_row(les) for les in items)}</ol>
<p class="note">Other levels: {others}.</p>
{study_box(f"Work through the {level} lessons and practise each one with Sensei. Start free.", "/#lessons", "Study them in Kotozuki")}"""
    points = "、".join(les["jp_title"] for les in items[:6])
    return page(request, title=f"JLPT {level} grammar list: {len(items)} lessons with examples · Kotozuki",
                description=f"The JLPT {level} grammar points ({points}…), each explained with example sentences.",
                path=f"/grammar/{level.lower()}", body=body,
                crumbs=[(SITE_NAME, "/"), ("Grammar", "/grammar"), (level, f"/grammar/{level.lower()}")])


@router.get("/grammar/{name}")
def grammar_page(name: str, request: Request):
    level = level_from(name)
    if level:
        return grammar_level(request, level)
    les = lessons.get(name)
    if les is None:
        return not_found(request, f"{name} isn't one of the lessons.", "/grammar", "All grammar")
    level = lessons.level(les)
    i = lessons.LESSONS.index(les)
    before = lessons.LESSONS[i - 1] if i > 0 else None
    after = lessons.LESSONS[i + 1] if i + 1 < len(lessons.LESSONS) else None
    points = "".join(f"<li>{rich(p)}</li>" for p in les["points"])
    examples = "".join(f'<li><p class="jp" lang="ja">{sentence(x["jp"])}</p><p>{e(x["en"])}</p>'
                       f'<p class="source">{e(x["romaji"])}</p></li>' for x in les["examples"])
    vocab = []
    for v in les["vocab"]:
        listed = words.match(v["word"], v["reading"])
        word = e(v["word"])
        if listed:
            word = f'<a href="{word_href(listed["word"])}">{word}</a>'
        reading = e(v["reading"]) if v["reading"] != v["word"] else ""
        vocab.append(f'<li><span class="w" lang="ja">{word}</span><span class="r" lang="ja">{reading}</span>'
                     f'<span class="m">{e(v["meaning"])}</span></li>')
    body = f"""<article class="entry">
<p class="tag">JLPT {level} · {e(lessons.label(les))}</p>
<h1><span lang="ja">{e(les["jp_title"])}</span>: {e(les["title"])}</h1>
<p class="lead">{e(les["goal"])}</p>
<h2>Key points</h2>
<ul class="points">{points}</ul>
<h2>Examples</h2>
<ul class="sentences">{examples}</ul>
{f'<h2>Words in this lesson</h2><ul class="words">{"".join(vocab)}</ul>' if vocab else ''}
{study_box("Practise this lesson with Sensei: one exercise at a time, with your mistakes explained. Then save its words to your reviews. Start free.", app_href("lessons", les["id"]), "Practise it in Kotozuki")}
{prev_next((grammar_href(before), e(before["title"])) if before else None,
           (grammar_href(after), e(after["title"])) if after else None)}
</article>"""
    summary = f"{plain(les['goal'])} {plain(les['points'][0])}"
    return page(request, title=f"{les['jp_title']}: {les['title']} – JLPT {level} grammar · Kotozuki",
                description=summary if len(summary) <= 160 else summary[:157].rsplit(" ", 1)[0] + "…",
                path=grammar_href(les), body=body,
                crumbs=[(SITE_NAME, "/"), ("Grammar", "/grammar"), (level, f"/grammar/{level.lower()}"),
                        (les["title"], grammar_href(les))])


# --- For search engines ------------------------------------------------------------------------

def all_paths() -> list[str]:
    """Every public page, for the sitemap: the landing page, then grammar, words and kanji."""
    paths = ["/", "/grammar", *(f"/grammar/{lv.lower()}" for lv in LEVELS),
             *(grammar_href(les) for les in lessons.LESSONS), "/words"]
    for level in LEVELS:
        count = -(-len(words.by_level(level)) // WORDS_PER_PAGE)
        paths += [f"/words/{level.lower()}"] + [f"/words/{level.lower()}?page={n}" for n in range(2, count + 1)]
    paths += [word_href(form) for form in _word_forms()]
    if kanji.available():
        paths += ["/kanji", *(f"/kanji/{lv.lower()}" for lv in LEVELS)]
        paths += [kanji_href(k["kanji"]) for group in kanji.GROUPS for k in kanji_in_order(group)]
    return paths


@router.get("/sitemap.xml")
def sitemap(request: Request):
    site = public_url(request)
    urls = "".join(f"<url><loc>{e(site + path)}</loc></url>\n" for path in all_paths())
    xml = (f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
           f"{urls}</urlset>\n")
    return Response(xml, media_type="application/xml", headers={"Cache-Control": CACHE})


# The app's own data stays out of search results, except what the landing page and the legal
# pages read to draw themselves (search engines run the page's script too).
ROBOTS = """User-agent: *
Disallow: /api/
Allow: /api/app
Allow: /api/welcome
Allow: /api/credits
Allow: /api/legal/
"""


@router.get("/robots.txt")
def robots(request: Request):
    return PlainTextResponse(f"{ROBOTS}\nSitemap: {public_url(request)}/sitemap.xml\n", headers={"Cache-Control": CACHE})
