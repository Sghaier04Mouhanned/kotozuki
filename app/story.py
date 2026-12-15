"""Daily stories: Sensei writes a short story from the words the learner has studied,
plus a few new ones, and the app checks every word before showing it.

The AI writes; the app verifies. Each word of the story is looked up with the same
analyzer as the furigana: particles, endings, numbers and names are free, and every
other word must be one the learner has saved (or one of the chosen new words).
Stories that use other words go back to the AI with the list to replace, and the
page shows how much of the story the learner knows. The comprehension questions are
answered a second time by the AI from the story alone; only questions where both
answers agree are kept.
"""

from __future__ import annotations

import dataclasses
import json
import random
import re
import time
from dataclasses import dataclass, field

from . import checks, furigana, lessons, llm, words

MIN_KNOWN = 25        # saved words needed before a story makes sense
NEW_WORDS = 3         # new words worked into each story
MAX_REWRITES = 2      # times the AI is asked to replace words the learner doesn't know
MAX_LISTED = 900      # known words put in the prompt (verification still uses all of them)
MAX_OTHER = 0.05      # share of words outside known + new that's good enough to stop rewriting

TOPICS = [
    "a morning before school or work", "shopping at a supermarket", "a weekend at the park",
    "cooking dinner with a friend", "a rainy day at home", "a trip to the station",
    "a birthday", "a visit to a café", "a new friend at school", "a walk with a dog",
    "a day at the library", "a phone call with family", "a lost umbrella", "a summer festival",
    "studying for a test", "a picnic", "a busy day at a shop", "meeting a friend at a restaurant",
    "a trip to the sea", "buying a present", "a cold winter morning", "a train journey",
]

# Particles, endings, symbols, prefixes and suffixes (お, さん, 時...) never count as words to know.
_FREE_POS = {"助詞", "助動詞", "補助記号", "記号", "空白", "接頭辞", "接尾辞", "感動詞"}
# Grammar words every sentence leans on (kana of the dictionary form).
_FREE_KANA = {"する", "いる", "ある", "なる", "こと", "もの", "の", "ん"}
_JAPANESE = re.compile(r"[぀-ヿ㐀-䶿一-鿿々]")


@dataclass
class Known:
    keys: set[tuple[str, str]] = field(default_factory=set)   # (word, reading) forms
    ids: set[str] = field(default_factory=set)                # JLPT list word ids
    listed: list[str] = field(default_factory=list)           # "word (reading)" for the prompt

    @property
    def count(self) -> int:
        return len(self.listed)


def known(conn) -> Known:
    """Every word the learner has saved (lessons, word lists, passages, chats)."""
    k = Known()
    for r in conn.execute("SELECT word, reading, entry_id FROM vocab ORDER BY created_at"):
        k.keys.update(words._keys(r["word"], r["reading"]))
        w = words.match(r["word"], r["reading"], r["entry_id"])
        if w:
            k.ids.add(w["id"])
            k.keys.update(words._keys(w["word"], w["reading"]))
            shown = f"{w['word'].strip('～')} ({w['reading'].strip('～')})"
        else:
            shown = r["word"] if r["word"] == r["reading"] else f"{r['word']} ({r['reading']})"
        if shown not in k.listed:
            k.listed.append(shown)
    return k


def _is_known(base: str, kana: str | None, k: Known) -> bool:
    keys = {(base, kana or base)}
    if kana:
        keys.add((kana, kana))  # 分かる when the learner saved わかる
    if keys & k.keys:
        return True
    # A word written in kana is read by its sound: なか is the 中 the learner knows, even
    # though the dictionary's first なか is 仲.
    if not furigana._KANJI.search(base) and (kana or base) in {r for _, r in k.keys}:
        return True
    w = words.match(base, kana or base)
    return bool(w and w["id"] in k.ids)


def check_text(lines: list[str], k: Known, allowed: Known) -> dict:
    """Which words of the story the learner knows. allowed = the new words of the story."""
    total = known_count = other = 0
    unknown: dict[tuple[str, str], str] = {}
    new_used: set[tuple[str, str]] = set()
    known_words = {w for w, _ in k.keys}
    new_words = {w for w, _ in allowed.keys}
    for line in lines:
        # Copy the tokens out first: the word lookups below run the analyzer again, which
        # reuses the nodes of the previous call.
        tokens = [(t.surface, t.feature.pos1, t.feature.pos2, *furigana._base(t)) for t in furigana._tagger()(line)]
        i = 0
        while i < len(tokens):
            # The analyzer splits some saved words (土曜日 -> 土曜 + 日, お茶 -> お + 茶).
            joined = next((n for n in (3, 2) if i + n <= len(tokens)
                           and "".join(t[0] for t in tokens[i:i + n]) in known_words | new_words), 0)
            if joined:
                word = "".join(t[0] for t in tokens[i:i + joined])
                total += 1
                if word in known_words:
                    known_count += 1
                else:
                    new_used.add(next(key for key in allowed.keys if key[0] == word))
                i += joined
                continue
            surface, pos1, pos2, base, kana = tokens[i]
            i += 1
            if not _JAPANESE.search(surface) or pos1 in _FREE_POS:
                continue
            if pos2 in ("固有名詞", "数詞"):  # names and numbers
                continue
            if kana in _FREE_KANA or (pos2 == "非自立可能" and pos1 in ("動詞", "形容詞")):
                continue  # ている, てみる, ない...
            total += 1
            if _is_known(base, kana, k):
                known_count += 1
            elif _is_known(base, kana, allowed):
                new_used.add((base, kana or base))
            else:
                other += 1
                unknown.setdefault((base, kana or base), surface)
    return {"total": total, "known": known_count, "unknown": unknown, "new_used": new_used,
            "coverage": round(known_count / total, 3) if total else 1.0,
            "other": round(other / total, 3) if total else 0.0}


def pick_new_words(level: str, statuses: dict[str, str], count: int = NEW_WORDS) -> list[dict]:
    """The next words of the learner's level they haven't studied, in study order."""
    todo = [w for w in words.by_level(level) if w["id"] not in statuses and "～" not in w["word"]]
    return todo[:count]


def _grammar(done_ids: set[str]) -> list[str]:
    done = [les for les in lessons.LESSONS if les["id"] in done_ids]
    return [f"{les['title']} ({les['jp_title']})" for les in done]


def _sentences(level: str, known_count: int) -> str:
    if known_count < 60:
        return "5 to 7 short sentences"
    return {"N5": "7 to 9 short sentences", "N4": "8 to 11 sentences", "N3": "10 to 13 sentences"}.get(
        level, "12 to 15 sentences")


_SCHEMA = """{
  "title": "English title",
  "title_jp": "Japanese title",
  "lines": [
    {"who": "N", "name": "", "jp": "Japanese sentence", "en": "English translation"},
    {"who": "F", "name": "ゆき", "jp": "...", "en": "..."}
  ],
  "questions": [
    {"q": "Question in English", "choices": ["...", "...", "...", "..."], "answer": 0,
     "why": "Short English explanation quoting the Japanese line"}
  ]
}"""


def prompt(level: str, k: Known, new: list[dict], done_ids: set[str], topic: str) -> list[dict]:
    grammar = _grammar(done_ids)
    listed = k.listed[-MAX_LISTED:]
    new_list = ", ".join(f"{w['word']} ({w['reading']}, {w['meaning']})" for w in new) or "none"
    grammar_list = "; ".join(grammar) if grammar else (
        "only basics: XはYです, Xがあります/います, verbs in polite ます form, and the particles は が を に で へ と も の")
    system = f"""You write short graded stories for one learner of Japanese. The learner's app checks every word
you write against the words they have studied, so follow the word rules exactly.

Rules:
- Use ONLY these known words (any conjugation is fine), plus particles, numbers and people's names:
{", ".join(listed)}
- Also use each of these NEW words at least once, ideally twice: {new_list}
- Grammar the learner has studied: {grammar_list}. Stay at JLPT {level} level or easier.
- Narration in polite です/ます form. Dialogue may be casual between friends.
- {_sentences(level, k.count)}. One sentence per line. Simple and clear, but tell a real little story with an ending.
- Every sentence must be natural Japanese that a native speaker would really say. A short, natural, coherent story
  matters more than using many known words; never force words into sentences where they don't fit.
- Write in normal Japanese script, with kanji wherever the known-word list uses kanji (the app adds furigana for
  the learner). Never write the whole story in hiragana.
- "who" is N for narration, F for a woman or girl speaking, M for a man or boy speaking; "name" is the
  speaker's name in Japanese (empty for N).
- Then write 3 multiple-choice comprehension questions in English with 4 choices each; "answer" is the index
  of the right choice.

Return only JSON, no other text, in this shape:
{_SCHEMA}"""
    user = f"Write today's story. Topic: {topic}."
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def parse(text: str) -> dict:
    """The JSON object in a reply (models sometimes wrap it in ``` fences or add words)."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("no JSON object in the reply")
    data = json.loads(text[start:end + 1])
    lines = [ln for ln in data.get("lines", []) if isinstance(ln, dict) and str(ln.get("jp", "")).strip()]
    if not lines:
        raise ValueError("the story has no lines")
    for ln in lines:
        ln["who"] = ln.get("who") if ln.get("who") in ("N", "F", "M") else "N"
        ln["name"] = str(ln.get("name") or "").strip() if ln["who"] != "N" else ""
        ln["jp"] = str(ln["jp"]).strip()
        ln["en"] = str(ln.get("en") or "").strip()
    questions = []
    for q in data.get("questions", []):
        try:
            choices = [str(c).strip() for c in q["choices"]]
            answer = int(q["answer"])
        except (KeyError, TypeError, ValueError):
            continue
        if len(choices) == 4 and len(set(choices)) == 4 and 0 <= answer < 4 and str(q.get("q", "")).strip():
            questions.append({"q": str(q["q"]).strip(), "choices": choices, "answer": answer,
                              "why": str(q.get("why") or "").strip()})
    return {"title": str(data.get("title") or "Today's story").strip(),
            "title_jp": str(data.get("title_jp") or "").strip(), "lines": lines, "questions": questions}


async def writer() -> tuple[llm.Provider, str]:
    """The model that writes stories: Gemini when it's set up (small local models write
    stilted Japanese), unless the learner chose the chat's model in the story settings."""
    from .chat_api import _current_llm
    from .db import connect, get_setting
    with connect() as conn:
        choice = get_setting(conn, "story.writer", "gemini")
    gemini = llm.PROVIDERS["gemini"]
    if choice == "gemini" and llm.is_configured(gemini):
        model = await llm.default_model(gemini)
        if model:
            # A whole story takes longer to start than a chat reply.
            return dataclasses.replace(gemini, first_byte_timeout=60), model
    return await _current_llm()


_busy_until: dict[str, float] = {}  # model -> time until which it's skipped after being overloaded
BUSY_COOLDOWN = 300


async def complete(messages: list[dict]) -> tuple[str, str]:
    """The whole reply to a prompt (from the lighter fallback model when the writer is busy)."""
    provider, model = await writer()
    if provider.fallback and _busy_until.get(model, 0) > time.time():
        model = provider.fallback
    try:
        return "".join([p async for p in llm.stream_chat(provider, model, messages, "story")]), model
    except llm.LLMError as err:
        if not err.retryable or not provider.fallback or model == provider.fallback:
            raise
        _busy_until[model] = time.time() + BUSY_COOLDOWN
        model = provider.fallback
        return "".join([p async for p in llm.stream_chat(provider, model, messages, "story")]), model


async def _ask(messages: list[dict]) -> tuple[dict, str]:
    """A parsed story, asking once more when the reply isn't valid JSON."""
    reply, model = await complete(messages)
    try:
        return parse(reply), model
    except (ValueError, json.JSONDecodeError):
        retry = messages + [{"role": "assistant", "content": reply},
                            {"role": "user", "content": "That wasn't valid JSON in the requested shape. "
                                                        "Return only the JSON object."}]
        reply, model = await complete(retry)
        return parse(reply), model


async def verify_questions(story: dict) -> list[dict]:
    """Keep the questions the AI answers the same way again from the story alone."""
    if not story["questions"]:
        return []
    text = "\n".join(ln["jp"] for ln in story["lines"])
    qs = "\n".join(f"{i + 1}. {q['q']}\n" + "\n".join(f"   {j}) {c}" for j, c in enumerate(q["choices"]))
                   for i, q in enumerate(story["questions"]))
    messages = [{"role": "user", "content":
                 "Read this Japanese story and answer each question using only what the story says. If the story "
                 f"doesn't say, answer -1.\n\n{text}\n\n{qs}\n\n"
                 'Return only JSON: {"answers": [choice index or -1 for question 1, question 2, ...]}'}]
    try:
        reply, _ = await complete(messages)
        answers = json.loads(reply[reply.find("{"):reply.rfind("}") + 1])["answers"]
    except (llm.LLMError, ValueError, KeyError, TypeError, json.JSONDecodeError):
        return []  # unverified questions aren't shown
    kept = []
    for q, a in zip(story["questions"], answers):
        try:
            if int(a) == q["answer"]:
                kept.append(q)
        except (TypeError, ValueError):
            continue
    return kept


async def write(k: Known, new: list[dict], level: str, done_ids: set[str], topic: str | None) -> dict:
    """A checked story, ready to save. k = known(conn), new = pick_new_words(...)."""
    allowed = Known(keys={key for w in new for key in words._keys(w["word"], w["reading"])},
                    ids={w["id"] for w in new})
    topic = topic or random.choice(TOPICS)
    messages = prompt(level, k, new, done_ids, topic)
    best = None
    for attempt in range(MAX_REWRITES + 1):
        story, model = await _ask(messages)
        result = check_text([ln["jp"] for ln in story["lines"]], k, allowed)
        if best is None or result["other"] < best[1]["other"]:
            best = (story, result, model)
        unknown = result["unknown"]
        if not unknown or result["other"] <= MAX_OTHER or attempt == MAX_REWRITES:
            break
        listed = ", ".join(f"{s} ({kana})" for (_b, kana), s in unknown.items())
        messages = messages + [
            {"role": "assistant", "content": json.dumps(story, ensure_ascii=False)},
            {"role": "user", "content": f"These words are not in the learner's known-word list: {listed}. Rewrite the "
                                        "story without them: use known words or simpler phrasing instead. Keep the "
                                        "new words. Return the whole JSON again."}]
    story, result, model = best
    story["questions"] = await verify_questions(story)

    used = {words.match(b, kana)["id"] for b, kana in result["new_used"] if words.match(b, kana)}
    new_words = [{"word": w["word"], "reading": w["reading"], "meaning": w["meaning"], "id": w["id"]}
                 for w in new if w["id"] in used or w["word"] in "".join(ln["jp"] for ln in story["lines"])]
    # Other unknown words are listed when they're on the JLPT lists (reliable meanings); the
    # rest are still highlighted in the story, and a tap looks them up.
    extra, listed = [], {w["id"] for w in new_words}
    for b, kana in result["unknown"]:
        w = words.match(b, kana)
        if w and w["id"] not in listed:
            listed.add(w["id"])
            extra.append({"word": w["word"], "reading": w["reading"], "meaning": w["meaning"], "id": w["id"]})
    return {**story, "topic": topic, "level": level, "model": model,
            "coverage": result["coverage"], "total": result["total"], "known": result["known"],
            "new_words": new_words, "extra_words": extra}


# ---------- display helpers ----------

_PARTICLE_ROMAJI = {"は": "wa", "へ": "e", "を": "o"}


_NUMERALS = set("一二三四五六七八九十百千万何0123456789０１２３４５６７８９")


def romaji(segments: list[dict]) -> str:
    """Romaji for a line, word by word, for learners still learning kana: endings and polite
    prefixes join their word (tabemasu, hanashite, ichido, onegai), particles stand alone (wa, o, ni)."""
    out: list[str] = []
    prev = prev_t = None          # part of speech and text of the previous word (None after punctuation)
    clause_start = True           # でも at the start of a clause is "demo", not で + も
    quote = ""
    held = ""                     # a っ ending the word before (行っ + た): it doubles this word's consonant
    for seg in segments:
        if not seg.get("b"):
            for ch in seg["t"]:
                mark = {"。": ".", "、": ",", "！": "!", "？": "?", "」": "\"", "』": "\""}.get(ch, ch)
                if ch in "「『":
                    quote = "\""
                elif mark in ".,!?\"" and out:
                    out[-1] += mark
                elif not mark.isspace():
                    out.append(quote + mark)
                    quote = ""
            prev = prev_t = None
            clause_start = True
            held = ""
            continue
        kana = held + ("".join(p.get("r") or p["t"] for p in seg["parts"]) if seg.get("parts") else seg["t"])
        held = kana[-1] if len(kana) > 1 and kana[-1] in "っッ" else ""
        kana = kana[:-1] if held else kana
        r = _PARTICLE_ROMAJI.get(seg["t"]) if seg["p"] == "particle" and not kana.startswith(("っ", "ッ")) else None
        r = r or checks.kana_to_romaji(kana) or seg["t"]
        if seg["t"] in ("こんにちは", "こんばんは"):
            r = r[:-2] + "wa"
        attach = bool(out) and prev is not None and (
            (seg["p"] == "auxiliary" and seg["t"] not in ("です", "でした", "でしょう", "だ", "だった"))
            or seg["p"] == "suffix"
            or prev == "prefix"                                                              # お願い, ご注文
            or (prev_t and prev_t[-1] in _NUMERALS and seg["p"] in ("noun", "suffix"))   # 一度, 三人
            or (seg["p"] == "particle" and seg["t"] in ("て", "で") and prev in ("verb", "i-adjective", "auxiliary"))
            or (seg["t"] == "も" and prev_t == "で" and clause_start))
        if attach:
            out[-1] += r
        else:
            out.append(quote + r)
            quote = ""
        clause_start = clause_start and seg["t"] == "で"
        prev, prev_t = seg["p"], seg["t"]
    return " ".join(out)


def mark_new(segments: list[dict], keys: set[tuple[str, str]]) -> list[dict]:
    """Flag the story's new words so the page can highlight them."""
    bases = {b for b, _ in keys}
    for seg in segments:
        if seg.get("b") and ((seg["b"], seg.get("k")) in keys or seg["b"] in bases):
            seg["new"] = True
    return segments
