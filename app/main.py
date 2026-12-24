import asyncio
import mimetypes
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import MutableHeaders

from . import (account_api, auth_api, backup_api, billing, board_api, chat_api, config, credits_api, deck_api, edition,
               errors, furigana, health_api, kana_api, kanji_api, legal_api, lessons_api, listening_api, logs, missed_api,
               mock_api, pages, pitch_api, plan_api, practice_api, profile_api, progress_api, quiz_api, reading_api, security, speech_api,
               story_api, tts, tts_api, welcome_api, words_api)
from .config import STATIC_DIR
from .db import init_db

if config.CLOUD:
    logs.setup()  # JSON lines for the server's journal; errors recorded in data/errors.db


async def prune_error_reports() -> None:
    while True:  # reports past errors.KEEP_DAYS go even when nothing new fails
        await asyncio.to_thread(errors.prune)
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not config.CLOUD:  # the website opens each learner's database on their first request
        init_db()
        housekeeping = asyncio.create_task(backup_api.keep_backing_up())  # a copy of tutor.db each day
    else:
        housekeeping = asyncio.create_task(prune_error_reports())
    furigana.annotate("日本")  # load the dictionary now, not on the first chat message
    await tts.start()  # VOICEVOX, if installed; it warms up in the background
    yield
    housekeeping.cancel()
    tts.stop()


# The interactive API docs stay on the local app only; the website doesn't publish its API.
docs = {} if not config.CLOUD else {"docs_url": None, "redoc_url": None, "openapi_url": None}
app = FastAPI(title="Kotozuki", lifespan=lifespan, **docs)
app.add_middleware(edition.LearnerDatabase)


class RevalidateUIFiles:
    """Without this, browsers keep running an old copy of the page's script (static/js) after an update.
    A plain ASGI middleware: one made with @app.middleware("http") would hide from the routes that the
    page has stopped waiting (its Stop button, app/disconnect.py)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        if scope["type"] != "http":
            value = None
        elif path.startswith("/static/fonts/") and path.endswith(".woff2"):
            value = "public, max-age=31536000, immutable"  # a font file never changes
        elif path in ("/", "/sw.js", "/manifest.webmanifest") or path.startswith("/static/"):
            value = "no-cache"
        else:
            value = None
        if value is None:
            await self.app(scope, receive, send)
            return

        async def sending(message):
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message)["Cache-Control"] = value
            await send(message)
        await self.app(scope, receive, sending)


app.add_middleware(RevalidateUIFiles)


app.include_router(kana_api.router)
app.include_router(chat_api.router)
app.include_router(board_api.router)
app.include_router(deck_api.router)
app.include_router(lessons_api.router)
app.include_router(quiz_api.router)
app.include_router(speech_api.router)
app.include_router(progress_api.router)
app.include_router(tts_api.router)
app.include_router(kanji_api.router)
app.include_router(reading_api.router)
app.include_router(listening_api.router)
app.include_router(words_api.router)
app.include_router(mock_api.router)
app.include_router(missed_api.router)
app.include_router(plan_api.router)
app.include_router(practice_api.router)
app.include_router(backup_api.router)
app.include_router(account_api.router)
app.include_router(profile_api.router)
app.include_router(story_api.router)
app.include_router(pitch_api.router)
app.include_router(credits_api.router)
app.include_router(welcome_api.router)
app.include_router(legal_api.router)
app.include_router(health_api.router)
app.include_router(edition.router)
app.include_router(auth_api.router)
app.include_router(billing.router)
app.include_router(pages.router)  # public kanji and word pages: /kanji, /words
mimetypes.add_type("font/woff2", ".woff2")  # Windows doesn't know it (app/static/fonts)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
# Added last, so it runs first: other websites' requests are refused before anything else.
app.add_middleware(security.RequestGuard)
if config.CLOUD:
    app.add_middleware(logs.AccessLog)  # outermost: refused requests are logged too


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/manifest.webmanifest", include_in_schema=False)
def manifest():
    # What installing Kotozuki as an app uses: name, icons, colours, shortcuts.
    return FileResponse(STATIC_DIR / "manifest.webmanifest", media_type="application/manifest+json")


@app.get("/sw.js", include_in_schema=False)
def service_worker():
    # Served from the root so it covers the whole site; a new version (image) refreshes its cache.
    script = (STATIC_DIR / "sw.js").read_text(encoding="utf-8").replace("__VERSION__", health_api.VERSION)
    return Response(script, media_type="text/javascript")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    # Browsers ask for it even with the SVG icon declared in index.html.
    return FileResponse(STATIC_DIR / "logo.svg", media_type="image/svg+xml")
