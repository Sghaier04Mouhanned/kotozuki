"use strict";

// Kotozuki's page, part 13 of 13: the table of views, and starting the page. The parts are loaded in order by
// index.html as plain scripts sharing one scope, as if they were one file.

/* ================= boot ================= */

// Every page and the function that draws it (here, once every part is loaded).
const views = {
  home: renderHome,
  progress: renderProgressPage,
  tutor: renderTutor,
  learn: renderLearn,
  study: renderStudy,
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
