# Contributing

Thank you for helping. The most useful contributions are often small:

- **Wrong Japanese**: a reading, furigana, translation or example that is wrong or unnatural
- **Wrong voice**: VOICEVOX reading a word the wrong way (雨が降りました said as おりました)
- **Bugs**: something broken, with the steps to see it and your browser
- **Security problems**: never in a public issue; report them privately as [SECURITY.md](SECURITY.md) explains
- **Content**: new lessons, reading passages, listening items or grammar questions

For a small fix, open a pull request directly. For anything bigger (a new feature, a new kind
of content, a new dependency), open an issue first so we can agree on it before you spend time.

## Set up

Follow [Setup](README.md#setup) and [Run it](README.md#run-it) in the README. You can work on
most of the app without the optional downloads: lessons, quizzes and reviews run with only
`pip install -r requirements.txt`. Word lookups need JMdict, kanji pages need KANJIDIC2 and
KanjiVG, voices need VOICEVOX, and Sensei needs a Gemini key or Ollama.

Set `TUTOR_DB_PATH` to try things on a scratch database without touching your own progress:

```bash
TUTOR_DB_PATH=data/scratch.db uvicorn app.main:app --reload --port 8001
```

## Checks

The study content is written by hand and checked by code. Run the checks for what you changed:

| You changed | Run |
|---|---|
| lessons | `python -m app.lessons` |
| reading passages | `python -m app.reading` (add `--readings` to print the furigana) |
| listening items | `python -m app.listening` (add `--readings` to print the furigana) |
| mock-test grammar questions | `python -m app.mock` (add `--readings` to print the furigana) |
| the JLPT word list | `python -m app.words` |
| pitch-accent analysis | `python -m app.pitch` (needs the VOICEVOX engine running) |
| the credits list | `python -m app.credits` (rewrites CREDITS.md) |
| anything that reads or writes progress | `python -m unittest` |

GitHub runs the tests, the content checks and a Docker build on every push and pull request
(`.github/workflows/ci.yml`); a pull request needs a green run.

The app runs as the local app or as the website (see [Local app and website](README.md#local-app-and-website)).
Code that stores progress must use `connect()` from `app/db.py`, which opens the right
learner's database; never open a database file directly. A setting that only makes sense on
your own computer gets `dependencies=[Depends(local_only)]` from `app/edition.py`.

## Japanese content

- **JLPT first.** Content follows the JLPT levels (N5 to N1). Use polite です/ます forms first,
  as textbooks do, and everyday situations: shops, stations, school, friends, travel.
- **Never trust an AI for facts.** Readings, meanings and grammar notes must come from a
  dictionary or a reliable textbook, not from a chatbot.
- **Proofread the readings.** The furigana comes from a word analyser that sometimes guesses
  wrong. Print it with `--readings` and read every line. If a word is misread, add a rule to
  `app/furigana.py` or reword the sentence.
- **Listen to new sentences.** VOICEVOX sometimes says a word the wrong way. Fix it with a
  rewrite in `_SAY_FIXES` in `app/tts.py`, or reword the sentence.
- **Keep a word's level honest.** Use vocabulary and kanji at or below the level of the lesson
  or passage, and gloss anything above it.

## Code

- Match the surrounding code: its naming, comment style and idioms.
- The web page is plain HTML, CSS and JavaScript with no build step and no framework. Please
  keep it that way.
- Add a dependency only when it saves a lot of code, and say why in the pull request.
- Comments explain *why*, not *what*.
- Everything should keep working without the optional parts (no VOICEVOX, no Whisper, no AI).
- Test on a phone-sized screen (375 px wide) as well as a desktop one.

## Never commit

- `.env` or any API key, token or password
- anything in `data/` (your progress database, downloaded dictionaries, voices and models)

## Pull requests

- One topic per pull request, with a short summary of what changed and why.
- Commit messages start with a verb: "Fix the reading of 一日 after 来月".
- Include a screenshot when you change something on screen.

## Licence

By sending a contribution, you agree that it is licensed under the project's licence,
the [GNU AGPL-3.0](LICENSE), and that you have the right to submit it. Data files keep their
own licences (see [CREDITS.md](CREDITS.md)).

## Be kind

Everyone here is learning, Japanese or code. Be patient and friendly in issues and reviews.
