"""The privacy policy and terms of use (app/legal/*.md), public on the website so anyone can read
them before making an account.

    GET /api/legal/privacy
    GET /api/legal/terms     {"name", "markdown", "draft"}

The texts are Markdown so they can be reviewed and edited as files. Details only the operator
can give are marked "[TO FILL: ...]"; while any is left, `draft` is true and the page says the
text is a draft. Fill them in before the website opens to the public.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from .config import ROOT

router = APIRouter(prefix="/api/legal", tags=["legal"])

FOLDER = ROOT / "app" / "legal"
NAMES = ("privacy", "terms")
TO_FILL = "[TO FILL"


def text(name: str) -> str:
    return (FOLDER / f"{name}.md").read_text(encoding="utf-8")


@router.get("/{name}")
def legal(name: str):
    if name not in NAMES:
        raise HTTPException(404, "No such page.")
    markdown = text(name)
    return {"name": name, "markdown": markdown, "draft": TO_FILL in markdown}
