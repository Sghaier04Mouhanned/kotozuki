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
  body.replaceChildren(
    talkHeader("Talk with Sensei", "Speak Japanese out loud; Sensei answers with a voice. Choose a scene."),
    talkReadiness(),
    el("div", { class: "lesson-grid" }, scenarios.map(sc =>
      el("button", { class: "lesson-card talk-scene", type: "button", onclick: e => { e.currentTarget.disabled = true; startTalk(sc.id); } },
        el("div", { class: "jp", lang: "ja" }, sc.jp),
        el("div", { class: "title" }, sc.title),
        el("div", { class: "goal" }, sc.goal)))),
    recent.length ? el("div", { class: "lesson-section" },
      el("h3", {}, "Continue a conversation"),
      el("div", { class: "list" }, recent.map(c =>
        el("a", { class: "list-row talk-recent", href: `#talk/${c.id}` },
          el("div", { class: "list-main" },
            el("div", { class: "list-title" }, icon("talk"), " ", c.title),
            el("div", { class: "list-sub" }, `${titles[c.scenario]?.jp || ""} · ${new Date(c.updated_at * 1000).toLocaleDateString()}`)),
          el("span", { class: "arrow muted" }, "Continue"))))) : "",
  );
}

async function startTalk(scenario) {
  const chat = await api.post("/api/talk", { scenario });
  location.hash = `#talk/${chat.id}`;
}

// Talk's heading: Sensei, the scene, and the switch between the three ways to talk with Sensei.
function talkHeader(title, sub) {
  return el("header", { class: "talk-top" },
    el("span", { class: "chat-avatar", lang: "ja", "aria-hidden": "true" }, "先"),
    el("div", { class: "talk-heading" }, el("h1", {}, title), el("span", { class: "muted" }, sub)),
    el("nav", { class: "segmented chat-modes", "aria-label": "How to talk with Sensei" },
      el("a", { href: "#tutor" }, "Chat"),
      el("a", { class: "active", href: "#talk", "aria-current": "page" }, "Talk"),
      el("a", { href: "#board" }, "Whiteboard")));
}

// The scenes as chips: the first five, the rest behind "N more". Choosing one starts a new talk in it.
function sceneChips(scenarios, current) {
  const SHOWN = 5;
  const chips = scenarios.map((sc, i) => el("button", { type: "button", class: `scene-chip${sc.id === current ? " active" : ""}`,
    "aria-pressed": String(sc.id === current), hidden: i >= SHOWN && sc.id !== current,
    title: sc.id === current ? "This conversation's scene" : `A new conversation: ${sc.goal}`,
    onclick: e => { if (sc.id === current) return; e.currentTarget.disabled = true; startTalk(sc.id).catch(showError); } },
    sc.title, " ", el("span", { lang: "ja" }, sc.jp)));
  const hidden = chips.filter(c => c.hidden);
  const more = hidden.length ? el("button", { type: "button", class: "scene-chip scene-more", onclick: () => {
    hidden.forEach(c => { c.hidden = false; });
    more.remove();
  } }, `${hidden.length} more`) : "";
  return el("div", { class: "scene-chips", role: "group", "aria-label": "Scenes" }, chips, more);
}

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

// Plays Sensei's reply sentence by sentence as it streams in; audio is fetched ahead in order.
// Japanese in VOICEVOX's voice, English (the translation, a tip) in the app's English voice, the
// browser's voices without them.
function speechQueue() {
  let chain = Promise.resolve();
  let stopped = false;
  let audio = null;
  const browser = (text, lang) => new Promise(resolve => {
    const voice = lang === "en" ? enVoice : jaVoice;
    if (!voice) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = lang === "en" ? voice.lang : "ja-JP";
    u.rate = lang === "en" ? 1 : 0.9;
    u.onend = u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
  const play = (text, lang, blob) => new Promise(resolve => {
    if (stopped) return resolve();
    if (!blob) return browser(text, lang).then(resolve);
    const url = URL.createObjectURL(blob);
    audio = new Audio(url);
    const end = () => { URL.revokeObjectURL(url); resolve(); };
    audio.addEventListener("ended", end);
    audio.addEventListener("error", end);
    audio.play().catch(end);
  });
  const queue = (text, lang, onStart) => {
    text = text.trim();
    if (!text || stopped) return;
    const server = lang === "en" ? serverEnglish() : tts.running;
    const blob = server && text.length <= 300
      ? apiFetch(`/api/tts${lang === "en" ? "/en" : ""}?text=${encodeURIComponent(text)}`)
        .then(r => r.ok ? r.blob() : null).catch(() => null)
      : Promise.resolve(null);
    chain = chain.then(async () => {
      const sound = await blob;
      if (!stopped) onStart?.();
      return play(text, lang, sound);
    });
  };
  return {
    add(text) { queue(text, "ja"); },
    // English that may hold Japanese: a voice per sentence, as on the whiteboard. onStart runs as it begins.
    addMixed(text, onStart) {
      let runs = speechRuns(text);
      if (serverEnglish()) runs = voiceRuns(runs);
      runs.forEach((r, i) => queue(r.text, r.lang, i === 0 ? onStart : null));
    },
    finished: () => chain,
    stop() { stopped = true; audio?.pause(); if ("speechSynthesis" in window) speechSynthesis.cancel(); },
  };
}

// Records one turn. Hands-free: stops by itself after a pause once the learner has spoken
// (or after 10 s of silence: `heard` is then false). onLevel(0..1) drives the mic animation.
async function recordTurn({ handsFree, onLevel }) {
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
    onLevel?.(Math.min(1, rms * 12));
    if (now - began > 25000) stop();                                   // a turn, not a speech
    else if (handsFree && heard && now - lastLoud > 1300) stop();      // they paused: their turn is over
    else if (handsFree && !heard && now - began > 10000) stop();       // nobody spoke
  }, 50);
  recorder.start();
  return { stop, finished, heard: () => heard };
}

function talkMessageEl(msg) {
  if (msg.role === "user") {
    return el("div", { class: "msg msg-user" }, el("div", {}, richEl("div", { class: "bubble" }, msg.segments || [{ t: msg.content }])));
  }
  const t = msg.talk;
  const english = el("div", { class: "talk-en", title: "Show the English", onclick: e => e.currentTarget.classList.add("shown") }, t.en);
  const hint = el("div", { class: "talk-say", hidden: true },
    el("span", { class: "talk-say-label" }, "You could say"),
    richEl("div", { class: "jp-line", lang: "ja" }, t.say_segments),
    el("div", { class: "talk-romaji" }, t.say_romaji),
    el("button", { class: "speak", type: "button", title: "Hear it", onclick: () => speak(t.say) }, icon("sound")));
  const node = el("div", { class: "msg msg-assistant talk-msg" },
    el("div", { class: "avatar", lang: "ja", title: msg.model || "" }, "先"),
    el("div", {},
      el("div", { class: "bubble" },
        richEl("div", { class: "jp-line", lang: "ja" }, t.segments),
        el("div", { class: "talk-romaji" }, t.romaji),
        t.en ? english : ""),
      t.tip ? el("div", { class: "talk-tip" }, el("strong", {}, "Tip: "), t.tip) : "",
      t.say ? hint : "",
      el("div", { class: "msg-actions" },
        el("button", { type: "button", onclick: () => speak(t.ja) }, icon("sound"), "Again"),
        t.say ? el("button", { type: "button", onclick: () => { hint.hidden = !hint.hidden; } }, icon("hint"), "Hint") : ""),
      msg.mistakes?.length ? correctionCard(msg.mistakes, msg.mistakes.length) : null));
  node.talk = t;
  return node;
}

// A tick under the learner's line when Sensei's reply to it had no tip and no correction.
function markClean(userNode, reply) {
  if (reply.talk?.tip || reply.mistakes?.length || userNode.querySelector(".talk-ok")) return;
  userNode.firstChild.append(el("p", { class: "talk-ok" }, "✓ Nothing to fix"));
}

async function renderTalkChat(body, id) {
  let chat;
  try { chat = await api.get(`/api/chats/${id}`); } catch { location.hash = "#talk"; return; }
  if (!chat.scenario) { location.hash = "#tutor"; return; }
  await ttsChecked;
  const state = { busy: false, recording: null, queue: null, abort: null, gone: false };
  const opt = (key, fallback) => prefs.get(`talk.${key}`, fallback);

  const { scenarios } = await api.get("/api/talk/scenarios");
  const scene = scenarios.find(sc => sc.id === chat.scenario) || { title: chat.title, goal: chat.goal, role: "", steps: [], phrases: [] };
  const shown = chat.messages.map(talkMessageEl);
  chat.messages.forEach((m, i) => { if (m.role === "user" && chat.messages[i + 1]?.talk) markClean(shown[i], chat.messages[i + 1]); });
  const log = el("div", { class: "messages talk-log" }, shown);
  // The goal as steps, each ticked once the learner has said one of its words.
  const steps = scene.steps.map(s => el("li", {}, s.label));
  const tickSteps = () => {
    const said = [...log.querySelectorAll(".msg-user .bubble")].map(b => b.textContent.toLowerCase()).join("\n");
    scene.steps.forEach((s, i) => {
      const done = s.words.some(w => said.includes(w.toLowerCase()));
      if (done === steps[i].classList.contains("done")) return;
      steps[i].classList.toggle("done", done);
      steps[i].replaceChildren(s.label, done ? el("span", { class: "talk-step-done" }, " ✓", el("span", { class: "visually-hidden" }, " done")) : "");
    });
  };
  const status = el("div", { class: "talk-status", "aria-live": "polite" });
  const mic = el("button", { class: "talk-mic", type: "button", "aria-label": "Speak" }, icon("mic"));
  const typed = el("input", { type: "text", class: "talk-type", placeholder: "Type in Japanese or English…", maxlength: 500, hidden: true });
  const keyboard = el("button", { class: "btn btn-ghost", type: "button", title: "Type instead" }, icon("keyboard"), "Type");
  const hintBtn = el("button", { class: "btn btn-ghost", type: "button", title: "What could I say?" }, icon("hint"), "Hint");
  const finish = el("button", { class: "btn", type: "button" }, "Finish and see the tips");
  const toggle = (key, label, fallback, apply) => {
    const box = el("input", { type: "checkbox", checked: opt(key, fallback) });
    box.addEventListener("change", () => { prefs.set(`talk.${key}`, box.checked); apply?.(box.checked); });
    apply?.(box.checked);
    return el("label", { class: "toggle" }, box, label);
  };
  const handsFree = toggle("handsfree", "Hands-free", false);
  const shownWithClass = (cls, on) => body.classList.toggle(cls, on);

  const say = text => { status.textContent = text; };
  const idle = () => {
    mic.className = "talk-mic";
    mic.replaceChildren(icon("mic"));
    mic.setAttribute("aria-label", "Speak");
    if (allowanceUsedUp("sensei")) return say("Sensei has no more replies for you today.");
    say(talkHears() ? "Tap the mic and speak Japanese. Tap again when you're done."
      : "Speech recognition isn't ready yet: type your answer with Type.");
  };
  // the transcript grows with the page; the controls stay pinned at the bottom
  const scroll = () => window.scrollTo({ top: document.documentElement.scrollHeight });

  async function listen() {
    if (state.busy || state.recording || state.gone) return;
    if (allowanceUsedUp("sensei")) { showUpgradeInTalk(); return; }  // don't record what can't be answered
    if (!talkHears()) { await refreshSpeechStatus(); if (!talkHears()) return idle(); }
    try {
      state.recording = await recordTurn({
        handsFree: handsFree.querySelector("input").checked,
        onLevel: v => mic.style.setProperty("--level", v.toFixed(2)),
      });
    } catch (err) {
      say(err.name === "NotAllowedError" ? "Microphone access was blocked. Allow it in the browser's address bar." : err.message);
      return;
    }
    mic.className = "talk-mic listening";
    mic.replaceChildren(icon("stop"));
    say(handsFree.querySelector("input").checked ? "Listening… I'll stop when you pause." : "Listening… tap the button again when you're done.");
    const { blob, heard } = await state.recording.finished;
    state.recording = null;
    if (state.gone) return;
    if (!heard) { idle(); say("I didn't hear anything. Tap the mic when you're ready."); return; }
    mic.className = "talk-mic busy";
    mic.textContent = "…";
    say("Writing down what you said…");
    try {
      const { text } = await transcribeBlob(blob, speechStatus.talk === "gemini" ? "/api/speech/hear" : undefined);
      if (!text) { idle(); say("I couldn't make out any words. Try again, a little closer to the mic."); return; }
      await turn({ content: text });
    } catch (err) {
      idle();
      if (err.upgrade) showUpgradeInTalk(err.message);
      else say(err.message);
    }
  }

  // One exchange: the learner's line (or none, when Sensei opens or retries), then Sensei's reply.
  async function turn(payload) {
    state.busy = true;
    // the mic stops Sensei while the reply is being written
    mic.className = "talk-mic stopping";
    mic.replaceChildren(icon("stop"));
    mic.setAttribute("aria-label", "Stop Sensei");
    say("Sensei is thinking… tap to stop.");
    let userEl = null;
    if (payload.content) { userEl = talkMessageEl({ role: "user", content: payload.content }); log.append(userEl); tickSteps(); }
    const bubble = el("div", { class: "bubble" }, writingMark());
    const pending = el("div", { class: "msg msg-assistant" }, el("div", { class: "avatar", lang: "ja" }, "先"), el("div", {}, bubble));
    log.append(pending);
    scroll();
    const queue = state.queue = speechQueue();
    let text = "", spokenUpTo = 0, failed = null;
    // The Japanese part streams first ("JA: …"); each finished sentence goes to the voice.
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
        queue.add(s[0].replace(/\s*[（(][\x00-\x7F]*[)）]/g, "").replace(/[*_`]/g, ""));
        end = re.lastIndex;
      }
      spokenUpTo = end;
      if (!state.speaking && spokenUpTo) {
        state.speaking = true;
        say("Sensei is speaking…");
      }
    };
    try {
      state.abort = new AbortController();
      const res = await apiFetch(`/api/chats/${id}/messages`, { method: "POST", signal: state.abort.signal,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (res.status === 429 && res.headers.get(UPGRADE_HEADER) === "plus") {  // nothing was saved
        const { detail } = await res.json().catch(() => ({}));
        userEl?.remove();
        pending.remove();
        queue.stop();
        await refreshAllowance();
        showUpgradeInTalk(detail);
        state.busy = false;
        idle();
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
          else if (ev.type === "notice") pending.before(el("div", { class: "notice" }, ev.message));
          else if (ev.type === "error") failed = ev.message;
          else if (ev.type === "done") {
            feed(true);
            // A reply without the JA label: speak what the app made of it.
            if (!spokenUpTo) queue.add(ev.message.talk.ja);
            const done = talkMessageEl(ev.message);
            // then the translation (shown as it's said) and the tip, when the learner wants them said
            if (opt("sayEnglish", true)) {
              const t = ev.message.talk;
              if (t.en) queue.addMixed(t.en, () => done.querySelector(".talk-en")?.classList.add("shown"));
              if (t.tip) queue.addMixed(t.tip);
            }
            if (ev.mistakes_saved) {
              done.lastChild.append(correctionCard(ev.mistakes || [], ev.mistakes_saved));
              refreshBadge();
            }
            pending.replaceWith(done);
            if (userEl) markClean(userEl, { talk: ev.message.talk, mistakes: ev.mistakes || ev.message.mistakes });
            const fixes = done.querySelector(".correction-card");
            if (fixes) unfold(fixes);
            scroll();
          }
        }
      }
    } catch (err) {
      if (state.gone) return;
      failed = err.name === "AbortError" ? "You stopped Sensei." : `Couldn't reach Sensei: ${err.message}`;
    }
    if (failed) {
      queue.stop();
      pending.replaceWith(el("div", { class: "msg msg-assistant msg-error" },
        el("div", { class: "avatar", lang: "ja" }, "先"),
        el("div", {}, el("div", { class: "bubble" }, failed),
          el("div", { class: "msg-actions" }, el("button", { type: "button", onclick: e => {
            e.target.closest(".msg").remove();
            turn(log.querySelector(".msg") ? { content: null } : { start: true });
          } }, icon("replay"), "Try again")))));
      state.busy = false;
      state.speaking = false;
      idle();
      scroll();
      return;
    }
    state.busy = false;
    state.speaking = true;
    mic.className = "talk-mic";
    mic.replaceChildren(icon("mic"));
    mic.setAttribute("aria-label", "Speak");
    say("Sensei is speaking… tap the mic to answer right away.");
    refreshAllowance().then(() => showAllowance(allowanceSlot, "sensei"));
    await queue.finished();
    state.speaking = false;
    if (state.gone || state.queue !== queue) return;
    idle();
    if (handsFree.querySelector("input").checked && !state.recording) listen();
  }

  mic.addEventListener("click", () => {
    if (state.recording) { state.recording.stop(); return; }
    if (state.busy) { state.abort?.abort(); return; }
    state.queue?.stop();   // answering while Sensei talks interrupts the voice
    state.queue = null;
    state.speaking = false;
    listen();
  });
  const allowanceSlot = el("p", { class: "allowance", hidden: true });
  const showUpgradeInTalk = detail => {
    log.querySelector(".upgrade-card")?.remove();
    log.append(upgradeCard(detail || allowanceUsedUp("sensei")));
    showAllowance(allowanceSlot, "sensei");
    scroll();
  };
  keyboard.addEventListener("click", () => { typed.hidden = !typed.hidden; if (!typed.hidden) typed.focus(); });
  typed.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.isComposing || !typed.value.trim() || state.busy) return;
    if (allowanceUsedUp("sensei")) { showUpgradeInTalk(); return; }
    const text = typed.value.trim();
    typed.value = "";
    state.queue?.stop();
    state.queue = null;
    state.speaking = false;
    turn({ content: text });
  });
  hintBtn.addEventListener("click", () => {
    const last = [...log.querySelectorAll(".talk-msg")].at(-1);
    const hint = last?.querySelector(".talk-say");
    if (!hint) { say("No hint for this line. Try answering in English and Sensei will help."); return; }
    hint.hidden = false;
    speak(last.talk.say);
    scroll();
  });
  finish.addEventListener("click", () => {
    state.recording?.stop();
    state.queue?.stop();
    const tips = [...log.querySelectorAll(".talk-msg")].map(m => m.talk.tip).filter(Boolean);
    const said = log.querySelectorAll(".msg-user").length;
    summary.replaceChildren(
      el("h3", {}, "Nice work! お疲れさまでした。"),
      el("p", {}, `You spoke ${said} time${said === 1 ? "" : "s"} in this conversation.`),
      tips.length ? el("div", {}, el("strong", {}, "Sensei's tips"), el("ul", {}, tips.map(t => el("li", {}, t))))
        : el("p", { class: "muted" }, "No corrections this time."),
      el("p", { class: "muted" }, "Mistakes Sensei corrected are in your reviews. You can come back to this conversation any time."),
      el("div", { class: "btn-row" },
        el("a", { class: "btn btn-primary", href: "#talk" }, "New conversation"),
        el("button", { class: "btn", type: "button", onclick: () => { summary.hidden = true; } }, "Keep talking")));
    summary.hidden = false;
    summary.scrollIntoView({ block: "nearest" });
  });
  const summary = el("div", { class: "talk-summary", hidden: true });

  body.replaceChildren(
    talkHeader(scene.title, chat.scenario === "free" ? "A spoken chat. Sensei is your teacher." : `A spoken role-play. ${scene.role}`),
    sceneChips(scenarios, chat.scenario),
    el("div", { class: "talk-layout" },
      el("section", { class: "talk-main", "aria-label": "The conversation" },
        log,
        summary,
        el("div", { class: "talk-bar" },
          status,
          allowanceSlot,
          el("div", { class: "talk-controls" }, keyboard, mic, hintBtn),
          typed,
          el("div", { class: "talk-options" },
            handsFree,
            toggle("romaji", "Show romaji", true, on => shownWithClass("hide-talk-romaji", !on)),
            toggle("english", "Show English", false, on => shownWithClass("show-talk-en", on)),
            toggle("sayEnglish", "Say the English", true),
            el("span", { class: "muted" }, "Stuck? Say it in English.")))),
      el("aside", { class: "talk-side", "aria-label": "About this scene" },
        el("section", { class: "talk-side-card" },
          el("h3", {}, "Your goal"),
          el("p", { class: "muted" }, scene.goal),
          steps.length ? el("ol", { class: "talk-steps" }, steps) : ""),
        scene.phrases.length ? el("section", { class: "talk-side-card" },
          el("h3", {}, "Useful here"),
          el("div", { class: "talk-phrases" }, scene.phrases.map(([ja, en]) => el("div", { class: "talk-phrase" },
            el("div", {}, el("span", { lang: "ja" }, ja), el("small", { class: "muted" }, en)),
            speakButton(ja.replace(/〜/g, "")))))) : "",
        el("section", { class: "talk-side-card" },
          el("h3", {}, "After the talk"),
          el("p", { class: "muted" }, "Each correction goes to your reviews as Sensei makes it. When you finish, you see all of Sensei's tips together."),
          finish,
          el("a", { href: "#talk" }, "Earlier conversations")))),
  );
  tickSteps();
  idle();
  scroll();
  onCleanup(() => {
    state.gone = true;
    state.recording?.stop();
    state.queue?.stop();
    state.abort?.abort();
  });
  await Promise.all([refreshSpeechStatus(), refreshAllowance()]);
  showAllowance(allowanceSlot, "sensei");
  if (!state.busy) idle();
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
