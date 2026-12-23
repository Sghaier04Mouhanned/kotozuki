"use strict";

/* ================= helpers ================= */

const $ = (sel, root = document) => root.querySelector(sel);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

/* Line icons (24×24, drawn in the text colour): the interface has no emoji. */
const ICONS = {
  sound: '<path d="M4 9.5h3l5-4v13l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>',
  play: '<path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M9 5.5v13M15 5.5v13" stroke-width="2.2"/>',
  prev: '<path d="M18 6l-8 6 8 6zM6 6v12"/>',
  next: '<path d="M6 6l8 6-8 6zM18 6v12"/>',
  replay: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>',
  trash: '<path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l1 12.5h9L17.5 7M9.5 7V4.5h5V7"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z"/>',
  chat: '<path d="M5 5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>',
  talk: '<path d="M4 12h.5M7.5 8.5v7M11 5.5v13M14.5 8.5v7M18 10.5v3M20.5 12h-.5"/>',
  board: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  book: '<path d="M3 5.5c2.5-1 5.5-1 9 1 3.5-2 6.5-2 9-1V19c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1z"/><path d="M12 6.5V20"/>',
  hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
  pen: '<path d="M14.5 5.5l4 4L9 19H5v-4z"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><path d="M4 15h3v5H5a1 1 0 0 1-1-1zM20 15h-3v5h2a1 1 0 0 0 1-1z"/>',
  warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  tea: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5c0 1.5 1.5 1.5 1.5 3M12 3.5c0 1.5 1.5 1.5 1.5 3"/>',
  full: '<circle cx="12" cy="12" r="8" fill="currentColor"/>',
  half: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  mute: '<path d="M4 9.5h3l5-4v13l-5-4H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>',
  text: '<path d="M4 18l5-12 5 12M5.8 14h6.4"/><path d="M15.5 12.5c.6-1 1.6-1.5 2.8-1.5 1.7 0 2.7 1 2.7 2.7V18M21 15.2c-.8-.3-1.6-.4-2.5-.4-1.7 0-3 .8-3 2 0 1.1.9 1.7 2 1.7 1.6 0 3.5-1 3.5-3.3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  crescent: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16a4 8 0 0 0 0-16z" fill="currentColor" stroke="none"/>',
};

function icon(name, label = null) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", class: `icon icon-${name}`, fill: "none", stroke: "currentColor",
    "stroke-width": "1.6", "stroke-linecap": "round", "stroke-linejoin": "round" })) node.setAttribute(k, v);
  if (label) { node.setAttribute("role", "img"); node.setAttribute("aria-label", label); }
  else node.setAttribute("aria-hidden", "true");
  node.innerHTML = ICONS[name];
  return node;
}

// The large mark on a finished or empty page: a full moon when it went well.
const bigMark = name => el("div", { class: "big" }, icon(name));

// The website edition needs a signed-in learner; the local app has no accounts (see boot()).
const account = { website: false, signedIn: true, email: null, plan: null, notice: null };

// Every call to the server goes through here, so an ended session is noticed wherever it happens.
async function apiFetch(path, options) {
  const r = await fetch(path, options);
  if (r.status === 401 && account.website) sessionEnded();
  return r;
}

async function request(method, path, body) {
  const r = await apiFetch(path, body === undefined ? { method } : {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const err = new Error((await r.json().catch(() => ({}))).detail || r.statusText);
    err.status = r.status;
    err.signedOut = r.status === 401 && account.website;  // the sign-in page says so already
    err.upgrade = r.headers.get(UPGRADE_HEADER) === "plus";  // the free plan's daily taste is used up
    throw err;
  }
  return r.json();
}

const api = {
  get: path => request("GET", path),
  post: (path, body) => request("POST", path, body),
  put: (path, body) => request("PUT", path, body),
  patch: (path, body) => request("PATCH", path, body),
  delete: path => request("DELETE", path),
};

// Per-browser conveniences only (chosen tab, toggles). Real progress lives in SQLite.
const prefs = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
  },
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function timeUntil(ts) {
  const s = ts - Date.now() / 1000;
  if (s < 60) return "in under a minute";
  if (s < 3600) return `in ${Math.round(s / 60)} min`;
  if (s < 86400) return `in ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  return d === 1 ? "tomorrow" : `in ${d} days`;
}

const isCorrect = (item, answer) => item.accept.includes(answer.trim().toLowerCase());

const SCRIPT_LABEL = { hiragana: "ひらがな", katakana: "カタカナ" };

/* ================= speech ================= */

let jaVoice = null;

function pickVoice() {
  const voices = speechSynthesis.getVoices().filter(v => v.lang.replace("_", "-").startsWith("ja"));
  // Prefer the higher quality "Natural"/"Online" voices when the browser offers them.
  jaVoice = voices.find(v => /natural|online|google/i.test(v.name)) || voices[0] || null;
}

if ("speechSynthesis" in window) {
  pickVoice();
  speechSynthesis.addEventListener("voiceschanged", pickVoice);
}

// VOICEVOX (natural voices, run locally by the server) when it's available,
// otherwise the browser's built-in Japanese voice.
let tts = { running: false, installed: false };
let currentAudio = null;

async function refreshTts() {
  try { tts = await api.get("/api/tts/status"); } catch { tts = { running: false, installed: false }; }
  return tts;
}

// Resolves once we know whether VOICEVOX is up. The engine needs a little
// while to start with the app, so keep checking for a bit.
const ttsChecked = (async () => {
  for (let i = 0; i < 24; i++) {
    const s = await refreshTts();
    if (s.running || !s.installed) break;
    await new Promise(r => setTimeout(r, 5000));
  }
})();

// tts.prerendered: the server has fixed content (lessons, words, listening...) recorded ahead of time.
const serverVoice = () => tts.running || tts.prerendered;
const hasVoice = () => serverVoice() || !!jaVoice;

function browserSpeak(text) {
  if (!jaVoice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = jaVoice;
  u.lang = "ja-JP";
  u.rate = 0.8;
  speechSynthesis.speak(u);
}

function speak(text) {
  if (!text) return;
  reading?.stop();  // a reply being read aloud (readAloud)
  currentAudio?.pause();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (!serverVoice() || text.length > 300) return browserSpeak(text);  // unrecorded text falls back below
  const audio = new Audio(`/api/tts?text=${encodeURIComponent(text)}`);
  currentAudio = audio;
  let fellBack = false;
  const fallback = () => { if (!fellBack) { fellBack = true; browserSpeak(text); } };
  audio.addEventListener("error", fallback);
  audio.play().catch(fallback);
}

// Generate audio ahead of time (one sentence at a time, the engine is single-file),
// so 🔊 plays instantly from the server's cache when pressed. `url` and `ready` default to
// VOICEVOX's Japanese; the whiteboard passes the English voice's too.
let prefetchQueue = Promise.resolve();
function prefetchSpeech(texts, url = text => `/api/tts?text=${encodeURIComponent(text)}`, ready = serverVoice) {
  for (const text of texts) {
    if (!text || text.length > 300) continue;
    prefetchQueue = prefetchQueue
      .then(() => ttsChecked)  // pages can open before we know whether the engine is up
      .then(() => ready() && apiFetch(url(text)))
      .catch(() => {});
  }
}

function speakButton(text) {
  return el("button", {
    class: "speak",
    type: "button",
    title: hasVoice() ? "Play sound" : "No Japanese voice available",
    "aria-label": "Play sound",
    onclick: e => { e.stopPropagation(); speak(text); },
  }, icon("sound"));
}

/* ================= microphone + speech recognition ================= */

let speechStatus = null;

async function refreshSpeechStatus() {
  try { speechStatus = await api.get("/api/speech/status"); } catch { speechStatus = null; }
  return speechStatus;
}

let activeRecording = null;

async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]
    .find(t => window.MediaRecorder?.isTypeSupported(t)) || "";
  const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  recorder.addEventListener("dataavailable", e => { if (e.data.size) chunks.push(e.data); });
  recorder.start();
  const stopped = new Promise(resolve => recorder.addEventListener("stop", () => {
    stream.getTracks().forEach(t => t.stop());
    resolve(new Blob(chunks, { type: recorder.mimeType }));
  }));
  // Safety net: never record forever if the learner forgets to stop.
  const timer = setTimeout(() => recorder.state === "recording" && recorder.stop(), 30000);
  activeRecording = { stop: () => { clearTimeout(timer); if (recorder.state === "recording") recorder.stop(); return stopped; } };
  return activeRecording;
}

// Whisper on the server (the local app), or Gemini for Talk on the website (path "/api/speech/hear").
async function transcribeBlob(blob, path = "/api/speech/transcribe") {
  const form = new FormData();
  form.append("audio", blob, "speech.webm");
  const r = await apiFetch(path, { method: "POST", body: form });
  if (!r.ok) {
    const err = new Error((await r.json().catch(() => ({}))).detail || r.statusText);
    err.upgrade = r.headers.get(UPGRADE_HEADER) === "plus";
    throw err;
  }
  return r.json();
}

// The browser's own speech recognition, used by the 🎤 buttons on the website so the server
// needs no speech model. Chrome and Edge send the sound to Google or Microsoft to do it, Safari
// to Apple or on the device; Firefox has none (Whisper then, if the server has it).
const BrowserRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const browserHears = () => speechStatus?.mic === "browser" && !!BrowserRecognition;
const RECOGNITION_ERRORS = {
  "not-allowed": "Microphone access was blocked. Allow it in the browser's address bar.",
  "service-not-allowed": "This browser doesn't allow speech recognition here. Try Chrome, Edge or Safari.",
  "audio-capture": "No microphone was found.",
  network: "Your browser couldn't reach its speech recognition service. Check the connection, or try Chrome, Edge or Safari.",
  "language-not-supported": "This browser can't recognise Japanese. Try Chrome, Edge or Safari.",
};

// Like startRecording, but the browser writes down what it hears. `ended` settles when it stops,
// also by itself after a long silence; result() stops it and gives { text } like transcribeBlob.
function startListening(onInterim) {
  const rec = new BrowserRecognition();
  rec.lang = "ja-JP";
  rec.continuous = true;
  rec.interimResults = true;
  let heard = "", failure = null, done = false;
  const ended = new Promise(resolve => {
    rec.onresult = e => {
      if (done) return;
      heard = Array.from(e.results, r => r[0].transcript).join("");
      onInterim?.(heard);
    };
    rec.onerror = e => { if (e.error !== "no-speech" && e.error !== "aborted") failure = e.error; };
    rec.onend = () => { done = true; resolve(); };
  });
  rec.start();
  const timer = setTimeout(() => rec.stop(), 30000);  // as with recordings: never listen forever
  const stop = () => { clearTimeout(timer); rec.stop(); return ended; };
  return {
    ended,
    stop,
    async result() {
      await stop();
      if (failure) throw new Error(RECOGNITION_ERRORS[failure] || `Speech recognition stopped (${failure}). Try again.`);
      return { text: heard.trim() };
    },
  };
}

// A mic button: click to record, click again to stop. `onText(result)` gets the transcript;
// `onInterim(text)` the words so far, when the browser writes them down as the learner speaks.
function micButton({ onText, onError, onInterim, label = null, title = "Speak (click again to stop)" }) {
  const face = () => label ?? icon("mic");
  const button = el("button", { class: "mic", type: "button", title, "aria-label": title }, face());
  let recording = null;
  const finish = async () => {
    const rec = recording;
    recording = null;
    button.classList.remove("recording");
    button.classList.add("busy");
    button.textContent = "…";
    try {
      onText(await rec.result());
    } catch (err) {
      onError(err.message);
    } finally {
      button.classList.remove("busy");
      button.replaceChildren(face());
    }
  };
  button.addEventListener("click", async () => {
    if (button.classList.contains("busy")) return;
    if (recording) return finish();
    const status = speechStatus?.model_ready || speechStatus?.mic === "browser" ? speechStatus : await refreshSpeechStatus();
    try {
      if (browserHears()) {
        const rec = recording = startListening(onInterim);
        rec.ended.then(() => { if (recording === rec) finish(); });  // it stopped by itself
      } else {
        if (status?.mic === "browser" && !status.model_ready) {
          return onError("This browser can't turn speech into text. Chrome, Edge and Safari can.");
        }
        if (!status?.available) return onError("Speech recognition isn't installed on the server yet.");
        if (!status.model_ready) {
          api.post("/api/speech/prepare", {});
          return onError("The speech model is downloading (about 480 MB, one time). Try again in a few minutes.");
        }
        const rec = await startRecording();
        recording = { stop: rec.stop, result: async () => transcribeBlob(await rec.stop()) };
      }
      button.classList.add("recording");
      button.replaceChildren(icon("stop"));
    } catch (err) {
      recording = null;
      onError(err.name === "NotAllowedError" ? "Microphone access was blocked. Allow it in the browser's address bar." : err.message);
    }
  });
  onCleanup(() => { if (recording) recording.stop(); });
  return button;
}

/* ================= routing ================= */

let cleanups = [];
let routeArg = null;

function onCleanup(fn) { cleanups.push(fn); }

function addKeyHandler(handler) {
  document.addEventListener("keydown", handler);
  onCleanup(() => document.removeEventListener("keydown", handler));
}

function later(fn, ms) {
  const id = setTimeout(fn, ms);
  onCleanup(() => clearTimeout(id));
}

const views = {
  home: renderHome,
  progress: renderProgressPage,
  tutor: renderTutor,
  learn: renderLearn,
  review: renderReview,
  practice: renderPractice,
  notebook: renderNotebook,
  lessons: renderLessons,
  quiz: renderQuiz,
  mock: renderMock,
  kanji: renderKanji,
  words: renderWords,
  reading: renderReading,
  listening: renderListening,
  missed: renderMissed,
  story: renderStory,
  pitch: renderPitch,
  talk: renderTalk,
  board: renderBoard,
  credits: renderCredits,
  welcome: renderWelcome,
  privacy: () => renderLegal("privacy"),
  terms: () => renderLegal("terms"),
  signin: renderSignIn,
  account: renderAccountPage,
  about: renderAbout,
};

let lastHash = null;

// The sidebar's five sections, and the pages under each.
const SECTIONS = {
  home: "home", progress: "home",
  lessons: "learn", learn: "learn", practice: "learn", words: "learn", kanji: "learn",
  reading: "learn", listening: "learn", missed: "learn", story: "learn", pitch: "learn",
  review: "practice", quiz: "practice", mock: "practice",
  tutor: "tutor", talk: "tutor", board: "tutor", about: "tutor",
  notebook: "notebook",
};
const SUBNAV = {
  learn: [["lessons", "Lessons"], ["learn", "Kana"], ["words", "Words"], ["kanji", "Kanji"], ["reading", "Read & listen"]],
  practice: [["review", "Review"], ["quiz", "Quiz"]],
};
// Kana practice sits with Kana; listening, stories, shadowing and mistakes with Read & listen; mock tests with Quiz.
const SUB_ACTIVE = { practice: "learn", listening: "reading", missed: "reading", story: "reading", pitch: "reading", mock: "quiz" };

function renderSubnav(section, current) {
  const nav = $("#subnav");
  const items = SUBNAV[section];
  nav.hidden = !items;
  nav.replaceChildren(...(items || []).map(([view, label]) => el("a", { href: `#${view}`,
    class: view === current ? "active" : null, "aria-current": view === current ? "page" : null }, label)));
}

function route() {
  cleanups.forEach(fn => fn());
  cleanups = [];
  // "#lessons/n5-03" -> view "lessons", argument "n5-03"
  const [hashName, ...rest] = location.hash.slice(1).split("/");
  let name = views[hashName] ? hashName : "home";
  // Signed-out website visitors see the landing page, the sign-in page (straight away when it has
  // something to tell them, e.g. "your session has ended"), the credits, privacy policy and terms.
  const signedOut = account.website && !account.signedIn;
  if (signedOut && !["credits", "signin", "welcome", "privacy", "terms"].includes(name)) {
    // Remember where a link from a public page (/kanji/日 -> /#kanji/日) was going, for after sign-in.
    if (views[hashName] && hashName !== "home") prefs.set("after-signin", { hash: location.hash, at: Date.now() });
    name = account.notice ? "signin" : "welcome";
  }
  else if ((name === "signin" || name === "welcome") && !signedOut) name = "home";
  else if (name === "account" && !account.website) name = "home";  // the local app has no account
  document.body.classList.toggle("signed-out", signedOut);
  document.body.classList.toggle("on-signin", name === "signin");
  routeArg = rest.join("/") || null;
  // A new page starts at the top; re-rendering the same page (a script toggle) keeps its place.
  if (location.hash !== lastHash) window.scrollTo(0, 0);
  lastHash = location.hash;
  for (const section of document.querySelectorAll(".view")) {
    section.hidden = section.id !== `view-${name}`;
  }
  const section = SECTIONS[name];
  for (const link of document.querySelectorAll(".side-nav a")) {
    const here = link.dataset.section === section;
    link.classList.toggle("active", here);
    if (here) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
  }
  renderSubnav(section, SUB_ACTIVE[name] || name);
  if (!signedOut && !levelShown) refreshLevel().catch(() => {});
  closeWordPopup();
  views[name]().catch(showError);
  if (name !== "home" && !signedOut) refreshBadge();
}

function showError(err) {
  if (err.signedOut) return;
  console.error(err);
  const section = document.querySelector(".view:not([hidden]) .panel") || $("main");
  // A rate limit (429) already explains itself: "You're going a little fast. Try again in…"
  section.append(el("p", { class: "feedback bad" }, err.status === 429 ? err.message : `Something went wrong: ${err.message}`));
}

function updateBadge(count) {
  const badge = $("#due-badge");
  badge.hidden = !count;
  badge.textContent = count;
}

async function refreshBadge() {
  try { updateBadge((await api.get("/api/kana/stats")).due_count); } catch { /* ignore */ }
}

/* night or daylight: the sidebar's switch (index.html sets the saved one before the page is drawn) */

const THEME_COLOR = { night: "#111221", daylight: "#f3eee3" };

function showTheme() {
  const day = document.documentElement.dataset.theme === "daylight";
  const button = $("#theme-toggle");
  const label = day ? "Switch to night" : "Switch to daylight";
  button.replaceChildren(icon(day ? "moon" : "sun"), el("span", {}, day ? "Night" : "Daylight"));
  button.title = label;
  button.setAttribute("aria-label", label);
  $('meta[name="theme-color"]').content = THEME_COLOR[day ? "daylight" : "night"];
}

$("#theme-toggle").addEventListener("click", () => {
  const day = document.documentElement.dataset.theme !== "daylight";
  if (day) document.documentElement.dataset.theme = "daylight";
  else delete document.documentElement.dataset.theme;
  prefs.set("theme", day ? "daylight" : "night");
  showTheme();
});
showTheme();

/* script toggles (ひらがな / カタカナ) */

function getScript(key) { return prefs.get(`script.${key}`, "hiragana"); }

function syncToggles() {
  for (const toggle of document.querySelectorAll("[data-script-toggle]")) {
    const current = getScript(toggle.dataset.scriptToggle);
    for (const b of toggle.querySelectorAll("button")) {
      b.classList.toggle("active", b.dataset.script === current);
    }
  }
}

document.addEventListener("click", e => {
  const button = e.target.closest("[data-script-toggle] button");
  if (!button) return;
  prefs.set(`script.${button.parentElement.dataset.scriptToggle}`, button.dataset.script);
  syncToggles();
  route();
});

// Fade sections up as they scroll into view (skipped for reduced motion).
const revealObserver = "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches
  ? new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add("in"); revealObserver.unobserve(entry.target); }
    }), { threshold: 0.08 })
  : null;
if (revealObserver) document.documentElement.classList.add("motion");
function observeReveals() {
  if (!revealObserver) return;
  document.querySelectorAll(".fade-up:not(.in)").forEach(node => revealObserver.observe(node));
}

function setState(id, text, kind) {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = text;
  node.className = `state ${kind}`;
}

/* ================= home ================= */

// A moon that fills with the fraction `f` (a waxing moon: lit from the right), as an SVG path.
function moonPath(cx, cy, r, f) {
  if (!(f > 0)) return "";
  if (f >= 1) return `M${cx} ${cy - r}A${r} ${r} 0 1 1 ${cx} ${cy + r}A${r} ${r} 0 1 1 ${cx} ${cy - r}Z`;
  f = Math.max(f, 0.06);  // a sliver stays visible
  const rx = (r * Math.abs(1 - 2 * f)).toFixed(2);
  return `M${cx} ${cy - r}A${r} ${r} 0 0 1 ${cx} ${cy + r}A${rx} ${r} 0 0 ${f < 0.5 ? 0 : 1} ${cx} ${cy - r}Z`;
}

// The level being studied: the first with unfinished lessons.
function currentLevel(progress) {
  const levels = Object.keys(progress.lessons);
  return levels.find(l => progress.lessons[l].done < progress.lessons[l].total) || levels.at(-1);
}

let levelShown = false;

// The level's moon in the sidebar (and on Today): it fills as the level's lessons are finished.
function showLevel(progress) {
  const level = currentLevel(progress);
  const { done, total } = progress.lessons[level];
  const f = total ? done / total : 0;
  levelShown = true;
  $("#side-level").hidden = false;
  $("#side-moon").setAttribute("d", moonPath(24, 24, 20, f));
  $("#side-level-name").textContent = `JLPT ${level}`;
  $("#side-level-sub").textContent = `${done} of ${total} lessons`;
  $("#moon-lit").setAttribute("d", moonPath(100, 100, 62, f));
  $("#moon-caption").textContent = f >= 1 ? `Your ${level} moon is full: every lesson done`
    : `Your ${level} moon · ${Math.round(f * 100)}% full. It grows with every lesson you finish.`;
  return level;
}

async function refreshLevel() { showLevel(await api.get("/api/progress")); }

const WEEKDAYS_JA = "日月火水木金土";

function greet() {
  const now = new Date(), h = now.getHours();
  const [ja, en] = h >= 5 && h < 11 ? ["おはよう。", "Good morning."]
    : h >= 18 || h < 5 ? ["こんばんは。", "Good evening."] : ["こんにちは。", "Hello."];
  $("#today-hello").textContent = ja;
  $("#today-hello-en").textContent = en;
  $("#today-date").textContent = `${WEEKDAYS_JA[now.getDay()]}曜日 · ${now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}`;
}

// The last seven days of the activity chart, as small bars.
function drawWeek(days) {
  const week = days.slice(-7);
  const totals = week.map(d => d.kana + d.deck + d.quiz);
  const max = Math.max(1, ...totals);
  $("#week-bars").replaceChildren(...week.map((d, i) => {
    const day = new Date(`${d.date}T12:00:00`);
    const label = `${day.toLocaleDateString(undefined, { weekday: "long" })}: ${totals[i]}`;
    return el("div", { class: `week-day${i === week.length - 1 ? " today" : ""}`, title: label, "aria-label": label, role: "img" },
      el("div", { class: `week-bar${totals[i] ? "" : " empty"}`, style: totals[i] ? `height:${Math.max(8, totals[i] / max * 100)}%` : null }),
      el("span", { "aria-hidden": "true", lang: "ja" }, WEEKDAYS_JA[day.getDay()]));
  }));
  const sum = totals.reduce((x, y) => x + y, 0);
  $("#week-sum").textContent = sum ? `${sum} reviews and answers this week` : "Nothing studied yet this week";
}

async function renderHome() {
  greet();
  const [stats, progress] = await Promise.all([api.get("/api/kana/stats"), api.get("/api/progress")]);

  // The main button leads to whatever is most useful right now (refined by the plan below).
  const due = stats.due_count;
  $("#hero-primary").href = due ? "#review" : "#lessons";
  $("#hero-primary-label").textContent = due ? "Start review" : "Continue learning";
  renderPlan().catch(showError);
  renderBackups().catch(showError);

  updateBadge(due);
  $("#stat-due").textContent = due;
  $("#today-unit").textContent = due === 1 ? "review" : "reviews";
  $("#today-kicker").textContent = due ? "Waiting for you" : "All caught up";
  $("#stat-next").textContent = due
    ? `About ${Math.max(1, Math.round(due / 5))} minute${due < 8 ? "" : "s"}`
    : stats.next_due ? `Next review ${timeUntil(stats.next_due)}` : "Learn your first kana to start";
  $("#streak-chip").hidden = !stats.streak_days;
  $("#streak-text").textContent = `${stats.streak_days} day${stats.streak_days === 1 ? "" : "s"} in a row`;
  $("#stat-today").textContent = stats.reviews_today;
  $("#stat-accuracy").textContent = stats.accuracy_today === null
    ? `review${stats.reviews_today === 1 ? "" : "s"} today`
    : `reviews · ${Math.round(stats.accuracy_today * 100)}% right`;

  const level = showLevel(progress);
  const known = c => c ? c.known + c.mastered : 0;
  const words = progress.words?.[level], kanji = progress.kanji?.[level];
  $("#sofar-words").textContent = known(words);
  $("#sofar-words-label").textContent = words ? `of ${words.total} ${level} words known` : "words known";
  $("#sofar-kanji").textContent = known(kanji);
  $("#sofar-kanji-label").textContent = kanji ? `of ${kanji.total} ${level} kanji known` : "kanji known";
  drawWeek(progress.activity);
}

/* ================= progress ================= */

async function renderProgressPage() {
  const stats = await api.get("/api/kana/stats");
  updateBadge(stats.due_count);
  // Kana known per script; the whole chart lives under Learn.
  $("#kana-summary").replaceChildren(...Object.entries(SCRIPT_LABEL).map(([script, label]) => {
    const s = stats.scripts[script];
    const known = s.known + s.mastered;
    return el("a", { class: "kana-sum-row", href: "#learn", onclick: () => prefs.set("script.learn", script) },
      el("span", { lang: "ja" }, label),
      el("div", { class: "progress" }, el("div", { class: "progress-fill", style: `width:${known / s.total * 100}%` })),
      el("span", { class: "muted" }, `${known} / ${s.total} known${s.learning ? ` · ${s.learning} learning` : ""}`));
  }));
  await renderProgress();
}

/* ================= today's plan ================= */

// Some steps open a page whose level or script is a saved preference.
const PLAN_PREFS = { words: s => prefs.set("words.level", s.level), kana: s => s.script && prefs.set("script.learn", s.script) };

async function renderPlan() {
  const plan = await api.get("/api/plan");
  const panel = $("#plan-panel");
  const { steps } = plan;
  const done = steps.filter(s => s.done).length;
  const next = steps.find(s => !s.done);

  if (next) {
    $("#hero-primary").href = next.href;
    $("#hero-primary").onclick = () => PLAN_PREFS[next.id]?.(next);
    $("#hero-primary-label").textContent = done ? "Continue today's plan" : "Start today's plan";
  }

  const streak = plan.streak
    ? `${plan.streak} day${plan.streak > 1 ? "s" : ""} in a row`
    : plan.days_done ? "Finish today to start a new streak" : "";
  panel.replaceChildren(
    el("div", { class: "panel-head" },
      el("h2", {}, "Today's plan"),
      el("span", { class: "muted" },
        plan.complete ? `${plan.level} · all done` : `${plan.level} · about ${plan.minutes_left} min left`)),
    el("div", { class: "progress-line" },
      el("div", { class: "progress" }, el("div", { class: "progress-fill",
        style: `width:${steps.length ? done / steps.length * 100 : 0}%` })),
      el("span", {}, `${done} / ${steps.length} done`)),
    el("ol", { class: "plan-list" }, steps.map(s =>
      el("li", {},
        el("a", { class: `plan-step${s.done ? " done" : ""}${s === next ? " next" : ""}`, href: s.href,
          onclick: () => PLAN_PREFS[s.id]?.(s) },
          el("span", { class: "plan-check", "aria-hidden": "true" }, s.done ? "✓" : ""),
          el("span", {},
            el("div", { class: "plan-title" }, s.title, s.jp && el("span", { class: "jp", lang: "ja" }, s.jp)),
            el("div", { class: "plan-detail" }, s.detail)),
          el("span", { class: "plan-time" }, s.done ? "Done" : s.minutes ? `~${s.minutes} min` : ""))))),
    plan.complete
      ? el("div", { class: "plan-done", role: "status" },
          el("strong", {}, "Done for today. お疲れさまでした！"),
          streak && el("span", {}, streak))
      : el("p", { class: "hint" },
          "Steps tick themselves off as you study, and the plan starts fresh each day.",
          streak && ` Plan streak: ${streak}.`),
  );
}

/* ================= backups ================= */

function fileSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function renderBackups() {
  const data = await api.get("/api/backup");
  const panel = $("#backup-panel");
  if (data.website) {
    panel.replaceChildren(
      el("div", { class: "panel-head" },
        el("h2", {}, "Your data"),
        el("span", { class: "muted" }, fileSize(data.size))),
      el("p", { class: "muted" }, "Your progress is saved to your account. You can download a copy of it at any time."),
      el("div", { class: "btn-row backup-actions" },
        el("a", { class: "btn btn-primary", href: "/api/backup/download", download: "" },
          el("span", { class: "arrow" }, "Download my data")),
        el("a", { class: "btn", href: "#account" }, "Account & data")));
    return;
  }
  const status = el("p", { class: "backup-status", role: "status" });
  const fileInput = el("input", { type: "file", accept: ".db,application/vnd.sqlite3", hidden: true });

  async function restore(label, send) {
    if (!confirm(`Replace all your current progress with ${label}?

`
      + "Your current progress is saved to the backups folder first, so you can undo this.")) return;
    panel.querySelectorAll("button").forEach(b => { b.disabled = true; });
    status.className = "backup-status";
    status.textContent = "Restoring…";
    try {
      await send();
      status.className = "backup-status ok";
      status.textContent = "Restored. Reloading…";
      later(() => location.reload(), 800);
    } catch (err) {
      status.className = "backup-status bad";
      status.textContent = err.message;
      panel.querySelectorAll("button").forEach(b => { b.disabled = false; });
    }
  }

  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    restore(`the backup "${file.name}"`, async () => {
      const r = await apiFetch("/api/backup/restore", { method: "POST",
        headers: { "Content-Type": "application/octet-stream" }, body: file });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
    });
  });

  const daily = data.backups;
  panel.replaceChildren(
    el("div", { class: "panel-head" },
      el("h2", {}, "Your data"),
      el("span", { class: "muted" }, `tutor.db · ${fileSize(data.size)}`)),
    el("p", { class: "muted" },
      `All your progress lives in one file on this computer. A copy is saved each day you use the app (the last ${data.keep} are kept), `,
      "and you can download one to keep somewhere safe, like a USB stick or cloud drive."),
    el("div", { class: "btn-row backup-actions" },
      el("a", { class: "btn btn-primary", href: "/api/backup/download", download: "" },
        el("span", { class: "arrow" }, "Download a backup")),
      el("button", { class: "btn", type: "button", onclick: () => fileInput.click() }, "Restore from a file…"),
      fileInput),
    status,
    daily.length
      ? el("div", { class: "list backup-list" }, daily.map(b =>
          el("div", { class: "list-row" },
            el("div", { class: "list-main" },
              el("div", { class: "list-title" },
                new Date(b.modified * 1000).toLocaleString(undefined,
                  { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }),
                el("small", {}, b.before_restore ? "saved before a restore" : "daily copy")),
              el("div", { class: "list-sub" }, fileSize(b.size))),
            el("button", { class: "btn btn-ghost", type: "button",
              onclick: () => restore(`the copy from ${shortDate(b.date)}`,
                () => api.post(`/api/backup/restore/${encodeURIComponent(b.name)}`)) }, "Restore"))))
      : el("p", { class: "muted" }, "No daily copies yet."),
    el("p", { class: "hint" }, "Daily copies are in ", el("span", { class: "backup-folder" }, data.folder), "."),
  );
}

/* ================= progress dashboard ================= */

const SVG_NS = "http://www.w3.org/2000/svg";

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) node.setAttribute(k, v);
  node.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

// Round an axis maximum up to 1, 2 or 5 × a power of ten.
function niceMax(value) {
  if (value <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map(m => m * p).find(v => v >= value);
}

function shortDate(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function chartTip(container) {
  const tip = el("div", { class: "chart-tip", hidden: true });
  container.append(tip);
  return {
    show(x, y, ...content) { tip.replaceChildren(...content); tip.style.left = `${x}px`; tip.style.top = `${y}px`; tip.hidden = false; },
    hide() { tip.hidden = true; },
  };
}

const SERIES = [
  ["kana", "Kana reviews", "var(--series-1)"],
  ["deck", "Word, kanji & mistake reviews", "var(--series-2)"],
  ["quiz", "Quiz, reading & listening", "var(--series-3)"],
];

function drawActivity(container, days) {
  container.replaceChildren();
  const totals = days.map(d => d.kana + d.deck + d.quiz);
  if (!totals.some(Boolean)) {
    container.append(el("div", { class: "chart-empty" }, "No study activity in the last 30 days yet."));
    return;
  }
  const W = Math.max(300, container.clientWidth), H = 190;
  const m = { l: 34, r: 8, t: 10, b: 24 };
  const plotW = W - m.l - m.r, plotH = H - m.t - m.b;
  const max = niceMax(Math.max(...totals));
  const y = v => m.t + plotH - (v / max) * plotH;
  const slot = plotW / days.length;
  const barW = Math.min(24, slot * 0.7);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img",
    "aria-label": "Study activity per day for the last 30 days. Use Show table for the numbers." });

  for (const v of [0, max / 2, max]) {
    root.append(svg("line", { class: v ? "grid" : "baseline", x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }));
    root.append(svg("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, String(Math.round(v))));
  }

  const tip = chartTip(container);
  days.forEach((d, i) => {
    const cx = m.l + slot * i + slot / 2;
    const band = svg("rect", { class: "hover-band", x: m.l + slot * i, y: m.t, width: slot, height: plotH, rx: 4 });
    root.append(band);
    // Stack bottom-up with a 2px surface gap between segments; only the top one gets rounded ends.
    const segs = SERIES.map(([key, , color]) => ({ v: d[key], color })).filter(s => s.v > 0);
    let base = y(0);
    segs.forEach((s, n) => {
      const h = (s.v / max) * plotH - (n > 0 ? 2 : 0);
      if (h <= 0) return;
      const top = base - h - (n > 0 ? 2 : 0);
      const x0 = cx - barW / 2;
      if (n === segs.length - 1) {
        const r = Math.min(4, h / 2, barW / 2);
        root.append(svg("path", { fill: s.color, d:
          `M${x0},${top + h} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + barW - r} ` +
          `Q${x0 + barW},${top} ${x0 + barW},${top + r} V${top + h} Z` }));
      } else {
        root.append(svg("rect", { fill: s.color, x: x0, y: top, width: barW, height: h }));
      }
      base = top;
    });
    // Weekly ticks, plus "Today"; drop a weekly tick that would crowd the last label.
    if (i === 0 || i === days.length - 1 || (i % 7 === 0 && days.length - 1 - i >= 4)) {
      root.append(svg("text", { x: cx, y: H - 6, "text-anchor": i === 0 ? "start" : i === days.length - 1 ? "end" : "middle" },
        i === days.length - 1 ? "Today" : shortDate(d.date)));
    }
    const hit = svg("rect", { class: "hit", x: m.l + slot * i, y: m.t, width: slot, height: plotH });
    const showTip = () => {
      band.classList.add("on");
      const scale = container.clientWidth / W;
      tip.show(cx * scale, (y(totals[i]) - 8) * scale,
        el("strong", {}, `${shortDate(d.date)} · ${totals[i]} total`),
        ...SERIES.map(([key, label, color]) => el("div", { class: "row" }, el("i", { style: `background:${color}` }), `${label}: ${d[key]}`)));
    };
    hit.addEventListener("mouseenter", showTip);
    hit.addEventListener("mouseleave", () => { band.classList.remove("on"); tip.hide(); });
    root.append(hit);
  });
  container.prepend(root);
}

function activityTable(days) {
  const rows = days.filter(d => d.kana + d.deck + d.quiz).reverse();
  return el("table", { class: "data-table" },
    el("thead", {}, el("tr", {}, el("th", {}, "Day"), SERIES.map(([, label]) => el("th", {}, label)), el("th", {}, "Total"))),
    el("tbody", {}, rows.map(d => el("tr", {},
      el("td", {}, shortDate(d.date)), SERIES.map(([key]) => el("td", {}, d[key])), el("td", {}, d.kana + d.deck + d.quiz)))));
}

function drawQuizTrend(container, history) {
  container.replaceChildren();
  if (!history.length) {
    container.append(el("div", { class: "chart-empty" }, "Take a quiz to start tracking your scores."));
    return;
  }
  const W = Math.max(300, container.clientWidth), H = 170;
  const m = { l: 40, r: 44, t: 12, b: 24 };
  const plotW = W - m.l - m.r, plotH = H - m.t - m.b;
  const pts = history.map((q, i) => ({
    ...q, pct: Math.round(q.correct / q.total * 100),
    x: m.l + (history.length === 1 ? plotW / 2 : (plotW * i) / (history.length - 1)),
  }));
  const y = v => m.t + plotH - (v / 100) * plotH;
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img",
    "aria-label": `Quiz scores over your last ${pts.length} quizzes; latest ${pts.at(-1).pct}%.` });
  for (const v of [0, 50, 100]) {
    root.append(svg("line", { class: v ? "grid" : "baseline", x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }));
    root.append(svg("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, `${v}%`));
  }
  if (pts.length > 1) {
    root.append(svg("path", { fill: "var(--series-1)", opacity: 0.1,
      d: `M${pts[0].x},${y(0)} ${pts.map(p => `L${p.x},${y(p.pct)}`).join(" ")} L${pts.at(-1).x},${y(0)} Z` }));
    root.append(svg("path", { fill: "none", stroke: "var(--series-1)", "stroke-width": 2, "stroke-linejoin": "round",
      "stroke-linecap": "round", d: pts.map((p, i) => `${i ? "L" : "M"}${p.x},${y(p.pct)}`).join(" ") }));
  }
  const tip = chartTip(container);
  pts.forEach((p, i) => {
    root.append(svg("circle", { cx: p.x, cy: y(p.pct), r: 4, fill: "var(--series-1)", stroke: "var(--surface)", "stroke-width": 2 }));
    const hit = svg("circle", { class: "hit", cx: p.x, cy: y(p.pct), r: 12 });
    hit.addEventListener("mouseenter", () => {
      const scale = container.clientWidth / W;
      tip.show(p.x * scale, (y(p.pct) - 10) * scale,
        el("strong", {}, new Date(p.date * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })),
        `${p.correct} / ${p.total} correct (${p.pct}%)`);
    });
    hit.addEventListener("mouseleave", () => tip.hide());
    root.append(hit);
    if (i === pts.length - 1) {
      root.append(svg("text", { class: "end-label", x: p.x + 8, y: y(p.pct) + 4 }, `${p.pct}%`));
    }
  });
  container.prepend(root);
}

async function renderProgress() {
  const data = await api.get("/api/progress");
  const t = data.totals;
  $("#progress-totals").textContent =
    `${t.study_days} study day${t.study_days === 1 ? "" : "s"} · ${t.reviews} reviews · ${t.quizzes} quiz${t.quizzes === 1 ? "" : "zes"}`;

  const meter = (label, value, total, text) => el("div", { class: `meter${total ? "" : " no-data"}` },
    el("div", { class: "meter-label" }, el("span", {}, label), el("span", { class: "value" }, text)),
    el("div", { class: "meter-track", role: "progressbar", "aria-label": label,
      "aria-valuenow": total ? Math.round(value / total * 100) : 0, "aria-valuemin": 0, "aria-valuemax": 100 },
      el("div", { class: "meter-fill", style: `width:${total ? Math.min(100, value / total * 100) : 0}%` })));
  const known = c => c.known + c.mastered;
  const quizMeters = Object.entries(QUIZ_TYPES).map(([type, [jp, en]]) => {
    const s = data.quiz_by_type[type];
    return meter(`${jp} ${en}`, s?.correct || 0, s?.total || 0,
      s ? `${Math.round(s.correct / s.total * 100)}% of last ${s.total}` : "no quizzes yet");
  });
  // One level at a time, starting at the level of the first unfinished lesson; kana sit with N5.
  const levels = Object.keys(data.lessons);
  const showLevel = level => {
    shownLevel.progress = level;
    const lessons = data.lessons[level], kanji = data.kanji?.[level], words = data.words?.[level];
    const reading = data.reading?.[level], listening = data.listening?.[level];
    $("#progress-level-tabs").replaceChildren(levelTabs(levels, level, showLevel));
    $("#progress-meters").replaceChildren(...[
      level === "N5" && meter("Hiragana", known(data.kana.hiragana), data.kana.hiragana.total, `${known(data.kana.hiragana)} / ${data.kana.hiragana.total}`),
      level === "N5" && meter("Katakana", known(data.kana.katakana), data.kana.katakana.total, `${known(data.kana.katakana)} / ${data.kana.katakana.total}`),
      meter("Lessons", lessons.done, lessons.total, `${lessons.done} / ${lessons.total} complete`),
      words && meter("Words", known(words), words.total, `${known(words)} / ${words.total} known`),
      kanji && meter("Kanji", known(kanji), kanji.total, `${known(kanji)} / ${kanji.total} known`),
      reading && meter("Reading passages", reading.done, reading.total, `${reading.done} / ${reading.total} read`),
      listening && meter("Listening items", listening.done, listening.total, `${listening.done} / ${listening.total} done`),
    ].filter(Boolean));
    $("#progress-note").textContent = `Rough guide, not an official score: the real ${level} also tests more vocabulary, reading and listening than these lessons cover.`;
  };
  showLevel(shownLevel.progress || levels.find(lvl => data.lessons[lvl].done < data.lessons[lvl].total) || levels.at(-1));
  $("#quiz-meters").replaceChildren(...quizMeters);

  const draw = () => {
    drawActivity($("#activity-chart"), data.activity);
    drawQuizTrend($("#quiz-chart"), data.quiz_history);
  };
  draw();
  const last = data.quiz_history.at(-1);
  const n = data.quiz_history.length;
  $("#quiz-trend-note").textContent = !last ? "" : n === 1 ? "Your first quiz" : `Last ${n} quizzes`;

  const tableBtn = $("#activity-table-btn");
  const table = $("#activity-table");
  table.hidden = true;
  tableBtn.textContent = "Show table";
  tableBtn.onclick = () => {
    table.hidden = !table.hidden;
    tableBtn.textContent = table.hidden ? "Show table" : "Hide table";
    if (!table.hidden) table.replaceChildren(activityTable(data.activity));
  };

  let resizeTimer;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(draw, 150); };
  window.addEventListener("resize", onResize);
  onCleanup(() => window.removeEventListener("resize", onResize));
}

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

/* ================= review ================= */

async function renderReview() {
  const body = $("#review-body");
  // Focus mode: no menus while the cards are up; Esc ends the session.
  document.body.classList.add("focus-mode");
  onCleanup(() => document.body.classList.remove("focus-mode"));
  addKeyHandler(e => { if (e.key === "Escape" && document.body.classList.contains("focus-mode")) location.hash = "#home"; });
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
  const session = { reviewed: 0, correct: 0, missed: [], last: null, view: 0 };
  const miss = (key, ask, answer, say) => {
    if (session.missed.some(m => m.key === key)) return null;
    session.missed.push({ key, ask, answer, say });
    return key;
  };
  const answered = (kind, reviewId, show, correct, missKey) => {
    session.reviewed++;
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
      stage.querySelectorAll("button").forEach(b => { b.disabled = true; });
      const res = await api.post("/api/kanji/review", { card_id: card.id, rating, elapsed_ms: Math.round(performance.now() - shownAt) });
      const missKey = rating === "again"
        ? miss(`kanji:${card.id}`, card.kanji, card.meanings.slice(0, 3).join(", "), card.examples[0]?.word) : null;
      answered("kanji", res.review_id, () => showKanjiCard(cards, idx, dueCount), rating !== "again", missKey);
      updateBadge(Math.max(0, remaining - 1));
      showKanjiCard(cards, idx + 1, dueCount);
    }

    function showAnswer() {
      const example = card.examples[0];
      const diagram = strokeDiagram(card.strokes, { size: 120, numbers: false });
      reveal.replaceChildren(
        el("div", { class: "kanji-review-answer" },
          diagram.node,
          el("div", {},
            el("div", { class: "meaning" }, card.meanings.slice(0, 3).join(", ")),
            card.on.length ? el("div", { class: "kanji-reading" }, el("span", { class: "label" }, "On"), el("span", { lang: "ja" }, card.on.join("、"))) : "",
            card.kun.length ? el("div", { class: "kanji-reading" }, el("span", { class: "label" }, "Kun"), el("span", { lang: "ja" }, card.kun.join("、"))) : "",
            example ? el("div", { class: "muted" }, el("span", { lang: "ja" }, `${example.word} (${example.reading})`), ` ${example.meaning}`) : "")),
        el("div", { class: "grade-row" },
          [["again", "Again", "forgot"], ["hard", "Hard", "barely"], ["good", "Good", "knew it"], ["easy", "Easy", "instant"]]
            .map(([r, label, hint], n) => el("button", { class: `btn grade-${r}`, type: "button", onclick: () => grade(r) },
              label, el("small", {}, `${n + 1} · ${hint}`)))));
      later(diagram.play, 100);
      if (example) speak(example.word);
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
      el("div", { class: "prompt-label" }, "What does this kanji mean, and how is it read?"),
      el("div", { class: "big-word kanji-review-char", lang: "ja" }, card.kanji),
      reveal);
    body.replaceChildren(sessionBar(remaining), stage);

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
      body.replaceChildren(sessionBar(remaining), stage);
    }
  }

  function sessionBar(remaining) {
    const left = size > 0 ? Math.min(remaining, size - session.reviewed) : remaining;
    return el("div", { class: "session-bar" },
      el("span", {}, `${left} left`),
      el("div", { class: "progress" },
        el("div", { class: "progress-fill",
          style: `width:${(session.reviewed / (session.reviewed + left)) * 100}%` })),
      el("span", {}, `${session.reviewed} done`),
      session.last ? el("button", { class: "btn btn-ghost undo-btn", type: "button", onclick: undoLast,
        title: "Take back your last answer (Ctrl+Z)" }, "↶ Undo") : "");
  }

  function showDeckCard(cards, idx, dueCount) {
    if (idx >= cards.length || sessionOver()) return loadBatch();
    const card = cards[idx];
    const remaining = dueCount - idx;
    const shownAt = performance.now();
    const stage = el("div", { class: "card-stage" });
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
      stage.querySelectorAll("button").forEach(b => { b.disabled = true; });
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
      showDeckCard(cards, idx + 1, dueCount);
    }

    const gradeButtons = () => el("div", { class: "grade-row" },
      [["again", "Again", "forgot"], ["hard", "Hard", "barely"], ["good", "Good", "knew it"], ["easy", "Easy", "instant"]]
        .map(([r, label, hint], n) => el("button", { class: `btn grade-${r}`, type: "button", onclick: () => grade(r) },
          label, el("small", {}, `${n + 1} · ${hint}`))));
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
    const example = (english = true) => !card.example ? "" : el("div", { class: "review-example" },
      richEl("div", { class: "jp-line", lang: "ja" }, card.example.segments),
      english ? el("div", { class: "muted" }, card.example.en) : "");

    if (card.kind === "vocab") {
      const reveal = el("div", { class: "reveal" });
      const showAnswer = (readingOk = null) => {
        reveal.replaceChildren(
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
        speak(card.reading);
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
        reveal.replaceChildren(
          el("div", { class: "word-head", style: "justify-content:center" },
            el("span", { class: "big-word", lang: "ja" }, card.word), speakButton(card.reading)),
          card.word !== card.reading ? el("div", { class: "word-reading", lang: "ja", style: "font-size:1.2rem" }, card.reading) : "",
          example(!card.cloze),  // its English is already shown with the question
          right
            ? gradeButtons()
            : el("div", { class: "btn-row", style: "justify-content:center" },
                el("button", { class: "btn btn-primary", type: "button", onclick: () => grade("again") }, "Continue"),
                el("button", { class: "btn btn-ghost", type: "button", onclick: () => grade("hard"),
                  title: "Count it: you wrote another word that means this" }, "Mine means this too")));
        speak(card.reading);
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
      const play = () => speak(card.jp);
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
        reveal.replaceChildren(
          !check ? "" : el("div", { class: `feedback ${same ? "ok" : "bad"}` },
            same ? "✓ That's what was said." : check.diff.length ? "Not quite. Where yours differs:" : "Not quite what was said."),
          ...(check && !same ? diffView(check.diff, "the sentence") : []),
          richEl("div", { class: "jp-line review-sentence", lang: "ja" }, card.segments),
          el("div", { class: "muted" }, card.romaji),
          el("div", { class: "meaning" }, card.en),
          card.lesson ? el("div", { class: "muted word-level" }, card.lesson) : "",
          el("div", { class: "btn-row", style: "justify-content:center" },
            el("button", { class: "btn btn-ghost", type: "button", onclick: play }, icon("sound"), " Hear it again")),
          gradeButtons());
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
        el("button", { class: "btn listen-play", type: "button", onclick: play, "aria-label": "Play the sentence" },
          icon("sound"), " Play"),
        attempt, reveal);
      later(play, 250);
      later(() => attempt.focus(), 0);
    } else if (card.kind === "grammar") {
      // The sentence with a particle or a verb ending left out, and its English: type what goes there.
      const input = el("input", { class: "answer", lang: "ja", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
        placeholder: "kana or romaji", "aria-label": "The missing part, in kana or romaji" });
      const feedback = el("div", { class: "feedback" });
      const reveal = el("div", { class: "reveal" });
      const showAnswer = res => {
        reveal.replaceChildren(
          richEl("div", { class: "jp-line review-sentence", lang: "ja" }, card.segments),
          el("div", { class: "muted" }, card.romaji),
          card.lesson ? el("div", { class: "muted word-level" }, card.lesson) : "",
          res.correct
            ? gradeButtons()
            : el("div", { class: "btn-row", style: "justify-content:center" },
                el("button", { class: "btn btn-primary", type: "button", onclick: () => grade("again") }, "Continue"),
                res.fits ? el("button", { class: "btn btn-ghost", type: "button", onclick: () => grade("hard"),
                  title: "Count it: yours fits this sentence too" }, "Mine fits too") : ""));
        speak(card.jp);
        setKeys(res.correct ? gradeKeysOrGood : e => { if (e.key === "Enter") { e.preventDefault(); grade("again"); } });
      };
      input.addEventListener("keydown", async e => {
        if (e.key !== "Enter" || e.isComposing || input.readOnly || !input.value.trim()) return;
        e.preventDefault();
        e.stopPropagation(); // don't let this Enter also grade the card
        input.readOnly = true;
        const res = await api.post("/api/deck/check-blank", { card_id: card.id, answer: input.value });
        input.classList.add(res.correct ? "ok" : "bad");
        feedback.className = `feedback ${res.correct ? "ok" : "bad"}`;
        feedback.textContent = res.correct ? "✓ Right. How easily did it come?"
          : res.fits ? `The sentence has 「${res.answer}」. Yours can fit there too.`
          : `✗ It's 「${res.answer}」. It comes back soon.`;
        showAnswer(res);
      });
      keys(["Enter", "check, then Good"], ["1–4", "how well you knew it"], ["Esc", "end session"]);
      stage.append(
        el("div", { class: "prompt-label" }, card.blank === "particle" ? "Which particle goes in the blank?" : "Which ending goes in the blank?"),
        richEl("div", { class: "jp-line review-sentence", lang: "ja" }, card.blanked),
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
        reveal.replaceChildren(
          !check ? "" : el("div", { class: `feedback${same ? " ok" : ""}` },
            check.verdict === "same" ? "✓ That's it: the same as Sensei's version."
              : same ? "✓ That's it: the same sounds as Sensei's version, written another way."
              : check.diff.length ? "Not quite Sensei's version. Where they differ:" : "Not quite Sensei's version."),
          ...(check && !same ? diffView(check.diff, "Sensei's version") : []),
          el("div", { class: "fix", style: "font-size:1.3rem" }, el("span", { class: "new" }, card.correct)),
          card.note ? el("div", { class: "note" }, card.note) : "",
          check && !same ? el("p", { class: "muted" }, "Said the same thing another way? Then grade it as if you knew it.") : "",
          gradeButtons());
        speak(card.correct);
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
    const tools = el("div", { class: "card-tools" },
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => pause().catch(showError),
        title: "It stops coming up in your reviews; resume it in your Notebook" },
        card.kind === "mistake" ? "Stop reviewing this correction" : sentence ? "Stop reviewing this sentence" : "Stop reviewing this word"));
    body.replaceChildren(sessionBar(remaining), stage, tools);
  }

  function showCard(cards, idx, dueCount) {
    if (idx >= cards.length || sessionOver()) return loadBatch();
    const card = cards[idx];
    const remaining = dueCount - idx;
    const shownAt = performance.now();
    const view = ++session.view;
    let checked = false;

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
      updateBadge(Math.max(0, remaining - 1));
      if (autoplay.checked) speak(card.kana);

      if (res.correct) {
        input.classList.add("ok");
        feedback.className = "feedback ok";
        feedback.textContent = `✓ ${res.romaji}`;
        later(next, 700);
      } else {
        input.classList.add("bad");
        feedback.className = "feedback bad";
        feedback.textContent = `✗ It's “${res.romaji}” — press Enter to continue`;
        if (card.note) noteBox.replaceChildren(el("div", { class: "note" }, card.note));
        // A typo is the usual reason to take an answer back: offer it here already.
        body.querySelector(".session-bar")?.replaceWith(sessionBar(Math.max(0, remaining - 1)));
        keys(["Enter", "next"], ["Esc", "end session"]);
      }
    });

    let moved = false;
    function next() {
      if (moved || view !== session.view) return;  // already moved on, or undone and shown again
      moved = true;
      showCard(cards, idx + 1, dueCount);
    }

    keys(["Enter", "check, then next"], ["Esc", "end session"]);
    body.replaceChildren(
      sessionBar(remaining),
      el("div", { class: "card-stage" },
        el("div", { class: "card-meta" }, el("span", { lang: "ja" }, SCRIPT_LABEL[card.script]), speakButton(card.kana)),
        el("div", { class: "big-kana", lang: "ja" }, card.kana),
        input,
        feedback,
        noteBox,
      ),
    );
    input.focus();
  }

  // The end of a session: what was missed, a second look at it, and what comes next.
  const ja = text => /[぀-ヿ㐀-鿿]/.test(text || "") ? "ja" : "en";
  let passing = false;  // going over the missed cards: don't bring the next batch in meanwhile

  // moreDue: cards still due when the session ended at its size; the next session starts afresh.
  function finished(nextDue, moreDue = 0) {
    document.body.classList.remove("focus-mode");
    $("#review-keys").replaceChildren();
    const view = ++session.view;
    const pct = session.reviewed ? Math.round((session.correct / session.reviewed) * 100) : null;
    const missed = session.missed;
    const ahead = el("p", {});
    const back = el("button", { class: "btn btn-primary", type: "button", hidden: true,
      onclick: () => { document.body.classList.add("focus-mode"); loadBatch().catch(showError); } }, "Continue: cards are due again");
    const nextSession = () => {
      Object.assign(session, { reviewed: 0, correct: 0, missed: [], last: null });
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
    body.replaceChildren(el("div", { class: "empty" },
      bigMark(session.reviewed ? "full" : "tea"),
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
    const m = missed[idx];
    const reveal = el("div", { class: "reveal" });
    const next = () => goOver(idx + 1, nextDue, moreDue);
    const show = () => {
      reveal.replaceChildren(
        el("div", { class: "fix", style: "font-size:1.4rem;margin:.5rem 0" }, el("span", { class: "new", lang: ja(m.answer) }, m.answer)),
        el("button", { class: "btn btn-primary", type: "button", onclick: next },
          el("span", { class: "arrow" }, idx + 1 < missed.length ? "Next" : "Done")));
      if (m.say) speak(m.say);
      setPassKeys(e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); next(); } });
    };
    reveal.append(el("button", { class: "btn btn-primary", type: "button", onclick: show }, "Show answer"));
    setPassKeys(e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } });
    keys(["Enter", "show the answer, then next"]);
    body.replaceChildren(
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

/* ================= practice ================= */

async function renderPractice() {
  const body = $("#practice-body");
  const [hira, kata] = await Promise.all(
    ["hiragana", "katakana"].map(s => api.get(`/api/kana/groups?script=${s}`)));
  const byScript = { hiragana: hira.groups, katakana: kata.groups };

  const saved = prefs.get("practice", null);
  const unlockedIds = new Set(
    [...hira.groups, ...kata.groups].filter(g => g.unlocked).map(g => g.id));
  const settings = saved || {
    scripts: ["hiragana"],
    groups: unlockedIds.size ? [...unlockedIds] : ["a"],
    mode: "type",
  };

  const scriptChips = ["hiragana", "katakana"].map(s =>
    el("label", { class: "chip" },
      el("input", { type: "checkbox", value: s, checked: settings.scripts.includes(s) }),
      el("span", { lang: "ja" }, SCRIPT_LABEL[s])));

  const groupChips = hira.groups.map(g =>
    el("label", { class: "chip", title: g.items.map(i => i.kana).join(" ") },
      el("input", { type: "checkbox", value: g.id, checked: settings.groups.includes(g.id) }),
      g.label,
      unlockedIds.has(g.id) ? null : el("span", { class: "muted" }, "· new")));

  const modeToggle = el("div", { class: "segmented" },
    el("button", { "data-mode": "type", type: "button" }, "Type the reading"),
    el("button", { "data-mode": "pick", type: "button" }, "Pick the kana"),
    el("button", { "data-mode": "write", type: "button" }, "Write it"));
  const setMode = m => {
    settings.mode = m;
    modeToggle.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.mode === m));
  };
  modeToggle.addEventListener("click", e => e.target.dataset.mode && setMode(e.target.dataset.mode));
  setMode(settings.mode);

  const setAllGroups = on => groupChips.forEach(c => { c.querySelector("input").checked = on; });
  const error = el("p", { class: "feedback bad" });

  body.replaceChildren(
    el("div", { class: "field" },
      el("div", { class: "field-label" }, "Scripts"),
      el("div", { class: "chips" }, scriptChips)),
    el("div", { class: "field" },
      el("div", { class: "field-label" }, "Sets",
        el("span", {},
          el("button", { class: "btn btn-ghost", type: "button", onclick: () => setAllGroups(true) }, "All"),
          el("button", { class: "btn btn-ghost", type: "button", onclick: () => setAllGroups(false) }, "None"))),
      el("div", { class: "chips" }, groupChips)),
    el("div", { class: "field" },
      el("div", { class: "field-label" }, "Mode"),
      modeToggle),
    error,
    el("div", { class: "btn-row" },
      el("button", { class: "btn btn-primary", onclick: start }, "Start practice")),
  );

  function start() {
    settings.scripts = scriptChips.map(c => c.querySelector("input")).filter(i => i.checked).map(i => i.value);
    settings.groups = groupChips.map(c => c.querySelector("input")).filter(i => i.checked).map(i => i.value);
    let pool = settings.scripts.flatMap(s =>
      byScript[s].filter(g => settings.groups.includes(g.id))
        .flatMap(g => g.items.map(item => ({ ...item, script: s }))));
    // Writing goes one character at a time; combos like きゃ are two characters already practised.
    if (settings.mode === "write") pool = pool.filter(item => item.kana.length === 1);
    if (pool.length < 4) {
      error.textContent = settings.mode === "write"
        ? "Pick at least one script and sets with 4+ single kana (combos aren't written here)."
        : "Pick at least one script and enough sets for 4+ kana.";
      return;
    }
    prefs.set("practice", settings);
    runPractice(body, pool, settings.mode);
  }
}

// Which kana comes next in free practice. Every kana in the session comes up once before any comes
// back; after that each is drawn by its weight: a right answer halves it, a wrong one doubles it, and
// the longer a kana hasn't come up the likelier it gets, so none is left out. The weights stay in the
// browser, so the next session starts where this one ended; a kana not practised yet starts from its
// review history (one you often miss starts higher).
const PRACTICE_WEIGHT = { right: 0.5, wrong: 2, min: 0.2, max: 8 };

function practiceDeck(pool, saved = {}, random = Math.random) {
  const weights = { ...saved };
  const key = item => `${item.script}:${item.kana}`;
  const limit = w => Math.min(PRACTICE_WEIGHT.max, Math.max(PRACTICE_WEIGHT.min, w));
  pool.forEach(item => {
    if (weights[key(item)] != null) return;
    weights[key(item)] = item.reviews >= 2 ? limit(1 + 2 * (1 - item.right / item.reviews)) : 1;
  });
  const lastTurn = new Map();
  let turn = 0, prev = null;

  function take(item) {
    lastTurn.set(item, ++turn);
    prev = item;
    return item;
  }

  return {
    take,
    next() {
      const unseen = pool.filter(item => !lastTurn.has(item));
      const choices = unseen.length ? unseen : pool.filter(item => item !== prev);
      const odds = choices.map(item => weights[key(item)] *
        (lastTurn.has(item) ? 1 + (turn - lastTurn.get(item)) / pool.length : 1));
      let r = random() * odds.reduce((a, b) => a + b, 0);
      const i = odds.findIndex(w => (r -= w) < 0);
      return take(choices[i === -1 ? choices.length - 1 : i]);
    },
    record(item, correct) {
      weights[key(item)] = limit(weights[key(item)] * (correct ? PRACTICE_WEIGHT.right : PRACTICE_WEIGHT.wrong));
    },
    get seen() { return lastTurn.size; },
    weights: () => weights,
  };
}

function runPractice(body, pool, mode) {
  const score = { right: 0, total: 0, streak: 0 };
  const retry = []; // missed items, each with a countdown until it comes back
  const deck = practiceDeck(pool, prefs.get("practice.weights", {}));
  let last = null;

  const scoreLabel = el("span");
  const stage = el("div", { class: "card-stage" });

  body.replaceChildren(
    el("div", { class: "session-bar" },
      scoreLabel,
      el("span", { style: "flex:1" }),
      el("button", { class: "btn", onclick: () => route() }, "Stop")),
    stage,
  );

  // A missed kana comes back for another try a few questions later, but never two such tries in a
  // row, so a run of misses can't keep the others out.
  let retried = false;
  function pickItem() {
    retry.forEach(r => r.wait--);
    const ready = retried ? -1 : retry.findIndex(r => r.wait <= 0);
    retried = ready !== -1;
    if (retried) return deck.take(retry.splice(ready, 1)[0].item);
    return deck.next();
  }

  function record(item, correct) {
    score.total++;
    if (correct) { score.right++; score.streak++; }
    else { score.streak = 0; retry.push({ item, wait: 3 }); }
    deck.record(item, correct);
    prefs.set("practice.weights", deck.weights());
  }

  function updateScore() {
    scoreLabel.textContent = score.total
      ? `${score.right} / ${score.total} correct · streak ${score.streak} · ${deck.seen} of ${pool.length} seen`
      : "Let's go!";
  }

  function nextQuestion() {
    cleanups.forEach(fn => fn());
    cleanups = [];
    updateScore();
    const item = pickItem();
    last = item;
    ({ pick: askPick, write: askWrite }[mode] || askType)(item);
  }

  async function askWrite(item) {
    const paths = (await kanaStrokes(item.kana))[item.kana];
    if (last !== item) return;  // stopped or moved on while loading
    if (!paths) {
      stage.replaceChildren(el("p", { class: "muted" }, "Stroke data (KanjiVG) isn't installed, so writing can't be checked."));
      return;
    }
    const feedback = el("div", { class: "feedback" });
    const nextBtn = el("button", { class: "btn btn-primary", type: "button", hidden: true, onclick: nextQuestion },
      el("span", { class: "arrow" }, "Next"));
    const pad = writingPad(paths, { mode: "memory", onDone: (mistakes, info) => {
      const ok = mistakes === 0 && !info.hinted;
      record(item, ok);
      updateScore();
      speak(item.kana);
      feedback.className = `feedback ${ok ? "ok" : "bad"}`;
      feedback.textContent = ok ? `✓ ${item.kana}` : `${item.kana}: it comes back in a moment for another try.`;
      nextBtn.hidden = false;
      nextBtn.focus();
    } });
    addKeyHandler(e => { if (e.key === "Enter" && !nextBtn.hidden) { e.preventDefault(); nextQuestion(); } });
    stage.replaceChildren(
      el("div", { class: "card-meta" }, `Write it in ${SCRIPT_LABEL[item.script]}`),
      el("div", { class: "big-romaji", style: "font-size:2.6rem;margin:.25rem 0 .75rem" }, item.romaji),
      el("div", { class: "write-wrap" }, pad.canvas, pad.status, feedback,
        el("div", { class: "btn-row" },
          el("button", { class: "btn btn-ghost", type: "button", onclick: pad.showHint }, "Show hint"),
          el("button", { class: "btn btn-ghost", type: "button", onclick: () => { feedback.textContent = ""; pad.reset(); } }, icon("replay"), "Start over"),
          nextBtn)),
    );
  }

  function askType(item) {
    let answered = false;
    const input = el("input", {
      class: "answer", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
      placeholder: "romaji", "aria-label": "Reading in romaji",
    });
    const feedback = el("div", { class: "feedback" });

    input.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (answered) return nextQuestion();
      if (!input.value.trim()) return;
      answered = true;
      input.readOnly = true;
      const ok = isCorrect(item, input.value);
      record(item, ok);
      updateScore();
      speak(item.kana);
      input.classList.add(ok ? "ok" : "bad");
      feedback.className = `feedback ${ok ? "ok" : "bad"}`;
      feedback.textContent = ok ? `✓ ${item.romaji}` : `✗ It's “${item.romaji}” — press Enter to continue`;
      if (ok) later(nextQuestion, 600);
    });

    stage.replaceChildren(
      el("div", { class: "card-meta" }, el("span", { lang: "ja" }, SCRIPT_LABEL[item.script])),
      el("div", { class: "big-kana", lang: "ja" }, item.kana),
      input,
      feedback,
    );
    input.focus();
  }

  function askPick(item) {
    // Distractors from the same script, never sharing the same reading (ぢ/じ, づ/ず).
    const others = shuffle(pool.filter(p =>
      p.script === item.script && p.romaji !== item.romaji));
    const fallback = shuffle(pool.filter(p => p.romaji !== item.romaji && !others.includes(p)));
    const options = shuffle([item, ...[...others, ...fallback].slice(0, 3)]);
    let answered = false;

    const feedback = el("div", { class: "feedback" });
    const buttons = options.map((opt, n) =>
      el("button", { class: "choice", lang: "ja", type: "button", onclick: () => choose(n) }, opt.kana));

    function choose(n) {
      if (answered) return;
      answered = true;
      const ok = options[n] === item;
      record(item, ok);
      updateScore();
      speak(item.kana);
      buttons.forEach((b, i) => {
        b.disabled = true;
        if (options[i] === item) b.classList.add("ok");
        else if (i === n) b.classList.add("bad");
      });
      feedback.className = `feedback ${ok ? "ok" : "bad"}`;
      feedback.textContent = ok ? "✓ Correct" : `✗ “${item.romaji}” is ${item.kana}`;
      later(nextQuestion, ok ? 600 : 1600);
    }

    addKeyHandler(e => {
      const n = Number(e.key) - 1;
      if (n >= 0 && n < buttons.length) choose(n);
    });

    stage.replaceChildren(
      el("div", { class: "card-meta" }, "Which kana is…"),
      el("div", { class: "big-romaji", style: "font-size:3rem;margin:.5rem 0" }, item.romaji),
      el("div", { class: "choices" }, buttons),
      feedback,
      el("p", { class: "hint" }, "Keys ", el("kbd", {}, "1"), "–", el("kbd", {}, "4"), " also work"),
    );
  }

  nextQuestion();
}

/* ================= lessons ================= */

/* Pages that list every level show one at a time, starting at the learner's level (that of
   their first unfinished lesson). A picked level holds until the app is reloaded. */
const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
const shownLevel = {};

function learnerLevel(lessons) {
  return lessons.find(l => l.status !== "done")?.level || LEVELS.at(-1);
}

function levelTabs(levels, active, onPick) {
  return el("div", { class: "segmented level-tabs", role: "group", "aria-label": "JLPT level" }, levels.map(lvl =>
    el("button", { type: "button", class: lvl === active ? "active" : "", "aria-pressed": String(lvl === active),
      onclick: () => onPick(lvl) }, lvl)));
}

// One level's cards under a heading with its progress and the level tabs.
function levelBlock({ page, levels, level, done, total, doneWord, intro, cards, rerender }) {
  return el("section", { class: "level-block", "aria-labelledby": `${page}-${level}` },
    el("div", { class: "level-head" },
      el("h3", { id: `${page}-${level}` }, `JLPT ${level}`,
        el("span", { class: "muted level-count" }, `${done} / ${total} ${doneWord}`)),
      levelTabs(levels, level, lvl => { shownLevel[page] = lvl; rerender(); })),
    intro ? el("p", { class: "muted level-intro" }, intro) : "",
    el("div", { class: "lesson-grid" }, cards));
}

async function renderLessons() {
  const body = $("#lessons-body");
  if (routeArg) return renderLesson(body, routeArg);

  const { lessons } = await api.get("/api/lessons");
  const next = lessons.find(l => l.status !== "done");
  const levels = [...new Set(lessons.map(l => l.level))];
  const intro = {
    N5: "The basics: polite sentences, particles, verbs, adjectives and counting.",
    N4: "Builds on N5: plain forms, experience, ability, plans, obligations and conditions.",
    N3: "Everyday intermediate grammar: timing, cause and effect, viewpoints, rules and decisions.",
    N2: "Upper-intermediate grammar for news, notices and essays: formal contrasts, reasons, trends and certainty.",
    N1: "Advanced, mostly written grammar for speeches, editorials and literature: emphasis, formal purpose, strong feeling.",
  };
  const level = shownLevel.lessons ||= learnerLevel(lessons);
  const ofLevel = lessons.filter(l => l.level === level);
  body.replaceChildren(
    el("div", { class: "panel-head" },
      el("h2", {}, "JLPT lessons"),
      el("span", { class: "muted" }, "Read, practice with Sensei, then mark complete to add the words to your reviews")),
    levelBlock({
      page: "lessons", levels, level, total: ofLevel.length, doneWord: "complete", intro: intro[level],
      done: ofLevel.filter(l => l.status === "done").length, rerender: renderLessons,
      cards: ofLevel.map(l =>
        el("a", { class: `lesson-card${l === next ? " next" : ""}`, href: `#lessons/${l.id}` },
          el("div", { class: "num" }, `${l.level} · Lesson ${l.number}`,
            l.status !== "new" && el("span", { class: `status-pill ${l.status}` }, l.status === "done" ? "Done ✓" : "In progress")),
          el("div", { class: "jp", lang: "ja" }, l.jp_title),
          el("div", { class: "title" }, l.title),
          el("div", { class: "goal" }, l.goal))),
    }));
}

// Shows which sounds of the target sentence were heard (green) or missed (red).
function shadowFeedback(cmp, heardText) {
  const who = browserHears() ? "your browser" : "Whisper";
  const verdict = cmp.perfect ? "Excellent!"
    : cmp.score >= 70 ? `Close! Compare what ${who} heard with the red parts.`
    : "Keep practising. Listen again and repeat slowly.";
  return el("div", {},
    el("div", { class: "shadow-score" }, el("strong", {}, `${cmp.score}%`), ` ${verdict}`),
    el("div", { class: "shadow-runs", lang: "ja" }, cmp.runs.map(r => el("span", { class: r.ok ? "ok" : "miss" }, r.t))),
    el("div", { class: "muted", style: "font-size:.82rem" }, `${who[0].toUpperCase()}${who.slice(1)} heard: `, el("span", { lang: "ja" }, heardText)));
}

async function renderLesson(body, id) {
  const lesson = await api.get(`/api/lessons/${id}`);
  prefetchSpeech(lesson.examples.map(e => e.jp));
  const showRomaji = prefs.get("lesson.romaji", true);
  const romajiToggle = el("label", { class: "toggle" },
    el("input", { type: "checkbox", checked: showRomaji, onchange: e => {
      prefs.set("lesson.romaji", e.target.checked);
      examples.classList.toggle("hide-romaji", !e.target.checked);
    } }), "Romaji");

  const examples = el("div", { class: showRomaji ? "" : "hide-romaji" }, lesson.examples.map(ex => {
    const result = el("div", { class: "shadow-result" });
    return el("div", { class: "example" },
      richEl("div", { class: "jp-line", lang: "ja" }, ex.segments),
      el("div", { class: "romaji" }, ex.romaji),
      el("div", { class: "en" }, ex.en),
      el("div", { class: "example-actions" },
        speakButton(ex.jp),
        micButton({
          title: "Say this sentence (click again to stop)",
          onInterim: text => result.replaceChildren(el("span", { class: "muted", lang: "ja" }, text)),
          onText: async ({ text }) => {
            if (!text) { result.replaceChildren(el("span", { class: "muted" }, "Didn't catch anything. Try again.")); return; }
            const cmp = await api.post("/api/speech/compare", { target: ex.jp, heard: text });
            result.replaceChildren(shadowFeedback(cmp, text));
          },
          onError: message => result.replaceChildren(el("span", { class: "feedback bad" }, message)),
        })),
      result);
  }));

  const unsaved = lesson.vocab.filter(v => !v.saved).length;
  const complete = el("button", { class: "btn", type: "button", disabled: lesson.status === "done" && !unsaved },
    lesson.status === "done" ? (unsaved ? `Add ${unsaved} words to reviews` : "Completed ✓")
      : `✓ Mark complete${unsaved ? ` · add ${unsaved} words to reviews` : ""}`);
  complete.addEventListener("click", async () => {
    complete.disabled = true;
    const res = await api.post(`/api/lessons/${id}/complete`, {});
    complete.textContent = res.words_added ? `Completed ✓ · ${res.words_added} words added` : "Completed ✓";
    refreshBadge();
  });

  const practice = el("button", { class: "btn btn-primary", type: "button" }, icon("chat"), "Practice with Sensei");
  practice.addEventListener("click", async () => {
    practice.disabled = true;
    const { chat_id } = await api.post(`/api/lessons/${id}/practice`, {});
    tutor.chatId = chat_id;
    prefs.set("chat.current", chat_id);
    tutor.autoStart = "I've read the lesson. Let's practice!";
    location.hash = "#tutor";
  });

  body.replaceChildren(
    el("div", { class: "lesson-head" },
      el("a", { class: "back", href: "#lessons" }, "← All lessons"),
      el("div", { class: "lesson-level" }, `JLPT ${lesson.level} · Lesson ${lesson.number}`),
      el("h2", {}, lesson.title),
      el("div", { class: "jp", lang: "ja" }, lesson.jp_title),
      el("p", { class: "goal" }, `Goal: ${lesson.goal}`)),
    el("div", { class: "lesson-section" },
      el("h3", {}, "Key points"),
      el("ul", { class: "lesson-points" }, lesson.points.map(segs => richEl("li", {}, segs)))),
    el("div", { class: "lesson-section" },
      el("h3", {}, "Examples", el("span", { class: "h3-tools" },
        el("a", { class: "btn btn-ghost", href: `#pitch/${lesson.id}` }, "Pitch practice →"), romajiToggle)),
      examples),
    el("div", { class: "lesson-section" },
      el("h3", {}, "Vocabulary"),
      el("table", { class: "vocab-table" }, el("tbody", {}, lesson.vocab.map(v =>
        el("tr", {},
          el("td", {}, richEl("div", { class: "vw", lang: "ja" }, v.segments)),
          el("td", { class: "vr", lang: "ja" }, v.reading !== v.word ? v.reading : ""),
          el("td", { class: "vm" }, v.meaning),
          el("td", {}, speakButton(v.reading))))))),
    el("div", { class: "lesson-actions" },
      practice,
      complete,
      lesson.next_id && el("a", { class: "btn btn-ghost", href: `#lessons/${lesson.next_id}` }, "Next lesson →")),
    el("p", { class: "hint" }, "Tip: click any Japanese word to look it up."),
  );
  window.scrollTo(0, 0);
}

/* ================= reading practice ================= */

const READING_INTRO = {
  N5: "Very short notes, messages, diaries and a menu like the JLPT N5 reading section. The first step into reading Japanese.",
  N4: "Short memos, emails, notices and simple essays like the JLPT N4 reading section. A step up from N5.",
  N3: "Short notes, notices and essays like the JLPT N3 reading section. Read, answer every question, then check the explanations and the translation.",
  N2: "Longer essays, formal notices and A/B opinion pieces like the JLPT N2 reading section. Look for the writer's main point.",
  N1: "Dense, abstract essays, formal notices and a long passage like the JLPT N1 reading section. Follow the argument and watch for choices that go too far.",
};

async function renderReading() {
  const body = $("#reading-body");
  if (routeArg) return renderPassage(body, routeArg);

  const [{ passages }, { lessons }] = await Promise.all([api.get("/api/reading"), api.get("/api/lessons")]);
  const levels = [...new Set(passages.map(p => p.level))];
  const level = shownLevel.reading ||= learnerLevel(lessons);
  const ofLevel = passages.filter(p => p.level === level);
  const next = ofLevel.find(p => !p.result);
  body.replaceChildren(
    el("div", { class: "panel-head" }, practiceTabs("reading"),
      el("span", { class: "muted" }, "Tap any word to look it up")),
    levelBlock({
      page: "reading", levels, level, total: ofLevel.length, doneWord: "read", intro: READING_INTRO[level],
      done: ofLevel.filter(p => p.result).length, rerender: renderReading,
      cards: ofLevel.map(p =>
        el("a", { class: `lesson-card${p === next ? " next" : ""}`, href: `#reading/${p.id}` },
          el("div", { class: "num" }, `${p.level} · Passage ${p.number}`,
            p.result && el("span", { class: `status-pill ${p.result.best === p.result.total ? "done" : "started"}` },
              `Best ${p.result.best} / ${p.result.total}`)),
          el("div", { class: "jp", lang: "ja" }, p.jp_title),
          el("div", { class: "title" }, p.title),
          el("div", { class: "goal" }, `${p.kind} · ${p.questions} question${p.questions > 1 ? "s" : ""} · about ${p.minutes} min`))),
    }));
}

// Furigana inside an answer button: plain ruby, no clickable words, so a tap picks the answer.
function inlineRuby(segments) {
  const span = el("span", { class: "choice-text", lang: "ja" });
  span.innerHTML = renderRich(segments).replace(/^<p>|<\/p>$/g, "");
  return span;
}

// opts (from the mistakes page): only = the one question to ask, back = the back link,
// next() = a promise of the "next mistake" link.
async function renderPassage(body, id, opts = {}) {
  const p = await api.get(`/api/reading/${id}`);
  const startedAt = performance.now();
  const retry = opts.only != null;
  const shown = retry ? [opts.only] : p.questions.map((_, i) => i);
  const chosen = shown.map(() => null);
  let checked = false;

  const furiganaOn = prefs.get("reading.furigana", true);
  const page = el("div", { class: `reading-page${furiganaOn ? "" : " no-furigana"}` });
  const furiganaToggle = el("label", { class: "toggle" },
    el("input", { type: "checkbox", checked: furiganaOn, onchange: e => {
      prefs.set("reading.furigana", e.target.checked);
      page.classList.toggle("no-furigana", !e.target.checked);
    } }), "Furigana");

  const text = el("div", { class: "reading-text" }, p.text.map(t =>
    el("div", { class: "reading-para" },
      richEl("div", { class: "jp-line", lang: "ja" }, t.segments),
      speakButton(t.jp.replace(/\n/g, "。")))));

  const check = el("button", { class: "btn btn-primary", type: "button", disabled: true }, "Check answers");
  const summary = el("div", { role: "status" });
  const questions = shown.map((index, qi) => {
    const q = p.questions[index];
    const explain = el("div");
    const buttons = q.choices.map((c, ci) =>
      el("button", { class: "quiz-choice jp reading-choice", type: "button", "aria-pressed": "false",
        onclick: () => pick(qi, ci) }, el("span", { class: "key" }, ci + 1), inlineRuby(c)));
    return { buttons, explain, node: el("div", { class: "reading-q" },
      el("div", { class: "reading-q-head" }, el("span", { class: "reading-q-num" }, `問${index + 1}`),
        richEl("div", { class: "jp-line", lang: "ja" }, q.segments)),
      el("div", { class: "quiz-choices reading-choices" }, buttons),
      explain) };
  });

  function pick(qi, ci) {
    if (checked) return;
    chosen[qi] = ci;
    questions[qi].buttons.forEach((b, i) => {
      b.classList.toggle("picked", i === ci);
      b.setAttribute("aria-pressed", String(i === ci));
    });
    check.disabled = chosen.includes(null);
  }

  check.addEventListener("click", async () => {
    if (checked || chosen.includes(null)) return;
    checked = true;
    check.disabled = true;
    const res = retry
      ? await api.post(`/api/missed/reading/${id}/${opts.only}`, { answer: chosen[0] })
      : await api.post(`/api/reading/${id}/answers`,
        { answers: chosen, elapsed_ms: Math.round(performance.now() - startedAt) });
    res.results.forEach((r, qi) => {
      const q = questions[qi];
      q.buttons.forEach((b, i) => {
        b.disabled = true;
        b.classList.remove("picked");
        if (i === r.answer) b.classList.add("ok");
        else if (i === r.chosen) b.classList.add("bad");
      });
      q.explain.replaceChildren(
        el("p", { class: `feedback ${r.correct ? "ok" : "bad"}` }, r.correct ? "✓ Correct" : `✗ The answer is ${r.answer + 1}`),
        el("div", { class: "quiz-explain" }, r.why));
    });
    const minutes = Math.max(1, Math.round((performance.now() - startedAt) / 60000));
    if (!retry) summary.replaceChildren(el("p", { class: "reading-score" },
      el("strong", {}, `${res.correct} / ${res.total} correct`), ` · ${minutes} min (suggested: about ${p.minutes} min)`));
    check.hidden = true;
    after.replaceChildren(...afterSections(res));
  });

  function afterSections(res) {
    const unsaved = res.vocab.filter(v => !v.saved).length;
    const addWords = el("button", { class: "btn", type: "button", disabled: !unsaved },
      unsaved ? `＋ Add ${unsaved} key word${unsaved > 1 ? "s" : ""} to reviews` : "Key words are in your reviews ✓");
    addWords.addEventListener("click", async () => {
      addWords.disabled = true;
      const r = await api.post(`/api/reading/${id}/words`, {});
      addWords.textContent = `${r.words_added} word${r.words_added === 1 ? "" : "s"} added ✓`;
      refreshBadge();
    });
    return [
      el("details", { class: "lesson-section reading-translation" },
        el("summary", {}, "English translation"),
        res.translation.map(t => el("p", { class: "reading-en" }, t))),
      el("div", { class: "lesson-section" },
        el("h3", {}, "Key words"),
        el("table", { class: "vocab-table" }, el("tbody", {}, res.vocab.map(v =>
          el("tr", {},
            el("td", {}, richEl("div", { class: "vw", lang: "ja" }, v.segments)),
            el("td", { class: "vr", lang: "ja" }, v.reading !== v.word ? v.reading : ""),
            el("td", { class: "vm" }, v.meaning),
            el("td", {}, speakButton(v.reading))))))),
      el("div", { class: "lesson-actions" },
        addWords,
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => renderPassage(body, id, opts) }, icon("replay"), "Try again"),
        opts.next ? nextSlot(opts.next())
          : p.next_id && el("a", { class: "btn btn-primary", href: `#reading/${p.next_id}` }, "Next passage →")),
    ];
  }

  addKeyHandler(e => {
    if (checked || e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    if (e.key === "Enter" && !check.disabled) check.click();
  });

  const after = el("div");
  page.append(
    el("div", { class: "lesson-head" },
      opts.back || el("a", { class: "back", href: "#reading" }, "← All passages"),
      el("div", { class: "lesson-level" }, `JLPT ${p.level} · Passage ${p.number} · ${p.kind}`),
      el("h2", {}, p.title),
      el("div", { class: "jp", lang: "ja" }, p.jp_title),
      el("p", { class: "goal" }, retry
        ? `You missed question ${opts.only + 1}${p.questions.length > 1 ? ` of ${p.questions.length}` : ""} before. Read the passage again and answer it.`
        : `${p.questions.length} question${p.questions.length > 1 ? "s" : ""} · about ${p.minutes} minutes`)),
    el("div", { class: "reading-toolbar" }, furiganaToggle,
      el("span", { class: "muted" }, "Kanji beyond the study lists keep their furigana, as on the JLPT.")),
    text,
    el("div", { class: "lesson-section" },
      el("h3", {}, retry ? "Question" : "Questions"),
      questions.map(q => q.node),
      el("div", { class: "lesson-actions" }, check),
      summary),
    after);
  body.replaceChildren(page);
  window.scrollTo(0, 0);
}

/* ================= listening practice ================= */

const LISTENING_INTRO = {
  N5: "Short, slow conversations like the JLPT N5 listening section: plans, shopping, times and numbers, greetings and simple replies.",
  N4: "Everyday conversations like the JLPT N4 listening section: what happens next, key details, what to say in a situation and quick replies.",
  N3: "Conversations and short talks like the JLPT N3 listening section, read by a narrator, a woman and a man. Listen, answer, then check the transcript.",
  N2: "Faster, longer conversations like the JLPT N2 listening section, including integrated comprehension: weigh several options against what people say.",
  N1: "Lectures, reviews and formal conversations like the JLPT N1 listening section. Listen for the speaker's real point and for subtle replies.",
};
const LISTENING_HOWTO = {
  task: "Listen and choose what the person will do. The question is asked before and after the conversation.",
  point: "Listen for the detail the question asks about. The question is asked before and after the conversation.",
  summary: "Listen to the whole talk. On the test the question and the choices are only spoken, so they appear here as numbers.",
  quick: "Listen to one line and three replies, then choose the best reply. The replies are only spoken.",
  utterance: "Listen to the situation and choose what you would say. On the test there is a picture; here the situation is spoken, and so are the three choices.",
  integrated: "Listen to the explanation of the options, then to the conversation. Keep track of each person's conditions.",
};

// The Reading / Listening / Story / Mistakes switch at the top of the lists.
function practiceTabs(active) {
  const mistakes = el("a", { class: active === "missed" ? "active" : "", href: "#missed" }, "Mistakes");
  api.get("/api/missed").then(d => {
    if (d.questions.length) mistakes.textContent = `Mistakes (${d.questions.length})`;
  }).catch(() => {});
  return el("div", { class: "segmented" },
    el("a", { class: active === "reading" ? "active" : "", href: "#reading" }, "Reading"),
    el("a", { class: active === "listening" ? "active" : "", href: "#listening" }, "Listening"),
    el("a", { class: active === "story" ? "active" : "", href: "#story" }, "Story"),
    el("a", { class: active === "pitch" ? "active" : "", href: "#pitch" }, "Shadowing"),
    mistakes);
}

// Plays a script line by line, each role in its own VOICEVOX voice (or the browser's
// voice at a different pitch when VOICEVOX isn't running).
function dialoguePlayer(script, voices, { onLine } = {}) {
  let stopped = false;
  let audio = null;
  const pitch = { N: 1, F: 1.3, M: 0.75 };
  const pause = ms => new Promise(r => setTimeout(r, ms));

  function browserLine(line) {
    return new Promise(resolve => {
      if (!jaVoice) return resolve();
      const u = new SpeechSynthesisUtterance(line.text);
      u.voice = jaVoice;
      u.lang = "ja-JP";
      u.rate = 0.9;
      u.pitch = pitch[line.who] ?? 1;
      u.onend = resolve;
      u.onerror = resolve;
      speechSynthesis.speak(u);
    });
  }

  function playLine(line) {
    if (!voices) return browserLine(line);
    return new Promise(resolve => {
      audio = new Audio(dialogueUrl(line, voices));
      currentAudio = audio;  // so other sound buttons stop it
      audio.onended = resolve;
      audio.onerror = () => browserLine(line).then(resolve);
      audio.play().catch(() => browserLine(line).then(resolve));
    });
  }

  return {
    async play() {
      stopped = false;
      for (let i = 0; i < script.length; i++) {
        if (stopped) return false;
        onLine?.(i);
        await playLine(script[i]);
        // A longer pause after the narrator's opening, as on the test.
        if (!stopped) await pause(i === 0 && script[0].who === "N" ? 1500 : 600);
      }
      onLine?.(-1);
      return !stopped;
    },
    stop() {
      stopped = true;
      audio?.pause();
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      onLine?.(-1);
    },
  };
}

function dialogueUrl(line, voices) {
  return `/api/tts?text=${encodeURIComponent(line.text)}&speaker=${voices[line.who]}`;
}

async function renderListening() {
  const body = $("#listening-body");
  if (routeArg) return renderListeningItem(body, routeArg);

  const [{ items }, { lessons }] = await Promise.all([api.get("/api/listening"), api.get("/api/lessons")]);
  const levels = [...new Set(items.map(i => i.level))];
  const level = shownLevel.listening ||= learnerLevel(lessons);
  const ofLevel = items.filter(i => i.level === level);
  const next = ofLevel.find(i => !i.result);
  body.replaceChildren(
    el("div", { class: "panel-head" }, practiceTabs("listening"),
      el("span", { class: "muted" }, hasVoice() ? "Headphones recommended" : "No Japanese voice found: install VOICEVOX or a system voice")),
    levelBlock({
      page: "listening", levels, level, total: ofLevel.length, doneWord: "done", intro: LISTENING_INTRO[level],
      done: ofLevel.filter(i => i.result).length, rerender: renderListening,
      cards: ofLevel.map(i =>
        el("a", { class: `lesson-card${i === next ? " next" : ""}`, href: `#listening/${i.id}` },
          el("div", { class: "num" }, `${i.level} · Item ${i.number}`,
            i.result && el("span", { class: `status-pill ${i.result.last ? "done" : "started"}` }, i.result.last ? "Correct ✓" : "Try again")),
          el("div", { class: "jp", lang: "ja" }, i.kind_jp),
          el("div", { class: "title" }, i.title),
          el("div", { class: "goal" }, i.kind_en))),
    }));
}

// opts (from the mistakes page): retry, back and next() as for renderPassage.
async function renderListeningItem(body, id, opts = {}) {
  await ttsChecked;
  const item = await api.get(`/api/listening/${id}`);
  let plays = 0;
  let answered = false;
  let playing = false;

  const status = el("div", { class: "listen-status", role: "status" });
  const playBtn = el("button", { class: "play-big", type: "button", "aria-label": "Play" }, icon("play"));
  const player = dialoguePlayer(item.script, item.voices, {
    onLine: i => {
      status.textContent = i >= 0 ? `Playing… ${i + 1} / ${item.script.length}` : (plays ? `Played ${plays} time${plays > 1 ? "s" : ""}` : "");
      if (answered) transcript.querySelectorAll(".listen-line").forEach((n, k) => n.classList.toggle("speaking", k === i));
    },
  });
  onCleanup(() => player.stop());

  async function togglePlay() {
    if (playing) { player.stop(); return; }
    playing = true;
    plays++;
    playBtn.replaceChildren(icon("stop"));
    playBtn.setAttribute("aria-label", "Stop");
    await player.play();
    playing = false;
    playBtn.replaceChildren(icon("play"));
    playBtn.setAttribute("aria-label", "Play");
  }
  playBtn.addEventListener("click", togglePlay);

  // Make every clip once before the first play, so lines follow each other without gaps.
  async function prepare() {
    if (!item.voices) { status.textContent = hasVoice() ? "Using the browser's voice (VOICEVOX isn't running)." : "No Japanese voice available."; return; }
    playBtn.disabled = true;
    for (let i = 0; i < item.script.length; i++) {
      status.textContent = `Preparing audio… ${i + 1} / ${item.script.length}`;
      try { await apiFetch(dialogueUrl(item.script[i], item.voices)); } catch { /* playing will fall back */ }
      if (!body.isConnected) return;
    }
    playBtn.disabled = false;
    status.textContent = "Ready. Press play when you're ready.";
  }

  const feedback = el("div");
  const transcript = el("div");
  const after = el("div");
  const buttons = item.choices.map((c, n) =>
    el("button", { class: `quiz-choice jp listen-choice${c ? "" : " number-only"}`, type: "button", onclick: () => choose(n) },
      el("span", { class: "key" }, n + 1), c ? inlineRuby(c) : el("span", { class: "muted" }, `Choice ${n + 1}`)));

  async function choose(n) {
    if (answered) return;
    answered = true;
    buttons.forEach(b => { b.disabled = true; });
    const res = await api.post(`/api/listening/${id}/answer`, { answer: n, plays, retry: !!opts.retry });
    buttons.forEach((b, i) => {
      // Reveal what the spoken-only choices said.
      if (!item.choices[i]) b.replaceChildren(el("span", { class: "key" }, i + 1), inlineRuby(res.choices[i]));
      if (i === res.answer) b.classList.add("ok");
      else if (i === n) b.classList.add("bad");
    });
    feedback.replaceChildren(
      el("p", { class: `feedback ${res.correct ? "ok" : "bad"}` }, res.correct ? "✓ Correct" : `✗ The answer is ${res.answer + 1}`),
      el("div", { class: "quiz-explain" }, res.why));
    transcript.replaceChildren(el("div", { class: "lesson-section" },
      el("h3", {}, "Transcript"),
      el("div", { class: "listen-transcript" }, res.transcript.map(line =>
        el("div", { class: `listen-line role-${line.who}` },
          el("span", { class: "listen-who" }, line.label),
          el("div", { class: "listen-text" },
            richEl("div", { class: "jp-line", lang: "ja" }, line.segments),
            line.en && el("div", { class: "en" }, line.en)),
          el("button", { class: "speak", type: "button", "aria-label": "Play this line",
            onclick: () => dialoguePlayer([line].map(l => ({ who: l.who, text: l.jp })), item.voices).play() }, icon("sound")))))));
    after.replaceChildren(...listeningAfter(res));
  }

  function listeningAfter(res) {
    const unsaved = res.vocab.filter(v => !v.saved).length;
    const addWords = el("button", { class: "btn", type: "button", disabled: !unsaved },
      unsaved ? `＋ Add ${unsaved} key word${unsaved > 1 ? "s" : ""} to reviews` : "Key words are in your reviews ✓");
    addWords.addEventListener("click", async () => {
      addWords.disabled = true;
      const r = await api.post(`/api/listening/${id}/words`, {});
      addWords.textContent = `${r.words_added} word${r.words_added === 1 ? "" : "s"} added ✓`;
      refreshBadge();
    });
    return [
      el("div", { class: "lesson-section" },
        el("h3", {}, "Key words"),
        el("table", { class: "vocab-table" }, el("tbody", {}, res.vocab.map(v =>
          el("tr", {},
            el("td", {}, richEl("div", { class: "vw", lang: "ja" }, v.segments)),
            el("td", { class: "vr", lang: "ja" }, v.reading !== v.word ? v.reading : ""),
            el("td", { class: "vm" }, v.meaning),
            el("td", {}, speakButton(v.reading))))))),
      el("div", { class: "lesson-actions" },
        addWords,
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => renderListeningItem(body, id, opts) }, icon("replay"), "Try again"),
        opts.next ? nextSlot(opts.next())
          : item.next_id && el("a", { class: "btn btn-primary", href: `#listening/${item.next_id}` }, "Next item →")),
    ];
  }

  addKeyHandler(e => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    if (e.key === " " && !playBtn.disabled) { e.preventDefault(); togglePlay(); return; }
    const n = Number(e.key) - 1;
    if (!answered && n >= 0 && n < buttons.length) choose(n);
  });

  body.replaceChildren(
    el("div", { class: "lesson-head" },
      opts.back || el("a", { class: "back", href: "#listening" }, "← All listening"),
      el("div", { class: "lesson-level" }, `JLPT ${item.level} · Item ${item.number} · ${item.kind_en} (${item.kind_jp})`),
      el("h2", {}, item.title),
      el("p", { class: "goal" }, LISTENING_HOWTO[item.kind])),
    el("div", { class: "listen-player" }, playBtn, status),
    el("div", { class: "lesson-section" },
      el("h3", {}, "Question"),
      item.choices_printed && item.question_segments.length
        ? richEl("div", { class: "jp-line listen-question", lang: "ja" }, item.question_segments)
        : el("p", { class: "muted" }, item.kind === "quick" ? "Which reply is best?" : item.kind === "utterance" ? "What would you say?" : "Listen for the question at the end."),
      el("div", { class: "quiz-choices listen-choices" }, buttons),
      feedback),
    transcript,
    after);
  window.scrollTo(0, 0);
  prepare();
}

/* ================= mistakes (reading and listening questions to try again) ================= */

const MISSED_SOURCE = { practice: "practice", mock: "a mock test", retry: "a retry" };
const missedKey = q => q.kind === "reading" ? `reading/${q.ref}/${q.question}` : `listening/${q.ref}`;

// A placeholder that turns into the link once the promise gives it.
function nextSlot(promise) {
  const slot = el("span");
  promise.then(link => slot.replaceWith(link)).catch(() => slot.remove());
  return slot;
}

/* ================= daily stories ================= */

// "Written by" switch: Gemini writes far better Japanese than small local models.
function storyWriterRow(info) {
  const select = el("select", { "aria-label": "Story writer", onchange: e => {
    api.post("/api/story/writer", { writer: e.target.value }).catch(showError);
  } },
    el("option", { value: "gemini", disabled: !info.gemini_ready, selected: info.writer === "gemini" },
      info.gemini_ready ? "Gemini (recommended)" : "Gemini (add GEMINI_API_KEY to .env)"),
    el("option", { value: "chat", selected: info.writer === "chat" }, `Same as chat · ${info.chat_model}`));
  return el("label", { class: "story-writer muted" }, "Written by ", select);
}

function storyDate(ts, opts = { month: "short", day: "numeric" }) {
  return new Date(ts * 1000).toLocaleDateString(undefined, opts);
}

function storyCard(s) {
  return el("a", { class: "lesson-card", href: `#story/${s.id}` },
    el("div", { class: "num" }, `${s.level} · ${storyDate(s.created_at)}`,
      s.read_at && el("span", { class: "status-pill done" }, s.total ? `${s.correct} / ${s.total}` : "Read ✓")),
    s.title_jp && el("div", { class: "jp", lang: "ja" }, s.title_jp),
    el("div", { class: "title" }, s.title),
    el("div", { class: "goal" },
      `You knew ${Math.round(s.coverage * 100)}% · ${s.new_words} new word${s.new_words === 1 ? "" : "s"}`));
}

async function renderStory() {
  const body = $("#story-body");
  if (routeArg) return renderStoryPage(body, Number(routeArg));
  const [info] = await Promise.all([api.get("/api/story"), refreshAllowance()]);
  const head = el("div", { class: "panel-head" }, practiceTabs("story"),
    el("span", { class: "muted" }, "Written by Sensei from the words you know"));
  const main = el("div", { class: "story-start" });

  if (!info.ready) {
    main.append(
      el("h2", {}, "Your daily story"),
      el("p", {}, "Every day Sensei writes a short story using only words you've studied, plus 3 new ones. " +
        "The app checks every word, so you can understand almost all of it."),
      el("div", { class: "meter" },
        el("div", { class: "meter-label" }, el("span", {}, "Words saved"),
          el("span", { class: "value" }, `${info.known} / ${info.needed}`)),
        el("div", { class: "meter-track" },
          el("div", { class: "meter-fill", style: `width:${Math.min(100, info.known / info.needed * 100)}%` }))),
      el("p", { class: "muted" },
        `Stories unlock at ${info.needed} saved words. Finish lessons or add words from the word lists to get there.`),
      el("div", { class: "btn-row" },
        el("a", { class: "btn btn-primary", href: "#words" }, "Add words"),
        el("a", { class: "btn", href: "#lessons" }, "Lessons")));
  } else if (!info.ai) {
    main.append(el("h2", {}, "Your daily story"),
      el("p", {}, "Sensei needs an AI model to write stories. Add GEMINI_API_KEY to your .env file, or start Ollama, then reload."));
  } else {
    const topic = el("input", { type: "text", maxlength: 120, placeholder: "Or type your own topic…", class: "story-topic" });
    const write = el("button", { class: "btn btn-primary", type: "button" },
      info.today ? "Write another story" : "Write today's story");
    const status = el("div", { class: "story-status", role: "status" });
    const chips = el("div", { class: "topic-chips" }, info.topics.map(t =>
      el("button", { class: "chip", type: "button", onclick: e => {
        const on = !e.target.classList.contains("active");
        chips.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
        e.target.classList.toggle("active", on);
        topic.value = on ? t : "";
      } }, t)));
    topic.addEventListener("input", () => chips.querySelectorAll(".chip").forEach(c => c.classList.remove("active")));
    write.addEventListener("click", async () => {
      write.disabled = true;
      topic.disabled = true;
      status.replaceChildren(el("span", { class: "spinner", "aria-hidden": "true" }),
        el("span", {}, `Sensei is writing, then the app checks every word against the ${info.known} you know. ` +
          "This takes about a minute (a few with a local model)."));
      try {
        const res = await api.post("/api/story", { topic: topic.value.trim() || null });
        location.hash = `#story/${res.id}`;
      } catch (err) {
        status.replaceChildren(err.upgrade ? upgradeCard(err.message) : el("p", { class: "feedback bad" }, err.message));
        write.disabled = false;
        topic.disabled = false;
      }
    });
    const storyNote = el("p", { class: "allowance", hidden: true });
    showAllowance(storyNote, "story");
    main.append(
      el("h2", {}, info.today ? "Today's story is ready" : "Your daily story"),
      info.today
        ? el("div", { class: "lesson-grid" }, storyCard(info.today))
        : el("p", {}, `A short story using only the ${info.known} words you've studied, plus 3 new ones. ` +
            "Pick a topic or let Sensei choose."),
      chips, topic,
      el("div", { class: "btn-row" }, write, info.choose_writer ? storyWriterRow(info) : ""),
      storyNote, status);
  }

  const past = info.stories.filter(s => !info.today || s.id !== info.today.id);
  body.replaceChildren(head, main,
    past.length ? el("section", { class: "level-block" },
      el("div", { class: "level-head" }, el("h3", {}, "Earlier stories"), el("span", { class: "muted" }, `${past.length}`)),
      el("div", { class: "lesson-grid" }, past.map(storyCard))) : "");
}

async function renderStoryPage(body, id) {
  await ttsChecked;
  const s = await api.get(`/api/story/${id}`);
  const opt = (key, def) => prefs.get(key, def);
  const page = el("div", { class: ["reading-page", "story-page",
    opt("reading.furigana", true) ? "" : "no-furigana",
    opt("story.romaji", false) ? "" : "no-romaji",
    opt("story.english", false) ? "" : "no-english"].filter(Boolean).join(" ") });
  const toggle = (label, key, def, cls) => el("label", { class: "toggle" },
    el("input", { type: "checkbox", checked: opt(key, def), onchange: e => {
      prefs.set(key, e.target.checked);
      page.classList.toggle(cls, !e.target.checked);
    } }), label);

  const script = s.lines.map(l => ({ who: l.who, text: l.jp }));
  const lineNodes = s.lines.map((l, i) => el("div", { class: `listen-line story-line role-${l.who}` },
    el("div", { class: "listen-who", lang: "ja" }, l.name || ""),
    el("div", { class: "listen-text" },
      richEl("div", { class: "jp-line", lang: "ja" }, l.segments),
      el("div", { class: "story-romaji" }, l.romaji),
      el("div", { class: "en story-en" }, l.en)),
    el("button", { class: "btn btn-ghost story-say", type: "button", "aria-label": "Play this line",
      title: "Play this line", onclick: () => playOne(i) }, icon("sound"))));

  const player = dialoguePlayer(script, s.voices, {
    onLine: i => lineNodes.forEach((n, k) => n.classList.toggle("speaking", k === i)),
  });
  onCleanup(() => player.stop());
  let playing = false;
  const playBtn = el("button", { class: "btn", type: "button" }, icon("play"), "Play story");
  playBtn.addEventListener("click", async () => {
    if (playing) { player.stop(); return; }
    playing = true;
    playBtn.replaceChildren(icon("stop"), "Stop");
    await player.play();
    playing = false;
    playBtn.replaceChildren(icon("play"), "Play story");
  });
  function playOne(i) {
    player.stop();
    if (!s.voices) return speak(script[i].text);
    currentAudio?.pause();
    currentAudio = new Audio(dialogueUrl(script[i], s.voices));
    currentAudio.play().catch(() => speak(script[i].text));
  }

  // New words: the ones Sensei was asked to use, then other list words the story needed.
  const allNew = [...s.new_words, ...s.extra_words];
  const unsaved = allNew.filter(w => !w.saved).length;
  const addWords = el("button", { class: "btn", type: "button", disabled: !unsaved },
    unsaved ? `＋ Add ${unsaved} new word${unsaved > 1 ? "s" : ""} to reviews` : "New words are in your reviews ✓");
  addWords.addEventListener("click", async () => {
    addWords.disabled = true;
    const r = await api.post(`/api/story/${id}/words`, {});
    addWords.textContent = `${r.words_added} word${r.words_added === 1 ? "" : "s"} added ✓`;
    refreshBadge();
  });
  const wordsSection = allNew.length ? el("div", { class: "lesson-section" },
    el("h3", {}, "New words"),
    el("p", { class: "muted" }, "Highlighted in the story. Tap any word for its meaning."),
    el("table", { class: "vocab-table" }, el("tbody", {}, allNew.map(w =>
      el("tr", {},
        el("td", {}, el("div", { class: "vw", lang: "ja" }, w.parts ? wordRuby(w.word, w.parts) : w.word)),
        el("td", { class: "vr", lang: "ja" }, w.reading !== w.word ? w.reading : ""),
        el("td", { class: "vm" }, w.meaning),
        el("td", {}, speakButton(w.reading)))))),
    el("div", { class: "lesson-actions" }, addWords)) : "";

  // Questions are in English: they test understanding of the Japanese, not more reading.
  const chosen = s.questions.map(() => null);
  let checked = !!s.read_at && !s.questions.length;
  const check = el("button", { class: "btn btn-primary", type: "button", disabled: s.questions.length > 0 || checked },
    s.questions.length ? "Check answers" : (checked ? "Read ✓" : "Mark as read"));
  const summary = el("div", { role: "status" });
  const qNodes = s.questions.map((q, qi) => {
    const explain = el("div");
    const buttons = q.choices.map((c, ci) => el("button", { class: "quiz-choice reading-choice", type: "button",
      "aria-pressed": "false", onclick: () => {
        if (checked) return;
        chosen[qi] = ci;
        buttons.forEach((b, i) => { b.classList.toggle("picked", i === ci); b.setAttribute("aria-pressed", String(i === ci)); });
        check.disabled = chosen.includes(null);
      } }, el("span", { class: "key" }, ci + 1), el("span", {}, c)));
    return { buttons, explain, node: el("div", { class: "reading-q" },
      el("div", { class: "reading-q-head" }, el("span", { class: "reading-q-num" }, `Q${qi + 1}`), el("div", {}, q.q)),
      el("div", { class: "quiz-choices reading-choices" }, buttons), explain) };
  });
  check.addEventListener("click", async () => {
    if (checked || chosen.includes(null)) return;
    checked = true;
    check.disabled = true;
    const res = await api.post(`/api/story/${id}/answers`, { answers: chosen });
    res.results.forEach((r, qi) => {
      const q = qNodes[qi];
      q.buttons.forEach((b, i) => {
        b.disabled = true;
        b.classList.remove("picked");
        if (i === r.answer) b.classList.add("ok");
        else if (i === r.chosen) b.classList.add("bad");
      });
      q.explain.replaceChildren(
        el("p", { class: `feedback ${r.correct ? "ok" : "bad"}` }, r.correct ? "✓ Correct" : `✗ The answer is ${r.answer + 1}`),
        r.why ? el("div", { class: "quiz-explain" }, r.why) : "");
    });
    summary.replaceChildren(res.total
      ? el("p", { class: "reading-score" }, el("strong", {}, `${res.correct} / ${res.total} correct`))
      : el("p", { class: "feedback ok" }, "Marked as read ✓"));
    if (!res.total) check.textContent = "Read ✓";
  });

  const remove = el("button", { class: "btn btn-ghost", type: "button" }, "Delete this story");
  remove.addEventListener("click", async () => {
    if (!confirm("Delete this story? You can write a new one any time.")) return;
    await api.delete(`/api/story/${id}`);
    location.hash = "#story";
  });

  page.append(
    el("div", { class: "lesson-head" },
      el("a", { class: "back", href: "#story" }, "← Stories"),
      el("div", { class: "lesson-level" }, `Daily story · JLPT ${s.level} · ${storyDate(s.created_at, {})}`),
      el("h2", {}, s.title),
      s.title_jp && el("div", { class: "jp", lang: "ja" }, s.title_jp),
      el("p", { class: "goal" }, `You know ${Math.round(s.coverage * 100)}% of the words (${s.known} of ${s.total})` +
        (allNew.length ? ` · ${allNew.length} new word${allNew.length > 1 ? "s" : ""}, highlighted` : ""))),
    el("div", { class: "reading-toolbar" },
      playBtn,
      toggle("Furigana", "reading.furigana", true, "no-furigana"),
      toggle("Romaji", "story.romaji", false, "no-romaji"),
      toggle("English", "story.english", false, "no-english"),
      !s.voices && hasVoice() && el("span", { class: "muted" }, "Browser voice (VOICEVOX isn't running)")),
    el("div", { class: "reading-text listen-transcript" }, lineNodes),
    wordsSection,
    el("div", { class: "lesson-section" },
      el("h3", {}, s.questions.length ? "Questions" : "Done reading?"),
      qNodes.map(q => q.node),
      el("div", { class: "lesson-actions" }, check),
      summary),
    el("div", { class: "lesson-actions" },
      el("a", { class: "btn btn-primary", href: "#story" }, "Write another story"),
      remove),
    el("p", { class: "hint" }, `Story and translation by ${s.model} (AI). The app checked every word against your list.`));
  body.replaceChildren(page);
  window.scrollTo(0, 0);
}

/* ================= pitch-accent shadowing ================= */

async function renderPitch() {
  const body = $("#pitch-body");
  if (routeArg) return renderPitchSet(body, routeArg);
  const [data] = await Promise.all([api.get("/api/pitch"), ttsChecked]);
  const levels = [...new Set(data.lessons.map(l => l.level))];
  const level = shownLevel.pitch ||= learnerLevel(data.lessons);
  const ofLevel = data.lessons.filter(l => l.level === level);
  const progress = s => s.practised
    ? el("span", { class: `status-pill ${s.best >= 80 ? "done" : "started"}` }, `${s.practised}/${s.count} · ${s.best}%`) : "";
  body.replaceChildren(
    el("div", { class: "panel-head" }, practiceTabs("pitch"), el("span", { class: "muted" }, "Copy the model's melody")),
    serverVoice() ? "" : el("p", { class: "feedback bad" },
      "Shadowing needs the VOICEVOX voice engine, which isn't running. Restart the app, or check data/voicevox."),
    el("div", { class: "pitch-intro" },
      el("h3", {}, "Pitch accent"),
      el("p", {}, "Japanese words have a melody of high and low pitch, and it can change the meaning: ",
        el("span", { lang: "ja" }, "雨"), " (rain) starts high and falls, ", el("span", { lang: "ja" }, "飴"),
        " (candy) starts low and rises. Listen to a line, say it into the microphone, and see your melody over the model's.")),
    el("section", { class: "level-block" },
      el("div", { class: "level-head" }, el("h3", {}, "Word pairs")),
      el("p", { class: "muted level-intro" }, "Words that differ only in pitch, said with が so you can hear where they fall."),
      el("div", { class: "lesson-grid" }, data.pairs.map(p =>
        el("a", { class: "lesson-card", href: `#pitch/${p.id}` },
          el("div", { class: "num" }, `${p.count} words`, progress(p)),
          el("div", { class: "jp", lang: "ja" }, p.words.join("・")),
          el("div", { class: "title" }, p.title))))),
    levelBlock({
      page: "pitch", levels, level, total: ofLevel.length, doneWord: "practised", rerender: renderPitch,
      done: ofLevel.filter(l => l.practised).length, intro: "The example sentences of every lesson.",
      cards: ofLevel.map(l =>
        el("a", { class: "lesson-card", href: `#pitch/${l.id}` },
          el("div", { class: "num" }, `${l.level} · Lesson ${l.number}`, progress(l)),
          el("div", { class: "jp", lang: "ja" }, l.jp_title),
          el("div", { class: "title" }, l.title),
          el("div", { class: "goal" }, `${l.count} sentence${l.count === 1 ? "" : "s"}`))),
    }),
  );
}

async function renderPitchSet(body, id) {
  let set;
  try {
    set = await api.get(`/api/pitch/set/${encodeURIComponent(id)}`);
  } catch (err) {
    body.replaceChildren(el("a", { class: "back", href: "#pitch" }, "← Shadowing"), el("p", { class: "feedback bad" }, err.message));
    return;
  }
  prefetchSpeech(set.units.map(u => u.text));
  body.replaceChildren(
    el("div", { class: "lesson-head" },
      el("a", { class: "back", href: "#pitch" }, "← Shadowing"),
      el("h2", {}, set.title),
      el("p", { class: "muted" }, set.lesson
        ? ["Example sentences from ", el("a", { href: `#lessons/${set.lesson}` }, "the lesson"), ". Listen, then record yourself copying the melody."]
        : "Listen to each word, then record yourself. Notice where the pitch falls."),
      pitchLegend()),
    ...set.units.map(pitchUnit),
    el("p", { class: "hint" }, "Speak in your normal voice, in one breath. Only the shape of the melody counts, not how high your voice is. ",
      "The model voice's peak often comes a moment late, just after the last high mora. ",
      "Both the melody and the dictionary line come from VOICEVOX: usually the standard Tokyo accent, but not always."),
  );
}

function pitchLegend() {
  return el("div", { class: "legend pitch-legend" },
    el("span", {}, el("i", { class: "dot pitch-model" }), "Model voice"),
    el("span", {}, el("i", { class: "dot pitch-you" }), "You"),
    el("span", {}, el("i", { class: "pitch-rule-key" }), "Dictionary pattern: the line marks high moras and drops where the pitch falls"));
}

async function pitchCheck(key, blob) {
  const form = new FormData();
  form.append("audio", blob, "voice.webm");
  const r = await apiFetch(`/api/pitch/${encodeURIComponent(key)}/check`, { method: "POST", body: form });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
  return r.json();
}

// One line to copy: the text, the melody chart, listen / record / play back, and the verdict.
function pitchUnit(u) {
  const chart = el("div", { class: "pitch-chart" }, pitchChart(u.phrases));
  const result = el("div", { class: "pitch-result", "aria-live": "polite" });
  const best = el("span", { class: "muted pitch-best" }, u.best != null ? `Best ${u.best}%` : "");
  let recording = null;
  let mine = null;  // object URL of the last recording
  const playMine = el("button", { class: "btn btn-ghost", type: "button", hidden: true,
    onclick: () => { currentAudio?.pause(); currentAudio = new Audio(mine); currentAudio.play(); } }, icon("play"), "My voice");
  const rec = el("button", { class: "btn btn-primary", type: "button" }, icon("mic"), "Record");
  rec.addEventListener("click", async () => {
    if (recording) {
      const r = recording;
      recording = null;
      rec.classList.remove("recording");
      rec.disabled = true;
      rec.textContent = "Comparing…";
      try {
        const blob = await r.stop();
        if (mine) URL.revokeObjectURL(mine);
        mine = URL.createObjectURL(blob);
        playMine.hidden = false;
        const res = await pitchCheck(u.key, blob);
        chart.replaceChildren(pitchChart(res.phrases, res));
        result.replaceChildren(pitchFeedback(res));
        best.textContent = res.best != null ? `Best ${res.best}%` : "";
      } catch (err) {
        result.replaceChildren(el("p", { class: "feedback bad" }, err.message));
      } finally {
        rec.disabled = false;
        rec.replaceChildren(icon("mic"), "Record");
      }
      return;
    }
    try {
      currentAudio?.pause();
      recording = await startRecording();
      rec.classList.add("recording");
      rec.replaceChildren(icon("stop"), "Stop");
    } catch (err) {
      recording = null;
      result.replaceChildren(el("p", { class: "feedback bad" }, err.name === "NotAllowedError"
        ? "Microphone access was blocked. Allow it in the browser's address bar." : err.message));
    }
  });
  onCleanup(() => { recording?.stop(); if (mine) URL.revokeObjectURL(mine); });
  return el("div", { class: "pitch-unit" },
    el("div", { class: "pitch-line" },
      el("div", {},
        richEl("div", { class: "jp-line", lang: "ja" }, u.segments),
        el("div", { class: "en" }, u.en)),
      best),
    chart,
    el("div", { class: "pitch-actions" },
      el("button", { class: "btn", type: "button", onclick: () => speak(u.text) }, icon("sound"), "Listen"), rec, playMine),
    result);
}

// The model's melody (grey dots) above the kana, with the dictionary's high/low line over them.
// After a recording, the learner's melody (lavender) is drawn on top, each phrase moved to the
// model's average height: only the shape is compared, as on the server. Moras where the learner
// was 2 semitones or more off are marked.
function pitchChart(phrases, result = null) {
  // mora width: up to 44px, narrower (down to 26px) when the line wouldn't fit the screen
  const count = phrases.reduce((n, ph) => n + ph.moras.length, 0);
  const room = Math.min(window.innerWidth - 100, 880) - 24;
  const W = Math.max(26, Math.min(44, room / (count + (phrases.length - 1) / 2)));
  const GAP = W / 2, PX = 10;                 // gap between phrases, pixels per semitone
  const TOP = 10, H = 104, MID = 54;          // melody area; MID is the model's average
  const RULE_Y = H + 8, KANA_Y = H + 30;
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const y = st => Math.max(TOP, Math.min(H - 6, MID - st * PX));

  const cols = [];
  let x = 12;
  phrases.forEach((ph, p) => {
    if (p) x += GAP;
    ph.moras.forEach(m => { cols.push({ m, p, x: x + W / 2 }); x += W; });
  });
  const width = x + 12;
  const root = svg("svg", { viewBox: `0 0 ${width} ${KANA_Y + 10}`, width, height: KANA_Y + 10, role: "img",
    "aria-label": result ? `Your melody over the model's: ${result.score ?? "?"}% match` : "The model's melody" });

  const shift = phrases.map(ph => {
    const both = ph.moras.filter(m => m.st != null && m.you != null);
    return both.length ? mean(both.map(m => m.st)) - mean(both.map(m => m.you)) : 0;
  });

  phrases.forEach((ph, p) => {
    const cs = cols.filter(c => c.p === p);
    const pts = cs.filter(c => c.m.st != null).map(c => [c.x, y(c.m.st)]);
    if (pts.length > 1) root.append(svg("polyline", { class: "pitch-model-line", points: pts.map(q => q.join(",")).join(" ") }));
    pts.forEach(([cx, cy]) => root.append(svg("circle", { class: "pitch-model-dot", cx, cy, r: 5 })));
    // the dictionary pattern: a line over each run of high moras, with a tick where it falls
    let run = null;
    cs.forEach((c, i) => {
      if (c.m.high && !run) run = c;
      const last = i === cs.length - 1 || !cs[i + 1].m.high;
      if (c.m.high && last) {
        const x1 = run.x - W / 2 + 4, x2 = c.x + W / 2 - 4;
        root.append(svg("line", { class: "pitch-rule", x1, x2, y1: RULE_Y, y2: RULE_Y }));
        if (!ph.flat) root.append(svg("line", { class: "pitch-rule", x1: x2, x2, y1: RULE_Y, y2: RULE_Y + 7 }));
        run = null;
      }
    });
    cs.forEach(c => root.append(svg("text", { class: `pitch-kana${c.m.st == null ? " devoiced" : ""}`,
      x: c.x, y: KANA_Y, "text-anchor": "middle" }, c.m.kana)));
  });

  if (result) {
    // the learner's pitch track, placed by the time each mora takes in the model's reading
    const segs = cols.map(c => ({ t0: c.m.start, t1: c.m.end, x0: c.x - W / 2, x1: c.x + W / 2, p: c.p }));
    const place = t => {
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (t >= s.t0 && t <= s.t1) return { x: s.x0 + (t - s.t0) / (s.t1 - s.t0) * W, p: s.p };
        const n = segs[i + 1];
        if (n && t > s.t1 && t < n.t0) return { x: s.x1 + (t - s.t1) / (n.t0 - s.t1) * (n.x0 - s.x1), p: s.p };
      }
      return null;
    };
    let line = [], prev = null;
    const flush = () => {
      if (line.length > 1) root.append(svg("polyline", { class: "pitch-you-line", points: line.map(q => q.join(",")).join(" ") }));
      line = [];
    };
    for (const [t, st] of result.contour) {
      const at = place(t);
      if (!at) continue;
      if (prev && (t - prev.t > 0.06 || at.p !== prev.p)) flush();
      line.push([at.x.toFixed(1), y(st + shift[at.p]).toFixed(1)]);
      prev = { t, p: at.p };
    }
    flush();
    cols.forEach(c => {
      if (c.m.you == null) return;
      const off = c.m.off != null && Math.abs(c.m.off) >= 2;
      root.append(svg("circle", { class: `pitch-you-dot${off ? " off" : ""}`, cx: c.x, cy: y(c.m.you + shift[c.p]), r: 5 },
        svg("title", {}, off ? `${c.m.kana}: too ${c.m.off > 0 ? "high" : "low"}` : c.m.kana)));
    });
  }
  return root;
}

function pitchFeedback(res) {
  if (res.score == null) return el("p", { class: "muted" }, "I couldn't hear enough of the melody to compare. Try again, a little louder.");
  const says = { match: "matches the model", close: "close to the model", off: "a different melody" };
  const mark = { match: "✓", close: "≈", off: "✗" };
  return el("div", {},
    el("div", { class: "pitch-score" }, el("strong", {}, `${res.score}%`), " melody match"),
    el("ul", { class: "pitch-notes" }, res.phrases.filter(ph => ph.moras.length > 1).map(ph => {
      const word = ph.moras.map(m => m.kana).join("");
      if (!ph.verdict) return el("li", { class: "muted" }, "? ", el("span", { lang: "ja" }, word), ": couldn't hear it clearly");
      const worst = ph.moras.filter(m => m.off != null && Math.abs(m.off) >= 2)
        .sort((a, b) => Math.abs(b.off) - Math.abs(a.off))[0];
      const tip = ph.too_flat ? "your voice stayed too level: make the ups and downs bigger"
        : ph.verdict !== "match" && worst ? `${worst.kana} was too ${worst.off > 0 ? "high" : "low"}` : "";
      return el("li", { class: `verdict-${ph.verdict}` }, el("span", { class: "mark" }, mark[ph.verdict]), " ",
        el("span", { lang: "ja" }, word), `: ${says[ph.verdict]}`, tip ? ` (${tip})` : "");
    })));
}

async function renderMissed() {
  const body = $("#missed-body");
  if (routeArg) {
    const [kind, ref, question] = routeArg.split("/");
    const nav = missedNav(routeArg);
    if (kind === "reading") return renderPassage(body, ref, { only: Number(question), ...nav });
    return renderListeningItem(body, ref, { retry: true, ...nav });
  }
  const { questions, cleared } = await api.get("/api/missed");
  const levels = [...new Set(questions.map(q => q.level))];
  body.replaceChildren(
    el("div", { class: "panel-head" }, practiceTabs("missed"),
      el("span", { class: "muted" }, cleared ? `${cleared} cleared so far` : "")),
    el("p", { class: "muted" },
      "Reading and listening questions you got wrong, in practice or in a mock test. Answer one right and it leaves the list; ",
      "get it wrong again and it stays."),
    questions.length
      ? el("div", { class: "lesson-actions" },
        el("a", { class: "btn btn-primary", href: `#missed/${missedKey(questions[0])}` },
          el("span", { class: "arrow" }, `Start (${questions.length} to go)`)))
      : el("p", { class: "empty" }, cleared
        ? "All clear: every question you missed has since been answered right."
        : "No mistakes yet. Reading and listening questions you get wrong, in practice or a mock test, will show up here."),
    ...levels.map(level => {
      const ofLevel = questions.filter(q => q.level === level);
      return el("section", { class: "level-block", "aria-labelledby": `missed-${level}` },
        el("div", { class: "level-head" },
          el("h3", { id: `missed-${level}` }, `JLPT ${level}`),
          el("span", { class: "muted" }, `${ofLevel.length} to try again`)),
        el("div", { class: "list" }, ofLevel.map(q =>
          el("a", { class: "list-row missed-row", href: `#missed/${missedKey(q)}` },
            el("span", { class: `tag missed-kind ${q.kind}`, lang: "ja" }, q.kind === "reading" ? "読解" : "聴解"),
            el("div", { class: "list-main" },
              el("div", { class: "list-title", lang: "ja" }, q.prompt),
              el("div", { class: "list-sub" },
                `${q.label} · ${q.title}${q.of > 1 ? ` · question ${q.question + 1}` : ""} · missed `,
                q.times_wrong > 1 ? `${q.times_wrong} times, last in ` : "in ", MISSED_SOURCE[q.source])),
            el("span", { class: "muted", "aria-hidden": "true" }, "→")))));
    }));
}

// The back link, and after an answer, a link to the next question still on the list.
function missedNav(current) {
  const before = api.get("/api/missed");  // the list as it was when this question opened
  return {
    back: el("a", { class: "back", href: "#missed" }, "← All mistakes"),
    async next() {
      const old = (await before).questions.map(missedKey);
      const now = (await api.get("/api/missed")).questions;
      const at = old.indexOf(current);
      const after = now.find(q => old.indexOf(missedKey(q)) > at) || now.find(q => missedKey(q) !== current);
      if (after) return el("a", { class: "btn btn-primary", href: `#missed/${missedKey(after)}` }, "Next mistake →");
      return el("a", { class: "btn btn-primary", href: "#missed" }, now.length ? "Back to the list" : "All clear ✓");
    },
  };
}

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

// The Practice quiz / Mock test switch at the top of both pages.
function quizTabs(active) {
  return el("div", { class: "segmented" },
    el("a", { class: active === "quiz" ? "active" : "", href: "#quiz" }, "Practice quiz"),
    el("a", { class: active === "mock" ? "active" : "", href: "#mock" }, "Mock test"));
}

function mmss(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// A choice is plain text (meanings, kana, words) or furigana segments (sentences).
function mockChoice(c) {
  return Array.isArray(c) ? inlineRuby(c) : el("span", { lang: "ja" }, c);
}

async function renderMock() {
  const body = $("#mock-body");
  if (routeArg) return renderMockReview(body, routeArg);
  const data = await api.get("/api/mock");
  const pill = h => el("span", { class: `status-pill ${h.passed ? "done" : "started"}` }, h.passed ? "Pass" : "Not yet");
  body.replaceChildren(
    el("div", { class: "panel-head" }, quizTabs("mock"),
      el("span", { class: "muted" }, "Timed, scored like the JLPT")),
    el("p", { class: "muted" },
      "A JLPT-style test at about half the real length: vocabulary, grammar and reading against the clock, then listening that plays once. ",
      "You get a score per section, scaled to the JLPT's points and compared with the real pass marks. The real test equates scores across sittings, so treat yours as an estimate."),
    el("div", { class: "lesson-grid mock-grid" }, data.levels.map(l =>
      el("div", { class: "lesson-card mock-card" },
        el("div", { class: "num" }, `JLPT ${l.level}`, l.last && pill(l.last)),
        el("div", { class: "title" }, `${l.level} mock test`),
        el("ul", { class: "mock-parts" },
          l.parts.map(p => el("li", {}, el("span", { lang: "ja" }, p.title), el("span", { class: "muted" }, p.minutes ? `${p.minutes} min` : `${l.questions.listening} items, heard once`)))),
        el("div", { class: "goal" }, `${l.questions.vocab} vocabulary · ${l.questions.grammar} grammar · ${l.questions.reading} reading · ${l.questions.listening} listening`),
        el("div", { class: "goal" }, `Pass mark ${l.pass_mark} / ${l.max}`, l.best != null ? ` · your best ${l.best}` : ""),
        el("div", { class: "goal muted" }, l.fresh_tests
          ? `Unseen passages, listening and grammar for ${l.fresh_tests} more test${l.fresh_tests > 1 ? "s" : ""}`
          : "You've seen all of this level's passages, listening and grammar; the least-seen come back first"),
        el("button", { class: "btn btn-primary", type: "button", onclick: e => startMock(body, l.level, e.currentTarget) },
          el("span", { class: "arrow" }, `Start ${l.level} test`))))),
    data.history.length ? el("div", { class: "lesson-section" },
      el("h3", {}, "Your results"),
      el("div", { class: "list" }, data.history.map(h =>
        el("a", { class: "list-row word-row", href: `#mock/${h.id}` },
          el("span", { class: "mock-level" }, h.level),
          el("div", { class: "list-main" },
            el("div", {}, `${h.score} points`, el("span", { class: "muted" }, ` · ${h.correct} / ${h.total} correct`)),
            el("div", { class: "list-sub" }, new Date(h.finished_at * 1000).toLocaleString())),
          pill(h))))) : "",
  );
}

async function startMock(body, level, button) {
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

function renderMockReport(body, test, report) {
  const res = report.questions;
  const fails = report.sections.filter(s => !s.met_minimum);
  const verdict = report.passed
    ? el("p", { class: "feedback ok mock-verdict" }, "✓ Estimated: pass")
    : el("p", { class: "feedback bad mock-verdict" }, fails.length
      ? `✗ Estimated: not yet. ${fails.map(s => s.title).join(" and ")} below the section minimum`
      : `✗ Estimated: not yet. ${report.pass_mark - report.score} points below the pass mark`);
  const groups = MOCK_GROUP_ORDER.concat(["reading", "listening"]).filter(g => report.groups[g]);
  const missedWords = Object.values(res).filter(r => !r.correct && r.word).map(r => r.word);
  const missedRL = ["reading", "listening"].reduce((n, g) =>
    n + (report.groups[g] ? report.groups[g].total - report.groups[g].correct : 0), 0);

  const addMissed = el("button", { class: "btn", type: "button", disabled: !missedWords.length },
    missedWords.length ? `＋ Add ${missedWords.length} missed word${missedWords.length > 1 ? "s" : ""} to reviews` : "No missed words");
  addMissed.addEventListener("click", async () => {
    addMissed.disabled = true;
    const r = await api.post("/api/quiz/add-missed", { words: missedWords, kanji: [] });
    addMissed.textContent = `${r.added} word${r.added === 1 ? "" : "s"} added ✓`;
    refreshBadge();
  });

  // Each question again, with the right answer and the explanation.
  const reviewChoices = (id, choices, jp) => {
    const r = res[id];
    return el("div", { class: "quiz-choices reading-choices" }, choices.map((c, i) =>
      el("div", { class: `quiz-choice reading-choice${jp ? " jp" : ""}${i === r.answer ? " ok" : i === r.chosen ? " bad" : ""}` },
        el("span", { class: "key" }, i + 1), mockChoice(c))));
  };
  const verdictLine = id => {
    const r = res[id];
    return el("div", {},
      el("p", { class: `feedback ${r.correct ? "ok" : "bad"}` }, r.correct ? "✓ Correct" : r.chosen == null ? `Not answered. The answer is ${r.answer + 1}` : `✗ The answer is ${r.answer + 1}`),
      el("div", { class: "quiz-explain" }, r.why));
  };
  let number = 0;
  const review = [
    ...[...test.vocab, ...test.grammar].map(q => el("div", { class: "reading-q mock-q" },
      el("div", { class: "reading-q-head" }, el("span", { class: "reading-q-num" }, `${++number}`), mockPrompt(q),
        el("span", { class: "tag tag-level" }, MOCK_GROUPS[q.group][1])),
      reviewChoices(q.id, q.choices, q.jp_choices), verdictLine(q.id))),
    ...test.passages.map(p => el("div", { class: "mock-passage" },
      el("div", { class: "reading-text" }, p.text.map(t => el("div", { class: "reading-para" }, richEl("div", { class: "jp-line", lang: "ja" }, t.segments)))),
      el("details", { class: "reading-translation" }, el("summary", {}, "English translation"),
        (report.translations[p.id] || []).map(t => el("p", { class: "reading-en" }, t))),
      p.questions.map(q => el("div", { class: "reading-q" },
        el("div", { class: "reading-q-head" }, el("span", { class: "reading-q-num" }, `${++number}`), richEl("div", { class: "jp-line", lang: "ja" }, q.segments)),
        reviewChoices(q.id, q.choices, true), verdictLine(q.id))))),
    ...test.listening.map(it => {
      const lr = report.listening_review[it.qid];
      return el("div", { class: "reading-q mock-q" },
        el("div", { class: "reading-q-head" }, el("span", { class: "reading-q-num" }, `${++number}`),
          el("div", {}, el("span", { lang: "ja" }, it.kind_jp), ` ${it.title}`)),
        reviewChoices(it.qid, lr.choices, true), verdictLine(it.qid),
        el("details", { class: "reading-translation" }, el("summary", {}, "Transcript"),
          el("div", { class: "listen-transcript" }, lr.transcript.map(line =>
            el("div", { class: `listen-line role-${line.who}` },
              el("span", { class: "listen-who" }, line.label),
              el("div", { class: "listen-text" },
                richEl("div", { class: "jp-line", lang: "ja" }, line.segments),
                line.en && el("div", { class: "en" }, line.en)),
              el("span"))))));
    }),
  ];

  body.replaceChildren(
    el("div", { class: "lesson-head" },
      el("a", { class: "back", href: "#mock" }, "← Mock tests"),
      el("div", { class: "lesson-level" }, `JLPT ${test.level} mock test`),
      el("h2", {}, `${report.score} / ${report.max} points`),
      el("p", { class: "goal" }, `Pass mark ${report.pass_mark} · ${report.correct} of ${report.total} questions right`)),
    verdict,
    el("table", { class: "vocab-table mock-sections" }, el("tbody", {}, report.sections.map(s =>
      el("tr", {},
        el("td", { lang: "ja" }, s.title),
        el("td", {}, el("strong", {}, `${s.score}`), ` / ${s.max}`),
        el("td", { class: s.met_minimum ? "muted" : "bad-text" }, `minimum ${s.minimum}`),
        el("td", { class: "muted" }, `${s.correct} / ${s.total} right`))))),
    el("div", { class: "lesson-section" },
      el("h3", {}, "By question type"),
      el("div", { class: "mock-breakdown" }, groups.map(g => {
        const { correct, total } = report.groups[g];
        return el("div", { class: "meter" },
          el("div", { class: "meter-label" }, el("span", {}, el("span", { lang: "ja" }, MOCK_GROUPS[g][0]), ` ${MOCK_GROUPS[g][1]}`),
            el("span", { class: "value" }, `${correct} / ${total}`)),
          el("div", { class: "meter-track" }, el("div", { class: "meter-fill", style: `width:${total ? correct / total * 100 : 0}%` })));
      })),
      Object.keys(report.elapsed_ms || {}).length ? el("p", { class: "muted" }, "Time used: ",
        test.parts.filter(p => report.elapsed_ms[p.key] != null).map(p =>
          `${p.title} ${mmss(report.elapsed_ms[p.key])}${p.minutes ? ` of ${p.minutes}:00` : ""}`).join(" · ")) : ""),
    el("div", { class: "lesson-actions" },
      addMissed,
      missedRL ? el("a", { class: "btn", href: "#missed" },
        `Try the ${missedRL} missed reading and listening question${missedRL > 1 ? "s" : ""} again`) : "",
      el("button", { class: "btn btn-primary", type: "button", onclick: e => startMock(body, test.level, e.currentTarget) },
        el("span", { class: "arrow" }, `Take another ${test.level} test`))),
    el("div", { class: "lesson-section" },
      el("h3", {}, "Your answers"),
      el("div", { class: "reading-page no-furigana" }, review)),
  );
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

async function renderQuiz() {
  const body = $("#quiz-body");
  const opts = await api.get("/api/quiz/options");
  const saved = prefs.get("quiz", null);
  const studied = opts.lessons.filter(l => l.status !== "new").map(l => l.id);
  const settings = saved || {
    lessons: studied.length ? studied : opts.lessons.slice(0, 2).map(l => l.id),
    include_saved: true, count: 10, types: Object.keys(QUIZ_TYPES),
  };
  // Settings saved before kanji questions existed: switch them on once.
  if (!settings.typesVersion) {
    settings.types = [...new Set([...settings.types, ...KANJI_QUIZ_TYPES])];
    settings.typesVersion = 2;
  }
  settings.kanji_source ||= opts.studied_kanji >= 4 ? "studied" : "N5";
  const typeEntries = Object.entries(QUIZ_TYPES).filter(([t]) => opts.kanji_available || !KANJI_QUIZ_TYPES.includes(t));

  const chip = (value, label, checked) =>
    el("label", { class: "chip" }, el("input", { type: "checkbox", value, checked }), label);
  const checked = chips => chips.map(c => c.querySelector("input")).filter(i => i.checked).map(i => i.value);
  const lessonChips = opts.lessons.map(l =>
    chip(l.id, `${l.number}. ${l.title}${l.status === "done" ? " ✓" : ""}`, settings.lessons.includes(l.id)));
  // One level's lessons at a time; lessonChips keeps the flat list start() reads, so ticks on
  // other levels still count. Each tab shows how many of its lessons are ticked.
  const lessonLevels = [...new Set(opts.lessons.map(l => l.level))];
  let pickLevel = shownLevel.quiz ||= learnerLevel(opts.lessons);
  const chipsOf = level => lessonChips.filter((_, i) => opts.lessons[i].level === level);
  const lessonGroup = el("div", { class: "chips" });
  const lessonTabs = el("div", { class: "segmented level-tabs", role: "group", "aria-label": "JLPT level" });
  const showLessons = () => {
    lessonGroup.replaceChildren(...chipsOf(pickLevel));
    lessonTabs.replaceChildren(...lessonLevels.map(level => {
      const ticked = checked(chipsOf(level)).length;
      return el("button", { type: "button", class: level === pickLevel ? "active" : "", "aria-pressed": String(level === pickLevel),
        onclick: () => { pickLevel = shownLevel.quiz = level; showLessons(); } },
        level, ticked ? el("span", { class: "tab-count" }, ticked) : "");
    }));
  };
  const tickAll = on => { chipsOf(pickLevel).forEach(c => { c.querySelector("input").checked = on; }); showLessons(); };
  lessonChips.forEach(c => c.querySelector("input").addEventListener("change", showLessons));
  const typeChips = typeEntries.map(([t, [jp, en]]) =>
    chip(t, el("span", {}, el("span", { lang: "ja" }, jp), ` ${en}`), settings.types.includes(t)));
  const kanjiSources = [["studied", `My kanji (${opts.studied_kanji})`], ["N5", "N5 list"], ["N4", "N4 list"], ["N3", "N3 list"], ["N2", "N2 list"], ["N1", "N1 list"], ["lessons", "From lessons"]];
  const kanjiSource = el("div", { class: "segmented" }, kanjiSources.map(([value, label]) =>
    el("button", { type: "button", class: value === settings.kanji_source ? "active" : "",
      disabled: value === "studied" && !opts.studied_kanji,
      onclick: e => { settings.kanji_source = value; kanjiSource.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === e.currentTarget)); } },
      label)));
  const savedBox = el("input", { type: "checkbox", checked: settings.include_saved && opts.saved_words > 0,
    disabled: !opts.saved_words });
  const count = el("div", { class: "segmented" }, [10, 20].map(n =>
    el("button", { type: "button", "data-n": n, class: n === settings.count ? "active" : "",
      onclick: e => { settings.count = n; count.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === e.currentTarget)); } },
      `${n} questions`)));
  const error = el("p", { class: "feedback bad" });
  showLessons();

  body.replaceChildren(
    el("div", { class: "panel-head" },
      quizTabs("quiz"),
      el("span", { class: "muted" }, "Questions come from verified lessons and dictionaries, never from the AI")),
    el("div", { class: "field" },
      el("div", { class: "field-label" }, "Lessons",
        el("span", { class: "field-tools" },
          lessonTabs,
          el("button", { class: "btn btn-ghost", type: "button", onclick: () => tickAll(true) }, "All"),
          el("button", { class: "btn btn-ghost", type: "button", onclick: () => tickAll(false) }, "None"))),
      lessonGroup),
    el("div", { class: "field" },
      el("label", { class: "toggle" }, savedBox, `Include my saved words (${opts.saved_words})`)),
    el("div", { class: "field" },
      el("div", { class: "field-label" }, "Question types"),
      el("div", { class: "chips" }, typeChips)),
    opts.kanji_available ? el("div", { class: "field" },
      el("div", { class: "field-label" }, "Kanji questions use"),
      kanjiSource) : "",
    el("div", { class: "field" }, count),
    error,
    el("div", { class: "btn-row" },
      el("button", { class: "btn btn-primary", type: "button", onclick: start }, "Start quiz")),
    opts.recent.length ? el("div", { class: "lesson-section" },
      el("h3", {}, "Recent results"),
      el("div", { class: "list" }, opts.recent.map(r =>
        el("div", { class: "list-sub" },
          `${new Date(r.created_at * 1000).toLocaleString()} · ${r.correct} / ${r.total} (${Math.round(r.correct / r.total * 100)}%)`)))) : "",
  );

  async function start() {
    settings.lessons = checked(lessonChips);
    settings.types = checked(typeChips);
    settings.include_saved = savedBox.checked;
    if (!settings.types.length) { error.textContent = "Pick at least one question type."; return; }
    if (!settings.lessons.length && !settings.include_saved) { error.textContent = "Pick at least one lesson."; return; }
    prefs.set("quiz", settings);
    try {
      const { questions } = await api.post("/api/quiz/new", settings);
      runQuiz(body, questions);
    } catch (err) {
      error.textContent = err.message;
    }
  }
}

function runQuiz(body, questions) {
  const results = [];
  let index = 0;
  prefetchSpeech(questions.filter(q => q.type === "listening").map(q => q.prompt.audio));

  function show() {
    cleanups.forEach(fn => fn());
    cleanups = [];
    if (index >= questions.length) return finish();
    const q = questions[index];
    const [jp, en] = QUIZ_TYPES[q.type];
    const jpChoices = ["reading", "writing", "particle", "kanji_pick", "kanji_word"].includes(q.type);
    let answered = false;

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

    const feedback = el("div");
    const next = el("button", { class: "btn btn-primary", type: "button", hidden: true, onclick: () => { index++; show(); } },
      index + 1 < questions.length ? "Next →" : "See results");
    const buttons = q.choices.map((c, n) =>
      el("button", { class: `quiz-choice${jpChoices ? " jp" : ""}${q.type === "kanji_pick" ? " big" : ""}`, type: "button", lang: jpChoices ? "ja" : null,
        onclick: () => choose(n) }, el("span", { class: "key" }, n + 1), c));

    function choose(n) {
      if (answered) return;
      answered = true;
      const ok = n === q.answer;
      results.push({ q, ok, picked: q.choices[n] });
      buttons.forEach((b, i) => {
        b.disabled = true;
        if (i === q.answer) b.classList.add("ok");
        else if (i === n) b.classList.add("bad");
      });
      feedback.replaceChildren(
        el("p", { class: `feedback ${ok ? "ok" : "bad"}` }, ok ? "✓ Correct" : `✗ The answer is ${q.choices[q.answer]}`),
        el("div", { class: "quiz-explain" }, q.explain));
      if (q.type === "listening" && hasVoice()) reveal.replaceChildren(richEl("div", { class: "quiz-sentence", lang: "ja" }, q.item.segments));
      if (q.type !== "listening") speak(q.item.example || q.item.reading || q.item.word || "");
      next.hidden = false;
      next.focus();
    }

    addKeyHandler(e => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      const n = Number(e.key) - 1;
      if (!answered && n >= 0 && n < buttons.length) choose(n);
      else if (e.key === " " && q.type === "listening") { e.preventDefault(); speak(q.prompt.audio); }
    });

    body.replaceChildren(
      el("div", { class: "session-bar" },
        el("span", {}, `Question ${index + 1} / ${questions.length}`),
        el("div", { class: "progress" }, el("div", { class: "progress-fill", style: `width:${index / questions.length * 100}%` })),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => { if (confirm("Stop this quiz? Your answers so far won't be saved.")) route(); } }, "Quit")),
      el("div", { class: "quiz-card" },
        el("div", { class: "quiz-type" }, el("span", { class: "jp", lang: "ja" }, jp), en),
        el("div", { class: "quiz-instruction" }, q.prompt.instruction),
        ...prompt,
        reveal,
        el("div", { class: "quiz-choices" }, buttons),
        feedback,
        next));
  }

  async function finish() {
    const summary = await api.post("/api/quiz/results", { results: results.map(r => ({ type: r.q.type, correct: r.ok })) });
    const pct = Math.round(summary.correct / summary.total * 100);
    const missedWords = results.filter(r => !r.ok && r.q.item.word).map(r => r.q.item);
    const uniqueMissed = [...new Map(missedWords.map(w => [w.word, w])).values()];
    // Kanji meaning / pick questions: offer the kanji itself for the reviews.
    const missedKanji = [...new Set(results.filter(r => !r.ok && r.q.item.kanji && !r.q.item.word).map(r => r.q.item.kanji))];
    const missedCount = uniqueMissed.length + missedKanji.length;
    const addBtn = missedCount ? el("button", { class: "btn btn-primary", type: "button" },
      `Add ${missedCount} missed item${missedCount > 1 ? "s" : ""} to reviews`) : null;
    addBtn?.addEventListener("click", async () => {
      addBtn.disabled = true;
      const res = await api.post("/api/quiz/add-missed", {
        words: uniqueMissed.map(w => ({ word: w.word, reading: w.reading, meaning: w.meaning })),
        kanji: missedKanji,
      });
      addBtn.textContent = res.added ? `Added ${res.added} ✓` : "Already in your reviews ✓";
      refreshBadge();
    });

    body.replaceChildren(el("div", { class: "empty" },
      bigMark(pct >= 80 ? "full" : pct >= 50 ? "half" : "crescent"),
      el("div", { class: "score-big" }, `${summary.correct} / ${summary.total}`),
      el("p", {}, pct >= 80 ? "Excellent! You're on track for N5." : pct >= 50 ? "Good work. Review the misses below." : "Keep going. Every quiz makes the next one easier."),
      el("div", { class: "type-bars" }, Object.entries(summary.by_type).map(([t, [c, n]]) =>
        el("div", { class: "type-bar" },
          el("span", {}, el("span", { lang: "ja" }, QUIZ_TYPES[t][0]), ` ${QUIZ_TYPES[t][1]}`),
          el("div", { class: "progress" }, el("div", { class: "progress-fill", style: `width:${c / n * 100}%` })),
          el("span", {}, `${c}/${n}`)))),
      results.some(r => !r.ok) && el("div", { class: "lesson-section" },
        el("h3", {}, "Your misses"),
        el("ul", { class: "missed" }, results.filter(r => !r.ok).map(r =>
          el("li", {}, el("strong", {}, `${QUIZ_TYPES[r.q.type][1]}: `), r.q.explain, el("span", { class: "muted" }, ` (you picked ${r.picked})`))))),
      el("div", { class: "btn-row" },
        addBtn,
        el("button", { class: "btn", type: "button", onclick: () => route() }, "New quiz"))));
  }

  show();
}

/* ================= notebook ================= */

async function renderNotebook() {
  const tabs = $("#notebook-tabs");
  const tab = prefs.get("notebook.tab", "words");
  tabs.querySelectorAll("button").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === tab);
    b.onclick = () => { prefs.set("notebook.tab", b.dataset.tab); renderNotebook(); };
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
  const pausedTag = item => item.suspended ? el("span", { class: "paused-tag" }, "paused") : "";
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
            onclick: async () => {
              if (!confirm(`Remove ${w.word} from your words? Its review history is deleted too.`)) return;
              await api.delete(`/api/vocab/${w.id}`);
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
          onclick: async () => {
            if (!confirm(`Delete the board "${b.title}" from your notebook?`)) return;
            await api.delete(`/api/boards/${b.id}`);
            if (whiteboard.result?.savedId === b.id) delete whiteboard.result.savedId;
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
            onclick: async () => {
              if (!confirm("Remove this mistake? Its review history is deleted too.")) return;
              await api.delete(`/api/mistakes/${m.id}`);
              renderNotebook();
            } }, icon("trash"))));
    })));
  }
}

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

const tutor = { chatId: prefs.get("chat.current", null), busy: false, bound: false, autoStart: null };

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
          onclick: e => readAloud(msg.content, e.currentTarget, msg.id) }, icon("sound"), el("span", { class: "label" }, "Listen"))),
      // Corrections this reply made, when a chat is opened again (a new reply's come with its done event).
      msg.mistakes?.length ? correctionCard(msg.mistakes, msg.mistakes.length) : null,
    ),
  );
}

// What Sensei corrected, the way the reviews will ask it: the old version struck out, the new one beside it.
function correctionCard(mistakes, saved) {
  return el("div", { class: "correction-card" },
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
    // isComposing: Enter is confirming a Japanese IME conversion, not sending.
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $("#composer").requestSubmit();
    }
  });
  $("#composer").addEventListener("submit", e => {
    e.preventDefault();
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
  scrollMessages(true);
}

function showChatEmpty() {
  $("#chat-title").textContent = "Sensei";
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

async function sendMessage(text) {
  if (tutor.busy) return;
  tutor.busy = true;
  $("#composer-send").disabled = true;
  const box = $("#messages");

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
    const bubble = el("div", { class: "bubble" }, el("span", { class: "typing" }, el("i"), el("i"), el("i")));
    const pending = el("div", { class: "msg msg-assistant" },
      el("div", { class: "avatar", lang: "ja" }, "先"), el("div", {}, bubble));
    box.append(pending);
    scrollMessages(true);

    const res = await apiFetch(`/api/chats/${tutor.chatId}/messages`, {
      method: "POST",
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
    let reply = "";

    const handle = event => {
      if (event.type === "user" && userEl) {
        const fresh = messageEl(event.message);
        userEl.replaceWith(fresh);
        userEl = fresh;
      } else if (event.type === "notice") {
        pending.before(el("div", { class: "notice" }, event.message));
      } else if (event.type === "delta") {
        reply += event.text;
        bubble.innerHTML = renderRich([{ t: reply }]);
        scrollMessages();
      } else if (event.type === "done") {
        const done = messageEl(event.message);
        if (event.mistakes_saved) {
          done.lastChild.append(correctionCard(event.mistakes || [], event.mistakes_saved));
          refreshBadge();
        }
        pending.replaceWith(done);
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
    box.querySelector(".msg-assistant:last-child .typing")?.closest(".msg")?.remove();
    box.append(errorEl(`Couldn't reach Sensei: ${err.message}`));
  } finally {
    tutor.busy = false;
    $("#composer-send").disabled = false;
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
  if (routeArg) return renderTalkChat(body, Number(routeArg));
  const [{ scenarios }, { chats }] = await Promise.all([api.get("/api/talk/scenarios"), api.get("/api/chats"), ttsChecked]);
  const recent = chats.filter(c => c.scenario).slice(0, 6);
  const titles = Object.fromEntries(scenarios.map(sc => [sc.id, sc]));
  const start = async scenario => {
    const chat = await api.post("/api/talk", { scenario });
    location.hash = `#talk/${chat.id}`;
  };
  body.replaceChildren(
    el("div", { class: "panel-head" },
      el("div", {}, el("a", { class: "back", href: "#tutor" }, "← Sensei"), el("h2", {}, "Talk with Sensei")),
      el("span", { class: "muted" }, "Speak Japanese out loud; Sensei answers with a voice")),
    talkReadiness(),
    el("div", { class: "lesson-grid" }, scenarios.map(sc =>
      el("button", { class: "lesson-card talk-scene", type: "button", onclick: e => { e.currentTarget.disabled = true; start(sc.id); } },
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

async function renderTalkChat(body, id) {
  let chat;
  try { chat = await api.get(`/api/chats/${id}`); } catch { location.hash = "#talk"; return; }
  if (!chat.scenario) { location.hash = "#tutor"; return; }
  await ttsChecked;
  const state = { busy: false, recording: null, queue: null, abort: null, gone: false };
  const opt = (key, fallback) => prefs.get(`talk.${key}`, fallback);

  const log = el("div", { class: "messages talk-log" }, chat.messages.map(talkMessageEl));
  const status = el("div", { class: "talk-status", "aria-live": "polite" });
  const mic = el("button", { class: "talk-mic", type: "button", "aria-label": "Speak" }, icon("mic"));
  const typed = el("input", { type: "text", class: "talk-type", placeholder: "Type in Japanese or English…", maxlength: 500, hidden: true });
  const keyboard = el("button", { class: "btn btn-ghost", type: "button", title: "Type instead" }, icon("keyboard"), "Type");
  const hintBtn = el("button", { class: "btn btn-ghost", type: "button", title: "What could I say?" }, icon("hint"), "Hint");
  const finish = el("button", { class: "btn btn-ghost", type: "button" }, "Finish");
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
    mic.className = "talk-mic busy";
    mic.textContent = "…";
    say("Sensei is thinking…");
    let userEl = null;
    if (payload.content) { userEl = talkMessageEl({ role: "user", content: payload.content }); log.append(userEl); }
    const bubble = el("div", { class: "bubble" }, el("span", { class: "typing" }, el("i"), el("i"), el("i")));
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
          if (ev.type === "user" && userEl) { const fresh = talkMessageEl(ev.message); userEl.replaceWith(fresh); userEl = fresh; }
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
            scroll();
          }
        }
      }
    } catch (err) {
      if (state.gone) return;
      failed = `Couldn't reach Sensei: ${err.message}`;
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
    if (state.busy) return;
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
    el("div", { class: "talk-head" },
      el("div", {},
        el("a", { class: "back", href: "#talk" }, "← Conversations"),
        el("h2", {}, chat.title),
        el("p", { class: "muted" }, chat.goal)),
      el("div", { class: "talk-options" },
        toggle("romaji", "Romaji", true, on => shownWithClass("hide-talk-romaji", !on)),
        toggle("english", "English", false, on => shownWithClass("show-talk-en", on)),
        toggle("sayEnglish", "Say the English", true),
        handsFree)),
    log,
    summary,
    el("div", { class: "talk-bar" },
      status,
      allowanceSlot,
      el("div", { class: "talk-controls" }, keyboard, mic, hintBtn),
      typed,
      el("div", { class: "talk-foot" }, finish)),
  );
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

/* ================= Sensei's whiteboard (app/board.py) ================= */

// A board is a list of checked steps (write a line, circle part of it, an arrow, a note, a table
// filled a row at a time, a kanji drawn stroke by stroke, a pitch accent). The player draws one
// step at a time while Sensei says its "say" line: Japanese in VOICEVOX's voice (the browser's
// Japanese voice without it), English in the app's English voice (Kokoro; the browser's without it).
// A step ends when both its drawing and its words have finished.

const BOARD_EXAMPLES = [
  "What's the difference between に and で for places?",
  "How do I make the て-form of 行く?",
  "How do I read 生 in 先生, 生きる and 生まれる?",
  "When do I use ている?",
  "How do I conjugate 食べる into the polite forms?",
  "What's the difference between あげる, くれる and もらう?",
];

// The last board shown in this visit (asked for, a sample or a saved one), kept while the learner
// looks elsewhere. result: {board, left_off, savedId?}.
const whiteboard = { question: "", result: null, error: null, pending: null, player: null };

// The sample boards (app/board_samples.json): played without asking Sensei; public on the website.
let boardSamples = null;
function loadBoardSamples() {
  boardSamples ||= api.get("/api/board/samples").then(r => r.samples, err => { boardSamples = null; throw err; });
  return boardSamples;
}

// A row of chips, one per sample board; onPick(sample) plays it.
function boardSampleChips(onPick, label = "Watch a sample board:") {
  const row = el("div", { class: "board-samples" }, el("span", { class: "muted" }, label));
  loadBoardSamples().then(samples => row.append(...samples.map(s =>
    el("button", { class: "chip", type: "button", lang: "en", "data-sample": s.id, onclick: () => {
      row.querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c.dataset.sample === s.id));
      onPick(s);
    } }, icon("play"), s.question))), () => row.remove());
  return row;
}

/* ---------- Sensei's voice, a run of English or Japanese at a time ---------- */

const JA_RUN = /[぀-ヿ㐀-鿿々ー〜～、。！？「」・]+/g;
const HAS_JA = /[぀-ヿ㐀-鿿々]/;
// 私は (watashi wa): the Japanese is said already, so the romaji in brackets isn't said again.
const SAID_ROMAJI = /([぀-ヿ㐀-鿿々ー])\s*[（(][A-Za-zāīūēōâîûêô' .,\-]+[)）]/g;

function speechRuns(text) {
  const runs = [];
  // (a full stop left over after the Japanese isn't said at the start of the English)
  const english = t => { if (/[A-Za-z0-9]/.test(t)) runs.push({ lang: "en", text: t.trim().replace(/^[.,;:]\s*/, "") }); };
  text = text.replace(SAID_ROMAJI, "$1");
  let last = 0;
  for (const m of text.matchAll(JA_RUN)) {
    if (!HAS_JA.test(m[0])) continue;  // punctuation only
    english(text.slice(last, m.index));
    let ja = m[0].replace(/[〜～・]/g, "");
    // On a board, a lone は or へ is the particle: said わ and え, not as the kana's own sound.
    ja = { "は": "わ", "へ": "え" }[ja] || ja;
    runs.push({ lang: "ja", text: ja });
    last = m.index + m[0].length;
  }
  english(text.slice(last));
  return runs;
}

// With the app's English voice, a Japanese word or particle inside an English sentence stays in that
// sentence (the server says it in romaji): switching voices for one word sounds odd. Only whole
// Japanese sentences (ending in 。！？, or six characters or more) go to the Japanese voice.
const isJapaneseSentence = ja => /[。！？!?]$/.test(ja) || ja.replace(/[^぀-ヿ㐀-鿿々]/g, "").length >= 6;

function voiceRuns(runs) {
  if (!runs.some(r => r.lang === "en")) return runs;  // nothing but Japanese: the Japanese voice
  const out = [];
  for (const r of runs) {
    const lang = r.lang === "ja" && isJapaneseSentence(r.text) ? "ja" : "en";
    const prev = out[out.length - 1];
    if (lang === "en" && prev?.lang === "en") prev.text += ` ${r.text}`;
    else out.push({ lang, text: r.text });
  }
  return out;
}

let enVoice = null;

function pickEnglishVoice() {
  const voices = speechSynthesis.getVoices().filter(v => v.lang.replace("_", "-").startsWith("en"));
  enVoice = voices.find(v => /natural|online|google/i.test(v.name) && /en-(US|GB)/.test(v.lang.replace("_", "-")))
    || voices.find(v => v.default) || voices[0] || null;
}

if ("speechSynthesis" in window) {
  pickEnglishVoice();
  speechSynthesis.addEventListener("voiceschanged", pickEnglishVoice);
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// The whiteboard's speed (0.75×, 1×, 1.5×): its voice and its pen.
let voiceRate = 1;
// About how long reading `text` takes, for when there is no voice to wait for.
const readingTime = text => Math.max(1600, (text || "").length * 55) / voiceRate;

// Resolves when the browser has said `text` (or gave up: some browsers never fire "end").
function utter(text, voice, lang, rate) {
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = lang;
    u.rate = rate;
    const safety = setTimeout(resolve, readingTime(text) * 2 + 2000);
    u.onend = u.onerror = () => { clearTimeout(safety); resolve(); };
    speechSynthesis.speak(u);
  });
}

// Resolves when `url` has played to the end or was stopped; says `fallback()` instead when it can't play.
function playSpeech(url, fallback, rate = 1, volume = 1) {
  return new Promise(resolve => {
    const audio = new Audio(url);
    audio.playbackRate = rate;
    audio.volume = volume;
    currentAudio = audio;
    let done = false;
    const finish = fallBack => {
      if (done) return;
      done = true;
      if (fallBack && currentAudio === audio) fallback().then(resolve); else resolve();
    };
    audio.addEventListener("ended", () => finish(false));
    audio.addEventListener("pause", () => finish(false));  // stopped by the player
    audio.addEventListener("error", () => finish(true));
    audio.play().catch(() => finish(true));
  });
}

// The board's speed is said by the voices themselves (slower speech, not a stretched recording):
// VOICEVOX at the learner's speed × the board's, the English voice at the board's.
const boardSpeed = () => Math.min(1.5, Math.max(0.5, Math.round((tts.speed || 1) * voiceRate * 100) / 100));
const japaneseUrl = text => `/api/tts?text=${encodeURIComponent(text)}${voiceRate === 1 ? "" : `&speed=${boardSpeed()}`}`;
const englishUrl = text => `/api/tts/en?text=${encodeURIComponent(text)}${voiceRate === 1 ? "" : `&speed=${voiceRate}`}`;
// Sensei's English made by the app (Kokoro, the same in every browser) rather than the browser's voice.
const serverEnglish = () => !!tts.english?.available;

function sayJapanese(text) {
  const browser = () => jaVoice ? utter(text, jaVoice, "ja-JP", 0.8 * voiceRate) : pause(readingTime(text));
  if (!serverVoice() || text.length > 300) return browser();
  // Without the engine only 1× recordings exist: play one of those faster or slower instead.
  const recorded = () => playSpeech(`/api/tts?text=${encodeURIComponent(text)}`, browser, voiceRate);
  return playSpeech(japaneseUrl(text), voiceRate === 1 ? browser : recorded);
}

function sayEnglish(text) {
  const browser = () => enVoice ? utter(text, enVoice, enVoice.lang, voiceRate) : pause(readingTime(text));
  if (!serverEnglish() || text.length > 300) return browser();
  return playSpeech(englishUrl(text), browser);
}

function stopVoice() {
  currentAudio?.pause();
  currentAudio = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

/* ---------- a whole reply read aloud ---------- */

// Sensei's reply as it is heard, like a textbook's audio: the English by the English voice, the
// Japanese sentences by the Japanese one (四国めたん by default), in order, with short pauses around
// the Japanese. A Japanese word inside an English sentence stays in that sentence (voiceRuns).

// What the learner reads: without the Markdown and the hidden list of corrections.
const spokenText = content => content
  .replace(/<corrections>[\s\S]*?(<\/corrections>|$)/g, "")
  .replace(/[*_`#]+/g, "")
  .replace(/^\s*[-•>]\s+/gm, "");

// A run cut into sentences, each at most 300 characters (the voices' limit).
function sentencesOf(text, lang) {
  const parts = lang === "ja" ? text.match(/[^。！？!?]+[。！？!?]*/g) : text.match(/[^.!?]+(?:[.!?]+|$)/g);
  return (parts || [text]).map(s => s.trim()).filter(s => /[A-Za-z0-9぀-ヿ㐀-鿿]/.test(s))
    .flatMap(s => s.length <= 300 ? [s] : s.match(/.{1,280}(?=\s|$)|.{1,280}/gs).map(x => x.trim()));
}

// The most characters sent to a voice at once: its 1st, 2nd and later pieces. Longer pieces sound
// more natural (the voice keeps its own rhythm between sentences) and are made faster than they play,
// but the reading waits for the first. Measured with the English voice on a laptop CPU: about
// 2 s + 0.023 s a character to make, 0.057 s a character to say; growing pieces like these are
// each ready before the one before has been said.
const PIECES = [80, 110, 220];

// [{lang, text, gap}]: what each voice says, in order; gap is the pause before it (ms): longer
// between paragraphs and around the Japanese, as on a textbook's recording.
function replySegments(content) {
  const out = [];
  const pieces = { en: 0, ja: 0 };  // made so far, per voice
  const limit = lang => PIECES[Math.min(pieces[lang] - 1, PIECES.length - 1)];
  for (const line of spokenText(content).split(/\n+/)) {
    let first = true;
    for (const run of voiceRuns(speechRuns(line))) {
      const text = run.text.replace(/[“”"]/g, "").replace(/^[\s。、．，]+/, "");  // 。 left after a quote
      for (const sentence of sentencesOf(text, run.lang)) {
        const prev = out[out.length - 1];
        const gap = !prev ? 0 : first ? 550 : prev.lang !== run.lang ? 300 : 120;
        if (gap === 120 && prev.text.length + sentence.length < limit(run.lang)) {
          prev.text += (run.lang === "en" ? " " : "") + sentence;
        } else {
          out.push({ lang: run.lang, text: sentence, gap });
          pieces[run.lang]++;
        }
        first = false;
      }
    }
  }
  return out;
}

// The English voice is a little louder than VOICEVOX's (measured: ~2 dB): matched here.
const ENGLISH_VOLUME = 0.8;
let reading = null;  // the reply being read aloud: {button, stop()}

// Reads a reply aloud: with Sensei's bilingual voice when the server offers it (one voice for the
// English and the Japanese, app/reply_voice.py), part by part; otherwise, or for a part it can't
// record, with the app's two voices. Pressed again while reading: Stop.
function readAloud(content, button, messageId) {
  const again = reading?.button === button;
  reading?.stop();
  if (again) return;  // pressed while reading: that was Stop
  if (!replySegments(content).length) return;
  let stopped = false;
  const label = button.querySelector(".label");
  const finish = () => {
    stopped = true;
    if (reading?.button === button) reading = null;
    button.classList.remove("playing");
    button.setAttribute("aria-pressed", "false");
    label.textContent = "Listen";
  };
  reading = { button, stop: () => { finish(); stopVoice(); } };
  button.classList.add("playing");
  button.setAttribute("aria-pressed", "true");
  label.textContent = "Preparing…";
  const started = () => { if (!stopped) label.textContent = "Stop"; };

  // Plays sound (a Blob) or, without it, says the fallback; resolves when done or stopped.
  async function play(sound, fallback, volume = 1) {
    if (stopped) return;
    if (!sound) return fallback();
    const src = URL.createObjectURL(sound);
    started();
    await playSpeech(src, fallback, 1, volume);
    URL.revokeObjectURL(src);
  }

  // The app's two voices. Every sentence is asked for at once, one at a time per voice (they are
  // separate engines), so the next is ready while one plays; without them the browser's voices.
  async function withAppVoices(segments) {
    const chains = { ja: Promise.resolve(), en: Promise.resolve() };
    const ready = segments.map(s => {
      const url = s.lang === "ja"
        ? serverVoice() && `/api/tts?text=${encodeURIComponent(s.text)}`
        : serverEnglish() && `/api/tts/en?text=${encodeURIComponent(s.text)}`;
      if (!url) return Promise.resolve(null);
      chains[s.lang] = chains[s.lang]
        .then(() => stopped ? null : fetch(url).then(r => r.ok ? r.blob() : null))
        .catch(() => null);
      return chains[s.lang];
    });
    const browser = s => () => {
      started();
      return s.lang === "ja"
        ? (jaVoice ? utter(s.text, jaVoice, "ja-JP", 0.8) : Promise.resolve())
        : (enVoice ? utter(s.text, enVoice, enVoice.lang, 1) : Promise.resolve());
    };
    for (let i = 0; i < segments.length && !stopped; i++) {
      if (segments[i].gap) await pause(segments[i].gap);
      await play(await ready[i], browser(segments[i]), segments[i].lang === "en" ? ENGLISH_VOLUME : 1);
    }
  }

  // The bilingual voice: the parts are recorded one after the other, so the next is ready while
  // one plays; a part that can't be recorded is read with the app's voices.
  async function withSenseisVoice(parts) {
    let chain = Promise.resolve();
    const ready = parts.map((_, i) => (chain = chain
      .then(() => stopped ? null : fetch(`/api/tts/reply/${messageId}/${i}`).then(r => r.ok ? r.blob() : null))
      .catch(() => null)));
    for (let i = 0; i < parts.length && !stopped; i++) {
      if (i) await pause(450);
      await play(await ready[i], () => withAppVoices(replySegments(parts[i])));
    }
  }

  (async () => {
    const plan = messageId ? await api.get(`/api/tts/reply/${messageId}`).catch(() => null) : null;
    if (stopped) return;
    if (plan?.voice === "bilingual") await withSenseisVoice(plan.parts);
    else await withAppVoices(replySegments(content));
    if (!stopped) finish();
  })();
}

// Leaving the page stops the reading.
addEventListener("hashchange", () => reading?.stop());

/* ---------- drawing ---------- */

// A Japanese line whose characters can be found again (circles and arrows point at them by
// offset) and whose words open the dictionary like the chat's.
function boardLineHtml(segments) {
  let c = 0;
  const chars = t => [...t].map(ch => `<span class="c" data-c="${c++}">${escapeHtml(ch)}</span>`).join("");
  return segments.map((s, i) => {
    const inner = s.parts
      ? s.parts.map(p => p.r ? `<ruby>${chars(p.t)}<rt>${escapeHtml(p.r)}</rt></ruby>` : chars(p.t)).join("")
      : chars(s.t);
    return s.b ? `<span class="w" data-i="${i}">${inner}</span>` : inner;
  }).join("");
}

// The box around characters [start, end) of a line, in the coordinates of `box`; furigana included.
// A part split over two rows on a narrow screen is marked on its first row.
function charsBox(box, jp, start, end) {
  const origin = box.getBoundingClientRect();
  const rects = [...jp.querySelectorAll(".c")]
    .filter(s => Number(s.dataset.c) >= start && Number(s.dataset.c) < end)
    .map(s => {
      const r = s.getBoundingClientRect();
      const rt = s.parentElement.tagName === "RUBY" ? s.parentElement.querySelector("rt")?.getBoundingClientRect() : null;
      return { left: r.left, right: r.right, top: rt && rt.height ? Math.min(r.top, rt.top) : r.top, bottom: r.bottom };
    });
  if (!rects.length) return null;
  const row = rects.filter(r => Math.abs(r.bottom - rects[0].bottom) < 4);
  const left = Math.min(...row.map(r => r.left)) - origin.left, right = Math.max(...row.map(r => r.right)) - origin.left;
  const top = Math.min(...row.map(r => r.top)) - origin.top, bottom = Math.max(...row.map(r => r.bottom)) - origin.top;
  return { left, right, top, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2 };
}

// A line stays on one row where it can (circles and their labels need it): on a narrow screen its
// characters get smaller, down to 15px, and only a line still too long wraps.
function fitLine(jp) {
  jp.style.fontSize = "";
  jp.style.whiteSpace = "nowrap";
  const room = jp.parentElement.clientWidth - 48;  // the sound button beside it
  if (room <= 0 || jp.scrollWidth <= room) return;
  jp.style.fontSize = `${Math.max(15, parseFloat(getComputedStyle(jp).fontSize) * room / jp.scrollWidth)}px`;
  if (jp.scrollWidth > room) jp.style.whiteSpace = "";
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Draws an SVG path as a pen would: from its start to its end.
function inkIn(path, ms) {
  const len = path.getTotalLength();
  if (reducedMotion() || !ms) return Promise.resolve();
  path.style.strokeDasharray = `${len}`;
  return path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: ms, easing: "ease-in-out" })
    .finished.catch(() => {}).then(() => { path.style.strokeDasharray = ""; });
}

// Writes an element on from left to right.
function writeOn(node, ms) {
  if (reducedMotion() || !ms) return Promise.resolve();
  return node.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
    { duration: ms, easing: "linear" }).finished.catch(() => {});
}

function fadeIn(node, ms = 350) {
  if (reducedMotion()) return Promise.resolve();
  return node.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
    { duration: ms, easing: "ease-out" }).finished.catch(() => {});
}

function boardLabel(overlay, text, x, y, cls) {
  const label = svg("text", { class: `board-label ${cls}`, x, y, "text-anchor": "middle" }, text);
  overlay.append(label);
  // keep it inside the board
  let box;
  try { box = label.getBBox(); } catch { return label; }  // not on the page yet
  const width = overlay.getBoundingClientRect().width;
  if (box.x < 2) label.setAttribute("x", x + 2 - box.x);
  else if (box.x + box.width > width - 2) label.setAttribute("x", x - (box.x + box.width - width + 2));
  // two labels side by side: the later one goes a row lower
  const others = [...overlay.querySelectorAll(`.${cls}`)].filter(o => o !== label).map(o => o.getBBox());
  const overlaps = () => { const b = label.getBBox(); return others.some(o =>
    b.x < o.x + o.width + 6 && o.x < b.x + b.width + 6 && b.y < o.y + o.height && o.y < b.y + b.height); };
  for (let i = 0; i < 3 && overlaps(); i++) label.setAttribute("y", Number(label.getAttribute("y")) + 17);
  return label;
}

// Circles and arrows live in an SVG laid over their line, drawn again when the board's width changes.
function drawMark(line, step, animate) {
  const { box, jp, overlay } = line;
  if (step.do === "circle") {
    const b = charsBox(box, jp, step.start, step.end);
    if (!b) return Promise.resolve();
    const rx = (b.right - b.left) / 2 + 9, ry = (b.bottom - b.top) / 2 + 6;
    // a hand-drawn loop: starts top left and overshoots a little where it closes
    const d = `M ${b.cx - rx * 0.7} ${b.cy - ry * 0.75} A ${rx} ${ry} 0 1 1 ${b.cx - rx * 0.92} ${b.cy + ry * 0.4}`
      + ` A ${rx} ${ry} 0 0 1 ${b.cx - rx * 0.5} ${b.cy - ry * 0.88}`;
    const path = svg("path", { class: "board-circle", d });
    overlay.append(path);
    const label = step.label ? boardLabel(overlay, step.label, b.cx, b.cy + ry + 16, "circle-label") : null;
    if (label) {  // room under the line for the lowest label
      const row = jp.parentElement, need = Number(label.getAttribute("y")) + 6 - (row.offsetTop + row.offsetHeight);
      if (need > 0) row.style.paddingBottom = `${parseFloat(getComputedStyle(row).paddingBottom) + need}px`;
    }
    if (!animate) return Promise.resolve();
    if (label) label.style.opacity = 0;
    return inkIn(path, 650).then(() => { if (label) { label.style.opacity = ""; return fadeIn(label, 250); } });
  }
  const a = charsBox(box, jp, ...step.from_span), z = charsBox(box, jp, ...step.to_span);
  if (!a || !z) return Promise.resolve();
  const y0 = Math.min(a.top, z.top) - 4, lift = Math.min(30, 12 + Math.abs(z.cx - a.cx) / 6);
  const mx = (a.cx + z.cx) / 2, my = y0 - lift;
  const path = svg("path", { class: "board-arrow", d: `M ${a.cx} ${a.top - 3} Q ${mx} ${my} ${z.cx} ${z.top - 3}` });
  // the head, along the curve's last direction
  const angle = Math.atan2(z.top - 3 - my, z.cx - mx);
  const head = [-0.45, 0.45].map(t => `${z.cx - 9 * Math.cos(angle + t)},${z.top - 3 - 9 * Math.sin(angle + t)}`);
  const tip = svg("path", { class: "board-arrow", d: `M ${head[0]} L ${z.cx} ${z.top - 3} L ${head[1]}` });
  overlay.append(path, tip);
  const label = step.label ? boardLabel(overlay, step.label, mx, (y0 + my) / 2 - 6, "arrow-label") : null;
  if (!animate) return Promise.resolve();
  tip.style.opacity = 0;
  if (label) label.style.opacity = 0;
  return inkIn(path, 600).then(() => {
    tip.style.opacity = "";
    if (label) label.style.opacity = "";
    return Promise.all([fadeIn(tip, 150), label && fadeIn(label, 250)]);
  });
}

// Animates a pitch chart (app.js pitchChart): the melody line and its dots from left to right, then
// the dictionary's high/low line.
async function drawPitchIn(chart) {
  if (reducedMotion()) return;
  const parts = [...chart.querySelectorAll(".pitch-model-line, .pitch-model-dot, .pitch-rule")];
  parts.forEach(p => { p.style.opacity = 0; });
  for (const p of parts) {
    p.style.opacity = "";
    if (p.tagName === "circle") await fadeIn(p, 120);
    else await inkIn(p, p.classList.contains("pitch-rule") ? 260 : 500);
  }
}

// Stroke order (KanjiVG) of the kana and kanji in a text, asked for once per character.
const strokeCache = new Map();
async function boardStrokes(text) {
  const wanted = [...new Set(text)].filter(c => /[ぁ-ヿ一-鿿々]/.test(c) && !strokeCache.has(c)).join("").slice(0, 300);
  if (wanted) {
    try {
      const { strokes } = await api.get(`/api/kana/strokes?kanji=1&text=${encodeURIComponent(wanted)}`);
      for (const c of wanted) strokeCache.set(c, strokes[c] || null);
    } catch { /* the line is written on without strokes */ }
  }
  return strokeCache;
}

// Writes a Japanese line on the board as a hand would: each character stroke by stroke, in its
// real stroke order; the font's characters take over once the line is written.
async function handwrite(box, jp, ms) {
  const chars = [...jp.querySelectorAll(".c")];
  await boardStrokes(chars.map(c => c.textContent).join(""));
  if (!box.isConnected) return;
  if (reducedMotion() || !chars.some(c => strokeCache.get(c.textContent))) return writeOn(jp, ms);
  const ink = svg("svg", { class: "board-ink", "aria-hidden": "true" });
  box.append(ink);
  jp.classList.add("writing");
  const origin = box.getBoundingClientRect();
  const em = parseFloat(getComputedStyle(jp).fontSize), scale = em / 109;  // KanjiVG draws on a 109×109 square
  const total = chars.reduce((n, c) => n + (strokeCache.get(c.textContent)?.length || 1), 0);
  const per = Math.max(35, Math.min(150, ms / total));
  for (const c of chars) {
    if (!box.isConnected) return;  // paused or moved on: the board is drawn again without the pen
    const paths = strokeCache.get(c.textContent);
    if (!paths) { c.classList.add("written"); await pause(per); continue; }
    // one em square, centred on the character (its box can be wider, under furigana)
    const r = c.getBoundingClientRect();
    const x = r.left - origin.left + (r.width - em) / 2, y = r.top - origin.top + (r.height - em) / 2;
    const g = svg("g", { transform: `translate(${x} ${y}) scale(${scale})` });
    ink.append(g);
    for (const d of paths) {
      const stroke = svg("path", { d });
      g.append(stroke);
      await inkIn(stroke, per);
      if (!box.isConnected) return;
    }
  }
  jp.classList.remove("writing");
  await ink.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250 }).finished.catch(() => {});
  ink.remove();
}

// Where each step goes, worked out before anything is drawn (so a line that will have a note beside
// it is written narrower from the start), as on a real board: rows down the board, each with its
// main thing (a line, a table, …) and, on the right, up to two things about it (a note, a kanji, a
// short word's pitch). A note that introduces what follows (ending in ":" or "?"), anything before
// the first row and anything with no room left beside the last row get a row of their own.
const BOARD_SIDE = 2;
function boardLayout(steps) {
  const place = [], sides = [];  // place[i]: {row, side} for each step that adds something; sides[row]: how many beside it
  let row = -1;
  steps.forEach((s, i) => {
    if (!["write", "note", "table", "kanji", "pitch"].includes(s.do)) return;
    const aside = s.do === "kanji" || (s.do === "pitch" && [...s.ja].length <= 5)
      || (s.do === "note" && !/[:?：？]\s*$/.test(s.text));
    if (aside && row >= 0 && sides[row] < BOARD_SIDE) {
      sides[row]++;
      place[i] = { row, side: true };
    } else {
      sides[++row] = 0;
      place[i] = { row, side: false };
    }
  });
  return { place, sides };
}

// Puts what a step drew in its place on the board (boardLayout).
function boardPut(surface, state, step, node) {
  const at = state.layout.place[state.steps.indexOf(step)];
  if (!at) { surface.append(node); return; }
  let row = state.rows.get(at.row);
  if (!row) {
    const beside = state.layout.sides[at.row] > 0;
    row = { main: el("div", { class: "board-main" }), side: beside ? el("div", { class: "board-side" }) : null };
    state.rows.set(at.row, row);
    surface.append(el("div", { class: `board-row${beside ? " with-side" : ""}` }, row.main, row.side || ""));
  }
  (at.side ? row.side : row.main).append(node);
}

// What one step adds to the board. Returns a promise that resolves when its drawing has finished.
function drawStep(surface, state, step, animate) {
  if (step.do === "write") {
    const jp = el("div", { class: "board-jp rich", lang: "ja" });
    jp.segments = step.segments;
    jp.innerHTML = boardLineHtml(step.segments);
    const overlay = svg("svg", { class: "board-overlay", "aria-hidden": "true" });
    const marks = state.steps.filter(s => s.line === step.id);
    const box = el("div", { class: `board-line${marks.some(s => s.do === "arrow") ? " has-arrows" : ""}` +
      `${marks.some(s => s.do === "circle" && s.label) ? " has-labels" : ""}` },
      el("div", { class: "board-jp-row" }, jp, speakButton(step.ja)),
      step.romaji ? el("div", { class: "board-romaji" }, step.romaji) : "",
      step.en ? el("div", { class: "board-en" }, step.en) : "",
      overlay);
    state.lines.set(step.id, { box, jp, overlay, marks: [] });
    boardPut(surface, state, step, box);
    fitLine(jp);
    if (!animate) return Promise.resolve();
    const rest = [...box.children].filter(n => n.classList.contains("board-romaji") || n.classList.contains("board-en"));
    rest.forEach(n => { n.style.opacity = 0; });
    return handwrite(box, jp, Math.min(6500, 400 + [...step.ja].length * 300) / voiceRate).then(() => {
      rest.forEach(n => { n.style.opacity = ""; });
      return Promise.all(rest.map(n => fadeIn(n)));
    });
  }
  if (step.do === "circle" || step.do === "arrow") {
    const line = state.lines.get(step.line);
    if (!line) return Promise.resolve();
    line.marks.push(step);
    return drawMark(line, step, animate);
  }
  if (step.do === "note") {
    const note = richEl("div", { class: "board-note" }, step.segments || [{ t: step.text }]);
    boardPut(surface, state, step, note);
    return animate ? writeOn(note, Math.min(2200, 300 + step.text.length * 28) / voiceRate) : Promise.resolve();
  }
  if (step.do === "table") {
    const body = el("tbody");
    const table = el("table", { class: "board-table" },
      el("thead", {}, el("tr", {}, step.head.map(h => el("th", {}, h)))), body);
    state.tables.set(step.id, body);
    boardPut(surface, state, step, el("div", { class: "board-table-wrap" }, table));
    return animate ? fadeIn(table) : Promise.resolve();
  }
  if (step.do === "row") {
    const body = state.tables.get(step.table);
    if (!body) return Promise.resolve();
    const row = el("tr", {}, step.cells.map((c, i) => HAS_JA.test(c)
      ? richEl("td", { lang: "ja" }, step.segments?.[i] || [{ t: c }])
      : el("td", {}, c)));
    body.append(row);
    return animate ? writeOn(row, 700) : Promise.resolve();
  }
  if (step.do === "kanji") {
    const diagram = strokeDiagram(step.strokes, { size: 132 });
    const readings = [["On", step.on], ["Kun", step.kun]].filter(([, r]) => r?.length);
    const box = el("div", { class: "board-kanji" },
      el("div", { class: "board-kanji-draw" }, diagram.node,
        el("button", { class: "btn btn-ghost", type: "button", title: "Draw it again", "aria-label": "Draw it again", onclick: () => diagram.play() }, icon("replay"))),
      el("div", { class: "board-kanji-facts" },
        el("div", { class: "board-kanji-char", lang: "ja" }, step.char),
        step.meanings?.length ? el("div", {}, step.meanings.join(", ")) : "",
        readings.map(([what, r]) => el("div", { class: "muted" }, `${what}: `, el("span", { lang: "ja" }, r.slice(0, 4).join("、")))),
        el("div", { class: "muted" }, `${step.strokes.length} strokes${step.level ? ` · ${step.level}` : ""}`)));
    boardPut(surface, state, step, box);
    return animate ? diagram.play() : Promise.resolve();
  }
  if (step.do === "pitch") {
    const chart = step.phrases ? el("div", { class: "pitch-chart" }, pitchChart(step.phrases)) : null;
    const box = el("div", { class: "board-pitch" },
      el("div", { class: "board-pitch-word" }, richEl("div", { lang: "ja" }, step.segments || [{ t: step.ja }]), speakButton(step.ja)),
      chart || el("p", { class: "muted" }, "The pitch drawing needs the voice engine, which isn't running. Listen with the sound button."));
    boardPut(surface, state, step, box);
    return animate && chart ? drawPitchIn(chart) : Promise.resolve();
  }
  return Promise.resolve();
}

// What Sensei says during a step, as runs of English and Japanese. A line without a "say" is read
// out; after a pitch step's words, the word itself is said, to hear the pattern drawn.
function stepSpeech(step) {
  let runs = step.say ? speechRuns(step.say) : [];
  if (serverEnglish()) runs = voiceRuns(runs);  // the browser's English voice can't say Japanese words
  if (step.do === "write" && !runs.length) runs.push({ lang: "ja", text: step.ja });
  if (step.do === "pitch") runs.push({ lang: "ja", text: step.ja });
  return runs;
}

/* ---------- the player ---------- */

// keys: Space and the arrow keys drive it (not on the landing page, where they scroll).
// The board's words made ready ahead, in the order they'll be said, each in its own voice.
function prefetchRuns(runs) {
  for (const r of runs) {
    if (r.lang === "ja") prefetchSpeech([r.text], japaneseUrl);
    else prefetchSpeech([r.text], englishUrl, serverEnglish);
  }
}

// The board as a whole: a cream board with its controls in the top corner (speed, voice, text
// options, play and replay), what's drawn, Sensei's words as subtitles, and `footer` (the page's
// ask bar) at the bottom. onEnd runs when the board has played to its last step.
function boardPlayer(board, { keys = true, footer = null, extras = [], onEnd = null } = {}) {
  const steps = board.steps, layout = boardLayout(steps);
  const surface = el("div", { class: "board-surface" });
  const caption = el("p", { class: "board-caption", "aria-live": "polite" });
  const count = el("span", { class: "board-count" });
  const round = (name, label, onclick) => el("button", { class: "board-round", type: "button", title: label, "aria-label": label, onclick }, icon(name));
  const playBtn = el("button", { class: "board-play", type: "button" });
  const backBtn = round("prev", "Previous step (←)", null);
  const nextBtn = round("next", "Next step (→)", null);
  const replayBtn = round("replay", "Write it again from the start", () => go(0, true));
  voiceRate = prefs.get("board.speed", 1);
  if (prefs.get("board.voice", true)) prefetchRuns(steps.slice(0, 2).flatMap(stepSpeech));  // ready before Play
  const speeds = el("div", { class: "board-speed", role: "group", "aria-label": "Speed" },
    [[0.75, "0.75×"], [1, "1×"], [1.5, "1.5×"]].map(([rate, label]) => {
      const b = el("button", { type: "button", class: rate === voiceRate ? "active" : null,
        "aria-pressed": String(rate === voiceRate) }, label);
      b.addEventListener("click", () => {
        voiceRate = rate;
        prefs.set("board.speed", rate);
        for (const other of speeds.children) {
          other.classList.toggle("active", other === b);
          other.setAttribute("aria-pressed", String(other === b));
        }
      });
      return b;
    }));
  // Sensei's voice, on or off
  const voiceBtn = round("sound", "", () => {
    const on = !prefs.get("board.voice", true);
    prefs.set("board.voice", on);
    if (!on) stopVoice();
    showVoice();
  });
  const showVoice = () => {
    const on = prefs.get("board.voice", true);
    const label = on ? "Sensei's voice is on" : "Sensei's voice is off";
    voiceBtn.replaceChildren(icon(on ? "sound" : "mute"));
    voiceBtn.title = label;
    voiceBtn.setAttribute("aria-label", label);
    voiceBtn.setAttribute("aria-pressed", String(on));
  };
  showVoice();
  // Furigana and romaji, in a small menu
  const toggle = (key, label, fallback, onChange) => {
    const box = el("input", { type: "checkbox", checked: prefs.get(key, fallback) });
    box.addEventListener("change", () => { prefs.set(key, box.checked); onChange?.(box.checked); });
    return el("label", { class: "toggle" }, box, label);
  };
  const menu = el("div", { class: "board-menu", hidden: true },
    toggle("furigana", "Furigana", true, on => { surface.classList.toggle("no-furigana", !on); redraw(); }),
    toggle("board.romaji", "Romaji", true, on => { surface.classList.toggle("no-romaji", !on); redraw(); }));
  const textBtn = round("text", "Furigana and romaji", () => {
    menu.hidden = !menu.hidden;
    textBtn.setAttribute("aria-expanded", String(!menu.hidden));
  });
  textBtn.setAttribute("aria-expanded", "false");
  const closeMenu = e => { if (!menu.hidden && !e.target.closest(".board-menu-wrap")) { menu.hidden = true; textBtn.setAttribute("aria-expanded", "false"); } };
  document.addEventListener("click", closeMenu);

  const root = el("section", { class: "board", "aria-label": "Sensei's whiteboard" },
    el("div", { class: "board-top" },
      el("h3", { class: "board-title" }, board.title),
      el("div", { class: "board-tools" },
        ...extras,
        el("span", { class: "board-steps" }, backBtn, count, nextBtn),
        speeds, voiceBtn,
        el("span", { class: "board-menu-wrap" }, textBtn, menu),
        playBtn, replayBtn)),
    el("div", { class: "board-stage" }, surface),
    caption,
    footer || "");
  surface.classList.toggle("no-furigana", !prefs.get("furigana", true));
  surface.classList.toggle("no-romaji", !prefs.get("board.romaji", true));

  // shown: steps fully on the board; busy: the step being drawn and said, or null
  const p = { shown: 0, busy: null, playing: false, run: 0 };
  let state = null;

  function render(upTo) {
    state = { steps, layout, rows: new Map(), lines: new Map(), tables: new Map() };
    surface.replaceChildren();
    for (const step of steps.slice(0, upTo)) drawStep(surface, state, step, false);
  }

  // Circles and arrows are placed from the characters' positions: again whenever those move.
  function redraw() {
    if (!state) return;
    for (const line of state.lines.values()) {
      fitLine(line.jp);
      line.jp.parentElement.style.paddingBottom = "";
      line.overlay.replaceChildren();
      for (const step of line.marks) drawMark(line, step, false);
    }
  }
  let frame = 0, width = 0;
  const resize = new ResizeObserver(([entry]) => {
    if (Math.abs(entry.contentRect.width - width) < 1) return;  // taller with each step: nothing moves
    width = entry.contentRect.width;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(redraw);
  });
  resize.observe(surface);

  function update() {
    const current = p.busy ?? p.shown - 1;
    const label = p.playing ? "Pause" : p.shown >= steps.length ? "Play again" : p.shown ? "Continue" : "Play";
    playBtn.replaceChildren(icon(p.playing ? "pause" : p.shown >= steps.length ? "replay" : "play"), el("span", {}, label));
    playBtn.classList.toggle("playing", p.playing);
    playBtn.title = `${label} (Space)`;
    backBtn.disabled = current <= 0;
    nextBtn.disabled = current >= steps.length - 1;
    count.textContent = `${Math.max(1, current + 1)} / ${steps.length}`;
    caption.textContent = current >= 0 ? steps[current].say || "" : "";
    caption.classList.toggle("empty", !caption.textContent);
  }

  // Draws and says step i; resolves false if something else (pause, another step) took over.
  async function perform(i, run) {
    p.busy = i;
    update();
    const step = steps[i];
    const runs = stepSpeech(step);
    // the rest of this step's words, the next steps' words and strokes, made ready while this one plays
    prefetchRuns([...runs.slice(1), ...steps.slice(i + 1, i + 3).flatMap(stepSpeech)]);
    boardStrokes(steps.slice(i + 1, i + 3).filter(s => s.do === "write").map(s => s.ja).join(""));
    const speech = (async () => {
      if (!prefs.get("board.voice", true)) return pause(readingTime(step.say));
      for (const r of runs) {
        if (run !== p.run) return;
        await (r.lang === "ja" ? sayJapanese(r.text) : sayEnglish(r.text));
      }
    })();
    await Promise.all([drawStep(surface, state, step, true), speech]);
    if (run !== p.run) return false;
    p.busy = null;
    p.shown = i + 1;
    update();
    return true;
  }

  function stop() {
    p.run++;
    stopVoice();
    if (p.busy !== null) {  // whatever was being drawn is finished at once
      p.shown = p.busy + 1;
      p.busy = null;
      render(p.shown);
    }
  }

  // Starts at step i (the board as it was just before it): one step, or on to the end when playing.
  async function go(i, playing) {
    stop();
    p.shown = Math.max(0, Math.min(i, steps.length));
    p.playing = playing;
    render(p.shown);
    const run = p.run;
    update();
    while (p.shown < steps.length) {
      if (!await perform(p.shown, run)) return;
      if (!p.playing) break;
      await pause(500);
      if (run !== p.run) return;
    }
    const played = p.playing;
    p.playing = false;
    update();
    if (played && p.shown >= steps.length) onEnd?.();
  }

  function pauseBoard() {
    stop();
    p.playing = false;
    update();
  }

  const current = () => p.busy ?? p.shown - 1;
  playBtn.addEventListener("click", () => {
    if (p.playing) pauseBoard();
    else go(p.shown >= steps.length ? 0 : p.shown, true);
  });
  backBtn.addEventListener("click", () => go(Math.max(0, current() - 1), p.playing));
  nextBtn.addEventListener("click", () => go(current() + 1, p.playing));
  if (keys) addKeyHandler(e => {
    if (!root.isConnected || e.target.closest("input, textarea, select, button, canvas")) return;
    if (e.key === " ") { e.preventDefault(); playBtn.click(); }
    else if (e.key === "ArrowLeft" && !backBtn.disabled) backBtn.click();
    else if (e.key === "ArrowRight" && !nextBtn.disabled) nextBtn.click();
  });
  const dispose = () => {
    p.run++; stopVoice(); resize.disconnect(); voiceRate = 1;
    document.removeEventListener("click", closeMenu);
  };
  onCleanup(dispose);

  render(0);
  update();
  return {
    node: root,
    dispose,
    stop: pauseBoard,
    play: () => go(0, true),
    showAll: () => { stop(); p.playing = false; p.shown = steps.length; render(p.shown); update(); },
  };
}

// The kana and kanji a board writes, in order, for the learner's pen.
function boardChars(board) {
  const text = board.steps.map(s => s.do === "kanji" ? s.char : s.do === "write" || s.do === "pitch" ? s.ja : "").join("");
  return [...new Set([...text].filter(c => /[ぁ-ゖァ-ヺ一-鿿々]/.test(c)))];
}

// The learner's pen: write a character from the board (or any one typed in), stroke by stroke,
// traced or from memory; each stroke is checked against its real stroke order. Practice only:
// it doesn't change the review schedule.
function boardPen({ chars = [], start = null, onClose }) {
  const wrap = el("div", { class: "board-pen", role: "region", "aria-label": "Your turn: write it" });
  const picks = el("div", { class: "pen-chars", role: "group", "aria-label": "Character to write" });
  const own = el("input", { type: "text", class: "pen-own", maxlength: 2, placeholder: "字", lang: "ja",
    "aria-label": "Or type any kana or kanji to write", title: "Or type any kana or kanji" });
  const area = el("div", { class: "pen-area" });
  let current = null;

  async function pick(ch) {
    current = ch;
    picks.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.textContent === ch));
    area.replaceChildren(el("p", { class: "pen-wait" }, "…"));
    const paths = (await boardStrokes(ch)).get(ch);
    if (current !== ch || !wrap.isConnected) return;
    if (!paths) { area.replaceChildren(el("p", { class: "pen-wait" }, `There's no stroke order for ${ch} to check against.`)); return; }
    const index = chars.indexOf(ch);
    const next = index !== -1 && index < chars.length - 1 ? chars[index + 1] : null;
    area.replaceChildren(
      el("div", { class: "pen-model" },
        el("span", { class: "pen-char", lang: "ja" }, ch),
        el("span", { class: "pen-strokes" }, `${paths.length} stroke${paths.length === 1 ? "" : "s"}`),
        speakButton(ch),
        next ? el("button", { class: "btn btn-ghost", type: "button", onclick: () => pick(next) },
          "Next: ", el("span", { lang: "ja" }, next)) : ""),
      kanaPracticePad(paths));
  }

  own.addEventListener("input", () => {
    const ch = [...own.value.trim()].find(c => /[ぁ-ゖァ-ヺ一-鿿々]/.test(c));
    if (ch) { pick(ch); own.select(); }
  });
  picks.append(...chars.slice(0, 24).map(ch => el("button", { type: "button", lang: "ja", onclick: () => pick(ch) }, ch)));
  wrap.append(
    el("div", { class: "pen-head" },
      el("h4", {}, "Your turn"),
      el("p", {}, chars.length ? "Write a character from the board. Each stroke is checked as you draw."
        : "Type a kana or kanji, then write it. Each stroke is checked as you draw."),
      el("button", { class: "board-round small", type: "button", title: "Put the pen down", "aria-label": "Put the pen down", onclick: onClose }, icon("close"))),
    el("div", { class: "pen-pick" }, picks, own),
    area);
  const first = start || chars.find(c => /[一-鿿々]/.test(c)) || chars[0];
  if (first) pick(first);
  else requestAnimationFrame(() => own.focus());
  return wrap;
}

/* ---------- the page ---------- */

async function renderBoard() {
  if (await askAboutYouFirst("board")) return;
  const body = $("#board-body");
  const savedId = Number(routeArg) || null;  // #board/12: a board saved in the notebook
  // On the website, asking for boards is part of Plus; free learners can play the sample boards.
  await refreshAllowance();
  const locked = Boolean(allowance.now && !allowance.now.board?.limit);
  const input = el("input", { type: "text", maxlength: 500, placeholder: "Ask about a word, a kanji or a grammar point…",
    "aria-label": "Ask Sensei", enterkeyhint: "send" });
  input.value = whiteboard.result && !whiteboard.result.asked ? "" : whiteboard.question;
  const send = el("button", { class: "composer-send", type: "submit", title: "Draw it", "aria-label": "Draw it" }, icon("arrow"));
  const penBtn = el("button", { class: "composer-icon", type: "button", title: "Write on the board yourself",
    "aria-label": "Write on the board yourself", "aria-pressed": "false" }, icon("pen"));
  const mic = micButton({ title: "Ask out loud", onText: text => { input.value = text; input.focus(); }, onError: msg => toast(msg) });
  mic.classList.add("composer-mic");
  const allowanceLine = el("p", { class: "allowance board-allowance", hidden: true });
  const form = el("form", { class: "board-composer" },
    el("div", { class: "composer-bar" }, input, penBtn, send), mic);
  const footer = el("div", { class: "board-foot" },
    locked
      ? el("div", { class: "board-locked" },
        upgradeCard("Sensei's whiteboard is part of Plus: ask anything, and Sensei answers on the board, step by step, out loud. Until then, play the sample boards, and write on the board with your own pen."),
        el("div", { class: "board-composer" }, el("div", { class: "composer-bar pen-only" },
          el("span", { class: "pen-only-label" }, "Write on the board yourself"), penBtn)))
      : form,
    allowanceLine);
  const frame = el("div", { class: "board-holder" });
  const below = el("div", { class: "board-below" });
  const savedLink = el("a", { class: "board-yours", href: "#notebook", onclick: () => prefs.set("notebook.tab", "boards") }, "Your boards");
  api.get("/api/boards").then(({ boards }) => { if (boards.length) savedLink.textContent = `Your boards · ${boards.length}`; }).catch(() => {});

  // The pen sits on the board, under what Sensei drew.
  let pen = null;
  const putPenDown = () => { pen?.remove(); pen = null; penBtn.setAttribute("aria-pressed", "false"); penBtn.classList.remove("active"); };
  function takePen(start = null) {
    putPenDown();
    const chars = whiteboard.player && whiteboard.result?.board ? boardChars(whiteboard.result.board) : [];
    pen = boardPen({ chars, start, onClose: putPenDown });
    penBtn.setAttribute("aria-pressed", "true");
    penBtn.classList.add("active");
    frame.querySelector(".board-caption, .board-foot")?.before(pen);
    pen.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  penBtn.addEventListener("click", () => (pen ? putPenDown() : takePen()));

  // An empty board until there's something on it: the stage shows `content`.
  const emptyBoard = content => {
    putPenDown();
    whiteboard.player?.dispose();
    whiteboard.player = null;
    frame.replaceChildren(el("section", { class: "board board-empty", "aria-label": "Sensei's whiteboard" },
      el("div", { class: "board-stage" }, content), footer));
  };
  const waiting = text => emptyBoard(el("div", { class: "board-waiting" }, el("span", { class: "spinner", "aria-hidden": "true" }), text));
  const welcome = () => emptyBoard(el("div", { class: "board-welcome" },
    el("p", { class: "board-hello" }, locked ? "Watch a sample board, or take the pen." : "Ask me anything, and I'll answer on the board."),
    locked ? "" : el("div", { class: "board-examples" }, BOARD_EXAMPLES.map(q =>
      el("button", { class: "chip", type: "button", lang: "en", onclick: () => ask(q) }, q)))));

  // The request outlives the page: a learner who looks elsewhere meanwhile finds the board on return.
  async function shown(text) {
    waiting(text);
    send.disabled = true;
    await whiteboard.pending;
    if (!frame.isConnected) return;
    send.disabled = false;
    showAllowance(allowanceLine, "sensei");
    const err = whiteboard.error;
    if (!err) return showResult(true);
    if (err.signedOut) return welcome();
    emptyBoard(err.upgrade ? upgradeCard(err.message)
      : el("div", { class: "board-waiting" }, el("p", {}, err.message, " ", el("a", { href: "#tutor" }, "Ask in the chat instead"))));
  }

  const ask = question => {
    if (whiteboard.pending || !question.trim()) return;
    whiteboard.player?.dispose();
    whiteboard.question = question;
    input.value = question;
    whiteboard.pending = api.post("/api/board", { question })
      .then(r => { whiteboard.result = { ...r, asked: true }; whiteboard.error = null; },
        err => { whiteboard.result = null; whiteboard.error = err; })
      .then(refreshAllowance)
      .finally(() => { whiteboard.pending = null; });
    shown("Sensei is preparing the board…");
  };

  // A board that isn't asked for now: a sample, or one from the notebook.
  const showBoard = (question, res, play) => {
    Object.assign(whiteboard, { question, result: res, error: null });
    showResult(play);
  };

  // The star keeps the board in the notebook (Notebook → Boards), to play again later.
  function saveControl() {
    const r = whiteboard.result;
    const saved = () => el("a", { class: "board-round saved", href: "#notebook", title: "In your notebook", "aria-label": "In your notebook",
      onclick: () => prefs.set("notebook.tab", "boards") }, icon("star"));
    if (r.savedId) return saved();
    const button = el("button", { class: "board-round", type: "button", title: "Keep this board in your notebook", "aria-label": "Save this board" }, icon("star"));
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        r.savedId = (await api.post("/api/boards", { question: whiteboard.question, board: r.board })).id;
        if (button.isConnected) button.replaceWith(saved());
      } catch (err) {
        button.disabled = false;
        if (!err.signedOut) toast(err.message);
      }
    });
    return button;
  }

  // play: straight away after asking; a board seen before comes back finished, to play again.
  // Played to the end, Sensei hands over the pen: "your turn".
  function showResult(play) {
    const { board, left_off: leftOff, sample } = whiteboard.result;
    putPenDown();
    whiteboard.player?.dispose();
    const chars = boardChars(board);
    const player = whiteboard.player = boardPlayer(board, { footer, extras: [saveControl()], onEnd: () => {
      if (!chars.length || !frame.isConnected) return;
      takePen();
      if (prefs.get("board.voice", true)) sayEnglish("Your turn. Take the pen and write it yourself.");
    } });
    frame.replaceChildren(player.node);
    below.replaceChildren(
      el("p", { class: "board-question muted" }, sample ? "Sample board: " : "You asked: ",
        el("span", { class: "board-question-text" }, whiteboard.question)),
      leftOff?.length ? el("p", { class: "muted board-left-off" },
        `Sensei left ${leftOff.length === 1 ? "one step" : `${leftOff.length} steps`} off this board: the app couldn't check ${leftOff.length === 1 ? "it" : "them"}.`) : "",
      el("p", { class: "muted board-note-ai" },
        "Readings, kanji and pitch are the app's own; the explanations are Sensei's (an AI) and can be wrong."));
    if (play) player.play(); else player.showAll();
  }

  form.addEventListener("submit", e => { e.preventDefault(); ask(input.value); });

  const samples = boardSampleChips(s => {
    if (whiteboard.pending) return;  // the board being asked for comes first
    showBoard(s.question, { board: s.board, left_off: [], sample: true }, true);
  });
  body.replaceChildren(
    el("div", { class: "board-page-head" },
      el("div", { class: "board-page-title" }, el("a", { class: "back", href: "#tutor" }, "← Sensei"), el("h2", {}, "Whiteboard")),
      savedLink),
    frame,
    below,
    samples);

  if (!locked) showAllowance(allowanceLine, "sensei");
  if (savedId) {  // opened from the notebook (a board still being asked for waits on #board)
    waiting("Opening the board…");
    try {
      const saved = await api.get(`/api/boards/${savedId}`);
      if (frame.isConnected) showBoard(saved.question, { board: saved.board, left_off: [], savedId: saved.id }, false);
    } catch (err) {
      if (!err.signedOut) emptyBoard(el("p", { class: "board-waiting" }, err.message));
    }
  } else if (whiteboard.pending) shown("Sensei is still preparing your board…");
  else if (whiteboard.result) showResult(false);
  else {
    welcome();
    if (!locked) input.focus();
  }
}

/* ================= about you (what Sensei knows) ================= */

const LEVEL_CHOICES = {
  beginner: "Nothing yet", some_kana: "Some kana", kana: "I read hiragana and katakana",
  n5: "Around N5", n4: "Around N4", n3: "Around N3", n2: "Around N2", n1: "Around N1",
};
const REASON_CHOICES = {
  jlpt: "Pass the JLPT", travel: "Travel", media: "Anime, manga, games, music",
  work: "Work or study in Japan", people: "Friends or family", fun: "Just for fun",
};
const GOAL_CHOICES = { N5: "N5", N4: "N4", N3: "N3", N2: "N2", N1: "N1", none: "Not taking it", "": "Not sure yet" };

let profileAsk = null;  // website: whether the questions still need asking (checked once per page load)

// On the website, the first visit to Sensei starts with a few questions. True when it sent the learner there.
async function askAboutYouFirst(next) {
  if (!account.website) return false;
  if (profileAsk === null) profileAsk = (await api.get("/api/profile")).ask;
  if (!profileAsk) return false;
  location.hash = `#about/${next}`;
  return true;
}

async function renderAbout() {
  const body = $("#about-body");
  const data = await api.get("/api/profile");
  const p = data.profile || {};
  const firstTime = data.ask;
  const next = ["tutor", "talk", "board"].includes(routeArg) ? routeArg : "tutor";

  const choice = (type, group, value, label, checked) =>
    el("label", { class: "chip" }, el("input", { type, name: group, value, checked }), label);
  const name = el("input", { class: "signin-input about-input", maxlength: 40, value: p.name || "",
    autocomplete: "given-name", placeholder: "Optional", "aria-label": "What Sensei should call you" });
  const interests = el("input", { class: "signin-input about-input", maxlength: 200, value: p.interests || "",
    placeholder: "e.g. cooking, football, Studio Ghibli", "aria-label": "What you enjoy" });
  const levels = el("div", { class: "chips", role: "radiogroup", "aria-label": "How much Japanese you know" },
    Object.entries(LEVEL_CHOICES).map(([v, label]) => choice("radio", "about-level", v, label, p.level === v)));
  const reasons = el("div", { class: "chips", role: "group", "aria-label": "Why you're learning" },
    Object.entries(REASON_CHOICES).map(([v, label]) => choice("checkbox", "about-reason", v, label, (p.reasons || []).includes(v))));
  const goals = el("div", { class: "chips", role: "radiogroup", "aria-label": "JLPT goal" },
    Object.entries(GOAL_CHOICES).map(([v, label]) => choice("radio", "about-goal", v, label, (p.jlpt_goal || "") === v)));
  const error = el("p", { class: "feedback bad signin-error", role: "alert" });
  const saveBtn = el("button", { class: "btn btn-primary", type: "submit" },
    el("span", { class: "arrow" }, firstTime ? "Save and meet Sensei" : "Save"));

  async function save(answers, message) {
    saveBtn.disabled = true;
    error.textContent = "";
    try {
      await api.put("/api/profile", answers);
      profileAsk = false;
      toast(message);
      location.hash = `#${next}`;
    } catch (err) {
      error.textContent = err.message;
      saveBtn.disabled = false;
    }
  }

  const field = (label, hint, control) => el("div", { class: "field" },
    el("div", { class: "field-label" }, label), hint ? el("p", { class: "hint about-hint" }, hint) : "", control);
  const form = el("form", { onsubmit: e => {
    e.preventDefault();
    save({
      name: name.value.trim(),
      level: levels.querySelector("input:checked")?.value || null,
      reasons: [...reasons.querySelectorAll("input:checked")].map(i => i.value),
      jlpt_goal: goals.querySelector("input:checked")?.value || null,
      interests: interests.value.trim(),
    }, "Saved. Sensei will use this from your next message.");
  } },
    field("What should Sensei call you?", null, name),
    field("How much Japanese do you know?", null, levels),
    field("Why are you learning?", "Pick any.", reasons),
    field("Are you aiming for a JLPT level?", null, goals),
    field("What do you enjoy?", "Sensei uses it for example sentences.", interests),
    error,
    el("div", { class: "btn-row about-actions" }, saveBtn,
      firstTime ? el("button", { class: "btn btn-ghost", type: "button",
        onclick: () => save({}, "Skipped. You can tell Sensei about yourself later from the About you button.") }, "Skip for now") : ""));

  body.replaceChildren(
    el("div", { class: "panel-head" },
      el("div", {}, firstTime ? "" : el("a", { class: "back", href: `#${next}` }, "← Sensei"),
        el("h2", {}, firstTime ? "Before you meet Sensei" : "About you"))),
    el("p", { class: "muted about-intro" },
      "A few quick questions so Sensei can teach at your level and pick examples you care about. ",
      "Everything is optional, and you can change it any time from the About you button next to Sensei."),
    form,
    el("p", { class: "hint" }, "Your answers are saved with your progress and sent to the AI along with your messages, ",
      "so that Sensei can use them."));
  if (firstTime) name.focus();
}

/* ================= welcome (the website's landing page, signed out) ================= */

const money = (amount, currency) => new Intl.NumberFormat("en-US",
  { style: "currency", currency, minimumFractionDigits: amount % 1 ? 2 : 0 }).format(amount);
const thousands = n => n.toLocaleString("en-US");
let welcomeData = null;

// "See plans" and similar buttons scroll to a section of the page (they're not routes).
document.addEventListener("click", e => {
  const button = e.target.closest("[data-scroll-to]");
  if (button) document.getElementById(button.dataset.scrollTo)?.scrollIntoView({ behavior: "smooth", block: "start" });
});

// The landing page's picture: the five levels as moons along a dotted path, each fuller than the
// last, from a sliver at N5 to the full moon at N1 (the moon of the name, 言月).
function drawLevelMoons() {
  const svg = $("#welcome-moons");
  if (!svg || svg.childElementCount) return;
  const ns = "http://www.w3.org/2000/svg";
  const node = (name, attrs, text) => {
    const n = document.createElementNS(ns, name);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    if (text) n.textContent = text;
    return n;
  };
  const [p0, p1, p2, p3] = [[40, 258], [170, 258], [262, 186], [350, 84]];
  const at = t => [0, 1].map(k => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t ** 2 * p2[k] + t ** 3 * p3[k]);
  svg.append(node("path", { class: "moons-path", d: `M${p0}C${p1} ${p2} ${p3}` }));
  ["N5", "N4", "N3", "N2", "N1"].forEach((level, i) => {
    const [x, y] = at(i / 4), r = 16 + i * 8, f = [0.12, 0.3, 0.5, 0.75, 1][i];
    const g = node("g", { class: `moons-level${i === 4 ? " last" : ""}`, style: `--i:${i}` });
    if (i === 4) g.append(node("circle", { class: "moons-ring", cx: x, cy: y, r: r + 11 }));
    g.append(node("circle", { class: "moon-dark", cx: x, cy: y, r }),
      node("path", { class: "moon-lit", d: moonPath(x, y, r, f) }),
      node("text", { class: "moons-label", x, y: y + r + (i === 4 ? 32 : 20), "text-anchor": "middle" }, level));
    svg.append(g);
  });
}

async function renderWelcome() {
  drawLevelMoons();
  welcomeData ||= await api.get("/api/welcome");
  const { counts: n, plans, prices, source, checkout } = welcomeData;
  const price = prices.plus;
  const startFree = (label = "Start free") => el("a", { class: "btn btn-primary", href: "#signin" }, el("span", { class: "arrow" }, label));
  const head = (title, text) => el("div", { class: "welcome-head fade-up" }, el("h2", {}, title), text ? el("p", {}, text) : "");
  const card = (mark, title, text, jp = true) => el("div", { class: "welcome-feature fade-up" },
    el("span", { class: "welcome-mark", lang: jp ? "ja" : null, "aria-hidden": "true" }, mark),
    el("h3", {}, title), el("p", {}, text));

  const study = el("section", { class: "welcome-section" },
    head("Everything for the exam, free", "Study every day without paying anything. Your progress is saved to your account, on any device."),
    el("div", { class: "welcome-grid" },
      card("文", "Grammar lessons", `${n.lessons} lessons from N5 to N1, each with example sentences you can hear, then say back to check your pronunciation.`),
      card("復", "Reviews that stick", "Spaced repetition brings each card back just before you would forget it, so a few minutes a day add up."),
      card("あ", "Kana", "Hiragana and katakana with stroke-order animations, a writing pad that checks your strokes, and practice modes."),
      card("字", "Words and kanji", `${thousands(n.words)} JLPT words${n.kanji ? ` and ${thousands(n.kanji)} kanji` : ""}, with readings, example sentences and stroke order.`),
      card("聴", "Reading and listening", `${n.reading} reading passages and ${n.listening} listening exercises in natural voices, plus timed mock tests for every level.`),
      card("音", "Pitch accent", "Hear where the pitch rises and falls, record yourself, and see your melody drawn over the model voice, mora by mora.")));

  const sensei = el("section", { class: "welcome-section" },
    head("Sensei, when you want a teacher",
      `A patient AI teacher that knows your level. Free learners get ${plans.free.sensei} replies and one story every day.`),
    el("div", { class: "welcome-grid welcome-grid-3" },
      card(icon("chat"), "Chat", "Ask anything about Japanese. Sensei answers at your level, explains why, and corrects the sentences you write.", false),
      card(icon("talk"), "Talk", `Speak Japanese out loud in ${n.scenes} everyday scenes, from ordering at a café to checking in at a hotel, and hear Sensei answer.`, false),
      card(icon("book"), "Stories", "A new short story each day, written with the words you already know, and questions to check you understood.", false)));

  // Sensei's whiteboard (Plus): the sample boards play right here, without signing in.
  const stage = el("div", { class: "welcome-board-stage" });
  const playSample = (s, play) => {
    whiteboard.player?.dispose();
    const player = whiteboard.player = boardPlayer(s.board, { keys: false });
    stage.replaceChildren(player.node);
    if (play) player.play(); else player.showAll();
  };
  const chips = boardSampleChips(s => playSample(s, true), "Play a sample:");
  loadBoardSamples().then(samples => {
    if (!stage.childElementCount && samples.length) {
      chips.querySelector(".chip")?.classList.add("active");
      playSample(samples[0], false);
    }
  }, () => board.remove());
  const board = el("section", { class: "welcome-section" },
    head("Sensei's whiteboard", "With Plus, ask a question and Sensei answers on a whiteboard, out loud: "
      + "the sentence written out, particles circled, kanji drawn stroke by stroke, pitch drawn and said."),
    el("div", { class: "welcome-board fade-up" }, chips, stage,
      el("p", { class: "welcome-small" }, "Readings, kanji and pitch come from the app's dictionaries and voice engine; "
        + "the explanations are Sensei's.")));

  // Pricing: the free plan, and Plus by the month or the year.
  let yearly = false;
  const monthsFree = Math.round(12 - price.year / price.month);
  const amount = el("p", { class: "price" });
  const per = el("p", { class: "price-sub" });
  const period = el("div", { class: "segmented", role: "group", "aria-label": "Billing period" });
  const showPrice = () => {
    amount.replaceChildren(el("span", { class: "price-amount" }, money(yearly ? price.year : price.month, price.currency)),
      el("span", { class: "price-per" }, yearly ? " a year" : " a month"));
    per.textContent = yearly ? `${money(price.year / 12, price.currency)} a month, paid once a year`
      : `or ${money(price.year, price.currency)} a year${monthsFree > 0 ? `: ${monthsFree} months free` : ""}`;
    period.querySelectorAll("button").forEach(b => {
      const on = (b.dataset.period === "year") === yearly;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
  };
  period.append(...[["month", "Monthly"], ["year", "Yearly"]].map(([key, label]) =>
    el("button", { type: "button", "data-period": key, onclick: () => { yearly = key === "year"; showPrice(); } }, label)));
  showPrice();
  const list = items => el("ul", { class: "plan-list" }, items.map(item => el("li", {}, item)));
  const pricing = el("section", { class: "welcome-section", id: "pricing" },
    head("Plans", "Start free. Upgrade only if you want more time with Sensei."),
    el("div", { class: "welcome-period fade-up" }, period),
    el("div", { class: "plans fade-up" },
      el("div", { class: "plan" },
        el("p", { class: "upgrade-badge" }, "For everyone"),
        el("h3", {}, "Free"),
        el("p", { class: "price" }, el("span", { class: "price-amount" }, money(0, price.currency)), el("span", { class: "price-per" }, " for good")),
        el("p", { class: "price-sub" }, "No card needed"),
        list([`All ${n.lessons} lessons, reviews, kana, words, kanji, reading, listening, pitch practice and mock tests`,
          `${plans.free.sensei} Sensei replies a day, across chat, Talk and lesson practice`,
          plans.free.story === 1 ? "One new story a day" : `${plans.free.story} new stories a day`,
          "Download or delete your data whenever you like"]),
        startFree()),
      el("div", { class: "plan plan-plus" },
        el("p", { class: "upgrade-badge" }, "Kotozuki Plus"),
        el("h3", {}, "Plus"),
        amount, per,
        list(["Everything in Free",
          `Up to ${plans.plus.sensei} Sensei replies a day, across chat, Talk and lesson practice`,
          `Sensei's whiteboard: up to ${plans.plus.board} answers drawn and spoken a day`,
          "Sensei's own voice: replies read aloud in one natural voice, English and Japanese",
          "Several new stories a day",
          "Cancel whenever you like"]),
        ...(checkout
          ? [startFree("Get Plus"),
            el("p", { class: "plan-note" }, "Sign in first, then choose Plus on your account page. Payments by Polar.")]
          : [el("button", { class: "btn btn-primary", type: "button", disabled: true }, "Plus is coming soon"),
            el("p", { class: "plan-note" }, "Payments open soon. Start free now: your progress stays with you when you upgrade.")]))),
    el("p", { class: "welcome-small fade-up" }, `Plus has a fair-use limit of ${plans.plus.sensei} replies a day. Prices in US dollars.`));

  const faq = (q, ...a) => el("details", { class: "faq" }, el("summary", {}, q), el("p", {}, ...a));
  const questions = el("section", { class: "welcome-section welcome-faq fade-up" },
    head("Questions"),
    faq("Who can use Kotozuki?",
      "Anyone aged 18 or older. ", el("a", { href: "#terms" }, "The terms of use"), " explain the rest in plain words."),
    faq("Do I need to install anything?",
      "No. Kotozuki runs in your browser, on a computer or a phone. Speaking practice works best in Chrome, Edge or Safari."),
    faq("What happens to my data?",
      "Your progress is kept for your account only. From the Account page you can download all of it, or delete your account ",
      "and everything in it, whenever you like. Recordings are used once to understand you and never kept. ",
      el("a", { href: "#privacy" }, "Read the privacy policy"), "."),
    faq("Why is Sensei the paid part?",
      "Each of Sensei's replies is written by an AI model that we pay for. Everything else runs on our own server, so it stays free."),
    faq("Can I run Kotozuki myself?",
      "Yes. Kotozuki is open source (AGPL-3.0). The local edition runs on your own computer, with your own AI key. ",
      el("a", { href: source, target: "_blank", rel: "noopener" }, "See the source code"), "."));

  $("#welcome-body").replaceChildren(study, sensei, board, pricing, questions,
    el("section", { class: "welcome-end fade-up" },
      el("h2", {}, "Ready when you are"),
      el("p", {}, "Sign in with your email and start with today's first lesson."),
      startFree(),
      el("p", { class: "welcome-small" }, "Built on open dictionaries, voices and fonts: ", el("a", { href: "#credits" }, "see the credits"), ".")));
  observeReveals();
}

/* ================= privacy policy and terms (public) ================= */

// app/legal/*.md: headings, paragraphs, "- " lists, tables, **bold** and [links](#credits or https://...).
// Lines are joined into paragraphs; "[TO FILL: ...]" marks details still missing from a draft.
function legalHtml(md) {
  const inline = s => escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[TO FILL:([^\]]*)\]/g, '<mark class="to-fill">[TO FILL:$1]</mark>')
    .replace(/\[([^\]]+)\]\(((?:https:\/\/|#)[^)\s]+)\)/g, (_, label, href) =>
      `<a href="${href}"${href.startsWith("#") ? "" : ' target="_blank" rel="noopener"'}>${label}</a>`);
  return md.trim().split(/\n{2,}/).map(block => {
    const lines = block.split("\n");
    const heading = lines[0].match(/^(#{1,3})\s+(.*)$/);
    if (heading) return `<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`;
    if (lines[0].startsWith("|")) {
      const [head, ...rows] = lines.filter(l => !/^\|[\s|:-]+\|$/.test(l))
        .map(l => l.replace(/^\||\|$/g, "").split("|").map(cell => inline(cell.trim())));
      return `<div class="legal-table"><table><thead><tr>${head.map(c => `<th>${c}</th>`).join("")}</tr></thead>` +
        `<tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-label="${head[i]}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    if (lines[0].startsWith("- ")) {
      const items = [];
      for (const line of lines) {
        if (line.startsWith("- ")) items.push(line.slice(2));
        else items[items.length - 1] += ` ${line.trim()}`;  // a wrapped item
      }
      return `<ul>${items.map(item => `<li>${inline(item)}</li>`).join("")}</ul>`;
    }
    return `<p>${inline(lines.map(l => l.trim()).join(" "))}</p>`;
  }).join("");
}

async function renderLegal(name) {
  const body = $(`#${name}-body`);
  const page = await api.get(`/api/legal/${name}`);
  const other = name === "privacy" ? ["#terms", "Terms of use"] : ["#privacy", "Privacy policy"];
  const text = el("div", { class: "legal-text" });
  text.innerHTML = legalHtml(page.markdown);
  body.replaceChildren(
    page.draft ? el("p", { class: "legal-draft", role: "note" },
      el("strong", {}, "Draft. "), "This text isn't in force yet: the highlighted parts are still to be filled in.") : "",
    text,
    el("p", { class: "legal-other" }, "See also: ", el("a", { href: other[0] }, other[1]), " · ",
      el("a", { href: "#credits" }, "Credits & licences")));
}

/* ================= credits ================= */

async function renderCredits() {
  const body = $("#credits-body");
  const data = await api.get("/api/credits");
  const link = (href, text) => el("a", { href, target: "_blank", rel: "noopener" }, text);
  body.replaceChildren(
    el("h2", {}, "Credits"),
    el("p", { class: "muted credits-intro" }, data.intro, " Licence: ", link(data.licence.url, data.licence.name),
      ". Source code: ", link(data.source, data.source.replace("https://", "")), "."),
    ...data.sections.map(section => el("section", { class: "credits-section" },
      el("h3", {}, section.title),
      section.note ? el("p", { class: "hint" }, section.note) : "",
      section.voices ? el("p", { class: "credits-voices", lang: "ja" }, data.voices.map(v => `VOICEVOX:${v}`).join("、")) : "",
      el("ul", { class: "credits-list" }, section.items.map(item => el("li", {},
        link(item.url, item.name), " ", el("span", { class: "muted" }, `by ${item.by}`), ": ", item.use, ".",
        el("span", { class: "credits-licence" }, item.licence)))))));
}

/* ================= sign-in and account (website only) ================= */

const SIGN_IN_NOTICES = {
  expired: ["bad", "That sign-in link has expired or was already used. Ask for a new one below."],
  ended: ["bad", "Your session has ended. Sign in again to carry on where you left off."],
  out: ["ok", "You're signed out. See you next time!"],
  deleted: ["ok", "Your account and all its data have been deleted. You can start again any time with a new link."],
};

function toast(message) {
  const node = el("div", { class: "toast", role: "status" }, message);
  document.body.append(node);
  setTimeout(() => node.remove(), 6000);
}

const signInHead = (title, text) => el("div", { class: "signin-head" },
  el("img", { class: "signin-logo", src: "/static/logo.svg", alt: "", width: 44, height: 44 }),
  el("h1", { class: "signin-title" }, title),
  text ? el("p", { class: "muted" }, text) : "");

async function renderSignIn(email = "") {
  const body = $("#signin-body");
  const notice = SIGN_IN_NOTICES[account.notice];
  account.notice = null;  // said once: afterwards the visitor's links lead to the landing page again
  const error = el("p", { class: "feedback bad signin-error", role: "alert" });
  const input = el("input", { class: "signin-input", type: "email", name: "email", autocomplete: "email",
    required: true, maxlength: 254, placeholder: "you@example.com", value: email, "aria-label": "Email address" });
  const submit = el("button", { class: "btn btn-primary", type: "submit" }, el("span", { class: "arrow" }, "Email me a link"));
  const form = el("form", { class: "signin-form", onsubmit: async e => {
    e.preventDefault();
    submit.disabled = true;
    error.textContent = "";
    try {
      const address = input.value.trim();
      const sent = await api.post("/api/auth/request", { email: address });
      showLinkSent(address, sent.link, sent.code);
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
      input.focus();
    }
  } }, input, submit);
  body.replaceChildren(
    signInHead("Sign in to Kotozuki",
      "Enter your email and we'll send you a link. No password to remember: the first link also creates your account."),
    notice ? el("p", { class: `signin-notice ${notice[0]}`, role: "status" }, notice[1]) : "",
    form, error,
    el("p", { class: "signin-terms" }, "By continuing, you confirm you're 18 or older and agree to the ",
      el("a", { href: "#terms" }, "terms of use"), " and the ", el("a", { href: "#privacy" }, "privacy policy"), "."),
    el("p", { class: "hint" }, "Your progress is saved to your account, so you can carry on from any device. ",
      el("a", { href: "#welcome" }, "What's in Kotozuki?")));
  input.focus();
}

function showLinkSent(email, testLink, testCode) {
  const body = $("#signin-body");
  const status = el("p", { class: "muted signin-status", role: "status" });
  const again = el("button", { class: "btn", type: "button" });
  let wait = 0;
  const showWait = () => {
    again.disabled = wait > 0;
    again.textContent = wait > 0 ? `Send another link (${wait}s)` : "Send another link";
  };
  const timer = setInterval(() => { if (wait > 0) { wait--; showWait(); } }, 1000);
  // Opening the link in another tab of this browser signs this tab in too: carry on here when it does.
  const poll = setInterval(async () => {
    try {
      const info = await api.get("/api/app");
      if (info.signed_in) { stop(); signedIn(info.email); }
    } catch { /* keep waiting */ }
  }, 3000);
  const stop = () => { clearInterval(timer); clearInterval(poll); };
  onCleanup(stop);

  again.addEventListener("click", async () => {
    wait = 30;
    showWait();
    try {
      const sent = await api.post("/api/auth/request", { email });
      status.textContent = "Another link is on its way. Use the newest one (its code too).";
      if (sent.link) { testBox.hidden = false; testBox.replaceChildren(testLinkButton(sent.link), testCodeNote(sent.code)); }
    } catch (err) { status.textContent = err.message; }
  });
  // run-website.bat only: no email is sent on this computer, so the link is right here.
  const testLinkButton = link => el("a", { class: "btn btn-primary", href: link }, el("span", { class: "arrow" }, "Open the sign-in link"));
  // The email's code: an installed app on an iPhone keeps its own cookies, so the link (which
  // opens in Safari) signs Safari in, not the app.
  const codeInput = el("input", { class: "signin-input signin-code", type: "text", inputmode: "numeric",
    autocomplete: "one-time-code", maxlength: 7, placeholder: "123 456", "aria-label": "The 6-digit code from the email" });
  const codeButton = el("button", { class: "btn", type: "submit" }, "Sign in with the code");
  const codeError = el("p", { class: "feedback bad signin-error", role: "alert" });
  const codeForm = el("form", { class: "signin-code-form", onsubmit: async e => {
    e.preventDefault();
    codeButton.disabled = true;
    codeError.textContent = "";
    try {
      await api.post("/api/auth/code", { email, code: codeInput.value });
      stop();
      location.replace("/?signin=done");  // as after the link: the notice, and where they were going
    } catch (err) {
      codeError.textContent = err.message;
      codeButton.disabled = false;
      codeInput.focus();
    }
  } }, el("label", { class: "signin-code-label" }, "Or type the 6-digit code from the email", codeInput), codeButton);
  const testCodeNote = code => el("p", { class: "muted" }, "Its code: ", el("strong", {}, code));
  const testBox = el("div", { class: "signin-test", hidden: !testLink },
    el("p", {}, el("strong", {}, "Testing on this computer: "), "no email is sent, so here is the link."),
    testLink ? testLinkButton(testLink) : "", testLink ? testCodeNote(testCode) : "");
  body.replaceChildren(
    signInHead("Check your email"),
    testBox,
    el("p", {}, "We sent a sign-in link to ", el("strong", {}, email), ". It works once, for the next 15 minutes."),
    el("p", { class: "muted" }, "Open it on this device or another one. If you open it in this browser, this page carries on by itself."),
    codeForm, codeError,
    el("div", { class: "btn-row" }, again,
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => { stop(); renderSignIn(email); } }, "Use a different email")),
    status,
    el("p", { class: "hint" }, "Nothing after a few minutes? Check your spam folder and the spelling of the address."));
  wait = 30;
  showWait();
}

function signedIn(email) {
  Object.assign(account, { signedIn: true, email, notice: null });
  renderAccount();
  toast(`Signed in as ${email}`);
  route();
}

function sessionEnded() {
  if (!account.signedIn) return;
  Object.assign(account, { signedIn: false, email: null, notice: "ended" });
  renderAccount();
  route();
}

async function signOut() {
  try { await api.post("/api/auth/logout"); } catch { /* signed out below either way */ }
  // A fresh page, so nothing of the learner's stays in memory on a shared computer.
  location.replace("/?signin=out");
}

function closeAccountMenu(focusButton = false) {
  const menu = $("#account-menu");
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  const button = $("#account .account-button");
  button.setAttribute("aria-expanded", "false");
  if (focusButton) button.focus();
}

// The header shows who is signed in (so a learner notices a wrong account) and the way out.
function renderAccount() {
  const slot = $("#account");
  slot.hidden = !account.website;
  if (!account.website) return;
  if (!account.signedIn) {
    slot.replaceChildren(el("a", { class: "btn btn-primary account-signin", href: "#signin" }, "Sign in"));
    return;
  }
  const menu = el("div", { class: "account-menu", id: "account-menu", hidden: true },
    el("p", { class: "account-label" }, "Signed in as"),
    el("p", { class: "account-email" }, account.email),
    account.plan ? el("p", { class: `account-plan plan-${account.plan}` }, account.plan === "plus" ? "Plus" : "Free plan") : "",
    el("a", { class: "btn account-page-link", href: "#account", onclick: () => closeAccountMenu() }, "Account & data"),
    el("button", { class: "btn account-signout", type: "button", onclick: signOut }, "Sign out"));
  const button = el("button", { class: "account-button", type: "button", title: account.email,
    "aria-label": `Account: ${account.email}`, "aria-haspopup": "true", "aria-expanded": "false",
    "aria-controls": "account-menu", onclick: () => {
      if (!menu.hidden) return closeAccountMenu();
      menu.hidden = false;
      button.setAttribute("aria-expanded", "true");
      menu.querySelector("button").focus();
    } }, (account.email || "?")[0].toUpperCase());
  slot.replaceChildren(button, menu);
}

document.addEventListener("click", e => { if (!e.target.closest("#account")) closeAccountMenu(); });

/* ================= website plans: free / plus (app/membership.py) ================= */

// Sent with a refusal that Plus would have allowed (app/usage.py).
const UPGRADE_HEADER = "X-Kotozuki-Upgrade";
// Today's AI allowance on the website: {plan, sensei, story, tokens, resets_in, plans}; null locally.
const allowance = { now: null, resetsAt: 0 };

async function refreshAllowance() {
  if (!account.website || !account.signedIn) return null;
  try {
    allowance.now = await api.get("/api/account/allowance");
    allowance.resetsAt = Date.now() / 1000 + allowance.now.resets_in;
    if (account.plan !== allowance.now.plan) { account.plan = allowance.now.plan; renderAccount(); }
  } catch { /* keep the last one; the server checks every AI call anyway */ }
  return allowance.now;
}

function untilReset() {
  const s = Math.max(60, allowance.resetsAt - Date.now() / 1000);
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

// A message when today's allowance for `cap` is used up, or "" while some is left.
function allowanceUsedUp(cap) {
  const a = allowance.now;
  if (!a || a[cap].used < a[cap].limit) return "";
  if (a.plan === "plus") return `You've reached today's fair-use limit. It starts again in ${untilReset()}.`;
  return cap === "story"
    ? `You've had today's free story. The next one comes in ${untilReset()}.`
    : `You've used today's ${a[cap].limit} free Sensei replies. They come back in ${untilReset()}.`;
}

// The small line under Sensei, Talk and stories: what's left today on the free plan.
function showAllowance(slot, cap) {
  const a = allowance.now;
  if (!slot) return;
  const usedUp = allowanceUsedUp(cap);
  slot.hidden = !a || (a.plan === "plus" && !usedUp);
  if (slot.hidden) return;
  const left = a[cap].limit - a[cap].used;
  const text = usedUp || (cap === "story"
    ? "Free plan: one story a day."
    : `Free plan: ${left} of ${a[cap].limit} Sensei replies left today.`);
  slot.classList.toggle("used-up", Boolean(usedUp));
  slot.replaceChildren(text, a.plan === "plus" ? "" : el("a", { href: "#account" }, " What's in Plus?"));
}

function plusFeatures() {
  const plus = allowance.now?.plans?.plus || { sensei: 100, board: 20 };
  return el("ul", { class: "upgrade-list" },
    el("li", {}, `Up to ${plus.sensei} Sensei replies a day, across chat, Talk and lesson practice`),
    el("li", {}, `Sensei's whiteboard: up to ${plus.board} answers drawn and spoken a day`),
    el("li", {}, "Sensei's own voice: replies read aloud in one natural voice, English and Japanese"),
    el("li", {}, "More stories: Sensei can write several a day"),
    el("li", {}, "Everything else stays free: lessons, reviews, kana, kanji, reading, listening and mock tests"));
}

// Polar's payment page for Plus (app/billing.py); it comes back to /?checkout=...#account.
async function startCheckout(period, button) {
  const buttons = [...button.parentElement.querySelectorAll("button")];
  buttons.forEach(b => { b.disabled = true; });
  const note = button.closest(".upgrade-card")?.querySelector(".upgrade-error");
  try {
    const { url } = await api.post("/api/billing/checkout", { period });
    location.assign(url);
  } catch (err) {
    buttons.forEach(b => { b.disabled = false; });
    if (note) note.textContent = err.message; else showError(err);
  }
}

// Shown when the free plan's daily taste runs out (message from the server), and on the account page.
function upgradeCard(message) {
  const price = allowance.now?.prices?.plus;
  const open = Boolean(allowance.now?.checkout && price);
  const monthsFree = price ? Math.round(12 - price.year / price.month) : 0;
  const buy = (period, label, primary) => el("button", { class: `btn${primary ? " btn-primary" : ""}`, type: "button",
    onclick: e => startCheckout(period, e.currentTarget) }, label);
  return el("div", { class: "upgrade-card", role: "status" },
    el("p", { class: "upgrade-badge" }, "Kotozuki Plus"),
    el("h3", {}, "Keep learning with Sensei"),
    message ? el("p", { class: "upgrade-why" }, message) : "",
    price ? el("p", { class: "upgrade-price" }, `${money(price.month, price.currency)} a month, or ${money(price.year, price.currency)} a year`) : "",
    plusFeatures(),
    open
      ? el("div", { class: "btn-row upgrade-buttons" },
        buy("month", `Monthly, ${money(price.month, price.currency)}`, true),
        buy("year", `Yearly, ${money(price.year, price.currency)}${monthsFree > 0 ? ` (${monthsFree} months free)` : ""}`, false))
      : el("button", { class: "btn btn-primary", type: "button", disabled: true }, "Plus is coming soon"),
    open ? el("p", { class: "feedback bad upgrade-error", role: "alert" }) : "",
    el("p", { class: "muted upgrade-note" }, open
      ? "Payment by Polar, which also handles tax and receipts. Cancel whenever you like: Plus stays until the end of the period you paid for."
      : "Payments aren't open yet. Until then, your free replies and story come back every day."));
}

// The subscription on the account page: when it renews or ends, and Polar's page to manage it.
function subscriptionFacts(paid, given) {
  if (!paid && given !== "plus") return "";
  const day = t => new Date(t * 1000).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  const every = paid?.period === "year" ? "yearly" : "monthly";
  let text;
  if (given === "plus" && !paid?.access) text = "You have Plus as a gift from us: nothing to pay.";
  else if (paid.status === "past_due") text = "Your last payment didn't go through. Polar will try again; you can update your card on the subscription page.";
  else if (paid.access && paid.renews) text = `Plus, ${every}. It renews on ${day(paid.period_end)}.`;
  else if (paid.access) text = `Plus until ${day(paid.ends_at || paid.period_end)}. You cancelled it, so it won't renew; you can renew it on the subscription page.`;
  else text = "Your Plus subscription has ended. You can subscribe again whenever you like.";
  const manage = el("button", { class: "btn", type: "button" }, "Manage subscription");
  manage.addEventListener("click", async () => {
    manage.disabled = true;
    try { location.assign((await api.post("/api/billing/portal")).url); }
    catch (err) { manage.disabled = false; showError(err); }
  });
  return el("div", {},
    el("p", {}, text),
    paid ? el("div", { class: "btn-row account-actions" }, manage) : "",
    paid ? el("p", { class: "muted" }, "Cancel, renew, change your card or download receipts on Polar's subscription page.") : "");
}

function planSection(info) {
  const a = allowance.now;
  if (!a) return "";
  const plus = a.plan === "plus";
  const used = cap => `${a[cap].used} of ${a[cap].limit}`;
  return el("section", { class: "account-section" },
    el("h3", {}, "Your plan"),
    el("dl", { class: "account-facts" },
      el("dt", {}, "Plan"), el("dd", {}, plus ? "Plus" : "Free"),
      el("dt", {}, "Sensei replies today"), el("dd", {}, used("sensei")),
      el("dt", {}, plus ? "Story calls today" : "Stories today"), el("dd", {}, used("story"))),
    subscriptionFacts(info?.subscription, info?.given_plan),
    el("p", { class: "muted" }, `Daily allowances start again at midnight UTC, in ${untilReset()}. `,
      "Deleting your account doesn't reset them."),
    plus ? "" : upgradeCard());
}

// The account page (website only): download the data, other devices, delete the account.
// Installing Kotozuki as an app (manifest.webmanifest). Chrome, Edge and Android offer it with
// beforeinstallprompt, kept here for the account page's button; iPhones and iPads only through
// Safari's Share menu.
let installPrompt = null;
addEventListener("beforeinstallprompt", e => { installPrompt = e; });
addEventListener("appinstalled", () => {
  installPrompt = null;
  toast("Kotozuki is installed: open it from your home screen or your apps.");
  if (location.hash === "#account") route();
});

const runningInstalled = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const appleMobile = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function installSection() {
  let text, action = "";
  if (runningInstalled()) {
    text = "You're using the Kotozuki app. It's the same account and progress as on the website.";
  } else if (installPrompt) {
    text = "Add Kotozuki to your home screen or your computer's apps. It opens in its own window, like any app.";
    action = el("button", { class: "btn btn-primary", type: "button", onclick: async e => {
      e.currentTarget.disabled = true;
      const prompt = installPrompt;
      installPrompt = null;  // a prompt can be shown once
      await prompt.prompt();
      if ((await prompt.userChoice).outcome !== "accepted") route();
    } }, el("span", { class: "arrow" }, "Install the app"));
  } else if (appleMobile()) {
    text = "On iPhone or iPad: open Kotozuki in Safari, tap Share, then Add to Home Screen. In the app, sign in with the 6-digit code from the email.";
  } else {
    text = "Browsers that can install websites as apps (Chrome, Edge, Safari on Mac, and most phone browsers) have it in their menu: Install, or Add to Home Screen.";
  }
  return el("section", { class: "account-section" },
    el("h3", {}, "The app"),
    el("p", { class: "muted" }, text),
    action ? el("div", { class: "btn-row account-actions" }, action) : "");
}

async function renderAccountPage() {
  const body = $("#account-body");
  const [info] = await Promise.all([api.get("/api/account"), refreshAllowance()]);
  const since = new Date(info.created_at * 1000).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

  const devicesNote = el("p", { class: "muted" });
  const othersBtn = el("button", { class: "btn", type: "button" }, "Sign out other devices");
  const showDevices = n => {
    devicesNote.textContent = n === 0 ? "You're only signed in here."
      : `You're also signed in on ${n} other device${n > 1 ? "s" : ""} or browser${n > 1 ? "s" : ""}.`;
    othersBtn.disabled = n === 0;
  };
  othersBtn.addEventListener("click", async () => {
    othersBtn.disabled = true;
    try {
      const { ended } = await api.post("/api/account/sign-out-others");
      showDevices(0);
      toast(ended ? `Signed out of ${ended} other device${ended > 1 ? "s" : ""}.` : "No other devices were signed in.");
    } catch (err) { othersBtn.disabled = false; showError(err); }
  });
  showDevices(info.other_sessions);

  const confirmInput = el("input", { class: "signin-input", type: "email", autocomplete: "off", spellcheck: "false",
    placeholder: info.email, "aria-label": "Type your email address to confirm" });
  const deleteBtn = el("button", { class: "btn btn-danger", type: "button", disabled: true }, "Delete my account");
  const deleteError = el("p", { class: "feedback bad signin-error", role: "alert" });
  confirmInput.addEventListener("input", () => {
    deleteBtn.disabled = confirmInput.value.trim().toLowerCase() !== info.email.toLowerCase();
  });
  deleteBtn.addEventListener("click", async () => {
    deleteBtn.disabled = true;
    deleteError.textContent = "";
    try {
      await api.post("/api/account/delete", { email: confirmInput.value.trim() });
      location.replace("/?signin=deleted");  // a fresh page: nothing of the account stays in memory
    } catch (err) {
      deleteError.textContent = err.message;
      deleteBtn.disabled = false;
    }
  });

  body.replaceChildren(
    el("div", { class: "panel-head" }, el("h2", {}, "Your account")),
    el("dl", { class: "account-facts" },
      el("dt", {}, "Email"), el("dd", {}, info.email),
      el("dt", {}, "Member since"), el("dd", {}, since)),
    planSection(info),
    el("section", { class: "account-section" },
      el("h3", {}, "Your data"),
      el("p", { class: "muted" }, `All your progress, saved words, chats and stories are in one file (${fileSize(info.data_size)}). `,
        "Download a copy whenever you like. It's an SQLite database, the same kind the free local Kotozuki app uses, ",
        "so you can also open it there with Restore from a file. ",
        el("a", { href: "#privacy" }, "What we keep and why"), "."),
      el("div", { class: "btn-row account-actions" },
        el("a", { class: "btn btn-primary", href: "/api/backup/download", download: "" },
          el("span", { class: "arrow" }, "Download my data")))),
    el("section", { class: "account-section" },
      el("h3", {}, "Devices"),
      devicesNote,
      el("div", { class: "btn-row account-actions" }, othersBtn)),
    installSection(),
    el("section", { class: "account-section account-danger" },
      el("h3", {}, "Delete my account"),
      el("p", { class: "muted" }, "This deletes your account and all its data for good: progress, reviews, saved words, ",
        "chats and stories. You'll be signed out on every device. It can't be undone, so download your data first if ",
        "you might want it.", info.subscription?.access ? " Your Plus subscription ends straight away and isn't charged again." : ""),
      el("label", { class: "account-confirm" }, el("span", {}, "Type ", el("strong", {}, info.email), " to confirm"), confirmInput),
      deleteError,
      el("div", { class: "btn-row account-actions" }, deleteBtn)),
  );
}
document.addEventListener("keydown", e => { if (e.key === "Escape") closeAccountMenu(true); });

// After paying: Polar tells the server within seconds (its webhook); until then, keep asking.
async function waitForPlus() {
  if (account.plan === "plus") return toast("Thank you! You have Plus.");
  toast("Thank you! Plus turns on as soon as Polar confirms the payment.");
  for (let i = 0; i < 30; i++) {
    await new Promise(done => setTimeout(done, 2000));  // not later(): it must outlast a change of view
    if ((await refreshAllowance())?.plan === "plus") {
      toast("Plus is on. Enjoy Sensei!");
      if (location.hash === "#account") route();
      return;
    }
  }
  toast("The payment hasn't reached us yet. Plus turns on by itself when it does; if not, write to us.");
}

/* ================= boot ================= */

async function boot() {
  try {
    const info = await api.get("/api/app");
    Object.assign(account, { website: info.edition === "website", signedIn: info.signed_in, email: info.email,
      plan: info.plan });
  } catch { /* no answer: carry on as the local app */ }
  // Set by the sign-in link (?signin=done or expired) and by signing out (?signin=out), and by
  // Polar's checkout coming back (?checkout=<its id>).
  const query = new URLSearchParams(location.search);
  const signin = query.get("signin"), paid = query.get("checkout");
  if (signin || paid) history.replaceState(null, "", location.pathname + location.hash);
  if (paid && account.website && account.signedIn) waitForPlus();
  if (account.website) {
    if (signin === "done" && account.signedIn) {
      toast(`Signed in as ${account.email}`);
      const wanted = prefs.get("after-signin", null);
      if (wanted && Date.now() - wanted.at < 3600e3 && !location.hash) history.replaceState(null, "", "/" + wanted.hash);
    }
    if (account.signedIn) prefs.set("after-signin", null);
    if (!account.signedIn && SIGN_IN_NOTICES[signin]) account.notice = signin;
    $(".hero-text").replaceChildren("Lessons, reviews and a ", el("span", { class: "underline" }, "patient"),
      " sensei, wherever you study.");
  }
  renderAccount();
  window.addEventListener("hashchange", route);
  syncToggles();
  route();
  document.body.classList.remove("booting");
  // The website's offline page (sw.js). The local app runs on this computer: nothing to cover.
  if (account.website && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(err => console.warn("No offline page:", err));
  }
}

boot();
