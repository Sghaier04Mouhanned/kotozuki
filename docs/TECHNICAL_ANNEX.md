<!-- cover -->
# TECHNICAL ANNEX

## Kotozuki 言月: AI Japanese Tutor for the JLPT

**Technical Architecture Specification: local application and website edition**

| | |
|---|---|
| **Technologies** | Python 3.11+ · FastAPI 0.165 · Uvicorn 0.54 · SQLite · vanilla JavaScript single-page application · FSRS 6.3 · fugashi + UniDic · faster-whisper 1.2 · VOICEVOX engine · Google Gemini API / Ollama |
| **Document version** | 1.75 |
| **Document date** | 1 January 2027 (first issue 4 December 2026) |
| **Code baseline** | branch `main`, commit `fe2fb26` ("Installable app…"), checked against the code before launch (v1.22), with Sensei's whiteboard since (format v1.23, player v1.24, Plus gate, sample boards and saved boards v1.25), and Sensei's quality measured (v1.26 to v1.28); first issue written from commit `c87b96b` |
| **Repository** | `github.com/Sghaier04Mouhanned/kotozuki` (public from launch; AGPL-3.0) |
| **Intended audience** | Software engineers, technical leads, contributors and future maintainers |
| **Status of the system** | Local edition in daily use; website edition complete for its beta (sign-in, accounts, plans and Polar payments, limits, backups, logs, public study pages, installable app), waiting for the operator's server, domain and accounts to go live (`docs/DEPLOY.md`); Sensei's whiteboard done (board format, checks, player in the page, part of Plus on the website, sample boards anyone can play, boards saved to the notebook); Sensei's quality measured with a repeatable evaluation set (`python -m app.evals`: corrections, explanations and whiteboards), and chat replies tidied of the romaji and readings it showed the models keep writing; a page for the native-speaker review of its cases and replies, waiting for a reviewer |
<!-- /cover -->

## Document control

| Version | Date | Author | Changes |
|---|---|---|---|
| 1.0 | 2026-12-04 | Project maintainer | First issue, written from the code at commit `c87b96b`. |
| 1.1 | 2026-12-05 | Project maintainer | Findings S0 and S2 fixed (`app/security.py`, API docs hidden on the website); Articles 2.4, 11 and 17 updated. |
| 1.2 | 2026-12-05 | Project maintainer | Continuous integration (GitHub Actions) and the Docker deployment files added; Articles 2, 13, 15 and 16 updated. |
| 1.3 | 2026-12-06 | Project maintainer | Email-link sign-in (`app/auth_api.py`, `sign_in_links` table, three routes); Articles 5, 6, 7 and 11 updated. |
| 1.4 | 2026-12-07 | Project maintainer | Sign-in page, account menu and ended-session handling in the browser; kana stroke order and writing practice (`GET /api/kana/strokes`); Articles 1, 3, 6, 7 and 11 updated. |
| 1.5 | 2026-12-08 | Project maintainer | Account page: data download, other devices, account deletion (`app/account_api.py`); expired sessions purged; Articles 3, 5, 6, 7, 11, 12 and 17 updated. |
| 1.6 | 2026-12-08 | Project maintainer | Sensei per learner: questionnaire answers (`app/profile.py`, `GET/PUT /api/profile`) replace the built-in learner on the website; the top bar uses two rows below 1,080 px; Articles 3, 6, 10 and 17 updated. |
| 1.7 | 2026-12-08 | Project maintainer | Rate limits on the website (`app/limits.py`) for sign-in, Sensei, stories, speech, new voice audio and pitch checks; the image trusts Caddy's forwarded address; Articles 6, 10, 11 and 17 updated. |
| 1.8 | 2026-12-08 | Project maintainer | AI usage records with token counts, daily fair-use caps that survive account deletion, a cost report, plain error words for website learners (`app/usage.py`); Articles 5, 6, 10, 11, 12 and 17 updated. |
| 1.9 | 2026-12-09 | Project maintainer | Website plans `free` and `plus` (`app/membership.py`, `users.plan`): a daily taste of Sensei and one story a day on the free plan, the full allowance on Plus, an upgrade card in the page, `GET /api/account/allowance`; Articles 1, 5, 6, 10, 12 and 17 updated. |
| 1.10 | 2026-12-10 | Project maintainer | Pre-rendered audio for fixed content (`app/audio.py`, `data/audio/`): MP3 recordings and pitch analyses that play without the VOICEVOX engine; `prerendered` in `/api/tts/status`; listening and pitch work without the engine; Articles 1, 2, 3, 5, 6, 7, 8, 12, 14 and 15 updated. |
| 1.11 | 2026-12-11 | Project maintainer | Speech recognition per edition: on the website the 🎤 buttons use the browser's own recognition and Talk turns are written down by Gemini Flash-Lite (`POST /api/speech/hear`, `llm.transcribe`); the local edition keeps Whisper; `mic` and `talk` in `/api/speech/status`; Articles 1, 2, 6, 7, 8, 11, 12, 14 and 15 updated. |
| 1.12 | 2026-12-11 | Project maintainer | Landing page for signed-out website visitors (`welcome` view, public `GET /api/welcome`, `app/welcome_api.py`) with the study features, Sensei, plans and prices (`membership.PRICES`: Plus $9 a month or $90 a year), questions and a credits link; the upgrade card shows the price; views hidden until start-up has routed; Articles 1, 3, 5, 6, 12, 14, 15 and 17 updated. |
| 1.13 | 2026-12-11 | Project maintainer | Privacy policy and terms of use drafts (`app/legal/*.md`), public pages `#privacy` and `#terms` (`GET /api/legal/{name}`, `app/legal_api.py`), age and acceptance line on the sign-in form; `PRAGMA secure_delete` on the website's databases; Articles 1, 3, 5, 6, 11, 12, 13, 15 and 17 updated. |
| 1.14 | 2026-12-11 | Project maintainer | Production extras: public `GET /api/health` (`app/health_api.py`) as the Docker health check; Caddy starts once the app is healthy; `FORWARDED_ALLOW_IPS` limited to Caddy's fixed address on a fixed Compose subnet; image version label and publishing to GitHub Container Registry from CI; `python -m app.speech download`; Articles 2, 5, 6, 11, 13, 14 and 15 updated. |
| 1.15 | 2026-12-12 | Project maintainer | Website backups: `app/offsite.py` and the Compose `backup` service send a consistent, encrypted copy of `accounts.db`, `secret.key` and every learner's database off-site every night with restic 0.19.1 (in the image), delete it after 30 days as the privacy policy says, and run a restore drill weekly; `/api/health` reports the last backup; `docs/RESTORE.md`; Articles 2, 5, 12, 13, 14, 16 and 17 updated. |
| 1.16 | 2026-12-12 | Project maintainer | Delivery: sign-in emails through Resend (`app/mailer.py`); CD job deploying each green `main` run to the server with automatic rollback (`deploy/deploy.sh`) and a live smoke test (`deploy/smoke.sh`); `deploy/setup-server.sh`; `docs/DEPLOY.md`; hosting (Hetzner, Germany), backup storage (Backblaze, Netherlands) and refund rule in the legal texts; Articles 2, 6, 11, 13, 14 and 15 updated. |
| 1.17 | 2026-12-12 | Project maintainer | Website logs and error tracking: one JSON line per request without query strings (`app/logs.py`), uvicorn's messages in the same format; errors grouped by cause in `data/errors.db`, kept 30 days, report and optional email alerts (`app/errors.py`); `errors_24h` in `/api/health`; container logs in the system journal, deleted after at most 30 days (`deploy/setup-server.sh`); privacy policy sentence on error reports; Articles 2, 6, 12 and 14 updated. |
| 1.18 | 2026-12-13 | Project maintainer | Payments: Plus sold through Polar (`app/billing.py`): checkout, signed webhook (Standard Webhooks, both secret formats, deduplicated, out-of-order safe), `subscriptions` and `billing_events` tables, customer portal for cancelling and renewing, subscriptions revoked before an account is deleted; the plan in force is Plus if given or paid for; upgrade card, account page and landing page buy Plus; privacy policy and terms updated; Articles 1, 4, 5, 6, 7, 10, 13 and 16 updated. |
| 1.19 | 2026-12-14 | Project maintainer | Public kanji and word pages for visitors and search engines (`app/pages.py`, `static/pages.css`): `/kanji`, `/kanji/{level}`, `/kanji/{kanji}`, `/words`, `/words/{level}` (400 words a page), `/words/{written form}`, plain HTML without JavaScript, canonical address, description and breadcrumb data, cached an hour, linking into the app; the app remembers a signed-out visitor's destination until they have signed in; log lines are ASCII-only JSON; Articles 1, 2, 3, 14, 15 and 16 updated. |
| 1.20 | 2026-12-14 | Project maintainer | Public grammar pages from the lessons (`/grammar`, `/grammar/{level}`, `/grammar/{lesson id}`), linked from word and kanji pages; `/sitemap.xml` (every public page, about 10,200) and `/robots.txt`; the analyzer (one MeCab tagger per thread) and the JMdict connection (one per thread) made safe for concurrent requests, after a full crawl of the sitemap showed failures and a test showed wrong furigana under load; Articles 1, 2, 3, 9, 15 and 16 updated. |
| 1.21 | 2026-12-15 | Project maintainer | Installable app: web app manifest (`/manifest.webmanifest`: name, colours, icons in 192, 512 and maskable 512, shortcuts to Review, Sensei and Lessons), Apple touch icon, icons drawn from the logo by `docs/tools/make_icons.py`; a service worker (`/sw.js`, website only) that shows a self-contained offline page when a page can't load and touches nothing else; an "Install the app" section on the account page; a 6-digit code in the sign-in email (`POST /api/auth/code`), because an app installed on an iPhone keeps its own cookies and the link opens in Safari; footer links wrap on phones; Articles 1, 2, 3, 5, 6, 7, 11 and 15 updated. |
| 1.22 | 2026-12-15 | Project maintainer | Final check before launch, against the code: cover and status brought up to date; the website edition is Implemented (Articles 1.1, 1.2), its operator an actor, its proxy implemented (Figure 4); environments (2.7); `GET /api/health` added to the endpoint summary (104 routes, not 95); front-end sizes (3.8); Article 15.1 (repository public from launch, history size); limitations, debt and next steps (Article 17); a **Source code** link in the footer of the app and of every public page, as the AGPL asks of a website (tested); the signed-out top bar keeps **Sign in** on the right at desktop widths (it took the middle column once the menu was hidden); the hero's back cloud layer no longer shows a straight edge where its highest puffs were clipped; `SECURITY.md`, `docs/LAUNCH.md` (launch posts and checklist), `docs/screenshots/`; `tests/test_annex.py` now checks that every route is documented, that every file the annex names exists and that the version is the same everywhere. |
| 1.23 | 2026-12-15 | Project maintainer | Sensei's whiteboard, first part (Article 4.14): the board format (eight step types), the checks every board passes before it is shown (Japanese kanji only; readings, kanji facts and pitch patterns from the app; circles and arrows on real text; no high and low described in words next to a pitch step; size limits), one round back to the model with the problems found, the prompt and `POST /api/board` (counted as a Sensei reply); JSON mode for boards (`llm.stream_chat(json_only=True)`); a reply that Gemini closes before its end (no finish reason) is now an error, not a saved half-reply, and isn't counted in the day's allowance; `python -m app.board` asks the twenty typical questions; `tests/test_board.py` with the recorded replies in `tests/boards.json`; Articles 1, 3, 4, 6, 10, 13 and 17 updated. |
| 1.24 | 2026-12-15 | Project maintainer | Sensei's whiteboard, second part (Article 4.14): the player in the page (`#board`, ✎ Board in Sensei's header): each step drawn in turn (a line written on from left to right with furigana and romaji from the app, circles and arrows drawn as a pen would over the characters they point at, notes, tables filled a row at a time, kanji stroke by stroke from KanjiVG, pitch lines from the voice engine) while Sensei says its line, Japanese in VOICEVOX's voice and English in the browser's; play, pause, previous and next step, a dot per step, keyboard keys, furigana, romaji and voice switches; lines fit one row on phones; romaji fixed where the analyzer splits a word at a small っ (行っ + た was "ita", now "itta"; also in stories, Talk and lessons' practice); two more board checks, from a board asked live of a small local model (gemma3:4b): no JSON or HTML left in a text (a spoken line ended in `"}, <li>{`), no table without rows; `tests/test_page.py` (the page's views, the script parses, the voice split between English and Japanese); Table 48 now lists every test file; Articles 1, 3, 4, 10, 13 and 17 updated. |
| 1.25 | 2026-12-15 | Project maintainer | Sensei's whiteboard, third part (Article 4.14): on the website, asking for boards is part of Plus (`board` allowance in `membership.PLANS`: 0 on the free plan, 20 a day on Plus, each board still one Sensei reply; a free learner is refused with `403` and the upgrade header before the model is asked); four hand-read sample boards (`app/board_samples.json`: は and が, これ/それ/あれ, writing 曜, the pitch of 箸 and 橋) that anyone can play without asking Sensei, on the landing page and on the board page (`GET /api/board/samples`, public, pitch in the default voice); ☆ Save keeps a board in the learner's notebook (new `boards` table, Notebook → Boards, `#board/<id>`; the board is checked again before it is kept, so a circle's `nth` is now kept on checked boards); fixed on the way: the first questions before Sensei now lead back to the board when asked from there; Articles 1, 3, 4, 5, 6, 10, 13 and 17 updated. |
| 1.26 | 2026-12-16 | Project maintainer | Sensei's quality, measured (Article 10.5, roadmap Week 6): `app/evals.py` asks a model 24 sentences to correct (14 with one known mistake, 10 correct) and 14 grammar questions as a fixed N5 learner in a scratch database, grades corrections from the hidden mistake log (by sound), explanations with a judge model against reference points, and every reply against Sensei's instructions (English, no romaji for a learner who reads kana, no readings in brackets, real kanji, length); runs saved and compared, `--regrade` without asking again; first measurement of Gemini Flash-Lite; found: the free tier now allows 20 Flash requests a day; `tests/test_evals.py`; Articles 1, 3, 10, 13 and 17 updated. |
| 1.27 | 2026-12-17 | Project maintainer | Sensei's quality, second step (Article 10.5): whiteboards in the evaluation (the same 14 questions answered on a board, written as the website writes them with `board.draft`, graded by the board's checks, the spoken lines and the same judge reading the board step by step); Sensei's instructions changed where the first measurement showed weaknesses (English even when the learner writes Japanese, no romaji after particles or examples, no readings in word lists, every verb form checked, every correction logged); measured again: the instructions alone changed little on Flash-Lite, so chat replies are now tidied by the app before they are saved (`tutor.tidy`: kana readings in brackets after kanji for everyone, romaji in brackets for a learner who reads both kana, English glosses kept); the evaluation grades what the learner sees; `--regrade` compares with the run before, never a later one; Articles 1, 3, 10, 13 and 17 updated. |
| 1.28 | 2026-12-18 | Project maintainer | The native-speaker review page (Article 10.5, roadmap Day 27): `app/review.py` makes one offline page of a measurement (`python -m app.evals --review`): every answered case with Sensei's reply as the learner saw it (boards step by step, tables drawn), a mark (right, something wrong, not sure) and a comment each, kept in the reviewer's browser, what the app and the judge thought folded away until after marking; the marks download as a file that `--marks` reads back into its run and compares with the app's grades and the judge (agreement, too kind, too harsh); everything the model wrote is escaped; a file of marks left among the runs is never taken for one (`evals.saved_runs`); Articles 1, 3, 10, 13 and 17 updated. |
| 1.29 | 2026-12-18 | Project maintainer | The kana chart: kana sets can be learned in any order (`POST /api/kana/unlock` no longer answers `409`; `next_group` is a suggestion), `GET /api/kana/groups` gives each studied kana's answers, right answers and next review, and `GET /api/kana/examples` a few JLPT words with a kana; Learn → Kana shows every kana with its progress, and the Progress page a line per script. |
| 1.30 | 2026-12-18 | Project maintainer | Sensei's English voice: `app/english_voice.py` makes the whiteboard's English with Kokoro-82M on the computer (`GET /api/tts/en`, the voice chosen with `PUT /api/tts/english` in Sensei's settings), so it no longer depends on the browser's English voice (robotic in Brave); the board's speed buttons now make VOICEVOX and Kokoro speak slower or faster instead of stretching the recording, and the board prepares the rest of a step and the next two steps in both languages while it speaks. |
| 1.31 | 2026-12-18 | Project maintainer | One voice per sentence on the whiteboard: with the app's English voice, a Japanese word or particle inside an English sentence stays in that sentence and is said in romaji (`english_voice.speakable`, from the app's readings), and only whole Japanese sentences (ending in 。！？ or six characters or more) switch to VOICEVOX (`voiceRuns` in `app.js`); with the browser's English voice the split is unchanged. |
| 1.32 | 2026-12-18 | Project maintainer | Talk says the English too: after the Japanese, Sensei says the translation (shown as it's said) and the tip in the English voice, a Japanese sentence in them in VOICEVOX's (`speechQueue().addMixed`); a "Say the English" switch turns it off. |
| 1.33 | 2026-12-18 | Project maintainer | Sensei's whiteboard (Article 4.14), redrawn as a real board and with the learner's pen: one cream board with its controls in its top corner (step back and forward, speed, voice on or off, furigana and romaji in a small menu, play and replay, ☆ save), Sensei's words as subtitles at its bottom and the ask bar floating on it (type, or ask out loud with the microphone; the pen); an empty board greets in Sensei's hand with questions to start with. The pen (`boardPen` in `app.js`): any kana or kanji on the board, or one typed in, written on practice paper stroke by stroke, traced or from memory, each stroke checked against KanjiVG's stroke order by the same pad as kana and kanji writing; when a board has played to its end Sensei hands it over ("Your turn"). Practice only: it doesn't change the review schedule. |
| 1.34 | 2026-12-18 | Project maintainer | Daylight: a light theme beside the night one, switched at the bottom of the sidebar (in the top bar on phones) and kept in the browser (`theme` in local storage, applied by a line in `index.html` before the page is drawn, so it never flashes); washi paper, ink, a deeper wisteria and seal red, the moon in gold; the colours that were written in place are now tokens both themes set. The whiteboard stays a cream board in both. |
| 1.35 | 2026-12-18 | Project maintainer | Free kana practice asks by weight instead of at random: every kana in the session comes up once before any comes back, then a right answer halves a kana's weight and a wrong one doubles it (from 0.2 to 8), and the longer one hasn't come up the likelier it gets, so none is left out; a kana not practised yet starts from its review history. The weights stay in the browser (`practice.weights`), so the next session starts where this one ended. A missed kana still comes back a few questions later, but never two such tries in a row, so a run of misses can't keep the others out (before, three missed kana could fill every question). The score line says how many of the session's kana have been seen. Practice only: the review schedule doesn't change. |
| 1.36 | 2026-12-19 | Project maintainer | The landing page's hero redrawn in the app's own style instead of the painted night sky (stars and cloud bands, `paintSky()`, removed): a card like Today's with the headline, **Start free** and **See plans** on the left, and on the right the five levels as moons along a dotted path, each fuller than the last, from a sliver at N5 to the full moon at N1 (`drawLevelMoons()`, the moon of the name 言月), drawn from the theme's tokens so it follows daylight too, and rising in turn unless the visitor asks for less motion. The README's screenshot retaken. Signed out, the daylight switch sits beside **Sign in** instead of under it. |
| 1.37 | 2026-12-19 | Project maintainer | Sensei's corrections stay with the reply that made them: `mistakes.message_id` (a new `MIGRATIONS` entry) is the reply's id, `GET /api/chats/{chat_id}` gives each reply the corrections it made that are still in the notebook, and the page shows them in the same card as when the reply came, in the chat and in Talk, whenever a conversation is opened again. Corrections saved before are linked once, when the column is added, to the last reply in their chat written at or before them (each was saved just after its reply). Talk shows the card too instead of a line saying how many were saved. `tests/test_corrections.py`. |
| 1.38 | 2026-12-19 | Project maintainer | The fonts are served by the app itself instead of Google Fonts (risk S9 closed): Shippori Mincho, Zen Kaku Gothic New, Klee One and Caveat as Google serves them, 981 `woff2` files (21.6 MB) cut by `unicode-range`, so a page downloads only the characters it shows, in `app/static/fonts/` with `fonts.css` and each font's `OFL.txt`; font files are cached for a year (`immutable`), the rest of `/static/` is still revalidated. Visitors' addresses are no longer sent to Google when a page opens: Google Fonts leaves the privacy policy's list of services, and the app works without a connection to Google. |
| 1.39 | 2026-12-19 | Project maintainer | Talk's tips are for the learner, never Sensei's own notes: a small local model (gemma3:4b) wrote notes to itself in `TIP` ("(Learner said “…” - unclear. Likely intended to say “…”)", "(New conversation starting)"), which were shown, said aloud and listed in the summary. The prompt now asks for a tip said to the learner as "you", with two examples, never a note about them and never in brackets, and `talk.parse()` leaves out a tip wholly in brackets or one that speaks of the learner, the user or the conversation starting (`_tip`), so tips already saved are cleaned when shown. `tests/test_talk.py`. |
| 1.40 | 2026-12-19 | Project maintainer | Daylight on the public kanji, word and grammar pages and on the offline page: they follow the theme chosen in the app, with one line in the head that reads it from the browser (`theme` in local storage) before the page is drawn, and the same washi colours (`pages.css` and `offline.html` set them as tokens, the four colours written in place included). The pages still need no JavaScript: without that line they are night. The primary button on the public pages had light text on light wisteria; its text is now dark ink by night and white by day. |
| 1.41 | 2026-12-20 | Project maintainer | Sensei's whiteboard laid out as a real board (Article 4.14): what Sensei notes about a line goes beside it, on the right, instead of under everything. The page works out each step's place before drawing (`boardLayout` in `app.js`): rows down the board, each with its line or table and up to two things about it (a note, a kanji, a short word's pitch); a note that introduces what follows (ending in ":" or "?") gets its own row. Nothing changes in the board format, so boards from any model, the sample boards and saved boards all get it. On a narrow board the notes go under their line. |
| 1.42 | 2026-12-21 | Project maintainer | Sensei measured on the local model, gemma3:4b (Article 10.5), and what the measurement showed fixed: `python -m app.evals` failed at once since v1.28 (a variable named like the function that runs the evaluation); the whiteboard's examples now carry a "say" and the prompt says there is no "say" step, and words written as a step of their own are said with the step before instead of being left off (gemma's boards were almost silent); a correction that changes nothing but punctuation or spaces is no longer saved (gemma "corrected" 。 to ？), and the evaluation grades the corrections the app keeps; the note next to the learner's message now also asks for English (gemma explained in Japanese). gemma3:4b still misses most mistakes and calls 本を読むました and 寒いでした correct: Gemini stays the model for real study. |
| 1.43 | 2026-12-21 | Project maintainer | Corrections Sensei made but didn't log are asked for again (Article 10.5): when the learner wrote Japanese of their own (five characters or more in a row) and the reply logged no correction, the same model is asked once more, in JSON mode, for the list of corrections that reply made (`tutor.log_request`, feature `chat-log`, counted in tokens only); what comes back passes the same checks (written by the learner, more than punctuation). Gemini only (`tutor.asks_again`): measured, Gemini Flash-Lite logged 14 of 14 fixes with it (7 before), all right, with no false alarm, while gemma3:4b mostly listed wrong fixes of its own. Romaji written again in Japanese script with the same sounds is no longer saved as a correction (`checks.transcribed`). The evaluation asks again as the chat does and keeps only what the chat keeps; 広くありません is now accepted for 広いじゃないです. |
| 1.44 | 2026-12-21 | Project maintainer | The Review tab (Article 4.2). Words are also asked the other way round: once a word's meaning card is known (FSRS `Review` state, stability of 3 days or more) it gets a `recall` card in `deck_cards`, which shows the meaning (and the example sentence with the word left out) and asks for the word, typed in romaji or kana or as written; at most 10 start a day (`deck_api.add_recall_cards`, called by the review, the home stats and today's plan). `deck_cards.kind` now allows `'recall'`; older databases have the table made again with the same rows and ids (`db._allow_recall_cards`). The learner's own fix of a mistake card is checked against Sensei's (`POST /api/deck/check-correction`, `checks.same_sentence` and `checks.sentence_diff`): the same, the same sounds written another way, or different, with where they differ; a different one may still be right, so the learner still grades it. Readings may be typed in kana too (`checks.reading_answer`). The end of a session lists the cards missed, offers to go over them once more without grading, and says how many reviews are due in the next 24 hours (`due_next_day` in `/api/kana/stats`). |
| 1.45 | 2026-12-22 | Project maintainer | Sensei's *Listen* button reads the whole reply in order (Article 4.8): the English in Sensei's English voice, the Japanese sentences in the learner's Japanese voice, with pauses around the Japanese; it read only the Japanese, glued into one text that was often too long for VOICEVOX, so the browser's voice said it instead. Pieces grow (80, 110, 220 characters) so each is ready in time; the English is played a little quieter to match; *Stop* while it reads. |
| 1.46 | 2026-12-22 | Project maintainer | Sensei's voice (Article 4.8): the chat's *Listen* reads a reply with one voice that speaks English and Japanese (Gemini's speech model, voice Charon, `app/reply_voice.py`), in parts, recordings checked for length (never read twice) and kept; `GET /api/tts/reply/{message_id}` and `/{part}`. Without a key, offline, or when the allowance is used up, the app's two voices read it, a part at a time. On the website part of Plus: a `listen` allowance (free 0, Plus 40 recordings a day), and speech priced apart in the cost report. |
| 1.47 | 2026-12-23 | Project maintainer | Review sessions (Article 4, Reviews): a chosen size (10, 20, 50 or all), *Keep going* when more are due; due cards the likeliest to be remembered first (better after days away than oldest-due first), new cards last; recall cards wait while more than 30 are due; the last answer can be undone (`POST /api/review/undo`, a `before` snapshot kept with each review). |
| 1.48 | 2026-12-23 | Project maintainer | Card care and what to review (Article 4, Reviews): in the Notebook a word's meaning or a correction can be edited, paused (`deck_cards.suspended`; also from its review card) or started again; the Review page reviews everything due or one part: kana, saved words, one JLPT level's words, corrections or kanji (`GET /api/deck/review?only=&level=`); `PATCH /api/vocab/{vocab_id}`, `PATCH /api/mistakes/{mistake_id}`, `POST /api/deck/suspend`, `POST /api/deck/reset`. |
| 1.49 | 2026-12-23 | Project maintainer | Sentence cards (Article 4, Reviews): the example sentences of finished lessons, five a day, become listening cards (hear it, type what you heard if you like, grade) and grammar cards (a particle or a verb ending left out, the lesson's own point first); `app/sentence_cards.py`, table `sentences`, card kinds `listen` and `grammar` (`deck_cards` made again for its `CHECK`, keeping every column), `POST /api/deck/check-blank`, `GET /api/sentences`; the Review page's *Sentences* and the Notebook's tab. |
| 1.50 | 2026-12-23 | Project maintainer | The page's script, until then a single file of 7,915 lines (`app.js`), cut along its sections into 13 parts (`app/static/js/`, Article 6.1), loaded in order by `index.html` as plain scripts sharing one scope: no code changed, except that the table of views moved to the last part; a test loads the parts in order against a stand-in for the browser (`tests/page_load.js`). |
| 1.51 | 2026-12-23 | Project maintainer | Movement in the page (Article 3.8, *Motion*), with the browser's own Web Animations and no library: a page fades up as it opens and the sidebar's highlight glides to it; in Review an answer unfolds, an answered card leaves sideways (left when missed) and the next rises, the bar eases on, a right typed answer gets a red 良 seal and a wrong one a shake, and the end of a session counts its numbers up under a few falling petals, with a hanamaru round the moon when nothing was missed; Today's moon waxes from the phase last seen, its week fills day by day and its counts count up; Sensei's writing shows a brush stroke and a new reply's corrections unfold; a Notebook row folds away when removed and a pause tag fades in; waiting is an ink wash instead of a spinner. With reduced motion asked for, things fade in place instead of moving. |
| 1.52 | 2026-12-23 | Project maintainer | Whatever Sensei is writing can be stopped (Article 3.8, *Stopping Sensei*): in the chat Send becomes Stop (or Esc) and what was written so far stays on screen, unsaved, with Ask again; in Talk the mic stops the reply being written; the whiteboard and the daily story have a Stop button. On the server a stopped board or story stops being written (`app/disconnect.py`), and a streamed reply ends at its next piece; the middleware that marks the page's files for revalidation is now plain ASGI (`app/main.py::RevalidateUIFiles`), as one made with `@app.middleware("http")` kept the routes from seeing the page stop. |
| 1.53 | 2026-12-23 | Project maintainer | A job the learner stops no longer counts toward the daily allowances (Article 10, *Plans and daily allowances*): a whiteboard stopped during its fix-up round, or a story stopped after one of its calls, used up a board and a Sensei reply, or a story call, with nothing shown. `disconnect.unless_gone` watches the job's usage records (`usage.start_job`) and, when the page stops waiting, marks them unfinished (`usage.stopped`); their tokens still count toward the token allowance. A stopped chat or Talk reply never counted, as it never finished. |
| 1.54 | 2026-12-23 | Project maintainer | More movement in the theme (Article 3.8, *Motion*): night and daylight spread from the switch like ink (View Transitions); a right pick in a quiz, a mock test or a reading or listening question is sealed 良, a wrong one shakes and the right one glows; today's plan draws the tick of a step just done in ink and stamps 済 when it's all done; a finished lesson carries a 済 seal, stamped the first time it's shown; a level finished fills to its full moon, with a halo and falling petals, before the next level's moon rises; a saved word flies into the Notebook; the badge of cards due nods when its number changes. |
| 1.55 | 2026-12-24 | Project maintainer | A third set of movement (Article 3.8, *Motion*): quiz and mock-test scores drawn as an ensō with a 良 or 合格 seal; a grammar card's right answer drops into the sentence's gap; ripples spread from a play button while it plays (`speak()` now says when the voice stops); a story's new words are marked as with a highlighter; Sensei's newest words come out of a soft blur; kana just studied light up on the chart like lanterns; the Notebook's tabs turn like pages; the streak hangs from a paper lantern that swings and glows when it grows; a review session opens with its cards dealt. A new test fails when two of the page's parts define the same name (the whiteboard's `inkIn` had replaced the chat's). |
| 1.56 | 2026-12-24 | Project maintainer | Practice redesigned as drawn on the design canvas (Article 3.8, *Practice*): a Practice page (`#study`, the sidebar's Practice) with the cards due now by part, a pile, a 20-card session or one part, the week ahead as seven bars, two ready-made quizzes, the last mock score in a ring, and this week's misses to go over; Practice, Review, Quiz and Mock tests as four tabs; the review session's marks (one per card: right, to see again, this one, to come), its settings folded behind a sliders button, the card on a pile with its kind and level, and the grade buttons under it saying when the card comes back ("Good · in 4 days", `srs.intervals()`); the quiz set up in three steps (what, which kinds, how many) beside a summary, its result remembering what it was on (`quiz_sessions.about`). New endpoint `GET /api/practice` (`app/practice_api.py`); `tests/test_practice.py`. |
| 1.57 | 2026-12-24 | Project maintainer | Today, Lessons, Sensei and the Notebook redesigned as drawn on a second design canvas (Article 3.8, *Pages*), Today keeping its moon box as it was: Today gains a line of what is left of the plan under the greeting, the streak as a card with the longest streak (`streak_best` in `/api/kana/stats`), the plan beside the week, today so far and two questions for Sensei from this week's misses; Lessons shows the next lesson large with an example, the level as a path (finished runs folded), and how far the level has come; Sensei's chat has a heading with Chat, Talk and Whiteboard, replies in cards, corrections as "One fix" cards, "Explain on the whiteboard" under each reply, and beside the chat its corrections and the words saved from it; the Notebook has tabs with counts, search and a status filter, words as cards with one open beside them (`GET /api/vocab/{vocab_id}`). `/api/practice`'s misses now say which part they are from. |
| 1.58 | 2026-12-24 | Project maintainer | Kana, Words, Kanji, Read & listen, Progress and Talk redesigned as drawn on a third design canvas (Article 3.8, *Pages (v1.58)*): the kana chart in its card coloured by status (the next set dashed, later ones dimmed) beside the next set, this week's misses (`missed_week` in `GET /api/kana/groups`) and writing; Words with the next 5, 10 or 20 words to learn and the list as a table with when each word comes back (`due` in `GET /api/words`); Kanji with the chosen kanji opened beside the tiles; Read & listen as one page (`#reading`, and `#listening` without an item) with the next text and conversation and every text of the level; Progress with the five levels as moons, the pace of the last four weeks and when the level is covered at it (`pace` and `totals.mock_tests` in `GET /api/progress`), and a quiz on the weakest skill; Talk with the scenes as chips and, beside the conversation, the scene's goal as steps that tick off, phrases for it (`role`, `steps` and `phrases` in `GET /api/talk/scenarios`, `talk.SCENE_GUIDES`) and a tick under each line with nothing to fix. 343 tests. |
| 1.59 | 2026-12-24 | Project maintainer | A lesson, a reading passage, a listening item, mock tests and shadowing redesigned as drawn on a fourth design canvas, the whiteboard kept as it was (Article 3.8, *Pages (v1.59)*): a lesson in four numbered parts with a step tracker, examples ticked when said well, its words beside it (`POST /api/lessons/{lesson_id}/words`) and a quick check that finishes the lesson at 80% or more (`get_lesson` gives `prev_id`, `prev_title`, `next_title`, `level_size`); a passage on a paper card with its questions beside it, the sentence holding each answer marked once checked and a translation switch; a listening item with a block per spoken line; mock tests with the last result (`latest` in `GET /api/mock`: score, sections against their minimums, question groups) and the level's tests against its pass line; shadowing one line at a time beside the set's best scores. 346 tests. |
| 1.60 | 2026-12-24 | Project maintainer | A story, the mistakes, a word, a kanji, a mock test's results, the account, the welcome page and sign-in redesigned as drawn on a fifth design canvas, with quieter motion everywhere (Article 3.8, *Pages (v1.60)* and *Motion (v1.60)*): one easing curve, five lengths from 120 to 700 ms, nothing moving more than 8 px or growing past its size, nothing looping unless a voice plays or the mic listens; no shakes, petals, flying words, dealt cards, page turns, swings or counting up. `GET /api/missed` gives `cleared_recent`; `GET /api/words/{word_id}` gives `due` and the word's `kanji`; `GET /api/words/{word_id}/pitch` gives its pitch from the voice engine. 349 tests. |
| 1.61 | 2026-12-24 | Project maintainer | *Your data* moved from Today to the Account page. The local app, which has no account, now has an *Account & data* page too (`#account`, linked from the foot of the sidebar; `renderLocalAccount` in `home.js`): the data file with *Download a backup* and *Restore from a file*, the daily copies each with *Restore*, where they are kept and how to move to another computer. On the website, the Account page's *Your data* card stays as it was. 349 tests. |
| 1.62 | 2026-12-24 | Project maintainer | The last pages redesigned as drawn on a sixth design canvas, with the same quiet motion (Article 3.8, *Pages (v1.62)*): a kana set studied one kana at a time with its steps along the top, a word with each kana and its stroke order beside it; a quiz on the page with a mark for every question and why folding open under the choices, and its result with a ring, bars by kind, the misses and what is worth another look; writing kanji from memory on a paper pad beside what counts as a review; Stories with today's story to write or read and the earlier ones beside it; the shadowing sets with two words compared by pitch, the set to carry on with and the lesson sentences; About you beside a sketch of how Sensei might start; the privacy policy, the terms and the credits with what is on the page listed beside them. The mock test's section bars, which shared a class name with its sticky top bar and showed empty, are drawn again. 349 tests. |
| 1.63 | 2026-12-24 | Project maintainer | The study room's own gestures brought back after v1.60 had quietened them (Article 3.8, *Motion (v1.63)*): night and daylight spreading from the switch, a saved word flying into the Notebook, rings round a play button while a voice plays, Sensei's words out of a soft blur, a seal stamped down, an ensō drawn with its number counting up, a grammar answer dropping into its gap, an answered card leaving sideways, the Notebook turning its page, a finished level's halo, the streak's lantern swinging, kana lighting up like lanterns, the week's bars growing and hover lifts. Petals, the shake of a wrong answer and the dealt cards stay out. 349 tests. |
| 1.64 | 2026-12-25 | Project maintainer | Every page checked in daylight for the contrast of its text against what is behind it (Article 3.8, *Daylight contrast (v1.64)*): *Learning* and *Mastered* written in deeper colours of their own on paper, a darker seal red for mistakes, a darker gold for the legal drafts' gaps, a white tick on a finished lesson step, the romaji on a coloured kana or kanji square less faded, and the kana rows further on no longer faded (an empty square tells them apart). |
| 1.65 | 2026-12-25 | Project maintainer | The public kanji, word and grammar pages drawn like the app's own (Article 3.8, *Public pages (v1.65)*): a kanji or word large at the top with its meaning and a button into the app, cards on a main column (readings, stroke order, meanings, example sentences, a lesson's points) beside a side column (its facts, its kanji, the words of a lesson, studying it in Kotozuki, the neighbours), in the app's fonts, served by the app (`static/fonts/pages-fonts.css`); the addresses, titles, descriptions and what search engines read are unchanged. |
| 1.66 | 2026-12-30 | Project maintainer | The review session redesigned and animated again (Article 3.8, *Review session: Moonrise (v1.66)*): a night sky over hills, each card a dark moon that its answer fills with light, the cards known flying up to an arc of small moons as full as their grades, the missed ones sinking behind the hills; the four grades as moons on a line with the day each brings the card back; a kanji written on the moon itself; an end screen with an ensō, the missed cards and when each card comes back. *Say answers aloud* now holds for every kind of card. |
| 1.67 | 2026-12-30 | Project maintainer | How a card goes through its stages put right (Article 4.2, *Stages (v1.67)*): a right but slow kana moves on while it is being learned, no card passes from *Learning* straight to *Mastered*, and a review session can end with another round of the kana one right answer from *Known*; the chart says what takes each kana further. |
| 1.68 | 2026-12-31 | Project maintainer | The kana pages redesigned as lanterns (Article 3.8, *Kana lanterns (v1.68)*): each kana a paper lantern as bright as it is known, the rows on cords, a kana written on its lantern while a set is learned and lit in the quick check, and only the lanterns that changed lighting up on the chart. |
| 1.69 | 2026-12-31 | Project maintainer | The kanji lists redesigned as lanterns too (Article 3.8, *Kanji lanterns (v1.69)*): five kanji to a cord, lit as they are learned and known, a kanji chosen written on its lantern (from memory it counts as a review), long lists hung as they are scrolled; the side column stays in view on the kana and kanji pages. |
| 1.70 | 2026-12-31 | Project maintainer | A guided lesson for kanji (Article 3.8, *Kanji lesson (v1.70)*): the next five of a list watched and written on their lanterns one at a time, then lit in a quick check of their meanings and put in the reviews; the same code as the kana sets; `POST /api/kanji/learn` replaces `learn-next`. |
| 1.71 | 2027-01-01 | Project maintainer | Small design fixes (Article 3.8, *Small design fixes (v1.71)*): one font on every control, the plan's alignment, days without study, one moon for each level, chart colours from the app's palette, and the section menu and *Today* on phones. |
| 1.72 | 2027-01-01 | Project maintainer | *Today* redesigned as an evening scene (Article 3.8, *Today as an evening (v1.72)*): the plan's steps are lanterns on a cord to a house whose windows light when all are done, under the level's moon; the week as seven small moons; the sky follows the time of day. |
| 1.73 | 2027-01-01 | Project maintainer | The quiz's questions are lanterns on a cord, lit by right answers and crossed out by misses, and its score is an ensō that paints itself again (Article 3.8, *The quiz's lanterns and its ensō (v1.73)*). |
| 1.74 | 2027-01-01 | Project maintainer | A level's lessons are stone lanterns along a trail over the hills: lit and sealed when done, a traveller before the lesson to do next, the gate to the next level at the end (Article 3.8, *The lessons as a trail (v1.74)*). |
| 1.75 | 2027-01-01 | Project maintainer | Talk is a lake at night: the moon is the microphone and fills as the learner speaks, Sensei's voice sends rings over the water, and the scene's goal is the lanterns on the shore (Article 3.8, *Talk as a lake at night (v1.75)*). |

**Scope.** This annex describes the system as it exists in the repository at the code baseline above. Every statement about behaviour was checked against the source; file paths and function names are given so that each claim can be verified. Figures such as table counts, route counts and content counts were extracted from the running code, not estimated.

**Status labels.** The system is part way through a transition from a personal desktop tool to a hosted product. To keep the two apart, the following labels are used throughout:

| Label | Meaning |
|---|---|
| **Implemented** | Present in the code at the baseline commit and exercised by the application or its tests. |
| **Partial** | Code exists but is incomplete or not yet wired to a user-facing flow. |
| **Planned** | Agreed in the product plan but not present in the code. |
| **Proposed** | A recommendation made by this document; not agreed and not implemented. |

**Conventions.** `monospace` denotes code identifiers, paths and HTTP routes. Paths are relative to the repository root. "The learner" is the end user studying Japanese. "Local edition" and "website edition" refer to the two run modes selected by `TUTOR_MODE` (Article 1.1). Timestamps in the database are Unix seconds stored as `REAL`.

<!-- toc -->
**Table of contents**

- [Document control](#document-control)
- [Article 1 — System Overview and Architecture](#article-1--system-overview-and-architecture)
  - [1.1 Purpose and scope](#11-purpose-and-scope)
  - [1.2 Main capabilities](#12-main-capabilities)
  - [1.3 Architectural principles](#13-architectural-principles)
  - [1.4 High-level architecture](#14-high-level-architecture)
  - [1.5 Component architecture](#15-component-architecture)
  - [1.6 Main request and data flows](#16-main-request-and-data-flows)
  - [1.7 Actors](#17-actors)
  - [1.8 Major architectural decisions](#18-major-architectural-decisions)
- [Article 2 — Deployment Architecture and Infrastructure](#article-2--deployment-architecture-and-infrastructure)
  - [2.1 Current deployment: local edition](#21-current-deployment-local-edition)
  - [2.2 Processes and ports](#22-processes-and-ports)
  - [2.3 Website edition topology](#23-website-edition-topology)
  - [2.4 Routing and URL space](#24-routing-and-url-space)
  - [2.5 Environment configuration](#25-environment-configuration)
  - [2.6 Persistent storage](#26-persistent-storage)
  - [2.7 Environments](#27-environments)
- [Article 3 — Detailed Component and Module Specifications](#article-3--detailed-component-and-module-specifications)
  - [3.1 Component summary](#31-component-summary)
  - [3.2 Platform core](#32-platform-core)
  - [3.3 Study-domain routers](#33-study-domain-routers)
  - [3.4 AI layer](#34-ai-layer)
  - [3.5 Language services](#35-language-services)
  - [3.6 Audio services](#36-audio-services)
  - [3.7 Content modules](#37-content-modules)
  - [3.8 Front-end single-page application](#38-front-end-single-page-application)
- [Article 4 — Core Business Logic and System Workflows](#article-4--core-business-logic-and-system-workflows)
  - [4.1 The learning loop](#41-the-learning-loop)
  - [4.2 Spaced repetition](#42-spaced-repetition)
  - [4.3 Kana unlock](#43-kana-unlock)
  - [4.4 Lessons](#44-lessons)
  - [4.5 Today's plan](#45-todays-plan)
  - [4.6 Reading, listening and the mistakes page](#46-reading-listening-and-the-mistakes-page)
  - [4.7 Mock tests](#47-mock-tests)
  - [4.8 Sensei chat](#48-sensei-chat)
  - [4.9 Talk mode](#49-talk-mode)
  - [4.10 Daily stories](#410-daily-stories)
  - [4.11 Pitch-accent shadowing](#411-pitch-accent-shadowing)
  - [4.12 Validation and business rules](#412-validation-and-business-rules)
  - [4.13 Failure and recovery scenarios](#413-failure-and-recovery-scenarios)
  - [4.14 Sensei's whiteboard (in progress)](#414-senseis-whiteboard-in-progress)
- [Article 5 — Complete Data Model and Database Architecture](#article-5--complete-data-model-and-database-architecture)
  - [5.1 Database technology and design principles](#51-database-technology-and-design-principles)
  - [5.2 Entity relationship diagrams](#52-entity-relationship-diagrams)
  - [5.3 Learner database: review cards](#53-learner-database-review-cards)
  - [5.4 Learner database: content, conversations and results](#54-learner-database-content-conversations-and-results)
  - [5.5 Accounts database (website edition)](#55-accounts-database-website-edition)
  - [5.6 Reference data stores](#56-reference-data-stores)
  - [5.7 Relationships and referential integrity](#57-relationships-and-referential-integrity)
  - [5.8 Migrations](#58-migrations)
  - [5.9 Data validation, lifecycle and retention](#59-data-validation-lifecycle-and-retention)
- [Article 6 — API Architecture and Endpoint Specifications](#article-6--api-architecture-and-endpoint-specifications)
  - [6.1 Conventions](#61-conventions)
  - [6.2 Authentication and permissions](#62-authentication-and-permissions)
  - [6.3 Endpoint summary](#63-endpoint-summary)
  - [6.4 Detailed specifications of key endpoints](#64-detailed-specifications-of-key-endpoints)
  - [6.5 Validation rules](#65-validation-rules)
  - [6.6 Status codes](#66-status-codes)
- [Article 7 — Authentication, Authorization and User Management](#article-7--authentication-authorization-and-user-management)
  - [7.1 Local edition](#71-local-edition)
  - [7.2 Website edition: sign-in and sessions (Implemented)](#72-website-edition-sign-in-and-sessions-implemented)
  - [7.3 What is not implemented](#73-what-is-not-implemented)
  - [7.4 Authorization model](#74-authorization-model)
  - [7.5 Account lifecycle](#75-account-lifecycle)
  - [7.6 Security considerations](#76-security-considerations)
- [Article 8 — External Integrations and Third-Party Services](#article-8--external-integrations-and-third-party-services)
  - [8.1 Overview](#81-overview)
  - [8.2 Language-model providers](#82-language-model-providers)
  - [8.3 VOICEVOX engine](#83-voicevox-engine)
  - [8.4 Speech recognition](#84-speech-recognition)
  - [8.5 Data exchanged](#85-data-exchanged)
- [Article 9 — Background Processing and Task Management](#article-9--background-processing-and-task-management)
  - [9.1 Execution model](#91-execution-model)
  - [9.2 Idempotency and retries](#92-idempotency-and-retries)
  - [9.3 Concurrency management](#93-concurrency-management)
- [Article 10 — Artificial Intelligence Architecture](#article-10--artificial-intelligence-architecture)
  - [10.1 Overview](#101-overview)
  - [10.2 Models and providers](#102-models-and-providers)
  - [10.3 Prompt architecture](#103-prompt-architecture)
  - [10.4 Context and memory management](#104-context-and-memory-management)
  - [10.5 Guardrails and quality control](#105-guardrails-and-quality-control)
  - [10.6 Token and cost management](#106-token-and-cost-management)
  - [10.7 Error handling and safeguards](#107-error-handling-and-safeguards)
- [Article 11 — Security Architecture](#article-11--security-architecture)
  - [11.1 Attack surface](#111-attack-surface)
  - [11.2 Secrets management](#112-secrets-management)
  - [11.3 Input validation](#113-input-validation)
  - [11.4 Data protection and isolation](#114-data-protection-and-isolation)
  - [11.5 File upload security](#115-file-upload-security)
  - [11.6 Network security](#116-network-security)
  - [11.7 Known limitations and recommendations](#117-known-limitations-and-recommendations)
- [Article 12 — File and Storage Management](#article-12--file-and-storage-management)
  - [12.1 Storage architecture](#121-storage-architecture)
  - [12.2 Uploads](#122-uploads)
  - [12.3 Downloads and generated files](#123-downloads-and-generated-files)
  - [12.4 Naming conventions](#124-naming-conventions)
  - [12.5 Retention and deletion](#125-retention-and-deletion)
- [Article 13 — Testing and Quality Assurance](#article-13--testing-and-quality-assurance)
  - [13.1 Testing architecture](#131-testing-architecture)
  - [13.2 Critical scenarios and coverage](#132-critical-scenarios-and-coverage)
  - [13.3 Known testing gaps](#133-known-testing-gaps)
- [Article 14 — Logging, Monitoring and Observability](#article-14--logging-monitoring-and-observability)
  - [14.1 Current state](#141-current-state)
  - [14.2 Recommendations (Proposed)](#142-recommendations-proposed)
- [Article 15 — CI/CD and Deployment Procedures](#article-15--cicd-and-deployment-procedures)
  - [15.1 Version control](#151-version-control)
  - [15.2 Build and release](#152-build-and-release)
  - [15.3 Pipeline](#153-pipeline)
  - [15.4 Deployment, migrations and rollback](#154-deployment-migrations-and-rollback)
- [Article 16 — Performance, Scalability and Reliability](#article-16--performance-scalability-and-reliability)
  - [16.1 Performance observations](#161-performance-observations)
  - [16.2 Caching](#162-caching)
  - [16.3 Scalability](#163-scalability)
  - [16.4 Reliability, backup and disaster recovery](#164-reliability-backup-and-disaster-recovery)
- [Article 17 — Technical Limitations and Future Improvements](#article-17--technical-limitations-and-future-improvements)
  - [17.1 Existing limitations](#171-existing-limitations)
  - [17.2 Technical debt](#172-technical-debt)
  - [17.3 Identified risks](#173-identified-risks)
  - [17.4 Proposed improvements and future evolution](#174-proposed-improvements-and-future-evolution)
- [Appendices](#appendices)
  - [Appendix A — Glossary](#appendix-a--glossary)
  - [Appendix B — Technology stack](#appendix-b--technology-stack)
  - [Appendix C — Configuration reference](#appendix-c--configuration-reference)
  - [Appendix D — Directory and file map](#appendix-d--directory-and-file-map)
  - [Appendix E — Architectural decision records](#appendix-e--architectural-decision-records)
  - [Appendix F — Document generation and references](#appendix-f--document-generation-and-references)
<!-- /toc -->

## Article 1 — System Overview and Architecture

### 1.1 Purpose and scope

Kotozuki is a Japanese-language tutor that runs in a web browser and prepares an English-speaking learner for the Japanese-Language Proficiency Test (JLPT), from level N5 (beginner) to N1 (advanced). It combines a structured, hand-written curriculum (kana, 150 grammar lessons, reading and listening practice, mock tests) with spaced-repetition reviews and an AI tutor named **Sensei** that converses in text or by voice.

The system is a single Python web application (FastAPI) that serves a static single-page front end and a JSON API. It runs in two editions from one codebase:

- **Local edition** (default, **Implemented**): one learner on their own computer. All progress is stored in one SQLite file (`data/tutor.db`). Optional local components (VOICEVOX speech synthesis, Whisper speech recognition, Ollama language models) run on the same machine.
- **Website edition** (`TUTOR_MODE=cloud`, **Implemented**): many learners on one server, each with a private SQLite database selected per request from a session cookie. Email sign-in, accounts, limits, plans and payments, backups, logs, public study pages and the installable app are implemented and tested; the deployment code is ready (Article 15) and the site goes live once the operator has rented the server and opened the accounts it needs (`docs/DEPLOY.md`).

The intended commercial model is freemium: all study features free, Sensei (chat, Talk mode and AI-written stories) as the paid feature. Plans and their daily allowances are implemented since v1.9 (a free daily taste, the full allowance on Plus). Plus costs US$9 a month or US$90 a year (`membership.PRICES`, v1.12), shown on the landing page and the upgrade card; since v1.18 it is sold through Polar as merchant of record (Article 10.6), switched on by the operator's `POLAR_*` settings.

### 1.2 Main capabilities

*Table 1 — Capabilities and where they are implemented.*

| Capability | Description | Main modules | Status |
|---|---|---|---|
| Kana trainer | Hiragana and katakana in 18 groups each (104 characters per script), learned in any order (the chart suggests the next one) and reviewed with FSRS; a chart of every kana under Learn with each one's status, answers, accuracy, next review, stroke order and a few words that use it; stroke-order animation on each study card, a writing pad (trace or from memory) and a "Write it" practice mode, graded stroke by stroke like kanji; free practice shows every kana once, then asks more of what you miss and less of what you know | `app/kana.py`, `app/kana_api.py` | Implemented (stroke order needs KanjiVG) |
| Lessons | 150 hand-written grammar lessons (30 per level N5–N1) with 596 examples and 776 vocabulary items | `app/lessons.py`, `app/lessons_api.py` | Implemented |
| Reviews (SRS) | Spaced repetition for kana, saved words, Sensei's corrections and kanji (FSRS, desired retention 0.9) | `app/srs.py`, `app/deck_api.py`, `app/kanji_api.py` | Implemented |
| Dictionary | Click any Japanese word to look it up in JMdict and save it | `app/dictionary.py`, `app/deck_api.py` | Implemented (needs JMdict download) |
| JLPT word lists | 7,965 words by level with example sentences | `app/words.py`, `app/words_api.py` | Implemented |
| Kanji | 2,138 kanji with readings, meanings, stroke-order animation, handwriting practice graded in the browser | `app/kanji.py`, `app/kanji_api.py` | Implemented (needs KANJIDIC2 + KanjiVG) |
| Reading and listening | 109 passages (190 questions) and 165 listening items in six JLPT question types | `app/reading.py`, `app/listening.py` and their `_api` modules | Implemented |
| Quizzes and mock tests | Generated quizzes (8 question types) and timed mock tests with estimated JLPT scoring | `app/quiz.py`, `app/mock.py` | Implemented |
| Mistakes page | Reading and listening questions whose latest answer was wrong | `app/missed_api.py` | Implemented |
| Today's plan and progress | Daily checklist and progress dashboard | `app/plan_api.py`, `app/progress_api.py` | Implemented |
| Sensei chat | Streaming AI tutor with a hidden mistake log that feeds the reviews | `app/chat_api.py`, `app/tutor.py`, `app/llm.py` | Implemented |
| Talk mode | Spoken role-play conversations (8 scenarios) with speech recognition and synthesis | `app/talk.py`, `app/chat_api.py`, front end | Implemented |
| Daily stories | AI-written stories restricted to the learner's known words, verified by the app | `app/story.py`, `app/story_api.py` | Implemented |
| Sensei's whiteboard | Answers drawn step by step on a board while Sensei speaks: Japanese lines, circles, arrows, tables, kanji strokes, pitch accents, every step checked by the app | `app/board.py`, `app/board_api.py` | Implemented (v1.23: format, checks, route; v1.24: the player in the page; v1.25: part of Plus on the website, sample boards, saved boards) |
| Pitch-accent shadowing | Compares the learner's recorded melody with the model voice, mora by mora | `app/pitch.py`, `app/pitch_api.py` | Implemented (needs VOICEVOX) |
| Speech recognition | Japanese speech-to-text: a local Whisper model (local edition); the browser's own recognition for the 🎤 buttons and Gemini for Talk (website) | `app/speech.py`, `app/speech_api.py`, `app/llm.py` | Implemented |
| Speech synthesis | Natural Japanese voices from a local VOICEVOX engine, cached on disk; fixed content pre-rendered to MP3 so it plays without the engine | `app/tts.py`, `app/tts_api.py`, `app/audio.py` | Implemented (optional) |
| Backups | Daily database copies, download and restore | `app/backup_api.py` | Implemented (local edition) |
| Off-site backups | Nightly encrypted copies of the website's data, kept 30 days, weekly restore drill | `app/offsite.py`, `docs/RESTORE.md` | Implemented (website, v1.15) |
| Two editions | Same code as local app or multi-learner website | `app/edition.py`, `app/accounts.py`, `app/db.py` | Implemented (website not yet live) |
| Plans and billing | Free and Plus plans with daily AI allowances; Plus sold through Polar | `app/membership.py`, `app/usage.py`, `app/billing.py` | Implemented (v1.18; live once the operator sets up Polar) |
| Installable app | Add Kotozuki to a phone's home screen or a computer's apps; an offline page when there is no connection | `app/static/manifest.webmanifest`, `app/static/sw.js`, `app/static/offline.html` | Implemented (v1.21, website) |
| Public study pages | A page for every JLPT kanji, word and grammar lesson, readable without an account or JavaScript, with a sitemap for search engines | `app/pages.py`, `app/static/pages.css` | Implemented (v1.19, grammar and sitemap v1.20) |

### 1.3 Architectural principles

The following principles are visible in the code and its comments; they are the criteria used to settle design trade-offs.

1. **Verified content over generated content.** Readings, answer keys, lessons, word lists and test questions come from hand-written modules or dictionaries, never from the language model (`app/furigana.py`, `app/quiz.py`, `app/mock.py` module docstrings). Where the AI does write content (stories), the application checks every word and re-asks the comprehension questions before showing them (`app/story.py`).
2. **The AI writes, the application verifies.** Machine-readable side channels in AI replies (the `<corrections>` mistake log, the `JA/EN/SAY/TIP` talk format, the story JSON) are parsed and validated; anything that fails validation is dropped rather than shown (`app/tutor.py::split_corrections`, `app/talk.py::parse`, `app/story.py::parse`).
3. **Local-first, graceful degradation.** Every optional component can be missing: without VOICEVOX the browser's own voice is used; without Whisper the learner types; without JMdict lookups report "not available"; without an AI key Sensei shows a configuration message. CONTRIBUTING.md states this as a rule.
4. **One codebase, two editions.** A single switch (`TUTOR_MODE`) selects local or website behaviour. Website-only behaviour is confined to `app/edition.py` and `app/accounts.py`; local-only routes carry a declarative dependency (`local_only`).
5. **One database per learner.** Every learner's progress lives in its own SQLite file with the same schema, so no query needs a user filter and no forgotten filter can leak data (`app/db.py`, ADR-03 in Appendix E).
6. **No build step.** The front end is plain HTML, CSS and JavaScript served as static files; there is no bundler, framework or transpiler (`app/static/`).
7. **Small, explicit dependencies.** Ten pinned runtime packages (`requirements.txt`); provider APIs are called with a small hand-written client rather than vendor SDKs (`app/llm.py`).

### 1.4 High-level architecture

The system is a monolith: one Uvicorn process hosts the API, serves the front end and talks to the optional local engines. Figure 1 shows the runtime components and their connections in the local edition; the website edition differs only in where the learner databases live and in the middleware that selects them (Article 2.3).

*Figure 1 — High-level architecture (local edition).*

```mermaid
flowchart LR
  B["<b>Learner's browser</b><br/>single-page app<br/>MediaRecorder<br/>Web Speech (fallback voice)"]
  subgraph S["Uvicorn process · FastAPI app"]
    MW["Middleware<br/>LearnerDatabase<br/>cache revalidation"] --> API["95 JSON API routes<br/>23 routers"]
    API --> DOM["Domain modules<br/>lessons · srs · quiz<br/>mock · story · pitch"]
    API --> LANG["Language services<br/>furigana · dictionary"]
    API --> STT["Speech recognition<br/>faster-whisper (CPU)"]
  end
  B -- "JSON · SSE · audio" --> MW
  DOM --> DB[("data/tutor.db")]
  LANG --> REF[("jmdict.db · kanji.json<br/>KanjiVG")]
  API ---> CACHE[("data/tts_cache")]
  API --->|"HTTP"| VV["VOICEVOX engine<br/>:50021"]
  API --->|"HTTPS"| GEM["Google Gemini API"]
  API --->|"HTTP"| OLL["Ollama :11434"]
```

### 1.5 Component architecture

Inside the process, code is organised in three layers (Figure 2): **routers** (`app/*_api.py`, one FastAPI `APIRouter` each) handle HTTP concerns and validation; **domain and service modules** hold the logic and the content; **stores** are reached only through `app/db.py::connect()` (learner data), `app/accounts.py::connect()` (website accounts) or read-only reference indexes.

*Figure 2 — Component architecture (layers and main dependencies).*

```mermaid
flowchart LR
  subgraph R["Routers · app/*_api.py"]
    r1["<b>Study</b><br/>kana · lessons · deck · kanji<br/>words · quiz · mock · reading<br/>listening · missed · plan · progress"]
    r2["<b>AI and audio</b><br/>chat · story · pitch<br/>speech · tts"]
    r3["<b>Platform</b><br/>backup · credits · edition"]
  end
  subgraph S["Domain and service modules"]
    s1["<b>Content</b>: lessons · reading · listening<br/>mock grammar · words · kana · kanji"]
    s2["<b>Logic</b>: srs (FSRS) · quiz · mock<br/>story · pitch · checks"]
    s3["<b>AI</b>: llm · tutor · talk"]
    s4["<b>Language</b>: furigana · dictionary<br/>kanji_meanings"]
    s5["<b>Audio</b>: tts · speech"]
  end
  subgraph P["Platform"]
    p2["<b>db</b><br/>connect() · schema<br/>per-request database"]
    p3["<b>accounts</b><br/>users · sessions"]
    p1["<b>config</b><br/>.env · TUTOR_MODE"]
  end
  r1 --> s1 & s2 & s4
  r2 --> s2 & s3 & s5
  r1 & r2 --> p2
  r3 --> p2 & p3
  s2 --> p2
  p2 & p3 --> p1
```

### 1.6 Main request and data flows

1. **Page load.** `GET /` returns `app/static/index.html`; the browser loads the page's script (the 13 parts in `/static/js/`, in order) and `style.css` from `/static`. A middleware (`app/main.py::RevalidateUIFiles`) marks these responses `Cache-Control: no-cache` so that browsers revalidate after an update. Routing is client-side by URL hash (`#lessons/n5-03`), see Article 3.8.
2. **Study request** (e.g. answering a kana card). The page calls `POST /api/kana/review`; the router validates the body with Pydantic, opens the learner's database through `connect()`, asks `app/srs.py` for the next FSRS schedule, writes the card and a review row, and returns the result as JSON. All such endpoints are synchronous functions executed in Starlette's worker thread pool.
3. **Sensei reply.** `POST /api/chats/{id}/messages` stores the learner's message, assembles a system prompt from the learner's progress, streams the model's reply to the browser as Server-Sent Events, strips the hidden mistake log, then saves the reply and any corrections (Article 4.8).
4. **Audio.** Japanese text is spoken through `GET /api/tts?text=…`, which returns a pre-rendered MP3 (fixed content, `app/audio.py`) or a cached or freshly synthesised WAV from VOICEVOX; recordings are posted as multipart uploads to `/api/speech/transcribe` (Whisper), `/api/speech/hear` (Talk on the website: Gemini) or `/api/pitch/{key}/check` (pitch analysis) and are never stored. On the website the 🎤 buttons use the browser's Web Speech API (`SpeechRecognition`, `ja-JP`) and send only the text.

### 1.7 Actors

*Table 2 — Internal and external actors.*

| Actor | Type | Interaction |
|---|---|---|
| Learner | Human, end user | Uses the single-page app in a browser; in the website edition, identified by a session cookie. |
| Maintainer / content author | Human, internal | Edits content modules and runs the self-checks (`python -m app.lessons`, etc.); installs optional engines and dictionaries. |
| Website operator | Human, internal | Runs the website edition (`docs/DEPLOY.md`): holds the server's keys and the Gemini, Resend, Polar and storage accounts, watches errors, costs and backups, rehearses restores (`docs/RESTORE.md`), refunds in Polar. |
| Google Gemini API | External service | Text generation for Sensei, Talk and stories over HTTPS (OpenAI-compatible endpoint); on the website also the transcription of Talk turns. |
| Browser speech recognition | External service (browser) | Web Speech API used by the website's 🎤 buttons; the browser sends the sound to its maker's service (Google for Chrome, Microsoft for Edge, Apple or on-device for Safari). Firefox has none: Whisper is used if the server has the model. |
| Ollama | Local service (optional) | Local language models over HTTP on port 11434 (local edition). |
| VOICEVOX engine | Local child process (optional) | Japanese speech synthesis and accent data over HTTP on port 50021. |
| Hugging Face Hub | External service | Source of the Whisper model files, downloaded once by faster-whisper on first use. |

### 1.8 Major architectural decisions

*Table 3 — Summary of architectural decisions (full records in Appendix E).*

| ID | Decision | Rationale (from code and history) |
|---|---|---|
| ADR-01 | FastAPI monolith serving a static SPA | One process to install and run on a learner's PC; no build tooling. |
| ADR-02 | SQLite, schema defined in code | Zero-administration storage for a single learner; idempotent schema plus a small migration list. |
| ADR-03 | One SQLite database per learner on the website | Query code unchanged between editions; isolation by construction; one file per learner to export or delete. Replaced an earlier plan to move to PostgreSQL. |
| ADR-04 | Edition switch via `TUTOR_MODE` and a context variable | Per-request database selection without passing a parameter through more than 70 call sites. |
| ADR-05 | OpenAI-compatible HTTP client for all LLM providers | Gemini and Ollama share one streaming client; the official SDK's streaming hung with Gemini. |
| ADR-06 | Readings from a morphological analyser, never from the LLM | Language models confidently produce wrong kanji readings. |
| ADR-07 | Local CPU speech engines (Whisper int8, VOICEVOX) | Free, private and offline-capable; GPU mode would add over 1 GB of NVIDIA libraries. |
| ADR-08 | FSRS for spaced repetition | Modern scheduler with a small Python package; state stored as JSON with denormalised query columns. |

## Article 2 — Deployment Architecture and Infrastructure

### 2.1 Current deployment: local edition

The only deployment in use today is the local edition on the learner's Windows PC (the Docker files for the website are described in 2.3). The application is started by `run.bat`, which creates a virtual environment if needed, installs `requirements.txt`, opens the browser and runs:

```
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Binding to `127.0.0.1` keeps the API reachable only from the same machine; this is the local edition's main access control (Article 7.1). At start-up, `app/main.py::lifespan` creates or upgrades `data/tutor.db`, starts the hourly backup task, preloads the morphological analyser and launches the VOICEVOX engine as a child process if it is installed (`app/tts.py::start`).

*Figure 3 — Deployment diagram (local edition, one Windows PC).*

```mermaid
flowchart TB
  subgraph PC["Learner's PC (Windows 11)"]
    subgraph BR["Browser (Edge / Chrome)"]
      UI["SPA at http://127.0.0.1:8000"]
    end
    subgraph PY["python.exe: Uvicorn :8000 (127.0.0.1 only)"]
      APP["FastAPI app<br/>+ faster-whisper in-process"]
    end
    VV["VOICEVOX run.exe :50021<br/>child process in a Windows job object"]
    OL["Ollama :11434<br/>(optional, separately installed)"]
    FS[("data/<br/>tutor.db · backups/ · dict/ · kanjivg/<br/>models/ · tts_cache/ · audio/ · voicevox/")]
  end
  GEM["generativelanguage.googleapis.com<br/>(Gemini, HTTPS)"]
  HF["huggingface.co<br/>(Whisper model, first use only)"]
  UI -- "HTTP" --> APP
  APP -- "HTTP" --> VV
  APP -- "HTTP" --> OL
  APP --> FS
  APP -- "HTTPS" --> GEM
  APP -. "HTTPS, once" .-> HF
```

### 2.2 Processes and ports

*Table 4 — Processes, ports and lifetimes.*

| Process | Port / binding | Started by | Lifetime | Notes |
|---|---|---|---|---|
| Uvicorn + FastAPI | `127.0.0.1:8000` | `run.bat` or `uvicorn app.main:app` | Until closed | Single worker process; async event loop plus Starlette's thread pool for synchronous endpoints. |
| VOICEVOX engine | `127.0.0.1:50021` (`VOICEVOX_URL`) | `tts.start()` during lifespan | Tied to the app by a Windows job object with `KILL_ON_JOB_CLOSE`; `tts.stop()` on shutdown | Only if `data/voicevox/engine/**/run.exe` exists and no engine already answers on the port. |
| Ollama | `localhost:11434` (`OLLAMA_BASE_URL`) | User-installed service | Independent | Optional; only contacted when the learner selects it. |
| faster-whisper | in-process | First transcription or `POST /api/speech/prepare` | Loaded once, kept in memory | CPU, int8; a lock serialises transcriptions. |

### 2.3 Website edition topology

The website edition is selected with `TUTOR_MODE=cloud` (`app/config.py`). In code, the differences from the local edition are:

- the `LearnerDatabase` ASGI middleware (`app/edition.py`) resolves the session cookie to a learner and runs the request against `data/users/<id>.db`; API calls without a valid session receive `401`;
- the account store `data/accounts.db` holds users and sessions (`app/accounts.py`);
- start-up does not open a default database or start the daily backup task;
- the server, not the learner, chooses the AI model (`app/llm.py::server_choice`); local-only routes return `403`.

**Container deployment (Implemented, not yet deployed).** Since v1.2 the repository describes the website host as code:

| File | Content |
|---|---|
| `Dockerfile` | `python:3.12.15-slim-bookworm`; installs `requirements.txt`, copies `app/`; runs Uvicorn on port 8000 as the unprivileged user `kotozuki` (uid 1000); `TUTOR_DATA_DIR=/app/data` as a volume; a health check calls `GET /api/health` every 30 s; `KOTOZUKI_VERSION` build argument (the git commit, reported by `/api/health` and the `org.opencontainers.image.revision` label); `FORWARDED_ALLOW_IPS=127.0.0.1` by default |
| `.dockerignore` | Only `requirements.txt` and `app/` enter the image (no `.env`, `data/`, `.git` or docs) |
| `docker-compose.yml` | Project `kotozuki` with four services: `app` (built image, `TUTOR_MODE=cloud`, `VOICEVOX_URL=http://voicevox:50021`, `TUTOR_ALLOWED_HOSTS=${DOMAIN}`, `FORWARDED_ALLOW_IPS=172.30.57.10`, `./data` mounted at `/app/data`; image `ghcr.io/sghaier04mouhanned/kotozuki:latest` or built locally), `voicevox` (`voicevox/voicevox_engine:cpu-0.26.2`) `caddy` (`caddy:2.11.8-alpine`, ports 80/443, fixed address `172.30.57.10` on the network `kotozuki`, subnet `172.30.57.0/24`, started once the app is healthy) and `backup` (the app's image running `python -m app.offsite daemon`, same `./data` mount and `.env`, `RESTIC_CACHE_DIR=/tmp/restic-cache`, a health check that only needs it running, so `docker compose up --wait` works; v1.15); all `restart: unless-stopped` |
| `deploy/Caddyfile` | Automatic HTTPS certificate for `$DOMAIN`, compression, security headers (HSTS, `nosniff`, `X-Frame-Options: DENY`, referrer and permissions policies), request bodies limited to 12 MB, reverse proxy to `app:8000` |
| `deploy/setup-server.sh`, `deploy/deploy.sh`, `deploy/smoke.sh` | One-time preparation of an Ubuntu 24.04 server; switching the stack to one image tag with automatic rollback; outside checks of the live site (v1.16, Article 15) |

Only Caddy publishes ports; the app and VOICEVOX are reachable only on the Compose network. Settings come from `.env` on the server (`DOMAIN`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `RESTIC_*` and the storage keys). The Whisper model is not downloaded by website visitors (Article 8.4); the operator installs it into `data/models` once. The server (Hetzner, Germany, x86 with 4 vCPU and 8 GB) is prepared once with `deploy/setup-server.sh` (Docker, unattended security updates, `ufw` allowing SSH, HTTP and HTTPS, 2 GB swap, key-only SSH, the user `deploy`, `~/kotozuki/data` owned by uid 1000) and then updated by CD (Article 15); `docs/DEPLOY.md` lists the operator's steps. Renting it is the operator's step and has not happened yet (v1.16). Figure 4 shows the request routing inside the app.

*Figure 4 — Website edition: per-request database selection behind Caddy.*

```mermaid
flowchart LR
  L1["Learner A browser"] -- "cookie kotozuki_session=…" --> RP
  L2["Learner B browser"] -- "cookie" --> RP
  RP["Caddy: HTTPS, headers<br/>(Implemented)"] --> MW
  subgraph APP["FastAPI app, TUTOR_MODE=cloud (Implemented)"]
    MW["LearnerDatabase middleware"] -- "sha256(token) lookup" --> ACC[("data/accounts.db<br/>users · sessions")]
    MW -- "contextvar = users/A.db" --> RT["Routers → connect()"]
  end
  RT --> DA[("data/users/A.db")]
  RT --> DB2[("data/users/B.db")]
```

### 2.4 Routing and URL space

*Table 5 — URL space served by the application.*

| Path | Served by | Website edition access |
|---|---|---|
| `/` | `app/main.py::index` → `static/index.html` | Public |
| `/static/*` | Starlette `StaticFiles` (`app/static/`) | Public |
| `/api/app`, `/api/health`, `/api/credits`, `/api/welcome`, `/api/legal/privacy`, `/api/legal/terms`, `/api/board/samples`, `/api/auth/request`, `/api/auth/verify`, `/api/auth/code`, `/api/auth/logout`, `/api/billing/webhook` | `app/edition.py`, `app/health_api.py`, `app/credits_api.py`, `app/welcome_api.py`, `app/legal_api.py`, `app/auth_api.py`, `app/billing.py` | Public (`PUBLIC_API`; the webhook is checked by its signature) |
| `/api/*` (all other 84 routes) | Routers in `app/*_api.py` | Valid session required (`401` otherwise) |
| `/docs`, `/redoc`, `/openapi.json` | FastAPI's built-in API documentation | Not served (disabled when `TUTOR_MODE=cloud`, since v1.1) |
| `/favicon.ico` | `app/main.py::favicon` → `static/logo.svg` | Public |
| `/manifest.webmanifest`, `/sw.js` | `app/main.py::manifest`, `service_worker` → `static/manifest.webmanifest` (`application/manifest+json`), `static/sw.js` with the image version written in (v1.21) | Public; `Cache-Control: no-cache` |
| `/kanji`, `/kanji/{n5…n1}`, `/kanji/{kanji}`, `/words`, `/words/{n5…n1}?page=`, `/words/{written form}`, `/grammar`, `/grammar/{n5…n1}`, `/grammar/{lesson id}`, `/sitemap.xml`, `/robots.txt` | `app/pages.py` (v1.19; grammar, sitemap and robots v1.20): HTML, XML and text built on the server | Public in both editions (not under `/api/`, so no session is needed); `Cache-Control: public, max-age=3600`; unknown names `404` with `noindex` |

### 2.5 Environment configuration

Configuration is read from environment variables, loaded from a git-ignored `.env` file by `python-dotenv` in `app/config.py`. `.env.example` documents every variable; the real `.env` is managed by the operator and must never be committed.

*Table 6 — Environment variables.*

| Variable | Purpose | Required | Default / example |
|---|---|---|---|
| `TUTOR_MODE` | Edition: `local` or `cloud`; any other value stops the app at start-up | No | `local` |
| `TUTOR_DATA_DIR` | Root of runtime data (`users/`, `accounts.db`, default database) | No | `data` |
| `TUTOR_DB_PATH` | Local edition's database file | No | `data/tutor.db` |
| `GEMINI_API_KEY` | Key for the Gemini API; never sent to the browser | For Gemini | `<your key>` |
| `GEMINI_MODEL` | Forces a Gemini model instead of the automatic choice | No | `gemini-flash-latest` |
| `GEMINI_HEAR_MODEL` | The model that writes down Talk turns on the website (default Flash-Lite) | No | `gemini-flash-lite-latest` |
| `RESEND_API_KEY` | Website: sends sign-in emails through Resend; unset, links go to the server log | No | — |
| `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCT_MONTH`, `POLAR_PRODUCT_YEAR` | Website: selling Plus through Polar (`app/billing.py`); all four switch it on | No | — |
| `POLAR_SANDBOX` | Website: `1` uses Polar's sandbox (test cards) | No | — |
| `ERROR_ALERT_EMAIL` | Website: where new errors are emailed (`app/errors.py`, needs `RESEND_API_KEY`) | No | — |
| `TUTOR_MAIL_FROM` | Website: the sender of sign-in emails | No | `Kotozuki <signin@` host of `TUTOR_PUBLIC_URL` `>` |
| `RESTIC_REPOSITORY`, `RESTIC_PASSWORD`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Website: where the nightly backups go and their encryption password (`app/offsite.py`) | No (backups off) | — |
| `OLLAMA_BASE_URL` | Ollama's OpenAI-compatible endpoint | No | `http://localhost:11434/v1` |
| `OLLAMA_MODEL` | Forces an Ollama model | No | `qwen3:4b` |
| `VOICEVOX_URL` | VOICEVOX engine address | No | `http://127.0.0.1:50021` |
| `DOMAIN` | Website: domain for the HTTPS certificate (Compose interpolates it into `TUTOR_ALLOWED_HOSTS` and `TUTOR_PUBLIC_URL`) | Website | `kotozuki.com` |
| `TUTOR_ALLOWED_HOSTS` | Website: host names the app answers to (comma-separated; loopback names always allowed) | No | `kotozuki.com,www.kotozuki.com` |
| `TUTOR_PUBLIC_URL` | Website: base address used in emailed sign-in links | Website | `https://kotozuki.com` |
| `TUTOR_COOKIE_SECURE` | `0` drops the `Secure` flag on the session cookie, for plain-HTTP testing only | No | `1` |

### 2.6 Persistent storage

All runtime data lives under `data/`, which is excluded from version control (`.gitignore`). Sizes below were measured on the development machine on 2026-12-04 and are indicative only.

*Table 7 — Contents of `data/`.*

| Path | Content | Created by | Size (dev machine) |
|---|---|---|---|
| `tutor.db` | Local learner database (21 tables) | `db.init_db()` | 172 KB |
| `backups/` | Daily copies `tutor-YYYY-MM-DD.db` (14 kept) and pre-restore copies (5 kept) | `backup_api` | 628 KB |
| `users/<id>.db` | Website learner databases | `db.ready_database()` on first request | n/a (not deployed) |
| `accounts.db` | Website users and sessions | `accounts.connect()` | n/a |
| `dict/` | `JMdict_e.gz`, `jmdict.db` index, `kanjidic2.xml.gz`, `kanji.json` index | Manual download + `python -m app.dictionary` / automatic kanji index | 100 MB |
| `kanjivg/` | KanjiVG stroke SVGs | Manual download | 56 MB |
| `models/` | faster-whisper `small` model | faster-whisper on first use | 464 MB |
| `tts_cache/` | Synthesised WAV files, one per (voice, speed, text) | `tts.synthesize()` | 36 MB |
| `audio/` | Pre-rendered fixed audio: `<key[:2]>/<key>.mp3` (48 kbit/s mono, 4–20 KB each, same key as the cache), `query/<key>.json` (the engine's accent analysis of each pitch line) and `manifest.json` (engine version, voice list, default voice) | `python -m app.audio` | 79 MB for lessons, reading, listening, pitch and kana (3,808 recordings); words and kanji not recorded yet |
| `voicevox/engine/` | VOICEVOX engine (Windows CPU build) | Manual download | 4.0 GB |

### 2.7 Environments

Two environments: the maintainer's PC, for development and as the local edition's production, and the website's server (production, set up following `docs/DEPLOY.md` and updated by CD, Article 15). There is no separate staging server: changes are tried first on a scratch website on the PC (`TUTOR_MODE=cloud` with a scratch `TUTOR_DATA_DIR`, `TUTOR_COOKIE_SECURE=0`), in CI's Docker smoke tests, and for payments in Polar's sandbox (`POLAR_SANDBOX=1`). Environment-specific configuration is `.env` (and, for the website, the Compose file of Article 2.3). Tests run against temporary directories (`tests/support.py`), and manual testing of the local edition uses a scratch database through `TUTOR_DB_PATH`.

## Article 3 — Detailed Component and Module Specifications

### 3.1 Component summary

*Table 8 — Component summary (Python modules under `app/`; line counts at the baseline commit).*

| Component | Technology | Responsibility | Depends on | State |
|---|---|---|---|---|
| `main.py` (67 lines) | FastAPI | App assembly, lifespan, middleware, router registration, `GET /` | all routers, `edition`, `tts`, `db` | Stateless |
| `config.py` (21) | python-dotenv | Paths and edition switch from the environment | — | Read at import |
| `db.py` (422) | sqlite3 | Learner schema, migrations, per-request database, `connect()` | `config` | Context variable, `_ready` set |
| `edition.py` (57) | Starlette ASGI | `LearnerDatabase` middleware, `local_only` dependency, `GET /api/app` | `accounts`, `db` | Stateless |
| `accounts.py` (109) | sqlite3, `secrets`, `hashlib` | Website users and sessions | `config` | `accounts.db` |
| `chat_api.py` (291) | FastAPI, SSE | Chats, Talk chats, streaming replies, model settings, furigana endpoint | `llm`, `tutor`, `talk`, `story`, `deck_api`, `checks` | Learner DB; in-memory busy-model cooldown |
| `llm.py` (253) | httpx | OpenAI-compatible streaming client for Gemini and Ollama | — | Module caches (server model, forced-thinking flags) |
| `tutor.py` (220) | — | Sensei's system prompt from progress; mistake-log parsing; replies tidied of readings and romaji in brackets (v1.27) | `kana`, `lessons`, `profile`, `checks`, `speech` | Stateless |
| `talk.py` (138) | — | Talk scenarios, spoken prompt, reply parsing | `tutor` | Stateless |
| `story.py` / `story_api.py` (396 / 181) | — | Daily stories: prompt, word check, rewrites, question verification | `llm`, `words`, `furigana` | Learner DB |
| `review.py` (v1.28) | — | The native-speaker review: a page of a measurement to mark, the marks read back and compared (`python -m app.evals --review`, `--marks`, Article 10.5) | `evals` | Writes `data/evals/review-<run>.html`; marks saved into their run |
| `evals.py` (v1.26) | — | Measures Sensei: fixed corrections, explanations and whiteboards (v1.27) asked of a model, graded by the app and a judge model (`python -m app.evals`, Article 10.5) | `llm`, `tutor`, `profile`, `board`, `checks`, `speech`, `db` | Scratch learner database (deleted after); runs in `data/evals/` |
| `board.py` / `board_api.py` (v1.23) | — | Sensei's whiteboard: board format, checks, prompt, fix-up round, `POST /api/board`; the sample boards (`board_samples.json`, v1.25); boards saved to the notebook (v1.25) | `llm`, `furigana`, `kanji`, `pitch`, `tutor`, `db` | Learner DB (`boards`); the resolved sample boards cached in memory once their pitch lines came from the engine |
| `furigana.py` (411) | fugashi + UniDic | Word segmentation and kanji readings for every Japanese string | unidic-lite | One tagger per thread (v1.20) |
| `dictionary.py` (171) | sqlite3 | JMdict index build and lookup | `data/dict/jmdict.db` | One read-only connection per thread (v1.20) |
| `kanji.py` / `kanji_meanings.py` (231 / 850) | JSON index | KANJIDIC2 + KanjiVG index; learner-first meanings | `data/dict`, `data/kanjivg` | Cached index |
| `words.py` / `words_api.py` (267 / 118) | TSV | JLPT word lists and example sentences | `jlpt_words.tsv`, lessons, listening, reading | Cached lists |
| `srs.py` (122) | fsrs 6.3 | FSRS wrapper: new card, rating, review, row mapping, review order (likeliest remembered first), undo | fsrs | Stateless |
| `kana.py` / `kana_api.py` (117 / 281) | — | Kana tables, unlock order, reviews, stats | `srs` | Learner DB |
| `lessons.py` / `lessons_api.py` (3,972 / 102) | Python data | 150 lessons; progress, practice chats, completion | `furigana`, `deck_api` | Learner DB |
| `deck_api.py` (541) | — | Dictionary lookup, saved words, mistakes (edit, pause, start again), word, mistake and sentence reviews (all, one kind or one level), recall and sentence cards started, undo of any review | `dictionary`, `srs`, `words` | Learner DB |
| `kanji_api.py` (234) | — | Kanji lists, reviews, handwriting grades, learning | `kanji`, `srs` | Learner DB |
| `reading.py` / `listening.py` (5,538 / 4,769) | Python data | Passages and listening items with questions | — | Static |
| `reading_api.py` / `listening_api.py` (114 / 122) | — | Serve items without answers; check answers; add words | `furigana`, `db.record_attempts` | Learner DB |
| `missed_api.py` (87) | — | Questions whose latest answer was wrong | `reading`, `listening` | Learner DB |
| `quiz.py` / `quiz_api.py` (269 / 131) | — | Quiz generation from verified data; results | `lessons`, `kanji`, `words` | Learner DB |
| `mock.py` / `mock_api.py` (943 / 157) | — | Mock-test builder, rotation, scoring | `words`, `reading`, `listening` | Learner DB |
| `plan_api.py` / `progress_api.py` (181 / 138) | — | Today's plan; progress dashboard data | many | Learner DB (read) |
| `pitch.py` / `pitch_api.py` (444 / 132) | NumPy, PyAV | Model melody, pitch tracking, DTW alignment, scoring | `tts`, `speech._decode` | Learner DB; LRU cache |
| `speech.py` / `speech_api.py` (153 / 60) | faster-whisper, PyAV | Transcription and pronunciation comparison | `furigana` | Model in memory |
| `tts.py` / `tts_api.py` (176 / 174) | httpx, subprocess | VOICEVOX process control and cached synthesis; the English voice's and Sensei's voice's routes | VOICEVOX, `english_voice` | Disk cache, child process |
| `sentence_cards.py` (84) | — | Sentence cards: the part a grammar card leaves out (the lesson's point first), the check of a typed part | `checks`, `quiz` | Stateless |
| `reply_voice.py` (172) | httpx | Sensei's reply read by one bilingual voice (Gemini's speech model, Charon): parts, length check, rest after a refusal | `tts` (cache folder) | WAV cache `data/tts_cache/gemini-<sha256>.wav` |
| `english_voice.py` (164) | kokoro-onnx, onnxruntime, numpy | Sensei's English on the whiteboard, made on the computer with Kokoro-82M (`data/kokoro/kokoro-v1.0.onnx`, `voices-v1.0.bin`), loaded on first use, one sentence at a time | — | WAV cache `data/tts_cache/en-<sha256>.wav` |
| `backup_api.py` (171) | sqlite3 backup API | Daily copies, download, restore | `db` | `data/backups` |
| `credits.py` / `credits_api.py` (121 / 22) | — | Credits page data and `CREDITS.md` generation | `tts`, `listening` | Static |
| `legal_api.py` (35) | — | Privacy policy and terms (`app/legal/*.md`) with a `draft` flag | — | Reads the files on each request |
| `welcome_api.py` (30) | — | Landing page data: content counts, plans, prices, source link | `lessons`, `words`, `kanji`, `reading`, `listening`, `talk`, `membership`, `credits` | Counts cached per process |
| `pages.py` (667) | `html.escape` | Public kanji, word and grammar pages, sitemap, robots (v1.19, v1.20) | `kanji`, `kanji_api._ordered`, `words`, `words_api._ruby_parts`, `furigana`, `lessons`, `auth_api.public_url` | Word forms cached per process |
| `checks.py` (172) | — | Kana↔romaji consistency, "appears in" matching | — | Cached table |
| `disconnect.py` (33, v1.52) | asyncio | `unless_gone(request, work)`: the AI work of a board or a story, cancelled when the page stops waiting (its Stop button), and then taken off the learner's allowances (v1.53) | `usage` | Stateless |
| Front end (`app/static/`) | HTML, CSS, vanilla JS | 18 hash-routed views, audio, recording, charts | REST API | `localStorage` preferences |

### 3.2 Platform core

**`app/main.py`.** Creates the `FastAPI(title="Kotozuki")` application with a `lifespan` context: in the local edition it calls `init_db()` and starts `backup_api.keep_backing_up()` as an `asyncio` task; in both editions it warms the analyser (`furigana.annotate("日本")`) and awaits `tts.start()`. It adds two middlewares, both plain ASGI: `edition.LearnerDatabase` and `RevalidateUIFiles` (sets `Cache-Control: no-cache` on `/` and `/static/*`, a year and `immutable` on the fonts; v1.52: no longer `@app.middleware("http")`, whose wrapping kept the routes from seeing a page stop waiting). It registers 20 routers and mounts `/static`. Errors in lifespan stop the process; there is no custom exception handler, so FastAPI's defaults apply (`{"detail": …}` bodies).

**`app/config.py`.** Reads `.env`, validates `TUTOR_MODE` (raises `SystemExit` for unknown values), and derives `DATA_DIR`, `DB_PATH`, `USERS_DIR` and `ACCOUNTS_DB`. Other modules read `config.CLOUD` at call time, which lets tests switch editions with `unittest.mock.patch.object`.

**`app/db.py`.** Owns the learner schema (21 tables, Article 5) and the only path to learner data:

- `_database: ContextVar[Path | None]`: the database of the current request; set by `learner_database(path)`.
- `database_path()`: the request's database, or `config.DB_PATH` in the local edition; raises `NoLearner` in the website edition when no learner is set, so code that forgets the request context fails instead of writing to a shared file.
- `ready_database()` / `init_db(path)`: create or upgrade a database on first use in the process (guarded by `_ready_lock`; WAL journal mode in the website edition).
- `connect()`: context manager returning a `sqlite3.Connection` with `row_factory = sqlite3.Row`, `PRAGMA foreign_keys = ON`, a 10 s busy timeout, commit on success and close always.
- `get_setting` / `set_setting`: the per-learner key/value `settings` table; `record_attempts`: logs reading/listening answers.

**`app/edition.py`.** `LearnerDatabase.__call__` runs for every HTTP request. In the local edition it passes the request through unchanged. In the website edition it reads the `kotozuki_session` cookie, calls `accounts.user_for_session`, and either wraps the downstream application in `db.learner_database(accounts.database_for(user))` or, for `/api/*` paths outside `PUBLIC_API`, answers `401 {"detail": "Sign in to continue."}`. Because it wraps the entire ASGI call, the learner context remains set while a streaming response is generated and inside thread-pool endpoints (verified by `tests/test_editions.py`). `local_only()` is a FastAPI dependency that raises `403` in the website edition.

**`app/accounts.py`.** Website-only account store (Article 7.2): `find_or_create_user(email)`, `start_session(user_id) → token`, `end_session(token)`, `user_for_session(token) → user_id | None`, `database_for(user_id) → Path`.

### 3.3 Study-domain routers

Each router follows the same pattern: Pydantic request models with explicit limits, a `with connect() as conn:` block per request, content looked up from in-memory modules, and JSON responses built from dictionaries (no response models). Japanese text in responses is pre-segmented by `furigana.annotate` so the browser can render furigana and word links without a client-side analyser.

*Table 9 — Study-domain routers.*

| Router | Prefix | Main responsibilities | Key rules |
|---|---|---|---|
| `kana_api` | `/api/kana` | Groups with per-kana status and record, unlock in any order, example words, auto-graded reviews, statistics and streak | Answers graded by `kana.is_correct` with accepted alternatives. |
| `lessons_api` | `/api/lessons` | Lesson list and detail, practice chat creation, completion | Practice marks a lesson `started`; completion marks it `done` and adds its vocabulary to the review deck. |
| `deck_api` | `/api` | Dictionary lookup with longest-match over following words, saved words, mistakes, review queue and answers | Ratings `again/hard/good/easy`; reading answers compared by sound (`checks.same_reading`). |
| `kanji_api` | `/api/kanji` | Kanji groups, details with stroke paths, reviews, handwriting grades, lessons, writing sets | A from-memory drawing grades the card (0 mistakes → Good, 1–2 → Hard, ≥3 or hint → Again); not re-graded within 12 h unless due. |
| `words_api` | `/api/words` | JLPT word lists by level, details with examples, learning | Learned words become `vocab` rows with source `jlpt` and review cards. |
| `reading_api` / `listening_api` | `/api/reading`, `/api/listening` | Items without answer keys; answer checking; key words to the deck | Answers and spoken-only choices are revealed only after answering. |
| `missed_api` | `/api/missed` | List of questions whose latest attempt was wrong; retry of reading questions | Answering right clears a question. |
| `quiz_api` | `/api/quiz` | Quiz options, generation, results, adding missed items | Up to 40 questions; 8 types; kanji source `studied` or level groups. |
| `mock_api` | `/api/mock` | Overview, start (builds and stores a test), submit once, review | Submitting twice returns `409`; unanswered questions count as missed. |
| `plan_api` | `/api/plan` | Today's checklist and plan streak | Steps tick themselves from today's activity (Article 4.5). |
| `practice_api` | `/api/practice` | The Practice page: cards due per part, the week ahead, this week's misses, the last mock test | Read-only, except that it starts the day's new recall and sentence cards as the Review page does; the week's days follow the browser's time zone (`tz`, minutes as from `Date.getTimezoneOffset()`). |
| `progress_api` | `/api/progress` | 30 days of activity, quiz trends, per-level meters | Read-only aggregation. |
| `story_api` | `/api/story` | Story status, writing, reading, answers, words, deletion, writer choice | Unlocks at 25 saved words; writer choice is local-only. |
| `pitch_api` | `/api/pitch` | Pitch sets (word pairs, lesson examples), recording analysis | Requires VOICEVOX (`503` otherwise); stores best scores. |
| `backup_api` | `/api/backup` | Backup list, download, restore (local only) | Restore validates the file and saves a safety copy first. |
| `credits_api` | `/api/credits` | Credits page data with the voices in use | Public on the website. |
| `welcome_api` | `/api/welcome` | Landing page data | Public on the website. |
| `legal_api` | `/api/legal/{privacy,terms}` | Privacy policy and terms of use | Public on the website. |
| `account_api` | `/api/account` | Website account page: account facts and plan, today's AI allowance, signing out other devices, deleting the account | Website only (`404` locally); deletion requires the learner's own address. |
| `profile_api` | `/api/profile` | The learner's questionnaire answers, which shape Sensei | Both editions; the website asks before Sensei first opens (`ask`). |

### 3.4 AI layer

The AI layer has four prompt builders and one transport (detailed in Article 10):

- `app/llm.py`: `Provider` dataclass (`gemini`, `ollama`), `stream_chat()` (SSE parsing, reasoning suppression), `list_models()`, `default_model()`, `server_choice()` and error mapping to `LLMError(message, retryable)`.
- `app/tutor.py`: `system_prompt(conn)` builds the text-chat persona from the learner's kana and lesson progress; `visible_part()` and `split_corrections()` separate the hidden `<corrections>` JSON from the visible reply.
- `app/talk.py`: `SCENARIOS` (8 role-play scenes), `system_prompt(conn, scenario)`, `parse()` for the `JA:/EN:/SAY:/TIP:` reply format (a `TIP` that is a note about the learner rather than a tip for them is left out, v1.39).
- `app/story.py`: story prompt, JSON parsing, known-word check (`check_text`), rewrite loop and question verification.
- `app/board.py`: whiteboard prompt, `check()` of every board step, `resolve()` (furigana, romaji, kanji strokes and facts, pitch patterns), one fix-up round (Article 4.14).
- `app/chat_api.py::post_message`: orchestrates history, prompt, streaming, fallback model and persistence for both text and Talk chats.

### 3.5 Language services

- **`furigana.annotate(text)`** returns a list of segments. Plain text: `{"t": "…"}`; a Japanese word: `{"t": surface, "b": base form, "k": reading in hiragana, "p": part of speech, "parts": [{"t": "飲", "r": "の"}, {"t": "み"}]}` (`parts` only for words with kanji). Readings come from fugashi/UniDic plus hand-written context rules (counters, dates, numbers, set phrases) for known analyser mistakes.
- **`dictionary`** builds `data/dict/jmdict.db` (tables `entries(id, priority, data)` and `forms(form, entry_id, kind)` with an index on `form`) from `JMdict_e.gz` and answers lookups ranked by JMdict priority and part-of-speech hints.
- **`kanji`** builds `data/dict/kanji.json` from KANJIDIC2, KanjiVG and lesson usage: 2,138 kanji in groups N5 (103), N4 (181), N3 (371), N2 (368), N1 (1,113) and lesson-only (2); the index rebuilds itself when its inputs change. `kanji_meanings.LEARNER_MEANINGS` puts hand-checked, learner-relevant meanings first.
- **`words`** loads `app/jlpt_words.tsv` (7,965 words: N5 731, N4 667, N3 2,115, N2 1,758, N1 2,694), maps saved vocabulary to list entries (`match`), and finds example sentences in lessons, listening scripts and passages.
- **`checks`** converts kana to romaji to flag replies where the model's kana and romaji disagree (`romaji_mismatches`), and implements `appears_in` (is a correction's "wrong" text really in the learner's message?) and `same_reading`.

### 3.6 Audio services

- **`tts`**: locates `run.exe` under `data/voicevox/engine`, starts it on the configured port with `CREATE_NO_WINDOW`, and ties its lifetime to the app with a Windows job object. `synthesize(text, speaker, speed)` rewrites known misreadings (`_SAY_FIXES`, 15 rules), keys the cache by `sha256("speaker|speed|text")`, returns the pre-rendered MP3 with that key when there is one (`app/audio.py`), and otherwise calls `/audio_query` then `/synthesis` and writes `data/tts_cache/<hash>.wav`. When the engine can't be reached, `speakers()` answers from the pre-rendered audio's manifest, so voices can still be named.
- **`audio`**: pre-rendered fixed audio. `fixed_texts()` lists every fixed text exactly as the page sends it (kana; lesson examples and vocabulary; reading paragraphs with line breaks read as `。` and their vocabulary; listening lines per role and vocabulary; pitch lines; word readings and example sentences; kanji, their first on and kun readings and example words); `python -m app.audio [--only kinds] [--dry-run] [--prune]` records what is missing with the engine (reusing WAVs already in `tts_cache`), encodes MP3 with PyAV's LAME (gapless: the decoded samples line up exactly with the WAV, which the pitch check relies on), saves the pitch lines' `/audio_query` results, and writes `manifest.json`. About 0.5–1 recording a second on the development CPU.
- **`speech`**: decodes any browser recording (WebM/Ogg/MP4/WAV) with PyAV to 16 kHz mono float32 (`_decode`), transcribes with faster-whisper `small` (`language="ja"`, `beam_size=5`, `vad_filter=True`, no initial prompt), and compares target and heard text by reading (`compare`, a `SequenceMatcher` over hiragana, score 0–100).
- **`pitch`**: gets accent phrases and mora pitches from VOICEVOX `/audio_query`, aligns the learner's recording to the model WAV by dynamic time warping over MFCCs, tracks pitch with a NumPy YIN implementation (65–650 Hz), and compares each accent phrase in semitones around its mean (Article 4.11).

### 3.7 Content modules

Curriculum content is Python data in the repository, reviewed by hand and checked by each module's `__main__` self-check.

*Table 10 — Content inventory at the baseline commit.*

| Content | Module | N5 | N4 | N3 | N2 | N1 | Total |
|---|---|---|---|---|---|---|---|
| Lessons | `lessons.LESSONS` | 30 | 30 | 30 | 30 | 30 | 150 (596 examples, 776 vocabulary items) |
| Reading passages | `reading.PASSAGES` | 20 | 20 | 25 | 24 | 20 | 109 (190 questions) |
| Listening items | `listening.ITEMS` | 30 | 30 | 35 | 35 | 35 | 165 |
| Mock grammar questions | `mock.GRAMMAR` | 40 | 40 | 52 | 53 | 53 | 238 |
| JLPT words | `jlpt_words.tsv` | 731 | 667 | 2,115 | 1,758 | 2,694 | 7,965 |
| Kanji | `data/dict/kanji.json` | 103 | 181 | 371 | 368 | 1,113 | 2,138 (incl. 2 lesson-only) |

Listening items by type: task 39, point 42, summary 22, quick response 38, utterance 14, integrated 10. Pitch practice uses five minimal word pairs (`pitch.PAIRS`) plus every lesson example.

### 3.8 Front-end single-page application

*Table 11 — Front-end files.*

| File | Lines | Role |
|---|---|---|
| `app/static/index.html` | 366 | Shell: top bar (with the website's account slot), 26 `<section class="view">` containers, footer; loads the fonts (`static/fonts/fonts.css`) and the script's 13 parts, in order |
| `app/static/js/base.js` | 637 | Part 1 of 13: helpers (`el`, `api`, `prefs`, icons, `pageHead`, `waitText`), motion (`anim`, `rise`, `unfold`, `foldAway`, `stamp`, `hanamaruOn`…), speech and the microphone |
| `app/static/js/shell.js` | 205 | Part 2 of 13: routing helpers, sections and their menus, the night and daylight switch |
| `app/static/js/home.js` | 825 | Part 3 of 13: the home page, progress, today's plan, questions for Sensei, the local app's Account & data page (backups), the progress dashboard |
| `app/static/js/kana.js` | 845 | Part 4 of 13: the kana lanterns: the chart, learning a set and its quick check (v1.68) |
| `app/static/js/review.js` | 1,154 | Part 5 of 13: the Practice page and the review session (Moonrise, v1.66) |
| `app/static/js/practice.js` | 2,241 | Part 6 of 13: practice, lessons, Read & listen (reading and listening), retried questions, stories, pitch shadowing |
| `app/static/js/words.js` | 1,050 | Part 7 of 13: the JLPT word lists and kanji |
| `app/static/js/tests.js` | 1,033 | Part 8 of 13: mock tests, and the quiz with its ready-made choices |
| `app/static/js/notebook.js` | 291 | Part 9 of 13: the Notebook (tabs, search, status filter, word cards) |
| `app/static/js/sensei.js` | 1,441 | Part 10 of 13: the chat with Sensei (and its reading aloud) and talk mode |
| `app/static/js/board.js` | 1,068 | Part 11 of 13: Sensei's whiteboard |
| `app/static/js/account.js` | 947 | Part 12 of 13: about you, the welcome page, legal pages, credits, sign-in, account and plans |
| `app/static/js/boot.js` | 73 | Part 13 of 13: the table of views (`views`), and starting the page (`boot`) |
| `app/static/style.css` | 3,564 | "Quiet study room" theme, night (night, wisteria, seal red, moonlight) and daylight (washi paper, ink, deeper wisteria and seal red, gold moon, `:root[data-theme="daylight"]`), colour tokens on `:root`; contrast ratios documented in comments |
| `app/static/logo.svg` | 21 | Crescent-and-star logo, also the favicon |
| `app/static/manifest.webmanifest` | 27 | Installing as an app (v1.21): name, colours, icons, shortcuts |
| `app/static/sw.js` | 37 | Service worker (v1.21): the offline page for page loads that fail; nothing else |
| `app/static/offline.html` | 65 | The offline page, self-contained (styles and logo inside), night or daylight as chosen in the app |
| `app/static/icons/` | — | `icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png` (180), from `docs/tools/make_icons.py` |
| `app/static/pages.css` | 259 | The public kanji, word and grammar pages (v1.19): the same colour tokens, night and daylight (v1.40), drawn like the app's pages (v1.65) |
| `app/static/fonts/pages-fonts.css` | 128 rules | The public pages' fonts (v1.65), cut from `fonts.css`: Klee One 400 whole, the Latin files of Shippori Mincho 700 and Zen Kaku Gothic New 400, 500 and 700 |

**Routing.** `route()` reads `location.hash` (`#view/arg`), runs registered clean-up callbacks (`onCleanup`), shows the matching section and calls the view's async render function from the `views` table (26 views: home, tutor, talk, board, learn, study, review, practice, notebook, lessons, quiz, mock, kanji, words, reading, listening, missed, story, pitch, credits, welcome, privacy, terms, signin, account, about; `account` exists on the website only). On the website, `renderTutor` and `renderTalk` first send a learner who hasn't answered the questionnaire to `#about/tutor` or `#about/talk` (`askAboutYouFirst`); the 👤 button in Sensei's header opens `#about` in both editions. The top bar keeps its links in one row from 1,081 px and uses two rows below (since v1.6; before, the links on the right could spill into the menu at medium widths). Errors in a view are caught by `showError`.

**Practice (v1.56).** Built as drawn on the design canvas. The sidebar's Practice opens `#study` (`renderStudy`, `review.js`), the first of four tabs (Practice, Review, Quiz, Mock tests; `practice` stays the kana drill under Learn). It shows from `GET /api/practice` the cards due now and in each part (kana, words, sentences, corrections, kanji) with one of them on top of a small pile, a button for a session of the Review page's size (or every card) and one to review a single part (setting `review.what`), the week ahead as seven bars (today's holding what is already waiting) and what comes due in the next 24 hours, two ready-made quizzes from `quizPresets()` (the last three lessons studied, everything studied at the learner's level; a third, the saved words, on the quiz page) that start as soon as the quiz page opens (`quizLaunch`), the last mock test's score in a ring with a button that opens that level's test (`mockLaunch`), and the misses of the last seven days, unfolded with their answers by "Go over them" (nothing graded). The Review page in focus mode keeps its settings behind a sliders button (Esc closes them first), shows "Card 8 of 20", the right answers and those to see again, and a mark per card of the session (a bar beyond 40), lays the card on a pile with its kind and level, and puts the grade buttons under the card, each saying when the card comes back (`after`, from `srs.intervals()`: the same scheduler without its random spread, so a long interval can differ by a day), with "or Enter" on Good where Enter grades Good; "Hear it again" joins "Stop reviewing this word" under the card once the answer is out. The quiz is set up in three steps (what to practise, kinds of question in three groups, how many: 10, 15, 20 or 30) beside a summary of the quiz with its estimated time and the last result, which now says what it was on (`about`, stored in `quiz_sessions`).

**Pages (v1.57).** Built as drawn on a second design canvas. *Today* keeps its moon box (the waiting count, the buttons and the level's moon) as it was; under the greeting a line says what is left of today's plan; the streak is a card with its lantern, "3 days" and the longest streak; the plan sits beside a column with the week, today so far and *Ask Sensei* (`renderAsk`): two questions made from this week's misses (from `/api/practice`, by part: a word, a kana, a kanji, a correction, a sentence), else two of the chat's starters, each opening a new chat that asks it (`tutor.autoStart`). *Lessons* (`renderLessons`) has the level tabs with each level's count, the next lesson (the one in progress, else the first not done) large with its first example and its counts and buttons to start it or practise it with Sensei, the level's lessons as a path (three or more finished in a row folded into one row that opens), and beside it the level's moon (`miniMoon`) with its lessons, words, kanji and (N5) kana as bars and links to its passages, listening, words and shadowing. (Since v1.74 the path is a trail: *The lessons as a trail*.) *Sensei*'s chat has the 先 avatar, the chat's title with a line under it, and Chat, Talk and Whiteboard as one switch; replies sit in cards; a correction card is headed "One fix" or "N fixes"; each reply has "Explain on the whiteboard", which puts the question before it in the whiteboard's box (`explainOnBoard`; drawing it is still the learner's press, as a board counts in the day's allowance); from 1,400 px a column beside the chat lists its corrections and the words saved from it (`refreshChatSide`; the words are kept per chat in this browser, `chat.words.<id>`). The *Notebook* has the page heading, tabs with counts, a search and a status filter (all, learning, known, mastered, paused; not for boards), and shows words as cards, the chosen one open beside them (`GET /api/vocab/{vocab_id}`): reading, meaning (edited in place), an example, when and where it was saved, its level, reviews, next review and kanji, and Pause, Learn again and Remove.

**Pages (v1.58).** Built as drawn on a third design canvas. Each page opens with its Japanese name and title (`pageHead`) and, on the right, its switch: the script, or the level with how many of it are in the reviews. *Kana* (`#learn`, `renderKanaChart`) puts the chart in its own card, each kana filled with its status colour, the next set dashed and the sets after it dimmed; beside it the next set (its kana, about how long it takes, a word with its first kana, Learn it or a quick check), the kana missed in the reviews in the last seven days (`missed_week`) to practise freely, and writing practice; a set is studied, checked or practised on a panel, without the heading. *Words* (`renderWords`) shows the next 5, 10 or 20 words *Learn these* would add, with a look at them, then the whole list as a table (filters with counts, search) with each word's status and when it is next due (`due`, the soonest of its word and recall cards, paused ones left out), or *+ Learn*. *Kanji* (`renderKanji`) opens the chosen kanji beside the tiles: its strokes, numbered and played, meanings, on and kun readings, three words, *Add to reviews* and *Write it* (its page, with the writing pad). *Read & listen* (`renderReadListen`, for `#reading` and for `#listening` without an item) shows the next passage with its first lines in furigana and the next conversation, every text of the level with how it went, and links to the daily story, shadowing and the questions to try again. *Progress* (`renderProgressPage`) shows each level as a moon lit as far as the average of its building blocks, the pace of the last 28 days (`pace`: lessons finished, words and kanji started) and when the level being studied is covered at that pace (`paceLine`: the lessons and words left, whichever takes longer), a level's building blocks with learning, known and mastered bars, the last 30 days and the quiz skills, with a quiz on the weakest (`quizLaunch.types`: it starts at once and leaves the kinds the learner picked saved as they were). *Talk* (`renderTalk`, `renderTalkChat`) has the chat's heading with the three ways to talk, the scenes as chips (choosing one starts a new conversation), and beside the conversation the scene's goal as steps, ticked once the learner has said one of a step's words (in kana or kanji, as speech recognition writes them; `talk.SCENE_GUIDES`), phrases for the scene to hear, and *Finish*; a line the learner said gets a tick when Sensei's reply to it had no tip and no correction. (Since v1.75 these are on a lake: *Talk as a lake at night*.)

**Pages (v1.59).** Built as drawn on a fourth design canvas; the whiteboard keeps its page. *A lesson* (`renderLesson`) is on the page in four numbered parts, key points, examples, words and a quick check, with Furigana and Romaji switches; beside it *In this lesson* follows the visit (the key points count as read once the examples come into view, an example is ticked when the speech comparison gives it 80% or more, the words once all are in the reviews, the check once the lesson is done), the words with *Add to reviews* (`POST /api/lessons/{lesson_id}/words`, without marking the lesson done), pitch practice and the lessons either side. The quick check is a ten-question quiz on the lesson (`quizLaunch.lesson`, which leaves the saved quiz settings alone); 80% or more marks the lesson done (`POST /api/lessons/{lesson_id}/complete`), and *Mark it done without the check* stays. *A passage* (`renderPassage`, also for a question retried from the mistakes) sits on a paper card with its questions beside it; once checked, each question says whether it was right with its explanation, and the sentence sharing the longest run of characters with the right choice is marked in the text (`answerParagraph`, `markSentence`: at least four characters, or the whole of a shorter choice), the translation opens under each paragraph with the Translation switch, and the key words show which are new. *A listening item* (`renderListeningItem`) shows the conversation as a block per line, sized by its length and coloured by who says it, lit as it plays, with the speakers; the question and choices sit beside the transcript, which opens once answered. *Mock tests* (`renderMock`) open with the last finished test (`latest`): its score as a ring, each section against its minimum, the three kinds of question that went worst and a link to its review; then the five levels, what happens during a test, and the level's last eight tests as bars against its pass line. *Shadowing* (`renderPitchSet`) shows one line of a set at a time, large, with its melody chart, and beside it every line of the set with its best score (80% or more counts as said well), the next sets and a note on the voice.

**Pages (v1.60).** Built as drawn on a fifth design canvas. *A story* (`renderStoryPage`) sits on the paper card used for passages, its lines played one at a time (*Play story*, or a line's own button; the line playing is tinted and *Line n of N* follows it); the Furigana, Romaji and English switches fold the romaji and the translation under each line in and out (`.story-fold`, a grid row from `0fr` to `1fr`); beside it a new word is open (the first, or one clicked in the text or the list), the new words with *Add to reviews*, the questions as on a passage, and *Write another story*. *Mistakes* (`renderMissed`) lists the questions still to get right by level; a reading question's *Try again* opens it in place (`GET /api/reading/{id}`: its passage, the question and choices), and answered right (`POST /api/missed/reading/...`) the row folds away into *Cleared lately* (`cleared_recent`: the last five cleared, newest first); a listening one opens its page; beside the list, the kinds of question that keep going wrong. *A word* (`renderWordDetail`) shows the word large with its first meaning, *Hear it* and *Add to reviews* (`reviewsButton()`: the label becomes *In your reviews ✓* in place); then its pitch, drawn as on the shadowing pages when the voice engine is running (`GET /api/words/{word_id}/pitch`, `board._pitch`), its meanings and example sentences; beside them when it comes back (`due`), the kanji it is written with (`kanji`, each linking to its page) and the words either side. *A kanji* (`renderKanjiDetail`) has its stroke order with *Replay*, its on and kun readings, the words with it, and the writing pad beside them. *A mock test's results* (`renderMockReport`) open with the score as a ring that fills once and each section against its minimum; every answer is a row that opens to the choices, the right one and why (the passage or the transcript with it), with *All* or *Missed*; beside them the kinds of question, weakest first, and what to do next. *The account* (`renderAccountPage`) puts the plan's allowances as bars and Plus beside devices, the data and deleting the account, which opens first. *Welcome* shows a review card above the level moons in the hero and Sensei beside a correction of the kind it makes; its questions open one at a time. *Sign in* sets the card beside a few words; the email form and *Check your email* come in from 8 px to the right when they change (`signInCard()`).

**Motion (v1.60).** The rules of the paragraph above were tightened so that motion only says what changed: one curve (`EASE` in `base.js`, `--ease` in `style.css`: `cubic-bezier(.22,.61,.36,1)`, quick to start and never past the end), five lengths (120 ms hover and press, colour only; 200 ms a choice marked or a button's words; 280 ms something opening or closing; 420 ms a page or card arriving, 6 px; 700 ms a score or bar filling, once), nothing moving more than 8 px or growing past its size, and nothing looping unless something is happening (waiting, a voice playing, the mic listening). Gone: the shake of a wrong answer (the pick turns to the miss colour and the right one is outlined 120 ms later), the seal's tilt and 170% swing (`stamp()` presses it in from 104%), counting up (`countUp()` sets the number), the petals, the dealt cards (`dealIn()` is a rise), the arc of a dropped particle (`dropIntoGap()` fades the answer into the gap), the flying word (`flyToNotebook()` tints the Notebook link for a moment), the ripples (`ripplesWhile()` brightens and dims the button's colour), the blur on Sensei's new words (a 200 ms fade), the page turn of the Notebook's tabs (an 8 px fade), the lantern's swing, the halo's growth, the badge's nod, the bars' overshoot, the circle of the night and daylight switch (a 280 ms cross-fade) and the lift of cards and kana cells on hover. A hanamaru fades in already drawn; kana just studied take a warm tint for 0.4 s.

**Pages (v1.62).** Built as drawn on a sixth design canvas, with the motion of v1.60. *A kana set* (`studyStep` in `kana.js`) sits on the page: the set's kana as steps along the top (the one shown, those seen, then *check*), the kana large with *Hear it*, its note and a word that has it (`GET /api/kana/examples`), *Back* and *Next: き →*, and beside it the stroke order with *Try writing it* and what the quick check does, with the neighbouring sets as they are on the chart; a kana comes in from 8 px aside, and the quick check stays on its panel. *A quiz* (`runQuiz` in `tests.js`) shows its title, progress and *Stop* above a card holding the question; a pick is marked at once, a wrong one in amber as *yours* and the answer outlined a moment later as *the answer*, and why folds open under the choices with *Next*; beside it a mark for each of the questions so far and the kinds in the quiz. *Its result* has a ring with the 良 seal at 80% or more, a bar for each kind, the misses with what was asked, the answer and the choice made, *Add n missed items to reviews* turning into *Added n ✓* in place, and *Worth another look*: a quiz on the weakest kind. *Writing from memory* (`renderWritingSession` in `words.js`) has the meaning as its heading, the ten kanji of the session along the top (clean, missed or skipped as each is written) and the pad on a paper card with *Show the kanji*, *Hint for this stroke*, *Start over* (mistakes made before starting over still count) and *Skip*; beside it what counts as a review (no mistakes Good, one or two Hard, three or more Again, help Again) and what to do when stuck. *Stories* (`renderStory`) shows today's story ready to read, or the topics to write one, or Sensei writing (three marks fading in turn while waiting, with *Stop*); beside it how a story is written from the words you know and the earlier stories. *Shadowing* (`renderPitch`) opens with pitch accent: 箸 and 橋 on one chart, each said when chosen, and the set to carry on with; then the word pairs and a level's lesson sentences, each with how it went. *About you* (`renderAbout`) keeps its questions and answers, adds quick picks for what you enjoy, and shows beside them a sketch of how Sensei might start, changing as they are answered. *The privacy policy, the terms and the credits* (`legalPage` in `account.js`) list their sections beside the text, the one in view marked, with the short version of the privacy policy in a card.

**Motion (v1.63).** The rules of *Motion (v1.60)* still hold for pages and cards arriving, folds opening and bars filling, but the marks of the study room keep their own, longer gestures again: the theme switch reveals the new theme as a circle spreading from the switch (600 ms, a view transition clipped on `::view-transition-new(root)`); `flyToNotebook(from, text)` sends a saved word along an arc into the Notebook link, which nods; `ripplesWhile` spreads three rings from a play button while its voice plays; `inkWords` brings Sensei's newest words out of a 4 px blur (520 ms); `stamp` presses a seal down from 170% with a slight bounce; `ensoScore` draws in 1.1 s while its number counts up (`countUp`, also used on Today, the Practice page and a review session's end); `dropIntoGap` drops a grammar answer into its sentence; `slideAway` sends an answered card 48 px aside with a 2° turn; the Notebook's tabs turn like a page; the sidebar badge nods when its number changes; a finished level's halo spreads; the lantern swings; kana just studied light up like lanterns; the week's bars grow with a slight overshoot; cells, lesson cards and arrows lift on hover; the mic's ring pulses while it listens; a right choice is sealed 良 as it was, and the right one glows after a wrong pick. Petals, the shake of a wrong answer and the dealt cards stay out. Reduced motion is respected as before.

**Daylight contrast (v1.64).** Every page and the main states inside them (a kana set, a quiz and its result, a lesson, a passage, the legal pages) were measured in both themes for the contrast of each text against the colours behind it, opacity included, against WCAG 2.2's 4.5:1 (3:1 for large text). What fell short was in daylight: the progress colours used as text are now tokens of their own, `--learning-ink` and `--mastered-ink` beside `--known-ink` (`#94486c` and `#6a54c0` on paper; the same light tones as before at night); `--bad` is `#a83224` and `--warn` and `--draft` `#765a0c` in daylight; a finished lesson step's tick is white on its green; the romaji on a coloured square are at 90% instead of 75–80%; and locked kana keep their full muted colour, the rows further on shown by an empty square instead of being faded to 60%. Disabled buttons, which are exempt, stay faded.

**Motion (v1.51).** Movement uses the browser's Web Animations (`element.animate`) through a few helpers in `base.js`, with no library: only opacity and transforms (and the height of a box that unfolds or folds away), 120–340 ms with one easing (`cubic-bezier(.2,.7,.2,1)`), played once; only waiting (the ink wash that replaced spinners, Sensei's brush stroke) repeats. `motionOK()` reads `prefers-reduced-motion` each time: with reduced motion asked for, things fade in place in about 160 ms, nothing slides, counts show their number at once and no petals fall. Where it is used: `route()` fades a newly opened page up and moves the sidebar's highlight (`.side-ink`, a CSS transition); Review's `revealWith()` unfolds an answer, `slideAway()` sends an answered card left (Again or a wrong kana) or right before the next one `rise()`s, unless the answer was undone meanwhile; `stampSeal()` sets a 良 seal at the corner of a right typed answer; `.answer.bad` shakes; the end of a session counts up (`countUp()`), lets eight petals fall (`petalsOn()`) and, with every card right, draws a hanamaru (`hanamaruOn()`: a spiral and a ring of petals worked out as one SVG path, drawn by its stroke); Today's moon waxes from the phase last shown in this browser (the `moon.seen` preference) and the week and counts animate the first time Today is shown after the page loads; Sensei's waiting bubble is `writingMark()` and a new reply's corrections `unfold()`; the Notebook's remove buttons `foldAway()` their row. The page change uses Web Animations rather than the View Transitions API because a page draws after its data arrives, so a transition would capture it empty. Since v1.54, in the same spirit: the night and daylight switch is the one View Transition (`document.startViewTransition`), the new theme revealed by a circle growing from the switch (`clip-path` on `::view-transition-new(root)`; at once with reduced motion or without the API); choices (`.quiz-choices > button.quiz-choice`, in the quiz, mock tests, reading and listening) are marked by CSS alone, a right pick with a 良 seal (`::after`, when no choice of that question is `.bad`, through `:has()`), a wrong one shaking and the right one glowing; `stamp()` presses a seal down (also `stampSeal()`'s), and `sealMark()` makes a small 済 seal for a finished lesson's card and for today's plan when it's all done, stamped when `newSince()` (a list kept in a preference, per day for the plan) says it is new since this browser last showed it, never the first time it looks; a plan step just done has its tick drawn in ink (`.plan-check.fresh`, the check's `pathLength` 1 and a stroke-dash animation); when the level shown has moved on because a level was finished since the moon was last shown, `showLevel()` first fills that level's moon (`drawMoon()`), spreads a halo from it and lets twelve petals fall on Today (`fullMoon()`), then the next level's moon rises 2.4 seconds later (`moonFilling` makes a second `showLevel()` meanwhile wait); a word saved from the word popup flies along an arc into the Notebook link, which nods (`flyToNotebook()`); `updateBadge()` makes the badge of cards due nod when its number changes, not when it first appears. Since v1.55: `ensoScore()` draws a quiz's or a mock test's score as an ensō (円相), the circle a calligrapher paints in one stroke, as far round as the score, the number counting up inside, with a 良 seal for a quiz at 80% or more and 合格 for a mock test passed (the quiz's moon and score line give way to it); on a grammar card answered right, `dropIntoGap()` sends the answer from its box into the sentence's "（　）" along an arc, and the gap closes around it; `speak()` and `browserSpeak()` now give a promise settled when the voice stops, and `ripplesWhile()` spreads rings from the play button meanwhile (every `speakButton()` and a listening card's Play; pressed again, the rings go on for the new sound); a story's new words are marked one after another by a highlighter (their background swept in, at most twelve); in the chat, `inkWords()` wraps the newest pieces of a streamed reply (those under 0.52 s old) so they come out of a blur, each piece keeping its place in the fade when the bubble is drawn again (a negative animation delay); kana studied since the chart was last shown (`newSince`, `kana.studied.<script>`) light up in moonlight one after another, about two seconds for any number; the Notebook's tabs turn the page (`turnPage()`, a `rotateY` out and in, its side by the tabs' order); the streak hangs from a paper lantern (提灯, in `index.html`) that swings from its cord and glows when the streak has grown since Today was last shown (`streak.seen`); and a review session's first card lands on three dealt cards (`dealIn()`, once a session, not after an undo or a change of what is reviewed).

**Stopping Sensei (v1.52).** Whatever Sensei is writing can be stopped, with an `AbortController` on its request (`api.post(path, body, { signal })` in `base.js`, or the `signal` of the streamed chat request). In the chat, Send becomes Stop while a reply is written (`composerBusy()`; Esc in the box does the same, Enter doesn't); the words written so far stay on screen with "You stopped Sensei here. This part isn't saved." and Ask again (`stoppedEl()`), which answers the learner's last message again. In Talk the mic becomes Stop while the reply is written ("Sensei is thinking… tap to stop."); the voice stops with it. The whiteboard's waiting board and the daily story's status line have a Stop button (`stopButton()`); a stopped board leaves the question in the box. On the server, a streamed reply ends at its next piece once the page has gone, and nothing is saved for it; a board (`POST /api/board`) or a story (`POST /api/story`) is awaited through `disconnect.unless_gone()`, which looks at the connection every half second and cancels the AI call when the page has stopped waiting (status 499, which no one receives), so no story is saved and no more is generated or paid for.

**Start-up and the website.** `boot()` asks `GET /api/app` for the edition before the first `route()`. In the local edition nothing else changes (the `signin` view cannot be reached). On the website, while no learner is signed in, `route()` shows the `welcome` landing page (v1.12) for every hash except `#signin` and `#credits`, or the `signin` view once when it has a notice to show (session ended, signed out, account deleted), and hides the sidebar's menu (the sidebar becomes a plain bar with the name and the sign-in button); the sidebar's account slot shows the signed-in email (initial in a round button, full address in its menu, with **Sign out**). `boot()` also reads the `?signin=` value left by the server or by signing out (`done` shows a "Signed in as …" notice, `expired` and `out` show a message on the sign-in page) and removes it from the address bar. Until `boot()` has routed, `body.booting` keeps the views and navigation invisible (shown anyway after 3 s by a CSS animation), so website visitors never glimpse the local home page.

**Public kanji and word pages (v1.19).** `app/pages.py` serves a page for every kanji (`/kanji/日`: meanings, on and kun readings, stroke count, list, school grade, the lesson that teaches it, a stroke-order diagram with one frame per KanjiVG stroke and a dot where it starts, its example words and up to 12 more list words that use it) and every written form on the word lists (`/words/食べる`: reading with furigana, meaning, note, list, lesson, up to three example sentences with furigana and English, links to its kanji; a form with several list entries, such as 来る read くる and きたる, has one page with each), plus the lists (`/kanji/n5`, `/words/n5`, 400 words a page) and their indexes (`/kanji`, `/words`). They are plain HTML built from the same data as the app, without JavaScript or web fonts (`static/pages.css`), each with a `<title>` and description written from its content, a canonical address from `TUTOR_PUBLIC_URL`, Open Graph tags and a schema.org `BreadcrumbList`; previous and next links follow the app's study order; everything from the data or the address is escaped (`html.escape`). Without the kanji data (`data/dict`) the kanji pages answer `404` and word pages leave out kanji links. Every page links into the app (`/#kanji/日`, `/#words/N5-391`); the app footer links to `/kanji` and `/words`. When a signed-out website visitor opens such a link, `route()` shows the landing page and keeps the address in `localStorage` (`after-signin`, with the time); after `?signin=done`, `boot()` opens it if it is under an hour old.

**Public pages (v1.65).** The public pages are drawn like the app's own, still as plain HTML without scripts. A kanji or a word is shown large beside its meaning, with *Study it in Kotozuki* on the right (`hero` in `app/pages.py`), and the lists and lessons open with a kicker, a title and a line under it (`page_head`: 漢字, 単語 or 文法 and the level). Below, cards sit on a main column with a side column beside them (`card`, `layout`; under it on a phone): for a kanji, its readings, its stroke order, and the words that use it, beside its facts, studying it and its neighbours; for a word, its meanings (numbered when there are several) and example sentences, beside its reading, list and lesson, its kanji (each with its meanings, strokes and readings) and the rest; for a lesson, its points and its examples, beside its words. The fonts are the app's: `static/fonts/pages-fonts.css` takes from `fonts.css` the whole of Klee One 400 (cut by unicode-range, so a page downloads only the characters it shows) and only the Latin files of Shippori Mincho 700 and Zen Kaku Gothic New 400, 500 and 700: 128 rules, about 30 KB compressed, against 985 in `fonts.css`. Both themes and the phone width were checked for text contrast and for nothing wider than the screen.

**Review session: Moonrise (v1.66).** The Review tab (`renderReview` in `review.js`) takes the whole window while cards are up and replaces the card on its pile, the marks and the grade buttons described in *Practice (v1.56)*. `#review-room` holds the sky, the arc, the stage, the hills, a slot for the buttons, the keys and the end. One function, `showMoon(q, remaining)`, shows every kind of card (kana, a word both ways, listening, a sentence with a gap, a correction, a kanji, and the missed cards once more): the kind only says what is asked, how a typed answer is checked, what the answer's rows are and how a grade is saved. `orbCard` puts the question on the moon twice, on its dark side and, in dark letters, on its light, which a `clip-path` limits to the lit part (`orbClip`, a phase from 0 to 1); the side that isn't in use is `inert` and hidden from screen readers. The answer sweeps the light across (950 ms), the moon moves aside (upwards on a phone) and its rows come out of a blur. A right typed answer drops into its gap and is sealed 良; a wrong one is struck in red pen, and so is the part of the learner's own sentence that Sensei changed (`changedPart`: what lies between the start and the end both versions share), with the right text written over it. Then the moon wanes to its grade (`GRADE_PHASE`: again 0, hard 28%, good 68%, easy 100%) and flies to its place on the arc (`arcPlaces`, 40 places at a time, 20 on a phone), or sinks behind the hills; undo brings it back down. Long questions are set smaller until they fit (`fitOrb`). With *Write kanji from memory*, the pad lies on the moon, which lights up over the finished drawing. The rules of answering are those of before: a wrong typed answer counts as *Again*, unless the learner says theirs means or fits it too (*Hard*); Enter after a right one is *Good*; a right kana moves on by itself; an empty Enter shows the answer, as not known where typing is asked. Left out on purpose: the play button on a kana's question, which gave the reading away. A grade that can't be saved leaves the card up with a message. The end draws the ensō with its count, a 済 seal (a hanamaru when nothing was missed), the missed cards and, by the calendar day of `next_due` (`daysAhead`), when this session's cards come back. The sound button and *Say answers aloud* are one setting (`autoplay`) for every kind of card; until now only kana obeyed it. `slideAway`, `revealWith`, `dealIn`, `dropIntoGap` and `stampSeal` served only the old session and are gone from `base.js`. With reduced motion the light, the moves and the drops become short fades. Checked in both themes at 1280 × 800, 1366 × 640 and 375 × 760.

**Kana lanterns (v1.68).** The kana pages (`kana.js`) were drawn again: every kana is a paper lantern whose light is its stage. `lantern(kana, v)` makes one, `v` going from 0 (dark, not learned yet) through 1 (an ember, *Learning*) and 2 (lit, *Known*) to 3 (brightest, with a red tassel, *Mastered*), with everything between: three glowing layers over the same paper, the kana in pale ink and in dark ink cross-fading, a halo behind. `light(to)` takes it from one light to another in 1.3 s (the flame takes, falters and holds, and the lantern swings), `set` at once, `flicker` is a spark that doesn't take. The colours are shared gradients whose stops are style variables (`--lan-*`), so both themes come from the style sheet. *The chart* (`renderKanaChart`) hangs each row on its own cord over the hills (`lanternRope`, `lanternScene`; the light over the hills grows with the share learned), the basic and voiced kana and the combos in two columns, one on a phone, with ん in the middle of わ and を. The first time in a day it lights up in about two seconds; after that each lantern starts as it was last seen (`lanternStart`, kept in the browser as `kana.lanterns.<script>`), so only what the learner's answers changed moves. A kana chosen comes up large beside the chart, writes itself, shows its four stages as small lanterns and what takes it to the next, and can be written on. *Writing on a lantern* (`lanternPen`) plays the strokes, then takes the learner's, over a faint guide or from memory, each checked by `judgeStroke` as on the other pads. *Learning a set* (`studyStep`) brings one large lantern at a time: heard, watched, written over, then hung on the set's cord; ←, → and Space work, and a kana already hung can be opened again. *The quick check* (`checkStep`) lights each lantern when its reading is typed, to its present stage when the set was already learned; a miss flickers, shows the reading and comes back two or three cards later. The end runs a wave of light along the cord, and the chart lights the new row. Free practice and the review session are unchanged. It replaces the chart, the set page and the check of v1.58 and v1.62, and `kanaWritingGuide`. No stars are drawn over the chart, where they read as dakuten. With reduced motion the lights change at once and nothing sways; without the stroke data the kana are in the kana font and the writing is left out. Checked in both themes at 1280 × 860 and in the night theme at 375 × 812.

**Kanji lanterns (v1.69).** The kanji lists (`renderKanji` in `words.js`) hang on the same cords as the kana, five kanji to a cord, which is also how many *Learn these five* puts in the reviews (`POST /api/kanji/learn-next`): their lanterns light one after another, in the card and in the list, without the page being drawn again. The light means the same stages, and only the lanterns that changed since the page was last seen light up (`kanji.lanterns.<list>` in the browser). A kanji chosen writes itself on a large lantern, with its stages, its record, readings and words; it can be written there with `lanternPen`, whose `onDone` now gives the mistakes, whether the guide helped and the time, so writing from memory counts as a review exactly as on the kanji's own page, and the lantern follows the new stage. `GET /api/kanji/{ch}` therefore also gives `reviews`, `right`, `due` and `to_known` for a kanji in the reviews. A kanji is drawn a little larger than a kana, with a pen that gets finer with its number of strokes, and long ones are played faster. The N1 list has 1,113 kanji, so lanterns are hung 60 at a time as the end comes near (the first 120 at once), and the cords out of sight stop swaying (`IntersectionObserver`): the list opened in 0.16 s and a batch took at most 0.15 s on the development computer. Beside the list, the side column now stays in view and scrolls by itself, on the kana chart too; on a small screen the next five come first and a kanji's card opens under the cord it hangs on. It replaces the tiles and the panel of v1.58; a kanji's own page and the writing session are unchanged. Checked in the night theme at 1280 × 860 and 375 × 812 and in daylight at 1280 × 860.

**Kanji lesson (v1.70).** *Learn these five* now opens a lesson (`#kanji/learn`) instead of putting the kanji straight in the reviews; *I know these: quick check* (`#kanji/check`) goes to its second half. The kana set and the kanji lesson are one piece of code in `kana.js`: `lanternRoom` (the cord, the large lantern and its flight to the cord), `studyLesson` (heard, watched, written over, hung) and `checkLesson` (each right answer lights a lantern, a miss comes back two or three later, then the end). What differs is described by the lesson object that `kanaLesson` and `renderKanjiLesson` build: the items, what is shown beside a lantern, what is said, how it is asked and how it is kept. For a kanji the left side gives its meanings, readings and two words, the sound is its first word (a kanji alone has several readings), and the lesson waits for *Next* after the writing. The check asks its meaning among four (`meaningChoices`, keys 1–4): the lesson's other kanji first, then others of the list, never a meaning the kanji also has, and without the notes that would show the kanji itself (`plainMeaning`); the answer then shows its readings and words. The kanji enter the reviews at the end, all at once, with `POST /api/kanji/learn` (`{kanji: [...]}`, at most 20), which replaces `learn-next`: a lesson adds exactly the kanji it showed, even if the list changed meanwhile. *Learn the next set* works again when the set was itself opened by that link. In both lessons the stars keep to the sides, where they can't be read as dots of the text, and on a phone the words come under the buttons so that *Next* stays on the screen. Checked in the night theme at 1280 × 860 and 375 × 812 and in daylight at 1280 × 860, with reduced motion too.

**Small design fixes (v1.71).** Controls inherit the app's font (`button, input, select, textarea`), where a few buttons fell back to the browser's Arial. Three class names meant two things and are now apart: the plan on *Today* is `today-plan` (the pricing cards keep `plan` and list `plan-perks`), a day without study is `rest` (a thin line, no taller than a day with a little study) and the quiz's missed square is `miss`. A level's moon fills with its lessons everywhere, on *Progress* too, where it showed the average of the building blocks; the time for the cards due is 10 seconds a card everywhere. The charts take the app's colours: `--series-1` to `--series-3` are wisteria, lantern gold and lantern rose, with their own values in daylight, checked for contrast on the card and for the three common kinds of colour blindness. On a phone the section menu stays on one line and the main button of *Today* is on the first screen.

**Today as an evening (v1.72).** *Today* is one scene instead of cards, drawn across the whole page beside the sidebar (`drawDay` in `home.js`, replacing `renderPlan`): the level's moon over the hills, the greeting and the next step with its button, and the plan as lanterns on a cord that runs to a house. It uses the kana pages' own `lantern()`: a step is dark until its turn, an ember when it is next and lit when it is done, with one kanji, one word and a few words of detail (`PLAN_LAMPS`; the link's accessible name is the whole step). `hangDay` measures the scene and hangs everything for its width: one cord from 760 px, two or more below (`cordsFor`), the house always at the end of the last one; a `ResizeObserver` hangs it again when the window or the words change size. The near hill has the page's colour, so the week, what is known and the questions for Sensei stand on it without boxes. The week is seven small moons, as full as the day's reviews and answers compared with the busiest day (at least 30). The sky follows the clock (`data-sky`: morning from 5, day from 11, evening from 18). *Movement:* the first time *Today* is opened in a day the moon rises, the lanterns are let down and those already done light in turn; after that only the steps done since it was last shown light up (`plan.seen` in the browser), each sending a spark along the cord to the next (`runSpark`). The last one reaches the house: its windows light and the 済 seal is stamped. The streak's lantern still swings when the streak grows, and the level's moon still waxes. With reduced motion everything is simply in its place.

**The quiz's lanterns and its ensō (v1.73).** The questions of a quiz, or of a lesson's quick check, hang over it as lanterns on a cord (`quizCord` in `tests.js`), in place of the progress bar and the numbered squares: an ember for the one being asked, lit by a right answer, and out with a cross on it after a miss, so right and missed never differ by colour alone. Up to 15 questions share one cord; 20 and 30 take two (`ropesOf(cells, 15)`), side by side where there is room and one under the other on a phone. The line above says which question it is and how many were right; the cord's accessible name says the same. The result keeps the cord and shows the score as an ensō that paints itself while the number in it counts up, with the 良 seal stamped at 80% or more (`ensoScore` in `base.js`); when every answer was right, all the lanterns burn at their brightest, with their tassels, one after another. The brush is the one of the review session's end (`ensoStrokes`, shared by both). With reduced motion the lights, the circle and the number are simply there. Mock tests keep their ring and plain sheets.

**The lessons as a trail (v1.74).** *Lessons* shows a level's thirty lessons as stone lanterns along a trail over the hills (`lessonTrail` in `practice.js`), in place of the folded path of v1.57. A lantern is lit, and its lesson sealed 済, when the lesson is done; it has a low flame when the lesson is started or is the one to do next, and is dark otherwise, whatever the order the lessons are done in. A traveller stands before the lesson to do next, the trail is lit behind them, and it ends at the gate to the next level, which lights when every lesson is done (N1's says おめでとう). Over the trail are the lesson to do next with its first example and its buttons, and the level's moon, as full as its lessons are done; under it, on the nearest hill and without boxes, the level in lessons, words, kanji and (N5) kana, and the links to its passages, listening, words and shadowing. What a lesson teaches shows over its lantern under the mouse or when it is reached with the keyboard (Escape hides it). The lanterns are an ordered list of links: each says its number, its title, and *Done* or *in progress*. Each level has its own hills, trees and, on N1, snow (`TRAIL_LAND`). `trailPlan` works the whole drawing out from the width of the page (six lanterns to a ridge from 960 px, five from 700, three on a phone) and from how tall the lessons' names are, so that none reaches the lantern under it; a `ResizeObserver` draws it again when the window changes. *Movement:* the first time a level is opened in a day its moon rises and the light runs along the trail with the traveller, lighting each lantern as it passes; after that only what changed moves (`trailNews`, `lessons.trail` in the browser): a lesson finished since takes its flame and its seal, the moon fills, and the traveller walks on to the next one, all of it waiting until that part of the trail is on the screen. With reduced motion everything is in its place at once. The names keep at least 4.5:1 on every hill in both themes. Checked at 20 widths from 320 to 1,657 px on all five levels with every seal showing: no name, lantern or gate touches another or leaves the page.

**Talk as a lake at night (v1.75).** Talk (`#talk`) is a lake under the moon, drawn by `talkLake` in `sensei.js`, with what is said beside it, in place of the cards of v1.58. *The moon is the microphone* (a button in the page's reading order, with a badge for what a tap does). Dark and over still water, it is the learner's turn. While they speak it fills with their voice and glows with its loudness; hands-free, a ring closes around it during a pause and opens again if they go on, and the turn ends when it is closed (1.3 s, `onPause` in `recordTurn`). A cloud covers it while the recording is written down or Sensei is thinking. While Sensei speaks it is full, each sound sends a ring over the water, and the words light up as they are said. *The voice* is measured on a copy of each recording (`loudnessOf`, 25 values a second), so the sound plays as before; the browser's own voices can't be measured, and get a speaking rhythm (`murmur`) and an estimated place in the sentence. *The goal* is the lanterns on the shore, one for each of the scene's steps, lit when the learner has said one of its words. **Finish** puts the summary beside the lake (the turns, those with nothing to fix, the corrections, the tips), with the seal 済 when every lantern is lit. The scenes and the earlier conversations are plain lists. Everything Talk did is kept: typing, hints, the switches, Try again, stopping or interrupting Sensei, the daily allowance. `lakePlan` works the drawing out from its size: beside the conversation from 1,081 px, under it and at the foot of the screen below that. Frames are drawn only while there is a voice or the light is changing (none when nobody speaks). With reduced motion there are no rings, cloud drift or waiting words, and the moon still fills, since it shows that the learner is heard. Checked at 12 sizes from 320 to 1,920 px and on all eight scenes; text on the page's ground has at least 4.5:1 in both themes.

**Grammar pages and the sitemap (v1.20).** Each lesson is public at `/grammar/{id}` (`/grammar/n4-21`): its Japanese and English titles, goal, key points with furigana and the lessons' `**bold**` and `*italic*` (the app's own markdown rules), the examples with furigana, English and romaji, and its words, linked to their word pages when `words.match` finds them on the lists; `/grammar/{level}` lists a level's 30 lessons with the same introductions as the app, and `/grammar` the levels. Word and kanji pages now link "In the lessons" and example-sentence sources to these pages rather than into the app. `/sitemap.xml` lists every public page (the landing page, the grammar, word and kanji pages, the extra pages of long word lists; kanji pages only when the kanji data is installed), about 10,200 addresses built from `TUTOR_PUBLIC_URL`, within one sitemap's 50,000 limit. `/robots.txt` keeps `/api/` out of search engines except the routes the landing and legal pages read to draw themselves (`/api/app`, `/api/welcome`, `/api/credits`, `/api/legal/`) and names the sitemap. Every address in the sitemap was fetched once with eight at a time: all answered `200`.

**Installing the app (v1.21).** Every page (the app and the public pages) links `/manifest.webmanifest` (`id`, `start_url` and `scope` `/`, `display: standalone`, the night-sky colour as background and theme, shortcuts to `/#review`, `/#tutor` and `/#lessons`) and an Apple touch icon. The icons are drawn from `logo.svg` by headless Chrome or Edge (`docs/tools/make_icons.py`): the logo as it is at 192 and 512 px, a maskable 512 px version with the sky to the edges and the moon and star inside the middle 80% (the part Android never crops), and a 180 px square for Apple devices, which round the corners themselves. On the website `boot()` registers `/sw.js`. The service worker caches only `static/offline.html` (on install, `cache: "reload"`) and answers only page loads (`mode: navigate`) on this site outside `/api/`: it fetches them as usual (with navigation preload) and shows the offline page only when the fetch fails. It never serves anything else from a cache, so a new version is never hidden behind an old one; the server writes the image's version into `sw.js`, so each deploy installs it afresh and deletes older caches. The offline page has its styles and the logo inside and reloads when the device is back online. Public pages visited in the last hour may still open offline from the browser's own cache (`Cache-Control: public, max-age=3600`). The account page's **The app** section offers **Install the app** when the browser has sent `beforeinstallprompt` (Chrome, Edge, Android), explains Safari's **Share → Add to Home Screen** on iPhones and iPads (and to sign in there with the code), and says so when the page already runs installed (`display-mode: standalone`). The local edition links the manifest but registers no service worker. Checked with headless Edge over the DevTools protocol: no manifest or installability errors, the worker active with the offline page cached, and with the server stopped, the app and a grammar page showed the offline page.

**The landing page** (`renderWelcome`, website, signed out). A hero card with **Start free** (`#signin`) and **See plans** beside the five levels drawn as moons, N5 a sliver to N1 full (`drawLevelMoons()`, v1.36); six study features with counts from `GET /api/welcome`; Sensei's chat, Talk and stories with the free allowance; Sensei's whiteboard with the sample boards to play (v1.25); the plans with a monthly/yearly switch (Free; Plus with the price and **Get Plus**, which leads to sign-in, or "Plus is coming soon" while `checkout` is false); four questions; and a closing call to action with a link to the credits. Limits and prices come from `membership.PLANS` and `membership.PRICES`, so the page cannot promise other numbers than the ones enforced.

**Privacy policy and terms of use** (v1.13, `renderLegal`, public). `#privacy` and `#terms` show `app/legal/privacy.md` and `terms.md`, which `legalHtml()` renders (headings, paragraphs, `- ` lists, tables that become one card per row on phones, bold, and `#`/`https:` links; text is escaped first). Details only the operator can give are written `[TO FILL: …]`; they are highlighted and, while any is left, a "Draft" banner says the text is not in force. The footer, the sign-in form ("By continuing, you confirm you're 18 or older and agree to the terms of use and the privacy policy"), the landing page's questions and the Account page link to them. `tests/test_legal.py` checks that the numbers the policy states (sign-in link minutes, session days, usage-record days) match the code.

**Helpers.** `el(tag, attrs, ...children)` builds DOM nodes (skipping `null` children); every server call goes through `apiFetch`, which notices a `401` on the website and returns the page to sign-in with "Your session has ended"; `api.get/post/put/delete` wrap it and raise the server's `detail` message (marked `signedOut`, which `showError` ignores, for a `401`); `prefs` stores per-browser conveniences in `localStorage` inside `try/catch` (for example `furigana`, `review.writeKanji`, `words.level`).

**Streaming.** Sensei replies are read with `fetch` and `response.body.getReader()`, parsing `data:` lines into events (not `EventSource`, because the request is a `POST` with a JSON body).

**Audio and microphone.** `speak()` plays `/api/tts` audio and falls back to `speechSynthesis` with a Japanese voice. Recording uses `getUserMedia` (echo cancellation, noise suppression) and `MediaRecorder`; Talk mode adds an `AudioContext` analyser for voice-activity detection (Article 4.9).

**State.** The server is the source of truth; the client keeps only view-local state and preferences. There is no client-side framework, store or build step.

## Article 4 — Core Business Logic and System Workflows

### 4.1 The learning loop

The product is organised around one loop: learn new material, review it on a spaced-repetition schedule, apply it in practice, and measure it with JLPT-style tests. Every activity writes to the learner's database, and the daily plan reads those rows back to propose the next steps (Figure 5).

*Figure 5 — Main business workflow: the learning loop and where each activity feeds the review deck.*

```mermaid
flowchart LR
  K["Kana trainer<br/>unlock group"] --> RV
  LS["Lesson<br/>complete"] -- "lesson vocabulary" --> RV
  WL["Word lists<br/>learn"] -- "vocab (source jlpt)" --> RV
  KJ["Kanji<br/>learn"] --> RV
  DI["Dictionary lookup<br/>save word"] --> RV
  SE["Sensei / Talk<br/>corrections"] -- "mistakes" --> RV
  RV["Review deck<br/>FSRS schedule"] --> PR
  PR["Practice<br/>reading · listening · quiz · stories · pitch"] -- "missed words, key words" --> RV
  PR --> MT["Mock test<br/>estimated JLPT score"]
  MT -- "wrong answers" --> MS["Mistakes page<br/>retry"]
  PR -- "wrong answers" --> MS
  PL["Today's plan"] -. "reads progress" .-> K & LS & WL & RV & PR & MS
```

### 4.2 Spaced repetition

All reviewable items share one scheduler (`app/srs.py`, FSRS 6.3, `Scheduler(desired_retention=0.9)`). Three card tables use it: `kana_cards`, `deck_cards` (saved words, asked both ways, and Sensei's corrections) and `kanji_cards`. Each card stores the full FSRS state as JSON (`fsrs`) and denormalised columns used for queries (`state`, `stability`, `due_ts`), produced by `srs.to_row()`.

*Table 12 — How a review is rated.*

| Card type | Who grades | Rule | Code |
|---|---|---|---|
| Kana | Server | Wrong → `Again`; right in > 6,000 ms → `Hard`; otherwise `Good` | `srs.rating_for`, `SLOW_ANSWER_MS = 6000` |
| Word (meaning) | Learner | Self-rating `again`, `hard`, `good` or `easy`; a word with kanji asks its reading first, checked by sound (a wrong reading → `Again`) | `deck_api.deck_answer`, `/api/deck/check-reading` |
| Word (recall) | Browser, then learner | The word typed from its meaning, checked (romaji, kana or as written, `checks.reading_answer`): wrong → `Again`, or `Hard` if the learner says their word means this too; right → self-rating (Enter is `Good`) | `/api/deck/check-reading`, `deck_api.deck_answer` |
| Sentence (listening) | Learner, helped | The sentence is played; the learner may type what they heard, checked by its sounds (`same`, `same sounds`, `different`, with the differences marked); then grades how well they understood (Enter is `Good` when it matched) | `/api/deck/check-correction`, `deck_api.deck_answer` |
| Sentence (grammar) | Browser, then learner | The missing particle or ending typed, checked (kana or romaji, `sentence_cards.check`): wrong → `Again`, or `Hard` if the learner says theirs fits too (an `ALSO_OK` particle); right → self-rating (Enter is `Good`) | `/api/deck/check-blank`, `deck_api.deck_answer` |
| Mistake | Learner, helped | The learner may type their own fix first; it is compared with Sensei's (`same`, `same sounds`, `different`, with the differences marked); a different one may still be right, so the learner grades (Enter is `Good` when it matched) | `/api/deck/check-correction`, `deck_api.deck_answer` |
| Kanji (recall) | Learner | Self-rating as above | `kanji_api.kanji_answer` |
| Kanji (writing) | Browser stroke checker | 0 mistakes → `Good`; 1–2 → `Hard`; ≥3 or hint → `Again`; ignored if the card is not due and was reviewed < 12 h ago | `kanji_api.rating_for_writing`, `REVIEW_GAP` |

**Recall cards (v1.44).** A word is first asked for its meaning (the `vocab` card). Once that card is in FSRS `Review` state with a stability of `RECALL_AFTER_DAYS = 3` days or more, a second card, `kind = 'recall'`, starts for the same word: it shows the meaning, the JLPT level and, when the word's example sentence holds it as written, that sentence with the word replaced by ＿＿ (with furigana for the rest, and its English), since several words can share a meaning (家 and うち). At most `RECALL_PER_DAY = 10` recall cards start a day, the oldest words first, so words known long ago don't arrive all at once; they are started when the review is loaded, and by `/api/kana/stats` and today's plan so their counts match. Each card keeps its own schedule.

**The end of a session (v1.44).** The cards answered wrong (kana wrong, `Again`, a kanji written with 3 mistakes or a hint) are listed with their answer and a play button; *Go over the missed ones* shows each once more, front then back, without grading or sending anything (they come back in the reviews anyway). The screen also gives the number reviewed, the share right, the next review and how many are due in the next 24 hours (`due_next_day`).

**Session size, order and undo (v1.47).** A session holds as many cards as the learner chose on the Review page (*Cards a session*: 10, 20 by default, 50, or every card due; kept in the browser as `review.size`). When it ends with cards still due, the end screen says how many and offers *Keep going*, which starts the next session afresh (its own count, misses and score); stopping leaves them waiting.

Due cards no longer come oldest-due first. In the review-order simulations of FSRS's author (open-spaced-repetition/review-sort-order-comparison, discussed on the Anki forums), oldest-due first was among the worst orders once a backlog builds up, and the likeliest to be remembered first (retrievability descending) did well with and without one: after days away it saves the cards still almost known before they slip too, while the ones mostly forgotten would mostly be missed anyway. So kana, saved words and corrections, and kanji are all sorted by `srs.most_remembered_first` (FSRS's `get_card_retrievability` at the time of the request, highest first); a card never reviewed has a retrievability of 0, so new cards, such as the day's recall cards, come last. While more than `RECALL_BACKLOG = 30` word and correction cards are due, no recall cards start: catching up comes first.

The last answer can be taken back (*↶ Undo* in the session bar or on the end screen, or Ctrl+Z when the focus isn't in a field holding text): a wrong grade pressed, or a typo in a kana. Each review now keeps the card's schedule from before it (`before`, JSON of `state`, `stability`, `due_ts` and `fsrs`, written by `srs.snapshot`); `POST /api/review/undo` with `{kind: kana|deck|kanji, review_id}` (the answer routes return `review_id`) puts it back and deletes the review, so it no longer counts in the day's reviews, the streak or the statistics, and the page shows the card again as it was (counts and the missed list too). Only a card's latest review can be undone, and only one saved with its snapshot (`409` otherwise: reviews from before v1.47, or a kanji written by hand, which isn't offered).

**Card care and what to review (v1.48).** In the Notebook each saved word and correction can be edited, paused or started again, besides being removed. *Edit* changes a word's meaning as its cards show it (the dictionary's can be long, or not the sense meant) or Sensei's version of a correction and its note (Sensei can be wrong, and a teacher or a native speaker may say it better; a "fix" equal to what was written, punctuation aside, is refused: the card should be removed instead); the schedule doesn't change. *Pause* (`deck_cards.suspended`) takes a word, both ways, or a correction out of the reviews and of every due count (home, today's plan, the badge) until it is resumed with its schedule as it was; a paused word gets no recall card. It can also be paused from its review card (*Stop reviewing this word*), for a card that keeps slipping or isn't worth learning. *Start again* makes it a new card, due at once and no longer paused; a word's recall card goes, with its reviews, and starts again once the word is known; the card's own past reviews stay in the statistics, but none of them can be undone over the fresh start any more (their `before` is cleared). Kana and kanji have none of this: a kana is never worth pausing, and kanji are managed in the Kanji section.

The Review page asks what to review (*Review*, kept in the browser as `review.what`): everything due (the default), kana, saved words, one JLPT level's words (`GET /api/deck/review?only=words&level=N5`, the level of the list word each saved word stands for, `words.match`), corrections (`only=mistakes`) or kanji. The session, its count of cards left and the next review then cover that part only, while the badge still counts everything due; when the part is done, *Review everything due* switches back.

**Sentence cards (v1.49).** The example sentences of the lessons the learner finished become review cards of two kinds (`app/sentence_cards.py`). A *listening* card (`listen`) plays the sentence; the learner may type what they heard, in kana or romaji, checked by its sounds against the sentence (`checks.same_sentence`, the differences marked against its kana when kana was typed), then sees it with furigana, romaji, its English and its lesson, and grades how well they understood (Enter is `Good` when what they typed matched). A *grammar* card (`grammar`) shows the sentence with one part left out and its English, and the learner types the part (`POST /api/deck/check-blank`: を as o or wo, は as wa, へ as e); a particle that would fit there too (が for は, as in the practice quiz) is not counted right but offers *Mine fits too* (`Hard`). The part left out is, first, the lesson's own point when the sentence has it (the bold words of its points and its Japanese title: ました in the lesson on the polite past, に in the one on あります・います), then a particle that carries meaning (を, に, で, へ, と, から, まで, が), then a verb's whole ending, the one the sentence ends on (ました, ません, たいです; not なけれ of なければ, nor the ます of ています), then の, も, か or は. Set phrases (おはようございます, いただきます: the verb ござる, or a plain ます in a sentence without a particle) have no part left out. Of the 596 lesson sentences, 483 leave out a particle, 86 an ending and 27 nothing (a listening card only).

They start on their own, as recall cards do (`add_sentence_cards`, with recall cards in `start_new_cards`, called by the Review tab, the home page and today's plan): the finished lessons' sentences in lesson order, at most `SENTENCES_PER_DAY = 5` sentences a day (each a listening card, and a grammar card when it has a part to leave out), none while more than 30 cards are due. Each sentence is copied into `sentences` when it starts, so its cards stay as they were learned if a lesson is rewritten. They are reviewed, ordered, paused, started again and undone like the other cards (a sentence's two cards together, as a word's); the Review page can review them alone (*Sentences*, `only=sentences`), and the Notebook lists them (*Sentences*, `GET /api/sentences`).

For progress displays, `srs.status()` buckets cards as **learning** (not yet in FSRS `Review` state), **known** (`Review`, stability < 21 days) or **mastered** (stability ≥ 21 days and right at least three times in a row).

**Stages (v1.67).** Three things kept a kana from going through its stages in turn. A right answer slower than `SLOW_ANSWER_MS` was rated `Hard`, and FSRS keeps a card rated `Hard` on the same learning step, so a kana always answered slowly stayed *Learning* however often it was right: `srs.rating_for` now rates a slow answer `Hard` only once the card is in `Review`, and `Good` before. A card first answered on time and then days late got a stability above 21 days from its second right answer, and went from *Learning* straight to *Mastered*: `srs.status` also asks for `MASTERED_STREAK = 3` right answers in a row, counted from the reviews by `srs.streak_sql` (indexed by card), for every kind of card; schedules don't change. And a new kana needs a second right answer ten minutes after the first, which nothing said: `GET /api/kana/review` now counts them (`almost_known`: not in `Review`, due within 20 minutes, one right answer away by `srs.rights_to_known`), the end of a session offers *One more round* of them at once (`soon=1`), and a kana's card on the chart says what its next stage takes (`to_known`).

*Figure 6 — Review card lifecycle (FSRS states and the app's display buckets).*

```mermaid
stateDiagram-v2
  [*] --> Learning: card created (due now)
  Learning --> Learning: Again / Hard
  Learning --> Review: Good / Easy
  Review --> Review: Hard / Good / Easy (interval grows)
  Review --> Relearning: Again
  Relearning --> Review: Good / Easy
  Relearning --> Relearning: Again / Hard
  note right of Review
    display bucket: known (stability < 21 d)
    or mastered (stability >= 21 d,
    right 3 times in a row)
  end note
```

### 4.3 Kana unlock

`POST /api/kana/unlock` adds one group's characters as new cards. Any group can be learned at any time; `GET /api/kana/groups` suggests the first group not learned yet in the order of `kana.group_ids()` (vowels, k-, s-, … then voiced and combined groups) as `next_group`. An unknown group returns `404`, and asking for an unlocked group returns `{"added": 0}`, which makes the call idempotent. Hiragana and katakana are unlocked independently. The kana a learner has unlocked also drives Sensei's romaji rule (Article 10.3).

### 4.4 Lessons

A lesson's page shows its points, examples and vocabulary pre-segmented for furigana. Two actions change state:

- `POST /api/lessons/{id}/practice` creates a chat linked to the lesson (`chats.lesson_id`) and marks the lesson `started`; Sensei then receives the lesson's brief (`lessons.tutor_brief`) in its system prompt.
- `POST /api/lessons/{id}/words` (v1.59) adds the same vocabulary without changing the lesson's status.
- `POST /api/lessons/{id}/complete` marks the lesson `done` and inserts its vocabulary into `vocab` (`INSERT OR IGNORE` on `(word, reading)`) with a new review card for each new word.

The highest level in which the learner has *started* a lesson sets how far Sensei may go (`tutor._level_rule`); the level of the next unfinished lesson is the learner's current level for the plan, word lists and practice.

### 4.5 Today's plan

`GET /api/plan` (`app/plan_api.py::plan`) builds a checklist of up to eight steps from the database each time it is called. A step is `done` when today's rows show the activity, so the plan updates itself without explicit check-offs.

*Table 13 — Plan steps.*

| # | Step | Shown when | Done when |
|---|---|---|---|
| 1 | Review due cards (kana + deck + kanji) | Any card exists | Nothing is due |
| 2 | Learn the next kana set (hiragana first) | A group is still locked, or kana were learned today | Kana cards were created today |
| 3 | Next lesson (or the lesson finished today) | A lesson remains | A lesson was completed today |
| 4 | Add 10 new words at the current level | Hiragana unlocked or a lesson done | ≥ 10 `vocab` rows created today |
| 5 | One reading passage at the level | as step 4 | A reading question was answered today (practice or mock) |
| 6 | One listening item at the level | as step 4 | A listening question was answered today |
| 7 | Today's story | An AI is configured and ≥ 25 words saved | A story was read today |
| 8 | Retry up to 5 missed questions | Missed questions exist | Enough retries today |

Estimated minutes use 10 s per due card for reviews and fixed estimates for other steps. When every step is done, the date is added to the `plan_days` setting (last 400 days kept), which feeds the plan streak. The page shows the steps as lanterns on a cord (Article 3.8, *Today as an evening (v1.72)*). Note that this read endpoint therefore writes to the database (Article 17.2).

### 4.6 Reading, listening and the mistakes page

Items are served without their answer keys (`reading_api.get_passage`, `listening_api.public_item`); for "quick response" and "utterance" listening items the choices are only heard, so their text is withheld too. Answers are checked on the server, which then returns the correct answers, explanations, translations and key words.

Every answer, from practice, mock tests or retries, is logged as a row in `question_attempts(kind, ref, question, correct, source)`. `missed_api.missed()` replays these rows in time order and lists each question whose **latest** attempt was wrong, sorted by level and study order; a later correct answer clears it and counts as "cleared".

### 4.7 Mock tests

A mock test follows the real JLPT's sections at about half the length (`mock.SPEC`: 14 vocabulary questions, 8–10 grammar questions, 4 particle questions at N5/N4, reading passages and 6–7 listening items). `mock.build()` picks the least-seen passages, listening items and grammar questions from earlier tests of the level (`mock.seen_in`), then the not-yet-practised ones, so consecutive tests share no material. The test with its answer key is stored in `mock_tests.data`; only a public copy without answers is sent to the browser. The timer runs in the browser.

*Figure 7 — Mock test lifecycle.*

```mermaid
stateDiagram-v2
  [*] --> Started: POST /api/mock/{level}/start<br/>build(), store data, return public copy
  Started --> Finished: POST /api/mock/{id}/submit<br/>score(), store result, log attempts
  Started --> Started: abandoned (still counts as "seen")
  Finished --> Finished: second submit → 409
  Finished --> [*]: GET /api/mock/{id} (review)
```

`mock.score()` scales each section to the JLPT's points (0–60 or 0–120) and compares them with the real pass marks and section minimums (`mock.SCORING`); the report labels the result an estimate, because the real test equates scores across sittings.

### 4.8 Sensei chat

Figure 8 shows a text-chat turn. The same endpoint serves Talk chats; the differences are described in 4.9.

*Figure 8 — Sequence: one Sensei reply streamed as Server-Sent Events.*

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (static/js)
  participant C as chat_api.post_message
  participant D as Learner DB
  participant T as tutor / lessons
  participant L as llm.stream_chat
  participant P as Gemini / Ollama
  B->>C: POST /api/chats/{id}/messages {content}
  C->>D: INSERT user message, update title and updated_at
  C->>D: SELECT last 20 messages (HISTORY_LIMIT)
  C->>T: system_prompt(conn) + tutor_brief(lesson)
  C-->>B: SSE {"type":"user", message}
  C->>L: provider, model = _current_llm()
  L->>P: POST chat/completions (stream: true, temperature 0.6)
  loop each streamed chunk
    P-->>L: data: {choices[0].delta.content}
    L-->>C: visible text (reasoning removed)
    C-->>B: SSE {"type":"delta", text} (mistake log held back)
  end
  alt main model overloaded before any text
    C-->>B: SSE {"type":"notice"} and retry with fallback model
  end
  C->>C: split_corrections(reply)
  C->>D: INSERT assistant message, keep corrections found in the learner's text, INSERT mistakes + review cards
  C-->>B: SSE {"type":"done", message, mistakes_saved, mistakes}
```

Key rules in `post_message`:

- A message with `content: null` is a **retry**: the last user message is answered again without being stored twice. If the history does not end with a user message (and it is not a Talk opening), the endpoint returns `400 nothing to answer`.
- The first user message of a "New chat" becomes its title (truncated to 40 characters); Talk chats keep their scenario title.
- If the chosen model fails with a retryable error **before any text was shown**, the reply is retried once with `provider.fallback` (`gemini-flash-lite-latest`), and the main model is skipped for 300 s (`BUSY_COOLDOWN`, kept in process memory). Errors after text has streamed are reported as an `error` event and nothing is saved.
- Only corrections whose `wrong` phrase appears in the learner's message (`checks.appears_in`) are saved, at most 3 per reply; each becomes a `mistakes` row and a `deck_cards` review card.

**Listen (v1.45).** The 🔊 *Listen* button under a reply reads all of it, in order, as a textbook's recording does: the English by Sensei's English voice (Kokoro, `/api/tts/en`), each Japanese sentence by the Japanese voice (VOICEVOX, the learner's choice, `/api/tts`), with short pauses around the Japanese (0.3 s) and between paragraphs (0.55 s). It used to read only the Japanese, glued together into one text: over 300 characters that went to the browser's own voice, so the voice seemed to change at random, and it read particles and words taken out of their English sentences. The reply is split as the whiteboard's lines are (`speechRuns`, `voiceRuns`): a Japanese word inside an English sentence stays in it, said in romaji from the app's readings, and romaji in brackets after Japanese isn't said twice; Markdown and the hidden list of corrections are left out (`replySegments`). Each voice gets growing pieces (at most 80, then 110, then 220 characters, `PIECES`): measured on a laptop CPU, the English voice takes about 2 s plus 0.023 s a character to make a piece that plays 0.057 s a character, so each piece is ready before the one before has been said; the reading started 1.3 s after the press, with no pause longer than intended. All pieces are asked for at once, one at a time per voice (two separate engines work side by side), and played from the answers; a piece that can't be made is said by the browser's voice. The English is played at 0.8 volume, as Kokoro is about 2 dB louder than VOICEVOX (`ENGLISH_VOLUME`). The button becomes *Stop* while it reads; another sound or leaving the page stops it. Other apps use one voice that speaks both languages (Azure's multilingual voices, Gemini's speech models); that needs a paid cloud service and the Internet, and would replace the learner's Japanese voice, so the two voices of the app were used first, as on a textbook's recording; since v1.46 one bilingual voice reads the reply when it can (below).

**Sensei's voice (v1.46).** The two voices one after the other still sounded stitched together (an anime-style Japanese voice and an American English one changing mid-sentence), so a reply is now read, when possible, by one voice that speaks both languages, as a bilingual teacher would: Gemini's speech model (`app/reply_voice.py`; `GEMINI_TTS_MODEL`, default `gemini-3.8-flash-tts`; `GEMINI_TTS_VOICE`, default Charon, chosen by ear over Kore and Sulafat on real replies), with the same key as Sensei. Tried on real replies, this model says aloud anything it is given: a style instruction before the text was read out, and one in a separate "director's notes" section made it read the reply twice and change the learner's name (モハネド said "Mohamedo"); the model refuses a separate system instruction. So it gets the reply alone, as the learner reads it (`spoken`: no Markdown, no hidden corrections, no romaji in brackets after Japanese). Checked with the app's speech recognition, the recordings then held every sentence once, in order. A reply of 30-45 s took 11-14 s to make, so it is made in parts (`parts`): the first paragraph alone (with the next when it is only a word or two), then paragraphs together up to 700 characters; the page asks for them one after the other and plays each while the next is made (in the browser, the first part of a reply began 4.8 s after the press). A recording much longer or shorter than its text is refused (`plausible`: between 0.45 and 1.9 times the expected length, from 0.055 s an English letter, 0.17 s a Japanese character and 0.8 s a line, measured on the samples), so a reply read twice is never played. Recordings are kept (`data/tts_cache/gemini-<sha256>.wav`), so playing a reply again costs nothing.

`GET /api/tts/reply/{message_id}` tells the page how to read a reply: `bilingual` when new recordings may be made (a key, the service not resting, and on the website the learner's plan) or every part is kept already, otherwise `app`, and the parts' text. `GET /api/tts/reply/{message_id}/{part}` gives one part's recording, or `503`: the page then reads that part with the app's two voices (above), so a reply is always read whole. When the service can't be reached, refuses the key or the model, or answers that the allowance is used up (`429`), it isn't asked again for 10 minutes (`RESTING`): offline, the local app reads with its own voices at once. On Gemini's free tier the speech models allow only a few requests a day (the samples and tests used them up on the first day), so the local app reads only a few replies a day this way until billing is on. On the website the voice is part of Plus (`listen` in Table 43: free 0, Plus 40 new recordings a day; each is a usage record `listen`, priced as speech: $0.50 in and $10 out per million tokens, 25 tokens a second of audio, about 1 cent for a reply of 40 s); free learners hear the app's voices, without an upgrade card.

### 4.9 Talk mode

Talk chats are ordinary `chats` rows with a `scenario` (one of 8 keys in `talk.SCENARIOS`). Sensei speaks first: an empty Talk chat is opened with `{"start": true}`, which sends the opening note `talk._START` instead of a learner message. Replies follow a labelled format (`JA:`, `EN:`, `SAY:`, `TIP:`) that `talk.parse()` splits; `_message_out(row, spoken=True)` adds the parts with furigana segments and romaji.

*Figure 9 — Sequence: one spoken Talk turn (hands-free mode).*

```mermaid
sequenceDiagram
  autonumber
  participant U as Learner
  participant B as Browser (renderTalkChat)
  participant S as /api/speech/transcribe (local: Whisper)<br/>or /api/speech/hear (website: Gemini)
  participant C as /api/chats/{id}/messages
  participant V as /api/tts (VOICEVOX)
  U->>B: speaks
  B->>B: recordTurn(): MediaRecorder + AnalyserNode VAD<br/>stop after 1.3 s pause (10 s silence gives up, 25 s max)
  B->>S: multipart audio (≤ 10 MB)
  S-->>B: {"text", "segments"}
  B->>C: POST {content: text}
  loop SSE deltas
    C-->>B: delta text
    B->>B: extract the JA: part, queue each complete sentence
    B->>V: GET /api/tts?text=sentence (in order)
    V-->>B: WAV (browser voice if the engine is down)
  end
  C-->>B: done {message.talk: ja, en, say, tip, segments, romaji}
  B->>B: speech queue finishes → listen again
```

The page picks the route from `talk` in `/api/speech/status`. In the browser, `speechQueue()` fetches and plays sentences in order while the reply is still streaming, so Sensei starts speaking after the first sentence. With "Say the English" (on by default, pref `talk.sayEnglish`), the translation (unblurred as it starts) and the tip follow in the English voice, a Japanese sentence inside them in VOICEVOX's (v1.32). Pressing the microphone while Sensei speaks interrupts playback. "Finish" summarises the conversation's tips. Corrections in Talk replies are saved exactly as in text chat.

### 4.10 Daily stories

*Figure 10 — Daily story workflow (`app/story.py::write`).*

```mermaid
flowchart TB
  A["POST /api/story {topic?}"] --> B{"≥ 25 saved words?"}
  B -- no --> E1["400 Save at least 25 words first"]
  B -- yes --> C["pick 3 new words at the learner's level<br/>prompt with up to 900 known words + topic"]
  C --> D["AI writes story JSON<br/>(lines, translations, 4-choice questions)"]
  D --> F["check_text: analyse every word;<br/>particles, endings, numbers, names are free"]
  F --> G{"unknown words > 5%<br/>and rewrites < 2?"}
  G -- yes --> H["ask the AI to replace the listed words"] --> D
  G -- no --> I["keep the best attempt"]
  I --> J["verify_questions: AI answers again from the story alone;<br/>keep only questions answered identically"]
  J --> K["INSERT stories (data, coverage, level)"]
```

The writer is Gemini when configured (small local models wrote stilted Japanese, per the code comment); in the local edition the learner may switch to the chat's model (`POST /api/story/writer`). Stories record their word coverage, and the page highlights words outside the learner's known set.

### 4.11 Pitch-accent shadowing

*Figure 11 — Sequence: checking one recorded line (`POST /api/pitch/{key}/check`).*

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as pitch_api.check
  participant T as tts / VOICEVOX
  participant P as pitch.analyse
  participant D as Learner DB
  B->>A: multipart audio for unit key (e.g. ame-0, n5-03-1)
  A->>T: target(text, speaker): /audio_query → accent phrases, mora pitches
  A->>T: synthesize(text, speaker, speed) → model WAV (cached)
  A->>P: analyse(target, model WAV, recording)
  P->>P: decode → trim to speech → MFCC + DTW alignment → YIN pitch per mora
  P->>P: compare each phrase in semitones (centred): match / close / off
  P-->>A: phrases, contour, score 0–100
  A->>D: INSERT pitch_attempts(ref, score)
  A-->>B: {score, best, phrases, contour}
```

A phrase **matches** if the mean distance from the model is ≤ 1.5 semitones, or if the shapes correlate with r ≥ 0.8 while the learner covers at least 40% of the model's range; **close** within 2.5 semitones; otherwise **off**. A mora more than 2 semitones away is flagged too high or too low, and a phrase is flagged "too flat" when the model moves by at least 2 semitones and the learner hardly does. The score weights phrases by their mora counts (match 1, close 0.5, off 0). Recordings that are too short, silent or unpitched produce `422` with an instruction for the learner.

### 4.12 Validation and business rules

*Table 14 — Business rules enforced by the server.*

| Rule | Where | Response when violated |
|---|---|---|
| Unknown kana script, group, lesson, passage, item, story, chat or card | each router's `_..._or_404` helper | `404` |
| A reading answer list must match the number of questions | `reading_api.check_answers` | `400` |
| A mock test can be submitted once; only answer-key ids are scored | `mock_api.submit` | `409` |
| Review ratings limited to `again/hard/good/easy` | `deck_api`, `kanji_api` | `400` |
| Stories need ≥ 25 saved words | `story_api.new_story` | `400` |
| A whiteboard question has 1–500 characters, not only spaces | `board_api.ask` | `422` / `400` |
| A board is saved only if it passes the board checks again, up to 200 a learner | `board_api.save_board` | `400` |
| Text for speech: 1–300 characters | `tts_api.speak` | `400` |
| Recordings ≤ 10 MB and non-empty | `speech_api`, `pitch_api` | `413` / `400` |
| Restore files must be healthy SQLite databases from this app | `backup_api._check` | `400` |
| Local-only settings are refused on the website | `edition.local_only` | `403` |
| Website API calls need a valid, unexpired session | `edition.LearnerDatabase` | `401` |
| Field limits (lengths, ranges, patterns) | Pydantic models (Article 6.5) | `422` with field details |

### 4.13 Failure and recovery scenarios

*Table 15 — Failure handling by scenario.*

| Scenario | Behaviour | Recovery |
|---|---|---|
| Gemini overloaded (429/5xx) before any text | One retry with the fallback model; main model skipped 300 s | Automatic |
| Model error after text started | SSE `error` event; nothing saved | "Try again" in the page resends with `content: null` |
| Reply closed by the provider before its end (no finish reason; seen with Gemini, v1.23) | `LLMError` "cut off": an SSE `error` event in chats, nothing saved, not counted as a reply; a whiteboard asks once more, then the fallback model | "Try again" |
| Whiteboard still wrong after one fix-up round | The steps that fail the checks are left off; with nothing left to draw, `502` in plain words | Ask again |
| No API key configured | `LLMError` explaining which variable to set | Operator adds the key |
| VOICEVOX not installed or not running | Pre-rendered fixed content still plays and pitch practice still works (`data/audio/`); other text: `/api/tts` returns `503` and the page uses the browser's voice; without recordings pitch practice shows the engine message | Restart the app or install the engine; `python -m app.audio` |
| Whisper model missing | `/api/speech/transcribe` returns `503` and starts the download in the background (local edition only) | Retry after the download |
| Browser without speech recognition (website) | The 🎤 buttons use Whisper if the server has the model, else say which browsers can | Use Chrome, Edge or Safari; Talk is unaffected |
| Gemini overloaded while writing down a Talk turn | One retry with Sensei's main model, then `503` with plain words | The learner taps the mic again or types |
| JMdict / KANJIDIC missing | Lookups report `available: false`; kanji routes return `503` naming the missing file | Download data files (README) |
| Daily backup fails | Logged with `print`; the loop continues hourly | Next attempt |
| Wrong restore | A copy of the current database is saved first (`tutor-…-before-restore-…db`) | Restore that copy |
| Database created by an older version | `init_db` adds missing tables and columns on first use | Automatic |
| Website request without a learner context reaches `connect()` | `NoLearner` raised (500) rather than writing elsewhere | Bug to fix; data stays safe |

### 4.14 Sensei's whiteboard (in progress)

The learner asks a question ("why は and not が here?", "how do I write 曜?") and Sensei answers on a board, step by step, while speaking. The model never draws: it writes a short board in JSON, which the app checks and completes before anything is shown (`app/board.py`). The board format, its checks, the prompt and `POST /api/board` are implemented (v1.23), the player in the page (v1.24), and the Plus gate, the sample boards and saving to the notebook (v1.25).

**Board format.** `{"title": ..., "steps": [...]}` with at most 14 steps, each with an optional `say` (what Sensei says during the step, at most 300 characters). The step types (`board.STEP_TYPES`):

- `write`: a Japanese line `ja` (at most 40 characters, at most 6 lines on a board) with its English `en`; the page gets its furigana and romaji from the app;
- `note`: a short English note (at most 90 characters), Japanese words allowed;
- `circle`: part of a line written before (`line`, `part`, optional `nth`, `label`); the app adds its character offsets;
- `arrow`: from one part of a line to another (`line`, `from`, `to`, `label`);
- `table` and `row`: an empty table with 2 to 4 headings, then one step per row (at most 8), so it fills in a row at a time; at most 2 tables;
- `kanji`: one kanji drawn stroke by stroke, at most 3; the app adds its strokes (KanjiVG) and its meanings, readings and level (KANJIDIC2);
- `pitch`: a word's pitch accent (at most 12 characters, at most 3), drawn from the voice engine's accent phrases as in pitch practice (Article 4.11); without the engine the word shows without its pattern.

**Checks** (`board.check`). Every kanji anywhere on the board must be a Japanese one (in the KANJIDIC2 index or KanjiVG; the Chinese 语 is refused), and words with kanji must be known to the analyzer, which also catches Chinese characters when the dictionaries aren't installed. Readings or romaji the model puts in brackets are removed, and spaces between Japanese words closed. On a board with a pitch step, notes and spoken lines may not describe high and low themselves (the pattern drawn is the engine's). Circles and arrows must point at text really in their line, written before them; rows must have one cell per column of a table written before them; ids are unique; sizes are within the limits above; no text may hold pieces of JSON or HTML (braces or tags; a spoken line that does is kept silent), and a table must get at least one row (v1.24, both seen from a small local model, gemma3:4b); something must be written (`write`, `note` or `table`). Each problem is described in a sentence for the model. Before the checks, words to say written as a step of their own (`{"do": "say"}`, or a step with only "say") join the step before, or the first step (v1.42, `board._join_lone_words`; gemma3:4b wrote nearly all its words that way, and they were left off).

**Asking** (`board.write`). The prompt (`board.prompt`) carries the same learner lines, progress, level and romaji rules as Sensei's chat (Article 10.3), then the format, limits and rules; the `kanji` step is offered only when the app has the data to draw it. The model answers in JSON mode. A board with problems goes back once with the list; what is still wrong after that is left off (`left_off` in the answer), and a board with nothing left to draw is a `502`. A reply cut off halfway is asked for once more, then from the fallback model. One board counts as one Sensei reply (usage feature `board`); the fix-up round (`board-fix`) counts only in tokens.

**The player** (`renderBoard`, `boardPlayer` in `app/static/js/board.js`, v1.24). Sensei's header has a ✎ Board button that opens `#board`: a question box, six example questions, the sample boards (below) and, on the website, the allowance line; a free learner sees the upgrade card in place of the question box (below). The answer starts playing as soon as it arrives. Each step is drawn while Sensei says its `say` line, and the next starts half a second after both have finished:

- `write`: the line is written on from left to right (a clip-path animation), with the app's furigana, then its romaji and English; each character is its own `<span data-c>`, so circles and arrows find it by the offsets the server computed, and words open the dictionary popup as in the chat; 🔊 reads the line;
- `circle` and `arrow`: SVG over the line, drawn with a stroke-dash animation around or between the characters (furigana included), with their label under the circle or over the arrow; a label that would touch another moves a row down; both are placed again when the board's width changes or furigana is switched;
- `note`: written on like a line; `table` appears empty and each `row` is written into it;
- where each goes (v1.41, `boardLayout`): rows down the board, each with its line or table and, on its right, up to two things about it (a note, slightly tilted as by hand, a kanji, the pitch of a word of five characters or fewer); a note ending in ":" or "?" introduces what follows and gets its own row, as does anything before the first row or with no room left beside the last; the places are worked out before anything is drawn, so a line that will have a note beside it is written narrower from the start; on a board narrower than 44rem (a container query) the notes go under their line;
- `kanji`: the stroke-order diagram of the kanji pages (`strokeDiagram`), animated stroke by stroke with numbers, beside its meanings, on and kun readings, stroke count and level; ↻ draws it again;
- `pitch`: pitch practice's chart (`pitchChart`): the engine's melody, then the dictionary's high/low line, drawn in; after Sensei's line the word itself is said, to hear the pattern drawn; without the engine, a sentence says so and 🔊 still plays the word.

**Sensei's voice.** A `say` line is cut into runs of English and Japanese (`speechRuns`): Japanese goes to VOICEVOX through `/api/tts` (the browser's Japanese voice without it), English to the browser's English voice; romaji in brackets right after Japanese is not said again; marks such as ～ and 「」 are not said; a lone は or へ is said as the particle (わ, え). A `write` step without a `say` reads its line. The Japanese of the next two steps is prepared while a step plays (`prefetchSpeech`, within the voice rate limit, Table 45). With the voice switched off, a step lasts about as long as reading its line takes.

**Controls.** Play and pause (pause finishes the step being drawn at once and stops the voice; Continue goes on from the next step), previous and next step (which draw that step again with its voice), a dot per step to jump to it, Space and the arrow keys, and switches for furigana, romaji and the voice (kept per browser). The caption under the board shows the current step's line. Steps left off by the checks are counted under the board, with a reminder that the explanations are Sensei's and can be wrong. The last board stays while the learner looks at other pages; a request still running when they come back is shown when it arrives. On a narrow screen a line's characters get smaller (down to 15 px) so that it stays on one row for its circles; with reduced motion, steps appear without animation.

**Plus, sample boards and the notebook** (v1.25). On the website, asking for boards is part of Plus: the `board` allowance (Table 43) is 0 on the free plan and 20 a day on Plus, and a board also counts as one of the day's Sensei replies. `POST /api/board` checks the `board` allowance first, so a free learner is refused with `403` and `X-Kotozuki-Upgrade: plus` before the model is asked (`usage.NOT_IN_PLAN`), and the board page shows them the upgrade card instead of the question box. Anyone can play the **sample boards**: four boards written by Gemini for the recorded questions and read and lightly edited by hand (`app/board_samples.json`: は and が, これ/それ/あれ with a table, writing 曜, the pitch of 箸 and 橋). They pass the checks untouched (tested), are served by the public `GET /api/board/samples` with their pitch lines in the default voice (nobody may be signed in, and the result is the same for everyone), and are kept in memory once those lines came from the engine. They play on the board page ("Watch a sample board") and in a whiteboard section of the landing page, where Space and the arrow keys are left to scrolling and words don't open the dictionary popup (it needs a session); a signed-out visitor hears the browser's Japanese voice, since `/api/tts` needs a session. The 箸/橋 pair replaced the recorded 雨/飴 board because the engine's melody for 雨 said alone is nearly level (−0.03 → 0.03 semitones), while 箸 (1.37 → −1.37) and 橋 (−0.89 → 0.89) are drawn clearly. **☆ Save** keeps the board shown (asked, sample or opened) in the learner's notebook: the page sends the board back, the server checks it again (`board.check` gives the same board for a checked one, tested on all twenty recorded boards; a circle's `nth` is now kept for that) and stores it in `boards` (Table 25). Notebook → Boards lists them; each opens at `#board/<id>`, completed again with readings, strokes and pitch, ready to play.

**Measured.** `python -m app.board` asks the twenty typical questions (`board.QUESTIONS`). On 15 December 2026 the website's model was overloaded on the free key, so the boards came from Gemini Flash-Lite. Before JSON mode and the cut-off rule, 2 of 20 boards failed because the reply stopped halfway through its JSON. With both, 18 of 20 came through on the first run and the other 2 (a Gemini overload, a reply cut off three times) on asking again; 3 needed the fix-up round, each for a circle on a word that wasn't in its line (あげる circled in 私は友達にあげます), and came out clean; nothing was left off. One board described 雨 as low-high and 飴 as high-low, the wrong way round: the pitch-words rule above came from it, and asked again the model said "listen to the pattern" while the engine drew 雨 high-low and 飴 low-high. The recorded replies are in `tests/boards.json`. The app doesn't check the boards' English explanations or kana-only words: one spoken line suggested a word that doesn't exist (ぎょにゅう for fish), and two から/ので examples were unnatural. Boards are meant to come from the main Flash model, and the native-speaker review and an evaluation set (Article 17.4) are to cover the rest.

## Article 5 — Complete Data Model and Database Architecture

### 5.1 Database technology and design principles

All mutable data is stored in **SQLite** through Python's standard `sqlite3` module; there is no ORM. The design follows these rules, all visible in `app/db.py`:

- **Schema in code.** `SCHEMA` is a script of `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` statements run on every first open; additive changes go in `MIGRATIONS` (Article 5.8).
- **One database per learner.** The local edition has one file (`data/tutor.db`); the website edition gives each learner `data/users/<id>.db` with the identical schema, plus one shared `data/accounts.db` for identities and sessions. No learner table has a user column.
- **Timestamps** are Unix seconds in `REAL` columns (`created_at`, `due_ts`, …); "today" boundaries are computed in local time by helper functions such as `_start_of_today()`.
- **JSON in `TEXT`** for nested, write-once documents: FSRS card state, mock tests and results, stories, quiz per-type counts.
- **Content stays in code.** Lessons, passages, listening items and grammar questions are Python data; the database stores only references to their string ids (for example `lesson_progress.lesson_id = 'n5-03'`). These references are not enforced by foreign keys.
- **Integrity settings.** Every connection enables `PRAGMA foreign_keys = ON`; website databases use WAL journal mode.

*Table 16 — Data stores.*

| Store | Engine | Contents | Access | Lifecycle |
|---|---|---|---|---|
| Learner database (`tutor.db` or `users/<id>.db`) | SQLite | 21 tables of progress (5.3–5.4) | Read/write via `db.connect()` | Created on first use; never deleted automatically |
| Accounts database (`accounts.db`) | SQLite (WAL) | `users`, `sessions` (5.5) | Read/write via `accounts.connect()` | Website edition only |
| Dictionary index (`dict/jmdict.db`) | SQLite | JMdict entries and forms (5.6) | Read-only, cached connection | Built by `python -m app.dictionary` |
| Kanji index (`dict/kanji.json`) | JSON file | 2,138 kanji records | Read-only, cached | Rebuilt automatically when inputs change |
| JLPT word list (`app/jlpt_words.tsv`) | TSV in the repository | 7,965 words | Read-only, cached | Versioned with the code |
| Speech cache (`tts_cache/*.wav`) | Files | Synthesised audio | Read/write by `tts.synthesize` | No eviction |
| Pre-rendered audio (`audio/`) | Files | Fixed content's audio and pitch analyses | Written by `python -m app.audio`; read by `tts.synthesize` and `pitch._query` | `--prune` deletes what nothing uses |

### 5.2 Entity relationship diagrams

*Figure 12 — Learner database: cards, reviews, chats and saved items (solid lines are foreign keys; dotted lines are logical references).*

```mermaid
erDiagram
  kana_cards ||--o{ kana_reviews : "card_id"
  kanji_cards ||--o{ kanji_reviews : "card_id (cascade)"
  deck_cards ||--o{ deck_reviews : "card_id (cascade)"
  chats ||--o{ chat_messages : "chat_id (cascade)"
  chats |o--o{ mistakes : "chat_id (set null)"
  vocab |o..o| deck_cards : "ref_id where kind = vocab or recall"
  mistakes |o..o| deck_cards : "ref_id where kind = mistake"
  kana_cards {
    INTEGER id PK
    TEXT script
    TEXT kana
    TEXT group_id
    REAL due_ts
    TEXT fsrs
  }
  kana_reviews {
    INTEGER id PK
    INTEGER card_id FK
    INTEGER correct
    INTEGER rating
    REAL reviewed_at
  }
  kanji_cards {
    INTEGER id PK
    TEXT kanji UK
    REAL due_ts
    TEXT fsrs
  }
  kanji_reviews {
    INTEGER id PK
    INTEGER card_id FK
    INTEGER rating
    TEXT source
  }
  deck_cards {
    INTEGER id PK
    TEXT kind
    INTEGER ref_id
    REAL due_ts
    TEXT fsrs
  }
  deck_reviews {
    INTEGER id PK
    INTEGER card_id FK
    INTEGER rating
  }
  sentences {
    INTEGER id PK
    TEXT lesson_id
    INTEGER idx
    TEXT jp
  }
  chats {
    INTEGER id PK
    TEXT title
    TEXT lesson_id
    TEXT scenario
  }
  chat_messages {
    INTEGER id PK
    INTEGER chat_id FK
    TEXT role
    TEXT content
    TEXT model
  }
  vocab {
    INTEGER id PK
    INTEGER entry_id
    TEXT word
    TEXT reading
    TEXT source
  }
  mistakes {
    INTEGER id PK
    INTEGER chat_id FK
    TEXT wrong
    TEXT correct
  }
```

*Figure 13 — Learner database: progress and results tables and their logical references to content in code (the standalone tables `mock_tests`, `stories`, `boards`, `quiz_sessions` and `settings` are described in Table 25).*

```mermaid
erDiagram
  CONTENT_IN_CODE ||..o{ lesson_progress : "lesson_id"
  CONTENT_IN_CODE ||..o{ reading_results : "passage_id"
  CONTENT_IN_CODE ||..o{ listening_results : "item_id"
  CONTENT_IN_CODE ||..o{ question_attempts : "ref"
  CONTENT_IN_CODE ||..o{ pitch_attempts : "ref"
  CONTENT_IN_CODE {
    TEXT lessons "n5-01 ... n1-30"
    TEXT passages "n5-r01 ..."
    TEXT listening "n5-l01 ..."
    TEXT pitch_units "ame-0, n5-03-1 ..."
  }
  lesson_progress {
    TEXT lesson_id PK
    TEXT status
  }
  reading_results {
    INTEGER id PK
    TEXT passage_id
    INTEGER correct
  }
  listening_results {
    INTEGER id PK
    TEXT item_id
    INTEGER plays
  }
  question_attempts {
    INTEGER id PK
    TEXT kind
    TEXT ref
    INTEGER question
    TEXT source
  }
  pitch_attempts {
    INTEGER id PK
    TEXT ref
    INTEGER score
  }
```

### 5.3 Learner database: review cards

All primary keys below are `INTEGER PRIMARY KEY AUTOINCREMENT` unless stated otherwise. "NN" means `NOT NULL`.

*Table 17 — `kana_cards`: one card per kana the learner has unlocked.*

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | INTEGER | PK | Card id |
| `script` | TEXT | NN; UNIQUE (`script`, `kana`) | `hiragana` or `katakana` |
| `kana` | TEXT | NN | The character, e.g. `か` or `きゃ` |
| `group_id` | TEXT | NN | Group in `kana.py`, e.g. `ka` |
| `state` | INTEGER | NN | `fsrs.State` (1 Learning, 2 Review, 3 Relearning) |
| `stability` | REAL | NULL until first review | FSRS stability in days |
| `due_ts` | REAL | NN; index `idx_kana_cards_due` | Next due time |
| `fsrs` | TEXT | NN | Full `fsrs.Card` as JSON |
| `created_at` | REAL | NN | Unlock time |

*Table 18 — `kana_reviews`: one row per kana answer.*

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `card_id` | INTEGER | NN; FK → `kana_cards(id)` | Reviewed card |
| `answer` | TEXT | NN | Typed romaji, trimmed and lower-cased |
| `correct` | INTEGER | NN | 0/1 |
| `rating` | INTEGER | NN | `fsrs.Rating` applied |
| `elapsed_ms` | INTEGER | NULL | Answer time reported by the browser |
| `reviewed_at` | REAL | NN; index `idx_kana_reviews_time` | |
| `before` | TEXT | NULL (added by `MIGRATIONS`, v1.47) | The card's schedule before this review (JSON: `state`, `stability`, `due_ts`, `fsrs`), to undo it |

*Table 19 — `deck_cards`: review cards for saved words, Sensei's corrections and lesson sentences.*

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `kind` | TEXT | NN; CHECK `kind IN ('vocab','mistake','recall','listen','grammar')`; UNIQUE (`kind`, `ref_id`) | What the card reviews: a word for its meaning, a correction, a word from its meaning (v1.44), a sentence heard or a sentence with a part left out (v1.49) |
| `ref_id` | INTEGER | NN | `vocab.id` (`vocab`, `recall`), `mistakes.id` or `sentences.id` (`listen`, `grammar`) (polymorphic, not a foreign key) |
| `state`, `stability`, `due_ts`, `fsrs`, `created_at` | | as in `kana_cards`; index `idx_deck_cards_due` | FSRS state |
| `suspended` | INTEGER | NN DEFAULT 0 (added by `MIGRATIONS`, v1.48) | 1: paused by the learner; never due, counted nowhere as due |

**`sentences`** (v1.49): the example sentences of finished lessons in the reviews, copied when they start: `id` (PK), `lesson_id` and `idx` (the lesson and the example's place in it; UNIQUE together), `jp`, `kana`, `romaji`, `en` (all TEXT NN) and `created_at` (REAL NN; counts the day's new sentences). The part a grammar card leaves out isn't stored: it is worked out from `jp` and the lesson each time.

*Table 20 — `deck_reviews` and `kanji_reviews`: one row per self-rated review.*

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `card_id` | INTEGER | NN; FK → `deck_cards(id)` / `kanji_cards(id)` ON DELETE CASCADE | |
| `rating` | INTEGER | NN | `fsrs.Rating` |
| `elapsed_ms` | INTEGER | NULL | |
| `reviewed_at` | REAL | NN | |
| `source` (`kanji_reviews` only) | TEXT | NN DEFAULT `'recall'` | `recall` (self-graded) or `writing` (handwriting) |
| `before` | TEXT | NULL (added by `MIGRATIONS`, v1.47) | As in `kana_reviews`: the card's schedule before this review, to undo it (not written for a drawing) |

*Table 21 — `kanji_cards`.*

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `kanji` | TEXT | NN UNIQUE | The character |
| `state`, `stability`, `due_ts`, `fsrs`, `created_at` | | as in `kana_cards`; index `idx_kanji_cards_due` | FSRS state |

### 5.4 Learner database: content, conversations and results

*Table 22 — `vocab`: words the learner saved.*

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `entry_id` | INTEGER | NULL | JMdict entry id when known |
| `word` | TEXT | NN; UNIQUE (`word`, `reading`) | Spelling |
| `reading` | TEXT | NN | Kana reading |
| `meaning` | TEXT | NN | Short English meaning |
| `source` | TEXT | NN | `chat`, `lesson`, `reading`, `listening`, `jlpt` (word lists); stories and quizzes reuse these paths |
| `created_at` | REAL | NN | |

*Table 23 — `mistakes`: corrections Sensei made to the learner's Japanese.*

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `chat_id` | INTEGER | NULL; FK → `chats(id)` ON DELETE SET NULL | Conversation of origin |
| `message_id` | INTEGER | NULL (added by `MIGRATIONS`, v1.37) | Sensei's reply that made the correction, to show it under that reply again |
| `wrong` | TEXT | NN (≤ 300 chars enforced in code) | Learner's phrase |
| `correct` | TEXT | NN (≤ 300) | Corrected phrase |
| `note` | TEXT | NN DEFAULT `''` (≤ 300) | Short reason |
| `created_at` | REAL | NN | |

*Table 24 — `chats` and `chat_messages`.*

| Table.Field | Type | Constraints | Description |
|---|---|---|---|
| `chats.id` | INTEGER | PK | |
| `chats.title` | TEXT | NN | `New chat`, first message, lesson label or scenario title |
| `chats.created_at`, `updated_at` | REAL | NN | List is ordered by `updated_at` |
| `chats.lesson_id` | TEXT | NULL (migration) | Lesson practice chat |
| `chats.scenario` | TEXT | NULL (migration) | Talk chat scenario key |
| `chat_messages.id` | INTEGER | PK; index (`chat_id`, `id`) | |
| `chat_messages.chat_id` | INTEGER | NN; FK → `chats(id)` ON DELETE CASCADE | |
| `chat_messages.role` | TEXT | NN; CHECK `role IN ('user','assistant')` | |
| `chat_messages.content` | TEXT | NN | Visible text (mistake log removed) |
| `chat_messages.provider`, `model` | TEXT | NULL | Which model wrote an assistant reply |
| `chat_messages.created_at` | REAL | NN | |

*Table 25 — Progress and result tables.*

| Table | Fields (type) | Constraints and notes |
|---|---|---|
| `settings` | `key` TEXT PK, `value` TEXT NN | Per-learner key/value store: `llm.provider`, `llm.model`, `tts.speaker`, `tts.speed`, `story.writer`, `plan_days` (JSON list of dates) |
| `lesson_progress` | `lesson_id` TEXT PK, `status` TEXT NN, `updated_at` REAL NN | CHECK `status IN ('started','done')` |
| `quiz_sessions` | `id` PK, `created_at` REAL, `total` INTEGER, `correct` INTEGER, `by_type` TEXT, `about` TEXT | All NN except `about`; `by_type` JSON `{"reading": [correct, total], …}`; `about` what the quiz was on, in words ("N5 lessons 4 to 6", v1.56) |
| `reading_results` | `id` PK, `passage_id` TEXT, `correct` INTEGER, `total` INTEGER, `elapsed_ms` INTEGER NULL, `created_at` REAL | One row per attempt |
| `listening_results` | `id` PK, `item_id` TEXT, `correct` INTEGER, `plays` INTEGER NN DEFAULT 1, `created_at` REAL | One row per attempt |
| `question_attempts` | `id` PK, `kind` TEXT, `ref` TEXT, `question` INTEGER, `correct` INTEGER, `source` TEXT, `created_at` REAL | CHECK `kind IN ('reading','listening')`, `source IN ('practice','mock','retry')`; index (`kind`, `ref`, `question`) |
| `mock_tests` | `id` PK, `level` TEXT NN, `data` TEXT NN, `created_at` REAL NN, `finished_at` REAL, `correct`, `total`, `score`, `passed` INTEGER, `result` TEXT | `data` = test with answer key (JSON); `result` = answers, per-question results, section scores, time used (JSON); NULL until submitted |
| `stories` | `id` PK, `level` TEXT NN, `data` TEXT NN, `coverage` REAL NN, `created_at` REAL NN, `read_at` REAL, `correct` INTEGER, `total` INTEGER | `data` = story JSON; `coverage` = share of known words |
| `pitch_attempts` | `id` PK, `ref` TEXT NN, `score` INTEGER NN, `created_at` REAL NN | `ref` = unit key; score 0–100 |
| `boards` (v1.25) | `id` PK, `question` TEXT NN, `title` TEXT NN, `board` TEXT NN, `created_at` REAL NN | Whiteboards saved to the notebook; `board` = the checked board (JSON), completed again with readings, strokes and pitch when opened; at most 200 |

### 5.5 Accounts database (website edition)

*Figure 14 — Accounts database and its link to learner databases.*

```mermaid
erDiagram
  users ||--o{ sessions : "user_id (cascade)"
  users ||..|| LEARNER_DB_FILE : "data/users/{id}.db"
  users {
    INTEGER id PK
    TEXT email UK "COLLATE NOCASE"
    REAL created_at
  }
  sessions {
    TEXT token_hash PK "sha256 of the cookie token"
    INTEGER user_id FK
    REAL created_at
    REAL expires_at
  }
  LEARNER_DB_FILE {
    file schema "same 21 tables as tutor.db"
  }
```

*Table 26 — `users`, `sessions`, `sign_in_links` and `ai_usage` (`app/accounts.py::SCHEMA`).*

| Table.Field | Type | Constraints | Description |
|---|---|---|---|
| `users.id` | INTEGER | PK AUTOINCREMENT | Also names the learner's database file |
| `users.email` | TEXT | NN UNIQUE COLLATE NOCASE | Identity; case-insensitive |
| `users.created_at` | REAL | NN | |
| `users.plan` | TEXT | NN DEFAULT `'free'` | The plan given by the operator, `free` or `plus` (`app/membership.py`); added to older files by `accounts._upgrade`. The plan in force is also Plus while a subscription gives access |
| `sessions.token_hash` | TEXT | PK | SHA-256 hex of the session token; the token itself is never stored |
| `sessions.user_id` | INTEGER | NN; FK → `users(id)` ON DELETE CASCADE; index `idx_sessions_user` | |
| `sessions.created_at` | REAL | NN | |
| `sessions.expires_at` | REAL | NN | `created_at` + 30 days (`SESSION_DAYS`) |
| `ai_usage.id` | INTEGER | PK AUTOINCREMENT | One row per AI call (`app/usage.py`) |
| `ai_usage.at`, `day` | REAL, TEXT | NN; index `idx_ai_usage_at` | Time and UTC date (`YYYY-MM-DD`) |
| `ai_usage.who` | TEXT | NULL; index (`who`, `day`) | `usage_key(email)`: HMAC-SHA-256 of the normalised address with the key in `data/secret.key`; set to NULL after 7 days; not a foreign key, so it outlives a deleted account |
| `ai_usage.feature`, `provider`, `model` | TEXT | NN | `chat`, `talk`, `lesson`, `story` or `hear` (a Talk turn written down); provider and model used |
| `ai_usage.prompt_tokens`, `completion_tokens` | INTEGER | NN | From the provider's usage figures, or estimated (`estimated` = 1) |
| `ai_usage.ms`, `ok` | INTEGER | NN | Duration; 1 if a reply came back |
| `subscriptions.id` | TEXT | PK | Polar's subscription id (v1.18, `app/billing.py`) |
| `subscriptions.user_id` | INTEGER | NN; FK → `users(id)` ON DELETE CASCADE; index `idx_subscriptions_user` | From the event's `customer.external_id` |
| `subscriptions.status` | TEXT | NN | Polar's status; `active`, `trialing` and `past_due` give Plus |
| `subscriptions.period`, `current_period_end`, `cancel_at_period_end`, `ends_at` | TEXT, REAL, INTEGER, REAL | | `month` or `year`; when it renews; 1 once cancelled; when it ends |
| `subscriptions.updated_at` | REAL | NN | The event's time: an older event never overwrites a newer one |
| `billing_events.id`, `received_at` | TEXT PK, REAL | | `webhook-id` of each event handled, so Polar's retries count once; kept 30 days |
| `sign_in_links.token_hash` | TEXT | PK | SHA-256 hex of the emailed link's token |
| `sign_in_links.email` | TEXT | NN COLLATE NOCASE; index (`email`, `created_at`) | Address the link was sent to (lower case) |
| `sign_in_links.created_at`, `expires_at` | REAL | NN | Valid for 15 minutes (`LINK_MINUTES`); rows deleted a day after expiry |
| `sign_in_links.used_at` | REAL | NULL until used | Single use: redeemed by one `UPDATE … WHERE used_at IS NULL` |
| `sign_in_links.code_hash`, `attempts` | TEXT, INTEGER | `attempts` NN DEFAULT 0 | SHA-256 hex of the email's 6-digit code and the wrong codes typed for it (v1.21; added to older files by `_upgrade`) |

### 5.6 Reference data stores

- **`data/dict/jmdict.db`** (`app/dictionary.py::build`): `entries(id INTEGER PRIMARY KEY, priority INTEGER NOT NULL, data TEXT NOT NULL)` holds each JMdict entry as JSON with a priority derived from JMdict's frequency markers; `forms(form TEXT NOT NULL, entry_id INTEGER NOT NULL, kind TEXT NOT NULL)` maps every spelling and reading to entries, indexed by `idx_forms_form`.
- **`data/dict/kanji.json`** (`app/kanji.py::build`): a JSON object keyed by kanji with readings, meanings, stroke counts, frequency, JLPT group, lesson of first use and example words.
- **`app/jlpt_words.tsv`**: columns `level`, `word`, `reading`, `meaning`, `note`, JMdict entry id, JMdict priority; header comments state the sources and licences.

### 5.7 Relationships and referential integrity

Enforced foreign keys: `kana_reviews → kana_cards`, `deck_reviews → deck_cards` (cascade), `kanji_reviews → kanji_cards` (cascade), `chat_messages → chats` (cascade), `mistakes → chats` (set null), `sessions → users` (cascade). Not enforced, and maintained by code:

- `deck_cards.ref_id` points to `vocab` or `mistakes` depending on `kind`. `DELETE /api/mistakes/{id}` deletes the card explicitly; `DELETE /api/vocab/{id}` does the same for words (both their cards).
- Content ids (`lesson_id`, `passage_id`, `item_id`, `ref`) point to Python data. Renaming a content id orphans progress rows; the convention is never to rename published ids.
- Website learner files are linked to `users.id` only by name.

### 5.8 Migrations

There is no migration framework. `db.init_db(path)` runs, under a process-wide lock:

1. `PRAGMA journal_mode = WAL` (website edition only);
2. the full `SCHEMA` script (idempotent);
3. a one-time backfill of `question_attempts` from older result tables when that table did not exist before (`_backfill_attempts`);
4. each `MIGRATIONS` entry `(table, column, definition)` as `ALTER TABLE … ADD COLUMN` if `PRAGMA table_info` shows the column missing. Current entries: `chats.lesson_id`, `chats.scenario`, `kanji_reviews.source`, `mistakes.message_id`, `kana_reviews.before`, `deck_reviews.before`, `kanji_reviews.before`, `deck_cards.suspended` (when it is added, `_link_mistakes` links corrections saved before to the last reply in their chat written at or before them);
5. `_allow_new_card_kinds` (v1.44 for `'recall'`, v1.49 for `'listen'` and `'grammar'`): a `deck_cards` table whose `CHECK` allows other kinds than `SCHEMA`'s is made again, with every column it has (so `suspended` is kept), since SQLite can't change a `CHECK`: following SQLite's documented procedure, with foreign keys off, a new table is created from the `SCHEMA` definition, the rows are copied with their ids (so `deck_reviews` still points at them), the old table dropped, the new one renamed and its index made again, in one transaction (rolled back on error).

It runs at start-up for the local database, lazily on each website learner's first request (`ready_database`), and after a restore. Migrations are additive only; renames, type changes or drops are not supported by this mechanism, apart from the one table rebuild above.

### 5.9 Data validation, lifecycle and retention

Validation happens in Pydantic request models and in code (lengths of corrections, checks on content ids) rather than in database constraints, except for the `CHECK`, `UNIQUE` and `NOT NULL` constraints listed above.

*Table 27 — Data lifecycle.*

| Data | Created | Deleted / retained |
|---|---|---|
| Progress, reviews, results | On activity | Kept indefinitely |
| Chats and messages | On chat creation / message | Until the learner deletes the chat (messages cascade; mistakes keep `chat_id = NULL`) |
| Saved words, mistakes | On save / correction | Until deleted by the learner (card deleted with them) |
| Mock tests | On start (abandoned tests remain) | Kept; used for rotation |
| Stories | On writing | Until deleted by the learner |
| Daily backups | Once per day while the app runs | Last 14 kept; 5 pre-restore copies kept |
| Sessions | On sign-in by link | 30 days; expired rows are deleted whenever a new session starts; all deleted with the account |
| AI usage records (website) | On every AI call | Kept for the cost report; `who` cleared after 7 days; not deleted with the account (they hold no address or content) |
| Speech cache | On first synthesis | Never purged |
| Recordings | Never stored | Processed in memory and discarded |

## Article 6 — API Architecture and Endpoint Specifications

### 6.1 Conventions

- **Style.** JSON over HTTP, resource-oriented paths under `/api`, no version prefix. The API is internal to the single-page app; it is not a public, stable contract.
- **Bodies.** Requests are JSON except recordings (`multipart/form-data`, field `audio`) and backup restores (raw `application/octet-stream`). Responses are JSON objects, except `GET /api/tts` (`audio/mpeg` when pre-rendered, otherwise `audio/wav`), `GET /api/backup/download` (`application/vnd.sqlite3`) and `POST /api/chats/{id}/messages` (`text/event-stream`).
- **Errors.** Application errors raise `HTTPException` and return `{"detail": "<message for the learner>"}`. Validation errors return FastAPI's `422` body listing each failing field.
- **Japanese text** is returned pre-segmented as `segments` (format in Article 3.5) next to the plain string.
- **Identifiers.** Database rows use integer ids; content uses stable string ids (`n5-03`, `n5-r01`, `n3-l12`, `ame-0`).
- **Time.** Unix seconds (floating point), e.g. `next_due`.
- **No pagination.** Lists are bounded by content size or explicit limits (chats: 50 most recent; review queues: `limit`, default 50).
- **Handlers.** 14 endpoints are `async` (those that await HTTP calls to VOICEVOX or an LLM); the rest are synchronous and run in the thread pool.

### 6.2 Authentication and permissions

| Edition | Rule | Implementation |
|---|---|---|
| Local | No authentication; the server listens on `127.0.0.1` only | `run.bat` |
| Website | Every `/api/*` route needs a valid `kotozuki_session` cookie except `GET /api/app`, `GET /api/health`, `GET /api/credits`, `GET /api/welcome`, `GET /api/board/samples`, the four sign-in routes under `/api/auth` and Polar's signed `POST /api/billing/webhook` | `edition.LearnerDatabase`, `PUBLIC_API` |
| Website | Routes marked **local-only** return `403 {"detail": "This isn't available on the website."}` | `Depends(edition.local_only)` |

There are no roles: every signed-in learner can call every non-local-only route, and isolation comes from each learner having their own database (Article 7.4).

*Figure 15 — API communication flow for a website request (local requests skip the session lookup).*

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant M as LearnerDatabase (ASGI)
  participant A as accounts.db
  participant R as Router + Pydantic
  participant D as users/{id}.db
  B->>M: GET /api/vocab (Cookie: kotozuki_session)
  M->>A: SELECT user_id, expires_at WHERE token_hash = sha256(token)
  alt no cookie, unknown or expired
    M-->>B: 401 {"detail": "Sign in to continue."}
  else valid session
    M->>M: contextvar ← data/users/{id}.db
    M->>R: forward request
    R->>R: validate path, query and body (422 on failure)
    R->>D: connect() → SQL
    D-->>R: rows
    R-->>B: 200 JSON
  end
```

### 6.3 Endpoint summary

The following tables list all 127 API routes, grouped by domain. "Website" gives the access rule in the website edition; in the local edition every route is open.

*Table 28 — Platform, credits and Sensei (`app/edition.py`, `app/credits_api.py`, `app/chat_api.py`, `app/board_api.py`).*

| Method | Path | Handler | Purpose | Website |
|---|---|---|---|---|
| GET | `/api/app` | `edition.app_info` | `{"edition": "local"\|"website", "signed_in": bool, "email": str\|null}` | Public |
| GET | `/api/health` | `health_api.health` | Essential checks (databases, data folder writable, free space) and reports that never fail it (VOICEVOX, Gemini key, recordings, dictionaries, Whisper, last backup, errors in 24 h, image version); `200` `ok` or `degraded`, `503` `failing`; `no-store` (Article 14) | Public |
| POST | `/api/auth/request` | `auth_api.request_link` | Email a sign-in link `{email}`; same answer whether or not the address has an account; 404 locally | Public |
| GET | `/api/auth/verify?token=` | `auth_api.verify` | The emailed link: start a session, set the cookie, `303` to `/?signin=done` (or `/?signin=expired`); 404 locally | Public |
| POST | `/api/auth/code` | `auth_api.sign_in_with_code` | `{email, code}`: the 6-digit code of the newest email instead of the link (v1.21); `200` with the session cookie, `400` when wrong, used, expired or after 5 wrong tries; 404 locally | Public |
| POST | `/api/auth/logout` | `auth_api.logout` | End the session and clear the cookie; 404 locally | Public |
| GET | `/api/account` | `account_api.account` | `{email, created_at, plan, given_plan, subscription, other_sessions, data_size}`; `subscription` is `{status, period, access, renews, period_end, ends_at}` or null; 404 locally | Session |
| POST | `/api/billing/checkout` | `billing.checkout` | `{period: month|year}` → `{url}` of a Polar checkout for this learner; `409` if Plus is already paid for, `503` until Polar is set up or when it can't be reached | Session |
| POST | `/api/billing/portal` | `billing.portal` | `{url}` of Polar's customer portal; `404` without a subscription | Session |
| POST | `/api/billing/webhook` | `billing.webhook` | Polar's events: `403` bad signature or timestamp over 5 min off, `400` not an event, `202` not a subscription event, `200` stored (or a duplicate `webhook-id`) | Public (signed) |
| GET | `/api/account/allowance` | `account_api.allowance` | `{plan, sensei: {used, limit}, story: {used, limit}, board: {used, limit}, tokens: {used, limit}, resets_in, plans}` for the current UTC day; 404 locally | Session |
| POST | `/api/account/sign-out-others` | `account_api.sign_out_others` | End every session of the learner except this one → `{ended}`; 404 locally | Session |
| POST | `/api/account/delete` | `account_api.delete_account` | `{email}` must be the learner's own address (case-insensitive) or `400`; revokes live Polar subscriptions first (`503` and nothing deleted if Polar can't), then deletes the account and its database, clears the cookie; 404 locally | Session |
| GET | `/api/profile` | `profile_api.get_profile` | `{profile: answers\|{}\|null, ask: bool}`: `{}` = skipped, `null` = never asked; `ask` is true on the website until answered or skipped | Session |
| PUT | `/api/profile` | `profile_api.put_profile` | Save `{name ≤40, level, reasons[], jlpt_goal, interests ≤200}` (all optional; `{}` skips); unknown choices → `422` | Session |
| GET | `/api/credits` | `credits_api.get_credits` | Credits page data and the VOICEVOX voices in use | Public |
| GET | `/api/legal/{name}` | `legal_api.legal` | `privacy` or `terms`: `{name, markdown, draft}`; other names `404` (`401` on the website, being outside `PUBLIC_API`) | Public |
| GET | `/api/welcome` | `welcome_api.welcome` | Landing page data: `{counts: {lessons, words, kanji, reading, listening, scenes}, plans, prices, source}` | Public |
| GET | `/api/llm/status` | `llm_status` | Providers, configured flags, current model, `locked` | Session |
| GET | `/api/llm/models?provider=` | `llm_models` | Models offered by a provider | Local-only |
| PUT | `/api/llm/settings` | `llm_settings` | Save provider and model `{provider, model}` | Local-only |
| GET | `/api/chats` | `list_chats` | 50 most recent chats (id, title, scenario, updated_at) | Session |
| POST | `/api/chats` | `create_chat` | New empty chat | Session |
| GET | `/api/talk/scenarios` | `talk_scenarios` | The 8 Talk scenarios, with who Sensei plays, the goal as steps and phrases for it (v1.58) | Session |
| POST | `/api/talk` | `create_talk` | New Talk chat `{scenario}` (404 if unknown) | Session |
| GET | `/api/chats/{chat_id}` | `get_chat` | Chat with messages (Talk parts when spoken; each reply's saved corrections as `mistakes`) | Session |
| DELETE | `/api/chats/{chat_id}` | `delete_chat` | Delete chat and messages | Session |
| POST | `/api/chats/{chat_id}/messages` | `post_message` | Send a message and stream Sensei's reply (SSE) | Session |
| POST | `/api/furigana` | `post_furigana` | Segment any text (≤ 5,000 chars) | Session |
| POST | `/api/board` | `board_api.ask` | `{question}` (1–500 characters) → `{board, model, fixes, left_off}`: a checked whiteboard with readings, kanji strokes and pitch patterns (Article 4.14); on the website part of Plus (`403` with the upgrade header on the free plan) and a Sensei reply in the day's allowance; `502` when the model fails or nothing can be drawn | Session |
| GET | `/api/board/samples` | `board_api.samples` | `{samples: [{id, question, board}]}`: the sample boards, ready to play (pitch in the default voice) | Public |
| GET | `/api/boards` | `board_api.saved_boards` | Boards saved to the notebook, newest first (id, question, title, created_at) | Session |
| POST | `/api/boards` | `board_api.save_board` | `{question, board}` → `{id}`: the board is checked again and kept only without problems (`400` otherwise, or at 200 saved) | Session |
| GET | `/api/boards/{board_id}` | `board_api.saved_board` | A saved board, completed again with readings, strokes and pitch (`404` if not the learner's) | Session |
| DELETE | `/api/boards/{board_id}` | `board_api.delete_board` | Remove a saved board | Session |

*Table 29 — Dictionary, saved words, mistakes and word lists (`deck_api`, `words_api`).*

| Method | Path | Handler | Purpose | Website |
|---|---|---|---|---|
| GET | `/api/dict/lookup?q=&k=&next=&p=` | `dict_lookup` | Look up a clicked word; `next` lets 図書 + 館 match 図書館 (longest match) | Session |
| POST | `/api/vocab` | `save_word` | Save a JMdict entry `{entry_id, word, source}` and add a card | Session |
| GET | `/api/vocab` | `list_vocab` | Saved words with review status, card id and whether paused | Session |
| GET | `/api/vocab/{vocab_id}` | `vocab_detail` | One saved word for the Notebook: level, an example, its kanji, reviews and how many were right (v1.57); `404` if unknown | Session |
| DELETE | `/api/vocab/{vocab_id}` | `delete_vocab` | Delete word and its card | Session |
| PATCH | `/api/vocab/{vocab_id}` | `edit_word` | Change a saved word's meaning `{meaning}`; the schedule stays | Session |
| GET | `/api/mistakes` | `list_mistakes` | Sensei's corrections with status, card id and whether paused | Session |
| DELETE | `/api/mistakes/{mistake_id}` | `delete_mistake` | Delete correction and its card | Session |
| PATCH | `/api/mistakes/{mistake_id}` | `edit_mistake` | Change Sensei's version and note `{correct, note}`; `422` if it is what was written | Session |
| GET | `/api/deck/review?limit=50&only=&level=` | `deck_review` | Due word (both ways) and correction cards, not paused, the likeliest to be remembered first; `only=words\|mistakes\|sentences`, `level=N5`…`N1` (words of that level); starts today's recall cards (none during a backlog); each card's `after` gives the seconds until it would be due after each grade (v1.56) | Session |
| POST | `/api/deck/check-reading` | `check_reading` | Compare a typed answer `{reading, answer, word?}` with a word: by sound in romaji or kana, or as written | Session |
| POST | `/api/deck/check-correction` | `check_correction` | Compare the learner's fix `{card_id, answer}` with Sensei's, or what they heard on a listening card with the sentence: `verdict` and `diff` | Session |
| POST | `/api/deck/check-blank` | `check_blank` | A grammar card's typed part `{card_id, answer}`: `{correct, fits, answer}` | Session |
| GET | `/api/sentences` | `list_sentences` | The lesson sentences in the reviews, with status and whether paused (the Notebook) | Session |
| POST | `/api/deck/review` | `deck_answer` | Rate a card `{card_id, rating, elapsed_ms}`; returns `next_due` and `review_id` | Session |
| POST | `/api/deck/suspend` | `suspend_card` | Pause or resume a word (both its cards) or a correction `{card_id, suspended}`; its schedule is kept | Session |
| POST | `/api/deck/reset` | `reset_card` | Start a word or a correction again `{card_id}`: a new card due now, not paused; a word's recall card goes | Session |
| POST | `/api/review/undo` | `undo_review` | Take back a card's last answer `{kind: kana\|deck\|kanji, review_id}`: its schedule from before, the review deleted; `409` when it can't be | Session |
| GET | `/api/words?level=N5` | `list_words` | A level's JLPT words with study status and, for studied ones, when they are next due (`due`, v1.58) | Session |
| POST | `/api/words/learn-next` | `learn_next` | Add the next `count` (1–30) words of a level | Session |
| GET | `/api/words/{word_id}` | `word_detail` | Word with examples, when it is next due and its kanji (v1.60) | Session |
| GET | `/api/words/{word_id}/pitch` | `word_pitch` | The word's pitch accent from the voice engine, or none when it isn't running (v1.60) | Session |
| POST | `/api/words/{word_id}/learn` | `learn` | Add one word to the reviews | Session |

*Table 30 — Kana and kanji (`kana_api`, `kanji_api`).*

| Method | Path | Handler | Purpose | Website |
|---|---|---|---|---|
| GET | `/api/kana/groups?script=hiragana` | `get_groups` | Groups with per-kana status (and for kana in the reviews: `reviews`, `right`, `missed_week` (v1.58), `due`) and the suggested next group | Session |
| POST | `/api/kana/unlock` | `unlock` | Add a group to the reviews, any group in any order `{script, group}` | Session |
| GET | `/api/kana/examples?script=&kana=[&limit=3]` | `get_examples` | JLPT words with this kana, lowest level first (start of the word first; a lone き skips きょ); hiragana matched in readings, katakana in written loanwords | Session |
| GET | `/api/kana/review?limit=50&soon=0` | `get_review` | Due kana, the likeliest to be remembered first; `soon=1`: those one right answer from known | Session |
| POST | `/api/kana/review` | `post_review` | Answer a kana card `{card_id, answer, elapsed_ms}` | Session |
| GET | `/api/kana/stats` | `get_stats` | Per-script counts, due counts (now and in the next 24 hours), streak and the longest one (`streak_best`), today's accuracy | Session |
| GET | `/api/kana/strokes?text=[&kanji=1]` | `get_strokes` | Stroke paths (KanjiVG, 109×109) for each kana in `text`, and each kanji with `kanji=1` (the whiteboard writes its lines stroke by stroke) (at most 300 characters; other characters ignored); empty without KanjiVG | Session |
| GET | `/api/kanji` | `list_kanji` | Kanji by group with status | Session |
| GET | `/api/kanji/review?limit=50` | `kanji_review` | Due kanji with readings, examples, stroke paths, the likeliest to be remembered first | Session |
| POST | `/api/kanji/review` | `kanji_answer` | Rate a kanji card | Session |
| POST | `/api/kanji/{ch}/written` | `written` | Grade a from-memory drawing `{mistakes, hinted, elapsed_ms}` | Session |
| POST | `/api/kanji/learn` | `learn_set` | Add the kanji of a lesson, `{kanji: [...]}` (1–20), to the reviews (v1.70) | Session |
| GET | `/api/kanji/writing-set?source=&limit=` | `writing_set` | Kanji to practise writing | Session |
| GET | `/api/kanji/{ch}` | `kanji_detail` | One kanji with strokes and examples, and its record when it is in the reviews (v1.69) | Session |
| POST | `/api/kanji/{ch}/learn` | `learn` | Add one kanji to the reviews | Session |

*Table 31 — Lessons, reading, listening and mistakes (`lessons_api`, `reading_api`, `listening_api`, `missed_api`).*

| Method | Path | Handler | Purpose | Website |
|---|---|---|---|---|
| GET | `/api/lessons` | `list_lessons` | 150 lessons with status | Session |
| GET | `/api/lessons/{lesson_id}` | `get_lesson` | Points, examples, vocabulary (segmented), the lessons either side and the level's size (v1.59) | Session |
| POST | `/api/lessons/{lesson_id}/practice` | `start_practice` | Create a lesson practice chat; mark started | Session |
| POST | `/api/lessons/{lesson_id}/words` | `lesson_words` | Add the vocabulary without marking the lesson done (v1.59) | Session |
| POST | `/api/lessons/{lesson_id}/complete` | `complete_lesson` | Mark done; add vocabulary | Session |
| GET | `/api/reading` | `list_passages` | Passages with results | Session |
| GET | `/api/reading/{passage_id}` | `get_passage` | Passage and questions without answers | Session |
| POST | `/api/reading/{passage_id}/answers` | `check_answers` | Check answers `{answers[], elapsed_ms}` | Session |
| POST | `/api/reading/{passage_id}/words` | `add_passage_words` | Key words to the reviews | Session |
| GET | `/api/listening` | `list_items` | Listening items with results | Session |
| GET | `/api/listening/{item_id}` | `get_item` | Script and voices to play; question without answer | Session |
| POST | `/api/listening/{item_id}/answer` | `check_answer` | Check `{answer, plays, retry}`; reveal transcript | Session |
| POST | `/api/listening/{item_id}/words` | `add_item_words` | Key words to the reviews | Session |
| GET | `/api/missed` | `list_missed` | Questions whose latest answer was wrong, and the last five cleared (v1.60) | Session |
| POST | `/api/missed/reading/{passage_id}/{index}` | `answer_reading` | Retry one reading question | Session |

*Table 32 — Quizzes, mock tests, plan, practice and progress (`quiz_api`, `mock_api`, `plan_api`, `practice_api`, `progress_api`).*

| Method | Path | Handler | Purpose | Website |
|---|---|---|---|---|
| GET | `/api/quiz/options` | `options` | Lessons, types and kanji sources available | Session |
| POST | `/api/quiz/new` | `new_quiz` | Generate a quiz `{lessons, include_saved, count, types, kanji_source}` | Session |
| POST | `/api/quiz/results` | `save_results` | Store a finished quiz | Session |
| POST | `/api/quiz/add-missed` | `add_missed` | Missed words and kanji to the reviews | Session |
| GET | `/api/mock` | `overview` | Levels, past tests, fresh-test counts, and the last finished test's sections and question groups (`latest`, v1.59) | Session |
| POST | `/api/mock/{level}/start` | `start` | Build and store a test; return it without answers | Session |
| POST | `/api/mock/{test_id}/submit` | `submit` | Score once `{answers, elapsed_ms}` | Session |
| GET | `/api/mock/{test_id}` | `review` | A finished test with its report | Session |
| GET | `/api/plan` | `get_plan` | Today's plan (also records completed days) | Session |
| GET | `/api/practice` | `overview` | The Practice page `?tz=` (minutes): due per part, seven days ahead, misses of the last seven days | Session |
| GET | `/api/progress` | `progress` | Dashboard data, with the pace of the last 28 days (`pace`) and the finished mock tests (v1.58) | Session |

*Table 33 — Stories, pitch, speech, voices and backups (`story_api`, `pitch_api`, `speech_api`, `tts_api`, `backup_api`).*

| Method | Path | Handler | Purpose | Website |
|---|---|---|---|---|
| GET | `/api/story` | `overview` | Status, today's story, history, topics | Session |
| POST | `/api/story` | `new_story` | Write a checked story `{topic}` | Session |
| POST | `/api/story/writer` | `set_writer` | Choose `gemini` or `chat` writer | Local-only |
| GET | `/api/story/{story_id}` | `get_story` | Story with segments, romaji, voices | Session |
| POST | `/api/story/{story_id}/answers` | `check_answers` | Answer questions (empty list marks read) | Session |
| POST | `/api/story/{story_id}/words` | `add_new_words` | New words to the reviews | Session |
| DELETE | `/api/story/{story_id}` | `delete_story` | Delete a story | Session |
| GET | `/api/pitch` | `overview` | Word pairs and lessons with best scores | Session |
| GET | `/api/pitch/set/{set_id}` | `get_set` | Units with accent phrases to draw (503 without VOICEVOX) | Session |
| POST | `/api/pitch/{key}/check` | `check` | Analyse a recording (multipart `audio`) | Session |
| GET | `/api/speech/status` | `status` | Whisper availability and model state; `mic` (`browser` on the website, `server` locally) and `talk` (`gemini` or `whisper`) | Session |
| POST | `/api/speech/prepare` | `prepare` | Download/load the model in the background | Session |
| POST | `/api/speech/transcribe` | `transcribe` | Recording → text and segments (Whisper) | Session |
| POST | `/api/speech/hear` | `hear` | Talk recording → text and segments, written down by Gemini (website only; `404` locally; needs Sensei replies left) | Session |
| POST | `/api/speech/compare` | `compare` | Target vs heard text by reading, score 0–100 | Session |
| GET | `/api/speech/sentences` | `sentences` | All lesson examples for shadowing | Session |
| GET | `/api/tts/status` | `status` | Engine installed/running, `prerendered` (fixed content recorded), voice and speed; `english` `{available, voice, voices}` for the English voice | Session |
| GET | `/api/tts/speakers` | `speakers` | VOICEVOX speaking styles | Session |
| PUT | `/api/tts/settings` | `save_settings` | `{speaker, speed 0.5–1.5}` | Session |
| PUT | `/api/tts/english` | `save_english_voice` | `{voice}`, one of the English voices (`400` otherwise) | Session |
| GET | `/api/tts/en?text=&voice=&speed=` | `speak_english` | WAV of 1–300 characters of English said by Kokoro (speed 0.5–1.5); Japanese words in it are said in romaji from the app's readings (`english_voice.speakable`: 私は → watashi wa, 食べます → tabemasu), cached on disk and 1 day by the browser; new audio counts toward the voice limit; `503` without the voice files (the page uses the browser's English voice) | Session |
| GET | `/api/tts/reply/{message_id}` | `reply_plan` | How the page reads a Sensei reply: `{voice: "bilingual"\|"app", parts: [text]}` (Article 4.8) | Session |
| GET | `/api/tts/reply/{message_id}/{part}` | `reply_part` | One part of the reply said by Sensei's bilingual voice (WAV, kept); a new recording counts toward the `listen` allowance (website: Plus) and the voice limit; `503` when it can't be made (the page uses its own voices) | Session |
| GET | `/api/tts?text=&speaker=&speed=` | `speak` | MP3 (pre-rendered) or WAV for 1–300 characters (cached 1 day by the browser) | Session |
| GET | `/api/backup` | `list_backups` | Local: copies and folder; website: `{website: true, size}` | Session |
| GET | `/api/backup/download` | `download` | Consistent copy of the learner's database | Session |
| POST | `/api/backup/restore` | `restore_upload` | Restore from an uploaded file (≤ 500 MB) | Local-only |
| POST | `/api/backup/restore/{name}` | `restore_daily` | Restore a daily copy | Local-only |

### 6.4 Detailed specifications of key endpoints

#### 6.4.1 `POST /api/chats/{chat_id}/messages`: send a message, stream the reply

| Item | Specification |
|---|---|
| Purpose | Store the learner's message and stream Sensei's reply; also opens Talk chats and retries failed replies |
| Request | `{"content": string ≤ 2000 \| null, "start": bool = false}`; `null` content = retry; `start` = Sensei opens an empty Talk chat |
| Response | `200 text/event-stream`, one JSON object per `data:` line (Table 34) |
| Errors before streaming | `404 chat not found`; `400 nothing to answer`; `422` validation |
| Errors during streaming | SSE `{"type": "error", "message": …}`; the HTTP status stays 200 |

*Table 34 — Server-Sent Event types.*

| `type` | Fields | When |
|---|---|---|
| `user` | `message` (id, role, content, segments, model, warnings) | First, when a new learner message was stored |
| `delta` | `text` | Each visible piece of the reply; the hidden mistake log is never sent |
| `notice` | `message` | The main model was busy and the fallback model answers |
| `done` | `message` (with `talk` parts in Talk chats), `mistakes_saved`, `mistakes` (the corrections saved: `wrong`, `correct`, `note`, shown under the reply) | Reply saved |
| `error` | `message` | Model error, empty reply or configuration problem |

Representative stream (captured with a stub model):

```
data: {"type": "user", "message": {"id": 1, "role": "user", "content": "明日、学校に行きますです。", "segments": [...], "model": null, "warnings": []}}

data: {"type": "delta", "text": "いいですね！"}

data: {"type": "delta", "text": "**行きます** is correct."}

data: {"type": "done", "message": {"id": 2, "role": "assistant", "content": "いいですね！**行きます** is correct.", "segments": [...], "model": "<model id>", "warnings": []}, "mistakes_saved": 1, "mistakes": [{"wrong": "行きます", "correct": "行きました", "note": "past tense"}]}
```

The stub's reply ended with `<corrections>[{"wrong": "行きますです", …}]</corrections>`; it appears in no event, and one mistake was saved because its `wrong` text occurs in the learner's message.

#### 6.4.2 `POST /api/kana/review`: answer a kana card

Request `{"card_id": int, "answer": string ≤ 20, "elapsed_ms": int ≥ 0 | null}`. Errors: `404 card not found`, `422`.

```json
{"review_id": 4211, "correct": true, "romaji": "a", "accept": ["a"], "rating": "Good", "next_due": 1796412400.02}
```

#### 6.4.3 `POST /api/furigana`: segment text

Request `{"text": "雨が降りました。"}` (≤ 5,000 characters). Response (abbreviated):

```json
{"segments": [
  {"t": "雨", "b": "雨", "k": "あめ", "p": "noun", "parts": [{"t": "雨", "r": "あめ"}]},
  {"t": "が", "b": "が", "k": "が", "p": "particle"},
  {"t": "降り", "b": "降る", "k": "ふる", "p": "verb", "parts": [{"t": "降", "r": "ふ"}, {"t": "り"}]},
  {"t": "まし", "b": "ます", "k": "ます", "p": "auxiliary"},
  {"t": "た", "b": "た", "k": "た", "p": "auxiliary"},
  {"t": "。"}]}
```

#### 6.4.4 `POST /api/speech/transcribe` and `/api/speech/compare`

`transcribe` takes a multipart field `audio` (any format PyAV can decode; ≤ 10 MB) and returns `{"text": string, "segments": [...]}`. Errors: `503` (not installed, or model downloading: the download is started), `413` (too large), `400` (empty or undecodable). Recordings under 0.1 s return an empty text.

`hear` (website only, since v1.11) takes the same field, decodes it to 16 kHz mono, keeps at most 30 s and sends it as a WAV `input_audio` part to Gemini with an instruction to write down exactly what was said, mistakes included, without correcting or answering it. The model is `GEMINI_HEAR_MODEL`, else Flash-Lite (`gemini-flash-lite-latest`), with one retry on Sensei's main model when it is overloaded; spaces the model puts between Japanese words are removed. It returns the same shape as `transcribe`. Errors: `429` when the day's Sensei allowance is used up (with the upgrade header for free learners), `400` undecodable, `413`, `503` Gemini unavailable. Tried on recorded lesson sentences (2026-12-11), Flash-Lite wrote each one correctly in 2–3.4 s (Whisper `small` on the development CPU: 2.9–6.5 s), while Flash thought first and took 6–19 s.

`compare` takes `{"target": ≤ 300 chars, "heard": ≤ 500 chars}` and compares readings, so 学校 and がっこう are equal:

```json
{"target_reading": "がっこうにいきます", "heard_reading": "がっこうにいきました",
 "runs": [{"t": "がっこうにいきま", "ok": true}, {"t": "す", "ok": false}],
 "score": 80, "perfect": false}
```

#### 6.4.5 `POST /api/pitch/{key}/check`: analyse a shadowing recording

| Item | Specification |
|---|---|
| Path | `key`: a unit key from `pitch_api.UNITS` (`ame-0` … or `<lesson id>-<example index>`) |
| Body | multipart `audio` ≤ 10 MB |
| Response | `{"score": 0–100 \| null, "best": int, "phrases": [{accent, flat, verdict, diff, too_flat, moras: [{kana, high, st, you, off, start, end}]}], "contour": [...]}` |
| Errors | `404 unknown line`; `413`; `400` empty or undecodable; `422` too short, silent or unpitched (learner instruction in `detail`); `503` VOICEVOX not running |

#### 6.4.6 `POST /api/mock/{level}/start` and `POST /api/mock/{test_id}/submit`

`start` validates the level (`N5`–`N1`), builds the test, stores it with its answer key and returns the public copy (example for N5: `parts` 3, `vocab` 14, `grammar` 12, `passages` 4, `listening` 6, `pass_mark` 80; `voices` is `null` when VOICEVOX is not running). `submit` takes `{"answers": {question_id: choice | null}, "elapsed_ms": {part: ms}}`, ignores ids not in the answer key, returns the scored report with transcripts and translations, and returns `409` on a second submission.

#### 6.4.7 `POST /api/backup/restore` (local edition only)

Raw request body (the downloaded `.db` file, ≤ 500 MB). The server streams it to a temporary file, checks the SQLite header, runs `PRAGMA integrity_check`, requires the tables `kana_cards`, `kana_reviews` and `settings`, saves the current database as `tutor-<date>-before-restore-<time>.db`, copies the backup's pages into the live file with SQLite's backup API and runs `init_db()` to upgrade older schemas. Response `{"ok": true, "saved_as": "<file name>", "restored_at": <time>}`. Errors: `400` (not SQLite, damaged, foreign), `413` (too large), `403` on the website.

#### 6.4.8 Representative error bodies

```json
{"detail": "learn 'ka' first"}
{"detail": "Sign in to continue."}
{"detail": "This isn't available on the website."}
{"detail": [{"type": "less_than_equal", "loc": ["body", "speed"], "msg": "Input should be less than or equal to 1.5", "input": 3, "ctx": {"le": 1.5}}]}
```

### 6.5 Validation rules

*Table 35 — Request validation (Pydantic models in the routers).*

| Model (endpoint) | Field rules |
|---|---|
| `NewMessage` (chat messages) | `content` ≤ 2,000 chars or null; `start` bool |
| `NewTalk` (`POST /api/talk`) | `scenario` ≤ 40 chars, default `free`, must be a known scenario |
| `FuriganaRequest` | `text` ≤ 5,000 chars |
| `LLMSettings` | `provider` known id; `model` 1–200 chars |
| `SaveWord` | `entry_id` int; `word` ≤ 50; `source` default `chat` |
| `ReadingCheck` | `reading`, `answer` ≤ 50 |
| `DeckAnswer`, `KanjiAnswer` | `rating` in `again/hard/good/easy`; `elapsed_ms` ≥ 0 |
| `ReviewAnswer` (kana) | `answer` ≤ 20; `elapsed_ms` ≥ 0 |
| `Written` (kanji) | `mistakes` 0–200; `hinted` bool |
| `LearnSet`, `LearnNext` | kanji lesson 1–20 kanji; words `count` 1–30 |
| `NewQuiz` | `lessons` ≤ 50; `count` 1–40; unknown `types` are ignored and at least one valid type is required (`400`); `kanji_source` one of 7 sources (`400`) |
| `Results` / `AddWords` (quiz) | ≤ 100 results; ≤ 40 words, ≤ 40 kanji |
| `Answers` (reading / stories) | ≤ 20 / ≤ 10 answers; reading count must equal question count |
| `Answer` (listening / missed) | `answer` 0–9; `plays` 0–100 |
| `Submit` (mock) | maps of question id → choice and part → ms |
| `NewStory` / `Writer` | `topic` ≤ 120; `writer` matches `^(gemini|chat)$` |
| `TTSSettings` | `speed` 0.5–1.5 |
| `Compare` (speech) | `target` ≤ 300; `heard` ≤ 500 |
| Query `text` (`GET /api/tts`) | 1–300 chars after trimming (checked in code) |

### 6.6 Status codes

*Table 36 — Status codes used by the application (counts of `HTTPException` sites in `app/`).*

| Code | Meaning in this API | Sites |
|---|---|---|
| 200 | Success (also for streamed errors in SSE) | — |
| 400 | Bad input that passed schema validation (wrong answer count, invalid rating, empty recording, bad backup, not enough words) | 21 |
| 401 | Website: no valid session | middleware |
| 403 | Website: local-only setting | 1 (shared dependency) |
| 404 | Unknown chat, card, lesson, passage, item, story, provider, kanji, word, group or backup | 27 |
| 409 | Out-of-order kana unlock; second mock submission | 2 |
| 413 | Recording or upload too large | 3 |
| 422 | Request validation failed; pitch analysis could not hear the learner | FastAPI + 1 |
| 429 | Website: a rate limit was reached (`Retry-After` header, message says how long to wait) | `limits.enforce` |
| 500 | Unhandled error (no custom handler) | — |
| 502 | AI provider error or unreadable AI output (stories, model lists) | 3 |
| 503 | VOICEVOX, Whisper model or kanji data not available | 7 |

## Article 7 — Authentication, Authorization and User Management

### 7.1 Local edition

The local edition has no user accounts, no authentication and no authorization: it serves exactly one learner, and every request reads and writes `data/tutor.db`. Access control is provided by the network binding (`--host 127.0.0.1` in `run.bat`), which makes the server unreachable from other machines. Starting Uvicorn with `--host 0.0.0.0` would expose the whole API, including backup download and restore, to the local network; this is not done anywhere in the repository. The binding does not stop web pages open in the learner's own browser from sending requests to the local server; see finding S0 in Article 11.7.

### 7.2 Website edition: sign-in and sessions (Implemented)

Signing in is passwordless (`app/auth_api.py`, since v1.3). The learner submits an email address to `POST /api/auth/request`; the server creates a single-use token valid for 15 minutes (`accounts.create_sign_in_link`, at most 5 per address per hour; further requests get the same answer but send nothing) and emails the link `${TUTOR_PUBLIC_URL}/api/auth/verify?token=…` (`app/mailer.py`, since v1.16: `POST https://api.resend.com/emails` with a plain-text and an HTML part from `TUTOR_MAIL_FROM`, 10 s timeout, one retry on a network error, `429` or `5xx`; when it still fails the request answers `503` "try again in a few minutes" and the log gets the reason without the link or the address; without `RESEND_API_KEY` the link is written to the server log instead). The answer is the same whether or not the address has an account. Opening the link redeems the token atomically (`redeem_sign_in_link`), creates the learner on first sign-in, starts a session and sets the cookie `kotozuki_session` with `HttpOnly`, `SameSite=Lax`, `Secure` (unless `TUTOR_COOKIE_SECURE=0` for plain-HTTP testing), `Path=/` and a 30-day `Max-Age`, then redirects to `/?signin=done`; an unknown, used or expired token redirects to `/?signin=expired`. `POST /api/auth/logout` deletes the session row and clears the cookie. **Sign-in code (v1.21).** The email also carries a 6-digit code (`secrets.randbelow`), shown spaced (`042 917`) with a warning never to give it to anyone. `POST /api/auth/code` accepts it for the newest link of that address only, while that link is unused and unexpired, and uses the link up as opening it would; each wrong code adds to `attempts`, and after `CODE_ATTEMPTS` (5) the code stops working (the link still works). Guessing is thus limited to 5 tries per email and 5 emails per address per hour, besides the per-address-of-origin limit `signin-code`. It exists for an app installed on an iPhone or iPad: such a home-screen app keeps its own cookies, apart from Safari, where an emailed link opens, so the waiting page (which carries on when the browser's own cookie appears) would never see the sign-in. After the code, the page reloads at `/?signin=done` like the link. The four routes return `404` in the local edition. Links are built from `TUTOR_PUBLIC_URL`, never from the request's `Host` header, so a forged header cannot redirect a sign-in link. Covered by `tests/test_auth.py`.

Website learners are identified by an opaque session token carried in the `kotozuki_session` cookie.

*Table 37 — Session mechanism (`app/accounts.py`).*

| Aspect | Implementation |
|---|---|
| Token | `secrets.token_urlsafe(32)` (32 random bytes, URL-safe Base64) |
| Storage | Only `sha256(token)` hex is stored (`sessions.token_hash`); a copy of `accounts.db` cannot be used to sign in |
| Lifetime | 30 days (`SESSION_DAYS`) from creation; no sliding renewal |
| Validation | `user_for_session(token)`: hash lookup, then `expires_at` compared with the current time; unknown, empty or expired → `None` |
| Revocation | `end_session(token)` deletes the row (sign-out) |
| Learner mapping | `database_for(user_id)` → `data/users/<id>.db` |

*Figure 16 — Authentication workflow: email-link sign-in and session validation.*

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant S as auth_api
  participant A as accounts.py
  participant E as mailer
  participant M as LearnerDatabase
  participant R as Routers
  B->>S: POST /api/auth/request {email}
  S->>A: create_sign_in_link(email), at most 5 an hour
  S->>E: send the link (server log until Day 15)
  S-->>B: 200, same message for every address
  B->>S: GET /api/auth/verify?token= (from the email)
  S->>A: redeem_sign_in_link: single use, 15 minutes
  S->>A: find_or_create_user, start_session → token
  S-->>B: 303 to /?signin=done with Set-Cookie (HttpOnly, SameSite=Lax, Secure)
  B->>M: any /api request with the cookie
  M->>A: user_for_session(token)
  alt valid
    M->>R: run inside learner_database(users/{id}.db)
    R-->>B: response
  else missing / unknown / expired
    M-->>B: 401 Sign in to continue.
  end
```

### 7.3 What is not implemented

- **The sign-in page** (since v1.4, Article 3.8): an email field, then a "Check your email" step with **Send another link** (after 30 seconds) and **Use a different email**. That step asks `GET /api/app` every 3 seconds, so when the link is opened in another tab of the same browser the waiting tab carries on signed in. Signing out reloads the page at `/?signin=out`, so nothing of the learner's stays in memory. Google sign-in is undecided.
- **Email depends on Resend.** If Resend is down, nobody can sign in (the page says to try again); sessions already open last 30 days. Click tracking must stay off in Resend, or links would pass through its servers (`docs/DEPLOY.md`).
- **No passwords.** There is no password storage or hashing, and none is planned.
- **The account page** (since v1.5, `#account`, reached from the account menu): the address and account age; **Download my data** (`GET /api/backup/download`, the learner's whole database as `kotozuki-data-….db`, which the local edition can restore); the number of other signed-in devices with **Sign out other devices**; and **Delete my account**, enabled only once the learner has typed their own address. Deleting removes the `users` row, every session, any pending sign-in links for the address and the learner's database file (with its `-wal`/`-shm` files), clears the cookie and reloads the page at `/?signin=deleted`. Signing in again with the same address creates a new, empty account. Covered by `tests/test_account.py`.
- **No separate export format** (for example JSON or CSV): the download is the SQLite database itself.
- **Sessions are not renewed while in use:** a session ends 30 days after sign-in even for a daily learner.
- **No roles or administrator interface.**

### 7.4 Authorization model

There is a single role, *learner*. Authorization is by data placement: the middleware places each request in its learner's database before any router runs, and `db.database_path()` refuses to run without one in the website edition (`NoLearner`). As a result, no endpoint can read another learner's rows even if it is given another learner's ids: chat `1` of learner A and chat `1` of learner B are different rows in different files. This is verified by `tests/test_editions.py::test_learners_only_see_their_own_data` and `test_download_is_your_own_data`.

Edition-level permissions are declarative: routes with `dependencies=[Depends(local_only)]` (model settings, model lists, story writer, both restore routes) return `403` in the website edition.

### 7.5 Account lifecycle

| Stage | Status | Mechanism |
|---|---|---|
| Creation | Implemented | On first sign-in by link (`find_or_create_user`): idempotent; email unique, case-insensitive |
| Learner database creation | Implemented | Lazily, on the learner's first API request (`db.ready_database`) |
| Sign-in / sign-out | Implemented | `auth_api.verify` / `auth_api.logout`; sign-in page and account menu in `app/static/js/account.js` |
| Session expiry | Implemented | Expired sessions rejected; expired rows deleted when a session starts (`start_session`) |
| Other devices | Implemented | `end_other_sessions`: every session but the current one |
| Deletion | Implemented | `delete_user`: sessions, pending links, `users` row, then the learner's database files (a file still open is logged and left; the account is already gone) |

### 7.6 Security considerations

- Forged requests from other sites are blocked twice: the session cookie is `SameSite=Lax` (not sent with cross-site `POST` requests) and `RequestGuard` refuses cross-site state-changing requests (Article 11.6).
- Login CSRF (a page signing the visitor in to the attacker's account through a link) remains possible, as with most email-link sign-ins; the page shows "Signed in as …" after every sign-in and keeps the address in the account menu, so a learner can notice.
- The session lookup is a synchronous SQLite query inside the async middleware. It is a primary-key lookup and fast, but it runs on the event loop.
- Tokens are compared by looking up their hash as a primary key, so there is no string comparison of secrets in Python.

## Article 8 — External Integrations and Third-Party Services

### 8.1 Overview

*Table 38 — External services and integration details.*

| Service | Protocol | Authentication | Used for | Timeouts | Failure handling |
|---|---|---|---|---|---|
| Google Gemini API (`generativelanguage.googleapis.com/v1beta/openai/`) | HTTPS, OpenAI-compatible JSON, SSE streaming | `Authorization: Bearer $GEMINI_API_KEY` | Sensei, Talk, stories, story question checks | connect 10 s; read 20 s (60 s for stories); model list 20 s | `LLMError` mapping (Table 39); fallback model; 300 s cooldown |
| Ollama (`OLLAMA_BASE_URL`) | HTTP, OpenAI-compatible, plus `/api/show` | None (placeholder bearer `ollama`) | Local models for Sensei and stories | connect 10 s; read 180 s; `/api/show` 10 s | "Can't reach Ollama. Is it installed and running?" |
| VOICEVOX engine (`VOICEVOX_URL`) | HTTP JSON + WAV | None (local) | Speech synthesis, accent phrases | `/version` 2 s; `/speakers` 10 s; synthesis 60 s | `503` from the API; browser voice in the page |
| Hugging Face Hub | HTTPS (inside faster-whisper) | None | Downloads the `small` model into `data/models` on first use | library defaults | Error stored in `speech._state` and shown in the page |
| Browser Web Speech synthesis | Browser API | — | Fallback Japanese voice | — | Silent if no Japanese voice exists |
| EDRDG / KanjiVG / VOICEVOX downloads | Manual HTTPS download | — | JMdict, KANJIDIC2, KanjiVG, engine | — | Features report "not installed" |

### 8.2 Language-model providers

All providers are described by a `Provider` dataclass in `app/llm.py` (`id`, `label`, `base_url`, `key_env`, `model_env`, `preferred`, `fallback`, `include`, `exclude`, `first_byte_timeout`) and called by one function, `stream_chat(provider, model, messages)`:

1. `POST {base_url}/chat/completions` with `{"model", "messages", "stream": true, "temperature": 0.6}`.
2. Read the response line by line; each `data:` line is a JSON chunk; `data: [DONE]` ends the stream; a chunk with `error` raises `LLMError`.
3. Text comes from `choices[0].delta.content`. Reasoning is hidden: `<think>…</think>` blocks are removed (`_visible`), and for Ollama models whose prompt template opens a `<think>` block (detected once per model through `/api/show`), everything before `</think>` is withheld. A separate `reasoning`/`reasoning_content` field disables that mode.
4. For Qwen3 models `/no_think` is appended to the system prompt (`_tune_for_model`).

Model choice: in the local edition, the learner's saved `llm.provider`/`llm.model` settings, or `default_model(provider)`, which honours `GEMINI_MODEL`/`OLLAMA_MODEL` and otherwise picks from the provider's model list: an exact preferred id (`gemini-flash-latest`) or else the newest-sorting non-preview model containing a preferred name (`flash`; for Ollama `qwen`, `gemma`, `llama`); the choice is then saved. In the website edition, `server_choice()` always uses Gemini and caches the chosen model for the process lifetime.

*Table 39 — Provider error mapping (`llm._status_error`, `_connection_error`).*

| Condition | Message to the learner (abridged) | Retryable |
|---|---|---|
| HTTP 429 | free-tier limit reached; wait or pick another model | Yes |
| HTTP 500/502/503/504 | provider overloaded; try again in a minute | Yes |
| HTTP 401/403 | API key rejected; check the variable in `.env` | No |
| HTTP 404 | model not available; pick another | Yes |
| Timeout | took too long to answer | Yes |
| Connection error | can't reach the provider (or Ollama) | No |
| Missing key | add `<KEY_ENV>` to `.env` and restart | No |

Retry policy: there is no generic retry loop. A retryable error before any text was shown triggers exactly one attempt with the provider's fallback model (`gemini-flash-lite-latest`); the failed model is skipped for 300 s in that process (`chat_api._busy_until`, `story._busy_until`).

The provider's account has its own rate limits. On the website the application also limits how often each learner and each address may ask Sensei (Article 11.6); each learner's daily allowance depends on their plan (Article 10.6).

### 8.3 VOICEVOX engine

Endpoints used: `GET /version` (health), `GET /speakers` (talk styles only; singing styles skipped), `POST /audio_query?text&speaker` (phonemes, moras, pitches, accent phrases), `POST /synthesis?speaker` (WAV). The query's `speedScale` is set from the learner's speed setting. Fifteen spelling rewrites (`tts._SAY_FIXES`) correct readings the engine gets wrong (for example 何ですか → なんですか, 日本 → にほん). Output WAVs are cached forever under a SHA-256 key, so each sentence is synthesised once per voice and speed. Listening items use fixed character voices by role (`listening.VOICES`: narrator 九州そら, woman 春日部つむぎ, man 玄野武宏, staff 青山龍星); the default voice is 四国めたん. VOICEVOX voice terms require the credit "VOICEVOX:<character>", which the Credits page shows (`app/credits.py`).

### 8.4 Speech recognition

In the local edition every 🎤 uses Whisper, below. On the website (v1.11) the server needs no speech model: the 🎤 buttons (lesson shadowing, Sensei's composer) use the browser's Web Speech API with `lang = "ja-JP"`, continuous with interim results shown as the learner speaks, at most 30 s; browsers without it (Firefox) fall back to Whisper when the server has the model. Talk records each turn as before and posts it to `/api/speech/hear`, where Gemini writes it down (Article 6.4.4); the call is recorded in `ai_usage` as feature `hear`, so its tokens count towards the day's allowance, but it is not a reply.


`faster_whisper.WhisperModel("small", device="cpu", compute_type="int8", download_root="data/models")` is created on first use. The model files are fetched from the Hugging Face Hub the first time (about 480 MB) and reused afterwards. `POST /api/speech/prepare` starts this in a daemon thread so the page can keep working; `/api/speech/status` reports `available`, `model_ready`, `loaded`, `downloading` and `error`.

### 8.5 Data exchanged

On the website, Talk recordings are also sent to Gemini to be written down, and the browser's own speech recognition sends the 🎤 buttons' sound to the browser's maker; neither is stored by Kotozuki. Only these data leave the machine: chat history (up to 20 messages) and the system prompt (which includes kana and lesson progress counts) are sent to the chosen LLM provider; story prompts include up to 900 of the learner's known words. Recordings, the database and API keys are never sent to third parties; keys are sent only to their own provider in the `Authorization` header. The fonts are served by the app itself (v1.38), so opening a page sends nothing to Google.

## Article 9 — Background Processing and Task Management

### 9.1 Execution model

There is no task queue, broker or worker process. Background work is done by four in-process mechanisms, listed in Table 40, plus browser-side prefetching.

*Table 40 — Background mechanisms.*

| Mechanism | Implementation | Trigger | Concurrency control | Failure handling |
|---|---|---|---|---|
| Daily backup | `asyncio` task `backup_api.keep_backing_up()`; each hour runs `daily_backup()` in a thread (`asyncio.to_thread`) | Started by `lifespan` (local edition only); cancelled on shutdown | One task per process | Exceptions printed; loop continues |
| Whisper model download/load | `threading.Thread(daemon=True)` in `speech.prepare_in_background()` | First transcription or `POST /api/speech/prepare` | `_state["downloading"]` flag and `speech._lock` | Error saved in `_state["error"]` |
| VOICEVOX engine | Child process (`subprocess.Popen`) | `lifespan` → `tts.start()` | Not started if already running | Windows job object kills it with the app; `tts.stop()` terminates, then kills after 10 s |
| Streaming replies | Async generator inside `StreamingResponse` | Each chat message | One stream per request | Errors become SSE `error` events |
| Prefetching (browser) | `prefetchSpeech()` and listening/talk queues request `/api/tts` ahead of playback | Page views | Browser | Falls back to the browser voice |

*Figure 17 — Lifecycle of the daily backup task.*

```mermaid
stateDiagram-v2
  [*] --> Waiting: lifespan start (local edition)
  Waiting --> Checking: every 3600 s
  Checking --> Skipped: today's copy exists or no database yet
  Checking --> Copying: sqlite3 backup API to tutor-YYYY-MM-DD.db.part
  Copying --> Pruning: rename .part → .db
  Pruning --> Waiting: keep newest 14
  Skipped --> Waiting
  Copying --> Failed: exception
  Failed --> Waiting: print error, continue
  Waiting --> [*]: lifespan shutdown (task cancelled)
```

### 9.2 Idempotency and retries

- `daily_backup()` writes at most one copy per day and writes to a `.part` file renamed on completion, so a crash never leaves a half-written backup under the final name.
- `tts.synthesize()` is idempotent by construction (content-addressed cache).
- `POST /api/kana/unlock` returns `{"added": 0}` for an already unlocked group; saving a word uses `INSERT OR IGNORE` on `(word, reading)` and cards use `INSERT OR IGNORE` on `(kind, ref_id)`.
- Mock submission is protected by `finished_at` (`409` on repeat). Chat retries resend `content: null` so the learner's message is not duplicated.

### 9.3 Concurrency management

- **Event loop and thread pool.** Async endpoints run on Uvicorn's event loop; synchronous endpoints run in Starlette's worker threads. The learner context (`db._database`) is a `ContextVar`, which is copied into worker threads and preserved across the streaming generator.
- **SQLite.** Each request opens and closes its own connection (no pool). Writes are serialised by SQLite's file lock with a 10 s busy timeout; website databases use WAL so readers do not wait for writers. Separate learners never contend because they use separate files.
- **Locks.** `db._ready_lock` serialises schema initialisation; `accounts._ready_lock` the accounts schema; `speech._lock` allows one Whisper transcription (or load) at a time per process.
- **Per-thread analyzers (v1.20).** A MeCab tagger and an SQLite connection must not be used by two threads at once. `furigana._tagger()` and `dictionary._connection()` therefore keep one per worker thread (`threading.local`; the dictionary files are memory-mapped, so extra taggers cost little memory). Before v1.20 both were shared: under concurrent requests a test showed about 1 sentence in 100 getting another request's furigana, and a crawl of the sitemap failed with `sqlite3.InterfaceError`. `tests/test_pages.py::Concurrency` runs both from 16 threads and compares with single-threaded answers.
- **Shared in-memory state.** Busy-model cooldowns, the cached server model and the forced-thinking flags are process-global and shared by all learners, which is intended (they describe providers, not learners).

## Article 10 — Artificial Intelligence Architecture

### 10.1 Overview

The AI subsystem is a set of **prompted, single-turn generation calls** over a conversation history. There are no autonomous agents, no tool or function calling, no retrieval-augmented generation, no embeddings and no vector database. Grounding is achieved instead by putting the learner's verified data (progress, lesson content, known words) directly into the prompt and by validating the model's output afterwards.

*Table 41 — AI use cases.*

| Use case | Entry point | Prompt builder | Output contract | Post-processing |
|---|---|---|---|---|
| Sensei text chat | `POST /api/chats/{id}/messages` | `tutor.system_prompt` (+ `lessons.tutor_brief` for practice chats) | Light Markdown; optional `<corrections>[…]</corrections>` line | `split_corrections`, `appears_in`, `save_mistakes`, `romaji_mismatches` |
| Talk mode | same endpoint, chat with `scenario` | `talk.system_prompt` | Lines `JA:`, `EN:`, `SAY:`, optional `TIP:`; optional corrections | `talk.parse`, `talk.spoken`, corrections as above |
| Daily story | `POST /api/story` | `story.prompt` | JSON `{title, title_jp, lines[{who, name, jp, en}], questions[{q, choices[4], answer, why}]}` | `story.parse`, `check_text`, rewrite loop, `verify_questions` |
| Story question check | inside `story.write` | ad-hoc user prompt | JSON `{"answers": [index or -1]}` | Keep questions answered identically |

### 10.2 Models and providers

| Provider | Default model selection | Fallback | Notes |
|---|---|---|---|
| Google Gemini (OpenAI-compatible endpoint) | `GEMINI_MODEL`, else `gemini-flash-latest`, else newest stable "flash" model | `gemini-flash-lite-latest` | The only provider in the website edition; the code label says "free tier" in the local edition |
| Ollama | `OLLAMA_MODEL`, else the newest-sorting model containing `qwen`, then `gemma`, then `llama` | none | Local GPU/CPU; reasoning blocks hidden |

Sampling: `temperature = 0.6` for every call; no `max_tokens` is set; streaming is always on.

*Figure 18 — AI execution workflow for one Sensei or Talk turn.*

```mermaid
flowchart TB
  A["Learner message stored"] --> B["Load last 20 messages"]
  B --> C{"Talk chat?"}
  C -- no --> D["tutor.system_prompt:<br/>persona + kana/lesson progress<br/>+ level rule + romaji rule<br/>(+ lesson brief)"]
  C -- yes --> E["talk.system_prompt:<br/>scene + spoken style + format<br/>+ corrections rules"]
  D --> F["append reminder to the last user message<br/>(copy sent to the model only)"]
  E --> F
  F --> G["choose model: learner setting (local)<br/>or server_choice (website)"]
  G --> H["stream_chat → provider"]
  H --> I["hide reasoning and mistake log while streaming"]
  I --> J{"retryable error before any text?"}
  J -- yes --> K["fallback model, 300 s cooldown"] --> H
  J -- no --> L["split_corrections → reply + corrections"]
  L --> M["keep corrections whose 'wrong' text is in the learner's message (max 3)"]
  M --> N["save reply; save mistakes + review cards"]
```

### 10.3 Prompt architecture

**Text chat (`app/tutor.py::_PERSONA`).** A Markdown-structured system prompt rebuilt from the database for every message, with sections: *The learner* (built by `profile.learner_lines` from the learner's questionnaire answers: name, starting point, reasons, JLPT goal and interests, the free text cleaned to one quoted line; without answers, the local app's original description of its one learner, or on the website a learner who hasn't said more; plus the live progress lines: kana groups learned per script and lessons completed per level), *How to teach* (English explanations, polite form first, ~150-word replies, one task per reply, the level rule and the romaji rule), *When the learner writes Japanese*, *Honesty* (do not invent JLPT rules or lists), *Formatting* (no tables or headings) and *Mistake log* (the hidden corrections format).

- The **level rule** (`_level_rule`) allows vocabulary and grammar up to the highest level in which the learner has started a lesson or that they said they are around, N5 otherwise, and asks the model to gloss anything harder.
- The **romaji rule** follows the kana the learner has unlocked: romaji after every Japanese phrase until all basic hiragana groups are unlocked, then only after katakana words, then none. A learner who said they read both kana (or are past them) gets none from the start.
- The **lesson brief** (`lessons.tutor_brief`) appends the lesson's goal, points, verified examples ("treat these as ground truth") and vocabulary for practice chats.

**Talk (`app/talk.py::_PROMPT`).** Sections *The learner* (the same questionnaire lines; without answers, "an English speaker learning Japanese for the JLPT"), *The scene* (one of 8 role-play scenes, Table 42), *How to talk* (1–2 short sentences, polite form, stay in the scene, correct gently through `TIP`, assume speech-recognition errors) and *Format* (the labelled lines). The corrections section is reused verbatim from the text-chat persona so that Talk mistakes reach the same review deck.

*Table 42 — Talk scenarios (`talk.SCENARIOS`).*

| Key | Title | Learner goal |
|---|---|---|
| `free` | Free talk | Chat about your day, hobbies, anything |
| `intro` | Introduce yourself | Meet a new classmate |
| `cafe` | Order at a café | Order a drink and food, then pay |
| `restaurant` | At a restaurant | Get a table, order, ask for the bill |
| `shop` | Shopping for clothes | Size, colour, price, trying on |
| `directions` | Ask the way | Find the station, a bank or a shop |
| `hotel` | Hotel check-in | Check in, breakfast and Wi-Fi |
| `plans` | Weekend plans | Invite a friend, agree time and place |

**Whiteboard (`app/board.py::_PROMPT`, v1.23).** The learner, progress, level and romaji lines of the text chat, then *The board* (the step types with an example of each, and the limits) and *Rules* (standard Japanese only, circles and arrows on real text, a small task in the last step, a single note for questions that aren't about Japanese), and "return only the JSON object". Problems found by the checks go back in a user message listing them (Article 4.14).

**Reminder injection.** `tutor.with_reminder` and `talk.with_reminder` append a short "note from the app" to the copy of the latest user message sent to the model, repeating the output format. The code comment records why: small models follow an instruction far more reliably when it sits next to the latest message. The stored message is unchanged.

**Talk opening.** An empty Talk chat sends `talk.start_messages()` (a user-role note asking Sensei to start). When later turns are sent and the history begins with Sensei's message, the same note is prepended so that roles alternate; without it Gemini restarted the scene.

### 10.4 Context and memory management

Short-term memory is the last 20 messages of the chat (`HISTORY_LIMIT`); older messages stay in the database but are not sent. Long-term memory is the learner's structured progress, injected into the system prompt on every turn (kana, lesson completion, and for stories, the known-word list and grammar of completed lessons). Nothing is summarised, embedded or stored outside the learner's database.

### 10.5 Guardrails and quality control

- **Readings are never taken from the model.** All furigana and romaji in the page come from `furigana.annotate` and `story.romaji` (which, since v1.24, doubles the next sound when the analyzer ends a word on a small っ: 行っ + た is "itta"); the persona forbids writing readings in brackets, and `talk.spoken` strips romaji in brackets from text sent to the voice.
- **Replies tidied before they are saved** (v1.27). Measured, the models write them anyway, so `tutor.tidy` takes kana readings in brackets after kanji out of every chat reply (学校(がっこう) becomes 学校; a blank to fill in, 私(   ), stays), and for a learner who reads both kana, romaji in brackets: a bracket goes only when it spells the sounds of the Japanese before it (`tutor.spells`, by sound through the analyzer), so 寒い (samui - cold) becomes 寒い (cold) and 行く (to go) stays. The page shows the saved reply when it finishes streaming, so this is what the learner keeps. Talk replies have their own format and are left alone.
- **Hidden channel never shown.** `tutor.visible_part` holds back any text from `<corrections` onwards (and a half-written tag) while streaming, so the log never reaches the browser even mid-stream.
- **Corrections must be real.** Only items whose `wrong` phrase appears in the learner's message are saved (`checks.appears_in`), at most 3 per reply, each field truncated to 300 characters. This rule was added after a small local model invented mistakes. A correction whose right version differs from the wrong one only by punctuation or spaces is not saved (v1.42, `deck_api.clean_mistakes`; gemma3:4b "corrected" 駅はどこですか。 to 駅はどこですか？); the long-vowel mark ー counts, so コヒー → コーヒー stays. Nor is romaji written again in Japanese script with the same sounds (v1.43, `checks.transcribed`: watashi wa gakusei desu → 私は学生です is no mistake; gakou → 学校, gakkou, still is).
- **Corrections asked for again** (v1.43). Measured, about a third of Gemini's fixes were made in the reply but left out of the hidden log, so they never reached the reviews. When the learner's message holds Japanese of their own (`tutor.wrote_japanese`: five Japanese characters or more in a row, so a question about one word isn't one) and the reply logged nothing, the chat asks the same model once more, in JSON mode, for the corrections that reply made, and only those (`tutor.log_request`, `tutor.read_log`); the answer passes the checks above. It happens after the reply has been shown, before it is saved; any failure leaves the reply as it was, without those corrections. On the website it is recorded as `chat-log`, counted in tokens, not as a reply. Only with Gemini (`tutor.asks_again`): with the local model it made things worse (below).
- **Kana/romaji consistency.** `checks.romaji_mismatches` converts kana pairs in replies to romaji and returns `warnings` displayed with the message when the model's romaji disagrees.
- **Stories are checked word by word.** At most 5% of words may fall outside the learner's known words plus the chosen new words, with up to 2 rewrite requests; comprehension questions are kept only if a second, independent model pass gives the same answer.
- **Whiteboards are checked step by step** (Article 4.14): Japanese kanji only, readings and kanji facts from the app, marks on real text, size limits; one fix-up round, then failing steps are left off. `python -m app.board` runs twenty typical questions against the live model.
- **Model reasoning hidden** (`<think>` blocks and forced-thinking templates).

**Measuring quality** (`app/evals.py`, v1.26, whiteboards v1.27). The checks above catch wrong characters and readings, but not a false explanation (a small local model once wrote "here's a sentence with が" above a sentence without one). `python -m app.evals` asks a model fixed sets of learner messages, as one fixed learner (reads both kana, around N5, goal N5) in a scratch database that is deleted afterwards, with Sensei's real instructions (`tutor.system_prompt`, `tutor.with_reminder`), and grades the replies:

- **corrections**: 24 sentences a learner might write, 14 with one known mistake (寒いでした, 東京で住んでいます, 猫が三本います…) and 10 correct ones to be left alone (電車に乗ります, 友達に会いました…). Graded by the app alone from the hidden mistake log: *caught* (the fix is in the log, compared by sound, so 寒かった and さむかった match), *unlogged* (fixed in the reply but not logged, so it never reaches the reviews), *missed*, *left alone* or *false alarm*;
- **explanations**: 14 grammar questions (は and が, に and で, あげる/くれる/もらう, から and ので…), each with the points a right answer makes and the classic wrong answers. A judge model (Gemini, JSON mode) marks each point and lists anything false, including faulty example sentences;
- **boards** (v1.27): the same 14 questions answered on Sensei's whiteboard, written as the website writes them (`board.draft`: the board's problems sent back once), without the voice engine. Counted: boards that couldn't be drawn, sent back, and still wrong after that; the spoken lines are held to the instructions below; the same judge reads the board step by step (what is written, circled, filled in, and said);
- **every reply** is also held, as the learner sees it (tidied, above), to Sensei's instructions for this learner by the app: explained in English, no romaji (a bracket counts as romaji only when it spells the sounds of the Japanese before it, so "行く (to go)" is a gloss and "明日 (asita)" is romaji), no kana readings in brackets after kanji, Japanese kanji only, no tables or headings, at most about 220 words.

Each run is saved in `data/evals/` and compared with the run of the same model before it; `--regrade` grades a saved run again from its replies after the cases or checks change, without asking the model. A run stops asking after 3 failures in a row. The judge is a model and can be wrong: what it flags is for a person to read, and the cases are for the native-speaker review.

**First measurement** (16 December 2026, Gemini Flash-Lite, the website's fallback, judged by Flash-Lite): 9 of 14 mistakes caught and logged, 4 fixed but not logged, 1 missed (日本語を話しますことができます became 日本語を話します, with the false rule that ことができます follows the ます-stem); no correct sentence "corrected"; 1 of 11 judged explanations with an error (romaji "katakatta"), 88% of points made; replies flagged by the app's checks: 14 of 23 corrections and 6 of 12 explanations, nearly all for romaji the learner doesn't need, and 2 explained wholly in Japanese. The main model, Flash, could not be measured that day: the free tier now allows **20 Flash requests a day** (`generate_content_free_tier_requests`, limit 20), fewer than one run needs, and far fewer than the website needs.

**Second measurement** (17 December 2026, Flash-Lite again, with the changed instructions): 7 of 13 mistakes caught and logged, 6 fixed but not logged, none missed (ことができます now right); no correct sentence "corrected"; 1 of 13 explanations judged wrong, 97% of points made (was 88%); boards: 10 of 14 drawn (4 lost to Gemini's free tier stopping mid-reply), none judged wrong, 88% of points made, 1 still wrong after being sent back (circles on ある, which wasn't written: the line said あります). Romaji and readings in brackets were as frequent as before, and with about 13 cases a suite the changes in caught and unlogged are within chance: on Flash-Lite, the instructions alone didn't fix these. Hence the tidying: graded as the learner sees it, flagged replies fall from 14 to 2 (first run) and from 12 to 3 (second), the rest written wholly in Japanese; 10 corrections and 6 explanations were tidied. **What is left:** about a third of the fixes never reach the reviews (unlogged), which instructions haven't fixed and the app can't tidy; and Flash, the main model, still needs measuring once billing is on.

**Third measurement: the local model** (20–21 December 2026, gemma3:4b on the RTX 2050 through Ollama, the model the local edition can run offline). The first run (the Gemini judge's free allowance ran out after 4 explanations) found: 3 of 14 mistakes caught and logged, 2 fixed but not logged, 9 missed, with 本を読むました and 寒いでした called correct; 3 of 10 correct sentences "corrected" (6 before corrections that change nothing were left out, below); 6 correction replies explained wholly in Japanese; 3 of the 4 judged explanations with something false (行く's て-form "drop う and add で", 旅行たことがある, 大きい → だった), 44% of points made; every board sent back and still wrong after, mostly because the words to say were written as steps of their own (left off, so the boards were nearly silent), plus tables left without rows, lines over 40 characters and arrows to text not in their line. Changed: the board's examples now carry a "say" and the prompt says there is no "say" step, and lone words join the step before (Article 4.14); corrections that change only punctuation aren't saved, and the evaluation grades the corrections the app keeps (`seen` now goes through `deck_api.clean_mistakes`), as the chat does; the note next to the learner's latest message (`tutor.with_reminder`) also asks for a reply in English. Measured again without the judge: boards now say something on most steps (4 to 10 a board, against 0 on most before) though all 14 still had a step left off; no reply explained in Japanese. The note was compared on the 24 corrections, several runs each: the old note fixed 18 of 42 mistakes over three runs, with 6 false alarms of 30 and 10 replies flagged by the app's checks (in the run kept, all for explaining in Japanese); asking for English (two wordings, five runs) fixed 22 of 70 (about 4.5 a run against 6), with 3 false alarms of 50 and no reply flagged. The difference in fixes is within chance at this size, and an explanation in Japanese is of no use to an N5 learner, so English was kept, in the shorter wording (a line asking to check the sentence word by word changed nothing). The conclusion of November stands: gemma3:4b doesn't know N5 grammar well enough to correct it (it calls wrong sentences right, and explains them wrongly), so Gemini is the model for study and the local model is for when there is no connection.

**Corrections asked for again** (21 December 2026, the 24 corrections, no judge needed). Gemini Flash-Lite: 14 of 14 mistakes caught and logged (7 the day before without asking again), 8 of them only when asked again, every one a right fix (読むました → 読みました, 東京で → 東京に, おいしいでした → おいしかったです…); asked again after 9 correct sentences, it listed nothing, so no false alarm came from it; the one false alarm of the run was in the reply's own log (romaji written again in Japanese script), now left out (`checks.transcribed`), which makes it 0 of 10. gemma3:4b, two runs: asked again, it listed 11 corrections, of which 2 were right (静かの → 静かな); the others were wrong fixes (面白いだった → 面白いでした, 三本 → 三人) or "corrections" of right sentences (水が飲みたいです → 水が飲みます、たいです), and for the replies that had fixed a mistake without logging it, it listed nothing. So the local model isn't asked again. One case's grading was too strict: 広いじゃないです → 広くありません is a right fix and now counts.

**The native-speaker review** (`app/review.py`, v1.28). The evaluation can't tell whether its own cases, its grades and its judge are right, nor whether Sensei's Japanese is natural. `python -m app.evals --review` turns the last run into one page that works offline (no account, nothing sent anywhere): each answered case with Sensei's reply as the learner saw it (tidied; the corrections it saved to the reviews; a board step by step with its tables drawn), and for each a mark (right, something wrong, not sure; 正しい, 間違いがある, わからない) and a comment. Marks are kept in the reviewer's browser so they can stop and come back (a warning shows when the browser can't keep them), and download as a small file. What the app expected and what the app and the judge thought are folded away under each answer, to open after marking, so they don't sway the reviewer. `--marks <file>` checks the file (its run must be a saved run; unknown cases and marks are dropped; comments at most 2,000 characters), saves it into the run under `review` and reports, per suite, what the reviewer found and how often the app's grade (corrections) or the judge (explanations, boards) agreed with them, listing where they were too kind (passed a reply the reviewer found wrong) or too harsh. Everything the model wrote is escaped on the page. The page of the 17 December run holds 46 answers (23 corrections, 13 explanations, 10 boards); its numbers will be added here when a reviewer has marked it.

### 10.6 Token and cost management

**Usage records (website, since v1.8).** Every AI call made by `llm.stream_chat` on the website is recorded in `accounts.db` (`ai_usage`, Table 26) with its feature (`chat`, `talk`, `lesson`, `story`, `board`, `board-fix`, `chat-log`), model, duration, success and token counts. The request asks for counts with `stream_options: {"include_usage": true}` (website only; the local edition's requests are unchanged), which Gemini returns in the last chunk; without counts, they are estimated at about three characters a token and flagged. Who made the call is a keyed hash of the normalised address (lower case, no `+tag`, Gmail dots removed), cleared after 7 days.

**Plans and daily allowances (website, since v1.9).** Every learner is on a plan, `users.plan` in `accounts.db` (Table 26): `free` for new accounts, or `plus`. Before an AI route runs, `usage.daily_cap` checks the learner's records for the current UTC day against their plan (Table 43). Successful Sensei replies in `chat`, `talk`, `lesson` and `board` count together (a whiteboard's fix-up round, `board-fix`, counts only in tokens), and whiteboards also have their own allowance, `board` (v1.25), which is 0 on the free plan: that refusal is a `403` with the upgrade header, since nothing comes back at midnight; a story takes 1 to 3 calls, so a story limit of 1 call is one story a day. A job the learner stops (v1.53: a board or a story, its Stop button) doesn't count toward these allowances, even the calls it had finished: `disconnect.unless_gone` collects the job's record ids (`usage.start_job`, a context variable the job's tasks share) and marks them `ok = 0` when the page stops waiting (`usage.stopped`); their tokens still count toward the token allowance, as they were spent, so starting and stopping can't get round it. A stopped chat or Talk reply was never counted: its call didn't finish. Over a limit the route answers `429` with the time until midnight UTC; for free learners the refusal also carries the header `X-Kotozuki-Upgrade: plus`, and the page answers it with an upgrade card instead of an error. The allowance is daily, not a one-time trial, and because the records are keyed by the address and kept when an account is deleted, deleting the account and signing up again the same day neither resets it nor gives a new taste. The operator can give Plus by hand with `python -m app.membership plus|free|show <email>` (`users.plan`); the plan in force (`membership.plan_of`) is Plus when given or while a Polar subscription gives access, and giving or taking back never touches a subscription.

**Payments (website, since v1.18).** Plus is sold by Polar as merchant of record (`app/billing.py`, API version `2026-10`, `Polar-Version` header). The upgrade card's **Monthly** and **Yearly** buttons call `POST /api/billing/checkout`, which creates a Polar checkout for the product in `POLAR_PRODUCT_MONTH` or `POLAR_PRODUCT_YEAR` with the learner's address, `external_customer_id` = their user id (never matched by address) and a `success_url` back to `/?checkout={CHECKOUT_ID}#account`, where the page thanks the learner and asks for the allowance every 2 s for a minute until Plus shows. Polar's webhook (`POST /api/billing/webhook`) is verified as Standard Webhooks: `webhook-id`, `webhook-timestamp` (5 minutes either way) and `webhook-signature` (`v1,` base64 HMAC-SHA256 of `id.timestamp.body`); the key is the base64 part of a `whsec_` secret or, for secrets made before September 2026, the whole string, and both are tried. `subscription.*` events update `subscriptions` (Table 26) unless an event with a later `timestamp` already did; each `webhook-id` is handled once. Cancelling keeps Plus until `current_period_end` (status stays `active` with `cancel_at_period_end`); `subscription.revoked` (status `canceled`) ends it. **Manage subscription** on the account page opens Polar's customer portal (`POST /v1/customer-sessions/` by external id) for cancelling, renewing, the card and receipts. Deleting an account first revokes every live subscription (`DELETE /v1/subscriptions/{id}`; `403` already revoked and `404` count as done), so a deleted account is never charged again. Until all four of `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCT_MONTH` and `POLAR_PRODUCT_YEAR` are set, `checkout` is false in `/api/welcome` and `/api/account/allowance` and the page says Plus is coming soon; `/api/health` reports `payments`. The flow (checkout, webhook, portal cancel, deletion with revocation) was walked through in a browser against a local stand-in for Polar (`POLAR_API_URL`, tests only). `GET /api/account/allowance` also returns `prices` (`membership.PRICES`), which the upgrade card shows; the Polar products must charge the same amounts.

| Plan | Sensei replies a day | Story calls a day | Whiteboards a day | Sensei's voice a day | Tokens a day |
|---|---|---|---|---|---|
| `free` | 10 | 1 (one story) | 0 (Plus only; sample boards for everyone) | 0 (the app's voices read replies) | 50,000 |
| `plus` | 100 | 15 | 20 (each also a Sensei reply) | 40 new recordings (parts of replies; played again: free) | 200,000 |

*Table 43 — Daily allowances per plan (`membership.PLANS`).*

In the page, a line under Sensei, Talk and the story page shows a free learner what is left today; the account page shows the plan, today's use and the Plus card. Talk does not record the learner once the replies are used up.

**Cost report.** `python -m app.usage [--days 30]` (on the server: `docker compose exec app python -m app.usage`) prints calls, learners, tokens and estimated cost per day, model and feature. Prices are estimates per million tokens (default: Flash $1.50 input / $7.50 output, Flash-Lite $0.30 / $2.50, the standard prices after Flash's introductory price ends on 1 January 2027), overridable with `TUTOR_AI_PRICES`; reasoning ("thinking") tokens may be missing from Google's counts, so the estimate is to be compared with the Google bill.

Cost is also bounded by the 20-message history window, short-reply instructions, a cheaper fallback model under load, the rate limits (Article 11.6) and Gemini's own account quotas. Reasoning token usage is not configured explicitly in requests.

### 10.7 Error handling and safeguards

Provider failures surface as `LLMError` with learner-readable messages (Table 39) and become SSE `error` events or `502` responses (stories). An empty reply raises an error instead of saving an empty message, and so does a reply the provider closes without a finish reason (v1.23: Gemini sometimes ends a stream a few chunks in), which was saved cut off before; such a call isn't counted as a reply. Unparseable story JSON yields `502` with advice to retry or change the model. Unverifiable story questions are dropped silently. Prompt-injection resistance relies on the model following its system prompt; there is no input or output filtering beyond the format parsing above (Article 11.7).

## Article 11 — Security Architecture

### 11.1 Attack surface

*Table 44 — Attack surface by edition.*

| Surface | Local edition | Website edition |
|---|---|---|
| HTTP API (95 routes) | Loopback only | Internet-facing behind a planned proxy; session required except 5 public routes |
| API documentation (`/docs`, `/redoc`, `/openapi.json`) | Loopback | Disabled |
| File uploads | Recordings; backup restore (≤ 500 MB) | Recordings only (restore is local-only) |
| Outbound requests | Gemini, Ollama, VOICEVOX, Hugging Face | Gemini, VOICEVOX (the browser's speech recognition talks to its own service) |
| Secrets | `.env` on the learner's PC | `.env` on the server |
| Stored personal data | One learner's progress and chats | Every learner's progress and chats; emails |

### 11.2 Secrets management

API keys are read from environment variables loaded from `.env` (`app/config.py`). `.env` is git-ignored; only `.env.example`, with empty values, is versioned. Keys are used only in server-side `Authorization` headers (`llm._headers`) and are never included in responses: `/api/llm/status` reports only whether a provider is configured. A scan of every added line across the full git history (65 commits at the time of the scan) found no keys, tokens or private keys, and no committed database or `.env` file. Commit author emails were rewritten to a GitHub no-reply address before publication.

### 11.3 Input validation

- Every JSON body is a Pydantic model with length, range and pattern limits (Table 35); unknown content ids return `404`.
- All SQL uses parameter binding (`?` placeholders). The only interpolated SQL is in `init_db`, where table and column names come from the constant `MIGRATIONS` list, and in `srs.undo`, whose table names come from the constant `deck_api._REVIEW_TABLES` (a request's `kind` only picks an entry, and an unknown one is refused); `deck_api` also writes lists of `?` placeholders (`IN (?, ?)`), never values; never from requests.
- Text sent to the engines is bounded (speech text ≤ 300 characters; furigana ≤ 5,000; chat messages ≤ 2,000).
- Recordings are bounded by size (10 MB read limit, `413` beyond) and decoded by PyAV in memory; undecodable input returns `400`.

### 11.4 Data protection and isolation

- **Per-learner databases** make cross-learner access impossible through the API (Article 7.4); `NoLearner` prevents writes without a learner context.
- **Session tokens** are stored as SHA-256 hashes only.
- **Deleted data is overwritten** on the website: learner databases and `accounts.db` use `PRAGMA secure_delete = ON` (v1.13), so a deleted chat, story or account is zeroed instead of lingering in free pages of the file that "Download my data" copies (tested). The local edition is unchanged.
- **Recordings are not stored**; they are processed in memory and discarded.
- **Data at rest is not encrypted** by the application; it relies on the host's disk and file permissions.
- **Data in transit** is plain HTTP on loopback in the local edition; on the website, Caddy terminates TLS with an automatic certificate, redirects HTTP to HTTPS and sends HSTS (`deploy/Caddyfile`); `deploy/smoke.sh` checks the redirect and the header after each deploy.

### 11.5 File upload security

The restore upload (local edition only) is streamed to a temporary directory with a running size check (500 MB), validated (SQLite header, `PRAGMA integrity_check`, required tables) before use, applied with SQLite's backup API rather than by replacing files, and preceded by a safety copy. The temporary directory is deleted in a `finally` block. A malicious SQLite file could still exercise SQLite's parser; this is acceptable only because the route is local-only.

### 11.6 Network security

The local edition binds to `127.0.0.1`. No CORS middleware is installed, so browsers apply the same-origin policy and other sites cannot *read* API responses. They can still *send* "simple" requests (no preflight: `GET`/`POST` with a form, `text/plain` or `multipart` body) to `http://127.0.0.1:8000` from any page the learner visits. JSON endpoints are protected because a JSON body requires a preflight, but body-less `POST` routes and `POST /api/backup/restore` (which reads the raw body without checking its content type) are reachable this way. Since v1.1 the `RequestGuard` middleware (`app/security.py`) closes this gap: for `POST`, `PUT`, `PATCH` and `DELETE` it refuses (`403`) requests whose `Origin` is not the app's own address (or is `null`) and requests marked `Sec-Fetch-Site: cross-site` or `same-site`; requests carrying neither header (scripts, tests) pass. It also refuses (`400`) any `Host` other than `127.0.0.1`, `localhost` or `[::1]` in the local edition, and outside `TUTOR_ALLOWED_HOSTS` on the website when that variable is set, which stops DNS rebinding. Covered by `tests/test_security.py`. There is no request-size limit at the HTTP layer (beyond endpoint checks), and no security headers or TLS in the application itself; on the website Caddy adds them (Article 2.3).

**Rate limits (website, since v1.7).** `app/limits.py` counts requests per learner and per network address in a sliding window and refuses extra requests with `429` and a `Retry-After` header; a refused request is not counted. The local edition has no limits.

*Table 45 — Rate limits (`limits.RULES`).*

| Bucket | Routes | Per learner | Per address |
|---|---|---|---|
| `signin` | `POST /api/auth/request` | — | 10 per 10 min, 50 per day (plus 5 links per email address per hour) |
| `signin-link` | `GET /api/auth/verify` | — | 30 per 10 min |
| `signin-code` | `POST /api/auth/code` | — | 10 per 10 min, 50 per day (plus 5 wrong codes per email) |
| `sensei` | `POST /api/chats/{id}/messages` (chat, Talk, lesson practice) | 8 per min, 120 per hour | 20 per min, 400 per hour |
| `story` | `POST /api/story` | 3 per 10 min | 10 per 10 min |
| `speech` | `POST /api/speech/transcribe`, `POST /api/speech/hear` | 12 per min | 30 per min |
| `voice` | `GET /api/tts`, only audio not already cached | 40 per min | 100 per min |
| `pitch` | `POST /api/pitch/{key}/check` | 12 per min | 30 per min |

Counts live in process memory (cleared by a restart, one process assumed). Behind Caddy, the address is the visitor's own: Caddy replaces any `X-Forwarded-For` a client sends with the client's address, and uvicorn (`--proxy-headers`) believes that header only from the addresses in `FORWARDED_ALLOW_IPS`. The image defaults to `127.0.0.1`; Compose sets Caddy's fixed address `172.30.57.10` on a fixed subnet (v1.14). Before v1.14 every private address was trusted, so a client reaching the app's port directly (not through Caddy) could send a made-up header and get a fresh allowance per request; CI now checks that eleven sign-in requests with eleven different headers from one address are refused at the eleventh, and the same was checked through Caddy locally. In the page, a `429` is shown as its own message (not "Something went wrong"), and a refused chat message is put back in the text box.

### 11.7 Known limitations and recommendations

*Table 46 — Security findings and recommendations (all recommendations are Proposed unless stated).*

| # | Finding | Risk | Recommendation |
|---|---|---|---|
| S0 | Cross-site requests to the local server: a page in the learner's browser can send simple requests to `127.0.0.1:8000`, e.g. `POST /api/backup/restore/{name}` (restore an older daily copy) or `POST /api/backup/restore` with a crafted database body; body-less routes such as `POST /api/chats` also run. A safety copy is saved before any restore. Some browsers now restrict public pages from reaching local addresses, but this cannot be relied on | High (local edition): progress replaced or rolled back | **Fixed in v1.1** by `security.RequestGuard` (`Origin`, `Sec-Fetch-Site` and `Host` checks) |
| S1 | No rate limiting on AI, speech, synthesis and pitch routes | Cost and CPU exhaustion on the website | **Fixed in v1.7** (per-learner and per-address limits, Article 11.6); daily usage caps since v1.8 (Article 10.6) |
| S2 | API docs public in production | Information disclosure | **Fixed in v1.1**: disabled when `TUTOR_MODE=cloud` |
| S3 | Cookie attributes and CSRF strategy | Session theft or forged writes | **Fixed in v1.3**: `HttpOnly; Secure; SameSite=Lax` cookie and `Origin` checks |
| S4 | `GET /api/tts` synthesises arbitrary text (≤ 300 chars) | CPU abuse; cache growth | New audio is rate-limited since v1.7 and needs a session on the website; cache eviction still Proposed |
| S5 | Prompt injection can steer Sensei off-task | Use of the paid model as a general chatbot | Daily caps since v1.8 bound the cost; topic reminder and monitoring Proposed |
| S6 | No audit log or structured security logging | Incidents hard to investigate | Structured logs with learner id and route (Article 14) |
| S7 | Expired sessions never purged | Table growth | **Fixed in v1.5**: purged when a session starts |
| S8 | Data at rest unencrypted | Exposure if the server disk is copied | Encrypted volumes; off-site backups are encrypted by restic (AES-256, key from `RESTIC_PASSWORD`) since v1.15 |
| S9 | Google Fonts loaded from Google | Visitor IPs sent to a third party | **Fixed in v1.38**: the fonts are served by the app (`app/static/fonts`) |
| S10 | Session lookup on the event loop | Latency under load | Move to a thread or cache sessions briefly |

## Article 12 — File and Storage Management

### 12.1 Storage architecture

All storage is local disk under `data/` (Table 7). There is no object storage in the code. Fixed audio is pre-rendered to files in `data/audio/` (v1.10) and served by the app; moving those files to object storage (Cloudflare R2) is Proposed if disk or bandwidth on the server becomes a constraint.

### 12.2 Uploads

*Table 47 — File inputs.*

| Input | Route | Format | Limit | Persistence |
|---|---|---|---|---|
| Speech recording | `POST /api/speech/transcribe`, `POST /api/speech/hear` | multipart `audio` (WebM/Opus, Ogg, MP4, WAV) | 10 MB (30 s sent to Gemini) | None: in-memory |
| Shadowing recording | `POST /api/pitch/{key}/check` | multipart `audio` | 10 MB | None: in-memory; only the score is stored |
| Backup file | `POST /api/backup/restore` (local) | raw SQLite database | 500 MB | Temporary file, deleted after the restore |

### 12.3 Downloads and generated files

- **Database download** (`GET /api/backup/download`): a consistent copy made with SQLite's backup API in a new temporary directory, returned as `tutor-backup-YYYY-MM-DD-HHMM.db`; the directory is removed after the response by a `BackgroundTasks` callback.
- **Speech audio** (`GET /api/tts`): pre-rendered MP3 or WAV bytes from the cache, `Cache-Control: max-age=86400`.
- **Static assets**: served by `StaticFiles` with `Cache-Control: no-cache` (revalidation on every load).

### 12.4 Naming conventions

| Files | Pattern |
|---|---|
| Learner databases | `data/tutor.db` (local), `data/users/<user id>.db` (website) |
| Daily backups | `data/backups/tutor-YYYY-MM-DD.db` |
| Pre-restore copies | `data/backups/tutor-YYYY-MM-DD-before-restore-HHMMSS.db` |
| Speech cache | `data/tts_cache/<sha256("speaker|speed|text")>.wav` |
| Pre-rendered audio | `data/audio/<key[:2]>/<key>.mp3` (same key), `data/audio/query/<sha256("query|speaker|text")>.json`, `data/audio/manifest.json` |
| Whisper model | `data/models/**/faster-whisper-small*/model.bin` |
| Dictionary indexes | `data/dict/jmdict.db`, `data/dict/kanji.json` |

### 12.5 Retention and deletion

Daily backups keep the newest 14 and pre-restore copies the newest 5 (`backup_api._prune`). The speech cache has no automatic deletion. A website learner's file is deleted with their account (Article 7.3); there is no automatic deletion of inactive accounts. Deleting a learner's chats, words, mistakes or stories removes the rows immediately; SQLite space is reused but the file is not compacted (`VACUUM` is never run); on the website deleted content is zeroed (`secure_delete`, Article 11.4). The retention periods promised to website learners are in the privacy policy (`app/legal/privacy.md`): usage records lose the address hash after 7 days, sign-in link records go a day after expiry, server logs at most 30 days (the system journal, Article 14), error reports 30 days after last seen (`errors.KEEP_DAYS`), off-site backups 30 days (`offsite.KEEP_DAYS`, restic `forget --keep-within 30d --prune` after each nightly backup; `tests/test_legal.py` fails if the policy and the constant disagree). The backup storage must not keep old object versions, or deleted backups would outlive that period (`docs/RESTORE.md`).

## Article 13 — Testing and Quality Assurance

### 13.1 Testing architecture

Quality assurance has three layers: automated API tests for the two editions, content self-checks built into the content modules, and manual verification in a browser.

**Automated tests.** 35 test files under `tests/` (373 tests, all passing at v1.75), using only the standard library (`unittest`, `unittest.mock`) and FastAPI's `TestClient` (HTTPX), so no test dependency needs installing; `tests/test_page.py` also runs Node.js when it is there. Run with `python -m unittest`. `tests/support.py` points `TUTOR_DATA_DIR` and `TUTOR_DB_PATH` at a temporary directory before the app is imported, so tests never touch `data/`, and the lifespan doesn't run (no VOICEVOX, no backup task). Website tests patch `config.CLOUD` to `True` and create learners and sessions directly through `app/accounts.py`; AI providers, Polar and Resend are replaced by stand-ins (`httpx.MockTransport`), so nothing leaves the computer. GitHub Actions runs the suite on every push (Article 15).

*Table 48 — Automated tests (373 in 35 files, all passing at v1.75).*

| File | Tests | Verifies |
|---|---|---|
| `tests/test_editions.py` | 8 | The two editions: local requests need no session; website routes need one; learners never see each other's data or files; streamed replies and downloads stay with their learner; local-only routes refused |
| `tests/test_security.py` | 6 | Other websites can't make the app change anything (Origin, Sec-Fetch-Site, host names); the website keeps its API docs and the speech-model download to itself |
| `tests/test_auth.py` | 11 | Sign-in by emailed link or 6-digit code: single use, expiry, stored hashed, guessing limited per network, no sign-in in the local app |
| `tests/test_account.py` | 6 | The account page: signing out other devices, deleting the account (address typed first), expired sessions tidied up |
| `tests/test_profile.py` | 12 | The "About you" answers and Sensei's instructions built from them; free text can't break out of them; replies tidied of readings and of romaji for a kana reader, glosses kept, in the chat too; corrections a reply didn't log asked for again (Gemini, not a local model, not after a question about a word) |
| `tests/test_limits.py` | 8 | Rate limits per learner and per address; blocked requests not counted; only new voice audio counts |
| `tests/test_usage.py` | 13 | AI usage records (a reply and, after Japanese with nothing logged, the corrections asked for again), daily caps, replies cut off by the provider, the cost report |
| `tests/test_membership.py` | 10 | Free and Plus plans, allowances, the upgrade header |
| `tests/test_billing.py` | 17 | Polar checkout, signed webhooks, subscriptions, the customer portal, revocation on deletion |
| `tests/test_audio.py` | 8 | Pre-recorded audio: fixed content plays without the voice engine, voices per role, MP3s intact |
| `tests/test_speech.py` | 9 | Speech recognition per edition: the browser and Gemini on the website, Whisper locally; silence and long recordings |
| `tests/test_stages.py` | 8 | A kana's stages in turn: slow answers, late reviews, a miss, another round, undo; the kanji of a lesson added once and a kanji's record |
| `tests/test_welcome.py` | 4 | Landing page data: public, with the plans and prices the app enforces |
| `tests/test_legal.py` | 8 | Privacy policy and terms: public, and the facts they state match the code (retention, adults only, where voices and messages go) |
| `tests/test_health.py` | 6 | `/api/health`: database, disk, voice engine, answers cached |
| `tests/test_offsite.py` | 17 | Off-site backups: what is sent and its checks, nightly timing and retries, the weekly restore drill |
| `tests/test_mailer.py` | 7 | Sign-in email through Resend: retries and refusals |
| `tests/test_logs.py` | 10 | JSON logs and error tracking: grouping, daily alerts, 30-day retention |
| `tests/test_pages.py` | 21 | Public kanji, word and grammar pages, the levels introduced as in the app, sitemap and robots.txt |
| `tests/test_practice.py` | 18 | The Practice page: cards due per part and the week ahead, this week's misses each once and the latest first, the grade buttons' waits (a preview that changes nothing), what a quiz was on; the longest streak; a saved word opened in the Notebook; the kana missed this week, when a studied word is due, the pace of the last four weeks, every scene's goal as steps and phrases; a lesson's neighbours and level, its words without finishing it, the last mock test with its sections; a mistake answered right under cleared lately, a word's kanji and when it comes back, a word's pitch from the voice engine |
| `tests/test_install.py` | 5 | Manifest, icons, service worker, offline page |
| `tests/test_kana_writing.py` | 5 | Kana stroke order from KanjiVG, and kanji too for the whiteboard |
| `tests/test_english_voice.py` | 4 | Sensei's English voice with a stand-in model: made once and cached, the learner's voice and speed, Japanese words in romaji, the browser's voice without the files |
| `tests/test_kana_chart.py` | 3 | The kana chart: sets learned in any order, each kana's record, words with a kana |
| `tests/test_talk.py` | 4 | Talk's tips: one for the learner is kept, a note about them (as gemma3:4b wrote them) is left out, the rest of the reply unchanged, the prompt's rule |
| `tests/test_corrections.py` | 3 | A correction that changes nothing but punctuation, or only writes romaji again in Japanese script, isn't kept; a chat opened again shows each reply's corrections (not once deleted from the notebook); corrections saved before the link find their reply |
| `tests/test_board.py` | 41 | Whiteboards: the twenty recorded boards pass untouched, the checks, words written as a step of their own said with the step before, readings from the app (romaji at a small っ), the fix-up round, the route; part of Plus on the website; the sample boards (public, default voice); saved boards (checked again, each learner their own) |
| `tests/test_page.py` | 31 | The page: Talk's lake (moon, water and lanterns each with their own room at any size, words lit sentence by sentence, the water following the voice), the lessons' trail (every lesson and the gate inside the page at any width, no name reaching the next ridge, only what changed moving), a quiz's lanterns (one or two cords, every question on one), the plan's lanterns (one for every step, hung to fit any width with the house at the end), the kanji check's four choices (one right meaning, the kanji not given away), the kana lanterns (only the ones that changed light up, every kana in its place on a cord), every view has its section, the Review page's session size, undo and every part it draws in, the changed part of a correction, the calendar day a card comes back, the fonts come from the app with their licences, the script's parts parse and load in order with none left out (`tests/page_load.js`) and no two define the same name, the whiteboard's voice split between English and Japanese, a reply read aloud whole and in order in growing pieces and its layout (notes beside their line), free practice's picker (every kana once, more of what you miss) (Node.js; skipped without it) |
| `tests/test_evals.py` | 30 | Measuring Sensei: the command itself, corrections asked for again as in the chat, corrections graded by sound from the mistake log as the learner sees the reply, boards drawn, sent back once and judged step by step, the review page (every answered case, escaped, tidied) and its marks read back and compared, only for a saved run, the app's checks on every reply (English, romaji told from glosses), the judge's verdict read safely, a run with stand-in models, the scratch learner, stopping after repeated failures, saving, comparing and regrading runs |
| `tests/test_reviews.py` | 6 | The Review tab: a word typed in romaji, kana or as written; your fix of a mistake compared with Sensei's; a known word asked from its meaning (with its example, the word left out), at most 10 a day, counted at once on the home page, deleted with the word; a deck made before recall cards upgraded with its reviews |
| `tests/test_review_sessions.py` | 10 | Review sessions: due words, kana and kanji the likeliest to be remembered first, new cards last; recall cards wait during a backlog; the last answer to a word, a kana typo and a kanji grade taken back (schedule as before, review no longer counted), once, only a card's latest, and only answers saved with their schedule; a word's meaning and a correction edited (schedule kept, a non-fix refused), a word paused both ways and resumed as it was, a word started again without its recall card (no undo over it); words, corrections or one level's words alone |
| `tests/test_sentence_cards.py` | 6 | Sentence cards: the part left out (the lesson's point, then a telling particle, a whole ending, nothing in a set phrase), a part typed as said (wa, o, e) and one that fits too; a finished lesson's sentences five a day in order, counted as due on the home page; what was heard checked by its sounds, the part checked, a sentence paused and started again with both its cards; a deck made before them upgraded with its paused cards |
| `tests/test_reply_voice.py` | 8 | Sensei's bilingual voice with a stand-in Gemini: the reply as it is read, first paragraph alone, long ones cut between sentences; recordings read twice or cut refused; parts recorded once and kept; the text alone sent (no instruction to be read out); after a refusal not asked again for a while; without a key the app's voices; on the website Plus only, counted as `listen`, priced as speech |
| `tests/test_annex.py` | 4 | This annex against the code: every API route, page route and file it names, one version |
| `tests/test_disconnect.py` | 6 | Stopping Sensei: work the page stopped waiting for is cancelled and taken off the allowances (its tokens still counted), finished work and its errors come through, no middleware hides a stopped page, the page's files are still revalidated and the fonts kept |

**Content self-checks.** Each content module has a `__main__` block that validates the hand-written data.

*Table 49 — Content self-checks.*

| Command | Checks |
|---|---|
| `python -m app.lessons` | Each example's romaji matches its kana; automatic furigana matches the given reading (150 lessons, 0 problems at the baseline) |
| `python -m app.reading [--readings]` | Answers and choices are valid; prints furigana for proofreading |
| `python -m app.listening [--readings]` | Choice counts per item type, unique choices; prints furigana |
| `python -m app.mock [--readings]` | Grammar questions valid; builds a test per level; three consecutive tests share no material |
| `python -m app.words` | Word list integrity; coverage of example sentences |
| `python -m app.board [--local]` | Asks the live model (the website's, or the local ⚙ choice) the twenty typical whiteboard questions and reports the problems the checks found and what was left off |
| `python -m app.pitch` | With VOICEVOX running: phrases said by other voices with the right accent match, and with the accent moved are caught |
| `python -m app.credits` | Regenerates `CREDITS.md` from `app/credits.py` |

**Manual verification.** Feature work was verified in a browser on desktop and 375 px phone width, with scratch databases (`TUTOR_DB_PATH`), checking the console for errors. Results are not recorded in the repository.

### 13.2 Critical scenarios and coverage

The automated suite covers the riskiest property of the website edition, data isolation between learners, through thread-pool endpoints, async endpoints, streaming responses and downloads. There is no coverage measurement, so no coverage figure is given.

### 13.3 Known testing gaps

- No unit tests for domain logic (`srs`, `quiz`, `mock.score`, `plan`, `story.check_text`, `furigana` rules) beyond the content self-checks.
- Few front-end tests: the script's parts parse and load in order, and some of its functions run in Node (speech runs, a reply read aloud, the board's layout, practice weights); the views themselves are checked by hand in a browser.
- No end-to-end browser tests, and no tests of audio paths (Whisper, VOICEVOX, pitch) in the automated suite.
- AI behaviour is tested only with stub models in the suite; real model output is measured separately and by hand with `python -m app.evals` (Article 10.5), which needs a model and is not run in CI.
- Continuous integration runs the tests on GitHub's Linux machines only, not on Windows, where the local edition runs (Article 15.3).

## Article 14 — Logging, Monitoring and Observability

### 14.1 Current state

*Table 50 — Observability (website edition since v1.17; the local edition keeps uvicorn's plain logs).*

| Capability | Status | Details |
|---|---|---|
| Access logs | Implemented (v1.17) | `logs.AccessLog`, the outermost ASGI middleware: one JSON line per request with `method`, `path` (never the query string, so sign-in tokens stay out), `status`, `ms`, `ip` (the visitor's, through Caddy), `ua` (200 characters); `5xx` at `warning`; `/api/health` answered `200` is left out (Docker asks every 30 s). Uvicorn's access log is disabled |
| Application logs | Implemented (v1.17) | `logs.setup()` (website only, at import): every logger, uvicorn's included, writes one JSON object per line to stdout, ASCII only since v1.19 (Japanese is escaped, so no line is lost to a console that cannot print it) (`time` in UTC with milliseconds, `level`, `logger`, `message`, the access fields, `error_id`, `exception`); `httpx` only from `warning`. The backup service prints plain timestamped lines |
| Log retention | Implemented (v1.17) | Docker's `journald` log driver and journald with `MaxFileSec=1day`, `MaxRetentionSec=29day`, `ForwardToSyslog=no` (`deploy/setup-server.sh`), so container logs are gone after at most 30 days as the privacy policy says; `deploy/deploy.sh` warns when the driver isn't `journald`; `tests/test_logs.py` ties the numbers to the policy |
| Error tracking | Implemented (v1.17) | `errors.Recorder`, a logging handler for `ERROR` and above, stores each error in `data/errors.db` grouped by a fingerprint of its kind (exception type, or `logged`) and place (the innermost frame in `app/` other than the access log, or the logging call), with the count, first and last time, the request (`logs.current_request`), the image version, the latest message and traceback. Unhandled exceptions are recorded by `AccessLog` and marked, so uvicorn's own report of them isn't counted twice. Reports are deleted 30 days after last seen (on each write and hourly, `secure_delete`). `python -m app.errors [--days N] [--show ID]`; `/api/health` gives `errors_24h`. With `ERROR_ALERT_EMAIL`, a new error or one back after 24 h is emailed in a background thread (once a day per error, 20 a day in all). Recording never raises |
| Metrics | Not implemented | AI usage and cost per call are in `accounts.db` (`python -m app.usage`, Article 7.4) |
| Tracing | Not applicable / not implemented | Single process |
| Health check | Implemented (v1.14) | Public `GET /api/health` (`app/health_api.py`): essential checks (accounts or local database readable, data folder writable, at least 500 MB free) give `ok`/`degraded` with `200` or `failing` with `503`; optional checks (VOICEVOX `/version`, Gemini key set, pre-rendered audio, JMdict, kanji data, Whisper model, and on the website a successful off-site backup in the last 26 hours, v1.15) only make it `degraded`, so a stopped voice engine never gets the app restarted; the image's version; cached 5 s, `Cache-Control: no-store`. Docker's `HEALTHCHECK` and Caddy's start condition use it |
| Client-side errors | Implemented (in page) | `showError` displays the message in the current view and logs to the browser console |
| Model attribution | Implemented | Each assistant message stores the provider and model that wrote it |

### 14.2 Recommendations (Proposed)

Done since this article was first written: JSON logs, AI usage records, error tracking with alerts, the health route. Still proposed: an outside uptime monitor on `/api/health` (it also shows failed backups and `errors_24h`), alerts on AI spend and disk usage, and privacy-preserving page analytics. Errors in the page itself are not reported to the server.

## Article 15 — CI/CD and Deployment Procedures

### 15.1 Version control

The code is in a Git repository hosted on GitHub (`Sghaier04Mouhanned/kotozuki`), private while the website was built and public from launch. Work happens on a single branch, `main`; there are no feature branches or tags, and outside contributions arrive as pull requests that need a green CI run (`CONTRIBUTING.md`). On 15 December 2026 the history has 97 commits since 2026-11-20. Security problems are reported privately, through GitHub's private vulnerability reporting (`SECURITY.md`), never in a public issue. Commit messages are imperative summaries with explanatory bodies; every change is committed and pushed after verification. `.gitattributes` normalises text files to LF (CRLF for `.bat`). The repository is licensed under the GNU AGPL-3.0 (`LICENSE`); since the website lets people use the program over a network, the footer of the app and of every public page links the source code (`credits.SOURCE`); `CONTRIBUTING.md` describes setup, checks and conventions; `CREDITS.md` lists third-party data, software and voices.

### 15.2 Build and release

There is no build step for the local edition: the server runs from source and the front end is served as written. The website edition is packaged as a Docker image (Article 2.3), built and smoke-tested by CI. Dependencies are installed with `pip install -r requirements.txt` (10 pinned packages); `run.bat` automates this on Windows. There are no release artifacts, version numbers or changelog. Optional data (JMdict, KANJIDIC2, KanjiVG, VOICEVOX) is downloaded manually as described in the README.

### 15.3 Pipeline

*Figure 19 — Delivery workflow: developer checks, continuous integration and planned delivery.*

```mermaid
flowchart TB
  subgraph DEV["Developer (Implemented)"]
    direction LR
    D["Change"] --> T["Local tests and checks"] --> M["Manual browser check<br/>desktop + 375 px"] --> G["git push (main)"]
  end
  subgraph CI["GitHub Actions: .github/workflows/ci.yml (Implemented)"]
    direction LR
    J1["Job test: pip install,<br/>python -m unittest,<br/>content checks, CREDITS.md"] --> J2["Job docker: build image,<br/>start website edition,<br/>smoke tests, health check"] --> J3["main only: push the image to<br/>ghcr.io/sghaier04mouhanned/kotozuki"]
  end
  subgraph CD["Job deploy: main only, once DEPLOY_HOST is set (Implemented, v1.16)"]
    direction LR
    S["Copy docker-compose.yml and deploy/<br/>to the server over SSH"] --> P["deploy.sh sha-commit: pull, up --wait,<br/>health reports the commit,<br/>else back to the previous image"] --> B["smoke.sh against<br/>the live site"]
  end
  DEV --> CI
  CI -. "on main" .-> CD
```

**Continuous integration (Implemented).** `.github/workflows/ci.yml` runs on every push to `main` and every pull request, on `ubuntu-24.04`, with read-only repository permissions (the `docker` job may also write packages, to publish the image; `deploy` may read them). A newer push cancels an older run of the same pull request; runs on `main` wait their turn instead, so a deploy is never stopped halfway:

| Job | Steps | Fails when |
|---|---|---|
| `test` | Python 3.12 with pip cache; `pip install -r requirements.txt`; `python -m unittest -v`; `python -m app.lessons`, `app.reading`, `app.listening`, `app.mock`, `app.words`; regenerate `CREDITS.md` and `git diff --exit-code` | A test fails, a content check reports problems, or `CREDITS.md` is out of date |
| `docker` (after `test`) | `docker build` with the commit as `KOTOZUKI_VERSION`; run the image with `TUTOR_MODE=cloud`; check `/api/app` reports `website`, `/` is served, `/api/plan` returns `401`, `/docs` returns `404`, `/words/n5` and `/grammar/n5-01` are pages with a canonical address, the sitemap lists `/grammar/n5-01`, a cross-site `POST` returns `403`, `/api/health` reports the commit, a made-up `X-Forwarded-For` doesn't dodge the sign-in limit, and the container becomes `healthy`; print the container log; on a push to `main`, sign in to `ghcr.io` with the workflow's token and push the image as `latest` and `sha-<7 characters>` | The image does not build or start, any check above fails, or the push fails |
| `deploy` (after `docker`, push to `main` only, skipped until the repository variable `DEPLOY_HOST` is set; environment `production`, one at a time) | Write the SSH key (`DEPLOY_SSH_KEY` secret) and the server's host key (`DEPLOY_KNOWN_HOSTS`); `scp` `docker-compose.yml` and `deploy/` to `~/kotozuki`; `docker login ghcr.io` on the server with the run's token piped over SSH; `bash kotozuki/deploy/deploy.sh sha-<7>`; `docker logout`; `deploy/smoke.sh SITE_URL <commit>` from the runner | The server can't be reached, the new image isn't healthy or doesn't report the commit (the server is back on the previous image), or a live check fails |

The content checks need no downloaded dictionaries, so CI runs them on a clean machine. The published image is private (GitHub keeps a package private when its repository becomes public, until its own visibility is changed) (a server signs in with `docker login ghcr.io` and a token that can read packages); the deploy job lets the server pull with the run's own token, which expires with the run, so no GitHub token stays on the server. `deploy/deploy.sh` exports `KOTOZUKI_IMAGE=ghcr.io/…:<tag>`, runs `docker compose pull` and `up -d --remove-orphans --wait --wait-timeout 180`, asks `/api/health` inside the app container, and requires the commit as `version` (for a `sha-` tag) or a status other than `failing`; on success it records the tag in `deploy/.deployed` and prunes images older than a week, otherwise it prints the app's log and starts the recorded previous tag again. Both paths, and the smoke test, were exercised against a local registry and the full Compose stack (v1.16).

### 15.4 Deployment, migrations and rollback

- **Deployment.** The local edition is "deployed" by pulling the repository and rerunning `run.bat`. The website edition is deployed by CD (Article 15.3) or by hand with `bash deploy/deploy.sh <tag>` on the server (Article 2.3, `docs/DEPLOY.md`); dictionaries, kanji data and recordings are copied into the server's `data/` (they are not in the image), Whisper is installed with `python -m app.speech download` if wanted, and `/api/health` shows what is missing.
- **Environment variables.** Set in `.env` (Table 6); the website will need at least `TUTOR_MODE=cloud`, `TUTOR_DATA_DIR` and `GEMINI_API_KEY`.
- **Database migrations.** Applied automatically: at start-up for the local database and on each website learner's first request (Article 5.8). Because they are additive, older code can usually still read a migrated database, but this is not tested.
- **Rollback.** Code: revert or check out an earlier commit; on the server, `deploy.sh` goes back by itself when a new image isn't healthy, and `bash deploy/deploy.sh sha-<earlier commit>` goes back by hand (a week of images is kept). Data (local): restore a daily copy from the Account & data page, which first saves the current database. Data (website): restore one learner's database or everything from a nightly off-site backup (`python -m app.offsite restore [--snapshot ID] [--replace]`, `docs/RESTORE.md`); `--replace` moves the current data to `data/before-restore-<time>/` first.

## Article 16 — Performance, Scalability and Reliability

### 16.1 Performance observations

No benchmarks or load tests exist. The figures below are observations recorded during development on the maintainer's PC (32 GB RAM; Ollama on a 4 GB GPU) and are indicative only.

*Table 51 — Observed latencies (development machine, not benchmarks).*

| Operation | Observation | Source |
|---|---|---|
| VOICEVOX synthesis of a new sentence (CPU) | About 4 s; cached sentences are served from disk | Development notes |
| Whisper `small` transcription of a short sentence (CPU, int8) | A few seconds | `app/speech.py` docstring |
| Gemini Talk turn | 7–24 s per turn while the main model was overloaded and the lite fallback answered | Talk-mode test on 2026-12-03 |
| Gemini Flash-Lite writing down a Talk turn (1–3 s of speech) | 1.9–3.4 s, about 150 tokens | `/api/speech/hear` test on 2026-12-11 |
| Local 4B models via Ollama | About 10–20 s per reply after a model load of about 60 s | Development notes |
| Typical JSON endpoints | Sub-second (single SQLite file, small tables) | Manual use |

### 16.2 Caching

*Table 52 — Caches.*

| Cache | Scope | Key | Invalidation |
|---|---|---|---|
| Speech audio | Disk, all learners | SHA-256 of voice, speed and text | Never |
| Pitch reference MFCCs | Process (`lru_cache`, 64) | Reference WAV bytes | Process restart |
| Dictionary connection, kanji index, word lists, kana table, analyser | Process (`lru_cache(maxsize=1)`) | — | Restart; kanji index rebuilds when inputs change |
| Word matching and example lookups | Process (`lru_cache`, 8,192–16,384 entries) | Word and reading | Restart |
| Server model choice, forced-thinking flags, busy cooldowns | Process globals | Provider/model | Restart / 300 s |
| Browser | HTTP cache | `/api/tts` 1 day; static files revalidated | Browser |

None of these caches holds learner data, which matters for the website edition: all caches are safe to share between learners.

### 16.3 Scalability

- **Vertical.** The application runs in one process. CPU-heavy work (Whisper, pitch analysis, VOICEVOX) dominates; Whisper transcriptions are serialised by a lock, so a single process transcribes one recording at a time.
- **Horizontal.** Because learners have separate databases, the website could be split across servers by user id. Running several Uvicorn workers on one server is possible for SQLite, but each worker would load its own Whisper model and the in-memory cooldowns would not be shared.
- **Bottlenecks.** LLM latency (external), VOICEVOX CPU synthesis, Whisper on CPU, and the process-wide Whisper lock. SQLite is not expected to be the bottleneck at the planned beta scale (hundreds of learners, one file each).
- **Mitigations.** Fixed audio is pre-rendered (v1.10), so the engine only reads Sensei, Talk and stories. On the website speech recognition runs in the browser and Talk turns are written down by Gemini (v1.11), so the server needs no Whisper model and the Whisper lock is not a bottleneck there.

### 16.4 Reliability, backup and disaster recovery

- **Local edition.** Daily database copies (14 kept), on-demand download, restore with a safety copy, and automatic schema upgrade of older backups. Recovery point: up to one day, or the last manual download. Optional components fail independently without stopping the app.
- **Website edition (v1.15).** The Compose `backup` service (`app/offsite.py`) runs after 03:00 UTC each night (at once on a first start, again an hour after a failure):
  1. **Copy.** `accounts.db` and every `users/<id>.db` are copied with SQLite's backup API into `/tmp/kotozuki-backup/data` (consistent while the app writes; opened with `mode=rw` so a database deleted meanwhile is skipped, not recreated; converted to `journal_mode=DELETE` so each copy is one file), with `secret.key` and a manifest `backup.json` (time, image version, SHA-256 of every file).
  2. **Send.** `restic backup --host kotozuki --tag nightly` encrypts and deduplicates the copy into `RESTIC_REPOSITORY` (S3-compatible storage at another provider); the repository is created on first use. The plain copy is deleted.
  3. **Expire.** `restic forget --keep-within 30d --prune`.
  4. **Record.** `data/backup-status.json` (last attempt, last success, error, drill result), which `/api/health` reads.
  5. **Drill** (weekly, or `python -m app.offsite drill`): `restic check`, restore the latest snapshot into a scratch folder, verify every file against the manifest, `PRAGMA integrity_check` on every database and a count of the accounts.

  Recovery point: up to one day. Not backed up (copied again from the maintainer's computer): dictionaries, kanji data, recordings, the speech cache, the Whisper model. CI's Docker job runs two backups, the drill and a restore against a local repository on every push.
- **Process failure.** A crash stops all features; VOICEVOX is terminated with the app by the job object. For the website, the Compose services use `restart: unless-stopped` and the app container has a health check (Article 2.3).

## Article 17 — Technical Limitations and Future Improvements

### 17.1 Existing limitations

1. **The website has not run in production yet.** Everything its beta needs is implemented and tested (locally, in CI and in Docker), but real email (Resend), real payments (Polar's sandbox first), off-site backups to the chosen storage and installing on real phones are first tried on the live server (`docs/DEPLOY.md`, `deploy/smoke.sh`); fixing what the beta shows waits for it (roadmap Day 16).
2. **Sensei's profile questions are few.** Since v1.6 each learner's answers (`app/profile.py`) replace the built-in learner; the questionnaire covers starting point, reasons, JLPT goal and interests only (no first language, no study time), and explanations are always in English.
3. **Windows-specific engine management.** `tts._executable` looks for `run.exe` and `_kill_with_us` uses Windows job objects; other platforms must run VOICEVOX separately and set `VOICEVOX_URL`.
4. **Mock timer is client-side.** Elapsed time is reported by the browser and not enforced.
5. **Single-process assumptions.** Cooldowns, rate-limit counts, model choice and the Whisper model live in process memory.
6. **Payments not yet tried with Polar itself.** The checkout, webhook and portal follow Polar's documented API (version `2026-10`) and were tested against a stand-in; the first real test is in Polar's sandbox (`POLAR_SANDBOX=1`, `docs/DEPLOY.md`). Refunds are made by the operator in Polar's dashboard. The cost report is a command, not a page.
7. **Old cache files are never purged;** SQLite files are never compacted.
8. **`GET /api/plan` writes** the `plan_days` setting when a day is completed (a read endpoint with a side effect).
9. **Content requires code changes.** Lessons and test items are Python modules; non-developers cannot edit them without a pull request.

### 17.2 Technical debt

| Item | Impact | Suggested direction |
|---|---|---|
| The page's script shares one scope across its 13 parts (v1.50) | A name defined in two parts clashes; a part can't hide its helpers | ES modules with imports, once the parts' shared names are listed (still no build step) |
| Responses are untyped dictionaries | No generated client types; API drift possible | Pydantic response models for stable routes |
| Logging by `print` | No diagnosis in production | Done in v1.17: `logging` with one JSON line per event (`app/logs.py`) |
| Backup routes tied to `DB_PATH` in the local edition | Website backup needs a separate design | Done in v1.15: `app/offsite.py` |
| Migrations are additive only | Renames and type changes need manual scripts | A numbered migration list with a schema version |
| Large content modules (`reading.py` 5,538 lines, `listening.py` 4,769) | Slow reviews of content changes | Move content to data files (JSON/TOML) with schema checks |

### 17.3 Identified risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| AI provider cost or quota changes | Medium | High for the paid tier | Usage records and daily caps (v1.8), cost report, fallback models, provider abstraction |
| Provider terms (age limits, data use, regional rules) | Medium | High | Paid tier from launch; review terms before launch (product plan) |
| Model quality regressions after provider updates | Medium | Medium | Evaluation set (Proposed); model attribution stored per message |
| A missed learner context in new code | Low | High | `NoLearner` fails closed; isolation tests; CONTRIBUTING rule to use `connect()` |
| Single server failure (website) | Medium | High | Nightly off-site backups with a weekly restore drill (v1.15), restart policy |
| Dependency on third-party voices' terms | Low | Medium | Credits page; limit to voices whose terms allow commercial use |

### 17.4 Proposed improvements and future evolution

The product plan defines the next steps. Steps 2 to 4 are implemented, except the hosting itself and the native-speaker review (its page is ready, v1.28); step 5 has begun.

| Step | Content | Status |
|---|---|---|
| 2 | Email-link sign-in (possibly Google), signed-out experience, landing page, privacy and terms pages, hosted free beta | Implemented except Google sign-in (not planned for the beta) and the hosting: the deployment code is ready (v1.16) and waits for the operator's server; the legal texts wait for the operator's details and a lawyer's review |
| 3 | Sensei paywall via a merchant of record (Polar or Paddle), usage metering and fair-use limits, free taste of Sensei | Implemented (v1.18): metering, limits, plans, the free taste and Polar payments; live once Polar is set up |
| 4 | Server-rendered SEO pages for kanji, words and grammar; installable PWA; native-speaker content review | Implemented (v1.19–v1.21), except the native-speaker review (Planned) |
| 5 | Sensei's whiteboard: answers drawn step by step while Sensei speaks (premium) | Implemented: board format, checks and route (v1.23), the player in the page (v1.24), the Plus gate, sample boards and saved boards (v1.25) |
| 6 | Sensei's quality, measured: a repeatable evaluation set (corrections, explanations, then whiteboards), instructions changed where it shows weaknesses, a page for the native-speaker review | Implemented: the evaluation set and its first measurement (v1.26); whiteboards in it, instructions changed, replies tidied and measured again (v1.27); the review page and the marks read back (v1.28). Waiting for a native speaker to mark it, and for Gemini billing to measure Flash |

Architecturally, the per-learner database design is expected to carry the website through its beta on one server. If the service outgrows one machine, the natural evolution is to partition learners across servers by id, move audio generation and speech recognition to separate services or to the client, and keep the accounts store as the only shared database.

## Appendices

### Appendix A — Glossary

| Term | Definition |
|---|---|
| JLPT | Japanese-Language Proficiency Test; five levels from N5 (easiest) to N1 (hardest) |
| Kana | The Japanese syllabaries: hiragana (native words, grammar) and katakana (loanwords) |
| Kanji | Chinese characters used in Japanese; each has one or more readings |
| Furigana | Small kana printed above kanji to show their reading; rendered with HTML `<ruby>` |
| Romaji | Japanese written in Latin letters (e.g. *gakkou*) |
| Mora | The unit of Japanese timing and pitch (e.g. が・っ・こ・う is four morae) |
| Pitch accent | The high/low melody of Tokyo Japanese that distinguishes words like 雨 and 飴 |
| Accent phrase | A word with its particles, the unit within which pitch rises and falls |
| Shadowing | Repeating audio immediately after hearing it to copy its sound and melody |
| SRS | Spaced-repetition system: reviews scheduled just before an item would be forgotten |
| FSRS | Free Spaced Repetition Scheduler, the algorithm used by `app/srs.py` |
| Sensei | The application's AI tutor persona (text chat and Talk mode) |
| Talk mode | Spoken role-play conversation with Sensei |
| Edition | Run mode selected by `TUTOR_MODE`: `local` (one learner) or `cloud` (website) |
| Learner database | A learner's SQLite file: `data/tutor.db` or `data/users/<id>.db` |
| SSE | Server-Sent Events: a streamed HTTP response of `data:` lines |
| VOICEVOX | Free Japanese text-to-speech engine with character voices, run locally |
| Whisper / faster-whisper | OpenAI's speech-recognition model and its CTranslate2 implementation |
| UniDic / fugashi | Japanese morphological dictionary and the Python wrapper for MeCab that uses it |
| JMdict / KANJIDIC2 / KanjiVG | Open Japanese–English dictionary, kanji dictionary and stroke-order data |
| DTW | Dynamic time warping: aligns two recordings that were spoken at different speeds |
| MFCC | Mel-frequency cepstral coefficients: features describing the sound of speech, used for alignment |
| YIN | A pitch-detection algorithm used to track the learner's voice pitch |
| Semitone | One twelfth of an octave; pitch differences are compared in semitones |
| ASGI | Asynchronous Server Gateway Interface, the Python protocol between Uvicorn and FastAPI |

### Appendix B — Technology stack

*Table 53 — Runtime dependencies (`requirements.txt`, pinned).*

| Package | Version | Role |
|---|---|---|
| fastapi | 0.165.0 | Web framework, validation (Pydantic), OpenAPI |
| uvicorn[standard] | 0.54.0 | ASGI server |
| fsrs | 6.3.3 | Spaced-repetition scheduler |
| python-dotenv | 1.2.4 | Loads `.env` |
| httpx | 0.28.1 | HTTP client for LLM providers and VOICEVOX; `TestClient` |
| fugashi | 1.5.2 | MeCab wrapper for Japanese segmentation |
| unidic-lite | 1.0.8 | UniDic dictionary for fugashi |
| python-multipart | 0.0.34 | Multipart parsing for recordings |
| faster-whisper | 1.2.1 | Speech recognition (pulls in CTranslate2 and NumPy) |
| av | 19.0.2 | Audio decoding (PyAV, bundles FFmpeg); pinned because newer resolutions built from source on Windows |

*Table 54 — Platform, services and front end.*

| Layer | Technology |
|---|---|
| Language and runtime | Python 3.11+ (developed on 3.12), Windows 11 |
| Storage | SQLite (Python `sqlite3`), JSON and TSV files |
| Front end | HTML5, CSS custom properties, vanilla ES2020+ JavaScript, Web Audio, MediaRecorder, Web Speech synthesis, Canvas, SVG |
| Fonts | Shippori Mincho (headings), Zen Kaku Gothic New (interface), Klee One (Japanese being learned), Caveat (the whiteboard), served by the app (`app/static/fonts`, OFL) |
| AI | Google Gemini API (OpenAI-compatible endpoint); Ollama (local) |
| Speech | VOICEVOX engine (Windows CPU build; 0.26.2 on the development machine); faster-whisper `small` |
| Tooling | Git, GitHub; `unittest`; content self-checks |

### Appendix C — Configuration reference

Environment variables are listed in Table 6. The following constants in code control behaviour and are the values to look for when tuning.

*Table 55 — Important constants.*

| Constant | Value | Location | Effect |
|---|---|---|---|
| `HISTORY_LIMIT` | 20 | `chat_api.py` | Messages sent to the model |
| `BUSY_COOLDOWN` | 300 s | `chat_api.py`, `story.py` | How long an overloaded model is skipped |
| `first_byte_timeout` | 20 s Gemini, 180 s Ollama, 60 s stories | `llm.py`, `story.py` | Read timeout for model responses |
| `temperature` | 0.6 | `llm.stream_chat` | Sampling temperature |
| `SESSION_COOKIE` / `SESSION_DAYS` | `kotozuki_session` / 30 | `accounts.py` | Website session cookie and lifetime |
| `PUBLIC_API` | `/api/app`, `/api/health`, `/api/credits`, `/api/welcome`, the legal pages, the sample boards, the four `/api/auth/*` routes, `/api/billing/webhook` | `edition.py` | Routes open without a session |
| `PRICES` | Plus US$9 a month, US$90 a year | `membership.py` | Shown on the landing page and the upgrade card |
| `LINK_MINUTES` / `LINKS_PER_HOUR` | 15 / 5 | `accounts.py` | Sign-in link lifetime and per-address limit |
| `desired_retention` | 0.9 | `srs.py` | FSRS target recall |
| `SLOW_ANSWER_MS` | 6,000 | `srs.py` | Known kana answered slower than this rate `Hard` |
| `MASTERED_DAYS`, `MASTERED_STREAK` | 21, 3 | `srs.py` | A card is *mastered* from this stability, after this many right answers in a row |
| `SOON` | 1,200 s | `kana_api.py` | How far ahead *One more round* looks for kana being learned |
| `REVIEW_GAP` | 12 h | `kanji_api.py` | Minimum gap before a drawing re-grades a kanji not yet due |
| `NEW_WORDS` / `RETRIES` / `REVIEW_SECONDS` | 10 / 5 / 10 s | `plan_api.py` | Daily plan targets and estimates |
| `MIN_KNOWN` / `NEW_WORDS` / `MAX_REWRITES` / `MAX_LISTED` / `MAX_OTHER` | 25 / 3 / 2 / 900 / 0.05 | `story.py` | Story unlock and verification |
| `MAX_AUDIO_BYTES` | 10 MB | `speech_api.py` | Recording size limit |
| `MODEL_SIZE` | `small` | `speech.py` | Whisper model |
| `MATCH_ST` / `CLOSE_ST` / `SHAPE_R` / `SHAPE_RANGE` / `OFF_ST` | 1.5 / 2.5 / 0.8 / 0.4 / 2.0 | `pitch.py` | Pitch verdict thresholds |
| `KEEP` / `KEEP_BEFORE_RESTORE` / `MAX_UPLOAD` | 14 / 5 / 500 MB | `backup_api.py` | Backup retention and restore limit |
| `KEEP_DAYS` / `HOUR_UTC` / `RETRY_MINUTES` / `DRILL_EVERY_DAYS` / `STALE_HOURS` | 30 / 3 / 60 / 7 / 26 | `offsite.py` | Off-site backup retention (the privacy policy's number), schedule and health threshold |
| `DEFAULT_SPEAKER_NAME` | 四国めたん | `tts.py` | Default VOICEVOX voice |
| `ACTIVITY_DAYS` | 30 | `progress_api.py` | Days in the activity chart |

### Appendix D — Directory and file map

```
.
├── app/
│   ├── main.py            FastAPI app: lifespan, middleware, routers, GET /
│   ├── config.py          .env loading; TUTOR_MODE, data paths
│   ├── db.py              learner schema, migrations, per-request database, connect()
│   ├── edition.py         LearnerDatabase middleware, local_only, GET /api/app
│   ├── accounts.py        website users and sessions (data/accounts.db)
│   ├── chat_api.py        chats, Talk chats, SSE replies, model settings, furigana
│   ├── llm.py             OpenAI-compatible streaming client (Gemini, Ollama)
│   ├── tutor.py           Sensei's system prompt; mistake-log parsing
│   ├── talk.py            Talk scenarios, spoken prompt, reply parsing
│   ├── story.py, story_api.py          daily stories
│   ├── board.py, board_api.py          Sensei's whiteboard: format, checks, POST /api/board, saved boards
│   ├── board_samples.json              the sample boards anyone can play
│   ├── evals.py                        measures Sensei's corrections, explanations and boards (python -m app.evals)
│   ├── review.py                       the native-speaker review page of a measurement, and its marks read back
│   ├── kana.py, kana_api.py            kana tables, unlock, reviews
│   ├── lessons.py, lessons_api.py      150 lessons
│   ├── deck_api.py                     dictionary lookup, words, mistakes, reviews
│   ├── kanji.py, kanji_meanings.py, kanji_api.py   kanji index and study
│   ├── words.py, words_api.py, jlpt_words.tsv      JLPT word lists
│   ├── reading.py, reading_api.py      reading passages
│   ├── listening.py, listening_api.py  listening items
│   ├── missed_api.py                   questions to retry
│   ├── quiz.py, quiz_api.py            generated quizzes
│   ├── mock.py, mock_api.py            mock tests
│   ├── plan_api.py, progress_api.py    today's plan, dashboard
│   ├── pitch.py, pitch_api.py          pitch-accent shadowing
│   ├── speech.py, speech_api.py        Whisper transcription, comparison
│   ├── tts.py, tts_api.py              VOICEVOX control, cached synthesis
│   ├── furigana.py, dictionary.py, checks.py, srs.py
│   ├── backup_api.py                   backups (local edition)
│   ├── offsite.py                      off-site backups, restore drill (website)
│   ├── credits.py, credits_api.py      credits page, CREDITS.md
│   ├── welcome_api.py                  landing page data
│   ├── legal_api.py, legal/            privacy policy and terms (Markdown)
│   ├── mailer.py                       sign-in emails and error alerts (Resend)
│   ├── billing.py                      Plus payments with Polar: checkout, webhook, portal
│   ├── logs.py, errors.py              JSON logs, error tracking (website)
│   ├── pages.py                        public kanji, word and grammar pages, sitemap, robots.txt
│   ├── health_api.py                   /api/health
│   └── static/            index.html, js/ (the script, 13 parts), style.css, pages.css, logo.svg, manifest.webmanifest, sw.js, offline.html, icons/
├── tests/                 test_editions.py, test_security.py, test_auth.py, test_account.py, test_profile.py, test_limits.py, test_usage.py, test_membership.py, test_audio.py, test_speech.py, test_stages.py, test_welcome.py, test_legal.py, test_health.py, test_offsite.py, test_mailer.py, test_logs.py, test_billing.py, test_pages.py, test_install.py, test_annex.py, test_board.py, test_page.py, test_practice.py, test_kana_writing.py, test_corrections.py, test_talk.py; support.py; boards.json (python -m unittest)
├── docs/                  this annex, its diagrams and build tools
├── data/                  runtime data (git-ignored), see Table 7
├── requirements.txt, run.bat, .env.example
└── README.md, CONTRIBUTING.md, CREDITS.md, SECURITY.md, LICENSE (AGPL-3.0)
```

### Appendix E — Architectural decision records

**ADR-01 FastAPI monolith serving a static SPA.** *Context:* the first users install the app on their own PC. *Decision:* one Python process serving both the API and the static front end, started by one command. *Consequences:* trivial installation and debugging; all features scale together; CPU-heavy features share the process with the API.

**ADR-02 SQLite with schema in code.** *Context:* single-learner data, no administrator. *Decision:* SQLite via `sqlite3`, idempotent `SCHEMA` plus additive `MIGRATIONS`, applied automatically. *Consequences:* zero setup and easy backups (one file); limited migration expressiveness; no ORM layer to maintain.

**ADR-03 One database per learner for the website.** *Context:* the website needs many learners; the code has more than 70 query sites without user filters. *Decision:* each learner gets their own SQLite file with the same schema; a shared `accounts.db` holds identities and sessions. *Alternatives:* PostgreSQL with a `user_id` on every table (rejected: rewrite of every query, risk of a missed filter, cost of a database server within a 30 USD/month budget). *Consequences:* isolation by construction; export or deletion is one file; cross-learner analytics need a script over files; scaling beyond one server means partitioning learners.

**ADR-04 Edition switch through a context variable.** *Decision:* `TUTOR_MODE` selects the edition; an ASGI middleware sets a `ContextVar` with the learner's database for the whole request, and `connect()` reads it; without it, the website edition raises `NoLearner`. *Consequences:* no signature changes across the code; behaviour preserved in thread-pool endpoints and streams (tested); implicit context must be understood by contributors (documented in CONTRIBUTING.md).

**ADR-05 One OpenAI-compatible client for all providers.** *Decision:* a small `httpx` client streams `chat/completions` from Gemini's OpenAI-compatible endpoint and from Ollama. *Context:* the official SDK's streaming hung with Gemini during development. *Consequences:* one code path, provider differences in a dataclass; provider-specific features are used only where the endpoint offers them in the OpenAI shape: token usage in the last chunk on the website (v1.8) and JSON mode for whiteboards (v1.23).

**ADR-06 Readings from a morphological analyser.** *Decision:* every reading shown to the learner comes from fugashi/UniDic plus hand-written context rules, never from the language model; content modules carry full kana readings so the analyser's output can be checked. *Consequences:* reliable furigana and romaji; ongoing work to add rules for analyser mistakes (counters, dates, set phrases).

**ADR-07 Local CPU speech engines.** *Decision:* VOICEVOX for synthesis and faster-whisper `small` in int8 on the CPU for recognition. *Consequences:* free, private and offline-capable; seconds of latency per new sentence; heavy downloads (≈ 4 GB engine, ≈ 480 MB model). For the website, pre-rendered audio and browser- or Gemini-based recognition are planned.

**ADR-08 FSRS for spaced repetition.** *Decision:* the `fsrs` package with desired retention 0.9; the full card state is stored as JSON with `state`, `stability` and `due_ts` copied to columns for queries. *Consequences:* modern scheduling with little code; ratings derived from correctness and answer time for kana, self-ratings elsewhere.

### Appendix F — Document generation and references

This annex is maintained as Markdown (`docs/TECHNICAL_ANNEX.md`) with Mermaid diagrams, which GitHub renders directly. The PDF (`docs/TECHNICAL_ANNEX.pdf`) is generated by `docs/tools/build_annex.py`: it converts the Markdown to HTML with Python-Markdown, renders the Mermaid diagrams in headless Microsoft Edge or Google Chrome, prints A4 pages through the browser's DevTools protocol, adds the table of contents page numbers, running header and footer and PDF bookmarks with PyMuPDF, and exports each diagram's source (`.mmd`) and rendering (`.svg`) to `docs/diagrams/`.

**References.**

- Source code at the baseline commit, in particular `app/db.py`, `app/edition.py`, `app/accounts.py`, `app/chat_api.py`, `app/llm.py`.
- `README.md` (features, setup), `CONTRIBUTING.md` (checks, conventions), `CREDITS.md` (licences), `.env.example` (configuration).
- FastAPI, Starlette, SQLite, FSRS, faster-whisper and VOICEVOX documentation for the libraries named in Appendix B.
