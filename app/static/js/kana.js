"use strict";

// Kotozuki's page, part 4 of 13: learning kana and the kana chart. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= learn ================= */

/* ================= kana chart ================= */

// #learn is the chart of every kana; #learn/<script>/<set> studies one set (any set, any time;
// "next" is the first one not learned yet). Free practice from the chart sits on a panel.
async function renderLearn() {
  const [script, groupId] = (routeArg || "").split("/");
  if (groupId && SCRIPT_LABEL[script]) {
    const data = await api.get(`/api/kana/groups?script=${script}`);
    const id = groupId === "next" ? data.next_group : groupId;
    const index = data.groups.findIndex(g => g.id === id);
    if (index !== -1) {
      prefs.set("script.learn", script);
      learnOnPanel(true);
      return studyLesson($("#learn-body"), kanaLesson(script, data.groups[index],
        `${SCRIPT_LABEL[script]} · set ${index + 1} of ${data.groups.length}`));
    }
  }
  learnOnPanel(false);
  syncToggles();
  return renderKanaChart(getScript("learn"));
}

// Studying, checking or practising: without the page's heading and script switch.
function learnOnPanel(on) {
  $("#learn-top").hidden = on;
  $("#learn-panel").classList.toggle("bare", !on);
}

// sides: how many columns of cords its rows hang in.
const KANA_BLOCKS = [
  { title: "Basic", note: "the 46 sounds", ids: ["a", "ka", "sa", "ta", "na", "ha", "ma", "ya", "ra", "wa"], cols: ["a", "i", "u", "e", "o"], sides: 2 },
  { title: "Voiced", note: "ga za da ba pa", ids: ["ga", "za", "da", "ba", "pa"], cols: ["a", "i", "u", "e", "o"], sides: 2 },
  { title: "Combos", note: "a kana + small ゃ ゅ ょ", ids: ["y1", "y2", "y3"], cols: ["ya", "yu", "yo"], sides: 2 },
];
const STATUS_NAME = { locked: "Not learned", learning: "Learning", known: "Known", mastered: "Mastered" };

/* ================= the lanterns ================= */

// Every kana is a paper lantern: dark until its set is learned, an ember while it's being learned, lit
// once it's known and at its brightest, with a red tassel, when it's mastered.
const KANA_STAGES = ["locked", "learning", "known", "mastered"];
const kanaStage = item => Math.max(0, KANA_STAGES.indexOf(item.status));
const LANTERN_BODY = "M31 20H69C95 34 96 84 69 98H31C4 84 5 34 31 20Z";
const LANTERN_RIBS = [.1, .21, .32, .43, .55, .67, .78, .89].map(t => {
  const on = (a, b, c, d) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  const x = on(69, 95, 96, 69), y = on(20, 34, 84, 98);
  return `M${(100 - x).toFixed(1)} ${y.toFixed(1)}Q50 ${(y + 5).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
}).join("");
const clamp01 = x => Math.max(0, Math.min(1, x));

// The colours of the light, shared by every lantern on the page (their stops are style.css's --lan-*).
function lanternLight() {
  if ($("#lantern-light")) return;
  const stops = list => list.map(([at, name]) => svg("stop", { offset: at, style: `stop-color: var(--lan-${name})` }));
  const round = (id, cy, r, list) => svg("radialGradient", { id, cx: .5, cy, r }, stops(list));
  document.body.append(svg("svg", { id: "lantern-light", width: 0, height: 0, "aria-hidden": "true", style: "position:absolute" },
    svg("defs", {},
      svg("linearGradient", { id: "lan-paper" }, stops([[0, "paper-edge"], [.42, "paper"], [1, "paper-edge"]])),
      svg("linearGradient", { id: "lan-cap", x2: 0, y2: 1 }, stops([[0, "cap"], [1, "cap-low"]])),
      round("lan-ember", .9, .95, [[0, "ember-1"], [.32, "ember-2"], [.75, "ember-3"], [1, "ember-4"]]),
      round("lan-lit", .6, .66, [[0, "lit-1"], [.55, "lit-2"], [1, "lit-3"]]),
      round("lan-full", .56, .72, [[0, "full-1"], [.6, "full-2"], [1, "full-3"]]))));
}

// One lantern. `v` is its light, from 0 (dark) to 3 (mastered), with everything between. Its kana is in
// the kana font until draw(found) puts it in strokes (kanaStrokes), to be played and written.
function lantern(kana, v = 0) {
  lanternLight();
  const chars = [...kana];
  // A combo is a kana and a small one: side by side, each in its own square.
  const kanji = /^\p{Script=Han}$/u.test(kana);  // more strokes: a little larger, with a finer pen
  const place = i => kanji ? "translate(17.3 26.8) scale(.6)" : chars.length === 1 ? "translate(21.1 30.1) scale(.53)" : `translate(${11.5 + i * 36.5} 39) scale(.365)`;
  const writing = () => strokes
    ? chars.map((c, i) => svg("g", { transform: place(i) }, strokes[c].map(d => svg("path", { d }))))
    : [svg("text", { x: 50, y: chars.length === 1 ? 75 : 69, "font-size": chars.length === 1 ? 51 : 35 }, kana)];
  const part = (cls, fill) => svg("path", { class: cls, d: LANTERN_BODY, fill: `url(#${fill})` });
  const ember = part("", "lan-ember"), lit = part("", "lan-lit"), full = part("", "lan-full");
  const dim = svg("g", { class: "lan-dim" }), ink = svg("g", { class: "lan-ink" });
  const tassel = svg("g", { class: "lan-tassel" },
    svg("path", { d: "M50 105V110M47.6 113L45.6 125M49.2 114L48.6 126M50.8 114L51.4 126M52.4 113L54.4 125" }), svg("circle", { cx: 50, cy: 111, r: 3.2 }));
  const halo = el("i", { class: "lan-halo" });
  const node = el("span", { class: "lantern", "aria-hidden": "true" }, halo, svg("svg", { viewBox: "0 0 100 126" },
    svg("path", { class: "lan-hook", d: "M50 0V13" }), part("", "lan-paper"), ember, lit, full, svg("path", { class: "lan-ribs", d: LANTERN_RIBS }),
    dim, ink, svg("rect", { x: 30, y: 12, width: 40, height: 9, rx: 2.5, fill: "url(#lan-cap)" }),
    svg("rect", { x: 31, y: 97, width: 38, height: 8, rx: 2.5, fill: "url(#lan-cap)" }), tassel));
  let run = 0, strokes = null;

  // True when every character's strokes are known.
  function draw(found) {
    strokes = chars.every(c => found?.[c]) ? found : null;
    const most = strokes ? Math.max(...chars.map(c => strokes[c].length)) : 0;
    node.style.setProperty("--pen", most <= 6 ? 6.2 : most <= 10 ? 5 : most <= 15 ? 4.2 : most <= 22 ? 3.5 : 2.8);
    dim.replaceChildren(...writing());
    ink.replaceChildren(...writing());
    return !!strokes;
  }
  function paint(value) {
    v = value;
    const a = clamp01(v), b = clamp01(v - 1), c = clamp01(v - 2), written = clamp01((v - .25) / .4);
    ember.style.opacity = a; lit.style.opacity = b; full.style.opacity = c;
    dim.style.opacity = 1 - written; ink.style.opacity = written;
    tassel.style.opacity = c; tassel.style.transform = `scaleY(${.3 + .7 * c})`;
    halo.style.opacity = (a * .24 + b * .3 + c * .42).toFixed(3);
    halo.style.transform = `scale(${(.8 + .12 * b + .2 * c).toFixed(3)})`;
  }
  // From one light to another: the flame takes, falters and holds, and the lantern swings on its cord.
  function light(to, ms = 1300) {
    const from = v, up = to > from, mine = ++run;
    if (to === from) return;
    if (!motionOK() || !node.isConnected) return set(to);
    anim(node, (up ? [0, 5, -3.4, 1.6, 0] : [0, -2.4, 0]).map(r => ({ rotate: `${r}deg` })), { duration: up ? 1900 : 1200, easing: "ease-in-out" });
    if (up) anim(halo, [{ scale: 1 }, { scale: 1.32, offset: .4 }, { scale: 1 }], { duration: ms * 1.35, easing: "ease-out" });
    const start = performance.now();
    const frame = now => {
      if (mine !== run) return;
      const t = clamp01((now - start) / ms);
      const falter = t > .06 ? (1 - t) ** 1.5 * .55 * Math.max(0, Math.sin(t * 31)) : 0;
      paint(Math.max(0, Math.min(3, from + (to - from) * (1 - (1 - t) ** 3 - (up ? falter : -.6 * falter)))));
      if (t < 1) requestAnimationFrame(frame); else paint(to);
    };
    requestAnimationFrame(frame);
  }
  // A wrong reading: a spark that doesn't take.
  function flicker() {
    if (!motionOK()) return;
    const base = v, mine = ++run, start = performance.now();
    const frame = now => {
      if (mine !== run) return;
      const t = clamp01((now - start) / 780);
      paint(base + .34 * Math.sin(Math.PI * t) * (1 - t));
      if (t < 1) requestAnimationFrame(frame); else paint(base);
    };
    requestAnimationFrame(frame);
  }
  draw(null);
  paint(v);
  const set = value => { run++; paint(value); };  // at once, stopping a light still taking
  return { node, light, set, flicker, draw, halo, chars, get strokes() { return strokes; }, get v() { return v; }, get kana() { return v > .45 ? ink : dim; } };
}

// The four stages of a kana or kanji as small lanterns, the one it's at marked.
const stageSteps = (chars, stage) => el("ol", { class: "kana-stages", "aria-label": "Its stages" }, KANA_STAGES.map((st, i) =>
  el("li", { class: i === stage ? "here" : "", "aria-current": i === stage ? "step" : null }, lantern(chars, i).node, i ? STATUS_NAME[st] : "Not yet")));

const lightLegend = () => el("ul", { class: "lan-legend", "aria-label": "What the light means" }, KANA_STAGES.map((st, i) =>
  el("li", {}, lantern("", i).node, i ? STATUS_NAME[st] : "Not yet")));

// Whether a chart's side column is under or over it rather than beside it (small windows, phones).
const chartStacked = side => side.offsetLeft === side.parentNode.querySelector(".lan-chart").offsetLeft;

// The card just filled comes into view: beside the chart it's at the top of its column already.
function showCard(card, side) {
  if (chartStacked(side)) card.scrollIntoView({ behavior: motionOK() ? "smooth" : "auto", block: "start" });
  else side.scrollTop = 0;
}

// A chart opened for the first time in a day: its lanterns are let down on their cords.
function letDown(lines) {
  if (!motionOK()) return;
  [...lines].slice(0, 24).forEach((line, n) => line.querySelectorAll(".lan-cell").forEach((cell, i) =>
    anim(cell, [{ opacity: 0, transform: "translateY(-16px)" }, { opacity: 1, transform: "none" }], { duration: 520, delay: n * 34 + i * 22 })));
}

// The lanterns that changed take their light one after another, about two seconds in all.
function lightUp(changed, lampOf, stageOf) {
  const step = Math.min(150, 1900 / Math.max(1, changed.length));
  changed.forEach((item, n) => later(() => lampOf(item).light(stageOf(item)), motionOK() ? 350 + n * step : 0));
}

// The kana on a large lantern: played stroke by stroke, then written over with the pen, each stroke
// checked as on the writing pads (judgeStroke).
function lanternPen(lamp) {
  const box = lamp.node.querySelector("svg");
  let run = 0, undo = [];
  const strokes = () => [...lamp.kana.children].flatMap(g => [...g.querySelectorAll("path:not(.ghost)")].map((path, k) => ({ path, g, k })));
  const hide = p => { const n = p.getTotalLength() + 1; p.style.strokeDasharray = n; p.style.strokeDashoffset = n; };
  const show = p => { p.getAnimations().forEach(a => a.cancel()); p.style.strokeDashoffset = 0; };
  const draw = (p, ms) => {
    const n = p.getTotalLength();
    p.style.strokeDashoffset = 0;
    return motionOK() ? anim(p, [{ strokeDashoffset: n + 1 }, { strokeDashoffset: 0 }],
      { duration: ms || 260 + n * 4.2, easing: "cubic-bezier(.45,.1,.35,1)" }).finished.catch(() => {}) : Promise.resolve();
  };
  const pause = ms => new Promise(done => later(done, motionOK() ? ms : 0));

  // Everything put back as it was, with the whole kana showing.
  function stop() {
    run++;
    undo.forEach(f => f());
    undo = [];
    if (lamp.strokes) strokes().forEach(s => show(s.path));
  }
  // The strokes one after another; true when they were all drawn.
  async function play() {
    if (!lamp.strokes) return false;
    stop();
    const mine = run, all = strokes(), pace = Math.min(1, 9 / all.length);  // a long kanji isn't drawn all day
    all.forEach(s => { s.path.getAnimations().forEach(a => a.cancel()); hide(s.path); });
    await pause(420);
    for (const s of all) {
      if (mine !== run) return false;
      await draw(s.path, (260 + s.path.getTotalLength() * 4.2) * pace);
      await pause(100 * pace);
    }
    return mine === run;
  }
  // The learner writes: over a faint guide, or from memory (then the guide comes after two misses).
  function write({ guide = true, say, onDone }) {
    stop();
    const mine = run, all = strokes(), targets = new Map([...lamp.kana.children].map((g, i) => [g, lamp.strokes[lamp.chars[i]].map(d => samplePath(d))]));
    const ghosts = all.map(s => {
      const ghost = s.path.cloneNode();
      ghost.setAttribute("class", "ghost");
      ghost.style.cssText = "";
      s.g.prepend(ghost);
      hide(s.path);
      return ghost;
    });
    const dot = svg("circle", { class: "lan-start", r: lamp.chars.length === 1 ? 6 : 8 });
    let at = 0, misses = 0, wrong = 0, hinted = guide, startedAt = null, trail = null, points = [];
    const cue = () => {
      const s = all[at], helped = guide || misses >= 2;
      ghosts.forEach((g, i) => g.classList.toggle("off", !guide && !(helped && i === at)));
      if (!s || !helped) return dot.remove();
      const p = s.path.getPointAtLength(0);
      dot.setAttribute("cx", p.x); dot.setAttribute("cy", p.y);
      s.g.append(dot);
    };
    const spot = e => {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(all[at].g.getScreenCTM().inverse());
      return [p.x, p.y];
    };
    const down = e => {
      if (at >= all.length) return;
      e.preventDefault();
      startedAt ??= performance.now();
      try { box.setPointerCapture(e.pointerId); } catch { /* keep drawing without capture */ }
      points = [spot(e)];
      trail?.remove();
      trail = svg("path", { class: "lan-trail" });
      all[at].g.append(trail);
    };
    const move = e => {
      if (!trail) return;
      points.push(spot(e));
      trail.setAttribute("d", `M${points.map(p => p.map(n => n.toFixed(1)).join(" ")).join("L")}`);
    };
    const up = () => {
      if (!trail) return;
      const s = all[at], line = trail, n = at + 1;
      trail = null;
      const verdict = points.length < 2 && s.path.getTotalLength() > 12 ? { why: "shape" } : judgeStroke(points, targets.get(s.g), s.k);
      anim(line, [{ opacity: 1 }, { opacity: 0 }], { duration: verdict.ok ? 200 : 480 }).finished.then(() => line.remove(), () => line.remove());
      if (!verdict.ok) {
        misses++; wrong++;
        if (misses >= 2) hinted = true;
        cue();
        return say({ direction: `Right place, wrong direction: stroke ${n} starts from the other end.`,
          order: `That's a later stroke. Stroke ${n} comes first.`,
          shape: `Not quite. Check where stroke ${n} starts and how it moves.` }[verdict.why], "bad");
      }
      at++; misses = 0;
      const elapsedMs = Math.round(performance.now() - startedAt);
      draw(s.path, 240);
      cue();
      if (at < all.length) return say(`✓ Stroke ${n}. Now stroke ${n + 1} of ${all.length}.`, "ok");
      say(wrong ? `✓ Written, with ${wrong} mistake${wrong === 1 ? "" : "s"}.` : "✓ Written, every stroke in order.", "ok");
      anim(lamp.halo, [{ opacity: lamp.halo.style.opacity }, { opacity: .5 }, { opacity: lamp.halo.style.opacity }], { duration: 760, easing: "ease-in-out" });
      later(() => { if (mine === run) { stop(); onDone?.({ mistakes: wrong, hinted, elapsedMs }); } }, 760);
    };
    const cancel = () => { trail?.remove(); trail = null; };
    const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel };
    for (const [type, f] of Object.entries(on)) box.addEventListener(type, f);
    box.classList.add("writing");
    undo.push(() => {
      for (const [type, f] of Object.entries(on)) box.removeEventListener(type, f);
      box.classList.remove("writing");
      ghosts.forEach(g => g.remove());
      dot.remove();
      cancel();
    });
    cue();
    say(guide ? "Your turn: write over it, starting at the red dot." : `Write it from memory: ${all.length} stroke${all.length === 1 ? "" : "s"}.`);
  }
  return { play, write, stop };
}

// The evening the lanterns hang in: a sky over hills, warmer the more of them are lit (`warm`, 0 to 1).
// Stars only where a set is learned: beside a chart's kana they would read as dakuten.
function lanternScene(cls, warm, ...children) {
  const hills = svg("svg", { viewBox: "0 0 1200 170", preserveAspectRatio: "none" },
    svg("path", { class: "far", d: "M0 92C160 30 330 60 520 96S900 28 1200 84V170H0Z" }),
    svg("path", { class: "near", d: "M0 128C220 76 420 142 640 120S1010 86 1200 132V170H0Z" }));
  return el("section", { class: `lantern-scene ${cls}`, style: `--warm:${warm.toFixed(2)}` },
    el("div", { class: "lan-sky", "aria-hidden": "true" }, cls === "room" ? stars(70, 74) : ""), el("div", { class: "lan-warm", "aria-hidden": "true" }),
    el("div", { class: "lan-hills", "aria-hidden": "true" }, hills), children);
}

// A cord with what hangs from it: `cells` in their places along its curve.
function lanternRope(cells, tag = "") {
  const curve = dy => svg("path", { d: `M0 ${dy}Q50 ${30 + dy} 100 ${dy}` });
  cells.forEach((cell, i) => {
    const t = (i + .5) / cells.length;
    cell.style.setProperty("--sag", `${(60 * t * (1 - t)).toFixed(1)}px`);
  });
  return el("div", { class: `lan-line${tag ? " tagged" : ""}`, style: `--n:${cells.length}` }, tag,
    el("div", { class: "lan-cord", "aria-hidden": "true" }, svg("svg", { viewBox: "0 0 100 31", preserveAspectRatio: "none" }, curve(1), curve(0))), cells);
}

// What light each lantern starts from when the chart opens: dark the first time of the day, so the
// whole chart lights up; after that as it was last seen, so only what your answers changed moves.
function lanternStart(seen, stages, day) {
  const fresh = !seen || seen.day !== day;
  return Object.fromEntries(Object.keys(stages).map(kana => [kana, fresh ? 0 : seen.stages[kana] ?? 0]));
}

// A set's rows in the chart: [head, one item or null per column]. Columns are the vowels
// (a i u e o), ん hangs in the middle of わ and を, combos make a row per first kana (きゃ きゅ きょ).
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
    if (item.romaji === "n") row[2] = item;
    else row[cols.indexOf(item.romaji.slice(-1))] = item;
  }
  return rows;
}

const kanaPercent = item => item.reviews ? Math.round(item.right / item.reviews * 100) : null;
// What takes a kana to its next stage (srs.status and srs.rights_to_known on the server).
const nextStage = item => item.status === "learning"
  ? item.to_known === 1 ? "One more right answer makes it Known." : "Two right answers in a row make it Known."
  : item.status === "known" ? "It becomes Mastered once it's right three times in a row and should last three weeks or more."
  : item.status === "mastered" ? "It rarely comes back now. A miss takes it back to Learning." : "";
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

// "The な row" for a row of kana, the set's own name otherwise (Vowels, G (dakuten)…).
const setTitle = group => / row$/.test(group.label) ? `The ${group.items[0].kana} row` : group.label;

// The chart lit by how well each kana is known, a cord of lanterns for each row, and beside it the
// set to learn next (or the kana or set chosen), this week's misses and writing.
async function renderKanaChart(script) {
  const body = $("#learn-body");
  const [data, stats] = await Promise.all([api.get(`/api/kana/groups?script=${script}`), api.get("/api/kana/stats")]);
  $("#learn-head").replaceChildren(pageHead("仮名", "Kana",
    "Learn a row to light its lanterns. They burn brighter as you get to know them."));
  for (const [s, label] of Object.entries(SCRIPT_LABEL)) {
    const st = stats.scripts[s];
    const studied = st.learning + st.known + st.mastered;
    $(`#learn-count-${s}`).textContent = `${studied}/${st.total}`;
    $(`#learn-count-${s}`).parentElement.title = `${studied} of the ${st.total} ${label} in your reviews`;
  }
  const groups = new Map(data.groups.map(g => [g.id, g]));
  const all = data.groups.flatMap(g => g.items.map(item => ({ ...item, script, group: g })));
  const byKana = new Map(all.map(i => [i.kana, i]));
  const learned = all.filter(i => i.status !== "locked");
  const count = st => all.filter(i => i.status === st).length;
  const due = learned.filter(i => i.due <= Date.now() / 1000).length;
  const tricky = learned.filter(i => i.missed_week).sort((a, b) => b.missed_week - a.missed_week).slice(0, 8);
  const writable = learned.filter(i => i.kana.length === 1);  // combos like きゃ are two kana already written
  const next = groups.get(data.next_group);
  const onPanel = run => { learnOnPanel(true); window.scrollTo(0, 0); run(); };
  const practise = (pool, mode = "type") => pool.length && onPanel(() => runPractice(body, pool, mode));

  // The card at the top of the side: the set to learn next, or the kana or set last chosen.
  const detail = el("section", { class: "kana-side-card kana-detail", "aria-live": "polite" });
  const cells = new Map();
  let pen = null;  // of the large lantern in the card
  const choose = (cell, groupId) => {
    pen?.stop();
    pen = null;
    body.querySelectorAll(".chosen").forEach(n => n.classList.remove("chosen"));
    cell?.classList.add("chosen");
    if (groupId) body.querySelectorAll(`.lan-line[data-group="${groupId}"]`).forEach(r => r.classList.add("chosen"));
  };
  const reveal = () => showCard(detail, detail.parentNode);

  function showKana(item) {
    choose(cells.get(item.kana)?.cell);
    speak(item.kana);
    const stage = kanaStage(item);
    const lamp = lantern(item.kana, stage);
    const writing = el("div", { class: "kana-writing" });
    const examples = el("div", { class: "kd-words" });
    const pct = kanaPercent(item);
    detail.replaceChildren(
      el("div", { class: "kana-hero" }, lamp.node),
      el("div", { class: "kd-head" },
        el("div", { class: "kd-name" },
          el("span", { class: "kd-romaji" }, item.romaji),
          el("span", { class: `kana-status ${item.status}` }, STATUS_NAME[item.status])),
        speakButton(item.kana)),
      stageSteps(item.kana, stage),
      item.status === "locked" ? "" : el("p", { class: "kd-next" }, nextStage(item)),
      el("p", { class: "kd-record" }, item.status === "locked"
        ? `Not in your reviews yet. It's in the set “${item.group.label}”.`
        : item.reviews
          ? `Answered ${item.reviews} time${item.reviews === 1 ? "" : "s"}, ${pct}% right · ${whenDue(item.due)}`
          : `In your reviews · ${whenDue(item.due)}`),
      item.note ? el("p", { class: "note" }, item.note) : "",
      writing,
      examples,
      el("div", { class: "btn-row" },
        el("a", { class: `btn${item.status === "locked" ? " btn-primary" : ""}`, href: `#learn/${script}/${item.group.id}` },
          item.status === "locked" ? "Learn its set" : "Study its set again"),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => showSet(item.group) }, "See the set")),
    );
    reveal();
    kanaStrokes(item.kana).then(found => {
      if (!writing.isConnected || !lamp.draw(found)) return;
      const mine = pen = lanternPen(lamp);
      writing.replaceChildren(...kanaWriting(mine, lamp));
      mine.play();
    });
    api.get(`/api/kana/examples?script=${script}&kana=${encodeURIComponent(item.kana)}`).then(({ words }) => {
      if (!words.length || !examples.isConnected) return;
      examples.replaceChildren(el("div", { class: "kd-words-head" }, "In words"),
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
    const title = setTitle(group);
    const word = el("p", { class: "kd-record" });
    detail.replaceChildren(
      el("span", { class: "kd-kicker" }, `${group === next ? "Next set" : "Set"} · ${items.length} kana`,
        studied.length ? "" : ` · about ${items.length + 1} minutes`),
      el("h2", { class: "kd-set" }, title),
      ...ropesOf(items).map(part => lanternRope(part.map(i => el("button", { class: "lan-cell", type: "button",
        title: `${i.romaji} · ${STATUS_NAME[i.status]}`, "aria-label": `${i.kana}, ${i.romaji}, ${STATUS_NAME[i.status]}`, onclick: () => showKana(i) },
        lantern(i.kana, kanaStage(i)).node)))),
      studied.length
        ? el("p", { class: "kd-record" }, `${knownHere} of ${items.length} known${studied.length > knownHere ? ` · ${studied.length - knownHere} still learning` : ""}`)
        : el("p", { class: "kd-record" }, "You'll hear each one and write it on its lantern, then light them all with a quick check."),
      studied.length ? "" : word,
      el("div", { class: "kd-actions" },
        el("a", { class: "btn btn-primary", href: `#learn/${script}/${group.id}` },
          studied.length ? "Study it again" : `Learn ${title.replace(/^The /, "the ")}`),
        studied.length
          ? el("button", { class: "btn", type: "button", onclick: () => practise(items) }, "Practise it")
          : el("button", { class: "btn btn-ghost", type: "button", onclick: () => onPanel(() => checkLesson(body, kanaLesson(script, group))) },
            "I know these: quick check")),
      studied.length ? "" : el("button", { class: "link-btn kd-other", type: "button", onclick: pickRow }, "or pick another row"),
    );
    if (!studied.length) {
      api.get(`/api/kana/examples?script=${script}&kana=${encodeURIComponent(items[0].kana)}&limit=1`).then(({ words }) => {
        const w = words[0];
        if (w && word.isConnected) word.replaceChildren("A word with ", el("span", { lang: "ja" }, items[0].kana), ": ",
          el("a", { href: `#words/${w.id}`, lang: "ja" }, w.word), `, ${w.meaning.split(/[,;(]/)[0].trim()}`);
      }).catch(() => {});
    }
    if (!quiet) reveal();
  }

  // Which lanterns light up now: all of them the first time today, then only what has changed.
  const key = `kana.lanterns.${script}`, today = new Date().toDateString();
  const stages = Object.fromEntries(all.map(i => [i.kana, kanaStage(i)]));
  const fresh = prefs.get(key, null)?.day !== today;
  const from = lanternStart(prefs.get(key, null), stages, today);
  prefs.set(key, { day: today, stages });

  let hung = 0;
  const ropes = block => block.ids.map(id => groups.get(id)).filter(Boolean).flatMap(group => kanaRows(group, block.cols).map(([head, row]) => {
    const line = lanternRope(row.map(found => {
      if (!found) return el("span", { class: "lan-gap" });
      const item = byKana.get(found.kana), pct = kanaPercent(item), weak = isWeakKana(item);
      const lamp = lantern(item.kana, from[item.kana]);
      const cell = el("button", { class: `lan-cell${weak ? " weak" : ""}`, type: "button",
        title: `${item.kana} ${item.romaji} · ${STATUS_NAME[item.status]}${pct === null ? "" : ` · ${pct}% right`}`,
        "aria-label": `${item.kana}, ${item.romaji}, ${STATUS_NAME[item.status]}${pct === null ? "" : `, ${pct}% right`}`,
        onclick: () => showKana(item) },
        el("span", { class: `lan-sway${stages[item.kana] ? " lit" : ""}`, style: `--d:-${(hung++ * .73 % 5.4).toFixed(2)}s` }, lamp.node),
        el("small", {}, item.romaji));
      cells.set(item.kana, { cell, lamp });
      return cell;
    }), el("button", { class: "lan-tag", type: "button", lang: "ja", title: `${group.label}: see the set`,
      "aria-label": `${group.label}: see the set`, onclick: () => showSet(group) }, head));
    line.dataset.group = group.id;
    if (group === next) line.classList.add("next");
    return line;
  }));
  const vowels = block => el("div", { class: "lan-line tagged lan-cols", style: `--n:${block.cols.length}`, "aria-hidden": "true" },
    el("span"), block.cols.map(c => el("span", {}, c)));
  const blocks = KANA_BLOCKS.map(block => {
    const lines = ropes(block), per = Math.ceil(lines.length / block.sides);
    return el("section", { class: "lan-block" },
      el("h3", {}, block.title, el("span", { class: "muted" }, ` · ${block.note}`)),
      el("div", { class: "lan-sides", style: `--sides:${block.sides}`, role: "group", "aria-label": block.title },
        Array.from({ length: block.sides }, (_, i) => el("div", { class: "lan-side" }, vowels(block), lines.slice(i * per, (i + 1) * per)))));
  });
  const lit = learned.length / all.length;
  const chart = el("div", { class: "lan-chart" },
    el("div", { class: "lan-top" },
      el("p", {}, el("b", {}, `${learned.length} of ${all.length}`), " lit · ", el("b", {}, count("known") + count("mastered")), " known · ",
        due ? `${due} due now` : "nothing due right now"),
      lightLegend()),
    blocks,
    el("p", { class: "lan-note" }, "Choose any kana to hear it, write it and see words with it, or the first kana of a row for the set. " +
      "Your answers in reviews make a lantern brighter: Learning, then Known, then Mastered. A miss takes it back to an ember."));
  // "or pick another row": to the chart, on the first set's button
  function pickRow() {
    chart.scrollIntoView({ behavior: motionOK() ? "smooth" : "auto", block: "start" });
    [...chart.querySelectorAll(".lan-line[data-group]")].find(r => !r.classList.contains("next") && !groups.get(r.dataset.group).unlocked)
      ?.querySelector(".lan-tag").focus({ preventScroll: true });
  }

  const trickyCard = el("section", { class: "kana-side-card" },
    el("h3", {}, "Tricky this week"),
    tricky.length
      ? [el("p", { class: "muted" }, "The ones you missed in your reviews in the last seven days:"),
        el("div", { class: "kana-tricky" }, tricky.map(i => el("button", { class: "kana-tricky-chip", type: "button", lang: "ja",
          title: `Missed ${i.missed_week} time${i.missed_week === 1 ? "" : "s"} this week`, onclick: () => showKana(i) },
          i.kana, el("span", { lang: "en" }, i.romaji)))),
        el("button", { class: "btn", type: "button", onclick: () => practise(tricky) }, "Practise these freely")]
      : el("p", { class: "muted" }, learned.length ? "Nothing missed in the last seven days." : "The kana you miss in your reviews come here."),
    learned.length ? el("button", { class: "link-btn", type: "button", onclick: () => practise(learned) },
      `Practise all ${learned.length} you've learned`) : "",
    el("span", { class: "kana-side-note" }, "Free practice doesn't change your review schedule"));
  const writingCard = el("section", { class: "kana-side-card" },
    el("h3", {}, "Writing"),
    el("p", { class: "muted" }, "Write the kana you've learned from their reading; the app checks each stroke."),
    writable.length >= 4
      ? el("button", { class: "link-btn", type: "button", onclick: () => practise(writable, "write") }, "Practise writing")
      : el("p", { class: "muted" }, "Learn a set first."),
    el("a", { class: "kana-side-more", href: "#practice" }, "More ways to practise"));

  body.replaceChildren(lanternScene("chart", .12 + lit * .8, el("div", { class: "kana-layout" }, chart,
    el("div", { class: "kana-side" }, detail, trickyCard, writingCard))));
  if (fresh) letDown(chart.querySelectorAll(".lan-line[data-group]"));
  lightUp(all.filter(i => from[i.kana] !== stages[i.kana]), i => cells.get(i.kana).lamp, kanaStage);
  if (next) showSet(next, true);
  else detail.replaceChildren(el("p", { class: "muted" }, "You've learned every set. Choose any kana or set to see how it's going."));
}

// Under the large lantern: its strokes again, or writing them, over a guide or from memory (kept in
// `pref`). onWritten(result, say) hears how it went.
function kanaWriting(pen, lamp, { pref = "write.kanaMode", onWritten } = {}) {
  const status = el("p", { class: "kana-say", role: "status" });
  const say = (text, kind = "") => { status.textContent = text; status.className = `kana-say ${kind}`; };
  const n = lamp.chars.map(c => lamp.strokes[c].length);
  const rest = () => { modes.hidden = true; say(`${n.join(" + ")} stroke${n.length === 1 && n[0] === 1 ? "" : "s"}`); };
  const start = mode => {
    prefs.set(pref, mode);
    modes.hidden = false;
    modes.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
    pen.write({ guide: mode === "trace", say, onDone: result => { modes.hidden = true; onWritten?.({ mode, ...result }, say); } });
  };
  const modes = el("div", { class: "segmented", hidden: true, role: "group", "aria-label": "How to write it" }, [["trace", "Trace"], ["memory", "From memory"]].map(([mode, label]) =>
    el("button", { type: "button", "data-mode": mode, onclick: () => start(mode) }, label)));
  rest();
  return [status, modes, el("div", { class: "btn-row" },
    el("button", { class: "btn btn-ghost", type: "button", onclick: () => { rest(); pen.play(); } }, icon("replay"), "Watch it"),
    el("button", { class: "btn btn-ghost", type: "button", onclick: () => start(prefs.get(pref, "trace")) }, icon("pen"), "Write it"))];
}

/* ---------- a lesson: each kana or kanji written on its lantern, then every lantern lit ---------- */

// Items shared out over cords, at most `most` to each: six in a lesson.
const ropesOf = (items, most = 6) => {
  const per = items.length <= most ? items.length : Math.ceil(items.length / Math.ceil(items.length / most));
  return Array.from({ length: Math.ceil(items.length / per) }, (_, i) => items.slice(i * per, (i + 1) * per));
};

// The evening a lesson is held in: its cord along the top, the lantern of the moment large below, what
// it is on its left and what to do on its right. A lantern done with flies to its place on the cord.
function lanternRoom(body, lesson, { kicker, title, sub, action, onPick }) {
  const say = el("div", { class: "lan-say" }), big = el("div", { class: "lan-big" }), act = el("div", { class: "lan-do" });
  const slots = lesson.items.map((item, i) => {
    const lamp = lantern(item.char);
    const name = el("small", {}, item.name);
    const cell = el(onPick ? "button" : "span", { class: "lan-cell empty", ...(onPick
      ? { type: "button", disabled: true, "aria-label": `${item.char}, ${item.name}: see it again`, onclick: () => onPick(i) } : {}) },
      el("span", { class: "lan-sway", style: `--d:-${(i * .73).toFixed(2)}s` }, lamp.node), name);
    return { cell, lamp, name };
  });
  let current = null, at = -1;
  const setEmpty = (i, empty) => { slots[i].cell.classList.toggle("empty", empty); if (onPick) slots[i].cell.disabled = empty; };
  const stage = el("div", { class: "lan-stage" }, say, big, act);
  const cords = ropesOf(slots).map(part => lanternRope(part.map(s => s.cell)));
  body.replaceChildren(el("div", { class: "set-page" },
    el("div", { class: "page-top set-top" },
      el("header", { class: "page-head" }, el("a", { class: "back", href: lesson.back.href }, `← ${lesson.back.label}`),
        el("span", { class: "page-kicker" }, kicker), el("h1", {}, title), el("p", { class: "muted" }, sub)), action),
    lanternScene("room", .3, el("div", { class: `lan-string${cords.length > 1 ? " wide" : ""}` }, cords), stage)));
  // On a phone, straight to the lantern: the heading would leave it below the screen.
  if (matchMedia("(max-width: 640px)").matches) body.querySelector(".lantern-scene").scrollIntoView();
  else window.scrollTo(0, 0);

  // The lantern of the moment comes down on its cord.
  function bring(i) {
    at = i;
    setEmpty(i, true);
    current = lantern(lesson.items[i].char);
    big.append(current.node);
    anim(current.node, motionOK()
      ? [{ transform: "translateY(-70px) rotate(-5deg)", opacity: 0 }, { transform: "rotate(3deg)", opacity: 1, offset: .55 }, { transform: "rotate(-1.4deg)", offset: .8 }, { transform: "none" }]
      : [{ opacity: 0 }, { opacity: 1 }], { duration: motionOK() ? 1000 : 160, easing: "cubic-bezier(.2,.75,.3,1)" });
    return current;
  }
  // It goes to its place on the cord, which swings; the next one may already be coming.
  function hang({ fly = true, named = true } = {}) {
    if (!current) return;
    const lamp = current, i = at, slot = slots[i];
    current = null; at = -1;
    slot.lamp.set(lamp.v);
    slot.name.classList.toggle("off", !named);
    const land = () => { lamp.node.remove(); if (at !== i) setEmpty(i, false); };
    if (!fly || !motionOK()) return land();
    const a = lamp.node.getBoundingClientRect(), b = slot.lamp.node.getBoundingClientRect(), box = big.getBoundingClientRect();
    const dx = b.left - a.left, dy = b.top - a.top, s = b.width / a.width;
    lamp.node.classList.add("flying");
    lamp.node.style.cssText = `left:${a.left - box.left}px;top:${a.top - box.top}px;width:${a.width}px`;
    anim(lamp.node, [{ transform: "none" }, { transform: `translate(${dx * .42}px, ${dy * .72}px) scale(${1 + (s - 1) * .62})`, offset: .55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${s})` }], { duration: 680, easing: "cubic-bezier(.5,.05,.25,1)", fill: "forwards" })
      .finished.then(() => { land(); swing(slot.cell.parentNode); }, land);
  }
  function swing(cord) {
    if (!motionOK()) return;
    cord.querySelectorAll(".lan-cell .lantern").forEach((n, i) => anim(n, [0, 3.4, -2, 0].map(r => ({ rotate: `${r}deg` })), { duration: 1100, delay: i * 50, easing: "ease-in-out" }));
  }
  return { say, act, stage, slots, cords, bring, hang, swing, setEmpty };
}

// The items one at a time: heard, watched being written, written over, then hung on the cord.
// `lesson` says what is learned: its items ({char, name}), title, what to show beside a lantern
// (about), what to say (sound), how it's asked in the check (ask) and how it's kept (save).
function studyLesson(body, lesson) {
  const { items } = lesson;
  const check = () => checkLesson(body, lesson);
  const room = lanternRoom(body, lesson, { kicker: lesson.kicker, sub: lesson.intro,
    title: [lesson.title, " ", items.length <= 6 ? el("span", { class: "set-title-kana", lang: "ja" }, items.map(it => it.char).join(" ")) : ""],
    action: el("button", { class: "btn", type: "button", onclick: check }, "I already know these: quick check"), onPick: n => show(n) });
  let i = -1, pen = null, turn = 0;

  const next = () => i < items.length - 1 ? show(i + 1) : check();

  function show(n) {
    if (n === i || n < 0) return;
    const forward = n > i, mine = ++turn;
    pen?.stop();
    pen = null;
    room.hang({ fly: forward });
    i = n;
    const item = items[i];
    const lamp = room.bring(i);
    room.say.replaceChildren(el("b", { class: `lan-reading${item.name.length > 7 ? " long" : ""}` }, item.name),
      el("span", { class: "muted" }, `${i + 1} of ${items.length}`), ...lesson.about(item));
    const status = el("p", { class: "kana-say", role: "status" });
    const say = (text, kind = "") => { status.textContent = text; status.className = `kana-say ${kind}`; };
    const written = () => { if (mine === turn && lesson.movesOn) next(); };
    const watch = async () => {
      say("Watch how it's written.");
      if (await pen.play() && mine === turn) later(() => { if (mine === turn) pen.write({ say, onDone: written }); }, 500);
    };
    const again = el("button", { class: "btn btn-ghost", type: "button", hidden: true, onclick: () => watch() }, icon("replay"), "Watch again");
    room.act.replaceChildren(status,
      el("button", { class: "btn btn-primary", type: "button", onclick: next }, i < items.length - 1 ? ["Next: ", el("span", { lang: "ja" }, items[i + 1].char)] : "Light them"),
      again,
      el("button", { class: "btn btn-ghost", type: "button", onclick: () => speak(lesson.sound(item)) }, icon("sound"), "Hear it"),
      i ? el("button", { class: "btn btn-ghost", type: "button", onclick: () => show(i - 1) }, "Back") : "",
      el("p", { class: "hint lan-keys" }, el("kbd", {}, "←"), " ", el("kbd", {}, "→"), " to move, ", el("kbd", {}, "Space"), " to hear it"));
    [room.say, room.act].forEach(side => rise(side, 160));
    say("Listen, then say it out loud.");
    speak(lesson.sound(item));

    lesson.strokes.then(found => {
      if (mine !== turn) return;
      if (!lamp.draw(found)) return say("Listen, then say it out loud. Stroke order isn't installed on this computer.");
      pen = lanternPen(lamp);
      again.hidden = false;
      watch();
    });
  }

  addKeyHandler(e => {
    if (e.target.closest?.("input, textarea, canvas")) return;
    const onControl = !!e.target.closest?.("button, a");  // Enter and Space press it instead
    if (e.key === "ArrowRight" || (e.key === "Enter" && !onControl)) { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft") show(i - 1);
    else if (e.key === " " && !onControl) { e.preventDefault(); speak(lesson.sound(items[i])); }
  });

  show(0);
}

// The quick check: each right answer lights its lantern; a miss comes back.
function checkLesson(body, lesson) {
  cleanups.forEach(fn => fn());
  cleanups = [];
  const { items } = lesson;
  const queue = shuffle(items.map((_, i) => i));
  const progress = el("p", { class: "muted", role: "status" });
  const room = lanternRoom(body, lesson, { kicker: "Quick check", title: lesson.title, sub: lesson.checkIntro, action: progress });
  room.stage.classList.add("asking");
  room.slots.forEach((slot, i) => { room.setEmpty(i, false); slot.name.classList.add("off"); });
  if (lesson.onKey) addKeyHandler(lesson.onKey);
  let lit = 0;

  function ask() {
    progress.textContent = `${lit} of ${items.length} lit`;
    if (!queue.length) return finish();
    const i = queue[0], item = items[i], stage = Math.max(1, kanaStage(item));
    let state = "asking";
    const lamp = room.bring(i);
    const result = el("p", { class: "kana-say", role: "status" });
    const go = el("button", { class: "btn btn-primary", type: "button", hidden: true, onclick: () => advance() }, "Continue");
    const answered = right => {
      if (state !== "asking") return;
      state = right ? "right" : "wrong";
      speak(lesson.sound(item));
      result.className = `kana-say ${right ? "ok" : "bad"}`;
      result.textContent = right ? `✓ ${item.name}` : `✗ It's “${item.name}”. It comes back in a moment.`;
      if (lesson.showAfter) { room.say.replaceChildren(...lesson.about(item)); rise(room.say); }
      if (right) lamp.light(stage, 1200); else lamp.flicker();
      if (right && lesson.movesOn) later(advance, 1350);
      else { go.hidden = false; go.focus({ preventScroll: true }); }
    };
    room.say.replaceChildren();
    const question = lesson.ask(item, answered, () => { if (state !== "asking") advance(); });
    room.act.replaceChildren(question.node, result, go);
    question.start?.();

    function advance() {
      if (state === "gone") return;  // Enter and the auto-advance timer can both fire
      const right = state === "right";
      state = "gone";
      queue.shift();
      if (right) { lit++; lamp.set(stage); }
      else queue.splice(Math.min(queue.length, 2 + Math.floor(Math.random() * 2)), 0, i);
      room.hang({ named: right });
      ask();
    }
  }

  async function finish() {
    room.say.replaceChildren();
    room.act.replaceChildren();
    try {
      const { added } = await lesson.save();
      refreshBadge();
      later(() => {
        room.cords.forEach(room.swing);
        if (motionOK()) room.slots.forEach((s, n) => anim(s.lamp.halo, [{ scale: 1, opacity: .24 }, { scale: 1.5, opacity: .75 }, { scale: 1, opacity: .24 }],
          { duration: 1000, delay: n * 110, easing: "ease-in-out" }));
        const done = el("div", { class: "lan-done" },
          el("h2", {}, `You ${added ? "learned" : "went over"} `, lesson.finished),
          el("p", {}, added
            ? `${added} ${lesson.kind} ${added === 1 ? "is" : "are"} now Learning. They're in your reviews, and come back right before you'd forget them.`
            : "These were already in your reviews."),
          el("div", { class: "btn-row" },
            el("a", { class: "btn btn-primary", href: lesson.back.href }, lesson.back.see),
            el("a", { class: "btn", href: "#review" }, "Review now"),
            // The address may be this lesson's own, which wouldn't open anything by itself.
            el("a", { class: "btn btn-ghost", href: lesson.next.href, onclick: e => { if (location.hash === lesson.next.href) { e.preventDefault(); route(); } } }, lesson.next.label)));
        room.stage.replaceChildren(done);
        rise(done);
      }, motionOK() ? 700 : 0);
    } catch (err) {
      showError(err);
      room.act.replaceChildren(el("button", { class: "btn btn-primary", type: "button", onclick: finish }, "Try again"));
    }
  }

  ask();
}

// A word beside a lantern: its writing, its sound, its reading and meaning.
const lanternWord = (word, reading, meaning, href) => [
  el(href ? "a" : "b", { href, lang: "ja" }, word), speakButton(reading),
  el("span", { class: "muted" }, word !== reading ? [el("span", { lang: "ja" }, reading), ", "] : "", firstSense(meaning))];

// A set of kana as a lesson: their readings typed in the check.
function kanaLesson(script, group, kicker = "") {
  const title = setTitle(group);
  $("#learn-panel").classList.add("bare");
  return {
    items: group.items.map(item => ({ ...item, char: item.kana, name: item.romaji })),
    kind: "kana", title, kicker, finished: title.replace(/^The /, "the "), movesOn: true,
    intro: "Write each kana on its lantern. Then a quick check lights them, and they go into your reviews.",
    checkIntro: "Type each kana's reading to light its lantern. Misses come back until you get them.",
    back: { href: "#learn", label: "Kana chart", see: "See it on the chart" },
    next: { href: `#learn/${script}/next`, label: "Learn the next set" },
    strokes: kanaStrokes(group.items.map(item => item.kana).join("")),  // once for the whole set
    sound: item => item.kana,
    about(item) {
      const word = el("div", { class: "lan-word", hidden: true });
      api.get(`/api/kana/examples?script=${script}&kana=${encodeURIComponent(item.kana)}&limit=1`).then(({ words: [w] }) => {
        if (!w) return;
        word.replaceChildren(...lanternWord(w.word, w.reading, w.meaning, `#words/${w.id}`));
        word.hidden = false;
      }).catch(() => {});
      return [item.note ? el("p", { class: "lan-remember" }, item.note) : "", word];
    },
    ask(item, answered, goOn) {
      const input = el("input", { class: "answer", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
        placeholder: "romaji", "aria-label": "Reading in romaji" });
      input.addEventListener("keydown", e => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        if (input.readOnly) return goOn();
        if (!input.value.trim()) return;
        const right = isCorrect(item, input.value);
        input.readOnly = true;
        input.classList.add(right ? "ok" : "bad");
        answered(right);
      });
      return { node: el("label", {}, el("span", { class: "muted" }, "How is it read?"), input), start: () => input.focus({ preventScroll: true }) };
    },
    save: () => api.post("/api/kana/unlock", { script, group: group.id }),
  };
}
