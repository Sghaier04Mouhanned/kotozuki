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

function wordRow(w) {
  return el("a", { class: "list-row word-row", href: `#words/${w.id}` },
    el("i", { class: `dot ${w.status}`, title: w.status === "locked" ? "not studied" : w.status }),
    el("div", { class: "list-main" },
      el("div", { class: "list-title", lang: "ja" }, w.word, w.reading !== w.word && el("small", {}, w.reading)),
      el("div", { class: "list-sub" }, w.meaning, w.note && el("span", { class: "word-note", lang: "ja" }, ` · ${w.note}`))),
    w.lesson ? el("span", { class: "tag", title: "Taught in a lesson" }, "lesson") : el("span"));
}

async function renderWords() {
  const body = $("#words-body");
  if (routeArg) return renderWordDetail(body, decodeURIComponent(routeArg));
  const level = prefs.get("words.level", "N5");
  const filter = prefs.get("words.filter", "all");
  const { words: items } = await api.get(`/api/words?level=${level}`);
  const known = items.filter(w => w.status === "known" || w.status === "mastered").length;
  const studying = items.filter(w => w.status !== "locked").length;
  let query = "";
  let meaningStart = null;  // English matches only at the start of a word: "eat" is not "weather"
  let shown = WORDS_PAGE;

  const tabs = el("div", { class: "segmented" }, Object.keys(WORD_LEVELS).map(lvl =>
    el("button", { type: "button", class: lvl === level ? "active" : "",
      onclick: () => { prefs.set("words.level", lvl); renderWords(); } }, lvl)));
  const filters = el("div", { class: "segmented" }, [["all", "All"], ["new", "Not studied"], ["studying", "Studying"]].map(([f, label]) =>
    el("button", { type: "button", class: f === filter ? "active" : "",
      onclick: () => { prefs.set("words.filter", f); renderWords(); } }, label)));
  const learnBtn = el("button", { class: "btn btn-primary", type: "button", disabled: studying === items.length },
    el("span", { class: "arrow" }, "Add next 10 to reviews"));
  learnBtn.addEventListener("click", async () => {
    learnBtn.disabled = true;
    const { added } = await api.post("/api/words/learn-next", { level, count: 10 });
    refreshBadge();
    await renderWords();
    if (added.length) $("#words-added").textContent = `Added ${added.join("、")} to your reviews.`;
  });
  const search = el("input", { class: "word-search", type: "search", placeholder: "Search a word, reading or meaning",
    "aria-label": "Search the list", autocomplete: "off", spellcheck: "false" });
  const list = el("div", { class: "list word-list" });
  const more = el("button", { class: "btn btn-ghost", type: "button" });

  const matches = w => {
    if (filter === "new" && w.status !== "locked") return false;
    if (filter === "studying" && w.status === "locked") return false;
    return !query || w.word.includes(query) || w.reading.includes(query) || meaningStart.test(w.meaning);
  };
  function draw() {
    const visible = items.filter(matches);
    list.replaceChildren(...visible.slice(0, shown).map(wordRow));
    if (!visible.length) list.append(el("p", { class: "muted" },
      query ? `No words match in the ${level} list. Try another level.` : "No words match."));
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
    el("div", { class: "panel-head" },
      el("h2", {}, "Words"),
      tabs),
    el("p", { class: "muted", style: "margin-top:-.4rem" }, WORD_LEVELS[level],
      ". Words your lessons teach come first, then the most common. Tap a word for example sentences."),
    el("div", { class: "progress-line" },
      el("div", { class: "progress" }, el("div", { class: "progress-fill", style: `width:${items.length ? known / items.length * 100 : 0}%` })),
      el("span", {}, `${known} / ${items.length} known · ${studying} studying`)),
    el("div", { class: "kanji-actions" }, learnBtn,
      el("span", { class: "muted", id: "words-added", role: "status" })),
    el("div", { class: "word-tools" }, filters, search),
    el("div", { class: "legend" },
      el("span", {}, el("i", { class: "dot locked" }), "Not studied"),
      el("span", {}, el("i", { class: "dot learning" }), "Learning"),
      el("span", {}, el("i", { class: "dot known" }), "Known"),
      el("span", {}, el("i", { class: "dot mastered" }), "Mastered")),
    list,
    el("div", { class: "btn-row" }, more),
    el("p", { class: "credit" }, "Word lists: Jonathan Waller's JLPT lists (tanos.co.uk, CC BY), via open-anki-jlpt-decks (MIT). There has been no official JLPT word list since 2010."),
  );
  draw();
}

async function renderWordDetail(body, id) {
  const w = await api.get(`/api/words/${encodeURIComponent(id)}`);
  prefetchSpeech([w.reading, ...w.examples.map(e => e.jp)]);
  const add = el("button", { class: "btn btn-primary", type: "button", disabled: w.status !== "locked" },
    w.status === "locked" ? el("span", { class: "arrow" }, "Add to reviews") : "In your reviews ✓");
  add.addEventListener("click", async () => {
    add.disabled = true;
    await api.post(`/api/words/${encodeURIComponent(id)}/learn`, {});
    add.textContent = "In your reviews ✓";
    refreshBadge();
  });

  body.replaceChildren(
    el("div", { class: "lesson-head" },
      el("a", { class: "back", href: "#words" }, "← All words"),
      el("div", { class: "lesson-level" }, `${w.level} · ${w.position} / ${w.level_size}`)),
    el("div", { class: "word-detail" },
      el("div", { class: "word-detail-head" },
        wordRuby(w.word, w.parts, { class: "word-big" }),
        speakButton(w.reading)),
      !w.parts && w.reading !== w.word && el("div", { class: "word-detail-reading", lang: "ja" }, w.reading),
      el("h2", { class: "kanji-meaning" }, w.meaning),
      w.note && el("p", { class: "muted", lang: "ja" }, w.note),
      w.lesson_label && el("p", { class: "muted" }, "Taught in ", el("a", { href: `#lessons/${w.lesson}` }, w.lesson_label)),
      el("div", { class: "btn-row", style: "justify-content:flex-start" }, add)),
    el("div", { class: "lesson-section" },
      el("h3", {}, "Example sentences"),
      w.examples.length
        ? w.examples.map(e => el("div", { class: "example" },
            richEl("div", { class: "jp-line", lang: "ja" }, e.segments),
            el("div", { class: "en" }, e.en),
            el("a", { class: "example-source", href: e.href }, e.source),
            el("div", { class: "example-actions" }, speakButton(e.jp))))
        : el("p", { class: "muted" }, "None of your lessons or listening scripts use this word yet.")),
    el("div", { class: "lesson-actions" },
      w.prev && el("a", { class: "btn", href: `#words/${w.prev}` }, "← Previous word"),
      w.next && el("a", { class: "btn", href: `#words/${w.next}` }, "Next word →")),
  );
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

// Send a from-memory drawing to the review schedule; returns a short note to show.
async function recordWriting(ch, mistakes, { hinted, elapsedMs }) {
  try {
    const res = await api.post(`/api/kanji/${encodeURIComponent(ch)}/written`,
      { mistakes, hinted, elapsed_ms: elapsedMs });
    if (res.counted) return `Review updated (${res.rating}): next review ${timeUntil(res.next_due)}.`;
    if (res.reason === "reviewed_recently") return "Already reviewed recently, so the schedule wasn't changed.";
    return "Not in your reviews yet, so the schedule wasn't changed.";
  } catch {
    return "";
  }
}

function kanjiTile(k) {
  return el("a", { class: `kanji-tile cell ${k.status}`, href: `#kanji/${encodeURIComponent(k.kanji)}`,
    title: `${k.kanji}: ${k.meaning}` },
    el("span", { class: "k", lang: "ja" }, k.kanji),
    el("span", { class: "r" }, k.meaning));
}

async function renderKanji() {
  const body = $("#kanji-body");
  if (routeArg === "write") return renderWritingSession(body);
  if (routeArg) return renderKanjiDetail(body, decodeURIComponent(routeArg));
  const data = await api.get("/api/kanji");
  if (!data.available) {
    body.replaceChildren(el("div", { class: "empty" },
      el("h2", {}, "Kanji data isn't installed"),
      el("p", {}, "Download KANJIDIC2 (data/dict/kanjidic2.xml.gz) and KanjiVG (data/kanjivg) to use this section.")));
    return;
  }
  const group = prefs.get("kanji.group", "N5");
  const items = data.groups[group] || [];
  const known = items.filter(k => k.status === "known" || k.status === "mastered").length;
  const studying = items.filter(k => k.status !== "locked").length;

  const tabs = el("div", { class: "segmented" }, Object.entries(KANJI_GROUPS).map(([g, [label]]) =>
    el("button", { type: "button", class: g === group ? "active" : "",
      onclick: () => { prefs.set("kanji.group", g); renderKanji(); } }, label)));
  const learnBtn = el("button", { class: "btn btn-primary", type: "button", disabled: studying === items.length },
    el("span", { class: "arrow" }, "Add next 5 to reviews"));
  learnBtn.addEventListener("click", async () => {
    learnBtn.disabled = true;
    const { added } = await api.post("/api/kanji/learn-next", { group, count: 5 });
    refreshBadge();
    await renderKanji();
    if (added.length) $("#kanji-added").textContent = `Added ${added.join(" ")} to your reviews.`;
  });

  body.replaceChildren(
    el("div", { class: "panel-head" },
      el("h2", {}, "Kanji"),
      tabs),
    el("p", { class: "muted", style: "margin-top:-.4rem" }, KANJI_GROUPS[group][1],
      ". Tap a kanji for its stroke order, readings and example words."),
    el("div", { class: "progress-line" },
      el("div", { class: "progress" }, el("div", { class: "progress-fill", style: `width:${items.length ? known / items.length * 100 : 0}%` })),
      el("span", {}, `${known} / ${items.length} known · ${studying} studying`)),
    el("div", { class: "kanji-actions" }, learnBtn,
      el("a", { class: "btn", href: "#kanji/write" }, icon("pen"), "Writing practice"),
      el("span", { class: "muted", id: "kanji-added", role: "status" })),
    el("div", { class: "legend" },
      el("span", {}, el("i", { class: "dot locked" }), "Not studied"),
      el("span", {}, el("i", { class: "dot learning" }), "Learning"),
      el("span", {}, el("i", { class: "dot known" }), "Known"),
      el("span", {}, el("i", { class: "dot mastered" }), "Mastered")),
    el("div", { class: "kanji-grid" }, items.map(kanjiTile)),
    el("p", { class: "credit" }, "Readings and meanings: KANJIDIC2 (EDRDG, CC BY-SA 4.0). Stroke order: KanjiVG (Ulrich Apel, CC BY-SA 3.0)."),
  );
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

// Write kanji from memory: see the meaning and reading, draw the character.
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

  const sources = el("div", { class: "segmented" }, [["studied", "My kanji"], ["N5", "N5 list"], ["N4", "N4 list"], ["N3", "N3 list"], ["N2", "N2 list"], ["N1", "N1 list"]].map(([s, label]) =>
    el("button", { type: "button", class: s === source ? "active" : "",
      onclick: () => { prefs.set("write.source", s); renderWritingSession(body); } }, label)));

  function show() {
    if (i >= items.length) return summary();
    const item = items[i];
    const next = el("button", { class: "btn btn-primary", type: "button", hidden: true,
      onclick: () => { i++; show(); } }, el("span", { class: "arrow" }, i + 1 < items.length ? "Next kanji" : "See results"));
    let revealed = false;
    const note = el("div", { class: "muted write-note", role: "status" });
    const helpers = el("div", { class: "btn-row" },
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => { revealed = true; pad.reset("trace"); } }, "Show the kanji"),
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => { revealed = true; pad.showHint(); } }, "Hint for this stroke"),
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => { results.push({ kanji: item.kanji, mistakes: null, peeked: true }); i++; show(); } }, "Skip"));
    const pad = writingPad(item.stroke_paths, { mode: "memory", onDone: async (mistakes, info) => {
      helpers.hidden = true;  // once written, it can't be redone or skipped (that would count it twice)
      const peeked = revealed || info.hinted;
      const result = { kanji: item.kanji, mistakes, peeked, counted: false };
      results.push(result);
      answer.hidden = false;
      next.hidden = false;
      next.focus();
      note.textContent = await recordWriting(item.kanji, mistakes, { ...info, hinted: peeked });
      result.counted = note.textContent.startsWith("Review updated");
      refreshBadge();
    } });
    const answer = el("div", { class: "write-answer", hidden: true },
      el("span", { lang: "ja", class: "kanji-big", style: "font-size:2.5rem" }, item.kanji),
      el("a", { href: `#kanji/${encodeURIComponent(item.kanji)}` }, "Open kanji page"));
    body.replaceChildren(
      el("div", { class: "session-bar" },
        el("a", { class: "back", href: "#kanji" }, "← Kanji"),
        el("span", {}, `Kanji ${i + 1} / ${items.length}`),
        el("div", { class: "progress" }, el("div", { class: "progress-fill", style: `width:${i / items.length * 100}%` })),
        sources),
      el("div", { class: "card-stage" },
        el("div", { class: "prompt-label" }, `Write the kanji for (${item.strokes} strokes):`),
        el("div", { class: "quiz-meaning" }, `“${item.meanings.join(", ")}”`),
        el("div", { class: "muted", lang: "ja" }, [item.kun.join("、"), item.on.join("、")].filter(Boolean).join(" ・ ")),
        el("div", { class: "write-wrap" }, pad.canvas, pad.status, note, helpers),
        answer,
        next));
  }

  function summary() {
    const clean = results.filter(r => r.mistakes === 0 && !r.peeked).length;
    const counted = results.filter(r => r.counted).length;
    body.replaceChildren(el("div", { class: "empty" },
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
        el("a", { class: "btn", href: "#kanji" }, "Back to kanji"))));
  }

  if (!items.length) {
    body.replaceChildren(el("div", { class: "empty" }, el("p", {}, "No kanji to practise yet."),
      el("a", { class: "btn", href: "#kanji" }, "Back to kanji")));
    return;
  }
  if (usedSource !== source) prefs.set("write.source", usedSource);
  show();
}

async function renderKanjiDetail(body, ch) {
  const k = await api.get(`/api/kanji/${encodeURIComponent(ch)}`);
  prefetchSpeech(k.examples.map(e => e.word));
  const diagram = strokeDiagram(k.stroke_paths);
  const kunForSpeech = r => r.replace(/[()]/g, "");
  const reading = (label, list, speakText) => list.length ? el("div", { class: "kanji-reading" },
    el("span", { class: "label" }, label),
    el("span", { class: "values", lang: "ja" }, list.join("、")),
    speakButton(speakText(list[0]))) : "";

  const add = el("button", { class: "btn btn-primary", type: "button", disabled: k.status !== "locked" },
    k.status === "locked" ? el("span", { class: "arrow" }, "Add to reviews") : "In your reviews ✓");
  add.addEventListener("click", async () => {
    add.disabled = true;
    await api.post(`/api/kanji/${encodeURIComponent(ch)}/learn`, {});
    add.textContent = "In your reviews ✓";
    refreshBadge();
  });

  body.replaceChildren(
    el("div", { class: "lesson-head" },
      el("a", { class: "back", href: "#kanji" }, "← All kanji"),
      el("div", { class: "lesson-level" }, `${KANJI_GROUPS[k.group][0]} · ${k.position} / ${k.group_size} · ${k.strokes} strokes`)),
    el("div", { class: "kanji-detail" },
      el("div", { class: "kanji-stage" },
        diagram.node,
        el("button", { class: "btn btn-ghost", type: "button", onclick: diagram.play }, icon("replay"), "Replay strokes")),
      el("div", { class: "kanji-info" },
        el("div", { class: "kanji-big", lang: "ja" }, k.kanji),
        el("h2", { class: "kanji-meaning" }, k.meanings.join(", ")),
        reading("On (音)", k.on, r => r),
        reading("Kun (訓)", k.kun, kunForSpeech),
        k.lesson_label && el("p", { class: "muted" }, "First used in ",
          el("a", { href: `#lessons/${k.lesson}` }, k.lesson_label)),
        el("div", { class: "btn-row", style: "justify-content:flex-start" }, add))),
    writingSection(k.stroke_paths, k.kanji),
    el("div", { class: "lesson-section" },
      el("h3", {}, "Example words"),
      el("table", { class: "vocab-table" }, el("tbody", {}, k.examples.map(x =>
        el("tr", {},
          el("td", {}, richEl("div", { class: "vw", lang: "ja" }, x.segments)),
          el("td", { class: "vr", lang: "ja" }, x.reading),
          el("td", { class: "vm" }, x.meaning, x.lesson ? el("span", { class: "tag", style: "margin-left:.4rem" }, "lesson") : ""),
          el("td", {}, speakButton(x.word))))))),
    el("div", { class: "lesson-actions" },
      k.prev && el("a", { class: "btn", href: `#kanji/${encodeURIComponent(k.prev)}` }, `← ${k.prev}`),
      k.next && el("a", { class: "btn", href: `#kanji/${encodeURIComponent(k.next)}` }, `${k.next} →`)),
  );
  window.scrollTo(0, 0);
  later(diagram.play, 250);
}
