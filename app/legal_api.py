"""The privacy policy and terms of use (app/legal/*.md), public on the website so anyone can read
them before making an account.

    GET /api/legal/privacy
    GET /api/legal/terms     {"name", "markdown", "draft"}

The texts are Markdown so they can be reviewed and edited as files. Details only the operator
can give are marked "[TO FILL: ...]"; while any is left, `draft` is true and the page says the
text is a draft. Fill them in before the website opens to the public. "{site}" stands for the
website's address (the host of TUTOR_PUBLIC_URL, else of the request), so the texts need no
change when the domain does.
"""

from __future__ import annotations

import os
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Request

from .config import ROOT

router = APIRouter(prefix="/api/legal", tags=["legal"])

FOLDER = ROOT / "app" / "legal"
NAMES = ("privacy", "terms")
TO_FILL = "[TO FILL"


def text(name: str) -> str:
    return (FOLDER / f"{name}.md").read_text(encoding="utf-8")


SITE = "{site}"


def site(request: Request) -> str:
    return urlsplit(os.getenv("TUTOR_PUBLIC_URL", "")).hostname or request.url.hostname or "kotozuki.com"


@router.get("/{name}")
def legal(name: str, request: Request):
    if name not in NAMES:
        raise HTTPException(404, "No such page.")
    markdown = text(name).replace(SITE, site(request))
    return {"name": name, "markdown": markdown, "draft": TO_FILL in markdown}
