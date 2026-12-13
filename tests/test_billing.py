"""Paying for Plus with Polar (app/billing.py): the signed webhook, who has Plus, checkout, the
customer portal, and deleting an account with a subscription. Polar's answers are made up;
the webhooks are signed the way Polar signs them (Standard Webhooks).

    python -m unittest
"""

import base64
import hashlib
import hmac
import json
import os
import time
import unittest
from unittest import mock

import httpx

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("billing")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, billing, config, limits, membership  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"
KEY = b"0123456789abcdef0123456789abcdef"
SECRET = "whsec_" + base64.b64encode(KEY).decode()
SETTINGS = {"POLAR_ACCESS_TOKEN": "polar_oat_test", "POLAR_WEBHOOK_SECRET": SECRET, "POLAR_PRODUCT_MONTH": "prod-month",
            "POLAR_PRODUCT_YEAR": "prod-year", "TUTOR_PUBLIC_URL": SITE, "POLAR_SANDBOX": ""}


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


def answer(status: int, body: dict | None = None) -> httpx.Response:
    return httpx.Response(status, json=body if body is not None else {}, request=httpx.Request("POST", "https://api.polar.sh"))


class Base(unittest.TestCase):
    def setUp(self):
        limits.LIMITER.reset()
        for patcher in (mock.patch.object(config, "CLOUD", True), mock.patch.dict(os.environ, SETTINGS)):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.email = f"learner-{time.time_ns()}@example.com"
        self.user = accounts.find_or_create_user(self.email)
        self.client = TestClient(app, base_url=SITE)
        self.client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(self.user))
        self.n = 0

    def event(self, kind="subscription.active", status="active", sub=None, user=None, at="2026-12-13T10:00:00Z",
              key=KEY, stamp=None, event_id=None, **fields):
        self.n += 1
        body = json.dumps({"type": kind, "timestamp": at, "data": {
            "id": sub or f"sub-{self.user}", "status": status, "recurring_interval": "month", "cancel_at_period_end": False,
            "current_period_end": "2027-01-13T10:00:00Z", "ends_at": None,
            "customer": {"id": "cus-1", "external_id": str(user or self.user)}, **fields}}).encode()
        event_id = event_id or f"msg-{time.time_ns()}-{self.n}"
        stamp = str(int(time.time()) if stamp is None else stamp)
        signature = base64.b64encode(hmac.new(key, f"{event_id}.{stamp}.".encode() + body, hashlib.sha256).digest())
        return TestClient(app, base_url=SITE).post("/api/billing/webhook", content=body, headers={
            "webhook-id": event_id, "webhook-timestamp": stamp, "webhook-signature": f"v1,{signature.decode()}",
            "content-type": "application/json"})

    def plan(self):
        return membership.plan_of(self.user)


class Webhook(Base):
    def test_a_payment_gives_plus_and_the_end_takes_it_back(self):
        self.assertEqual(self.plan(), "free")
        self.assertEqual(self.event().status_code, 200)
        self.assertEqual(self.plan(), "plus")
        self.assertEqual(self.client.get("/api/account/allowance").json()["plan"], "plus")
        self.assertEqual(self.event("subscription.revoked", "canceled", at="2027-01-13T10:00:01Z").status_code, 200)
        self.assertEqual(self.plan(), "free")

    def test_cancelling_keeps_plus_until_the_end_of_the_period(self):
        self.event()
        self.event("subscription.canceled", "active", cancel_at_period_end=True, at="2026-12-20T00:00:00Z")
        self.assertEqual(self.plan(), "plus")
        paid = self.client.get("/api/account").json()["subscription"]
        self.assertEqual((paid["access"], paid["renews"], paid["period"]), (True, False, "month"))
        self.event("subscription.uncanceled", "active", cancel_at_period_end=False, at="2026-12-21T00:00:00Z")
        self.assertTrue(self.client.get("/api/account").json()["subscription"]["renews"])

    def test_an_older_event_arriving_late_changes_nothing(self):
        self.event("subscription.revoked", "canceled", at="2026-12-14T00:00:00Z")
        self.event("subscription.active", "active", at="2026-12-13T00:00:00Z")  # Polar doesn't promise the order
        self.assertEqual(self.plan(), "free")

    def test_retries_count_once(self):
        self.assertEqual(self.event(event_id="msg-same").json(), {"ok": True})
        self.assertEqual(self.event(event_id="msg-same").json(), {"ok": True, "duplicate": True})

    def test_signatures(self):
        self.assertEqual(self.event(key=b"someone else's key").status_code, 403)
        self.assertEqual(self.event(stamp=time.time() - 3600).status_code, 403)  # replayed an hour later
        self.assertEqual(self.plan(), "free")
        r = TestClient(app, base_url=SITE).post("/api/billing/webhook", content=b"{}")
        self.assertEqual(r.status_code, 403)

    def test_secrets_made_before_september_2026(self):
        with mock.patch.dict(os.environ, {"POLAR_WEBHOOK_SECRET": "whsec_old-style"}):
            self.assertEqual(self.event(key=b"whsec_old-style").status_code, 200)  # the whole string is the key
        self.assertEqual(self.plan(), "plus")

    def test_other_events_and_unknown_learners(self):
        self.assertEqual(self.event("order.paid").status_code, 202)
        self.assertEqual(self.event(user=999999).status_code, 200)  # deleted meanwhile: nothing to update
        self.assertEqual(self.plan(), "free")

    def test_plus_given_by_hand_stays_when_a_subscription_ends(self):
        membership.set_plan(self.email, "plus")
        self.event("subscription.revoked", "canceled")
        self.assertEqual(self.plan(), "plus")


class Checkout(Base):
    def test_opens_polars_checkout_for_this_learner(self):
        self.assertTrue(self.client.get("/api/account/allowance").json()["checkout"])
        with mock.patch.object(billing.httpx, "request", return_value=answer(201, {"url": "https://polar.sh/checkout/x"})) as call:
            r = self.client.post("/api/billing/checkout", json={"period": "year"})
        self.assertEqual(r.json(), {"url": "https://polar.sh/checkout/x"})
        method, url = call.call_args.args
        sent = call.call_args.kwargs
        self.assertEqual((method, url), ("POST", "https://api.polar.sh/v1/checkouts/"))
        self.assertEqual(sent["headers"]["Authorization"], "Bearer polar_oat_test")
        self.assertEqual(sent["headers"]["Polar-Version"], billing.API_VERSION)
        body = sent["json"]
        self.assertEqual(body["products"], ["prod-year"])
        self.assertEqual((body["external_customer_id"], body["customer_email"]), (str(self.user), self.email))
        self.assertEqual(body["success_url"], f"{SITE}/?checkout={{CHECKOUT_ID}}#account")

    def test_sandbox(self):
        with mock.patch.dict(os.environ, {"POLAR_SANDBOX": "1"}), \
                mock.patch.object(billing.httpx, "request", return_value=answer(201, {"url": "u"})) as call:
            self.client.post("/api/billing/checkout", json={"period": "month"})
        self.assertEqual(call.call_args.args[1], "https://sandbox-api.polar.sh/v1/checkouts/")

    def test_refusals(self):
        self.assertEqual(self.client.post("/api/billing/checkout", json={"period": "week"}).status_code, 400)
        with mock.patch.object(billing.httpx, "request", side_effect=httpx.ConnectError("down")), \
                self.assertLogs("kotozuki.billing", "ERROR"):
            self.assertEqual(self.client.post("/api/billing/checkout", json={"period": "month"}).status_code, 503)
        self.event()
        self.assertEqual(self.client.post("/api/billing/checkout", json={"period": "month"}).status_code, 409)
        signed_out = TestClient(app, base_url=SITE)
        self.assertEqual(signed_out.post("/api/billing/checkout", json={"period": "month"}).status_code, 401)

    def test_not_on_sale_until_set_up(self):
        with mock.patch.dict(os.environ, {"POLAR_ACCESS_TOKEN": ""}):
            self.assertFalse(self.client.get("/api/account/allowance").json()["checkout"])
            self.assertFalse(TestClient(app, base_url=SITE).get("/api/welcome").json()["checkout"])
            self.assertEqual(self.client.post("/api/billing/checkout", json={"period": "month"}).status_code, 503)


class Portal(Base):
    def test_manage_the_subscription_at_polar(self):
        self.assertEqual(self.client.post("/api/billing/portal").status_code, 404)
        self.event()
        with mock.patch.object(billing.httpx, "request",
                               return_value=answer(201, {"customer_portal_url": "https://polar.sh/portal/x"})) as call:
            r = self.client.post("/api/billing/portal")
        self.assertEqual(r.json(), {"url": "https://polar.sh/portal/x"})
        self.assertEqual(call.call_args.args[1], "https://api.polar.sh/v1/customer-sessions/")
        self.assertEqual(call.call_args.kwargs["json"]["external_customer_id"], str(self.user))


class DeletingTheAccount(Base):
    def delete(self):
        return self.client.post("/api/account/delete", json={"email": self.email})

    def test_the_subscription_is_revoked_first(self):
        self.event()
        with mock.patch.object(billing.httpx, "request", return_value=answer(200, {"id": "sub-1"})) as call:
            self.assertEqual(self.delete().status_code, 200)
        self.assertEqual(call.call_args.args, ("DELETE", f"https://api.polar.sh/v1/subscriptions/sub-{self.user}"))
        self.assertIsNone(accounts.email_of(self.user))

    def test_nothing_is_deleted_when_polar_cant_revoke_it(self):
        self.event()
        with mock.patch.object(billing.httpx, "request", return_value=answer(500)):
            r = self.delete()
        self.assertEqual(r.status_code, 503)
        self.assertIn("nothing was deleted", r.json()["detail"])
        self.assertEqual(accounts.email_of(self.user), self.email)

    def test_already_revoked_at_polar(self):
        self.event()
        with mock.patch.object(billing.httpx, "request", return_value=answer(403, {"error": "AlreadyCanceledSubscription"})):
            self.assertEqual(self.delete().status_code, 200)

    def test_ended_subscriptions_need_no_call(self):
        self.event("subscription.revoked", "canceled")
        with mock.patch.object(billing.httpx, "request") as call:
            self.assertEqual(self.delete().status_code, 200)
        call.assert_not_called()


if __name__ == "__main__":
    unittest.main()
