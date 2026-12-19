"""Who and what the app is built on, with each licence. One list feeds both the Credits page
(GET /api/credits) and CREDITS.md in the repository:

    python -m app.credits        # rewrite CREDITS.md after changing the list below
"""

from __future__ import annotations

from . import listening, tts
from .config import ROOT

LICENCE = {"name": "GNU AGPL-3.0", "url": "https://www.gnu.org/licenses/agpl-3.0.html"}
SOURCE = "https://github.com/Sghaier04Mouhanned/kotozuki"
INTRO = ("Kotozuki is free software under the GNU AGPL-3.0. It is built on the work of the people "
         "and projects below. Thank you to all of them.")


def _item(name: str, by: str, use: str, licence: str, url: str) -> dict:
    return {"name": name, "by": by, "use": use, "licence": licence, "url": url}


SECTIONS: list[dict] = [
    {"title": "Voices", "voices": True,
     "note": "Each VOICEVOX character's voice has its own terms, and they ask to be credited like this:",
     "items": [
         _item("VOICEVOX", "Hiroshiba and the VOICEVOX contributors",
               "reads lessons, listening items and Sensei's replies aloud",
               "engine LGPL-3.0; voices under each character's terms", "https://voicevox.hiroshiba.jp/"),
         _item("Kokoro-82M", "hexgrad", "Sensei's English on the whiteboard", "Apache-2.0",
               "https://huggingface.co/hexgrad/Kokoro-82M"),
         _item("kokoro-onnx", "thewh1teagle", "runs Kokoro on your own computer", "MIT",
               "https://github.com/thewh1teagle/kokoro-onnx"),
         _item("eSpeak NG", "the eSpeak NG contributors", "turns English text into sounds for Kokoro", "GPL-3.0",
               "https://github.com/espeak-ng/espeak-ng"),
         _item("phonemizer", "Mathieu Bernard and contributors", "connects eSpeak NG to Kokoro", "GPL-3.0",
               "https://github.com/bootphon/phonemizer"),
     ]},
    {"title": "Dictionary and study data",
     "note": "The app's cleaned JLPT word list (app/jlpt_words.tsv) combines the lists below with JMdict "
             "and is shared under CC BY-SA 4.0.",
     "items": [
         _item("JMdict", "the Electronic Dictionary Research and Development Group (EDRDG)",
               "word lookups, readings and meanings", "CC BY-SA 4.0",
               "https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project"),
         _item("KANJIDIC2", "EDRDG", "kanji readings, meanings and stroke counts", "CC BY-SA 4.0",
               "https://www.edrdg.org/wiki/index.php/KANJIDIC_Project"),
         _item("KanjiVG", "Ulrich Apel and contributors", "kanji and kana stroke order", "CC BY-SA 3.0",
               "https://kanjivg.tagaini.net/"),
         _item("JLPT vocabulary lists", "Jonathan Waller (tanos.co.uk)", "the N5–N1 word lists", "CC BY",
               "http://www.tanos.co.uk/jlpt/"),
         _item("open-anki-jlpt-decks", "jamsinclair", "the word lists in a machine-readable form", "MIT",
               "https://github.com/jamsinclair/open-anki-jlpt-decks"),
     ]},
    {"title": "Speech and Japanese text",
     "items": [
         _item("Whisper", "OpenAI", "speech recognition for the 🎤 buttons and Talk", "MIT",
               "https://github.com/openai/whisper"),
         _item("faster-whisper", "SYSTRAN", "runs Whisper on your own computer", "MIT",
               "https://github.com/SYSTRAN/faster-whisper"),
         _item("fugashi", "Paul O'Leary McCann", "splits Japanese into words for furigana, romaji and word checks",
               "MIT", "https://github.com/polm/fugashi"),
         _item("UniDic (unidic-lite)", "NINJAL, packaged by Paul O'Leary McCann", "the dictionary behind fugashi",
               "BSD", "https://github.com/polm/unidic-lite"),
         _item("FSRS", "Open Spaced Repetition", "schedules your reviews", "MIT",
               "https://github.com/open-spaced-repetition/py-fsrs"),
     ]},
    {"title": "AI models",
     "items": [
         _item("Google Gemini", "Google", "Sensei and daily stories, when Gemini is chosen", "Gemini API terms",
               "https://ai.google.dev/gemini-api/terms"),
         _item("Ollama", "Ollama", "runs local models on your own computer", "MIT; each model has its own licence",
               "https://ollama.com"),
     ]},
    {"title": "Software",
     "items": [
         _item("FastAPI", "Sebastián Ramírez", "the web framework", "MIT", "https://fastapi.tiangolo.com"),
         _item("Uvicorn", "Encode", "the web server", "BSD-3-Clause", "https://www.uvicorn.org"),
         _item("HTTPX", "Encode", "talks to the AI and voice engines", "BSD-3-Clause", "https://www.python-httpx.org"),
         _item("NumPy", "the NumPy developers", "pitch tracking and audio maths", "BSD-3-Clause", "https://numpy.org"),
         _item("PyAV", "the PyAV contributors", "decodes recordings (it includes FFmpeg, LGPL)", "BSD-3-Clause",
               "https://github.com/PyAV-Org/PyAV"),
         _item("python-multipart", "Andrew Dunham and Marcelo Trylesinski", "reads uploaded recordings", "Apache-2.0",
               "https://github.com/Kludex/python-multipart"),
         _item("python-dotenv", "Saurabh Kumar and contributors", "reads settings from .env", "BSD-3-Clause",
               "https://github.com/theskumar/python-dotenv"),
     ]},
    {"title": "Fonts", "note": "Served by the app itself, each with its licence (app/static/fonts).",
     "items": [
         _item("Klee One", "Fontworks", "the Japanese you learn", "SIL Open Font License 1.1",
               "https://fonts.google.com/specimen/Klee+One"),
         _item("Caveat", "Impallari Type", "handwriting on Sensei's whiteboard", "SIL Open Font License 1.1",
               "https://fonts.google.com/specimen/Caveat"),
         _item("Zen Kaku Gothic New", "Yoshimichi Ohira", "the interface", "SIL Open Font License 1.1",
               "https://fonts.google.com/specimen/Zen+Kaku+Gothic+New"),
         _item("Shippori Mincho", "FONTDASU", "headings", "SIL Open Font License 1.1",
               "https://fonts.google.com/specimen/Shippori+Mincho"),
     ]},
]


def voice_names(selected: str | None = None) -> list[str]:
    """The VOICEVOX characters the app speaks with: the default voice, the listening voices and the
    voice picked in settings."""
    names = [tts.DEFAULT_SPEAKER_NAME, *(name for name, _style in listening.VOICES.values())]
    if selected:
        names.append(selected)
    return list(dict.fromkeys(names))


def markdown() -> str:
    lines = ["# Credits", "", INTRO.replace("free software under the GNU AGPL-3.0",
                                            "free software under the GNU AGPL-3.0 (see [LICENSE](LICENSE))"), ""]
    for section in SECTIONS:
        lines += [f"## {section['title']}", ""]
        if section.get("note"):
            lines += [section["note"], ""]
        if section.get("voices"):
            lines += ["、".join(f"VOICEVOX:{name}" for name in voice_names())
                      + ", and VOICEVOX:(character name) for the voice picked in Sensei's ⚙ settings.", ""]
        for item in section["items"]:
            lines.append(f"- [{item['name']}]({item['url']}) by {item['by']}: {item['use']}. Licence: {item['licence']}.")
        lines.append("")
    lines.append("This file is written by `python -m app.credits` from app/credits.py, "
                 "which also feeds the app's Credits page.")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    path = ROOT / "CREDITS.md"
    path.write_text(markdown(), encoding="utf-8", newline="\n")
    print(f"wrote {path}")
