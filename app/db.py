import json
import re
import sqlite3
import threading
import time
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path

from . import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS kana_cards (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    script      TEXT    NOT NULL,
    kana        TEXT    NOT NULL,
    group_id    TEXT    NOT NULL,
    state       INTEGER NOT NULL,   -- fsrs.State
    stability   REAL,               -- days; NULL until first review
    due_ts      REAL    NOT NULL,   -- unix seconds
    fsrs        TEXT    NOT NULL,   -- fsrs.Card as JSON
    created_at  REAL    NOT NULL,
    UNIQUE (script, kana)
);
CREATE INDEX IF NOT EXISTS idx_kana_cards_due ON kana_cards (due_ts);

CREATE TABLE IF NOT EXISTS kana_reviews (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id     INTEGER NOT NULL REFERENCES kana_cards (id),
    answer      TEXT    NOT NULL,
    correct     INTEGER NOT NULL,
    rating      INTEGER NOT NULL,   -- fsrs.Rating
    elapsed_ms  INTEGER,
    reviewed_at REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kana_reviews_time ON kana_reviews (reviewed_at);

CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chats (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT    NOT NULL,
    created_at  REAL    NOT NULL,
    updated_at  REAL    NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id     INTEGER NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    role        TEXT    NOT NULL CHECK (role IN ('user', 'assistant')),
    content     TEXT    NOT NULL,
    provider    TEXT,               -- which model wrote an assistant reply
    model       TEXT,
    created_at  REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_chat ON chat_messages (chat_id, id);

-- Words the learner saved (from chat lookups or lessons).
CREATE TABLE IF NOT EXISTS vocab (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_id    INTEGER,            -- JMdict entry, when known
    word        TEXT    NOT NULL,
    reading     TEXT    NOT NULL,   -- hiragana/katakana
    meaning     TEXT    NOT NULL,
    source      TEXT    NOT NULL,   -- 'chat' | 'lesson' | 'reading' | 'listening' | 'jlpt' (word lists)
    created_at  REAL    NOT NULL,
    UNIQUE (word, reading)
);

-- Corrections Sensei made to the learner's Japanese.
CREATE TABLE IF NOT EXISTS mistakes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id     INTEGER REFERENCES chats (id) ON DELETE SET NULL,
    wrong       TEXT    NOT NULL,
    correct     TEXT    NOT NULL,
    note        TEXT    NOT NULL DEFAULT '',
    created_at  REAL    NOT NULL
);

-- Example sentences of the lessons the learner finished, reviewed as sentence cards
-- (app/sentence_cards.py); a copy, so a card stays as it was learned if a lesson is rewritten.
CREATE TABLE IF NOT EXISTS sentences (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    lesson_id   TEXT    NOT NULL,
    idx         INTEGER NOT NULL,   -- the example's place in its lesson
    jp          TEXT    NOT NULL,
    kana        TEXT    NOT NULL,
    romaji      TEXT    NOT NULL,
    en          TEXT    NOT NULL,
    created_at  REAL    NOT NULL,
    UNIQUE (lesson_id, idx)
);

-- Spaced-repetition cards for vocab, mistakes and sentences (kana have their own table). A saved
-- word has a 'vocab' card (the word, for its meaning) and, once that one is known, a 'recall' card
-- (the meaning, for the word); both have the word's vocab id as ref_id. A sentence has a 'listen'
-- card and, when it has a part to leave out, a 'grammar' card; both have its sentences id.
CREATE TABLE IF NOT EXISTS deck_cards (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kind        TEXT    NOT NULL CHECK (kind IN ('vocab', 'mistake', 'recall', 'listen', 'grammar')),
    ref_id      INTEGER NOT NULL,
    state       INTEGER NOT NULL,
    stability   REAL,
    due_ts      REAL    NOT NULL,
    fsrs        TEXT    NOT NULL,
    created_at  REAL    NOT NULL,
    suspended   INTEGER NOT NULL DEFAULT 0,  -- 1: paused by the learner, never due
    UNIQUE (kind, ref_id)
);
CREATE INDEX IF NOT EXISTS idx_deck_cards_due ON deck_cards (due_ts);

-- Kanji the learner is studying (spaced repetition, like kana_cards).
CREATE TABLE IF NOT EXISTS kanji_cards (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kanji       TEXT    NOT NULL UNIQUE,
    state       INTEGER NOT NULL,
    stability   REAL,
    due_ts      REAL    NOT NULL,
    fsrs        TEXT    NOT NULL,
    created_at  REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kanji_cards_due ON kanji_cards (due_ts);

CREATE TABLE IF NOT EXISTS kanji_reviews (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id     INTEGER NOT NULL REFERENCES kanji_cards (id) ON DELETE CASCADE,
    rating      INTEGER NOT NULL,
    elapsed_ms  INTEGER,
    reviewed_at REAL    NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_sessions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at  REAL    NOT NULL,
    total       INTEGER NOT NULL,
    correct     INTEGER NOT NULL,
    by_type     TEXT    NOT NULL,   -- JSON: {"reading": [correct, total], ...}
    about       TEXT                -- what it was on, in words: "N5 lessons 4 to 6"
);

CREATE TABLE IF NOT EXISTS lesson_progress (
    lesson_id   TEXT    PRIMARY KEY,
    status      TEXT    NOT NULL CHECK (status IN ('started', 'done')),
    updated_at  REAL    NOT NULL
);

-- Answers to the reading passages (app/reading.py), one row per attempt.
CREATE TABLE IF NOT EXISTS reading_results (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    passage_id  TEXT    NOT NULL,
    correct     INTEGER NOT NULL,
    total       INTEGER NOT NULL,
    elapsed_ms  INTEGER,
    created_at  REAL    NOT NULL
);

-- Answers to the listening items (app/listening.py), one row per attempt.
CREATE TABLE IF NOT EXISTS listening_results (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id     TEXT    NOT NULL,
    correct     INTEGER NOT NULL,
    plays       INTEGER NOT NULL DEFAULT 1,
    created_at  REAL    NOT NULL
);

-- Mock tests (app/mock.py): the test with its answer key, and the result once submitted.
CREATE TABLE IF NOT EXISTS mock_tests (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    level       TEXT    NOT NULL,
    data        TEXT    NOT NULL,   -- JSON from mock.build()
    created_at  REAL    NOT NULL,
    finished_at REAL,
    correct     INTEGER,
    total       INTEGER,
    score       INTEGER,            -- estimated JLPT points
    passed      INTEGER,
    result      TEXT                -- JSON: answers, per-question results, section scores, time used
);

-- Every answer to a reading or listening question, wherever it was given: the
-- mistakes page brings back the questions whose latest answer was wrong.
CREATE TABLE IF NOT EXISTS question_attempts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kind        TEXT    NOT NULL CHECK (kind IN ('reading', 'listening')),
    ref         TEXT    NOT NULL,   -- passage or listening item id
    question    INTEGER NOT NULL,   -- question index in the passage (0 for listening)
    correct     INTEGER NOT NULL,
    source      TEXT    NOT NULL CHECK (source IN ('practice', 'mock', 'retry')),
    created_at  REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS question_attempts_ref ON question_attempts (kind, ref, question);

-- Daily stories Sensei wrote from the learner's words (app/story.py); data is the JSON story.
CREATE TABLE IF NOT EXISTS stories (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    level       TEXT    NOT NULL,
    data        TEXT    NOT NULL,
    coverage    REAL    NOT NULL,   -- share of the story's words the learner knew
    created_at  REAL    NOT NULL,
    read_at     REAL,               -- when the questions were answered (or the story marked read)
    correct     INTEGER,
    total       INTEGER
);

-- Pitch-accent shadowing attempts (app/pitch.py); ref is a pitch_api unit key like 'ame-0' or 'n5-03-1'.
CREATE TABLE IF NOT EXISTS pitch_attempts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ref         TEXT    NOT NULL,
    score       INTEGER NOT NULL,   -- 0-100, how closely the melody followed the model's
    created_at  REAL    NOT NULL
);

-- Whiteboards the learner saved to their notebook (app/board_api.py); board is the checked board as
-- JSON (furigana, strokes and pitch are added again when it's opened).
CREATE TABLE IF NOT EXISTS boards (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    question    TEXT    NOT NULL,
    title       TEXT    NOT NULL,
    board       TEXT    NOT NULL,
    created_at  REAL    NOT NULL
);

CREATE TABLE IF NOT EXISTS deck_reviews (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id     INTEGER NOT NULL REFERENCES deck_cards (id) ON DELETE CASCADE,
    rating      INTEGER NOT NULL,
    elapsed_ms  INTEGER,
    reviewed_at REAL    NOT NULL
);

-- a card's own reviews, for how many times in a row it was right (srs.streak_sql)
CREATE INDEX IF NOT EXISTS idx_kana_reviews_card ON kana_reviews (card_id, id);
CREATE INDEX IF NOT EXISTS idx_deck_reviews_card ON deck_reviews (card_id, id);
CREATE INDEX IF NOT EXISTS idx_kanji_reviews_card ON kanji_reviews (card_id, id);
"""


# Columns added after a table first shipped: (table, column, definition).
MIGRATIONS = [
    ("chats", "lesson_id", "TEXT"),  # practice chats belong to a lesson
    ("chats", "scenario", "TEXT"),  # talk chats (app/talk.py): spoken, in a scene
    ("kanji_reviews", "source", "TEXT NOT NULL DEFAULT 'recall'"),  # 'recall' (self-graded) or 'writing'
    ("mistakes", "message_id", "INTEGER"),  # Sensei's reply that made the correction, to show it there again
    # The card's scheduling before the review (JSON: state, stability, due_ts, fsrs), so it can be undone
    ("kana_reviews", "before", "TEXT"),
    ("deck_reviews", "before", "TEXT"),
    ("kanji_reviews", "before", "TEXT"),
    ("deck_cards", "suspended", "INTEGER NOT NULL DEFAULT 0"),  # a word or correction paused by the learner
    ("quiz_sessions", "about", "TEXT"),  # what the quiz was on, in words: "N5 lessons 4 to 6"
]


def _link_mistakes(conn) -> None:
    """Corrections saved before mistakes.message_id: each was saved just after the reply that made it,
    so it belongs to the last reply in its chat written at or before it."""
    conn.execute("""UPDATE mistakes SET message_id = (
                        SELECT m.id FROM chat_messages m
                        WHERE m.chat_id = mistakes.chat_id AND m.role = 'assistant' AND m.created_at <= mistakes.created_at
                        ORDER BY m.created_at DESC, m.id DESC LIMIT 1)
                    WHERE message_id IS NULL AND chat_id IS NOT NULL""")


def _deck_kinds(sql: str) -> str:
    return re.search(r"CHECK \(kind IN \(([^)]*)\)\)", sql).group(1)


def _allow_new_card_kinds(conn) -> None:
    """deck_cards made before its newer kinds of card ('recall' in v1.44, 'listen' and 'grammar' in
    v1.49): SQLite can't change a CHECK, so the table is made again with the same rows and ids
    (deck_reviews points at them), as SQLite's documentation describes; foreign keys are off
    meanwhile, or dropping the old table would delete the reviews."""
    made = conn.execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'deck_cards'").fetchone()[0]
    if _deck_kinds(made) == _deck_kinds(SCHEMA):
        return
    columns = re.search(r"CREATE TABLE IF NOT EXISTS deck_cards \((.*?)\n\);", SCHEMA, re.S).group(1)
    kept = ", ".join(r["name"] for r in conn.execute("PRAGMA table_info(deck_cards)"))  # every column it has
    conn.execute("PRAGMA foreign_keys = OFF")
    try:
        conn.executescript(f"""BEGIN;
            CREATE TABLE deck_cards_new ({columns});
            INSERT INTO deck_cards_new ({kept}) SELECT {kept} FROM deck_cards;
            DROP TABLE deck_cards;
            ALTER TABLE deck_cards_new RENAME TO deck_cards;
            CREATE INDEX IF NOT EXISTS idx_deck_cards_due ON deck_cards (due_ts);
            COMMIT;""")
    except sqlite3.Error:
        conn.rollback()  # the old table stays as it was
        raise
    finally:
        conn.execute("PRAGMA foreign_keys = ON")


# The database this request reads and writes. The local edition has one (DB_PATH); on the
# website each request runs against the signed-in learner's own file (app/edition.py).
_database: ContextVar[Path | None] = ContextVar("database", default=None)
_ready: set[Path] = set()  # databases whose tables were brought up to date by this process
_ready_lock = threading.Lock()


class NoLearner(RuntimeError):
    """Website edition, but nobody is signed in for this request."""


def database_path() -> Path:
    path = _database.get()
    if path is not None:
        return path
    if config.CLOUD:
        raise NoLearner("no learner is signed in for this request")
    return config.DB_PATH


def has_database() -> bool:
    return _database.get() is not None or not config.CLOUD


def ready_database() -> Path:
    """This request's database, with its tables created or upgraded on first use."""
    path = database_path()
    if path not in _ready:
        init_db(path)
    return path


def forget(path: Path) -> None:
    """A deleted learner's database: set it up again from scratch if it is ever used."""
    with _ready_lock:
        _ready.discard(path)


@contextmanager
def learner_database(path: Path):
    """Run the code inside against one learner's database (the website edition)."""
    token = _database.set(path)
    try:
        yield
    finally:
        _database.reset(token)


def init_db(path: Path | None = None) -> None:
    """Create the tables, or upgrade a database made by an older version of the app."""
    path = path or database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with _ready_lock:
        conn = _open(path)
        try:
            if config.CLOUD:
                conn.execute("PRAGMA journal_mode = WAL")  # readers don't wait for a writer
            had_attempts = conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'question_attempts'").fetchone()
            conn.executescript(SCHEMA)
            if not had_attempts:
                _backfill_attempts(conn)
            for table, column, definition in MIGRATIONS:
                existing = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}
                if column not in existing:
                    conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
                    if (table, column) == ("mistakes", "message_id"):
                        _link_mistakes(conn)
            conn.commit()
            _allow_new_card_kinds(conn)
        finally:
            conn.close()
        _ready.add(path)


def record_attempts(conn, kind: str, source: str, answers: list[tuple[str, int, bool]]) -> None:
    """Log answers to reading or listening questions: (passage or item id, question index, correct)."""
    now = time.time()
    conn.executemany("""INSERT INTO question_attempts (kind, ref, question, correct, source, created_at)
                        VALUES (?, ?, ?, ?, ?, ?)""", [(kind, ref, q, int(ok), source, now) for ref, q, ok in answers])


def _backfill_attempts(conn) -> None:
    """Fill question_attempts from what was saved before it existed: listening answers,
    finished mock tests, and reading scores where the score tells which questions were
    right (all or none; a partial score doesn't say which ones were missed)."""
    rows = [("listening", r["item_id"], 0, r["correct"], "practice", r["created_at"])
            for r in conn.execute("SELECT item_id, correct, created_at FROM listening_results")]
    for r in conn.execute("SELECT passage_id, correct, total, created_at FROM reading_results"):
        if r["correct"] in (0, r["total"]):
            rows += [("reading", r["passage_id"], i, int(r["correct"] > 0), "practice", r["created_at"])
                     for i in range(r["total"])]
    for r in conn.execute("SELECT data, result, finished_at FROM mock_tests WHERE finished_at IS NOT NULL"):
        test, result = json.loads(r["data"]), json.loads(r["result"])["questions"]
        rows += [("reading", q["passage"], q["index"], int(result[q["id"]]["correct"]), "mock", r["finished_at"])
                 for q in test["reading"] if q["id"] in result]
        rows += [("listening", q["item"], 0, int(result[q["id"]]["correct"]), "mock", r["finished_at"])
                 for q in test["listening"] if q["id"] in result]
    conn.executemany("""INSERT INTO question_attempts (kind, ref, question, correct, source, created_at)
                        VALUES (?, ?, ?, ?, ?, ?)""", rows)


def get_setting(conn, key: str, default: str | None = None) -> str | None:
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def set_setting(conn, key: str, value: str) -> None:
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?, ?) "
        "ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        (key, value),
    )


def _open(path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    if config.CLOUD:
        # Deleted rows are overwritten with zeros, so a deleted chat isn't left inside the file
        # that "Download my data" hands out (the privacy policy promises deletion).
        conn.execute("PRAGMA secure_delete = ON")
    return conn


@contextmanager
def connect():
    conn = _open(ready_database())
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
