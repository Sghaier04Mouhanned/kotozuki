import json
import logging
import time

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from . import checks, config, deck_api, furigana, lessons, limits, llm, story, talk, tutor, usage
from .edition import local_only
from .db import connect, get_setting, set_setting

log = logging.getLogger("kotozuki.chat")

router = APIRouter(prefix="/api", tags=["chat"])

HISTORY_LIMIT = 20  # messages sent to the model; older ones stay in the database
BUSY_COOLDOWN = 300  # seconds to skip a model after it was overloaded

_busy_until: dict[tuple[str, str], float] = {}


# ---------- provider settings ----------

async def _current_llm() -> tuple[llm.Provider, str]:
    if config.CLOUD:
        return await llm.server_choice()
    with connect() as conn:
        provider_id = get_setting(conn, "llm.provider", "gemini")
        model = get_setting(conn, "llm.model")
    provider = llm.PROVIDERS.get(provider_id, llm.PROVIDERS["gemini"])
    if not model:
        model = await llm.default_model(provider)
        if not model:
            raise llm.LLMError(f"{provider.label} has no chat models available.")
        with connect() as conn:
            set_setting(conn, "llm.model", model)
    return provider, model


@router.get("/llm/status")
def llm_status():
    if config.CLOUD:  # the server chooses; learners only see which AI Sensei uses
        gemini = llm.PROVIDERS["gemini"]
        return {"providers": [{"id": "gemini", "label": "Google Gemini", "configured": llm.is_configured(gemini)}],
                "current": {"provider": "gemini", "model": None}, "locked": True}
    with connect() as conn:
        current = {
            "provider": get_setting(conn, "llm.provider", "gemini"),
            "model": get_setting(conn, "llm.model"),
        }
    return {
        "providers": [
            {"id": p.id, "label": p.label, "configured": llm.is_configured(p)}
            for p in llm.PROVIDERS.values()
        ],
        "current": current,
        "locked": False,
    }


@router.get("/llm/models", dependencies=[Depends(local_only)])
async def llm_models(provider: str):
    if provider not in llm.PROVIDERS:
        raise HTTPException(404, "unknown provider")
    try:
        return {"models": await llm.list_models(llm.PROVIDERS[provider])}
    except llm.LLMError as err:
        raise HTTPException(502, str(err)) from err


class LLMSettings(BaseModel):
    provider: str
    model: str = Field(min_length=1, max_length=200)


@router.put("/llm/settings", dependencies=[Depends(local_only)])
def llm_settings(body: LLMSettings):
    if body.provider not in llm.PROVIDERS:
        raise HTTPException(404, "unknown provider")
    with connect() as conn:
        set_setting(conn, "llm.provider", body.provider)
        set_setting(conn, "llm.model", body.model)
    return {"ok": True}


# ---------- chats ----------

def _message_out(row, spoken: bool = False) -> dict:
    """A message for the page; in a talk chat Sensei's reply is split into its parts (app/talk.py)."""
    out = {
        "id": row["id"],
        "role": row["role"],
        "content": row["content"],
        "segments": furigana.annotate(row["content"]),
        "model": row["model"],
        "warnings": checks.romaji_mismatches(row["content"]) if row["role"] == "assistant" else [],
    }
    if spoken and row["role"] == "assistant":
        parts = talk.parse(row["content"])
        segments = furigana.annotate(parts["ja"])
        say = furigana.annotate(parts["say"]) if parts["say"] else []
        out["talk"] = {**parts, "segments": segments, "romaji": story.romaji(segments),
                       "say_segments": say, "say_romaji": story.romaji(say) if say else ""}
    return out


@router.get("/chats")
def list_chats():
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, title, scenario, updated_at FROM chats ORDER BY updated_at DESC LIMIT 50"
        ).fetchall()
    return {"chats": [dict(r) for r in rows]}


@router.post("/chats")
def create_chat():
    now = time.time()
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO chats (title, created_at, updated_at) VALUES (?, ?, ?)",
            ("New chat", now, now),
        )
    return {"id": cur.lastrowid, "title": "New chat"}


@router.get("/talk/scenarios")
def talk_scenarios():
    return {"scenarios": [{"id": k, **{f: v[f] for f in ("title", "jp", "goal", "role", "steps", "phrases")}}
                          for k, v in talk.SCENARIOS.items()]}


class NewTalk(BaseModel):
    scenario: str = Field(default="free", max_length=40)


@router.post("/talk")
def create_talk(body: NewTalk):
    """A spoken conversation: a chat with a scenario. Sensei opens it (see post_message start)."""
    if body.scenario not in talk.SCENARIOS:
        raise HTTPException(404, "unknown scenario")
    now = time.time()
    title = talk.SCENARIOS[body.scenario]["title"]
    with connect() as conn:
        cur = conn.execute("INSERT INTO chats (title, scenario, created_at, updated_at) VALUES (?, ?, ?, ?)",
                           (title, body.scenario, now, now))
    return {"id": cur.lastrowid, "title": title}


@router.get("/chats/{chat_id}")
def get_chat(chat_id: int):
    with connect() as conn:
        chat = conn.execute("SELECT id, title, lesson_id, scenario FROM chats WHERE id = ?", (chat_id,)).fetchone()
        if chat is None:
            raise HTTPException(404, "chat not found")
        rows = conn.execute(
            "SELECT * FROM chat_messages WHERE chat_id = ? ORDER BY id", (chat_id,)
        ).fetchall()
        # The corrections each reply made (and that are still in the notebook), shown under it again.
        corrections: dict[int, list[dict]] = {}
        for m in conn.execute("SELECT message_id, wrong, correct, note FROM mistakes WHERE chat_id = ? "
                              "AND message_id IS NOT NULL ORDER BY id", (chat_id,)):
            corrections.setdefault(m["message_id"], []).append({"wrong": m["wrong"], "correct": m["correct"], "note": m["note"]})
    scenario = talk.SCENARIOS.get(chat["scenario"]) if chat["scenario"] else None
    messages = []
    for r in rows:
        out = _message_out(r, spoken=bool(chat["scenario"]))
        if r["id"] in corrections:
            out["mistakes"] = corrections[r["id"]]
        messages.append(out)
    return {"id": chat["id"], "title": chat["title"], "lesson_id": chat["lesson_id"], "scenario": chat["scenario"],
            "goal": scenario["goal"] if scenario else None, "messages": messages}


@router.delete("/chats/{chat_id}")
def delete_chat(chat_id: int):
    with connect() as conn:
        conn.execute("DELETE FROM chats WHERE id = ?", (chat_id,))
    return {"ok": True}


class NewMessage(BaseModel):
    # None = retry: answer the last user message again without adding a new one.
    content: str | None = Field(default=None, max_length=2000)
    # Talk chats: Sensei speaks first in an empty conversation.
    start: bool = False


def _sse(event: dict) -> str:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


@router.post("/chats/{chat_id}/messages", dependencies=[limits.limit("sensei"), usage.daily_cap("sensei")])
async def post_message(chat_id: int, body: NewMessage):
    content = body.content.strip() if body.content else None
    now = time.time()
    user_message = None

    with connect() as conn:
        chat = conn.execute("SELECT id, title, lesson_id, scenario FROM chats WHERE id = ?", (chat_id,)).fetchone()
        if chat is None:
            raise HTTPException(404, "chat not found")
        spoken = bool(chat["scenario"])
        if content:
            cur = conn.execute(
                "INSERT INTO chat_messages (chat_id, role, content, created_at) VALUES (?, 'user', ?, ?)",
                (chat_id, content, now),
            )
            user_message = _message_out(
                conn.execute("SELECT * FROM chat_messages WHERE id = ?", (cur.lastrowid,)).fetchone())
            if chat["title"] == "New chat" and not spoken:
                title = content if len(content) <= 40 else content[:39] + "…"
                conn.execute("UPDATE chats SET title = ? WHERE id = ?", (title, chat_id))
            conn.execute("UPDATE chats SET updated_at = ? WHERE id = ?", (now, chat_id))

        history = conn.execute(
            "SELECT role, content FROM chat_messages WHERE chat_id = ? ORDER BY id DESC LIMIT ?",
            (chat_id, HISTORY_LIMIT),
        ).fetchall()[::-1]
        opening = spoken and body.start and not history
        if not opening and (not history or history[-1]["role"] != "user"):
            raise HTTPException(400, "nothing to answer")
        past = [{"role": r["role"], "content": r["content"]} for r in history]
        feature = "talk" if spoken else "lesson" if chat["lesson_id"] else "chat"  # for the usage record
        reads_kana = tutor.reads_kana(conn)
        if spoken:
            messages = [{"role": "system", "content": talk.system_prompt(conn, chat["scenario"])}]
            # Sensei spoke first, so keep the opening note in front: the turns alternate as at the start.
            if past and past[0]["role"] == "assistant":
                past = talk.start_messages() + past
            messages += talk.start_messages() if opening else talk.with_reminder(past)
        else:
            system = tutor.system_prompt(conn)
            lesson = lessons.get(chat["lesson_id"]) if chat["lesson_id"] else None
            if lesson:
                system += lessons.tutor_brief(lesson)
            messages = [{"role": "system", "content": system}]
            messages += tutor.with_reminder(past)

    async def events():
        if user_message:
            yield _sse({"type": "user", "message": user_message})
        parts = []
        try:
            provider, model = await _current_llm()
            skip_main = _busy_until.get((provider.id, model), 0) > time.time()
            shown = 0

            async def visible_deltas(model_id: str):
                # The reply may end with a hidden mistake log; never stream that part.
                nonlocal shown
                async for piece in llm.stream_chat(provider, model_id, messages, feature):
                    parts.append(piece)
                    visible = tutor.visible_part("".join(parts))
                    if len(visible) > shown:
                        yield visible[shown:]
                        shown = len(visible)

            try:
                if skip_main:
                    raise llm.LLMError("recently overloaded", retryable=True)
                async for text in visible_deltas(model):
                    yield _sse({"type": "delta", "text": text})
            except llm.LLMError as err:
                # Free-tier models get overloaded; if nothing was shown yet,
                # quietly let the lighter fallback model answer instead.
                if parts or not err.retryable or not provider.fallback or model == provider.fallback:
                    raise
                if not skip_main:
                    _busy_until[(provider.id, model)] = time.time() + BUSY_COOLDOWN
                model = provider.fallback
                yield _sse({"type": "notice", "message": f"Main model busy, answering with {model}."})
                async for text in visible_deltas(model):
                    yield _sse({"type": "delta", "text": text})
            reply, corrections = tutor.split_corrections("".join(parts))
            if not spoken:  # a talk reply has its own format; the page adds its romaji itself
                reply = tutor.tidy(reply, reads_kana)
            if not reply:
                raise llm.LLMError(f"{provider.label} returned an empty reply. Try again.")
        except llm.LLMError as err:
            yield _sse({"type": "error", "message": str(err)})
            return

        learner_text = history[-1]["content"] if history else ""
        if not spoken and not corrections and tutor.asks_again(provider.id) and tutor.wrote_japanese(learner_text):
            # Fixes made in the reply but not logged: asked for once more, the list only. Whatever
            # goes wrong there, the reply is shown already and is saved; only its corrections are
            # missing, as before.
            try:
                answer = [p async for p in llm.stream_chat(provider, model, tutor.log_request(learner_text, reply),
                                                           "chat-log", json_only=True)]
                corrections = tutor.read_log("".join(answer))
            except llm.LLMError as err:
                log.info("corrections not asked again: %s", err)
            except Exception:
                log.exception("asking again for corrections failed")

        with connect() as conn:
            cur = conn.execute(
                """INSERT INTO chat_messages (chat_id, role, content, provider, model, created_at)
                   VALUES (?, 'assistant', ?, ?, ?, ?)""",
                (chat_id, reply, provider.id, model, time.time()),
            )
            conn.execute("UPDATE chats SET updated_at = ? WHERE id = ?", (time.time(), chat_id))
            # Only keep corrections of things the learner really wrote.
            corrections = [c for c in corrections if checks.appears_in(str(c.get("wrong", "")), learner_text)]
            corrections = deck_api.clean_mistakes(corrections)
            mistakes_saved = deck_api.save_mistakes(conn, chat_id, corrections, cur.lastrowid)
            row = conn.execute("SELECT * FROM chat_messages WHERE id = ?", (cur.lastrowid,)).fetchone()
        # The corrections go back too, for the page to show them under the reply as the reviews will ask them.
        yield _sse({"type": "done", "message": _message_out(row, spoken), "mistakes_saved": mistakes_saved,
                    "mistakes": corrections})

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache"})


class FuriganaRequest(BaseModel):
    text: str = Field(max_length=5000)


@router.post("/furigana")
def post_furigana(body: FuriganaRequest):
    return {"segments": furigana.annotate(body.text)}
