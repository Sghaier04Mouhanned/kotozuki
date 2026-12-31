"use strict";

// Kotozuki's page, part 12 of 13: about you, the welcome page, legal pages, credits, sign-in and plans. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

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

// What Sensei might say first, sketched from the answers: a line for the level, the goal, and an
// example question from the first thing they enjoy.
const ABOUT_LEVEL_LINE = {
  beginner: "We'll start with the kana.", some_kana: "We'll finish the kana together.", kana: "We'll build on the words you know.",
  n5: "Let's use the grammar you've learned.", n4: "Let's use the grammar you've learned.",
  n3: "Let's talk, and I'll correct as we go.", n2: "Let's talk, and I'll correct as we go.", n1: "Let's talk, and I'll correct as we go.",
};
const ABOUT_LIKES = ["Food", "Music", "Anime", "Travel", "Football", "Games"];
const ABOUT_EXAMPLES = [
  [/food|cook|ramen|sushi|eat/i, "ラーメンが すきですか。"], [/music|song|sing|guitar|piano/i, "どんな おんがくを ききますか。"],
  [/anime|manga|ghibli/i, "どの アニメが すきですか。"], [/travel|trip|kyoto|tokyo/i, "きょうとへ いきたいですか。"],
  [/football|soccer|sport|tennis|basket|run/i, "サッカーを しますか。"], [/game/i, "どんな ゲームを しますか。"],
];

async function renderAbout() {
  const body = $("#about-body");
  body.classList.add("bare");
  const data = await api.get("/api/profile");
  const p = data.profile || {};
  const firstTime = data.ask;
  const next = ["tutor", "talk", "board"].includes(routeArg) ? routeArg : "tutor";

  const choice = (type, group, value, label, checked) =>
    el("label", { class: "chip" }, el("input", { type, name: group, value, checked }), label);
  const name = el("input", { class: "signin-input about-input", id: "about-name", maxlength: 40, value: p.name || "",
    autocomplete: "given-name", placeholder: "Your name or a nickname" });
  const interests = el("input", { class: "signin-input about-input", id: "about-likes", maxlength: 200, value: p.interests || "",
    placeholder: "e.g. cooking, football, Studio Ghibli" });
  const levels = el("div", { class: "chips", role: "radiogroup", "aria-labelledby": "about-level-l" },
    Object.entries(LEVEL_CHOICES).map(([v, label]) => choice("radio", "about-level", v, label, p.level === v)));
  const reasons = el("div", { class: "chips", role: "group", "aria-labelledby": "about-why-l" },
    Object.entries(REASON_CHOICES).map(([v, label]) => choice("checkbox", "about-reason", v, label, (p.reasons || []).includes(v))));
  const goals = el("div", { class: "chips", role: "radiogroup", "aria-labelledby": "about-goal-l" },
    Object.entries(GOAL_CHOICES).map(([v, label]) => choice("radio", "about-goal", v, label, (p.jlpt_goal || "") === v)));
  // Quick picks for what they enjoy: each adds itself to the text, or takes itself out.
  const likeWords = () => interests.value.split(",").map(w => w.trim()).filter(Boolean);
  const likeChips = ABOUT_LIKES.map(word => el("button", { class: "chip", type: "button", onclick: () => {
    const words = likeWords();
    const at = words.findIndex(w => w.toLowerCase() === word.toLowerCase());
    if (at === -1) words.push(word); else words.splice(at, 1);
    interests.value = words.join(", ").slice(0, 200);
    update();
  } }, word));
  const error = el("p", { class: "feedback bad signin-error", role: "alert" });
  const saveBtn = el("button", { class: "btn btn-primary", type: "submit" }, firstTime ? "Save and meet Sensei" : "Save");

  const hello = el("span", { lang: "ja", class: "about-hello" });
  const greeting = el("span", {});
  const example = el("span", { lang: "ja", class: "about-example" });
  const bubble = el("div", { class: "about-bubble" }, hello, greeting, example);
  let shown = "";
  function update() {
    const level = levels.querySelector("input:checked")?.value;
    const goal = goals.querySelector("input:checked")?.value;
    const n = name.value.trim();
    const likes = likeWords();
    likeChips.forEach(c => {
      const on = likes.some(w => w.toLowerCase() === c.textContent.toLowerCase());
      c.classList.toggle("active", on);
      c.setAttribute("aria-pressed", String(on));
    });
    const text = [`こんにちは${n ? `、${n}さん` : ""}！`,
      `${ABOUT_LEVEL_LINE[level] || "Tell me what you know, and we'll start there."}${/^N\d$/.test(goal || "") ? ` On to ${goal}.` : ""}`,
      (ABOUT_EXAMPLES.find(([re]) => re.test(likes.join(" "))) || [null, "きょうは なにを しましたか。"])[1]];
    if (text.join("|") === shown) return;
    const first = !shown;
    shown = text.join("|");
    [hello.textContent, greeting.textContent, example.textContent] = text;
    if (!first) anim(bubble, [{ opacity: .4 }, { opacity: 1 }], { duration: 200 });
  }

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

  const group = (id, legend, hint, control) => el("div", { class: "about-field" },
    el("span", { class: "about-legend", id }, legend, hint ? el("span", { class: "muted" }, ` ${hint}`) : ""), control);
  const form = el("form", { class: "lesson-part lesson-page-main about-form", onsubmit: e => {
    e.preventDefault();
    save({
      name: name.value.trim(),
      level: levels.querySelector("input:checked")?.value || null,
      reasons: [...reasons.querySelectorAll("input:checked")].map(i => i.value),
      jlpt_goal: goals.querySelector("input:checked")?.value || null,
      interests: interests.value.trim(),
    }, "Saved. Sensei will use this from your next message.");
  } },
    el("div", { class: "about-field" }, el("label", { class: "about-legend", for: "about-name" }, "What should Sensei call you?"), name),
    group("about-level-l", "How much Japanese do you know?", null, levels),
    group("about-why-l", "Why are you learning?", "Pick any.", reasons),
    group("about-goal-l", "Are you aiming for a JLPT level?", null, goals),
    el("div", { class: "about-field" },
      el("label", { class: "about-legend", for: "about-likes" }, "What do you enjoy?",
        el("span", { class: "muted" }, " Sensei uses it for example sentences.")),
      el("div", { class: "chips", role: "group", "aria-label": "Quick picks" }, likeChips),
      interests),
    error,
    el("div", { class: "btn-row about-actions" }, saveBtn,
      firstTime ? el("button", { class: "btn btn-ghost", type: "button",
        onclick: () => save({}, "Skipped. You can tell Sensei about yourself later from the About you button.") }, "Skip for now")
        : el("a", { class: "btn btn-ghost", href: `#${next}` }, "Cancel")));
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  update();

  body.replaceChildren(el("div", { class: "about-layout-page" },
    el("header", { class: "page-head" },
      firstTime ? el("span", { class: "page-kicker" }, "Before you meet Sensei · all optional") : el("a", { class: "back", href: `#${next}` }, "← Sensei"),
      el("h1", {}, "About you"),
      el("p", { class: "muted" }, "A few questions so Sensei can teach at your level and pick examples you care about. ",
        "You can change them any time from the About you button next to Sensei.")),
    el("div", { class: "lesson-page-layout" },
      form,
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "about-preview-h" },
          el("h2", { id: "about-preview-h" }, "How Sensei might start"),
          el("div", { class: "about-preview" }, el("span", { class: "about-sensei", lang: "ja", "aria-hidden": "true" }, "先"), bubble),
          el("span", { class: "muted about-sketch" }, "A sketch of the tone, not a real reply.")),
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "about-where-h" },
          el("h2", { id: "about-where-h" }, "Where it goes"),
          el("p", { class: "muted" }, "Your answers are saved with your progress and sent to the AI along with your messages, " +
            "so Sensei can use them. Nothing else is shared."))))));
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

  // Sensei: what it does, beside a correction like the ones it makes
  const point = (title, text) => el("li", {}, el("b", {}, title), " ", el("span", { class: "muted" }, text));
  const sensei = el("section", { class: "welcome-section welcome-sensei" },
    el("div", { class: "welcome-sensei-text fade-up" },
      el("h2", {}, "Sensei, when you want a teacher"),
      el("p", {}, `A patient AI teacher that knows your level. Free learners get ${plans.free.sensei} replies and one story every day.`),
      el("ul", { class: "welcome-points" },
        point("Ask anything.", "Sensei answers at your level, explains why, and corrects the sentences you write."),
        point("Talk.", `Speak Japanese out loud in ${n.scenes} everyday scenes, from ordering at a café to checking in at a hotel, and hear Sensei answer.`),
        point("Stories.", "A new short story each day, written with the words you already know, and questions to check you understood."))),
    el("div", { class: "welcome-chat fade-up", "aria-label": "An example: Sensei corrects a sentence" },
      el("p", { class: "welcome-chat-you", lang: "ja" }, "きのう 学校を 行きました。"),
      el("div", { class: "welcome-chat-sensei" },
        el("p", {}, "Almost. ", el("span", { lang: "ja" }, "きのう 学校", el("b", {}, "に"), " 行きました。")),
        el("p", { class: "muted" }, el("span", { lang: "ja" }, "行く"), " takes the place you go to with ", el("span", { lang: "ja" }, "に"),
          " or ", el("span", { lang: "ja" }, "へ"), ". ", el("span", { lang: "ja" }, "を"), " is for a place you go through, as in ",
          el("span", { lang: "ja" }, "公園を さんぽする"), "."))));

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
  const list = items => el("ul", { class: "plan-perks" }, items.map(item => el("li", {}, item)));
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

  // a question opens to its answer (its height and words, 280 ms); one open at a time
  const faq = (q, ...a) => {
    const button = el("button", { class: "faq-q", type: "button", "aria-expanded": "false" }, el("span", {}, q), icon("next"));
    const item = el("div", { class: "faq" }, button, el("div", { class: "faq-a" }, el("div", {}, el("p", {}, ...a))));
    button.addEventListener("click", () => {
      const open = !item.classList.contains("open");
      item.parentElement.querySelectorAll(".faq.open").forEach(other => {
        other.classList.remove("open");
        other.querySelector(".faq-q").setAttribute("aria-expanded", "false");
      });
      item.classList.toggle("open", open);
      button.setAttribute("aria-expanded", String(open));
    });
    return item;
  };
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

/* ================= privacy policy, terms and credits (public) ================= */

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

// A legal page or the credits: what's on the page listed beside the text, the one in view marked.
// `sections`: [{title, nodes, short}] in order; `short` puts that section in a card.
function legalPage(body, { kicker, title, intro, draft, sections, others }) {
  body.classList.add("bare");
  const slug = t => `legal-${t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  const parts = sections.map(s => ({ ...s, id: slug(s.title) }));
  const links = parts.map(s => el("button", { class: "legal-toc-link", type: "button", onclick: () => {
    document.getElementById(s.id)?.scrollIntoView({ behavior: motionOK() ? "smooth" : "auto", block: "start" });
  } }, s.title));
  const mark = id => links.forEach((l, i) => l.classList.toggle("active", parts[i].id === id));
  const article = el("article", { class: "legal-article" },
    el("div", { class: "legal-head" },
      el("span", { class: "page-kicker" }, kicker),
      el("h1", {}, title),
      intro),
    draft ? el("p", { class: "legal-draft", role: "note" }, el("strong", {}, "Draft. "),
      "This text isn't in force yet: the highlighted parts are still to be filled in.") : "",
    parts.map(s => el("section", { id: s.id, class: `legal-section${s.short ? " legal-short" : ""}`, "aria-label": s.title },
      el("h2", {}, s.title), s.nodes)));
  body.replaceChildren(el("div", { class: "legal-layout" },
    el("nav", { class: "legal-toc", "aria-label": "On this page" },
      el("span", { class: "legal-toc-head" }, "On this page"),
      links,
      el("div", { class: "legal-toc-others" }, others.map(([href, text]) => el("a", { href }, text)))),
    article));
  mark(parts[0]?.id);
  if ("IntersectionObserver" in window) {
    const seen = new IntersectionObserver(entries => {
      const top = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (top) mark(top.target.id);
    }, { rootMargin: "0px 0px -65% 0px" });
    article.querySelectorAll(".legal-section").forEach(s => seen.observe(s));
    onCleanup(() => seen.disconnect());
  }
  window.scrollTo(0, 0);
}

async function renderLegal(name) {
  const body = $(`#${name}-body`);
  const page = await api.get(`/api/legal/${name}`);
  const text = el("div");
  text.innerHTML = legalHtml(page.markdown);
  // Split the text at its headings: the title and the lines before the first section become the head.
  const nodes = [...text.children];
  const h1 = nodes.find(n => n.tagName === "H1");
  let first = nodes.findIndex(n => n.tagName === "H2");
  if (first === -1) first = nodes.length;
  const intro = el("div", { class: "legal-text legal-intro" }, nodes.slice(0, first).filter(n => n !== h1));
  const sections = [];
  for (const n of nodes.slice(first)) {
    if (n.tagName === "H2") sections.push({ title: n.textContent, nodes: [], short: /short version/i.test(n.textContent) });
    else sections.at(-1).nodes.push(n);
  }
  sections.forEach(s => { s.nodes = el("div", { class: "legal-text" }, s.nodes); });
  legalPage(body, {
    kicker: "For the Kotozuki website", title: h1?.textContent || (name === "privacy" ? "Privacy policy" : "Terms of use"),
    intro, draft: page.draft, sections,
    others: name === "privacy" ? [["#terms", "Terms of use"], ["#credits", "Credits & licences"]]
      : [["#privacy", "Privacy policy"], ["#credits", "Credits & licences"]],
  });
}

async function renderCredits() {
  const body = $("#credits-body");
  const data = await api.get("/api/credits");
  const link = (href, text) => el("a", { href, target: "_blank", rel: "noopener" }, text);
  legalPage(body, {
    kicker: "What Kotozuki is built on", title: "Credits & licences",
    intro: el("p", { class: "muted" }, data.intro, " Licence: ", link(data.licence.url, data.licence.name),
      ". Source code: ", link(data.source, data.source.replace("https://", "")), "."),
    sections: data.sections.map(section => ({ title: section.title, nodes: [
      section.note ? el("p", { class: "hint" }, section.note) : "",
      section.voices ? el("p", { class: "credits-voices", lang: "ja" }, data.voices.map(v => `VOICEVOX:${v}`).join("、")) : "",
      el("ul", { class: "credits-list" }, section.items.map(item => el("li", {},
        link(item.url, item.name), " ", el("span", { class: "muted" }, `by ${item.by}`), ": ", item.use, ".",
        el("span", { class: "credits-licence" }, item.licence)))),
    ] })),
    others: [["#privacy", "Privacy policy"], ["#terms", "Terms of use"]],
  });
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
  el("h2", { class: "signin-title" }, title),
  text ? el("p", { class: "muted" }, text) : "");

// The sign-in page: a few words beside the card. The card's content (the email form, then "check your
// email") comes in from 8 px to the right when it changes.
function signInCard(...children) {
  let body = $("#signin-body");
  body.classList.add("bare");
  let card = body.querySelector(".signin-card");
  const fresh = !card;
  if (fresh) {
    card = el("section", { class: "panel signin-card", "aria-label": "Sign in" });
    body.replaceChildren(el("div", { class: "signin-layout" },
      el("div", { class: "signin-intro" },
        svg("svg", { class: "signin-moon", viewBox: "0 0 40 40", "aria-hidden": "true" }),
        el("h1", {}, "Pick up where you left off"),
        el("p", { class: "muted" }, "Your progress is saved to your account, so you can carry on from any device. ",
          "No password to remember: the first link also creates your account."),
        el("a", { href: "#welcome" }, "What's in Kotozuki?")),
      card));
    body.querySelector(".signin-moon").innerHTML = `<circle cx="20" cy="20" r="18" class="moon-dark"/><path class="moon-lit" d="${moonPath(20, 20, 18, .2)}"/>`;
  }
  const inner = el("div", { class: "signin-card-body" }, ...children);
  card.replaceChildren(inner);
  if (!fresh) anim(inner, motionOK() ? [{ opacity: 0, transform: "translateX(8px)" }, { opacity: 1, transform: "none" }]
    : [{ opacity: 0 }, { opacity: 1 }], { duration: motionOK() ? 420 : 160 });
}

async function renderSignIn(email = "") {
  const notice = SIGN_IN_NOTICES[account.notice];
  account.notice = null;  // said once: afterwards the visitor's links lead to the landing page again
  const error = el("p", { class: "feedback bad signin-error", role: "alert" });
  const input = el("input", { class: "signin-input", id: "signin-email", type: "email", name: "email", autocomplete: "email",
    required: true, maxlength: 254, placeholder: "you@example.com", value: email });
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
  signInCard(
    signInHead("Sign in to Kotozuki", "Enter your email and we'll send you a link."),
    notice ? el("p", { class: `signin-notice ${notice[0]}`, role: "status" }, notice[1]) : "",
    el("label", { class: "signin-label", for: "signin-email" }, "Email address"),
    form, error,
    el("p", { class: "signin-terms" }, "By continuing, you confirm you're 18 or older and agree to the ",
      el("a", { href: "#terms" }, "terms of use"), " and the ", el("a", { href: "#privacy" }, "privacy policy"), "."));
  input.focus();
}

function showLinkSent(email, testLink, testCode) {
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
  signInCard(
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
  slot.hidden = false;
  if (!account.website) {  // the local app: no account, a link to its data
    slot.replaceChildren(el("a", { class: "side-account", href: "#account" }, icon("user"), el("span", {}, "Account & data")));
    return;
  }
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
  const meter = (label, cap, i) => el("div", { class: "account-meter" },
    el("div", { class: "account-meter-head" }, el("span", {}, label), el("span", { class: "muted" }, `${a[cap].used} of ${a[cap].limit} used`)),
    el("div", { class: "account-meter-bar" },
      el("i", { class: "grows", style: `width:${Math.min(100, a[cap].used / Math.max(1, a[cap].limit) * 100)}%;animation-delay:${150 + i * 50}ms` })));
  return [
    el("section", { class: "lesson-part account-card", "aria-labelledby": "account-plan-h" },
      el("div", { class: "lesson-part-head" }, el("h2", { id: "account-plan-h" }, "Your plan"), el("span", { class: "muted" }, plus ? "Plus" : "Free")),
      meter("Sensei replies today", "sensei", 0),
      meter(plus ? "Story calls today" : "Stories today", "story", 1),
      subscriptionFacts(info?.subscription, info?.given_plan),
      el("p", { class: "muted" }, `They start again at midnight UTC, in ${untilReset()}. `,
        "Lessons, reviews, kana, kanji, reading, listening and mock tests have no limit. Deleting your account doesn't reset the allowances.")),
    plus ? "" : upgradeCard(),
  ];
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
  return el("section", { class: "lesson-part account-card account-app", "aria-labelledby": "account-app-h" },
    el("div", {}, el("h2", { id: "account-app-h" }, "The app"), el("p", { class: "muted" }, text)),
    action);
}

async function renderAccountPage() {
  const body = $("#account-body");
  if (!account.website) return renderLocalAccount(body);
  const [info] = await Promise.all([api.get("/api/account"), refreshAllowance()]);
  const since = new Date(info.created_at * 1000).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

  const devicesNote = el("p", { class: "muted", role: "status" });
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
      devicesNote.textContent = ended ? `Signed out of ${ended} other device${ended > 1 ? "s" : ""}. You're only signed in here.`
        : "No other devices were signed in.";
      anim(devicesNote, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    } catch (err) { othersBtn.disabled = false; showError(err); }
  });
  showDevices(info.other_sessions);

  const confirmInput = el("input", { class: "signin-input", id: "account-confirm", type: "email", autocomplete: "off", spellcheck: "false",
    placeholder: info.email });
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

  // deleting is a step that opens first (its height and words, 280 ms)
  const danger = el("section", { class: "lesson-part lesson-side-card account-danger", "aria-labelledby": "account-delete-h" });
  const openDelete = el("button", { class: "btn btn-danger-ghost", type: "button", "aria-expanded": "false", onclick: () => {
    const open = danger.classList.toggle("open");
    openDelete.setAttribute("aria-expanded", String(open));
    openDelete.textContent = open ? "Keep my account" : "Delete my account";
    if (open) later(() => confirmInput.focus(), 280);
  } }, "Delete my account");
  danger.append(
    el("h2", { id: "account-delete-h" }, "Delete my account"),
    el("p", { class: "muted" }, "This deletes your account and all its data for good: progress, reviews, saved words, ",
      "chats and stories. You'll be signed out on every device. It can't be undone, so download your data first if ",
      "you might want it.", info.subscription?.access ? " Your Plus subscription ends straight away and isn't charged again." : ""),
    openDelete,
    el("div", { class: "account-fold" }, el("div", {},
      el("label", { class: "account-confirm", for: "account-confirm" }, el("span", {}, "Type ", el("strong", {}, info.email), " to confirm")),
      confirmInput, deleteError,
      el("div", { class: "btn-row account-actions" }, deleteBtn))));

  body.classList.add("bare");
  body.replaceChildren(
    el("div", { class: "page-top" },
      pageHead("アカウント", "Account & data", `Signed in as ${info.email} · member since ${since}`),
      el("button", { class: "btn", type: "button", onclick: signOut }, "Sign out")),
    el("div", { class: "lesson-page-layout" },
      el("div", { class: "lesson-page-main" }, planSection(info), installSection()),
      el("aside", { class: "lesson-page-side" },
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "account-devices-h" },
          el("h2", { id: "account-devices-h" }, "Devices"), devicesNote, othersBtn),
        el("section", { class: "lesson-part lesson-side-card", "aria-labelledby": "account-data-h" },
          el("h2", { id: "account-data-h" }, "Your data"),
          el("p", { class: "muted" }, `Your progress, saved words, chats and stories are in one file (${fileSize(info.data_size)}): `,
            "an SQLite database, the same kind the free local Kotozuki app uses, so you can also open it there with Restore from a file."),
          el("div", { class: "account-data-actions" },
            el("a", { class: "btn btn-primary", href: "/api/backup/download", download: "" }, "Download my data"),
            el("a", { href: "#privacy" }, "What we keep and why"))),
        danger)),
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
