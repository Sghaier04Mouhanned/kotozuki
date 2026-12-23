"""A board or a story the page stopped stops being written (app/disconnect.py)."""

import asyncio
import unittest
from pathlib import Path
from unittest import mock

from tests.support import isolate

_TMP, setUpModule, tearDownModule = isolate("disconnect")

from fastapi import HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from starlette.middleware.base import BaseHTTPMiddleware  # noqa: E402

from app import config, disconnect, usage  # noqa: E402
from app.main import STATIC_DIR, app  # noqa: E402


class Middleware(unittest.TestCase):
    def test_none_hides_a_stopped_page(self):
        # A middleware made with @app.middleware("http") would keep routes from seeing the page leave.
        self.assertEqual([m for m in app.user_middleware if m.cls is BaseHTTPMiddleware], [])

    def test_page_files_are_checked_again_and_fonts_kept(self):
        client = TestClient(app, base_url="http://127.0.0.1:8000")
        self.assertEqual(client.get("/static/js/base.js").headers["cache-control"], "no-cache")
        font = next(Path(STATIC_DIR, "fonts").rglob("*.woff2")).relative_to(STATIC_DIR).as_posix()
        self.assertIn("immutable", client.get(f"/static/{font}").headers["cache-control"])


class FakeRequest:
    def __init__(self, gone_after: int | None = None):
        self.looks = 0
        self.gone_after = gone_after

    async def is_disconnected(self) -> bool:
        self.looks += 1
        return self.gone_after is not None and self.looks >= self.gone_after


class UnlessGoneTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.every = disconnect.CHECK_EVERY
        disconnect.CHECK_EVERY = 0.01

    def tearDown(self):
        disconnect.CHECK_EVERY = self.every

    async def test_finished_work_is_returned(self):
        async def work():
            await asyncio.sleep(0.03)
            return {"board": "ok"}
        self.assertEqual(await disconnect.unless_gone(FakeRequest(), work()), {"board": "ok"})

    async def test_stopped_page_cancels_the_work(self):
        cancelled = asyncio.Event()

        async def work():
            try:
                await asyncio.sleep(10)
            except asyncio.CancelledError:
                cancelled.set()
                raise
        with self.assertRaises(HTTPException) as caught:
            await disconnect.unless_gone(FakeRequest(gone_after=2), work())
        self.assertEqual(caught.exception.status_code, 499)
        await asyncio.wait_for(cancelled.wait(), 1)

    async def test_a_stopped_job_is_off_the_allowance_but_its_tokens_count(self):
        # On the website: a board stopped after its first draft was written, then a story that finished.
        with mock.patch.object(config, "CLOUD", True):
            async def stopped_board():
                usage.record("board", "gemini", "m", 1000, 200, estimated=False, ms=5, ok=True, who="w")
                await asyncio.sleep(10)  # its fix-up round, when the page stops waiting
            with self.assertRaises(HTTPException):
                await disconnect.unless_gone(FakeRequest(gone_after=2), stopped_board())

            async def story():
                usage.record("story", "gemini", "m", 10, 5, estimated=False, ms=5, ok=True, who="w")
                return {"id": 1}
            await disconnect.unless_gone(FakeRequest(), story())
            used = usage.today("w")
        self.assertEqual(used["calls"], {"board": 0, "story": 1})
        self.assertEqual(used["tokens"], 1215)

    async def test_errors_of_the_work_come_through(self):
        async def work():
            raise ValueError("bad story")
        with self.assertRaises(ValueError):
            await disconnect.unless_gone(FakeRequest(), work())


if __name__ == "__main__":
    unittest.main()
