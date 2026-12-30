"""Thin wrapper around FSRS so the rest of the app never touches its internals."""

import json
from datetime import datetime, timezone

from fsrs import Card, Rating, Scheduler, State

_scheduler = Scheduler(desired_retention=0.9)

# Answers slower than this count as "Hard": you knew it, but had to dig. Only once a card is known:
# while it's being learned, FSRS keeps a card graded Hard on the same step, so a right but slow
# answer would never move it on.
SLOW_ANSWER_MS = 6000


def new_card() -> Card:
    return Card(due=datetime.now(timezone.utc))


def rating_for(correct: bool, elapsed_ms: int | None, state: int) -> Rating:
    if not correct:
        return Rating.Again
    if state == State.Review and elapsed_ms is not None and elapsed_ms > SLOW_ANSWER_MS:
        return Rating.Hard
    return Rating.Good


def review(card_json: str, rating: Rating, elapsed_ms: int | None = None) -> Card:
    card = Card.from_json(card_json)
    card, _log = _scheduler.review_card(card, rating, review_duration=elapsed_ms)
    return card


# The same scheduler without its random spread, to tell the learner what each answer would do.
_preview = Scheduler(desired_retention=0.9, enable_fuzzing=False)
_ANSWERS = (("again", Rating.Again), ("hard", Rating.Hard), ("good", Rating.Good), ("easy", Rating.Easy))


def intervals(card_json: str, now: datetime | None = None) -> dict[str, int]:
    """Seconds until the card would be due again after each answer, for the grade buttons ("in 4 days").
    The real review spreads long intervals a little, so the day can differ by one."""
    now = now or datetime.now(timezone.utc)
    return {name: round((_preview.review_card(Card.from_json(card_json), rating, review_datetime=now)[0].due - now)
                        .total_seconds()) for name, rating in _ANSWERS}


def retrievability(card_json: str, now: datetime | None = None) -> float:
    """How likely the card is remembered right now (0 for a card never reviewed)."""
    return _scheduler.get_card_retrievability(Card.from_json(card_json), now or datetime.now(timezone.utc))


def most_remembered_first(rows: list, limit: int) -> list:
    """Due cards in the order to review them: the likeliest to be remembered first, so after days
    away the cards still almost known are saved before they slip too (in the simulations of FSRS's
    author, oldest-due first was among the worst orders for a backlog), and new cards come last, in
    the order they were added (as are any other ties)."""
    now = datetime.now(timezone.utc)
    return sorted(rows, key=lambda r: (-retrievability(r["fsrs"], now), r["id"]))[:limit]


def snapshot(row) -> str:
    """A card's scheduling columns before a review, kept with the review so it can be undone."""
    return json.dumps({k: row[k] for k in ("state", "stability", "due_ts", "fsrs")})


def undo(conn, cards: str, reviews: str, review_id: int) -> int | None:
    """Take back a review: the card gets its scheduling from before it, and the review is removed.
    Only a card's latest review, and only one saved with its snapshot. Returns the card id, or None."""
    row = conn.execute(f"SELECT card_id, before FROM {reviews} WHERE id = ?", (review_id,)).fetchone()
    if row is None or row["before"] is None:
        return None
    latest = conn.execute(f"SELECT MAX(id) FROM {reviews} WHERE card_id = ?", (row["card_id"],)).fetchone()[0]
    if latest != review_id:
        return None
    before = json.loads(row["before"])
    conn.execute(f"UPDATE {cards} SET state = ?, stability = ?, due_ts = ?, fsrs = ? WHERE id = ?",
                 (before["state"], before["stability"], before["due_ts"], before["fsrs"], row["card_id"]))
    conn.execute(f"DELETE FROM {reviews} WHERE id = ?", (review_id,))
    return row["card_id"]


def to_row(card: Card) -> dict:
    """Columns we keep denormalized for querying."""
    return {
        "state": int(card.state),
        "stability": card.stability,
        "due_ts": card.due.timestamp(),
        "fsrs": card.to_json(),
    }


MASTERED_DAYS = 21
MASTERED_STREAK = 3  # right answers in a row: the first two take a new card through learning to known


def streak_sql(kind: str, card: str = "c") -> str:
    """A column for status(): how many times in a row a card was right, up to its latest review.
    kind: kana, deck or kanji (its reviews table); card: the cards table's name in the query."""
    reviews = f"{kind}_reviews"
    return f"""(SELECT COUNT(*) FROM {reviews} s WHERE s.card_id = {card}.id AND s.id >
                (SELECT COALESCE(MAX(m.id), 0) FROM {reviews} m
                 WHERE m.card_id = {card}.id AND m.rating = {int(Rating.Again)})) AS streak"""


def status(state: int | None, stability: float | None, streak: int) -> str:
    """How far along a card is: learning, known, then mastered. A new card answered days late can
    be expected to last three weeks after only two right answers; the streak keeps it from passing
    straight from learning to mastered."""
    if state != State.Review or stability is None:
        return "learning"
    if stability >= MASTERED_DAYS and streak >= MASTERED_STREAK:
        return "mastered"
    return "known"


def rights_to_known(card_json: str) -> int:
    """Right answers in a row a card still needs to become known (0 once it is)."""
    card = Card.from_json(card_json)
    if card.state == State.Review:
        return 0
    steps = _scheduler.learning_steps if card.state == State.Learning else _scheduler.relearning_steps
    return max(1, len(steps) - (card.step or 0))
