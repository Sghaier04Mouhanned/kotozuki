"""Stopping work nobody waits for any more. When the page's Stop button ends a request (a board or a
story being written), the AI call behind it is cancelled instead of running to the end: the
learner's computer or the website's AI budget isn't spent on an answer no one will read.

A streamed chat reply needs none of this: the stream ends at its next piece once the page has gone.
"""

import asyncio

from fastapi import HTTPException, Request

from . import usage

CHECK_EVERY = 0.5  # seconds between looks at the connection


async def unless_gone(request: Request, work):
    """Await `work` (a coroutine), cancelling it if the page closes the request meanwhile. A
    cancelled job doesn't count toward the learner's daily allowances, even the calls it had
    finished (a board's first draft, a story before its rewrite); their tokens still do."""
    calls = usage.start_job()  # before the task starts, so its calls are watched too
    task = asyncio.ensure_future(work)
    try:
        while True:
            done, _ = await asyncio.wait({task}, timeout=CHECK_EVERY)
            if done:
                return task.result()
            if await request.is_disconnected():
                usage.stopped(calls)
                raise HTTPException(499, "The page stopped waiting.")
    finally:
        if not task.done():
            task.cancel()
