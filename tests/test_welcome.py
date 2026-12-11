"""The landing page's data (app/welcome_api.py): public on the website, and the plans and prices it
shows are the ones the app enforces (app/membership.py).

    python -m unittest
"""

import time
import unittest
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("welcome")

from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, config, lessons, membership  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


class Website(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(config, "CLOUD", True)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_visitors_see_it_without_signing_in(self):
        visitor = TestClient(app, base_url=SITE)
        r = visitor.get("/api/welcome")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["counts"]["lessons"], len(lessons.LESSONS))
        self.assertGreater(data["counts"]["words"], 1000)
        self.assertEqual(data["plans"], membership.PLANS)  # the page can't promise other limits
        self.assertTrue(data["source"].startswith("https://github.com/"))
        self.assertEqual(visitor.get("/api/lessons").status_code, 401)  # the rest still needs an account

    def test_prices(self):
        plus = TestClient(app, base_url=SITE).get("/api/welcome").json()["prices"]["plus"]
        self.assertEqual((plus["currency"], plus["month"], plus["year"]), ("USD", 9, 90))
        self.assertLess(plus["year"], plus["month"] * 12)  # a year costs less than twelve months

    def test_the_upgrade_card_gets_the_price_too(self):
        client = TestClient(app, base_url=SITE)
        user = accounts.find_or_create_user(f"learner-{time.time_ns()}@example.com")
        client.cookies.set(accounts.SESSION_COOKIE, accounts.start_session(user))
        self.assertEqual(client.get("/api/account/allowance").json()["prices"], membership.PRICES)


class LocalApp(unittest.TestCase):
    def test_harmless_in_the_local_app(self):
        self.assertEqual(TestClient(app, base_url="http://127.0.0.1:8000").get("/api/welcome").status_code, 200)


if __name__ == "__main__":
    unittest.main()
