"use strict";

// Kotozuki's page, part 5 of 13: the Practice page and the Review tab. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= the Practice page ================= */

// The review parts: the key in /api/practice, the label, and the Review page's "what" for it.
const STUDY_PARTS = [["kana", "Kana", "kana"], ["words", "Words", "words"], ["sentences", "Sentences", "sentences"],
  ["corrections", "Corrections", "mistakes"], ["kanji", "Kanji", "kanji"]];

async function renderStudy() {
  const body = $("#study-body");
  const [ov, opts] = await Promise.all([
    api.get(`/api/practice?tz=${new Date().getTimezoneOffset()}`),
    api.get("/api/quiz/options").catch(() => null),
  ]);
  updateBadge(ov.due_count);
  const size = Number(prefs.get("review.size", 20)) || 0;
  const session = size > 0 ? Math.min(size, ov.due_count) : ov.due_count;
  const minutes = Math.max(1, Math.round(session * ov.seconds_per_card / 60));
  const review = (what = "all") => { prefs.set("review.what", what); location.hash = "#review"; };
  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const comeDue = n => `come${n === 1 ? "s" : ""} due in the next 24 hours.`;

  // --- the cards due now, by part, and the week ahead ---
  const big = el("div", { class: "study-count" }, String(ov.due_count));
  const parts = STUDY_PARTS.filter(([key]) => ov.due[key]);
  const partPick = el("div", { class: "study-parts-pick", hidden: true },
    parts.map(([key, label, what]) => el("button", { class: "btn", type: "button", onclick: () => review(what) },
      `${label} `, el("b", {}, ov.due[key]))));
  const pickPart = el("button", { class: "btn", type: "button", "aria-expanded": "false",
    onclick: () => {
      partPick.hidden = !partPick.hidden;
      pickPart.setAttribute("aria-expanded", String(!partPick.hidden));
      if (!partPick.hidden) unfold(partPick);
    } }, "Review one part");
  const pile = el("div", { class: "study-pile", "aria-hidden": "true" },
    el("i"), el("i"), el("i", { lang: "ja" }, ov.face || "茶"));
  const reviewMain = el("div", { class: "study-review-main" },
    el("div", { class: "study-due" }, pile,
      el("div", {}, big, el("div", { class: "muted" }, ov.due_count === 1 ? "card due now" : "cards due now"))),
    parts.length ? el("ul", { class: "study-chips", "aria-label": "What is due" },
      parts.map(([key, label]) => el("li", {}, `${label} `, el("b", {}, ov.due[key])))) : "",
    ov.due_count
      ? el("div", { class: "study-actions" },
          el("button", { class: "btn btn-primary", type: "button", onclick: () => review() },
            session < ov.due_count ? `Start a ${session}-card session` : ov.due_count === 1 ? "Review the card" : `Review all ${ov.due_count} cards`),
          parts.length > 1 ? pickPart : "",
          el("span", { class: "muted study-note" }, "The cards you're likeliest to remember come first."))
      : el("div", { class: "study-actions" },
          el("a", { class: "btn btn-primary", href: "#lessons" }, "Learn something new"),
          el("span", { class: "muted study-note" }, ov.next_day ? `${count(ov.next_day, "card")} ${comeDue(ov.next_day)}`
            : "Learn kana, words or a lesson to fill your reviews.")),
    partPick);

  const today = new Date();
  const days = ov.week.map((n, i) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    return { n, jp: WEEKDAYS_JA[day.getDay()], name: i ? day.toLocaleDateString(undefined, { weekday: "long" }) : "Today" };
  });
  const most = Math.max(1, ...ov.week);
  const bars = days.map((d, i) => el("div", { class: `study-day${i ? "" : " today"}`, title: `${d.name}: ${count(d.n, "card")}` },
    el("div", { class: "study-bar", style: `height:${Math.max(d.n ? 6 : 2, d.n / most * 82)}%` }),
    el("span", { lang: "ja" }, d.jp)));
  const week = el("div", { class: "study-week" },
    el("div", { class: "study-week-head" }, el("b", {}, "The week ahead"), el("span", { class: "muted" }, "cards due each day")),
    el("div", { class: "study-bars", role: "img", "aria-label": `Cards due: ${days.map(d => `${d.name} ${d.n}`).join(", ")}` }, bars),
    el("p", { class: "muted" }, ov.next_day ? `${count(ov.next_day, "more card")} ${comeDue(ov.next_day)}`
      : "Nothing more comes due in the next 24 hours."));

  // --- quizzes: two ready-made ones, or choose ---
  const presets = opts ? quizPresets(opts).filter(p => p.key !== "saved") : [];
  const quiz = el("section", { class: "study-card", "aria-labelledby": "study-quiz" },
    el("div", { class: "study-card-head" }, el("h2", { id: "study-quiz" }, "Quiz"), el("span", { lang: "ja", class: "muted" }, "小テスト")),
    presets.length ? presets.map(p => el("button", { class: "study-preset", type: "button",
      onclick: () => { quizLaunch = p; location.hash = "#quiz"; } },
      el("span", {}, el("b", {}, p.title), el("span", { class: "muted" }, `${p.sub} · ${p.count} questions`)),
      el("span", { class: "study-go" }, "Start")))
      : el("p", { class: "muted" }, "Finish your first lesson and a quiz on it shows up here."),
    el("a", { class: "study-more", href: "#quiz" }, "Choose lessons and question types"));

  // --- mock tests: the last score, or a first one ---
  const m = ov.mock;
  const level = m?.level || (opts ? learnerLevel(opts.lessons) : "N5");
  const ring = m ? el("div", { class: `study-ring${m.passed ? " passed" : ""}`, style: `--p:${Math.round(m.score / m.max * 100)}`,
    role: "img", "aria-label": `${m.score} of ${m.max} points` }, el("span", {}, m.score)) : "";
  const mockCard = el("section", { class: "study-card", "aria-labelledby": "study-mock" },
    el("div", { class: "study-card-head" }, el("h2", { id: "study-mock" }, "Mock tests"), el("span", { lang: "ja", class: "muted" }, "模試")),
    el("div", { class: "study-mock" }, ring,
      el("div", {}, el("b", {}, `${level} mock test`),
        el("p", { class: "muted" }, m
          ? `Last score ${m.score} of ${m.max}, on ${storyDate(m.finished_at, { day: "numeric", month: "long" })}. The pass mark is ${m.pass_mark}.`
          : "Like the JLPT, against the clock, at about half the real length."))),
    el("div", { class: "study-actions" },
      el("button", { class: "btn", type: "button", onclick: () => { mockLaunch = level; location.hash = "#mock"; } },
        m ? `Take the ${level} test again` : `Take the ${level} test`),
      el("a", { class: "study-more", href: "#mock" }, "All levels")));

  // --- what was answered wrong this week, to look at again (nothing is graded) ---
  const missedList = el("ul", { class: "missed-list", hidden: true }, ov.missed.map(x => el("li", {},
    el("span", { class: "missed-ask", lang: "ja" }, x.ask, x.reading ? el("span", { class: "muted" }, ` ${x.reading}`) : ""),
    el("span", { class: "missed-answer", lang: /[぀-ヿ㐀-鿿]/.test(x.answer || "") ? "ja" : null }, x.answer || ""),
    x.say ? speakButton(x.say) : el("span"))));
  const note = el("p", { class: "muted study-missed-note", hidden: true },
    "They come back in your reviews on their own. Looking at them here doesn't change that.");
  const goOver = el("button", { class: "btn btn-ghost study-go-over", type: "button", "aria-expanded": "false",
    onclick: () => {
      missedList.hidden = note.hidden = !missedList.hidden;
      goOver.setAttribute("aria-expanded", String(!missedList.hidden));
      goOver.textContent = missedList.hidden ? "Go over them" : "Hide them";
      if (!missedList.hidden) unfold(missedList);
    } }, "Go over them");
  const missed = ov.missed_count ? el("section", { class: "study-missed", "aria-labelledby": "study-missed" },
    el("div", { class: "study-missed-row" },
      el("b", { id: "study-missed" }, "Missed this week"),
      ov.missed.map(x => el("span", { class: "study-miss", lang: "ja" }, x.reading ? `${x.ask} ${x.reading}` : x.ask)),
      ov.missed_count > ov.missed.length ? el("span", { class: "muted" }, `and ${ov.missed_count - ov.missed.length} more`) : "",
      goOver),
    missedList, note) : "";

  const waiting = session < ov.due_count ? `A ${session}-card session takes` : ov.due_count === 1 ? "It takes" : "They take";
  body.replaceChildren(
    pageHead("練習", ov.due_count ? "What to practise today" : "All caught up", ov.due_count
      ? `${count(ov.due_count, "card is", "cards are")} waiting. ${waiting} about ${count(minutes, "minute")}.`
      : "No cards are due. A quiz or a mock test keeps things fresh meanwhile."),
    el("section", { class: "study-review", "aria-label": "Review" }, reviewMain, week),
    el("div", { class: "study-pair" }, quiz, mockCard),
    missed);

  // The count and the week's bars come up the first time each day; afterwards they're simply there.
  if (prefs.get("study.shown", null) !== today.toDateString()) {
    prefs.set("study.shown", today.toDateString());
    countUp(big, ov.due_count);
    bars.forEach((b, i) => anim(b.firstChild, motionOK() ? [{ transform: "scaleY(0)" }, { transform: "none" }] : [{ opacity: 0 }, { opacity: 1 }],
      { duration: 420, delay: 80 + i * 50 }));
  }
}

/* ================= review: Moonrise ================= */

// The session is a night sky (言月, "word moon"). Each card is a dark moon low over the hills; its answer
// fills the moon with light. A card you knew flies up to its place on an arc of small moons, as full as
// its grade; one you missed sinks behind the hills, and the next moon rises from there. By the end the
// sky holds the session. In focus mode: no menus while the cards are up.

const GRADES = [["again", "Again"], ["hard", "Hard"], ["good", "Good"], ["easy", "Easy"]];
const GRADE_PHASE = { again: 0, hard: .28, good: .68, easy: 1 };  // how much of its moon a grade lights
const ORB_DIM = .045;  // the thin crescent of a card not answered yet

// A small moon, lit from the right as far as `f` (0 to 1).
const phaseMoon = f => svg("svg", { class: "phase", viewBox: "0 0 24 24", "aria-hidden": "true" },
  [svg("circle", { class: "phase-dark", cx: 12, cy: 12, r: 11 })].concat(f > 0 ? svg("path", { class: "phase-lit", d: moonPath(12, 12, 11, f) }) : []));

// The lit part of a card's moon, `r` pixels in radius, as a clip-path.
function orbClip(k, r) {
  k = Math.min(.999, Math.max(.001, k));
  return `path("M${r} 0A${r} ${r} 0 0 1 ${r} ${2 * r}A${(Math.abs(1 - 2 * k) * r).toFixed(2)} ${r} 0 0 ${k < .5 ? 0 : 1} ${r} 0Z")`;
}

// Calendar days from now to a moment (0: still today).
function daysAhead(ts, now = Date.now()) {
  const day = ms => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000; };
  return Math.max(0, day(ts * 1000) - day(now));
}

// The day a card would come back after `seconds`: "today", "tomorrow", "Tue 5 Jan", "March 2027".
function dayAhead(seconds) {
  const at = new Date(Date.now() + seconds * 1000), n = daysAhead(at / 1000);
  if (n < 2) return n ? "tomorrow" : "today";
  return at.toLocaleDateString(undefined, n < 300 ? { weekday: "short", day: "numeric", month: "short" } : { month: "long", year: "numeric" });
}

// Where a sentence was corrected: what both versions start and end with, and what is between them.
function changedPart(wrong, right) {
  const a = [...wrong], b = [...right];
  let s = 0, e = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  while (e < a.length - s && e < b.length - s && a.at(-1 - e) === b.at(-1 - e)) e++;
  const cut = list => list.slice(s, list.length - e).join("");
  return { before: a.slice(0, s).join(""), from: cut(a), to: cut(b), after: a.slice(a.length - e).join("") };
}

// The gap of a sentence ("（　）", or "＿＿" for a word left out) as a box its answer can drop into.
function openGaps(node) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  let text;
  while ((text = walker.nextNode())) {
    const m = text.data.match(/（　）|＿＿/);
    if (!m) continue;
    const hole = text.splitText(m.index);
    hole.splitText(m[0].length);
    hole.replaceWith(el("span", { class: "orb-gap" }));
    break;
  }
  return node;
}

// A stroke of the red pen, for a wrong word or a wrong answer.
const penStroke = () => svg("svg", { class: "orb-pen", viewBox: "0 0 130 12", preserveAspectRatio: "none", "aria-hidden": "true" },
  svg("path", { pathLength: 1, d: "M2 8C24 3 48 10 70 5S112 7 128 3" }));

// A line drawn from its start to its end (its path has pathLength 1).
function drawLine(path, duration, delay = 0) {
  path.style.strokeDasharray = "1 1.2";
  return anim(path, motionOK() ? [{ strokeDashoffset: 1.05 }, { strokeDashoffset: 0 }] : [{ opacity: 0 }, { opacity: 1 }],
    motionOK() ? { duration, delay, easing: "cubic-bezier(.5,.1,.3,1)" } : { duration: 160 });
}

// A kanji in strokes (KanjiVG), faint underneath, ready to be written over in order.
const orbStrokes = (paths, char) => svg("svg", { class: "orb-strokes", viewBox: "0 0 109 109", role: "img", "aria-label": char },
  [svg("g", { class: "ghost" }, paths.map(d => svg("path", { d }))), svg("g", { class: "ink" }, paths.map(d => svg("path", { d, pathLength: 1 })))]);

// The maria: the moon's darker patches.
const orbSea = () => svg("svg", { class: "orb-sea", viewBox: "0 0 100 100", "aria-hidden": "true" }, svg("path", {
  d: "M22 34c4-10 16-15 24-10s2 12-6 15-8 11-14 10-7-7-4-15ZM56 20c6-4 15 0 17 6s-6 9-12 7-10-9-5-13ZM62 52c8-5 19-1 20 8s-9 14-17 12-13-14-3-20ZM30 62c6-3 13 1 12 8s-9 9-14 5-4-10 2-13ZM50 84c5-2 12-1 12 3s-9 5-13 3-3-5 1-6Z" }));

// A card as a moon. The question is on it twice: on its dark side, and in dark letters on its light,
// which is clipped to the lit part.
// q: { tag, ask, mid(): what is asked, field: { hint, label, ja, area } or none, under: its English (inside the
//      moon, or below it on a phone) }
function orbCard(q) {
  const f = q.field;
  const input = f ? el(f.area ? "textarea" : "input", { class: "orb-input", rows: f.area ? 2 : null, type: f.area ? null : "text",
    lang: f.ja ? "ja" : null, placeholder: f.hint, "aria-label": f.label, autocomplete: "off", autocapitalize: "off",
    spellcheck: "false", enterkeyhint: "go" }) : null;
  const face = live => el("div", { class: "orb-face" },
    q.tag ? el("div", { class: "orb-tag" }, q.tag) : "",
    q.ask ? el("div", { class: "orb-ask" }, q.ask) : "",
    el("div", { class: "orb-mid" }, q.mid(live),
      q.under ? el("div", { class: "orb-en" }, q.under) : "",
      f ? el("div", { class: `orb-field${f.area ? " area" : ""}` }, live ? input : el("span", { class: "orb-typed", lang: f.ja ? "ja" : null })) : ""));
  const base = el("div", { class: "orb-base" }, face(true));
  const lit = el("div", { class: "orb-lit", "aria-hidden": "true", inert: true }, orbSea(), face(false));
  const halo = el("div", { class: "orb-halo" });
  const orb = el("div", { class: "orb" }, halo, base, lit);
  const answer = el("div", { class: "orb-answer", inert: true, "aria-hidden": "true" });
  const under = q.under ? el("p", { class: "orb-under" }, q.under) : null;
  return { node: el("article", { class: "orb-card" }, orb, under, answer), orb, base, lit, halo, input, answer, under, k: ORB_DIM };
}

// Long questions are set smaller until they fit their moon.
function fitOrb(card) {
  const mid = card.base.querySelector(".orb-mid");
  if (!mid?.clientHeight) return;
  for (let fit = 1; fit > .6; fit -= .05) {
    card.orb.style.setProperty("--fit", fit.toFixed(2));
    if (mid.scrollHeight <= mid.clientHeight + 1 && mid.scrollWidth <= mid.clientWidth + 1) break;
  }
}

// The session's score as an ensō painted with a dry brush: three bristles and a stray one.
function sessionEnso(known, total) {
  const turn = known / total * Math.PI * 1.95;
  const bristle = (off, len, width) => {
    const pts = [];
    for (let a = 0; a <= turn * len; a += .03) {
      const r = 92 + off * Math.min(1, a * 1.4) + 1.4 * Math.sin(a + .6), t = a + .1;
      pts.push(`${(110 + r * Math.sin(t)).toFixed(1)} ${(110 - r * Math.cos(t)).toFixed(1)}`);
    }
    return svg("path", { class: "ink", pathLength: 1, d: `M${pts.join("L")}`, "stroke-width": width });
  };
  return el("div", { class: "review-enso", role: "img", "aria-label": `${known} of ${total} known` },
    svg("svg", { viewBox: "0 0 220 220", "aria-hidden": "true" },
      [svg("circle", { class: "track", cx: 110, cy: 110, r: 92 }),
        ...(known ? [[0, 1, 9], [5.5, .93, 4], [-5.5, .86, 3], [8.5, .7, 1.6]].map(b => bristle(...b)) : [])]),
    el("b", { "aria-hidden": "true" }, String(known)), el("span", { "aria-hidden": "true" }, `of ${total} known`));
}

async function renderReview() {
  const room = $("#review-room"), stage = $("#review-stage"), slot = $("#review-slot"), arc = $("#review-arc"),
    tools = $("#review-tools"), endBox = $("#review-end"), live = $("#review-live"), exit = $("#review-exit-label");
  const focusOn = on => document.body.classList.toggle("focus-mode", on);
  const clear = () => { [stage, slot, arc, tools, endBox, $("#review-keys"), $("#review-progress")].forEach(n => n.replaceChildren()); };
  const small = () => matchMedia("(max-width: 860px)").matches;
  const glide = (from, to, ms, step) => tween(ms, e => step(from + (to - from) * e));
  room.classList.remove("ended");
  clear();
  if (!$("#due-badge").hidden) focusOn(true);  // cards are due: straight into the night, without a flash of the menus
  if (!$("#review-sky").children.length) {  // the stars, always in the same places
    let seed = 7;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    $("#review-sky").append(...Array.from({ length: 60 }, () => {
      const d = (1 + rnd() * 1.7).toFixed(1);
      return el("i", { style: `left:${(rnd() * 100).toFixed(1)}%;top:${(rnd() * 64).toFixed(1)}%;width:${d}px;height:${d}px;opacity:${(.2 + rnd() * .55).toFixed(2)}` });
    }));
  }

  /* ---- the session's settings, behind the sliders button ---- */
  const settingsBtn = $("#review-settings"), options = $("#review-options");
  const showOptions = open => { options.classList.toggle("open", open); settingsBtn.setAttribute("aria-expanded", String(open)); };
  showOptions(false);
  settingsBtn.onclick = () => showOptions(!options.classList.contains("open"));
  // Before the other handlers (capture): Esc closes a word's popup or the settings first, then ends the session.
  const onEscape = e => {
    if (e.key !== "Escape" || !document.body.classList.contains("focus-mode") || wordPopup) return;
    if (options.classList.contains("open")) { showOptions(false); settingsBtn.focus(); }
    else location.hash = "#study";
  };
  document.addEventListener("keydown", onEscape, true);

  // The answer said aloud, or not: the speaker at the top and the box in the settings are one switch.
  const autoplay = $("#opt-autoplay"), soundBtn = $("#review-sound");
  const showSound = () => {
    soundBtn.replaceChildren(icon(autoplay.checked ? "sound" : "mute"));
    soundBtn.setAttribute("aria-pressed", String(autoplay.checked));
  };
  autoplay.checked = prefs.get("autoplay", true);
  autoplay.onchange = () => { prefs.set("autoplay", autoplay.checked); showSound(); };
  soundBtn.onclick = () => { autoplay.checked = !autoplay.checked; autoplay.onchange(); };
  showSound();

  // Cards a session (0: every card due). With more due, the end of a session offers the next one.
  const sizeSelect = $("#opt-session-size");
  let size = Number(prefs.get("review.size", 20));
  sizeSelect.value = String(size);
  if (!sizeSelect.value) { size = 20; sizeSelect.value = "20"; }
  sizeSelect.onchange = () => { size = Number(sizeSelect.value); prefs.set("review.size", size); };
  const sessionOver = () => size > 0 && session.reviewed >= size;
  // What to review: everything due, or one part (kana, saved words, one JLPT level's words, corrections, kanji).
  const whatSelect = $("#opt-review-what");
  let what = prefs.get("review.what", "all");
  whatSelect.value = what;
  if (!whatSelect.value) { what = "all"; whatSelect.value = "all"; }
  const reload = () => { cardKeys = null; slot.replaceChildren(); loadBatch().catch(showError); };
  whatSelect.onchange = () => { what = whatSelect.value; prefs.set("review.what", what); reload(); };
  // Kanji cards can be answered by writing them; the drawing grades the card instead of self-grading.
  const writeKanji = $("#opt-write-kanji");
  writeKanji.checked = prefs.get("review.writeKanji", false);
  writeKanji.onchange = () => { prefs.set("review.writeKanji", writeKanji.checked); reload(); };

  /* ---- the session ---- */
  // done: every card answered, in order ({rating, face, due}): its moon on the arc and at the end.
  // missed: the cards answered wrong this session, listed at the end ({key, ask, answer, say}).
  // last: the last answer, which can be taken back ({kind, reviewId, show, missKey}).
  // view: counts the cards shown, so a timer or an answer from a card no longer shown does nothing.
  // celebrated: the end of this session has had its count-up.
  const fresh = () => ({ reviewed: 0, correct: 0, done: [], missed: [], last: null, celebrated: false });
  const session = { ...fresh(), view: 0 };
  let sky = { grades: [], total: 1 };     // the arc: the moons in their places, and how many there will be
  let shown = null;                       // the card up now
  let coming = null;                      // an undone answer: the next card shown comes back from its place
  let leaving = Promise.resolve();        // the last card on its way out
  let busy = false;                       // an answer is on its way to the server
  let passing = false;                    // going over the missed cards: nothing to undo there
  const flying = new Set();               // moons not in their place yet

  let cardKeys = null;                    // what the shown card does with a key
  addKeyHandler(e => {
    const t = e.target;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && session.last && !passing) {
      if ((t.tagName === "INPUT" || t.tagName === "TEXTAREA") && !t.readOnly && t.value) return;  // undo typing
      e.preventDefault();
      return undoLast();
    }
    if (!cardKeys || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || t.closest?.(".review-top, .word-popup")) return;
    if ((e.key === "Enter" || e.key === " ") && t.closest?.("button, a")) return;  // a focused button acts by itself
    cardKeys(e);
  });
  onCleanup(() => {
    session.view++;
    document.removeEventListener("keydown", onEscape, true);
    watcher.disconnect();
    focusOn(false);
    showOptions(false);
    room.classList.remove("ended");
    clear();
  });

  // The keys the shown card answers to.
  const keys = (...pairs) => $("#review-keys").replaceChildren(
    ...[...pairs, ...(session.last && !passing ? [["Ctrl+Z", "undo"]] : [])].map(([key, text]) => el("span", {}, el("kbd", {}, key), ` ${text}`)));
  const miss = (key, ask, answer, say) => {
    if (session.missed.some(m => m.key === key)) return null;
    session.missed.push({ key, ask, answer, say });
    return key;
  };
  // An answer counted. res: what the server said of it ({review_id, next_due}).
  function answered(q, rating, res) {
    session.reviewed++;
    if (rating !== "again") session.correct++;
    session.done.push({ rating, face: q.face, due: res.next_due });
    const missKey = rating === "again" ? miss(...q.miss) : null;
    session.last = res.review_id ? { kind: q.kind, reviewId: res.review_id, show: q.show, missKey } : null;
  }
  // Undo: the card's schedule goes back to what it was, and the card is shown again.
  async function undoLast() {
    const last = session.last;
    if (!last || busy) return;
    busy = true;
    try {
      await api.post("/api/review/undo", { kind: last.kind, review_id: last.reviewId });
      session.last = null;
      session.reviewed--;
      const { rating } = session.done.pop();
      if (rating !== "again") session.correct--;
      if (last.missKey) session.missed = session.missed.filter(m => m.key !== last.missKey);
      flying.clear();
      coming = { rating, at: session.reviewed };
      last.show();
    } catch (err) {
      session.last = null;
      toast(err.message);
    } finally {
      busy = false;
    }
  }
  // The top of the page: which card this is, and Undo.
  function showMeter(text, label) {
    $("#review-progress").replaceChildren(el("span", { class: "review-count", "aria-label": label }, text),
      el("button", { class: "btn btn-ghost undo-btn", type: "button", onclick: undoLast, disabled: !session.last || passing,
        "aria-label": "Undo the last answer", title: "Take back your last answer (Ctrl+Z)" }, icon("replay"), el("span", {}, "Undo")));
  }
  const total = remaining => session.reviewed + (size > 0 ? Math.min(remaining, size - session.reviewed) : remaining);

  /* ---- the arc of small moons, from one horizon to the other ---- */
  // Its places for the stretch of the session card `i` is in (40 at a time, 20 on a phone).
  function arcPlaces(i) {
    const per = small() ? 20 : 40, start = Math.floor(i / per) * per, n = Math.max(1, Math.min(per, sky.total - start));
    const w = room.clientWidth, h = $("#review-hills").offsetTop + 60;
    const [rx, ry, y0] = small() ? [w * .41, 40, 122] : [Math.min(w * .45, 620), h - 88, h];
    const at = t => {
      const a = Math.PI * (small() ? .97 - .94 * t : .93 - .86 * t);
      return [w / 2 + rx * Math.cos(a), y0 - ry * Math.sin(a)];
    };
    const line = Array.from({ length: 41 }, (_, k) => at(k / 40));
    const length = line.slice(1).reduce((sum, p, k) => sum + Math.hypot(p[0] - line[k][0], p[1] - line[k][1]), 0);
    return { start, n, line, size: Math.max(8, Math.min(26, length / n * .72)), place: k => at(n < 2 ? .5 : (k - start) / (n - 1)) };
  }
  function drawArc() {
    if (!document.body.classList.contains("focus-mode") || room.classList.contains("ended")) return arc.replaceChildren();
    const now = Math.min(sky.grades.length, Math.max(0, sky.total - 1));
    const { start, n, line, size: d, place } = arcPlaces(now);
    arc.style.setProperty("--m", `${d.toFixed(1)}px`);
    arc.replaceChildren(
      svg("svg", {}, svg("path", { d: `M${line.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L")}` })),
      ...Array.from({ length: n }, (_, k) => {
        const i = start + k, grade = sky.grades[i], [x, y] = place(i);
        const set = grade && !flying.has(i);
        return el("i", { class: set ? `set${grade === "again" ? " miss" : ""}` : i === sky.grades.length ? "now" : "",
          "data-i": i, style: `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px` }, set ? phaseMoon(GRADE_PHASE[grade]) : "");
      }));
  }
  // From where a card's moon is to its place on the arc.
  function toArc(orb, i) {
    const { place, size: d } = arcPlaces(i), [x, y] = place(i), a = orb.getBoundingClientRect(), r = room.getBoundingClientRect();
    return { dx: r.left + x - a.left - a.width / 2, dy: r.top + y - a.top - a.height / 2, s: d / a.width };
  }

  /* ---- how a moon moves ---- */
  // Its lit part, and what it throws over the sky.
  function light(card, k, glow = true) {
    card.k = k;
    card.lit.style.clipPath = orbClip(k, card.orb.offsetWidth / 2);
    card.halo.style.opacity = Math.max(0, k - .1).toFixed(3);
    if (glow) room.style.setProperty("--lum", Math.max(0, k - .05).toFixed(3));
  }
  function moonrise(card, first, mine) {
    const lum = Number(room.style.getPropertyValue("--lum")) || 0;
    glide(lum, 0, 500, v => {
      if (!mine() || card.k > ORB_DIM) return;
      room.style.setProperty("--lum", v.toFixed(3));
      if (v < .02) room.style.setProperty("--gx", "50%");
    });
    if (!motionOK()) return rise(card.node);
    return anim(card.orb, [{ transform: `translateY(${card.orb.offsetWidth * 1.15}px)` }, { transform: "none" }],
      { duration: first ? 1000 : 820, delay: first ? 0 : 60, easing: "cubic-bezier(.16,.72,.28,1)" });
  }
  // An answer taken back: its small moon comes down out of the sky (one that had set rises again).
  function comeBack(card, { rating, at }, mine) {
    if (rating === "again" || !motionOK()) return moonrise(card, false, mine);
    room.style.setProperty("--lum", 0);
    room.style.setProperty("--gx", "50%");
    const { dx, dy, s } = toArc(card.orb, at);
    card.node.style.zIndex = 4;
    anim(card.orb, [{ transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transform: "none" }], { duration: 660 })
      .finished.then(() => { card.node.style.zIndex = ""; }, () => {});
  }
  // The answer: light crosses the moon, the sky brightens, the moon makes room and its answer comes out of a blur.
  function moonlight(card, mine) {
    glide(ORB_DIM, 1, 950, v => { if (mine()) light(card, v); });
    glide(0, 1, 760, v => {
      card.node.style.setProperty("--o", v.toFixed(4));
      if (mine() && !small()) room.style.setProperty("--gx", `${(50 - 21 * v).toFixed(2)}%`);
    });
  }
  const outOfBlur = (nodes, delay = 0) => nodes.forEach((n, i) => anim(n, motionOK()
    ? [{ opacity: 0, filter: "blur(10px)", transform: "translateY(8px)" }, { opacity: 1, filter: "blur(0)", transform: "none" }]
    : [{ opacity: 0 }, { opacity: 1 }], motionOK() ? { duration: 460, delay: delay + i * 110 } : { duration: 160 }));
  // An answered card leaves: up to its place in the sky, or down behind the hills.
  async function leave(card, rating, i) {
    const { node, orb } = card, over = { fill: "forwards" };
    node.classList.add("leaving");
    node.inert = true;
    if (!motionOK()) {
      await anim(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, ...over }).finished.catch(() => {});
      return node.remove();
    }
    anim(card.answer, [{ opacity: 1 }, { opacity: 0, filter: "blur(8px)" }], { duration: 200, ...over });
    if (rating === "again") {
      glide(1, .02, 520, v => light(card, v, false));
      await anim(orb, [{ transform: "none" }, { transform: `translateY(${orb.offsetWidth * 1.2}px)` }],
        { duration: 680, easing: "cubic-bezier(.5,0,.8,.5)", ...over }).finished.catch(() => {});
      return node.remove();
    }
    node.style.zIndex = 4;
    node.querySelectorAll(".orb-face").forEach(f => anim(f, [{ opacity: 1 }, { opacity: 0 }], { duration: 240, ...over }));
    glide(1, GRADE_PHASE[rating], 560, v => light(card, v, false));
    const { dx, dy, s } = toArc(orb, i), path = [];
    for (let t = 0; t <= 1.001; t += .1) {
      const x = dx * t * t * (3 - 2 * t), y = dy * (1 - (1 - t) ** 2) - Math.sin(Math.PI * t) * 24;
      path.push({ transform: `translate(${x}px, ${y}px) scale(${1 + (s - 1) * (1 - (1 - t) ** 2.4)})` });
    }
    await anim(orb, path, { duration: 760, easing: "cubic-bezier(.4,.1,.4,1)", ...over }).finished.catch(() => {});
    node.remove();
    if (!flying.delete(i)) return;  // undone meanwhile
    drawArc();
    anim(arc.querySelector(`[data-i="${i}"]`), [{ transform: "scale(1.7)" }, { transform: "none" }], { duration: 320 });
  }
  // The window changed size, or a font arrived: everything is measured again.
  const watcher = new ResizeObserver(() => {
    drawArc();
    if (shown?.node.isConnected) { fitOrb(shown); light(shown, shown.k, false); }
  });
  watcher.observe(room);

  // A new card's moon is put up over the hills; the one before, if it hasn't left by itself, fades.
  function putUp(card, mine) {
    focusOn(true);
    room.classList.remove("ended");
    exit.textContent = "End session";
    endBox.replaceChildren();
    if (scrollY > 0) window.scrollTo(0, 0);
    const first = !stage.children.length;
    stage.querySelectorAll(".orb-card:not(.leaving)").forEach(old => {
      old.inert = true;
      old.classList.add("leaving");
      anim(old, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }).finished.then(() => old.remove(), () => old.remove());
    });
    shown = card;
    stage.append(card.node);
    drawArc();
    fitOrb(card);
    document.fonts?.ready.then(() => { if (mine()) fitOrb(card); });
    light(card, ORB_DIM, false);
    const back = coming;
    coming = null;
    if (back) comeBack(card, back, mine); else moonrise(card, first, mine);
  }

  /* ---- one card, whatever it asks ---- */
  // Besides what orbCard shows, q has:
  //   check(typed, ms)   what the server or the page thinks of what was typed: { right (true, false, or null: not
  //                      said), note, diff, gap (what goes in the gap), alt (another way to count it), sent }
  //   must               the card is answered by typing: left empty, it counts as not known
  //   rows(res)          the answer, as [name, what it is, class]
  //   send(rating, ms)   saves a grade; after: when each grade brings the card back
  //   show(), next()     this card again (after an undo), and the one after it
  //   miss, face, kind, say, pause
  // sent: the check has saved the answer already (kana), so no grade is asked for. pass: going over the
  // missed cards at the end; nothing is graded or saved.
  function showMoon(q, remaining) {
    const view = ++session.view, mine = () => view === session.view;
    passing = Boolean(q.pass);
    const count = q.pass ? q.pass.total : total(remaining), at = q.pass ? q.pass.at : session.reviewed;
    sky = { grades: q.pass ? Array(at).fill("easy") : session.done.map(d => d.rating), total: count };
    const card = orbCard(q), input = card.input;
    const startedAt = performance.now(), elapsed = () => Math.round(performance.now() - startedAt);
    let state = "asked", suggest = null;
    putUp(card, mine);
    showMeter([el("b", {}, String(at + 1)), ` of ${count}${q.pass ? ", not graded" : ""}`],
      `Card ${at + 1} of ${count}${q.pass ? "" : `, ${session.correct} known so far`}`);
    live.textContent = "";
    tools.replaceChildren(q.pause ? el("button", { class: "btn btn-ghost", type: "button", title: "It stops coming up in your reviews; resume it in your Notebook",
      onclick: () => { if (state !== "sending" && state !== "checking") q.pause().catch(err => toast(err.message)); } }, q.pauseLabel) : "");

    const go = el("button", { class: "btn btn-primary review-go", type: "button", onclick: () => answer() });
    const nameGo = () => { go.textContent = input?.value.trim() ? "Check" : "Show the answer"; };
    nameGo();
    slot.replaceChildren(go);
    if (input) {
      input.addEventListener("input", nameGo);
      input.focus({ preventScroll: !small() });
      keys(["Enter", q.must ? "check, or show the answer if you don't know it" : "check, or show the answer"], ["Esc", "end session"]);
    } else keys(["Space", "show the answer"], ["Esc", "end session"]);
    card.orb.addEventListener("click", e => {
      if (state !== "asked" || e.target.closest("button, input, textarea, .w")) return;
      if (input) input.focus(); else answer();
    });

    cardKeys = e => {
      const typing = state === "asked" && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA");
      if (e.key === "Enter" || (e.key === " " && !typing)) {
        if (typing && e.shiftKey) return;
        e.preventDefault();
        if (e.repeat) return;
        if (state === "asked") answer();
        else if (state === "open" && (suggest || q.pass || q.sent)) grade(suggest);
      } else if (state === "open" && slot.querySelector(".grade-stops")) {
        const rating = GRADES[Number(e.key) - 1]?.[0];
        if (rating) { e.preventDefault(); grade(rating); }  // or the digit lands in the next card's field
      }
    };

    async function answer() {
      if (state !== "asked") return;
      const typed = input?.value.trim() || "";
      if (q.must && !typed && elapsed() < 600) return;  // an Enter meant for the card before
      state = "checking";
      busy = true;
      if (input) input.readOnly = true;
      let res;
      try {
        res = q.sent || q.checkEmpty || typed ? await q.check?.(typed, elapsed()) : null;
        res ||= { right: q.must ? false : null };
      } catch (err) {
        if (!mine()) return;
        state = "asked";
        if (input) { input.readOnly = false; input.focus(); }
        return toast(err.message);
      } finally {
        busy = false;
      }
      if (mine()) open(typed, res);
    }

    function open(typed, res) {
      state = "open";
      input?.blur();  // so the 1–4 keys grade
      card.under?.remove();
      card.base.inert = true;
      card.base.setAttribute("aria-hidden", "true");
      card.lit.inert = false;
      card.lit.removeAttribute("aria-hidden");
      card.node.classList.add("open");
      markField(typed, res);
      fillGaps(res);
      mend();
      card.orb.querySelectorAll(".orb-strokes").forEach(s => s.querySelectorAll(".ink path").forEach((p, i) => drawLine(p, 210, 180 + i * 190)));

      const rows = q.rows(res).filter(Boolean);
      card.answer.replaceChildren(
        res.note ? el("p", { class: `orb-note${res.right ? " ok" : ""}` }, res.note) : "",
        el("dl", {}, rows.map(([name, body, kind = ""]) => el("div", { class: "orb-row" }, el("dt", {}, name), el("dd", { class: kind }, body)))));
      card.answer.inert = false;
      card.answer.removeAttribute("aria-hidden");
      card.answer.classList.toggle("tight", card.answer.scrollHeight > card.answer.clientHeight + 1);
      moonlight(card, mine);
      outOfBlur([...card.answer.querySelectorAll(".orb-note, .orb-row")], 380);
      if (q.say && autoplay.checked) ripplesWhile(card.answer.querySelector(".speak"), speak(q.say));
      live.textContent = `${res.right ? "Right. " : res.right === false ? "Not this time. " : ""}${rows.map(([name, body]) =>
        `${name}: ${[body].flat().map(n => n.textContent ?? n).join(" ")}`).join(". ")}`;

      if (q.sent) return sent(res);
      if (q.pass) {
        slot.replaceChildren(nextButton(at + 1 < count ? "Next" : "Done", () => grade()));
        return keys(["Enter", "next"], ["Esc", "end session"]);
      }
      if (res.right === false) {
        suggest = "again";
        slot.replaceChildren(el("div", { class: "review-pair" },
          nextButton("Continue", () => grade("again")),
          res.alt ? el("button", { class: "btn review-alt", type: "button", onclick: () => grade(res.alt.rating), title: res.alt.title }, res.alt.label) : ""),
          el("p", { class: "review-said" }, `It comes back in ${waitText(q.after.again)}.`));
        return keys(["Enter", "continue"], ["Esc", "end session"]);
      }
      suggest = res.right && !res.ask ? "good" : null;
      slot.replaceChildren(gradeStops(q.after, suggest, grade));
      keys(["1–4", "how well you knew it"], ...(suggest ? [["Enter", "Good"]] : []), ["Esc", "end session"]);
    }

    // A kana is saved as soon as it's typed: a right one moves on by itself.
    function sent(res) {
      suggest = res.rating;
      answered(q, res.rating, res);
      updateBadge(Math.max(0, remaining - 1));
      showMeter([el("b", {}, String(at + 1)), ` of ${count}`], `Card ${at + 1} of ${count}, ${session.correct} known`);
      if (res.right) {
        slot.replaceChildren(el("p", { class: "review-said" }, "Right. On to the next one."));
        later(() => { if (mine()) grade(res.rating); }, 1250);
        return keys(["Enter", "next"], ["Esc", "end session"]);
      }
      slot.replaceChildren(nextButton("Next card", () => grade("again")), el("p", { class: "review-said" }, "It comes back soon. A typo? Undo it."));
      keys(["Enter", "next"], ["Esc", "end session"]);
    }

    async function grade(rating) {
      if (state !== "open") return;
      state = "sending";
      slot.querySelectorAll("button").forEach(b => { b.disabled = true; });
      if (!q.sent && !q.pass) {
        busy = true;
        try {
          const res = await q.send(rating, elapsed());
          if (!mine()) return;
          answered(q, rating, res);
          updateBadge(Math.max(0, remaining - 1));
        } catch (err) {
          if (!mine()) return;
          state = "open";
          slot.querySelectorAll("button").forEach(b => { b.disabled = false; });
          return toast(err.message);
        } finally {
          busy = false;
        }
      }
      moveOn(card, q.pass ? "easy" : rating, at, q.next);
    }

    // What was typed stays on the moon: sealed 良 when right, struck in red pen when not.
    function markField(typed, res) {
      card.orb.querySelectorAll(".orb-typed").forEach(n => { n.textContent = typed; });
      card.orb.querySelectorAll(".orb-field").forEach(box => {
        if (!typed) { box.style.visibility = "hidden"; return; }
        if (res.right) {
          box.classList.add("ok");
          const seal = el("span", { class: "orb-seal", lang: "ja", "aria-hidden": "true" }, "良");
          box.append(seal);
          stamp(seal, card.orb.querySelector(".orb-gap") ? 420 : 90);
        } else if (res.right === false) {
          box.classList.add("no");
          const pen = penStroke();
          box.append(pen);
          drawLine(pen.firstChild, 300, 80);
        }
      });
    }
    // A right answer leaves the line it was typed on and drops into the sentence's gap; otherwise the
    // word that goes there is written in it in red.
    function fillGaps(res) {
      const gaps = [...card.orb.querySelectorAll(".orb-gap")], text = res.gap || q.gap;
      if (!gaps.length || !text) return;
      const fill = kind => gaps.forEach(g => { g.textContent = text; g.classList.add(kind); });
      if (!res.right || !motionOK()) {
        fill(res.right ? "in" : "red");
        return gaps.forEach(g => anim(g, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }));
      }
      const chip = el("span", { class: "orb-chip", lang: "ja", "aria-hidden": "true" }, text);
      card.orb.append(chip);
      const o = card.orb.getBoundingClientRect(), a = input.getBoundingClientRect(), g = gaps[0].getBoundingClientRect();
      const w = chip.offsetWidth / 2, h = chip.offsetHeight / 2;
      const ax = a.left + a.width / 2 - o.left - w, ay = a.top + a.height / 2 - o.top - h;
      const gx = g.left + g.width / 2 - o.left - w, gy = g.top + g.height / 2 - o.top - h;
      anim(chip, [
        { transform: `translate(${ax}px, ${ay}px)`, opacity: 0 },
        { transform: `translate(${ax}px, ${ay - 6}px)`, opacity: 1, offset: .2 },
        { transform: `translate(${(ax + gx) / 2}px, ${Math.min(ay, gy) - 22}px)`, offset: .6 },
        { transform: `translate(${gx}px, ${gy}px)`, opacity: 1 }],
        { duration: 520, easing: "cubic-bezier(.45,.05,.35,1)", fill: "both" }).finished.then(() => {
          chip.remove();
          fill("in");
          gaps.forEach(n => anim(n, [{ transform: "scale(1.16)" }, { transform: "none" }], { duration: 220 }));
        }, () => {});
    }
    // The red pen on a sentence of your own: the wrong part struck, the right one written over it.
    function mend() {
      card.orb.querySelectorAll(".orb-bad").forEach(bad => {
        if (bad.classList.contains("long")) return bad.classList.add("struck");
        if (bad.textContent) {
          const pen = penStroke();
          bad.append(pen);
          drawLine(pen.firstChild, 280, 200);
        }
        if (!bad.dataset.to) return;
        const fix = el("span", { class: "orb-fix", lang: "ja" }, bad.dataset.to);
        bad.append(fix);
        anim(fix, motionOK() ? [{ clipPath: "inset(-10% 100% -10% -10%)" }, { clipPath: "inset(-10%)" }] : [{ opacity: 0 }, { opacity: 1 }],
          motionOK() ? { duration: 340, delay: 480 } : { duration: 160 });
      });
    }
  }

  const nextButton = (text, onclick) => el("button", { class: "btn btn-primary review-go", type: "button", onclick }, text);
  // The card leaves by its grade while the next one comes up.
  function moveOn(card, rating, i, next) {
    cardKeys = null;
    slot.replaceChildren();
    tools.replaceChildren();
    keys();
    if (rating !== "again" && motionOK()) flying.add(i);
    sky.grades = [...sky.grades, rating];
    leaving = leave(card, rating, i);
    next();
  }

  // The four grades as moons on a line, each with when the card would come back after it.
  function gradeStops(after, suggest, onGrade) {
    const row = el("div", { class: "grade-stops", role: "group", "aria-label": "How well did you know it?" }, GRADES.map(([r, label]) =>
      el("button", { class: `grade-stop${suggest === r ? " suggested" : ""}`, type: "button", onclick: () => onGrade(r),
        "aria-label": `${label}: back in ${waitText(after[r])}` },
        phaseMoon(GRADE_PHASE[r]), el("b", {}, label), el("span", {}, waitText(after[r])), el("small", {}, dayAhead(after[r])))));
    tween(420, e => row.style.setProperty("--draw", e.toFixed(3)));
    row.querySelectorAll(".grade-stop").forEach((b, i) => anim(b, motionOK()
      ? [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }] : [{ opacity: 0 }, { opacity: 1 }],
      { duration: motionOK() ? 340 : 160, delay: motionOK() ? 80 + i * 45 : 0 }));
    return row;
  }

  /* ---- the cards due ---- */
  // Order: kana first (quick, typed), then saved words, sentences and mistakes, then kanji.
  async function loadBatch() {
    const view = session.view;
    const level = /^N\d$/.test(what) ? what : null;
    const only = level || what === "words" ? "words" : ["mistakes", "sentences"].includes(what) ? what : null;
    const none = { cards: [], due_count: 0, next_due: null };
    const [kanaData, deckData, kanjiData] = await Promise.all([
      what === "all" || what === "kana" ? api.get("/api/kana/review") : none,
      what === "all" || only ? api.get(`/api/deck/review${only ? `?only=${only}` : ""}${level ? `&level=${level}` : ""}`) : none,
      what === "all" || what === "kanji" ? api.get("/api/kanji/review").catch(() => none) : none,
    ]);
    if (view !== session.view) return;  // another page, or an answer undone meanwhile
    const due = kanaData.due_count + deckData.due_count + kanjiData.due_count;
    if (what === "all") updateBadge(due);
    else refreshBadge();  // the badge counts everything due, not only the part being reviewed
    if (due && sessionOver()) return finished(null, due);
    if (kanaData.cards.length) return showKana(kanaData.cards, 0, due);
    if (deckData.cards.length) return showDeckCard(deckData.cards, 0, deckData.due_count + kanjiData.due_count);
    if (kanjiData.cards.length) return showKanji(kanjiData.cards, 0, kanjiData.due_count);
    const upcoming = [kanaData.next_due, deckData.next_due, kanjiData.next_due].filter(Boolean);
    return finished(upcoming.length ? Math.min(...upcoming) : null, 0, kanaData.almost_known);
  }
  // Another round of the kana one right answer from Known, without waiting the minutes until they're due.
  async function almostKnown() {
    const view = session.view;
    const { cards } = await api.get("/api/kana/review?soon=1");
    if (view !== session.view) return;
    Object.assign(session, fresh());
    if (cards.length) showKana(cards, 0, cards.length); else nextBatch();
  }
  const nextBatch = () => loadBatch().catch(showError);

  // A word or a character, as large as its moon allows; a longer text is a line.
  const orbWord = text => [...text].length <= 8
    ? el("div", { class: "orb-word", lang: "ja", style: `--n:${Math.max(2, [...text].length)}` }, text) : el("div", { class: "orb-line", lang: "ja" }, text);
  const jpLine = segments => richEl("span", { class: "orb-jp", lang: "ja" }, segments);
  const short = (text, n = 9) => [...text].length > n ? `${[...text].slice(0, n).join("")}…` : text;

  function showKana(cards, idx, dueCount) {
    if (idx >= cards.length || sessionOver()) return nextBatch();
    const card = cards[idx];
    showMoon({
      kind: "kana", face: card.kana, say: card.kana, must: true, sent: true,
      tag: card.script === "katakana" ? "Katakana" : "Hiragana", ask: "How is it read?",
      mid: () => orbWord(card.kana),
      field: { hint: "Type it in romaji", label: "Reading in romaji" },
      check: async (typed, ms) => {
        const res = await api.post("/api/kana/review", { card_id: card.id, answer: typed, elapsed_ms: ms });
        return { ...res, right: res.correct, rating: res.rating.toLowerCase() };
      },
      rows: res => [["Reading", [el("span", {}, res.romaji), speakButton(card.kana)], "big"],
        card.note && ["Remember", card.note]],
      miss: [`kana:${card.id}`, card.kana, card.romaji, card.kana],
      show: () => showKana(cards, idx, dueCount), next: () => showKana(cards, idx + 1, dueCount),
    }, dueCount - idx);
  }

  // Where a typed sentence differs from the right one: struck isn't in it, underlined is missing.
  const diffRow = (diff, theirs) => diff?.length ? ["Where yours differs", [
    el("div", { class: "fix-diff", lang: "ja" }, ...diff.map(([part, text]) => part === "same" ? text
      : el(part === "extra" ? "del" : "ins", { title: part === "extra" ? `Not in ${theirs}` : "Missing from yours" }, text))),
    el("div", { class: "muted fix-diff-key" },
      el("del", {}, "struck"), ` isn't in ${theirs} · `, el("ins", {}, "underlined"), " is missing from yours")]] : null;

  function showDeckCard(cards, idx, dueCount) {
    if (idx >= cards.length || sessionOver()) return nextBatch();
    const card = cards[idx];
    const tag = name => card.level ? `${name}, ${card.level}` : name;
    const example = () => card.example ? ["In a sentence", [jpLine(card.example.segments), el("span", { class: "orb-gloss" }, card.example.en)]] : null;
    const word = () => [el("span", { lang: "ja" }, card.word), speakButton(card.reading)];
    // Typed freely, against the sentence or Sensei's version: a match, or where they differ.
    const compare = (same, differs) => async typed => {
      const res = await api.post("/api/deck/check-correction", { card_id: card.id, answer: typed });
      return res.verdict === "different" ? { right: null, diff: res.diff, note: differs } : { right: true, note: same(res.verdict) };
    };
    const kinds = {
      vocab: () => ({
        face: card.word, say: card.reading, must: card.ask_reading,
        tag: tag("Word"), ask: card.ask_reading ? "How is it read, and what does it mean?" : "What does it mean?",
        mid: () => orbWord(card.word),
        field: card.ask_reading ? { hint: "Reading in romaji", label: "Reading in romaji" } : null,
        check: async typed => {
          const { correct } = await api.post("/api/deck/check-reading", { reading: card.reading, answer: typed });
          return correct ? { right: true, ask: true, note: "The reading is right. Did you know the meaning?" } : { right: false };
        },
        rows: () => [["Reading", [el("span", { lang: "ja" }, card.reading), speakButton(card.reading)], "big"],
          ["Meaning", card.meaning, "mean"], example()],
        miss: [card.word, card.word === card.reading ? card.meaning : `${card.reading} · ${card.meaning}`, card.reading],
      }),
      // The other way round: the meaning (and the example with the word left out), for the word.
      recall: () => ({
        face: card.word, say: card.reading, must: true, gap: card.word,
        tag: tag("Word"), ask: "Which Japanese word means this?",
        mid: () => [el("div", { class: "orb-meaning" }, card.meaning),
          card.cloze ? openGaps(richEl("div", { class: "orb-line small", lang: "ja" }, card.cloze)) : ""],
        under: card.cloze ? card.example.en : null,
        field: { hint: "Type the word", label: "The word, in romaji or kana", ja: true },
        check: async typed => {
          const { correct } = await api.post("/api/deck/check-reading", { reading: card.reading, word: card.word, answer: typed });
          return correct ? { right: true } : { right: false,
            alt: { rating: "hard", label: "Mine means this too", title: "Count it: you wrote another word that means this" } };
        },
        rows: () => [["The word", word(), "big"], card.word !== card.reading && ["Reading", el("span", { class: "orb-jp", lang: "ja" }, card.reading)], example()],
        miss: [card.meaning, card.word === card.reading ? card.word : `${card.word} (${card.reading})`, card.reading],
      }),
      // Hear the sentence; type what you heard if you like (checked by its sounds), then see it.
      listen: () => ({
        face: short(card.jp), tag: "Listening", ask: "What is said, and what does it mean?",
        mid: () => [el("button", { class: "orb-play", type: "button", "aria-label": "Play the sentence", title: "Play the sentence",
          onclick: e => ripplesWhile(e.currentTarget, speak(card.jp)) }, icon("play"))],
        field: { hint: "What you heard (optional)", label: "What you heard, in kana or romaji (optional)", ja: true, area: true },
        check: compare(() => "That's what was said.", "Not quite what was said."),
        rows: res => [diffRow(res.diff, "the sentence"),
          ["What is said", [jpLine(card.segments), speakButton(card.jp), el("span", { class: "orb-gloss" }, card.romaji)]],
          ["Meaning", card.en, "mean"], card.lesson && ["Lesson", card.lesson]],
        miss: [card.jp, card.en, card.jp],
      }),
      // The sentence with a particle or a verb ending left out, and its English: type what goes there.
      grammar: () => ({
        face: short(card.jp), say: card.jp, must: true, checkEmpty: true,
        tag: "Grammar", ask: card.blank === "particle" ? "Which particle goes in the gap?" : "Which ending goes in the gap?",
        mid: () => openGaps(richEl("div", { class: "orb-line", lang: "ja" }, card.blanked)),
        under: card.en,
        field: { hint: "Kana or romaji", label: "The missing part, in kana or romaji", ja: true },
        // Left empty, it is still checked: only the server knows what goes in the gap.
        check: async typed => {
          const res = await api.post("/api/deck/check-blank", { card_id: card.id, answer: typed });
          return { right: res.correct, gap: res.answer, note: !res.correct && res.fits ? "Yours can fit there too." : null,
            alt: res.fits && !res.correct ? { rating: "hard", label: "Mine fits too", title: "Count it: yours fits this sentence too" } : null };
        },
        rows: res => [[card.blank === "particle" ? "The particle" : "The ending", [el("span", { lang: "ja" }, res.gap), speakButton(card.jp)], "big"],
          ["The sentence", [jpLine(card.segments), el("span", { class: "orb-gloss" }, card.romaji)]],
          ["Meaning", card.en, "mean"], card.lesson && ["Lesson", card.lesson]],
        miss: [card.blanked.map(s => s.t).join(""), card.jp, card.jp],
      }),
      // A sentence of your own, checked against Sensei's version; a different one may still be right
      // (said another way), so you grade it yourself.
      mistake: () => {
        const part = changedPart(card.wrong, card.correct), long = [...part.from].length > 5 || [...part.to].length > 6;
        return {
          face: short(card.correct), say: card.correct,
          tag: "Your own sentence", ask: "You wrote this earlier. How should it be?",
          mid: () => el("div", { class: "orb-line", lang: "ja" }, part.before,
            el("span", { class: `orb-bad${long ? " long" : ""}`, "data-to": part.to }, part.from), part.after),
          field: { hint: "Write it again (optional)", label: "Your corrected version (optional)", ja: true, area: true },
          check: compare(verdict => verdict === "same" ? "The same as Sensei's version." : "The same sounds as Sensei's version, written another way.",
            "Not quite Sensei's version. Said the same thing another way? Then grade it as if you knew it."),
          rows: res => [diffRow(res.diff, "Sensei's version"),
            ["It should be", [el("span", { class: "orb-jp ok", lang: "ja" }, card.correct), speakButton(card.correct)]],
            card.note && ["Why", card.note]],
          miss: [card.wrong, card.correct, card.correct],
        };
      },
    };
    const q = kinds[card.kind]();
    const sentence = ["listen", "grammar"].includes(card.kind);
    // Pause it from here (a word: both ways); the Notebook resumes it.
    async function pause() {
      await api.post("/api/deck/suspend", { card_id: card.id, suspended: true });
      // its other card goes too: a word's or a sentence's other way
      const item = c => c.kind === "mistake" ? `m${c.id}` : ["listen", "grammar"].includes(c.kind) ? `s${c.jp}` : `w${c.word}|${c.reading}`;
      const rest = cards.slice(idx + 1).filter(c => item(c) !== item(card));
      toast(`Paused: ${card.kind === "mistake" ? "this correction" : sentence ? "this sentence" : card.word} won't come up. Resume it in your Notebook.`);
      showDeckCard([...cards.slice(0, idx + 1), ...rest], idx + 1, dueCount - (cards.length - idx - 1 - rest.length));
    }
    showMoon({
      ...q, kind: "deck", after: card.after, miss: [`deck:${card.id}`, ...q.miss], pause,
      pauseLabel: card.kind === "mistake" ? "Stop reviewing this correction" : sentence ? "Stop reviewing this sentence" : "Stop reviewing this word",
      send: (rating, ms) => api.post("/api/deck/review", { card_id: card.id, rating, elapsed_ms: ms }),
      show: () => showDeckCard(cards, idx, dueCount), next: () => showDeckCard(cards, idx + 1, dueCount),
    }, dueCount - idx);
    // A listening card plays as its moon comes up.
    const view = session.view;
    if (card.kind === "listen") later(() => { if (view === session.view) shown?.base.querySelector(".orb-play")?.click(); }, 450);
  }

  function showKanji(cards, idx, dueCount) {
    if (idx >= cards.length || sessionOver()) return nextBatch();
    const card = cards[idx], example = card.examples[0], meaning = card.meanings.slice(0, 3).join(", ");
    const readings = [["On", card.on], ["Kun", card.kun]].filter(([, list]) => list.length)
      .map(([name, list]) => el("span", { class: "orb-reading" }, el("small", {}, name), el("span", { lang: "ja" }, list.map((r, i) => el("span", {}, r + (i < list.length - 1 ? "、" : ""))))));
    const inWord = example && ["In a word", [el("span", { class: "orb-jp", lang: "ja" }, `${example.word} (${example.reading})`),
      speakButton(example.word), el("span", { class: "orb-gloss" }, example.meaning)]];
    const common = {
      kind: "kanji", face: card.kanji, miss: [`kanji:${card.id}`, card.kanji, meaning, example?.word],
      show: () => showKanji(cards, idx, dueCount), next: () => showKanji(cards, idx + 1, dueCount),
    };
    if (prefs.get("review.writeKanji", false) && card.strokes?.length) return showWriting(card, { ...common, readings, inWord }, dueCount - idx);
    showMoon({
      ...common, say: example?.word, after: card.after,
      tag: card.level ? `Kanji, ${card.level}` : "Kanji", ask: "What does it mean, and how is it read?",
      mid: () => card.strokes?.length ? orbStrokes(card.strokes, card.kanji) : orbWord(card.kanji),
      rows: () => [["Meaning", meaning, "mean"], readings.length && ["Readings", readings], inWord],
      send: (rating, ms) => api.post("/api/kanji/review", { card_id: card.id, rating, elapsed_ms: ms }),
    }, dueCount - idx);
  }

  // Writing mode: the meaning and readings beside a dark moon to write the kanji on; the drawing grades
  // the card, and the moon lights up over it.
  function showWriting(card, q, remaining) {
    const view = ++session.view, mine = () => view === session.view, at = session.reviewed, count = total(remaining);
    sky = { grades: session.done.map(d => d.rating), total: count };
    let revealed = false;
    const pad = writingPad(card.strokes, { mode: "memory", onDone: async (mistakes, info) => {
      const hinted = revealed || info.hinted, rating = hinted || mistakes >= 3 ? "again" : mistakes ? "hard" : "good";
      slot.replaceChildren();
      let due = null;
      busy = true;
      const note = await recordWriting(card.kanji, mistakes, { ...info, hinted }, res => { due = res.next_due; });
      busy = false;
      if (!mine()) return;
      answered(q, rating, { next_due: due });  // a drawing isn't undone
      updateBadge(Math.max(0, remaining - 1));
      moon.lit.removeAttribute("aria-hidden");
      glide(ORB_DIM, 1, 950, v => { if (mine()) light(moon, v); });
      if (!small()) room.style.setProperty("--gx", "29%");
      if (q.inWord) {
        const row = el("div", { class: "orb-row" }, el("dt", {}, q.inWord[0]), el("dd", {}, q.inWord[1]));
        moon.answer.querySelector("dl").append(row);
        outOfBlur([row], 300);
      }
      if (autoplay.checked) ripplesWhile(moon.answer.querySelector(".speak"), speak(card.examples[0]?.word || card.kanji));
      const next = nextButton("Next card", () => moveOn(moon, rating, at, q.next));
      slot.replaceChildren(next, el("p", { class: "review-said" }, note));
      showMeter([el("b", {}, String(at + 1)), ` of ${count}`], `Card ${at + 1} of ${count}, ${session.correct} known`);
      keys(["Enter", "next"], ["Esc", "end session"]);
      cardKeys = e => { if (e.key === "Enter" && !e.repeat) { e.preventDefault(); next.click(); } };
    } });
    const moon = orbCard({ mid: live => live ? pad.canvas : orbStrokes(card.strokes, card.kanji) });
    moon.node.classList.add("writing");
    moon.node.style.setProperty("--o", 1);
    moon.answer.inert = false;
    moon.answer.removeAttribute("aria-hidden");
    moon.answer.append(el("dl", {},
      el("div", { class: "orb-row" }, el("dt", {}, `Write the kanji: ${card.strokes.length} stroke${card.strokes.length === 1 ? "" : "s"}`), el("dd", { class: "mean" }, card.cue.join(", "))),
      q.readings.length ? el("div", { class: "orb-row" }, el("dt", {}, "Readings"), el("dd", {}, q.readings)) : ""), pad.status);
    putUp(moon, mine);
    outOfBlur([...moon.answer.querySelectorAll(".orb-row")], 200);
    showMeter([el("b", {}, String(at + 1)), ` of ${count}`], `Card ${at + 1} of ${count}, ${session.correct} known so far`);
    tools.replaceChildren();
    slot.replaceChildren(el("div", { class: "review-pair" },
      el("button", { class: "btn", type: "button", onclick: () => { revealed = true; pad.showHint(); } }, "Hint for this stroke"),
      el("button", { class: "btn", type: "button", onclick: () => { revealed = true; pad.reset("trace"); } }, "Show the kanji")),
      el("p", { class: "review-said" }, "With a hint, it comes back soon."));
    cardKeys = null;
    keys(["Esc", "end session"]);
  }

  /* ---- the end of a session ---- */
  const ja = text => /[぀-ヿ㐀-鿿]/.test(text || "") ? "ja" : "en";

  // moreDue: cards still due when the session ended at its size; the next session starts afresh.
  // almost: kana one right answer from Known, due again within minutes.
  async function finished(nextDue, moreDue = 0, almost = 0) {
    const view = ++session.view;
    cardKeys = null;
    passing = false;
    await leaving;  // the last moon reaches its place first
    if (view !== session.view) return;
    shown = null;
    const known = session.correct, missed = session.missed, over = session.reviewed > 0;
    const nextSession = () => { Object.assign(session, fresh()); nextBatch(); };
    const more = moreDue ? el("button", { class: "btn btn-primary review-go", type: "button", onclick: nextSession },
      `Keep going: ${size > 0 ? Math.min(size, moreDue) : moreDue} more`) : "";
    const back = el("button", { class: "btn btn-primary review-go", type: "button", hidden: true, onclick: nextBatch }, "Continue: cards are due again");
    const round = almost ? el("button", { class: "btn btn-primary review-go", type: "button",
      onclick: () => almostKnown().catch(showError) }, `One more round: ${almost} kana`) : "";
    // Reviewing one part only: the rest may be due.
    const everything = what !== "all" && !moreDue ? el("button", { class: "btn btn-primary", type: "button",
      onclick: () => { whatSelect.value = "all"; whatSelect.onchange(); } }, "Review everything due") : "";
    const again = missed.length ? el("button", { class: `btn${moreDue || almost ? "" : " btn-primary"}`, type: "button",
      onclick: () => goOver(0, nextDue, moreDue, almost) }, "Go over the missed ones") : "";
    const links = moreDue ? [] : [
      el("a", { class: `btn${missed.length || everything || almost ? "" : " btn-primary"}`, href: "#learn" }, "Learn new kana"),
      el("a", { class: "btn", href: "#practice" }, "Free practice")];
    const ahead = el("span", {});  // the next 24 hours: every part
    const when = moreDue ? `${moreDue} more card${moreDue === 1 ? " is" : "s are"} due. Stop here or keep going: they wait for you.`
      : almost ? `${almost} kana ${almost === 1 ? "is" : "are"} one right answer from Known. Go once more now, or when they come back in a few minutes.`
      : nextDue ? `Next review ${timeUntil(nextDue)}.`
      : what !== "all" ? "None of your cards are in this part yet." : "Learn some kana to fill your review queue.";
    [stage, slot, tools].forEach(n => n.replaceChildren());
    keys();
    live.textContent = over ? `Session done. ${known} of ${session.reviewed} known.` : "";

    if (!over) {  // nothing was due: a page like any other
      focusOn(false);
      $("#review-progress").replaceChildren();
      endBox.replaceChildren(el("div", { class: "empty" },
        bigMark("tea"),
        el("h2", {}, what !== "all" ? `Nothing to review in “${whatSelect.selectedOptions[0].textContent}” right now` : "Nothing to review right now"),
        el("p", {}, when), what !== "all" ? "" : el("p", {}, ahead),
        el("div", { class: "btn-row" }, round, everything, back, links)));
    } else {
      focusOn(true);
      room.classList.add("ended");
      room.style.setProperty("--lum", .5);
      room.style.setProperty("--gx", "50%");
      exit.textContent = "Back to Practice";
      arc.replaceChildren();
      showMeter("Done", "Session done");
      showEnd({ known, missed, when, ahead: moreDue || what !== "all" ? "" : ahead, buttons: [more, round, everything, back, again, ...links] });
    }
    if (moreDue) return;
    api.get("/api/kana/stats").then(stats => {
      if (stats.due_next_day) ahead.textContent = ` ${stats.due_next_day} review${stats.due_next_day === 1 ? "" : "s"} due in the next 24 hours.`;
    }).catch(() => {});
    // Fresh cards come back within minutes: pick them up without a manual refresh, unless there's
    // a session's end to read; then a button says they're back.
    if (nextDue && nextDue - Date.now() / 1000 < 15 * 60) {
      later(() => {
        if (view !== session.view) return;  // an answer was undone, or the missed cards are being gone over
        if (!over) return nextBatch();
        back.hidden = false;
        if (round) round.hidden = true;  // they're among the cards due now
      }, Math.max(1000, (nextDue * 1000) - Date.now() + 500));
    }
  }

  function showEnd({ known, missed, when, ahead, buttons }) {
    const enso = sessionEnso(known, session.reviewed), LISTED = 8;
    const missedList = missed.length ? el("ul", { class: "review-missed" }, missed.slice(0, LISTED).map(m => el("li", {},
      el("div", {}, el("b", { lang: ja(m.ask) }, m.ask), el("span", { lang: ja(m.answer) }, m.answer)), m.say ? speakButton(m.say) : "")),
      missed.length > LISTED ? el("li", { class: "more" }, `and ${missed.length - LISTED} more`) : "") : "";
    // When this session's cards come back, by the day.
    const columns = [["Later today", 0, d => d < 1], ["In 1 to 3 days", .28, d => d >= 1 && d <= 3], ["In 4 to 8 days", .68, d => d > 3 && d <= 8], ["After that", 1, d => d > 8]];
    const dated = [...new Map(session.done.filter(d => d.due).map(d => [d.face, { face: d.face, days: daysAhead(d.due) }])).values()], PER = 6;
    const line = el("div", { class: "grade-stops" }, columns.map(([name, phase, fits]) => {
      const here = dated.filter(d => fits(d.days));
      return el("div", { class: "review-when-day" }, phaseMoon(phase), el("span", {}, name),
        here.slice(0, PER).map(d => el("i", { lang: "ja" }, d.face)), here.length > PER ? el("span", {}, `and ${here.length - PER} more`) : "");
    }));
    endBox.replaceChildren(
      enso,
      el("div", { class: "review-end-main" },
        el("h2", {}, "Session done"),
        el("p", {}, missed.length ? `${missed.length === 1 ? "One card comes" : `${missed.length} cards come`} back soon. ` : "You knew every card. ", when, ahead),
        missedList,
        el("div", { class: "review-end-buttons" }, buttons)),
      dated.length ? el("div", { class: "review-when" }, el("h3", {}, "When they come back"), line) : "");
    const perfect = !missed.length;  // a red flower, a teacher's hanamaru, where the seal would be
    const seal = el("span", { class: `review-done-seal${perfect ? " flower" : ""}`, lang: "ja", "aria-hidden": "true" }, perfect ? "" : "済");
    enso.append(seal);
    // The first time a session's end is shown: its circle is painted, its number counts up, its seal is
    // stamped (a session without a miss gets a hanamaru instead), and its cards go to their days.
    if (session.celebrated) { if (perfect) hanamaruOn(seal); return; }
    session.celebrated = true;
    enso.querySelectorAll(".ink").forEach((p, i) => drawLine(p, 950 - i * 30, 80));
    countUp(enso.querySelector("b"), known, { ms: 900 });
    if (perfect) later(() => hanamaruOn(seal), motionOK() ? 900 : 0);
    else stamp(seal, motionOK() ? 980 : 0);
    tween(900, e => line.style.setProperty("--draw", e.toFixed(3)));
    if (!motionOK()) return;
    endBox.querySelectorAll(".review-missed li").forEach((n, i) => anim(n, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
      { duration: 360, delay: 260 + i * 60 }));
    line.querySelectorAll("i").forEach((n, i) => anim(n, [{ opacity: 0, transform: "translateY(-26px)" }, { opacity: 1, transform: "none" }],
      { duration: 420, delay: 520 + Math.min(i, 14) * 60 }));
  }

  // The missed cards once more, front then back; nothing is graded or sent.
  function goOver(idx, nextDue, moreDue = 0, almost = 0) {
    const missed = session.missed, m = missed[idx];
    if (!m) return finished(nextDue, moreDue, almost);
    showMoon({
      pass: { at: idx, total: missed.length }, say: m.say,
      tag: "Once more", ask: "Do you know it now?",
      mid: () => ja(m.ask) === "ja" ? orbWord(m.ask) : el("div", { class: "orb-meaning" }, m.ask),
      rows: () => [["The answer", [el("span", { lang: ja(m.answer) === "ja" ? "ja" : null }, m.answer), m.say ? speakButton(m.say) : ""], ja(m.answer) === "ja" && [...m.answer].length < 9 ? "big" : "mean"]],
      next: () => goOver(idx + 1, nextDue, moreDue, almost),
    }, 0);
  }

  await loadBatch();
}
