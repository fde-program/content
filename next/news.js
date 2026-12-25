/* The AI news front page. news-rules.js decides what shows and in what order; news-pics.js draws. */
(function () {
  "use strict";
  var N = window.FDE_NEWS, P = window.FDE_NEWS_PICS, weeks = window.NEWS || [], esc = N.esc;
  // Older links name a story on this page.
  function forward() {
    var id = location.hash.slice(1);
    if (N.isId(id)) location.replace("news-story.html#" + id);
    return N.isId(id);
  }
  window.addEventListener("hashchange", forward);
  if (forward()) return;

  var $ = function (id) { return document.getElementById(id); };
  var root = $("nw"), list = $("nw-list"), more = $("nw-more"), title = $("nw-lt");
  var FIRST = 12, now = N.today(new Date()), own = N.ownWeek(window), pick = { by: "all" }, open = false;
  if (!weeks.length) { root.innerHTML = '<h1>AI news</h1><p>The news didn’t load. Reload the page to try again.</p>'; root.classList.add("is-ready"); return; }

  function hasPicture(s) { return !!(P.own(s) || N.nextDate(s, now)); }
  function place(s, w) {
    var l = N.linkFor(s, own, w);
    return (l ? N.lessonName(l, own) : N.SECTION[s.section]) + (s.superseded ? ". Has a newer update" : "");
  }
  function card(s, big, w) {
    var why = N.lines(s).why;
    return '<li class="nw-card' + (big ? " is-big" : "") + '"><a href="' + N.hrefOf(s) + '">' + P.pic(s, now) + '<div class="nw-body"><h3>' + esc(N.headline(s)) + "</h3>" +
      (big && why ? "<p>" + esc(why) + "</p>" : "") + '<p class="nw-place">' + esc(place(s, w)) + "</p></div></a></li>";
  }
  function count(n) { return n + (n === 1 ? " story" : " stories"); }

  function view(home) {
    if (pick.by === "all") {
      return open ? { title: "This week, " + count(home.rest.length), stories: home.rest, shown: home.rest, big: false } :
        { title: home.title, stories: home.rest, shown: home.shown, big: true };
    }
    var stories = pick.by === "week" ? N.inWeek(weeks, pick.w) : N.inSection(weeks, pick.section);
    var name = pick.by === "week" ? (pick.w === own ? "Your week" : "Week " + pick.w) : N.SECTION[pick.section];
    return { title: name + ", " + count(stories.length) + " from the last " + weeks.length + " briefs", stories: stories, shown: open ? stories : stories.slice(0, FIRST), big: stories.length < 3 };
  }
  function drawList() {
    var v = view(N.home(weeks, now, own, hasPicture));
    title.textContent = v.title;
    list.innerHTML = v.shown.map(function (s, i) { return card(s, v.big && i < 2, pick.w); }).join("");
    more.hidden = v.stories.every(function (s) { return v.shown.indexOf(s) >= 0; });
    more.textContent = "Show all " + v.stories.length + (pick.by === "all" ? " from this week" : "");
    root.querySelectorAll("[data-pick]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-pick") === (pick.w || pick.section || "all") + "")); });
  }
  function drawWeeks() {
    var counts = Array.from({ length: 10 }, function (_, i) { return N.inWeek(weeks, i + 1).length; }), most = Math.max.apply(null, counts) || 1;
    $("nw-weeks").innerHTML = counts.map(function (n, i) {
      var w = i + 1, name = w === own ? "Your week" : "Week " + w;
      return '<button type="button" class="nw-wk' + (w === own ? " is-own" : "") + '" data-pick="' + w + '"' + (n ? "" : " disabled") + ' aria-label="' + name + (w === own ? ", Week " + w : "") + ", " + count(n) + '">' +
        '<span class="nw-wbar" style="--h:' + (n / most).toFixed(2) + '"></span><span class="nw-wn">' + name + '</span><span class="nw-wc">' + n + "</span></button>";
    }).join("");
  }
  function drawLead() {
    var s = N.lead(weeks), box = $("nw-lead");
    window.FDE_NEWS_ASK.about(s, "front");
    if (!s) { box.hidden = $("nw-ask").hidden = true; return; }
    var l = N.lines(s), next = N.nextDate(s, now), link = N.linkFor(s, own);
    // The plain picture already says the days left.
    var left = next && P.own(s) ? "<b>" + N.daysLeft(next.date, now) + ".</b> " : "";
    box.innerHTML = '<a class="nw-lead" href="' + N.hrefOf(s) + '">' + P.pic(s, now) + '<div><h2' + (l.head ? ' class="is-short"' : "") + ">" + esc(N.headline(s)) + "</h2>" +
      "<p>" + esc(l.why || N.firstSentence(s.summary)) + '</p><p class="nw-touch">' + left + esc(link ? N.lessonName(link, own) + ": " + link.t : N.SECTION[s.section]) + "</p></div></a>";
  }
  function drawDates() {
    var dates = N.upcoming(weeks, now).slice(0, 6);
    $("nw-dates").innerHTML = dates.map(function (d) {
      return '<li><a href="' + N.hrefOf(d.story) + '"><time datetime="' + d.date + '">' + N.soon(d.date, now) + "</time><span>" + esc(d.label) + "</span></a></li>";
    }).join("") || "<li>No dates ahead in the last " + weeks.length + " briefs.</li>";
  }

  root.addEventListener("click", function (e) {
    var b = e.target.closest("[data-pick]");
    if (b) {
      var v = b.getAttribute("data-pick");
      pick = v === "all" || b.getAttribute("aria-pressed") === "true" ? { by: "all" } : /^\d+$/.test(v) ? { by: "week", w: +v } : { by: "section", section: v };
      open = false;
      drawList();
      return;
    }
    if (!e.target.closest("#nw-more")) return;
    var had = pick.by === "all" ? 0 : list.children.length;
    open = true;
    drawList();
    list.querySelectorAll("a")[had].focus();
  });
  $("nw-span").textContent = "Brief of " + N.span(weeks[0]);
  drawLead();
  drawDates();
  drawWeeks();
  drawList();
  root.classList.add("is-ready");
})();
