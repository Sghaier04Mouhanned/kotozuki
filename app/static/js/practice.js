"use strict";

// Kotozuki's page, part 6 of 13: practice, lessons, reading, listening, stories and shadowing. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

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

// A small moon lit as far as f (0 to 1), as on Today.
function miniMoon(f, size = 56) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 56 56", width: size, height: size, "aria-hidden": "true", class: "mini-moon" })) svg.setAttribute(k, v);
  const dark = document.createElementNS(ns, "circle");
  for (const [k, v] of Object.entries({ class: "moon-dark", cx: 28, cy: 28, r: 24 })) dark.setAttribute(k, v);
  const lit = document.createElementNS(ns, "path");
  lit.setAttribute("class", "moon-lit");
  lit.setAttribute("d", moonPath(28, 28, 24, f));
  svg.append(dark, lit);
  return svg;
}

/* ----- the lessons of a level: a trail over the hills ----- */

// A level's lessons stand along a trail that runs down over the hills to the next level's gate: a stone lantern
// for each, dark until its turn, a low flame at the one to do next, where a traveller waits, and lit when it's done.
// How high each level's hills are, how many trees they carry, and whether there is snow:
const TRAIL_LAND = { N5: [9, .35], N4: [13, .75], N3: [17, .55], N2: [22, .4], N1: [27, .25, true] };

// Where everything stands on a trail `w` pixels wide with `out` more of the page on either side. Each row of lanterns
// has its ridge, the farthest first: walked to the right, the next back to the left, and so on. A place is [x, y, its
// ridge, how far along the trail]. `names` is how tall each lesson's name is: the ridges move apart to clear them.
function trailPlan(n, w, level, out = 0, names = []) {
  const small = w < 700, per = w >= 960 ? 6 : small ? 3 : 5, rows = Math.ceil(n / per), edge = small ? 20 : 64, col = (w - edge * 2) / per;
  const [high] = TRAIL_LAND[level], swell = high * (small ? .5 : .8), first = small ? 84 : 96;
  const wave = (r, x) => swell * (Math.sin(x / w * 5.2 + r * .6) + .45 * Math.sin(x / w * 11 + r * 1.1));
  const near = r => rows > 1 ? r / (rows - 1) : 1;
  const stone = r => { const wide = small ? 34 + 6 * near(r) : 36 + 9 * near(r); return [wide, wide * 92 / 60]; };
  const column = i => { const r = Math.floor(i / per), c = i % per; return [r, edge + (r % 2 ? per - c - .5 : c + .5) * col]; };
  let pitch = (w < 960 ? 150 : 134) + high * .35, under = small ? 92 : 84;
  names.forEach((tall, i) => {
    const [r, x] = column(i);
    if (r < rows - 1) pitch = Math.max(pitch, tall + 15 + stone(r + 1)[1] + wave(r, x) - wave(r + 1, x));
    else under = Math.max(under, tall + 24 + wave(r, x));
  });
  const crest = (r, x) => first + r * pitch + wave(r, x), points = [];
  for (let r = 0; r < rows; r++) {
    const from = r % 2 ? w - edge * .55 : edge * .55, to = w - from;
    if (r === 0) {  // in from the side of the page
      for (let x = -out - 30; x < from; x += 6) points.push([x, crest(0, x), 0]);
    } else {  // round the end of the ridge above and down onto this one
      const [, y0] = points.at(-1), y1 = crest(r, from), bend = from + (r % 2 ? 1 : -1) * edge * (small ? .45 : .6);
      for (let i = 1; i <= 18; i++) {
        const t = i / 18, u = 1 - t;
        points.push([(u ** 3 + t ** 3) * from + 3 * u * t * bend, (u ** 3 + 3 * u * u * t) * y0 + (3 * u * t * t + t ** 3) * y1, r]);
      }
    }
    const steps = Math.round(w / 12);
    for (let i = 1; i <= steps; i++) { const x = from + (to - from) * i / steps; points.push([x, crest(r, x), r]); }
  }
  points.forEach((p, i) => { p[3] = i ? points[i - 1][3] + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0; });
  const along = (r, x) => {  // how far it is to x on ridge r
    const y = crest(r, x);
    return points.reduce((best, p) => { const d = p[2] === r ? Math.hypot(p[0] - x, p[1] - y) : Infinity; return d < best[0] ? [d, p[3]] : best; }, [Infinity, 0])[1];
  };
  const spots = Array.from({ length: n }, (_, i) => { const [r, x] = column(i); return [x, crest(r, x), r, along(r, x)]; });
  // The gate stands at the end of the last ridge, whole even where the page ends with the trail.
  const last = rows - 1, side = last % 2 ? -1 : 1, wide = small ? Math.min(40, w * .105) : Math.min(92, 72 + out), inset = small ? Math.min(27, w * .078) : Math.max(edge / 2, wide / 2 + 6 - out);
  const gateX = side > 0 ? w - inset : inset, end = along(last, gateX - side * 7);
  return { w, h: Math.ceil(first + last * pitch + under), out, small, per, rows, edge, col, near, crest, stone, points, spots, gate: [gateX, crest(last, gateX) + 3, wide],
    place: i => i < n ? Math.max(0, spots[i][3] - (small ? 32 : 50)) : end };  // where the traveller waits for lesson i
}

// What moves when a level's trail is shown, given how it was last `seen`: the first time in a day the light runs all
// along it; after that only the lessons finished since (`done` is every finished one) and the traveller, `from` where
// they were.
function trailNews(seen, day, done, at) {
  return { opening: seen?.day !== day, fresh: seen ? done.filter(id => !seen.done.includes(id)) : [], from: seen ? seen.at : at };
}

// The hills of a plan, a group for each ridge (its trees, the hill, its snow), and over them the trail, dotted.
const TRAIL_TREES = {
  pine: "M0 -2.3L.42 -1.45H.2L.62 -.7H.25L.75 0H-.75L-.25 -.7H-.62L-.2 -1.45H-.42Z",
  round: "M-.1 0L-.05 -1H.07L.12 0ZM-.62 -1.6a.62 .62 0 1 1 1.24 0a.62 .62 0 1 1 -1.24 0M-.95 -1.15a.45 .45 0 1 1 .9 0a.45 .45 0 1 1 -.9 0M.02 -1.2a.48 .48 0 1 1 .96 0a.48 .48 0 1 1 -.96 0",
};
function trailHills(plan, level) {
  const { w, h, out, small, per, rows, edge, col, near, crest, points } = plan, [, trees, snow] = TRAIL_LAND[level], across = [];
  let seed = 11 + LEVELS.indexOf(level) * 5;
  const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;  // the same trees every time
  for (let x = -out - 10; x <= w + out + 20; x += 14) across.push(x);
  const line = (xs, y) => xs.map((x, i) => `${x.toFixed(1)} ${y(x, i).toFixed(1)}`).join("L");
  const ridges = Array.from({ length: rows }, (_, r) => {
    const size = .62 + .38 * near(r), wood = [];
    for (let g = 0; g <= per; g++) {
      if (chance() >= trees || (r === rows - 1 && g === (r % 2 ? 0 : per))) continue;  // none where the gate stands
      const x = edge + g * col + (chance() - .5) * 18;
      if (small && (g === 0 || g === per)) continue;
      wood.push(svg("path", { class: "trail-tree", d: level === "N3" ? TRAIL_TREES.round : TRAIL_TREES.pine,
        transform: `translate(${x.toFixed(1)} ${(crest(r, x) + 2).toFixed(1)}) scale(${((small ? 17 : 25) * size * (.8 + chance() * .5)).toFixed(1)})` }));
    }
    return svg("g", { style: `--hill: color-mix(in srgb, var(--hill-near) ${Math.round(near(r) * 100)}%, var(--hill-far))` }, wood,
      svg("path", { class: "trail-hill", d: `M${-out - 10} ${h + 40}L${line(across, x => crest(r, x) + 1)}V${h + 40}Z` }),
      snow && svg("path", { class: "trail-snow", d: `M${line(across, x => crest(r, x))}L${line([...across].reverse(), (x, i) => crest(r, x) + 7 + i % 2 * 6 * size)}Z` }));
  });
  const d = `M${points.map(p => `${p[0].toFixed(1)} ${(p[1] + 4).toFixed(1)}`).join("L")}`;
  return [...ridges, ...["trail-way", "trail-lit halo", "trail-lit"].map(cls => svg("path", { class: cls, d, pathLength: points.at(-1)[3] }))];
}

// The drawings: a stone lantern, the gate, the traveller and the moon. What can be lit is a `flame` (style.css).
const TRAIL_STONE = `<circle class="flame" cx="30" cy="42" r="52" fill="url(#trail-light)"/>
  <path class="s2" d="M30 1C25 6 25 10 30 13C35 10 35 6 30 1ZM18 31H42V53H18Z"/><path class="s3" d="M18 31H24V53H18Z"/>
  <path class="pane" d="M23 35.5H37V49H23Z"/><path class="flame fire" d="M23 35.5H37V49H23Z"/><path class="flame" d="M30 37C26 42 26 47 30 47.5C34 47 34 42 30 37Z" fill="#fffbe6"/>
  <path class="bars" d="M30 35.5V49M23 42H37"/>
  <path class="s1" d="M30 11C34 19 45 23 58 25C57 29 56 31 54 32H6C4 31 3 29 2 25C15 23 26 19 30 11Z"/><path class="s2" d="M30 11C26 19 15 23 2 25C3 29 4 31 6 32H23C26 26 29 19 30 11Z"/>
  <path class="s3" d="M6 32H54L50 34.5H10Z"/><path class="flame fire" d="M15 33H45L42 34.8H18Z"/>
  <path class="s1" d="M9 53H51L45 60H15ZM24 60H36L38 80H22ZM14 80H46L52 91H8Z"/><path class="s3" d="M24 60H29L28 80H22Z"/><path class="s2" d="M9 53H24L23 60H15ZM22 68H38V71H22ZM14 80H27L24 91H8Z"/>`;
const TRAIL_GATE = `<circle class="flame" cx="40" cy="42" r="62" fill="url(#trail-light)"/>
  <path class="t1" d="M17 20L13 76H22L24 20ZM56 20L58 76H67L63 20Z"/><path class="t2" d="M17 20L13 76H17L20 20ZM56 20L58 76H62L59.5 20Z"/>
  <path class="t1" d="M12 30H68V36H12Z"/><path class="t2" d="M37 17H43V31H37Z"/>
  <path class="t1" d="M1 6C24 13 56 13 79 6L77 15C56 20 24 20 3 15Z"/><path class="t2" d="M1 6C24 13 56 13 79 6L78.3 9.5C56 16 24 16 1.7 9.5Z"/>`;
const TRAIL_TRAVELLER = `<g stroke="#2a2233" stroke-width="3.4" stroke-linecap="round"><path class="leg" d="M17 45L15 56"/><path class="leg" d="M22 45L25 56"/></g>
  <path d="M19 17C11 24 9 38 9 47C15 50 25 50 30 47C30 36 27 23 19 17Z" fill="#4b5a8c"/><path d="M19 17C11 24 9 38 9 47C12 48.5 15 49 18 49.2C16 38 16 26 19 17Z" fill="#35416c"/>
  <path d="M12 35C18 37 25 37 29.5 35" fill="none" stroke="#c9a66b" stroke-width="2.2"/><circle cx="20" cy="17.5" r="5.5" fill="#e9c3a0"/>
  <path d="M19 3C23 10 29 14 34 17C26 20 12 20 4 17C10 14 15 10 19 3Z" fill="#d6b477"/><path d="M19 3C15 10 10 14 4 17C8 18.6 12 19.2 16 19.3C16 13 17 8 19 3Z" fill="#a98752"/>
  <path d="M25 31L41 18" stroke="#7a5d43" stroke-width="2" stroke-linecap="round"/>
  <g class="lamp"><circle cx="41" cy="28" r="21" fill="url(#trail-light)"/><path d="M41 18V21" stroke="#3b2f2e"/><rect class="fire" x="36" y="21" width="10" height="14" rx="4.5"/>
  <path d="M36.5 25H45.5M36 28H46M36.5 31H45.5" stroke="#9a5d2c" stroke-opacity=".45" stroke-width=".8"/><path d="M38 20.5H44M38 35.5H44" stroke="#3b2f2e" stroke-width="2"/></g>`;
const TRAIL_MOON = `<defs><radialGradient id="trail-light"><stop offset=".12" stop-opacity=".62"/><stop offset=".5" stop-opacity=".17"/><stop offset="1" stop-opacity="0"/></radialGradient>
  <radialGradient id="trail-shine"><stop offset=".45" stop-opacity=".34"/><stop offset="1" stop-opacity="0"/></radialGradient></defs>
  <circle class="shine" cx="100" cy="100" r="160" fill="url(#trail-shine)"/><circle class="moon-dark" cx="100" cy="100" r="82"/><path class="moon-lit"/>`;
function drawing(box, art) {
  const node = svg("svg", { viewBox: box, "aria-hidden": "true" });
  node.innerHTML = art;
  return node;
}

// The trail of a level's lessons (`list`), the traveller at number `at` of them, or past the last at the gate. draw()
// sets it out for the room there is, all still; open() runs the light along it; catchUp() shows what has changed.
function lessonTrail(list, level, at) {
  const after = LEVELS[LEVELS.indexOf(level) + 1];
  const stones = list.map((l, i) => {
    const done = l.status === "done", begun = l.status === "started";
    return el("a", { class: `trail-stone${done ? " done" : begun || i === at ? " low" : ""}${i === at ? " now" : ""}`, href: `#lessons/${l.id}`, "aria-current": i === at ? "step" : null },
      drawing("0 0 60 92", TRAIL_STONE),
      el("span", { class: "trail-name" }, el("b", {}, l.number), " ", withJapanese(l.title), done ? ["\u00a0", sealMark("済", "Done")] : "",
        begun ? el("span", { class: "visually-hidden" }, ", in progress") : ""));
  });
  const hills = svg("svg", { class: "trail-hills", "aria-hidden": "true" });
  const gate = el("div", { class: "trail-gate" }, after ? `${after} gate` : el("span", { lang: "ja" }, "おめでとう"), drawing("0 0 80 76", TRAIL_GATE));
  const figure = drawing("0 0 46 58", TRAIL_TRAVELLER), walker = el("div", { class: "trail-walker", "aria-hidden": "true" }, figure);
  const note = el("div", { class: "trail-note", id: "trail-note", role: "tooltip", hidden: true });
  const node = el("div", { class: "trail-field" }, hills, el("ol", { "aria-label": `${level} lessons` }, stones.map(s => el("li", {}, s))), gate, walker, note);
  let plan = null, here = 0, walks = 0;

  function draw() {
    const w = node.clientWidth, out = Math.max(0, Math.ceil((node.parentNode.clientWidth - w) / 2));
    if (!w || (plan?.w === w && plan.out === out)) return;
    walks++;
    hush();
    plan = trailPlan(list.length, w, level, out);
    const wide = plan.col - 4;
    stones.forEach(s => { s.style.width = `${wide}px`; });
    plan = trailPlan(list.length, w, level, out, stones.map(s => s.lastChild.offsetHeight));
    node.style.height = `${plan.h}px`;
    hills.setAttribute("viewBox", `0 0 ${w} ${plan.h}`);
    hills.replaceChildren(...trailHills(plan, level));
    stones.forEach((s, i) => {
      const [x, y, r] = plan.spots[i], [sw, sh] = plan.stone(r);
      Object.assign(s.style, { left: `${x - wide / 2}px`, top: `${y - sh + 5}px` });
      Object.assign(s.firstChild.style, { width: `${sw}px`, height: `${sh}px` });
    });
    Object.assign(gate.style, { left: `${plan.gate[0]}px`, top: `${plan.gate[1]}px` });
    gate.lastChild.style.width = `${plan.gate[2]}px`;
    stand(plan.place(at));
  }

  // The traveller at s along the trail, facing the way they go, with the light behind them.
  function stand(s, back = false) {
    here = s;
    const p = plan.points;
    let lo = 0, hi = p.length - 1;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (p[mid][3] <= s) lo = mid; else hi = mid; }
    const a = p[lo], b = p[hi], t = clamp01((s - a[3]) / (b[3] - a[3] || 1)), y = a[1] + (b[1] - a[1]) * t;
    const size = (plan.small ? .72 : .84) + (plan.small ? .1 : .16) * y / plan.h;
    walker.style.transform = `translate(${a[0] + (b[0] - a[0]) * t}px, ${y + 5}px)`;
    figure.style.transform = `scale(${(b[0] < a[0] - .01) === back ? size : -size}, ${size})`;
    for (const light of hills.querySelectorAll(".trail-lit")) light.style.strokeDasharray = `${s} ${p.at(-1)[3] + 40}`;
  }

  // They walk to `to` in `ms`, legs and lantern swinging; when the trail is drawn again they're there at once.
  const [left, right] = figure.querySelectorAll(".leg"), lamp = figure.querySelector(".lamp");
  function walk(to, ms) {
    const from = here, mine = ++walks, start = performance.now();
    const stride = s => {
      left.setAttribute("d", `M17 45L${15 + Math.sin(s / 7) * 3.2} 56`);
      right.setAttribute("d", `M22 45L${25 - Math.sin(s / 7) * 3.2} 56`);
      lamp.style.transform = `rotate(${Math.sin(s / 9) * 9}deg)`;
    };
    return new Promise(done => {
      const frame = now => {
        const t = mine === walks ? clamp01((now - start) / ms) : 1, s = from + (to - from) * (t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
        if (mine === walks) stand(s, to < from && t < 1);
        stride(t < 1 ? s : 0);
        if (t < 1) requestAnimationFrame(frame); else done();
      };
      requestAnimationFrame(frame);
    });
  }

  // A lantern takes its flame after `wait`: it catches, flickers and holds; a lesson just finished gets its 済 too.
  const kindle = (stone, wait, ms, fresh = false) => {
    const full = stone.classList.contains("done") ? 1 : .42;
    stone.classList.remove("fresh");
    stone.classList.add("unlit");
    if (fresh) stamp(stone.querySelector(".seal-mark"), wait + 650);
    later(() => {
      stone.classList.remove("unlit");
      for (const flame of stone.querySelectorAll(".flame")) {
        anim(flame, [[0, 0], [.8, .18], [.3, .3], [1, .5], [.62, .64], [1, 1]].map(([v, offset]) => ({ opacity: v * full, offset })), { duration: ms, easing: "linear" });
      }
    }, wait);
  };
  const pause = ms => new Promise(done => later(done, ms));
  const arrive = () => gate.classList.toggle("open", at >= list.length);

  function open(fresh) {
    const goal = plan.place(at), ms = Math.min(3200, 900 + at * 260);
    stones.forEach((stone, i) => {
      if (!stone.matches(".done, .low")) return;
      const e = clamp01(plan.spots[i][3] / goal);  // when the light comes by; those farther on take theirs at the end
      kindle(stone, 300 + ms * (e < .5 ? Math.sqrt(e / 2) : 1 - Math.sqrt((1 - e) / 2)) + Math.max(0, i - at) * 60, 700, fresh.includes(i));
    });
    stand(0);
    pause(300).then(() => walk(goal, ms)).then(arrive);
  }

  // `seen` is called once it's under way: far down the trail it waits until where it happens is scrolled to.
  async function catchUp(fresh, from, seen) {
    const moved = from !== at, next = moved ? stones[at] : null;
    fresh.forEach(i => stones[i].classList.add("unlit", "fresh"));
    next?.classList.add("unlit");
    stand(plan.place(from));
    await new Promise(done => {
      const eye = new IntersectionObserver(all => { if (all.some(e => e.isIntersecting)) { eye.disconnect(); done(); } }, { threshold: .5 });
      for (const place of [stones[fresh[0]], stones[at] || gate]) if (place) eye.observe(place);
      onCleanup(() => eye.disconnect());
    });
    seen();
    fresh.forEach((i, k) => kindle(stones[i], 400 + k * 350, 1300, true));
    await pause(fresh.length ? 950 + fresh.length * 350 : 400);
    if (moved) await walk(plan.place(at), Math.max(1300, Math.min(3200, Math.abs(plan.place(at) - here) * 8)));
    if (next) kindle(next, 0, 800);
    arrive();
  }

  // What a lesson teaches, over its lantern: under the mouse, or reached with the keyboard.
  const hush = () => { note.hidden = true; for (const s of stones) s.removeAttribute("aria-describedby"); };
  const tell = stone => {
    hush();
    const i = stones.indexOf(stone), [x, y] = plan.spots[i];
    note.replaceChildren(el("b", { lang: "ja" }, list[i].jp_title), el("span", {}, list[i].goal, list[i].status === "started" && el("small", {}, "In progress")));
    note.hidden = false;
    stone.setAttribute("aria-describedby", note.id);
    const wide = note.offsetWidth;
    Object.assign(note.style, { left: `${Math.max(6, Math.min(plan.w - wide - 6, x - wide / 2))}px`, top: `${y - (plan.small ? 64 : 78) - note.offsetHeight}px` });
  };
  node.addEventListener("pointerover", e => { const stone = e.target.closest(".trail-stone"); if (stone && e.pointerType !== "touch") tell(stone); });
  node.addEventListener("pointerout", e => { if (!e.relatedTarget?.closest?.(".trail-stone")) hush(); });
  node.addEventListener("focusin", e => { if (e.target.matches(".trail-stone:focus-visible")) tell(e.target); });
  node.addEventListener("focusout", hush);
  node.addEventListener("keydown", e => { if (e.key === "Escape") hush(); });
  return { node, draw, open, catchUp, arrive };
}

// A chat with Sensei about a lesson; its first message goes as it opens.
async function practiseLesson(id, button) {
  button.disabled = true;
  const { chat_id } = await api.post(`/api/lessons/${id}/practice`, {});
  tutor.chatId = chat_id;
  prefs.set("chat.current", chat_id);
  tutor.autoStart = "I've read the lesson. Let's practice!";
  location.hash = "#tutor";
}

const LEVEL_INTRO = {
  N5: "The basics: polite sentences, particles, verbs, adjectives and counting.",
  N4: "Builds on N5: plain forms, experience, ability, plans, obligations and conditions.",
  N3: "Everyday intermediate grammar: timing, cause and effect, viewpoints, rules and decisions.",
  N2: "Upper-intermediate grammar for news, notices and essays: formal contrasts, reasons, trends and certainty.",
  N1: "Advanced, mostly written grammar for speeches, editorials and literature: emphasis, formal purpose, strong feeling.",
};

let trailsShown = 0;  // the latest showing: a slower answer for another level, or a lesson opened since, leaves it alone

// One level's lessons: the one to do next with its first example, the level's moon, the trail, and under it how far
// the level has come and what goes with it. `picked`: with the level tabs.
async function renderLessons(picked = false) {
  const body = $("#lessons-body"), mine = ++trailsShown;
  body.classList.add("bare");
  if (routeArg) return renderLesson(body, routeArg);
  if (!body.firstChild) body.classList.add("trail");  // as wide as the page from the start

  const [{ lessons }, progress] = await Promise.all([api.get("/api/lessons"), api.get("/api/progress").catch(() => null)]);
  const level = shownLevel.lessons ||= learnerLevel(lessons), list = lessons.filter(l => l.level === level);
  const next = list.find(l => l.status === "started") || list.find(l => l.status !== "done");
  const detail = next && await api.get(`/api/lessons/${next.id}`).catch(() => null);
  if (mine !== trailsShown || $("#view-lessons").hidden) return;
  if (progress) showLevel(progress);  // the sidebar's moon fills with this one

  const done = list.filter(l => l.status === "done"), at = next ? list.indexOf(next) : list.length, after = LEVELS[LEVELS.indexOf(level) + 1];
  const go = lvl => { shownLevel.lessons = lvl; renderLessons(true); };
  const tabs = el("div", { class: "trail-tabs", role: "group", "aria-label": "JLPT level" }, LEVELS.map(lvl => {
    const of = lessons.filter(l => l.level === lvl);
    return el("button", { type: "button", "aria-pressed": String(lvl === level), title: `${of.filter(l => l.status === "done").length} of ${of.length} lessons done`, onclick: () => go(lvl) }, lvl);
  }));

  // ----- the lesson to do next, and the moon -----
  const ex = detail?.examples?.[0], begun = next?.status === "started";
  const words = el("section", { class: "trail-next", "aria-label": next ? "The lesson to do next" : null }, ...next ? [
    el("p", { class: "trail-kicker" }, `${begun ? "Carry on" : done.length ? "Next" : "First"}: lesson ${next.number}`),
    el("h2", {}, withJapanese(next.title)),
    ex ? richEl("p", { class: "trail-example", lang: "ja" }, ex.segments) : el("p", { class: "trail-example", lang: "ja" }, next.jp_title),
    el("p", {}, ex ? ex.en : next.goal),
    el("div", { class: "trail-actions" },
      el("a", { class: "btn btn-lg btn-primary", href: `#lessons/${next.id}` }, `${begun ? "Continue" : "Start"} lesson ${next.number}`),
      el("button", { class: "btn btn-lg", type: "button", onclick: e => practiseLesson(next.id, e.currentTarget) }, "Try it with Sensei"),
      detail && el("small", {}, `${detail.points.length} points, ${detail.examples.length} examples, ${detail.vocab.length} words`)),
  ] : [
    el("p", { class: "trail-kicker" }, "Every lesson is done"),
    el("h2", {}, `You've walked all of ${level}`),
    el("p", {}, after ? `The gate to ${after} is open.` : ["That was the last level. ", el("span", { lang: "ja" }, "おめでとう！")]),
    after && el("div", { class: "trail-actions" }, el("button", { class: "btn btn-lg btn-primary", type: "button", onclick: () => go(after) }, `Go on to ${after}`)),
  ]);
  const moon = drawing("0 0 200 200", TRAIL_MOON), share = done.length / list.length;
  const fill = f => { moon.querySelector(".moon-lit").setAttribute("d", moonPath(100, 100, 82, f)); moon.querySelector(".shine").style.opacity = .18 + .82 * f; };
  const trail = lessonTrail(list, level, at);
  const scene = el("div", { class: "trail-scene" },
    el("div", { class: "trail-stars", "aria-hidden": "true" }, stars(70, 100)),
    el("div", { class: "trail-top" },
      el("header", { class: "trail-head" }, el("h1", {}, "Lessons ", el("span", { lang: "ja" }, "課")), tabs), words,
      el("div", { class: "trail-sky" }, moon, el("b", {}, `${done.length} of ${list.length} lessons`), el("span", {}, next ? `Your ${level} moon` : `${level} is full`))),
    trail.node);

  // ----- how far the level has come, and what goes with it -----
  const bar = (label, n, total) => total ? el("div", { class: "trail-bar" }, el("span", {}, label),
    el("i", { "aria-hidden": "true" }, el("i", { style: `width:${n / total * 100}%` })), el("span", {}, `${n} of ${total}`)) : "";
  const known = (...counts) => counts.reduce((n, c) => n + (c ? c.known + c.mastered : 0), 0);
  const kana = level === "N5" && progress?.kana ? Object.values(progress.kana) : [];
  const read = progress?.reading?.[level], heard = progress?.listening?.[level];
  const link = (href, label, side, onclick = null) => el("a", { class: "trail-go", href, onclick }, label, el("span", {}, side));
  const ground = el("div", { class: "trail-ground" },
    el("section", { "aria-labelledby": "trail-yours" }, el("h2", { id: "trail-yours" }, `Your ${level}`), el("p", {}, LEVEL_INTRO[level]),
      bar("Lessons", done.length, list.length), bar("Words", known(progress?.words?.[level]), progress?.words?.[level]?.total),
      bar("Kanji", known(progress?.kanji?.[level]), progress?.kanji?.[level]?.total), bar("Kana", known(...kana), kana.reduce((n, s) => n + s.total, 0))),
    el("section", { "aria-labelledby": "trail-with" }, el("h2", { id: "trail-with" }, "With this level"),
      read && link("#reading", "Reading passages", `${read.done} of ${read.total}`), heard && link("#listening", "Listening items", `${heard.done} of ${heard.total}`),
      link("#words", `${level} words`, "the list", () => prefs.set("words.level", level)), link("#pitch", "Shadowing", "pitch")));

  body.classList.add("trail");
  body.replaceChildren(scene, ground);
  if (picked) tabs.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  trail.draw();
  const watch = new ResizeObserver(() => requestAnimationFrame(trail.draw));
  watch.observe(scene);
  onCleanup(() => watch.disconnect());

  // ----- what moves: all of it the first time in a day, then only what has changed -----
  const day = new Date().toDateString(), { opening, fresh, from } = trailNews(prefs.get("lessons.trail", {})[level], day, done.map(l => l.id), at);
  const remember = () => prefs.set("lessons.trail", { ...prefs.get("lessons.trail", {}), [level]: { day, at, done: done.map(l => l.id) } });
  const news = list.map((l, i) => i).filter(i => fresh.includes(list[i].id));
  const before = motionOK() ? (done.length - fresh.length) / list.length : share;
  fill(before);
  if (before < share) tween(1100, e => fill(before + (share - before) * e));
  if (fresh.length) rise(words);
  if (!motionOK() || (!opening && !fresh.length && from === at)) {
    remember();
    trail.arrive();
    if (picked) for (const part of [words, trail.node]) anim(part, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  } else if (opening) {
    remember();
    anim(moon, [{ opacity: 0, transform: "translateY(46px)" }, { opacity: 1, transform: "none" }], { duration: 1700 });
    trail.open(news);
  } else trail.catchUp(news, from, remember);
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

// A lesson in four numbered parts (key points, examples to hear and say, its words, a quick check),
// and beside them how far this visit has come, the words, pitch practice and the lessons either side.
async function renderLesson(body, id) {
  const lesson = await api.get(`/api/lessons/${id}`);
  prefetchSpeech(lesson.examples.map(e => e.jp));
  const showRomaji = prefs.get("lesson.romaji", true);
  const furiganaOn = prefs.get("lesson.furigana", true);
  const page = el("div", { class: `lesson-page${showRomaji ? "" : " hide-romaji"}${furiganaOn ? "" : " no-furigana"}` });
  const toggle = (label, on, apply) => el("label", { class: "toggle" },
    el("input", { type: "checkbox", checked: on, onchange: e => apply(e.target.checked) }), label);

  // ----- how far this visit has come: one step per part -----
  const said = new Set();
  let seenPoints = false;
  let unsaved = lesson.vocab.filter(v => !v.saved).length;
  let done = lesson.status === "done";
  const sections = {};
  const stepRows = [["points", "Key points"], ["examples", "Examples"], ["words", "Words"], ["check", "A quick check"]].map(([key, label], i) => {
    const mark = el("span", { class: "lesson-step-mark", "aria-hidden": "true" }, String(i + 1));
    const text = el("span", {}, label);
    const row = el("li", { class: "lesson-step" }, el("button", { type: "button", class: "lesson-step-go",
      onclick: () => sections[key]?.scrollIntoView({ behavior: motionOK() ? "smooth" : "auto", block: "start" }) }, mark, text));
    return { key, label, mark, text, row, n: i + 1 };
  });
  function showSteps() {
    const state = {
      points: seenPoints,
      examples: lesson.examples.length > 0 && said.size === lesson.examples.length,
      words: !unsaved,
      check: done,
    };
    const note = { examples: lesson.examples.length ? ` · ${said.size} of ${lesson.examples.length} said` : "", words: unsaved ? ` · ${unsaved} not in your reviews` : "" };
    const current = stepRows.find(s => !state[s.key]);
    for (const s of stepRows) {
      s.row.classList.toggle("done", state[s.key]);
      s.row.classList.toggle("current", s === current);
      s.mark.textContent = state[s.key] ? "✓" : String(s.n);
      s.text.replaceChildren(s.label, note[s.key] || "", state[s.key] ? el("span", { class: "visually-hidden" }, ", done") : "");
    }
  }

  // ----- 1. key points -----
  sections.points = el("section", { class: "lesson-part", "aria-labelledby": "lp-points" },
    el("div", { class: "lesson-part-head" }, el("h2", { id: "lp-points" }, "1 · Key points"),
      el("span", { class: "muted" }, "click any Japanese word to look it up")),
    el("div", { class: "lesson-points-grid" }, lesson.points.map(segs => richEl("div", { class: "lesson-point" }, segs))));

  // ----- 2. examples: hear each one, then say it -----
  const examples = lesson.examples.map((ex, i) => {
    const result = el("div", { class: "shadow-result" });
    const card = el("div", { class: "lesson-example" },
      el("div", { class: "lesson-example-text" },
        richEl("div", { class: "jp-line", lang: "ja" }, ex.segments),
        el("div", { class: "romaji" }, ex.romaji),
        el("div", { class: "en" }, ex.en),
        result),
      el("div", { class: "example-actions" },
        speakButton(ex.jp),
        micButton({
          title: "Say this sentence (click again to stop)",
          onInterim: text => result.replaceChildren(el("span", { class: "muted", lang: "ja" }, text)),
          onText: async ({ text }) => {
            if (!text) { result.replaceChildren(el("span", { class: "muted" }, "Didn't catch anything. Try again.")); return; }
            const cmp = await api.post("/api/speech/compare", { target: ex.jp, heard: text });
            result.replaceChildren(shadowFeedback(cmp, text));
            // said well: 80% or more of it heard right
            if (cmp.score >= 80) { said.add(i); card.classList.add("said"); showSteps(); }
          },
          onError: message => result.replaceChildren(el("span", { class: "feedback bad" }, message)),
        })));
    return card;
  });
  sections.examples = el("section", { class: "lesson-part", "aria-labelledby": "lp-examples" },
    el("div", { class: "lesson-part-head" }, el("h2", { id: "lp-examples" }, "2 · Examples"),
      el("span", { class: "muted" }, "hear each one, then say it: 80% or more ticks it")),
    el("div", { class: "lesson-examples" }, examples));

  // ----- 3. words (beside the lesson) -----
  const addWords = el("button", { class: "btn", type: "button" });
  const showAddWords = () => {
    addWords.disabled = !unsaved;
    addWords.textContent = unsaved ? `Add ${unsaved} word${unsaved === 1 ? "" : "s"} to reviews` : "All in your reviews ✓";
  };
  addWords.addEventListener("click", async () => {
    addWords.disabled = true;
    await api.post(`/api/lessons/${id}/words`, {});
    unsaved = 0;
    sections.words.querySelectorAll(".lesson-word").forEach(n => n.classList.add("saved"));
    showAddWords();
    showSteps();
    refreshBadge();
  });
  showAddWords();
  sections.words = el("section", { class: "lesson-side-card", "aria-labelledby": "lp-words" },
    el("div", { class: "lesson-part-head" }, el("h2", { id: "lp-words" }, "3 · Words"),
      el("span", { class: "muted" }, `${lesson.vocab.length} words`)),
    el("div", { class: "lesson-words" }, lesson.vocab.map(v => el("div", { class: `lesson-word${v.saved ? " saved" : ""}` },
      el("span", { class: "lesson-word-jp" }, richEl("span", { class: "vw", lang: "ja" }, v.segments)),
      el("span", { class: "muted" }, firstSense(v.meaning)),
      speakButton(v.reading)))),
    addWords);

  // ----- 4. a quick check: a quiz on this lesson; 80% or more and the lesson is done -----
  const finish = el("button", { class: "btn btn-ghost", type: "button", hidden: done }, "Mark it done without the check");
  finish.addEventListener("click", async () => {
    finish.disabled = true;
    const res = await api.post(`/api/lessons/${id}/complete`, {});
    done = true;
    unsaved = 0;
    finish.hidden = true;
    checkNote.textContent = res.words_added ? `Done ✓ · ${res.words_added} words added to your reviews` : "Done ✓";
    showAddWords();
    showSteps();
    refreshBadge();
  });
  const checkNote = el("p", { class: "muted", role: "status" }, done ? "You've finished this lesson ✓. The check is still there to try again." : "");
  const practice = el("button", { class: "link-btn", type: "button" }, "or practise with Sensei");
  practice.addEventListener("click", () => practiseLesson(id, practice));
  sections.check = el("section", { class: "lesson-part lesson-check", "aria-labelledby": "lp-check" },
    el("div", { class: "lesson-check-text" },
      el("h2", { id: "lp-check" }, "4 · A quick check"),
      el("p", { class: "muted" }, "Ten questions on this lesson. Score 80% or more and the lesson is done: its words go to your reviews."),
      checkNote),
    el("div", { class: "lesson-check-actions" },
      el("button", { class: "btn btn-primary", type: "button", onclick: () => {
        quizLaunch = { key: "custom", lessons: [id], include_saved: false, count: 10, lesson: { id, title: `Lesson ${lesson.number}` } };
        location.hash = "#quiz";
      } }, "Check me: 10 questions"),
      finish, practice));

  const level = lesson.level;
  page.append(
    el("div", { class: "page-top" },
      el("header", { class: "page-head" },
        el("a", { class: "back", href: "#lessons" }, `← ${level} lessons`),
        el("span", { class: "page-kicker" }, `JLPT ${level} · Lesson ${lesson.number} of ${lesson.level_size}`),
        el("h1", {}, lesson.title, " ", el("span", { class: "lesson-page-jp", lang: "ja" }, lesson.jp_title)),
        el("p", {}, `Goal: ${lesson.goal}`)),
      el("div", { class: "lesson-page-toggles" },
        toggle("Furigana", furiganaOn, on => { prefs.set("lesson.furigana", on); page.classList.toggle("no-furigana", !on); }),
        toggle("Romaji", showRomaji, on => { prefs.set("lesson.romaji", on); page.classList.toggle("hide-romaji", !on); }))),
    el("div", { class: "lesson-page-layout" },
      el("div", { class: "lesson-page-main" }, sections.points, sections.examples, sections.check),
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-side-card", "aria-label": "In this lesson" },
          el("h2", {}, "In this lesson"),
          el("ol", { class: "lesson-steps" }, stepRows.map(s => s.row))),
        sections.words,
        el("section", { class: "lesson-side-card lesson-side-links" },
          el("a", { href: `#pitch/${lesson.id}` }, "Pitch practice for this lesson"),
          lesson.prev_id ? el("a", { href: `#lessons/${lesson.prev_id}` }, `← ${lesson.prev_title}`) : "",
          lesson.next_id ? el("a", { href: `#lessons/${lesson.next_id}` }, `${lesson.next_title} →`) : ""))),
  );
  body.classList.remove("trail");
  body.replaceChildren(page);
  showSteps();
  // The key points count as read once the examples come into view.
  if ("IntersectionObserver" in window) {
    const seen = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      seenPoints = true;
      showSteps();
      seen.disconnect();
    }, { threshold: 0.15 });
    seen.observe(sections.examples);
    onCleanup(() => seen.disconnect());
  } else { seenPoints = true; showSteps(); }
  window.scrollTo(0, 0);
}

/* ================= reading practice ================= */

async function renderReading() {
  const body = $("#reading-body");
  body.classList.toggle("bare", !routeArg);  // a passage stays on its panel
  if (routeArg) return renderPassage(body, routeArg);
  return renderReadListen(body);
}

// Read & listen (#reading, and #listening without an item): the next text to read and the next
// conversation to hear at the level, every text of the level with how it went, and beside them the
// daily story, shadowing and the questions to try again.
async function renderReadListen(body) {
  const [{ passages }, { items }, { lessons }, missed] = await Promise.all([api.get("/api/reading"), api.get("/api/listening"),
    api.get("/api/lessons"), api.get("/api/missed").catch(() => ({ questions: [] }))]);
  const levels = LEVELS.filter(lvl => passages.some(p => p.level === lvl) || items.some(i => i.level === lvl));
  const level = shownLevel.reading ||= learnerLevel(lessons);
  const texts = passages.filter(p => p.level === level), talks = items.filter(i => i.level === level);
  const readNext = texts.find(p => !p.result), listenNext = talks.find(i => !i.result);
  const plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

  // the first lines of the next passage, with furigana (past a one-line greeting like ゆみへ)
  const excerpt = el("p", { class: "rl-excerpt", lang: "ja" });
  if (readNext) api.get(`/api/reading/${readNext.id}`).then(p => {
    if (!excerpt.isConnected) return;
    let length = 0;
    const opening = p.text.filter(t => { const take = length < 30; length += t.jp.length; return take; });
    excerpt.replaceChildren(...opening.flatMap((t, i) => [i ? " " : "", inlineRuby(t.segments)]));
  }).catch(() => {});
  const pickTop = (text, jp) => el("div", { class: "rl-pick-top" }, el("span", { class: "muted" }, text), el("span", { lang: "ja", class: "rl-pick-jp" }, jp));
  const readCard = el("section", { class: "rl-pick", "aria-labelledby": "rl-read" },
    readNext
      ? [pickTop(`Read next · ${level} · ${plural(readNext.questions, "question")}`, "読解"),
        el("h2", { id: "rl-read", lang: "ja" }, readNext.jp_title),
        excerpt,
        el("p", { class: "muted" }, `${readNext.title} · ${readNext.kind} · about ${readNext.minutes} min`),
        el("a", { class: "btn btn-primary", href: `#reading/${readNext.id}` }, "Read it")]
      : [pickTop(`Reading · ${level}`, "読解"), el("h2", { id: "rl-read" }, `Every ${level} text read`),
        el("p", { class: "muted" }, "Read any of them again from the list, or try the next level.")]);
  const listenCard = el("section", { class: "rl-pick", "aria-labelledby": "rl-listen" },
    listenNext
      ? [pickTop(`Listen next · ${level} · 1 question`, "聴解"),
        el("h2", { id: "rl-listen" }, listenNext.title),
        el("div", { class: "rl-wave" },
          el("a", { class: "rl-play", href: `#listening/${listenNext.id}`, "aria-label": `Listen: ${listenNext.title}` }, icon("play")),
          el("div", { class: "rl-bars", "aria-hidden": "true" }, Array.from({ length: 28 }, (_, i) =>
            el("span", { style: `height:${Math.round(25 + 70 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .45)))}%` })))),
        el("p", { class: "muted" }, `${listenNext.kind_en} · `, el("span", { lang: "ja" }, listenNext.kind_jp),
          hasVoice() ? " · headphones recommended" : " · no Japanese voice found: install VOICEVOX or a system voice"),
        el("a", { class: "btn btn-primary", href: `#listening/${listenNext.id}` }, "Listen")]
      : [pickTop(`Listening · ${level}`, "聴解"), el("h2", { id: "rl-listen" }, `Every ${level} conversation heard`),
        el("p", { class: "muted" }, "Listen to any of them again from the list, or try the next level.")]);

  // every text of the level, reading and listening by their number
  const rows = [
    ...texts.map(p => ({ number: p.number, kind: "Reading", href: `#reading/${p.id}`, title: p.jp_title, ja: true, sub: p.title,
      result: p.result ? `${p.result.best} of ${p.result.total}` : "new",
      cls: !p.result ? "new" : p.result.best === p.result.total ? "done" : "part" })),
    ...talks.map(i => ({ number: i.number, kind: "Listening", href: `#listening/${i.id}`, title: i.title, sub: i.kind_en,
      result: !i.result ? "new" : i.result.last ? "right" : "missed · try again",
      cls: !i.result ? "new" : i.result.last ? "done" : "missed" })),
  ].sort((a, b) => a.number - b.number);
  const read = texts.filter(p => p.result).length, heard = talks.filter(i => i.result).length;
  const aside = [
    ["#story", "Today's story", "物語", "Sensei writes a short story from your own words, with questions."],
    ["#pitch", "Shadowing", "発音", "Say it after the voice; see where your pitch goes up and down."],
    ["#missed", missed.questions.length ? `${plural(missed.questions.length, "question")} to try again` : "Questions to try again", "",
      missed.questions.length ? "The reading and listening questions you got wrong last time." : "None right now: the ones you miss come here."],
  ];

  body.replaceChildren(
    el("div", { class: "page-top" },
      pageHead("読む・聞く", "Read & listen", "Short texts and conversations at your level, with furigana and questions like the JLPT's."),
      levelTabs(levels, level, lvl => { shownLevel.reading = lvl; renderReadListen(body); })),
    el("div", { class: "rl-picks" }, readCard, listenCard),
    el("div", { class: "rl-layout" },
      el("section", { class: "rl-all", "aria-labelledby": "rl-all-h" },
        el("div", { class: "rl-all-head" }, el("h2", { id: "rl-all-h" }, `All ${level} texts`),
          el("span", { class: "muted" }, `${read} of ${texts.length} read · ${heard} of ${talks.length} heard`)),
        el("div", { class: "rl-rows" }, rows.map(r => el("a", { class: `rl-row ${r.cls}`, href: r.href },
          el("span", { class: "rl-kind" }, r.kind),
          el("span", { class: "rl-title" }, el("span", { lang: r.ja ? "ja" : null }, r.title), el("small", { class: "muted" }, r.sub)),
          el("span", { class: "rl-result" }, r.result))))),
      el("aside", { class: "rl-side" }, aside.map(([href, title, jp, text]) => el("a", { class: "rl-side-link", href },
        el("b", {}, title, jp ? el("span", { lang: "ja" }, ` ${jp}`) : ""), el("span", { class: "muted" }, text))))),
    el("p", { class: "hint" }, "Tap any word in a text to look it up."),
  );
}

// Furigana inside an answer button: plain ruby, no clickable words, so a tap picks the answer.
function inlineRuby(segments) {
  const span = el("span", { class: "choice-text", lang: "ja" });
  span.innerHTML = renderRich(segments).replace(/^<p>|<\/p>$/g, "");
  return span;
}

// Japanese reduced to what's compared: no spaces, brackets or punctuation.
const plainJa = text => text.replace(/[\s　「」『』（）()、。・！？!?…]/g, "");
// The longest run of characters two texts share.
function sharedRun(a, b) {
  let best = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      let n = 0;
      while (a[i + n] && a[i + n] === b[j + n]) n++;
      if (n > best) best = n;
    }
  }
  return best;
}

// The paragraph that holds a question's answer: the one sharing the longest run with the right
// choice (at least four characters, or the whole of a shorter choice), or none.
function answerParagraph(paragraphs, choiceText) {
  const choice = plainJa(choiceText);
  if (choice.length < 2) return -1;
  const runs = paragraphs.map(t => sharedRun(plainJa(t), choice));
  const best = Math.max(...runs);
  return best >= Math.min(4, choice.length) ? runs.indexOf(best) : -1;
}

// Marks, inside a paragraph as drawn (`line`, its text `text`), the sentence sharing the longest run
// with the answer. The furigana (rt) are left out of the count; a line whose text doesn't match is left as it is.
function markSentence(line, text, choiceText) {
  const sentences = text.match(/[^。！？]+[。！？」]*/g) || [text];
  const choice = plainJa(choiceText);
  const runs = sentences.map(s => sharedRun(plainJa(s), choice));
  const sentence = sentences[runs.indexOf(Math.max(...runs))];
  const start = text.indexOf(sentence), end = start + sentence.length;
  const nodes = [];
  const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT,
    { acceptNode: n => n.parentElement.closest("rt, rp") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  while (walk.nextNode()) nodes.push(walk.currentNode);
  if (nodes.reduce((a, n) => a + n.data.length, 0) !== text.length) return;
  let at = 0;
  for (const node of nodes) {
    const from = at, to = at + node.data.length;
    at = to;
    if (to <= start || from >= end) continue;
    let piece = node;
    if (start > from) piece = piece.splitText(start - from);
    if (end < to) piece.splitText(end - Math.max(from, start));
    const mark = el("mark", { class: "evidence-mark" });
    piece.replaceWith(mark);
    mark.append(piece);
  }
}

// opts (from the mistakes page): only = the one question to ask, back = the back link,
// next() = a promise of the "next mistake" link.
// The passage on a paper card, its questions beside it; once checked, the paragraph that holds
// each answer is marked, and the translation and key words open.
async function renderPassage(body, id, opts = {}) {
  const p = await api.get(`/api/reading/${id}`);
  body.classList.add("bare");
  const startedAt = performance.now();
  const retry = opts.only != null;
  const shown = retry ? [opts.only] : p.questions.map((_, i) => i);
  const chosen = shown.map(() => null);
  let checked = false;

  const furiganaOn = prefs.get("reading.furigana", true);
  const page = el("div", { class: `reading-page passage-page${furiganaOn ? "" : " no-furigana"}` });
  const helpButton = (label, on, onclick) => el("button", { type: "button", class: on ? "active" : "", "aria-pressed": String(on), onclick }, label);
  const furiganaBtn = helpButton("Furigana", furiganaOn, () => {
    const on = page.classList.toggle("no-furigana");
    prefs.set("reading.furigana", !on);
    furiganaBtn.classList.toggle("active", !on);
    furiganaBtn.setAttribute("aria-pressed", String(!on));
  });
  const translationBtn = helpButton("Translation", false, () => {
    const on = page.classList.toggle("show-translation");
    translationBtn.classList.toggle("active", on);
    translationBtn.setAttribute("aria-pressed", String(on));
  });
  translationBtn.disabled = true;
  translationBtn.title = "Opens once you've answered";

  const paras = p.text.map(t =>
    el("div", { class: "reading-para" },
      richEl("div", { class: "jp-line", lang: "ja" }, t.segments),
      speakButton(t.jp.replace(/\n/g, "。"))));
  const text = el("article", { class: "passage-paper", "aria-label": "The passage" },
    el("div", { class: "reading-text" }, paras),
    el("p", { class: "passage-note" }, "Click any word to look it up. Kanji beyond the study lists keep their furigana, as on the JLPT."));

  const check = el("button", { class: "btn btn-primary", type: "button", disabled: true }, "Check answers");
  const summary = el("div", { role: "status" });
  const questions = shown.map((index, qi) => {
    const q = p.questions[index];
    const explain = el("div");
    const state = el("span", { class: "passage-q-state" });
    const buttons = q.choices.map((c, ci) =>
      el("button", { class: "quiz-choice jp reading-choice", type: "button", "aria-pressed": "false",
        onclick: () => pick(qi, ci) }, el("span", { class: "key" }, ci + 1), inlineRuby(c)));
    return { buttons, explain, state, node: el("section", { class: "passage-q", "aria-label": `Question ${index + 1}` },
      el("div", { class: "passage-q-top" },
        el("span", {}, `Question ${index + 1} of ${p.questions.length}`, el("span", { lang: "ja", class: "muted" }, ` 問${index + 1}`)), state),
      richEl("div", { class: "jp-line", lang: "ja" }, q.segments),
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
      q.state.className = `passage-q-state ${r.correct ? "ok" : "bad"}`;
      q.state.textContent = r.correct ? "✓ Right" : `✗ The answer is ${r.answer + 1}`;
      q.explain.replaceChildren(el("p", { class: "passage-why" }, el("b", {}, "Why: "), r.why));
      // mark where the answer is in the text
      const answer = q.buttons[r.answer]?.cloneNode(true);
      answer?.querySelectorAll("rt, .key").forEach(n => n.remove());
      const at = answer ? answerParagraph(p.text.map(t => t.jp), answer.textContent) : -1;
      if (at !== -1) {
        markSentence(paras[at].querySelector(".jp-line"), p.text[at].jp, answer.textContent);
        paras[at].classList.add("evidence");
        paras[at].dataset.answers = [paras[at].dataset.answers, `問${shown[qi] + 1}`].filter(Boolean).join(" ");
      }
    });
    // the translation, under each paragraph when they match one to one
    const en = res.translation.map(t => el("p", { class: "reading-en" }, t));
    if (en.length === paras.length) en.forEach((n, i) => paras[i].append(n));
    else text.querySelector(".reading-text").append(...en);
    translationBtn.disabled = false;
    translationBtn.title = "";
    const minutes = Math.max(1, Math.round((performance.now() - startedAt) / 60000));
    if (!retry) summary.replaceChildren(el("p", { class: "reading-score" },
      el("strong", {}, `${res.correct} / ${res.total} correct`), ` · ${minutes} min (suggested: about ${p.minutes} min)`));
    check.hidden = true;
    after.replaceChildren(...afterSections(res));
  });

  function afterSections(res) {
    const unsaved = res.vocab.filter(v => !v.saved).length;
    const addWords = el("button", { class: "btn", type: "button", disabled: !unsaved },
      unsaved ? `Add the ${unsaved} new word${unsaved > 1 ? "s" : ""} to reviews` : "Key words are in your reviews ✓");
    addWords.addEventListener("click", async () => {
      addWords.disabled = true;
      const r = await api.post(`/api/reading/${id}/words`, {});
      addWords.textContent = `${r.words_added} word${r.words_added === 1 ? "" : "s"} added ✓`;
      refreshBadge();
    });
    return [
      el("section", { class: "passage-side-card", "aria-labelledby": "passage-kw" },
        el("div", { class: "lesson-part-head" }, el("h2", { id: "passage-kw" }, "Key words"),
          el("span", { class: "muted" }, unsaved ? `${unsaved} new to you` : "all in your reviews")),
        el("div", { class: "passage-words" }, res.vocab.map(v => el("span", { class: `passage-word${v.saved ? "" : " new"}` },
          richEl("span", { class: "vw", lang: "ja" }, v.segments), " ",
          el("small", {}, firstSense(v.meaning), v.saved ? "" : " · new")))),
        addWords),
      el("div", { class: "passage-next" },
        opts.next ? nextSlot(opts.next())
          : p.next_id && el("a", { class: "btn btn-primary", href: `#reading/${p.next_id}` }, "Next passage →"),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => renderPassage(body, id, opts) }, icon("replay"), "Try again")),
    ];
  }

  addKeyHandler(e => {
    if (checked || e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    if (e.key === "Enter" && !check.disabled) check.click();
  });

  const after = el("div", { class: "passage-after" });
  page.append(
    el("div", { class: "page-top" },
      el("header", { class: "page-head" },
        opts.back || el("a", { class: "back", href: "#reading" }, "← Read & listen"),
        el("span", { class: "page-kicker" }, `JLPT ${p.level} · Passage ${p.number} · ${p.kind} · about ${p.minutes} minutes`),
        el("h1", { lang: "ja" }, p.jp_title),
        el("p", {}, retry
          ? `You missed question ${opts.only + 1}${p.questions.length > 1 ? ` of ${p.questions.length}` : ""} before. Read the passage again and answer it.`
          : `${p.title}. Read it, then answer ${p.questions.length > 1 ? `the ${p.questions.length} questions` : "the question"}.`)),
      el("div", { class: "segmented", role: "group", "aria-label": "Reading help" }, furiganaBtn, translationBtn)),
    el("div", { class: "passage-layout" },
      text,
      el("aside", { class: "passage-side" },
        questions.map(q => q.node),
        el("div", { class: "passage-check" }, check, summary),
        after)));
  body.replaceChildren(page);
  window.scrollTo(0, 0);
}

const LISTENING_HOWTO = {
  task: "Listen and choose what the person will do. The question is asked before and after the conversation.",
  point: "Listen for the detail the question asks about. The question is asked before and after the conversation.",
  summary: "Listen to the whole talk. On the test the question and the choices are only spoken, so they appear here as numbers.",
  quick: "Listen to one line and three replies, then choose the best reply. The replies are only spoken.",
  utterance: "Listen to the situation and choose what you would say. On the test there is a picture; here the situation is spoken, and so are the three choices.",
  integrated: "Listen to the explanation of the options, then to the conversation. Keep track of each person's conditions.",
};

// The Read & listen / Story / Shadowing / Mistakes switch at the top of those pages.
function practiceTabs(active) {
  const mistakes = el("a", { class: active === "missed" ? "active" : "", href: "#missed" }, "Mistakes");
  api.get("/api/missed").then(d => {
    if (d.questions.length) mistakes.textContent = `Mistakes (${d.questions.length})`;
  }).catch(() => {});
  return el("div", { class: "segmented" },
    el("a", { class: active === "reading" || active === "listening" ? "active" : "", href: "#reading" }, "Read & listen"),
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
  body.classList.toggle("bare", !routeArg);
  if (routeArg) return renderListeningItem(body, routeArg);
  return renderReadListen(body);
}

// opts (from the mistakes page): retry, back and next() as for renderPassage.
// The player shows the conversation as a block per line, coloured by who says it; the question and
// its choices sit beside the transcript, which opens once answered.
const LISTEN_WHO = { N: "Narrator", F: "Woman", M: "Man" };

async function renderListeningItem(body, id, opts = {}) {
  await ttsChecked;
  const item = await api.get(`/api/listening/${id}`);
  body.classList.add("bare");
  let plays = 0;
  let answered = false;
  let playing = false;

  const status = el("div", { class: "listen-status", role: "status" });
  const playBtn = el("button", { class: "play-big", type: "button", "aria-label": "Play" }, icon("play"));
  const blocks = item.script.map(line => el("span", { class: `listen-block who-${line.who}`,
    style: `flex: ${Math.max(3, line.text.length)} 1 0` }, LISTEN_WHO[line.who] || line.who));
  const speakers = [...new Set(item.script.map(l => l.who))].map(who =>
    el("span", { class: `listen-speaker who-${who}`, "data-who": who }, el("i", { "aria-hidden": "true" }), LISTEN_WHO[who] || who));
  const player = dialoguePlayer(item.script, item.voices, {
    onLine: i => {
      status.textContent = i >= 0 ? `Playing… line ${i + 1} of ${item.script.length}` : (plays ? `Played ${plays} time${plays > 1 ? "s" : ""}` : "");
      blocks.forEach((b, k) => { b.classList.toggle("playing", k === i); b.classList.toggle("heard", i >= 0 && k < i); });
      speakers.forEach(s => s.classList.toggle("speaking", i >= 0 && s.dataset.who === item.script[i].who));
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
  const transcript = el("section", { class: "passage-side-card", "aria-labelledby": "listen-transcript-h" },
    el("h2", { id: "listen-transcript-h" }, "Transcript"),
    el("div", { class: "listen-hidden", "aria-hidden": "true" }, el("span"), el("span"), el("span")),
    el("p", { class: "muted" }, "Opens after you answer, line by line with furigana; play any line again from there."));
  const after = el("div", { class: "passage-after" });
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
    transcript.replaceChildren(
      el("h2", { id: "listen-transcript-h" }, "Transcript"),
      el("div", { class: "listen-transcript" }, res.transcript.map(line =>
        el("div", { class: `listen-line role-${line.who}` },
          el("span", { class: "listen-who" }, line.label),
          el("div", { class: "listen-text" },
            richEl("div", { class: "jp-line", lang: "ja" }, line.segments),
            line.en && el("div", { class: "en" }, line.en)),
          el("button", { class: "speak", type: "button", "aria-label": "Play this line",
            onclick: () => dialoguePlayer([line].map(l => ({ who: l.who, text: l.jp })), item.voices).play() }, icon("sound"))))));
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
      el("section", { class: "passage-side-card", "aria-labelledby": "listen-kw" },
        el("div", { class: "lesson-part-head" }, el("h2", { id: "listen-kw" }, "Key words"),
          el("span", { class: "muted" }, unsaved ? `${unsaved} new to you` : "all in your reviews")),
        el("div", { class: "passage-words" }, res.vocab.map(v => el("span", { class: `passage-word${v.saved ? "" : " new"}` },
          richEl("span", { class: "vw", lang: "ja" }, v.segments), " ",
          el("small", {}, firstSense(v.meaning), v.saved ? "" : " · new")))),
        addWords),
      el("div", { class: "passage-next" },
        opts.next ? nextSlot(opts.next())
          : item.next_id && el("a", { class: "btn btn-primary", href: `#listening/${item.next_id}` }, "Next item →"),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => renderListeningItem(body, id, opts) }, icon("replay"), "Try again")),
    ];
  }

  addKeyHandler(e => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    if (e.key === " " && !playBtn.disabled) { e.preventDefault(); togglePlay(); return; }
    const n = Number(e.key) - 1;
    if (!answered && n >= 0 && n < buttons.length) choose(n);
  });

  body.replaceChildren(
    el("div", { class: "page-top" },
      el("header", { class: "page-head" },
        opts.back || el("a", { class: "back", href: "#reading" }, "← Read & listen"),
        el("span", { class: "page-kicker" }, `JLPT ${item.level} · Item ${item.number} · ${item.kind_en} `, el("span", { lang: "ja" }, item.kind_jp)),
        el("h1", {}, item.title),
        el("p", {}, LISTENING_HOWTO[item.kind])),
      el("span", { class: "muted" }, "Headphones recommended")),
    el("section", { class: "listen-stage", "aria-label": "The player" },
      el("div", { class: "listen-stage-top" },
        playBtn,
        el("div", { class: "listen-track" },
          el("div", { class: "listen-blocks", "aria-hidden": "true" }, blocks),
          el("div", { class: "listen-track-foot" }, status,
            el("span", { class: "muted" }, "Play it as often as you like here; the test plays it once")))),
      el("div", { class: "listen-speakers" }, speakers)),
    el("div", { class: "passage-layout listen-layout" },
      el("section", { class: "listen-question-card", "aria-labelledby": "listen-q" },
        item.choices_printed && item.question_segments.length
          ? richEl("h2", { class: "jp-line listen-question", id: "listen-q", lang: "ja" }, item.question_segments)
          : el("h2", { id: "listen-q" }, item.kind === "quick" ? "Which reply is best?" : item.kind === "utterance" ? "What would you say?" : "Listen for the question at the end."),
        el("div", { class: "quiz-choices listen-choices" }, buttons),
        feedback,
        el("p", { class: "muted listen-keys" }, el("kbd", {}, "1"), "–", el("kbd", {}, String(buttons.length)), " choose · ", el("kbd", {}, "Space"), " plays again")),
      el("aside", { class: "passage-side" }, transcript, after)));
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

// A card's content changing in place (choosing a topic, Sensei writing, the story ready) comes in from 8 px aside.
function swapIn(node) {
  return anim(node, motionOK() ? [{ opacity: 0, transform: "translateX(8px)" }, { opacity: 1, transform: "none" }]
    : [{ opacity: 0 }, { opacity: 1 }], { duration: motionOK() ? 420 : 160 });
}

// Stories: today's story to write (a topic, Sensei writing, then ready), and beside it how a story is
// written from the words you know and the earlier stories.
async function renderStory() {
  const body = $("#story-body");
  body.classList.add("bare");
  if (routeArg) return renderStoryPage(body, Number(routeArg));
  const [info] = await Promise.all([api.get("/api/story"), refreshAllowance()]);
  const today = el("section", { class: "lesson-part story-today", "aria-labelledby": "story-today-h" });
  const past = info.stories.filter(s => !info.today || s.id !== info.today.id);

  function choosing(first) {
    const topic = el("input", { type: "text", maxlength: 120, placeholder: "Or type your own topic…", class: "story-topic", id: "story-topic" });
    const write = el("button", { class: "btn btn-primary", type: "button" }, info.today ? "Write another story" : "Write today's story");
    const status = el("div", { class: "story-status", role: "status" });
    const unpress = () => chips.querySelectorAll(".chip").forEach(c => { c.classList.remove("active"); c.setAttribute("aria-pressed", "false"); });
    const chips = el("div", { class: "topic-chips", role: "group", "aria-label": "Topics" }, info.topics.map(t =>
      el("button", { class: "chip", type: "button", "aria-pressed": "false", onclick: e => {
        const chip = e.currentTarget;
        const on = !chip.classList.contains("active");
        unpress();
        chip.classList.toggle("active", on);
        chip.setAttribute("aria-pressed", String(on));
        topic.value = on ? t : "";
      } }, t)));
    topic.addEventListener("input", unpress);
    write.addEventListener("click", () => writing(topic.value.trim()));
    const storyNote = el("p", { class: "allowance", hidden: true });
    showAllowance(storyNote, "story");
    const inner = el("div", { class: "story-today-body" },
      el("h2", { id: "story-today-h" }, info.today ? "Another story" : "Today's story"),
      el("p", { class: "muted" }, "Pick a topic, type your own, or let Sensei choose."),
      chips,
      el("label", { class: "story-topic-label", for: "story-topic" }, "Your own topic"),
      topic,
      el("div", { class: "story-write-row" }, write, el("span", { class: "muted" }, "About a minute; a few with a local model."),
        info.choose_writer ? storyWriterRow(info) : ""),
      storyNote, status,
      info.today ? el("button", { class: "link-btn", type: "button", onclick: () => ready() }, "← Back to today's story") : "");
    today.replaceChildren(inner);
    if (!first) swapIn(inner);
  }

  async function writing(topicText) {
    const abort = new AbortController();
    const inner = el("div", { class: "story-today-body story-writing", role: "status" },
      el("h2", { id: "story-today-h" }, "Sensei is writing"),
      el("div", { class: "story-ink", "aria-hidden": "true" }, el("span"), el("span"), el("span")),
      el("p", { class: "muted" }, `A story about ${topicText || "a topic Sensei picks"}. Then the app checks every word against the ${info.known} you know.`),
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => abort.abort() }, "Stop"));
    today.replaceChildren(inner);
    swapIn(inner);
    try {
      const res = await api.post("/api/story", { topic: topicText || null }, { signal: abort.signal });
      location.hash = `#story/${res.id}`;
    } catch (err) {
      choosing();
      today.querySelector(".story-status").replaceChildren(err.name === "AbortError"
        ? el("p", { class: "muted" }, "You stopped Sensei: no story was written.")
        : err.upgrade ? upgradeCard(err.message) : el("p", { class: "feedback bad" }, err.message));
    }
  }

  function ready(first) {
    const s = info.today;
    const inner = el("div", { class: "story-today-body" },
      el("span", { class: "page-kicker", id: "story-today-h" }, "Today's story is ready"),
      el("a", { class: "story-ready-card", href: `#story/${s.id}` },
        el("span", { class: "muted" }, `${s.level} · ${s.new_words} new word${s.new_words === 1 ? "" : "s"}`,
          s.read_at ? ` · ${s.total ? `${s.correct} of ${s.total} right` : "read ✓"}` : ""),
        s.title_jp ? el("span", { class: "story-ready-jp", lang: "ja" }, s.title_jp) : "",
        el("span", { class: "muted" }, `${s.title} · you know ${Math.round(s.coverage * 100)}% of the words`)),
      el("div", { class: "story-write-row" },
        el("a", { class: "btn btn-primary", href: `#story/${s.id}` }, s.read_at ? "Read it again" : "Read it"),
        el("button", { class: "btn", type: "button", onclick: () => choosing() }, "Write another")));
    today.replaceChildren(inner);
    if (!first) swapIn(inner);
  }

  if (!info.ready) {
    today.replaceChildren(el("div", { class: "story-today-body" },
      el("h2", { id: "story-today-h" }, "Your daily story"),
      el("p", {}, "Every day Sensei writes a short story using only words you've studied, plus 3 new ones. " +
        "The app checks every word, so you can understand almost all of it."),
      el("p", { class: "muted" }, `Stories open at ${info.needed} saved words. Finish lessons or add words from the word lists to get there.`),
      el("div", { class: "story-write-row" },
        el("a", { class: "btn btn-primary", href: "#words" }, "Add words"),
        el("a", { class: "btn", href: "#lessons" }, "Lessons"))));
  } else if (!info.ai) {
    today.replaceChildren(el("div", { class: "story-today-body" }, el("h2", { id: "story-today-h" }, "Your daily story"),
      el("p", {}, "Sensei needs an AI model to write stories. Add GEMINI_API_KEY to your .env file, or start Ollama, then reload.")));
  } else if (info.today) ready(true);
  else choosing(true);

  body.replaceChildren(el("div", { class: "story-list-page" },
    el("div", { class: "page-top" },
      pageHead("物語", "Stories", "Each day Sensei writes a short story from the words you've studied, plus 3 new ones."),
      practiceTabs("story")),
    el("div", { class: "lesson-page-layout" },
      el("div", { class: "lesson-page-main" }, today),
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "story-how-h" },
          el("h2", { id: "story-how-h" }, "How it's written"),
          el("div", { class: "account-meter" },
            el("div", { class: "account-meter-head" }, el("span", {}, "Words you know"),
              el("span", { class: "muted" }, info.ready ? String(info.known) : `${info.known} of ${info.needed}`)),
            el("div", { class: "account-meter-bar" },
              el("i", { class: "grows", style: `width:${info.ready ? 100 : Math.min(100, info.known / info.needed * 100)}%` }))),
          el("p", { class: "muted" }, "Only those, plus 3 new ones from your level. The app checks every word, so you can read almost all of it; " +
            "the new ones can go to your reviews.")),
        past.length ? el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "story-past-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "story-past-h" }, "Earlier stories"), el("span", { class: "muted" }, past.length)),
          el("div", { class: "story-past" }, past.map(s => el("a", { class: "story-past-row", href: `#story/${s.id}` },
            el("span", { lang: s.title_jp ? "ja" : null }, s.title_jp || s.title),
            el("span", { class: "muted" }, storyDate(s.created_at), " · ",
              s.read_at ? (s.total ? `${s.correct} of ${s.total} right` : "read") : "not read yet"))))) : ""))));
}

// A story on paper, its lines played one at a time; beside it the new words (one opened) and the questions.
async function renderStoryPage(body, id) {
  await ttsChecked;
  const s = await api.get(`/api/story/${id}`);
  const shows = { furigana: prefs.get("reading.furigana", true), romaji: prefs.get("story.romaji", false),
    english: prefs.get("story.english", false) };
  const page = el("div", { class: "reading-page passage-page story-page" });
  const showHelp = () => {
    page.classList.toggle("no-furigana", !shows.furigana);
    page.classList.toggle("no-romaji", !shows.romaji);
    page.classList.toggle("no-english", !shows.english);
  };
  showHelp();
  const helpButton = (label, key, pref) => {
    const b = el("button", { type: "button", class: shows[key] ? "active" : "", "aria-pressed": String(shows[key]), onclick: () => {
      shows[key] = !shows[key];
      prefs.set(pref, shows[key]);
      b.classList.toggle("active", shows[key]);
      b.setAttribute("aria-pressed", String(shows[key]));
      showHelp();
    } }, label);
    return b;
  };

  const script = s.lines.map(l => ({ who: l.who, text: l.jp }));
  const lineNo = el("span", { class: "muted story-line-no" });
  const showLine = i => {
    lineNodes.forEach((n, k) => n.classList.toggle("speaking", k === i));
    lineNo.textContent = i >= 0 ? `Line ${i + 1} of ${s.lines.length}` : `${s.lines.length} lines`;
  };
  const lineNodes = s.lines.map((l, i) => el("div", { class: `story-line role-${l.who}` },
    el("button", { class: "speak story-say", type: "button", "aria-label": `Play line ${i + 1}`, title: "Play this line",
      onclick: () => playOne(i) }, icon("play")),
    el("div", { class: "story-line-text" },
      l.name && el("span", { class: "story-who", lang: "ja" }, l.name),
      richEl("div", { class: "jp-line", lang: "ja" }, l.segments),
      el("div", { class: "story-fold story-ro" }, el("div", {}, el("div", { class: "story-romaji" }, l.romaji))),
      el("div", { class: "story-fold story-tr" }, el("div", {}, el("div", { class: "story-en" }, l.en))))));
  showLine(-1);

  const player = dialoguePlayer(script, s.voices, { onLine: showLine });
  onCleanup(() => player.stop());
  let playing = false;
  const playBtn = el("button", { class: "btn btn-primary", type: "button" }, icon("play"), "Play story");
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
    showLine(i);
    if (!s.voices) return speak(script[i].text);
    currentAudio?.pause();
    currentAudio = new Audio(dialogueUrl(script[i], s.voices));
    currentAudio.onended = () => showLine(-1);
    currentAudio.play().catch(() => speak(script[i].text));
  }

  // New words: the ones Sensei was asked to use, then other list words the story needed. One is open
  // beside the story; a click on it in the text, or in the list, opens another.
  const allNew = [...s.new_words, ...s.extra_words];
  const wordCard = el("section", { class: "passage-side-card story-word", "aria-live": "polite" });
  const wordButtons = allNew.map((w, i) => el("button", { class: "story-new-word", type: "button", "aria-pressed": "false",
    onclick: () => openWord(i) },
    el("span", { class: "story-new-jp", lang: "ja" }, w.word), el("span", { class: "muted" }, firstSense(w.meaning))));
  function openWord(i, quiet = false) {
    const w = allNew[i];
    wordButtons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    wordCard.replaceChildren(el("div", { class: "story-word-body" },
      el("div", { class: "story-word-top" },
        el("div", {},
          el("div", { class: "story-word-jp", lang: "ja" }, w.parts ? wordRuby(w.word, w.parts) : w.word),
          w.reading !== w.word && !w.parts ? el("div", { class: "muted", lang: "ja" }, w.reading) : ""),
        speakButton(w.reading)),
      el("b", {}, w.meaning),
      el("span", { class: w.saved ? "story-word-state ok" : "story-word-state" },
        w.saved ? "New today · in your reviews ✓" : "New today · not in your reviews yet")));
    if (!quiet) rise(wordCard.firstChild);
  }
  page.addEventListener("click", e => {
    const span = e.target.closest(".rich .w.new");
    const seg = span && span.closest(".rich")?.segments?.[span.dataset.i];
    const at = seg ? allNew.findIndex(w => w.word === seg.t || w.word === seg.b) : -1;
    if (at !== -1) openWord(at);
  });
  const unsaved = allNew.filter(w => !w.saved).length;
  const addWords = el("button", { class: "btn", type: "button", disabled: !unsaved },
    unsaved ? `Add ${unsaved} new word${unsaved > 1 ? "s" : ""} to reviews` : "New words are in your reviews ✓");
  addWords.addEventListener("click", async () => {
    addWords.disabled = true;
    const r = await api.post(`/api/story/${id}/words`, {});
    addWords.textContent = `${r.words_added} word${r.words_added === 1 ? "" : "s"} added ✓`;
    allNew.forEach(w => { w.saved = true; });
    const open = wordButtons.findIndex(b => b.getAttribute("aria-pressed") === "true");
    if (open !== -1) openWord(open, true);
    refreshBadge();
  });

  // Questions are in English: they test understanding of the Japanese, not more reading.
  const chosen = s.questions.map(() => null);
  let checked = !!s.read_at && !s.questions.length;
  const check = el("button", { class: "btn btn-primary", type: "button", disabled: s.questions.length > 0 || checked },
    s.questions.length ? "Check answers" : (checked ? "Read ✓" : "Mark as read"));
  const summary = el("div", { role: "status" });
  const qNodes = s.questions.map((q, qi) => {
    const explain = el("div");
    const state = el("span", { class: "passage-q-state" });
    const buttons = q.choices.map((c, ci) => el("button", { class: "quiz-choice reading-choice", type: "button",
      "aria-pressed": "false", onclick: () => {
        if (checked) return;
        chosen[qi] = ci;
        buttons.forEach((b, i) => { b.classList.toggle("picked", i === ci); b.setAttribute("aria-pressed", String(i === ci)); });
        check.disabled = chosen.includes(null);
      } }, el("span", { class: "key" }, ci + 1), el("span", {}, c)));
    return { buttons, explain, state, node: el("section", { class: "passage-q", "aria-label": `Question ${qi + 1}` },
      el("div", { class: "passage-q-top" }, el("span", {}, `Question ${qi + 1} of ${s.questions.length}`), state),
      el("p", { class: "story-q" }, q.q),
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
      q.state.className = `passage-q-state ${r.correct ? "ok" : "bad"}`;
      q.state.textContent = r.correct ? "✓ Right" : `✗ The answer is ${r.answer + 1}`;
      if (r.why) q.explain.replaceChildren(el("p", { class: "passage-why" }, el("b", {}, "Why: "), r.why));
    });
    summary.replaceChildren(res.total
      ? el("p", { class: "reading-score" }, el("strong", {}, `${res.correct} / ${res.total} correct`), " · marked as read")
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
    el("div", { class: "page-top" },
      el("header", { class: "page-head" },
        el("a", { class: "back", href: "#story" }, "← Stories"),
        el("span", { class: "page-kicker" }, `Daily story · JLPT ${s.level} · ${storyDate(s.created_at, {})}`),
        el("h1", {}, s.title_jp ? [el("span", { lang: "ja" }, s.title_jp), " ", el("small", { class: "story-title-en" }, s.title)] : s.title),
        el("p", {}, `You know ${Math.round(s.coverage * 100)}% of the words (${s.known} of ${s.total})` +
          (allNew.length ? `. The ${allNew.length} new one${allNew.length > 1 ? "s are" : " is"} underlined.` : "."))),
      el("div", { class: "segmented", role: "group", "aria-label": "Reading help" },
        helpButton("Furigana", "furigana", "reading.furigana"), helpButton("Romaji", "romaji", "story.romaji"),
        helpButton("English", "english", "story.english"))),
    el("div", { class: "passage-layout" },
      el("article", { class: "passage-paper story-paper", "aria-label": "The story" },
        el("div", { class: "story-paper-top" }, playBtn, lineNo,
          !s.voices && hasVoice() ? el("span", { class: "muted" }, "· browser voice (VOICEVOX isn't running)") : ""),
        el("div", { class: "story-lines" }, lineNodes),
        el("p", { class: "passage-note" }, `Story and translation by ${s.model} (AI). The app checked every word against your list. Click any word to look it up.`)),
      el("aside", { class: "passage-side" },
        allNew.length ? wordCard : "",
        allNew.length ? el("section", { class: "passage-side-card", "aria-labelledby": "story-new-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "story-new-h" }, "New words"),
            el("span", { class: "muted" }, `${allNew.length}`)),
          el("div", { class: "story-new-list" }, wordButtons),
          addWords) : "",
        qNodes.map(q => q.node),
        el("div", { class: "passage-check" }, s.questions.length ? "" : el("p", { class: "muted" }, "Done reading?"), check, summary),
        el("div", { class: "passage-next" },
          el("a", { class: "btn btn-primary", href: "#story" }, "Write another story"), remove))));
  body.replaceChildren(page);
  if (allNew.length) openWord(0, true);
  window.scrollTo(0, 0);
}

/* ================= pitch-accent shadowing ================= */

// Two words told apart by pitch alone, for the page's opening card: their melodies on one chart.
const PITCH_COMPARE = [
  { jp: "箸", en: "chopsticks", say: "箸が", heights: [1, 0, 0], label: "箸 chopsticks: は high, し low, が low" },
  { jp: "橋", en: "bridge", say: "橋が", heights: [0, 1, 0], label: "橋 bridge: は low, し high, が low" },
];

function pitchCompare() {
  const lines = PITCH_COMPARE.map((w, k) => {
    const pts = w.heights.map((h, i) => [50 + i * 80, h ? 28 : 72]);
    return svg("g", { class: `pitch-compare-line line-${k}` },
      svg("polyline", { points: pts.map(p => p.join(",")).join(" "), fill: "none", "stroke-width": 2.5 }),
      pts.map(([x, y], i) => svg("circle", { cx: x, cy: y, r: 7, class: i === 2 ? "particle" : "" })));
  });
  const chart = svg("svg", { class: "pitch-compare-chart", viewBox: "0 0 260 120", role: "img" },
    svg("line", { x1: 20, y1: 28, x2: 240, y2: 28, class: "guide" }), svg("line", { x1: 20, y1: 72, x2: 240, y2: 72, class: "guide" }),
    lines,
    ["は", "し", "が"].map((c, i) => svg("text", { x: 50 + i * 80, y: 108, "text-anchor": "middle", class: i === 2 ? "particle" : "" }, c)));
  const buttons = PITCH_COMPARE.map((w, k) => el("button", { class: `chip line-${k}`, type: "button", onclick: () => pick(k, true) },
    el("span", { lang: "ja" }, w.jp), ` ${w.en}`));
  function pick(k, say) {
    buttons.forEach((b, i) => { b.classList.toggle("active", i === k); b.setAttribute("aria-pressed", String(i === k)); });
    chart.dataset.show = k;
    chart.setAttribute("aria-label", PITCH_COMPARE[k].label);
    if (say) speak(PITCH_COMPARE[k].say);
  }
  pick(0, false);
  return { buttons, chart };
}

// The sets to shadow: a card on pitch accent with two words to compare and the set to carry on with,
// the word pairs, then a level's lesson sentences with how each went.
async function renderPitch() {
  const body = $("#pitch-body");
  body.classList.add("bare");
  if (routeArg) return renderPitchSet(body, routeArg);
  const [data] = await Promise.all([api.get("/api/pitch"), ttsChecked]);
  const levels = [...new Set(data.lessons.map(l => l.level))];
  const level = shownLevel.pitch ||= learnerLevel(data.lessons);
  const ofLevel = data.lessons.filter(l => l.level === level);
  const record = s => !s.practised ? null
    : s.practised === s.count && s.best >= 80 ? "all said well"
    : `${s.practised} of ${s.count} · best ${s.best}%`;
  const studied = data.lessons.filter(l => l.status !== "new");
  const sets = [...data.pairs.map(p => ({ ...p, href: `#pitch/${p.id}`, name: p.title, jp: p.words.join(" · ") })),
    ...studied.map(l => ({ ...l, href: `#pitch/${l.id}`, name: `${l.level} lesson ${l.number}: ${l.title}`, jp: l.jp_title }))];
  const carry = sets.find(s => s.practised && s.practised < s.count) || sets.find(s => !s.practised);
  const compare = pitchCompare();

  body.replaceChildren(el("div", { class: "pitch-list-page" },
    el("div", { class: "page-top" },
      pageHead("発音", "Shadowing", "Say it after the voice, then see your melody drawn over the model's."),
      practiceTabs("pitch")),
    serverVoice() ? "" : el("p", { class: "feedback bad" },
      "Shadowing needs the VOICEVOX voice engine, which isn't running. Restart the app, or check data/voicevox."),
    el("div", { class: "pitch-top-row" },
      el("section", { class: "lesson-part pitch-why", "aria-labelledby": "pitch-why-h" },
        el("div", { class: "pitch-why-text" },
          el("h2", { id: "pitch-why-h" }, "Pitch accent"),
          el("p", { class: "muted" }, "Japanese words have a melody of high and low, and it can change the meaning. Same sounds, two words:"),
          el("div", { class: "pitch-compare-buttons", role: "group", "aria-label": "Compare" }, compare.buttons)),
        compare.chart),
      carry ? el("a", { class: "lesson-part pitch-carry", href: carry.href },
        el("span", { class: "page-kicker" }, carry.practised ? "Carry on" : "Start here"),
        el("b", {}, carry.name),
        el("span", { lang: "ja", class: "pitch-carry-jp" }, carry.jp),
        el("span", { class: "muted" }, record(carry) || `${carry.count} to say`),
        el("span", { class: "pitch-carry-go" }, carry.practised ? "Continue →" : "Start →")) : ""),
    el("section", { class: "pitch-block", "aria-labelledby": "pitch-pairs-h" },
      el("div", { class: "lesson-part-head" }, el("h2", { id: "pitch-pairs-h" }, "Word pairs"),
        el("span", { class: "muted" }, "words that differ only in pitch, said with ", el("span", { lang: "ja" }, "が"))),
      el("div", { class: "pitch-pairs" }, data.pairs.map(p => el("a", { class: "lesson-part pitch-pair", href: `#pitch/${p.id}` },
        el("b", {}, p.title),
        el("span", { lang: "ja" }, p.words.join(" · ")),
        el("span", { class: `muted${p.best >= 80 ? " ok" : ""}` }, record(p) || "new"))))),
    el("section", { class: "lesson-part pitch-block", "aria-labelledby": "pitch-lessons-h" },
      el("div", { class: "lesson-part-head" },
        el("h2", { id: "pitch-lessons-h" }, `Lesson sentences · ${level}`),
        levels.length > 1 ? levelTabs(levels, level, lvl => { shownLevel.pitch = lvl; renderPitch(); }) : ""),
      el("p", { class: "muted pitch-lessons-note" }, "The example sentences of every lesson."),
      el("div", { class: "pitch-lessons" }, ofLevel.map(l => el("a", { class: `pitch-lesson${l.status === "new" && !l.practised ? " later" : ""}`, href: `#pitch/${l.id}` },
        el("span", { class: "pitch-lesson-n" }, l.number),
        el("span", { class: "pitch-lesson-title" }, l.title, " ", el("span", { lang: "ja", class: "muted" }, l.jp_title)),
        el("span", { class: `muted${l.practised && l.best >= 80 ? " ok" : ""}` },
          record(l) || (l.status === "new" ? "lesson not studied yet" : "lesson studied · not tried")))))),
    el("p", { class: "muted pitch-voice-note" }, "Shadowing uses the VOICEVOX voice engine for the model voice and its melody.")));
}

// One line of a set at a time, large, with its melody chart; beside it every line of the set with
// its best score, the sets that come next and a note on the voice.
async function renderPitchSet(body, id) {
  let set, all;
  try {
    [set, all] = await Promise.all([api.get(`/api/pitch/set/${encodeURIComponent(id)}`), api.get("/api/pitch").catch(() => null)]);
  } catch (err) {
    body.classList.remove("bare");
    body.replaceChildren(el("a", { class: "back", href: "#pitch" }, "← Shadowing"), el("p", { class: "feedback bad" }, err.message));
    return;
  }
  prefetchSpeech(set.units.map(u => u.text));
  const sets = all ? [...all.pairs.map(p => ({ id: p.id, jp: p.words.join("・"), en: p.title, pair: true })),
    ...all.lessons.map(l => ({ id: l.id, jp: l.jp_title, en: `${l.level} lesson ${l.number}` }))] : [];
  const at = sets.findIndex(s => s.id === id);
  const pairs = sets.filter(s => s.pair);
  const kicker = set.lesson ? "発音 · Sentences from a lesson"
    : `発音 · Word pairs${pairs.length ? ` · ${pairs.findIndex(s => s.id === id) + 1} of ${pairs.length}` : ""}`;

  const stage = el("div", { class: "pitch-stage" });
  const bests = set.units.map(u => u.best);
  const rows = set.units.map((u, i) => el("button", { class: "pitch-row", type: "button", onclick: () => show(i) },
    el("span", { class: "pitch-row-text", lang: "ja" }, u.text),
    el("span", { class: "pitch-row-best" })));
  const showBest = i => {
    const b = bests[i];
    const cell = rows[i].querySelector(".pitch-row-best");
    cell.textContent = b == null ? "not yet" : `${b}%${b >= 80 ? " ✓" : ""}`;
    cell.className = `pitch-row-best${b == null ? "" : b >= 80 ? " ok" : " close"}`;
  };
  set.units.forEach((_, i) => showBest(i));
  let current = 0;
  function show(i) {
    current = i;
    rows.forEach((r, k) => { r.classList.toggle("active", k === i); r.setAttribute("aria-current", k === i ? "true" : "false"); });
    stage.replaceChildren(
      pitchUnit(set.units[i], best => { bests[i] = best; showBest(i); }),
      el("div", { class: "pitch-stage-nav" },
        el("button", { class: "btn btn-ghost", type: "button", disabled: i === 0, onclick: () => show(i - 1) }, "← Previous"),
        el("span", { class: "muted" }, `${i + 1} of ${set.units.length}`),
        el("button", { class: "btn btn-ghost", type: "button", disabled: i === set.units.length - 1, onclick: () => show(i + 1) }, "Next →")));
  }
  const nextSets = at === -1 ? [] : sets.slice(at + 1, at + 3);

  body.replaceChildren(
    el("div", { class: "page-top" },
      el("header", { class: "page-head" },
        el("a", { class: "back", href: "#pitch" }, "← Shadowing"),
        el("span", { class: "page-kicker", lang: "ja" }, kicker),
        el("h1", {}, set.title),
        el("p", {}, set.lesson
          ? ["Example sentences from ", el("a", { href: `#lessons/${set.lesson}` }, "the lesson"), ". Listen, say it after the voice, and see your melody over the model's."]
          : "The same sounds, a different melody. Listen, say it after the voice, and see your melody over the model's."))),
    el("div", { class: "pitch-layout" },
      el("section", { class: "pitch-card", "aria-label": "The line to say" }, pitchLegend(), stage),
      el("aside", { class: "pitch-side" },
        el("section", { class: "passage-side-card", "aria-labelledby": "pitch-set-h" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "pitch-set-h" }, set.lesson ? "In this lesson" : "In this set"),
            el("span", { class: "muted" }, "best of each")),
          el("div", { class: "pitch-rows" }, rows),
          el("p", { class: "muted" }, "80% or more counts as said well.")),
        nextSets.length ? el("section", { class: "passage-side-card", "aria-labelledby": "pitch-next-h" },
          el("h2", { id: "pitch-next-h" }, "Next"),
          nextSets.map(s => el("a", { class: "pitch-next", href: `#pitch/${s.id}` },
            el("span", { lang: "ja" }, s.jp), el("span", { class: "muted" }, s.en)))) : "",
        el("section", { class: "passage-side-card", "aria-labelledby": "pitch-note-h" },
          el("h2", { id: "pitch-note-h" }, "A note on the voice"),
          el("p", { class: "muted" }, "Speak in your normal voice, in one breath: only the shape of the melody counts, not how high your voice is."),
          el("p", { class: "muted" }, "The model's peak often comes a moment late, just after the last high mora. Both the melody and the dictionary line come from VOICEVOX: usually the standard Tokyo accent, but not always.")))),
  );
  show(Math.max(0, set.units.findIndex(u => !(u.best >= 80))));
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
// onBest(best) hears of each new best score.
function pitchUnit(u, onBest = null) {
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
        if (res.best != null) onBest?.(res.best);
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

// The questions still to get right, by level. A reading question opens in place (its passage and
// the question) and, answered right, folds away into "Cleared lately"; a listening one opens its page.
async function renderMissed() {
  const body = $("#missed-body");
  body.classList.toggle("bare", !routeArg);  // a question opened from here sits on its panel (renderPassage, renderListeningItem)
  if (routeArg) {
    const [kind, ref, question] = routeArg.split("/");
    const nav = missedNav(routeArg);
    if (kind === "reading") return renderPassage(body, ref, { only: Number(question), ...nav });
    return renderListeningItem(body, ref, { retry: true, ...nav });
  }
  const { questions, cleared, cleared_recent: lately } = await api.get("/api/missed");
  const left = { n: questions.length };
  const start = el("a", { class: "btn btn-primary" });
  const count = el("span", { class: "muted" });
  const showLeft = () => {
    start.hidden = !left.n;
    start.textContent = `Go through them (${left.n} to go)`;
    const first = questions.find(q => !q.gone);
    if (first) start.href = `#missed/${missedKey(first)}`;
    count.textContent = `${left.n} to go`;
  };

  const clearedList = el("div", { class: "missed-cleared" }, lately.map(q => clearedRow(q.prompt, storyDate(q.cleared_at))));
  function clearedRow(prompt, when, fresh = false) {
    const row = el("div", { class: "missed-cleared-row" },
      el("span", { class: "ok-text", "aria-hidden": "true" }, "✓"),
      el("span", { lang: "ja" }, prompt), el("span", { class: "muted" }, when));
    if (fresh) rise(row);
    return row;
  }

  const items = questions.map(q => {
    const open = el("div", { class: "missed-open" }, el("div", {}));
    const toggle = q.kind === "reading"
      ? el("button", { class: "btn", type: "button", "aria-expanded": "false", onclick: () => toggleOpen() }, "Try again")
      : el("a", { class: "btn", href: `#missed/${missedKey(q)}` }, "Listen again");
    const item = el("div", { class: "missed-item" },
      el("div", { class: "missed-row" },
        el("span", { class: "missed-icon", "aria-hidden": "true" }, icon(q.kind === "reading" ? "book" : "headphones")),
        el("div", { class: "missed-main" },
          el("span", { class: "missed-q", lang: "ja" }, q.prompt),
          el("span", { class: "muted" }, `${q.label} · ${q.title}${q.of > 1 ? ` · question ${q.question + 1}` : ""} · missed `,
            q.times_wrong > 1 ? `${q.times_wrong} times, last in ` : "in ", MISSED_SOURCE[q.source])),
        toggle),
      open);
    let loaded = false;
    async function toggleOpen() {
      const opening = !item.classList.contains("open");
      item.classList.toggle("open", opening);
      toggle.setAttribute("aria-expanded", String(opening));
      toggle.textContent = opening ? "Close" : "Try again";
      if (!opening || loaded) return;
      loaded = true;
      const p = await api.get(`/api/reading/${q.ref}`);
      const pq = p.questions[q.question];
      const note = el("p", { class: "missed-note", role: "status" });
      let answered = false;
      const buttons = pq.choices.map((c, ci) => el("button", { class: "quiz-choice jp reading-choice", type: "button",
        onclick: async () => {
          if (answered) return;
          answered = true;
          const res = await api.post(`/api/missed/reading/${q.ref}/${q.question}`, { answer: ci });
          const r = res.results[0];
          buttons.forEach((b, i) => {
            b.disabled = true;
            if (i === r.answer) b.classList.add("ok");
            else if (i === r.chosen) b.classList.add("bad");
          });
          note.className = `missed-note ${r.correct ? "ok" : "bad"}`;
          note.textContent = r.correct ? `Right. ${r.why} It leaves the list.` : `Not this time. ${r.why} It stays on the list.`;
          if (!r.correct) return;
          q.gone = true;
          left.n--;
          later(async () => {
            await foldAway(item);
            item.remove();
            clearedList.prepend(clearedRow(q.prompt, "just now", true));
            showLeft();
            if (!left.n) list.append(el("p", { class: "missed-clear ok-text" }, "All clear: every question you missed has since been answered right."));
          }, 1100);
        } }, el("span", { class: "key" }, ci + 1), inlineRuby(c)));
      open.firstChild.replaceChildren(el("div", { class: "missed-try" },
        el("div", { class: "passage-paper missed-paper" }, p.text.map(tx => richEl("div", { class: "jp-line", lang: "ja" }, tx.segments))),
        richEl("div", { class: "jp-line missed-question", lang: "ja" }, pq.segments),
        el("div", { class: "quiz-choices reading-choices" }, buttons),
        note));
    }
    return item;
  });

  const levels = [...new Set(questions.map(q => q.level))];
  const list = el("section", { class: "missed-list", "aria-label": "Questions to try again" },
    el("div", { class: "missed-list-head" }, el("h2", {}, "To try again"), count),
    questions.length
      ? levels.flatMap(level => [
          levels.length > 1 ? el("h3", { class: "missed-level" }, `JLPT ${level}`) : "",
          ...items.filter((_, i) => questions[i].level === level)])
      : el("p", { class: "missed-clear" }, cleared
        ? "All clear: every question you missed has since been answered right."
        : "No mistakes yet. Reading and listening questions you get wrong, in practice or a mock test, will show up here."));
  if (questions.length && levels.length === 1) list.querySelector("h2").textContent = `JLPT ${levels[0]}`;

  // which kinds of question keep going wrong
  const kinds = Object.entries(questions.reduce((m, q) => ({ ...m, [q.label]: (m[q.label] || 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1]);
  const most = kinds[0]?.[1] || 1;
  const practise = kinds[0] && (kinds[0][0].startsWith("Reading") ? ["#reading", "Practise reading"] : ["#listening", "Practise listening"]);
  showLeft();
  body.replaceChildren(
    el("div", { class: "page-top" },
      el("header", { class: "page-head" },
        el("a", { class: "back", href: "#reading" }, "← Read & listen"),
        el("span", { lang: "ja", class: "page-kicker" }, "間違い"),
        el("h1", {}, "Mistakes"),
        el("p", { class: "muted" }, "Reading and listening questions you got wrong, in practice or a mock test. Answer one right and it leaves the list.")),
      start),
    el("div", { class: "missed-layout" },
      list,
      el("aside", { class: "missed-side" },
        kinds.length ? el("section", { class: "passage-side-card", "aria-labelledby": "missed-kinds" },
          el("h2", { id: "missed-kinds" }, "What keeps going wrong"),
          kinds.map(([label, n]) => el("div", { class: "missed-kind" },
            el("div", { class: "missed-kind-head" }, el("span", {}, label), el("span", { class: "muted" }, n)),
            el("div", { class: "missed-kind-bar" }, el("i", { style: `width:${n / most * 100}%` })))),
          el("a", { href: practise[0] }, `${practise[1]} →`)) : "",
        el("section", { class: "passage-side-card", "aria-labelledby": "missed-lately" },
          el("div", { class: "lesson-part-head" }, el("h2", { id: "missed-lately" }, "Cleared lately"),
            el("span", { class: "muted" }, cleared ? `${cleared} so far` : "")),
          lately.length ? "" : el("p", { class: "muted" }, "Questions you get right again show here."),
          clearedList))),
  );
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
