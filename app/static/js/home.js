"use strict";

// Kotozuki's page, part 3 of 13: the home page, progress, today's plan and backups. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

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
  // It waxes from the phase last seen in this browser to today's. A level finished since then
  // (the page has moved on to the next one) first fills to its full moon, then the next one rises.
  const seen = prefs.get("moon.seen", null);
  const before = seen && progress.lessons[seen.level];
  const finished = seen && seen.level !== level && seen.f < 1 && before?.total && before.done >= before.total;
  prefs.set("moon.seen", { level, f });
  if (finished) {
    moonFilling = true;  // the sidebar's moon is everywhere: a plain timer, not one a page change clears
    drawMoon(seen.level, before.done, before.total, seen.f, () => setTimeout(() => {
      moonFilling = false;
      drawMoon(level, done, total, 0);
    }, 2400));
  } else if (!moonFilling) {
    drawMoon(level, done, total, seen?.level === level && seen.f < f ? seen.f : f);
  }
  return level;
}

let moonFilling = false;  // a finished level's full moon is being shown: the next one waits

// One level's moon (sidebar and Today) and its words, waxing from the fraction `from`; a moon that
// becomes full on the way gets its halo (fullMoon), then `then` runs.
function drawMoon(level, done, total, from, then = null) {
  const f = total ? done / total : 0;
  tween(from === f ? 0 : 1100, e => {
    const now = from + (f - from) * e;
    $("#side-moon").setAttribute("d", moonPath(24, 24, 20, now));
    $("#moon-lit").setAttribute("d", moonPath(100, 100, 62, now));
    if (e === 1) {
      if (f >= 1 && from < 1) fullMoon();
      then?.();
    }
  });
  $("#side-level-name").textContent = `JLPT ${level}`;
  $("#side-level-sub").textContent = `${done} of ${total} lessons`;
  $("#moon-caption").textContent = f >= 1 ? `Your ${level} moon is full: every lesson done`
    : `Your ${level} moon · ${Math.round(f * 100)}% full. It grows with every lesson you finish.`;
}

async function refreshLevel() { showLevel(await api.get("/api/progress")); }

// A level's moon has just become full (every lesson done): a halo spreads from it, and on Today
// a few petals fall.
function fullMoon() {
  for (const lit of [$("#side-moon"), $("#moon-lit")]) {
    const svg = lit.ownerSVGElement;
    if (!svg?.getClientRects().length) continue;
    const halo = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    for (const [k, v] of Object.entries({ class: "moon-halo", cx: lit === $("#side-moon") ? 24 : 100,
      cy: lit === $("#side-moon") ? 24 : 100, r: lit === $("#side-moon") ? 20 : 62 })) halo.setAttribute(k, v);
    svg.append(halo);
    anim(halo, motionOK() ? [{ transform: "scale(1)", opacity: .8 }, { transform: "scale(1.45)", opacity: 0 }]
      : [{ opacity: .8 }, { opacity: 0 }], { duration: 1600, delay: 150, easing: "ease-out", fill: "both" })
      .finished.then(() => halo.remove());
  }
  if (!$("#view-home").hidden) petalsOn($(".today-hero"), 12);
}

// The paper lantern the streak hangs from (index.html): a swing from its cord, and a glow.
function swingLantern() {
  const svg = $("#streak-chip svg");
  if (!svg) return;
  if (motionOK()) {
    anim(svg, [{ transform: "rotate(0deg)" }, { transform: "rotate(-12deg)" }, { transform: "rotate(8deg)" }, { transform: "rotate(-4deg)" },
      { transform: "rotate(2deg)" }, { transform: "rotate(0deg)" }], { duration: 1400, delay: 300, easing: "ease-out" });
  }
  const light = svg.querySelector(".lantern-light");
  if (light) anim(light, [{ opacity: 0 }, { opacity: .45, offset: .3 }, { opacity: 0 }], { duration: 1600, delay: 300, easing: "ease-out" });
}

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
  // The first time Today is shown, the days fill one after another.
  if (homeAnimated) return;
  $("#week-bars").querySelectorAll(".week-bar:not(.empty)").forEach((bar, i) => motionOK()
    ? anim(bar, [{ transform: "scaleY(0)" }, { transform: "scaleY(1.06)", offset: .7 }, { transform: "none" }], { duration: 320, delay: 80 * i })
    : anim(bar, [{ opacity: 0 }, { opacity: .55 }], { duration: 160 }));
}

let homeAnimated = false;

async function renderHome() {
  greet();
  const [stats, progress] = await Promise.all([api.get("/api/kana/stats"), api.get("/api/progress")]);

  // The main button leads to whatever is most useful right now (refined by the plan below).
  const due = stats.due_count;
  $("#hero-primary").href = due ? "#review" : "#lessons";
  $("#hero-primary-label").textContent = due ? "Start review" : "Continue learning";
  renderPlan().catch(showError);
  renderBackups().catch(showError);
  renderAsk().catch(() => {});

  updateBadge(due);
  $("#stat-due").textContent = due;
  $("#today-unit").textContent = due === 1 ? "review" : "reviews";
  $("#today-kicker").textContent = due ? "Waiting for you" : "All caught up";
  $("#stat-next").textContent = due
    ? `About ${Math.max(1, Math.round(due / 5))} minute${due < 8 ? "" : "s"}`
    : stats.next_due ? `Next review ${timeUntil(stats.next_due)}` : "Learn your first kana to start";
  $("#streak-chip").hidden = !stats.streak_days;
  $("#streak-text").textContent = `${stats.streak_days} day${stats.streak_days === 1 ? "" : "s"}`;
  $("#streak-best").textContent = stats.streak_best > stats.streak_days ? `in a row · longest ${stats.streak_best}` : "in a row · your longest";
  // The streak's lantern swings once and glows when the streak has grown since Today was last shown.
  const streakSeen = prefs.get("streak.seen", null);
  prefs.set("streak.seen", stats.streak_days);
  if (streakSeen !== null && stats.streak_days > streakSeen) swingLantern();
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
  // ...and the counts count up to theirs.
  if (!homeAnimated) {
    countUp($("#stat-due"), due);
    countUp($("#stat-today"), stats.reviews_today);
    if (stats.streak_days) countUp($("#streak-text"), stats.streak_days,
      { suffix: ` day${stats.streak_days === 1 ? "" : "s"}`, ms: 500 });
  }
  homeAnimated = true;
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
  // What was done since Today was last shown (today): its tick is drawn in ink, and the whole
  // plan done gets a 済 seal stamped.
  const fresh = newSince("plan.seen", [...steps.filter(s => s.done).map(s => s.id), ...(plan.complete ? ["complete"] : [])],
    new Date().toDateString());
  const tick = s => {
    const node = el("span", { class: `plan-check${fresh.has(s.id) ? " fresh" : ""}`, "aria-hidden": "true" }, s.done ? icon("check") : "");
    node.querySelector("path")?.setAttribute("pathLength", "1");
    return node;
  };

  if (next) {
    $("#hero-primary").href = next.href;
    $("#hero-primary").onclick = () => PLAN_PREFS[next.id]?.(next);
    $("#hero-primary-label").textContent = done ? "Continue today's plan" : "Start today's plan";
  }

  // Under the greeting: what is left of today, in a line.
  const left = steps.length - done;
  $("#today-sub").textContent = plan.complete ? "Today's plan is done. Anything more is a bonus."
    : `${left} step${left === 1 ? "" : "s"} ${done ? "left" : "today"}, about ${plan.minutes_left} minutes. Each one ticks itself off when you do it.`;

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
          tick(s),
          el("span", {},
            el("div", { class: "plan-title" }, s.title, s.jp && el("span", { class: "jp", lang: "ja" }, s.jp)),
            el("div", { class: "plan-detail" }, s.detail)),
          el("span", { class: "plan-time" }, s.done ? "Done" : s.minutes ? `~${s.minutes} min` : ""))))),
    plan.complete
      ? el("div", { class: "plan-done", role: "status" },
          sealMark("済", "Done", fresh.has("complete")),
          el("strong", {}, "Done for today. お疲れさまでした！"),
          streak && el("span", {}, streak))
      : el("p", { class: "hint" },
          "Steps tick themselves off as you study, and the plan starts fresh each day.",
          streak && ` Plan streak: ${streak}.`),
  );
}

/* ================= something to ask Sensei ================= */

// Two questions for Sensei from what was missed this week (else two of the chat's starters); one
// opens a new chat and asks it.
async function renderAsk() {
  const { missed } = await api.get(`/api/practice?tz=${new Date().getTimezoneOffset()}`);
  const ask = {
    word: x => [`What does ${x.ask} mean, and how is it used?`, `Help me remember ${x.ask}${x.reading ? ` (${x.reading})` : ""}: what does it mean, and how is it used? Give me two short example sentences.`],
    kana: x => [`A way to remember ${x.ask}`, `Give me a simple way to remember the kana ${x.ask}, and three common words that start with it.`],
    kanji: x => [`The kanji ${x.ask}`, `Explain the kanji ${x.ask}: its meaning, its readings, and two common words with it.`],
    correction: x => [`Why ${x.answer}?`, `I wrote "${x.ask}" and it was corrected to "${x.answer}". Why? Please explain simply.`],
    sentence: x => [`What does ${x.ask} say?`, `Explain this sentence part by part: ${x.ask}`],
  };
  const picks = missed.filter(x => ask[x.part]).slice(0, 2).map(x => ask[x.part](x));
  const fromMisses = picks.length > 0;
  for (const [title, , prompt] of STARTERS) if (picks.length < 2) picks.push([title, prompt]);
  const panel = $("#today-ask");
  panel.hidden = false;
  panel.replaceChildren(
    el("div", { class: "panel-head" }, el("h2", { id: "ask-h" }, "Ask Sensei"), el("span", { class: "muted", lang: "ja" }, "先生")),
    el("p", { class: "muted" }, fromMisses ? "From your misses this week:" : "A place to start:"),
    el("div", { class: "today-ask-list" }, picks.map(([title, prompt]) =>
      el("button", { class: "today-ask-item", type: "button", lang: /[぀-ヿ㐀-鿿]/.test(title) ? "ja" : null,
        onclick: () => {
          tutor.chatId = null;
          prefs.set("chat.current", null);
          tutor.autoStart = prompt;
          location.hash = "#tutor";
        } }, title))));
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
