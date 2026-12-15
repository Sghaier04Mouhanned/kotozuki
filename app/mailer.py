"""Email for the website edition: sign-in links, sent with Resend (https://resend.com).

    RESEND_API_KEY     the API key (Resend → API Keys, "Sending access" for the domain only)
    TUTOR_MAIL_FROM    the sender, default "Kotozuki <signin@DOMAIN>" (from TUTOR_PUBLIC_URL);
                       its domain must be verified in Resend

Without RESEND_API_KEY, sign-in links (and their codes) are written to the server log instead
(`docker compose logs app`), which is enough on a development machine. With it, links and codes
never appear in the log. Keep Resend's click and open tracking off for the domain: click tracking would
send every sign-in link through Resend's servers.
"""

from __future__ import annotations

import html
import logging
import os
import time
from urllib.parse import urlsplit

import httpx

from . import accounts

log = logging.getLogger("kotozuki.mail")

RESEND_URL = "https://api.resend.com/emails"
TIMEOUT = 10


class MailError(Exception):
    """The email couldn't be sent; the learner should try again later."""


def configured() -> bool:
    return bool(os.getenv("RESEND_API_KEY"))


def sender() -> str:
    host = urlsplit(os.getenv("TUTOR_PUBLIC_URL", "")).hostname or "localhost"
    return os.getenv("TUTOR_MAIL_FROM") or f"Kotozuki <signin@{host}>"


def sign_in_email(link: str, minutes: int, code: str | None = None) -> dict:
    """Subject, plain text and HTML of the sign-in email; with the code to type instead of
    opening the link (in the installed app on an iPhone, the link opens in Safari)."""
    spaced = f"{code[:3]} {code[3:]}" if code else ""
    text = (f"Here is your link to sign in to Kotozuki:\n\n{link}\n\n"
            + (f"Or type this code in Kotozuki: {spaced}\nDon't give it to anyone: we will never ask you for it.\n\n"
               if code else "")
            + f"It works once, for {minutes} minutes.\n\n"
            "If you didn't ask for it, you can ignore this email: nobody can sign in without it.\n")
    safe = html.escape(link, quote=True)
    typed = (f'<p style="margin:0 0 20px;font-size:15px;line-height:1.5">Or type this code in Kotozuki:<br>'
             f'<span style="display:inline-block;margin-top:6px;font-size:26px;letter-spacing:4px;font-weight:600;'
             f'font-family:ui-monospace,Menlo,Consolas,monospace">{spaced}</span><br>'
             f'<span style="font-size:13px;color:#5c544d">Don\'t give it to anyone: we will never ask you for it.</span></p>\n'
             ) if code else ""
    body = f"""<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;background:#f6f3ee;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#2b2622">
<div style="max-width:480px;margin:0 auto;background:#fffdf9;border-radius:12px;padding:28px">
<p style="margin:0 0 4px;font-size:22px;font-weight:600">言月 Kotozuki</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">Here is your link to sign in.</p>
<p style="margin:0 0 20px"><a href="{safe}" style="display:inline-block;background:#3d5a80;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-size:16px">Sign in to Kotozuki</a></p>
{typed}<p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#5c544d">It works once, for {minutes} minutes. If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all">{safe}</span></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#5c544d">If you didn't ask for it, you can ignore this email: nobody can sign in without it.</p>
</div></body></html>
"""
    return {"subject": "Your Kotozuki sign-in link", "text": text, "html": body}


def _post(message: dict) -> httpx.Response:
    return httpx.post(RESEND_URL, json=message, timeout=TIMEOUT,
                      headers={"Authorization": f"Bearer {os.environ['RESEND_API_KEY']}"})


def send_alert(to: str, subject: str, text: str) -> None:
    """An error report for the operator (app/errors.py). Best effort: a failure is only logged."""
    if not configured():
        return
    try:
        response = _post({"from": sender(), "to": [to], "subject": subject, "text": text})
        if not response.is_success:
            log.warning("Resend didn't send an error alert: %s", response.status_code)
    except httpx.HTTPError as err:
        log.warning("Resend didn't send an error alert: %s", type(err).__name__)


def send_sign_in_link(email: str, link: str, code: str | None = None) -> None:
    minutes = accounts.LINK_MINUTES
    if not configured():
        log.warning("Sign-in link for %s (valid %d minutes): %s%s", email, minutes, link, f" (code {code})" if code else "")
        return
    message = {"from": sender(), "to": [email], **sign_in_email(link, minutes, code)}
    for attempt in (1, 2):  # one retry when Resend is busy or unreachable
        try:
            response = _post(message)
        except httpx.HTTPError as err:
            problem = f"{type(err).__name__}"
        else:
            if response.is_success:
                return
            try:
                problem = f"{response.status_code} {response.json().get('message', '')}".strip()
            except ValueError:
                problem = str(response.status_code)
            if response.status_code != 429 and response.status_code < 500:
                break  # a bad key or an unverified sender: retrying won't help
        if attempt == 1:
            time.sleep(1)
    log.error("Resend didn't send a sign-in email: %s", problem)  # never the link or the address
    raise MailError(problem)
