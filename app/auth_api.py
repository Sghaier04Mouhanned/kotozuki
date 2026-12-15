"""Signing in to the website with a link sent by email (no passwords).

    POST /api/auth/request  {"email"}   send a sign-in link; the answer never says whether the
                                        address has an account
    GET  /api/auth/verify?token=...     the link itself: starts a session, sets the cookie and
                                        goes to the app with ?signin=done, which shows the
                                        address now signed in (or back with ?signin=expired)
    POST /api/auth/code  {"email", "code"}  the email's 6-digit code instead of the link: for an
                                        installed app on an iPhone, whose cookies aren't the
                                        browser's the link opens in; starts a session the same way
    POST /api/auth/logout               ends the session and clears the cookie

The local edition has nothing to sign in to: these routes answer 404 there.
"""

from __future__ import annotations

import os
import re

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field

from urllib.parse import urlsplit

from . import accounts, config, limits, mailer

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Deliberately loose (the link proves the address); just enough to refuse obvious typos.
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
SENT = "If that address is right, a sign-in link is on its way. It works once, for 15 minutes."


def website_only() -> None:
    if not config.CLOUD:
        raise HTTPException(404, "Sign-in is only used on the website.")


def public_url(request: Request) -> str:
    """The site's address for links in emails: TUTOR_PUBLIC_URL (set it on a server, so a forged
    Host header can never end up in an email), else the address of this request."""
    return (os.getenv("TUTOR_PUBLIC_URL") or str(request.base_url)).rstrip("/")


def _secure_cookie() -> bool:
    # HTTPS-only cookie on the website; TUTOR_COOKIE_SECURE=0 for plain-HTTP testing.
    return os.getenv("TUTOR_COOKIE_SECURE", "1") != "0"


def _link_on_page() -> bool:
    """run-website.bat: trying the website on this computer, where no email is sent, the page
    shows the sign-in link itself. Only ever for a site whose public address is this computer."""
    host = urlsplit(os.getenv("TUTOR_PUBLIC_URL", "")).hostname
    return os.getenv("TUTOR_SIGNIN_LINK_ON_PAGE") == "1" and host in ("127.0.0.1", "localhost", "::1")


class SignInRequest(BaseModel):
    email: str = Field(max_length=254)


@router.post("/request", dependencies=[Depends(website_only), limits.limit("signin")])
def request_link(body: SignInRequest, request: Request):
    email = body.email.strip()
    if not _EMAIL.match(email):
        raise HTTPException(400, "That doesn't look like an email address.")
    created = accounts.create_sign_in_link(email)
    if not created:
        return {"ok": True, "message": SENT}
    token, code = created
    link = f"{public_url(request)}/api/auth/verify?token={token}"
    try:
        mailer.send_sign_in_link(email, link, code)
    except mailer.MailError:
        raise HTTPException(503, "We couldn't send the email just now. Please try again in a few minutes.") from None
    return {"ok": True, "message": SENT, **({"link": link, "code": code} if _link_on_page() else {})}


@router.get("/verify", dependencies=[Depends(website_only), limits.limit("signin-link")])
def verify(token: str = ""):
    user = accounts.redeem_sign_in_link(token[:100])
    if user is None:
        return RedirectResponse("/?signin=expired", status_code=303)
    return _start(RedirectResponse("/?signin=done", status_code=303), user)


def _start(response, user: int):
    """Sign this browser in: a new session in an HttpOnly cookie."""
    response.set_cookie(accounts.SESSION_COOKIE, accounts.start_session(user),
                        max_age=accounts.SESSION_DAYS * 86400, path="/",
                        httponly=True, samesite="lax", secure=_secure_cookie())
    return response


class CodeSignIn(BaseModel):
    email: str = Field(max_length=254)
    code: str = Field(max_length=20)


@router.post("/code", dependencies=[Depends(website_only), limits.limit("signin-code")])
def sign_in_with_code(body: CodeSignIn):
    user = accounts.redeem_sign_in_code(body.email, body.code)
    if user is None:
        raise HTTPException(400, "That code isn't right, or it has expired. Check the newest email, or send another.")
    return _start(JSONResponse({"ok": True}), user)


@router.post("/logout", dependencies=[Depends(website_only)])
def logout(request: Request):
    token = request.cookies.get(accounts.SESSION_COOKIE)
    if token:
        accounts.end_session(token)
    response = JSONResponse({"ok": True})
    response.delete_cookie(accounts.SESSION_COOKIE, path="/", httponly=True, samesite="lax",
                           secure=_secure_cookie())
    return response
