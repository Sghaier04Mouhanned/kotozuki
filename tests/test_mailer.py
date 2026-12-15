"""Sending sign-in emails with Resend (app/mailer.py). No email leaves this computer: Resend's
answers are made up.

    python -m unittest
"""

import os
import time
import unittest
from unittest import mock

import httpx

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("mailer")

from fastapi.testclient import TestClient  # noqa: E402

from app import config, limits, mailer  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"
LINK = f"{SITE}/api/auth/verify?token=abc&x=<1>"


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


def answer(status: int, body: dict | None = None) -> httpx.Response:
    return httpx.Response(status, json=body or {}, request=httpx.Request("POST", mailer.RESEND_URL))


class Base(unittest.TestCase):
    key = "re_test_key"

    def setUp(self):
        env = {"TUTOR_PUBLIC_URL": SITE, "RESEND_API_KEY": self.key, "TUTOR_MAIL_FROM": ""}
        for patcher in (mock.patch.dict(os.environ, env), mock.patch.object(time, "sleep")):
            patcher.start()
            self.addCleanup(patcher.stop)

    def post(self, *answers):
        return mock.patch.object(mailer.httpx, "post", side_effect=list(answers))


class WithResend(Base):
    def test_the_email(self):
        with self.post(answer(200, {"id": "e1"})) as post, self.assertNoLogs("kotozuki.mail"):
            mailer.send_sign_in_link("learner@example.com", LINK, "042917")
        sent = post.call_args.kwargs
        self.assertEqual(post.call_args.args[0], "https://api.resend.com/emails")
        self.assertEqual(sent["headers"]["Authorization"], "Bearer re_test_key")
        message = sent["json"]
        self.assertEqual(message["from"], "Kotozuki <signin@kotozuki.test>")
        self.assertEqual(message["to"], ["learner@example.com"])
        self.assertIn(LINK, message["text"])
        self.assertIn("works once, for 15 minutes", message["text"])
        self.assertIn('href="https://kotozuki.test/api/auth/verify?token=abc&amp;x=&lt;1&gt;"', message["html"])
        self.assertNotIn("<1>", message["html"])
        self.assertIn("type this code in Kotozuki: 042 917", message["text"])  # for the installed app
        self.assertIn(">042 917</span>", message["html"])

    def test_a_chosen_sender(self):
        with mock.patch.dict(os.environ, {"TUTOR_MAIL_FROM": "Kotozuki <hello@kotozuki.test>"}), \
                self.post(answer(200)) as post:
            mailer.send_sign_in_link("learner@example.com", LINK)
        self.assertEqual(post.call_args.kwargs["json"]["from"], "Kotozuki <hello@kotozuki.test>")

    def test_busy_then_sent(self):
        with self.post(answer(503), answer(200)) as post:
            mailer.send_sign_in_link("learner@example.com", LINK)
        self.assertEqual(post.call_count, 2)

    def test_unreachable_twice(self):
        with self.post(httpx.ConnectError("no route"), httpx.ConnectError("no route")), \
                self.assertRaises(mailer.MailError), self.assertLogs("kotozuki.mail", "ERROR") as logs:
            mailer.send_sign_in_link("learner@example.com", LINK)
        self.assertNotIn("token", " ".join(logs.output))  # the link never reaches the log
        self.assertNotIn("learner@example.com", " ".join(logs.output))

    def test_a_refusal_is_not_retried(self):
        with self.post(answer(403, {"message": "The kotozuki.test domain is not verified."})) as post, \
                self.assertRaisesRegex(mailer.MailError, "not verified"), self.assertLogs("kotozuki.mail", "ERROR"):
            mailer.send_sign_in_link("learner@example.com", LINK)
        self.assertEqual(post.call_count, 1)

    def test_the_page_is_told_to_try_again(self):
        limits.LIMITER.reset()
        with mock.patch.object(config, "CLOUD", True), self.post(answer(500), answer(500)), \
                self.assertLogs("kotozuki.mail", "ERROR"):
            r = TestClient(app, base_url=SITE).post("/api/auth/request", json={"email": "learner@example.com"})
        self.assertEqual(r.status_code, 503)
        self.assertIn("try again in a few minutes", r.json()["detail"])


class WithoutResend(Base):
    key = ""

    def test_links_go_to_the_log(self):
        with mock.patch.object(mailer.httpx, "post") as post, self.assertLogs("kotozuki.mail", "WARNING") as logs:
            mailer.send_sign_in_link("learner@example.com", LINK)
        post.assert_not_called()
        self.assertIn(LINK, logs.output[0])


if __name__ == "__main__":
    unittest.main()
