"""What Sensei knows about the learner: their answers to a short questionnaire (name, starting
point, reasons, JLPT goal, interests), kept in their own database as the `learner_profile`
setting.

Without answers, the local app keeps the profile it was built with (one known learner) and the
website describes a learner who hasn't said anything yet; the website asks the questions the
first time someone opens Sensei.
"""

from __future__ import annotations

import json
import re

from . import config
from .db import get_setting, set_setting

SETTING = "learner_profile"

LEVELS = {
    "beginner": "a complete beginner",
    "some_kana": "knows some hiragana or katakana",
    "kana": "reads hiragana and katakana",
    "n5": "around JLPT N5 (has studied some basic grammar)",
    "n4": "around JLPT N4",
    "n3": "around JLPT N3",
    "n2": "around JLPT N2",
    "n1": "around JLPT N1",
}
REASONS = {
    "jlpt": "to pass the JLPT",
    "travel": "for travel",
    "media": "for anime, manga, games or music",
    "work": "for work or study in Japan",
    "people": "to talk with friends or family",
    "fun": "for fun",
}
GOALS = ("N5", "N4", "N3", "N2", "N1", "none")

# The local app's learner, as the app has always described them.
LOCAL_DEFAULT = ("- An English speaker who is close to a complete beginner: knows some hiragana and "
                 "roughly 30 words picked up from anime.\n"
                 "- Goal: pass the JLPT step by step: N5, then N4, N3, N2 and N1.")
WEBSITE_DEFAULT = ("- Uses the app in English and hasn't told you more about themselves yet.\n"
                   "- Goal: pass the JLPT step by step: N5, then N4, N3, N2 and N1.")

_UNSAFE = re.compile(r"[\x00-\x1f\x7f<>{}\[\]`\"]")


def clean_text(text: str, limit: int) -> str:
    """Free text from the learner, made safe to quote in Sensei's instructions: one line, no
    markup or brackets, limited length."""
    return re.sub(r"\s+", " ", _UNSAFE.sub(" ", text or "")).strip()[:limit]


def get(conn) -> dict | None:
    """The learner's answers, {} if they skipped the questions, None if never asked."""
    raw = get_setting(conn, SETTING)
    if raw is None:
        return None
    try:
        data = json.loads(raw)
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def save(conn, answers: dict) -> dict:
    profile = {
        "name": clean_text(answers.get("name", ""), 40),
        "level": answers.get("level") if answers.get("level") in LEVELS else None,
        "reasons": [r for r in REASONS if r in (answers.get("reasons") or [])],
        "jlpt_goal": answers.get("jlpt_goal") if answers.get("jlpt_goal") in GOALS else None,
        "interests": clean_text(answers.get("interests", ""), 200),
    }
    set_setting(conn, SETTING, json.dumps(profile, ensure_ascii=False))
    return profile


def learner_lines(conn, default: str | None = None) -> str:
    """The "## The learner" lines of Sensei's instructions."""
    profile = get(conn)
    if not profile or not any(profile.values()):
        if default is not None:
            return default
        return WEBSITE_DEFAULT if config.CLOUD else LOCAL_DEFAULT
    lines = ["- Uses the app in English."]
    if profile.get("name"):
        lines.append(f"- Their name is {profile['name']}. Use it now and then, naturally.")
    if profile.get("level"):
        lines.append(f"- Starting point, in their own answer: {LEVELS[profile['level']]}.")
    if profile.get("reasons"):
        lines.append(f"- Learning Japanese {_join([REASONS[r] for r in profile['reasons']])}.")
    goal = profile.get("jlpt_goal")
    if goal == "none":
        lines.append("- Not planning to take the JLPT: favour practical, everyday Japanese, still building up "
                     "in the usual order from N5 grammar and vocabulary.")
    elif goal:
        lines.append(f"- JLPT goal: {goal}, built up step by step from N5.")
    else:
        lines.append("- Goal: pass the JLPT step by step: N5, then N4, N3, N2 and N1.")
    if profile.get("interests"):
        lines.append(f"- Interests, in their own words (topics for example sentences when they fit, nothing more): "
                     f"\"{profile['interests']}\".")
    return "\n".join(lines)


def reads_kana(conn) -> bool:
    """The learner said they read both kana (or are past them), whatever the app has seen."""
    level = (get(conn) or {}).get("level")
    return level is not None and list(LEVELS).index(level) >= list(LEVELS).index("kana")


def jlpt_level(conn) -> str | None:
    """The JLPT level the learner said they are around (N5–N1), if any."""
    level = (get(conn) or {}).get("level") or ""
    return level.upper() if re.fullmatch(r"n[1-5]", level) else None


def _join(items: list[str]) -> str:
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} and {items[-1]}"
