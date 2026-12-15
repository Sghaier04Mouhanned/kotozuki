"""Installing Kotozuki as an app: the manifest and its icons, the service worker and the offline
page it shows (app/static/manifest.webmanifest, sw.js, offline.html, icons/; served by app/main.py).

    python -m unittest
"""

import json
import re
import struct
import unittest
from unittest import mock

from tests.support import isolate

_TMP, _paths_on, _paths_off = isolate("install")

from fastapi.testclient import TestClient  # noqa: E402

from app import config, health_api  # noqa: E402
from app.config import STATIC_DIR  # noqa: E402
from app.main import app  # noqa: E402

SITE = "https://kotozuki.test"


def setUpModule():
    _paths_on()


def tearDownModule():
    _paths_off()


def png_size(path) -> tuple[int, int]:
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", path
    return struct.unpack(">II", data[16:24])


class Install(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(config, "CLOUD", True)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.visitor = TestClient(app, base_url=SITE)  # not signed in: installing comes first

    def test_the_manifest(self):
        r = self.visitor.get("/manifest.webmanifest")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers["content-type"], "application/manifest+json")
        m = r.json()
        self.assertEqual((m["start_url"], m["scope"], m["id"], m["display"]), ("/", "/", "/", "standalone"))
        self.assertEqual(m["short_name"], "Kotozuki")
        self.assertEqual(m["background_color"], m["theme_color"])
        for shortcut in m["shortcuts"]:
            self.assertRegex(shortcut["url"], r"^/#[a-z]+$")
        sizes = {(i["sizes"], i["purpose"]) for i in m["icons"]}
        self.assertTrue({("192x192", "any"), ("512x512", "any"), ("512x512", "maskable")} <= sizes)  # what browsers need

    def test_the_icons_are_the_sizes_they_say(self):
        icons = json.loads((STATIC_DIR / "manifest.webmanifest").read_text(encoding="utf-8"))["icons"]
        for icon in icons + [{"src": "/static/icons/apple-touch-icon.png", "sizes": "180x180"}]:
            path = STATIC_DIR / icon["src"].removeprefix("/static/")
            width, height = icon["sizes"].split("x")
            self.assertEqual(png_size(path), (int(width), int(height)), icon["src"])
            self.assertEqual(self.visitor.get(icon["src"]).status_code, 200)

    def test_every_page_offers_it(self):
        for path in ("/", "/words/n5", "/grammar/n5-01"):
            html = self.visitor.get(path).text
            self.assertIn('<link rel="manifest" href="/manifest.webmanifest">', html, path)
            self.assertIn('<link rel="apple-touch-icon" href="/static/icons/apple-touch-icon.png">', html, path)

    def test_the_service_worker(self):
        with mock.patch.object(health_api, "VERSION", "abc1234"):
            r = self.visitor.get("/sw.js")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.headers["content-type"].startswith("text/javascript"))
        self.assertEqual(r.headers["cache-control"], "no-cache")  # browsers look for a new one at every visit
        self.assertIn('const VERSION = "abc1234";', r.text)       # a new image refreshes the offline page
        self.assertNotIn("__VERSION__", r.text)
        # Page loads only, never the API (sign-in links, downloads): nothing else is ever served from a cache.
        self.assertIn('event.request.mode !== "navigate"', r.text)
        self.assertIn('url.pathname.startsWith("/api/")', r.text)
        offline = re.search(r'const OFFLINE = "([^"]+)"', r.text).group(1)
        self.assertEqual(self.visitor.get(offline).status_code, 200)

    def test_the_offline_page_needs_nothing_else(self):
        html = (STATIC_DIR / "offline.html").read_text(encoding="utf-8")
        self.assertEqual(re.findall(r'(?:src|href)="[^"#]', html), [])  # no files, fonts or other sites to fetch
        self.assertIn("<svg", html)                                      # the logo is inside
        self.assertIn("You're offline", html)


if __name__ == "__main__":
    unittest.main()
