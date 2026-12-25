/* One AI news story, named by the address: news-story.html#<story id>. */
(function () {
  "use strict";
  var N = window.FDE_NEWS, P = window.FDE_NEWS_PICS, weeks = window.NEWS || [], esc = N.esc;
  var root = document.getElementById("ns"), id = location.hash.slice(1), now = N.today(new Date()), own = N.ownWeek(window);
  var story = N.find(weeks, id), l = story && N.lines(story), road = l && l.road;
  var $ = function (q) { return root.querySelector(q); };
  var BACK = '<a class="ns-back" href="news.html">All news</a>';
  var AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 8-8 8.5 8.5 0 0 0-6 2.5L4 8.5M4 4v4.5h4.5"/></svg>';
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var BUILT = {};
  (window.PAGES || []).forEach(function (p) { BUILT[p.file] = true; });

  // Ask reads its page's context once, when it loads, so another story is a fresh page. Any other address change
  // (the skip link) keeps this story's.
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

  function head() {
    var newer = story.superseded && N.find(weeks, story.superseded);
    return '<header class="ns-head">' + BACK + '<div class="ns-title"><h1' + (l.head ? ' class="is-short"' : "") + ">" + esc(N.headline(story)) + '</h1><p class="ns-src">' +
      esc((story.sources[0] ? story.sources[0].org : "AI news") + (story.published ? ", " + N.full(story.published) : "")) +
      (story.badge === "act_now" ? ' <span class="tag">Act now</span>' : "") + story.flags.map(function (f) { return ' <span class="tag">' + esc(f) + "</span>"; }).join("") + "</p></div>" +
      (newer ? '<p class="ns-newer">There is a newer update: ' + storyLink(newer) + "</p>" : "") + "</header>";
  }
  function stage() {
    var next = N.nextDate(story, now), k = next || N.lastDate(story), say = "";
    if (k && !road) say = N.soon(k.date, now) + ": " + k.label + "." + (next && !P.own(story) ? "" : " " + N.daysLeft(k.date, now) + ".");
    return '<section class="ns-stage" aria-label="' + (road ? "What changes, by date" : "The story in a picture") + '">' +
      (road || P.own(story) ? '<button type="button" class="ns-again" aria-label="Play again">' + AGAIN + "</button>" : "") +
      '<div class="ns-pic">' + (road ? "" : P.pic(story, now)) + '</div><p class="ns-say"' + (road ? ' aria-live="polite"' : "") + ">" + esc(say) + "</p>" +
      (road ? '<div class="ns-dates" role="group" aria-label="Pick a date">' + road.steps.map(function (s, i) {
        return '<button type="button" data-step="' + i + '"><b>' + N.md(s.date) + "</b><span>" + esc(s.title) + "</span></button>";
      }).join("") + "</div>" : "") + "</section>";
  }
  function side() {
    return '<div class="ns-side"><section><h2>' + (l.why ? "Why it matters" : "What happened") + '</h2><p class="ns-line' + (l.why ? " is-short" : "") + '">' + esc(l.why || N.firstSentence(story.summary)) + "</p>" +
      (story.links.length ? '<ul class="ns-lessons">' + story.links.map(lesson).join("") + "</ul>" : "") + "</section>" +
      (l.act ? '<section><h2>Do now</h2><p class="ns-line is-short">' + esc(l.act) + "</p></section>" : "") +
      '<section class="ns-ask"><h2>Ask about this story</h2>' + ["What should I check with a client?", "Is this hype?"].map(function (q) {
        return '<button type="button" class="ns-q" data-ask-open data-ask-draft="' + q + '">' + q + "</button>";
      }).join("") + '<form><input type="text" aria-label="Your question about this story" placeholder="Your question" autocomplete="off"><button type="submit" class="btn btn-quiet">Send</button></form></section></div>';
  }
  function foot() {
    var next = N.next(weeks, story.id), older = N.updates(weeks, story.id), newer = story.superseded && N.find(weeks, story.superseded), week = N.weekOf(weeks, story.id);
    return '<div class="ns-foot"><details class="ns-full"><summary>Read the full detail</summary><p>' + esc(story.summary) + "</p>" + part("Dates", N.dates(story).map(dateItem).join("")) +
      part(story.sources.length === 1 ? "Source" : "Sources", story.sources.map(source).join("")) + part("Note", story.flags.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("")) +
      part("Newer update", newer ? "<li>" + storyLink(newer) + "</li>" : "") + part("Updates an earlier story", older.map(function (s) { return "<li>" + storyLink(s) + "</li>"; }).join("")) +
      '<p class="ns-brief">From the brief of ' + N.span(week) + ".</p></details>" +
      (next ? '<a class="ns-next" href="' + N.hrefOf(next) + '"><span>Next: <b>' + esc(N.headline(next)) + "</b></span>" + ARROW + "</a>" : "") + "</div>";
  }

  /* ---------- the picture that plays ---------- */
  function still() { return !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function token(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function beat() { return parseFloat(token("--dur-swap")) || 300; }
  // Dots travel both ways; on a shut road they stop at the gate.
  function traffic(shut) {
    var time = beat() * 5;
    root.querySelectorAll(".ns-pic svg").forEach(function (svg) {
      if (!svg.animate || !svg.getBoundingClientRect().width) return;
      svg.querySelectorAll(".nr-lane").forEach(function (lane, k) {
        var length = lane.getTotalLength() * (shut && lane.getAttribute("data-lane") === "old" ? 0.17 : 1);
        for (var j = 0; j < 3; j++) {
          var dot = document.createElementNS("http://www.w3.org/2000/svg", "circle"), frames = [];
          for (var i = 0; i <= 24; i++) {
            var at = lane.getPointAtLength(length * i / 24);
            frames.push({ transform: "translate(" + at.x.toFixed(1) + "px, " + at.y.toFixed(1) + "px)", opacity: i === 0 || i === 24 ? 0 : 1 });
          }
          dot.setAttribute("r", svg.classList.contains("is-tall") ? 7 : 9);
          dot.setAttribute("class", "nr-dot");
          svg.querySelector(".nr-dots").appendChild(dot);
          dot.animate(frames, { duration: time, delay: j * beat() + k * beat() / 3, easing: token("--ease-in-out") || "linear", fill: "both" }).onfinish = dot.remove.bind(dot);
        }
      });
    });
  }
  var timer = 0;
  function show(step, moving) {
    var s = road.steps[step];
    $(".ns-pic").innerHTML = P.road(road, step);
    $(".ns-say").textContent = s.say;
    root.querySelectorAll("[data-step]").forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === step)); });
    if (moving && !still()) traffic(s.shut);
  }
  function play() {
    clearTimeout(timer);
    var rest = N.restStep(road.steps, now);
    if (still() || rest === 0) { show(rest, true); return; }
    show(0, true);
    timer = setTimeout(function () { show(rest, true); }, beat() * 8);
  }
  function playPicture() {
    var svg = $(".ns-pic svg");
    svg.classList.remove("is-playing");
    svg.getBoundingClientRect();
    svg.classList.add("is-playing");
  }
  function wire() {
    var again = $(".ns-again"), dates = $(".ns-dates");
    if (again) again.addEventListener("click", road ? play : playPicture);
    if (dates) {
      dates.addEventListener("click", function (e) {
        var b = e.target.closest("[data-step]");
        if (b) { clearTimeout(timer); show(+b.getAttribute("data-step"), true); }
      });
      dates.addEventListener("keydown", function (e) {
        var by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], b = e.target.closest("[data-step]");
        if (!by || !b) return;
        e.preventDefault();
        clearTimeout(timer);
        var to = (+b.getAttribute("data-step") + by + road.steps.length) % road.steps.length;
        show(to, false);
        dates.querySelectorAll("[data-step]")[to].focus();
      });
    }
    $("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var box = $("form input"), q = box.value.trim();
      if (!q || !window.FDE_ASK) { box.focus(); return; }
      box.value = "";
      window.FDE_ASK.open(q);
    });
    if (road) play(); else if (again) playPicture();
  }

  if (story) {
    document.title = N.headline(story) + " | AI news | FDE program";
    window.FDE_NEWS_ASK.about(story, "story");
    window.ASK_EXTRA = { "news-story": { kind: "page", page: N.headline(story), delivers: [N.firstSentence(story.summary)].concat(N.dates(story).map(function (k) { return N.full(k.date) + ": " + k.label; })), questions: ["What should I check with a client?", "Is this hype?"] } };
    root.innerHTML = head() + '<div class="ns-grid">' + stage() + side() + "</div>" + foot();
    wire();
  } else {
    document.title = "Story not found | AI news | FDE program";
    window.ASK_EXTRA = { "news-story": { kind: "page", page: "AI news", delivers: ["The last four weekly briefs."] } };
    root.innerHTML = '<div class="ns-none">' + BACK + "<h1>We can’t find that story</h1><p>" + (weeks.length ? "The link may be incomplete, or the story may be from an older brief." : "The news didn’t load. Reload the page to try again.") + "</p></div>";
  }
  root.classList.add("is-ready");
})();
