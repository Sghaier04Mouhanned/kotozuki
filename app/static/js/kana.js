"use strict";

// Kotozuki's page, part 4 of 13: learning kana and the kana chart. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= learn ================= */

/* ================= kana chart ================= */

// #learn is the chart of every kana; #learn/<script>/<set> studies one set (any set, any time;
// "next" is the first one not learned yet). The chart sits on the page; a set is studied on a panel.
async function renderLearn() {
  const [script, groupId] = (routeArg || "").split("/");
  if (groupId && SCRIPT_LABEL[script]) {
    const data = await api.get(`/api/kana/groups?script=${script}`);
    const id = groupId === "next" ? data.next_group : groupId;
    const index = data.groups.findIndex(g => g.id === id);
    if (index !== -1) {
      prefs.set("script.learn", script);
      learnOnPanel(true);
      return studyStep($("#learn-body"), script, data.groups[index],
        `${SCRIPT_LABEL[script]} · set ${index + 1} of ${data.groups.length}`, data.groups);
    }
  }
  learnOnPanel(false);
  syncToggles();
  return renderKanaChart(getScript("learn"));
}

// Studying, checking or practising a set: on a panel, without the page's heading and script switch.
function learnOnPanel(on) {
  $("#learn-top").hidden = on;
  $("#learn-panel").classList.toggle("bare", !on);
}

const KANA_BLOCKS = [
  { title: "Basic", note: "the 46 sounds", ids: ["a", "ka", "sa", "ta", "na", "ha", "ma", "ya", "ra", "wa"], cols: ["a", "i", "u", "e", "o"] },
  { title: "Voiced", note: "ga za da ba pa", ids: ["ga", "za", "da", "ba", "pa"], cols: ["a", "i", "u", "e", "o"] },
  { title: "Combos", note: "a kana + small ゃ ゅ ょ", ids: ["y1", "y2", "y3"], cols: ["ya", "yu", "yo"] },
];
const STATUS_NAME = { locked: "Not learned", learning: "Learning", known: "Known", mastered: "Mastered" };

// A set's rows in the chart: [head, one item or null per column]. Columns are the vowels
// (a i u e o), ん gets a row of its own, combos make a row per first kana (きゃ きゅ きょ).
function kanaRows(group, cols) {
  if (cols.length === 3) {
    const rows = new Map();
    for (const item of group.items) {
      const head = [...item.kana][0];
      if (!rows.has(head)) rows.set(head, [null, null, null]);
      rows.get(head)[cols.indexOf(`y${item.romaji.slice(-1)}`)] = item;
    }
    return [...rows];
  }
  const row = [null, null, null, null, null];
  const rows = [[group.items[0].kana, row]];
  for (const item of group.items) {
    if (item.romaji === "n") rows.push([item.kana, [item, null, null, null, null]]);
    else row[cols.indexOf(item.romaji.slice(-1))] = item;
  }
  return rows;
}

const kanaPercent = item => item.reviews ? Math.round(item.right / item.reviews * 100) : null;
// What takes a kana to its next stage (srs.status and srs.rights_to_known on the server).
const nextStage = item => item.status === "learning"
  ? item.to_known === 1 ? "One more right answer makes it Known." : "Two right answers in a row make it Known."
  : item.status === "known" ? "It becomes Mastered once it's right three times in a row and should last three weeks or more."
  : item.status === "mastered" ? "It rarely comes back now. A miss takes it back to Learning." : "";
// The kana you keep missing: answered at least twice, under 85% right.
const isWeakKana = item => item.reviews >= 2 && item.right / item.reviews < .85;

function whenDue(ts) {
  const hours = (ts - Date.now() / 1000) / 3600;
  if (hours <= 0) return "due now";
  if (hours < 1) return "next review in a few minutes";
  if (hours < 24) return `next review in ${Math.round(hours)} h`;
  const days = Math.round(hours / 24);
  return `next review in ${days} day${days === 1 ? "" : "s"}`;
}

// "The な row" for a row of kana, the set's own name otherwise (Vowels, G (dakuten)…).
const setTitle = group => / row$/.test(group.label) ? `The ${group.items[0].kana} row` : group.label;

// The chart coloured by how well each kana is known (the next set dashed, later ones dimmed), and
// beside it the set to learn next (or the kana or set chosen), this week's misses and writing.
async function renderKanaChart(script) {
  const body = $("#learn-body");
  const [data, stats] = await Promise.all([api.get(`/api/kana/groups?script=${script}`), api.get("/api/kana/stats")]);
  $("#learn-head").replaceChildren(pageHead("仮名", "Kana",
    "Learn a row at a time, in any order. Each kana you learn comes into your reviews."));
  for (const [s, label] of Object.entries(SCRIPT_LABEL)) {
    const st = stats.scripts[s];
    const studied = st.learning + st.known + st.mastered;
    $(`#learn-count-${s}`).textContent = `${studied}/${st.total}`;
    $(`#learn-count-${s}`).parentElement.title = `${studied} of the ${st.total} ${label} in your reviews`;
  }
  const groups = new Map(data.groups.map(g => [g.id, g]));
  const all = data.groups.flatMap(g => g.items.map(item => ({ ...item, script, group: g })));
  const byKana = new Map(all.map(i => [i.kana, i]));
  const learned = all.filter(i => i.status !== "locked");
  const count = st => all.filter(i => i.status === st).length;
  const due = learned.filter(i => i.due <= Date.now() / 1000).length;
  const tricky = learned.filter(i => i.missed_week).sort((a, b) => b.missed_week - a.missed_week).slice(0, 8);
  const writable = learned.filter(i => i.kana.length === 1);  // combos like きゃ are two kana already written
  const next = groups.get(data.next_group);
  const onPanel = run => { learnOnPanel(true); window.scrollTo(0, 0); run(); };
  const practise = (pool, mode = "type") => pool.length && onPanel(() => runPractice(body, pool, mode));

  // The card at the top of the side: the set to learn next, or the kana or set last chosen.
  const detail = el("section", { class: "kana-side-card kana-detail", "aria-live": "polite" });
  const cells = new Map();
  const choose = (cell, groupId) => {
    body.querySelectorAll(".chosen").forEach(n => n.classList.remove("chosen"));
    cell?.classList.add("chosen");
    if (groupId) body.querySelectorAll(`.kana-row[data-group="${groupId}"]`).forEach(r => r.classList.add("chosen"));
  };
  const reveal = () => {
    if (window.matchMedia("(max-width: 900px)").matches) detail.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  function showKana(item) {
    choose(cells.get(item.kana));
    speak(item.kana);
    const writing = el("div", { class: "kana-write" });
    const examples = el("div", { class: "kd-words" });
    const pct = kanaPercent(item);
    detail.classList.remove("next");
    detail.replaceChildren(
      el("div", { class: "kd-head" },
        el("span", { class: "kd-kana", lang: "ja" }, item.kana),
        el("div", { class: "kd-name" },
          el("span", { class: "kd-romaji" }, item.romaji),
          el("span", { class: `kana-status ${item.status}` }, STATUS_NAME[item.status])),
        speakButton(item.kana)),
      item.note ? el("p", { class: "note" }, item.note) : "",
      el("p", { class: "kd-record" }, item.status === "locked"
        ? `Not in your reviews yet. It's in the set “${item.group.label}”.`
        : item.reviews
          ? `Answered ${item.reviews} time${item.reviews === 1 ? "" : "s"}, ${pct}% right · ${whenDue(item.due)}`
          : `In your reviews · ${whenDue(item.due)}`),
      item.status === "locked" ? "" : el("p", { class: "note" }, nextStage(item)),
      writing,
      examples,
      el("div", { class: "btn-row" },
        el("a", { class: `btn${item.status === "locked" ? " btn-primary" : ""}`, href: `#learn/${script}/${item.group.id}` },
          item.status === "locked" ? "Learn its set" : "Study its set again"),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => showSet(item.group) }, "See the set")),
    );
    reveal();
    kanaStrokes(item.kana).then(found => {
      if (writing.isConnected) writing.replaceChildren(...kanaWritingGuide(item.kana, found));
    });
    api.get(`/api/kana/examples?script=${script}&kana=${encodeURIComponent(item.kana)}`).then(({ words }) => {
      if (!words.length || !examples.isConnected) return;
      examples.replaceChildren(el("div", { class: "kana-write-head" }, "In words"),
        el("ul", {}, words.map(w => el("li", {},
          el("a", { href: `#words/${w.id}`, lang: "ja" }, w.word),
          w.word !== w.reading ? el("span", { class: "muted", lang: "ja" }, w.reading) : "",
          el("span", { class: "kd-meaning" }, w.meaning.split(/[,;(]/)[0].trim()),
          speakButton(w.reading)))));
    }).catch(() => {});
  }

  function showSet(group, quiet) {
    choose(null, group.id);
    const items = all.filter(i => i.group === group);
    const studied = items.filter(i => i.status !== "locked");
    const knownHere = items.filter(i => i.status === "known" || i.status === "mastered").length;
    const title = setTitle(group);
    const word = el("p", { class: "kd-record" });
    detail.classList.toggle("next", !studied.length);
    detail.replaceChildren(
      el("span", { class: "kd-kicker" }, `${group === next ? "Next set" : "Set"} · ${items.length} kana`,
        studied.length ? "" : ` · about ${items.length + 1} minutes`),
      el("h2", { class: "kd-set" }, title),
      el("div", { class: "kd-chips" }, items.map(i =>
        el("button", { class: `kana-chip ${i.status}`, type: "button", lang: "ja",
          title: `${i.romaji} · ${STATUS_NAME[i.status]}`, onclick: () => showKana(i) }, i.kana))),
      studied.length
        ? el("p", { class: "kd-record" }, `${knownHere} of ${items.length} known${studied.length > knownHere ? ` · ${studied.length - knownHere} still learning` : ""}`)
        : el("p", { class: "kd-record" }, "You'll see each one written stroke by stroke and hear it, then pass a quick check."),
      studied.length ? "" : word,
      el("div", { class: "kd-actions" },
        el("a", { class: "btn btn-primary", href: `#learn/${script}/${group.id}` },
          studied.length ? "Study it again" : `Learn ${title.replace(/^The /, "the ")}`),
        studied.length
          ? el("button", { class: "btn", type: "button", onclick: () => practise(items) }, "Practise it")
          : el("button", { class: "btn btn-ghost", type: "button", onclick: () => onPanel(() => checkStep(body, script, group)) },
            "I know these: quick check")),
      studied.length ? "" : el("button", { class: "link-btn kd-other", type: "button", onclick: pickRow }, "or pick another row"),
    );
    if (!studied.length) {
      api.get(`/api/kana/examples?script=${script}&kana=${encodeURIComponent(items[0].kana)}&limit=1`).then(({ words }) => {
        const w = words[0];
        if (w && word.isConnected) word.replaceChildren("A word with ", el("span", { lang: "ja" }, items[0].kana), ": ",
          el("a", { href: `#words/${w.id}`, lang: "ja" }, w.word), `, ${w.meaning.split(/[,;(]/)[0].trim()}`);
      }).catch(() => {});
    }
    if (!quiet) reveal();
  }

  const blocks = KANA_BLOCKS.map(block => el("section", { class: "kana-block" },
    el("h3", {}, block.title, el("span", { class: "muted" }, ` · ${block.note}`)),
    el("div", { class: `kana-grid cols-${block.cols.length}`, role: "group", "aria-label": block.title },
      el("div", { class: "kana-row kana-cols", "aria-hidden": "true" }, el("span"), block.cols.map(c => el("span", {}, c))),
      block.ids.map(id => groups.get(id)).filter(Boolean).flatMap(group => kanaRows(group, block.cols).map(([head, row]) =>
        el("div", { class: `kana-row${group === next ? " next" : group.unlocked ? "" : " later"}`, "data-group": group.id },
          el("button", { class: "kana-head", type: "button", lang: "ja", title: `${group.label}: see the set`,
            onclick: () => showSet(group) }, head),
          row.map(found => {
            if (!found) return el("span", { class: "kana-gap" });
            const item = byKana.get(found.kana);
            const pct = kanaPercent(item);
            const cell = el("button", {
              class: `kana-cell ${item.status}${isWeakKana(item) ? " weak" : ""}`, type: "button",
              title: `${item.kana} ${item.romaji} · ${STATUS_NAME[item.status]}${pct === null ? "" : ` · ${pct}% right`}`,
              onclick: () => showKana(item) },
              el("span", { class: "k", lang: "ja" }, item.kana),
              el("span", { class: "r" }, item.romaji));
            cells.set(item.kana, cell);
            return cell;
          })))))));
  const chart = el("section", { class: "kana-chart-card", "aria-label": `The ${SCRIPT_LABEL[script]} chart` },
    el("div", { class: "kana-chart-top" },
      el("div", { class: "legend" }, [["learning", "Learning"], ["known", "Known"], ["mastered", "Mastered"], ["locked", "Not yet"]]
        .map(([st, name]) => el("span", {}, el("i", { class: `dot ${st}` }), name))),
      el("span", { class: "muted" }, learned.length
        ? `${count("known") + count("mastered")} of ${all.length} known · ${due ? `${due} due now` : "nothing due right now"}`
        : `${all.length} kana`)),
    el("div", { class: "kana-blocks" }, blocks),
    el("p", { class: "muted kana-chart-note" }, "Choose any kana to hear it and see its strokes and words, or a row's first kana for the set. " +
      "Your answers in reviews move a kana on: Learning, then Known, then Mastered. A miss takes it back to Learning."));
  // "or pick another row": to the chart, on the first set's button
  function pickRow() {
    chart.scrollIntoView({ behavior: motionOK() ? "smooth" : "auto", block: "start" });
    chart.querySelector(".kana-row.later .kana-head, .kana-head")?.focus({ preventScroll: true });
  }

  const trickyCard = el("section", { class: "kana-side-card" },
    el("h3", {}, "Tricky this week"),
    tricky.length
      ? [el("p", { class: "muted" }, "The ones you missed in your reviews in the last seven days:"),
        el("div", { class: "kana-tricky" }, tricky.map(i => el("button", { class: "kana-tricky-chip", type: "button", lang: "ja",
          title: `Missed ${i.missed_week} time${i.missed_week === 1 ? "" : "s"} this week`, onclick: () => showKana(i) },
          i.kana, el("span", { lang: "en" }, i.romaji)))),
        el("button", { class: "btn", type: "button", onclick: () => practise(tricky) }, "Practise these freely")]
      : el("p", { class: "muted" }, learned.length ? "Nothing missed in the last seven days." : "The kana you miss in your reviews come here."),
    learned.length ? el("button", { class: "link-btn", type: "button", onclick: () => practise(learned) },
      `Practise all ${learned.length} you've learned`) : "",
    el("span", { class: "kana-side-note" }, "Free practice doesn't change your review schedule"));
  const writingCard = el("section", { class: "kana-side-card" },
    el("h3", {}, "Writing"),
    el("p", { class: "muted" }, "Write the kana you've learned from their reading; the app checks each stroke."),
    writable.length >= 4
      ? el("button", { class: "link-btn", type: "button", onclick: () => practise(writable, "write") }, "Practise writing")
      : el("p", { class: "muted" }, "Learn a set first."),
    el("a", { class: "kana-side-more", href: "#practice" }, "More ways to practise"));

  body.replaceChildren(el("div", { class: "kana-layout" }, chart,
    el("div", { class: "kana-side" }, detail, trickyCard, writingCard)));
  // Kana studied since this chart was last shown light up one after another, like lanterns.
  const lit = newSince(`kana.studied.${script}`, all.filter(i => i.status !== "locked").map(i => i.kana));
  const litCells = [...lit].map(k => cells.get(k)).filter(Boolean);
  const step = Math.min(150, 1800 / Math.max(1, litCells.length));  // a whole chart at once still takes ~2 s
  litCells.forEach((cell, i) => setTimeout(() => {
    cell.classList.add("lantern-lit");
    anim(cell, motionOK() ? [{ transform: "scale(1)" }, { transform: "scale(1.12)", offset: .4 }, { transform: "none" }]
      : [{ opacity: .4 }, { opacity: 1 }], { duration: 460, easing: "ease-out" });
    setTimeout(() => cell.classList.remove("lantern-lit"), 2400);
  }, 250 + i * step));
  if (next) showSet(next, true);
  else detail.replaceChildren(el("p", { class: "muted" }, "You've learned every set. Choose any kana or set to see how it's going."));
}

// A set studied one kana at a time: its steps along the top, the kana large with a word that has it,
// and beside it the stroke order and what the quick check does. The kana comes in from 8 px aside.
const FEW = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

function studyStep(body, script, group, position, groups = []) {
  $("#learn-panel").classList.add("bare");
  const items = group.items;
  const title = setTitle(group);
  const check = () => checkStep(body, script, group);
  const strokes = kanaStrokes(items.map(it => it.kana).join(""));  // fetched once for the whole set
  let i = 0;

  const stepButtons = items.map((it, n) => el("button", { class: "set-step", type: "button", onclick: () => show(n) },
    el("span", { lang: "ja" }, it.kana), el("small", {}, it.romaji)));
  const steps = el("ol", { class: "set-steps", "aria-label": "This set" },
    stepButtons.map(b => el("li", {}, b)),
    el("li", {}, el("button", { class: "set-step set-step-check", type: "button", onclick: check },
      el("span", { "aria-hidden": "true" }, "✓"), el("small", {}, "check"))));
  const stage = el("div", { class: "set-stage" });
  const counter = el("span", { class: "muted" });
  const prevBtn = el("button", { class: "btn", type: "button", onclick: () => show(i - 1) }, "← Back");
  const nextBtn = el("button", { class: "btn btn-primary", type: "button", onclick: () => next() });
  const order = el("section", { class: "lesson-part lesson-side-card set-order", "aria-label": "How to write it" });

  // Neighbouring sets on the chart: learned ones filled, this one dashed, the rest dim.
  const at = groups.findIndex(g => g.id === group.id);
  const from = Math.max(0, Math.min(at - 2, groups.length - 5));
  const near = at === -1 ? [] : groups.slice(from, from + 5);
  const chartRow = near.length ? el("div", { class: "set-chart-row", "aria-hidden": "true" }, near.map(g =>
    el("span", { class: g === groups[at] ? "here" : g.items.every(it => it.status !== "locked") ? "known" : "", lang: "ja" }, g.items[0].kana))) : "";

  body.replaceChildren(el("div", { class: "set-page" },
    el("div", { class: "page-top set-top" },
      el("header", { class: "page-head" },
        el("a", { class: "back", href: "#learn" }, "← Kana chart"),
        el("span", { class: "page-kicker" }, position),
        el("h1", {}, / row$/.test(group.label) ? `The ${group.label}` : group.label, " ", el("span", { class: "set-title-kana", lang: "ja" }, items.map(it => it.kana).join(" "))),
        el("p", { class: "muted" }, `${capital(FEW[items.length] || String(items.length))} kana, one at a time, then a quick check. ` +
          "Misses in the check come back until you get them.")),
      el("button", { class: "btn", type: "button", onclick: check }, "I already know these → quick check")),
    steps,
    el("div", { class: "lesson-page-layout" },
      el("section", { class: "lesson-part lesson-page-main set-card", "aria-label": "The kana" },
        stage,
        el("div", { class: "set-card-nav" }, prevBtn, counter, nextBtn)),
      el("aside", { class: "lesson-page-side" },
        order,
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "set-after-h" },
          el("h2", { id: "set-after-h" }, `After the ${FEW[items.length] || items.length}`),
          el("p", { class: "muted" }, `A quick check: type each kana's reading. They go into your reviews, and ${title.replace(/^The /, "the ")} fills on the chart.`),
          chartRow),
        el("p", { class: "hint set-keys" }, el("kbd", {}, "←"), " ", el("kbd", {}, "→"), " to move, ",
          el("kbd", {}, "Space"), " to hear it again")))));

  function next() {
    if (i < items.length - 1) show(i + 1);
    else check();
  }

  function show(n, first = false) {
    const dir = n < i ? -1 : 1;
    i = Math.max(0, Math.min(items.length - 1, n));
    const item = items[i];
    stepButtons.forEach((b, k) => {
      b.classList.toggle("current", k === i);
      b.classList.toggle("seen", k < i);
      b.lastChild.textContent = k === i ? "now" : k < i ? "seen ✓" : items[k].romaji;
      if (k === i) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
    });
    const word = el("div", { class: "set-word", hidden: true });
    const card = el("div", { class: "set-kana" },
      el("div", { class: "set-kana-big" },
        el("span", { class: "set-kana-char", lang: "ja" }, item.kana),
        el("span", { class: "set-kana-romaji" }, item.romaji)),
      el("div", { class: "set-kana-info" },
        el("div", {}, el("button", { class: "btn", type: "button", onclick: () => speak(item.kana) }, icon("sound"), "Hear it")),
        el("p", { class: "muted" }, item.note || "Listen, then say it out loud before moving on."),
        word));
    stage.replaceChildren(card);
    if (!first) anim(card, motionOK() ? [{ opacity: 0, transform: `translateX(${dir * 8}px)` }, { opacity: 1, transform: "none" }]
      : [{ opacity: 0 }, { opacity: 1 }], { duration: motionOK() ? 420 : 160 });
    counter.textContent = `${i + 1} of ${items.length}`;
    prevBtn.disabled = i === 0;
    nextBtn.textContent = i < items.length - 1 ? `Next: ${items[i + 1].kana} →` : "Quick check →";
    speak(item.kana);

    api.get(`/api/kana/examples?script=${script}&kana=${encodeURIComponent(item.kana)}&limit=1`).then(({ words }) => {
      const w = words[0];
      if (!w || items[i] !== item) return;
      word.hidden = false;
      word.replaceChildren(
        el("div", {}, el("span", { class: "muted" }, "A word with it"),
          el("a", { class: "set-word-jp", href: `#words/${w.id}`, lang: "ja" }, w.word),
          el("span", { class: "muted" }, w.word !== w.reading ? `${w.reading} · ` : "", firstSense(w.meaning))),
        speakButton(w.reading));
    }).catch(() => {});

    order.replaceChildren(el("p", { class: "muted" }, "How to write it…"));
    strokes.then(found => {
      if (items[i] !== item) return;
      const guide = kanaWritingGuide(item.kana, found);
      order.replaceChildren(...(guide.length ? guide : [el("h2", {}, "How to write it"),
        el("p", { class: "muted" }, "Stroke order isn't installed on this computer.")]));
    });
  }

  addKeyHandler(e => {
    if (e.target.closest?.("input, textarea, canvas")) return;
    const onControl = !!e.target.closest?.("button, a");  // Enter and Space press it instead
    if (e.key === "ArrowRight" || (e.key === "Enter" && !onControl)) { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft") show(i - 1);
    else if (e.key === " " && !onControl) { e.preventDefault(); speak(items[i].kana); }
  });

  show(0, true);
  window.scrollTo(0, 0);
}

function checkStep(body, script, group) {
  $("#learn-panel").classList.remove("bare");  // the check sits on its panel
  cleanups.forEach(fn => fn());
  cleanups = [];

  let queue = shuffle(group.items);
  const total = queue.length;
  let passed = 0;

  const bar = el("div", { class: "progress-fill" });
  const label = el("span");
  const stage = el("div", { class: "card-stage" });

  body.replaceChildren(
    el("p", { class: "muted" }, `Quick check · ${group.label}. Type the reading of each kana. Misses come back until you get them.`),
    el("div", { class: "session-bar" }, el("div", { class: "progress" }, bar), label),
    stage,
  );

  function render() {
    bar.style.width = `${(passed / total) * 100}%`;
    label.textContent = `${passed} / ${total}`;
    if (!queue.length) return finish();

    const item = queue[0];
    let answered = false;
    let correct = false;
    let moved = false;
    const input = el("input", {
      class: "answer", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
      placeholder: "romaji", "aria-label": "Reading in romaji",
    });
    const feedback = el("div", { class: "feedback" });

    input.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (answered) return advance(correct);
      if (!input.value.trim()) return;
      answered = true;
      input.readOnly = true;
      speak(item.kana);
      correct = isCorrect(item, input.value);
      if (correct) {
        input.classList.add("ok");
        feedback.className = "feedback ok";
        feedback.textContent = `✓ ${item.romaji}`;
        later(() => advance(true), 650);
      } else {
        input.classList.add("bad");
        feedback.className = "feedback bad";
        feedback.textContent = `✗ It's “${item.romaji}” — press Enter to continue`;
      }
    });

    function advance(ok) {
      if (moved) return; // Enter and the auto-advance timer can both fire
      moved = true;
      queue.shift();
      if (ok) passed++;
      else queue.splice(Math.min(queue.length, 2 + Math.floor(Math.random() * 2)), 0, item);
      render();
    }

    stage.replaceChildren(
      el("div", { class: "big-kana", lang: "ja" }, item.kana),
      input,
      feedback,
    );
    input.focus();
  }

  async function finish() {
    try {
      const res = await api.post("/api/kana/unlock", { script, group: group.id });
      refreshBadge();
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("full"),
        el("h2", {}, `${group.label} learned!`),
        el("p", {}, res.added
          ? `${res.added} kana added to your reviews. They'll come back right before you'd forget them.`
          : "These were already in your reviews."),
        el("div", { class: "btn-row" },
          el("a", { class: "btn btn-primary", href: "#review" }, "Review now"),
          el("a", { class: "btn", href: `#learn/${script}/next` }, "Learn the next set"),
          el("a", { class: "btn btn-ghost", href: "#learn" }, "Kana chart"),
        ),
      ));
    } catch (err) {
      showError(err);
    }
  }

  render();
}
