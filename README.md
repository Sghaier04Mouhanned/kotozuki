# Kotozuki 言月

Kotozuki (言月, "word moon") is a Japanese tutor that runs in the browser, built for going
from zero to passing the JLPT (N5, then N4, N3, N2 and N1), powered by a free AI API or a
local model.

![The landing page: "Your quiet path to the JLPT" beside five moons, N5 to N1](docs/screenshots/landing.png)

There are two ways to use it:

- **The website, [kotozuki.com](https://kotozuki.com).** Every study feature is free with an
  account (sign in with a link sent by email, no password). Sensei, the AI teacher, has a free
  taste every day and more with Plus ($9 a month or $90 a year). Public pages for every
  [kanji](https://kotozuki.com/kanji), [JLPT word](https://kotozuki.com/words) and
  [grammar lesson](https://kotozuki.com/grammar) need no account.
- **On your own computer (the local edition).** Everything, Sensei included, free: bring your
  own free Gemini key or run a model with Ollama. Your progress stays in one file on your
  machine. See [Setup](#setup).

| A lesson, with furigana, romaji and audio | A kanji's public page, with its stroke order |
|---|---|
| ![Lesson 3 of N5, "A is B: です", with its key points and examples](docs/screenshots/lesson.png) | ![The page for the kanji 曜: meanings, readings and its 18 strokes](docs/screenshots/kanji.png) |

## Features

**Today's plan (Home)**
- An evening scene: each step of the day is a paper lantern on a cord, lit when it's done, and
  the house at its end lights up when they all are
- A short daily checklist built from your progress: due reviews, the next kana set, the next
  lesson, 10 new words, one reading passage and one listening item at your level, today's story
  (once stories unlock), and up to 5 missed questions to retry
- Your level is the level of your next unfinished lesson; words, reading and listening join once
  hiragana is learned (or a lesson is finished)
- Steps tick themselves off from what you did today (mock tests count for reading and listening),
  with a time estimate and a streak of fully finished days
- The Home button leads to the next open step

**Backups (Account & data → Your data)**
- All progress lives in `data/tutor.db`; a copy goes to `data/backups` each day the app runs
  (the last 14 are kept)
- Download a backup to keep elsewhere, and restore from a downloaded file or any daily copy
- Restoring saves your current progress first (the last 5 of these are kept), so it can be undone;
  files that aren't a healthy tutor database are refused, and older backups get the newer tables

**JLPT N5 lessons**
- 30 hand-written lessons covering the core N5 grammar: greetings, self-introduction, です,
  questions, これ/それ/あれ, の, polite verbs, past tense, particles, time, い- and な-adjectives,
  あります/います, ここ/そこ/どこ, 〜たい/ほしい, 〜てください, 〜ませんか/〜ましょう,
  adjective past, counting and prices, 〜ています, days and dates, から/が, て-form linking,
  comparisons, もう/まだ and frequency, できます/上手/分かります, 〜てもいい/〜てはいけない,
  〜ないでください, dictionary form, counters
- A level's lessons are stone lanterns along a trail over the hills: one lights when you finish its
  lesson, a traveller waits at the next, and the trail ends at the gate to the next level
- Key points, example sentences with furigana and romaji, and vocabulary in each lesson
- "Practice with Sensei" runs exercises grounded in the lesson's own content
- Completing a lesson adds its vocabulary to your reviews
- `python -m app.lessons` cross-checks every example's kana, romaji and furigana

**JLPT-style quizzes**
- Kanji reading (漢字読み), spelling (表記), vocabulary (語彙), particles (文法) and listening (聴解)
- Kanji questions: a kanji's meaning, pick the kanji for a meaning (look-alike choices with similar
  stroke counts), and the reading of a kanji word; drawn from your studied kanji or the N5-N1 lists
- Generated from verified lesson content and your saved words, never by the AI
- Reading distractors are near misses like on the real test (がっこう / がこう / かっこう)
- Every question is a small lantern over the quiz, lit when you get it right; the score is a brush
  circle that paints itself as it counts up
- Per-type scores, explanations, and one click to add missed words to your reviews

**Timed mock tests (Quiz → Mock test)**
- One per level, N5 to N1, laid out like the JLPT at about half its length: 言語知識（文字・語彙）, then
  言語知識（文法）・読解 (N2 and N1 sit them together, as on the real test), each against the clock, then 聴解
- Vocabulary: kanji reading, spelling and word meaning from the level's word list, using kanji up to
  that level; readings never offer another valid reading as a wrong answer, spellings never offer
  a word read the same way
- Grammar: 238 hand-written questions (`app/mock.py`, 40 for N5 and N4, 50 or more for N3 to N1) on
  the level's patterns, where only one choice fits in form or meaning, plus particle questions from
  the N5 and N4 lessons
- Reading: two short passages, a medium one and an information search, comparison or long passage;
  furigana only on kanji beyond the level, as on the test
- Listening: one item of each kind, played once with no replay; the audio is prepared in the
  background while you work on the first parts
- The report scales each section to the JLPT's points (0-60, or 0-120 for N5/N4 language and
  reading) and checks the real pass marks and section minimums. The JLPT equates scores across
  tests, so it's an estimate. Then every question again with the answer and explanation,
  transcripts and translations, and one click to add missed words to your reviews
- Each new test picks the passages, listening items and grammar questions you've met least in
  earlier mock tests (then ones you haven't practised), so every level gives 5 full tests before
  anything repeats; the level's card says how many fresh tests are left
- `python -m app.mock` checks the grammar questions, builds sample tests and checks that each level's
  fresh tests in a row share nothing (`--readings` prints their furigana)

**Speaking (local Whisper)**
- 🎤 in the chat: speak Japanese, check the transcript, send it to Sensei
- 🎤 on every lesson example: say the sentence and see which sounds were recognized
- Runs on your own machine (faster-whisper, CPU); compares by sound, so 学校 = がっこう

**Progress dashboard (Home)**
- JLPT building blocks for one level at a time (your level first): lessons, words, kanji, reading
  and listening, plus kana at N5; quiz accuracy per section below
- Lessons, reading, listening and the quiz's lesson picker also show one level at a time, with
  N5–N1 tabs, starting at your level
- Last 30 days of study (kana, words & mistakes, quizzes) with hover details and a table view
- Quiz score trend; study days, total reviews and quizzes

**JLPT word lists (Words in the top bar)**
- About 8,000 words by level: N5 (731), N4 (667), N3 (about 2,100), N2 (about 1,750) and N1 (about
  2,700), from Jonathan Waller's JLPT lists (CC BY) via open-anki-jlpt-decks (MIT), in
  `app/jlpt_words.tsv`. There has been no official word list since 2010, so these are close guides
- Cleaned up for learners: spellings matched to JMdict (終る → 終わる), words usually written in kana
  shown in kana (綺麗 → きれい, with the kanji as a note), and everyday greetings moved to N5
- Words your lessons teach come first, then the most common; search by word, reading or meaning
- Add the next 10 to your reviews, or one at a time; words you saved from lessons or the dictionary
  count too (a lesson's 行きます is the list's 行く)
- Each word has up to three example sentences from the lessons, listening scripts and reading
  passages, matched by spelling and reading (四人 is not ～人); review cards show one with the answer
- The dictionary popup shows a word's JLPT level, and the dashboard tracks each level list
- `python -m app.words` checks the lists and counts the words with example sentences

**Kanji study**
- Lists closest to N5 (103), N4 (181), N3 (about 370), N2 (about 370) and N1 (about 1,110), plus
  the few other kanji used in the lessons (2,138 in all). KANJIDIC only has the pre-2010 JLPT levels:
  old levels 4 and 3 match N5 and N4; old level 2 mixes N3 and N2, so the N3 list is its 300 most
  common kanji plus the ones the N5-N3 lessons use, and the N2 list is the rest. N1 expects about the
  whole Jōyō list, so the N1 list is every other Jōyō kanji, including the 2010 additions (誰, 頃…)
  that have no old level; old level 1's name-only kanji aren't tested and are left out. There has been
  no official kanji list since 2010, so these are close guides, not official lists
- Animated stroke order (KanjiVG), on/kun readings with audio, meanings, and example words
  (lesson vocabulary first, then common dictionary words, then other dictionary words for the
  rarest N1 kanji)
- Meanings put what learners actually meet first: KANJIDIC's order can mislead (緒 starts with
  "thong", 校 with "exam"), so 812 kanji have hand-checked meanings first (緒 = together, as in
  一緒) in `app/kanji_meanings.py`. Quiz and writing prompts never show a note containing the answer
- Add kanji to your reviews one by one or five at a time; they join the Review tab and the dashboard
- Handwriting: draw each stroke with a mouse, finger or pen; order, direction and shape are checked
  stroke by stroke against KanjiVG, with hints after repeated misses. Trace or write from memory on
  any kanji page, or run a writing session (see the meaning and reading, write the kanji)
- Writing from memory updates the kanji's review schedule: no mistakes counts as Good, one or two
  as Hard, three or more (or using a hint) as Again. Tracing never counts, kanji not in your reviews
  are left alone, and a kanji reviewed in the last 12 hours that isn't due yet isn't graded again.
  Turn on "Write kanji from memory" in the Review tab to answer due kanji by writing them

**Reading practice (JLPT 読解, N5 to N1)**
- 20 N5 passages (30 questions): notes, a class notice, a diary, an invitation, library rules, family
  routines, a new flat, a birthday, a lunch menu, library hours, a supermarket flyer, a moved test, a
  cooking class, a trip to Kyoto, pool prices and a bus timetable, mostly in hiragana with N5 kanji
- 20 N4 passages (30 questions): memos, emails, notices, a diary entry, simple essays, a timetable,
  rubbish collection rules, part-time job ads, a lift inspection, learning to swim, station bicycle
  parking, a first part-time job, Japanese classes and bicycle hire
- 25 hand-written N3 passages: notes, emails, notices, short essays and information-search pages
  such as removal prices and a café job advert, with 46 JLPT-style questions in Japanese and an
  English explanation for every answer
- 24 N2 passages (47 questions): formal notices and emails, opinion essays, information-search pages,
  and A/B comparisons where two writers argue opposite sides, as in the N2 test
- 20 N1 passages (37 questions): formal notices, a product recall, dense opinion essays on boredom,
  silence, tourism and memory, a long passage with four questions, A/B comparisons and
  information-search pages
- Furigana toggle; kanji beyond the passage's level keep their furigana, as on the real test
- Tap any word to look it up; 🔊 reads each paragraph; after answering, see the translation and add
  the key words to your reviews. Scores are saved, and the dashboard counts passages read
- `python -m app.reading` checks the questions; add `--readings` to proofread the furigana

**Listening practice (JLPT 聴解, N5 to N1)**
- 30 N5 items: what to bring, buying fruit, a family's size, a meeting time, homework, birthdays, the
  post office, a cinema trip, asking for water or a price, borrowing a pen, greetings and simple
  replies, in the same four formats as N4
- 30 N4 items: shopping for a party, a first clinic visit, a library card, a changed meeting time, a
  noisy flat, a doctor's advice, which platform, a lost umbrella, plus utterance expressions
  (発話表現: what would you say in this situation?) and quick responses
- 35 hand-written N3 items in the four test formats: task-based (課題理解), key point (ポイント理解),
  summary (概要理解) and quick response (即時応答)
- 35 N2 items, adding integrated comprehension (統合理解): a staff member explains three or four
  options, two people discuss them, and you work out which one they choose
- 35 N1 items: a thesis supervision, city hall procedures, expense claims, a film review, lectures on
  dialects, free services and forestry, business and honorific quick responses, and integrated
  items weighing four options
- Read by VOICEVOX with a different voice per role (narrator 九州そら, woman 春日部つむぎ, man 玄野武宏,
  staff 青山龍星);
  the clips are made before the first play so lines follow each other smoothly. Without VOICEVOX the
  browser's voice is used at a different pitch per role
- As on the test, summary, utterance and quick-response choices are only spoken; after answering you get the
  transcript with furigana, a translation of every line, and the key words
- Under "Read & listen" in the top bar, next to reading practice; `python -m app.listening` checks the
  items (`--readings` prints the transcripts' furigana)

**Daily story (Read & listen → Story)**
- Sensei writes a short story for you from the words you've studied, plus 3 new words from your
  level's list; pick a topic or let Sensei choose
- The AI writes, the app checks: every word goes through the same analyzer as the furigana, and
  anything you haven't saved (beyond the new words) goes back to Sensei to replace, up to twice.
  Particles, endings, numbers and names are free; compounds the analyzer splits (土曜日) still count
- The page says how much of the story you know, highlights the new words, and lets you add them to
  your reviews
- Furigana, romaji (for learners still learning kana) and English toggles; each character has their
  own VOICEVOX voice, with ▶ to play the whole story or 🔊 one line
- Three English comprehension questions; Sensei answers them a second time from the story alone and
  only questions where both answers agree are kept
- Unlocks at 25 saved words. Written by Gemini by default (small local models write stilted
  Japanese); switch to the chat's model under "Written by". Stories are kept in the database

**Pitch-accent shadowing (Read & listen → Shadowing)**
- Copy the melody of Japanese: word pairs that differ only in pitch (雨が rain / 飴が candy, 箸 / 橋 / 端,
  花 / 鼻, 酒 / 鮭, 柿 / 牡蠣) and every lesson example, by level
- Each line shows the model voice's melody mora by mora, with the dictionary's high/low line over the
  kana; listen, record yourself, and your melody is drawn on top
- Your recording is lined up with the model reading (dynamic time warping over MFCCs) and your pitch
  tracked (YIN), all on your own machine with numpy. Each accent phrase is compared by shape only, so a
  low or high voice doesn't matter: matches, close or different, with the mora that was too high or
  low and a hint when your voice stayed too level
- Needs the VOICEVOX engine. The melody comes from its accent dictionary: usually standard Tokyo
  pitch, but not always; its peak also tends to come a moment after the last high mora
- `python -m app.pitch` checks the analysis with VOICEVOX's other voices: lines said as the engine
  says them should match (56/57 did), lines with every accent moved shouldn't (53/57 were caught)

**Mistakes (Read & listen → Mistakes)**
- Every reading and listening question you get wrong, in practice or in a mock test (unanswered ones
  too), comes back here until you answer it right; the tab shows how many are left
- A reading mistake shows its passage again with just that question; a listening mistake can be
  replayed as often as you like. After answering: the explanation, translation or transcript, and
  a link to the next mistake
- Answers are logged per question in `question_attempts`; on first start it is filled from earlier
  listening answers, finished mock tests and reading scores that were all right or all wrong

**Dictionary, notebook and reviews**
- Click any Japanese word (chat or lessons) to look it up in JMdict and save it
- Sensei logs the mistakes it corrects; they come back as review cards
- The Review tab covers kana, saved words (typed readings checked strictly), mistakes and kanji
- Notebook lists your saved words and mistakes

**Sensei (AI chat)**
- "Sensei" teaches in English, brings in Japanese gradually, starting with polite です/ます form
- Knows which kana you've learned and adds romaji until you can read them
- Furigana on every kanji, generated by a dictionary (MeCab/UniDic), not guessed by the AI
- Checks Sensei's kana against its romaji and warns you when they disagree
- Streams replies; falls back to a lighter Gemini model when the main one is overloaded
- Works with Google Gemini (free API key) or local models through Ollama; switch in ⚙ settings
- Chats are saved; "Listen" reads the Japanese aloud

**Talk with Sensei (Sensei → 🎙 Talk)**
- A spoken conversation: tap the moon and speak Japanese, local Whisper writes it down, Sensei answers
  in one or two short sentences and VOICEVOX says them, sentence by sentence as the reply streams in
- A lake at night: the moon is the microphone and fills as you speak, Sensei's voice ripples over
  the water while the words light up, and a lantern on the shore lights for each step of the scene
- Free talk or a role-play: introduce yourself, order at a café, a restaurant, shopping for clothes,
  asking the way, hotel check-in, weekend plans. Sensei plays the other person and stays at your level
- Each reply shows furigana, romaji (toggle) and a blurred English translation (tap or toggle); 💡 Hint
  suggests something you could say next, and a tip corrects your Japanese without stopping the scene.
  Corrections go to your reviews like in the text chat
- Hands-free: listens again after Sensei speaks and stops when you pause; tap the moon while Sensei
  talks to answer right away; ⌨ Type to write instead (English works when you're stuck)
- Talk conversations are saved with your chats (🎙) and can be continued; Finish shows the tips
- Replies take as long as the model: a few seconds with Gemini when it isn't overloaded, longer with
  a small local model

**Sensei's whiteboard (Sensei → ✎ Board)**
- Ask a question and Sensei answers on a board, step by step, talking you through it: the Japanese
  written out with furigana and romaji, the important parts circled or joined by arrows, tables filled
  a row at a time, kanji drawn stroke by stroke, pitch accents drawn from the voice engine
- Japanese in VOICEVOX's voice, English in your browser's; play, pause, go back a step or jump to one
- Every step is checked first: real Japanese kanji only, and readings, kanji facts and pitch come from
  the app, never from the AI. One board counts as one Sensei reply
- ☆ Save keeps a board in your notebook (Notebook → Boards) to play again
- Four sample boards play straight away, without asking Sensei; on the website they are also on the
  landing page, and asking Sensei for boards is part of Plus (up to 20 a day)

**Kana trainer**
- Learn hiragana and katakana set by set: study each character with audio, then pass a quick check
- Spaced-repetition reviews (FSRS) so each kana comes back right before you'd forget it
- Free practice in two directions: type the reading, or pick the kana from four choices
- Progress chart, daily streak and accuracy
- Accepts common alternative spellings (si/shi, tu/tsu, zya/ja…)

**JLPT N4 lessons (30)**
- Plain forms, 〜たことがある, 〜たり〜たり, potential form, 〜と思う/〜と言う, 〜つもり/〜予定,
  volitional form, 〜なければならない/〜なくてもいい, 〜ので/〜のに, 〜たら/〜と
- Giving and receiving, 〜てあげる/くれる/もらう, passive, causative, 〜そうだ (looks / heard),
  〜ておく/〜てしまう, 〜ながら/〜てから/〜た後で, 〜ようになる/〜ことにする,
  〜かもしれない/〜でしょう, keigo basics
- 〜ば, 〜ために/〜ように, 〜すぎる, 〜やすい/〜にくい, 〜し, 〜はず, 〜ようだ/〜みたい/〜らしい,
  〜てみる, の/こと, transitive/intransitive pairs with 〜ている/〜てある
- Once you start N4, Sensei may use N4 grammar too; progress and quizzes track N5 and N4 separately

**JLPT N3 lessons (30)**
- 〜ところだ (about to / in the middle of / just did), 〜うちに, 〜ばかり, 〜わけだ/〜わけではない/〜わけがない,
  〜について/〜に対して/〜にとって, 〜によって/〜による, 〜おかげで/〜せいで, 〜ようとする/〜ようにする,
  〜まま/〜ずに, 〜ことになる/〜ことになっている
- 〜たびに, 〜ば〜ほど, 〜っぽい/〜らしい (typical), 〜として, 〜かわりに, 〜わりに, 〜とおりに,
  〜させてください, 〜という/〜って, 〜さえ/〜さえ〜ば
- 〜ように言う/〜ますように, 〜がる/〜たがる, 〜なんて, 〜最中に, 〜だけでなく/〜はもちろん,
  〜てほしい/〜てもらいたい, たとえ〜ても/〜としても, 〜わけにはいかない, 〜につれて/〜にしたがって,
  〜ばよかった/〜のに (regret)
- Once you start N3, Sensei may use N3 grammar too; kanji from these lessons join the Kanji section
  automatically (the kanji index rebuilds itself when lessons add new kanji)

**JLPT N2 lessons (30)**
- 〜にもかかわらず, 〜からこそ/〜こそ, 〜に違いない/〜に決まっている, 〜ものの/〜とはいえ,
  〜をきっかけに/〜を通じて, 〜に関して/〜に基づいて, 〜ばかりか/〜うえに, 〜ざるを得ない,
  〜次第/〜次第で, 〜一方だ/〜つつある
- 〜に限らず/〜に限って, 〜にすぎない, 〜かねる/〜かねない, 〜おそれがある, 〜つつ/〜つつも,
  〜からには/〜以上は, 〜にしては, 〜としたら/〜とすれば, 〜ようがない, 〜ものだ
- 〜に応じて/〜に沿って, 〜をはじめ, 〜反面, 〜とともに, 〜ないことはない, 〜にかけては, 〜ことに,
  〜ことから, 〜上で/〜上, 〜ずにはいられない
- Sensei may use grammar up to the highest level you've started a lesson in

**JLPT N1 lessons (30)**
- 〜ならではの, 〜ともなると, 〜をよそに, 〜といえども, 〜や否や/〜なり, 〜べく, 〜きらいがある,
  〜をものともせず, 〜たりとも, 〜を禁じ得ない
- 〜であれ, 〜とあって, 〜ずにはおかない/〜ずにはすまない, 〜まじき, 〜をもって, 〜ながらも,
  〜がてら/〜かたがた, 〜ずくめ, 〜に至るまで/〜に至っては, 〜までもない
- 〜と相まって, 〜ものを, 〜んがため, 〜てやまない, 〜をおいて, 〜にかこつけて, 〜ともなく,
  〜ばこそ, 〜にひきかえ, 〜を皮切りに

## Setup

Copy `.env.example` to `.env` and add a free Gemini key from
https://aistudio.google.com. For local models, install [Ollama](https://ollama.com)
and pull a small model that fits your GPU (e.g. `ollama pull qwen3:4b`).

For word lookups, download the dictionary once and build its index:

```bash
curl -o data/dict/JMdict_e.gz http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz
python -m app.dictionary
```

JMdict is © the Electronic Dictionary Research and Development Group, used under
[CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html).

Speech recognition downloads the Whisper "small" model (~480 MB) into `data/models/`
the first time you press a 🎤 button.

For kanji study, add KANJIDIC2 and KanjiVG (the index builds itself on first use):

```bash
curl -o data/dict/kanjidic2.xml.gz http://ftp.edrdg.org/pub/Nihongo/kanjidic2.xml.gz
# KanjiVG "main" zip from https://github.com/KanjiVG/kanjivg/releases, unzipped into data/kanjivg/
```

KANJIDIC2 is © EDRDG (CC BY-SA 4.0); KanjiVG is © Ulrich Apel (CC BY-SA 3.0).

For natural Japanese voices, download the VOICEVOX engine (Windows CPU `.vvpp` from
https://github.com/VOICEVOX/voicevox_engine/releases, ~1.9 GB) and unzip it into
`data/voicevox/engine/`. The app starts it automatically and falls back to the browser's
voice without it. Pick a voice and speed in the Sensei tab's ⚙ settings. VOICEVOX voices
are free to use with credit to "VOICEVOX:<character name>".

## Run it

Requires Python 3.11+. On Windows, double-click `run.bat`, or:

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Then open http://127.0.0.1:8000.

Audio uses your browser's built-in Japanese voice. Microsoft Edge has the best
ones on Windows; in Chrome, the "Google 日本語" voice works well.

## Local app and website

The same code runs in two editions, chosen with `TUTOR_MODE` in `.env`:

- **local** (the default): the app on your own computer, as described above. Nothing to sign
  in to; your progress is in `data/tutor.db`, and you choose the AI models and manage backups.
- **cloud**: the website. Each signed-in learner gets a database of their own
  (`data/users/<id>.db`, with the same tables as `tutor.db`), so one learner's data can never
  show up for another. The server chooses the AI model, and the settings that only make sense
  on your own computer (models, restoring a database file) are switched off. Learners can
  still download their data.

`python -m unittest` checks both editions, including that two website learners never see
each other's data.

## Try the website on this computer

Double-click `run-website.bat`. It opens the website edition at http://127.0.0.1:8002 with its
own data in `data/website-test`, so the local app's progress isn't touched. Visitors first see
the landing page (what Kotozuki offers, the plans and prices); press **Start free** or **Sign
in** and type any email address: nothing is sent, and the page shows an "Open the sign-in link" button (the link is
also printed in the black window). Sensei uses the
Gemini key in `.env`, so replies cost a little, as they will on the real website.

## Run the website with Docker

The website edition runs on a Linux server with Docker: the app, the VOICEVOX voice engine and
Caddy, which gets the HTTPS certificate. [docs/DEPLOY.md](docs/DEPLOY.md) walks through putting
it online step by step (server, domain, email, backups, automatic updates); the short version:

```bash
cp .env.example .env    # set DOMAIN and GEMINI_API_KEY
docker compose up -d --build
```

Instead of building on the server, you can use the image that every green CI run on `main`
publishes to GitHub's registry (`ghcr.io/sghaier04mouhanned/kotozuki`, tagged `latest` and
`sha-<commit>`). The image is private (it stays so when the repository is public, until its visibility
is changed in the package's settings), so sign in to the registry once with a GitHub token that can
read packages:

```bash
docker login ghcr.io -u Sghaier04Mouhanned
docker compose pull
docker compose up -d
```

Point the domain's DNS at the server first. Learner data stays in `./data` on the server.
Copy the dictionaries, kanji data and recordings from this computer into it (they aren't in the
image): `data/dict`, `data/kanjivg` and `data/audio`, for example with
`scp -r data/dict data/kanjivg data/audio server:kotozuki/data/`.

`https://DOMAIN/api/health` tells you whether everything works: `"status": "ok"`, or
`"degraded"` with the optional parts that are missing (voice engine, Gemini key, recordings,
dictionaries, Whisper), or `"failing"` (HTTP 503) when a database or the data folder is broken.
Docker uses it as the app's health check, and Caddy starts only once the app is healthy.

Every night the `backup` service sends an encrypted copy of the accounts, every learner's
database and `data/secret.key` to storage away from the server, and deletes copies older than
30 days, as the privacy policy says. Set `RESTIC_REPOSITORY`, `RESTIC_PASSWORD` and the storage's
keys in `.env` (see `.env.example`), and keep the password somewhere other than the server.
[docs/RESTORE.md](docs/RESTORE.md) covers setting it up, the restore drill and bringing data back.

Only Caddy may tell the app a visitor's address (`FORWARDED_ALLOW_IPS`, Caddy's fixed address on
the Compose network), so nobody can dodge the per-address limits by sending a made-up
`X-Forwarded-For` header. If you put a CDN such as Cloudflare in front, see the note in
`deploy/Caddyfile`.
Learners sign in with a link sent by email; until email sending is set up, the links appear in
`docker compose logs app`. The website needs no speech model: the 🎤 buttons use the
browser's own speech recognition and Talk sends what learners say to Gemini. Only Firefox, which
has no speech recognition, needs the Whisper model on the server; install it once if you want
the 🎤 buttons to work there too (website visitors can't start the download):

```bash
docker compose run --rm app python -m app.speech download
```

Lessons, reading, listening, words and the other fixed content are read aloud from recordings
made ahead of time, so the server's voice engine is only needed for Sensei, Talk and stories.
Make them on a computer with VOICEVOX installed (the engine starts by itself; it takes a while,
so `--only` can split the work), then copy `data/audio` into the server's `data` folder:

```bash
python -m app.audio --dry-run
python -m app.audio --only kana,lessons,reading,listening,pitch
python -m app.audio
```

The privacy policy and terms of use are `app/legal/privacy.md` and `app/legal/terms.md`, shown at
`#privacy` and `#terms`. Fill in every `[TO FILL: …]` before the website opens to the public:
until then both pages say they are a draft.

Every AI call is recorded with its token counts, and each learner has a daily allowance set
by their plan: free learners get a small taste of Sensei (10 replies and one story a day), Plus
learners the full fair-use allowance. To see the calls and their estimated cost:

```bash
docker compose exec app python -m app.usage --days 30
```

Until payments are built, put a learner (a beta tester, say) on Plus, back on free, or check
their plan:

```bash
docker compose exec app python -m app.membership plus someone@example.com
```

## Continuous integration

Every push to `main` and every pull request runs `.github/workflows/ci.yml` on GitHub: the tests,
the content checks and a check that `CREDITS.md` is up to date, then a build of the Docker image
with smoke tests of the website edition (sign-in required, API docs hidden, other websites'
requests refused, health check passing, a real backup and restore). A green run on `main` then
publishes the image and, once the server is set up, deploys it: `deploy/deploy.sh` on the server
switches to the new image and goes back to the previous one if it isn't healthy, and
`deploy/smoke.sh` checks the live site (docs/DEPLOY.md, section 5).

Sign-in emails are sent with Resend when `RESEND_API_KEY` is set; without it, the links are
written to the server log.

Plus is sold through Polar (`app/billing.py`): the upgrade card opens Polar's checkout, Polar's
signed webhook turns Plus on and off, and "Manage subscription" opens Polar's portal for
cancelling, renewing and the card. It stays "coming soon" until the `POLAR_*` settings are in
`.env` (docs/DEPLOY.md, section 6).

On the website the app logs one JSON line per request (no query strings, so no sign-in tokens)
and records errors, grouped by cause, in `data/errors.db`: `docker compose exec app python -m
app.errors` lists them, and `ERROR_ALERT_EMAIL` gets new ones by email. The server's journal and
the error reports keep at most 30 days, as the privacy policy says.

## Measuring Sensei's quality

`app/evals.py` asks a model fixed sets of learner messages and grades the replies: sentences to
correct (one known mistake each, or correct and to be left alone), graded by the app from
Sensei's mistake log, and grammar questions graded by the app's checks and a judge model, asked
once in the chat and once on the whiteboard. Use it to compare models, or Sensei's instructions
before and after a change:

```bash
python -m app.evals
```

`--local` measures the model in ⚙, `--model` a given one, `--suite` one set, `--no-judge` only
the app's checks. Each run is saved in `data/evals/` and compared with the last run of the same
model. A whole run is about 80 requests: more than a free Gemini key allows for Flash in a day.

The evaluation can't tell whether its own cases, grades and judge are right, or whether Sensei's
Japanese is natural: a native speaker can. `--review` makes a page of the last run for them, one
file that works offline: they mark each answer (right, something wrong, not sure), add a comment,
and send back the file of marks the page downloads. `--marks` reads it back into its run and says
where the app's grades and the judge disagreed with them:

```bash
python -m app.evals --review
```

## Project layout

```
app/
  main.py       FastAPI app
  config.py     paths and settings from the environment (.env)
  edition.py    local app or website: routes each website request to its learner's database
  security.py   local app: refuses requests from other websites
  accounts.py   website learners and sign-in sessions (data/accounts.db)
  auth_api.py   website: sign-in with an emailed link or its code (+ mailer.py, sent with Resend)
  account_api.py website: the account page (plan, other devices, download, delete the account)
  membership.py website: free and Plus plans; usage.py: AI usage and daily allowances
  limits.py     website: rate limits per learner and per network address
  welcome_api.py website: the landing page; legal_api.py the privacy policy and terms (app/legal/)
  pages.py      website: public kanji, word and grammar pages, sitemap.xml, robots.txt
  health_api.py /api/health; logs.py JSON logs; errors.py error tracking (website)
  profile.py    the learner's answers that shape Sensei (+ profile_api.py)
  chat_api.py   Sensei chat endpoints (chats, streaming replies, model settings)
  tutor.py      Sensei's instructions, built from your progress
  llm.py        OpenAI-compatible client for Gemini and Ollama
  furigana.py   kanji readings via MeCab/UniDic
  checks.py     kana vs romaji consistency check
  lessons.py    the hand-written N5 lessons (+ lessons_api.py)
  dictionary.py JMdict import and lookup
  words.py      JLPT word lists (jlpt_words.tsv) and example sentences (+ words_api.py)
  deck_api.py   saved words, mistakes and their reviews
  quiz.py       JLPT-style question generator (+ quiz_api.py)
  mock.py       timed mock tests: grammar questions, test builder and scoring (+ mock_api.py)
  missed_api.py reading and listening questions whose latest answer was wrong
  plan_api.py   today's study plan on Home
  backup_api.py daily copies of tutor.db, download and restore
  offsite.py    website: nightly encrypted off-site backups, restore drill
  billing.py    website: Plus payments with Polar (checkout, webhook, portal)
  story.py      daily stories: prompt, word check against your saved words, question check
  story_api.py  write, read, answer and save words from daily stories
  board.py      Sensei's whiteboard: board format, checks, prompt (played in the page by static/js/board.js)
  board_api.py  POST /api/board: a checked board for a question; the sample boards; saved boards
  board_samples.json  the sample boards anyone can play
  evals.py      measures Sensei: corrections, explanations and boards graded against fixed cases
  review.py     a page of a measurement for a native speaker to mark, and their marks read back
  pitch.py      pitch-accent shadowing: model melody, pitch tracking, alignment, comparison
  pitch_api.py  word pairs and lesson lines to shadow; checks a recording
  credits.py    who and what the app is built on: the Credits page and CREDITS.md (+ credits_api.py)
  talk.py       talk mode: scenarios, the spoken-conversation prompt, reply parsing
  speech.py     Whisper transcription and shadowing comparison (+ speech_api.py)
  tts.py        VOICEVOX engine control and cached speech synthesis (+ tts_api.py)
  kanji.py      kanji index from KANJIDIC2 + KanjiVG strokes (+ kanji_api.py); kanji_meanings.py
  reading.py    hand-written reading passages (+ reading_api.py)
  listening.py  hand-written listening items (+ listening_api.py)
  progress_api.py the progress dashboard
  audio.py      records every fixed sentence and word to MP3 once (python -m app.audio)
  kana_api.py   kana endpoints (groups, unlock, review, stats)
  kana.py       kana tables and answer checking
  srs.py        FSRS spaced-repetition wrapper
  db.py         SQLite schema; which database the current request uses
  static/       web UI (HTML/CSS/JS, no build step; the script in js/, 13 parts loaded in order), pages.css, the app's manifest, service worker and icons
data/           your progress database (git-ignored)
tests/          tests for the two editions (python -m unittest)
docs/           technical annex (TECHNICAL_ANNEX.md and .pdf), roadmap, DEPLOY.md, RESTORE.md, LAUNCH.md, diagrams, screenshots, build tools
deploy/         Caddyfile (HTTPS), setup-server.sh, deploy.sh (update with rollback), smoke.sh
Dockerfile, docker-compose.yml   the website on a Linux server
.github/workflows/ci.yml         tests, content checks, Docker build on every push; deploy from main
```

## Contributing

Fixes to readings, voices and content are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).
Found a security problem? Please report it privately, as [SECURITY.md](SECURITY.md) explains.

## Licence

The app is free software under the [GNU AGPL-3.0](LICENSE): you may use, change and share it,
and if you run a changed version for other people, for example as a website, you must offer
them its source code under the same licence. It is built on the work of many people and
projects; see [CREDITS.md](CREDITS.md), also shown on the app's Credits page.
