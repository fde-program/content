/* One AI news story, named by the address: news-story.html#<story id>. */
(function () {
  "use strict";
  var N = window.FDE_NEWS, P = window.FDE_NEWS_PICS, weeks = window.NEWS || [], esc = N.esc;
  var root = document.getElementById("ns"), id = location.hash.slice(1), now = N.today(new Date()), own = N.ownWeek(window);
  var story = N.find(weeks, id), l = story && N.lines(story), play = story && P.play(story), many = !!play && play.steps.length > 1;
  var $ = function (q) { return root.querySelector(q); };
  var BACK = '<a class="ns-back" href="news.html">All news</a>';
  var AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 8-8 8.5 8.5 0 0 0-6 2.5L4 8.5M4 4v4.5h4.5"/></svg>';
  var STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>';
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  // body[data-no-ask] is the one switch for Ask: this page draws no box and shell.js loads no Ask.
  var ASK = !document.body.hasAttribute("data-no-ask");
  var CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  var BUILT = {};
  (window.PAGES || []).forEach(function (p) { BUILT[p.file] = true; });

  // Ask reads the page's context once, on load, so another story needs a reload.
  // The skip link's #main must not replace this story's id.
  window.addEventListener("hashchange", function () {
    var to = location.hash.slice(1);
    if (to === id) return;
    if (!N.isId(to)) { history.replaceState(null, "", "#" + id); return; }
    history.scrollRestoration = "manual";
    location.reload();
  });

  function storyLink(s) { return '<a href="' + N.hrefOf(s) + '">' + esc(N.headline(s)) + "</a>"; }
  function lesson(link) {
    var file = "w" + String(link.w).padStart(2, "0") + "d" + +link.d + ".html";
    return '<li><a href="' + (BUILT[file] ? file : "index.html#week-" + +link.w) + '">' + esc(N.lessonName(link, own) + ": " + link.t) + "</a><span>" + esc(link.why || "") +
      (link.strength === "strong" ? (link.why ? ". " : "") + "Changes a fact in this lesson" : "") + "</span></li>";
  }
  function source(s) {
    var url = N.safeUrl(s.url), words = esc(s.title || s.org);
    return "<li>" + esc(s.org) + ": " + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + words + "</a>" : words) + "</li>";
  }
  function dateItem(k) { return "<li><b>" + N.full(k.date) + "</b> " + esc(k.label) + ". <span>" + N.daysLeft(k.date, now) + ".</span></li>"; }
  function part(name, items) { return items ? "<h3>" + name + "</h3><ul>" + items + "</ul>" : ""; }

  function column(html) { return html ? "<div>" + html + "</div>" : ""; }

  function head() {
    var newer = story.superseded && N.find(weeks, story.superseded);
    return '<header class="ns-head">' + BACK + '<div class="ns-title"><h1' + (l.head ? ' class="is-short"' : "") + ">" + esc(N.headline(story)) + '</h1><p class="ns-src">' +
      esc((story.sources[0] ? story.sources[0].org : "AI news") + (story.published ? ", " + N.full(story.published) : "")) +
      (story.badge === "act_now" ? ' <span class="tag">Act now</span>' : "") + story.flags.map(function (f) { return ' <span class="tag">' + esc(f) + "</span>"; }).join("") + "</p></div>" +
      (newer ? '<p class="ns-newer">There is a newer update: ' + storyLink(newer) + "</p>" : "") + "</header>";
  }
  function stage() {
    var next = N.nextDate(story, now), k = next || N.lastDate(story), say = "", ahead = play && play.dated && play.steps[restStep()];
    if (ahead && N.daysTo(ahead.date, now) < 0) ahead = null;
    function when(k) { return N.soon(k.date, now) + ": " + k.label + "."; }
    if (play) say = play.steps[0].say;
    else if (k) say = when(k) + (next && !P.own(story) ? "" : " " + N.daysLeft(k.date, now) + ".");
    return '<section class="ns-stage" aria-label="' + (!many ? "The story in a picture" : play.dated ? "What changes, by date" : "What changes, step by step") + '">' +
      (many || !play && P.own(story) ? '<button type="button" class="ns-again" aria-label="Play again">' + AGAIN + "</button>" : "") +
      '<div class="ns-pic">' + (many ? "" : play ? play.draw(0) : P.pic(story, now)) + '</div><div class="ns-words"><p class="ns-say"' + (many ? ' aria-live="polite"' : "") + ">" + esc(say) + "</p>" +
      (many ? play.steps.map(function (s) { return '<p class="ns-keeps-height" aria-hidden="true">' + esc(s.say) + "</p>"; }).join("") : "") + "</div>" +
      (play && !ahead && next ? '<p class="ns-when">' + esc(when(next)) + " " + N.daysLeft(next.date, now) + ".</p>" : "") +
      (many ? '<div class="ns-dates' + (play.dated ? "" : " is-words") + '" role="group" aria-label="' + (play.dated ? "Pick a date" : "Pick a step") + '">' + play.steps.map(function (s, i) {
        return '<button type="button" data-step="' + i + '">' + (play.dated ? "<b>" + N.md(s.date) + "</b><span>" + esc(s.title) + "</span>" + (s === ahead ? "<span>" + N.daysLeft(s.date, now) + "</span>" : "") : "<b>" + esc(s.title) + "</b>") + "</button>";
      }).join("") + "</div>" : "") + "</section>";
  }
  function side() {
    return '<div class="ns-side"><section><h2>' + (l.why ? "Why it matters" : "What happened") + '</h2><p class="ns-line' + (l.why ? " is-short" : "") + '">' + esc(l.why || N.firstSentence(story.summary)) + "</p>" +
      (story.links.length ? '<ul class="ns-lessons">' + story.links.map(lesson).join("") + "</ul>" : "") + "</section>" +
      (l.act ? '<section><h2>Do now</h2><p class="ns-line is-short">' + esc(l.act) + "</p></section>" : "") +
      (ASK ? '<section class="ns-ask"><h2>Ask about this story</h2>' + ["What should I check with a client?", "Is this hype?"].map(function (q) {
        return '<button type="button" class="ns-q" data-ask-open data-ask-draft="' + q + '">' + q + "</button>";
      }).join("") + '<form><input type="text" aria-label="Your question about this story" placeholder="Your question" autocomplete="off"><button type="submit" class="btn btn-quiet">Send</button></form></section>' : "") + "</div>";
  }
  function foot() {
    var next = N.next(weeks, story.id), older = N.updates(weeks, story.id), newer = story.superseded && N.find(weeks, story.superseded), week = N.weekOf(weeks, story.id);
    return '<div class="ns-foot"><details class="ns-full"><summary>' + CHEV + 'Read the full detail</summary><div class="ns-cols"><div>' + (l.head ? "<p><b>" + esc(story.headline) + "</b></p>" : "") + "<p>" + esc(story.summary) + "</p></div>" + column(part("Dates", N.dates(story).map(dateItem).join(""))) +
      column(part(story.sources.length === 1 ? "Source" : "Sources", story.sources.map(source).join("")) + part("Note", story.flags.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("")) +
      part("Newer update", newer ? "<li>" + storyLink(newer) + "</li>" : "") + part("Updates an earlier story", older.map(function (s) { return "<li>" + storyLink(s) + "</li>"; }).join("")) +
      '<p class="ns-brief">From the brief of ' + N.span(week) + ".</p>") + "</div></details>" +
      (next ? '<a class="ns-next" href="' + N.hrefOf(next) + '"><span>Next: <b>' + esc(N.headline(next)) + "</b></span>" + ARROW + "</a>" : "") + "</div>";
  }

  /* ---------- the picture that plays ---------- */
  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  function still() { return !calm || calm.matches; }
  function token(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function beat() { return parseFloat(token("--dur-swap")) || 300; }
  function move() {
    var time = beat() * 5, trip = beat() * 4, ease = token("--ease-in-out") || "linear";
    root.querySelectorAll(".ns-pic svg").forEach(function (svg) {
      if (!svg.animate || !svg.getBoundingClientRect().width) return;
      svg.querySelectorAll("[data-go]").forEach(function (g) {
        var go = g.getAttribute("data-go").split(" "), first = { transform: "translate(" + go[0] + "px, " + go[1] + "px)" };
        g.animate(go[2] ? [Object.assign({ opacity: 0 }, first), { opacity: 1, offset: 0.15 }, { opacity: 1, transform: "none" }] : [first, { transform: "none" }], { duration: trip, easing: ease, fill: "backwards" });
      });
      svg.querySelectorAll("[data-grow]").forEach(function (g) {
        g.animate([{ transform: g.getAttribute("data-grow")[0] === "y" ? "scaleY(0)" : "scaleX(0)" }, { transform: "none" }], { duration: trip, easing: ease, fill: "backwards" });
      });
      svg.querySelectorAll("[data-pop]").forEach(function (g) {
        g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: beat(), delay: g.getAttribute("data-pop") ? 0 : trip * 0.8, easing: token("--ease-out") || "linear", fill: "backwards" });
      });
      svg.querySelectorAll(".nr-lane").forEach(function (lane, k) {
        var length = lane.getTotalLength();
        for (var j = 0; j < 3; j++) {
          var dot = document.createElementNS("http://www.w3.org/2000/svg", "circle"), frames = [];
          for (var i = 0; i <= 24; i++) {
            var at = lane.getPointAtLength(length * i / 24);
            frames.push({ transform: "translate(" + at.x.toFixed(1) + "px, " + at.y.toFixed(1) + "px)", opacity: i === 0 || i === 24 ? 0 : 1 });
          }
          dot.setAttribute("r", svg.classList.contains("is-tall") ? 7 : 9);
          dot.setAttribute("class", "nr-dot");
          svg.querySelector(".nr-dots").appendChild(dot);
          dot.animate(frames, { duration: time, delay: j * beat() + k * beat() / 3, easing: ease, fill: "both" }).onfinish = dot.remove.bind(dot);
        }
      });
    });
  }
  // at: the step on show. timer: set while it plays by itself. words: set while a sentence waits for its line to be listening.
  var at = 0, timer = 0, words = 0, started = false;
  function restStep() { return play.dated ? N.restStep(play.steps, now) : play.steps.length - 1; }
  // While it plays by itself the sentence isn't read out: the next one would cut it off.
  // A screen reader reads only a change made after the line started to listen, so listen(true) comes a moment before the words.
  function listen(on) { $(".ns-say").setAttribute("aria-live", on ? "polite" : "off"); }
  function say() { $(".ns-say").textContent = play.steps[at].say; }
  function label(playing) {
    var again = $(".ns-again"), name = playing ? "Stop" : "Play again";
    if (again.getAttribute("aria-label") === name) return;   // a new icon between down and up would lose the press
    again.innerHTML = playing ? STOP : AGAIN;
    again.setAttribute("aria-label", name);
  }
  function show(step, moving, playing) {
    var listening = $(".ns-say").getAttribute("aria-live") === "polite";
    at = step;
    clearTimeout(words);
    listen(!playing);
    if (playing || listening) say(); else words = setTimeout(say, beat() / 2);
    label(playing);
    $(".ns-pic").innerHTML = play.draw(step);
    root.querySelectorAll("[data-step]").forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === step)); });
    if (moving && !still()) move();
  }
  function pick(step, moving) { clearTimeout(timer); timer = 0; started = true; show(step, moving, false); }
  function run() {
    var rest = restStep();
    started = true;
    (function from(step) {
      if (step === rest) { pick(rest, true); return; }
      show(step, true, true);
      timer = setTimeout(function () {
        if (step + 1 === rest) listen(true);
        timer = setTimeout(function () { from(step + 1); }, beat());
      }, beat() * 11);
    })(still() ? rest : 0);
  }
  function whenSeen(start) {
    if (!document.hidden) { start(); return; }
    document.addEventListener("visibilitychange", function seen() {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", seen);
      start();
    });
  }
  function playPicture() {
    var svg = $(".ns-pic svg");
    svg.classList.remove("is-playing");
    svg.getBoundingClientRect();
    svg.classList.add("is-playing");
  }
  function wire() {
    var again = $(".ns-again"), dates = $(".ns-dates");
    if (again) again.addEventListener("click", many ? function () {
      if (timer) pick(at, false); else run();
    } : playPicture);
    if (dates) {
      dates.addEventListener("click", function (e) {
        var b = e.target.closest("[data-step]");
        if (b) pick(+b.getAttribute("data-step"), e.detail !== 0);   // 0: pressed with the keyboard
      });
      dates.addEventListener("keydown", function (e) {
        var by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], b = e.target.closest("[data-step]");
        if (!by || !b) return;
        e.preventDefault();
        var to = (+b.getAttribute("data-step") + by + play.steps.length) % play.steps.length;
        pick(to, false);
        dates.querySelectorAll("[data-step]")[to].focus();
      });
    }
    if (ASK) $("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var box = $("form input"), q = box.value.trim();
      if (!q || !window.FDE_ASK) { box.focus(); return; }
      box.value = "";
      window.FDE_ASK.open(q);
    });
    if (many) {
      show(0, false, false);
      whenSeen(function () { if (!started) run(); });
      if (calm) calm.addEventListener("change", function () { if (timer && still()) pick(restStep(), false); });
    } else if (again) whenSeen(playPicture);
  }

  if (story) {
    document.title = N.headline(story) + " | AI news | FDE program";
    window.FDE_NEWS_ASK.about(story, "story");
    window.ASK_EXTRA = { "news-story": { kind: "page", page: N.headline(story), delivers: [N.firstSentence(story.summary)].concat(N.dates(story).map(function (k) { return N.full(k.date) + ": " + k.label; })), questions: ["What should I check with a client?", "Is this hype?"] } };
    root.innerHTML = head() + '<div class="ns-grid">' + stage() + side() + "</div>" + foot();
    wire();
  } else {
    document.title = "Story not found | AI news | FDE program";
    window.ASK_EXTRA = { "news-story": { kind: "page", page: "AI news", delivers: [weeks.length > 1 ? "The last " + weeks.length + " weekly briefs." : weeks.length ? "The last weekly brief." : "The weekly briefs."] } };
    root.innerHTML = '<div class="ns-none">' + BACK + "<h1>We can’t find that story</h1><p>" + (weeks.length ? "The link may be incomplete, or the story may be from an older brief." : "The news didn’t load. Reload the page to try again.") + "</p></div>";
  }
  root.classList.add("is-ready");
})();
