"""Email for the website edition.

Until real sending is set up (roadmap Day 15), sign-in links are written to the server log, which
is enough to test signing in on a development machine or a private beta server
(`docker compose logs app`).
"""

from __future__ import annotations

import logging

log = logging.getLogger("kotozuki.mail")


def send_sign_in_link(email: str, link: str) -> None:
    log.warning("Sign-in link for %s (valid 15 minutes): %s", email, link)
