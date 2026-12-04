import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

# Which edition runs (app/edition.py):
#   local  one learner on their own computer, nothing to sign in to (the default)
#   cloud  the website: each signed-in learner has a database of their own
MODE = os.getenv("TUTOR_MODE", "local").strip().lower()
if MODE not in ("local", "cloud"):
    raise SystemExit(f"TUTOR_MODE must be 'local' or 'cloud', not {MODE!r}")
CLOUD = MODE == "cloud"

DATA_DIR = Path(os.getenv("TUTOR_DATA_DIR", ROOT / "data"))
DB_PATH = Path(os.getenv("TUTOR_DB_PATH", DATA_DIR / "tutor.db"))  # the local edition's database
USERS_DIR = DATA_DIR / "users"  # website: one database per learner, named by user id
ACCOUNTS_DB = DATA_DIR / "accounts.db"  # website: learners and their sign-in sessions
STATIC_DIR = Path(__file__).resolve().parent / "static"
