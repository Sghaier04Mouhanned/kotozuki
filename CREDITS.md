# Credits

Kotozuki is free software under the GNU AGPL-3.0 (see [LICENSE](LICENSE)). It is built on the work of the people and projects below. Thank you to all of them.

## Voices

Each VOICEVOX character's voice has its own terms, and they ask to be credited like this:

VOICEVOX:四国めたん、VOICEVOX:九州そら、VOICEVOX:春日部つむぎ、VOICEVOX:玄野武宏、VOICEVOX:青山龍星, and VOICEVOX:(character name) for the voice picked in Sensei's ⚙ settings.

- [VOICEVOX](https://voicevox.hiroshiba.jp/) by Hiroshiba and the VOICEVOX contributors: reads lessons, listening items and Sensei's replies aloud. Licence: engine LGPL-3.0; voices under each character's terms.
- [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad: Sensei's English on the whiteboard. Licence: Apache-2.0.
- [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) by thewh1teagle: runs Kokoro on your own computer. Licence: MIT.
- [eSpeak NG](https://github.com/espeak-ng/espeak-ng) by the eSpeak NG contributors: turns English text into sounds for Kokoro. Licence: GPL-3.0.
- [phonemizer](https://github.com/bootphon/phonemizer) by Mathieu Bernard and contributors: connects eSpeak NG to Kokoro. Licence: GPL-3.0.

## Dictionary and study data

The app's cleaned JLPT word list (app/jlpt_words.tsv) combines the lists below with JMdict and is shared under CC BY-SA 4.0.

- [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project) by the Electronic Dictionary Research and Development Group (EDRDG): word lookups, readings and meanings. Licence: CC BY-SA 4.0.
- [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) by EDRDG: kanji readings, meanings and stroke counts. Licence: CC BY-SA 4.0.
- [KanjiVG](https://kanjivg.tagaini.net/) by Ulrich Apel and contributors: kanji and kana stroke order. Licence: CC BY-SA 3.0.
- [JLPT vocabulary lists](http://www.tanos.co.uk/jlpt/) by Jonathan Waller (tanos.co.uk): the N5–N1 word lists. Licence: CC BY.
- [open-anki-jlpt-decks](https://github.com/jamsinclair/open-anki-jlpt-decks) by jamsinclair: the word lists in a machine-readable form. Licence: MIT.

## Speech and Japanese text

- [Whisper](https://github.com/openai/whisper) by OpenAI: speech recognition for the 🎤 buttons and Talk. Licence: MIT.
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper) by SYSTRAN: runs Whisper on your own computer. Licence: MIT.
- [fugashi](https://github.com/polm/fugashi) by Paul O'Leary McCann: splits Japanese into words for furigana, romaji and word checks. Licence: MIT.
- [UniDic (unidic-lite)](https://github.com/polm/unidic-lite) by NINJAL, packaged by Paul O'Leary McCann: the dictionary behind fugashi. Licence: BSD.
- [FSRS](https://github.com/open-spaced-repetition/py-fsrs) by Open Spaced Repetition: schedules your reviews. Licence: MIT.

## AI models

- [Google Gemini](https://ai.google.dev/gemini-api/terms) by Google: Sensei and daily stories, when Gemini is chosen. Licence: Gemini API terms.
- [Ollama](https://ollama.com) by Ollama: runs local models on your own computer. Licence: MIT; each model has its own licence.

## Software

- [FastAPI](https://fastapi.tiangolo.com) by Sebastián Ramírez: the web framework. Licence: MIT.
- [Uvicorn](https://www.uvicorn.org) by Encode: the web server. Licence: BSD-3-Clause.
- [HTTPX](https://www.python-httpx.org) by Encode: talks to the AI and voice engines. Licence: BSD-3-Clause.
- [NumPy](https://numpy.org) by the NumPy developers: pitch tracking and audio maths. Licence: BSD-3-Clause.
- [PyAV](https://github.com/PyAV-Org/PyAV) by the PyAV contributors: decodes recordings (it includes FFmpeg, LGPL). Licence: BSD-3-Clause.
- [python-multipart](https://github.com/Kludex/python-multipart) by Andrew Dunham and Marcelo Trylesinski: reads uploaded recordings. Licence: Apache-2.0.
- [python-dotenv](https://github.com/theskumar/python-dotenv) by Saurabh Kumar and contributors: reads settings from .env. Licence: BSD-3-Clause.

## Fonts

Served by the app itself, each with its licence (app/static/fonts).

- [Klee One](https://fonts.google.com/specimen/Klee+One) by Fontworks: the Japanese you learn. Licence: SIL Open Font License 1.1.
- [Caveat](https://fonts.google.com/specimen/Caveat) by Impallari Type: handwriting on Sensei's whiteboard. Licence: SIL Open Font License 1.1.
- [Zen Kaku Gothic New](https://fonts.google.com/specimen/Zen+Kaku+Gothic+New) by Yoshimichi Ohira: the interface. Licence: SIL Open Font License 1.1.
- [Shippori Mincho](https://fonts.google.com/specimen/Shippori+Mincho) by FONTDASU: headings. Licence: SIL Open Font License 1.1.

This file is written by `python -m app.credits` from app/credits.py, which also feeds the app's Credits page.
