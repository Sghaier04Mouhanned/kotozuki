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

/* ================= review ================= */

async function renderReview() {
  const body = $("#review-body");
  // Focus mode: no menus while the cards are up; Esc ends the session.
  document.body.classList.add("focus-mode");
  onCleanup(() => document.body.classList.remove("focus-mode"));
  addKeyHandler(e => {
    if (e.key !== "Escape" || !document.body.classList.contains("focus-mode")) return;
    if (options.classList.contains("open")) { showOptions(false); settingsBtn.focus(); }
    else location.hash = "#study";
  });
  // While the cards are up, the session's settings fold behind the sliders button.
  const settingsBtn = $("#review-settings"), options = $("#review-options");
  const showOptions = open => { options.classList.toggle("open", open); settingsBtn.setAttribute("aria-expanded", String(open)); };
  showOptions(false);
  settingsBtn.onclick = () => showOptions(!options.classList.contains("open"));
  onCleanup(() => { showOptions(false); $("#review-progress").replaceChildren(); });
  // The keys the shown card answers to, under it.
  const keys = (...pairs) => $("#review-keys").replaceChildren(
    ...[...pairs, ...(session.last ? [["Ctrl+Z", "undo the last answer"]] : [])].map(([key, what]) =>
      el("span", {}, el("kbd", {}, key), ` ${what}`)));
  const autoplay = $("#opt-autoplay");
  autoplay.checked = prefs.get("autoplay", true);
  autoplay.onchange = () => prefs.set("autoplay", autoplay.checked);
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
  whatSelect.onchange = () => {
    what = whatSelect.value;
    prefs.set("review.what", what);
    dropCardKeys();
    document.body.classList.add("focus-mode");
    loadBatch().catch(showError);
  };

  // missed: the cards answered wrong this session, listed at the end ({key, ask, answer, say}).
  // last: the last answer, which can be taken back ({kind, reviewId, show, correct, missKey}).
  // view: counts the cards shown, so a timer from a card no longer shown does nothing.
  // celebrated: the end of this session has had its count-up and petals.
  // dealt: the session's first card came in on a pile of dealt cards.
  // results: right or not, for each card answered, in order (the marks at the top).
  const session = { reviewed: 0, correct: 0, results: [], missed: [], last: null, view: 0, celebrated: false, dealt: false };
  // A card comes up rising (the one before left sideways, in its grade()); the bar eases on from where it was.
  // The card lies on a pile of the ones still to come.
  const showStage = (...nodes) => {
    body.replaceChildren(...nodes.map(n => n?.classList?.contains("card-stage") ? el("div", { class: "card-pile" }, n) : n));
    const stage = body.querySelector(".card-stage");
    rise(stage);
    if (!session.dealt && !session.reviewed && stage) { session.dealt = true; dealIn(stage); }
  };
  let barPct = 0;
  const miss = (key, ask, answer, say) => {
    if (session.missed.some(m => m.key === key)) return null;
    session.missed.push({ key, ask, answer, say });
    return key;
  };
  const answered = (kind, reviewId, show, correct, missKey) => {
    session.reviewed++;
    session.results.push(Boolean(correct));
    if (correct) session.correct++;
    session.last = reviewId ? { kind, reviewId, show, correct, missKey } : null;
  };
  // Undo: the card's schedule goes back to what it was, and the card is shown again.
  let undoing = false;
  async function undoLast() {
    const last = session.last;
    if (!last || undoing) return;
    undoing = true;
    try {
      await api.post("/api/review/undo", { kind: last.kind, review_id: last.reviewId });
      session.last = null;
      session.reviewed--;
      session.results.pop();
      if (last.correct) session.correct--;
      if (last.missKey) session.missed = session.missed.filter(m => m.key !== last.missKey);
      dropCardKeys();
      setPassKeys(null);
      passing = false;
      document.body.classList.add("focus-mode");
      session.view++;
      last.show();
    } catch (err) {
      session.last = null;
      showError(err);
    } finally {
      undoing = false;
    }
  }
  addKeyHandler(e => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || !session.last) return;
    const t = e.target;
    if ((t.tagName === "INPUT" || t.tagName === "TEXTAREA") && !t.readOnly && t.value) return;  // undo typing
    e.preventDefault();
    undoLast();
  });
  // Kanji cards can be answered by writing them; the drawing grades the card instead of self-grading.
  const writeKanji = $("#opt-write-kanji");
  writeKanji.checked = prefs.get("review.writeKanji", false);
  let dropCardKeys = () => {};  // the shown card's keyboard shortcuts, dropped when the batch reloads
  writeKanji.onchange = () => { prefs.set("review.writeKanji", writeKanji.checked); dropCardKeys(); loadBatch(); };
  await loadBatch();

  // Kana first (quick, typed), then saved words and mistakes (self-graded).
  // Order: kana, then saved words and mistakes, then kanji.
  async function loadBatch() {
    const level = /^N\d$/.test(what) ? what : null;
    const only = level || what === "words" ? "words" : ["mistakes", "sentences"].includes(what) ? what : null;
    const none = { cards: [], due_count: 0, next_due: null };
    const [kanaData, deckData, kanjiData] = await Promise.all([
      what === "all" || what === "kana" ? api.get("/api/kana/review") : none,
      what === "all" || only ? api.get(`/api/deck/review${only ? `?only=${only}` : ""}${level ? `&level=${level}` : ""}`) : none,
      what === "all" || what === "kanji" ? api.get("/api/kanji/review").catch(() => none) : none,
    ]);
    const total = kanaData.due_count + deckData.due_count + kanjiData.due_count;
    if (what === "all") updateBadge(total);
    else refreshBadge();  // the badge counts everything due, not only the part being reviewed
    if (total && sessionOver()) return finished(null, total);
    if (kanaData.cards.length) return showCard(kanaData.cards, 0, total);
    if (deckData.cards.length) return showDeckCard(deckData.cards, 0, deckData.due_count + kanjiData.due_count);
    if (kanjiData.cards.length) return showKanjiCard(kanjiData.cards, 0, kanjiData.due_count);
    const upcoming = [kanaData.next_due, deckData.next_due, kanjiData.next_due].filter(Boolean);
    finished(upcoming.length ? Math.min(...upcoming) : null);
  }

  function showKanjiCard(cards, idx, dueCount) {
    if (idx >= cards.length || sessionOver()) return loadBatch();
    const card = cards[idx];
    const remaining = dueCount - idx;
    const shownAt = performance.now();
    const stage = el("div", { class: "card-stage" });
    const reveal = el("div", { class: "reveal" });
    const gradeSlot = el("div", { class: "grade-slot" });
    const tools = cardTools();
    let keyHandler = null;
    const setKeys = fn => {
      if (keyHandler) document.removeEventListener("keydown", keyHandler);
      keyHandler = fn;
      if (fn) document.addEventListener("keydown", fn);
    };
    onCleanup(() => setKeys(null));
    dropCardKeys = () => setKeys(null);

    async function grade(rating) {
      setKeys(null);
      [stage, gradeSlot].forEach(n => n.querySelectorAll("button").forEach(b => { b.disabled = true; }));
      const res = await api.post("/api/kanji/review", { card_id: card.id, rating, elapsed_ms: Math.round(performance.now() - shownAt) });
      const missKey = rating === "again"
        ? miss(`kanji:${card.id}`, card.kanji, card.meanings.slice(0, 3).join(", "), card.examples[0]?.word) : null;
      answered("kanji", res.review_id, () => showKanjiCard(cards, idx, dueCount), rating !== "again", missKey);
      updateBadge(Math.max(0, remaining - 1));
      const view = session.view;
      slideAway(gradeSlot, 0);
      await slideAway(stage, rating === "again" ? -1 : 1);
      if (view === session.view) showKanjiCard(cards, idx + 1, dueCount);  // unless undone meanwhile
    }

    function showAnswer() {
      const example = card.examples[0];
      const diagram = strokeDiagram(card.strokes, { size: 120, numbers: false });
      revealWith(reveal, 
        el("div", { class: "kanji-review-answer" },
          diagram.node,
          el("div", {},
            el("div", { class: "meaning" }, card.meanings.slice(0, 3).join(", ")),
            card.on.length ? el("div", { class: "kanji-reading" }, el("span", { class: "label" }, "On"), el("span", { lang: "ja" }, card.on.join("、"))) : "",
            card.kun.length ? el("div", { class: "kanji-reading" }, el("span", { class: "label" }, "Kun"), el("span", { lang: "ja" }, card.kun.join("、"))) : "",
            example ? el("div", { class: "muted" }, el("span", { lang: "ja" }, `${example.word} (${example.reading})`), ` ${example.meaning}`) : "")));
      gradeSlot.replaceChildren(gradeRow(card.after, grade));
      rise(gradeSlot.firstChild);
      later(diagram.play, 100);
      if (example) { speak(example.word); tools.hear(example.word); }
      setKeys(e => {
        const r = ["again", "hard", "good", "easy"][Number(e.key) - 1];
        if (r) grade(r);
      });
    }

    if (prefs.get("review.writeKanji", false) && card.strokes?.length) return writeCard();

    reveal.append(el("button", { class: "btn btn-primary", type: "button", onclick: showAnswer }, "Show answer"));
    setKeys(e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showAnswer(); } });
    keys(["Enter", "show the answer"], ["1–4", "how well you knew it"], ["Esc", "end session"]);
    stage.append(
      cardTags("Kanji", card.level),
      el("div", { class: "prompt-label" }, "What does this kanji mean, and how is it read?"),
      el("div", { class: "big-word kanji-review-char", lang: "ja" }, card.kanji),
      reveal);
    showStage(sessionBar(remaining), stage, gradeSlot, tools);

    // Writing mode: see the meaning and readings, draw the kanji; the drawing grades the card.
    function writeCard() {
      let revealed = false;
      const note = el("div", { class: "muted write-note", role: "status" });
      const next = el("button", { class: "btn btn-primary", type: "button", hidden: true,
        onclick: () => { setKeys(null); showKanjiCard(cards, idx + 1, dueCount); } }, el("span", { class: "arrow" }, "Next"));
      const answer = el("div", { class: "write-answer", hidden: true },
        el("span", { lang: "ja", class: "kanji-big", style: "font-size:2.5rem" }, card.kanji),
        card.examples[0] ? el("span", { class: "muted", lang: "ja" }, `${card.examples[0].word} (${card.examples[0].reading})`) : "");
      const helpers = el("div", { class: "btn-row" },
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => { revealed = true; pad.showHint(); } }, "Hint for this stroke"),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => { revealed = true; pad.reset("trace"); } }, "Show the kanji"));
      const pad = writingPad(card.strokes, { mode: "memory", onDone: async (mistakes, info) => {
        helpers.hidden = true;
        const hinted = revealed || info.hinted;
        note.textContent = await recordWriting(card.kanji, mistakes, { ...info, hinted });
        const missKey = !hinted && mistakes < 3 ? null
          : miss(`kanji:${card.id}`, card.kanji, card.meanings.slice(0, 3).join(", "), card.examples[0]?.word);
        answered("kanji", null, null, !hinted && mistakes < 3, missKey);  // a drawing isn't undone
        updateBadge(Math.max(0, remaining - 1));
        answer.hidden = false;
        next.hidden = false;
        next.focus();
        speak(card.examples[0]?.word || card.kanji);
        setKeys(e => { if (e.key === "Enter") { e.preventDefault(); next.click(); } });
      } });
      keys(["Enter", "next card, once written"], ["Esc", "end session"]);
      stage.replaceChildren(
        el("div", { class: "prompt-label" }, `Write the kanji (${card.strokes.length} strokes):`),
        el("div", { class: "quiz-meaning" }, `“${card.cue.join(", ")}”`),
        el("div", { class: "muted", lang: "ja" }, [card.kun.join("、"), card.on.join("、")].filter(Boolean).join(" ・ ")),
        el("div", { class: "write-wrap" }, pad.canvas, pad.status, note, helpers),
        answer,
        next);
      showStage(sessionBar(remaining), stage);
    }
  }

  // The top of the page: which card this is, a mark for each card of the session (right, to see again,
  // this one, still to come), and Undo. answered: the shown card has had its answer.
  // Returns nothing to show on the card's own stage.
  function sessionBar(remaining, answered = false) {
    const left = size > 0 ? Math.min(remaining, size - session.reviewed) : remaining;
    const total = session.reviewed + left;
    const again = session.reviewed - session.correct;
    let marks;
    if (total <= 40) {
      marks = el("ol", { class: "review-marks", "aria-hidden": "true", style: `--n:${Math.max(total, 1)}` },
        Array.from({ length: total }, (_, i) => el("li", { class: i < session.results.length ? (session.results[i] ? "right" : "again")
          : i === session.results.length && !answered ? "now" : "" })));
    } else {  // too many for a mark each: a bar
      const pct = (session.reviewed / total) * 100 || 0;
      const fill = el("div", { class: "progress-fill", style: `width:${motionOK() ? barPct : pct}%` });
      barPct = pct;
      requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = `${pct}%`; }));
      marks = el("div", { class: "progress" }, fill);
    }
    $("#review-progress").replaceChildren(
      el("div", { class: "review-meter" },
        el("div", { class: "review-count" },
          el("span", {}, `Card ${Math.min(session.reviewed + (answered ? 0 : 1), total)} of ${total}`),
          el("span", {}, `${session.correct} right${again ? ` · ${again} to see again` : ""}`)),
        marks),
      session.last ? el("button", { class: "btn btn-ghost undo-btn", type: "button", onclick: undoLast,
        title: "Take back your last answer (Ctrl+Z)" }, "↶ Undo") : "");
    return "";
  }

  // The four grades under a card, each with when the card would come back after it ("in 4 days").
  // enterGood: Enter means Good here (an answer the app found right).
  function gradeRow(after, onGrade, enterGood = false) {
    const grades = [["again", "Again", "forgot"], ["hard", "Hard", "barely"], ["good", "Good", "knew it"], ["easy", "Easy", "instant"]];
    return el("div", { class: "grade-row" }, grades.map(([r, label, hint], n) => el("button", { class: `btn grade-${r}`, type: "button",
      onclick: () => onGrade(r), title: after ? `Comes back in ${waitText(after[r])}` : null },
      el("b", {}, label), el("small", {}, `${n + 1}${r === "good" && enterGood ? " or Enter" : ""} · ${after ? `in ${waitText(after[r])}` : hint}`))));
  }
  // The card's kind and level, at its top.
  function cardTags(kind, level) {
    return el("div", { class: "card-tags" },
      el("span", { class: "card-tag" }, kind), level ? el("span", { class: "card-tag muted" }, `JLPT ${level}`) : "");
  }
  // Under the card: "Hear it again" once the answer is out, and anything else the card offers.
  function cardTools(...extra) {
    const hearBtn = el("button", { class: "btn btn-ghost", type: "button", hidden: true }, "Hear it again");
    const tools = el("div", { class: "card-tools" }, ...extra, hearBtn);
    tools.hear = text => { hearBtn.hidden = !text; hearBtn.onclick = () => ripplesWhile(hearBtn, speak(text)); };
    return tools;
  }

  function showDeckCard(cards, idx, dueCount) {
    if (idx >= cards.length || sessionOver()) return loadBatch();
    const card = cards[idx];
    const remaining = dueCount - idx;
    const shownAt = performance.now();
    const stage = el("div", { class: "card-stage" });
    const gradeSlot = el("div", { class: "grade-slot" });
    let keyHandler = null;
    const setKeys = fn => {
      if (keyHandler) document.removeEventListener("keydown", keyHandler);
      keyHandler = fn;
      if (fn) document.addEventListener("keydown", fn);
    };
    onCleanup(() => setKeys(null));
    dropCardKeys = () => setKeys(null);

    async function grade(rating) {
      setKeys(null);
      [stage, gradeSlot].forEach(n => n.querySelectorAll("button").forEach(b => { b.disabled = true; }));
      const res = await api.post("/api/deck/review", {
        card_id: card.id, rating, elapsed_ms: Math.round(performance.now() - shownAt),
      });
      const missKey = rating !== "again" ? null
        : card.kind === "vocab" ? miss(`deck:${card.id}`, card.word, `${card.reading} · ${card.meaning}`, card.reading)
        : card.kind === "recall" ? miss(`deck:${card.id}`, card.meaning, card.word === card.reading ? card.word : `${card.word} (${card.reading})`, card.reading)
        : card.kind === "listen" ? miss(`deck:${card.id}`, card.jp, card.en, card.jp)
        : card.kind === "grammar" ? miss(`deck:${card.id}`, card.blanked.map(s => s.t).join(""), card.jp, card.jp)
        : miss(`deck:${card.id}`, card.wrong, card.correct, card.correct);
      answered("deck", res.review_id, () => showDeckCard(cards, idx, dueCount), rating !== "again", missKey);
      updateBadge(Math.max(0, remaining - 1));
      const view = session.view;
      slideAway(gradeSlot, 0);
      await slideAway(stage, rating === "again" ? -1 : 1);
      if (view === session.view) showDeckCard(cards, idx + 1, dueCount);  // unless undone meanwhile
    }

    // The grades go under the card (in its slot), not in it; nothing is left in the card's answer.
    const gradeButtons = (enterGood = false) => {
      gradeSlot.replaceChildren(gradeRow(card.after, grade, enterGood));
      rise(gradeSlot.firstChild);
      return "";
    };
    // Said aloud once the answer is out, and again from "Hear it again" under the card.
    const say = text => { speak(text); tools.hear(text); };
    const gradeKeys = e => {
      const r = ["again", "hard", "good", "easy"][Number(e.key) - 1];
      if (r && e.target.tagName !== "TEXTAREA") grade(r);
    };
    // After an answer the app found right, Enter means "Good".
    const gradeKeysOrGood = e => {
      if (e.key === "Enter") { e.preventDefault(); grade("good"); } else gradeKeys(e);
    };
    // Where a typed sentence differs from the right one: struck isn't in it, underlined is missing.
    const diffView = (diff, theirs) => !diff?.length ? [] : [
      el("div", { class: "fix-diff", lang: "ja" }, ...diff.map(([part, text]) => part === "same" ? text
        : el(part === "extra" ? "del" : "ins", { title: part === "extra" ? `Not in ${theirs}` : "Missing from yours" }, text))),
      el("div", { class: "muted fix-diff-key" },
        el("del", {}, "struck"), ` isn't in ${theirs} · `, el("ins", {}, "underlined"), " is missing from yours")];
    const sentence = ["listen", "grammar"].includes(card.kind);
    const tools = cardTools();
    stage.append(cardTags({ vocab: "Word", recall: "Word", mistake: "Correction", listen: "Listening", grammar: "Grammar" }[card.kind], card.level));
    const example = (english = true) => !card.example ? "" : el("div", { class: "review-example" },
      richEl("div", { class: "jp-line", lang: "ja" }, card.example.segments),
      english ? el("div", { class: "muted" }, card.example.en) : "");

    if (card.kind === "vocab") {
      const reveal = el("div", { class: "reveal" });
      const showAnswer = (readingOk = null) => {
        revealWith(reveal, 
          el("div", { class: "word-head" },
            el("span", { class: "word-reading", lang: "ja", style: "font-size:1.3rem" }, card.reading),
            speakButton(card.reading)),
          el("div", { class: "meaning" }, card.meaning),
          card.level ? el("div", { class: "muted word-level" }, `JLPT ${card.level} word`) : "",
          example(),
          readingOk === false
            ? el("div", { class: "btn-row" }, el("button", { class: "btn btn-primary", type: "button",
                onclick: () => grade("again") }, "Continue"))
            : gradeButtons());
        say(card.reading);
        setKeys(readingOk === false
          ? e => { if (e.key === "Enter") { e.preventDefault(); grade("again"); } }
          : gradeKeys);
      };

      keys(["Enter", card.ask_reading ? "check the reading" : "show the answer"], ["1–4", "how well you knew it"], ["Esc", "end session"]);
      stage.append(
        el("div", { class: "prompt-label" }, card.ask_reading ? "How do you read this word, and what does it mean?" : "What does this word mean?"),
        el("div", { class: "big-word", lang: "ja" }, card.word));

      if (card.ask_reading) {
        const input = el("input", { class: "answer", autocomplete: "off", autocapitalize: "off",
          spellcheck: "false", placeholder: "reading in romaji", "aria-label": "Reading in romaji" });
        const feedback = el("div", { class: "feedback" });
        input.addEventListener("keydown", async e => {
          if (e.key !== "Enter" || input.readOnly || !input.value.trim()) return;
          e.preventDefault();
          e.stopPropagation(); // don't let this Enter also press "Continue"
          input.readOnly = true;
          const { correct } = await api.post("/api/deck/check-reading", { reading: card.reading, answer: input.value });
          input.classList.add(correct ? "ok" : "bad");
        if (correct) stampSeal(input);
          feedback.className = `feedback ${correct ? "ok" : "bad"}`;
          feedback.textContent = correct ? "✓ Reading correct. Did you know the meaning?" : "✗ Not quite. It comes back soon.";
          showAnswer(correct);
        });
        stage.append(input, feedback, reveal);
        later(() => input.focus(), 0);
      } else {
        const show = el("button", { class: "btn btn-primary", type: "button", onclick: () => showAnswer() }, "Show answer");
        reveal.append(show);
        stage.append(reveal);
        setKeys(e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showAnswer(); } });
      }
    } else if (card.kind === "recall") {
      // The other way round: the meaning (and the example with the word left out), for the word.
      const input = el("input", { class: "answer", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
        lang: "ja", placeholder: "the word, in romaji or kana", "aria-label": "The word, in romaji or kana" });
      const feedback = el("div", { class: "feedback" });
      const reveal = el("div", { class: "reveal" });
      const showAnswer = right => {
        revealWith(reveal, 
          el("div", { class: "word-head", style: "justify-content:center" },
            el("span", { class: "big-word", lang: "ja" }, card.word), speakButton(card.reading)),
          card.word !== card.reading ? el("div", { class: "word-reading", lang: "ja", style: "font-size:1.2rem" }, card.reading) : "",
          example(!card.cloze),  // its English is already shown with the question
          right
            ? gradeButtons(true)
            : el("div", { class: "btn-row", style: "justify-content:center" },
                el("button", { class: "btn btn-primary", type: "button", onclick: () => grade("again") }, "Continue"),
                el("button", { class: "btn btn-ghost", type: "button", onclick: () => grade("hard"),
                  title: "Count it: you wrote another word that means this" }, "Mine means this too")));
        say(card.reading);
        setKeys(right ? gradeKeysOrGood : e => { if (e.key === "Enter") { e.preventDefault(); grade("again"); } });
      };
      input.addEventListener("keydown", async e => {
        if (e.key !== "Enter" || e.isComposing || input.readOnly || !input.value.trim()) return;
        e.preventDefault();
        e.stopPropagation(); // don't let this Enter also grade the card
        input.readOnly = true;
        const { correct } = await api.post("/api/deck/check-reading",
          { reading: card.reading, word: card.word, answer: input.value });
        input.classList.add(correct ? "ok" : "bad");
        if (correct) stampSeal(input);
        feedback.className = `feedback ${correct ? "ok" : "bad"}`;
        feedback.textContent = correct ? "✓ Right. How easily did it come?" : "✗ Not this time. It comes back soon.";
        showAnswer(correct);
      });
      keys(["Enter", "check, then Good"], ["1–4", "how well you knew it"], ["Esc", "end session"]);
      stage.append(
        el("div", { class: "prompt-label" }, "Which Japanese word means this?"),
        el("div", { class: "quiz-meaning" }, `“${card.meaning}”`),
        card.level ? el("div", { class: "muted word-level" }, `JLPT ${card.level} word`) : "",
        card.cloze ? el("div", { class: "review-example" },
          richEl("div", { class: "jp-line", lang: "ja" }, card.cloze),
          el("div", { class: "muted" }, card.example.en)) : "",
        input, feedback, reveal);
      later(() => input.focus(), 0);
    } else if (card.kind === "listen") {
      // Hear the sentence; type what you heard if you like (checked by its sounds), then see it.
      const play = () => ripplesWhile(playBtn, speak(card.jp));
      const playBtn = el("button", { class: "btn listen-play", type: "button", onclick: () => play(), "aria-label": "Play the sentence" },
        icon("sound"), " Play");
      const attempt = el("input", { class: "answer", lang: "ja", autocomplete: "off", autocapitalize: "off",
        spellcheck: "false", placeholder: "what you heard (optional)", "aria-label": "What you heard, in kana or romaji (optional)" });
      const reveal = el("div", { class: "reveal" });
      const showAnswer = async () => {
        if (attempt.readOnly) return;
        attempt.readOnly = true;
        attempt.blur(); // so the 1–4 grading keys work
        const typed = attempt.value.trim();
        const check = typed
          ? await api.post("/api/deck/check-correction", { card_id: card.id, answer: typed }).catch(() => null)
          : null;
        const same = check && check.verdict !== "different";
        if (same) stampSeal(attempt);
        revealWith(reveal, 
          !check ? "" : el("div", { class: `feedback ${same ? "ok" : "bad"}` },
            same ? "✓ That's what was said." : check.diff.length ? "Not quite. Where yours differs:" : "Not quite what was said."),
          ...(check && !same ? diffView(check.diff, "the sentence") : []),
          richEl("div", { class: "jp-line review-sentence", lang: "ja" }, card.segments),
          el("div", { class: "muted" }, card.romaji),
          el("div", { class: "meaning" }, card.en),
          card.lesson ? el("div", { class: "muted word-level" }, card.lesson) : "",
          el("div", { class: "btn-row", style: "justify-content:center" },
            el("button", { class: "btn btn-ghost", type: "button", onclick: play }, icon("sound"), " Hear it again")),
          gradeButtons(same));
        setKeys(same ? gradeKeysOrGood : gradeKeys);
      };
      const show = el("button", { class: "btn btn-primary", type: "button", onclick: showAnswer }, "Show the sentence");
      reveal.append(show);
      attempt.addEventListener("input", () => { show.textContent = attempt.value.trim() ? "Check what I heard" : "Show the sentence"; });
      attempt.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.isComposing && !attempt.readOnly) {
          e.preventDefault();
          e.stopPropagation(); // don't let this Enter also grade the card
          showAnswer();
        }
      });
      keys(["Enter", "check what you heard, or show the sentence"], ["1–4", "how well you understood"], ["Esc", "end session"]);
      stage.append(
        el("div", { class: "prompt-label" }, "Listen. What is said, and what does it mean?"),
        playBtn, attempt, reveal);
      later(play, 250);
      later(() => attempt.focus(), 0);
    } else if (card.kind === "grammar") {
      // The sentence with a particle or a verb ending left out, and its English: type what goes there.
      const input = el("input", { class: "answer", lang: "ja", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
        placeholder: "kana or romaji", "aria-label": "The missing part, in kana or romaji" });
      const feedback = el("div", { class: "feedback" });
      const reveal = el("div", { class: "reveal" });
      const blankedLine = richEl("div", { class: "jp-line review-sentence", lang: "ja" }, card.blanked);
      const showAnswer = res => {
        revealWith(reveal,
          richEl("div", { class: "jp-line review-sentence", lang: "ja" }, card.segments),
          el("div", { class: "muted" }, card.romaji),
          card.lesson ? el("div", { class: "muted word-level" }, card.lesson) : "",
          res.correct
            ? gradeButtons(true)
            : el("div", { class: "btn-row", style: "justify-content:center" },
                el("button", { class: "btn btn-primary", type: "button", onclick: () => grade("again") }, "Continue"),
                res.fits ? el("button", { class: "btn btn-ghost", type: "button", onclick: () => grade("hard"),
                  title: "Count it: yours fits this sentence too" }, "Mine fits too") : ""));
        say(card.jp);
        setKeys(res.correct ? gradeKeysOrGood : e => { if (e.key === "Enter") { e.preventDefault(); grade("again"); } });
      };
      input.addEventListener("keydown", async e => {
        if (e.key !== "Enter" || e.isComposing || input.readOnly || !input.value.trim()) return;
        e.preventDefault();
        e.stopPropagation(); // don't let this Enter also grade the card
        input.readOnly = true;
        const res = await api.post("/api/deck/check-blank", { card_id: card.id, answer: input.value });
        input.classList.add(res.correct ? "ok" : "bad");
        if (res.correct) { stampSeal(input); dropIntoGap(blankedLine, input, res.answer || input.value.trim()); }
        feedback.className = `feedback ${res.correct ? "ok" : "bad"}`;
        feedback.textContent = res.correct ? "✓ Right. How easily did it come?"
          : res.fits ? `The sentence has 「${res.answer}」. Yours can fit there too.`
          : `✗ It's 「${res.answer}」. It comes back soon.`;
        showAnswer(res);
      });
      keys(["Enter", "check, then Good"], ["1–4", "how well you knew it"], ["Esc", "end session"]);
      stage.append(
        el("div", { class: "prompt-label" }, card.blank === "particle" ? "Which particle goes in the blank?" : "Which ending goes in the blank?"),
        blankedLine,
        el("div", { class: "quiz-meaning" }, `“${card.en}”`),
        input, feedback, reveal);
      later(() => input.focus(), 0);
    } else {
      const attempt = el("textarea", { class: "answer", rows: 2, lang: "ja",
        placeholder: "Your corrected version (optional)", style: "font-size:1.1rem" });
      const reveal = el("div", { class: "reveal" });
      // What you typed is checked against Sensei's version; a different one may still be right
      // (said another way), so you still grade it yourself.
      const showAnswer = async () => {
        if (attempt.readOnly) return;
        attempt.readOnly = true;
        attempt.blur(); // so the 1–4 grading keys work
        const typed = attempt.value.trim();
        const check = typed
          ? await api.post("/api/deck/check-correction", { card_id: card.id, answer: typed }).catch(() => null)
          : null;
        const same = check && check.verdict !== "different";
        if (same) stampSeal(attempt);
        revealWith(reveal, 
          !check ? "" : el("div", { class: `feedback${same ? " ok" : ""}` },
            check.verdict === "same" ? "✓ That's it: the same as Sensei's version."
              : same ? "✓ That's it: the same sounds as Sensei's version, written another way."
              : check.diff.length ? "Not quite Sensei's version. Where they differ:" : "Not quite Sensei's version."),
          ...(check && !same ? diffView(check.diff, "Sensei's version") : []),
          el("div", { class: "fix", style: "font-size:1.3rem" }, el("span", { class: "new" }, card.correct)),
          card.note ? el("div", { class: "note" }, card.note) : "",
          check && !same ? el("p", { class: "muted" }, "Said the same thing another way? Then grade it as if you knew it.") : "",
          gradeButtons(same));
        say(card.correct);
        setKeys(same ? gradeKeysOrGood : gradeKeys);
      };
      const show = el("button", { class: "btn btn-primary", type: "button", onclick: showAnswer }, "Show correction");
      reveal.append(show);
      attempt.addEventListener("input", () => { show.textContent = attempt.value.trim() ? "Check my version" : "Show correction"; });
      attempt.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !attempt.readOnly) {
          e.preventDefault();
          e.stopPropagation(); // don't let this Enter also grade the card
          showAnswer();
        }
      });
      keys(["Enter", "check your version, or show the correction"], ["1–4", "how well you knew it"], ["Esc", "end session"]);
      stage.append(
        el("div", { class: "prompt-label" }, "You wrote this earlier. How should it be?"),
        el("div", { class: "fix", style: "font-size:1.4rem;margin:.5rem 0 .75rem" }, el("span", { class: "old" }, card.wrong)),
        attempt, reveal);
      later(() => attempt.focus(), 0);
    }

    // Pause it from here (a word: both ways); the Notebook resumes it.
    async function pause() {
      setKeys(null);
      await api.post("/api/deck/suspend", { card_id: card.id, suspended: true });
      // its other card goes too: a word's or a sentence's other way
      const item = c => c.kind === "mistake" ? `m${c.id}` : ["listen", "grammar"].includes(c.kind) ? `s${c.jp}` : `w${c.word}|${c.reading}`;
      const rest = cards.slice(idx + 1).filter(c => item(c) !== item(card));
      toast(`Paused: ${card.kind === "mistake" ? "this correction" : sentence ? "this sentence" : card.word} won't come up. Resume it in your Notebook.`);
      showDeckCard([...cards.slice(0, idx + 1), ...rest], idx + 1, dueCount - (cards.length - idx - 1 - rest.length));
    }
    tools.prepend(el("button", { class: "btn btn-ghost", type: "button", onclick: () => pause().catch(showError),
      title: "It stops coming up in your reviews; resume it in your Notebook" },
      card.kind === "mistake" ? "Stop reviewing this correction" : sentence ? "Stop reviewing this sentence" : "Stop reviewing this word"));
    showStage(sessionBar(remaining), stage, gradeSlot, tools);
  }

  function showCard(cards, idx, dueCount) {
    if (idx >= cards.length || sessionOver()) return loadBatch();
    const card = cards[idx];
    const remaining = dueCount - idx;
    const shownAt = performance.now();
    const view = ++session.view;
    let checked = false, right = false;

    const input = el("input", {
      class: "answer", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
      placeholder: "romaji", "aria-label": "Reading in romaji",
    });
    const feedback = el("div", { class: "feedback" });
    const noteBox = el("div");

    input.addEventListener("keydown", async e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (checked) return next();
      if (!input.value.trim()) return;
      checked = true;
      input.readOnly = true;

      const res = await api.post("/api/kana/review", {
        card_id: card.id,
        answer: input.value,
        elapsed_ms: Math.round(performance.now() - shownAt),
      });
      const missKey = res.correct ? null : miss(`kana:${card.id}`, card.kana, res.romaji, card.kana);
      answered("kana", res.review_id, () => showCard(cards, idx, dueCount), res.correct, missKey);
      right = res.correct;
      updateBadge(Math.max(0, remaining - 1));
      if (autoplay.checked) speak(card.kana);

      if (res.correct) {
        input.classList.add("ok");
        stampSeal(input);
        feedback.className = "feedback ok";
        feedback.textContent = `✓ ${res.romaji}`;
        later(next, 700);
      } else {
        input.classList.add("bad");
        feedback.className = "feedback bad";
        feedback.textContent = `✗ It's “${res.romaji}” — press Enter to continue`;
        if (card.note) noteBox.replaceChildren(el("div", { class: "note" }, card.note));
        // A typo is the usual reason to take an answer back: offer it here already.
        sessionBar(Math.max(0, remaining - 1), true);
        keys(["Enter", "next"], ["Esc", "end session"]);
      }
    });

    let moved = false;
    function next() {
      if (moved || view !== session.view) return;  // already moved on, or undone and shown again
      moved = true;
      slideAway(stage, right ? 1 : -1).then(() => { if (view === session.view) showCard(cards, idx + 1, dueCount); });
    }

    keys(["Enter", "check, then next"], ["Esc", "end session"]);
    const stage = el("div", { class: "card-stage" },
      el("div", { class: "card-meta" }, el("span", { lang: "ja" }, SCRIPT_LABEL[card.script]), speakButton(card.kana)),
      el("div", { class: "big-kana", lang: "ja" }, card.kana),
      input,
      feedback,
      noteBox,
    );
    showStage(sessionBar(remaining), stage);
    input.focus();
  }

  // The end of a session: what was missed, a second look at it, and what comes next.
  const ja = text => /[぀-ヿ㐀-鿿]/.test(text || "") ? "ja" : "en";
  let passing = false;  // going over the missed cards: don't bring the next batch in meanwhile

  // moreDue: cards still due when the session ended at its size; the next session starts afresh.
  function finished(nextDue, moreDue = 0) {
    document.body.classList.remove("focus-mode");
    $("#review-keys").replaceChildren();
    $("#review-progress").replaceChildren();
    const view = ++session.view;
    const pct = session.reviewed ? Math.round((session.correct / session.reviewed) * 100) : null;
    const missed = session.missed;
    const ahead = el("p", {});
    const back = el("button", { class: "btn btn-primary", type: "button", hidden: true,
      onclick: () => { document.body.classList.add("focus-mode"); loadBatch().catch(showError); } }, "Continue: cards are due again");
    const nextSession = () => {
      Object.assign(session, { reviewed: 0, correct: 0, results: [], missed: [], last: null, celebrated: false, dealt: false });
      barPct = 0;
      document.body.classList.add("focus-mode");
      loadBatch().catch(showError);
    };
    const more = moreDue ? el("button", { class: "btn btn-primary", type: "button", onclick: nextSession },
      `Keep going: ${size > 0 ? Math.min(size, moreDue) : moreDue} more`) : "";
    const undo = session.last ? el("button", { class: "btn btn-ghost", type: "button", onclick: undoLast },
      "↶ Undo the last answer") : "";
    // Reviewing one part only: the rest may be due.
    const everything = what !== "all" && !moreDue ? el("button", { class: "btn btn-primary", type: "button",
      onclick: () => { whatSelect.value = "all"; whatSelect.onchange(); } }, "Review everything due") : "";
    const mark = bigMark(session.reviewed ? "full" : "tea");
    body.replaceChildren(el("div", { class: "empty" },
      mark,
      el("h2", {}, moreDue ? "Session done" : session.reviewed ? "Review complete!"
        : what !== "all" ? `Nothing to review in “${whatSelect.selectedOptions[0].textContent}” right now`
        : "Nothing to review right now"),
      session.reviewed > 0 && el("div", { class: "summary" },
        el("div", {}, el("strong", {}, session.reviewed), "reviewed"),
        el("div", {}, el("strong", {}, `${pct}%`), "correct"),
        el("div", {}, el("strong", {}, missed.length), "missed"),
      ),
      missed.length ? el("div", { class: "missed-review" },
        el("h3", {}, "Missed this time"),
        el("ul", { class: "missed-list" }, ...missed.map(m => el("li", {},
          el("span", { class: "missed-ask", lang: ja(m.ask) }, m.ask),
          el("span", { class: "missed-answer", lang: ja(m.answer) }, m.answer),
          m.say ? speakButton(m.say) : ""))),
        el("p", { class: "muted" }, "They come back soon in your reviews. Going over them now doesn't change that.")) : "",
      el("p", {}, moreDue ? `${moreDue} more card${moreDue === 1 ? " is" : "s are"} due. Stop here or keep going: they wait for you.`
        : nextDue ? `Next review ${timeUntil(nextDue)}.`
        : what !== "all" ? "None of your cards are in this part yet." : "Learn some kana to fill your review queue."),
      moreDue || what !== "all" ? "" : ahead,  // the next 24 hours: every part
      el("div", { class: "btn-row" },
        more,
        everything,
        back,
        missed.length ? el("button", { class: `btn${moreDue ? "" : " btn-primary"}`, type: "button", onclick: () => goOver(0, nextDue, moreDue) },
          "Go over the missed ones") : "",
        moreDue ? "" : el("a", { class: `btn${missed.length || everything ? "" : " btn-primary"}`, href: "#learn" }, "Learn new kana"),
        moreDue ? "" : el("a", { class: "btn", href: "#practice" }, "Free practice"),
        undo,
      ),
    ));
    // The first time a session's end is shown: its numbers count up and a few petals fall; a session
    // without a miss gets a hanamaru round its moon.
    if (session.reviewed && !session.celebrated) {
      session.celebrated = true;
      body.querySelectorAll(".summary strong").forEach(n => {
        const [, value, suffix] = n.textContent.match(/([0-9]+)(%?)/);
        countUp(n, Number(value), { suffix });
      });
      petalsOn(body.querySelector(".empty"));
      if (pct === 100) hanamaruOn(mark);
    }
    if (moreDue) return;
    api.get("/api/kana/stats").then(stats => {
      if (stats.due_next_day) ahead.textContent = `${stats.due_next_day} review${stats.due_next_day === 1 ? "" : "s"} due in the next 24 hours.`;
    }).catch(() => {});
    // Fresh cards come back within minutes: pick them up without a manual refresh, unless there's
    // a list of missed cards to read; then a button says they're back.
    if (nextDue && nextDue - Date.now() / 1000 < 15 * 60) {
      later(() => {
        if (view !== session.view) return;  // an answer was undone meanwhile: its card is up again
        if (missed.length) back.hidden = false;
        else if (!passing) loadBatch().catch(showError);
      }, Math.max(1000, (nextDue * 1000) - Date.now() + 500));
    }
  }

  // The missed cards once more, front then back; nothing is graded or sent.
  let passKeys = null;
  const setPassKeys = fn => {
    if (passKeys) document.removeEventListener("keydown", passKeys);
    passKeys = fn;
    if (fn) document.addEventListener("keydown", fn);
  };
  onCleanup(() => setPassKeys(null));

  function goOver(idx, nextDue, moreDue = 0) {
    const missed = session.missed;
    if (idx >= missed.length) {
      passing = false;
      setPassKeys(null);
      return finished(nextDue, moreDue);
    }
    passing = true;
    $("#review-progress").replaceChildren();
    const m = missed[idx];
    const reveal = el("div", { class: "reveal" });
    const next = () => goOver(idx + 1, nextDue, moreDue);
    const show = () => {
      revealWith(reveal, 
        el("div", { class: "fix", style: "font-size:1.4rem;margin:.5rem 0" }, el("span", { class: "new", lang: ja(m.answer) }, m.answer)),
        el("button", { class: "btn btn-primary", type: "button", onclick: next },
          el("span", { class: "arrow" }, idx + 1 < missed.length ? "Next" : "Done")));
      if (m.say) speak(m.say);
      setPassKeys(e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); next(); } });
    };
    reveal.append(el("button", { class: "btn btn-primary", type: "button", onclick: show }, "Show answer"));
    setPassKeys(e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } });
    keys(["Enter", "show the answer, then next"]);
    showStage(
      el("div", { class: "session-bar" },
        el("span", {}, `${idx + 1} of ${missed.length}`),
        el("div", { class: "progress" }, el("div", { class: "progress-fill", style: `width:${(idx / missed.length) * 100}%` })),
        el("span", {}, "not graded")),
      el("div", { class: "card-stage" },
        el("div", { class: "prompt-label" }, "Once more, without changing your schedule"),
        el("div", { class: ja(m.ask) === "ja" ? "big-word" : "quiz-meaning", lang: ja(m.ask) }, m.ask),
        reveal));
  }
}
