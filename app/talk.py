"""Talk mode: a spoken conversation with Sensei, free or in a role-play scene.

The learner speaks (local Whisper turns it into text), Sensei answers in short spoken Japanese
read aloud by VOICEVOX, and the page shows the reply with furigana, romaji, an English
translation, a suggested answer and a tip. Talk chats are ordinary chats with a scenario, so
they share the chat history, models and mistake log.

Sensei's reply comes in labelled lines the app splits apart:

    JA: what Sensei says (spoken aloud)
    EN: its English translation
    SAY: a short Japanese answer the learner could give next (the hint)
    TIP: an optional English note: a correction, or how to say what they tried to say
"""

from __future__ import annotations

import re

from . import profile, tutor

# id: (title, Japanese title, what the learner does, who Sensei plays and the scene)
SCENARIOS: dict[str, dict] = {
    "free": {"title": "Free talk", "jp": "フリートーク", "goal": "Chat about your day, your hobbies, anything.",
             "scene": "A relaxed chat between the learner and you, their teacher. Ask about their day, hobbies, "
                      "food, family or plans, one simple question at a time."},
    "intro": {"title": "Introduce yourself", "jp": "自己紹介", "goal": "Meet a new classmate: name, country, job, hobbies.",
              "scene": "You are さくら, a friendly new classmate meeting the learner on the first day of a Japanese class. "
                       "Introduce yourself and ask their name, where they are from, what they do and what they like."},
    "cafe": {"title": "Order at a café", "jp": "カフェで注文", "goal": "Order a drink and something to eat, then pay.",
             "scene": "You are a staff member at a café counter in Tokyo. Greet the customer (the learner), take their "
                      "order, ask about size, hot or iced, eat in or take out, and tell them the price."},
    "restaurant": {"title": "At a restaurant", "jp": "レストランで", "goal": "Get a table, order food, ask for the bill.",
                   "scene": "You are a waiter at a family restaurant. Ask how many people, show them to a table, "
                            "take their order, check if everything is fine and bring the bill."},
    "shop": {"title": "Shopping for clothes", "jp": "買い物", "goal": "Ask for a size and colour, the price, try it on.",
             "scene": "You are a shop assistant in a clothes shop. Help the customer (the learner) find a T-shirt or "
                      "jacket: colour, size, price, trying it on, paying by card or cash."},
    "directions": {"title": "Ask the way", "jp": "道を聞く", "goal": "Find the station, a bank or a convenience store.",
                   "scene": "You are a kind passer-by near a station. The learner is lost and asks you the way. Give "
                            "simple directions (まっすぐ, 右, 左, 信号, 〜分ぐらい) and check they understood."},
    "hotel": {"title": "Hotel check-in", "jp": "ホテルで", "goal": "Check in, ask about breakfast and Wi-Fi.",
              "scene": "You are the receptionist at a hotel. Check the guest (the learner) in: name, nights, passport, "
                       "room number, breakfast time and the Wi-Fi."},
    "plans": {"title": "Weekend plans", "jp": "週末の予定", "goal": "Invite a friend out and agree on a time and place.",
              "scene": "You are たけし, the learner's Japanese friend. Talk about what you each did last weekend, then make "
                       "plans together for this weekend: where to go, what time and where to meet. Stay polite (です/ます)."},
}
# Shown beside a conversation (js/sensei.js): who Sensei plays, the goal as steps (a step is ticked
# once the learner says one of its words: speech recognition writes kana or kanji, so both are
# listed), and a few phrases that help in the scene.
SCENE_GUIDES: dict[str, dict] = {
    "free": {"role": "Sensei is your teacher.",
             "steps": [{"label": "Say how you are", "words": ["げんき", "元気", "まあまあ", "つかれ", "疲れ"]},
                       {"label": "Talk about your day", "words": ["きょう", "今日", "ました"]},
                       {"label": "Ask Sensei a question", "words": ["ですか", "ますか", "?", "？"]}],
             "phrases": [["さいきん どうですか", "How have you been?"], ["しゅみは なんですか", "What are your hobbies?"],
                         ["もう いちど おねがいします", "Once more, please"]]},
    "intro": {"role": "Sensei is さくら, a new classmate.",
              "steps": [{"label": "Say your name", "words": ["わたしは", "私は", "ともうします", "と申します", "といいます", "と言います"]},
                        {"label": "Say where you're from", "words": ["から", "しゅっしん", "出身"]},
                        {"label": "Say what you like", "words": ["すき", "好き", "しゅみ", "趣味"]}],
              "phrases": [["はじめまして", "Nice to meet you"], ["〜から きました", "I'm from ~"],
                          ["よろしく おねがいします", "Glad to know you"]]},
    "cafe": {"role": "Sensei serves at the counter.",
             "steps": [{"label": "Order", "words": ["ください", "おねがい", "お願い", "ひとつ", "一つ"]},
                       {"label": "Hot or iced", "words": ["ホット", "アイス"]},
                       {"label": "Pay", "words": ["カード", "げんきん", "現金", "いくら", "おかいけい", "お会計"]}],
             "phrases": [["ホットで おねがいします", "Hot, please"], ["いくらですか", "How much is it?"],
                         ["カードで いいですか", "Is a card OK?"]]},
    "restaurant": {"role": "Sensei is the waiter.",
                   "steps": [{"label": "Say how many", "words": ["ひとり", "一人", "ふたり", "二人", "さんにん", "三人", "めい", "名"]},
                             {"label": "Order food", "words": ["ください", "おねがい", "お願い"]},
                             {"label": "Ask for the bill", "words": ["かいけい", "会計", "かんじょう", "勘定"]}],
                   "phrases": [["ふたりです", "Two people"], ["これを ください", "This one, please"],
                               ["おかいけい おねがいします", "The bill, please"]]},
    "shop": {"role": "Sensei is the shop assistant.",
             "steps": [{"label": "Ask for a size or colour", "words": ["サイズ", "いろ", "色", "おおきい", "大きい", "ちいさい", "小さい"]},
                       {"label": "Ask the price", "words": ["いくら"]},
                       {"label": "Try it on or pay", "words": ["しちゃく", "試着", "きても", "着ても", "カード", "げんきん", "現金", "これに します", "これにします"]}],
             "phrases": [["Mサイズは ありますか", "Do you have a medium?"], ["しちゃくしても いいですか", "May I try it on?"],
                         ["これに します", "I'll take this one"]]},
    "directions": {"role": "Sensei is a passer-by near the station.",
                   "steps": [{"label": "Ask the way", "words": ["どこ", "どうやって", "みち", "道"]},
                             {"label": "Check the way", "words": ["みぎ", "右", "ひだり", "左", "まっすぐ"]},
                             {"label": "Say thank you", "words": ["ありがとう"]}],
                   "phrases": [["えきは どこですか", "Where is the station?"], ["まっすぐですか", "Straight on?"],
                               ["ありがとうございました", "Thank you very much"]]},
    "hotel": {"role": "Sensei is the receptionist.",
              "steps": [{"label": "Give your name", "words": ["よやく", "予約", "なまえ", "名前", "ともうします", "と申します"]},
                        {"label": "Ask about breakfast", "words": ["ちょうしょく", "朝食", "あさごはん", "朝ごはん"]},
                        {"label": "Ask about the Wi-Fi", "words": ["wi-fi", "wifi", "ワイファイ", "インターネット", "パスワード"]}],
              "phrases": [["よやくした 〜です", "I have a booking; I'm ~"], ["ちょうしょくは なんじですか", "What time is breakfast?"],
                          ["Wi-Fiの パスワードは？", "The Wi-Fi password?"]]},
    "plans": {"role": "Sensei is your friend たけし.",
              "steps": [{"label": "Say what you did", "words": ["ました"]},
                        {"label": "Suggest a plan", "words": ["ませんか", "ましょう"]},
                        {"label": "Agree on a time and place", "words": ["じに", "時に", "まちあわせ", "待ち合わせ", "あいましょう", "会いましょう"]}],
              "phrases": [["いっしょに いきませんか", "Shall we go together?"], ["なんじに しますか", "What time shall we make it?"],
                          ["〜で あいましょう", "Let's meet at ~"]]},
}
for _id, _guide in SCENE_GUIDES.items():
    SCENARIOS[_id].update(_guide)

_PROMPT = """\
You are Sensei, a friendly Japanese conversation partner inside a study app. This is a spoken \
conversation: the learner talks to you through a microphone and hears your replies read aloud \
by a Japanese voice.

## The learner
{learner}
{progress}
{level_rule}

## The scene
{scene}

## How to talk
- Stay in the scene and keep the conversation going: react to what the learner said, then ask \
one simple question or give them something easy to answer.
- Talk like a real person: 1 or 2 short sentences, polite です/ます form, everyday words at \
their level. Never lists, grammar explanations or long speeches.
- If the learner makes a mistake, don't stop the conversation: answer naturally (you may echo \
the correct phrase) and put a short note in TIP.
- If the learner speaks English or seems stuck, keep your Japanese simple and say in TIP how to \
say what they wanted to say.
- The learner's words come from speech recognition and can contain recognition errors. If a \
sentence makes no sense, guess what they meant from the scene, or ask もう一度お願いします.

## Format (read by the app; follow it exactly, one label per line)
JA: what you say, in Japanese only: no romaji, no English, no brackets, no readings
EN: the English translation of your JA line
SAY: one short, natural Japanese sentence the learner could answer with next
TIP: only when useful, one short English note said to the learner as "you": a correction of their \
Japanese ("For 'I'm fine', say 元気です."), or a phrase for what they tried to say ("Did you mean 好きな食べ物, \
favourite food?"). Never a note about the learner or the conversation ("Learner said…", "New conversation"), \
never in brackets. Leave the line out otherwise.
{corrections}"""

_START = ("[Note from the app, not the learner: the learner has just opened this conversation. "
          "Start it now with your first line, in the JA/EN/SAY format.]")
_REMINDER = ("\n\n[Note from the app, not the learner: reply in the JA:/EN:/SAY:/TIP: format, "
             "and if you correct their Japanese, end with the <corrections>[...]</corrections> line.]")

# The mistake-log rules of the text chat, so talk mistakes reach the reviews the same way.
_CORRECTIONS = tutor._PERSONA[tutor._PERSONA.index("## Mistake log"):].replace("{{", "{").replace("}}", "}")


def system_prompt(conn, scenario: str) -> str:
    progress, _romaji_rule = tutor._progress(conn)  # the page adds romaji itself; the voice can't read it
    scene = SCENARIOS.get(scenario, SCENARIOS["free"])["scene"]
    learner = profile.learner_lines(conn, default="- An English speaker learning Japanese for the JLPT.")
    return _PROMPT.format(learner=learner, progress=progress, level_rule=tutor._level_rule(conn), scene=scene,
                          corrections="\n" + _CORRECTIONS)


def start_messages() -> list[dict]:
    return [{"role": "user", "content": _START}]


def with_reminder(history: list[dict]) -> list[dict]:
    if not history or history[-1]["role"] != "user":
        return history
    return [*history[:-1], {**history[-1], "content": history[-1]["content"] + _REMINDER}]


_LABEL = re.compile(r"^\s*[*_]*\s*(JA|EN|SAY|TIP)\s*[*_]*\s*[:：]\s*[*_]*", re.I | re.M)
_ROMAJI_IN_BRACKETS = re.compile(r"\s*[（(][\x00-\x7F]*[)）]")


def spoken(text: str) -> str:
    """Japanese fit for the voice: no romaji or English in brackets, no Markdown."""
    text = _ROMAJI_IN_BRACKETS.sub("", text)
    return re.sub(r"[*_`#>]", "", text).strip()


# Small models sometimes put a note to themselves in TIP instead of a tip for the learner:
# "(Learner said “…” - unclear. Likely intended to say “…”)", "(New conversation starting)".
_NOTE = re.compile(r"\blearner\b|\bthe (user|student)\b|\blikely (intended|meant)\b|\bconversation (start|begin)", re.I)


def _tip(text: str) -> str:
    """The TIP line when it speaks to the learner; a note about them, or one wholly in brackets, is left out."""
    if re.fullmatch(r"[(（\[].*[)）\]]", text, re.S) or _NOTE.search(text):
        return ""
    return text


def parse(text: str) -> dict:
    """Split a reply into its JA, EN, SAY and TIP parts. A reply without labels is taken as
    all Japanese (small models sometimes forget the format)."""
    parts = {"ja": "", "en": "", "say": "", "tip": ""}
    marks = list(_LABEL.finditer(text))
    if not marks:
        parts["ja"] = spoken(text)
        return parts
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        key = m.group(1).lower()
        value = text[m.end():end].strip().strip("*_ ").strip()
        if key in ("ja", "say"):
            value = spoken(value)
        elif key == "tip":
            value = _tip(value)
        if value and not parts[key]:
            parts[key] = value
    if not parts["ja"]:
        before = text[:marks[0].start()].strip()
        parts["ja"] = spoken(before)
    return parts
