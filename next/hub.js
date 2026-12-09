/* hub.js: the curriculum page (next/index.html), ported from the approved hub draft (direction D, pass 4).
   Draws, from data.js (WEEKS, PHASES), client-delivery-data.js (CLIENT) and hub-core.js (HUB_CORE):
     - the Today card: the next open day, its state and one Start or Resume button (#hub-continue);
     - a strip of ten week tabs grouped by phase, five progress ticks each (a real tablist: arrow keys, Home, End);
     - one week at a time: "This week with the client" (Monday, the ask, who you talk to, next steps) and its five days.
   Open weeks (open-weeks.js) link their days; a locked week's tab says it opens soon and its days show unlinked.
   Day states come from the shell (and, when signed in, the server's progress via learner.js, which fires
   "fde-learner-progress"). Links: #week-3 or #w3 opens a week; #w03d2 opens its week and focuses the day. */
(function () {
  "use strict";
  var F = window.FDE || {};
  var WEEKS = window.WEEKS || [];
  var PHASES = window.PHASES || {};
  var CLIENT = window.CLIENT || {};
  var CORE = window.HUB_CORE || {};
  var NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  var SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  var FLAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>';
  var open = window.FDE_weekOpen || function (w) { return w === 1; };
  var have = {};
  (window.PAGES || []).forEach(function (p) { have[p.file] = true; });
  var selected = 0;

  function id(w, d) { return "w" + String(w).padStart(2, "0") + "d" + d; }
  function esc(s) { return F.esc ? F.esc(s) : String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function state(dayId) { return F.dayState ? F.dayState(dayId) : "not-started"; }
  // How far into an unfinished day (shell dayPct, kept by the lesson page): 1 to 99, or 0 when not measured or done.
  function part(dayId) { var p = F.dayPct ? F.dayPct(dayId) : null; return state(dayId) === "in-progress" && p != null && p < 100 ? p : 0; }
  function icon(s) { return F.stateIcon ? F.stateIcon(s) : ""; }
  function word(s) { return F.stateWord ? F.stateWord(s) : ""; }
  function pday(w, d) { return (w - 1) * 5 + d; }
  function topics(s) { return String(s || "").split(/\s*·\s*/).join(", "); }
  var preview = function () { return !!(window.FDE_canPreview && window.FDE_canPreview()); };
  function linkable(w, d) { return (open(w) || preview()) && have[id(w, d) + ".html"]; }
  function phaseOf(wk) { return PHASES[wk.phase] || {}; }
  function pcStyle(wk) { var c = phaseOf(wk).c; return c ? ' style="--pc:' + esc(c) + '"' : ""; }
  function live(msg) { var el = document.getElementById("live"); if (el) el.textContent = msg; }
  function leadOn() { return !!(window.FDE_LEAD_PAGE && window.FDE_LEARNER && window.FDE_LEARNER.signedIn()); }

  /* ---------- where the learner is ---------- */
  function nextDay() {
    var last = null;
    for (var i = 0; i < WEEKS.length; i++) {
      var wk = WEEKS[i];
      if (!open(wk.w)) continue;
      for (var d = 1; d <= wk.days.length; d++) {
        var k = id(wk.w, d);
        if (!have[k + ".html"]) continue;
        last = { w: wk.w, d: d, id: k };
        if (state(k) !== "done") return { w: wk.w, d: d, id: k, fresh: state(k) === "not-started" };
      }
    }
    return last ? { w: last.w, d: last.d, id: last.id, all: true } : null;
  }

  /* ---------- the client, from client-delivery-data.js ---------- */
  function clientOf(w) {
    for (var k in CLIENT) if (CLIENT[k] && CLIENT[k].weeks && CLIENT[k].weeks[w]) return { p: CLIENT[k], wk: CLIENT[k].weeks[w] };
    return null;
  }
  function plain(s) { return String(s || "").replace(/<[^>]*>/g, ""); }
  // The ask's question: the first sentence that asks something, else its opening sentences (about 100 characters).
  function askLine(ask) {
    var parts = (plain(ask).match(/[^.?!]+[.?!]+['"’)\]]*|[^.?!]+$/g) || []).map(function (x) { return x.trim(); });
    var q = parts.filter(function (s) { return s.indexOf("?") !== -1; })[0];
    if (!q) { q = ""; for (var i = 0; i < parts.length && q.length < 100; i++) q += (q ? " " : "") + parts[i]; }
    if (q.length > 240) q = q.slice(0, 236).replace(/\s+\S*$/, "") + "…";
    return q;
  }

  function clientCol(wk, nd) {
    var c = clientOf(wk.w);
    var w = wk.w;
    var h = '<section class="cl" aria-labelledby="w' + w + '-cl"><h3 class="cl-h" id="w' + w + '-cl">This week with the client</h3><div class="cl-card">';
    if (!c) return h + '<p class="cl-who">The client ask for this week is on the <a href="client-lead.html#requirements">client page</a>.</p></div></section>';
    var p = c.p, cw = c.wk;
    if (p.label) h += '<p class="cl-who"><b>' + esc(p.label) + "</b>" + (p.short ? " " + esc(p.short) : "") + "</p>";
    var rows = "";
    var prev = w > 1 ? clientOf(w - 1) : null;
    rows += '<div class="cl-row"><dt>Monday</dt><dd>' +
      (prev && prev.wk.title ? "Deliver Week " + (w - 1) + ": " + esc(prev.wk.title) + ". Then you receive this ask." : "You receive this ask.") + "</dd></div>";
    if (cw.ask) {
      rows += '<div class="cl-row cl-ask"><dt>The ask</dt><dd><q class="cl-quote">' + esc(askLine(cw.ask)) + "</q>" +
        '<a class="cl-more" href="' + "client-lead.html?w=" + w + "#requirements" + '">Read the full ask on the client page</a></dd></div>';
    }
    if (p.persona) rows += '<div class="cl-row"><dt>Talking to</dt><dd>' + esc(p.persona) + "</dd></div>";
    h += '<dl class="cl-facts">' + rows + "</dl>";

    // Next steps: clarify the ask, the day to work on, the delivery.
    var lead = leadOn() ? "client-lead.html#chat" : "client-lead.html?w=" + w + "#requirements";
    var steps = '<li><span class="step-n num" aria-hidden="true">1</span><span class="step-t"><a href="' + lead + '">Clarify the ask with your lead</a></span></li>';
    var cls = "", lbl, sub, target;
    if (nd && !nd.all && nd.w === w) {
      cls = ' class="is-today"';
      lbl = (nd.fresh ? "Up next" : "Today") + ": Day " + pday(nd.w, nd.d); sub = wk.days[nd.d - 1].t; target = nd.d;
    } else if (nd && (nd.all ? nd.w >= w : nd.w > w)) {
      lbl = "Week done. Review from Day " + pday(w, 1); sub = wk.days[0].t; target = 1;
    } else {
      lbl = "Starts with Day " + pday(w, 1); sub = wk.days[0].t; target = 1;
    }
    var lab = linkable(w, target) ? '<a href="' + id(w, target) + '.html">' + esc(lbl) + "</a>" : '<span class="step-lead">' + esc(lbl) + "</span>";
    steps += "<li" + cls + '><span class="step-n num" aria-hidden="true">2</span><span class="step-t">' + lab +
      '<span class="sr-only">, </span><span class="step-s">' + esc(sub) + "</span></span></li>";
    if (cw.deliverable) {
      steps += '<li><span class="step-n num" aria-hidden="true">3</span><span class="step-t"><span class="step-due">Due Friday</span>' +
        '<span class="sr-only">. </span><a class="step-s" href="client-lead.html?w=' + w + '#requirements">What to deliver</a></span></li>';
    }
    h += '<h4 class="cl-sub" id="w' + w + '-next">Next steps</h4><ol class="steps" aria-labelledby="w' + w + '-next">' + steps + "</ol>";
    return h + "</div></section>";
  }

  /* ---------- the weekly cert review (certifications.html#review-wN) ----------
     Weeks whose review is written. A week's review ships with that week, so this grows as weeks open. */
  var CERT_REVIEW_WEEKS = [1];
  function certReview(w) {
    if (CERT_REVIEW_WEEKS.indexOf(w) < 0) return "";
    return ' <a class="mat-cert" href="certifications.html#review-w' + w + '">Cert review: about 20 minutes</a>';
  }

  /* ---------- the five days ---------- */
  function dayRow(wk, i, nd, isOpen) {
    var d = i + 1, k = id(wk.w, d), day = wk.days[i];
    var s = state(k);
    var cur = !!(nd && !nd.all && nd.id === k);
    var rit = (F.rituals ? F.rituals(wk.w, d) : []).filter(function (r) { return r.key !== "iv"; }).map(function (r) { return r.label; });
    var core = CORE[k];
    var main = '<span class="day-when"><b>' + SHORT[i] + '</b><span class="sr-only">, ' + NAMES[i] + ', </span><span class="num">Day ' + pday(wk.w, d) + "</span>" +
      '<span class="sr-only">: </span></span>' +
      '<span class="day-main"><span class="day-t">' + esc(day.t) + "</span>" +
      (day.star ? '<span class="day-mile">' + FLAG + "Milestone</span>" : "") +
      '<span class="sr-only">. </span><span class="day-s">' + esc(topics(day.s)) + "</span>" +
      (rit.length ? '<span class="sr-only">. </span><span class="day-rit">Also: ' + esc(rit.join(", ")) + "</span>" : "") + "</span>" +
      '<span class="sr-only">. </span><span class="day-side">' +
      (cur ? '<span class="day-today">' + (s === "in-progress" ? "Today" : "Up next") + "</span>" : "") +
      (isOpen ? '<span class="day-st">' + icon(s) + '<span class="day-stw">' + (part(k) ? '<span class="num">' + part(k) + "%</span> through" : word(s)) + "</span></span>"
              : '<span class="day-st"><span class="day-stw">Opens soon</span></span>') +
      (core ? '<span class="day-min num">~' + core.req + " min</span>" : "") + "</span>";
    var link = linkable(wk.w, d)
      ? '<a class="day-link" href="' + k + '.html"' + (cur ? ' aria-current="step"' : "") + ">" + main + "</a>"
      : '<div class="day-link">' + main + "</div>";
    return '<li class="day" id="' + k + '" data-state="' + s + '"' + (cur ? " data-current" : "") + (isOpen ? "" : " data-locked") + ">" + link + "</li>";
  }

  function weekSection(wk, nd) {
    var isOpen = open(wk.w);
    var done = wk.days.filter(function (_, i) { return state(id(wk.w, i + 1)) === "done"; }).length;
    var ph = phaseOf(wk);
    var days = wk.days.map(function (_, i) { return dayRow(wk, i, nd, isOpen); }).join("");
    return '<section class="wk-sec" id="week-' + wk.w + '" role="tabpanel" aria-labelledby="tab-w' + wk.w + '" data-w="' + wk.w + '"' + pcStyle(wk) + ">" +
      '<div class="wk-head"><div class="wk-hgroup"><h2 class="wk-title" id="w' + wk.w + '-h">' + esc(wk.title) + "</h2>" +
      '<p class="wk-meta"><span class="pm" aria-hidden="true"></span>Week ' + wk.w + " of " + WEEKS.length + (ph.label ? ", " + esc(ph.label) : "") +
      '<span class="wk-count num">' + (isOpen ? done + " of " + wk.days.length + " done" : "Opens soon") + "</span></p></div>" +
      '<button type="button" class="btn btn-quiet wk-askbtn" data-ask-open data-ask-week="' + wk.w + '">Ask about this week</button></div>' +
      '<div class="wk-body">' + clientCol(wk, nd) +
      '<section class="mat" aria-labelledby="w' + wk.w + '-mat"><h3 class="mat-h" id="w' + wk.w + '-mat">This week’s material</h3>' +
      '<ol class="days">' + days + "</ol>" +
      '<p class="mat-note">' + (isOpen ? (wk.w === 1 ? "AI interview every day from Tuesday." : "AI interview every day.") + certReview(wk.w)
        : "This week opens soon. Its days are listed so you can see what is coming.") + "</p></section></div></section>";
  }

  /* ---------- the week strip ---------- */
  function strip(nd) {
    var groups = [];
    WEEKS.forEach(function (wk) {
      var g = groups[groups.length - 1];
      if (!g || g.phase !== wk.phase) groups.push(g = { phase: wk.phase, weeks: [] });
      g.weeks.push(wk);
    });
    return groups.map(function (g) {
      var ph = PHASES[g.phase] || {};
      var tabs = g.weeks.map(function (wk) {
        var isOpen = open(wk.w);
        var now = !!(nd && !nd.all && nd.w === wk.w);
        var done = 0;
        var ticks = wk.days.map(function (_, i) { var k = id(wk.w, i + 1), s = state(k), p = part(k); if (s === "done") done++; return '<i data-state="' + s + '"' + (p ? ' style="--p:' + p / 100 + '"' : "") + "></i>"; }).join("");
        return '<button type="button" role="tab" class="wk-tab" id="tab-w' + wk.w + '" data-w="' + wk.w + '" aria-controls="week-' + wk.w + '" aria-selected="false" tabindex="-1"' +
          (now ? " data-now" : "") + (isOpen ? "" : " data-locked") + ">" +
          '<span class="tab-n">Week ' + wk.w + "</span>" +
          (isOpen ? '<span class="tab-ticks" aria-hidden="true">' + ticks + "</span>" : '<span class="tab-soon">Opens soon</span>') +
          '<span class="sr-only">, ' + [ph.label || "", isOpen ? done + " of " + wk.days.length + " days done" : "opens soon", now ? "this week" : ""].filter(Boolean).map(esc).join(", ") + "</span></button>";
      }).join("");
      return '<div class="ph-grp" role="presentation" data-phase="' + esc(g.phase) + '" style="--n:' + g.weeks.length + (ph.c ? ";--pc:" + esc(ph.c) : "") + '">' +
        '<span class="ph-lbl" aria-hidden="true"><span class="pm"></span>' + esc(ph.label || "") + "</span>" +
        '<div class="ph-tabs" role="presentation">' + tabs + "</div></div>";
    }).join("");
  }

  /* ---------- Today ---------- */
  function today(nd) {
    var line = document.getElementById("today-line"), sub = document.getElementById("today-sub");
    var go = document.getElementById("hub-continue"), n = document.getElementById("today-n"), card = document.getElementById("hub-today");
    if (!go || !nd) return;
    var wk = WEEKS[nd.w - 1], day = wk.days[nd.d - 1], num = pday(nd.w, nd.d);
    var c = phaseOf(wk).c;
    if (card && c) card.style.setProperty("--phase", c);
    go.href = nd.id + ".html";
    if (nd.all) {
      if (line) line.innerHTML = '<span class="today-state" data-state="done">Done</span> You finished every open day.';
      if (sub) sub.textContent = open(nd.w + 1) || nd.w >= WEEKS.length ? "Every week stays open for review." : "Week " + (nd.w + 1) + " opens soon. Every open week stays open for review.";
      go.textContent = "Review day " + num;
      if (n) n.textContent = num;
      return;
    }
    var started = !nd.fresh;
    if (line) line.innerHTML = '<span class="today-state" data-state="' + (started ? "in-progress" : "not-started") + '">' + (started ? "In progress" : "Up next") + "</span> Week " +
      nd.w + ", " + NAMES[nd.d - 1] + ": " + esc(day.t);
    var core = CORE[nd.id];
    var rit = (F.rituals ? F.rituals(nd.w, nd.d) : []).map(function (r) { return r.label; }).join(", ");
    if (sub) sub.textContent = "Day " + num + " of " + WEEKS.length * 5 + "." + (core ? " About " + core.req + " min of Core 30 required work." : "") + (rit ? " Also today: " + rit + "." : "");
    go.textContent = (started ? "Resume" : "Start") + " day " + num;
    if (n) n.textContent = num;
  }

  /* ---------- render ---------- */
  function render() {
    var nd = nextDay();
    var total = 0, done = 0;
    WEEKS.forEach(function (wk) { wk.days.forEach(function (_, i) { total++; if (state(id(wk.w, i + 1)) === "done") done++; }); });
    var cnt = document.getElementById("hub-count");
    if (cnt) cnt.textContent = done + " of " + total + " days done.";
    today(nd);

    var tablist = document.getElementById("wk-tabs"), panels = document.getElementById("wk-panels");
    if (!tablist || !panels) return;
    var focused = document.activeElement && document.activeElement.id;
    tablist.innerHTML = strip(nd);
    panels.innerHTML = WEEKS.map(function (wk) { return weekSection(wk, nd); }).join("");
    if (!selected) selected = nd ? nd.w : 1;
    select(selected, { hash: false });
    if (focused && /^tab-w\d+$/.test(focused)) { var f = document.getElementById(focused); if (f) f.focus(); }
  }

  /* ---------- tabs ---------- */
  function tabs() { return Array.prototype.slice.call(document.querySelectorAll('#wk-tabs [role="tab"]')); }
  function reduced() { return F.reducedMotion ? F.reducedMotion() : false; }
  // Keeps the selected tab inside the strip's own scroll box; never scrolls the page.
  function revealTab(tab, smooth) {
    var box = document.getElementById("wk-strip");
    if (!box || !tab || box.scrollWidth <= box.clientWidth + 1) return;
    var pad = 16;
    var left = tab.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
    var right = left + tab.offsetWidth, target = null;
    if (left - pad < box.scrollLeft) target = left - pad;
    else if (right + pad > box.scrollLeft + box.clientWidth) target = right + pad - box.clientWidth;
    if (target !== null) box.scrollTo({ left: Math.max(0, target), behavior: smooth && !reduced() ? "smooth" : "auto" });
  }
  function select(w, opts) {
    opts = opts || {};
    if (!WEEKS[w - 1]) return;
    var changed = w !== selected;
    selected = w;
    tabs().forEach(function (t) {
      var on = +t.getAttribute("data-w") === w;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    var panel = null;
    Array.prototype.forEach.call(document.querySelectorAll("#wk-panels .wk-sec"), function (p) {
      var on = +p.getAttribute("data-w") === w;
      p.hidden = !on;
      p.classList.remove("is-entering");
      if (on) panel = p;
    });
    if (changed && opts.animate && panel) { void panel.offsetWidth; panel.classList.add("is-entering"); }
    var tab = document.getElementById("tab-w" + w);
    if (opts.focus && tab) tab.focus();
    revealTab(tab, !!opts.animate);
    if (opts.hash) { try { history.replaceState(null, "", "#week-" + w); } catch (e) { /* sandboxed */ } }
  }

  function wireTabs() {
    var tablist = document.getElementById("wk-tabs");
    var panels = document.getElementById("wk-panels");
    if (!tablist) return;
    tablist.addEventListener("click", function (e) {
      var t = e.target.closest('[role="tab"]');
      if (t) select(+t.getAttribute("data-w"), { animate: true, hash: true });
    });
    // Arrow keys move between tabs and select them; Home and End jump to the ends.
    tablist.addEventListener("keydown", function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var all = tabs(), i = all.indexOf(document.activeElement);
      if (i === -1) return;
      var next = null;
      if (e.key === "ArrowRight") next = (i + 1) % all.length;
      else if (e.key === "ArrowLeft") next = (i - 1 + all.length) % all.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = all.length - 1;
      if (next === null) return;
      e.preventDefault();
      select(+all[next].getAttribute("data-w"), { focus: true, animate: true, hash: true });
    });
    if (panels) panels.addEventListener("animationend", function (e) { e.target.classList.remove("is-entering"); });
  }

  /* ---------- deep links and the search palette ---------- */
  function parseHash(h) {
    var m = /^week-(\d{1,2})$/.exec(h) || /^w(\d{1,2})$/.exec(h);
    if (m && WEEKS[+m[1] - 1]) return { w: +m[1] };
    var d = /^w(\d{2})d([1-5])$/.exec(h);
    if (d && WEEKS[+d[1] - 1]) return { w: +d[1], id: h };
    return null;
  }
  function focusDay(dayId, announce) {
    var li = document.getElementById(dayId);
    if (!li) return;
    var link = li.querySelector(".day-link");
    li.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
    if (link.tagName === "A") link.focus({ preventScroll: true });
    link.classList.add("flash");
    setTimeout(function () { link.classList.remove("flash"); }, 1200);
    var m = /^w(\d{2})d([1-5])$/.exec(dayId);
    if (announce && m) live("Week " + +m[1] + ", " + NAMES[+m[2] - 1] + ": " + WEEKS[+m[1] - 1].days[+m[2] - 1].t + ".");
  }
  function fromHash(announce) {
    var t = parseHash(location.hash.slice(1));
    if (!t) return false;
    select(t.w, { animate: announce });
    if (t.id) requestAnimationFrame(function () { focusDay(t.id, announce); });
    else {
      var weeks = document.getElementById("hub-weeks");
      if (weeks) weeks.scrollIntoView({ block: "start", behavior: announce && !reduced() ? "smooth" : "auto" });
      if (announce) live("Week " + t.w + ": " + WEEKS[t.w - 1].title + ".");
    }
    return true;
  }
  F.onJump = function (it) {
    var m = /^w(\d{2})d([1-5])$/.exec(it.id || "");
    if (!m) return;
    if (linkable(+m[1], +m[2])) { location.href = it.id + ".html"; return; }
    try { history.replaceState(null, "", "#" + it.id); } catch (e) { /* sandboxed */ }
    select(+m[1], { animate: true });
    requestAnimationFrame(function () { focusDay(it.id, true); });
  };

  // "All resources" opens the top bar's Resources menu (or the phone menu); without it, the link stays on this row.
  function wireAllResources() {
    var all = document.getElementById("hub-allres");
    if (!all) return;
    all.addEventListener("click", function (e) {
      var vis = function (el) { return el && el.offsetParent !== null; };
      var t = document.querySelector('.nav-trigger[data-menu="res"]');
      var m = document.querySelector(".menu-btn");
      var b = vis(t) ? t : vis(m) ? m : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();                                 // the top bar closes its menus on any click outside it
      if (b.getAttribute("aria-expanded") !== "true") b.click();
      b.focus();
    });
  }

  // The welcome tour: runs once after the learner first signs in, and again from "Show the tour".
  // Steps whose part is hidden (the phone layout swaps the menus for icons) are skipped by the walkthrough.
  var TOUR = [
    { target: "#hub-continue", title: "Start here each day", text: "This button always takes you to your next day. Each day is a short brief, a build and a check." },
    { target: "#wk-strip", title: "Your ten weeks", text: "Pick a week to see its five days and that week's client ask. Weeks that are not open yet say what they cover and open as the program moves on." },
    { target: function () { return document.querySelector('.nav-trigger[data-menu="res"]') || document.querySelector(".menu-btn"); }, title: "Resources", text: "Interview prep, delivery guides, the mindset atlas and the weekly feedback form are all in this menu." },
    { target: function () { return document.querySelector('.nav-trigger[data-menu="client"]') || document.querySelector(".client-icon"); }, title: "Your client", text: "Chat and email with this week's client lead here, and open the week's client ask. A red number means new messages." },
    { target: ".search-btn", title: "Find anything", text: "Search every page and lesson. Press / on a keyboard to open it." }
  ];
  function tourReady() {
    return window.FDE_LEARNER && window.FDE_LEARNER.signedIn() && !document.querySelector('[role="dialog"][aria-modal="true"]');
  }
  function tour(force) {
    var W = window.FDEViz && window.FDEViz.walkthrough;
    if (!W) return;
    var btn = document.getElementById("hub-tour");
    if (btn) btn.hidden = false;
    if (force) { W.start("welcome", TOUR); return; }
    if (W.seen("welcome")) return;
    var tries = 0;
    (function wait() {                                     // let sign-in, the privacy notice and the nav settle first
      if (tourReady() && (window.FDE_TOPNAV_READY || !window.FDE_TOPNAV)) return W.firstVisit("welcome", TOUR);
      if (++tries < 40) setTimeout(wait, 500);
    })();
  }

  function boot() {
    var tb = document.getElementById("hub-tour");
    if (tb) tb.addEventListener("click", function () { tour(true); });
    tour(false);
    var lead = document.getElementById("hub-lead");
    if (lead && leadOn()) lead.hidden = false;
    var h = parseHash(location.hash.slice(1));
    if (h) selected = h.w;
    wireTabs();
    wireAllResources();
    render();
    if (location.hash === "#resources") { var r = document.getElementById("resources"); if (r) r.scrollIntoView(); }
    else fromHash(false);
    window.addEventListener("hashchange", function () { fromHash(true); });
  }
  document.addEventListener("fde-learner-progress", render);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
