"""Build docs/TECHNICAL_ANNEX.pdf and docs/diagrams/ from docs/TECHNICAL_ANNEX.md.

    python docs/tools/build_annex.py

Needs Python-Markdown and PyMuPDF (pip install markdown pymupdf), Node.js 22+ and Microsoft Edge or
Google Chrome (set BROWSER if it isn't found). The diagrams are drawn by mermaid.js, loaded from
cdn.jsdelivr.net, so a build needs an internet connection.

Steps: refresh the Markdown's table of contents; export each diagram's source (.mmd); turn the
Markdown into HTML; print it with the browser; read where every heading and figure landed; print
again with those page numbers in the table of contents; then add the running header and footer,
the bookmarks and the metadata. The rendered diagrams are saved next to their sources (.svg).
"""

from __future__ import annotations

import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import fitz  # PyMuPDF
import markdown

DOCS = Path(__file__).resolve().parent.parent
SOURCE = DOCS / "TECHNICAL_ANNEX.md"
OUTPUT = DOCS / "TECHNICAL_ANNEX.pdf"
DIAGRAMS = DOCS / "diagrams"
PRINTER = Path(__file__).with_name("print_pdf.mjs")
LOGO = DOCS.parent / "app" / "static" / "logo.svg"
MERMAID = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js"

HEADER_LEFT = "Kotozuki · Technical Annex"  # Latin-1 only: the header font has no em dash
HEADER_RIGHT = "Technical Architecture Specification"
FOOTER_LEFT = "Version 1.1 · 5 December 2026 · Code baseline c87b96b + security fixes"

CAPTION = re.compile(r"^\*(Figure|Table) (\d+) — (.+?)\*$")
HEADING = re.compile(r"^(#{2,4}) (.+?)\s*$")


# ---------- the Markdown ----------

def plain(text: str) -> str:
    """Heading text as GitHub shows it: no Markdown markers or HTML."""
    text = re.sub(r"<[^>]+>", "", text)
    return html.unescape(text.replace("`", "").replace("**", "").replace("*", "")).strip()


def slugger():
    """GitHub's anchor ids: lower case, punctuation dropped, spaces to hyphens, -1 -2 for repeats."""
    seen: set[str] = set()

    def slug(text: str) -> str:
        base = re.sub(r"[^\w\- ]", "", plain(text).lower()).replace(" ", "-")
        s, n = base, 1
        while s in seen:
            s, n = f"{base}-{n}", n + 1
        seen.add(s)
        return s
    return slug


def blocks(md: str) -> tuple[str, str, str]:
    """Split the Markdown into cover, table-of-contents block and body."""
    cover = re.search(r"<!-- cover -->\n(.*?)<!-- /cover -->\n", md, re.S)
    body = md[cover.end():]
    toc = (re.search(r"<!-- toc -->.*?<!-- /toc -->\n", body, re.S) if "<!-- /toc -->" in body
           else re.search(r"<!-- toc -->\n", body))
    if toc is None:
        raise SystemExit("TECHNICAL_ANNEX.md needs a <!-- toc --> marker")
    return cover.group(1), toc.group(0), body[:toc.start()] + "<!-- toc -->\n" + body[toc.end():]


def headings(body: str) -> list[tuple[int, str, str]]:
    """(level, text, id) of every ## to #### heading outside code blocks."""
    slug, out, fence = slugger(), [], False
    for line in body.splitlines():
        if line.startswith("```"):
            fence = not fence
        elif not fence and (m := HEADING.match(line)):
            out.append((len(m.group(1)), plain(m.group(2)), slug(m.group(2))))
    return out


def figures(body: str) -> list[tuple[int, str, str]]:
    """(number, title, mermaid source) of every diagram, from the caption line before it."""
    found, caption = [], None
    for m in re.finditer(r"^\*Figure (\d+) — (.+?)\*$|^```mermaid\n(.*?)^```", body, re.M | re.S):
        if m.group(1):
            caption = (int(m.group(1)), m.group(2).rstrip("."))
        elif caption:
            found.append((*caption, m.group(3)))
            caption = None
    return found


def toc_markdown(heads: list[tuple[int, str, str]]) -> str:
    lines = ["<!-- toc -->", "**Table of contents**", ""]
    for level, text, anchor in heads:
        if level == 2:
            lines.append(f"- [{text}](#{anchor})")
        elif level == 3:
            lines.append(f"  - [{text}](#{anchor})")
    return "\n".join(lines + ["<!-- /toc -->", ""])


# ---------- HTML ----------

def to_html(cover_md: str, body: str, heads, figs, pages: dict[str, int]) -> str:
    def pn(key: str) -> str:
        return f"{pages[key]:02d}" if key in pages else "00"

    cover = markdown.markdown(cover_md, extensions=["tables"])
    logo = LOGO.read_text(encoding="utf-8") if LOGO.exists() else ""

    toc = ['<section class="toc"><h2 class="toc-title">Table of contents</h2><ol>']
    for level, text, anchor in heads:
        if level <= 3:
            toc.append(f'<li class="l{level}"><a href="#{anchor}"><span class="t">{html.escape(text)}</span>'
                       f'<span class="dots"></span><span class="pn">{pn(anchor)}</span></a></li>')
    toc.append('</ol><h2 class="toc-title">List of figures</h2><ol>')
    for n, title, _src in figs:
        toc.append(f'<li class="l3"><a href="#figure-{n}"><span class="t">Figure {n} — {html.escape(title)}</span>'
                   f'<span class="dots"></span><span class="pn">{pn(f"figure-{n}")}</span></a></li>')
    toc.append("</ol></section>")

    doc = markdown.markdown(body, extensions=["tables", "fenced_code", "sane_lists"])
    doc = doc.replace("<!-- toc -->", "".join(toc))
    doc = re.sub(r'<pre><code class="language-mermaid">(.*?)</code></pre>',
                 r'<pre class="mermaid">\1</pre>', doc, flags=re.S)

    def caption(m: re.Match) -> str:
        kind, n, text = m.group(1), m.group(2), m.group(3)
        return (f'<p class="caption {kind.lower()}" id="{kind.lower()}-{n}">'
                f'<span class="label">{kind} {n}</span> — {text}</p>')
    doc = re.sub(r"<p><em>(Figure|Table) (\d+) — (.*?)</em></p>", caption, doc)
    doc = re.sub(r'(<p class="caption figure"[^>]*>.*?</p>)\s*(<pre class="mermaid">.*?</pre>)',
                 r"<figure>\1\2</figure>", doc, flags=re.S)

    ids = iter(anchor for _level, _text, anchor in heads)

    def heading(m: re.Match) -> str:
        level, inner = m.group(1), m.group(2)
        cls = ""
        if level == "2":
            cls = ' class="article"' if plain(inner).startswith(("Article ", "Appendices")) else ' class="front"'
        return f'<h{level} id="{next(ids)}"{cls}>{inner}</h{level}>'
    doc = re.sub(r"<h([2-4])>(.*?)</h\1>", heading, doc)

    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>{HEADER_LEFT}</title>
<style>{CSS}</style></head>
<body>
<section class="cover"><div class="logo">{logo}</div>{cover}
<p class="cover-note">Prepared from the source repository. Statements are verified against the code at the baseline
commit; items not yet built are labelled Partial, Planned or Proposed.</p></section>
{doc}
<script src="{MERMAID}"></script>
<script>
window.__annex = {{done: false, errors: []}};
try {{
  mermaid.initialize({{startOnLoad: false, theme: "neutral", securityLevel: "strict",
    fontFamily: "Segoe UI, Arial, sans-serif", themeVariables: {{fontSize: "13px"}},
    flowchart: {{useMaxWidth: true, htmlLabels: true, curve: "basis", padding: 8}},
    sequence: {{useMaxWidth: true, mirrorActors: false, wrap: true, width: 130, actorMargin: 26, boxMargin: 6,
      messageFontSize: 13, noteFontSize: 12, actorFontSize: 13}},
    er: {{useMaxWidth: true, fontSize: 11}}, state: {{useMaxWidth: true}}}});
  mermaid.run({{querySelector: "pre.mermaid", suppressErrors: true}}).then(() => {{
    document.querySelectorAll("pre.mermaid").forEach((el, i) => {{
      const svg = el.querySelector("svg");
      if (!svg || svg.getAttribute("aria-roledescription") === "error" || /Syntax error/.test(el.textContent))
        window.__annex.errors.push("diagram " + (i + 1) + " failed to render");
    }});
    window.__annex.done = true;
  }}).catch(e => {{ window.__annex.errors.push(String(e)); window.__annex.done = true; }});
}} catch (e) {{ window.__annex.errors.push(String(e)); window.__annex.done = true; }}
</script></body></html>"""


CSS = """
@page { size: A4; margin: 20mm 16mm 17mm 16mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: "Segoe UI", "Helvetica Neue", Arial, "Yu Gothic UI", "Meiryo", sans-serif; font-size: 9.1pt;
       line-height: 1.42; color: #1b1f27; margin: 0; }
p { margin: 0 0 6pt; text-align: justify; hyphens: auto; }
a { color: #1f3f7a; text-decoration: none; }
strong { color: #10141c; }
code { font-family: "Cascadia Mono", Consolas, "Courier New", monospace; font-size: 8pt; background: #f1f3f6;
       padding: 0 2px; border-radius: 2px; word-break: break-word; }
pre { font-family: "Cascadia Mono", Consolas, monospace; font-size: 7.7pt; line-height: 1.35; background: #f5f6f8;
      border: 0.6pt solid #d4d8df; border-radius: 3px; padding: 6pt 8pt; white-space: pre-wrap; word-break: break-word;
      margin: 4pt 0 9pt; break-inside: avoid; }
pre code { background: none; padding: 0; font-size: inherit; }
ul, ol { margin: 0 0 6pt; padding-left: 16pt; }
li { margin: 1.5pt 0; }

h2, h3, h4 { break-after: avoid; page-break-after: avoid; color: #10141c; }
h2 { font-size: 11pt; margin: 16pt 0 8pt; }
h2.article { font-size: 10.2pt; text-transform: uppercase; letter-spacing: .04em; background: #e7eaf0;
             border-left: 4pt solid #2c3e66; padding: 5pt 8pt; margin: 18pt 0 9pt; }
h2.front { font-size: 11pt; border-bottom: 0.8pt solid #2c3e66; padding-bottom: 3pt; }
h3 { font-size: 9.6pt; margin: 11pt 0 4pt; }
h4 { font-size: 9.1pt; margin: 9pt 0 3pt; color: #2c3e66; }
h2 + p, h3 + p, h4 + p { break-before: avoid; }

table { border-collapse: collapse; width: 100%; margin: 3pt 0 10pt; font-size: 7.9pt; line-height: 1.33; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th { background: #e3e7ee; color: #10141c; text-align: left; font-weight: 600; border: 0.6pt solid #b9c0cc; padding: 3pt 5pt; }
td { border: 0.6pt solid #cdd2da; padding: 2.6pt 5pt; vertical-align: top; }
td code, th code { font-size: 7.3pt; }
tbody tr:nth-child(even) td { background: #fafbfc; }

.caption { font-size: 8.1pt; color: #3b4352; font-style: italic; margin: 8pt 0 3pt; text-align: left;
           break-after: avoid; page-break-after: avoid; }
.caption .label { font-style: normal; font-weight: 600; color: #1b1f27; }
figure { margin: 6pt 0 12pt; break-inside: avoid; page-break-inside: avoid; }
pre.mermaid { background: #fff; border: 0.6pt solid #d4d8df; padding: 8pt; text-align: center; margin: 0;
              font: 13px/1.25 "Segoe UI", Arial, sans-serif; white-space: normal; }
/* Mermaid 11 puts label text in <p>: undo the body's paragraph styling inside diagrams. */
pre.mermaid p { margin: 0; text-align: center; hyphens: none; }
/* Natural size (Mermaid's own max-width), shrunk only when wider than the column or taller than a page. */
pre.mermaid svg { height: auto; max-height: 218mm; }
/* State diagrams come out with large text at their natural size. */
pre.mermaid svg[aria-roledescription*="state"] { max-width: 60% !important; }

.cover { height: 257mm; display: flex; flex-direction: column; justify-content: center; break-after: page;
         page-break-after: always; padding: 0 6mm; }
.cover .logo svg { width: 22mm; height: 22mm; margin-bottom: 10mm; }
.cover h1 { font-size: 26pt; letter-spacing: .12em; margin: 0 0 6mm; color: #10141c; }
.cover h2 { font-size: 15pt; margin: 0 0 3mm; border: 0; background: none; padding: 0; text-transform: none;
            letter-spacing: 0; }
.cover > p { font-size: 10.5pt; color: #3b4352; margin: 0 0 12mm; text-align: left; }
.cover table { font-size: 8.6pt; width: 100%; border-top: 1.4pt solid #2c3e66; }
.cover table thead { display: none; }
.cover td { border: 0; border-bottom: 0.6pt solid #d4d8df; padding: 4pt 6pt; background: none !important; }
.cover td:first-child { width: 33%; }
.cover .cover-note { font-size: 8pt; color: #5a6272; margin-top: 10mm; }

.toc { break-after: page; page-break-after: always; }
.toc-title { font-size: 11pt; border-bottom: 0.8pt solid #2c3e66; padding-bottom: 3pt; margin: 4pt 0 6pt; }
.toc ol { list-style: none; padding: 0; margin: 0 0 12pt; }
.toc li { margin: 0; break-inside: avoid; }
.toc a { display: flex; align-items: baseline; color: #1b1f27; }
.toc .t { flex: none; max-width: 88%; }
.toc .dots { flex: 1; border-bottom: 0.8pt dotted #8a92a0; margin: 0 4pt; transform: translateY(-2.5pt); }
.toc .pn { flex: none; font-variant-numeric: tabular-nums; }
.toc li.l2 { font-weight: 600; margin-top: 3.5pt; font-size: 8.9pt; }
.toc li.l3 { padding-left: 12pt; font-size: 8.3pt; color: #2b3240; }
#article-1--system-overview-and-architecture { break-before: page; page-break-before: always; margin-top: 0; }
"""


# ---------- printing ----------

def render(page_html: str, pdf: Path, diagrams: Path | None = None) -> None:
    with tempfile.TemporaryDirectory(prefix="annex-") as tmp:
        src = Path(tmp) / "annex.html"
        src.write_text(page_html, encoding="utf-8")
        args = ["node", str(PRINTER), str(src), str(pdf)] + ([str(diagrams)] if diagrams else [])
        run = subprocess.run(args, capture_output=True, text=True)
        if run.returncode not in (0, 2) or not pdf.exists():
            raise SystemExit(f"printing failed:\n{run.stderr}")
        if run.returncode == 2:
            print(run.stderr, file=sys.stderr)


def locate(pdf: Path, heads, figs) -> dict[str, int]:
    """Page (1-based) of every heading and figure caption, from the browser's outline, falling back
    to a text search after the table of contents."""
    doc = fitz.open(pdf)
    pages: dict[str, int] = {}
    outline = {plain(title): page for _lvl, title, page in doc.get_toc()}
    # The contents pages are the only ones with internal links; the body starts after them.
    start = max((i for i, p in enumerate(doc) if p.get_links()), default=0) + 1

    def search(text: str, pages_: list[int]) -> int | None:
        return next((i + 1 for i in pages_ if doc[i].search_for(text)), None)

    body, front = list(range(start, doc.page_count)), list(range(1, start))
    for _level, text, anchor in heads:
        page = outline.get(text) or search(text, body) or search(text, front)
        if page:
            pages[anchor] = page
    for n, _title, _src in figs:
        page = search(f"Figure {n} —", body)
        if page:
            pages[f"figure-{n}"] = page
    doc.close()
    return pages


def finish(pdf: Path, heads, pages: dict[str, int]) -> None:
    """Running header and footer (not on the cover), bookmarks and metadata."""
    doc = fitz.open(pdf)
    total, grey, line = doc.page_count, (0.33, 0.36, 0.42), (0.75, 0.78, 0.83)
    for i, page in enumerate(doc):
        if i == 0:
            continue
        w, h, x0 = page.rect.width, page.rect.height, 45.35
        x1 = w - x0
        page.draw_line((x0, 38), (x1, 38), color=line, width=0.5)
        page.insert_text((x0, 33), HEADER_LEFT, fontsize=7.4, fontname="helv", color=grey)
        page.insert_text((x1 - fitz.get_text_length(HEADER_RIGHT, "helv", 7.4), 33), HEADER_RIGHT,
                         fontsize=7.4, fontname="helv", color=grey)
        page.draw_line((x0, h - 36), (x1, h - 36), color=line, width=0.5)
        right = f"Page {i + 1} of {total}"
        page.insert_text((x0, h - 25), FOOTER_LEFT, fontsize=7.4, fontname="helv", color=grey)
        page.insert_text((x1 - fitz.get_text_length(right, "helv", 7.4), h - 25), right,
                         fontsize=7.4, fontname="helv", color=grey)
    toc = [[1, "Cover", 1], [1, "Table of contents", 2]]
    for level, text, anchor in heads:
        if anchor in pages:
            toc.append([level - 1, text, pages[anchor]])
    doc.set_toc(toc)
    doc.set_metadata({"title": "Kotozuki — Technical Annex", "author": "Kotozuki project",
                      "subject": "Technical architecture specification of the Kotozuki Japanese tutor",
                      "keywords": "Kotozuki, FastAPI, SQLite, JLPT, architecture, specification",
                      "creator": "docs/tools/build_annex.py"})
    tmp = pdf.with_suffix(".tmp.pdf")
    doc.save(tmp, garbage=3, deflate=True)
    doc.close()
    tmp.replace(pdf)


def main() -> None:
    md = SOURCE.read_text(encoding="utf-8")
    cover, toc_block, body = blocks(md)
    heads, figs = headings(body), figures(body)

    fresh = toc_markdown(heads)
    if toc_block != fresh:
        SOURCE.write_text(md.replace(toc_block, fresh), encoding="utf-8", newline="\n")
        print("refreshed the table of contents in TECHNICAL_ANNEX.md")

    if DIAGRAMS.exists():
        shutil.rmtree(DIAGRAMS)
    DIAGRAMS.mkdir(parents=True)
    names = []
    for n, title, src in figs:
        words = re.sub(r"[^a-z0-9]+", " ", re.sub(r"\(.*?\)", "", title.lower())).split()
        name = f"fig{n:02d}-" + "-".join(words[:6])
        (DIAGRAMS / f"{name}.mmd").write_text(src, encoding="utf-8", newline="\n")
        names.append(name)

    with tempfile.TemporaryDirectory(prefix="annex-build-") as tmp:
        first, rendered = Path(tmp) / "pass1.pdf", Path(tmp) / "diagrams.json"
        render(to_html(cover, body, heads, figs, {}), first, rendered)
        pages = locate(first, heads, figs)
        for _ in range(3):  # numbers can shift the layout; repeat until stable
            final = Path(tmp) / "final.pdf"
            render(to_html(cover, body, heads, figs, pages), final)
            again = locate(final, heads, figs)
            if again == pages:
                break
            pages = again
        missing = [a for _l, _t, a in heads if a not in pages] + [f"figure-{n}" for n, _t, _s in figs
                                                                  if f"figure-{n}" not in pages]
        if missing:
            print("could not find the page of:", ", ".join(missing), file=sys.stderr)
        finish(final, heads, pages)
        shutil.copyfile(final, OUTPUT)
        for name, svg in zip(names, json.loads(rendered.read_text(encoding="utf-8"))):
            if svg:
                (DIAGRAMS / f"{name}.svg").write_text(svg, encoding="utf-8", newline="\n")

    pdf = fitz.open(OUTPUT)
    print(f"wrote {OUTPUT} ({pdf.page_count} pages) and {len(figs)} diagrams in {DIAGRAMS}")
    pdf.close()


if __name__ == "__main__":
    main()
