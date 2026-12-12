"""The website's JSON logs (app/logs.py) and error tracking (app/errors.py).

    python -m unittest
"""

import json
import logging
import os
import re
import time
import unittest
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("logs")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import config, errors, legal_api, logs  # noqa: E402

SITE = "https://kotozuki.test"


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


def boom():
    raise RuntimeError("the dictionary file is broken")


def small_app() -> FastAPI:
    """An app with the access log, like the website's, and routes that work or fail."""
    app = FastAPI()

    @app.get("/api/words")
    def words(q: str = ""):
        return {"q": q}

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.get("/api/broken")
    def broken():
        boom()

    app.add_middleware(logs.AccessLog)
    return app


class Base(unittest.TestCase):
    def setUp(self):
        self.data = _TMP / self.id().rsplit(".", 1)[-1]
        self.data.mkdir()
        for patcher in (mock.patch.object(config, "DATA_DIR", self.data), mock.patch.object(errors, "_start")):
            self.started = patcher.start()
            self.addCleanup(patcher.stop)
        # The website's set-up, on a logger of our own so the test run's logging is untouched.
        self.lines = []
        capture = logging.Handler()
        capture.emit = lambda record: self.lines.append(json.loads(logs.JsonFormatter().format(record)))
        for name in ("kotozuki.access", "kotozuki.test"):
            logger = logging.getLogger(name)
            logger.addHandler(errors.Recorder())
            logger.addHandler(capture)
            logger.propagate = False
            logger.setLevel(logging.INFO)
            self.addCleanup(setattr, logger, "handlers", [])
            self.addCleanup(setattr, logger, "propagate", True)


class AccessLines(Base):
    def test_one_json_line_per_request_without_the_query(self):
        client = TestClient(small_app(), base_url=SITE)
        client.get("/api/words?q=secret-token", headers={"User-Agent": "TestBrowser/1.0"})
        line = self.lines[-1]
        self.assertEqual((line["level"], line["logger"], line["method"], line["path"], line["status"]),
                         ("info", "kotozuki.access", "GET", "/api/words", 200))
        self.assertEqual(line["ua"], "TestBrowser/1.0")
        self.assertIn("ip", line)
        self.assertRegex(line["time"], r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$")
        self.assertNotIn("secret-token", json.dumps(self.lines))

    def test_dockers_health_checks_are_left_out(self):
        TestClient(small_app(), base_url=SITE).get("/api/health")
        self.assertEqual(self.lines, [])

    def test_an_unhandled_error_is_recorded_once_with_its_request(self):
        client = TestClient(small_app(), base_url=SITE, raise_server_exceptions=False)
        self.assertEqual(client.get("/api/broken").status_code, 500)
        error, access = self.lines[-2], self.lines[-1]
        self.assertEqual((error["level"], access["status"], access["level"]), ("error", 500, "warning"))
        self.assertIn("RuntimeError: the dictionary file is broken", error["exception"])
        # uvicorn logs the same exception again; it isn't counted twice
        try:
            boom()
        except RuntimeError as err:
            err.kotozuki_recorded = True
            logging.getLogger("kotozuki.test").error("Exception in ASGI application", exc_info=True)
        report = errors.show(error["error_id"])
        self.assertIn("RuntimeError at tests/test_logs.py", report)
        self.assertIn("Request: GET /api/broken", report)
        self.assertIn("Seen 1 time(s)", report)


class Tracking(Base):
    def fail(self, times=1, message="Gemini answered 503"):
        for _ in range(times):
            logging.getLogger("kotozuki.test").error(message)

    def test_the_same_error_is_grouped(self):
        self.fail(3)
        try:
            boom()
        except RuntimeError:
            logging.getLogger("kotozuki.test").exception("Story failed")
        text = errors.report()
        self.assertRegex(text, r"#\d+  3x .*\n     logged: Gemini answered 503\n     at tests/test_logs.py:\d+ in fail")
        self.assertIn("1x", text)
        self.assertEqual(errors.recent(), 2)

    def test_reports_go_after_30_days(self):
        self.fail()
        later = time.time() + (errors.KEEP_DAYS + 1) * 86400
        with mock.patch.object(errors.time, "time", return_value=later):
            self.assertEqual(errors.prune(), 1)
        self.assertEqual(errors.recent(24 * 365), 0)

    def test_alerts_once_a_day_per_error(self):
        with mock.patch.dict(os.environ, {"ERROR_ALERT_EMAIL": "me@example.com"}):
            self.fail(5)
            self.assertEqual(self.started.call_count, 1)
            with mock.patch.object(errors.time, "time", return_value=time.time() + 25 * 3600):
                self.fail()
        self.assertEqual(self.started.call_count, 2)

    def test_no_alerts_without_an_address(self):
        with mock.patch.dict(os.environ, {"ERROR_ALERT_EMAIL": ""}):
            self.fail()
        self.started.assert_not_called()

    def test_the_alert_email(self):
        with mock.patch.dict(os.environ, {"ERROR_ALERT_EMAIL": "me@example.com"}):
            self.fail(message="Resend didn't send a sign-in email: 403")
            error_id = self.started.call_args.args[1]
            with mock.patch("app.mailer.send_alert") as send:
                errors._alert(error_id)
        to, subject, text = send.call_args.args
        self.assertEqual(to, "me@example.com")
        self.assertIn("Kotozuki error: logged at tests/test_logs.py", subject)
        self.assertIn("python -m app.errors --show", text)

    def test_a_broken_store_never_breaks_the_app(self):
        with mock.patch.object(errors, "_connect", side_effect=OSError("disk full")):
            self.fail()  # no exception


class WhatThePolicySays(unittest.TestCase):
    def test_logs_and_error_reports_last_at_most_30_days(self):
        privacy = " ".join(legal_api.text("privacy").split())
        self.assertIn("Logs are deleted after at most 30 days", privacy)
        self.assertIn(f"technical details, which can include part of what was being processed) to fix it, "
                      f"for at most {errors.KEEP_DAYS} days", privacy)
        setup = (config.ROOT / "deploy" / "setup-server.sh").read_text(encoding="utf-8")
        days = int(re.search(r"MaxRetentionSec=(\d+)day", setup).group(1))
        self.assertLess(days + 1, 31)  # plus at most one day for the file being written (MaxFileSec)
        self.assertIn("MaxFileSec=1day", setup)
        self.assertIn('"log-driver": "journald"', setup)
        self.assertIn("ForwardToSyslog=no", setup)


if __name__ == "__main__":
    unittest.main()
