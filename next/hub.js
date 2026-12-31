/* hub.js: the curriculum page (next/index.html), ported from the approved hub draft (direction D, pass 4).
   Draws, from data.js (WEEKS, PHASES):
     - the top bar (draft 3, Charles Dec 9): left half is the next open day with its percent and one Start or Resume
       button (#hub-continue); right half is this week's client lead with the ticket and pull request dates;
     - a strip of ten week tabs grouped by phase (a real tablist: arrow keys, Home, End);
     - one week at a time: its five days;
     - "Weekly deadlines" (deadlines.js): always this calendar week's work, whichever week is on show.
   Open weeks (open-weeks.js) link their days; a locked week's tab says it opens soon and its days show unlinked.
   Day states come from the shell (and, when signed in, the server's progress via learner.js, which fires
   "fde-learner-progress"). Links: #week-3 or #w3 opens a week; #w03d2 opens its week and focuses the day. */
(function () {
  "use strict";
  // a day's page: a batch on its own version of a week (open-weeks.js) links straight to it
  function pageOf(id) { return id + (window.FDE_versionOf ? window.FDE_versionOf(+id.slice(1, 3)) : "") + ".html"; }
  var F = window.FDE || {};
  var WEEKS = window.WEEKS || [];
  var PHASES = window.PHASES || {};
  var NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  var SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  var FLAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>';
  var open = window.FDE_weekOpen || function (w) { return w === 1; };
  var have = {};
  (window.PAGES || []).forEach(function (p) { have[p.file] = true; });
  var selected = 0, picked = false;

  function id(w, d) { return "w" + String(w).padStart(2, "0") + "d" + d; }
  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; }
  var MIC = svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>');
  var MERGE = svg('<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M6 7.5v9M18 16.5V10a4 4 0 0 0-4-4h-3M13 3l-3 3 3 3"/>');
  var MEET = svg('<path d="M5 6h14v14H5zM5 10h14M9 3v4M15 3v4"/>');
  function shellIcon(name) { return (F.icons && F.icons[name]) || ""; }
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

  function note(isOpen) { return isOpen ? "" : '<p class="mat-note">This week opens soon. Its days are listed so you can see what is coming.</p>'; }

  /* ---------- the five days ---------- */
  function dayRow(wk, i, nd, isOpen) {
    var d = i + 1, k = id(wk.w, d), day = wk.days[i];
    var s = state(k);
    var cur = !!(nd && !nd.all && nd.id === k);
    var main = '<span class="day-when"><b>' + SHORT[i] + '</b><span class="sr-only">, ' + NAMES[i] + ', </span><span class="num">Day ' + pday(wk.w, d) + "</span>" +
      '<span class="sr-only">: </span></span>' +
      '<span class="day-main"><span class="day-t">' + esc(day.t) + "</span>" +
      (day.star ? '<span class="day-mile">' + FLAG + "Milestone</span>" : "") +
      (d === wk.days.length ? '<span class="sr-only">. </span><span class="day-also"><span>' + MIC + 'Interview</span><span class="sr-only">, </span><span>' + shellIcon("system") + "System design</span></span>" : "") +
      '<span class="sr-only">. </span><span class="day-s">' + esc(topics(day.s)) + "</span>" +
      "</span>" +
      '<span class="sr-only">. </span><span class="day-side">' +
      (cur ? '<span class="day-today">' + (s === "in-progress" ? "Today" : "Up next") + "</span>" : "") +
      (isOpen ? '<span class="day-st">' + icon(s) + '<span class="day-stw">' + (part(k) ? '<span class="num">' + part(k) + "%</span> through" : word(s)) + "</span></span>"
              : '<span class="day-st"><span class="day-stw">Opens soon</span></span>') + "</span>";
    var link = linkable(wk.w, d)
      ? '<a class="day-link" href="' + pageOf(k) + '"' + (cur ? ' aria-current="step"' : "") + ">" + main + "</a>"
      : '<div class="day-link">' + main + "</div>";
    return '<li class="day" id="' + k + '" data-state="' + s + '"' + (cur ? " data-current" : "") + (isOpen ? "" : " data-locked") + ">" + link + "</li>";
  }

  function weekSection(wk, nd) {
    var isOpen = open(wk.w);
    var days = wk.days.map(function (_, i) { return dayRow(wk, i, nd, isOpen); }).join("");
    return '<section class="wk-sec" id="week-' + wk.w + '" role="tabpanel" aria-labelledby="tab-w' + wk.w + '" data-w="' + wk.w + '"' + pcStyle(wk) + ">" +
      // Dec 9 review of PR 202 (Charles): no "Week N of 10, phase, N of 5 done" line under the title (the tab strip
      // already shows the week, phase and ticks).
      '<h2 class="wk-title" id="w' + wk.w + '-h">Week ' + wk.w + ": " + esc(wk.title) + "</h2>" +
      '<div class="wk-body">' +
      '<section class="mat" aria-labelledby="w' + wk.w + '-mat"><h3 class="sr-only" id="w' + wk.w + '-mat">This week’s material</h3>' +
      '<ol class="days">' + days + "</ol>" + note(isOpen) + "</section></div></section>";
  }

  /* ---------- the week strip ---------- */
  // Short enough for one line over a single tab.
  var SHORT_PHASE = { obs: "Observe", sec: "Security", cap: "Delivery" };
  function tabSize(w, nd) {
    if (!open(w)) return "locked";
    var at = nd ? nd.w : 1;
    return w < at - 2 || w > at ? "small" : "wide";
  }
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
        var size = tabSize(wk.w, nd), done = 0;
        var ticks = wk.days.map(function (_, i) { var k = id(wk.w, i + 1), s = state(k), p = part(k); if (s === "done") done++; return '<i data-state="' + s + '"' + (p ? ' style="--p:' + p / 100 + '"' : "") + "></i>"; }).join("");
        return '<button type="button" role="tab" class="wk-tab" id="tab-w' + wk.w + '" data-w="' + wk.w + '" aria-controls="week-' + wk.w + '" aria-selected="false" tabindex="-1"' +
          ' data-size="' + size + '"' + (now ? " data-now" : "") + (isOpen ? "" : ' data-locked title="Week ' + wk.w + ', opens soon"') + ">" +
          '<span class="tab-n">' + (isOpen ? "Week " : '<span class="sr-only">Week </span>') + wk.w + "</span>" +
          (isOpen && done === wk.days.length ? '<span class="tab-ok" aria-hidden="true">' + shellIcon("progress") + "</span>"
            : size === "wide" ? '<span class="tab-ticks" aria-hidden="true">' + ticks + "</span>" : "") +
          '<span class="sr-only">, ' + (isOpen ? [ph.label || "", done + " of " + wk.days.length + " days done", now ? "this week" : ""] : ["opens soon", ph.label || ""]).filter(Boolean).map(esc).join(", ") + "</span></button>";
      }).join("");
      var n = { wide: 0, small: 0, locked: 0 };
      g.weeks.forEach(function (wk) { n[tabSize(wk.w, nd)]++; });
      return '<div class="ph-grp" role="presentation" data-phase="' + esc(g.phase) + '" style="--grow:' + (n.wide * 3 + n.locked) + ";--small:" + n.small + (ph.c ? ";--pc:" + esc(ph.c) : "") + '">' +
        '<span class="ph-lbl" aria-hidden="true">' + esc((g.weeks.length === 1 && SHORT_PHASE[g.phase]) || ph.label || "") + "</span>" +
        '<div class="ph-tabs" role="presentation">' + tabs + "</div></div>";
    }).join("");
  }

  /* ---------- the top bar ---------- */
  // Left half: the next open day, how far into it, and one button. A day counts as finished at 80% (day-part-core.js
  // COUNTS), so a day shown here is under 80% or not started.
  function today(nd) {
    var line = document.getElementById("today-line"), sub = document.getElementById("today-sub");
    var go = document.getElementById("hub-continue"), n = document.getElementById("today-n"), card = document.getElementById("hub-today");
    if (!go || !nd) return;
    var wk = WEEKS[nd.w - 1], day = wk.days[nd.d - 1], num = pday(nd.w, nd.d);
    var c = phaseOf(wk).c;
    if (card && c) card.style.setProperty("--phase", c);
    go.href = pageOf(nd.id);
    if (n) n.textContent = num;
    if (nd.all) {
      if (line) line.innerHTML = '<span class="today-state" data-state="done">Done</span> You finished every open day.';
      if (sub) sub.textContent = open(nd.w + 1) || nd.w >= WEEKS.length ? "Every week stays open for review." : "Week " + (nd.w + 1) + " opens soon. Every open week stays open for review.";
      go.textContent = "Review day " + num;
      return;
    }
    var started = !nd.fresh, p = part(nd.id);
    var where = started ? (p ? ', <span class="today-pct num">' + p + "%</span> through" : ", in progress") : ", up next";
    if (line) line.innerHTML = '<span class="today-state" data-state="' + (started ? "in-progress" : "not-started") + '">Day ' + num + where + "</span> " + esc(day.t);
    if (sub) sub.textContent = "Week " + nd.w + ", " + NAMES[nd.d - 1] + ".";
    go.textContent = (started ? "Resume" : "Start") + " day " + num;
  }

  // Right half: this week's client lead. The dates follow the weekly rhythm (Charles, Dec 7): tickets by email by
  // Tuesday, the pull request to the fork's main by Friday at noon, Codex fixes by about 2 PM, and the demo the next
  // Monday at 10:30 AM (Charles, Dec 10; the same days as client-lead.js rhythm()).
  // Signed in with the lead page on, it returns to the chat and names the lead once the top bar has fetched it
  // (topnav.js fires "fde-lead-info"); otherwise it opens the week's ask. Names are set as text, never as HTML.
  var LEAD = { name: "", chat: 0, email: 0 };
  var COHORT = (typeof window !== "undefined" && window.FDE_COHORT) || "";
  // Null when the browser still caches a cohort-days.js without week().
  function weekDates(now) {
    var DAYS = (typeof window !== "undefined" ? window : globalThis).FDE_COHORT_DAYS;
    return DAYS && DAYS.week ? DAYS.week(COHORT, now) : null;
  }
  function md(d) { return (d.getMonth() + 1) + "/" + d.getDate(); }
  function leadHalf(now) {
    var line = document.getElementById("lead-line"), sub = document.getElementById("lead-sub"), go = document.getElementById("hub-lead-go");
    if (!line || !sub || !go) return;
    var w = weekDates(now);
    // One line: the next of the two deadlines. "Weekly deadlines" lists them all.
    if (w) sub.textContent = w.first ? w.first.text : !w.ticketsPast ? "Tickets due " + w.on.ticketsDay + " " + md(w.tix) + "." : "Pull request " + (w.prPast ? "was due" : "due") + " " + w.on.prDay + " " + md(w.pr) + " " + (w.on.prWhen || "at noon") + ".";
    var state = line.querySelector(".today-state");
    var rest = line.lastChild && line.lastChild !== state ? line.lastChild : line.appendChild(document.createTextNode(""));
    if (!leadOn()) {
      state.textContent = "This week's client";
      rest.textContent = " Read the ask and plan your tickets";
      go.href = "client-lead.html#requirements"; go.textContent = "Read the client ask";
      return;
    }
    var first = LEAD.name ? LEAD.name.split(/\s+/)[0] : "";
    var news = LEAD.chat + LEAD.email;
    state.textContent = "Your client lead";
    // No message count here (Charles, Dec 9 review of PR 202: no "2" anywhere); the bell lists each Client message.
    rest.textContent = " " + (first || "Your lead") + (news ? " sent you new messages" : " is on chat for this week's ask");
    go.href = "client-lead.html#chat"; go.textContent = first ? "Return to " + first : "Open the chat";
  }
  document.addEventListener("fde-lead-info", function (e) {
    var d = (e && e.detail) || {};
    LEAD.name = d.name ? String(d.name).slice(0, 80) : "";
    LEAD.chat = Math.max(0, Number(d.chat) || 0); LEAD.email = Math.max(0, Number(d.email) || 0);
    leadHalf();
  });

  var STAFF = { qc: 1, trainer: 1, admin: 1, owner: 1 };
  var DUE_ICON = { tickets: "task", design: "system" };
  function dueRow(r, first) {
    var icon = r.key === "pr" ? MERGE : r.key === "interview" ? MIC : shellIcon(DUE_ICON[r.key]);
    return '<li class="due-row" data-due="' + r.key + '" data-state="' + r.state + '">' + icon +
      '<div class="due-t"><b>' + r.title + (r.ai ? ' <span class="due-ai" title="Uses AI">' + shellIcon("ai") + '<span class="sr-only">, uses AI</span></span>' : "") + "</b>" +
      '<span class="due-s"><span class="due-when">' + r.when + (r.status || r.state === "late" ? "." : "") + "</span>" + (r.status ? " <span>" + r.status + "</span>" : "") + "</span></div>" +
      '<a class="btn ' + (first ? "due-next" : "btn-quiet") + '" href="' + r.href + '">' + r.action + '<span class="sr-only">: ' + r.title + "</span></a></li>";
  }
  // Meetings outside the daily class link, and classes moved or cancelled (class-link.js keeps them), for the week ahead. Each
  // stays an hour past its start. Times are in the reader's own time zone.
  function meetings(now) {
    return ((window.FDE_CLASS || {}).events || []).filter(function (e) { return e.at + 36e5 > now && e.at < now + 7 * 864e5; });
  }
  function meetingRow(e) {
    var on = new Date(e.at), was = e.was && new Date(e.was), time = { hour: "numeric", minute: "2-digit" };
    if (was && was.toDateString() !== on.toDateString()) time.weekday = "short";
    return '<li class="due-row" data-meet>' + MEET + '<div class="due-t"><b>' + e.title + '</b><span class="due-s">' + on.toLocaleDateString("en-US", { weekday: "short" }) + " " + md(on) + ", " +
      on.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + " your time" + (was ? ", was " + was.toLocaleTimeString("en-US", time) : "") + "</span></div></li>";
  }
  /* A trainer is in no cohort, so the panel shows the picked week's dates for one of theirs: the one they last picked here
     or on the desk (trainer-desk.js keeps it), else the newest. Until a week is picked, the page opens on the week the cohort is in. The dates only: there is no work of theirs to report. */
  var DESK = { list: null, slug: "", week: 0 }, PICKED = "fde-desk:cohort";
  var PLAIN = { tickets: "Tickets", pr: "Pull request", interview: "AI interview", design: "System design" };
  async function askCohorts() {
    DESK.list = [];
    var K = window.FDE_KEEP, had = K && K.get("/trainer/cohorts");
    if (had) takeCohorts(had.body);
    try {
      var token = window.FDE_ensureSession ? await window.FDE_ensureSession(false) : localStorage.getItem("fde_session");
      if (!token || !window.FDE_RUN_URL) return;
      var res = await fetch(window.FDE_RUN_URL.replace(/\/$/, "") + "/trainer/cohorts", { headers: { authorization: "Bearer " + token }, cache: "no-store" });
      var body = res.ok && await res.json();
      if (!body || !body.ok) return;
      body.cohorts = (body.cohorts || []).map(function (c) { var x = Object.assign({}, c); delete x.zoom; return x; });   // the meeting link is never kept
      if (K) K.put("/trainer/cohorts", body);
      if (!had || JSON.stringify(had.body) !== JSON.stringify(body)) takeCohorts(body);
    } catch (e) { return; }
  }
  function takeCohorts(body) {
    DESK.list = (body.cohorts || []).filter(function (c) { return /^\d{4}-\d{2}-\d{2}$/.test(c.start || ""); })
      .sort(function (a, b) { return a.start < b.start ? 1 : a.start > b.start ? -1 : a.slug < b.slug ? 1 : -1; });
    var kept = ""; try { kept = sessionStorage.getItem(PICKED); } catch (e) { /* private mode */ }
    pickCohort(DESK.list.some(function (c) { return c.slug === kept; }) ? kept : (DESK.list[0] || {}).slug);
  }
  function mondayOf(slug) {
    var p = DESK.list.filter(function (c) { return c.slug === slug; })[0].start.split("-"), mon = new Date(+p[0], p[1] - 1, +p[2]);
    mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7);
    return mon;
  }
  function pickCohort(slug) {
    if (!slug) return;
    DESK.slug = COHORT = slug;
    DESK.week = Math.min(10, Math.max(1, Math.floor((Date.now() - mondayOf(slug)) / 6048e5) + 1));
    leadHalf();
    if (picked) drawDue(); else select(DESK.week, { auto: true });
  }
  function drawDesk(box) {
    if (!DESK.list) askCohorts();
    var c = DESK.list.filter(function (x) { return x.slug === DESK.slug; })[0], CD = window.FDE_COHORT_DAYS;
    box.hidden = !c || !CD || !CD.week;
    if (box.hidden) return;
    var mon = mondayOf(c.slug);
    mon.setDate(mon.getDate() + 7 * (selected - 1));
    var next = new Date(mon), w = CD.week(c.slug, +mon), kit = window.FDE_CLASS_LINK;
    next.setDate(mon.getDate() + 7);
    var met = kit && kit.calendar ? kit.calendar(c).events.filter(function (e) { return e.at >= +mon && e.at < +next; }) : [];
    document.getElementById("due-week").innerHTML = "Week " + selected + (DESK.list.length > 1 ? ' <select class="due-co" id="due-co" aria-label="Cohort">' + DESK.list.map(function (x) {
      return '<option value="' + esc(x.slug) + '"' + (x === c ? " selected" : "") + ">" + esc(x.label || x.slug) + "</option>";
    }).join("") + "</select>" : ", " + esc(c.label || c.slug));
    document.getElementById("due-list").innerHTML = met.map(meetingRow).join("") + window.FDE_DEADLINES.rows(null, w.on, w).map(function (r) {
      var title = PLAIN[r.key] || "Week " + w.first.week + " pull request", icon = r.key === "pr" || r.key === "early" ? MERGE : r.key === "interview" ? MIC : shellIcon(DUE_ICON[r.key]);
      return '<li class="due-row" data-due="' + r.key + '">' + icon + '<div class="due-t"><b>' + title + '</b><span class="due-s">' + r.when + "</span></div></li>";
    }).join("");
    document.getElementById("due-done").innerHTML = "";
    var pick = document.getElementById("due-co");
    if (pick) pick.addEventListener("change", function () {
      try { sessionStorage.setItem(PICKED, pick.value); } catch (e) { /* private mode */ }
      pickCohort(pick.value);
      document.getElementById("due-co").focus({ preventScroll: true });
    });
  }
  function drawDue() {
    var box = document.getElementById("hub-due"), D = window.FDE_DEADLINES, go = document.getElementById("hub-continue");
    if (!box || !D) return;
    var me = null;
    try { me = JSON.parse(localStorage.getItem("fde_identity") || "null"); } catch (e) {  }
    var w = weekDates(), show = !!w && !(me && STAFF[me.role]);
    box.hidden = !show;
    if (go) { go.classList.toggle("btn-primary", !show); go.classList.toggle("btn-quiet", show); }
    if (me && STAFF[me.role] && me.role !== "qc") return drawDesk(box);
    if (!show) return;
    var work = me && window.FDE_WORK || null, focus = document.activeElement && document.activeElement.closest && document.activeElement.closest("[data-due]");
    var rows = D.rows(work, w.on, w), todo = rows.filter(function (r) { return r.state !== "done"; });
    var key = focus && focus.getAttribute("data-due");
    document.getElementById("due-week").textContent = work && work.week !== selected ? "Week " + work.week : "";
    document.getElementById("due-list").innerHTML = meetings(Date.now()).map(meetingRow).join("") + todo.map(function (r, i) { return dueRow(r, i === 0); }).join("");
    document.getElementById("due-done").innerHTML = rows.filter(function (r) { return r.state === "done"; }).map(function (r) {
      return "<li>" + shellIcon("progress") + r.status + "</li>";
    }).join("");
    var back = key && document.querySelector('[data-due="' + key + '"] .btn');
    if (back) back.focus({ preventScroll: true });
  }
  document.addEventListener("fde-work-known", drawDue);
  document.addEventListener("fde-class-kit", function () { if (DESK.list) drawDue(); });   // it reads a cohort's marked days, and can load after them

  // class-link.js asks for the cohort once for the whole page and sets FDE_COHORT.
  document.addEventListener("fde-cohort", function () {
    COHORT = window.FDE_COHORT || "";
    leadHalf();
    drawDue();
  });

  /* ---------- render ---------- */
  function render() {
    var nd = nextDay();
    today(nd);
    leadHalf();

    var tablist = document.getElementById("wk-tabs"), panels = document.getElementById("wk-panels");
    if (!tablist || !panels) return;
    var focused = document.activeElement && document.activeElement.id;
    tablist.innerHTML = strip(nd);
    panels.innerHTML = WEEKS.map(function (wk) { return weekSection(wk, nd); }).join("");
    if (!picked) selected = DESK.week || (nd ? nd.w : 1);
    select(selected, { auto: true });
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
    if (!opts.auto) picked = true;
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
    document.body.setAttribute("data-ask-week", w);
    drawDue();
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
    if (linkable(+m[1], +m[2])) { location.href = pageOf(it.id); return; }
    try { history.replaceState(null, "", "#" + it.id); } catch (e) { /* sandboxed */ }
    select(+m[1], { animate: true });
    requestAnimationFrame(function () { focusDay(it.id, true); });
  };

  // Other pages' "All resources" links land on #resources, which opens the top bar's Resources menu (or the phone menu).
  function openResources() {
    var vis = function (el) { return el && el.offsetParent !== null; };
    var t = document.querySelector('.nav-trigger[data-menu="res"]'), m = document.querySelector(".menu-btn"), b = vis(t) ? t : vis(m) ? m : null;
    if (!b) return;
    if (b.getAttribute("aria-expanded") !== "true") b.click();
    b.focus();
  }

  // The welcome tour: runs once after the learner first signs in, and again from "Show the tour".
  // Steps whose part is hidden (the phone layout swaps the menus for icons) are skipped by the walkthrough.
  var TOUR = [
    { target: "#hub-continue", title: "Start here each day", text: "This button always takes you to your next day. Each day is a short brief, a build and a check." },
    { target: "#wk-strip", title: "Your ten weeks", text: "Pick a week to see its five days and that week's client ask. Weeks that are not open yet say what they cover and open as the program moves on." },
    { target: function () { return document.querySelector('.nav-trigger[data-menu="res"]') || document.querySelector(".menu-btn"); }, title: "Resources", text: "Interview prep, delivery guides and the mindset atlas are all in this menu." },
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
    var h = parseHash(location.hash.slice(1));
    if (h) { selected = h.w; picked = true; }
    wireTabs();
    render();
    if (location.hash === "#resources") window.addEventListener("load", openResources);   // the menus are built by then
    else fromHash(false);
    window.addEventListener("hashchange", function () { if (location.hash === "#resources") openResources(); else fromHash(true); });
  }
  document.addEventListener("fde-learner-progress", render);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
