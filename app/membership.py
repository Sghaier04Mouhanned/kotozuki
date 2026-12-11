"""Website plans: every learner is on `free` or `plus`, kept in data/accounts.db (users.plan).

Everything in Kotozuki is free except the AI: Sensei (chat, Talk and lesson practice) and the
daily stories. Free learners get a small taste of it every day; Plus learners get the full
fair-use allowance. Allowances are daily rather than a one-time trial, and they are counted
from the usage records (app/usage.py), keyed by a hash of the address and kept when an account
is deleted, so signing up again gains nothing.

Until payments exist (roadmap Day 17), you set plans yourself, e.g. for beta testers:

    python -m app.membership plus someone@example.com     on the server:
    python -m app.membership free someone@example.com     docker compose exec app python -m app.membership ...
    python -m app.membership show someone@example.com
"""

from __future__ import annotations

import argparse

from . import accounts

# Daily allowances per plan (UTC days). `sensei` counts successful replies in chat, Talk and
# lesson practice together; `story` counts story calls (a story takes 1 to 3, so a limit of 1
# means one story a day); `tokens` counts every call.
PLANS = {
    "free": {"label": "Free", "sensei": 10, "story": 1, "tokens": 50_000},
    "plus": {"label": "Plus", "sensei": 100, "story": 15, "tokens": 200_000},
}
DEFAULT = "free"

# What Plus costs, shown on the landing page and the upgrade card. The Polar products (roadmap
# Day 17) must charge the same: change both together.
PRICES = {"plus": {"currency": "USD", "month": 9, "year": 90}}


def plan_of(user_id: int | None) -> str:
    if user_id is None:
        return DEFAULT
    with accounts.connect() as conn:
        row = conn.execute("SELECT plan FROM users WHERE id = ?", (user_id,)).fetchone()
    return row["plan"] if row and row["plan"] in PLANS else DEFAULT


def set_plan(email: str, plan: str) -> bool:
    """Put the learner with this address on `plan`; False when there is no such learner."""
    if plan not in PLANS:
        raise ValueError(f"Unknown plan {plan!r}: choose from {', '.join(PLANS)}")
    with accounts.connect() as conn:
        return conn.execute("UPDATE users SET plan = ? WHERE email = ?", (plan, email.strip())).rowcount > 0


def limits(plan: str) -> dict:
    return PLANS.get(plan, PLANS[DEFAULT])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Show or set a website learner's plan.")
    parser.add_argument("action", choices=[*PLANS, "show"])
    parser.add_argument("email")
    args = parser.parse_args()
    if args.action != "show" and not set_plan(args.email, args.action):
        raise SystemExit(f"No learner signs in with {args.email}.")
    with accounts.connect() as conn:
        row = conn.execute("SELECT id FROM users WHERE email = ?", (args.email.strip(),)).fetchone()
    if row is None:
        raise SystemExit(f"No learner signs in with {args.email}.")
    print(f"{args.email}: {limits(plan_of(row['id']))['label']}")
