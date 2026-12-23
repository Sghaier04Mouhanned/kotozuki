"use strict";

// Kotozuki's page, part 11 of 13: Sensei's whiteboard. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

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
// abort: the AbortController of the board being asked for, for its Stop button.
const whiteboard = { question: "", result: null, error: null, pending: null, player: null, abort: null };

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

// Animates a pitch chart (practice.js, pitchChart): the melody line and its dots from left to right, then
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
  const waiting = (text, stop = null) => emptyBoard(el("div", { class: "board-waiting" },
    el("span", { class: "spinner", "aria-hidden": "true" }), text, stop ? stopButton(stop) : ""));
  const welcome = () => emptyBoard(el("div", { class: "board-welcome" },
    el("p", { class: "board-hello" }, locked ? "Watch a sample board, or take the pen." : "Ask me anything, and I'll answer on the board."),
    locked ? "" : el("div", { class: "board-examples" }, BOARD_EXAMPLES.map(q =>
      el("button", { class: "chip", type: "button", lang: "en", onclick: () => ask(q) }, q)))));

  // The request outlives the page: a learner who looks elsewhere meanwhile finds the board on return.
  async function shown(text) {
    waiting(text, () => whiteboard.abort?.abort());
    send.disabled = true;
    await whiteboard.pending;
    if (!frame.isConnected) return;
    send.disabled = false;
    showAllowance(allowanceLine, "sensei");
    const err = whiteboard.error;
    if (!err) return showResult(true);
    if (err.signedOut) return welcome();
    if (err.name === "AbortError") { welcome(); input.focus(); return; }  // stopped: the question stays in the box
    emptyBoard(err.upgrade ? upgradeCard(err.message)
      : el("div", { class: "board-waiting" }, el("p", {}, err.message, " ", el("a", { href: "#tutor" }, "Ask in the chat instead"))));
  }

  const ask = question => {
    if (whiteboard.pending || !question.trim()) return;
    whiteboard.player?.dispose();
    whiteboard.question = question;
    input.value = question;
    whiteboard.abort = new AbortController();
    whiteboard.pending = api.post("/api/board", { question }, { signal: whiteboard.abort.signal })
      .then(r => { whiteboard.result = { ...r, asked: true }; whiteboard.error = null; },
        err => { whiteboard.result = null; whiteboard.error = err; })
      .then(refreshAllowance)
      .finally(() => { whiteboard.pending = null; whiteboard.abort = null; });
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
