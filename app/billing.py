"""Paying for Plus on the website, with Polar (https://polar.sh) as the merchant of record: Polar
takes the payment and the sales tax, and tells us through a webhook which learner has paid.

    POST /api/billing/checkout {period}   a Polar checkout for Plus, monthly or yearly: {url}
    POST /api/billing/portal              Polar's customer portal (cancel, renew, card, invoices): {url}
    POST /api/billing/webhook             Polar's events, signed (Standard Webhooks); public

A learner has Plus while one of their subscriptions is active (or trialing, or past due while
Polar retries the payment), or when you gave it with `python -m app.membership plus EMAIL`.
Subscriptions are linked to learners by their user id (Polar's "external customer id"), never by
address. Cancelling keeps Plus until the end of the period paid for; deleting the account revokes
the subscription at Polar first (account_api.py).

Settings, in .env (docs/DEPLOY.md):
    POLAR_ACCESS_TOKEN      an organization access token (checkouts, customer sessions, subscriptions)
    POLAR_WEBHOOK_SECRET    the webhook endpoint's secret (whsec_...)
    POLAR_PRODUCT_MONTH     the Plus products' ids: they must cost what membership.PRICES says
    POLAR_PRODUCT_YEAR
    POLAR_SANDBOX=1         use Polar's sandbox (test cards, no real money)
    POLAR_API_URL           tests only: another address for Polar's API
Until all four are set, the page says Plus is coming soon.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import json
import logging
import os
import time
from datetime import datetime

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from . import accounts, edition
from .auth_api import public_url, website_only

log = logging.getLogger("kotozuki.billing")
router = APIRouter(prefix="/api/billing", tags=["billing"], dependencies=[Depends(website_only)])

API_VERSION = "2026-10"         # Polar's dated API version: payloads and fields as of this one
ACCESS = {"active", "trialing", "past_due"}  # past due: Polar is still retrying the payment
TOLERANCE_SECONDS = 300         # a signed webhook older or newer than this is refused
KEEP_EVENT_IDS_DAYS = 30        # long enough to spot Polar's retries (it gives up within a day)
TIMEOUT = 15

class BillingError(Exception):
    """Polar couldn't be reached or refused; the learner should try again later."""


def enabled() -> bool:
    return all(os.getenv(name) for name in ("POLAR_ACCESS_TOKEN", "POLAR_WEBHOOK_SECRET",
                                            "POLAR_PRODUCT_MONTH", "POLAR_PRODUCT_YEAR"))


def _api() -> str:
    if os.getenv("POLAR_API_URL"):  # tests only: a stand-in for Polar
        return os.environ["POLAR_API_URL"].rstrip("/")
    return "https://sandbox-api.polar.sh/v1" if os.getenv("POLAR_SANDBOX") == "1" else "https://api.polar.sh/v1"


def _call(method: str, path: str, body: dict | None = None) -> dict:
    try:
        response = httpx.request(method, _api() + path, json=body, timeout=TIMEOUT,
                                 headers={"Authorization": f"Bearer {os.getenv('POLAR_ACCESS_TOKEN', '')}",
                                          "Polar-Version": API_VERSION})
    except httpx.HTTPError as err:
        log.error("Polar couldn't be reached: %s %s: %s", method, path.split("/")[1], type(err).__name__)
        raise BillingError("connection") from None
    if not response.is_success:
        try:
            detail = response.json()
        except ValueError:
            detail = {}
        error = BillingError(f"{response.status_code} {detail.get('error', '')}".strip())
        error.status, error.kind = response.status_code, detail.get("error", "")
        raise error
    return response.json() if response.content else {}


# --- Who has Plus ------------------------------------------------------------------------------

def subscriptions_of(user_id: int) -> list[dict]:
    with accounts.connect() as conn:
        rows = conn.execute("SELECT * FROM subscriptions WHERE user_id = ? ORDER BY updated_at DESC",
                            (user_id,)).fetchall()
    return [dict(row) for row in rows]


def has_access(user_id: int) -> bool:
    return any(s["status"] in ACCESS for s in subscriptions_of(user_id))


def summary(user_id: int) -> dict | None:
    """What the account page shows: the subscription that gives Plus, else the latest one."""
    subs = subscriptions_of(user_id)
    if not subs:
        return None
    current = next((s for s in subs if s["status"] in ACCESS), subs[0])
    return {"status": current["status"], "period": current["period"], "access": current["status"] in ACCESS,
            "renews": bool(current["status"] in ACCESS and not current["cancel_at_period_end"]),
            "period_end": current["current_period_end"], "ends_at": current["ends_at"]}


# --- The webhook -------------------------------------------------------------------------------

def _keys(secret: str) -> list[bytes]:
    """Polar's secrets made since September 2026 follow Standard Webhooks (whsec_ + base64 of the
    key); older ones use the whole string's bytes as the key. Both are tried, as Polar's SDK does."""
    keys = [secret.encode()]
    if secret.startswith("whsec_"):
        try:
            keys.insert(0, base64.b64decode(secret[len("whsec_"):], validate=True))
        except (binascii.Error, ValueError):
            pass
    return keys


def verify(body: bytes, headers, now: float | None = None) -> bool:
    msg_id, stamp, signatures = (headers.get(h) for h in ("webhook-id", "webhook-timestamp", "webhook-signature"))
    secret = os.getenv("POLAR_WEBHOOK_SECRET", "")
    if not (msg_id and stamp and signatures and secret):
        return False
    try:
        if abs((time.time() if now is None else now) - int(stamp)) > TOLERANCE_SECONDS:
            return False
    except ValueError:
        return False
    signed = f"{msg_id}.{stamp}.".encode() + body
    expected = [base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest()) for key in _keys(secret)]
    for part in signatures.split():
        version, _, signature = part.partition(",")
        if version == "v1" and any(hmac.compare_digest(signature.encode(), e) for e in expected):
            return True
    return False


def _time(value) -> float | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def _store(data: dict, at: float) -> str:
    """Save a subscription from an event; returns what happened, for the log."""
    customer = data.get("customer") or {}
    owner = customer.get("external_id") or (data.get("metadata") or {}).get("user_id")
    try:
        user_id = int(owner)
    except (TypeError, ValueError):
        return "no learner id"
    period = {"month": "month", "year": "year"}.get(data.get("recurring_interval"))
    row = (data["id"], user_id, data["status"], period, _time(data.get("current_period_end")),
           int(bool(data.get("cancel_at_period_end"))), _time(data.get("ends_at")), at)
    with accounts.connect() as conn:
        if not conn.execute("SELECT 1 FROM users WHERE id = ?", (user_id,)).fetchone():
            return "learner deleted"
        conn.execute("""INSERT INTO subscriptions (id, user_id, status, period, current_period_end,
                                                   cancel_at_period_end, ends_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT (id) DO UPDATE SET
                            status = excluded.status, period = excluded.period,
                            current_period_end = excluded.current_period_end,
                            cancel_at_period_end = excluded.cancel_at_period_end,
                            ends_at = excluded.ends_at, updated_at = excluded.updated_at
                        WHERE excluded.updated_at >= subscriptions.updated_at""", row)
    return f"learner {user_id}: {data['status']}"


def _first_time(event_id: str) -> bool:
    now = time.time()
    with accounts.connect() as conn:
        conn.execute("DELETE FROM billing_events WHERE received_at < ?", (now - KEEP_EVENT_IDS_DAYS * 86400,))
        return conn.execute("INSERT OR IGNORE INTO billing_events (id, received_at) VALUES (?, ?)",
                            (event_id, now)).rowcount == 1


@router.post("/webhook")
async def webhook(request: Request):
    body = await request.body()
    if not verify(body, request.headers):
        return JSONResponse({"detail": "Bad signature."}, status_code=403)
    try:
        event = json.loads(body)
        kind, data = str(event["type"]), event["data"]
    except (ValueError, KeyError, TypeError):
        return JSONResponse({"detail": "Not an event."}, status_code=400)
    if not kind.startswith("subscription."):
        return JSONResponse({"ok": True, "ignored": kind}, status_code=202)
    if not _first_time(request.headers["webhook-id"]):
        return {"ok": True, "duplicate": True}
    at = _time(event.get("timestamp")) or _time(data.get("modified_at")) or time.time()
    try:
        outcome = _store(data, at)
    except (KeyError, TypeError):
        return JSONResponse({"detail": "Not a subscription."}, status_code=400)
    log.info("Polar %s: %s", kind, outcome)
    return {"ok": True}


# --- Checkout, portal, and deleting an account -------------------------------------------------

def _learner() -> int:
    user = edition.current_user()
    if user is None:
        raise HTTPException(401, "Sign in to continue.")
    if not enabled():
        raise HTTPException(503, "Plus isn't on sale yet.")
    return user


class CheckoutRequest(BaseModel):
    period: str = "month"


@router.post("/checkout")
def checkout(body: CheckoutRequest, request: Request):
    user = _learner()
    product = {"month": os.getenv("POLAR_PRODUCT_MONTH"), "year": os.getenv("POLAR_PRODUCT_YEAR")}.get(body.period)
    if not product:
        raise HTTPException(400, "Choose monthly or yearly.")
    if has_access(user):
        raise HTTPException(409, "You already have Plus. You can manage it from your account page.")
    site = public_url(request)
    try:
        session = _call("POST", "/checkouts/", {
            "products": [product], "customer_email": accounts.email_of(user),
            "external_customer_id": str(user), "metadata": {"user_id": str(user)},
            "success_url": f"{site}/?checkout={{CHECKOUT_ID}}#account", "return_url": f"{site}/#account"})
    except BillingError:
        raise HTTPException(503, "The payment page isn't available just now. Please try again in a few minutes.") from None
    return {"url": session["url"]}


@router.post("/portal")
def portal(request: Request):
    user = _learner()
    if not subscriptions_of(user):
        raise HTTPException(404, "You haven't subscribed to Plus.")
    try:
        session = _call("POST", "/customer-sessions/", {"external_customer_id": str(user),
                                                        "return_url": f"{public_url(request)}/#account"})
    except BillingError:
        raise HTTPException(503, "Your subscription page isn't available just now. Please try again in a few minutes.") from None
    return {"url": session["customer_portal_url"]}


def revoke_all(user_id: int) -> int:
    """Before an account is deleted: end its live subscriptions at Polar now, so it is never
    charged again. Raises BillingError when one couldn't be ended (then nothing is deleted)."""
    live = [s for s in subscriptions_of(user_id) if s["status"] not in ("canceled", "incomplete_expired")]
    if live and not os.getenv("POLAR_ACCESS_TOKEN"):
        raise BillingError("no access token")
    for sub in live:
        try:
            _call("DELETE", f"/subscriptions/{sub['id']}")
        except BillingError as err:
            if getattr(err, "status", None) not in (403, 404):  # 403: already revoked; 404: gone at Polar
                raise
        log.info("Revoked a subscription of learner %s before deleting the account", user_id)
    return len(live)
