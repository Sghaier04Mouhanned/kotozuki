# Launch: posts and checklist

Drafts for the day Kotozuki opens, and what to check before and after. Everything here is
true of the code today; keep it that way when you edit (no "native-speaker reviewed", no
"thousands of learners"). Numbers to quote:

| | |
|---|---|
| Lessons | 150 hand-written grammar lessons, 30 per level N5–N1, 596 examples |
| Words | 7,965 JLPT words with example sentences |
| Kanji | 2,138, with stroke order and handwriting graded stroke by stroke |
| Reading, listening | 109 passages (190 questions), 165 listening items in six JLPT question types |
| Mock tests | Timed, N5–N1, laid out like the JLPT, 5 fresh tests per level, 238 hand-written grammar questions |
| Sensei | AI teacher by text or voice (Talk, 8 role-plays), daily stories in words you know |
| Price | Study features free; Sensei: 10 replies a day free, Plus $9 a month or $90 a year (100 a day) |
| Public pages | A page for every kanji, word and grammar lesson, no account needed (about 10,200) |
| Code | Open source, AGPL-3.0; runs on your own computer with your own free Gemini key or Ollama |

## Before you post

1. The site is live and `deploy/smoke.sh` passes on it (`docs/DEPLOY.md`).
2. On a real iPhone and a real Android phone: open the site, sign in (by link, then by code
   from the installed app), install it, study a lesson, talk to Sensei.
3. Polar is live (not the sandbox) and one real Plus payment went through and was refunded.
4. The legal pages have no `[TO FILL]` left and no "Draft" banner; the lawyer has read them.
5. The repository is public, with its description, website and topics set (below), and
   private vulnerability reporting turned on (`SECURITY.md` points to it).
6. Google Search Console and Bing have the sitemap (`docs/DEPLOY.md` section 8).
7. A budget alert is set on the Gemini key, and `ERROR_ALERT_EMAIL` reaches you.

Repository settings (GitHub → the repository → About ⚙):

- **Description:** Open-source JLPT tutor, N5 to N1: lessons, reviews, reading, listening, mock tests and an AI teacher. Use it at kotozuki.com or run it yourself.
- **Website:** https://kotozuki.com
- **Topics:** `japanese`, `jlpt`, `language-learning`, `spaced-repetition`, `fsrs`, `fastapi`, `self-hosted`, `education`

## On the day

Post one place at a time, a few hours apart, and stay to answer: the first two hours decide how
a post does, and a quick, friendly answer to criticism matters more than the post itself.
Hacker News does best on a weekday morning, US Eastern time; Reddit when its US and European
readers are both awake (around 14:00–16:00 in Tunisia).

Read each community's rules before posting. Many subreddits allow apps only in a weekly thread
or after asking the moderators; ask them first if unsure. Never ask anyone for upvotes: both
sites detect it and bury the post.

While posts are up, watch the server (`docs/DEPLOY.md`):

```bash
docker compose exec app python -m app.errors   # new errors, grouped
docker compose exec app python -m app.usage    # AI calls and their cost today
curl -s https://kotozuki.com/api/health
```

Turn every bug report and Japanese mistake into a GitHub issue, and thank the person in the
post when it is fixed.

## Hacker News (Show HN)

**Title** (80 characters at most):

> Show HN: Kotozuki – open-source JLPT tutor with an AI teacher you can self-host

**Link:** https://kotozuki.com · then add this as the first comment:

> Hi HN. I started Japanese from almost zero (some hiragana and a few words from anime) and
> wanted one place that takes me from N5 to N1, so I built it.
>
> Everything you study is written by hand and checked by code, never generated: 150 grammar
> lessons, about 8,000 JLPT words, 2,138 kanji, 109 reading passages, 165 listening items and
> timed mock tests laid out like the real exam. The furigana comes from MeCab/UniDic with a
> long list of hand-written fixes; the lessons' kana, romaji and furigana, and every passage,
> listening script and test question, are checked by code on every push.
>
> The AI (Sensei) is a teacher, not a source of facts. Quizzes are built from the verified
> content, not by the model. Daily stories are written by the model but only from words you
> already know: the app checks every word and rewrites the story if too many are new. In Talk
> mode you speak and Sensei answers with a Japanese voice (VOICEVOX).
>
> Some parts I enjoyed building: kanji handwriting graded stroke by stroke against KanjiVG in
> the browser; pitch-accent shadowing, which compares your recorded melody with the model voice
> mora by mora; reviews scheduled with FSRS.
>
> The stack is deliberately boring: FastAPI, one SQLite database per learner, and plain
> JavaScript with no build step. The same code runs as a local app on your own computer
> (everything free, with your own Gemini key or Ollama) or as the website, where the study
> features are free and Sensei has a free daily taste and a $9 plan that pays for the models.
> The code is AGPL-3.0: https://github.com/Sghaier04Mouhanned/kotozuki
>
> I'd love feedback, especially from people who know Japanese well: if you spot an unnatural
> sentence or a wrong reading, tell me and I'll fix it.

Expect questions on: why AGPL, why SQLite per learner, how Talk audio is handled (sent to
Gemini to be written down, not kept), what the AI costs, and how the content was checked
(by code and by me, not yet by a native speaker: say so).

## Reddit: Japanese learners (r/LearnJapanese and similar)

Ask the moderators first, or use the thread they point to. Lead with what is free.

**Title:**

> I built a free JLPT study site (N5–N1): lessons, reviews, kanji writing, reading, listening and mock tests

**Text:**

> I've been learning Japanese from close to zero, and wanted one place that follows the JLPT
> from N5 to N1, so I built Kotozuki: https://kotozuki.com
>
> Free, with an account (you sign in with a link sent by email, no password):
>
> - 150 grammar lessons with furigana, romaji and audio for every example
> - reviews with FSRS (kana, words, kanji, and your own mistakes)
> - about 8,000 JLPT words and 2,138 kanji, with stroke order; write kanji with your finger or
>   a mouse and each stroke is checked
> - reading and listening practice in the JLPT's question types, N5 to N1
> - timed mock tests laid out like the real test, with an estimated score
> - pitch-accent shadowing: record a sentence and compare your melody with the model voice
>
> There is also an AI teacher, Sensei, that you can write to or talk with. It has a few free
> replies a day; more costs $9 a month, which pays for the AI. Everything else stays free.
>
> All the study content is written by hand and checked by code, not made up by an AI. I'm not
> a native speaker, though, and it hasn't been reviewed by one yet, so if you spot something
> unnatural or wrong, please tell me and I'll fix it.
>
> No account needed to browse: every kanji, word and grammar lesson has its own page, like
> https://kotozuki.com/kanji/日 or https://kotozuki.com/grammar/n5-03
>
> Feedback very welcome, especially on what's missing for your level.

## Reddit: r/selfhosted and r/opensource

**Title:**

> Kotozuki: an open-source Japanese (JLPT) tutor with an AI teacher; runs locally with Gemini or Ollama, AGPL

**Text:**

> Kotozuki is a JLPT tutor (N5 to N1) that runs in the browser. The code is AGPL-3.0:
> https://github.com/Sghaier04Mouhanned/kotozuki
>
> The local edition is a FastAPI app with one SQLite file for your progress, daily backups and
> plain JavaScript (no build step, no framework). Optional parts run on your own machine:
> VOICEVOX for natural Japanese voices, faster-whisper for speech recognition (CPU, int8),
> Ollama for the AI teacher if you don't want to use a free Gemini key. Everything works
> without them, just without voices or AI.
>
> The same code runs as a multi-user website (one SQLite database per learner, email sign-in,
> Caddy, Docker Compose, nightly encrypted off-site backups with restic and a weekly restore
> drill), which is how https://kotozuki.com is hosted. The deployment and restore guides are
> in the repository.
>
> Caveats: starting and stopping VOICEVOX automatically only works on Windows today; elsewhere,
> run the engine yourself and point the app at it. Dictionaries (JMdict, KANJIDIC2, KanjiVG)
> are downloaded separately because of their licences (CC BY-SA); the README has the commands.

## X, Bluesky, Mastodon (a short thread)

> 1/ I built Kotozuki 言月, a JLPT tutor from N5 to N1: lessons, reviews, kanji writing,
> reading, listening and timed mock tests, free. https://kotozuki.com
>
> 2/ Every lesson, word and question is written by hand and checked by code. The AI teacher,
> Sensei, teaches and talks; it doesn't invent the facts you study.
>
> 3/ Write kanji with your finger and each stroke is checked. Record a sentence and compare
> your pitch accent with the model voice, mora by mora.
>
> 4/ It's open source (AGPL) and runs on your own computer too:
> https://github.com/Sghaier04Mouhanned/kotozuki
> If you know Japanese well, corrections are the best gift.

Attach `docs/screenshots/landing.png` to the first post and `lesson.png` or `kanji.png` to the
third.

## LinkedIn

> Today I'm opening Kotozuki 言月, a Japanese tutor for the JLPT, from beginner (N5) to
> advanced (N1): https://kotozuki.com
>
> I started learning Japanese from near zero and built the tool I wanted: 150 hand-written
> grammar lessons, about 8,000 words, 2,138 kanji with handwriting practice, reading,
> listening and timed mock tests, all free. An AI teacher you can write to or talk with is the
> paid part, and it is what pays for the servers and the models.
>
> Built and run from Tunisia, on one server in Germany: Python and FastAPI, SQLite, plain
> JavaScript, Docker, and payments through Polar. The code is open source under the AGPL:
> https://github.com/Sghaier04Mouhanned/kotozuki
>
> If you're learning Japanese, or know someone who is, I'd be glad to hear what you think.

## Product Hunt (optional, a later day)

- **Name:** Kotozuki
- **Tagline** (60 characters): Your quiet path to the JLPT, from N5 to N1
- **Description** (260 characters): Hand-written lessons, reviews, kanji writing, reading,
  listening and timed mock tests for the JLPT, free. Sensei, an AI teacher you can write to or
  talk with, is the paid part. Open source, and it runs on your own computer too.
- **Gallery:** the three screenshots in `docs/screenshots/`, plus one of Talk on a phone.
- **First comment:** the Hacker News comment above, shortened.

## After the launch

- Answer every comment within the day, including the critical ones.
- Look at the costs after the first day (`python -m app.usage`) and compare them with the plan
  (about $12–27 a month for the beta); lower the free taste in `app/membership.py` if needed.
- Collect what learners ask for most, for the weeks after the whiteboard (roadmap Days 22–24).
- Note the day's numbers (sign-ups, Plus, errors) in the roadmap's Progress table.
