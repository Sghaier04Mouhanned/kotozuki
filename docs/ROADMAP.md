# Roadmap: from local app to the Kotozuki website

Daily tasks from the current state (step 1 done: two editions, one database per learner) to a
public beta with a paid Sensei plan. Each day ends with tests passing, a commit and a push.
Dates are a target, not a promise: a day that runs over simply moves the rest.

**Owner:** *Dev* = done in the code; *You* = needs you (accounts, money, legal, decisions).

## Week 1 — Safe to put online

| Day | Date | Tasks | Owner |
|---|---|---|---|
| 1 | Sat 5 Dec | Block cross-site requests to the local app (security finding S0: check `Origin`, `Sec-Fetch-Site` and `Host`); hide the API docs on the website; no speech-model downloads triggered by website visitors; serve `/favicon.ico`; tests | Dev |
| 1b | Sat 5 Dec | Continuous integration on GitHub (tests, content checks, Docker build and smoke tests on every push); Dockerfile, Compose file (app + VOICEVOX + Caddy) and Caddyfile for the website | Dev |
| 2 | Sun 6 Dec | Email sign-in, server side: sign-in links (single use, 15 min), session cookie (`HttpOnly`, `SameSite=Lax`, `Secure` on the website), sign-out; until email sending exists, links are written to the server log; tests | Dev |
| 3 | Mon 7 Dec | Sign-in in the page: signed-out screen, "check your email" step, account menu (email, sign out), handling of `401` everywhere | Dev |
| 4 | Tue 8 Dec | Account page: download my data, delete my account (removes the learner's database); session clean-up | Dev |
| 5 | Wed 9 Dec | Sensei per learner: replace the built-in profile ("knows some hiragana and 30 words") with each learner's own answers from a short first-run questionnaire; the local app keeps working as today | Dev |
| — | this week | Buy **kotozuki.com**; turn on billing for the Gemini API key you will use for the website and set a budget alert | You |

## Week 2 — Limits and the paid plan (without payments yet)

| Day | Date | Tasks | Owner |
|---|---|---|---|
| 6 | Thu 10 Dec | Rate limits per learner and per IP on sign-in, Sensei, speech, voice and pitch routes | Dev |
| 7 | Fri 11 Dec | AI usage records per call (model, tokens, time), daily fair-use caps, cost view for you | Dev |
| 8 | Sat 12 Dec | Plans: `free` / `plus` per learner, Sensei gated for `free` with a small free taste (e.g. 10 messages a day), upgrade card in the page | Dev |
| 9 | Sun 13 Dec | Pre-render all fixed audio (lessons, listening, reading, pitch models) to static files so the website does not need the voice engine for them | Dev |
| 10 | Mon 14 Dec | Speech recognition in the browser for free features; try sending Talk audio straight to Gemini; keep Whisper for the local app | Dev |
| — | this week | Talk to an accountant about SUARL + Startup Label; open a Polar account (check Tunisian payouts) | You |

## Week 3 — Public pages and hosting

| Day | Date | Tasks | Owner |
|---|---|---|---|
| 11 | Tue 15 Dec | Landing page for signed-out visitors; pricing section; credits link | Dev |
| 12 | Wed 16 Dec | Privacy policy and terms drafts (18+ age rule, no recordings kept, data export/deletion) for you to review | Dev + You |
| 13 | Thu 17 Dec | Production extras for the Docker setup: a health route that checks the databases and VOICEVOX, Whisper model setup, trusted proxy settings for the per-IP limits, image published to GitHub's registry | Dev |
| 14 | Fri 18 Dec | Server backups: nightly copies of `data/users` and `accounts.db` to off-site storage, plus a written restore drill | Dev |
| 15 | Sat 19 Dec | Rent the server, point the domain, deploy the beta, smoke-test everything; real email sending (Resend); automatic delivery (CD): a green CI run on `main` updates the server | Dev + You |
| 16 | Sun 20 Dec | Structured logs and error tracking; fix what the beta shows | Dev |

## Week 4 — Payments and growth

| Day | Date | Tasks | Owner |
|---|---|---|---|
| 17 | Mon 21 Dec | Polar checkout and webhook: payment sets the learner's plan; cancel and renew flows | Dev |
| 18 | Tue 22 Dec | Public, search-friendly pages for kanji and JLPT words, linking into the app | Dev |
| 19 | Wed 23 Dec | Public pages for grammar points (from the lessons) and a sitemap | Dev |
| 20 | Thu 24 Dec | Installable app (PWA manifest, offline page) | Dev |
| 21 | Fri 25 Dec | Make the repository public, write the launch posts, final check of the technical annex | Dev + You |

After launch: native-speaker review of lessons and Sensei, an evaluation set for AI quality,
weekly fixes from feedback, then the July 2027 JLPT season.

## Progress

| Day | Status | Commit |
|---|---|---|
| 1 | Done: request guard, docs hidden on the website, favicon, speech-download rule; 14 tests pass | see git log |
| 1b | Done: CI workflow (tests, content checks, Docker build + smoke tests); Dockerfile, Compose, Caddyfile; image smoke-tested locally | see git log |
| 2 | Done: email-link sign-in (single use, 15 min, 5 an hour per address), HttpOnly/SameSite/Secure session cookie, sign-out, email in `/api/app`; tests isolated per module; 20 tests pass | see git log |
