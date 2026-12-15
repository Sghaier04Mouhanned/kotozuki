"""The app icons for installing Kotozuki (app/static/icons/), drawn from app/static/logo.svg.

    python docs/tools/make_icons.py

Browsers draw the logo (gradients, the crescent's mask), so a headless Chrome or Edge renders it:
set CHROME to its path if it isn't found.

- icon-192.png, icon-512.png: the logo as it is (rounded square, transparent corners).
- maskable-512.png: Android crops icons to its own shape (circle, squircle...), so the sky fills
  the whole square and the moon and star are shrunk into the middle 80%, the part never cropped.
- apple-touch-icon.png (180): iPhones and iPads round the corners themselves and show
  transparency as black, so the sky fills the square here too.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOGO = ROOT / "app" / "static" / "logo.svg"
OUT = ROOT / "app" / "static" / "icons"
BROWSERS = [os.getenv("CHROME", ""), "chrome", "chromium", "google-chrome", "msedge",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]


def browser() -> str:
    for candidate in BROWSERS:
        found = candidate and (shutil.which(candidate) or (Path(candidate).exists() and candidate))
        if found:
            return found
    raise SystemExit("No Chrome or Edge found: set CHROME to its path.")


def full_bleed(svg: str, scale: float) -> str:
    """The sky as a plain square, with the moon and star scaled about the centre."""
    svg = svg.replace('rx="15" ', "")
    shapes = re.search(r'(<circle cx="29".*)</svg>', svg, re.S).group(1)
    offset = 32 * (1 - scale)
    return svg.replace(shapes, f'<g transform="translate({offset:g} {offset:g}) scale({scale:g})">{shapes}</g>\n')


def render(svg: str, size: int, name: str, work: Path) -> None:
    page = work / f"{name}.html"
    page.write_text(f'<!doctype html><html><body style="margin:0;background:transparent">'
                    f'<div style="width:{size}px;height:{size}px">{svg.replace("<svg ", f"<svg width={size} height={size} ", 1)}'
                    f"</div></body></html>", encoding="utf-8")
    subprocess.run([browser(), "--headless", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={work / 'profile'}",
                    "--default-background-color=00000000", f"--window-size={size},{size}",
                    f"--screenshot={OUT / name}", page.as_uri()], check=True, capture_output=True, timeout=60)
    print(f"{name}: {size}x{size}")


def main() -> None:
    OUT.mkdir(exist_ok=True)
    svg = re.sub(r"<!--.*?-->", "", LOGO.read_text(encoding="utf-8"), flags=re.S)
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        render(svg, 192, "icon-192.png", work)
        render(svg, 512, "icon-512.png", work)
        render(full_bleed(svg, 0.8), 512, "maskable-512.png", work)
        render(full_bleed(svg, 0.9), 180, "apple-touch-icon.png", work)


if __name__ == "__main__":
    main()
