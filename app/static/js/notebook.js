"use strict";

// Kotozuki's page, part 9 of 13: the Notebook. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= notebook ================= */

let justPaused = null;  // the card just paused, whose tag fades in

// Changing tabs turns the page: the old list folds away to one side and the new one opens.
async function turnPage(tab) {
  const order = [...$("#notebook-tabs").querySelectorAll("button")].map(b => b.dataset.tab);
  const from = order.indexOf(prefs.get("notebook.tab", "words")), to = order.indexOf(tab);
  if (from === to) return;
  prefs.set("notebook.tab", tab);
  const body = $("#notebook-body"), back = to < from, move = motionOK();
  if (move) {
    await anim(body, [{ transform: "none", opacity: 1 },
      { transform: `perspective(900px) rotateY(${back ? 24 : -24}deg) translateX(${back ? 14 : -14}px)`, opacity: 0 }],
      { duration: 200, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }).finished;
  }
  await renderNotebook().catch(showError);
  body.getAnimations().forEach(a => a.cancel());
  anim(body, move ? [{ transform: `perspective(900px) rotateY(${back ? -20 : 20}deg) translateX(${back ? -12 : 12}px)`, opacity: 0 },
    { transform: "none", opacity: 1 }] : [{ opacity: 0 }, { opacity: 1 }], { duration: move ? 280 : 160 });
}

// What the Notebook is showing: a status filter, the search, and the word open beside the cards.
const notebook = { filter: "all", query: "", word: null };

const STATUS_NAMES = { learning: "Learning", known: "Known", mastered: "Mastered" };
const WORD_SOURCES = { chat: "from a chat", jlpt: "from the word lists", quiz: "from a quiz", lesson: "from a lesson",
  reading: "from a passage", listening: "from a listening item", story: "from a story" };

async function renderNotebook() {
  const tabs = $("#notebook-tabs");
  const tab = prefs.get("notebook.tab", "words");
  tabs.querySelectorAll("button").forEach(b => {
    const on = b.dataset.tab === tab;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
    b.onclick = () => { if (!on) { notebook.filter = "all"; turnPage(b.dataset.tab); } };
  });
  const body = $("#notebook-body");
  // Every tab's list at once: the tabs show how many each holds.
  const [{ words }, { mistakes }, { sentences }, { boards }] = await Promise.all(
    ["/api/vocab", "/api/mistakes", "/api/sentences", "/api/boards"].map(u => api.get(u)));
  const lists = { words, mistakes, sentences, boards };
  tabs.querySelectorAll("[data-count]").forEach(n => { n.textContent = lists[n.dataset.count].length || ""; });

  const search = $("#notebook-search");
  search.value = notebook.query;
  search.placeholder = { words: "Search word, reading, meaning", mistakes: "Search your corrections",
    sentences: "Search sentences", boards: "Search boards" }[tab];
  search.oninput = () => { notebook.query = search.value; draw(); };

  const statusDot = status => el("i", { class: `dot ${status}`, title: status });
  // Card care: pause or resume (it keeps its schedule), start again from the beginning.
  const care = (item, label) => !item.card_id ? [] : [
    el("button", { class: "icon-btn care", type: "button",
      title: item.suspended ? "Resume: back in your reviews" : "Pause: stop reviewing it for now",
      "aria-label": item.suspended ? `Resume ${label}` : `Pause ${label}`,
      onclick: () => pause(item) }, icon(item.suspended ? "play" : "pause")),
    el("button", { class: "icon-btn care", type: "button", title: "Start again: learn it from the beginning",
      "aria-label": `Start ${label} again`, onclick: () => restart(item, label) }, icon("replay")),
  ];
  async function pause(item) {
    await api.post("/api/deck/suspend", { card_id: item.card_id, suspended: !item.suspended });
    justPaused = item.suspended ? null : item.card_id;
    renderNotebook();
  }
  async function restart(item, label) {
    if (!confirm(`Start ${label} again from the beginning? It comes back in your next review as a new card.`)) return;
    await api.post("/api/deck/reset", { card_id: item.card_id });
    renderNotebook();
  }
  // The tag of what was just paused fades in.
  const pausedTag = item => {
    if (!item.suspended) return "";
    const fresh = item.card_id === justPaused;
    if (fresh) justPaused = null;
    return el("span", { class: `paused-tag${fresh ? " fresh" : ""}` }, "paused");
  };
  // Edit in place: Enter or Save keeps it, Esc or Cancel leaves it as it was.
  function editIn(main, fields, save) {
    const done = () => save().then(renderNotebook).catch(showError);
    for (const f of fields) f.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); done(); }
      if (e.key === "Escape") renderNotebook();
    });
    main.append(el("div", { class: "edit-row" }, ...fields,
      el("button", { class: "btn btn-primary", type: "button", onclick: done }, "Save"),
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => renderNotebook() }, "Cancel")));
    fields[0].focus();
    fields[0].select();
  }

  // ----- the filter by status (not for boards) -----
  const items = lists[tab];
  const statusOf = x => x.suspended ? "paused" : x.status;
  const filters = $("#notebook-filters");
  filters.hidden = tab === "boards" || !items.length;
  const counts = { all: items.length };
  for (const x of items) counts[statusOf(x)] = (counts[statusOf(x)] || 0) + 1;
  if (!["all", ...Object.keys(counts)].includes(notebook.filter)) notebook.filter = "all";
  filters.replaceChildren(...[["all", "All"], ["learning", "Learning"], ["known", "Known"], ["mastered", "Mastered"], ["paused", "Paused"]]
    .filter(([key]) => counts[key])
    .map(([key, label]) => el("button", { type: "button", class: `notebook-filter${key === notebook.filter ? " active" : ""}`,
      "aria-pressed": String(key === notebook.filter), onclick: () => { notebook.filter = key; renderNotebook(); } },
      key !== "all" && key !== "paused" ? el("i", { class: `dot ${key}`, "aria-hidden": "true" }) : "", `${label} ${counts[key]}`)));

  const text = {
    words: w => [w.word, w.reading, w.meaning], mistakes: m => [m.wrong, m.correct, m.note],
    sentences: s => [s.jp, s.en, s.lesson], boards: b => [b.title, b.question],
  }[tab];
  const shown = () => {
    const q = notebook.query.trim().toLowerCase();
    return items.filter(x => (notebook.filter === "all" || statusOf(x) === notebook.filter)
      && (!q || text(x).some(v => (v || "").toLowerCase().includes(q))));
  };
  const nothingFound = () => el("p", { class: "muted notebook-none" }, "Nothing matches. ",
    el("button", { class: "link-btn", type: "button", onclick: () => { notebook.query = ""; notebook.filter = "all"; renderNotebook(); } }, "Show everything"));

  draw();

  function draw() {
    const list = shown();
    if (tab === "words") drawWords(list);
    else if (tab === "boards") drawBoards(list);
    else if (tab === "sentences") drawSentences(list);
    else drawMistakes(list);
  }

  // ----- words: cards, and the one open beside them -----
  function drawWords(list) {
    const paused = words.filter(w => w.suspended).length;
    $("#notebook-hint").textContent = `${words.length} saved${paused ? ` (${paused} paused)` : ""} · click words in your chats with Sensei to add more`;
    if (!words.length) {
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("book"),
        el("p", {}, "No saved words yet. In a chat with Sensei, click any Japanese word to look it up and save it."),
        el("div", { class: "btn-row" }, el("a", { class: "btn btn-primary", href: "#tutor" }, "Talk to Sensei"))));
      return;
    }
    if (!list.some(w => w.id === notebook.word)) notebook.word = list[0]?.id ?? null;
    const when = w => w.suspended ? "won't come up until you resume it"
      : !w.due_ts || w.due_ts <= Date.now() / 1000 ? "due now" : `next in ${waitText(w.due_ts - Date.now() / 1000)}`;
    const detail = el("aside", { class: "word-open", "aria-live": "polite" });
    const cards = list.map(w => el("button", { type: "button", class: `word-card${w.suspended ? " paused" : ""}${w.id === notebook.word ? " active" : ""}`,
      "aria-pressed": String(w.id === notebook.word),
      onclick: e => {
        notebook.word = w.id;
        body.querySelectorAll(".word-card").forEach(c => { c.classList.toggle("active", c === e.currentTarget); c.setAttribute("aria-pressed", String(c === e.currentTarget)); });
        openWord(detail, w);
      } },
      el("span", { class: "word-card-head" }, el("span", { class: "word-card-word", lang: "ja" }, w.word),
        el("span", { class: `word-card-status ${statusOf(w)}` }, w.suspended ? "paused" : `● ${w.status}`)),
      w.reading !== w.word ? el("span", { class: "word-card-reading", lang: "ja" }, w.reading) : "",
      el("span", { class: "word-card-meaning" }, w.meaning),
      el("span", { class: "word-card-meta" }, `${WORD_SOURCES[w.source] || `from ${w.source}`} · ${when(w)}`)));
    body.replaceChildren(list.length
      ? el("div", { class: "words-layout" }, el("div", { class: "word-cards" }, cards), detail)
      : nothingFound());
    const open = list.find(w => w.id === notebook.word);
    if (open) openWord(detail, open);
  }

  async function openWord(box, w) {
    box.replaceChildren(el("div", { class: "word-open-head" },
      el("div", {}, el("div", { class: "word-open-word", lang: "ja" }, w.word),
        w.reading !== w.word ? el("div", { class: "word-open-reading", lang: "ja" }, w.reading) : ""),
      speakButton(w.reading)));
    let d;
    try { d = await api.get(`/api/vocab/${w.id}`); } catch (err) { showError(err); return; }
    if (notebook.word !== w.id) return;  // another card was opened meanwhile
    const meaning = el("div", { class: "word-open-meaning" }, el("span", {}, d.meaning),
      el("button", { class: "link-btn", type: "button", onclick: () => {
        meaning.replaceChildren();
        const field = el("input", { class: "edit-field", value: d.meaning, maxlength: 300, "aria-label": `Meaning of ${d.word}` });
        editIn(meaning, [field], () => api.patch(`/api/vocab/${d.id}`, { meaning: field.value }));
      } }, "Edit meaning"));
    const saved = new Date(d.created_at * 1000);
    const days = Math.floor((Date.now() - saved) / 86400000);
    box.append(
      meaning,
      d.example ? el("div", { class: "word-open-example" },
        richEl("div", { class: "jp-line", lang: "ja" }, d.example.segments),
        el("div", { class: "muted" }, d.example.en)) : "",
      el("dl", { class: "word-open-facts" },
        el("dt", {}, "Saved"), el("dd", {}, `${days === 0 ? "today" : days === 1 ? "yesterday" : storyDate(d.created_at, { day: "numeric", month: "long" })}, ${WORD_SOURCES[d.source] || `from ${d.source}`}`),
        d.level ? [el("dt", {}, "Level"), el("dd", {}, `JLPT ${d.level}`)] : "",
        el("dt", {}, "Reviews"), el("dd", {}, !d.reviews ? "none yet"
          : `${d.reviews}, ${d.right === d.reviews ? (d.reviews === 1 ? "right" : d.reviews === 2 ? "both right" : "all right") : `${d.right} right`}`),
        el("dt", {}, "Next"), el("dd", {}, d.suspended ? "paused" : !d.due_ts || d.due_ts <= Date.now() / 1000 ? "due now" : `in ${waitText(d.due_ts - Date.now() / 1000)}`),
        d.kanji.length ? [el("dt", {}, "Kanji"), el("dd", { lang: "ja" }, d.kanji.flatMap((k, i) => [i ? " · " : "", el("a", { href: `#kanji/${encodeURIComponent(k)}` }, k)]))] : ""),
      el("div", { class: "word-open-actions" },
        d.card_id ? el("button", { class: "btn", type: "button", onclick: () => pause(d) }, d.suspended ? "Resume" : "Pause") : "",
        d.card_id ? el("button", { class: "btn", type: "button", onclick: () => restart(d, d.word) }, "Learn again") : "",
        el("button", { class: "btn btn-danger", type: "button", onclick: async () => {
          if (!confirm(`Remove ${d.word} from your words? Its review history is deleted too.`)) return;
          await api.delete(`/api/vocab/${d.id}`);
          await foldAway(body.querySelector(".word-card.active"));
          notebook.word = null;
          renderNotebook();
        } }, "Remove")));
  }

  function drawBoards(list) {
    $("#notebook-hint").textContent = `${boards.length} saved · Save a board on Sensei's whiteboard to keep it here`;
    if (!boards.length) {
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("board"),
        el("p", {}, "No saved boards yet. When Sensei draws an answer on the whiteboard, Save keeps it here to play again."),
        el("div", { class: "btn-row" }, el("a", { class: "btn btn-primary", href: "#board" }, "Open the whiteboard"))));
      return;
    }
    body.replaceChildren(!list.length ? nothingFound() : el("div", { class: "list board-list" }, list.map(b =>
      el("div", { class: "list-row" },
        el("div", { class: "list-main" },
          el("a", { class: "list-title", href: `#board/${b.id}` }, b.title),
          el("div", { class: "list-sub" }, b.question, " · ", storyDate(b.created_at))),
        el("button", { class: "icon-btn", type: "button", title: "Delete board", "aria-label": "Delete board",
          onclick: async e => {
            const row = e.currentTarget.closest(".list-row");
            if (!confirm(`Delete the board "${b.title}" from your notebook?`)) return;
            await api.delete(`/api/boards/${b.id}`);
            if (whiteboard.result?.savedId === b.id) delete whiteboard.result.savedId;
            await foldAway(row);
            renderNotebook();
          } }, icon("trash"))))));
  }

  function drawSentences(list) {
    $("#notebook-hint").textContent = `${sentences.length} in your reviews · a few a day from the lessons you finish`;
    if (!sentences.length) {
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("headphones"),
        el("p", {}, "No sentences yet. When you finish a lesson, its example sentences come into your reviews a few a day: you hear each one, and fill in its particle or ending."),
        el("div", { class: "btn-row" }, el("a", { class: "btn btn-primary", href: "#lessons" }, "Go to the lessons"))));
      return;
    }
    body.replaceChildren(!list.length ? nothingFound() : el("div", { class: "list" }, list.map(s =>
      el("div", { class: `list-row${s.suspended ? " suspended" : ""}` },
        statusDot(s.status),
        el("div", { class: "list-main" },
          el("div", { class: "list-title", lang: "ja" }, s.jp),
          el("div", { class: "list-sub" }, s.en, s.lesson ? ` · ${s.lesson}` : "", pausedTag(s))),
        el("div", { class: "list-tools" }, speakButton(s.jp), ...care(s, "this sentence"))))));
  }

  function drawMistakes(list) {
    $("#notebook-hint").textContent = `${mistakes.length} logged · Sensei saves them when correcting you`;
    if (!mistakes.length) {
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("pen"),
        el("p", {}, "No mistakes logged yet. Try writing Japanese to Sensei; corrections land here and in your reviews.")));
      return;
    }
    body.replaceChildren(!list.length ? nothingFound() : el("div", { class: "list" }, list.map(m => {
      const fix = el("div", { class: "fix" }, el("span", { class: "old" }, m.wrong), " → ", el("span", { class: "new" }, m.correct));
      const sub = el("div", { class: "list-sub" }, m.note, pausedTag(m));
      const main = el("div", { class: "list-main" }, fix, sub);
      // Sensei can be wrong: a teacher or a native speaker may give a better version.
      const edit = () => {
        fix.replaceChildren(el("span", { class: "old" }, m.wrong), " →");
        sub.remove();
        const correct = el("input", { class: "edit-field", value: m.correct, maxlength: 300, lang: "ja",
          "aria-label": "The corrected version" });
        const note = el("input", { class: "edit-field", value: m.note || "", maxlength: 500, placeholder: "Note (optional)",
          "aria-label": "Note" });
        editIn(main, [correct, note], () => api.patch(`/api/mistakes/${m.id}`, { correct: correct.value, note: note.value }));
      };
      return el("div", { class: `list-row${m.suspended ? " suspended" : ""}` },
        statusDot(m.status),
        main,
        el("div", { class: "list-tools" },
          speakButton(m.correct),
          el("button", { class: "icon-btn care", type: "button", title: "Edit the correction", "aria-label": "Edit the correction",
            onclick: edit }, icon("pen")),
          ...care(m, "this correction"),
          el("button", { class: "icon-btn", type: "button", title: "Remove", "aria-label": "Remove mistake",
            onclick: async e => {
              const row = e.currentTarget.closest(".list-row");
              if (!confirm("Remove this mistake? Its review history is deleted too.")) return;
              await api.delete(`/api/mistakes/${m.id}`);
              await foldAway(row);
              renderNotebook();
            } }, icon("trash"))));
    })));
  }
}
