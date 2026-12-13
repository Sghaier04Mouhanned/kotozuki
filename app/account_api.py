"""The website's account page: who is signed in, their plan, other devices, and deleting the account.

    GET  /api/account                  address, account age, plan, subscription, other signed-in
                                       devices, data size
    GET  /api/account/allowance        the plan and what is used and left of today's AI allowance,
                                       prices, and whether Plus can be bought (checkout)
    POST /api/account/sign-out-others  end every session but this one
    POST /api/account/delete {email}   delete the account and all its data, after the learner
                                       types their own address to confirm; a Plus subscription
                                       is revoked at Polar first

Downloading the data is GET /api/backup/download (the learner's whole database file). The
local edition has no accounts: these routes answer 404 there.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import accounts, billing, edition, membership, usage
from .auth_api import _secure_cookie, website_only

router = APIRouter(prefix="/api/account", tags=["account"], dependencies=[Depends(website_only)])


def _signed_in(request: Request) -> tuple[int, str | None]:
    user = edition.current_user()
    if user is None:  # the middleware answers 401 first; this is a safety net
        raise HTTPException(401, "Sign in to continue.")
    return user, request.cookies.get(accounts.SESSION_COOKIE)


@router.get("")
def account(request: Request):
    user, token = _signed_in(request)
    info = accounts.account_info(user, token)
    if info is None:
        raise HTTPException(401, "Sign in to continue.")
    path = accounts.database_for(user)
    return {**info, "plan": membership.plan_of(user), "given_plan": membership.given_plan(user),
            "subscription": billing.summary(user), "data_size": path.stat().st_size if path.exists() else 0}


@router.get("/allowance")
def allowance(request: Request):
    user, _token = _signed_in(request)
    return {**usage.allowance(user), "plans": membership.PLANS, "prices": membership.PRICES,
            "checkout": billing.enabled()}


@router.post("/sign-out-others")
def sign_out_others(request: Request):
    user, token = _signed_in(request)
    return {"ended": accounts.end_other_sessions(user, token)}


class DeleteRequest(BaseModel):
    email: str = Field(max_length=254)


@router.post("/delete")
def delete_account(body: DeleteRequest, request: Request):
    user, _token = _signed_in(request)
    if body.email.strip().lower() != (accounts.email_of(user) or "").lower():
        raise HTTPException(400, "Type the address you signed in with to confirm.")
    try:
        billing.revoke_all(user)  # never charged again for an account that is gone
    except billing.BillingError:
        raise HTTPException(503, "We couldn't cancel your Plus subscription just now, so nothing was deleted. "
                                 "Please try again in a few minutes.") from None
    accounts.delete_user(user)
    response = JSONResponse({"ok": True})
    response.delete_cookie(accounts.SESSION_COOKIE, path="/", httponly=True, samesite="lax",
                           secure=_secure_cookie())
    return response
