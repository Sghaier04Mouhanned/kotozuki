"use strict";

// Kotozuki's page, part 4 of 13: learning kana and the kana chart. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= learn ================= */

/* ================= kana chart ================= */

// #learn is the chart of every kana; #learn/<script>/<set> studies one set (any set, any time;
// "next" is the first one not learned yet).
async function renderLearn() {
  const [script, groupId] = (routeArg || "").split("/");
  const toggle = $('[data-script-toggle="learn"]');
  if (groupId && SCRIPT_LABEL[script]) {
    const data = await api.get(`/api/kana/groups?script=${script}`);
    const id = groupId === "next" ? data.next_group : groupId;
    const index = data.groups.findIndex(g => g.id === id);
    if (index !== -1) {
      prefs.set("script.learn", script);
      toggle.hidden = true;
      return studyStep($("#learn-body"), script, data.groups[index],
        `${SCRIPT_LABEL[script]} · set ${index + 1} of ${data.groups.length}`);
    }
  }
  toggle.hidden = false;
  syncToggles();
  return renderKanaChart(getScript("learn"));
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

async function renderKanaChart(script) {
  const body = $("#learn-body");
  const data = await api.get(`/api/kana/groups?script=${script}`);
  const groups = new Map(data.groups.map(g => [g.id, g]));
  const all = data.groups.flatMap(g => g.items.map(item => ({ ...item, script, group: g })));
  const byKana = new Map(all.map(i => [i.kana, i]));
  const learned = all.filter(i => i.status !== "locked");
  const count = st => all.filter(i => i.status === st).length;
  const weak = learned.filter(isWeakKana);
  const due = learned.filter(i => i.due <= Date.now() / 1000).length;
  const next = groups.get(data.next_group);
  const practise = pool => pool.length && runPractice(body, pool, "type");

  // The panel beside the chart: the kana or the set last chosen.
  const detail = el("aside", { class: "kana-detail", "aria-live": "polite" });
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
    detail.replaceChildren(
      el("div", { class: "kana-write-head" }, group === next ? "Next up" : "Set"),
      el("h3", { class: "kd-set" }, group.label),
      el("p", { class: "kd-record" }, studied.length
        ? `${knownHere} of ${items.length} known${studied.length > knownHere ? ` · ${studied.length - knownHere} still learning` : ""}`
        : `${items.length} kana, not learned yet.`),
      el("div", { class: "kd-chips" }, items.map(i =>
        el("button", { class: `kana-chip ${i.status}`, type: "button", lang: "ja",
          title: `${i.romaji} · ${STATUS_NAME[i.status]}`, onclick: () => showKana(i) }, i.kana))),
      el("div", { class: "btn-row" },
        el("a", { class: "btn btn-primary", href: `#learn/${script}/${group.id}` }, studied.length ? "Study it again" : "Learn this set"),
        studied.length
          ? el("button", { class: "btn", type: "button", onclick: () => practise(items) }, "Practise it")
          : el("button", { class: "btn btn-ghost", type: "button", onclick: () => checkStep(body, script, group) },
            "I know these: quick check")),
    );
    if (!quiet) reveal();
  }

  const blocks = KANA_BLOCKS.map(block => el("section", { class: "kana-block" },
    el("h3", {}, block.title, el("span", { class: "muted" }, ` · ${block.note}`)),
    el("div", { class: `kana-grid cols-${block.cols.length}`, role: "group", "aria-label": block.title },
      el("div", { class: "kana-row kana-cols", "aria-hidden": "true" }, el("span"), block.cols.map(c => el("span", {}, c))),
      block.ids.map(id => groups.get(id)).filter(Boolean).flatMap(group => kanaRows(group, block.cols).map(([head, row]) =>
        el("div", { class: `kana-row${group === next ? " next" : ""}`, "data-group": group.id },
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

  const bar = el("div", { class: "kana-bar", role: "img",
    "aria-label": `${count("mastered")} mastered, ${count("known")} known, ${count("learning")} learning, of ${all.length}` },
    ["mastered", "known", "learning"].map(st => el("i", { class: st, style: `width:${count(st) / all.length * 100}%` })));

  body.replaceChildren(
    el("div", { class: "kana-top" },
      el("div", { class: "kana-sum" },
        el("div", { class: "kana-count" }, el("strong", {}, String(count("known") + count("mastered"))), ` / ${all.length} known`),
        bar,
        el("div", { class: "legend" }, Object.entries(STATUS_NAME).map(([st, name]) =>
          el("span", {}, el("i", { class: `dot ${st}` }), name))),
        el("p", { class: "muted" }, learned.length
          ? `${learned.length} in your reviews · ${due ? `${due} due now` : "nothing due right now"}`
          : "Choose any kana to hear it and see how it's written.")),
      el("div", { class: "kana-actions" },
        next ? el("a", { class: "btn btn-primary", href: `#learn/${script}/${next.id}` },
          el("span", { class: "arrow" }, `Learn next: ${next.label}`)) : "",
        el("button", { class: "btn", type: "button", disabled: !weak.length,
          title: weak.length ? weak.map(i => i.kana).join(" ") : "Nothing you keep missing",
          onclick: () => practise(weak) }, `Practise the ones I miss${weak.length ? ` (${weak.length})` : ""}`),
        el("button", { class: "btn", type: "button", disabled: !learned.length,
          onclick: () => practise(learned) }, "Practise all I've learned"),
        el("a", { class: "btn btn-ghost", href: "#practice" }, "More practice options"))),
    el("div", { class: "kana-layout" }, el("div", { class: "kana-blocks" }, blocks), detail),
  );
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

function studyStep(body, script, group, position) {
  let i = 0;
  const stage = el("div", { class: "card-stage" });
  const dots = el("div", { class: "dots" });
  const prevBtn = el("button", { class: "btn", onclick: () => show(i - 1) }, "← Back");
  const nextBtn = el("button", { class: "btn btn-primary", onclick: () => next() });

  body.replaceChildren(
    el("p", { class: "muted" },
      `${position} · ${group.label}. Study each one, then pass a quick check to add them to your reviews.`),
    stage,
    dots,
    el("div", { class: "btn-row" },
      prevBtn, nextBtn,
      el("button", { class: "btn btn-ghost", onclick: () => checkStep(body, script, group) },
        "I already know these → quick check"),
    ),
    el("p", { class: "hint", style: "text-align:center" },
      el("kbd", {}, "←"), " ", el("kbd", {}, "→"), " to move, ", el("kbd", {}, "Space"), " to hear it again"),
  );

  function next() {
    if (i < group.items.length - 1) show(i + 1);
    else checkStep(body, script, group);
  }

  // Stroke order for the whole set, fetched once; the card fills it in when it arrives.
  const strokes = kanaStrokes(group.items.map(it => it.kana).join(""));

  function show(n) {
    i = Math.max(0, Math.min(group.items.length - 1, n));
    const item = group.items[i];
    const writing = el("div", { class: "kana-write" });
    stage.replaceChildren(
      el("div", { class: "card-meta" }, `${i + 1} / ${group.items.length}`, speakButton(item.kana)),
      el("div", { class: "big-kana", lang: "ja" }, item.kana),
      el("div", { class: "big-romaji" }, item.romaji),
      item.note ? el("div", { class: "note" }, item.note) : "",
      writing,
    );
    strokes.then(found => {
      if (group.items[i] === item) writing.replaceChildren(...kanaWritingGuide(item.kana, found));
    });
    dots.replaceChildren(...group.items.map((it, n2) =>
      el("button", { class: n2 === i ? "active" : "", lang: "ja", onclick: () => show(n2) }, it.kana)));
    prevBtn.disabled = i === 0;
    nextBtn.textContent = i === group.items.length - 1 ? "Quick check →" : "Next →";
    speak(item.kana);
  }

  addKeyHandler(e => {
    if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft") show(i - 1);
    else if (e.key === " ") { e.preventDefault(); speak(group.items[i].kana); }
  });

  show(0);
}

function checkStep(body, script, group) {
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
