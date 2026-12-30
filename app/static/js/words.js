"use strict";

// Kotozuki's page, part 7 of 13: the JLPT word lists and kanji. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= words (JLPT word lists) ================= */

const WORD_LEVELS = {
  N5: "Closest to JLPT N5: about 700 everyday words, the base of everything else",
  N4: "Closest to JLPT N4: about 670 more everyday words",
  N3: "Closest to JLPT N3: about 2,100 words for daily life, simple news and short essays",
  N2: "Closest to JLPT N2: about 1,800 words for articles, notices and opinions",
  N1: "Closest to JLPT N1: about 2,700 words for dense, abstract and formal Japanese",
};
const WORDS_PAGE = 150;  // rows drawn at a time; "Show more" adds the next batch

// A word with furigana over its kanji, from the list's own reading.
function wordRuby(word, parts, attrs = {}) {
  const span = el("span", { lang: "ja", ...attrs });
  span.innerHTML = parts
    ? parts.map(p => p.r ? `<ruby>${escapeHtml(p.t)}<rt>${escapeHtml(p.r)}</rt></ruby>` : escapeHtml(p.t)).join("")
    : escapeHtml(word);
  return span;
}

// A word's first sense, for the short lines ("tall, expensive; high" -> "tall, expensive").
const firstSense = meaning => meaning.split(/[;(]/)[0].trim();

// When a studied word comes back: "due now", "next in 3 days", "next in 2 months".
function nextReview(ts) {
  const hours = (ts - Date.now() / 1000) / 3600;
  if (hours <= 0) return "due now";
  if (hours < 1) return "next in a few minutes";
  if (hours < 24) return `next in ${Math.round(hours)} h`;
  const days = Math.round(hours / 24);
  if (days < 45) return `next in ${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30);
  return `next in ${months} month${months === 1 ? "" : "s"}`;
}

const WORD_FILTERS = [["all", "All"], ["new", "Not yet"], ["learning", "Learning"], ["known", "Known"]];
const WORD_BATCHES = [5, 10, 20];

// A level's list: how many are in the reviews, the next few to learn (5, 10 or 20, with a look at
// them), then the whole list as a table with each word's status and when it comes back.
async function renderWords() {
  const body = $("#words-body");
  body.classList.add("bare");  // the list and a word's own page both sit on the page
  if (routeArg) return renderWordDetail(body, decodeURIComponent(routeArg));
  const level = prefs.get("words.level", "N5");
  let filter = prefs.get("words.filter", "all");
  if (!WORD_FILTERS.some(([f]) => f === filter)) filter = "all";  // "studying", from before the table
  let batch = prefs.get("words.batch", 10);
  if (!WORD_BATCHES.includes(batch)) batch = 10;
  const { words: items } = await api.get(`/api/words?level=${level}`);
  const isKnown = w => w.status === "known" || w.status === "mastered";
  const studying = items.filter(w => w.status !== "locked").length;
  const upcoming = items.filter(w => w.status === "locked");  // in the order "Learn these" adds them
  const counts = { all: items.length, new: upcoming.length, learning: items.filter(w => w.status === "learning").length,
    known: items.filter(isKnown).length };
  let query = "";
  let meaningStart = null;  // English matches only at the start of a word: "eat" is not "weather"
  let shown = WORDS_PAGE;

  const tabs = el("div", { class: "segmented level-tabs", role: "group", "aria-label": "JLPT level" }, Object.keys(WORD_LEVELS).map(lvl =>
    el("button", { type: "button", class: lvl === level ? "active" : "", "aria-pressed": String(lvl === level),
      onclick: () => { prefs.set("words.level", lvl); renderWords(); } },
      lvl, lvl === level ? el("span", { class: "tab-count", title: `${studying} of ${items.length} in your reviews` }, `${studying}/${items.length}`) : "")));

  // ----- the next words to learn -----
  const preview = el("div", { class: "words-preview", lang: "ja" });
  const learnBtn = el("button", { class: "btn btn-primary", type: "button" });
  const sizes = el("div", { class: "segmented", role: "radiogroup", "aria-label": "How many words" }, WORD_BATCHES.map(n =>
    el("button", { type: "button", role: "radio", onclick: () => { batch = n; prefs.set("words.batch", n); showBatch(); } }, String(n))));
  function showBatch() {
    sizes.querySelectorAll("button").forEach(b => {
      const on = Number(b.textContent) === batch;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
    });
    const next = upcoming.slice(0, batch);
    learnBtn.disabled = !next.length;
    learnBtn.textContent = next.length ? `Learn these ${next.length}` : "Every word is in your reviews";
    preview.replaceChildren(...next.slice(0, 5).map(w => el("a", { class: "words-preview-word", href: `#words/${w.id}` },
      el("span", {}, w.word), el("small", { lang: "en" }, firstSense(w.meaning)))),
      next.length > 5 ? el("p", { class: "words-preview-more" }, el("span", { lang: "en" }, `and ${next.length - 5} more: `),
        next.slice(5).map(w => w.word).join("、")) : "");
  }
  learnBtn.addEventListener("click", async () => {
    learnBtn.disabled = true;
    const { added } = await api.post("/api/words/learn-next", { level, count: batch });
    refreshBadge();
    await renderWords();
    if (added.length) $("#words-added").textContent = `Added ${added.join("、")} to your reviews.`;
  });
  showBatch();
  const nextCard = el("section", { class: "words-next", "aria-labelledby": "words-next-h" },
    el("div", { class: "words-next-main" },
      el("span", { class: "muted" }, `${studying} of ${items.length} ${level} words in your reviews`),
      el("h2", { id: "words-next-h" }, "Learn the next words"),
      el("div", { class: "progress" }, el("div", { class: "progress-fill", style: `width:${items.length ? studying / items.length * 100 : 0}%` })),
      el("div", { class: "words-next-pick" }, sizes, learnBtn),
      el("span", { class: "muted", id: "words-added", role: "status" })),
    preview);

  // ----- the list -----
  const filters = el("div", { class: "words-filters", role: "group", "aria-label": "Show" }, WORD_FILTERS.map(([f, label]) =>
    el("button", { type: "button", class: "chip-filter", "data-filter": f, onclick: () => {
      filter = f;
      prefs.set("words.filter", f);
      shown = WORDS_PAGE;
      draw();
    } }, f === "learning" || f === "known" ? el("i", { class: `dot ${f}` }) : "", `${label} ${counts[f]}`)));
  const search = el("input", { type: "search", placeholder: `Search ${level} words`, autocomplete: "off", spellcheck: "false" });
  const rows = el("tbody");
  const more = el("button", { class: "btn btn-ghost", type: "button" });

  function wordLine(w) {
    const line = el("tr", {},
      el("td", { class: "words-word" }, el("a", { href: `#words/${w.id}`, lang: "ja" }, w.word),
        w.lesson ? el("span", { class: "tag", title: "Taught in a lesson" }, "lesson") : ""),
      el("td", { class: "words-reading", lang: "ja" }, w.reading !== w.word ? w.reading : ""),
      el("td", { class: "words-meaning" }, w.meaning, w.note ? el("span", { class: "word-note", lang: "ja" }, ` · ${w.note}`) : ""),
      el("td", { class: `words-status ${w.status}` }, w.status === "locked" ? "not yet" : [el("i", { class: `dot ${w.status}` }), w.status]),
      el("td", { class: "words-when" }, w.status !== "locked"
        ? el("span", { class: "muted" }, w.due ? nextReview(w.due) : "paused")
        : el("button", { class: "btn btn-ghost words-learn", type: "button", "aria-label": `Learn ${w.word}`, onclick: async e => {
          e.currentTarget.disabled = true;
          await api.post(`/api/words/${encodeURIComponent(w.id)}/learn`, {});
          refreshBadge();
          Object.assign(w, { status: "learning", due: Date.now() / 1000 });
          line.replaceWith(wordLine(w));
        } }, "+ Learn")));
    return line;
  }
  const matches = w => {
    if (filter === "new" && w.status !== "locked") return false;
    if (filter === "learning" && w.status !== "learning") return false;
    if (filter === "known" && !isKnown(w)) return false;
    return !query || w.word.includes(query) || w.reading.includes(query) || meaningStart.test(w.meaning);
  };
  function draw() {
    filters.querySelectorAll("button").forEach(b => {
      b.classList.toggle("active", b.dataset.filter === filter);
      b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
    });
    const visible = items.filter(matches);
    rows.replaceChildren(...visible.slice(0, shown).map(wordLine));
    if (!visible.length) rows.append(el("tr", {}, el("td", { colspan: 5, class: "muted" },
      query ? `No words match in the ${level} list. Try another level.` : "No words match.")));
    more.hidden = visible.length <= shown;
    more.textContent = `Show more (${visible.length - shown} left)`;
  }
  search.addEventListener("input", () => {
    query = search.value.trim().toLowerCase();
    meaningStart = new RegExp(`\\b${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
    shown = WORDS_PAGE;
    draw();
  });
  more.addEventListener("click", () => { shown += WORDS_PAGE; draw(); });

  body.replaceChildren(
    el("div", { class: "page-top" },
      pageHead("単語", "Words", "The JLPT word lists, the most useful first. Words you learn come into your reviews, both ways."),
      tabs),
    el("p", { class: "muted level-intro" }, `${WORD_LEVELS[level]}. Words your lessons teach come first, then the most common.`),
    nextCard,
    el("div", { class: "words-tools" }, filters,
      el("label", { class: "notebook-search" }, icon("search"), el("span", { class: "visually-hidden" }, "Search the list"), search)),
    el("div", { class: "words-table-wrap" },
      el("table", { class: "words-table" },
        el("thead", {}, el("tr", {}, ["Word", "Reading", "Meaning", "Status"].map(h => el("th", { scope: "col" }, h)),
          el("th", { scope: "col" }, el("span", { class: "visually-hidden" }, "Next review, or learn it")))),
        rows)),
    el("div", { class: "btn-row" }, more),
    el("p", { class: "credit" }, "Word lists: Jonathan Waller's JLPT lists (tanos.co.uk, CC BY), via open-anki-jlpt-decks (MIT). There has been no official JLPT word list since 2010."),
  );
  draw();
}

// "Add to reviews", which becomes "In your reviews ✓" in place: one label fades up and out as the
// other comes in. add() does the saving.
function reviewsButton(added, add) {
  const b = el("button", { class: `btn reviews-btn${added ? " added" : " btn-primary"}`, type: "button", disabled: added,
    "aria-label": added ? "In your reviews" : "Add to reviews" },
    el("span", { class: "reviews-add", "aria-hidden": "true" }, "Add to reviews"),
    el("span", { class: "reviews-in", "aria-hidden": "true" }, "In your reviews ✓"));
  b.addEventListener("click", async () => {
    b.disabled = true;
    await add();
    b.classList.replace("btn-primary", "added");
    b.setAttribute("aria-label", "In your reviews");
    refreshBadge();
  });
  return b;
}

// A word: its pitch (from the voice engine), meanings and example sentences; beside them when it
// comes back in the reviews and the kanji it's written with.
async function renderWordDetail(body, id) {
  const w = await api.get(`/api/words/${encodeURIComponent(id)}`);
  prefetchSpeech([w.reading, ...w.examples.map(e => e.jp)]);
  const reviews = el("div", { class: "word-reviews" });
  const showReviews = fresh => {
    reviews.replaceChildren(...(w.status === "locked"
      ? [el("p", { class: "muted" }, "Not yet. Added, it joins your next reviews, then comes back less often as you remember it.")]
      : [el("b", { class: "word-reviews-when" }, w.due ? capital(nextReview(w.due)) : "In your reviews"),
        el("span", { class: "muted" }, `${STATUS_NAMES[w.status] || "Learning"} · as a word card and a recall card`)]));
    if (fresh) rise(reviews);
  };
  showReviews(false);
  const add = reviewsButton(w.status !== "locked", async () => {
    await api.post(`/api/words/${encodeURIComponent(id)}/learn`, {});
    Object.assign(w, await api.get(`/api/words/${encodeURIComponent(id)}`));
    showReviews(true);
  });

  // the pitch, when the voice engine is running
  const pitchCard = el("section", { class: "lesson-part word-pitch", "aria-labelledby": "word-pitch-h", hidden: true });
  api.get(`/api/words/${encodeURIComponent(id)}/pitch`).then(r => {
    if (!r.phrases?.length || !pitchCard.isConnected) return;
    pitchCard.append(
      el("div", { class: "lesson-part-head" }, el("h2", { id: "word-pitch-h" }, "Pitch"),
        el("button", { class: "btn btn-ghost", type: "button", onclick: e => ripplesWhile(e.currentTarget, speak(w.reading)) }, icon("sound"), "Listen")),
      el("div", { class: "pitch-chart" }, pitchChart(r.phrases)),
      el("p", { class: "muted" }, "Dots: the voice's melody. The line over the kana marks the high moras and drops where the pitch falls."));
    pitchCard.hidden = false;
    rise(pitchCard);
  }).catch(() => {});

  const senses = w.meaning.split(/;\s*/).filter(Boolean);
  body.replaceChildren(el("div", { class: "word-page" },
    el("div", { class: "page-top" },
      el("header", { class: "page-head word-hero" },
        el("a", { class: "back", href: "#words" }, "← Words"),
        el("div", { class: "word-hero-row" },
          el("h1", { class: "word-hero-jp" }, wordRuby(w.word, w.parts)),
          el("div", { class: "word-hero-info" },
            !w.parts && w.reading !== w.word ? el("span", { lang: "ja", class: "word-hero-reading" }, w.reading) : "",
            el("span", { class: "word-hero-meaning" }, firstSense(w.meaning)),
            el("span", { class: "muted" }, `JLPT ${w.level} · word ${w.position} of ${w.level_size}`)))),
      el("div", { class: "word-hero-actions" },
        el("button", { class: "btn", type: "button", onclick: e => ripplesWhile(e.currentTarget, speak(w.reading)) }, icon("sound"), "Hear it"),
        add)),
    el("div", { class: "lesson-page-layout" },
      el("div", { class: "lesson-page-main" },
        pitchCard,
        el("section", { class: "lesson-part", "aria-labelledby": "word-meanings-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "word-meanings-h" }, senses.length > 1 ? "Meanings" : "Meaning")),
          el("ol", { class: "word-senses" }, senses.map(m => el("li", {}, m))),
          w.note && el("p", { class: "muted", lang: "ja" }, w.note),
          w.lesson_label && el("p", { class: "muted" }, "Taught in ", el("a", { href: `#lessons/${w.lesson}` }, w.lesson_label))),
        el("section", { class: "lesson-part", "aria-labelledby": "word-examples-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "word-examples-h" }, "Example sentences"),
            el("span", { class: "muted" }, "from your lessons and listening")),
          w.examples.length
            ? el("div", { class: "lesson-examples" }, w.examples.map(e => el("div", { class: "lesson-example" },
                el("div", { class: "lesson-example-text" },
                  richEl("div", { class: "jp-line", lang: "ja" }, e.segments),
                  el("div", { class: "en" }, e.en, " · ", el("a", { class: "example-source", href: e.href }, e.source))),
                el("div", { class: "example-actions" }, speakButton(e.jp)))))
            : el("p", { class: "muted" }, "None of your lessons or listening scripts use this word yet."))),
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "word-reviews-h" },
          el("h2", { id: "word-reviews-h" }, "In your reviews"), reviews),
        w.kanji.length ? el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "word-kanji-h" },
          el("h2", { id: "word-kanji-h" }, w.kanji.length > 1 ? "Its kanji" : "The kanji"),
          w.kanji.map(k => el("a", { class: "word-kanji", href: `#kanji/${encodeURIComponent(k.kanji)}` },
            el("span", { class: "word-kanji-ch", lang: "ja" }, k.kanji),
            el("span", { class: "word-kanji-text" }, el("span", {}, k.meanings.join(", ")),
              el("span", { class: "muted" }, `${k.strokes} strokes`, k.on.length || k.kun.length ? " · " : "",
                el("span", { lang: "ja" }, [...k.on, ...k.kun].join("、")))),
            el("span", { class: "muted", "aria-hidden": "true" }, "→")))) : "",
        el("nav", { class: "lesson-part lesson-side-card lesson-side-links", "aria-label": "Other words" },
          w.prev && el("a", { href: `#words/${w.prev}` }, "← Previous word"),
          w.next && el("a", { href: `#words/${w.next}` }, "Next word →"))))));
  window.scrollTo(0, 0);
}

/* ================= kanji ================= */

const KANJI_GROUPS = {
  N5: ["N5", "Closest to JLPT N5 (KANJIDIC's old level-4 list)"],
  N4: ["N4", "Closest to JLPT N4 (KANJIDIC's old level-3 list)"],
  N3: ["N3", "Closest to JLPT N3: the 300 most common kanji of KANJIDIC's old level-2 list (which mixes N3 and N2), plus the ones your lessons use"],
  N2: ["N2", "Closest to JLPT N2: the rest of KANJIDIC's old level-2 list, after the N3 share"],
  N1: ["N1", "Closest to JLPT N1: the rest of the Jōyō kanji (KANJIDIC's old level-1 list plus the 2010 additions), with the ones your lessons use first"],
  lessons: ["From lessons", "Kanji used in your lessons that are on none of the lists above"],
};

// Stroke-order diagram from KanjiVG paths (109×109). Strokes draw one by one;
// a faint copy underneath shows the whole character.
function strokeDiagram(paths, { size = 220, numbers = true } = {}) {
  const ghost = svg("g", { class: "stroke-ghost" }, paths.map(d => svg("path", { d })));
  const ink = svg("g", { class: "stroke-ink" }, paths.map(d => svg("path", { d })));
  const nums = svg("g", { class: "stroke-nums" });
  const root = svg("svg", { viewBox: "0 0 109 109", width: size, height: size, role: "img",
    "aria-label": `Stroke order, ${paths.length} strokes` },
    svg("path", { class: "stroke-grid", d: "M54.5 0V109M0 54.5H109" }), ghost, ink, nums);
  let run = 0;

  async function play() {
    const myRun = ++run;
    const strokes = [...ink.children];
    nums.replaceChildren();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const [i, p] of strokes.entries()) {
      const len = p.getTotalLength();
      p.style.strokeDasharray = `${len}`;
      p.style.strokeDashoffset = reduce ? "0" : `${len}`;
    }
    for (const [i, p] of strokes.entries()) {
      if (myRun !== run) return; // replay pressed: abandon this run
      if (numbers) {
        const start = p.getPointAtLength(0);
        nums.append(svg("text", { x: start.x - 3, y: start.y - 2 }, String(i + 1)));
      }
      if (reduce) continue;
      const len = p.getTotalLength();
      await p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
        { duration: Math.max(280, len * 9), easing: "ease-in-out", fill: "forwards" }).finished;
      p.style.strokeDashoffset = "0";
      await new Promise(r => setTimeout(r, 90));
    }
  }
  return { node: root, play };
}

/* ---------- handwriting: draw strokes, check them against KanjiVG ---------- */

const PAD_POINTS = 32;   // every stroke is compared as 32 evenly spaced points
const PAD_TOLERANCE = 18; // mean distance allowed, in KanjiVG's 109×109 units
let samplerSvg = null;

function samplePath(d, n = PAD_POINTS) {
  if (!samplerSvg) {
    samplerSvg = svg("svg", { width: 0, height: 0, "aria-hidden": "true",
      style: "position:absolute;width:0;height:0;overflow:hidden" });
    document.body.append(samplerSvg);
  }
  const p = svg("path", { d });
  samplerSvg.append(p);
  const len = p.getTotalLength();
  const pts = Array.from({ length: n }, (_, i) => {
    const q = p.getPointAtLength(len * i / (n - 1));
    return [q.x, q.y];
  });
  p.remove();
  return pts;
}

function resampleStroke(points, n = PAD_POINTS) {
  if (points.length < 2) return Array.from({ length: n }, () => points[0]);
  const dist = [0];
  for (let i = 1; i < points.length; i++) {
    dist.push(dist[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const total = dist.at(-1) || 1;
  const out = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = total * i / (n - 1);
    while (j < dist.length - 2 && dist[j + 1] < t) j++;
    const seg = dist[j + 1] - dist[j] || 1;
    const f = Math.min(1, Math.max(0, (t - dist[j]) / seg));
    out.push([points[j][0] + (points[j + 1][0] - points[j][0]) * f, points[j][1] + (points[j + 1][1] - points[j][1]) * f]);
  }
  return out;
}

const meanDistance = (a, b) => a.reduce((s, p, i) => s + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / a.length;

const pointGap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const strokeLength = pts => pts.slice(1).reduce((s, p, i) => s + pointGap(p, pts[i]), 0);

// Compare one drawn stroke with the stroke expected next (index k).
function judgeStroke(drawn, targets, k) {
  const u = resampleStroke(drawn);
  // Position and shape, ignoring direction (that's checked separately below).
  const fit = t => Math.min(meanDistance(u, t), meanDistance(u, [...t].reverse()));
  // If a later stroke fits clearly better, the learner skipped ahead.
  let best = k, bestFit = fit(targets[k]);
  for (let j = k + 1; j < targets.length; j++) {
    const f = fit(targets[j]);
    if (f < bestFit * 0.7) { best = j; bestFit = f; }
  }
  if (bestFit > PAD_TOLERANCE) return { ok: false, why: "shape" };
  if (best !== k) return { ok: false, why: "order", j: best };
  // Direction by the end points, which works even for short strokes, where the
  // point-by-point distance can't tell forwards from backwards. Tiny dots are exempt.
  const t = targets[k];
  const forwards = pointGap(u[0], t[0]) + pointGap(u.at(-1), t.at(-1));
  const backwards = pointGap(u[0], t.at(-1)) + pointGap(u.at(-1), t[0]);
  if (strokeLength(t) > 6 && backwards < forwards) return { ok: false, why: "direction" };
  return { ok: true };
}

// A drawing pad for one character. mode: "trace" (faint guide) or "memory".
function writingPad(paths, { mode = "trace", onDone } = {}) {
  const RES = 600, SCALE = RES / 109;
  const targets = paths.map(d => samplePath(d));
  const shapes = paths.map(d => new Path2D(d));
  const canvas = el("canvas", { class: "write-canvas", width: RES, height: RES,
    "aria-label": "Writing area: draw the strokes in order", role: "img" });
  const status = el("div", { class: "write-status", role: "status", "aria-live": "polite" });
  const ctx = canvas.getContext("2d");
  let k, mistakes, missesHere, current, flash, hint, finished, usedHint, startedAt;

  const css = name => getComputedStyle(canvas.isConnected ? canvas : document.documentElement).getPropertyValue(name).trim();

  function polyline(points, color, width) {
    if (!points?.length) return;
    ctx.beginPath();
    ctx.moveTo(points[0][0] * SCALE, points[0][1] * SCALE);
    for (const p of points.slice(1)) ctx.lineTo(p[0] * SCALE, p[1] * SCALE);
    if (points.length === 1) ctx.lineTo(points[0][0] * SCALE + .5, points[0][1] * SCALE + .5);
    ctx.strokeStyle = color; ctx.lineWidth = width * SCALE; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, RES, RES);
    ctx.save();
    ctx.setLineDash([6, 8]); ctx.strokeStyle = css("--pad-guide") || "rgba(255,255,255,.08)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(RES / 2, 0); ctx.lineTo(RES / 2, RES); ctx.moveTo(0, RES / 2); ctx.lineTo(RES, RES / 2); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.scale(SCALE, SCALE); ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (mode === "trace") {
      ctx.strokeStyle = css("--pad-ghost") || "rgba(255,255,255,.13)"; ctx.lineWidth = 3.2;
      shapes.forEach(s => ctx.stroke(s));
    }
    ctx.strokeStyle = css("--text"); ctx.lineWidth = 3.4;
    shapes.slice(0, k).forEach(s => ctx.stroke(s));
    if (hint && !finished) {
      ctx.setLineDash([3, 3]); ctx.strokeStyle = css("--accent"); ctx.lineWidth = 3;
      ctx.stroke(shapes[k]);
      ctx.setLineDash([]); ctx.fillStyle = css("--accent");
      ctx.beginPath(); ctx.arc(targets[k][0][0], targets[k][0][1], 3, 0, Math.PI * 2); ctx.fill(); // where to start
    }
    ctx.restore();
    if (flash) polyline(flash, css("--bad"), 3.4);
    if (current) polyline(current, css("--accent"), 3.4);
  }

  function say(text, kind = "") {
    status.className = `write-status ${kind}`;
    status.textContent = text;
  }

  function reset(newMode = mode) {
    mode = newMode;
    k = 0; mistakes = 0; missesHere = 0; current = null; flash = null; hint = false; finished = false;
    usedHint = false; startedAt = null;
    say(`Stroke 1 of ${paths.length}. Start drawing.`);
    draw();
  }

  function finishStroke() {
    const drawn = current;
    current = null;
    if (!drawn || finished) return draw();
    const verdict = judgeStroke(drawn, targets, k);
    if (verdict.ok) {
      k++; missesHere = 0; hint = false; flash = null;
      if (k === paths.length) {
        finished = true;
        say(mistakes ? `✓ Done, with ${mistakes} mistake${mistakes > 1 ? "s" : ""}.` : "✓ Perfect! Every stroke in the right order and direction.", "ok");
        // Tracing a guide or seeing a hint means it wasn't written purely from memory.
        onDone?.(mistakes, { hinted: usedHint || mode === "trace", mode,
                             elapsedMs: startedAt ? Math.round(performance.now() - startedAt) : null });
      } else {
        say(`✓ Stroke ${k} correct. Now stroke ${k + 1} of ${paths.length}.`, "ok");
      }
    } else {
      mistakes++; missesHere++;
      flash = drawn;
      later(() => { flash = null; draw(); }, 700);
      const message = {
        direction: `Right place, wrong direction: stroke ${k + 1} starts from the other end.`,
        order: `That's stroke ${verdict.j + 1}. Stroke ${k + 1} comes first.`,
        shape: `Not quite. Check where stroke ${k + 1} starts and how it moves.`,
      }[verdict.why];
      if (missesHere >= 2) { hint = true; usedHint = true; }
      say(message + (hint ? " The dotted line shows it." : ""), "bad");
    }
    draw();
  }

  const toPad = e => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * 109, (e.clientY - r.top) / r.height * 109];
  };
  canvas.addEventListener("pointerdown", e => {
    if (finished) return;
    startedAt ??= performance.now();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* keep drawing without capture */ }
    current = [toPad(e)];
    draw();
  });
  canvas.addEventListener("pointermove", e => {
    if (!current) return;
    const p = toPad(e);
    const last = current.at(-1);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) > .6) { current.push(p); draw(); }
  });
  canvas.addEventListener("pointerup", finishStroke);
  canvas.addEventListener("pointercancel", () => { current = null; draw(); });

  const showHint = () => { if (!finished) { hint = true; usedHint = true; draw(); say(`Stroke ${k + 1}: follow the dotted line from the dot.`); } };
  reset(mode);
  requestAnimationFrame(draw);  // again once it's on the page, in the colours of where it sits
  return { canvas, status, reset, showHint, get mistakes() { return mistakes; }, get mode() { return mode; } };
}

// Send a from-memory drawing to the review schedule; returns a short note to show (and gives what the
// server answered to `onSaved`).
async function recordWriting(ch, mistakes, { hinted, elapsedMs }, onSaved = null) {
  try {
    const res = await api.post(`/api/kanji/${encodeURIComponent(ch)}/written`,
      { mistakes, hinted, elapsed_ms: elapsedMs });
    onSaved?.(res);
    if (res.counted) return `Review updated (${res.rating}): next review ${timeUntil(res.next_due)}.`;
    if (res.reason === "reviewed_recently") return "Already reviewed recently, so the schedule wasn't changed.";
    return "Not in your reviews yet, so the schedule wasn't changed.";
  } catch {
    return "";
  }
}

// A level's kanji as tiles coloured by status, the chosen one opened beside them (its strokes,
// readings and words), and writing practice under them.
async function renderKanji() {
  const body = $("#kanji-body");
  body.classList.add("bare");
  if (routeArg === "write") return renderWritingSession(body);
  if (routeArg) return renderKanjiDetail(body, decodeURIComponent(routeArg));
  const data = await api.get("/api/kanji");
  if (!data.available) {
    body.classList.remove("bare");
    body.replaceChildren(el("div", { class: "empty" },
      el("h2", {}, "Kanji data isn't installed"),
      el("p", {}, "Download KANJIDIC2 (data/dict/kanjidic2.xml.gz) and KanjiVG (data/kanjivg) to use this section.")));
    return;
  }
  const group = prefs.get("kanji.group", "N5");
  const items = data.groups[group] || [];
  const studying = items.filter(k => k.status !== "locked").length;

  const tabs = el("div", { class: "segmented level-tabs", role: "group", "aria-label": "Kanji list" }, Object.entries(KANJI_GROUPS).map(([g, [label]]) =>
    el("button", { type: "button", class: g === group ? "active" : "", "aria-pressed": String(g === group),
      onclick: () => { prefs.set("kanji.group", g); renderKanji(); } },
      label, g === group ? el("span", { class: "tab-count", title: `${studying} of ${items.length} in your reviews` }, `${studying}/${items.length}`) : "")));
  const learnBtn = el("button", { class: "btn btn-primary", type: "button", disabled: studying === items.length },
    "Learn the next 5 kanji");
  learnBtn.addEventListener("click", async () => {
    learnBtn.disabled = true;
    const { added } = await api.post("/api/kanji/learn-next", { group, count: 5 });
    refreshBadge();
    await renderKanji();
    if (added.length) $("#kanji-added").textContent = `Added ${added.join(" ")} to your reviews.`;
  });

  const open = el("aside", { class: "kanji-open", "aria-live": "polite" });
  let chosen = null;
  const tiles = items.map(k => el("button", { class: `kanji-tile cell ${k.status}`, type: "button", "data-kanji": k.kanji,
    title: `${k.kanji}: ${k.meaning}`, "aria-pressed": "false", onclick: () => openKanji(k.kanji).catch(showError) },
    el("span", { class: "k", lang: "ja" }, k.kanji),
    el("span", { class: "r" }, k.meaning)));

  async function openKanji(ch, quiet) {
    chosen = ch;
    for (const t of tiles) {
      t.classList.toggle("chosen", t.dataset.kanji === ch);
      t.setAttribute("aria-pressed", String(t.dataset.kanji === ch));
    }
    const k = await api.get(`/api/kanji/${encodeURIComponent(ch)}`);
    if (chosen !== ch || !open.isConnected) return;
    prefetchSpeech(k.examples.slice(0, 3).map(x => x.word));
    const diagram = strokeDiagram(k.stroke_paths, { size: 132 });
    const page = `#kanji/${encodeURIComponent(ch)}`;
    const add = reviewsButton(k.status !== "locked", async () => {
      await api.post(`/api/kanji/${encodeURIComponent(ch)}/learn`, {});
      tiles.find(t => t.dataset.kanji === ch)?.classList.replace("locked", "learning");
    });
    open.replaceChildren(
      el("div", { class: "kanji-open-head" },
        el("div", { class: "kanji-open-strokes" }, diagram.node),
        el("div", { class: "kanji-open-name" },
          el("span", { class: "muted" }, `${k.strokes} stroke${k.strokes === 1 ? "" : "s"} · ${KANJI_GROUPS[k.group][0]}`),
          el("b", {}, k.meanings.join(", ")),
          el("button", { class: "link-btn", type: "button", onclick: diagram.play }, "Play the strokes"))),
      k.on.length || k.kun.length ? el("dl", { class: "kanji-open-readings" },
        k.on.length ? [el("dt", {}, "On"), el("dd", { lang: "ja" }, k.on.join("、"))] : "",
        k.kun.length ? [el("dt", {}, "Kun"), el("dd", { lang: "ja" }, k.kun.join("、"))] : "") : "",
      k.examples.length ? el("div", { class: "kanji-open-words" },
        el("span", { class: "muted" }, "Words with it"),
        k.examples.slice(0, 3).map(x => el("div", { class: "kanji-open-word" },
          el("span", { lang: "ja" }, x.word, x.reading !== x.word ? el("small", {}, ` ${x.reading}`) : ""),
          el("span", { class: "muted" }, firstSense(x.meaning)),
          speakButton(x.word)))) : "",
      el("div", { class: "kanji-open-actions" }, add, el("a", { class: "btn", href: page }, icon("pen"), "Write it")),
      el("a", { class: "kanji-open-more", href: page }, "Its page: every word and the writing pad"));
    later(diagram.play, 200);
    if (!quiet && matchMedia("(max-width: 900px)").matches) open.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  body.replaceChildren(
    el("div", { class: "page-top" },
      pageHead("漢字", "Kanji", "Each JLPT level's kanji with their strokes, readings and words. Write them from memory to review them."),
      tabs),
    el("p", { class: "muted level-intro" }, `${KANJI_GROUPS[group][1]}.`),
    el("div", { class: "kanji-layout" },
      el("section", { class: "kanji-board", "aria-label": `${KANJI_GROUPS[group][0]} kanji` },
        el("div", { class: "kanji-board-head" },
          el("span", { class: "muted" }, `${KANJI_GROUPS[group][0]} · ${studying} of ${items.length} studied`),
          learnBtn),
        el("p", { class: "muted", id: "kanji-added", role: "status" }),
        el("div", { class: "kanji-grid" }, tiles),
        el("div", { class: "legend" }, [["learning", "Learning"], ["known", "Known"], ["mastered", "Mastered"], ["locked", "Not yet"]]
          .map(([st, name]) => el("span", {}, el("i", { class: `dot ${st}` }), name)))),
      open),
    el("section", { class: "kanji-write-strip", "aria-labelledby": "kanji-write-h" },
      el("h2", { id: "kanji-write-h" }, "Practise writing"),
      el("span", { class: "muted" }, "Ten of your kanji from their meaning and reading, written from memory. Each stroke is checked."),
      el("a", { class: "btn", href: "#kanji/write" }, icon("pen"), "Start writing")),
    el("p", { class: "credit" }, "Readings and meanings: KANJIDIC2 (EDRDG, CC BY-SA 4.0). Stroke order: KanjiVG (Ulrich Apel, CC BY-SA 3.0)."),
  );
  const first = items.find(k => k.status === "locked") || items[0];
  if (first) openKanji(first.kanji, true).catch(() => open.replaceChildren(el("p", { class: "muted" }, "Choose a kanji to see it here.")));
}

function writingSection(paths, ch) {
  const mode = prefs.get("write.mode", "trace");
  const note = el("div", { class: "muted write-note", role: "status" });
  const pad = writingPad(paths, { mode, onDone: async (mistakes, info) => {
    // Only writing from memory counts as a review; tracing is copying.
    note.textContent = info.mode === "memory" ? await recordWriting(ch, mistakes, info) : "Tracing doesn't change your review schedule. Try From memory.";
    refreshBadge();
  } });
  const modes = el("div", { class: "segmented" }, [["trace", "Trace"], ["memory", "From memory"]].map(([m, label]) =>
    el("button", { type: "button", class: m === mode ? "active" : "", onclick: e => {
      prefs.set("write.mode", m);
      modes.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === e.currentTarget));
      note.textContent = "";
      pad.reset(m);
    } }, label)));
  return el("div", { class: "lesson-section write-section" },
    el("h3", {}, "Practice writing", modes),
    el("p", { class: "muted" }, "Draw each stroke with your mouse, finger or pen. Order and direction are checked as you go. " +
      "Writing from memory counts as a review of this kanji."),
    el("div", { class: "write-wrap" },
      pad.canvas,
      pad.status,
      note,
      el("div", { class: "btn-row" },
        el("button", { class: "btn btn-ghost", type: "button", onclick: pad.showHint }, "Show hint"),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => pad.reset() }, icon("replay"), "Start over"))));
}

/* ---------- writing kana ---------- */

const kanaStrokeCache = new Map();

// {char: stroke paths} for the kana in `text` (from KanjiVG; empty when it isn't installed).
async function kanaStrokes(text) {
  const wanted = [...new Set(text)].filter(c => !kanaStrokeCache.has(c));
  if (wanted.length) {
    try {
      const { strokes } = await api.get(`/api/kana/strokes?text=${encodeURIComponent(wanted.join(""))}`);
      for (const c of wanted) kanaStrokeCache.set(c, strokes[c] || null);
    } catch { /* no stroke order shown */ }
  }
  return Object.fromEntries([...text].map(c => [c, kanaStrokeCache.get(c)]).filter(([, p]) => p));
}

// The study card's "how to write it": stroke order for each character, then a pad to try it.
function kanaWritingGuide(kanaText, found) {
  const chars = [...kanaText];
  if (!chars.every(c => found[c])) return [];
  const diagrams = chars.map(c => strokeDiagram(found[c], { size: chars.length > 1 ? 130 : 170 }));
  const replay = () => diagrams.forEach(d => d.play());
  const area = el("div", { class: "kana-write-pad" });
  const tryBtn = chars.length === 1 ? el("button", { class: "btn btn-ghost", type: "button", onclick: () => {
    tryBtn.remove();
    area.replaceChildren(kanaPracticePad(found[chars[0]]));
  } }, icon("pen"), "Try writing it") : null;
  requestAnimationFrame(replay);  // once the diagrams are on the page
  return [
    el("div", { class: "kana-write-head" }, "How to write it",
      el("span", { class: "muted" }, ` · ${chars.map(c => found[c].length).join(" + ")} stroke${chars.length === 1 && found[chars[0]].length === 1 ? "" : "s"}`)),
    el("div", { class: "kana-diagrams" }, diagrams.map(d => d.node)),
    chars.length > 1 ? el("p", { class: "hint" }, "Write the first kana full size, then the small one in the lower left of its own square.") : "",
    el("div", { class: "btn-row" }, el("button", { class: "btn btn-ghost", type: "button", onclick: replay }, icon("replay"), "Replay"), tryBtn),
    area,
  ];
}

// Trace over the guide or write from memory; kana writing doesn't change the review schedule.
function kanaPracticePad(paths) {
  const mode = prefs.get("write.kanaMode", "trace");
  const pad = writingPad(paths, { mode });
  const modes = el("div", { class: "segmented" }, [["trace", "Trace"], ["memory", "From memory"]].map(([m, label]) =>
    el("button", { type: "button", class: m === mode ? "active" : "", onclick: e => {
      prefs.set("write.kanaMode", m);
      modes.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === e.currentTarget));
      pad.reset(m);
    } }, label)));
  return el("div", { class: "write-wrap" }, modes, pad.canvas, pad.status,
    el("div", { class: "btn-row" },
      el("button", { class: "btn btn-ghost", type: "button", onclick: pad.showHint }, "Show hint"),
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => pad.reset() }, icon("replay"), "Start over")));
}

// Write kanji from memory: the meaning and reading as the heading, the ten kanji of the session along
// the top, and the pad on paper; beside it what counts as a review and what to do when stuck.
async function renderWritingSession(body) {
  const source = prefs.get("write.source", "studied");
  let { items } = await api.get(`/api/kanji/writing-set?source=${source}&limit=10`);
  let usedSource = source;
  if (!items.length && source === "studied") {  // nothing studied yet: start with the N5 list
    ({ items } = await api.get("/api/kanji/writing-set?source=N5&limit=10"));
    usedSource = "N5";
  }
  const results = [];
  let i = 0;

  const sources = el("div", { class: "segmented", role: "group", "aria-label": "Kanji to write" },
    [["studied", "My kanji"], ["N5", "N5 list"], ["N4", "N4 list"], ["N3", "N3 list"], ["N2", "N2 list"], ["N1", "N1 list"]].map(([s, label]) =>
      el("button", { type: "button", class: s === usedSource ? "active" : "", "aria-pressed": String(s === usedSource),
        onclick: () => { prefs.set("write.source", s); renderWritingSession(body); } }, label)));
  const resultName = r => r.mistakes === null ? "skipped" : r.mistakes === 0 && !r.peeked ? "clean" : "missed";

  function strip() {
    return el("ol", { class: "write-strip", "aria-label": `The ${items.length} kanji` }, items.map((item, n) => {
      const r = results[n];
      if (r) return el("li", { class: resultName(r), lang: "ja", title: r.mistakes === null ? "skipped"
        : `${r.mistakes} mistake${r.mistakes === 1 ? "" : "s"}${r.peeked ? ", with help" : ""}` }, item.kanji);
      return n === i ? el("li", { class: "here", "aria-current": "step" }, "now") : el("li", {}, n + 1);
    }));
  }

  function show() {
    if (i >= items.length) return summary();
    const item = items[i];
    let revealed = false;
    let carried = 0;  // mistakes made before starting over still count
    const page = `#kanji/${encodeURIComponent(item.kanji)}`;
    const note = el("p", { class: "muted write-note", role: "status" });
    const next = el("button", { class: "btn btn-primary", type: "button", hidden: true,
      onclick: () => { i++; show(); } }, i + 1 < items.length ? "Next kanji →" : "See results");
    const showBtn = el("button", { class: "btn", type: "button", "aria-pressed": "false", onclick: () => {
      revealed = true;
      showBtn.setAttribute("aria-pressed", "true");
      pad.reset("trace");
    } }, "Show the kanji");
    const helpers = el("div", { class: "write-paper-actions" },
      showBtn,
      el("button", { class: "btn", type: "button", onclick: () => { revealed = true; pad.showHint(); } }, "Hint for this stroke"),
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => { carried += pad.mistakes; pad.reset(); } },
        icon("replay"), "Start over"),
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => {
        results.push({ kanji: item.kanji, mistakes: null, peeked: true }); i++; show();
      } }, "Skip"));
    const answer = el("div", { class: "write-answer", hidden: true },
      el("span", { lang: "ja", class: "write-answer-kanji" }, item.kanji),
      el("a", { href: page }, "Its page"));
    const pad = writingPad(item.stroke_paths, { mode: "memory", onDone: async (made, info) => {
      const mistakes = made + carried;
      helpers.hidden = true;  // once written, it can't be redone or skipped (that would count it twice)
      const peeked = revealed || info.hinted;
      const result = { kanji: item.kanji, mistakes, peeked, counted: false };
      results.push(result);
      answer.hidden = false;
      next.hidden = false;
      next.focus({ preventScroll: true });
      note.textContent = await recordWriting(item.kanji, mistakes, { ...info, hinted: peeked });
      result.counted = note.textContent.startsWith("Review updated");
      refreshBadge();
    } });
    const reading = [item.kun.join("、"), item.on.join("、")].filter(Boolean).join(" ・ ");

    body.replaceChildren(el("div", { class: "write-page" },
      el("div", { class: "page-top" },
        el("header", { class: "page-head" },
          el("a", { class: "back", href: "#kanji" }, "← Kanji"),
          el("span", { class: "page-kicker" }, `Writing from memory · kanji ${i + 1} of ${items.length}`),
          el("h1", {}, "Write the kanji for ", el("em", {}, item.meanings.slice(0, 2).join(", "))),
          el("p", { class: "muted" }, reading ? ["Read ", el("span", { lang: "ja" }, reading), " · "] : "",
            `${item.strokes} stroke${item.strokes === 1 ? "" : "s"} · each stroke is checked as you draw it`)),
        sources),
      strip(),
      el("div", { class: "lesson-page-layout" },
        el("section", { class: "write-paper lesson-page-main", "aria-label": "Writing area" },
          el("div", { class: "write-paper-pad" }, pad.canvas),
          pad.status,
          note,
          helpers,
          el("div", { class: "write-paper-done" }, answer, next)),
        el("aside", { class: "lesson-page-side" },
          el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "write-counts-h" },
            el("h2", { id: "write-counts-h" }, "What counts"),
            el("p", { class: "muted" }, "Written from memory, each kanji counts as a review: no mistakes is Good, one or two is Hard, " +
              "three or more is Again. Showing the kanji or a hint counts as Again.")),
          el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "write-stuck-h" },
            el("h2", { id: "write-stuck-h" }, "Stuck on a stroke?"),
            el("p", { class: "muted" }, "Miss the same stroke twice and its dotted line shows where it starts. " +
              "The kanji's page has every stroke drawn in order."),
            el("a", { href: page }, "Open ", el("span", { lang: "ja" }, item.kanji), "'s page →"))))));
    window.scrollTo(0, 0);
  }

  function summary() {
    const clean = results.filter(r => r.mistakes === 0 && !r.peeked).length;
    const counted = results.filter(r => r.counted).length;
    body.replaceChildren(el("div", { class: "write-page" },
      el("section", { class: "lesson-part write-summary" },
        bigMark(clean === results.length ? "full" : "pen"),
        el("div", { class: "score-big" }, `${clean} / ${results.length}`),
        el("p", {}, "written from memory without mistakes"),
        el("p", { class: "muted" }, counted
          ? `${counted} kanji review${counted > 1 ? "s" : ""} updated from your writing.`
          : "No reviews changed (these kanji aren't in your reviews yet, or were reviewed recently)."),
        el("div", { class: "write-results" }, results.map(r =>
          el("a", { class: `cell kanji-tile ${r.mistakes === 0 && !r.peeked ? "mastered" : r.mistakes === null ? "locked" : "learning"}`,
            href: `#kanji/${encodeURIComponent(r.kanji)}`,
            title: r.mistakes === null ? "skipped" : `${r.mistakes} mistake(s)${r.peeked ? ", used a hint" : ""}` },
            el("span", { class: "k", lang: "ja" }, r.kanji),
            el("span", { class: "r" }, r.mistakes === null ? "skipped" : r.mistakes === 0 && !r.peeked ? "perfect" : `${r.mistakes} miss${r.mistakes === 1 ? "" : "es"}${r.peeked ? " · hint" : ""}`)))),
        el("div", { class: "btn-row" },
          el("button", { class: "btn btn-primary", type: "button", onclick: () => renderWritingSession(body) }, "Practice again"),
          el("a", { class: "btn", href: "#kanji" }, "Back to kanji")))));
  }

  if (!items.length) {
    body.replaceChildren(el("div", { class: "empty" }, el("p", {}, "No kanji to practise yet."),
      el("a", { class: "btn", href: "#kanji" }, "Back to kanji")));
    return;
  }
  if (usedSource !== source) prefs.set("write.source", usedSource);
  show();
}

// A kanji: its strokes drawn in order, its readings and words; beside them a pad to write it.
async function renderKanjiDetail(body, ch) {
  const k = await api.get(`/api/kanji/${encodeURIComponent(ch)}`);
  prefetchSpeech(k.examples.map(e => e.word));
  const diagram = strokeDiagram(k.stroke_paths, { size: 200 });
  const kunForSpeech = r => r.replace(/[()]/g, "").replace(/\..*/, "");
  const reading = (label, jp, list, speakText) => list.length ? el("div", { class: "kanji-reading-card" },
    el("span", { class: "muted" }, label, " ", el("span", { lang: "ja" }, jp)),
    el("div", { class: "kanji-reading-row" },
      el("span", { class: "kanji-reading-values", lang: "ja" }, list.join("、")),
      speakButton(speakText(list[0])))) : "";
  const add = reviewsButton(k.status !== "locked", () => api.post(`/api/kanji/${encodeURIComponent(ch)}/learn`, {}));

  body.replaceChildren(el("div", { class: "word-page kanji-page" },
    el("div", { class: "page-top" },
      el("header", { class: "page-head word-hero" },
        el("a", { class: "back", href: "#kanji" }, "← Kanji"),
        el("div", { class: "word-hero-row" },
          el("h1", { class: "word-hero-jp", lang: "ja" }, k.kanji),
          el("div", { class: "word-hero-info" },
            el("span", { class: "word-hero-meaning" }, k.meanings.slice(0, 3).join(", ")),
            k.meanings.length > 3 ? el("span", { class: "muted" }, k.meanings.slice(3).join(", ")) : "",
            el("span", { class: "muted" }, `${KANJI_GROUPS[k.group][0]} · ${k.position} of ${k.group_size} · ${k.strokes} strokes`)))),
      el("div", { class: "word-hero-actions" }, add)),
    el("div", { class: "lesson-page-layout" },
      el("div", { class: "lesson-page-main" },
        el("div", { class: "kanji-detail-row" },
          el("section", { class: "lesson-part kanji-order", "aria-labelledby": "kanji-order-h" },
            el("div", { class: "lesson-part-head" }, el("h2", { id: "kanji-order-h" }, "Stroke order"),
              el("button", { class: "btn btn-ghost", type: "button", onclick: diagram.play }, icon("replay"), "Replay")),
            el("div", { class: "kanji-order-stage" }, diagram.node),
            el("span", { class: "muted kanji-credit" }, "Strokes from KanjiVG")),
          el("section", { class: "lesson-part", "aria-labelledby": "kanji-readings-h" },
            el("div", { class: "lesson-part-head" }, el("h2", { id: "kanji-readings-h" }, "Readings")),
            reading("On, from Chinese", "(音)", k.on, r => r),
            reading("Kun, Japanese", "(訓)", k.kun, kunForSpeech),
            !k.on.length && !k.kun.length ? el("p", { class: "muted" }, "No readings listed.") : "",
            k.lesson_label && el("p", { class: "muted" }, "First used in ", el("a", { href: `#lessons/${k.lesson}` }, k.lesson_label)))),
        el("section", { class: "lesson-part", "aria-labelledby": "kanji-words-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "kanji-words-h" }, "Words with ", el("span", { lang: "ja" }, k.kanji))),
          k.examples.length ? el("div", { class: "kanji-words" }, k.examples.map(x => el("div", { class: "kanji-word" },
            richEl("span", { class: "kanji-word-jp", lang: "ja" }, x.segments),
            el("span", { class: "muted kanji-word-reading", lang: "ja" }, x.reading),
            el("span", { class: "kanji-word-meaning" }, firstSense(x.meaning)),
            x.lesson ? el("span", { class: "tag" }, "lesson") : el("span"),
            speakButton(x.word))))
            : el("p", { class: "muted" }, "No example words for this kanji yet."))),
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-part kanji-write-card", "aria-label": "Write it" }, writingSection(k.stroke_paths, k.kanji)),
        el("nav", { class: "lesson-part lesson-side-card lesson-side-links", "aria-label": "Other kanji" },
          k.prev && el("a", { href: `#kanji/${encodeURIComponent(k.prev)}` }, "← ", el("span", { lang: "ja" }, k.prev)),
          k.next && el("a", { href: `#kanji/${encodeURIComponent(k.next)}` }, "Next kanji: ", el("span", { lang: "ja" }, k.next), " →"))))));
  window.scrollTo(0, 0);
  later(diagram.play, 250);
}
