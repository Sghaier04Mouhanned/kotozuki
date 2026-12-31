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
  $("#moon-caption").replaceChildren(...f >= 1 ? [`Your ${level} moon is full: every lesson done`]
    : [`Your ${level} moon · ${Math.round(f * 100)}% full.`, el("span", { class: "moon-hint" }, " It grows with every lesson you finish.")]);
}

async function refreshLevel() { showLevel(await api.get("/api/progress")); }

// A level's moon has just become full (every lesson done): a halo spreads from it.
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
      el("div", { class: `week-bar${totals[i] ? "" : " rest"}`, style: totals[i] ? `height:${Math.max(8, totals[i] / max * 100)}%` : null }),
      el("span", { "aria-hidden": "true", lang: "ja" }, WEEKDAYS_JA[day.getDay()]));
  }));
  const sum = totals.reduce((x, y) => x + y, 0);
  $("#week-sum").textContent = sum ? `${sum} reviews and answers this week` : "Nothing studied yet this week";
  // The first time Today is shown, the days fill one after another.
  if (homeAnimated) return;
  $("#week-bars").querySelectorAll(".week-bar:not(.rest)").forEach((bar, i) => motionOK()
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
  renderAsk().catch(() => {});

  updateBadge(due);
  $("#stat-due").textContent = due;
  $("#today-unit").textContent = due === 1 ? "review" : "reviews";
  $("#today-kicker").textContent = due ? "Waiting for you" : "All caught up";
  $("#stat-next").textContent = due
    ? `About ${Math.ceil(due / 6)} minute${due <= 6 ? "" : "s"}`  // 10 seconds a card, as in the plan (plan_api.py)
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

// Each level as a moon that fills with its lessons, the pace of the last four weeks and
// when the level being studied is covered at that pace, one level's building blocks, the last 30
// days, the quiz skills (a quiz on the weakest) and the quiz scores.
async function renderProgressPage() {
  const body = $("#progress-body");
  const [stats, data] = await Promise.all([api.get("/api/kana/stats"), api.get("/api/progress")]);
  updateBadge(stats.due_count);
  const t = data.totals;
  const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
  const levels = Object.keys(data.lessons);
  const known = c => c.known + c.mastered;
  const kana = ["learning", "known", "mastered", "total"].reduce((sum, k) =>
    ({ ...sum, [k]: data.kana.hiragana[k] + data.kana.katakana[k] }), {});
  // A level's building blocks: reviewed ones (kana, words, kanji) by status, the others done or not.
  const blocks = level => [
    level === "N5" && { name: "Kana", ...kana },
    data.words?.[level] && { name: "Words", ...data.words[level] },
    data.kanji?.[level] && { name: "Kanji", ...data.kanji[level] },
    { name: "Lessons", ...data.lessons[level] },
    data.reading?.[level] && { name: "Reading", ...data.reading[level] },
    data.listening?.[level] && { name: "Listening", ...data.listening[level] },
  ].filter(b => b && b.total);
  const share = level => data.lessons[level].done / (data.lessons[level].total || 1);  // the same moon as on Today
  const current = levels.find(lvl => data.lessons[lvl].done < data.lessons[lvl].total) || levels.at(-1);
  let shown = levels.includes(shownLevel.progress) ? shownLevel.progress : current;

  // ----- the five levels -----
  const moons = levels.map(level => el("button", { class: "progress-moon", type: "button", "data-level": level,
    title: `${level}: ${data.lessons[level].done} of ${data.lessons[level].total} lessons`, onclick: () => showBlocks(level) },
    miniMoon(share(level), 60), el("b", {}, level), el("span", { class: "muted" }, `${Math.round(share(level) * 100)}%`)));

  // ----- the building blocks of one level -----
  const blocksHead = el("h2", { id: "progress-blocks-h" });
  const blocksBox = el("div", { class: "progress-blocks" });
  function showBlocks(level) {
    shown = shownLevel.progress = level;
    for (const m of moons) {
      m.classList.toggle("active", m.dataset.level === level);
      m.setAttribute("aria-pressed", String(m.dataset.level === level));
    }
    blocksHead.textContent = `${level} building blocks`;
    blocksBox.replaceChildren(...blocks(level).map(b => {
      const parts = b.done !== undefined ? [["done", b.done]] : [["learning", b.learning], ["known", b.known], ["mastered", b.mastered]];
      return el("div", { class: "progress-block" },
        el("div", { class: "progress-block-head" }, el("b", {}, b.name),
          el("span", { class: "muted" }, `${(b.done ?? known(b)).toLocaleString("en")} / ${b.total.toLocaleString("en")}`)),
        el("div", { class: "progress-stack", role: "img", "aria-label": b.done !== undefined
          ? `${b.done} of ${b.total} done` : `${b.learning} learning, ${b.known} known, ${b.mastered} mastered, of ${b.total}` },
          parts.map(([cls, n]) => el("i", { class: cls, style: `width:${n / b.total * 100}%` }))));
    }));
  }

  // ----- the 30 days -----
  const totals = data.activity.map(d => d.kana + d.deck + d.quiz);
  const busiest = totals.indexOf(Math.max(...totals));
  const chart = el("div", { class: "chart-svg" });
  const table = el("div", { hidden: true });
  const tableBtn = el("button", { class: "link-btn", type: "button", onclick: () => {
    table.hidden = !table.hidden;
    tableBtn.textContent = table.hidden ? "Show as a table" : "Hide the table";
    if (!table.hidden) table.replaceChildren(activityTable(data.activity));
  } }, "Show as a table");
  const studied = totals.filter(Boolean).length;

  // ----- quiz skills: the weakest one gets a quiz -----
  const skills = Object.entries(QUIZ_TYPES).map(([type, [jp, en]]) => ({ type, jp, en, ...data.quiz_by_type[type] }));
  const tried = skills.filter(s => s.total >= 3);
  const weakest = tried.length ? tried.reduce((a, b) => b.correct / b.total < a.correct / a.total ? b : a) : null;
  const skillMeter = s => el("div", { class: `meter${s.total ? "" : " no-data"}` },
    el("div", { class: "meter-label" }, el("span", {}, `${s.en} `, el("span", { lang: "ja", class: "muted" }, s.jp)),
      el("span", { class: "value" }, s.total ? `${Math.round(s.correct / s.total * 100)}%` : "not yet")),
    el("div", { class: "meter-track", role: "progressbar", "aria-label": s.en, "aria-valuemin": 0, "aria-valuemax": 100,
      "aria-valuenow": s.total ? Math.round(s.correct / s.total * 100) : 0 },
      el("div", { class: "meter-fill", style: `width:${s.total ? s.correct / s.total * 100 : 0}%` })));
  const quizChart = el("div", { class: "chart-svg" });
  const n = data.quiz_history.length;

  body.replaceChildren(
    el("div", { class: "page-top" },
      pageHead("進歩", "Your progress", `${count(t.study_days, "study day")} · ${count(t.reviews, "review")} · ${count(t.quizzes, "quiz", "quizzes")} · ${count(t.mock_tests, "mock test")}`),
      el("a", { class: "btn btn-ghost", href: "#home" }, "Back to Today")),
    el("section", { class: "progress-levels", "aria-label": "The five levels" },
      el("div", { class: "progress-moons", role: "group", "aria-label": "Show a level's building blocks" }, moons),
      el("div", { class: "progress-pace" }, el("b", {}, `On the way to ${current}`), el("p", { class: "muted" }, paceLine(data, current)))),
    el("section", { class: "progress-card", "aria-labelledby": "progress-blocks-h" },
      el("div", { class: "progress-card-head" }, blocksHead, el("span", { class: "muted" }, "mastered = expected to last three weeks or more")),
      blocksBox,
      el("div", { class: "legend" }, [["learning", "Learning"], ["known", "Known"], ["mastered", "Mastered"], ["done", "Done"]]
        .map(([cls, name]) => el("span", {}, el("i", { class: `dot ${cls}` }), name))),
      el("p", { class: "hint" }, "A rough guide, not an official score: the real test also asks for more words, reading and listening than these cover.")),
    el("div", { class: "progress-pair" },
      el("section", { class: "progress-card", "aria-labelledby": "progress-days-h" },
        el("div", { class: "progress-card-head" }, el("h2", { id: "progress-days-h" }, "The last 30 days"),
          el("div", { class: "legend" }, SERIES.map(([, label, color]) => el("span", {}, el("i", { class: "dot", style: `background:${color}` }), label)))),
        chart,
        el("p", { class: "muted progress-days-note" }, studied
          ? `${studied} of 30 days studied · the busiest, ${shortDate(data.activity[busiest].date)}: ${totals[busiest]} reviews and questions. `
          : "", tableBtn),
        table),
      el("section", { class: "progress-card", "aria-labelledby": "progress-skills-h" },
        el("div", { class: "progress-card-head" }, el("h2", { id: "progress-skills-h" }, "Quiz skills"),
          el("span", { class: "muted" }, "your last 10 quizzes")),
        el("div", { class: "meters" }, skills.map(skillMeter)),
        weakest ? el("button", { class: "link-btn", type: "button", onclick: () => { quizLaunch = { types: [weakest.type] }; location.hash = "#quiz"; } },
          `A quiz on ${weakest.en.toLowerCase()}`) : "")),
    el("section", { class: "progress-card", "aria-labelledby": "progress-scores-h" },
      el("div", { class: "progress-card-head" }, el("h2", { id: "progress-scores-h" }, "Quiz scores"),
        el("span", { class: "muted" }, !n ? "" : n === 1 ? "your first quiz" : `your last ${n} quizzes`)),
      quizChart),
  );
  showBlocks(shown);
  const draw = () => {
    drawActivity(chart, data.activity);
    drawQuizTrend(quizChart, data.quiz_history);
  };
  draw();
  let resizeTimer;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(draw, 150); };
  window.addEventListener("resize", onResize);
  onCleanup(() => window.removeEventListener("resize", onResize));
}

// "At this pace (about 22 words and 1 lesson a week), N5 is covered around late March": the lessons
// and words left in the level at the pace of the last four weeks, whichever takes longer.
function paceLine(data, level) {
  const weeks = data.pace.days / 7;
  const lessons = data.lessons[level], words = data.words?.[level];
  const lessonsLeft = lessons.total - lessons.done;
  const wordsLeft = words ? words.total - words.learning - words.known - words.mastered : 0;
  if (!lessonsLeft && !wordsLeft) return `Every ${level} lesson is done and every ${level} word is in your reviews.`;
  const perWeek = { lessons: data.pace.lessons / weeks, words: data.pace.words / weeks };
  if ((lessonsLeft && !perWeek.lessons) || (wordsLeft && !perWeek.words)) {
    return `Finish a lesson and learn some words this month, and an estimate of when ${level} is covered appears here.`;
  }
  const needed = Math.max(lessonsLeft / (perWeek.lessons || Infinity), wordsLeft / (perWeek.words || Infinity));
  const lessonsAWeek = Math.round(perWeek.lessons);
  const lessonPace = lessonsAWeek ? `${lessonsAWeek} lesson${lessonsAWeek === 1 ? "" : "s"} a week`
    : `a lesson every ${Math.round(1 / perWeek.lessons)} weeks`;
  const wordsAWeek = Math.round(perWeek.words);
  const rate = `${wordsAWeek ? `about ${wordsAWeek} word${wordsAWeek === 1 ? "" : "s"}` : "less than a word"} and ${lessonPace}`;
  if (needed > 260) return `At this pace (${rate}), ${level} is more than five years away.`;
  const when = new Date(Date.now() + needed * 7 * 86400e3);
  const part = when.getDate() <= 10 ? "early " : when.getDate() <= 20 ? "mid-" : "late ";
  const month = when.toLocaleDateString("en", { month: "long" });
  const year = when.getFullYear() !== new Date().getFullYear() ? ` ${when.getFullYear()}` : "";
  return `At this pace (${rate}), ${level} is covered around ${part}${month}${year}.`;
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

// The local app's Account & data page: there is no account, so it holds the data file, its daily
// copies and restoring one (the website keeps its data on the server: its Account page downloads it).
async function renderLocalAccount(body) {
  const data = await api.get("/api/backup");
  const status = el("p", { class: "backup-status", role: "status" });
  const fileInput = el("input", { type: "file", accept: ".db,application/vnd.sqlite3", hidden: true });

  async function restore(label, send) {
    if (!confirm(`Replace all your current progress with ${label}?

`
      + "Your current progress is saved to the backups folder first, so you can undo this.")) return;
    body.querySelectorAll("button").forEach(b => { b.disabled = true; });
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
      body.querySelectorAll("button").forEach(b => { b.disabled = false; });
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
  body.classList.add("bare");
  body.replaceChildren(
    el("div", { class: "page-top" },
      pageHead("アカウント", "Account & data", "Kotozuki on this computer: there's no account, and all your progress stays in one file here.")),
    el("div", { class: "lesson-page-layout" },
      el("div", { class: "lesson-page-main" },
        el("section", { class: "lesson-part account-card", "aria-labelledby": "data-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "data-h" }, "Your data"),
            el("span", { class: "muted" }, `tutor.db · ${fileSize(data.size)}`)),
          el("p", { class: "muted" },
            `A copy is saved each day you use the app (the last ${data.keep} are kept), and you can download one to keep `,
            "somewhere safe, like a USB stick or a cloud drive."),
          el("div", { class: "account-data-actions" },
            el("a", { class: "btn btn-primary", href: "/api/backup/download", download: "" }, "Download a backup"),
            el("button", { class: "btn", type: "button", onclick: () => fileInput.click() }, "Restore from a file…"),
            fileInput),
          status),
        el("section", { class: "lesson-part account-card", "aria-labelledby": "copies-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "copies-h" }, "Daily copies"),
            el("span", { class: "muted" }, daily.length ? `${daily.length} kept` : "")),
          daily.length
            ? el("div", { class: "backup-list" }, daily.map(b =>
                el("div", { class: "backup-row" },
                  el("div", { class: "backup-row-main" },
                    el("b", {}, new Date(b.modified * 1000).toLocaleString(undefined,
                      { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })),
                    el("span", { class: "muted" }, `${b.before_restore ? "saved before a restore" : "daily copy"} · ${fileSize(b.size)}`)),
                  el("button", { class: "btn btn-ghost", type: "button",
                    onclick: () => restore(`the copy from ${shortDate(b.date)}`,
                      () => api.post(`/api/backup/restore/${encodeURIComponent(b.name)}`)) }, "Restore"))))
            : el("p", { class: "muted" }, "No daily copies yet: the first is saved today."))),
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "where-h" },
          el("h2", { id: "where-h" }, "Where it is"),
          el("p", { class: "muted" }, "The daily copies are in ", el("span", { class: "backup-folder" }, data.folder), ".")),
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "move-h" },
          el("h2", { id: "move-h" }, "Moving to another computer"),
          el("p", { class: "muted" }, "Download a backup here, then on the other computer open Account & data and choose Restore from a file."))),
    ),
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
