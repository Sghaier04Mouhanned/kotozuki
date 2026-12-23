"""AI usage on the website: one record per AI call (who, what for, model, tokens, time), the
daily allowances each learner is checked against (set by their plan, app/membership.py), and a
cost report for you.

    python -m app.usage [--days 30]     the report; on the server:
                                        docker compose exec app python -m app.usage

Records live in data/accounts.db (`ai_usage`). Who made a call is stored as a keyed hash of
their normalised email address (accounts.usage_key), never the address itself, and only for
KEEP_WHO_DAYS days: long enough that deleting an account and signing up again with the same
address doesn't reset today's allowance; after that a record keeps only the numbers. The local
app records nothing and has no caps.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import time
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException

from . import accounts, config, edition, membership

log = logging.getLogger("kotozuki.usage")

# The ids of the records made for the job being watched (start_job), so that a job the learner
# stops can be taken off their allowance (stopped).
_job: ContextVar[list[int] | None] = ContextVar("usage_job", default=None)

KEEP_WHO_DAYS = 7

# What each daily allowance counts; the limits per plan are in app/membership.py. Replies count
# successful AI answers; tokens count every call. A whiteboard sent back to be fixed ("board-fix")
# counts only in tokens, so one board is one reply; so does asking again for the corrections a chat
# reply made but didn't log ("chat-log", app/tutor.py).
# "listen" is a reply read aloud by the bilingual voice (app/reply_voice.py): each new recording
# of a part of a reply; playing one again costs nothing and isn't counted.
FEATURES = {"sensei": ("chat", "talk", "lesson", "board"), "story": ("story",), "board": ("board",),
            "listen": ("listen",)}

# Set on a refusal that Plus would have allowed, so the page shows the upgrade card.
UPGRADE_HEADER = "X-Kotozuki-Upgrade"

# Why a learner was refused: (plan, what ran out) -> (message, when it comes back).
REFUSALS = {
    ("plus", "sensei"): ("You've reached today's fair-use limit for Sensei ({limit} replies).", "It starts again"),
    ("plus", "story"): ("You've reached today's limit for new stories.", "It starts again"),
    ("plus", "tokens"): ("You've reached today's fair-use limit for Sensei.", "It starts again"),
    ("plus", "board"): ("You've reached today's limit of {limit} whiteboards.", "It starts again"),
    ("free", "sensei"): ("You've used today's {limit} free Sensei replies. Plus gives you up to {plus} a day.",
                         "Your free replies come back"),
    ("free", "story"): ("You've had today's free story. With Plus, Sensei can write more each day.",
                        "Your next free story comes"),
    ("free", "tokens"): ("You've used today's free time with Sensei. Plus gives you much more.",
                         "It comes back"),
    ("free", "board"): ("You've used today's {limit} free whiteboards. Plus gives you up to {plus} a day.",
                        "Your free boards come back"),
    ("plus", "listen"): ("You've reached today's limit for Sensei's voice.", "It starts again"),
    ("free", "listen"): ("Sensei's own voice is part of Plus.", "It comes back"),
}
# A cap whose limit is 0 on the learner's plan: not in that plan at all (403, nothing comes back).
NOT_IN_PLAN = {"board": "Sensei's whiteboard is part of Plus: up to {plus} boards a day. Until then, play the "
                        "sample boards.",
               "listen": "Sensei's own voice, English and Japanese in one voice, is part of Plus. Until then, "
                         "Listen uses the app's voices."}

# US dollars per million tokens (input, output), matched by substring, first match wins. These
# are estimates: Google's prices change (Flash's introductory price ends on 1 January 2027, and
# these are the standard prices after it). Override with TUTOR_AI_PRICES, e.g.
# {"flash-lite": [0.3, 2.5], "flash": [1.5, 7.5]}, and compare with your Google bill.
# The speech models (…-tts) are priced apart: audio out costs more (25 tokens a second of speech).
DEFAULT_PRICES = {"tts": (0.50, 10.00), "flash-lite": (0.30, 2.50), "flash": (1.50, 7.50), "": (1.50, 7.50)}


def prices() -> dict[str, tuple[float, float]]:
    raw = os.getenv("TUTOR_AI_PRICES")
    if raw:
        try:
            return {k: (float(v[0]), float(v[1])) for k, v in json.loads(raw).items()} | {"": DEFAULT_PRICES[""]}
        except (ValueError, TypeError, IndexError, AttributeError):
            log.warning("TUTOR_AI_PRICES isn't valid JSON of {model: [input, output]}; using the defaults")
    return dict(DEFAULT_PRICES)


def cost(model: str, prompt_tokens: int, completion_tokens: int, table: dict | None = None) -> float:
    for key, (inp, out) in (table or prices()).items():
        if key in model:
            return (prompt_tokens * inp + completion_tokens * out) / 1_000_000
    return 0.0


def _day(at: float) -> str:
    return datetime.fromtimestamp(at, timezone.utc).strftime("%Y-%m-%d")


def _who() -> str | None:
    """The signed-in learner's usage key, or None outside a website request."""
    user = edition.current_user()
    email = accounts.email_of(user) if user is not None else None
    return accounts.usage_key(email) if email else None


def estimate_tokens(text: str) -> int:
    """A rough count for replies without usage figures: about 3 characters a token for this
    mix of English and Japanese."""
    return max(1, len(text) // 3) if text else 0


def record(feature: str, provider: str, model: str, prompt_tokens: int, completion_tokens: int, *,
           estimated: bool, ms: int, ok: bool, who: str | None = None, at: float | None = None) -> None:
    """Store one AI call (website only)."""
    if not config.CLOUD:
        return
    at = time.time() if at is None else at
    who = who if who is not None else _who()
    with accounts.connect() as conn:
        cur = conn.execute("""INSERT INTO ai_usage (at, day, who, feature, provider, model, prompt_tokens,
                              completion_tokens, estimated, ms, ok) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                           (at, _day(at), who, feature, provider, model, int(prompt_tokens), int(completion_tokens),
                            int(estimated), int(ms), int(ok)))
        job = _job.get()
        if job is not None:
            job.append(cur.lastrowid)
        # After a week a record keeps only the numbers, not whose they were.
        conn.execute("UPDATE ai_usage SET who = NULL WHERE who IS NOT NULL AND at < ?",
                     (time.time() - KEEP_WHO_DAYS * 86400,))


def start_job() -> list[int]:
    """Watch the AI calls of one job (a board, a story) made from here on, in this request and the
    tasks it starts: their records' ids are added to the list returned."""
    ids: list[int] = []
    _job.set(ids)
    return ids


def stopped(ids: list[int]) -> None:
    """A job the learner stopped (its Stop button): its calls no longer count toward the daily
    allowances (replies, stories, boards), as the learner got nothing from them. Their tokens still
    count toward the token allowance: they were spent, and starting and stopping can't get round it."""
    if not ids or not config.CLOUD:
        return
    with accounts.connect() as conn:
        conn.executemany("UPDATE ai_usage SET ok = 0 WHERE id = ?", [(i,) for i in ids])


def today(who: str, now: float | None = None) -> dict:
    """{"calls": {feature: successful calls}, "tokens": all tokens} for one learner today (UTC)."""
    day = _day(time.time() if now is None else now)
    with accounts.connect() as conn:
        rows = conn.execute("""SELECT feature, SUM(ok) AS calls, SUM(prompt_tokens + completion_tokens) AS tokens
                               FROM ai_usage WHERE who = ? AND day = ? GROUP BY feature""", (who, day)).fetchall()
    return {"calls": {r["feature"]: r["calls"] or 0 for r in rows}, "tokens": sum(r["tokens"] or 0 for r in rows)}


def _until_midnight(now: float) -> int:
    t = datetime.fromtimestamp(now, timezone.utc)
    midnight = (t + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(1, int((midnight - t).total_seconds()))


def _resets(seconds: int, what: str = "It starts again") -> str:
    hours, minutes = seconds // 3600, (seconds % 3600) // 60
    left = f"{hours} h {minutes} min" if hours else f"{max(1, minutes)} min"
    return f"{what} at midnight UTC, in {left}."


def allowance(user_id: int, now: float | None = None) -> dict:
    """The learner's plan and what is used and left of today's allowance."""
    now = time.time() if now is None else now
    plan = membership.plan_of(user_id)
    rule = membership.limits(plan)
    email = accounts.email_of(user_id)
    used = today(accounts.usage_key(email), now) if email else {"calls": {}, "tokens": 0}
    counts = {cap: sum(used["calls"].get(f, 0) for f in features) for cap, features in FEATURES.items()}
    return {"plan": plan, "resets_in": _until_midnight(now),
            **{cap: {"used": counts[cap], "limit": rule[cap]} for cap in FEATURES},
            "tokens": {"used": used["tokens"], "limit": rule["tokens"]}}


def enforce(cap: str, now: float | None = None) -> None:
    """Refuse with 429 when the signed-in learner has used today's allowance for their plan
    (website only). Free learners' refusals carry UPGRADE_HEADER."""
    if not config.CLOUD:
        return
    user = edition.current_user()
    if user is None:
        return
    left = allowance(user, now)
    if left[cap]["used"] >= left[cap]["limit"]:
        ran_out = cap
    elif left["tokens"]["used"] >= left["tokens"]["limit"]:
        ran_out = "tokens"
    else:
        return
    plan = left["plan"]
    message, comes_back = REFUSALS[(plan, ran_out)]
    message = message.format(limit=left[cap]["limit"], plus=membership.PLANS["plus"][cap])
    wait = left["resets_in"]
    headers = {"Retry-After": str(wait)}
    if plan != "plus":
        headers[UPGRADE_HEADER] = "plus"
    if ran_out in NOT_IN_PLAN and not left[ran_out]["limit"]:
        raise HTTPException(403, NOT_IN_PLAN[ran_out].format(plus=membership.PLANS["plus"][ran_out]), headers=headers)
    raise HTTPException(429, f"{message} {_resets(wait, comes_back)}", headers=headers)


def daily_cap(cap: str):
    """A route dependency: `dependencies=[usage.daily_cap("sensei")]`."""
    def check() -> None:
        enforce(cap)
    return Depends(check)


# ---------- the report ----------

def report(days: int = 30, now: float | None = None) -> str:
    now = time.time() if now is None else now
    first = _day(now - (days - 1) * 86400)
    table = prices()
    with accounts.connect() as conn:
        rows = conn.execute("""SELECT day, feature, model, who, prompt_tokens, completion_tokens, estimated, ok
                               FROM ai_usage WHERE day >= ? ORDER BY day""", (first,)).fetchall()
    by_day: dict[str, dict] = {}
    by_model: dict[str, list] = {}
    by_feature: dict[str, list] = {}
    estimated = failed = 0
    for r in rows:
        c = cost(r["model"], r["prompt_tokens"], r["completion_tokens"], table)
        d = by_day.setdefault(r["day"], {"calls": 0, "who": set(), "in": 0, "out": 0, "cost": 0.0})
        d["calls"] += 1
        d["in"] += r["prompt_tokens"]
        d["out"] += r["completion_tokens"]
        d["cost"] += c
        if r["who"]:
            d["who"].add(r["who"])
        for group, key in ((by_model, r["model"]), (by_feature, r["feature"])):
            g = group.setdefault(key, [0, 0.0])
            g[0] += 1
            g[1] += c
        estimated += r["estimated"]
        failed += 1 - r["ok"]

    lines = [f"Kotozuki AI usage, last {days} days (UTC days, costs estimated in US dollars)", ""]
    if not rows:
        return "\n".join(lines + ["No AI calls recorded yet."])
    lines.append(f"{'day':<12}{'calls':>7}{'learners':>10}{'input tok':>12}{'output tok':>12}{'cost':>10}")
    for day, d in by_day.items():
        learners = str(len(d["who"])) if d["who"] else "-"
        lines.append(f"{day:<12}{d['calls']:>7}{learners:>10}{d['in']:>12,}{d['out']:>12,}{'$' + format(d['cost'], '.4f'):>10}")
    total = sum(d["cost"] for d in by_day.values())
    lines += ["", f"Total: {len(rows)} calls, ${total:.4f}"
              f" (about ${total / len(by_day) * 30:.2f} for 30 days at this rate)", ""]
    lines += ["By model:"] + [f"  {m}: {n} calls, ${c:.4f}" for m, (n, c) in sorted(by_model.items())]
    lines += ["By feature:"] + [f"  {f}: {n} calls, ${c:.4f}" for f, (n, c) in sorted(by_feature.items())]
    lines += ["", "Prices used (per million tokens, input / output): "
              + ", ".join(f"{k or 'other'} ${i} / ${o}" for k, (i, o) in table.items())]
    if estimated:
        lines.append(f"{estimated} calls had no token counts from the provider and were estimated.")
    if failed:
        lines.append(f"{failed} calls failed (counted at the tokens recorded).")
    lines.append("Learners are counted only for the last 7 days; thinking tokens may be missing from Google's "
                 "counts, so check the estimate against your Google bill.")
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Kotozuki AI usage and estimated cost.")
    parser.add_argument("--days", type=int, default=30)
    print(report(parser.parse_args().days))
