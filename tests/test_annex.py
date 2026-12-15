"""The technical annex (docs/TECHNICAL_ANNEX.md) against the code: every route documented, every
file it names present, one version everywhere. Contributors read it, so it must not drift.

    python -m unittest
"""

import re
import unittest
from pathlib import Path

import tests.support  # noqa: F401  (test settings before the app is imported)

from fastapi.routing import APIRoute  # noqa: E402

from app.main import app  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
ANNEX = (ROOT / "docs" / "TECHNICAL_ANNEX.md").read_text(encoding="utf-8")
RUNTIME_FILES = {"deploy/.deployed"}  # written on the server, never in the repository


def same_shape(path: str) -> str:
    """/api/kanji/{char} and /api/kanji/{kanji} are the same route."""
    return re.sub(r"\{[^}]+\}", "{}", path.split("?")[0])


def routes(items):
    for route in items:
        if hasattr(route, "original_router"):  # an included router
            yield from routes(route.original_router.routes)
        else:
            yield route


class Annex(unittest.TestCase):
    def test_every_api_route_is_in_the_endpoint_summary(self):
        in_code = {(method, same_shape(r.path)) for r in routes(app.routes)
                   if isinstance(r, APIRoute) and r.path.startswith("/api/") for method in r.methods - {"HEAD"}}
        summary = ANNEX[ANNEX.index("### 6.3 Endpoint summary"):ANNEX.index("### 6.4 ")]
        in_annex = set()
        for row in re.finditer(r"^\| ((?:GET|POST|PUT|PATCH|DELETE)(?:, (?:GET|POST|PUT|PATCH|DELETE))*) \| `([^`]+)`", summary, re.M):
            in_annex |= {(method, same_shape(row.group(2))) for method in row.group(1).split(", ")}
        self.assertEqual(sorted(in_code - in_annex), [], "routes missing from Article 6.3")
        self.assertEqual(sorted(in_annex - in_code), [], "Article 6.3 lists routes that don't exist")
        self.assertIn(f"list all {len(in_code)} API routes", summary)

    def test_every_page_route_is_in_the_url_space(self):
        url_space = ANNEX[ANNEX.index("### 2.4 "):ANNEX.index("### 2.5 ")]
        for route in routes(app.routes):
            path = getattr(route, "path", "")
            if path.startswith("/") and not path.startswith(("/api/", "/docs", "/redoc", "/openapi")):
                first = "/" + path.strip("/").split("/")[0]
                self.assertIn(f"`{first}", url_space, path)

    def test_every_file_it_names_exists(self):
        named = set(re.findall(r"`((?:app|tests|deploy|docs)/[^`\s]+)`", ANNEX))
        for name in sorted(named - RUNTIME_FILES):
            if not re.search(r"[<{*…]", name):  # patterns such as users/<id>.db
                self.assertTrue((ROOT / name.split("::")[0]).exists(), name)

    def test_one_version_everywhere(self):
        cover = re.search(r"\| \*\*Document version\*\* \| ([\d.]+) \|", ANNEX).group(1)
        history = re.findall(r"^\| (\d+\.\d+) \| \d{4}-\d\d-\d\d \|", ANNEX, re.M)
        footer = re.search(r'FOOTER_LEFT = "Version ([\d.]+) ',
                           (ROOT / "docs" / "tools" / "build_annex.py").read_text(encoding="utf-8")).group(1)
        self.assertEqual(cover, history[-1])
        self.assertEqual(cover, footer)


if __name__ == "__main__":
    unittest.main()
