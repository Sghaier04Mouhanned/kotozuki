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
| 7 | Fri 11 Dec | AI usage records per call (model, tokens, time), daily fair-use caps, cost view for you. Usage counts live in `accounts.db`, keyed by a hash of the normalised email address (lower case; Gmail dots and `+tags` removed), never in the learner's own database, and they outlive account deletion (counts only, kept a few days), so deleting the account and signing up again with the same address doesn't reset them | Dev |
| 8 | Sat 12 Dec | Plans: `free` / `plus` per learner, Sensei gated for `free` with a small free taste (e.g. 10 messages a day, counted as in Day 7), upgrade card in the page; a daily allowance rather than a one-time free trial, so repeat sign-ups gain nothing; test: delete the account mid-day, sign up again, and the allowance is still used up | Dev |
| 9 | Sun 13 Dec | Pre-render all fixed audio (lessons, listening, reading, pitch models) to static files so the website does not need the voice engine for them | Dev |
| 10 | Mon 14 Dec | Speech recognition in the browser for free features; try sending Talk audio straight to Gemini; keep Whisper for the local app | Dev |
| — | this week | Talk to an accountant about SUARL + Startup Label; open a Polar account (check Tunisian payouts) | You |
| — | before Day 21 | Have the privacy policy and terms read by a lawyer; ask about declaring the processing of personal data to the INPDP (Organic Law 2004-63); choose the refund rule | You |

## Week 3 — Public pages and hosting

| Day | Date | Tasks | Owner |
|---|---|---|---|
| 11 | Tue 15 Dec | Landing page for signed-out visitors; pricing section; credits link | Dev |
| 12 | Wed 16 Dec | Privacy policy and terms drafts (18+ age rule, no recordings kept, data export/deletion; Talk recordings are sent to Google's Gemini to be written down, and the browser's own speech recognition sends the 🎤 sound to the browser's maker) for you to review | Dev + You |
| 13 | Thu 17 Dec | Production extras for the Docker setup: a health route that checks the databases and VOICEVOX, Whisper model setup, trusted proxy settings for the per-IP limits, image published to GitHub's registry | Dev |
| 14 | Fri 18 Dec | Server backups: nightly copies of `data/users`, `accounts.db` and `secret.key` (it keys the usage records) to off-site storage, plus a written restore drill; backups deleted after the number of days the privacy policy states | Dev |
| 15 | Sat 19 Dec | Rent the server, point the domain, deploy the beta, smoke-test everything; real email sending (Resend); automatic delivery (CD): a green CI run on `main` updates the server; fill in every `[TO FILL: …]` of `app/legal/privacy.md` and `terms.md` (the pages say "Draft" until then) | Dev + You |
| 16 | Sun 20 Dec | Structured logs and error tracking, kept at most 30 days as the privacy policy says; fix what the beta shows | Dev |

## Week 4 — Payments and growth

| Day | Date | Tasks | Owner |
|---|---|---|---|
| 17 | Mon 21 Dec | Polar checkout and webhook: payment sets the learner's plan (`membership.set_plan`); cancel and renew flows; deleting an account cancels its subscription first; the upgrade card's button opens the checkout | Dev |
| 18 | Tue 22 Dec | Public, search-friendly pages for kanji and JLPT words, linking into the app | Dev |
| 19 | Wed 23 Dec | Public pages for grammar points (from the lessons) and a sitemap | Dev |
| 20 | Thu 24 Dec | Installable app (PWA manifest, offline page) | Dev |
| 21 | Fri 25 Dec | Make the repository public, write the launch posts, final check of the technical annex | Dev + You |

## Week 5 — Sensei's whiteboard (first update after launch, premium)

The learner asks a question ("why は and not が here?", "how do I write 曜?") and Sensei answers
on a whiteboard, step by step, while speaking: the sentence written out, particles circled,
arrows from words to their roles, conjugation tables filled in a row at a time, kanji drawn
stroke by stroke from KanjiVG, pitch-accent lines over words. The model never draws freely; it
writes a short list of board steps (write, circle, arrow, table row, kanji, pitch) that the page
animates, so every board is cheap (one text answer) and the Japanese on it is checked.

| Day | Date | Tasks | Owner |
|---|---|---|---|
| 22 | Sat 26 Dec | Board format: the list of step types, a validator (real kanji only, furigana from the dictionary, size limits), the Sensei prompt that writes a board instead of text; tests on twenty typical questions | Dev |
| 23 | Sun 27 Dec | Board player in the page: SVG drawing of each step, KanjiVG stroke animation, pitch lines, play / pause / step back, Sensei's voice in time with the steps (VOICEVOX for Japanese, the browser's voice for English) | Dev |
| 24 | Mon 28 Dec | Premium gate and limits (boards count towards the daily fair-use cap), a few free sample boards on the landing page, save boards to the learner's notes, works on phones | Dev |

After that: native-speaker review of lessons and Sensei, an evaluation set for AI quality,
weekly fixes from feedback, then the July 2027 JLPT season.

## Progress

| Day | Status | Commit |
|---|---|---|
| 1 | Done: request guard, docs hidden on the website, favicon, speech-download rule; 14 tests pass | see git log |
| 1b | Done: CI workflow (tests, content checks, Docker build + smoke tests); Dockerfile, Compose, Caddyfile; image smoke-tested locally | see git log |
| 2 | Done: email-link sign-in (single use, 15 min, 5 an hour per address), HttpOnly/SameSite/Secure session cookie, sign-out, email in `/api/app`; tests isolated per module; 20 tests pass | see git log |
| 3 | Done: sign-in page (email, "check your email" step that carries on by itself, resend after 30 s), "Signed in as" notice, account menu with sign out, ended sessions return to sign-in from any call; local app unchanged; checked in the browser on desktop and phone | see git log |
| extra | Kana writing (asked for on 7 Dec): stroke-order animation on every kana study card, a writing pad (trace / from memory) and a "Write it" practice mode, both scripts; 24 tests pass | see git log |
| 4 | Done: account page (download my data, sign out other devices, delete my account after typing the address), expired sessions purged, website download named kotozuki-data; 30 tests pass | see git log |
| 5 | Done: "About you" questions (name, starting point, reasons, JLPT goal, interests) asked before Sensei first opens on the website, editable from 👤 in both editions; Sensei's and Talk's instructions built from them (local app unchanged without answers); top-bar overlap fixed; 36 tests pass | see git log |
| 6 | Done: rate limits per learner and per address (sign-in, Sensei, stories, speech, new voice audio, pitch), 429 with Retry-After and a clear message, unsent chat text kept; the Docker image trusts Caddy's forwarded address (checked in a container); 45 tests pass | see git log |
| 7 | Done: a usage record per AI call (feature, model, tokens from Gemini or estimated, time) keyed by a hashed, normalised address kept 7 days; daily caps (100 Sensei replies, 15 story calls, 200k tokens) that survive deleting the account; `python -m app.usage` cost report; plain error words for website learners; one live Gemini call confirmed the token counts; 57 tests pass | see git log |
| 8 | Done: `free` / `plus` plan per learner (`users.plan`); free = 10 Sensei replies (chat, Talk, lesson practice together), one story and 50k tokens a day, Plus = 100 replies, 15 story calls, 200k tokens; refusals for free learners show an upgrade card ("Plus is coming soon" until Day 17); allowance line under Sensei, Talk and stories; plan and today's use on the account page; `python -m app.membership` sets plans; deleting the account mid-day doesn't give a new taste (tested); 67 tests pass | see git log |
| 9 | Done: `python -m app.audio` records every fixed text (kana, lessons, reading, listening with each role's voice, pitch lines and their accent analysis, words, kanji: about 23,000 recordings) to small MP3s in `data/audio` that play without the engine; listening and pitch practice work without it (checked on a test site with no engine: pitch score 100 on the model audio); lessons, reading, listening, pitch and kana recorded (about 4,400); words and kanji (about 19,000, 6–8 h on this PC) still to record; 75 tests pass | see git log |
| 10 | Done: on the website the 🎤 buttons (lesson shadowing, Sensei's composer) use the browser's own speech recognition, with the words shown as you speak (Whisper only for browsers without it); Talk turns go to Gemini Flash-Lite (`/api/speech/hear`): every recorded test sentence written correctly in 2–3 s (Flash took 6–19 s), about 150 tokens a turn, counted in the day's allowance but not as a reply; the local app keeps Whisper; checked on a test site; 85 tests pass | see git log |
| 11 | Done: landing page for signed-out visitors (night-sky hero, the six study features with real counts, Sensei, plans, questions, credits link) from a public `/api/welcome`; Plus priced at $9 a month or $90 a year (`membership.PRICES`, also on the upgrade card; "coming soon" until Day 17); sign-in notices shown once; no glimpse of the local home page while the page starts; local app unchanged; checked in the browser on desktop and phone; 89 tests pass | see git log |
| 12 | Done: privacy policy and terms of use drafts in plain English (`app/legal/*.md`, public pages `#privacy` and `#terms` from `/api/legal/…`), covering the 18+ rule, what is kept and for how long, no recordings kept, Talk audio to Gemini, the browser's own speech recognition, the services used, download and deletion, Plus renewal and cancellation; your details marked `[TO FILL: …]` with a "Draft" banner until filled; links from the footer, sign-in form ("18 or older and agree"), landing page and Account page; deleted data now overwritten in the website's databases (`secure_delete`), so a deleted chat isn't left inside "Download my data"; tests tie the policy's numbers to the code; 96 tests pass | see git log |
| 13 | Done: public `/api/health` (databases, data folder and free space are essential; VOICEVOX, Gemini key, recordings, dictionaries and Whisper reported without failing; image version) used by Docker's health check, Caddy waits for a healthy app; only Caddy's fixed address is trusted for `X-Forwarded-For` (before, any private address was: tested that a made-up header no longer dodges the per-address limits, locally through Caddy and in CI); `python -m app.speech download`; every green CI run on `main` publishes the image to `ghcr.io/sghaier04mouhanned/kotozuki`; README server steps (copy dict, kanjivg and audio); 102 tests pass | see git log |
| 14 | Done: Compose `backup` service (`app/offsite.py`, restic 0.19.1 in the image): every night a consistent copy of `accounts.db`, `secret.key` and each learner's database, encrypted, sent to S3-compatible storage, deleted after 30 days (the privacy policy now says 30, and a test ties the two); first backup at once on a new server, retry after an hour; weekly automatic restore drill; `/api/health` reports the last backup; `docs/RESTORE.md` (setup, monthly rehearsal, restoring one learner, everything, or onto a new server); tested for real with Docker and Compose, and in CI on every push; 119 tests pass | see git log |
| 15 | Code done, waiting for your accounts: sign-in emails through Resend (`RESEND_API_KEY`; one retry, a clear "try again" when sending fails, links never logged once it's on, health check); CD job (after a green run on `main`, once `DEPLOY_HOST` is set: copies the Compose setup, `deploy/deploy.sh sha-<commit>` with automatic rollback, `deploy/smoke.sh` on the live site; the server pulls with the run's own token; main runs no longer cancel each other); `deploy/setup-server.sh` (Docker, updates, firewall, swap, `deploy` user); `docs/DEPLOY.md`; legal pages: Hetzner (Germany), Backblaze (Netherlands), Polar (United States), 14-day refund on the first payment, site address from `TUTOR_PUBLIC_URL`; deploy, rollback and smoke test tested with Docker and a local registry; 127 tests pass. **Left for you:** domain, Hetzner server, Resend, Backblaze, GitHub variables (docs/DEPLOY.md), and the last `[TO FILL]`: name, address, contact email, date, court city | see git log |
| 16 | Done (except "fix what the beta shows", which waits for the beta): JSON logs, one line per request without query strings, health checks left out (`app/logs.py`); error tracking on our own server, grouped by cause, kept 30 days, `python -m app.errors`, optional email alerts with `ERROR_ALERT_EMAIL`, `errors_24h` in `/api/health` (`app/errors.py`); container logs in the system journal, deleted after at most 30 days, not copied to syslog (`deploy/setup-server.sh`); privacy policy sentence on error reports, tied to the code by a test; tested in the Docker image with a damaged learner database; 137 tests pass | see git log |
| 17 | Done: Plus sold through Polar (`app/billing.py`): monthly and yearly checkout from the upgrade card, linked by user id; signed webhook (both secret formats, retries counted once, late events can't overwrite newer ones); Plus while a subscription is active (or given by hand); "Manage subscription" opens Polar's portal to cancel, renew or change the card; deleting an account revokes the subscription first, and nothing is deleted if Polar can't; landing page "Get Plus"; privacy policy and terms updated; whole flow walked through in the browser against a stand-in Polar; 154 tests pass. **Left for you:** Polar account and payouts, products, token and webhook (docs/DEPLOY.md, sandbox first) | see git log |
| 18 | Done: public pages for every kanji (`/kanji/日`: meanings, readings, stroke-order diagram, words that use it) and every JLPT word (`/words/食べる`: reading with furigana, meaning, example sentences with English, its kanji; words written alike share a page), level lists (`/kanji/n5`, `/words/n5`, 400 words a page) and indexes, as plain HTML without JavaScript (`app/pages.py`), with titles, descriptions, canonical addresses and breadcrumbs for search engines, cached an hour; "Study it in Kotozuki" opens it in the app, and a visitor who signs in first lands on it afterwards; app footer links to the lists; log lines now ASCII-only (a Japanese address could be lost on a console that can't print it); checked in the browser on desktop and phone; 166 tests pass | see git log |
| 19 | Done: a public page for each of the 150 lessons (`/grammar/n4-21`: points with furigana, examples with English and romaji, its words linked to their pages), level lists (`/grammar/n5`) and an index, linked from word and kanji pages; `/sitemap.xml` with every public page (about 10,200) and `/robots.txt` (the app's data kept out of search, the sitemap named); fetching every sitemap address at once showed two older bugs, now fixed: the dictionary failed and furigana could be wrong (about 1 sentence in 100) when several requests ran at the same time; checked in the browser on desktop and phone; smoke tests and CI check the new pages; `docs/DEPLOY.md` section 8 (Google Search Console, Bing) for you at launch; 172 tests pass | see git log |
| 20 | Done: installable on phones and computers: manifest (name, night-sky colours, icons drawn from the logo including Android's maskable one and Apple's, shortcuts to Review, Sensei and Lessons), linked from every page; a service worker on the website that shows a friendly offline page when there is no connection and changes nothing else (no stale pages after an update); **The app** on the account page (an Install button where the browser offers it, the Share → Add to Home Screen steps on iPhone); a 6-digit code in the sign-in email (5 tries, newest email only, never logged once email is on), because an app installed on an iPhone doesn't share Safari's cookies and couldn't be signed in by the link; privacy policy and terms mention the code and the offline copy; footer links wrap on phones; checked with headless Edge (installable, offline page with the server stopped) and in the browser at phone width; 181 tests pass | see git log |
| 21 | Code side done; **the repository goes public on launch day**, once the site is live (as agreed): history scanned again (no keys, tokens or personal addresses; `.env` and `data/` never committed); `SECURITY.md` (private reporting through GitHub); README opens with the two ways to use Kotozuki and three screenshots, its module list completed; a **Source code** link in the footer of the app and every public page (the AGPL asks it of a website); launch posts and checklist in `docs/LAUNCH.md` (Hacker News, Reddit, X/Bluesky, LinkedIn, Product Hunt); technical annex checked against the code (v1.22): cover and status, route count (104, `/api/health` was missing), sizes, environments, Article 17, and `tests/test_annex.py` now keeps it honest (routes, files, version); two landing-page bugs found while taking screenshots and fixed: **Sign in** sat in the middle of the top bar at desktop widths, and the clouds showed a straight edge; 186 tests pass. **Left for you:** the launch itself (DEPLOY.md, then LAUNCH.md's checklist), making the repository public that day | see git log |
