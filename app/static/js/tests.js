"use strict";

// Kotozuki's page, part 8 of 13: mock tests and the quiz. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= mock tests ================= */

const MOCK_GROUPS = {
  kanji_reading: ["漢字読み", "Kanji reading", "How is the word read?"],
  spelling: ["表記", "Spelling", "Which is the right way to write the word?"],
  meaning: ["語彙", "Word meaning", "What does the word mean?"],
  grammar: ["文法形式の判断", "Grammar", "Which fits the blank best?"],
  particle: ["助詞", "Particles", "Which particle fits the blank?"],
  reading: ["読解", "Reading", "Read each text and answer the questions."],
  listening: ["聴解", "Listening", "Each item plays once."],
};
const MOCK_GROUP_ORDER = ["kanji_reading", "spelling", "meaning", "grammar", "particle"];

function mmss(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// A choice is plain text (meanings, kana, words) or furigana segments (sentences).
function mockChoice(c) {
  return Array.isArray(c) ? inlineRuby(c) : el("span", { lang: "ja" }, c);
}

// A section's name in English, beside its Japanese one.
const MOCK_SECTION_EN = { "聴解": "listening", "読解": "reading" };

// The last test's score as a ring with each section against its minimum and where the points went,
// then the five levels to take, what happens during a test, and the level's tests against its pass line.
async function renderMock() {
  const body = $("#mock-body");
  body.classList.toggle("bare", !routeArg);  // a finished test's review and a running test sit on their panel
  if (routeArg) return renderMockReview(body, routeArg);
  const data = await api.get("/api/mock");
  const last = data.latest;

  let lastCard = "";
  if (last) {
    const over = last.score - last.pass_mark;
    const short = last.sections.filter(s => !s.met_minimum);
    const headline = last.passed ? `A pass, ${over} point${over === 1 ? "" : "s"} over the line`
      : short.length ? `Under the minimum in ${short.map(s => MOCK_SECTION_EN[s.title] || "language and reading").join(" and ")}`
      : `${-over} point${over === -1 ? "" : "s"} to go`;
    const groups = Object.entries(last.groups).filter(([g, r]) => r.total && MOCK_GROUPS[g])
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total).slice(0, 3);
    const tone = r => r.correct / r.total >= .8 ? "ok" : r.correct / r.total >= .6 ? "close" : "low";
    const missed = last.total - last.correct;
    const f = last.max ? last.score / last.max : 0;
    lastCard = el("section", { class: "mock-last", "aria-labelledby": "mock-last-h" },
      el("div", { class: `mock-ring${last.passed ? " passed" : ""}`, style: `--f:${(f * 100).toFixed(1)}%`, role: "img",
        "aria-label": `${last.score} of ${last.max} points, ${last.passed ? "passed" : "not passed yet"}` },
        el("div", {}, el("b", {}, String(last.score)), el("span", { class: "muted" }, `of ${last.max}`),
          el("span", { class: `mock-ring-pill${last.passed ? " ok" : ""}` }, last.passed ? "passed" : "not yet"))),
      el("div", { class: "mock-last-main" },
        el("span", { class: "muted" }, `Your last test · ${last.level} · ${storyDate(last.finished_at, { day: "numeric", month: "long" })}`),
        el("h2", { id: "mock-last-h" }, headline),
        last.sections.map(s => el("div", { class: "mock-section" },
          el("div", { class: "mock-section-head" },
            el("span", {}, el("span", { lang: "ja" }, s.title.replace(/（.*?）/, "")), el("span", { class: "muted" }, ` ${MOCK_SECTION_EN[s.title] || (s.key === "language" ? "language" : "language and reading")}`)),
            el("span", {}, `${s.score} / ${s.max}`)),
          el("div", { class: "mock-meter" },
            el("i", { style: `width:${s.score / s.max * 100}%` }),
            el("span", { class: "mock-min", style: `left:${s.minimum / s.max * 100}%`, title: `minimum ${s.minimum}` })),
          el("span", { class: `mock-section-note${s.met_minimum ? "" : " bad"}` }, `at least ${s.minimum} needed ${s.met_minimum ? "✓" : "✗"}`)))),
      el("div", { class: "mock-last-side" },
        el("h3", {}, "Where the points went"),
        groups.map(([g, r]) => el("div", { class: "mock-group" },
          el("span", {}, MOCK_GROUPS[g][1], " ", el("span", { lang: "ja", class: "muted" }, MOCK_GROUPS[g][0])),
          el("span", { class: `mock-group-score ${tone(r)}` }, `${r.correct} of ${r.total}`))),
        el("a", { class: "btn", href: `#mock/${last.id}` }, missed ? `Go over the ${missed} I missed` : "Look back at the test")));
  }

  const levelCards = data.levels.map(l => {
    const mine = data.history.filter(h => h.level === l.level);
    const minutes = l.parts.reduce((a, p) => a + (p.minutes || 0), 0);
    const featured = last ? l.level === last.level : l.level === "N5";
    return el("div", { class: `mock-level-card${featured ? " featured" : ""}` },
      el("b", {}, l.level),
      el("span", { class: "muted" }, `${l.parts.length} parts · pass ${l.pass_mark} / ${l.max}`),
      el("span", { class: "muted" }, `about ${minutes} min, then listening`),
      el("span", { class: mine.length ? (l.best >= l.pass_mark ? "mock-best ok" : "mock-best") : "muted" },
        mine.length ? `Best ${l.best}${mine.some(h => h.passed) ? " · passed" : ""}` : "Not yet"),
      el("button", { class: `btn${featured ? " btn-primary" : ""}`, type: "button", "data-level": l.level,
        title: l.fresh_tests ? `Unseen passages, listening and grammar for ${l.fresh_tests} more test${l.fresh_tests > 1 ? "s" : ""}`
          : "You've seen all of this level's passages, listening and grammar; the least-seen come back first",
        onclick: e => startMock(body, l.level, e.currentTarget) }, mine.length ? "Take it again" : `Start ${l.level}`));
  });

  // this level's tests, oldest first, against its pass line
  const chartLevel = last?.level || "N5";
  const tests = data.history.filter(h => h.level === chartLevel).slice(0, 8).reverse();
  const levelInfo = data.levels.find(l => l.level === chartLevel);
  const chart = tests.length ? el("section", { class: "mock-card", "aria-labelledby": "mock-history-h" },
    el("div", { class: "lesson-part-head" }, el("h2", { id: "mock-history-h" }, `Your ${chartLevel} tests`),
      el("span", { class: "muted" }, `pass line at ${levelInfo.pass_mark}`)),
    el("div", { class: "mock-history" },
      el("span", { class: "mock-pass-line", style: `bottom:${levelInfo.pass_mark / levelInfo.max * 100}%`, "aria-hidden": "true" }),
      tests.map(h => el("a", { class: `mock-history-bar${h.passed ? " passed" : ""}`, href: `#mock/${h.id}`,
        style: `height:${Math.max(4, h.score / levelInfo.max * 100)}%`,
        "aria-label": `${storyDate(h.finished_at)}: ${h.score} points${h.passed ? ", passed" : ""}` }))),
    el("div", { class: "mock-history-labels" }, tests.map(h => el("span", {}, `${storyDate(h.finished_at)} · ${h.score}`)))) : "";

  body.replaceChildren(
    pageHead("模擬試験", "Mock tests",
      "A JLPT-style test at about half the real length: its parts in order against the clock, listening played once, and a score on the JLPT's scale."),
    lastCard,
    el("section", { class: "mock-levels", "aria-labelledby": "mock-levels-h" },
      el("div", { class: "lesson-part-head" }, el("h2", { id: "mock-levels-h" }, "Take a test"),
        el("span", { class: "muted" }, "pass marks as on the real test")),
      el("div", { class: "mock-level-grid" }, levelCards)),
    el("div", { class: "mock-pair" },
      el("section", { class: "mock-card", "aria-labelledby": "mock-how-h" },
        el("h2", { id: "mock-how-h" }, "During the test"),
        el("ol", { class: "mock-how" },
          el("li", {}, "One part at a time, in the JLPT's order, each against its own clock."),
          el("li", {}, "No furigana beyond the level's kanji list, and no dictionary."),
          el("li", {}, "Listening plays once, as on the day."),
          el("li", {}, "Answers, scores and explanations at the end; the questions you miss go to “Questions to try again”."),
          el("li", { class: "muted" }, "The real test equates scores across sittings, so treat yours as an estimate."))),
      chart),
  );
  // Opened from the Practice page's "Take the N5 test again": straight to that test's first part.
  const launch = mockLaunch && body.querySelector(`[data-level="${mockLaunch}"]`);
  mockLaunch = null;
  if (launch) startMock(body, launch.dataset.level, launch);
}

async function startMock(body, level, button) {
  body.classList.remove("bare");  // the test itself sits on its panel
  button.disabled = true;
  button.textContent = "Preparing the test…";
  await ttsChecked;
  try {
    runMock(body, await api.post(`/api/mock/${level}/start`, {}));
  } catch (err) {
    button.disabled = false;
    button.textContent = `Start ${level} test`;
    showError(err);
  }
}

// Runs a whole test: each timed part, then listening, then the report.
function runMock(body, test) {
  const answers = {};
  const elapsed = {};
  let finished = false;
  const warn = e => { e.preventDefault(); e.returnValue = ""; };
  window.addEventListener("beforeunload", warn);
  // Leaving the page (another tab of the app, or Quit) abandons the test.
  onCleanup(() => { finished = true; window.removeEventListener("beforeunload", warn); });
  const audio = prefetchMockAudio(test);

  const steps = test.parts.map(p => p.key === "listening" ? () => listeningPart(p) : () => timedPart(p));
  let step = 0;
  next();

  function next() {
    if (step < steps.length) return steps[step++]();
    submit();
  }

  function header(part, extra) {
    return el("div", { class: "lesson-head" },
      el("div", { class: "lesson-level" }, `JLPT ${test.level} mock test · part ${step} of ${steps.length}`),
      el("h2", { lang: "ja" }, part.title),
      extra);
  }

  // ----- vocabulary, grammar and reading: all on one page, against the clock -----
  function timedPart(part) {
    const qs = [...(part.groups.includes("vocab") ? test.vocab : []), ...(part.groups.includes("grammar") ? test.grammar : [])];
    const passages = part.groups.includes("reading") ? test.passages : [];
    const total = qs.length + passages.reduce((n, p) => n + p.questions.length, 0);
    body.replaceChildren(
      header(part, el("p", { class: "goal" }, `${total} questions · ${part.minutes} minutes. You can move between questions and change answers until the time is up.`)),
      el("div", { class: "btn-row", style: "justify-content:flex-start" },
        el("button", { class: "btn btn-primary", type: "button", onclick: begin }, el("span", { class: "arrow" }, "Start the clock"))),
      quitButton());
    window.scrollTo(0, 0);

    function begin() {
      const started = Date.now();
      const deadline = started + part.minutes * 60000;
      const clock = el("span", { class: "mock-clock" }, mmss(deadline - started));
      const count = el("span", { class: "muted" });
      const finishBtn = el("button", { class: "btn btn-primary", type: "button", onclick: () => finish(false) }, "Finish this part");
      const update = () => { count.textContent = `${ids.filter(id => answers[id] != null).length} / ${ids.length} answered`; };
      const ids = [];
      const choiceRow = (id, choices, jp) => {
        ids.push(id);
        const buttons = choices.map((c, ci) => el("button", {
          class: `quiz-choice reading-choice${jp ? " jp" : ""}`, type: "button", "aria-pressed": "false",
          onclick: () => {
            answers[id] = ci;
            buttons.forEach((b, i) => { b.classList.toggle("picked", i === ci); b.setAttribute("aria-pressed", String(i === ci)); });
            update();
          } }, el("span", { class: "key" }, ci + 1), mockChoice(c)));
        return el("div", { class: "quiz-choices reading-choices" }, buttons);
      };

      let number = 0;
      let mondai = 0;
      const sections = [];
      for (const group of MOCK_GROUP_ORDER) {
        const ofGroup = qs.filter(q => q.group === group);
        if (!ofGroup.length) continue;
        const [jp, en, how] = MOCK_GROUPS[group];
        sections.push(el("section", { class: "mock-group" },
          el("h3", {}, `問題${++mondai}`, el("span", { lang: "ja" }, ` ${jp}`), el("span", { class: "muted" }, ` · ${en}`)),
          el("p", { class: "muted" }, how),
          ofGroup.map(q => el("div", { class: "reading-q mock-q" },
            el("div", { class: "reading-q-head" }, el("span", { class: "reading-q-num" }, `${++number}`), mockPrompt(q)),
            choiceRow(q.id, q.choices, q.jp_choices)))));
      }
      if (passages.length) {
        const [jp, en, how] = MOCK_GROUPS.reading;
        sections.push(el("section", { class: "mock-group" },
          el("h3", {}, `問題${++mondai}`, el("span", { lang: "ja" }, ` ${jp}`), el("span", { class: "muted" }, ` · ${en}`)),
          el("p", { class: "muted" }, how),
          passages.map(p => el("div", { class: "mock-passage" },
            el("div", { class: "reading-text" }, p.text.map(t =>
              el("div", { class: "reading-para" }, richEl("div", { class: "jp-line", lang: "ja" }, t.segments)))),
            p.questions.map(q => el("div", { class: "reading-q" },
              el("div", { class: "reading-q-head" }, el("span", { class: "reading-q-num" }, `${++number}`),
                richEl("div", { class: "jp-line", lang: "ja" }, q.segments)),
              choiceRow(q.id, q.choices, true)))))));
      }

      body.replaceChildren(
        el("div", { class: "mock-bar" }, el("span", { lang: "ja" }, part.title), clock, count, finishBtn),
        // Furigana only on kanji beyond the level, as on the test.
        el("div", { class: "reading-page no-furigana" }, sections),
        el("div", { class: "lesson-actions" }, el("button", { class: "btn btn-primary", type: "button", onclick: () => finish(false) }, "Finish this part")));
      update();
      window.scrollTo(0, 0);
      const timer = setInterval(() => {
        const left = deadline - Date.now();
        clock.textContent = mmss(left);
        clock.classList.toggle("low", left < 60000);
        if (left <= 0) finish(true);
      }, 500);
      onCleanup(() => clearInterval(timer));

      function finish(timeUp) {
        if (!timeUp) {
          const open = ids.filter(id => answers[id] == null).length;
          if (open && !confirm(`${open} question${open > 1 ? "s are" : " is"} unanswered. Finish this part anyway?`)) return;
        }
        clearInterval(timer);
        elapsed[part.key] = Math.min(Date.now() - started, part.minutes * 60000);
        if (timeUp) alert("Time's up for this part.");
        next();
      }
    }
  }

  // ----- listening: one item at a time, each heard once -----
  function listeningPart(part) {
    const items = test.listening;
    body.replaceChildren(
      header(part, el("p", { class: "goal" },
        `${items.length} items. Each one plays once, as on the test: listen, answer, then go on. You can't go back.`)),
      el("p", { class: "muted", role: "status" }, test.voices ? "Audio by VOICEVOX." : hasVoice() ? "VOICEVOX isn't running, so the browser's voice reads the items." : "No Japanese voice is available, so the scripts are shown as text."),
      el("div", { class: "btn-row", style: "justify-content:flex-start" },
        el("button", { class: "btn btn-primary", type: "button", onclick: () => { started = Date.now(); item(0); } }, el("span", { class: "arrow" }, "Start listening"))),
      quitButton());
    window.scrollTo(0, 0);
    let started = 0;

    async function item(i) {
      if (i >= items.length) {
        elapsed[part.key] = Date.now() - started;
        return next();
      }
      const it = items[i];
      const status = el("div", { class: "listen-status", role: "status" }, "Preparing audio…");
      const nextBtn = el("button", { class: "btn btn-primary", type: "button", disabled: true, onclick: () => { player?.stop(); item(i + 1); } },
        i + 1 < items.length ? "Next item →" : "Finish the test");
      const buttons = it.choices.map((c, n) =>
        el("button", { class: `quiz-choice jp listen-choice${c ? "" : " number-only"}`, type: "button", "aria-pressed": "false",
          onclick: () => {
            answers[it.qid] = n;
            buttons.forEach((b, k) => { b.classList.toggle("picked", k === n); b.setAttribute("aria-pressed", String(k === n)); });
          } },
          el("span", { class: "key" }, n + 1), c ? inlineRuby(c) : el("span", { class: "muted" }, `Choice ${n + 1}`)));
      let player = null;
      body.replaceChildren(
        el("div", { class: "mock-bar" }, el("span", { lang: "ja" }, part.title), el("span", { class: "mock-clock" }, `${i + 1} / ${items.length}`), nextBtn),
        el("div", { class: "lesson-head" },
          el("div", { class: "lesson-level" }, `${it.kind_en} (${it.kind_jp})`),
          el("p", { class: "goal" }, LISTENING_HOWTO[it.kind])),
        el("div", { class: "listen-player" }, el("span", { class: "mock-ear" }, icon("headphones")), status),
        el("div", { class: "lesson-section" },
          it.choices_printed && it.question_segments.length
            ? richEl("div", { class: "jp-line listen-question", lang: "ja" }, it.question_segments)
            : el("p", { class: "muted" }, it.kind === "quick" ? "Which reply is best?" : it.kind === "utterance" ? "What would you say?" : "Listen for the question at the end."),
          el("div", { class: "quiz-choices listen-choices" }, buttons)));
      window.scrollTo(0, 0);

      if (!test.voices && !hasVoice()) {
        status.replaceChildren(el("div", { class: "listen-transcript" }, it.script.map(l => el("div", { class: "jp-line", lang: "ja" }, l.text))));
        nextBtn.disabled = false;
        return;
      }
      await audio.item(it.qid);
      if (!body.isConnected || finished) return;
      status.textContent = "Listen…";
      player = dialoguePlayer(it.script, test.voices, {
        onLine: n => { status.textContent = n >= 0 ? `Playing… ${n + 1} / ${it.script.length}` : "Played once. Choose your answer."; },
      });
      onCleanup(() => player.stop());
      await new Promise(r => setTimeout(r, 800));
      if (!body.isConnected) return;
      await player.play();
      nextBtn.disabled = false;
    }
  }

  function quitButton() {
    return el("div", { class: "lesson-actions" },
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => {
        if (confirm("Quit this test? Nothing is saved.")) { finished = true; route(); }
      } }, "Quit the test"));
  }

  async function submit() {
    finished = true;
    body.replaceChildren(el("p", { class: "muted" }, "Scoring…"));
    const report = await api.post(`/api/mock/${test.id}/submit`, { answers, elapsed_ms: elapsed });
    window.removeEventListener("beforeunload", warn);
    renderMockReport(body, test, report);
  }
}

// What a vocabulary or grammar question shows above its choices.
function mockPrompt(q) {
  const p = q.prompt;
  if (q.group === "kanji_reading") return el("div", { class: "mock-word", lang: "ja" }, p.word);
  if (q.group === "spelling") return el("div", { class: "mock-word", lang: "ja" }, p.reading);
  if (q.group === "meaning") return wordRuby(p.word, p.parts, { class: "mock-word" });
  return el("div", {},
    richEl("div", { class: "jp-line", lang: "ja" }, p.segments),
    p.hint && el("div", { class: "quiz-hint" }, `“${p.hint}”`));
}

// Makes every listening clip in the background while the learner does the other parts.
function prefetchMockAudio(test) {
  const ready = {};
  let chain = Promise.resolve();
  for (const it of test.listening) {
    chain = chain.then(async () => {
      if (!test.voices) return;
      for (const line of it.script) {
        try { await apiFetch(dialogueUrl(line, test.voices)); } catch { /* playing falls back to the browser voice */ }
      }
    });
    ready[it.qid] = chain;
  }
  return { item: qid => ready[qid] || Promise.resolve() };
}

async function renderMockReview(body, id) {
  const { test, report } = await api.get(`/api/mock/${encodeURIComponent(id)}`);
  renderMockReport(body, test, report);
}

// A finished mock test: its score as a ring and each section against its minimum, every answer
// (all, or only the missed ones) opening to the right answer and why, and the kinds of question,
// weakest first.
function renderMockReport(body, test, report) {
  body.classList.add("bare");
  const res = report.questions;
  const fails = report.sections.filter(s => !s.met_minimum);
  const headline = report.passed
    ? `Passed, ${report.score - report.pass_mark} point${report.score - report.pass_mark === 1 ? "" : "s"} over the line`
    : fails.length ? `Not yet: under the minimum in ${fails.map(s => MOCK_SECTION_EN[s.title] || "language and reading").join(" and ")}`
    : `Not yet: ${report.pass_mark - report.score} points below the pass mark`;
  const groups = MOCK_GROUP_ORDER.concat(["reading", "listening"]).filter(g => report.groups[g]);
  const missedWords = Object.values(res).filter(r => !r.correct && r.word).map(r => r.word);
  const missedRL = ["reading", "listening"].reduce((n, g) =>
    n + (report.groups[g] ? report.groups[g].total - report.groups[g].correct : 0), 0);

  const addMissed = el("button", { class: "btn", type: "button", disabled: !missedWords.length },
    missedWords.length ? `Add the ${missedWords.length} missed word${missedWords.length > 1 ? "s" : ""} to reviews` : "No missed words");
  addMissed.addEventListener("click", async () => {
    addMissed.disabled = true;
    const r = await api.post("/api/quiz/add-missed", { words: missedWords, kanji: [] });
    addMissed.textContent = `${r.added} word${r.added === 1 ? "" : "s"} added ✓`;
    refreshBadge();
  });

  // Each question as a row that opens to its choices, the right answer and the explanation.
  const choicesOf = (id, choices, jp) => {
    const r = res[id];
    return el("div", { class: "quiz-choices reading-choices" }, choices.map((c, i) =>
      el("div", { class: `quiz-choice reading-choice${jp ? " jp" : ""}${i === r.answer ? " ok" : i === r.chosen ? " bad" : ""}` },
        el("span", { class: "key" }, i + 1), mockChoice(c),
        i === r.chosen ? el("small", { class: "mock-yours" }, i === r.answer ? "yours ✓" : "yours") : "")));
  };
  const why = id => {
    const r = res[id];
    return el("p", { class: "passage-why" }, el("b", {}, r.correct ? "Right. " : r.chosen == null ? `Not answered. The answer is ${r.answer + 1}. ` : `The answer is ${r.answer + 1}. `), r.why);
  };
  let number = 0;
  const rows = [
    ...[...test.vocab, ...test.grammar].map(q => ({ id: q.id, n: ++number, kind: MOCK_GROUPS[q.group][1], prompt: mockPrompt(q),
      detail: () => [choicesOf(q.id, q.choices, q.jp_choices), why(q.id)] })),
    ...test.passages.flatMap(p => p.questions.map(q => ({ id: q.id, n: ++number, kind: "Reading",
      prompt: richEl("div", { class: "jp-line", lang: "ja" }, q.segments),
      detail: () => [
        el("details", { class: "reading-translation" }, el("summary", {}, "The passage"),
          el("div", { class: "reading-text" }, p.text.map(t => el("div", { class: "reading-para" }, richEl("div", { class: "jp-line", lang: "ja" }, t.segments)))),
          (report.translations[p.id] || []).map(t => el("p", { class: "reading-en" }, t))),
        choicesOf(q.id, q.choices, true), why(q.id)] }))),
    ...test.listening.map(it => {
      const lr = report.listening_review[it.qid];
      return { id: it.qid, n: ++number, kind: "Listening", prompt: el("div", {}, el("span", { lang: "ja" }, it.kind_jp), ` ${it.title}`),
        detail: () => [choicesOf(it.qid, lr.choices, true), why(it.qid),
          el("details", { class: "reading-translation" }, el("summary", {}, "Transcript"),
            el("div", { class: "listen-transcript" }, lr.transcript.map(line =>
              el("div", { class: `listen-line role-${line.who}` },
                el("span", { class: "listen-who" }, line.label),
                el("div", { class: "listen-text" },
                  richEl("div", { class: "jp-line", lang: "ja" }, line.segments),
                  line.en && el("div", { class: "en" }, line.en)),
                el("span")))))] };
    }),
  ];
  const rowNodes = rows.map(r => {
    const ok = res[r.id].correct;
    const fold = el("div", { class: "mock-answer-fold" }, el("div", {}));
    const head = el("button", { class: "mock-answer-head", type: "button", "aria-expanded": "false" },
      el("span", { class: "mock-answer-n" }, r.n),
      el("span", { class: "mock-answer-kind" }, r.kind),
      el("span", { class: "mock-answer-q" }, r.prompt),
      el("span", { class: `mock-answer-mark${ok ? " ok" : ""}` }, ok ? "✓" : "missed"),
      icon("next"));
    const node = el("div", { class: "mock-answer" }, head, fold);
    head.addEventListener("click", () => {
      const open = node.classList.toggle("open");
      head.setAttribute("aria-expanded", String(open));
      if (open && !fold.firstChild.childNodes.length) fold.firstChild.append(el("div", { class: "mock-answer-body" }, ...r.detail()));
    });
    return { node, ok };
  });
  const missedCount = rowNodes.filter(r => !r.ok).length;
  const list = el("div", { class: "mock-answers" }, rowNodes.map(r => r.node));
  const filter = (missedOnly, button) => {
    filterBtns.forEach(b => { b.classList.toggle("active", b === button); b.setAttribute("aria-pressed", String(b === button)); });
    rowNodes.forEach(r => { r.node.hidden = missedOnly && r.ok; });
    [...list.children].filter(n => !n.hidden).slice(0, 4).forEach((n, i) => rise(n, i * 30));
  };
  const filterBtns = [[`All ${rows.length}`, false], [`Missed ${missedCount}`, true]].map(([label, only]) =>
    el("button", { type: "button", class: only ? "" : "active", "aria-pressed": String(!only), onclick: e => filter(only, e.currentTarget) }, label));

  const kinds = groups.map(g => ({ g, ...report.groups[g] })).sort((a, b) => a.correct / a.total - b.correct / b.total);
  const f = Math.min(1, report.score / report.max);
  body.replaceChildren(el("div", { class: "mock-report" },
    el("section", { class: "mock-last mock-result", "aria-labelledby": "mock-result-h" },
      el("div", { class: `mock-ring fills${report.passed ? " passed" : ""}`, style: `--f:${(f * 100).toFixed(1)}%`, role: "img",
        "aria-label": `${report.score} of ${report.max} points; the pass mark is ${report.pass_mark}` },
        el("div", {}, el("b", {}, report.score), el("span", { class: "muted" }, `of ${report.max}`),
          el("span", { class: `mock-ring-pill${report.passed ? " ok" : ""}` }, report.passed ? "passed" : "not yet"))),
      el("div", { class: "mock-last-main" },
        el("a", { class: "back", href: "#mock" }, "← Mock tests"),
        el("span", { class: "page-kicker" }, `JLPT ${test.level} mock test`,
          Object.keys(report.elapsed_ms || {}).length ? ` · ${Math.round(Object.values(report.elapsed_ms).reduce((a, b) => a + b, 0) / 60000)} minutes` : ""),
        el("h1", { id: "mock-result-h" }, headline),
        el("p", { class: "muted" }, `Pass mark ${report.pass_mark} · ${report.correct} of ${report.total} questions right`)),
      el("div", { class: "mock-result-sections" }, report.sections.map((s, i) => el("div", { class: "mock-section" },
        el("div", { class: "mock-section-head" },
          el("span", {}, el("span", { lang: "ja" }, s.title.replace(/（.*?）/, "")),
            el("span", { class: "muted" }, ` ${MOCK_SECTION_EN[s.title] || (s.key === "language" ? "language" : "language and reading")}`)),
          el("span", { class: "muted" }, `${s.score} of ${s.max}`)),
        el("div", { class: "mock-meter" },
          el("i", { class: "grows", style: `width:${s.score / s.max * 100}%;animation-delay:${250 + i * 80}ms` }),
          el("span", { class: "mock-min", style: `left:${s.minimum / s.max * 100}%`, title: `minimum ${s.minimum}` })),
        el("span", { class: `mock-section-note${s.met_minimum ? "" : " bad"}` }, `minimum ${s.minimum} ${s.met_minimum ? "✓" : "✗"}`))))),
    el("div", { class: "lesson-page-layout" },
      el("section", { class: "lesson-part lesson-page-main mock-answers-card", "aria-labelledby": "mock-answers-h" },
        el("div", { class: "lesson-part-head" }, el("h2", { id: "mock-answers-h" }, "Your answers"),
          el("div", { class: "segmented", role: "group", "aria-label": "Show" }, filterBtns)),
        el("div", { class: "reading-page no-furigana" }, list)),
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "mock-kinds-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "mock-kinds-h" }, "By kind of question"), el("span", { class: "muted" }, "weakest first")),
          kinds.map((k, i) => el("div", { class: "missed-kind" },
            el("div", { class: "missed-kind-head" }, el("span", {}, el("span", { lang: "ja" }, MOCK_GROUPS[k.g][0]), ` ${MOCK_GROUPS[k.g][1]}`),
              el("span", { class: "muted" }, `${k.correct} of ${k.total}`)),
            el("div", { class: `missed-kind-bar${k.correct / k.total < .75 ? " weak" : ""}` },
              el("i", { class: "grows", style: `width:${k.total ? k.correct / k.total * 100 : 0}%;animation-delay:${350 + i * 30}ms` })))),
          Object.keys(report.elapsed_ms || {}).length ? el("p", { class: "muted" }, "Time used: ",
            test.parts.filter(p => report.elapsed_ms[p.key] != null).map(p =>
              `${p.title} ${mmss(report.elapsed_ms[p.key])}${p.minutes ? ` of ${p.minutes}:00` : ""}`).join(" · ")) : ""),
        el("section", { class: "lesson-part lesson-side-card mock-next", "aria-label": "Next" },
          missedRL ? el("a", { class: "btn", href: "#missed" },
            `Try the ${missedRL} missed reading and listening question${missedRL > 1 ? "s" : ""} again`) : "",
          addMissed,
          el("button", { class: "btn btn-primary", type: "button", onclick: e => startMock(body, test.level, e.currentTarget) },
            `Take another ${test.level} test`))))));
  window.scrollTo(0, 0);
}

/* ================= quiz ================= */

const QUIZ_TYPES = {
  reading: ["漢字読み", "Kanji reading"],
  writing: ["表記", "Spelling"],
  meaning: ["語彙", "Vocabulary"],
  particle: ["文法", "Particles"],
  listening: ["聴解", "Listening"],
  kanji_meaning: ["漢字の意味", "Kanji meaning"],
  kanji_pick: ["漢字を選ぶ", "Pick the kanji"],
  kanji_word: ["漢字語の読み", "Kanji word reading"],
};
const KANJI_QUIZ_TYPES = ["kanji_meaning", "kanji_pick", "kanji_word"];
// The kinds of question in three groups, with the names the set-up page uses for them.
const QUIZ_GROUPS = [
  ["Words", [["reading", "Readings"], ["writing", "Spelling"], ["meaning", "Meanings"]]],
  ["Grammar", [["particle", "Particles"], ["listening", "Listening"]]],
  ["Kanji", [["kanji_meaning", "Meaning of a kanji"], ["kanji_pick", "Pick the kanji"], ["kanji_word", "Read a kanji word"]]],
];
const QUIZ_COUNTS = [10, 15, 20, 30];
const QUIZ_SECONDS = 24;  // a question, on average: 15 questions take about 6 minutes
const KANJI_SOURCES = { studied: "your kanji", N5: "the N5 list", N4: "the N4 list", N3: "the N3 list", N2: "the N2 list",
  N1: "the N1 list", lessons: "your lessons" };

// A ready-made quiz (from the Practice page) or one kind of question (the weakest, from the progress
// page), or the level of a mock test, to start as soon as its page opens.
let quizLaunch = null;
let mockLaunch = null;

// "lessons 4 to 6", "lesson 2", "lessons 1, 3 and 5"; with the level in front when asked ("N5 lessons 4 to 6").
function lessonRange(list, withLevel = false) {
  if (!list.length) return "no lessons";
  const levels = [...new Set(list.map(l => l.level))];
  if (levels.length > 1) return `${list.length} lessons`;
  const nums = list.map(l => l.number).sort((a, b) => a - b);
  const run = nums.every((n, i) => !i || n === nums[i - 1] + 1);
  const words = nums.length === 1 ? `lesson ${nums[0]}`
    : run && nums.length > 2 ? `lessons ${nums[0]} to ${nums.at(-1)}`
    : nums.length <= 4 ? `lessons ${nums.slice(0, -1).join(", ")} and ${nums.at(-1)}`
    : `${nums.length} lessons`;
  return withLevel ? `${levels[0]} ${words}` : words;
}

const FEW = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

// The quizzes offered ready-made: the last three lessons studied, everything studied at the learner's
// level, and the saved words.
function quizPresets(opts) {
  const studied = opts.lessons.filter(l => l.status !== "new");
  const level = learnerLevel(opts.lessons);
  const recent = studied.slice(-3);
  const ofLevel = studied.filter(l => l.level === level);
  const presets = [];
  if (recent.length) {
    presets.push({ key: "recent", title: ["Your last lesson", "Your last two lessons", "Your last three lessons"][recent.length - 1],
      sub: capital(lessonRange(recent)), lessons: recent.map(l => l.id), include_saved: false, count: 15 });
  }
  if (ofLevel.length && ofLevel.map(l => l.id).join() !== recent.map(l => l.id).join()) {
    presets.push({ key: "level", title: `All of ${level} so far`, sub: capital(lessonRange(ofLevel)),
      lessons: ofLevel.map(l => l.id), include_saved: false, count: 20 });
  }
  if (opts.saved_words) {
    presets.push({ key: "saved", title: "My saved words", sub: `${opts.saved_words} word${opts.saved_words === 1 ? "" : "s"} you saved`,
      lessons: [], include_saved: true, count: 15 });
  }
  return presets;
}

async function renderQuiz() {
  const body = $("#quiz-body");
  const opts = await api.get("/api/quiz/options");
  body.classList.add("bare");  // the set-up sits on the page; the questions on their panel
  const presets = quizPresets(opts);
  const byId = Object.fromEntries(opts.lessons.map(l => [l.id, l]));
  const saved = prefs.get("quiz", null);
  const settings = {
    source: presets[0]?.key || "custom", lessons: opts.lessons.slice(0, 2).map(l => l.id), include_saved: false, count: 15,
    types: QUIZ_GROUPS.flatMap(([, kinds]) => kinds.map(([t]) => t)).filter(t => t !== "listening"),
    ...(saved || {}),
  };
  if (saved && !saved.source) settings.source = "custom";  // settings saved before the ready-made quizzes
  if (!settings.typesVersion) {  // settings saved before kanji questions existed: switch them on once
    settings.types = [...new Set([...settings.types, ...KANJI_QUIZ_TYPES])];
    settings.typesVersion = 2;
  }
  settings.kanji_source ||= opts.studied_kanji >= 4 ? "studied" : "N5";
  if (!QUIZ_COUNTS.includes(settings.count)) settings.count = 15;
  const launch = quizLaunch;
  quizLaunch = null;
  if (launch?.key) Object.assign(settings, { source: launch.key, lessons: launch.lessons, include_saved: launch.include_saved, count: launch.count });
  const ownTypes = settings.types;  // a quiz on one skill leaves the kinds the learner picked saved as they were
  if (launch?.types) settings.types = launch.types;
  const preset = () => presets.find(p => p.key === settings.source);
  if (settings.source !== "custom" && !preset()) settings.source = "custom";  // e.g. the saved words, all removed since
  // A ready-made quiz follows the learner: "your last three lessons" are the three studied last, today.
  const lessonsNow = () => preset() ? preset().lessons : settings.lessons.filter(id => byId[id]);
  const savedNow = () => preset() ? preset().include_saved || (settings.source !== "saved" && settings.include_saved && opts.saved_words > 0)
    : settings.include_saved && opts.saved_words > 0;

  // ----- 1. what to practise: a ready-made choice, or lessons picked one by one -----
  const sourceButtons = presets.map(p => el("button", { type: "button", class: "quiz-source",
    onclick: () => { settings.source = p.key; settings.count = p.count; refresh(); } },
    el("b", {}, p.title.replace(/^Your /, "").replace(/^./, c => c.toUpperCase())), el("span", { class: "muted" }, p.sub)));
  const chip = (value, label, checked) =>
    el("label", { class: "chip" }, el("input", { type: "checkbox", value, checked }), label);
  const lessonChips = opts.lessons.map(l =>
    chip(l.id, `${l.number}. ${l.title}${l.status === "done" ? " ✓" : ""}`, lessonsNow().includes(l.id)));
  // One level's lessons at a time; lessonChips keeps the flat list, so ticks on other levels still count.
  const lessonLevels = [...new Set(opts.lessons.map(l => l.level))];
  let pickLevel = shownLevel.quiz ||= learnerLevel(opts.lessons);
  const chipsOf = level => lessonChips.filter((_, i) => opts.lessons[i].level === level);
  const ticked = () => lessonChips.map(c => c.querySelector("input")).filter(i => i.checked).map(i => i.value);
  const lessonGroup = el("div", { class: "chips" });
  const lessonTabs = el("div", { class: "segmented level-tabs", role: "group", "aria-label": "JLPT level" });
  const showLessons = () => {
    lessonGroup.replaceChildren(...chipsOf(pickLevel));
    lessonTabs.replaceChildren(...lessonLevels.map(level => {
      const n = chipsOf(level).filter(c => c.querySelector("input").checked).length;
      return el("button", { type: "button", class: level === pickLevel ? "active" : "", "aria-pressed": String(level === pickLevel),
        onclick: () => { pickLevel = shownLevel.quiz = level; showLessons(); } },
        level, n ? el("span", { class: "tab-count" }, n) : "");
    }));
  };
  // Picking lessons by hand makes it a quiz of those lessons.
  const toCustom = () => {
    if (settings.source !== "custom") settings.include_saved = savedNow() && settings.source !== "saved";
    settings.source = "custom";
    settings.lessons = ticked();
  };
  const tickAll = on => { chipsOf(pickLevel).forEach(c => { c.querySelector("input").checked = on; }); toCustom(); showLessons(); refresh(); };
  lessonChips.forEach(c => c.querySelector("input").addEventListener("change", () => { toCustom(); showLessons(); refresh(); }));
  const picker = el("div", { class: "quiz-picker", hidden: true },
    el("div", { class: "field-label" }, "Lessons",
      el("span", { class: "field-tools" }, lessonTabs,
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => tickAll(true) }, "All"),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => tickAll(false) }, "None"))),
    lessonGroup);
  const chosenLine = el("span", {});
  const changeLessons = el("button", { class: "btn btn-ghost", type: "button", "aria-expanded": "false",
    onclick: () => {
      picker.hidden = !picker.hidden;
      changeLessons.setAttribute("aria-expanded", String(!picker.hidden));
      changeLessons.textContent = picker.hidden ? "Change lessons" : "Done";
      if (!picker.hidden) { showLessons(); unfold(picker); }
    } }, "Change lessons");

  // ----- 2. kinds of question -----
  const groups = QUIZ_GROUPS.filter(([name]) => name !== "Kanji" || opts.kanji_available);
  const kindButtons = [];
  const kanjiPick = el("div", { class: "segmented quiz-kanji-source", hidden: true },
    Object.entries(KANJI_SOURCES).map(([value, label]) => el("button", { type: "button", "data-value": value,
      disabled: value === "studied" && !opts.studied_kanji,
      onclick: () => { settings.kanji_source = value; refresh(); } },
      value === "studied" ? `My kanji (${opts.studied_kanji})` : value === "lessons" ? "From lessons" : `${value} list`)));
  const kanjiLink = el("button", { class: "btn btn-ghost quiz-which", type: "button", "aria-expanded": "false",
    onclick: () => {
      kanjiPick.hidden = !kanjiPick.hidden;
      kanjiLink.setAttribute("aria-expanded", String(!kanjiPick.hidden));
      if (!kanjiPick.hidden) unfold(kanjiPick);
    } });
  const kindRows = groups.map(([name, kinds]) => el("div", { class: "quiz-kind-row" },
    el("span", { class: "quiz-kind-group" }, name),
    kinds.map(([t, label]) => {
      const b = el("button", { type: "button", class: "quiz-kind", "data-type": t,
        onclick: () => {
          settings.types = settings.types.includes(t) ? settings.types.filter(x => x !== t) : [...settings.types, t];
          refresh();
        } }, el("span", { class: "quiz-tick", "aria-hidden": "true" }, "✓"), label,
        QUIZ_TYPES[t] && name !== "Kanji" ? el("span", { lang: "ja", class: "muted" }, ` ${QUIZ_TYPES[t][0]}`) : "");
      kindButtons.push(b);
      return b;
    }),
    name === "Kanji" ? kanjiLink : ""));

  // ----- 3. how many -----
  const counts = QUIZ_COUNTS.map(n => el("button", { type: "button", role: "radio", "data-n": n,
    onclick: () => { settings.count = n; refresh(); } }, String(n)));
  const countGroup = el("div", { class: "quiz-counts", role: "radiogroup", "aria-label": "Number of questions" }, counts);
  countGroup.addEventListener("keydown", e => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (QUIZ_COUNTS.indexOf(settings.count) + step + QUIZ_COUNTS.length) % QUIZ_COUNTS.length;
    settings.count = QUIZ_COUNTS[i];
    refresh();
    counts[i].focus();
  });

  // ----- the summary beside it -----
  const facts = el("dl", { class: "quiz-facts" });
  const savedBox = el("input", { type: "checkbox", onchange: () => { settings.include_saved = savedBox.checked; refresh(); } });
  const savedRow = el("label", { class: "toggle quiz-saved" }, savedBox, ` Include my saved words (${opts.saved_words})`);
  const error = el("p", { class: "feedback bad", role: "alert" });
  const last = opts.recent[0];
  const about = () => settings.source === "saved" ? "Your saved words"
    : `${capital(lessonRange(lessonsNow().map(id => byId[id]), true))}${savedNow() ? " and your saved words" : ""}`;

  function refresh() {
    const lessonsChosen = lessonsNow().map(id => byId[id]);
    sourceButtons.forEach((b, i) => {
      const on = presets[i].key === settings.source;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    chosenLine.replaceChildren(settings.source === "saved"
      ? el("span", {}, el("span", { class: "muted" }, "Words: "), `the ${opts.saved_words} you saved`)
      : el("span", {}, el("span", { class: "muted" }, "Lessons: "), !lessonsChosen.length ? "none yet"
        : lessonsChosen.length <= 3 ? lessonsChosen.map(l => `${l.number} · ${l.title}`).join(", ")
        : capital(lessonRange(lessonsChosen, true))));
    if (settings.source !== "custom") lessonChips.forEach(c => { const i = c.querySelector("input"); i.checked = lessonsNow().includes(i.value); });
    kindButtons.forEach(b => {
      const on = settings.types.includes(b.dataset.type);
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    kanjiLink.textContent = `Which kanji: ${KANJI_SOURCES[settings.kanji_source]}`;
    kanjiPick.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.value === settings.kanji_source));
    counts.forEach(b => {
      const on = Number(b.dataset.n) === settings.count;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    const kinds = QUIZ_GROUPS.flatMap(([, ks]) => ks).filter(([t]) => settings.types.includes(t) && kindButtons.some(b => b.dataset.type === t))
      .map(([, label], i) => i ? label.toLowerCase() : label);
    const minutes = Math.max(1, Math.round(settings.count * QUIZ_SECONDS / 60));
    facts.replaceChildren(
      el("dt", {}, "Questions"), el("dd", {}, String(settings.count)),
      el("dt", {}, "From"), el("dd", {}, about()),
      el("dt", {}, "Kinds"), el("dd", {}, kinds.join(", ") || "none yet"),
      el("dt", {}, "Time"), el("dd", {}, `About ${minutes} minute${minutes === 1 ? "" : "s"}`));
    savedRow.hidden = settings.source === "saved" || !opts.saved_words;
    savedBox.checked = savedNow();
    error.textContent = "";
  }

  body.replaceChildren(
    pageHead("小テスト", "Set up a quiz", "Three choices, then start. Every question comes from checked lessons and dictionaries, never from the AI."),
    el("div", { class: "quiz-setup" },
      el("div", { class: "quiz-steps" },
        el("section", { class: "quiz-step", "aria-labelledby": "q-what" },
          el("h2", { id: "q-what" }, el("span", { class: "quiz-step-num" }, "1"), "What to practise"),
          sourceButtons.length ? el("div", { class: "quiz-sources" }, sourceButtons) : "",
          el("div", { class: "quiz-chosen" }, chosenLine, changeLessons),
          picker),
        el("section", { class: "quiz-step", "aria-labelledby": "q-kinds" },
          el("h2", { id: "q-kinds" }, el("span", { class: "quiz-step-num" }, "2"), "Kinds of question"),
          el("div", { class: "quiz-kinds" }, kindRows),
          opts.kanji_available ? kanjiPick : ""),
        el("section", { class: "quiz-step", "aria-labelledby": "q-many" },
          el("h2", { id: "q-many" }, el("span", { class: "quiz-step-num" }, "3"), "How many"),
          countGroup)),
      el("aside", { class: "quiz-summary", "aria-labelledby": "q-yours" },
        el("h2", { id: "q-yours" }, "Your quiz"),
        facts,
        savedRow,
        error,
        el("button", { class: "btn btn-primary quiz-start", type: "button", onclick: start }, "Start the quiz"),
        last ? el("p", { class: "muted" }, `Last time: ${last.correct} of ${last.total}${last.about ? ` on ${last.about.replace(/^./, c => c.toLowerCase())}` : ""}, on ${storyDate(last.created_at, { day: "numeric", month: "long" })}.`) : "")),
  );
  refresh();
  if (launch) start();

  async function start() {
    const lessonIds = lessonsNow();
    const include = savedNow();
    const types = settings.types.filter(t => kindButtons.some(b => b.dataset.type === t));
    if (!types.length) { error.textContent = "Pick at least one kind of question."; return; }
    if (!lessonIds.length && !include) { error.textContent = "Pick at least one lesson."; return; }
    if (settings.source === "custom") settings.lessons = lessonIds;
    if (!launch?.lesson) prefs.set("quiz", launch?.types ? { ...settings, types: ownTypes } : settings);
    try {
      const { questions } = await api.post("/api/quiz/new", { lessons: lessonIds, include_saved: include, count: settings.count,
        types, kanji_source: settings.kanji_source });
      runQuiz(body, questions, about().slice(0, 80), launch?.lesson);
    } catch (err) {
      error.textContent = err.message;
    }
  }
}

// What a question asked, small: the word, sentence or meaning it showed.
function quizAsked(q) {
  if (q.type === "reading" || q.type === "kanji_word") return el("span", { lang: "ja" }, q.prompt.word);
  if (q.type === "kanji_meaning") return el("span", { lang: "ja" }, q.prompt.kanji);
  if (q.type === "kanji_pick") return el("span", {}, `“${q.prompt.meaning}”`);
  if (q.type === "writing") return el("span", { lang: "ja" }, q.prompt.reading);
  if (q.type === "meaning" || q.type === "particle") return richEl("span", { class: "jp-line", lang: "ja" }, q.prompt.segments);
  return richEl("span", { class: "jp-line", lang: "ja" }, q.item.segments);  // listening: the sentence that was spoken
}

// A quiz's questions as lanterns on a cord, two cords from 16 up: an ember for the one being asked,
// lit by a right answer, and out with a cross on it after a miss.
function quizCord(total) {
  const lamps = Array.from({ length: total }, () => lantern(""));
  const cells = lamps.map((lamp, n) => el("span", { class: "lan-cell", title: `Question ${n + 1}` }, lamp.node));
  const node = el("div", { class: "quiz-cord", role: "img" }, ropesOf(cells, 15).map(part => lanternRope(part)));
  return {
    node, lamps,
    say(results) { node.setAttribute("aria-label", `${results.filter(r => r.ok).length} right of ${results.length} answered, ${total} questions in all`); },
    turn(n) { lamps[n].light(1, 700); },
    mark(n, ok) {
      cells[n].title = `Question ${n + 1}: ${ok ? "right" : "missed"}`;
      if (ok) return lamps[n].light(2);
      lamps[n].light(0, 700);
      const cross = svg("g", { class: "lan-miss" }, ["M34 43L66 75", "M66 43L34 75"].map(d => svg("path", { pathLength: 1, d })));
      lamps[n].node.querySelector("svg").append(cross);
      if (motionOK()) cross.childNodes.forEach((p, i) => anim(p, [{ strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: .9, opacity: 1, offset: .1 }, { strokeDashoffset: 0, opacity: 1 }],
        { duration: 240, delay: 380 + i * 200 }));
    },
    // Every answer right: they all burn at their brightest, one after another.
    full() { lightUp(lamps, lamp => lamp, () => 3); },
  };
}

// A quiz on the page: its cord of lanterns along the top, the question in a card, its choices marked
// as soon as one is picked (the answer outlined a moment after a wrong pick) and why folding open
// under them; beside it the kinds in this quiz.
// `lesson` ({id, title}): the lesson page's quick check, which finishes the lesson at 80% or more.
function runQuiz(body, questions, about = null, lesson = null) {
  body.classList.add("bare");
  const results = [];
  const startedAt = Date.now();
  let index = 0;
  prefetchSpeech(questions.filter(q => q.type === "listening").map(q => q.prompt.audio));

  const count = el("span", { class: "muted" });
  const card = el("section", { class: "lesson-part quiz-run-card", "aria-label": "The question" });
  const cord = quizCord(questions.length);
  const kinds = Object.entries(questions.reduce((m, q) => ({ ...m, [q.type]: (m[q.type] || 0) + 1 }), {}));
  const quit = () => { if (!results.length || confirm("Stop this quiz? Your answers so far won't be saved.")) route(); };

  body.replaceChildren(el("div", { class: "quiz-run" },
    el("header", { class: "quiz-run-head" },
      el("div", { class: "quiz-run-title" },
        el("div", { class: "quiz-run-line" },
          el("span", {}, el("b", {}, lesson ? "Quick check" : "Quiz"), about ? el("span", { class: "muted" }, ` · ${about}`) : ""),
          count)),
      el("button", { class: "btn btn-ghost", type: "button", onclick: quit }, "Stop")),
    cord.node,
    el("div", { class: "lesson-page-layout" },
      card,
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "quiz-kinds-h" },
          el("h2", { id: "quiz-kinds-h" }, "In this quiz"),
          kinds.map(([t, n]) => el("div", { class: "quiz-kind-count" }, el("span", {}, QUIZ_TYPES[t][1]), el("span", { class: "muted" }, n)))),
        el("p", { class: "hint" }, "Keys: 1 to 4 to answer, Enter for the next question.")))));

  function tally() {
    count.textContent = `Question ${index + 1} of ${questions.length}${results.length ? ` · ${results.filter(r => r.ok).length} right` : ""}`;
    cord.say(results);
  }

  function show() {
    cleanups.forEach(fn => fn());
    cleanups = [];
    if (index >= questions.length) return finish();
    const q = questions[index];
    const [jp, en] = QUIZ_TYPES[q.type];
    const jpChoices = ["reading", "writing", "particle", "kanji_pick", "kanji_word"].includes(q.type);
    let answered = false;
    tally();
    cord.turn(index);

    const prompt = [];
    if (q.type === "reading" || q.type === "kanji_word") prompt.push(el("div", { class: "quiz-word", lang: "ja" }, q.prompt.word));
    if (q.type === "kanji_meaning") prompt.push(el("div", { class: "quiz-word quiz-kanji", lang: "ja" }, q.prompt.kanji));
    if (q.type === "kanji_pick") prompt.push(el("div", { class: "quiz-meaning" }, `“${q.prompt.meaning}”`));
    if (q.type === "writing") prompt.push(el("div", { class: "quiz-word", lang: "ja" }, q.prompt.reading));
    if (q.type === "meaning") prompt.push(richEl("div", { class: "quiz-word", lang: "ja" }, q.prompt.segments));
    if (q.type === "particle") {
      prompt.push(richEl("div", { class: "quiz-sentence", lang: "ja" }, q.prompt.segments));
      prompt.push(el("div", { class: "quiz-hint" }, `“${q.prompt.hint}”`));
    }
    const reveal = el("div");
    if (q.type === "listening") {
      if (hasVoice()) {
        prompt.push(el("button", { class: "play-big", type: "button", "aria-label": "Play the sentence",
          onclick: () => speak(q.prompt.audio) }, icon("sound")));
        prompt.push(el("div", { class: "quiz-hint" }, "Press the button or Space to listen again"));
        later(() => speak(q.prompt.audio), 300);
      } else {
        prompt.push(el("p", { class: "feedback bad" }, "No Japanese voice found in this browser, so here's the text instead:"));
        prompt.push(richEl("div", { class: "quiz-sentence", lang: "ja" }, q.item.segments));
      }
    }

    const verdict = el("p", { class: "quiz-why-text" });
    const next = el("button", { class: "btn btn-primary", type: "button", onclick: () => { index++; show(); } },
      index + 1 < questions.length ? "Next →" : "See results");
    const why = el("div", { class: "quiz-why" }, el("div", {}, el("div", { class: "quiz-why-body" }, verdict, next)));
    const buttons = q.choices.map((c, n) =>
      el("button", { class: `quiz-choice${jpChoices ? " jp" : ""}${q.type === "kanji_pick" ? " big" : ""}`, type: "button", lang: jpChoices ? "ja" : null,
        onclick: () => choose(n) }, el("span", { class: "key" }, n + 1), el("span", { class: "quiz-choice-text" }, c),
        el("span", { class: "quiz-choice-note", lang: "en" })));

    function choose(n) {
      if (answered) return;
      answered = true;
      const ok = n === q.answer;
      results.push({ q, ok, picked: q.choices[n] });
      buttons.forEach((b, i) => {
        b.disabled = true;
        if (i === q.answer) { b.classList.add("ok"); b.lastChild.textContent = ok ? "" : "the answer"; }  // a right pick gets its seal instead
        else if (i === n) { b.classList.add("bad"); b.lastChild.textContent = "yours"; }
      });
      verdict.replaceChildren(el("b", { class: ok ? "ok" : "warn" }, ok ? "Right." : "Not quite."), " ", q.explain);
      why.classList.add("open");
      if (q.type === "listening" && hasVoice()) reveal.replaceChildren(richEl("div", { class: "quiz-sentence", lang: "ja" }, q.item.segments));
      if (q.type !== "listening") speak(q.item.example || q.item.reading || q.item.word || "");
      tally();
      cord.mark(index, ok);
      next.focus({ preventScroll: true });
    }

    addKeyHandler(e => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      const n = Number(e.key) - 1;
      if (!answered && n >= 0 && n < buttons.length) choose(n);
      else if (answered && e.key === "Enter" && e.target !== next) { e.preventDefault(); next.click(); }
      else if (e.key === " " && q.type === "listening") { e.preventDefault(); speak(q.prompt.audio); }
    });

    const inner = el("div", { class: "quiz-run-q" },
      el("span", { class: "quiz-run-kind" }, el("span", { lang: "ja" }, jp), ` · ${en}`),
      el("p", { class: "quiz-instruction" }, q.prompt.instruction),
      ...prompt,
      reveal,
      el("div", { class: "quiz-choices" }, buttons),
      why);
    card.replaceChildren(inner);
    if (index) anim(inner, motionOK() ? [{ opacity: 0, transform: "translateX(8px)" }, { opacity: 1, transform: "none" }]
      : [{ opacity: 0 }, { opacity: 1 }], { duration: motionOK() ? 420 : 160 });
  }

  async function finish() {
    const summary = await api.post("/api/quiz/results", { results: results.map(r => ({ type: r.q.type, correct: r.ok })), about });
    const pct = Math.round(summary.correct / summary.total * 100);
    const minutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
    const misses = results.filter(r => !r.ok);
    const missedWords = misses.filter(r => r.q.item.word).map(r => r.q.item);
    const uniqueMissed = [...new Map(missedWords.map(w => [w.word, w])).values()];
    // Kanji meaning / pick questions: offer the kanji itself for the reviews.
    const missedKanji = [...new Set(misses.filter(r => r.q.item.kanji && !r.q.item.word).map(r => r.q.item.kanji))];
    const missedCount = uniqueMissed.length + missedKanji.length;
    const items = `${missedCount} missed item${missedCount === 1 ? "" : "s"}`;
    let addBtn = null;
    if (missedCount) {
      // "Add … to reviews" turns into "Added ✓" in place, as on a word's page
      addBtn = el("button", { class: "btn btn-primary reviews-btn", type: "button", "aria-label": `Add ${items} to reviews` },
        el("span", { class: "reviews-add", "aria-hidden": "true" }, `Add ${items} to reviews`),
        el("span", { class: "reviews-in", "aria-hidden": "true" }, "Added ✓"));
      addBtn.addEventListener("click", async () => {
        addBtn.disabled = true;
        try {
          const res = await api.post("/api/quiz/add-missed", {
            words: uniqueMissed.map(w => ({ word: w.word, reading: w.reading, meaning: w.meaning })),
            kanji: missedKanji,
          });
          addBtn.lastChild.textContent = res.added ? `Added ${res.added} ✓` : "Already in your reviews ✓";
          addBtn.setAttribute("aria-label", addBtn.lastChild.textContent);
          addBtn.classList.replace("btn-primary", "added");
          refreshBadge();
        } catch (err) {
          addBtn.disabled = false;
          showError(err);
        }
      });
    }

    let lessonNote = null;
    if (lesson && pct >= 80) {
      const res = await api.post(`/api/lessons/${lesson.id}/complete`, {});
      refreshBadge();
      lessonNote = el("p", { class: "feedback ok" }, `${lesson.title} is done ✓`,
        res.words_added ? ` · ${res.words_added} words added to your reviews` : "");
    } else if (lesson) {
      lessonNote = el("p", { class: "muted" }, `80% or more finishes ${lesson.title}. Read it again, then try once more.`);
    }
    const byType = Object.entries(summary.by_type).map(([t, [c, n]]) => ({ t, c, n })).sort((a, b) => b.c / b.n - a.c / a.n);
    const weakest = byType.filter(k => k.c < k.n).at(-1);
    const headline = pct >= 80 ? `Good work: ${pct}%` : pct >= 50 ? `Getting there: ${pct}%` : `Keep going: ${pct}%`;
    const left = misses.length;

    body.replaceChildren(el("div", { class: "quiz-report" },
      el("section", { class: "mock-last mock-result", "aria-labelledby": "quiz-result-h" },
        cord.node,
        ensoScore(summary.correct, summary.total, `of ${summary.total} right`, pct >= 80 ? "良" : null),
        el("div", { class: "mock-last-main" },
          el("span", { class: "page-kicker" }, [lesson ? `Quick check · ${lesson.title}` : "Quiz", lesson ? null : about,
            `${minutes} minute${minutes === 1 ? "" : "s"}`].filter(Boolean).join(" · ")),
          el("h1", { id: "quiz-result-h" }, headline),
          el("p", { class: "muted" }, left
            ? `${capital(FEW[left] || String(left))} to go over, below.${missedCount ? " They can go into your reviews so they come back." : ""}`
            : "Every answer right.")),
        el("div", { class: "mock-result-sections" }, byType.map(({ t, c, n }, i) => el("div", { class: "mock-section" },
          el("div", { class: "mock-section-head" }, el("span", {}, QUIZ_TYPES[t][1]), el("span", { class: "muted" }, `${c} of ${n}`)),
          el("div", { class: "mock-meter" }, el("i", { class: "grows", style: `width:${c / n * 100}%;animation-delay:${250 + i * 80}ms` })))))),
      lessonNote,
      el("div", { class: "lesson-page-layout" },
        el("section", { class: "lesson-part lesson-page-main", "aria-labelledby": "quiz-misses-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "quiz-misses-h" }, left ? "Your misses" : "No misses"), addBtn),
          left ? el("div", { class: "quiz-misses" }, misses.map(r => el("div", { class: "quiz-miss" },
            el("span", { class: "muted quiz-miss-kind" }, QUIZ_TYPES[r.q.type][1]),
            el("div", { class: "quiz-miss-body" },
              el("div", { class: "quiz-miss-q" }, quizAsked(r.q)),
              el("span", { class: "quiz-miss-answer" }, "The answer: ", el("b", {}, r.q.choices[r.q.answer]), " · you chose ", r.picked),
              el("span", { class: "muted" }, r.q.explain)))))
            : el("p", { class: "muted" }, "Nothing to go over. A bigger quiz, or a new kind of question, makes the next one count.")),
        el("aside", { class: "lesson-page-side" },
          el("section", { class: "lesson-part lesson-side-card quiz-next", "aria-label": "Next" },
            lesson ? el("a", { class: "btn btn-primary", href: `#lessons/${lesson.id}` }, `Back to ${lesson.title}`) : "",
            el("button", { class: `btn${lesson ? "" : " btn-primary"}`, type: "button", onclick: () => route() }, "New quiz")),
          weakest ? el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "quiz-weak-h" },
            el("h2", { id: "quiz-weak-h" }, "Worth another look"),
            el("p", { class: "muted" }, `${QUIZ_TYPES[weakest.t][1]} went ${weakest.c} of ${weakest.n} here.`),
            el("button", { class: "link-btn", type: "button", onclick: () => { quizLaunch = { types: [weakest.t] }; route(); } },
              `A quiz on ${QUIZ_TYPES[weakest.t][1].toLowerCase()} only →`)) : ""))));
    window.scrollTo(0, 0);
    if (!left) cord.full();
  }

  letDown(cord.node.children);
  show();
}
