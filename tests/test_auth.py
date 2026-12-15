"""Signing in to the website with an emailed link (app/auth_api.py, app/accounts.py).

    python -m unittest
"""

import os
import time
import unittest
from unittest import mock
from urllib.parse import parse_qs, urlsplit

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("auth")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, limits, mailer  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"
_patches = [mock.patch.object(config, "CLOUD", True), mock.patch.dict(os.environ, {"TUTOR_PUBLIC_URL": SITE})]


def setUpModule():
    _paths_on()
    for p in _patches:
        p.start()


def tearDownModule():
    for p in reversed(_patches):
        p.stop()
    _paths_off()


def browser() -> TestClient:
    # https, so the browser-like client keeps the Secure cookie; no redirects followed automatically.
    return TestClient(app, base_url=SITE, follow_redirects=False)


class SignIn(unittest.TestCase):
    def setUp(self):
        limits.LIMITER.reset()  # these tests ask for more links than one address may
        self.email = f"learner-{time.time_ns()}@example.com"
        self.sent = []
        patcher = mock.patch.object(mailer, "send_sign_in_link", lambda email, link, code=None: self.sent.append((email, link, code)))
        patcher.start()
        self.addCleanup(patcher.stop)

    def request_link(self, client: TestClient, email: str | None = None) -> str:
        r = client.post("/api/auth/request", json={"email": email or self.email})
        self.assertEqual(r.status_code, 200)
        return self.sent[-1][1] if self.sent else ""

    def test_full_sign_in_and_out(self):
        client = browser()
        self.assertFalse(client.get("/api/app").json()["signed_in"])
        link = self.request_link(client)
        self.assertTrue(link.startswith(f"{SITE}/api/auth/verify?token="))  # TUTOR_PUBLIC_URL, not the Host header

        r = client.get(urlsplit(link).path + "?" + urlsplit(link).query)
        self.assertEqual((r.status_code, r.headers["location"]), (303, "/?signin=done"))
        cookie = r.headers["set-cookie"].lower()
        for flag in ("kotozuki_session=", "httponly", "samesite=lax", "secure", "max-age=2592000", "path=/"):
            self.assertIn(flag, cookie)

        info = client.get("/api/app").json()
        self.assertEqual((info["signed_in"], info["email"]), (True, self.email))
        self.assertEqual(client.get("/api/plan").status_code, 200)

        token = client.cookies.get(accounts.SESSION_COOKIE)
        self.assertEqual(client.post("/api/auth/logout").status_code, 200)
        self.assertIsNone(accounts.user_for_session(token))  # the session is gone on the server too
        self.assertEqual(client.get("/api/plan").status_code, 401)

    def test_links_work_once_and_expire(self):
        client = browser()
        link = self.request_link(client)
        path = urlsplit(link).path + "?" + urlsplit(link).query
        self.assertEqual(client.get(path).headers["location"], "/?signin=done")
        again = browser().get(path)  # used already
        self.assertEqual(again.headers["location"], "/?signin=expired")
        self.assertNotIn("set-cookie", again.headers)

        link = self.request_link(client)
        token = parse_qs(urlsplit(link).query)["token"][0]
        with accounts.connect() as conn:
            conn.execute("UPDATE sign_in_links SET expires_at = ? WHERE token_hash = ?",
                         (time.time() - 1, accounts._hash(token)))
        self.assertEqual(browser().get(f"/api/auth/verify?token={token}").headers["location"], "/?signin=expired")
        for bad in ("", "nonsense"):
            self.assertEqual(browser().get(f"/api/auth/verify?token={bad}").headers["location"], "/?signin=expired")

    def test_same_account_for_the_same_address(self):
        first = browser()
        first.get(urlsplit(self.request_link(first)).path + "?" + urlsplit(self.sent[-1][1]).query)
        first.post("/api/kana/unlock", json={"script": "hiragana", "group": "a"})
        second = browser()  # another device, address typed in capitals
        link = self.request_link(second, self.email.upper())
        second.get(urlsplit(link).path + "?" + urlsplit(link).query)
        self.assertGreater(second.get("/api/kana/stats").json()["scripts"]["hiragana"]["unlocked"], 0)

    def test_answer_never_reveals_accounts_and_inboxes_are_not_flooded(self):
        client = browser()
        answers = {client.post("/api/auth/request", json={"email": self.email}).json()["message"]
                   for _ in range(accounts.LINKS_PER_HOUR + 3)}
        self.assertEqual(len(answers), 1)  # same answer every time
        self.assertEqual(len(self.sent), accounts.LINKS_PER_HOUR)  # but only 5 emails an hour
        self.assertEqual(client.post("/api/auth/request", json={"email": "not-an-address"}).status_code, 400)
        self.assertEqual(client.post("/api/auth/request", json={"email": "x" * 300 + "@a.b"}).status_code, 422)

    def test_tokens_are_stored_hashed(self):
        link = self.request_link(browser())
        token = parse_qs(urlsplit(link).query)["token"][0]
        with accounts.connect() as conn:
            stored = [r[0] for r in conn.execute("SELECT token_hash FROM sign_in_links")]
        self.assertNotIn(token, stored)
        self.assertIn(accounts._hash(token), stored)

    def test_link_shows_on_the_page_only_when_testing_on_this_computer(self):
        ask = lambda: browser().post("/api/auth/request", json={"email": f"t-{time.time_ns()}@example.com"}).json()
        with mock.patch("app.mailer.send_sign_in_link"):
            self.assertNotIn("link", ask())  # the real website: only the email has it
            with mock.patch.dict(os.environ, {"TUTOR_SIGNIN_LINK_ON_PAGE": "1"}):
                self.assertNotIn("link", ask())  # still a public address: never on the page
                with mock.patch.dict(os.environ, {"TUTOR_PUBLIC_URL": "http://127.0.0.1:8002"}):
                    self.assertTrue(ask()["link"].startswith("http://127.0.0.1:8002/api/auth/verify?token="))

    def code(self) -> str:
        return self.sent[-1][2]

    def type_code(self, client: TestClient, code: str, email: str | None = None):
        return client.post("/api/auth/code", json={"email": email or self.email, "code": code})

    def test_the_code_signs_in_instead_of_the_link(self):
        asked, app_on_a_phone = browser(), browser()  # the installed app keeps its own cookies
        link = self.request_link(asked)
        self.assertRegex(self.code(), r"^\d{6}$")
        r = self.type_code(app_on_a_phone, f"{self.code()[:3]} {self.code()[3:]}", self.email.upper())  # as written
        self.assertEqual(r.status_code, 200)
        self.assertIn("httponly", r.headers["set-cookie"].lower())
        self.assertEqual(app_on_a_phone.get("/api/app").json()["email"], self.email)
        self.assertEqual(self.type_code(browser(), self.code()).status_code, 400)  # once only
        r = browser().get(urlsplit(link).path + "?" + urlsplit(link).query)
        self.assertEqual(r.headers["location"], "/?signin=expired")  # and the link went with it

    def test_only_the_newest_code_and_a_few_tries(self):
        client = browser()
        self.request_link(client)
        first = self.code()
        self.request_link(client)
        if first != self.code():
            self.assertEqual(self.type_code(client, first).status_code, 400)  # an older email's code
        wrong = f"{(int(self.code()) + 1) % 10**6:06d}"
        for _ in range(accounts.CODE_ATTEMPTS - (first != self.code())):
            self.assertEqual(self.type_code(client, wrong).status_code, 400)
        self.assertEqual(self.type_code(client, self.code()).status_code, 400)  # too many wrong tries
        self.assertFalse(client.get("/api/app").json()["signed_in"])
        self.assertEqual(self.type_code(client, "123456", "nobody@example.com").status_code, 400)

    def test_codes_expire_and_are_stored_hashed(self):
        self.request_link(browser())
        with accounts.connect() as conn:
            self.assertNotIn(self.code(), [r[0] for r in conn.execute("SELECT code_hash FROM sign_in_links")])
            conn.execute("UPDATE sign_in_links SET expires_at = ? WHERE email = ?", (time.time() - 1, self.email))
        self.assertEqual(self.type_code(browser(), self.code()).status_code, 400)

    def test_guessing_is_limited_per_network(self):
        client = browser()
        codes = [self.type_code(client, "000000", f"g{i}-{time.time_ns()}@example.com").status_code for i in range(11)]
        self.assertEqual(codes[-1], 429)

    def test_local_edition_has_no_sign_in(self):
        with mock.patch.object(config, "CLOUD", False):
            local = TestClient(app, base_url="http://127.0.0.1:8000")
            self.assertEqual(local.post("/api/auth/request", json={"email": self.email}).status_code, 404)
            self.assertEqual(local.get("/api/auth/verify?token=x").status_code, 404)
            self.assertEqual(local.post("/api/auth/code", json={"email": self.email, "code": "1"}).status_code, 404)


if __name__ == "__main__":
    unittest.main()
