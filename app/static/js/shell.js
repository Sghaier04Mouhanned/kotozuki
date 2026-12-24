"use strict";

// Kotozuki's page, part 2 of 13: routing, the sidebar and the section menus. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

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


let lastHash = null;
let lastView = null;

// The sidebar's highlight glides from one section to the next.
const sideInk = el("span", { class: "side-ink", "aria-hidden": "true" });
$(".side-nav").prepend(sideInk);
$(".side-nav").classList.add("has-ink");
function moveInk() {
  const link = document.querySelector(".side-nav a.active");
  sideInk.hidden = !link?.offsetWidth;
  if (sideInk.hidden) return;
  Object.assign(sideInk.style, { width: `${link.offsetWidth}px`, height: `${link.offsetHeight}px`,
    transform: `translate(${link.offsetLeft}px, ${link.offsetTop}px)` });
  // placed where it starts without gliding there
  if (!sideInk.classList.contains("placed")) requestAnimationFrame(() => sideInk.classList.add("placed"));
}
window.addEventListener("resize", moveInk);
document.fonts?.ready?.then?.(moveInk);

// The sidebar's five sections, and the pages under each.
const SECTIONS = {
  home: "home", progress: "home",
  lessons: "learn", learn: "learn", practice: "learn", words: "learn", kanji: "learn",
  reading: "learn", listening: "learn", missed: "learn", story: "learn", pitch: "learn",
  study: "practice", review: "practice", quiz: "practice", mock: "practice",
  tutor: "tutor", talk: "tutor", board: "tutor", about: "tutor",
  notebook: "notebook",
};
const SUBNAV = {
  learn: [["lessons", "Lessons"], ["learn", "Kana"], ["words", "Words"], ["kanji", "Kanji"], ["reading", "Read & listen"]],
  practice: [["study", "Practice"], ["review", "Review"], ["quiz", "Quiz"], ["mock", "Mock tests"]],
};
// Kana practice sits with Kana; listening, stories, shadowing and mistakes with Read & listen.
const SUB_ACTIVE = { practice: "learn", listening: "reading", missed: "reading", story: "reading", pitch: "reading" };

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
  // Another page (not the same one drawn again) fades up into place.
  if (lastView && lastView !== name) {
    anim($(`#view-${name}`), motionOK() ? [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }]
      : [{ opacity: 0 }, { opacity: 1 }], { duration: motionOK() ? 260 : 160 });
  }
  lastView = name;
  const section = SECTIONS[name];
  for (const link of document.querySelectorAll(".side-nav a")) {
    const here = link.dataset.section === section;
    link.classList.toggle("active", here);
    if (here) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
  }
  moveInk();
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
  const before = badge.hidden ? 0 : Number(badge.textContent);
  badge.hidden = !count;
  badge.textContent = count;
  // the number nods when it changes (not when it first appears)
  if (count && before && count !== before) {
    anim(badge, motionOK() ? [{ transform: "none" }, { transform: "scale(1.35)" }, { transform: "none" }]
      : [{ opacity: .4 }, { opacity: 1 }], { duration: 300 });
  }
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

$("#theme-toggle").addEventListener("click", e => {
  const day = document.documentElement.dataset.theme !== "daylight";
  const swap = () => {
    if (day) document.documentElement.dataset.theme = "daylight";
    else delete document.documentElement.dataset.theme;
    prefs.set("theme", day ? "daylight" : "night");
    showTheme();
  };
  if (!document.startViewTransition || !motionOK()) return swap();
  // Day breaks (or night falls) from the switch outwards, like ink spreading on paper.
  const b = e.currentTarget.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(swap).ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
    { duration: 600, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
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
