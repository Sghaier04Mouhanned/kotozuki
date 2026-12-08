"""Shared test set-up: every test module works in a temporary folder of its own, never in data/.

Import this before the app. `isolate()` gives a module its folder and the setUpModule /
tearDownModule pair that points the app's database paths at it while the module runs, whatever
order the modules run in.
"""

from __future__ import annotations

import atexit
import os
import shutil
import tempfile
from pathlib import Path
from unittest import mock

_BASE = Path(tempfile.mkdtemp(prefix="kotozuki-tests-"))
atexit.register(shutil.rmtree, _BASE, True)
# Read by app/config.py at import: the local edition, with paths that are never the real data/.
os.environ.update(TUTOR_MODE="local", TUTOR_DATA_DIR=str(_BASE), TUTOR_DB_PATH=str(_BASE / "local.db"))


def isolate(name: str):
    """(folder, setUpModule, tearDownModule) for a test module."""
    from app import config

    folder = _BASE / name
    folder.mkdir()
    paths = mock.patch.multiple(config, DB_PATH=folder / "local.db", USERS_DIR=folder / "users",
                                ACCOUNTS_DB=folder / "accounts.db")

    def setup():
        from app import limits

        paths.start()
        limits.LIMITER.reset()  # rate-limit counts from other modules don't carry over

    def teardown():
        paths.stop()

    return folder, setup, teardown
