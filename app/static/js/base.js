"use strict";

// Kotozuki's page, part 1 of 13: helpers, speech and the microphone. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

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
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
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

// A page's heading: the Japanese name above it, the title, and a line under it.
function pageHead(jp, title, sub) {
  return el("header", { class: "page-head" },
    el("span", { lang: "ja", class: "page-kicker" }, jp),
    el("h1", {}, title),
    sub ? el("p", { class: "muted" }, sub) : "");
}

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

/* ================= motion ================= */

// Short, quiet movement with the browser's own Web Animations: opacity and transforms, played once.
// When the system asks for reduced motion, things fade in place instead of moving.
const EASE = "cubic-bezier(.2,.7,.2,1)";
const motionOK = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
const stillness = { finished: Promise.resolve(), cancel() {} };

function anim(node, frames, { duration = 240, delay = 0, easing = EASE, fill = "backwards" } = {}) {
  if (!node?.animate) return stillness;
  const a = node.animate(frames, { duration, delay, easing, fill });
  a.finished.catch(() => {});  // cancelled: nothing to do
  return a;
}

// Something new comes up: it rises into place.
function rise(node, delay = 0) {
  return motionOK()
    ? anim(node, [{ opacity: 0, transform: "translateY(14px) scale(.985)" }, { opacity: 1, transform: "none" }], { duration: 280, delay })
    : anim(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay });
}

// A card that has been answered leaves sideways: left (dir -1) when missed, right (1) otherwise.
function slideAway(node, dir) {
  const a = motionOK()
    ? anim(node, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${dir * 48}px) rotate(${dir * 2}deg)` }],
        { duration: 200, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" })
    : anim(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
  return a.finished.catch(() => {});
}

// A box opens to its new height (from `from` pixels) while its content fades in.
function unfold(node, from = 0) {
  const to = node.offsetHeight;
  if (!to) return;
  if (!motionOK()) return anim(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  node.style.overflow = "hidden";
  anim(node, [{ height: `${from}px`, opacity: 0 }, { height: `${to}px`, opacity: 1 }], { duration: 280 })
    .finished.then(() => { node.style.overflow = ""; });
}

// Replace what a box shows (an answer for its "Show answer" button) and unfold it.
function revealWith(box, ...children) {
  const from = box.offsetHeight;
  box.replaceChildren(...children);
  unfold(box, from);
}

// A row being removed folds shut; the promise settles when it has.
function foldAway(node) {
  if (!node) return Promise.resolve();
  const h = node.offsetHeight;
  const a = motionOK()
    ? anim(node, [{ height: `${h}px`, opacity: 1 }, { height: `${h}px`, opacity: 0, offset: .4 },
        { height: "0px", opacity: 0, paddingTop: "0px", paddingBottom: "0px", marginTop: "0px", marginBottom: "0px", borderWidth: "0px" }],
        { duration: 340, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" })
    : anim(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
  node.style.overflow = "hidden";
  return a.finished.catch(() => {});
}

// Calls step(e) every frame for `ms`, e easing out from 0 to 1 (at once with reduced motion).
function tween(ms, step) {
  if (!(ms > 0) || !motionOK()) { step(1); return; }
  const start = performance.now();
  const frame = now => {
    const p = Math.min(1, (now - start) / ms);
    step(1 - Math.pow(1 - p, 3));
    if (p < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// A number counts up to its value.
function countUp(node, to, { from = 0, suffix = "", ms = 700 } = {}) {
  if (!node) return;
  tween(ms, e => { node.textContent = `${Math.round(from + (to - from) * e)}${suffix}`; });
}

// A right answer gets a teacher's red seal, 良 ("good"), stamped at the corner of what was typed.
function stampSeal(field) {
  field.parentElement?.querySelector(".seal-stamp")?.remove();
  const seal = el("span", { class: "seal-stamp", lang: "ja", "aria-hidden": "true" }, "良");
  seal.style.left = `${field.offsetLeft + field.offsetWidth - 26}px`;
  seal.style.top = `${field.offsetTop - 20}px`;
  field.after(seal);
  stamp(seal);
}

// A seal pressed down onto the page: it comes from above, lands a little crooked and settles.
function stamp(node, delay = 0) {
  if (!motionOK()) return anim(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay });
  return anim(node, [
    { opacity: 0, transform: "rotate(-14deg) scale(1.7)" },
    { opacity: 1, transform: "rotate(-8deg) scale(.9)", offset: .7 },
    { opacity: 1, transform: "rotate(-8deg) scale(1)" }], { duration: 320, delay, easing: "cubic-bezier(.3,.1,.3,1)" });
}

// A small red seal on finished work, e.g. 済 ("done"); stamped when `fresh`.
function sealMark(char, label, fresh = false) {
  const seal = el("span", { class: "seal-mark", lang: "ja", role: "img", "aria-label": label, title: label }, char);
  if (fresh) stamp(seal, 250);
  return seal;
}

// Which of `ids` are new since this browser last looked within `scope` (a day, say): none the
// first time it ever looks, all of them when the scope has changed. Remembers them all.
function newSince(key, ids, scope = "") {
  const seen = prefs.get(key, null);
  prefs.set(key, { scope, ids });
  if (!seen) return new Set();
  const before = seen.scope === scope ? seen.ids || [] : [];
  return new Set(ids.filter(id => !before.includes(id)));
}

// A word just saved flies along an arc into the Notebook (the sidebar's or the bottom bar's link),
// which nods as it lands.
function flyToNotebook(from, text) {
  const target = document.querySelector('.side-nav a[data-section="notebook"]');
  if (!target?.offsetWidth) return;
  const nod = () => anim(target.querySelector("svg"), motionOK()
    ? [{ transform: "none" }, { transform: "translateY(-3px) scale(1.18)" }, { transform: "none" }]
    : [{ opacity: .4 }, { opacity: 1 }], { duration: 360 });
  if (!motionOK()) return nod();
  const a = from.getBoundingClientRect(), b = target.getBoundingClientRect();
  const x = a.left + a.width / 2, y = a.top + a.height / 2;
  const dx = b.left + b.width / 2 - x, dy = b.top + b.height / 2 - y;
  const word = el("span", { class: "fly-word", lang: "ja", "aria-hidden": "true", style: `left:${x}px;top:${y}px` }, text);
  document.body.append(word);
  anim(word, [
    { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
    { transform: `translate(calc(-50% + ${dx * .45}px), calc(-50% + ${dy * .45 - 70}px)) scale(.9)`, opacity: 1, offset: .5 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.35)`, opacity: .15 }],
    { duration: 700, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" }).finished.then(() => { word.remove(); nod(); });
}

// A hanamaru (花丸), the flower a Japanese teacher draws round perfect work: a spiral, then a ring of
// petals, drawn in red pen round `host`.
function hanamaruOn(host) {
  const pts = [], c = 32, turns = Math.PI * 2 * 2.3;
  for (let a = 0; a <= turns; a += 0.12) { const r = 2 + a * 1.25; pts.push([c + r * Math.cos(a - 1.2), c + r * Math.sin(a - 1.2)]); }
  for (let a = 0; a <= Math.PI * 2 + 0.3; a += 0.05) {
    const r = 21 + 5 * Math.abs(Math.sin(a * 4));
    pts.push([c + r * Math.cos(a + turns - 1.2), c + r * Math.sin(a + turns - 1.2)]);
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "hanamaru");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<path pathLength="1" d="M${pts.map(p => p.map(n => n.toFixed(1)).join(" ")).join(" L")}"/>`;
  host.classList.add("has-hanamaru");
  host.append(svg);
  const path = svg.firstChild;
  if (!motionOK()) return anim(svg, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  anim(path, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, delay: 250, easing: "cubic-bezier(.45,.05,.35,1)" });
}

// A few cherry petals drift down over `host` once (none with reduced motion).
function petalsOn(host, count = 8) {
  if (!motionOK()) return;
  const layer = el("div", { class: "petals", "aria-hidden": "true" });
  host.append(layer);
  const w = layer.clientWidth, h = layer.clientHeight;
  const falling = Array.from({ length: count }, (_, i) => {
    const petal = el("i", { class: "petal", style: `left:${8 + Math.random() * Math.max(0, w - 30)}px` });
    layer.append(petal);
    const drift = (Math.random() - .5) * 90, turn = 180 + Math.random() * 240;
    return anim(petal, [{ opacity: 0, transform: "translate(0, 0) rotate(0deg)" }, { opacity: .9, offset: .15 },
      { opacity: 0, transform: `translate(${drift}px, ${h + 20}px) rotate(${turn}deg)` }],
      { duration: 2400 + Math.random() * 900, delay: i * 140, easing: "cubic-bezier(.3,.2,.6,1)", fill: "both" }).finished;
  });
  Promise.all(falling).then(() => layer.remove());
}

// The Stop button of something Sensei is writing (a reply, a board, a story).
const stopButton = (onclick, label = "Stop") => el("button", { class: "btn btn-stop", type: "button", onclick,
  title: "Stop Sensei: nothing more is written" }, icon("stop"), label);

// While something is being said, rings spread from its play button like ripples on a pond;
// they stop with the voice (`playing`, a promise from speak()). Gives `playing` back.
function ripplesWhile(button, playing) {
  if (!button?.isConnected || !motionOK()) return playing;
  button.ripplesFor = playing;  // pressed again while it plays: the rings go on for the new sound
  if (!button.querySelector(".ripple")) {
    button.classList.add("rippling");
    [0, 1, 2].forEach(i => {
      const ring = el("span", { class: "ripple", "aria-hidden": "true" });
      button.append(ring);
      ring.animate([{ transform: "scale(1)", opacity: .55 }, { transform: "scale(1.9)", opacity: 0 }],
        { duration: 1500, delay: i * 500, iterations: Infinity, easing: "ease-out" });
    });
  }
  Promise.race([Promise.resolve(playing), new Promise(r => setTimeout(r, 20000))]).finally(() => {
    if (button.ripplesFor !== playing) return;
    button.querySelectorAll(".ripple").forEach(r => r.remove());
    button.classList.remove("rippling");
  });
  return playing;
}

// Words just streamed into `box` come out of a soft blur, like ink settling into paper. `fresh`
// lists the newest pieces ({n: characters, at: arrival time}); drawn again with the next piece,
// each keeps its place in the fade (a negative animation delay). Pieces done fading are dropped.
const INK_MS = 520;
function inkWords(box, fresh) {
  const now = performance.now();
  while (fresh.length && now - fresh[0].at > INK_MS) fresh.shift();
  if (!fresh.length || !motionOK()) return;
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  let ni = nodes.length - 1;
  for (let i = fresh.length - 1; i >= 0 && ni >= 0; i--) {
    let left = fresh[i].n;
    while (left > 0 && ni >= 0) {
      const node = nodes[ni];
      const take = Math.min(left, node.data.length);
      const piece = take === node.data.length ? node : node.splitText(node.data.length - take);
      const span = el("span", { class: "ink-in", style: `animation-delay:${Math.round(fresh[i].at - now)}ms` });
      piece.replaceWith(span);
      span.append(piece);
      left -= take;
      if (piece === node) ni--;
    }
  }
}

// A score drawn as an ensō (円相), the circle a calligrapher paints in one stroke, as far round
// as the score goes, with the number in it; `sealChar` (合格 for a pass) is stamped when it's done.
function ensoScore(score, max, caption, sealChar = null) {
  const c = 70, turn = Math.max(0.02, Math.min(1, score / max)) * Math.PI * 2;
  const path = (wobble, phase) => {
    const pts = [];
    for (let a = 0; a <= turn; a += 0.04) {
      const r = 56 + wobble * Math.sin(a * 3 + phase) + wobble * .6 * Math.sin(a * 7);
      pts.push([c + r * Math.sin(a), c - r * Math.cos(a)]);
    }
    return "M" + pts.map(p => p.map(n => n.toFixed(1)).join(" ")).join(" L");
  };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 140 140");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<circle class="enso-track" cx="${c}" cy="${c}" r="56"/>`
    + `<path class="enso" pathLength="1" stroke-width="8" d="${path(1.4, 0)}"/>`
    + `<path class="enso" pathLength="1" stroke-width="2.5" opacity=".45" d="${path(2.2, 1.3)}"/>`;
  const number = el("b", {}, String(score));
  const seal = sealChar ? el("span", { class: "seal-mark enso-seal", lang: "ja" }, sealChar) : null;
  const node = el("div", { class: "enso-score", role: "img", "aria-label": `${score} of ${max}${sealChar ? ", passed" : ""}` },
    svg, el("div", { class: "enso-text", "aria-hidden": "true" }, number, el("span", {}, caption)), seal);
  if (motionOK()) {
    svg.querySelectorAll(".enso").forEach((p, i) => anim(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
      { duration: 1100 + i * 50, delay: 200 + i * 40, easing: "cubic-bezier(.5,.05,.3,1)" }));
    setTimeout(() => countUp(number, score, { ms: 1100 }), 200);
  }
  if (seal) stamp(seal, motionOK() ? 1350 : 0);
  return node;
}

// The start of a review session: a few cards are dealt onto the table in a loose pile, then the
// first one is there to answer.
function dealIn(stage) {
  const host = stage?.parentElement;
  if (!host || !stage.offsetWidth || !motionOK()) return;
  // the pile is laid beside the card (on its parent, which is positioned), so it shows while the card waits
  const layer = el("div", { class: "deal-layer", "aria-hidden": "true",
    style: `left:${stage.offsetLeft}px;top:${stage.offsetTop}px;width:${stage.offsetWidth}px;height:${stage.offsetHeight}px` });
  host.append(layer);
  [-7, 5, -3].forEach((tilt, i) => {
    const card = el("i", { class: "deal-card" });
    layer.append(card);
    anim(card, [{ transform: `translate(${-stage.offsetWidth * .6}px, ${stage.offsetHeight * .5}px) rotate(-28deg)`, opacity: 0 },
      { opacity: 1, offset: .3 }, { transform: `rotate(${tilt}deg)`, opacity: 1, offset: .8 }, { transform: `rotate(${tilt}deg)`, opacity: 0 }],
      { duration: 620, delay: i * 110, easing: "cubic-bezier(.2,.8,.25,1)", fill: "both" });
  });
  stage.getAnimations().forEach(a => a.cancel());  // instead of rising, it lands on the pile
  anim(stage, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 280, delay: 560 });
  setTimeout(() => layer.remove(), 1300);
}

// A grammar card answered right: the answer leaves the box it was typed in and drops into the
// sentence's gap (its "（　）"), which closes around it.
function dropIntoGap(line, input, answer) {
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode()) && !node.data.includes("（　）"));
  if (!node || !answer) return;
  const hole = node.splitText(node.data.indexOf("（　）"));
  hole.splitText(3);
  const gap = el("span", { class: "gap-fill" }, "（　）");
  hole.replaceWith(gap);
  const fill = () => { gap.textContent = answer; gap.classList.add("filled"); };
  if (!motionOK()) { fill(); return anim(gap, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); }
  const a = input.getBoundingClientRect(), g = gap.getBoundingClientRect();
  const x = a.left + a.width / 2, y = a.top + a.height / 2;
  const dx = g.left + g.width / 2 - x, dy = g.top + g.height / 2 - y;
  const chip = el("span", { class: "drop-chip", lang: "ja", "aria-hidden": "true", style: `left:${x}px;top:${y}px` }, answer);
  document.body.append(chip);
  anim(chip, [
    { transform: "translate(-50%, -50%)" },
    { transform: `translate(calc(-50% + ${dx * .5}px), calc(-50% + ${dy * .5 - 46}px)) scale(1.1)`, offset: .45 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`, offset: .82 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 4}px)) scale(1.04, .94)`, offset: .92 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))` }],
    { duration: 620, easing: "cubic-bezier(.4,0,.3,1)", fill: "forwards" }).finished.then(() => {
      chip.remove();
      fill();
      anim(gap, [{ transform: "scale(1.12)" }, { transform: "none" }], { duration: 260 });
    });
}

// Sensei is writing: a brush stroke drawn over and over until the first words arrive.
function writingMark() {
  const mark = el("span", { class: "typing brush", role: "status", "aria-label": "Sensei is writing" });
  mark.innerHTML = '<svg viewBox="0 0 46 18" aria-hidden="true"><path pathLength="1" d="M3 12C9 4 15 4 20 10s13 6 23-5"/></svg>';
  return mark;
}

// The website edition needs a signed-in learner; the local app has no accounts (see boot()).
const account = { website: false, signedIn: true, email: null, plan: null, notice: null };

// Every call to the server goes through here, so an ended session is noticed wherever it happens.
async function apiFetch(path, options) {
  const r = await fetch(path, options);
  if (r.status === 401 && account.website) sessionEnded();
  return r;
}

// signal: an AbortController's, for a request the learner can stop (it then throws an AbortError).
async function request(method, path, body, signal = undefined) {
  const r = await apiFetch(path, body === undefined ? { method, signal } : {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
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
  post: (path, body, { signal } = {}) => request("POST", path, body, signal),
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

// A wait in words, for the grade buttons: "1 min", "10 min", "5 hours", "4 days", "3 months".
function waitText(seconds) {
  const s = Math.max(60, seconds), d = Math.round(s / 86400);
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400 * 0.75) { const h = Math.max(1, Math.round(s / 3600)); return `${h} hour${h === 1 ? "" : "s"}`; }
  if (d < 45) return `${d} day${d === 1 ? "" : "s"}`;
  if (d < 365) return `${Math.round(d / 30)} months`;
  const y = Math.round(d / 365);
  return `${y} year${y === 1 ? "" : "s"}`;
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

// Both say `text` and give a promise settled when the voice stops (finished, cut off or failed).
function browserSpeak(text) {
  if (!jaVoice) return Promise.resolve();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = jaVoice;
  u.lang = "ja-JP";
  u.rate = 0.8;
  const done = new Promise(resolve => { u.onend = u.onerror = () => resolve(); });
  speechSynthesis.speak(u);
  return done;
}

function speak(text) {
  if (!text) return Promise.resolve();
  reading?.stop();  // a reply being read aloud (readAloud)
  currentAudio?.pause();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (!serverVoice() || text.length > 300) return browserSpeak(text);  // unrecorded text falls back below
  const audio = new Audio(`/api/tts?text=${encodeURIComponent(text)}`);
  currentAudio = audio;
  let fellBack = false;
  return new Promise(resolve => {
    const fallback = () => { if (!fellBack) { fellBack = true; browserSpeak(text).then(resolve); } };
    audio.addEventListener("error", fallback);
    audio.addEventListener("ended", () => resolve());
    audio.addEventListener("pause", () => { if (!fellBack) resolve(); });  // another sound took over
    audio.play().catch(fallback);
  });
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
    onclick: e => { e.stopPropagation(); ripplesWhile(e.currentTarget, speak(text)); },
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
