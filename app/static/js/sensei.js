"use strict";

// Kotozuki's page, part 10 of 13: the chat with Sensei and talk mode. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= tutor chat ================= */

const STARTERS = [
  ["Basic greetings", "おはようございます and friends",
    "Teach me the basic everyday greetings, one at a time."],
  ["What's on the JLPT N5?", "Sections and how to prepare",
    "Explain what the JLPT N5 tests and how I should study for it as a near-beginner."],
  ["です and ます", "The polite form, simply explained",
    "Explain です and ます simply, with a couple of everyday examples."],
  ["Quiz me", "Using the kana I've learned",
    "Give me a short quiz using only the kana I've learned so far."],
];

// abort: the AbortController of the reply being written, for its Stop button.
const tutor = { chatId: prefs.get("chat.current", null), busy: false, bound: false, autoStart: null, abort: null };

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Segments come from the server: plain text {t} or words {t, b, k, p, parts}
// (see app/furigana.py). Words become clickable spans; data-i points back into
// the segment list. Everything is escaped first; the light Markdown pass only
// ever adds tags.
function renderRich(segments) {
  const ruby = parts => parts.map(p => p.r
    ? `<ruby>${escapeHtml(p.t)}<rt>${escapeHtml(p.r)}</rt></ruby>`
    : escapeHtml(p.t)).join("");
  const html = segments.map((s, i) => s.b
    ? `<span class="w${s.rare ? " rare" : ""}${s.new ? " new" : ""}" data-i="${i}">${s.parts ? ruby(s.parts) : escapeHtml(s.t)}</span>`
    : escapeHtml(s.t)).join("");
  return markdown(html);
}

function markdown(html) {
  const inline = s => s
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  return html.trim().split(/\n{2,}/).map(block => {
    const lines = block.split("\n");
    if (lines.every(l => /^\s*[-*•]\s+/.test(l))) {
      return `<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
    }
    // A paragraph that ends in a list: split it so the bullets still render.
    const firstBullet = lines.findIndex(l => /^\s*[-*•]\s+/.test(l));
    if (firstBullet > 0 && lines.slice(firstBullet).every(l => /^\s*[-*•]\s+/.test(l))) {
      return `<p>${inline(lines.slice(0, firstBullet).join("<br>"))}</p>` +
        `<ul>${lines.slice(firstBullet).map(l => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
    }
    return `<p>${inline(lines.join("<br>"))}</p>`;
  }).join("");
}

// An element showing Japanese with furigana whose words can be clicked.
function richEl(tag, attrs, segments) {
  const node = el(tag, { ...attrs, class: `rich ${attrs.class || ""}`.trim() });
  node.segments = segments;
  node.innerHTML = renderRich(segments);
  return node;
}

function messageEl(msg) {
  const bubble = richEl("div", { class: "bubble" }, msg.segments || [{ t: msg.content }]);
  const isAssistant = msg.role === "assistant";
  return el("div", { class: `msg msg-${msg.role}`, "data-id": msg.id ?? "" },
    isAssistant && el("div", { class: "avatar", lang: "ja", title: msg.model || "" }, "先"),
    el("div", {},
      bubble,
      (msg.warnings || []).map(warningEl),
      isAssistant && msg.content?.trim() && el("div", { class: "msg-actions" },
        el("button", { type: "button", "aria-pressed": "false", title: "Read the reply aloud, English and Japanese",
          onclick: e => readAloud(msg.content, e.currentTarget, msg.id) }, icon("sound"), el("span", { class: "label" }, "Listen")),
        el("button", { type: "button", title: "Ask the same question on the whiteboard, drawn step by step",
          onclick: e => explainOnBoard(e.currentTarget.closest(".msg")) }, el("span", { class: "label" }, "Explain on the whiteboard"))),
      // Corrections this reply made, when a chat is opened again (a new reply's come with its done event).
      msg.mistakes?.length ? correctionCard(msg.mistakes, msg.mistakes.length) : null,
    ),
  );
}

// The question before a reply, on the whiteboard: it waits there to be drawn (a board counts in the day's allowance).
function explainOnBoard(reply) {
  let prev = reply?.previousElementSibling;
  while (prev && !prev.classList.contains("msg-user")) prev = prev.previousElementSibling;
  whiteboard.question = (prev?.querySelector(".bubble")?.textContent || "").trim().slice(0, 500);
  whiteboard.result = null;
  location.hash = "#board";
}

// Beside the chat: the corrections in it and the words saved from it (kept per chat in this browser).
function refreshChatSide() {
  const box = $("#chat-side-body");
  if (!box) return;
  const fixes = [...$("#messages").querySelectorAll(".correction .new")].map(n => n.textContent);
  const words = tutor.chatId ? prefs.get(`chat.words.${tutor.chatId}`, []) : [];
  box.replaceChildren(
    el("p", { class: "chat-side-label" }, `Corrections · ${fixes.length}`),
    fixes.length ? el("ul", { class: "chat-side-fixes", lang: "ja" }, fixes.map(f => el("li", {}, f)))
      : el("p", { class: "muted" }, "Write some Japanese: what Sensei corrects shows here, and goes to your reviews."),
    el("p", { class: "chat-side-label" }, `Words saved · ${words.length}`),
    words.length ? el("div", { class: "chat-side-words" }, words.map(w => el("a", { href: "#notebook", lang: "ja",
      onclick: () => prefs.set("notebook.tab", "words") }, w)))
      : el("p", { class: "muted" }, "Click any word in a reply to look it up and save it."));
}

// What Sensei corrected, the way the reviews will ask it: the old version struck out, the new one beside it.
function correctionCard(mistakes, saved) {
  return el("div", { class: "correction-card" },
    el("span", { class: "correction-label" }, mistakes.length === 1 ? "One fix" : `${mistakes.length} fixes`),
    mistakes.map(m => el("div", { class: "correction" },
      el("div", { class: "fix", lang: "ja" }, el("span", { class: "old" }, m.wrong), icon("arrow"), el("span", { class: "new" }, m.correct)),
      m.note && el("div", { class: "correction-note" }, m.note))),
    el("a", { class: "mistake-chip", href: "#notebook" }, icon("check"),
      saved === 1 ? "Saved to your reviews" : `${saved} saved to your reviews`));
}

// The app checked the tutor's kana against its romaji and they disagree.
function warningEl(w) {
  return el("div", { class: "check-warning" },
    el("strong", {}, icon("warn"), " Kana and romaji don't match. "),
    el("span", { lang: "ja" }, w.kana), " reads as “", w.expected, "”, but Sensei wrote “", w.written, "”. ",
    el("button", {
      type: "button",
      onclick: () => sendMessage(
        `In your last message you wrote ${w.kana} (${w.written}), but the kana reads "${w.expected}". ` +
        "Which one is correct? Please give me the corrected version."),
    }, "Ask Sensei to fix it"),
  );
}

/* word lookup popup */

let wordPopup = null;

function closeWordPopup() {
  wordPopup?.remove();
  wordPopup = null;
  document.querySelector(".w.selected")?.classList.remove("selected");
}

document.addEventListener("click", e => {
  const span = e.target.closest(".rich .w");
  if (span && account.website && !account.signedIn) return;  // the landing page's sample boards
  if (span) {
    const bubble = span.closest(".rich");
    const i = Number(span.dataset.i);
    // The next couple of words let the server find compounds (日本 + 人 = 日本人).
    const next = bubble.segments.slice(i + 1, i + 3).filter(s => s.b).map(s => s.t).join("");
    openWordPopup(span, bubble.segments[i], next);
  } else if (wordPopup && !e.target.closest(".word-popup")) {
    closeWordPopup();
  }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeWordPopup(); });

async function openWordPopup(span, seg, next) {
  closeWordPopup();
  span.classList.add("selected");
  const body = el("div", { class: "word-popup-body" }, el("p", { class: "muted" }, "Looking up…"));
  wordPopup = el("div", { class: "word-popup", role: "dialog", "aria-label": `Dictionary: ${seg.b}` },
    el("button", { class: "word-popup-close", type: "button", "aria-label": "Close", onclick: closeWordPopup }, "×"),
    body);
  document.body.append(wordPopup);
  placePopup(span);

  const conjugated = seg.t !== seg.b ? el("p", { class: "muted word-form" },
    el("span", { lang: "ja" }, seg.t), ` is a form of `, el("span", { lang: "ja" }, seg.b)) : "";

  let data;
  try {
    const params = new URLSearchParams({ q: seg.b, k: seg.k || "", next, p: seg.p || "" });
    data = await api.get(`/api/dict/lookup?${params}`);
  } catch (err) {
    body.replaceChildren(el("p", { class: "feedback bad" }, err.message));
    return;
  }
  if (!wordPopup) return; // closed while loading

  if (!data.available || !data.entries.length) {
    body.replaceChildren(
      el("div", { class: "word-head" },
        el("span", { class: "word-main", lang: "ja" }, seg.b),
        seg.k && seg.k !== seg.b && el("span", { class: "word-reading", lang: "ja" }, seg.k),
        speakButton(seg.b)),
      el("p", { class: "muted" }, seg.p),
      conjugated,
      el("p", { class: "muted" }, data.available
        ? "No dictionary entry found for this word."
        : "The dictionary isn't installed yet."));
    placePopup(span);
    return;
  }

  body.replaceChildren(
    conjugated,
    ...data.entries.map(entry => {
      // Show the spelling that was clicked: ます stays ます, not its rare kanji form 〼.
      const clicked = [...entry.kanji, ...entry.readings].includes(data.matched) ? data.matched : null;
      const main = clicked || entry.kanji[0] || entry.readings[0];
      const reading = entry.readings.includes(main) ? null : entry.readings[0];
      const save = el("button", { class: "btn btn-primary", type: "button", disabled: entry.saved }, entry.saved ? "Saved ✓" : "+ Save word");
      save.addEventListener("click", async () => {
        save.disabled = true;
        try {
          await api.post("/api/vocab", { entry_id: entry.id, word: main });
          save.textContent = "Saved ✓";
          flyToNotebook(save, main);
          if (tutor.chatId && !$("#view-tutor").hidden) {  // saved from a chat: listed beside it
            const key = `chat.words.${tutor.chatId}`, label = reading ? `${main} ${reading}` : main;
            prefs.set(key, [...new Set([...prefs.get(key, []), label])].slice(-30));
            refreshChatSide();
          }
          refreshBadge();
        } catch (err) {
          save.disabled = false;
          save.textContent = "Couldn't save";
        }
      });
      return el("div", { class: "word-entry" },
        el("div", { class: "word-head" },
          el("span", { class: "word-main", lang: "ja" }, main),
          reading && el("span", { class: "word-reading", lang: "ja" }, reading),
          entry.common && el("span", { class: "tag" }, "common"),
          entry.jlpt && el("span", { class: "tag tag-level", title: `On the JLPT ${entry.jlpt} word list` }, entry.jlpt),
          speakButton(reading || main)),
        el("ol", { class: "senses" }, entry.senses.slice(0, 4).map(s =>
          el("li", {},
            s.pos.length ? el("span", { class: "pos" }, s.pos[0].replace(/\s*\(.*\)$/, "")) : null,
            s.gloss.slice(0, 4).join("; ")))),
        save);
    }),
    el("p", { class: "credit" }, "Dictionary: JMdict (EDRDG, CC BY-SA 4.0)"));
  placePopup(span);
}

function placePopup(anchor) {
  if (!wordPopup) return;
  if (window.innerWidth <= 640) {  // bottom sheet on phones
    wordPopup.classList.add("sheet");
    return;
  }
  const r = anchor.getBoundingClientRect();
  const w = wordPopup.offsetWidth;
  const h = wordPopup.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  const below = r.bottom + 8 + h < window.innerHeight;
  wordPopup.style.left = `${left}px`;
  wordPopup.style.top = `${below ? r.bottom + 8 : Math.max(8, r.top - h - 8)}px`;
}

function scrollMessages(force = false) {
  const box = $("#messages");
  if (force || box.scrollHeight - box.scrollTop - box.clientHeight < 120) box.scrollTop = box.scrollHeight;
}

async function renderTutor() {
  if (await askAboutYouFirst("tutor")) return;
  bindTutorOnce();
  const furigana = $("#opt-furigana");
  furigana.checked = prefs.get("furigana", true);
  $("#messages").classList.toggle("no-furigana", !furigana.checked);

  await Promise.all([loadChatList(), refreshLlmLabel(), refreshAllowance()]);
  showAllowance($("#allowance"), "sensei");
  if (tutor.chatId) await openChat(tutor.chatId);
  else showChatEmpty();
  if (tutor.autoStart) {  // a lesson practice chat that was just created
    const text = tutor.autoStart;
    tutor.autoStart = null;
    sendMessage(text);
  }
  $("#composer-input").focus();
}

function bindTutorOnce() {
  if (tutor.bound) return;
  tutor.bound = true;

  const input = $("#composer-input");
  const autosize = () => { input.style.height = "auto"; input.style.height = `${input.scrollHeight}px`; };
  const voiceNote = $("#composer-voice");
  $("#composer").insertBefore(micButton({
    title: "Speak Japanese (click again to stop). You can edit the text before sending.",
    onInterim: text => { voiceNote.textContent = text; },
    onText: ({ text }) => {
      voiceNote.textContent = text ? "" : "Didn't catch anything. Try again, a little closer to the mic.";
      if (!text) return;
      input.value = input.value ? `${input.value} ${text}` : text;
      autosize();
      input.focus();
    },
    onError: message => { voiceNote.textContent = message; },
  }), $("#composer-send"));
  input.addEventListener("input", autosize);
  input.addEventListener("keydown", e => {
    if (e.key === "Escape" && tutor.busy && !e.isComposing) { e.preventDefault(); tutor.abort?.abort(); return; }
    // isComposing: Enter is confirming a Japanese IME conversion, not sending.
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $("#composer").requestSubmit();
    }
  });
  $("#composer").addEventListener("submit", e => {
    e.preventDefault();
    // The button is Stop while Sensei writes; Enter in the box doesn't stop anything.
    if (tutor.busy && e.submitter === $("#composer-send")) { tutor.abort?.abort(); return; }
    const text = input.value.trim();
    if (!text || tutor.busy) return;
    input.value = "";
    autosize();
    sendMessage(text);
  });

  $("#opt-furigana").addEventListener("change", e => {
    prefs.set("furigana", e.target.checked);
    $("#messages").classList.toggle("no-furigana", !e.target.checked);
  });
  $("#chat-new").addEventListener("click", () => {
    tutor.chatId = null;
    prefs.set("chat.current", null);
    showChatEmpty();
    loadChatList();
    $("#chat-list").classList.remove("open");
    input.focus();
  });
  $("#chat-list-toggle").addEventListener("click", () => $("#chat-list").classList.toggle("open"));
  $("#messages").addEventListener("scroll", () => { if (!wordPopup?.classList.contains("sheet")) closeWordPopup(); });
  $("#llm-settings-btn").addEventListener("click", toggleLlmSettings);
}

async function loadChatList() {
  const { chats } = await api.get("/api/chats");
  $("#chat-items").replaceChildren(...chats.map(c =>
    el("div", {
      class: `chat-item${c.id === tutor.chatId ? " active" : ""}`,
      onclick: () => {
        if (c.scenario) { location.hash = `#talk/${c.id}`; return; }
        openChat(c.id);
        $("#chat-list").classList.remove("open");
      },
    },
      el("span", { title: c.title }, c.scenario ? [icon("talk"), " ", c.title] : c.title),
      el("button", {
        type: "button", title: "Delete chat", "aria-label": "Delete chat",
        onclick: async e => {
          e.stopPropagation();
          if (!confirm(`Delete “${c.title}”? This can't be undone.`)) return;
          await api.delete(`/api/chats/${c.id}`);
          if (c.id === tutor.chatId) { tutor.chatId = null; prefs.set("chat.current", null); showChatEmpty(); }
          loadChatList();
        },
      }, "×"),
    )));
}

async function openChat(id) {
  let chat;
  try { chat = await api.get(`/api/chats/${id}`); }
  catch { tutor.chatId = null; prefs.set("chat.current", null); return showChatEmpty(); }
  if (chat.scenario) { tutor.chatId = null; prefs.set("chat.current", null); return showChatEmpty(); }
  tutor.chatId = id;
  prefs.set("chat.current", id);
  $("#chat-title").textContent = chat.title;
  const lessonLink = $("#chat-lesson-link");
  lessonLink.hidden = !chat.lesson_id;
  if (chat.lesson_id) lessonLink.href = `#lessons/${chat.lesson_id}`;
  for (const item of document.querySelectorAll(".chat-item")) item.classList.remove("active");
  loadChatList();
  if (!chat.messages.length) {
    if (chat.lesson_id) return $("#messages").replaceChildren(); // practice is about to start
    return showChatEmpty();
  }
  $("#messages").replaceChildren(...chat.messages.map(messageEl));
  const last = chat.messages[chat.messages.length - 1];
  if (last.role === "user") $("#messages").append(errorEl("This message has no reply yet."));
  refreshChatSide();
  scrollMessages(true);
}

function showChatEmpty() {
  $("#chat-title").textContent = "Sensei";
  later(refreshChatSide, 0);
  $("#chat-lesson-link").hidden = true;
  $("#messages").replaceChildren(el("div", { class: "chat-empty" },
    el("div", { class: "avatar", lang: "ja" }, "先"),
    el("h2", {}, "こんにちは! I'm Sensei, your Japanese teacher."),
    el("p", {}, "Ask me anything about Japanese, or try writing a sentence and I'll correct it. " +
      "I know which kana you've learned, so I'll keep things at your level."),
    el("div", { class: "starters" }, STARTERS.map(([title, sub, prompt]) =>
      el("button", { class: "starter", type: "button", onclick: () => sendMessage(prompt) },
        title, el("small", { lang: "ja" }, sub)))),
    el("a", { class: "talk-invite", href: "#talk" },
      el("span", { class: "talk-invite-icon" }, icon("talk")),
      el("span", {}, el("strong", {}, "Talk with Sensei"),
        el("small", {}, "Speak Japanese out loud: free talk or role-plays like ordering at a café"))),
  ));
}

function errorEl(message) {
  return el("div", { class: "msg msg-assistant msg-error" },
    el("div", { class: "avatar", lang: "ja" }, "先"),
    el("div", {},
      el("div", { class: "bubble" }, message),
      el("div", { class: "msg-actions" },
        el("button", { type: "button", onclick: e => { e.target.closest(".msg").remove(); sendMessage(null); } },
          icon("replay"), "Try again"))));
}

// While Sensei writes, Send becomes Stop (so does Esc in the box).
function composerBusy(on) {
  const send = $("#composer-send");
  send.disabled = false;
  send.classList.toggle("btn-stop", on);
  send.replaceChildren(...(on ? [icon("stop"), "Stop"] : ["Send"]));
  send.title = on ? "Stop Sensei's reply (Esc)" : "";
}

// A reply the learner stopped: what was written so far stays on screen, but isn't saved.
function stoppedEl(partial) {
  const bubble = partial ? el("div", { class: "bubble" }) : "";
  if (bubble) bubble.innerHTML = renderRich([{ t: partial }]);
  return el("div", { class: "msg msg-assistant msg-stopped" },
    el("div", { class: "avatar", lang: "ja" }, "先"),
    el("div", {}, bubble,
      el("div", { class: "msg-actions" },
        el("span", { class: "muted" }, partial ? "You stopped Sensei here. This part isn't saved." : "You stopped Sensei."),
        el("button", { type: "button", onclick: e => { e.target.closest(".msg").remove(); sendMessage(null); } },
          icon("replay"), "Ask again"))));
}

async function sendMessage(text) {
  if (tutor.busy) return;
  tutor.busy = true;
  tutor.abort = new AbortController();
  composerBusy(true);
  const box = $("#messages");
  let pending = null, reply = "";
  const fresh = [];  // the reply's newest pieces, still inking in (inkWords)

  try {
    if (!tutor.chatId) {
      const chat = await api.post("/api/chats", {});
      tutor.chatId = chat.id;
      prefs.set("chat.current", chat.id);
      box.replaceChildren();
    }

    let userEl = null;
    if (text) {
      userEl = messageEl({ role: "user", content: text });
      box.append(userEl);
    }
    const bubble = el("div", { class: "bubble" }, writingMark());
    pending = el("div", { class: "msg msg-assistant" },
      el("div", { class: "avatar", lang: "ja" }, "先"), el("div", {}, bubble));
    box.append(pending);
    scrollMessages(true);

    const res = await apiFetch(`/api/chats/${tutor.chatId}/messages`, {
      method: "POST",
      signal: tutor.abort.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text }),
    });
    if (res.status === 429) {  // too fast, or today's allowance is used: give the text back to send later
      const { detail } = await res.json().catch(() => ({}));
      userEl?.remove();
      pending.replaceWith(res.headers.get(UPGRADE_HEADER) === "plus" ? upgradeCard(detail)
        : el("div", { class: "notice" }, detail || "You're going a little fast. Try again in a moment."));
      const input = $("#composer-input");
      if (text && !input.value) { input.value = text; input.dispatchEvent(new Event("input")); }
      scrollMessages();
      return;
    }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || res.statusText);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const handle = event => {
      if (event.type === "user" && userEl) {
        const fresh = messageEl(event.message);
        userEl.replaceWith(fresh);
        userEl = fresh;
      } else if (event.type === "notice") {
        pending.before(el("div", { class: "notice" }, event.message));
      } else if (event.type === "delta") {
        reply += event.text;
        fresh.push({ n: event.text.length, at: performance.now() });
        bubble.innerHTML = renderRich([{ t: reply }]);
        inkWords(bubble, fresh);  // the new words come out of a soft blur
        scrollMessages();
      } else if (event.type === "done") {
        const done = messageEl(event.message);
        if (event.mistakes_saved) {
          done.lastChild.append(correctionCard(event.mistakes || [], event.mistakes_saved));
          refreshBadge();
        }
        pending.replaceWith(done);
        const fixes = done.querySelector(".correction-card");
        if (fixes) unfold(fixes);
        scrollMessages();
      } else if (event.type === "error") {
        pending.replaceWith(errorEl(event.message));
        scrollMessages();
      }
    };

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut;
      while ((cut = buffer.indexOf("\n\n")) !== -1) {
        const chunk = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        if (chunk.startsWith("data: ")) handle(JSON.parse(chunk.slice(6)));
      }
    }
  } catch (err) {
    if (err.name === "AbortError") {
      if (pending?.isConnected) pending.replaceWith(stoppedEl(reply));
      scrollMessages();
    } else {
      box.querySelector(".msg-assistant:last-child .typing")?.closest(".msg")?.remove();
      box.append(errorEl(`Couldn't reach Sensei: ${err.message}`));
    }
  } finally {
    tutor.busy = false;
    tutor.abort = null;
    composerBusy(false);
    refreshChatSide();
    refreshAllowance().then(() => showAllowance($("#allowance"), "sensei"));
    loadChatList().then(() => {
      const active = $(".chat-item.active span");
      if (active) $("#chat-title").textContent = active.textContent;
    });
  }
}

/* ================= talk mode: a spoken conversation (app/talk.py) ================= */

async function renderTalk() {
  if (await askAboutYouFirst("talk")) return;
  const body = $("#talk-body");
  body.classList.add("bare");
  if (routeArg) return renderTalkChat(body, Number(routeArg));
  const [{ scenarios }, { chats }] = await Promise.all([api.get("/api/talk/scenarios"), api.get("/api/chats"), ttsChecked]);
  const recent = chats.filter(c => c.scenario).slice(0, 6);
  const titles = Object.fromEntries(scenarios.map(sc => [sc.id, sc]));
  const lake = talkLake();
  body.replaceChildren(talkPage(
    talkHead("Talk", "会話", "Speak Japanese out loud; Sensei answers."), lake,
    talkReadiness(),
    el("ul", { class: "talk-scenes" }, scenarios.map(sc => el("li", {},
      el("button", { type: "button", onclick: e => { const pick = e.currentTarget; pick.disabled = true; startTalk(sc.id).catch(err => { pick.disabled = false; lake.fail(err); }); } },
        el("b", {}, sc.title), el("span", { lang: "ja" }, sc.jp), el("small", {}, sc.goal))))),
    recent.length ? el("section", { class: "talk-recent" },
      el("h2", {}, "Continue a conversation"),
      el("ul", { class: "talk-scenes" }, recent.map(c => el("li", {}, el("a", { href: `#talk/${c.id}` },
        el("b", {}, c.title), el("span", { lang: "ja" }, titles[c.scenario]?.jp || ""),
        el("small", {}, new Date(c.updated_at * 1000).toLocaleDateString())))))) : ""));
  lake.draw();
  lake.be("pick", { title: "Talk with Sensei", sub: "Choose a scene to begin." });
}

async function startTalk(scenario) {
  const chat = await api.post("/api/talk", { scenario });
  location.hash = `#talk/${chat.id}`;
}

// Talk's page: its name over the lake, and beside them (above the lake on a phone) what is said.
function talkPage(head, lake, ...said) {
  return el("div", { class: "talk-page" }, head, lake.node,
    el("section", { class: "talk-said", "aria-label": "The conversation" },
      el("nav", { class: "talk-modes", "aria-label": "How to talk with Sensei" },
        el("a", { href: "#tutor" }, "Chat"),
        el("a", { href: "#talk", "aria-current": "page" }, "Talk"),
        el("a", { href: "#board" }, "Whiteboard")),
      ...said));
}

const talkHead = (title, jp, sub, more = "") => el("header", { class: "talk-head" },
  el("h1", {}, title, " ", el("span", { lang: "ja" }, jp)), el("p", {}, sub, " ", more));

// Whether Talk can write down what the learner says: Gemini on the website, Whisper in the local app.
const talkHears = () => speechStatus?.talk === "gemini" || !!speechStatus?.model_ready;

// What the page can and can't do right now: hear the learner (Whisper or Gemini) and speak (VOICEVOX).
function talkReadiness() {
  const box = el("div", { class: "talk-ready" });
  refreshSpeechStatus().then(status => {
    const notes = [];
    if (status?.talk === "gemini") { /* the website: nothing to install */ }
    else if (!status?.available) notes.push("Speech recognition isn't installed, so you'll type instead of speaking.");
    else if (!status.model_ready) {
      api.post("/api/speech/prepare", {});
      notes.push("The speech model is downloading (about 480 MB, one time). Until it's ready you can type.");
    }
    if (!tts.running) notes.push(tts.installed ? "VOICEVOX is still starting; Sensei uses the browser's voice for now."
      : "VOICEVOX isn't installed, so Sensei uses the browser's voice.");
    box.replaceChildren(...notes.map(n => el("p", { class: "muted" }, n)));
  });
  return box;
}

/* ----- the lake: the moon is the microphone, the water carries Sensei's voice ----- */

// Where everything stands on a lake `w` by `h` pixels with `n` lanterns on its near shore: the moon's centre and
// radius, where the water begins and ends, each lantern's [x, the ground under it] and the room for its label.
function lakePlan(w, h, stacked, n) {
  const r = stacked ? 49 : Math.min(h * .128, w * .19), cx = stacked ? w / 2 : (w - 70) / 2, cy = stacked ? r + 10 : h * .31;
  const water = h * (stacked ? .535 : .585), shore = h * (stacked ? .712 : .8), swell = stacked ? 3 : 6, tall = stacked ? 24 : 40;
  const from = stacked ? 0 : 30, room = stacked ? w : w - 130, step = Math.min(stacked ? .32 : .3, .9 / Math.max(1, n));
  const lamps = Array.from({ length: n }, (_, i) => { const x = from + room * (.5 + (i - (n - 1) / 2) * step); return [x, shore + swell * Math.sin(x / w * 6)]; });
  return { w, h, stacked, r, cx, cy, water, shore, swell, tall, lamps, label: Math.min(120, room * step - 6) };
}

// How loud a recording is, 25 times a second, against its loudest moment.
function loudnessOf(samples, rate) {
  const step = Math.max(1, Math.round(rate / 25)), out = [];
  for (let i = 0; i < samples.length; i += step) {
    let sum = 0;
    const end = Math.min(samples.length, i + step);
    for (let j = i; j < end; j++) sum += samples[j] * samples[j];
    out.push(Math.sqrt(sum / (end - i)));
  }
  const top = Math.max(...out, 1e-4);
  return out.map(v => v / top);
}

// The browser's own voice can't be measured: the water keeps a speaking rhythm instead.
const murmur = t => Math.abs(Math.sin(t * 8.5)) ** .6 * (.62 + .38 * Math.sin(t * 2.7 + 1)) * (Math.sin(t * 1.9) > -.93 ? 1 : .1);

// When each piece of a reply is said, as [its sentence, how far into the sentence it begins (0 to 1)].
function whenSaid(pieces) {
  const out = [], sizes = [0];
  let ended = false;
  for (const piece of pieces) {
    const stop = /^[\s。！？!?」』）)]+$/.test(piece);
    if (ended && !stop) { sizes.push(0); ended = false; }
    out.push([sizes.length - 1, sizes.at(-1)]);
    sizes[sizes.length - 1] += piece.length;
    if (/[。！？!?][」』）)]*\s*$/.test(piece)) ended = true;
  }
  return out.map(([s, at]) => [s, sizes[s] ? at / sizes[s] : 0]);
}

const TALK_MOON = `<defs><radialGradient id="talk-halo"><stop offset=".48" stop-color="rgb(var(--moonlight))" stop-opacity=".5"/>
    <stop offset="1" stop-color="rgb(var(--moonlight))" stop-opacity="0"/></radialGradient></defs>
  <circle class="talk-shine" cx="100" cy="100" r="170" fill="url(#talk-halo)"/><circle class="talk-dark" cx="100" cy="100" r="98"/><path class="talk-lit"/>
  <g class="talk-seas"><circle cx="74" cy="72" r="19"/><circle cx="106" cy="58" r="10"/><circle cx="126" cy="112" r="24"/><circle cx="80" cy="132" r="11"/></g>
  <circle class="talk-pause" cx="100" cy="100" r="110" pathLength="100" transform="rotate(-90 100 100)"/>
  <g class="talk-cloud"><path d="M-22 128a20 20 0 0 1 8-38a34 34 0 0 1 62-13a30 30 0 0 1 50 7a25 25 0 0 1 41 18a14 14 0 0 1 2 26z" opacity=".94"/>
    <path d="M78 166a15 15 0 0 1 4-29a26 26 0 0 1 48-8a23 23 0 0 1 40 6a19 19 0 0 1 28 15a9 9 0 0 1 0 16z" opacity=".8"/></g>`;
const TALK_LAMP = `<path class="post" d="M-9 0V-58H11M9-58V-53"/><circle class="flame" cx="9" cy="-38" r="36" fill="url(#talk-light)"/>
  <ellipse class="paper" cx="9" cy="-38" rx="11" ry="14"/><ellipse class="flame fire" cx="9" cy="-38" rx="11" ry="14"/>
  <path class="ribs" d="M-1-43H19M-2-38H20M-1-33H19"/><path class="post" d="M4-52H14M4-24H14"/>`;
const TALK_PINE = "M0-3.2L.9-1.9H.45L1.25-.85H.6L1.5 0H-1.5L-.6-.85H-1.25L-.45-1.9H-.9Z";

// The lake and what can be done there. be(mode, what) is whose turn it is: "idle" (the learner's: a dark moon, still
// water), "listening" (the moon fills with their voice), "thinking" (a cloud over it), "speaking" (a full moon, rings
// on the water), "done" or "pick". voice() is how loud it is just now, from 0 to 1. `goals` are the scene's steps, a
// lantern on the shore for each; without them the lanterns are only there.
function talkLake(goals = null) {
  const land = svg("svg", { class: "talk-land", "aria-hidden": "true" });
  const face = drawing("0 0 200 200", TALK_MOON), badge = el("span", { class: "talk-badge" });
  const moon = el("button", { class: "talk-moon", type: "button", "aria-describedby": "talk-status" }, face, badge);
  const title = el("b"), sub = el("span"), status = el("div", { class: "talk-status", id: "talk-status", role: "status" }, title, sub);
  const names = (goals || []).map(g => el("li", {}, g)), list = goals?.length ? el("ol", { class: "talk-goals", "aria-label": "Your goal" }, names) : "";
  const controls = el("div", { class: "talk-controls" }), seal = sealMark("済", "Done");
  seal.hidden = true;
  const node = el("section", { class: "talk-lake", "aria-label": "Your turn and Sensei's" }, land, moon, status, list, controls, seal);
  const part = Object.fromEntries(["shine", "lit", "seas", "pause", "cloud"].map(k => [k, face.querySelector(`.talk-${k}`)]));
  const lit = Array.from({ length: goals ? names.length : 3 }, () => false);
  let plan = null, glade = [], rings = null, mode = "", light = 0, aim = 0, stir = 0, clock = 0, last = 0, frame = 0, nextRing = 0, voice = null, each = null;

  function draw() {
    const w = node.clientWidth, h = node.clientHeight, stacked = w >= node.parentNode?.clientWidth - 2;
    if (!w || (plan?.w === w && plan.h === h && plan.stacked === stacked)) return;
    plan = lakePlan(w, h, stacked, lit.length);
    const { r, cx, cy, water, shore, swell, tall, lamps, label } = plan, n = v => v.toFixed(1);
    const wave = (y, a, k, p) => { let d = ""; for (let x = -10; x <= w + 20; x += 18) d += `L${n(x)} ${n(y + a * Math.sin(x / w * k + p) + a * .5 * Math.sin(x / w * k * 2.3 + p))}`; return d; };
    let seed = 9;
    const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const sky = Array.from({ length: stacked ? 26 : 70 }, () => `<circle cx="${n(chance() * w)}" cy="${n(chance() * water * .72)}" r="${n(.5 + chance() * .8)}" opacity="${n(.2 + chance() * .5)}"/>`).join("");
    const town = [[.07, 1], [.1, .6], [.13, 1], [.2, .7], [.71, .8], [.74, 1], [.77, .6]].map(([k, o]) =>
      `<path d="M${n(w * k)} ${n(water - 5)}h3" opacity="${o}"/><path d="M${n(w * k)} ${n(water + 10)}h3" stroke-width="13" opacity="${n(o * .22)}"/>`).join("");
    const edge = `M${w + 2} 0H${w - 34}C${w - 74} ${h * .14} ${w - 30} ${h * .27} ${w - 50} ${h * .42}C${w - 66} ${h * .55} ${w - 104} ${h * .62} ${w - 112} ${h * .72}C${w - 118} ${h * .78} ${w - 150} ${h * .8} ${w - 190} ${h * .83}H${w + 2}Z`;
    land.setAttribute("viewBox", `0 0 ${w} ${h}`);
    land.innerHTML = `<defs><linearGradient id="talk-sky" x2="0" y2="1"><stop class="sky-1"/><stop class="sky-2" offset="1"/></linearGradient>
        <linearGradient id="talk-water" x2="0" y2="1"><stop class="lake-1"/><stop class="lake-2" offset="1"/></linearGradient>
        <radialGradient id="talk-light"><stop stop-color="rgb(var(--moonlight))" stop-opacity=".55"/><stop offset="1" stop-color="rgb(var(--moonlight))" stop-opacity="0"/></radialGradient>
        <clipPath id="talk-wet"><rect y="${n(water)}" width="${w}" height="${n(shore - water + 14)}"/></clipPath></defs>
      <rect width="${w}" height="${n(water + 2)}" fill="url(#talk-sky)"/><g class="talk-stars">${sky}</g>
      <path class="hill-far" d="M0 ${n(water)}${wave(water - (stacked ? 26 : 58), stacked ? 9 : 20, 7, .4)}V${n(water)}Z"/><path class="hill-mid" d="M0 ${n(water)}${wave(water - (stacked ? 10 : 22), stacked ? 5 : 10, 9, 2.6)}V${n(water)}Z"/>
      <rect y="${n(water)}" width="${w}" height="${n(shore - water + 30)}" fill="url(#talk-water)"/><g class="talk-town">${town}</g>
      <g clip-path="url(#talk-wet)"><g class="talk-rings"></g><g class="talk-glade">${"<path/>".repeat(stacked ? 6 : 9)}</g></g>
      <path class="talk-near" d="M-10 ${h + 5}${wave(shore, swell, 6, 0)}V${h + 5}Z"/>
      ${lamps.map(([x, y]) => `<g class="talk-lamp" transform="translate(${n(x)} ${n(y + 4)}) scale(${n(tall / 42 * 10) / 10})">${TALK_LAMP}</g>`).join("")}
      ${stacked ? "" : `<path class="talk-near" d="${edge}"/>${[[50, .45, 17], [84, .61, 22]].map(([x, y, s]) => `<path class="talk-pine" d="${TALK_PINE}" transform="translate(${w - x} ${n(h * y)}) scale(${s})"/>`).join("")}`}`;
    glade = [...land.querySelectorAll(".talk-glade path")];
    rings = land.querySelector(".talk-rings");
    Object.assign(moon.style, { width: `${2 * r}px`, height: `${2 * r}px`, left: `${cx - r}px`, top: `${cy - r}px` });
    Object.assign(status.style, { left: `${cx}px`, top: `${cy + r + (stacked ? 17 : 27)}px` });
    Object.assign(seal.style, { left: `${cx + r * .62}px`, top: `${cy + r * .34}px` });
    names.forEach((li, i) => Object.assign(li.style, { left: `${lamps[i][0]}px`, top: `${lamps[i][1] + 9}px`, width: `${label}px` }));
    lit.forEach((on, i) => show(i));
    paint();
  }

  // The moon as full as `light`, and its path over the water, shaken by the voice.
  function paint() {
    if (!plan) return;
    const { r, cx, water, shore, stacked } = plan, glow = mode === "listening" ? stir : 0;
    part.lit.setAttribute("d", light < .01 ? "" : moonPath(100, 100, 97, light > .99 ? 1 : light));
    part.seas.style.opacity = .2 * Math.max(0, light - .5);
    part.shine.style.opacity = Math.min(1, .1 + light * .6 + glow * .5);
    part.shine.setAttribute("r", 170 + glow * 55);
    glade.forEach((path, i) => {
      const k = (i + .5) / glade.length, y = water + 4 + k * (shore - water - (stacked ? 36 : 64));
      const half = r * (.62 - .34 * Math.sin(k * 3)) * (1 + .1 * Math.sin(i * 2.4)) * (1 + stir * .45 * Math.sin(clock * 7 + i * 2.3));
      const x = cx + Math.sin(i * 1.9) * 3 + stir * (4 + 10 * k) * Math.sin(clock * 5 + i * 1.4);
      path.setAttribute("d", `M${(x - half).toFixed(1)} ${y.toFixed(1)}H${(x + half).toFixed(1)}`);
      path.setAttribute("stroke-width", (2 + k * 2.5) * (stacked ? .7 : 1));
      path.setAttribute("stroke-opacity", ((.07 + .6 * light) * (1 - .45 * k)).toFixed(2));
    });
  }

  // A ring spreads from under the moon: a small one for a sound of Sensei's, a wide one for the learner's words.
  function ring(wide = false) {
    if (!motionOK() || !rings) return;
    const { w, cx, water, shore } = plan, rx = wide ? w * .75 : w * (.26 + .3 * stir);
    const one = svg("ellipse", { cx, cy: water + (shore - water) * .34, rx, ry: rx * .2, "vector-effect": "non-scaling-stroke" });
    rings.append(one);
    anim(one, [{ transform: "scale(.05)", opacity: wide ? .7 : .3 + .5 * stir }, { transform: "scale(1)", opacity: 0 }],
      { duration: wide ? 2600 : 2100, easing: "cubic-bezier(.2,.5,.5,1)", fill: "both" }).finished.then(() => one.remove(), () => {});
  }

  // Frames are drawn only while there is a voice or the light is still changing. With reduced motion the water stays
  // still and the moon changes at once, but it still fills while the learner speaks: it says they are heard.
  function tick(now) {
    const dt = Math.min(.05, (now - last) / 1000), loud = voice ? voice() : 0;
    last = now;
    clock += dt;
    if (motionOK()) stir += (loud - stir) * Math.min(1, dt * (loud > stir ? 16 : 5));
    if (mode === "listening") aim = Math.min(1, aim + loud * dt * .52);
    light += (aim - light) * (motionOK() ? Math.min(1, dt * (mode === "listening" ? 9 : 3.2)) : 1);
    if (mode === "speaking" && loud > .5 && clock > nextRing) { ring(); nextRing = clock + .3; }
    each?.();
    if (!voice && stir < .004 && Math.abs(aim - light) < .004) { frame = 0; stir = 0; light = aim; }
    else if (node.isConnected) frame = requestAnimationFrame(tick);
    else frame = 0;
    paint();
  }
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };

  const LABEL = { listening: "Stop: I've finished speaking", thinking: "Stop Sensei" };
  function be(next, { title: t, sub: s = "", hear = null, stop = next === "listening" || next === "thinking", off = false } = {}) {
    const was = mode;
    mode = next;
    node.dataset.turn = next;
    if (t) title.replaceChildren(t);
    sub.textContent = s;
    voice = hear;
    badge.hidden = next === "done" || next === "pick";
    badge.replaceChildren(icon(stop ? "stop" : "mic"));
    moon.disabled = off || badge.hidden;
    moon.setAttribute("aria-label", LABEL[next] || (stop ? "Stop Sensei" : "Speak"));
    controls.hidden = badge.hidden;
    seal.hidden = true;
    pause(0);
    if (next !== was) {
      aim = next === "idle" || next === "listening" ? 0 : next === "thinking" ? Math.max(aim, .35) : 1;
      for (const a of part.cloud.getAnimations()) a.cancel();
      part.cloud.style.opacity = next === "thinking" ? 1 : 0;
      if (motionOK() && next === "thinking") {
        anim(part.cloud, [{ opacity: 0, transform: "translateX(-90px)" }, { opacity: 1, transform: "none" }], { duration: 900 });
        part.cloud.animate([{ transform: "none" }, { transform: "translateX(26px)" }], { duration: 4200, delay: 900, direction: "alternate", iterations: Infinity, easing: "ease-in-out" });
      } else if (motionOK() && was === "thinking") {
        anim(part.cloud, [{ opacity: 1, transform: "translateX(8px)" }, { opacity: 0, transform: "translateX(120px)" }], { duration: 900, easing: "ease-out" });
      }
    }
    wake();
  }
  // Hands-free, a pause closes this ring around the moon (1: closed, and the turn is over).
  function pause(share) {
    part.pause.style.strokeDasharray = `${share * 100} 100`;
    part.pause.style.opacity = share > .06 ? 1 : 0;
  }

  function show(i, fresh = false) {
    const lamp = land.querySelectorAll(".talk-lamp")[i];
    lamp?.classList.toggle("lit", lit[i]);
    if (names[i]) {
      names[i].classList.toggle("done", lit[i]);
      names[i].replaceChildren(goals[i], lit[i] ? el("span", { role: "img", "aria-label": "done" }, " ✓") : "");
    }
    if (!fresh || !lit[i] || !lamp) return;
    for (const flame of lamp.querySelectorAll(".flame")) {
      anim(flame, (motionOK() ? [[0, 0], [.8, .18], [.3, .3], [1, .5], [.62, .64], [1, 1]] : [[0, 0], [1, 1]]).map(([opacity, offset]) => ({ opacity, offset })),
        { duration: motionOK() ? 1300 : 160, delay: 300, easing: "linear" });
    }
  }
  function goal(i, on, fresh) { if (lit[i] !== on) { lit[i] = on; show(i, fresh); } }
  function finish() { seal.hidden = false; stamp(seal, motionOK() ? 900 : 0); }

  const watch = new ResizeObserver(() => requestAnimationFrame(draw));
  watch.observe(node);
  onCleanup(() => { watch.disconnect(); cancelAnimationFrame(frame); });
  return { node, moon, controls, draw, be, pause, ring, goal, finish, say: s => { sub.textContent = s; },
    fail: err => { if (!err.signedOut) sub.textContent = err.status === 429 ? err.message : `Something went wrong: ${err.message}`; },
    whileDrawn: fn => { each = fn; }, allLit: () => lit.length > 0 && lit.every(Boolean) };
}

// Plays Sensei's reply sentence by sentence as it streams in; audio is fetched ahead in order.
// Japanese in VOICEVOX's voice, English (the translation, a tip) in the app's English voice, the
// browser's voices without them. level() is how loud the voice is now, and said() how far the Japanese
// has come: [the sentence, how much of it (0 to 1)], past the last one once the Japanese is over.
function speechQueue() {
  let chain = Promise.resolve();
  let stopped = false;
  let audio = null;
  let sentence = -1, now = null;
  // The loudness is read from a copy of the recording, so the sound itself plays as it always has.
  const loudness = async blob => {
    try {
      const sound = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await blob.arrayBuffer());
      return loudnessOf(sound.getChannelData(0), sound.sampleRate);
    } catch { return null; }
  };
  const rhythm = () => murmur(performance.now() / 1000);
  const browser = (text, lang) => new Promise(resolve => {
    const voice = lang === "en" ? enVoice : jaVoice;
    if (!voice) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = lang === "en" ? voice.lang : "ja-JP";
    u.rate = lang === "en" ? 1 : 0.9;
    now = { level: () => 0, at: () => 0 };
    u.onstart = () => {  // about seven characters a second: this voice doesn't say how far it has come
      const began = performance.now();
      now = { level: rhythm, at: () => Math.min(1, (performance.now() - began) * .007 / text.length) };
    };
    u.onend = u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
  const play = (text, lang, { blob, loud }) => new Promise(resolve => {
    if (stopped) return resolve();
    if (!blob) return browser(text, lang).then(resolve);
    const url = URL.createObjectURL(blob);
    const sound = audio = new Audio(url);
    now = { level: () => sound.paused ? 0 : loud ? loud[Math.floor(sound.currentTime * 25)] || 0 : rhythm(),
      at: () => sound.duration ? sound.currentTime / sound.duration : 0 };
    const end = () => { URL.revokeObjectURL(url); resolve(); };
    audio.addEventListener("ended", end);
    audio.addEventListener("error", end);
    audio.play().catch(end);
  });
  const queue = (text, lang, onStart) => {
    text = text.trim();
    if (!text || stopped) return;
    const server = lang === "en" ? serverEnglish() : tts.running;
    const recording = server && text.length <= 300
      ? apiFetch(`/api/tts${lang === "en" ? "/en" : ""}?text=${encodeURIComponent(text)}`)
        .then(r => r.ok ? r.blob() : null).then(async blob => ({ blob, loud: blob && await loudness(blob) })).catch(() => ({}))
      : Promise.resolve({});
    chain = chain.then(async () => {
      const sound = await recording;
      if (!stopped) onStart?.();
      return play(text, lang, sound).then(() => { now = null; });
    });
  };
  return {
    add(text) { queue(text, "ja", () => { sentence++; }); },
    // English that may hold Japanese: a voice per sentence, as on the whiteboard. onStart runs as it begins.
    addMixed(text, onStart) {
      let runs = speechRuns(text);
      if (serverEnglish()) runs = voiceRuns(runs);
      runs.forEach((r, i) => queue(r.text, r.lang, () => { sentence = Infinity; if (i === 0) onStart?.(); }));
    },
    level: () => now ? now.level() : 0,
    said: () => [sentence, now ? now.at() : sentence < 0 ? 0 : 1],
    finished: () => chain,
    stop() { stopped = true; now = null; audio?.pause(); if ("speechSynthesis" in window) speechSynthesis.cancel(); },
  };
}

// Records one turn. Hands-free: stops by itself after a pause once the learner has spoken
// (or after 10 s of silence: `heard` is then false). onLevel(0..1) is how loud they are, and
// onPause(0..1) how near their pause is to ending the turn.
async function recordTurn({ handsFree, onLevel, onPause }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]
    .find(t => window.MediaRecorder?.isTypeSupported(t)) || "";
  const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  recorder.addEventListener("dataavailable", e => { if (e.data.size) chunks.push(e.data); });
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const began = performance.now();
  let floor = null, heard = false, lastLoud = began;

  const finished = new Promise(resolve => recorder.addEventListener("stop", () => {
    clearInterval(timer);
    stream.getTracks().forEach(t => t.stop());
    ctx.close();
    onLevel?.(0);
    resolve({ blob: new Blob(chunks, { type: recorder.mimeType }), heard });
  }));
  const stop = () => { if (recorder.state === "recording") recorder.stop(); return finished; };
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    const rms = Math.sqrt(samples.reduce((a, v) => a + v * v, 0) / samples.length);
    const now = performance.now();
    if (now - began < 300) { floor = Math.max(floor ?? 0, rms); return; }  // the room's own noise
    const loud = rms > Math.max((floor ?? 0) * 2.5, 0.012);
    if (loud) { heard = true; lastLoud = now; }
    onLevel?.(loud ? Math.min(1, rms * 12) : 0);
    if (handsFree && heard) onPause?.(Math.min(1, (now - lastLoud) / 1300));
    if (now - began > 25000) stop();                                   // a turn, not a speech
    else if (handsFree && heard && now - lastLoud > 1300) stop();      // they paused: their turn is over
    else if (handsFree && !heard && now - began > 10000) stop();       // nobody spoke
  }, 50);
  recorder.start();
  return { stop, finished, heard: () => heard };
}

/* ----- what is said ----- */

function talkMessageEl(msg) {
  if (msg.role === "user") return el("li", { class: "talk-you" }, richEl("div", { class: "jp-line", lang: "ja" }, msg.segments || [{ t: msg.content }]));
  const t = msg.talk;
  const english = el("div", { class: "talk-en", title: "Show the English", onclick: e => e.currentTarget.classList.add("shown") }, t.en);
  const hint = el("div", { class: "talk-say", hidden: true },
    el("span", { class: "talk-say-label" }, "You could say"),
    richEl("div", { class: "jp-line", lang: "ja" }, t.say_segments),
    el("div", { class: "talk-romaji" }, t.say_romaji),
    el("button", { class: "speak", type: "button", title: "Hear it", "aria-label": "Hear it", onclick: () => speak(t.say) }, icon("sound")));
  const node = el("li", { class: "talk-sensei", title: msg.model || null },
    richEl("div", { class: "jp-line", lang: "ja" }, t.segments),
    el("div", { class: "talk-romaji" }, t.romaji),
    t.en ? english : "",
    t.tip ? el("p", { class: "talk-tip" }, el("strong", {}, "Tip: "), withJapanese(t.tip)) : "",
    t.say ? hint : "",
    el("div", { class: "msg-actions" },
      el("button", { type: "button", onclick: () => speak(t.ja) }, icon("sound"), "Again"),
      t.say ? el("button", { type: "button", onclick: () => { hint.hidden = !hint.hidden; } }, icon("hint"), "Hint") : ""),
    msg.mistakes?.length ? correctionCard(msg.mistakes, msg.mistakes.length) : null);
  node.talk = t;
  node.fixes = msg.mistakes || [];
  return node;
}

// A tick under the learner's line when Sensei's reply to it had no tip and no correction.
function markClean(userNode, reply) {
  if (reply.talk?.tip || reply.mistakes?.length || userNode.querySelector(".talk-ok")) return;
  userNode.append(el("p", { class: "talk-ok" }, "✓ Nothing to fix"));
}

// A reply's words wait, dim, until the voice comes to them: returns light(said), for what the queue has said.
function wordsAsSaid(line) {
  const bare = n => n.nodeType === Node.TEXT_NODE ? n.data : n.tagName === "RT" ? "" : [...n.childNodes].map(bare).join("");
  const words = [];
  const gather = node => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (!child.data.trim()) continue;
        const piece = el("span", {}, child.data);
        child.replaceWith(piece);
        words.push(piece);
      } else if (child.matches(".w, ruby")) words.push(child);
      else gather(child);
    }
  };
  gather(line);
  const when = whenSaid(words.map(bare));
  words.forEach(w => w.classList.add("unsaid"));
  return ([sentence, at]) => words.forEach((w, i) => {
    if (when[i][0] < sentence || (when[i][0] === sentence && when[i][1] <= at)) w.classList.remove("unsaid");
  });
}

async function renderTalkChat(body, id) {
  let chat;
  try { chat = await api.get(`/api/chats/${id}`); } catch { location.hash = "#talk"; return; }
  if (!chat.scenario) { location.hash = "#tutor"; return; }
  await ttsChecked;
  const state = { busy: false, writing: false, recording: null, queue: null, abort: null, gone: false };
  const opt = (key, fallback) => prefs.get(`talk.${key}`, fallback);

  const { scenarios } = await api.get("/api/talk/scenarios");
  const scene = scenarios.find(sc => sc.id === chat.scenario) || { title: chat.title, jp: "", goal: chat.goal, role: "", steps: [], phrases: [] };
  const shown = chat.messages.map(talkMessageEl);
  chat.messages.forEach((m, i) => { if (m.role === "user" && chat.messages[i + 1]?.talk) markClean(shown[i], chat.messages[i + 1]); });
  const log = el("ol", { class: "talk-log", "aria-label": "What was said" }, shown);
  const lake = talkLake(scene.steps.map(s => s.label));
  const finish = el("button", { class: "btn", type: "button" }, el("span", {}, "Finish", el("span", { class: "more" }, " and see the tips")));
  // The goal's steps, a lantern lit for each once the learner has said one of its words.
  const tickSteps = (fresh = true) => {
    const said = [...log.querySelectorAll(".talk-you .jp-line")].map(b => b.textContent.toLowerCase()).join("\n");
    scene.steps.forEach((s, i) => lake.goal(i, s.words.some(w => said.includes(w.toLowerCase())), fresh));
    finish.classList.toggle("btn-primary", lake.allLit());
  };
  const typed = el("input", { type: "text", class: "talk-type", "aria-label": "Your answer", placeholder: "Type in Japanese or English…", maxlength: 500 });
  const send = el("button", { class: "btn btn-primary", type: "submit" }, "Send");
  const shut = el("button", { class: "btn", type: "button", "aria-label": "Close typing", title: "Close typing" }, icon("close"));
  const typing = el("form", { class: "talk-typing", hidden: true }, typed, send, shut);
  const keyboard = el("button", { class: "btn", type: "button", title: "Type instead" }, icon("keyboard"), "Type");
  const hintBtn = el("button", { class: "btn", type: "button", title: "What could I say?" }, icon("hint"), "Hint");
  const buttons = el("div", {}, keyboard, hintBtn, finish);
  lake.controls.append(buttons, typing);
  const toggle = (key, label, fallback, apply) => {
    const box = el("input", { type: "checkbox", checked: opt(key, fallback) });
    box.addEventListener("change", () => { prefs.set(`talk.${key}`, box.checked); apply?.(box.checked); });
    apply?.(box.checked);
    return el("label", { class: "toggle" }, box, label);
  };
  const handsFree = toggle("handsfree", "Hands-free", false);
  const hands = () => handsFree.querySelector("input").checked;
  const shownWithClass = (cls, on) => body.classList.toggle(cls, on);

  const idle = (sub = null, title = "Your turn") => {
    if (allowanceUsedUp("sensei")) { title = "That's all for today"; sub = "Sensei has no more replies for you today."; }
    lake.be("idle", { title, sub: sub || (talkHears() ? lake.allLit() ? "All the steps are done. Keep talking, or finish." : "Tap the moon and speak Japanese."
      : "Speech recognition isn't ready yet: answer with Type.") });
  };
  // the conversation grows down the page; the lake stays in view
  const reveal = node => node.scrollIntoView({ block: "nearest", behavior: motionOK() ? "smooth" : "auto" });
  const append = node => { log.append(node); rise(node); reveal(node); return node; };

  // While a turn is being written down or answered, the conversation can't be finished.
  const busy = (what, on) => { state[what] = on; finish.disabled = state.busy || state.writing; };

  async function listen() {
    if (state.busy || state.writing || state.recording || state.gone) return;
    if (allowanceUsedUp("sensei")) { showUpgradeInTalk(); return; }  // don't record what can't be answered
    if (!talkHears()) { await refreshSpeechStatus(); if (!talkHears()) return idle(); }
    let loud = 0;
    busy("writing", true);  // the browser may be asking for the microphone
    try {
      state.recording = await recordTurn({ handsFree: hands(), onLevel: v => { loud = v; }, onPause: lake.pause });
      busy("writing", false);
      if (state.gone) { state.recording.stop(); return; }
    } catch (err) {
      busy("writing", false);
      if (state.gone) return;
      idle(err.name === "NotAllowedError" ? "Microphone access was blocked. Allow it in the browser's address bar." : err.message);
      return;
    }
    lake.be("listening", { title: "Listening…", hear: () => loud, sub: hands() ? "I'll stop when you pause." : "Tap the moon again when you're done." });
    const { blob, heard } = await state.recording.finished;
    state.recording = null;
    if (state.gone || ending.isConnected) return;
    if (!heard) { idle("I didn't hear anything. Tap the moon when you're ready."); return; }
    busy("writing", true);
    lake.be("thinking", { title: "Writing down what you said…", stop: false, off: true });
    try {
      const { text } = await transcribeBlob(blob, speechStatus.talk === "gemini" ? "/api/speech/hear" : undefined);
      busy("writing", false);
      if (state.gone) return;
      if (!text) { idle("I couldn't make out any words. Try again, a little closer to the mic."); return; }
      await turn({ content: text });
    } catch (err) {
      busy("writing", false);
      if (state.gone) return;
      idle(err.upgrade ? null : err.message);
      if (err.upgrade) showUpgradeInTalk(err.message);
    }
  }

  // One exchange: the learner's line (or none, when Sensei opens or retries), then Sensei's reply.
  async function turn(payload) {
    busy("busy", true);
    let userEl = null;
    if (payload.content) {
      userEl = append(talkMessageEl({ role: "user", content: payload.content }));
      lake.ring(true);
      tickSteps();
    }
    lake.be("thinking", { title: "Sensei is thinking…", sub: "Tap to stop." });  // the moon stops Sensei while the reply is being written
    const queue = state.queue = speechQueue();
    const line = el("div", { class: "jp-line", lang: "ja" }), pending = el("li", { class: "talk-sensei" }, line);
    const wait = motionOK() && hasVoice(), pieces = [];  // the reply's words light up as they are said
    let text = "", spokenUpTo = 0, failed = null, speaking = false;
    lake.whileDrawn(() => { const [at] = queue.said(); pieces.forEach((p, i) => p.classList.toggle("unsaid", i > at)); });
    const speakingNow = () => lake.be("speaking", { title: "Sensei is speaking…", hear: queue.level, stop: state.busy,
      sub: state.busy ? "Tap to stop." : "Tap the moon to answer right away." });
    // The Japanese part streams first ("JA: …"); each finished sentence goes to the voice, and onto the page.
    const feed = final => {
      const m = text.match(/(?:^|\n)\s*[*_]*\s*JA\s*[*_]*\s*[:：]\s*[*_]*([\s\S]*?)(?=\n\s*[*_]*\s*(?:EN|SAY|TIP)\s*[*_]*\s*[:：]|$)/i);
      if (!m) return;
      const ja = m[1];
      const closed = /\n\s*[*_]*\s*(?:EN|SAY|TIP)\s*[*_]*\s*[:：]/i.test(text.slice(m.index + m[0].length - 1)) || final;
      const re = /[^。！？!?\n]+[。！？!?]+|[^。！？!?\n]+$/g;
      let s, end = spokenUpTo;
      re.lastIndex = spokenUpTo;
      while ((s = re.exec(ja))) {
        const complete = /[。！？!?]$/.test(s[0]) || closed;
        if (!complete) break;
        const say = s[0].replace(/\s*[（(][\x00-\x7F]*[)）]/g, "").replace(/[*_`]/g, "");
        queue.add(say);
        if (say.trim()) {
          pieces.push(el("span", { class: wait ? "unsaid" : null }, say.trim()));
          line.append(pieces.at(-1));
        }
        end = re.lastIndex;
      }
      spokenUpTo = end;
      if (!speaking && spokenUpTo) {
        speaking = true;
        append(pending);
        speakingNow();
      }
    };
    try {
      state.abort = new AbortController();
      const res = await apiFetch(`/api/chats/${id}/messages`, { method: "POST", signal: state.abort.signal,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (res.status === 429 && res.headers.get(UPGRADE_HEADER) === "plus") {  // nothing was saved
        const { detail } = await res.json().catch(() => ({}));
        userEl?.remove();
        tickSteps(false);
        queue.stop();
        await refreshAllowance();
        busy("busy", false);
        if (state.gone) return;
        idle();
        showUpgradeInTalk(detail);
        return;
      }
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || res.statusText);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let cut;
        while ((cut = buffer.indexOf("\n\n")) !== -1) {
          const chunk = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          if (!chunk.startsWith("data: ")) continue;
          const ev = JSON.parse(chunk.slice(6));
          if (ev.type === "user" && userEl) { const fresh = talkMessageEl(ev.message); userEl.replaceWith(fresh); userEl = fresh; tickSteps(); }
          else if (ev.type === "delta") { text += ev.text; feed(false); }
          else if (ev.type === "notice") append(el("li", { class: "notice" }, ev.message));
          else if (ev.type === "error") failed = ev.message;
          else if (ev.type === "done") {
            feed(true);
            // A reply without the JA label: speak what the app made of it.
            if (!spokenUpTo) queue.add(ev.message.talk.ja);
            const reply = talkMessageEl({ ...ev.message, mistakes: null });
            lake.whileDrawn(null);
            if (wait) {
              const light = wordsAsSaid(reply.querySelector(".jp-line"));
              light(queue.said());
              lake.whileDrawn(() => light(queue.said()));
              queue.finished().then(() => light([Infinity, 1]));
              queue.lit = () => light([Infinity, 1]);
            }
            // then the translation (shown as it's said) and the tip, when the learner wants them said
            if (opt("sayEnglish", true)) {
              const t = ev.message.talk;
              if (t.en) queue.addMixed(t.en, () => reply.querySelector(".talk-en")?.classList.add("shown"));
              if (t.tip) queue.addMixed(t.tip);
            }
            if (ev.mistakes_saved) {
              reply.fixes = ev.mistakes || [];
              reply.append(correctionCard(reply.fixes, ev.mistakes_saved));
              refreshBadge();
            }
            if (pending.isConnected) pending.replaceWith(reply); else append(reply);
            if (userEl) markClean(userEl, { talk: ev.message.talk, mistakes: ev.mistakes || ev.message.mistakes });
            const fixes = reply.querySelector(".correction-card");
            if (fixes) { unfold(fixes); later(() => { if (log.lastElementChild === reply) reveal(reply); }, 320); }
            reveal(reply);
          }
        }
      }
    } catch (err) {
      if (state.gone) return;
      failed = err.name === "AbortError" ? "You stopped Sensei." : `Couldn't reach Sensei: ${err.message}`;
    }
    busy("busy", false);
    if (state.gone) return;
    if (failed) {
      queue.stop();
      pending.remove();
      append(el("li", { class: "talk-failed" }, el("p", {}, failed),
        el("button", { class: "btn", type: "button", onclick: e => {
          if (state.busy || state.recording || state.writing) return;
          e.target.closest("li").remove();
          turn(log.querySelector(".talk-you, .talk-sensei") ? { content: null } : { start: true });
        } }, icon("replay"), "Try again")));
      idle();
      return;
    }
    speakingNow();
    refreshAllowance().then(() => showAllowance(allowanceSlot, "sensei"));
    await queue.finished();
    if (state.gone || state.queue !== queue) return;
    state.queue = null;
    idle();
    if (hands() && !state.recording && !ending.isConnected) listen();
  }

  // Answering while Sensei talks interrupts the voice.
  const hushSensei = () => { state.queue?.stop(); state.queue?.lit?.(); state.queue = null; };
  lake.moon.addEventListener("click", () => {
    if (state.recording) { state.recording.stop(); return; }
    if (state.busy) { state.abort?.abort(); return; }
    hushSensei();
    listen();
  });
  const allowanceSlot = el("p", { class: "allowance", hidden: true });
  const showUpgradeInTalk = detail => {
    log.querySelector(".upgrade-card")?.parentNode.remove();
    append(el("li", {}, upgradeCard(detail || allowanceUsedUp("sensei"))));
    showAllowance(allowanceSlot, "sensei");
  };
  const type = on => { typing.hidden = !on; buttons.hidden = on; (on ? typed : keyboard).focus(); };
  keyboard.addEventListener("click", () => type(true));
  shut.addEventListener("click", () => type(false));
  typed.addEventListener("keydown", e => { if (e.key === "Escape") type(false); });
  typing.addEventListener("submit", e => {
    e.preventDefault();
    const text = typed.value.trim();
    if (!text || state.busy || state.writing || state.recording) return;
    if (allowanceUsedUp("sensei")) { showUpgradeInTalk(); return; }
    typed.value = "";
    hushSensei();
    turn({ content: text });
  });
  hintBtn.addEventListener("click", () => {
    const last = [...log.querySelectorAll(".talk-sensei")].filter(n => n.talk).at(-1);
    const hint = last?.querySelector(".talk-say");
    if (!hint) { lake.say("No hint for this line. Try answering in English and Sensei will help."); return; }
    if (hint.hidden) { hint.hidden = false; rise(hint); }
    speak(last.talk.say);
    reveal(last);
  });

  const options = el("div", { class: "talk-options" }, handsFree, toggle("sayEnglish", "Say the English", true),
    toggle("romaji", "Romaji", true, on => shownWithClass("hide-talk-romaji", !on)), toggle("english", "English", false, on => shownWithClass("show-talk-en", on)));
  const useful = el("section", { class: "talk-useful", "aria-label": "Useful in this scene" },
    scene.phrases.length ? [el("h2", {}, "Useful in this scene"), el("ul", {}, scene.phrases.map(([ja, en]) => el("li", {},
      el("div", {}, el("span", { lang: "ja" }, ja), el("small", {}, en)), speakButton(ja.replace(/〜/g, "")))))] : "",
    el("p", {}, "Stuck? Say it in English. Each correction goes to your reviews as Sensei makes it."));
  const ending = el("section", { class: "talk-end", "aria-label": "How it went" });
  const room = el("div", { class: "talk-room" }, options, allowanceSlot, log, useful);

  // The end of a conversation: how it went, what to remember, and the seal when every step was done.
  finish.addEventListener("click", () => {
    if (state.busy || state.writing) return;
    state.recording?.stop();
    hushSensei();
    const replies = [...log.querySelectorAll(".talk-sensei")].filter(n => n.talk);
    const tips = replies.map(n => n.talk.tip).filter(Boolean), fixes = replies.flatMap(n => n.fixes);
    const said = log.querySelectorAll(".talk-you").length, clean = log.querySelectorAll(".talk-ok").length, steps = scene.steps.length;
    const times = n => n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;
    const all = lake.allLit(), lit = lake.node.querySelectorAll(".talk-goals .done").length;
    ending.replaceChildren(
      el("h2", {}, said ? "A good conversation" : "Ready when you are"),
      el("p", {}, said ? `You spoke ${times(said)}${clean ? `, ${clean === said ? "always" : times(clean)} with nothing to fix` : ""}.` : "You haven't said anything in this conversation yet."),
      fixes.length ? el("div", { class: "talk-remember" }, correctionCard(fixes, fixes.length)) : "",
      tips.length ? el("div", { class: "talk-tips" }, el("h3", {}, "Sensei's tips"), el("ul", {}, tips.map(t => el("li", {}, withJapanese(t))))) : "",
      said && !fixes.length && !tips.length ? el("p", { class: "muted" }, "No corrections this time.") : "",
      el("div", { class: "talk-end-actions" },
        el("button", { class: "btn btn-primary", type: "button", onclick: e => { const again = e.currentTarget; again.disabled = true; startTalk(chat.scenario).catch(err => { again.disabled = false; lake.fail(err); }); } }, "Talk again"),
        el("a", { class: "btn", href: "#talk" }, "Another scene"),
        el("button", { class: "btn", type: "button", onclick: () => { ending.replaceWith(room); idle(); log.lastElementChild && reveal(log.lastElementChild); } }, "Keep talking")));
    room.replaceWith(ending);
    rise(ending);
    lake.be("done", { title: el("span", { lang: "ja" }, "お疲れさまでした"), sub: all ? "The scene is done." : steps ? `${lit} of ${steps} steps done.` : "" });
    if (all) lake.finish();
    window.scrollTo({ top: 0, behavior: motionOK() ? "smooth" : "auto" });
  });

  body.replaceChildren(talkPage(
    talkHead(scene.title, scene.jp, scene.role, el("a", { href: "#talk" }, "Change scene")), lake, room));
  lake.draw();
  tickSteps(false);
  idle();
  if (log.lastElementChild) log.lastElementChild.scrollIntoView({ block: "nearest" });
  onCleanup(() => {
    state.gone = true;
    state.recording?.stop();
    state.queue?.stop();
    state.abort?.abort();
  });
  await Promise.all([refreshSpeechStatus(), refreshAllowance()]);
  if (state.gone) return;
  showAllowance(allowanceSlot, "sensei");
  if (!state.busy && !state.recording && !state.writing && !ending.isConnected) idle();
  if (!chat.messages.length) turn({ start: true });
}

/* AI provider settings */

async function refreshLlmLabel() {
  const status = await api.get("/api/llm/status");
  const provider = status.providers.find(p => p.id === status.current.provider);
  $("#llm-label").textContent = provider
    ? `${provider.label}${status.current.model ? ` · ${status.current.model}` : ""}`
    : "";
  return status;
}

async function toggleLlmSettings() {
  const panel = $("#llm-settings");
  if (!panel.hidden) { panel.hidden = true; return; }
  panel.hidden = false;

  const status = await refreshLlmLabel();
  if (status.locked) {
    panel.replaceChildren(el("div", { class: "status muted" }, "Sensei runs on Google Gemini."), voiceSettingsRow());
    return;
  }
  const providerSel = el("select", {}, status.providers.map(p =>
    el("option", { value: p.id, selected: p.id === status.current.provider },
      p.configured ? p.label : `${p.label} — no API key`)));
  const modelSel = el("select", {});
  const info = el("div", { class: "status muted" });
  const save = el("button", { class: "btn btn-primary", type: "button" }, "Save");

  async function loadModels() {
    modelSel.replaceChildren(el("option", {}, "Loading…"));
    save.disabled = true;
    info.textContent = "";
    try {
      const { models } = await api.get(`/api/llm/models?provider=${providerSel.value}`);
      if (!models.length) throw new Error("No models found.");
      const current = providerSel.value === status.current.provider ? status.current.model : null;
      modelSel.replaceChildren(...models.map(m => el("option", { value: m, selected: m === current }, m)));
      save.disabled = false;
      info.textContent = providerSel.value === "ollama"
        ? "Small models (3–4B) fit your GPU best. Their Japanese is weaker than Gemini's."
        : "Flash models are fast and have the most generous free limits.";
    } catch (err) {
      modelSel.replaceChildren();
      info.textContent = err.message;
      info.className = "status feedback bad";
    }
  }

  providerSel.addEventListener("change", loadModels);
  save.addEventListener("click", async () => {
    await api.put("/api/llm/settings", { provider: providerSel.value, model: modelSel.value });
    await refreshLlmLabel();
    panel.hidden = true;
  });

  panel.replaceChildren(
    el("label", {}, "Provider", providerSel),
    el("label", {}, "Model", modelSel),
    save,
    info,
    voiceSettingsRow(),
  );
  loadModels();
}

// Sensei's English voice (Kokoro): a choice and a sample, when the app has it.
function englishVoiceRow(status) {
  const english = status.english;
  if (!english?.available) {
    return el("div", { class: "voice-settings" }, el("span", { class: "muted" },
      "English uses the browser's voice. Add the Kokoro voice files to data/kokoro for a natural English voice."));
  }
  const sel = el("select", {}, english.voices.map(v => el("option", { value: v.id, selected: v.id === english.voice }, v.name)));
  sel.addEventListener("change", async () => {
    await api.put("/api/tts/english", { voice: sel.value });
    await refreshTts();
  });
  return el("div", { class: "voice-settings" },
    el("label", {}, "English voice", sel),
    el("button", { class: "btn", type: "button", onclick: () => {
      stopVoice();
      playSpeech(`/api/tts/en?text=${encodeURIComponent("Let's look at the particle wa. It marks the topic of the sentence.")}&voice=${sel.value}`,
        () => Promise.resolve());
    } }, icon("sound"), "Try it"));
}

// VOICEVOX voices that sound like a calm teacher or narrator, offered first (the default stays 四国めたん,
// the voice the fixed content is recorded in).
const CALM_VOICES = [["No.7", "読み聞かせ"], ["No.7", "アナウンス"], ["冥鳴ひまり", "ノーマル"],
  ["青山龍星", "しっとり"], ["雀松朱司", "ノーマル"], ["四国めたん", "ノーマル"]];

function voiceSettingsRow() {
  const row = el("div", { class: "voice-settings" }, el("span", { class: "muted" }, "Checking the voice engine…"));
  const wrap = el("div", {}, row);
  (async () => {
    const status = await refreshTts();
    wrap.append(englishVoiceRow(status));
    if (!status.running) {
      row.replaceChildren(el("span", { class: "muted" }, status.installed
        ? "VOICEVOX is starting up… natural voices will be ready in a moment. Using the browser voice for now."
        : "Using the browser's voice. Install VOICEVOX for natural Japanese voices."));
      return;
    }
    let voices = [];
    try { ({ speakers: voices } = await api.get("/api/tts/speakers")); } catch { /* shown below */ }
    const option = v => el("option", { value: v.id, selected: v.id === status.speaker }, `${v.name} (${v.style})`);
    const calm = CALM_VOICES.map(([name, style]) => voices.find(v => v.name === name && v.style === style)).filter(Boolean);
    const voiceSel = el("select", {},
      calm.length ? el("optgroup", { label: "Calm and clear, for study" }, calm.map(option)) : "",
      el("optgroup", { label: "All voices" }, voices.filter(v => !calm.includes(v)).map(option)));
    const speedSel = el("select", {}, [[0.8, "Slow"], [0.9, "A bit slow"], [1.0, "Normal"]].map(([v, label]) =>
      el("option", { value: v, selected: Math.abs(v - status.speed) < 0.01 }, label)));
    const credit = el("div", { class: "status muted" });
    const showCredit = () => {
      const v = voices.find(x => String(x.id) === voiceSel.value);
      credit.textContent = v ? `Voice: VOICEVOX:${v.name}` : "";
    };
    const saveVoice = async () => {
      await api.put("/api/tts/settings", { speaker: Number(voiceSel.value), speed: Number(speedSel.value) });
      await refreshTts();
      showCredit();
    };
    voiceSel.addEventListener("change", saveVoice);
    speedSel.addEventListener("change", saveVoice);
    showCredit();
    row.replaceChildren(
      el("label", {}, "Japanese voice", voiceSel),
      el("label", {}, "Speed", speedSel),
      el("button", { class: "btn", type: "button", onclick: () => speak("こんにちは。日本語を勉強しましょう。") }, icon("sound"), "Try it"),
      credit);
  })();
  return wrap;
}
