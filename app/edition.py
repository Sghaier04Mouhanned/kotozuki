"""The two editions of the app, from one codebase (TUTOR_MODE in .env):

- local (the default): one learner on their own computer. Nothing to sign in to, progress in
  data/tutor.db, and the learner chooses the AI models and manages backups.
- cloud: the website. Each request runs against the signed-in learner's own database
  (app/accounts.py), the server chooses the AI model, and settings that only make sense on
  your own computer are refused.
"""

from fastapi import APIRouter, HTTPException
from starlette.requests import HTTPConnection
from starlette.responses import JSONResponse

from . import accounts, config, db

router = APIRouter(prefix="/api/app", tags=["app"])

# API paths anyone may use on the website without signing in.
PUBLIC_API = {"/api/app", "/api/credits"}


def local_only() -> None:
    """A route dependency: refuse settings that only make sense on the learner's own computer
    (choosing AI models, restoring a database file) when the app runs as the website."""
    if config.CLOUD:
        raise HTTPException(403, "This isn't available on the website.")


class LearnerDatabase:
    """ASGI middleware: on the website, run each request against the signed-in learner's
    database. API requests without a valid session get 401; the page and its files are public.

    It wraps the whole request, so the learner stays set while a reply streams and inside
    endpoints that run in a worker thread."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not config.CLOUD:
            await self.app(scope, receive, send)
            return
        user = accounts.user_for_session(HTTPConnection(scope).cookies.get(accounts.SESSION_COOKIE))
        if user is None:
            path = scope["path"]
            if path.startswith("/api/") and path not in PUBLIC_API:
                await JSONResponse({"detail": "Sign in to continue."}, status_code=401)(scope, receive, send)
            else:
                await self.app(scope, receive, send)
            return
        with db.learner_database(accounts.database_for(user)):
            await self.app(scope, receive, send)


@router.get("")
def app_info():
    return {"edition": "website" if config.CLOUD else "local", "signed_in": db.has_database()}
