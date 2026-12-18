"""A page a native speaker can read and mark: the cases of a measurement (app/evals.py) with
Sensei's replies as the learner saw them, and for each one a mark (right, something wrong, not
sure) and a comment.

    python -m app.evals --review                     the last run, to data/evals/review-<run>.html
    python -m app.evals --review data/evals/<run>.json
    python -m app.evals --marks <the file of marks>  the reviewer's marks, read back into their run

The page is one file that works offline: send it to the reviewer, who opens it in a browser and
marks as they read (kept in that browser if they stop halfway), then sends back the file of marks
it downloads. Nothing is uploaded anywhere. What the app and the judge thought of each reply is
folded away, to be opened after marking, so it doesn't sway the reviewer.

The marks are what the evaluation can't measure itself: whether the cases are right, whether the
app's grades and the judge can be trusted, and whether Sensei's Japanese is natural.
"""

from __future__ import annotations

import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from . import evals

MARKS = ("right", "wrong", "unsure")
MAX_COMMENT = 2000
FORMAT = 1  # of the file of marks

SUITES = {
    "corrections": ("Sentences to correct",
                    "A learner wrote the sentence in bold and Sensei answered. Some sentences have a mistake, "
                    "some are correct. Is Sensei's answer right? It should find the real mistake (or leave a "
                    "correct sentence alone), its corrected Japanese should be natural, and its explanation true."),
    "explanations": ("Grammar questions",
                     "A learner asked the question in bold and Sensei answered. Is everything Sensei says about "
                     "Japanese true, and are its example sentences natural?"),
    "boards": ("Grammar questions on the whiteboard",
               "The same questions, answered on Sensei's whiteboard: the board is drawn step by step while "
               "Sensei says each step's line. Is everything on the board and in what Sensei says true and "
               "natural? (Readings, stroke order and pitch drawings come from the app, not from Sensei.)"),
}


# ---------- the items ----------

def _e(text) -> str:
    return html.escape(str(text), quote=True)


def markdown(text: str) -> str:
    """Sensei's light Markdown (bold, "- " lists, paragraphs) as HTML, everything escaped first."""
    out, items = [], []

    def close_list():
        if items:
            out.append("<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>")
            items.clear()

    for block in re.split(r"\n\s*\n", text.strip()):
        lines = []
        for line in block.splitlines():
            line = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", _e(line.strip()))
            line = re.sub(r"(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\w)", r"<em>\1</em>", line)
            if re.match(r"[-*•] ", line):
                items.append(line[2:])
            elif line:
                close_list()
                lines.append(line)
        if lines:
            out.append("<p>" + "<br>".join(lines) + "</p>")
        close_list()
    return "\n".join(out)


def board_html(drawn: dict) -> str:
    """A board as the page draws it, step by step, without the animation."""
    lines, rows, out = {}, {}, [f'<p class="board-title">{_e(drawn["title"])}</p>', "<ol class=\"steps\">"]
    for step in drawn["steps"]:
        if step["do"] == "row":
            rows.setdefault(step["table"], []).append(step["cells"])
    for step in drawn["steps"]:
        do = step["do"]
        label = f' <span class="label">{_e(step["label"])}</span>' if step.get("label") else ""
        if do == "row":
            what = f'Fills a row of the table: {" | ".join(_e(c) for c in step["cells"])}'
        elif do == "write":
            lines[step["id"]] = step["ja"]
            what = f'<span class="ja">{_e(step["ja"])}</span>' + (f'<span class="en">{_e(step["en"])}</span>'
                                                                  if step.get("en") else "")
        elif do == "note":
            what = f'Note: <span class="note">{_e(step["text"])}</span>'
        elif do == "circle":
            what = f'Circles <span class="mark-ja">{_e(step["part"])}</span> in {_e(lines.get(step["line"], "?"))}{label}'
        elif do == "arrow":
            what = (f'Arrow from <span class="mark-ja">{_e(step["from"])}</span> to '
                    f'<span class="mark-ja">{_e(step["to"])}</span> in {_e(lines.get(step["line"], "?"))}{label}')
        elif do == "table":
            body = "".join("<tr>" + "".join(f"<td>{_e(c)}</td>" for c in r) + "</tr>"
                           for r in rows.get(step["id"], []))
            what = ("Draws a table, then fills it row by row:<table><thead><tr>"
                    + "".join(f"<th>{_e(h)}</th>" for h in step["head"]) + f"</tr></thead><tbody>{body}</tbody></table>")
        elif do == "kanji":
            what = f'Draws the kanji <span class="mark-ja">{_e(step["char"])}</span> stroke by stroke (the app adds its readings)'
        else:
            what = f'Shows the pitch accent of <span class="mark-ja">{_e(step["ja"])}</span> (drawn by the app)'
        say = f'<div class="say">Sensei says: {_e(step["say"])}</div>' if step.get("say") else ""
        out.append(f"<li><div>{what}</div>{say}</li>")
    return "\n".join(out + ["</ol>"])


def _verdict(entry: dict) -> list[str]:
    """What the judge thought, in words."""
    verdict = entry.get("judge") or {}
    if "points" not in verdict:
        return ["The judge didn't read it."]
    made = sum(verdict["points"])
    lines = [f"The judge found {'nothing false' if not verdict['errors'] else 'something false'}; "
             f"{made} of {len(verdict['points'])} expected points made."]
    return lines + [f"Judge: {e}" for e in verdict["errors"]]


_RESULT = {"caught": "found the mistake and saved it to the learner's reviews",
           "unlogged": "fixed the mistake in the reply, but didn't save it to the reviews",
           "missed": "didn't fix the mistake", "left alone": "left the correct sentence alone",
           "false alarm": "'corrected' a sentence that was already correct"}


def items(result: dict) -> list[dict]:
    """Every answered case of a run: {"key", "suite", "id", "asked", "answer", "expected", "app"},
    the last four in HTML."""
    corrections = {c[0]: c for c in evals.CORRECTIONS}
    explanations = {c[0]: c for c in evals.EXPLANATIONS}
    out = []
    for entry in result["results"].get("corrections", []):
        if entry.get("result") == "failed" or entry["id"] not in corrections:
            continue
        visible, logged, _ = evals.seen(entry["reply"])
        expect = corrections[entry["id"]][2]
        saved = "".join(f"<li>{_e(i.get('wrong'))} → {_e(i.get('correct'))}"
                        + (f" ({_e(i.get('note'))})" if i.get("note") else "") + "</li>" for i in logged)
        answer = markdown(visible) + (f'<div class="saved">Saved to the learner\'s reviews:<ul>{saved}</ul></div>'
                                      if saved else "")
        expected = ("The app expects the sentence to be correct, to be left alone." if expect is None else
                    "The app expects the fix " + " or ".join(f"「{_e(e)}」" for e in expect) + ".")
        app = [f"The app's grade: Sensei {_RESULT.get(entry['result'], entry['result'])}."] + entry.get("problems", [])
        out.append({"key": f"corrections/{entry['id']}", "suite": "corrections", "id": entry["id"],
                    "asked": _e(entry["message"]), "answer": answer, "expected": expected,
                    "app": "".join(f"<li>{_e(a)}</li>" for a in app)})
    for suite in ("explanations", "boards"):
        for entry in result["results"].get(suite, []):
            if "failed" in entry or entry["id"] not in explanations:
                continue
            if suite == "boards" and not entry.get("board"):
                continue  # nothing was drawn: nothing to read
            _id, question, points, wrong = explanations[entry["id"]]
            answer = markdown(evals.seen(entry["reply"])[0]) if suite == "explanations" else board_html(entry["board"])
            expected = ("Points a right answer makes:<ul>" + "".join(f"<li>{_e(p)}</li>" for p in points)
                        + "</ul>Mistakes a wrong answer makes:<ul>" + "".join(f"<li>{_e(w)}</li>" for w in wrong) + "</ul>")
            app = entry.get("problems", []) + _verdict(entry)
            out.append({"key": f"{suite}/{entry['id']}", "suite": suite, "id": entry["id"], "asked": _e(question),
                        "answer": answer, "expected": expected, "app": "".join(f"<li>{_e(a)}</li>" for a in app)})
    return out


# ---------- the page ----------

def page(result: dict, run_name: str) -> str:
    listed = items(result)
    sections = []
    for suite, (title, intro) in SUITES.items():
        cards = [i for i in listed if i["suite"] == suite]
        if not cards:
            continue
        body = []
        for n, item in enumerate(cards, start=1):
            key = _e(item["key"])
            choices = "".join(
                f'<label class="choice {m}"><input type="radio" name="{key}" value="{m}"> {label}</label>'
                for m, label in (("right", 'Right <span lang="ja">正しい</span>'),
                                 ("wrong", 'Something wrong <span lang="ja">間違いがある</span>'),
                                 ("unsure", 'Not sure <span lang="ja">わからない</span>')))
            body.append(f"""
<article class="card" data-key="{key}">
  <p class="num">{n} of {len(cards)}</p>
  <p class="asked" lang="ja">{item["asked"]}</p>
  <div class="answer">{item["answer"]}</div>
  <fieldset class="choices"><legend>Is Sensei's answer right?</legend>{choices}</fieldset>
  <label class="comment">What is wrong, or how would you say it? <span lang="ja">コメント</span>
    <textarea name="{key}" rows="2" maxlength="{MAX_COMMENT}"></textarea></label>
  <details><summary>What the app and the judge thought (open after marking)</summary>
    <div>{item["expected"]}</div><ul>{item["app"]}</ul></details>
</article>""")
        sections.append(f'<section><h2>{_e(title)}</h2><p class="intro">{_e(intro)}</p>{"".join(body)}</section>')
    data = json.dumps({"format": FORMAT, "run": run_name, "keys": [i["key"] for i in listed]})
    return _PAGE.format(model=_e(result["model"]), when=_e(result["at"][:10]), count=len(listed),
                        sections="\n".join(sections), data=data.replace("</", "<\\/"))


def write(run: Path) -> Path:
    """The review page of a saved run, next to it."""
    result = json.loads(run.read_text(encoding="utf-8"))
    path = run.with_name(f"review-{run.stem}.html")
    path.write_text(page(result, run.name), encoding="utf-8")
    return path


def last_run() -> Path | None:
    runs = evals.saved_runs()
    return runs[-1] if runs else None


# ---------- the marks, read back ----------

def read_marks(data: dict) -> tuple[Path, dict]:
    """The run a file of marks belongs to, and the marks made safe:
    {"reviewer", "marked_at", "marks": {key: {"mark", "comment"}}}. ValueError when it isn't one."""
    if not isinstance(data, dict) or data.get("format") != FORMAT or not isinstance(data.get("marks"), dict):
        raise ValueError("this isn't a file of marks from a Kotozuki review page")
    name = str(data.get("run", ""))
    run = next((p for p in evals.saved_runs() if p.name == name), None)
    if run is None:
        raise ValueError(f"the run {name!r} isn't in {evals.folder()}")
    keys = {i["key"] for i in items(json.loads(run.read_text(encoding="utf-8")))}
    marks = {}
    for key, value in data["marks"].items():
        if key not in keys or not isinstance(value, dict):
            continue
        mark = value.get("mark") if value.get("mark") in MARKS else None
        comment = str(value.get("comment") or "").strip()[:MAX_COMMENT]
        if mark or comment:
            marks[key] = {"mark": mark, "comment": comment}
    return run, {"reviewer": str(data.get("reviewer") or "").strip()[:100],
                 "marked_at": str(data.get("marked_at") or "")[:40], "marks": marks}


def compare(result: dict, review: dict) -> dict:
    """The reviewer's marks against the app's grades (corrections) and the judge (explanations,
    boards), per suite: {"total", "marked", "right", "wrong", "unsure", "compared", "agree",
    "too_kind": [keys], "too_harsh": [keys]}. Too kind: passed a reply the reviewer found wrong;
    too harsh: failed one the reviewer found right."""
    out = {}
    for item in items(result):
        suite, mark = item["suite"], review["marks"].get(item["key"], {}).get("mark")
        s = out.setdefault(suite, {"total": 0, "marked": 0, "right": 0, "wrong": 0, "unsure": 0, "compared": 0,
                                   "agree": 0, "too_kind": [], "too_harsh": []})
        s["total"] += 1
        if not mark:
            continue
        s["marked"] += 1
        s[mark] += 1
        entry = next(e for e in result["results"][suite] if e["id"] == item["id"])
        if suite == "corrections":
            passed = entry["result"] in ("caught", "left alone")
        elif "points" in (entry.get("judge") or {}):
            passed = not entry["judge"]["errors"]
        else:
            continue
        if mark == "unsure":
            continue
        s["compared"] += 1
        if passed == (mark == "right"):
            s["agree"] += 1
        else:
            s["too_kind" if passed else "too_harsh"].append(item["key"])
    return out


def apply(data: dict) -> tuple[Path, dict]:
    """A file of marks saved into its run (replacing an earlier review of it)."""
    run, review = read_marks(data)
    result = json.loads(run.read_text(encoding="utf-8"))
    result["review"] = review | {"read_back": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                                 "summary": compare(result, review)}
    run.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    return run, result


def report(result: dict) -> str:
    review = result["review"]
    lines = [f"Native-speaker review of {result['provider']}/{result['model']} ({result['at'][:10]})"
             + (f", by {review['reviewer']}" if review["reviewer"] else "")]
    graders = {"corrections": "the app's grade", "explanations": "the judge", "boards": "the judge"}
    for suite, s in review["summary"].items():
        lines += ["", f"{SUITES[suite][0]}: {s['marked']} of {s['total']} marked",
                  f"  right: {s['right']}, something wrong: {s['wrong']}, not sure: {s['unsure']}"]
        if s["compared"]:
            lines.append(f"  {graders[suite]} agreed with the reviewer: {s['agree']} of {s['compared']}")
        lines += [f"    passed by {graders[suite]}, wrong to the reviewer: {k}" for k in s["too_kind"]]
        lines += [f"    failed by {graders[suite]}, right to the reviewer: {k}" for k in s["too_harsh"]]
    comments = [(k, m["comment"]) for k, m in review["marks"].items() if m["comment"]]
    if comments:
        lines += ["", "Comments:"] + [f"  {k}: {c}" for k, c in comments]
    return "\n".join(lines)


_PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kotozuki review</title>
<style>
:root {{
  --bg: #f7f5f0; --card: #ffffff; --ink: #1f1d2b; --muted: #6b6878; --line: #e3dfd6;
  --accent: #5b4bb7; --on-accent: #ffffff; --right: #2f7d4f; --wrong: #b3412f; --unsure: #8a6d1f; --soft: #f0edf9;
}}
@media (prefers-color-scheme: dark) {{
  :root {{ --bg: #16151d; --card: #201f2a; --ink: #ecebf2; --muted: #a29fb2; --line: #34323f;
          --accent: #a99cf0; --on-accent: #16151d; --right: #6cc792; --wrong: #f08a76; --unsure: #e2c26b;
          --soft: #2a2838; }}
}}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: var(--bg); color: var(--ink);
       font: 16px/1.6 system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", sans-serif; }}
header {{ background: var(--card); border-bottom: 1px solid var(--line);
         padding: 10px 16px; display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; }}
header h1 {{ font-size: 17px; margin: 0; flex: 1 1 auto; }}
@media (min-width: 600px) {{ header {{ position: sticky; top: 0; z-index: 1; }} }}
.progress {{ color: var(--muted); font-size: 14px; }}
header input {{ font: inherit; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px;
               background: var(--bg); color: var(--ink); width: 12em; max-width: 100%; }}
button {{ font: inherit; font-weight: 600; padding: 7px 14px; border-radius: 8px; border: 0; cursor: pointer;
         background: var(--accent); color: var(--on-accent); }}
main {{ max-width: 760px; margin: 0 auto; padding: 16px; }}
.lead {{ color: var(--muted); }}
.warning {{ border: 1px solid var(--wrong); color: var(--wrong); border-radius: 8px; padding: 8px 12px; }}
h2 {{ font-size: 20px; margin: 32px 0 4px; }}
.intro {{ color: var(--muted); margin-top: 0; }}
.card {{ background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 16px; margin: 14px 0; }}
.card.done {{ border-color: var(--accent); }}
.num {{ color: var(--muted); font-size: 13px; margin: 0; }}
.asked {{ font-size: 21px; font-weight: 700; margin: 4px 0 12px; overflow-wrap: anywhere; }}
.answer {{ border-left: 3px solid var(--line); padding-left: 12px; overflow-wrap: anywhere; }}
.answer p {{ margin: 0 0 10px; }}
.saved {{ background: var(--soft); border-radius: 8px; padding: 8px 12px; font-size: 15px; }}
.saved ul, details ul {{ margin: 4px 0; padding-left: 20px; }}
.board-title {{ font-weight: 700; }}
.steps {{ padding-left: 22px; }}
.steps li {{ margin-bottom: 10px; }}
.ja {{ display: block; font-size: 22px; }}
.en, .say, .label {{ color: var(--muted); }}
.en {{ display: block; }}
.say {{ font-size: 15px; }}
.label::before {{ content: "— "; }}
.mark-ja {{ font-size: 19px; font-weight: 700; }}
table {{ border-collapse: collapse; margin: 6px 0; display: block; overflow-x: auto; }}
th, td {{ border: 1px solid var(--line); padding: 4px 10px; text-align: left; }}
fieldset {{ border: 0; padding: 0; margin: 14px 0 8px; display: flex; flex-wrap: wrap; gap: 8px; }}
legend {{ font-weight: 600; margin-bottom: 6px; }}
.choice {{ border: 1px solid var(--line); border-radius: 999px; padding: 6px 14px; cursor: pointer; }}
.choice input {{ accent-color: var(--accent); }}
.choice.right:has(input:checked) {{ border-color: var(--right); color: var(--right); }}
.choice.wrong:has(input:checked) {{ border-color: var(--wrong); color: var(--wrong); }}
.choice.unsure:has(input:checked) {{ border-color: var(--unsure); color: var(--unsure); }}
.comment {{ display: block; font-size: 15px; color: var(--muted); }}
textarea {{ display: block; width: 100%; margin-top: 4px; font: inherit; color: var(--ink); background: var(--bg);
           border: 1px solid var(--line); border-radius: 8px; padding: 8px; resize: vertical; }}
details {{ margin-top: 10px; font-size: 15px; color: var(--muted); }}
summary {{ cursor: pointer; }}
footer {{ max-width: 760px; margin: 0 auto; padding: 8px 16px 40px; color: var(--muted); font-size: 14px; }}
</style>
</head>
<body>
<header>
  <h1>Kotozuki · Sensei review</h1>
  <span class="progress" id="progress"></span>
  <input id="reviewer" placeholder="Your name (optional)" maxlength="100" aria-label="Your name">
  <button class="download" type="button">Download my marks</button>
</header>
<main>
  <p class="warning" id="not-kept" hidden>This browser can't keep your marks if you close the page: download them
  before closing it.</p>
  <p class="lead">Thank you for reading! Sensei is the AI teacher in Kotozuki, an app for learners of Japanese
  around JLPT N5. Below are {count} answers it gave ({model}, {when}). For each one, mark whether it is right
  and, if not, say what is wrong. Your marks stay in this browser until you download them, so you can stop and
  come back. When you're done, press <b>Download my marks</b> and send the file back.</p>
  <p class="lead" lang="ja">日本語学習アプリの AI 先生の答えです。正しいかどうかを選んで、間違いがあればコメントに書いてください。
  最後に「Download my marks」を押して、ダウンロードしたファイルを送ってください。</p>
{sections}
</main>
<footer><p><button class="download" type="button">Download my marks</button></p>Made by Kotozuki's evaluation (python -m app.evals --review). Nothing on this page is sent anywhere.</footer>
<script type="application/json" id="review-data">{data}</script>
<script>
(() => {{
  const data = JSON.parse(document.getElementById("review-data").textContent);
  const store = "kotozuki-review:" + data.run;
  let saved = {{}};
  try {{ saved = JSON.parse(localStorage.getItem(store) || "{{}}") || {{}}; }} catch {{ saved = {{}}; }}
  saved.marks = saved.marks || {{}};
  const reviewer = document.getElementById("reviewer");
  reviewer.value = saved.reviewer || "";

  let kept = true;
  function keep() {{
    try {{ localStorage.setItem(store, JSON.stringify(saved)); }} catch {{ kept = false; }}
  }}
  keep();
  if (!kept) {{  // a private window or blocked storage: marks last only while the page is open
    document.getElementById("not-kept").hidden = false;
    addEventListener("beforeunload", e => {{ if (Object.keys(saved.marks).length) e.preventDefault(); }});
  }}
  function progress() {{
    const marked = data.keys.filter(k => saved.marks[k] && saved.marks[k].mark).length;
    document.getElementById("progress").textContent = marked + " of " + data.keys.length + " marked";
  }}
  for (const card of document.querySelectorAll(".card")) {{
    const key = card.dataset.key;
    const mark = saved.marks[key] || {{}};
    for (const radio of card.querySelectorAll("input[type=radio]")) {{
      radio.checked = radio.value === mark.mark;
      radio.addEventListener("change", () => {{
        saved.marks[key] = {{ ...saved.marks[key], mark: radio.value }};
        card.classList.add("done"); keep(); progress();
      }});
    }}
    const text = card.querySelector("textarea");
    text.value = mark.comment || "";
    text.addEventListener("input", () => {{ saved.marks[key] = {{ ...saved.marks[key], comment: text.value }}; keep(); }});
    if (mark.mark) card.classList.add("done");
  }}
  reviewer.addEventListener("input", () => {{ saved.reviewer = reviewer.value; keep(); }});
  function download() {{
    const file = {{ format: data.format, run: data.run, reviewer: reviewer.value.trim(),
                   marked_at: new Date().toISOString(), marks: saved.marks }};
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], {{ type: "application/json" }}));
    link.download = "kotozuki-marks-" + data.run;
    document.body.append(link); link.click(); link.remove();
  }}
  for (const button of document.querySelectorAll(".download")) button.addEventListener("click", download);
  progress();
}})();
</script>
</body>
</html>
"""
