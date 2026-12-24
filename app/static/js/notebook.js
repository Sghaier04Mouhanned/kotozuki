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

async function renderNotebook() {
  const tabs = $("#notebook-tabs");
  const tab = prefs.get("notebook.tab", "words");
  tabs.querySelectorAll("button").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === tab);
    b.onclick = () => turnPage(b.dataset.tab);
  });
  const body = $("#notebook-body");
  const statusDot = status => el("i", { class: `dot ${status}`, title: status });
  // Card care: pause or resume (it keeps its schedule), start again from the beginning.
  const care = (item, label) => !item.card_id ? [] : [
    el("button", { class: "icon-btn care", type: "button",
      title: item.suspended ? "Resume: back in your reviews" : "Pause: stop reviewing it for now",
      "aria-label": item.suspended ? `Resume ${label}` : `Pause ${label}`,
      onclick: async () => {
        await api.post("/api/deck/suspend", { card_id: item.card_id, suspended: !item.suspended });
        justPaused = item.suspended ? null : item.card_id;
        renderNotebook();
      } }, icon(item.suspended ? "play" : "pause")),
    el("button", { class: "icon-btn care", type: "button", title: "Start again: learn it from the beginning",
      "aria-label": `Start ${label} again`,
      onclick: async () => {
        if (!confirm(`Start ${label} again from the beginning? It comes back in your next review as a new card.`)) return;
        await api.post("/api/deck/reset", { card_id: item.card_id });
        renderNotebook();
      } }, icon("replay")),
  ];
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

  if (tab === "words") {
    const { words } = await api.get("/api/vocab");
    const paused = words.filter(w => w.suspended).length;
    $("#notebook-hint").textContent = `${words.length} saved${paused ? ` (${paused} paused)` : ""} · click words in your chats with Sensei to add more`;
    if (!words.length) {
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("book"),
        el("p", {}, "No saved words yet. In a chat with Sensei, click any Japanese word to look it up and save it."),
        el("div", { class: "btn-row" }, el("a", { class: "btn btn-primary", href: "#tutor" }, "Talk to Sensei"))));
      return;
    }
    body.replaceChildren(el("div", { class: "list" }, words.map(w => {
      const sub = el("div", { class: "list-sub" }, w.meaning, pausedTag(w));
      const main = el("div", { class: "list-main" },
        el("div", { class: "list-title", lang: "ja" }, w.word, w.reading !== w.word && el("small", {}, w.reading)), sub);
      const edit = () => {
        sub.remove();
        const meaning = el("input", { class: "edit-field", value: w.meaning, maxlength: 300, "aria-label": `Meaning of ${w.word}` });
        editIn(main, [meaning], () => api.patch(`/api/vocab/${w.id}`, { meaning: meaning.value }));
      };
      return el("div", { class: `list-row${w.suspended ? " suspended" : ""}` },
        statusDot(w.status),
        main,
        el("div", { class: "list-tools" },
          speakButton(w.reading),
          el("button", { class: "icon-btn care", type: "button", title: "Edit the meaning", "aria-label": `Edit the meaning of ${w.word}`,
            onclick: edit }, icon("pen")),
          ...care(w, w.word),
          el("button", { class: "icon-btn", type: "button", title: "Remove word", "aria-label": "Remove word",
            onclick: async e => {
              const row = e.currentTarget.closest(".list-row");
              if (!confirm(`Remove ${w.word} from your words? Its review history is deleted too.`)) return;
              await api.delete(`/api/vocab/${w.id}`);
              await foldAway(row);
              renderNotebook();
            } }, icon("trash"))));
    })));
  } else if (tab === "boards") {
    const { boards } = await api.get("/api/boards");
    $("#notebook-hint").textContent = `${boards.length} saved · Save a board on Sensei's whiteboard to keep it here`;
    if (!boards.length) {
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("board"),
        el("p", {}, "No saved boards yet. When Sensei draws an answer on the whiteboard, Save keeps it here to play again."),
        el("div", { class: "btn-row" }, el("a", { class: "btn btn-primary", href: "#board" }, "Open the whiteboard"))));
      return;
    }
    body.replaceChildren(el("div", { class: "list board-list" }, boards.map(b =>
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
  } else if (tab === "sentences") {
    const { sentences } = await api.get("/api/sentences");
    $("#notebook-hint").textContent = `${sentences.length} in your reviews · a few a day from the lessons you finish`;
    if (!sentences.length) {
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("headphones"),
        el("p", {}, "No sentences yet. When you finish a lesson, its example sentences come into your reviews a few a day: you hear each one, and fill in its particle or ending."),
        el("div", { class: "btn-row" }, el("a", { class: "btn btn-primary", href: "#lessons" }, "Go to the lessons"))));
      return;
    }
    body.replaceChildren(el("div", { class: "list" }, sentences.map(s =>
      el("div", { class: `list-row${s.suspended ? " suspended" : ""}` },
        statusDot(s.status),
        el("div", { class: "list-main" },
          el("div", { class: "list-title", lang: "ja" }, s.jp),
          el("div", { class: "list-sub" }, s.en, s.lesson ? ` · ${s.lesson}` : "", pausedTag(s))),
        el("div", { class: "list-tools" }, speakButton(s.jp), ...care(s, "this sentence"))))));
  } else {
    const { mistakes } = await api.get("/api/mistakes");
    $("#notebook-hint").textContent = `${mistakes.length} logged · Sensei saves them when correcting you`;
    if (!mistakes.length) {
      body.replaceChildren(el("div", { class: "empty" },
        bigMark("pen"),
        el("p", {}, "No mistakes logged yet. Try writing Japanese to Sensei; corrections land here and in your reviews.")));
      return;
    }
    body.replaceChildren(el("div", { class: "list" }, mistakes.map(m => {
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
