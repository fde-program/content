/* Trainer desk: the "Where everyone is" board (who needs you is marked on the circles) for one cohort, plus the
   learner detail and holidays dialogs. It reads only what the trainer page
   already loads (/trainer/overview + /trainer/cohorts) and writes only the
   cohort schedule (/trainer/cohort/schedule). Everything that has no service
   yet (nudges, one-on-one asks, client work, code review) says so plainly
   instead of showing made-up data. */
(function (root) {
  "use strict";

  var SECTIONS = [
    { a: 1, b: 2, name: "Foundation AI Engineering", c: "#e8590c" },
    { a: 3, b: 5, name: "Agentic Systems", c: "#1c7ed6" },
    { a: 6, b: 7, name: "Production AI Systems", c: "#0b7285" },
    { a: 8, b: 8, name: "AI Observability", c: "#0ca678" },
    { a: 9, b: 9, name: "Production and Security", c: "#e03131" },
    { a: 10, b: 10, name: "Delivery and Handover", c: "#f08c00" }];
  var DAYS = 50;
  var I = {
    alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    git: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="9" r="2.2"/><path d="M6 8.2v7.6M18 11.2c0 3-3 3.8-9.8 5.6"/>',
    scope: '<path d="M4 7h11M4 12h7M4 17h9"/><path d="m15 15 2.5 2.5L21 13"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    spark: '<path d="M12 3.5 13.8 9 19.5 10.5 13.8 12 12 17.5 10.2 12 4.5 10.5 10.2 9z"/><path d="M18.5 16.5v4M16.5 18.5h4"/>',
    banner: '<path d="M4 10v4l3 .5V9.5zM7 9.5 18 5v14L7 14.5"/><path d="M9 15l1 4.5h2.5L12 16"/>'
  };
  function ic(n) { return '<svg class="dk-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + I[n] + "</svg>"; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }

  /* ---- calendar: lesson days skip weekends and the cohort's holidays ---- */
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  function iso(dt) { return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0"); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmt(s, long) { return parse(s).toLocaleDateString("en-US", long ? { weekday: "long", month: "short", day: "numeric" } : { weekday: "short", month: "short", day: "numeric" }); }
  function schedule(start, hol) {
    var out = [], dt = parse(start), guard = 0;
    while (out.length < DAYS && guard++ < 400) {
      var s = iso(dt), w = dt.getDay();
      if (w !== 0 && w !== 6 && hol.indexOf(s) < 0) out.push(s);
      dt.setDate(dt.getDate() + 1);
    }
    return out;
  }
  function wk(d) { return Math.ceil(d / 5); }
  function dIn(d) { return ((d - 1) % 5) + 1; }
  function dayName(d) { return "Week " + wk(d) + ", Day " + dIn(d); }
  function shortDay(d) { return "W" + wk(d) + " D" + dIn(d); }
  function wks(s) { return s.a === s.b ? "Week " + s.a : "Weeks " + s.a + "–" + s.b; }
  function sectionOf(w) { for (var i = 0; i < SECTIONS.length; i++) if (w >= SECTIONS[i].a && w <= SECTIONS[i].b) return SECTIONS[i]; return SECTIONS[SECTIONS.length - 1]; }

  /* ---- state ---- */
  var S = { el: null, bridge: null, learners: [], cohorts: [], today: iso(new Date()), cohort: "", lastFocus: null, lead: null, leadAt: 0, pending: null, counts: null };
  function TL() { return root.FDETrainerLeads || null; }
  function leadOf(id) { return TL() ? TL().forLearner(S.lead, id) : { changes: [], escalations: [], markers: [], scope: false }; }

  function cohortRec() { return S.cohorts.find(function (c) { return c.slug === S.cohort; }) || null; }
  function schedOf(c) { return c && c.start && ISO.test(c.start) ? schedule(c.start, Array.isArray(c.holidays) ? c.holidays : []) : null; }
  function sched() { return schedOf(cohortRec()); }
  function schedFor(slug) { return schedOf(S.cohorts.find(function (c) { return c.slug === slug; }) || null); }
  function todayDay(sch) { var n = 0; sch.forEach(function (d, i) { if (d <= S.today) n = i + 1; }); return n; }
  /* Hidden learners (roster-cleanup draft 4) leave the pace map and Needs you; their records stay as they are. */
  function isHidden(id) { return !!(S.bridge && S.bridge.hidden && S.bridge.hidden(id)); }
  function cohortLearners() { return S.learners.filter(function (l) { return (S.cohort === ALL || l.cohort === S.cohort) && l.role !== "practice" && !isHidden(l.id); }); }
  /* One cohort picker (trainer-additions.html section 8): the header select drives the pace map,
     Needs you and the roster together. ALL is "All cohorts"; UAT holds logins in no cohort. */
  var ALL = "__all", UAT = "UAT";
  /* Learners per cohort. The overview can load one cohort only (GET /trainer/overview?cohort=), so its
     counts field covers every cohort; without it (an older backend) the loaded learners are everyone. */
  function countsOf() {
    if (S.counts && typeof S.counts === "object") return S.counts;
    var counts = {};
    S.learners.forEach(function (l) { if (l.role !== "practice") counts[l.cohort] = (counts[l.cohort] || 0) + 1; });
    return counts;
  }
  function hasUat() { return (countsOf()[UAT] || 0) > 0 || S.learners.some(function (l) { return l.cohort === UAT && l.role !== "practice"; }); }
  function validCohort(v) { return v === ALL || (v === UAT && hasUat()) || S.cohorts.some(function (c) { return c.slug === v; }); }
  /* What each pace map and Needs you reads: one group per cohort shown. */
  function groups() {
    var slugs = S.cohort === ALL ? S.cohorts.map(function (c) { return c.slug; }) : [S.cohort];
    return slugs.map(function (slug) {
      var c = S.cohorts.find(function (x) { return x.slug === slug; }) || null, sch = schedOf(c);
      return { c: c, sch: sch, t: sch ? todayDay(sch) : 0, ls: S.learners.filter(function (l) { return l.cohort === slug && l.role !== "practice"; }) };
    });
  }
  /* Class days since the learner last finished anything: weekends and holidays don't count. */
  function idle(l, sch) {
    if (!l.lastActive) return null;
    return sch.filter(function (d) { return d > l.lastActive && d <= S.today; }).length;
  }
  /* Day percent (day-pct-draft.html, approved Dec 9): GET /trainer/overview gives dayPct, { "w01d2": 85 } for days
     a learner has read part of (fde-backend PR 65). Owner, Dec 9: "80% counts", so for pace a day at 80% or more
     counts as finished (next/day-part-core.js COUNTS). A day at 80% counts as finished on the site too (draft 3, Dec 9); there is no end-of-day summary. */
  var COUNTS = (root.FDE_DAY_PART && root.FDE_DAY_PART.COUNTS) || 80;
  function idOfDay(d) { return "w" + (wk(d) < 10 ? "0" : "") + wk(d) + "d" + dIn(d); }
  function pctOf(l, d) {
    var v = l && l.dayPct && typeof l.dayPct === "object" ? Number(l.dayPct[idOfDay(d)]) : NaN;
    return isFinite(v) && v > 0 ? Math.min(100, Math.round(v)) : 0;
  }
  // The furthest day that counts for pace: finished days, then any run of days right after them at 80% or more.
  function paceDay(l) { var f = l.furthestDay || 0; while (f < DAYS && pctOf(l, f + 1) >= COUNTS) f++; return f; }
  /* Inactivity only counts against a learner who is behind (Charles, Dec 18: "We should likely only set warnings
     on in-activity to candidates that are behind"). A learner who finished up to today, or past it, and then
     stopped opening lessons (say, to work their signed-off tickets) stays on pace or ahead. Behind is the same
     line as below: two or more class days short of today. */
  var BEHIND = 2;
  function pace(l, sch, t) {
    var day = paceDay(l), gone = idle(l, sch), gap = t - day;
    if (gone == null && day === 0) return t >= 2 ? { k: "stuck", w: "Not started", tone: "fault" } : { k: "on", w: "Not started", tone: "healthy" };
    if (gone != null && gone >= 2 && gap >= BEHIND) return { k: "stuck", w: "Inactive " + gone + " class days", tone: "fault", gone: gone };
    if (gap >= BEHIND) return { k: "behind", w: gap + " days behind", tone: "degraded" };
    if (gap < 0) return { k: "ahead", w: "Ahead by " + (-gap), tone: "healthy" };
    return { k: "on", w: "On pace", tone: "healthy" };
  }
  // Learner's privacy notice acceptance, from the overview's privacyAck/privacyCurrent.
  function privacyWord(l) {
    if (l.role !== "learner") return "Not asked";
    var a = l.privacyAck;
    if (!a || !a.at) return "Not yet";
    var when = new Date(a.at);
    var day = isNaN(when) ? "" : when.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return (l.privacyCurrent === false ? "Older version, accepted " : "Accepted ") + day;
  }

  function lastWord(s) {
    if (!s) return "No activity yet";
    var n = Math.round((parse(S.today) - parse(s)) / 864e5);
    return n <= 0 ? "Today" : n === 1 ? "Yesterday" : n + " days ago";
  }
  /* Days opened (days-opened-draft.html, Dec 9): GET /trainer/overview gives daysOpened (day ids opened but
     not finished, e.g. "w01d2") and furthestOpened (furthest day opened or finished). Pace and Needs you still
     count finished days only; these show how far past that a learner has read. */
  function dayNum(id) { var m = /^w(\d{2})d([1-5])$/.exec(String(id)); return m ? (Number(m[1]) - 1) * 5 + Number(m[2]) : 0; }
  function openedSet(l) {
    var o = {};
    (Array.isArray(l.daysOpened) ? l.daysOpened : []).forEach(function (id) { var d = dayNum(id); if (d) o[d] = true; });
    return o;
  }
  function reachOf(l) { return Math.max(Number(l.furthestOpened) || 0, l.furthestDay || 0); }
  function aheadOf(l) { return Math.max(0, reachOf(l) - (l.furthestDay || 0)); }
  /* The furthest-day words for Needs you and the chips' labels. */
  function openedWords(l) {
    var f = l.furthestDay || 0, r = reachOf(l);
    if (!f) return r ? "Opened up to " + shortDay(r) + ", none finished" : "Nothing opened yet";
    return r > f ? "Finished " + shortDay(f) + ", opened up to " + shortDay(r) : "";
  }

  /* The roster's "This section" column (mockup d/trainer.js sprintTicks): one tick per
     class day of the current section, filled up to the learner's furthest day. */
  function ticksHTML(l, t) {
    var s = sectionOf(wk(t)), a = (s.a - 1) * 5 + 1, b = s.b * 5, f = l.furthestDay || 0, o = openedSet(l), h = "", k = 0;
    var parts = [];
    for (var d = a; d <= b; d++) {
      var p = d <= f ? 0 : pctOf(l, d), st = d <= f || p >= COUNTS ? "done" : p ? "part" : o[d] ? "open" : "";
      if (st === "open") k++;
      if (p) parts.push(shortDay(d) + " " + p + "%" + (p >= COUNTS ? ", counts as done" : ""));
      h += '<i class="' + st + (d === t ? " now" : "") + (dIn(d) === 5 ? " wk" : "") + '"' + (st === "part" ? ' style="--p:' + p / 100 + '"' : "") + "></i>";
    }
    return '<span class="dk-ticks" style="--n:' + (b - a + 1) + '" role="img" aria-label="' + esc(s.name) + ": " + Math.max(0, Math.min(b, f) - a + 1) + " of " + (b - a + 1) + " days done" + (parts.length ? ", part read: " + parts.join(", ") : "") + (k ? ", " + k + " more opened" : "") + '">' + h + "</span>";
  }
  /* What the roster table needs from the desk for one learner: pace, the section ticks and
     last active, from the same schedule the pace map uses. Null for practice logins and
     for cohorts with no start date yet. */
  /* Client work by week. Mockup trainer.js:256 (roster column), :282 (Week by week), :305-307 (Deliverables).
     A week's client work is the pull request into their fork's main, as fde-backend reads it
     (GET /trainer/learner/progress weeks[].pr; GET /trainer/overview weekPrs). There is no trainer
     review step yet, so a merged PR shows as Merged, not Reviewed (Charles, Dec 9: Friday review is
     Codex and his own read). The roster column and the Client work tab now read each learner's
     dev-to-main PR from trainer-final-pr.js; this map stays for Week by week on Overview. */
  var PR_WORD = { merged: ["merged", "Merged"], open: ["submitted", "PR open"], closed: ["late", "Closed, not merged"] };
  function weekOf(day) { return day ? Math.ceil(day / 5) : 0; }
  function workState(prs, wk, cur) {
    var st = prs && prs[wk];
    if (st && PR_WORD[st]) return { s: PR_WORD[st][0], w: PR_WORD[st][1] };
    if (wk < cur) return { s: "missing", w: "Not in" };
    return null; // this week's isn't due until Friday
  }
  function workCell(l) {
    var sch = schedFor(l.cohort), cur = sch ? weekOf(todayDay(sch)) : 0;
    if (!cur || !l || l.role === "practice") return '<span class="muted">—</span>';
    var FP = root.FDETrainerFinalPR, fp = FP ? FP.cellHTML(l, cur) : null;
    if (fp) return fp; // the dev-to-main PR, once /trainer/final-prs has answered
    var prs = l.weekPrs || {}, wk = prs[cur] ? cur : cur - 1;
    if (wk < 1) return '<span class="muted">Due Friday</span>';
    var st = workState(prs, wk, cur);
    return '<span class="wst" data-s="' + st.s + '">W' + wk + ": " + esc(st.w) + "</span>";
  }
  function prMap(prog) {
    var m = {};
    (prog.weeks || []).forEach(function (w) { if (w.pr && w.pr.state) m[w.week] = w.pr.state; });
    return m;
  }
  function prLink(pr) {
    var t = esc(pr.title || ("Pull request " + pr.number));
    return /^https:\/\/github\.com\//.test(String(pr.url || "")) ? '<a href="' + esc(pr.url) + '" target="_blank" rel="noopener">' + t + "</a>" : t;
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function signoffWord(so) {
    if (!so) return "";
    var w = { approved: "Signed off", changes_requested: "Changes asked for", rejected: "Not signed off" }[so.decision] || String(so.decision || "");
    return w + (so.overridden ? " (trainer decision)" : "");
  }
  function weeksHTML(prog, l) {
    if (!prog) return '<p class="dk-muted">Loading their weeks…</p>';
    if (prog.fail) return '<p class="dk-muted">' + esc(prog.fail) + "</p>";
    var list = (prog.weeks || []).slice().reverse(), prs = prMap(prog);
    if (!list.length) return '<p class="dk-muted">No weeks yet.</p>';
    return list.map(function (w) {
      var st = workState(prs, w.week, prog.week), t = w.tickets || {}, ai = w.ai || {}, cur = w.week === prog.week;
      var iv = cur ? '<span class="wk-s">' + ic("mic") + (l.weeklyInterviewDone ? "<b>Interview done</b>" : '<span class="dk-muted">No interview</span>') + "</span>" : "";
      // The week's dev-to-main PR from the roster's final PR read when it has that week, and a way into
      // its review on Client work (files, viewer, Monday questions) so no tab is a dead end.
      var FP = root.FDETrainerFinalPR, fw = FP && FP.weekState ? FP.weekState(l.id, w.week, prog.week) : null;
      var prLine = fw ? '<span class="wst" data-s="' + esc(fw.s) + '">' + esc(fw.w) + "</span>" + (fw.number ? " #" + fw.number : "") :
        (w.pr ? prLink(w.pr) + ", " + esc(PR_WORD[w.pr.state] ? PR_WORD[w.pr.state][1] : w.pr.state) : '<span class="dk-muted">None read from their fork' + (cur ? " yet. Due Friday." : ".") + "</span>");
      var body = "<h4>Pull request into main</h4><p>" + prLine + (FP ? ' <button type="button" class="linkish" data-go-pr="' + w.week + '">Review the PR</button>' : "") + "</p>" +
        "<h4>Tickets</h4><p>" + (t.total ? t.done + " of " + t.total + " done: " + plural(t.byKind.task || 0, "task", "tasks") + ", " + plural(t.byKind.requirement || 0, "requirement", "requirements") + ", " + plural(t.byKind.user_story || 0, "user story", "user stories") : '<span class="dk-muted">None on their lead page.</span>') + "</p>" +
        "<h4>Client sign-off</h4><p>" + (w.signoff ? esc(signoffWord(w.signoff)) + (w.signoff.summary ? ": " + esc(w.signoff.summary) : "") : '<span class="dk-muted">Not yet.</span>') + "</p>" +
        "<h4>AI use</h4><p>" + plural(ai.n || 0, "request", "requests") + (ai.usd ? ", about $" + Number(ai.usd).toFixed(2) : "") + "</p>";
      return '<details class="wk"' + (cur ? " open" : "") + '><summary><b>Week ' + w.week + "</b>" + iv +
        '<span class="wk-s">' + ic("scope") + (t.total ? '<b class="num">' + t.done + "/" + t.total + "</b> tickets" : '<span class="dk-muted">No tickets</span>') + "</span>" +
        '<span class="wk-s">' + ic("spark") + '<b class="num">' + (ai.n || 0) + "</b> AI</span>" +
        (st ? '<span class="wst" data-s="' + st.s + '">' + esc(st.w) + "</span>" : "") + "</summary>" +
        '<div class="wk-b">' + body + "</div></details>";
    }).join("");
  }
  function delivHTML(prog) {
    if (!prog) return '<p class="dk-muted">Loading…</p>';
    if (prog.fail) return '<p class="dk-muted">' + esc(prog.fail) + "</p>";
    var prs = prMap(prog), rows = (prog.weeks || []).slice().reverse().map(function (w) {
      var st = workState(prs, w.week, prog.week);
      if (!st) return "";
      return '<li class="ld-blk"><div class="wl-top"><h3>Week ' + w.week + ' client deliverable</h3><span class="wst" data-s="' + st.s + '">' + esc(st.w) + "</span></div>" +
        (w.pr ? "<p>" + prLink(w.pr) + "</p>" : "") + (w.signoff ? '<p class="dk-muted">' + esc(signoffWord(w.signoff)) + "</p>" : "") + "</li>";
    }).join("");
    return rows ? '<ul class="wl">' + rows + "</ul>" : '<p class="dk-muted">Nothing due yet. Week ' + esc(prog.week) + "’s pull request is due Friday.</p>";
  }
  async function loadProgress(d, l, ctx) {
    if (!S.bridge || !S.bridge.api) return;
    var res = await S.bridge.api("/trainer/learner/progress?id=" + encodeURIComponent(l.id)), prog;
    if (res.ok && res.data && res.data.weeks) prog = res.data;
    else prog = { fail: res.status === 403 ? "That learner isn’t in your cohorts." : "Could not load their weeks (" + failWord(res) + ")." };
    var a = d.querySelector("#dk-weeks"), b = d.querySelector("#dk-deliv");
    if (a) a.innerHTML = weeksHTML(prog, l);
    if (b) b.innerHTML = delivHTML(prog);
    if (ctx) { ctx.prog = prog; ctx.draw(); }
  }

  function rosterInfo(l) {
    if (!l || l.role === "practice") return null;
    var sch = schedFor(l.cohort), t = sch ? todayDay(sch) : 0;
    if (!t) return null;
    return { pace: pace(l, sch, t), ticks: ticksHTML(l, t), last: lastWord(l.lastActive), work: workCell(l), week: weekOf(t), sec: (function (s) { return s.name + ", " + wks(s); })(sectionOf(weekOf(t))) };
  }

  /* ---- render ---- */
  /* Which cohort the desk opens on: the one picked earlier in this tab, else the newest cohort that has
     started (latest first class day on or before today), else the one with the most learners.
     The pick lasts for the tab (sessionStorage), so a fresh visit lands on the newest cohort again. */
  var PICK_KEY = "fde-desk:cohort";
  function remembered() { try { return root.sessionStorage ? root.sessionStorage.getItem(PICK_KEY) || "" : ""; } catch (e) { return ""; } }
  function remember(v) { try { if (root.sessionStorage) root.sessionStorage.setItem(PICK_KEY, v); } catch (e) { /* private mode */ } }
  function newestStarted() {
    var started = S.cohorts.filter(function (c) { return c.start && ISO.test(c.start) && c.start <= S.today; });
    started.sort(function (a, b) { return a.start < b.start ? 1 : a.start > b.start ? -1 : 0; });
    return started.length ? started[0].slug : "";
  }
  function defaultCohort() {
    var r = remembered();
    if (r && validCohort(r)) return r;
    var n = newestStarted();
    if (n) return n;
    var counts = countsOf();
    var known = S.cohorts.filter(function (c) { return counts[c.slug]; });
    known.sort(function (a, b) { return counts[b.slug] - counts[a.slug]; });
    return known.length ? known[0].slug : (S.cohorts[0] ? S.cohorts[0].slug : "");
  }

  function render() {
    if (!S.el) return;
    if (!S.cohort || !validCohort(S.cohort)) S.cohort = defaultCohort();
    var c = cohortRec(), sch = sched(), all = S.cohort === ALL;
    /* The shared work-page head (next/shell.css .page-head.is-work): the title, today under it, then the cohort and actions.
       The select gains "All cohorts" (and UAT when someone is in no cohort): trainer-additions.html section 8. */
    var opt = function (v, w) { return '<option value="' + esc(v) + '"' + (v === S.cohort ? " selected" : "") + ">" + esc(w) + "</option>"; };
    var head = '<div class="page-head is-work"><div><h1 id="dk-title">Trainer desk</h1><p class="page-sub" id="dk-today">' + esc(fmt(S.today, true)) + "." +
      (all ? " All cohorts." : S.cohort === UAT ? " UAT logins." : c && sch ? " " + esc(c.label || c.slug) + " is on " + esc(dayName(Math.max(1, todayDay(sch)))) + "." : "") + "</p></div>" +
      '<div class="dk-tools">' + (S.cohorts.length ? '<div class="tr-field"><label for="dk-cohort">Cohort</label><select id="dk-cohort">' + opt(ALL, "All cohorts") +
        S.cohorts.map(function (x) { return opt(x.slug, x.label || x.slug); }).join("") + (hasUat() ? opt(UAT, "UAT") : "") + "</select></div>" : "") +
      // Dates and Announce act on one cohort, so they show once one is picked.
      (c ? '<button type="button" class="btn btn-quiet" id="dk-sched">' + ic("cal") + "Dates, holidays and Zoom</button>" : "") +
      (c && TL() ? '<button type="button" class="btn btn-primary" id="dk-banner">' + ic("banner") + "Announce</button>" : "") + "</div></div>";
    if (all) { S.el.innerHTML = head + allHTML(); bind(); return; }
    if (S.cohort === UAT) { S.el.innerHTML = head + '<p class="tr-msg">UAT logins aren’t in a cohort, so there’s no pace map.</p>' + undatedHTML(); bind(); return; }
    if (!c) { S.el.innerHTML = head + '<p class="tr-msg">Add a cohort in Logins to see its pace map.</p>'; bind(); return; }
    if (!sch) {
      S.el.innerHTML = head + '<div class="dk-empty"><p><b>Set this cohort’s start date</b> to see who is on pace. Lesson days skip weekends and any holidays you mark.</p><button type="button" class="btn" id="dk-sched2">Set start date</button></div>' + undatedHTML();
      bind(); return;
    }
    var t = todayDay(sch);
    // Draft 4 (roster-cleanup Main.dc.html:95) goes from the head straight to "Where everyone is": no section strip.
    S.el.innerHTML = head + boardHTML(groups()[0], "");
    bind();
  }
  // An empty board says why: still loading, couldn't load, or no learners.
  function noneHTML(words) {
    return '<p class="tr-msg">' + (S.load === "loading" ? "Loading learners…" : S.load === "error" ? "Learners couldn’t be loaded. Reload the page to try again." : words) + "</p>";
  }
  /* All cohorts: one board per cohort with dates; each marks who needs you on its own circles. */
  function allHTML() {
    var gs = groups().filter(function (g) { return g.ls.length; });
    if (!gs.length) return noneHTML("No learners in your cohorts yet.");
    return gs.map(function (g, i) {
      var name = esc(g.c.label || g.c.slug);
      if (!g.sch) return '<p class="tr-msg"><b>' + name + "</b> has no start date yet. Pick it above to set one.</p>";
      return boardHTML(g, String(i + 1), name + (g.t ? ", " + esc(dayName(Math.max(1, g.t))) : ""));
    }).join("");
  }

  // A cohort with no start date still lists its learners, so a trainer can switch to
  // a past cohort and open anyone's details. No pace colours without dates.
  function undatedHTML() {
    var ls = cohortLearners();
    if (!ls.length) return noneHTML("No learners in this cohort yet.");
    return '<h3 class="dk-h3" id="dk-undated-h">Learners</h3><div class="dk-stack dk-undated" role="group" aria-labelledby="dk-undated-h">' + ls.map(function (l) {
      var nm = String(l.name || "").trim().split(/\s+/);
      return '<button type="button" class="dk-lc" data-tone="none" data-open="' + esc(l.id) + '" aria-label="' + esc(l.name) + ", furthest " + (l.furthestDay ? esc(dayName(l.furthestDay)) : "none yet") + '">' +
        '<span class="dk-lc-n">' + esc(nm[0]) + '</span><span class="dk-lc-i">' + esc(nm[1] ? nm[1][0] + "." : "") + "</span></button>";
    }).join("") + "</div>";
  }

  /* Needs you, on the circle (Charles, Dec 10: "applied it as a symbol over the top panel with the circles?
     then we click and it'll show their progress page"). A learner needs you when their first reason is one
     Needs you used to card: client lead flag, behind (inactive 2+ class days ranks first), or client scope change. */
  function needOf(l, sch, t) {
    if (!t || l.role === "practice") return null;
    var r = reasons(l, sch, t), top = r[0];
    if (!top || RANK[top.k] == null) return null;
    var f = top.focus;
    return { top: top, also: r[1] || null, urgent: top.tone === "fault", focus: f ? (f.change ? "change:" + f.change : "escalation:" + f.escalation) : "",
      words: top.t + (top.d ? ". " + top.d : "") + "." };
  }
  function chip(l, sch, t) {
    var p = pace(l, sch, t), nm = String(l.name || "").trim().split(/\s+/), iv = l.role === "practice" ? null : !!l.weeklyInterviewDone, sc = leadOf(l.id).scope;
    var x = l.daysOpened == null ? 0 : aheadOf(l), r = reachOf(l), nd = needOf(l, sch, t);
    return '<button type="button" class="dk-lc" data-tone="' + p.tone + '" data-k="' + p.k + '"' + (sc ? ' data-sc="1"' : "") + ' data-open="' + esc(l.id) + '"' +
      (nd ? ' data-need="' + (nd.urgent ? "urgent" : "soon") + '" data-tip="' + esc(l.name + ": " + nd.words) + '"' + (nd.focus ? ' data-focus="' + esc(nd.focus) + '"' : "") : "") +
      ' aria-label="' + esc(l.name) + (nd ? ", needs you: " + esc(nd.words) : "") + ", " + esc(p.w) +
      ", furthest " + (l.furthestDay ? esc(dayName(l.furthestDay)) : "none yet") + (x ? ", opened up to " + esc(dayName(r)) : "") + ", this week’s mock interview " + (iv ? "done" : "not yet") + (sc ? ", client scope changed, needs review" : "") + '">' +
      (x ? '<span class="dk-lc-x" aria-hidden="true">+' + x + "</span>" : "") +
      (nd ? '<span class="dk-lc-nd" aria-hidden="true">!</span>' : sc ? '<span class="dk-lc-sc" aria-hidden="true"></span>' : "") +
      '<span class="dk-lc-n">' + esc(nm[0]) + '</span><span class="dk-lc-i">' + esc(nm[1] ? nm[1][0] + "." : "") + '</span><span class="dk-lc-p" aria-hidden="true"><b class="' + (iv ? "on" : "") + '">I</b></span></button>';
  }

  function boardHTML(g, key, title) {
    var ls = g.ls, sch = g.sch, t = g.t, hid = "dk-board-h" + (key ? "-" + key : "");
    if (!ls.length) return noneHTML("No learners in this cohort yet.");
    if (!t) return '<p class="tr-msg">' + (title ? "<b>" + title + "</b> starts " : "This cohort starts ") + esc(fmt(sch[0], true)) + ".</p>";
    var w = wk(t), weeks = w === 1 ? [1, 2] : [w - 1, w], lo = (weeks[0] - 1) * 5 + 1, hi = weeks[1] * 5;
    var hol = ((g.c && g.c.holidays) || []);
    var below = ls.filter(function (l) { return (l.furthestDay || 0) < lo; });
    var needs = ls.map(function (l) { return needOf(l, sch, t); }).filter(Boolean), urgent = needs.some(function (n) { return n.urgent; });
    var h = '<h3 class="dk-h3" id="' + hid + '">Where everyone is' + (title ? ": " + title : "") +
      (needs.length ? ' <span class="dk-need-n" data-need="' + (urgent ? "urgent" : "soon") + '">' + needs.length + (needs.length === 1 ? " needs" : " need") + " you</span>" : "") + '</h3><div class="dk-bd-scroll" role="region" aria-labelledby="' + hid + '" tabindex="0"><div class="dk-bd">';
    // Weeks 1 and 2: everyone in this column has no day finished yet, so it is a plain column, not "behind".
    var early = weeks[0] === 1;
    if (below.length) h += '<div class="dk-col ' + (early ? "dk-none" : "dk-below") + '"><div class="dk-stack">' + below.map(function (l) { return chip(l, sch, t); }).join("") + '</div><div class="dk-dh">' +
      (early ? "<b>No day finished</b><span>Opened or not</span>" : "<b>Over a week behind</b><span>Before " + shortDay(lo) + "</span>") + "</div></div>";
    weeks.forEach(function (wn) {
      h += '<div class="dk-week"><div class="dk-wl">Week ' + wn + (wn === w ? ", this week" : wn < w ? ", last week" : ", next week") + '</div><div class="dk-days">';
      for (var d = (wn - 1) * 5 + 1; d <= wn * 5; d++) {
        var prev = d > 1 ? sch[d - 2] : null;
        if (prev) hol.filter(function (x) { return x > prev && x < sch[d - 1] && parse(x).getDay() % 6 !== 0; }).forEach(function (x) {
          h += '<div class="dk-col dk-hol"><div class="dk-stack"><span class="dk-hol-t">Holiday</span></div><div class="dk-dh"><b>No class</b><span>' + esc(fmt(x)) + "</span></div></div>";
        });
        var here = ls.filter(function (l) { var f = l.furthestDay || 0; return f === d || (d === hi && f > hi); });
        h += '<div class="dk-col' + (d === t ? " is-today" : "") + (d > t ? " is-future" : "") + '"><div class="dk-stack">' + here.map(function (l) { return chip(l, sch, t); }).join("") +
          '</div><div class="dk-dh"><b>' + (d === t ? "Today" : "Day " + dIn(d)) + "</b><span>" + esc(fmt(sch[d - 1])) + "</span></div></div>";
      }
      h += "</div></div>";
    });
    var ivn = ls.filter(function (l) { return l.weeklyInterviewDone; }).length;
    h += '</div></div><div class="dk-foot"><div class="dk-legend"><span><i data-tone="healthy"></i>On pace or ahead</span><span><i data-tone="degraded"></i>Behind</span><span><i class="hollow" data-tone="fault"></i>Behind and inactive 2+ class days</span><span><b class="dk-pip">I</b>This week’s mock interview done</span>' + (ls.some(function (l) { return leadOf(l.id).scope; }) ? '<span><i class="dk-sc-dot"></i>Client scope changed</span>' : "") +
      (ls.some(function (l) { return l.daysOpened != null && aheadOf(l); }) ? '<span><b class="dk-lg-x">+2</b>Opened two days past the last one finished</span>' : "") + '<span>Each circle sits on the furthest day that learner finished</span></div>' +
      '<p class="dk-sum">' + ic("mic") + '<b>' + ivn + "/" + ls.length + "</b> mock interviews this week</p></div>";
    // Cohort-wide, so it stays a line under the board rather than a mark on one circle.
    var owe = dIn(t) >= 3 ? ls.filter(function (l) { return l.role !== "practice" && !l.weeklyInterviewDone; }).length : 0;
    if (owe) h += '<p class="dk-later"><button type="button" class="dk-link" data-roster="due">' + ic("mic") + owe + " still owe this week’s mock interview</button></p>";
    return h;
  }

  /* Needs you: only what needs an action now. A circle gets the mark when a learner is behind (and
     inactive 2+ class days ranks above plain behind), flagged by the client lead or has a client scope change. This week's
     interview stays in the line under the board. */
  var RANK = { esc: 0, stuck: 1, scope: 2, behind: 3 };
  /* "N days behind" is today's class day minus the last day that counts for pace (paceDay), as in the approved
     day-pct and days-opened drafts ("2 days behind" with "Finished W1 D1" on Day 3). So the second line names
     that last day, and the two agree: finished W1 D3, cohort on W1 D5 is 2 days. */
  function behindWords(l, t) {
    var f = paceDay(l);
    return (f ? "Finished " + shortDay(f) : "None finished") + ", cohort on " + shortDay(t);
  }
  function reasons(l, sch, t) {
    var p = pace(l, sch, t), r = [], ld = leadOf(l.id);
    if (ld.escalations.length) {
      var e = ld.escalations.slice().sort(function (a, b) { return (TL().urgent(b.reason) ? 1 : 0) - (TL().urgent(a.reason) ? 1 : 0); })[0];
      r.push({ k: "esc", icon: "flag", tone: TL().urgent(e.reason) ? "fault" : "degraded", t: TL().reasonWord(e.reason), d: "Client lead, week " + String(e.week) + (ld.escalations.length > 1 ? ", " + ld.escalations.length + " open" : ""), focus: { escalation: e.esc_id } });
    }
    // Second line names the furthest day opened when the overview has it (days-opened-draft.html, section 2).
    var ow = l.daysOpened == null ? "" : openedWords(l);
    if (p.k === "stuck") r.push({ k: "stuck", icon: "alert", tone: "fault", t: p.gone ? "Gone " + p.gone + " class days" : "Hasn’t started", d: ow || (l.furthestDay ? "Last finished " + shortDay(l.furthestDay) : "No lessons finished yet") });
    else if (p.k === "behind") r.push({ k: "behind", icon: "clock", tone: "degraded", t: p.w, d: ow || behindWords(l, t) });
    if (ld.scope) r.push({ k: "scope", icon: "scope", tone: "scope", t: "Client scope changed", d: ld.changes.length ? String(ld.changes[0].summary || "").slice(0, 140) : "Review it in their client lead", focus: ld.changes.length ? { change: ld.changes[0].change_id } : null });
    if (!l.weeklyInterviewDone && dIn(t) >= 3) r.push({ k: "iv", icon: "mic", tone: "degraded", t: "This week’s mock interview not done", d: "" });
    return r.sort(function (a, b) { return (RANK[a.k] == null ? 9 : RANK[a.k]) - (RANK[b.k] == null ? 9 : RANK[b.k]); });
  }
  /* One floating box, fixed to the window, so the board's sideways scroll never clips it. */
  function tipShow(b) {
    var doc = b.ownerDocument, box = doc.getElementById("dk-tipbox");
    if (!box) { box = doc.createElement("div"); box.id = "dk-tipbox"; box.className = "dk-tipbox"; box.setAttribute("aria-hidden", "true"); doc.body.appendChild(box); }
    box.textContent = b.getAttribute("data-tip");
    box.setAttribute("data-need", b.getAttribute("data-need") || "soon");
    box.hidden = false;
    var r = b.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, vw = doc.documentElement.clientWidth || 0;
    var left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, vw - w - 8)), top = r.top - h - 8;
    if (top < 8) top = r.bottom + 8;
    box.style.left = Math.round(left) + "px"; box.style.top = Math.round(top) + "px";
  }
  function tipHide() { var doc = S.el && S.el.ownerDocument, box = doc && doc.getElementById ? doc.getElementById("dk-tipbox") : null; if (box) box.hidden = true; }
  // Escape hides it without moving focus (WCAG 1.4.13), once for the page.
  function tipEscape() {
    var doc = S.el && S.el.ownerDocument;
    if (S.tipEsc || !doc || !doc.addEventListener) return; S.tipEsc = true;
    doc.addEventListener("keydown", function (e) { if (e.key === "Escape" || e.key === "Esc") tipHide(); });
  }

  function bind() {
    var sel = S.el.querySelector("#dk-cohort");
    if (sel) sel.addEventListener("change", function () { S.cohort = sel.value; remember(S.cohort); render(); if (S.bridge && S.bridge.onCohort) S.bridge.onCohort(S.cohort); });
    ["#dk-sched", "#dk-sched2"].forEach(function (id) { var b = S.el.querySelector(id); if (b) b.addEventListener("click", function () { openSchedule(b); }); });
    S.el.querySelectorAll("[data-open]").forEach(function (b) { b.addEventListener("click", function () { openLearner(b.getAttribute("data-open"), b, focusOf(b.getAttribute("data-focus"))); }); });
    // Charles, Dec 10: "it hovers the short details then when you click it opens their panel like it would on the
    // name in the roster". Hover or keyboard focus shows the reason beside the circle; a click goes through
    // openLearner, the same call the roster's names make.
    S.el.querySelectorAll("[data-tip]").forEach(function (b) {
      b.addEventListener("mouseenter", function () { tipShow(b); });
      b.addEventListener("focus", function () { tipShow(b); });
      b.addEventListener("mouseleave", tipHide);
      b.addEventListener("blur", tipHide);
      b.addEventListener("click", tipHide);
    });
    tipEscape();
    var bn = S.el.querySelector("#dk-banner");
    if (bn) bn.addEventListener("click", function () { TL().openBanner(document, S.bridge.api, cohortRec(), bn); });
    S.el.querySelectorAll("[data-roster]").forEach(function (b) { b.addEventListener("click", function () { if (S.bridge && S.bridge.roster) S.bridge.roster(S.cohort, b.getAttribute("data-roster")); }); });
  }

  /* ---- dialogs ---- */
  function dialog(id, label) {
    var d = document.getElementById(id);
    if (!d) { d = document.createElement("dialog"); d.id = id; d.className = "dk-dlg"; d.setAttribute("aria-labelledby", label); document.body.appendChild(d); d.addEventListener("close", function () { var t = returnTo(S.lastFocus, S.el, S.lastId); if (t && t.focus) t.focus(); }); }
    return d;
  }
  /* Where focus goes when a dialog closes: the button that opened it, or, when the desk
     redrew while the dialog was open, that learner's new button. */
  function returnTo(last, deskEl, id) {
    if (last && last.isConnected !== false) return last;
    if (!deskEl || !/^[0-9a-f]{32}$/.test(String(id || ""))) return null;
    return deskEl.querySelector('[data-open="' + id + '"]');
  }
  function show(d) { if (typeof d.showModal === "function") { if (!d.open) d.showModal(); } else d.setAttribute("open", ""); }
  function hide(d) { if (typeof d.close === "function") d.close(); else d.removeAttribute("open"); }

  function score(v) { return v == null ? '<span class="dk-muted">Not yet</span>' : "<b>" + esc(v) + "</b>"; }
  function focusOf(v) {
    var m = /^(change|escalation):([0-9a-f]{32})$/.exec(String(v || ""));
    if (!m) return null;
    var o = {}; o[m[1]] = m[2]; return o;
  }
  /* Direction D's learner dialog (the site redesign mockup d/trainer.html, its Learner dialog):
     a head with name and pace, then tabs. A bell link about a scope change or escalation opens on
     Client lead, where the lead box lives since Dec 10 (Client work holds only the PR review). */
  function tabFor(focus) { return focus ? "lead" : "overview"; }
  /* "Their repo" (mockup d/trainer.js, Client work tab): the fork link a learner gave the
     platform, read by the backend (GET /trainer/leads/learner, forks[]). Commits ahead and
     open pull requests are the only numbers it has; nothing here is guessed. */
  var CLIENT_NAME = { "juniper-vale": "Juniper Vale", "morrowfield": "Morrowfield" };
  var FORK_WHY = {
    not_found: "Their fork can't be found. It may be private, renamed or deleted.",
    private: "Their fork is private, so you can't see it.",
    not_a_fork: "What they linked isn't a fork of this project.",
    rate_limited: "GitHub isn't answering right now.",
    github_unavailable: "GitHub isn't answering right now."
  };
  var REPO_RE = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
  function repoHTML(d) {
    if (!d) return '<p class="dk-muted">Their fork can’t be read right now.</p>';
    var fs = Array.isArray(d.forks) ? d.forks : [];
    if (!fs.length) return '<p class="dk-muted">No fork linked yet.</p>';
    return fs.map(function (x) {
      var repo = String(x.repo || ""), link = REPO_RE.test(repo) ? '<a href="https://github.com/' + esc(repo) + '" target="_blank" rel="noopener noreferrer">' + esc(repo) + "</a>" : esc(repo);
      var pulls = Array.isArray(x.pulls) ? x.pulls : [];
      var h = '<div class="dk-repo"><p class="dk-repo-n">' + (CLIENT_NAME[x.client] ? esc(CLIENT_NAME[x.client]) + ": " : "") + link + "</p>";
      if (!x.readable) return h + '<p class="dk-muted">' + esc(FORK_WHY[x.reason] || FORK_WHY.github_unavailable) + "</p></div>";
      h += '<p class="dk-muted">Forked from the brownfield project. Only they push here; the original stays locked.</p>' +
        '<dl class="dk-cw-stats"><div><dt>Commits ahead of the original</dt><dd>' + (Number(x.aheadBy) || 0) + "</dd></div><div><dt>Open pull requests</dt><dd>" + pulls.length + "</dd></div></dl>";
      if (pulls.length) h += '<ul class="dk-cw-l">' + pulls.map(function (pr) {
        return "<li>#" + (Number(pr.number) || 0) + " " + esc(pr.title) + ' <span class="dk-muted">' + esc(pr.head) + " into " + esc(pr.base) + "</span></li>";
      }).join("") + "</ul>";
      return h + "</div>";
    }).join("");
  }
  /* The learner panel follows the mockup's drill-down, d/trainer.js drawLearner (fde-program/site-redesign-d):
     .ld with .ld-head (name, "cohort, pace, last active", close), the shared .tabrow, then .ld-blk blocks.
     Tabs per d/learner-panel-draft.html: Overview, Client work, AI use, Mock interviews, Designs, Access.
     Mock interviews and Designs show the mockup's empty state (weekly scores aren't stored yet);
     Nudge and One-on-one need services the backend doesn't serve yet, so they stay unbuilt.
     acc says what this trainer may do on the Access tab: { reset, move, only } (only = no overview data). */
  // The roles a login can have (backend MANAGED_LOGIN_ROLES), as the Add login form names them.
  var ROLE_CHOICES = [["learner", "Learner"], ["qc", "QC auditor (view only)"], ["practice", "Practice (not scored)"], ["trainer", "Trainer"]];
  var ROLE_NOTE = {
    learner: "A learner: does the lessons and client work and counts on the desk.",
    qc: "A QC auditor: reads the lessons and client briefs, can export a week, and can’t do anything else. Not counted as a learner.",
    practice: "A practice login: tries everything like a learner, isn’t scored and sees no learner data.",
    trainer: "A trainer: uses this desk for the cohorts on their login."
  };
  var ROLE_EFFECT = {
    learner: "They do lessons and client work and count as a learner.",
    qc: "They can only read lessons and client briefs and export a week, and stop counting as a learner.",
    practice: "They can try everything, aren’t scored and stop counting as a learner.",
    trainer: "They get this desk. Set their cohorts on the Logins tab, or they’ll see no one."
  };
  function accessFor(l) {
    var b = S.bridge || {}, me = (b.you && b.you()) || {}, lg = (b.loginOf && b.loginOf(l.id)) || l;
    var trainer = lg.role === "trainer", self = !!me.id && lg.id === me.id;
    var hideOk = !!(b.hideOk && b.hideOk());
    return { reset: !self && !(trainer && !me.owner), move: !trainer && !self, rollback: !trainer, only: !!l._loginOnly, hide: hideOk && !trainer && !self };
  }
  function cohortWord(slug) { var c = S.cohorts.find(function (x) { return x.slug === slug; }); return c ? (c.label || c.slug) : (slug || "UAT"); }
  function accessHTML(l, acc) {
    var first = String(l.name || "").split(" ")[0];
    var h = '<div class="ld-grid">';
    if (acc.rollback) h += '<div class="ld-blk"><h3>Roll back reading progress</h3><p class="dk-muted">A point is saved each day they make progress. Rolling back saves what it replaces, so you can undo it here.</p>' +
      '<p class="dk-muted" id="dk-sn-msg" role="status" aria-live="polite">Loading saved points…</p><ul class="lst" id="dk-snaps"></ul></div>';
    h += '<div class="ld-blk">';
    if (acc.reset) h += '<h3>Access code</h3><p>Issue a new code if they lost theirs. The old one stops working and its sessions end. Progress carries over.</p>' +
      '<button type="button" class="btn btn-quiet btn-sm" data-do="reissue">Issue a new code</button><p class="code-out" id="dk-code-out" hidden></p>' +
      '<h3 class="mt">Revoke</h3><p>Signs them out everywhere and stops their code. Nothing is deleted, and you can restore them from Logins.</p>' +
      '<button type="button" class="btn btn-outline btn-sm danger" data-do="revoke">Revoke ' + esc(first) + "</button>";
    // Role (Charles, Dec 18: "I can't change somebody's role on their access. So I need to be able to do that").
    // POST /trainer/login/role changes the role field of the same login: same code, same id, nothing saved
    // under it moves. Their open sessions end, so they sign in again with the same code. Only an owner
    // sees Trainer here; the server checks it again.
    if (acc.reset) {
      var lgRole = ((S.bridge && S.bridge.loginOf && S.bridge.loginOf(l.id)) || l).role || l.role;
      var meOwner = !!((S.bridge && S.bridge.you && S.bridge.you()) || {}).owner;
      var roles = ROLE_CHOICES.filter(function (r) { return r[0] !== "trainer" || meOwner || lgRole === "trainer"; });
      h += '<h3 class="mt">Role</h3><p>' + esc(ROLE_NOTE[lgRole] || "") + ' Changing it keeps their code and everything saved under their login; they sign in again with the same code.</p>' +
        '<div class="add-row"><label class="fl">Role<select id="dk-role" data-was="' + esc(lgRole) + '">' +
        roles.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === lgRole ? " selected" : "") + ">" + esc(r[1]) + "</option>"; }).join("") +
        '</select></label><button type="button" class="btn btn-quiet btn-sm" data-do="role" disabled>Change role</button></div>';
    }
    if (acc.move) h += '<h3 class="' + (acc.reset ? "mt" : "") + '">Cohort</h3><label class="fl">Move to<select id="dk-mv">' +
      (S.bridge && S.bridge.cohortOptions ? S.bridge.cohortOptions(l.cohort) : "") + "</select></label>";
    if (acc.hide) {
      var hid = isHidden(l.id);
      h += '<h3 class="' + (acc.reset || acc.move ? "mt" : "") + '">' + (hid ? "Hidden from the desk" : "Hide from the desk") + "</h3>" +
        "<p>" + (hid ? "They’re off the roster and the board. Unhide to bring them back as they were."
          : "Takes them off the roster and the board. Their login, progress and records stay as they are, and you can unhide them any time.") + "</p>" +
        '<button type="button" class="btn btn-quiet btn-sm" data-do="hide" data-hidden="' + (hid ? "1" : "0") + '">' + (hid ? "Unhide " : "Hide ") + esc(first) + "</button>";
    }
    if (!acc.reset && !acc.move && !acc.hide) h += '<p class="dk-muted">You can’t change this login.</p>';
    return h + '<p class="dk-muted" id="dk-acc-msg" role="status" aria-live="polite"></p></div></div>';
  }
  /* Delete their data, the last block on Access (trainer-additions.html section 6; learner-panel-draft.html,
     Access). Opens openErase: POST /trainer/learner/erase twice, a typed phrase and a ten-second wait.
     Never for a trainer login (the backend answers not_a_learner). */
  function eraseBlockHTML(l) {
    if (l.role === "trainer") return "";
    var first = String(l.name || "").trim().split(/\s+/)[0];
    return '<div class="ld-blk danger"><h3>Delete their data</h3><p>Removes their login, progress, answers, chats, scores, reports and AI call logs. A short record stays: name, cohort, dates, days finished and best scores. It can’t be undone.</p>' +
      '<button type="button" class="btn btn-sm btn-danger" data-erase>Delete ' + (first ? esc(first) + "’s" : "their") + " data</button></div>";
  }
  /* Weekly report, its own block on Overview (trainer-additions.html section 5; learner-panel-draft.html,
     Overview, "Weekly report"). GET /trainer/report?id= and POST /trainer/report/generate {id}
     (fde-backend src/index.js handleTrainerReportGet / handleTrainerReportGenerate). There is no
     route for earlier reports, so the draft's "Earlier reports" button is left out. */
  function reportWeek(rep, l) {
    var sch = schedFor(l.cohort), at = rep && rep.generatedAt ? new Date(rep.generatedAt) : null;
    if (!sch || !at || isNaN(at)) return 0;
    var day = iso(at), n = 0;
    sch.forEach(function (d, i) { if (d <= day) n = i + 1; });
    return n ? wk(n) : 0;
  }
  function reportHTML(rep, l, note) {
    var w = rep && !rep.fail ? reportWeek(rep, l) : 0, at = rep && rep.generatedAt ? new Date(rep.generatedAt) : null;
    var made = at && !isNaN(at) ? at.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "";
    var h = '<div class="wl-top"><h3>Weekly report' + (w ? ", week " + w : "") + "</h3>" + (made ? '<span class="muted" style="font-size:var(--t-label)">Made ' + esc(made) + "</span>" : "") + "</div>";
    var list = function (a) { return Array.isArray(a) ? a.filter(function (x) { return typeof x === "string" && x.trim(); }) : []; };
    if (rep === undefined) h += '<p class="dk-muted">Loading their latest report…</p>';
    else if (rep && rep.fail) h += '<p class="dk-muted">' + esc(rep.fail) + "</p>";
    else if (!rep) h += '<p class="dk-muted">No report yet. One is made each week, or make one now.</p>';
    else {
      var wp = list(rep.weakPoints), ai = list(rep.actionItems);
      h += "<h4>Summary</h4><p>" + esc(rep.summary || "—") + "</p>" +
        "<h4>Weak points</h4><p>" + (wp.length ? wp.map(esc).join(", ") : "None.") + "</p>" +
        "<h4>Action items</h4>" + (ai.length ? "<ul>" + ai.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : "<p>None.</p>");
    }
    return h + '<div class="row-acts"><button type="button" class="btn btn-quiet btn-sm" data-rep-gen>Make a new report</button></div>' +
      '<p class="dk-muted" data-rep-msg role="status" aria-live="polite">' + esc(note || "") + "</p>";
  }
  async function loadReport(d, l, gen) {
    var box = d.querySelector("#dk-rep");
    if (!box || !S.bridge || !S.bridge.api) return;
    var res;
    if (gen) {
      var b = box.querySelector("[data-rep-gen]"), m = box.querySelector("[data-rep-msg]");
      if (b) b.disabled = true;
      if (m) m.textContent = "Making a new report. This calls Claude and takes a few seconds…";
      res = await S.bridge.api("/trainer/report/generate", { method: "POST", body: JSON.stringify({ id: l.id }) });
    } else res = await S.bridge.api("/trainer/report?id=" + encodeURIComponent(l.id));
    var rep = res.ok && res.data ? (res.data.report || null) : { fail: res.status === 403 ? "That learner isn’t in your cohorts." : gen ? "Couldn’t make a report (" + failWord(res) + ")." : "Couldn’t load their report (" + failWord(res) + ")." };
    box.innerHTML = reportHTML(rep, l, gen && res.ok ? "New report made." : "");
    var nb = box.querySelector("[data-rep-gen]");
    if (nb) nb.addEventListener("click", function () { loadReport(d, l, true); });
  }

  /* Learner panel, Sections: the current section day by day (days-opened-draft.html, section 4).
     Finished filled, opened outlined, not opened plain, today underlined. Hidden when the overview
     has no opened days for this learner (no login yet). */
  function daysGridHTML(l, lt) {
    if (l.daysOpened == null) return "";
    var f = l.furthestDay || 0, o = openedSet(l), s = sectionOf(wk(Math.max(1, lt || reachOf(l) || 1))), rows = "", list = [];
    for (var w = s.a; w <= s.b; w++) {
      var cells = "";
      for (var i = 1; i <= 5; i++) {
        var d = (w - 1) * 5 + i, p = d <= f ? 0 : pctOf(l, d), st = d <= f ? "done" : p ? "part" : o[d] ? "open" : "";
        if (st === "open" || st === "part") list.push(shortDay(d) + (p ? " (" + p + "%)" : ""));
        cells += '<span class="dk-dc' + (d === lt ? " now" : "") + '"' + (st ? ' data-s="' + st + '"' : "") + (p ? ' style="--p:' + p / 100 + '"' : "") + "><span>D" + i + "</span>" + (p ? "<small>" + p + "%</small>" : "") +
          '<span class="vh">' + (d === lt ? ", today" : "") + (st === "done" ? ", finished" : st === "part" ? ", " + p + " percent read" + (p >= COUNTS ? ", counts as finished for pace" : "") : st === "open" ? ", opened, not finished" : ", not opened") + "</span></span>";
      }
      rows += '<div class="dk-dg-wk"><span>Week ' + w + "</span>" + cells + "</div>";
    }
    return '<div class="dk-dg" role="group" aria-label="' + esc(s.name) + ', day by day">' + rows + "</div>" +
      '<p class="dk-dg-line">' + (list.length ? "Opened, not finished: " + list.join(", ") + "." : f ? "Nothing opened past the days finished." : "Nothing opened yet.") + "</p>" +
      '<p class="dk-muted">A percent is chapters reached plus checks answered. 80% or more counts as finished for pace. The site keeps which days were opened and how far in, not when or for how long.</p>';
  }

  /* View as learner (Charles, Dec 18: "let's definitely do a read-only view for sure. That way I can just see what
     they visually see. But I can't like truly interact."). Opens their client page in a new tab in preview mode
     (next/learner-preview.js): read only, chat text hidden, one audit line per view on the server. Not for a
     trainer login or a login-only row, and only for a well-formed learner id. */
  function previewLinkHTML(l, acc) {
    if (!l || l.role === "trainer" || (acc && acc.only) || !/^[0-9a-f]{32}$/.test(String(l.id || ""))) return "";
    return '<a class="btn secondary btn-sm ld-preview" href="client-lead.html?preview=' + l.id + '" target="_blank" rel="noopener">View as learner</a>';
  }
  function learnerHTML(l, p, tab, hasLead, acc) {
    acc = acc || { reset: false, move: false, rollback: l.role !== "trainer", only: !!l._loginOnly };
    // Tabs per learner-panel-draft.html: Overview, Client work, AI use, Mock interviews, Designs, Access.
    // Client lead (Charles, Dec 10): Client work holds only the PR review, so their repo and the lead box
    // have a tab of their own, right after it.
    // Draft 4 (roster-cleanup, his "draft looks great" Dec 9) leads with Quick view, Client work and Access;
    // Charles, Dec 10: "yea keep the tabs that's fine", so Client lead, AI use, Mock interviews and Designs follow them.
    var keys = acc.only ? ["access"] : ["overview", "work", "access", "lead", "ai", "interviews", "designs"];
    var on = keys.indexOf(tab) > -1 ? tab : keys[0];
    var WORD = { overview: "Quick view", work: "Client work", lead: "Client lead", ai: "AI use", interviews: "Mock interviews", designs: "Designs", access: "Access" };
    function tabBtn(key) {
      return '<button type="button" role="tab" id="dk-tb-' + key + '" data-tab="' + key + '" aria-selected="' + (on === key) + '" aria-controls="dk-tab-' + key + '"' + (on === key ? "" : ' tabindex="-1"') + ">" + WORD[key] + "</button>";
    }
    function panel(key, html) {
      return '<div id="dk-tab-' + key + '" role="tabpanel" aria-labelledby="dk-tb-' + key + '" tabindex="0" class="ld-body"' + (on === key ? "" : " hidden") + ">" + html + "</div>";
    }
    var lsch = schedFor(l.cohort), lt = lsch ? todayDay(lsch) : 0, f = l.furthestDay || 0;
    var secs = '<div class="ld-blk"><h3>Sections</h3>' + SECTIONS.map(function (s) {
      var a = (s.a - 1) * 5 + 1, n = s.b * 5 - a + 1, done = Math.max(0, Math.min(n, f - a + 1));
      return '<div class="dk-ld-sp" style="--pc:' + s.c + '"><span>' + esc(s.name) + ' <span class="dk-muted">' + esc(wks(s)) + '</span></span><span class="dk-sp-bar"><i style="width:' + Math.round(done / n * 100) + '%"></i></span><span>' + done + "/" + n + "</span></div>";
    }).join("") + daysGridHTML(l, lt) + '<p class="dk-muted">Furthest: ' + (f ? esc(dayName(f)) : "none yet") + "." + (lt ? " Cohort is on " + esc(dayName(lt)) + "." : "") + "</p></div>";
    // Mockup trainer.js:280-284: "Week by week", one row a week, newest first, this week open. Each row
    // holds what the backend keeps per week: tickets, AI requests, the pull request and the client's
    // sign-off. Interview and design scores are kept as bests only, so they sit in "Scores so far" below
    // (no mockup block; the mockup's Mock interviews and Designs tabs need weekly scores stored first).
    var weekBlk = '<div class="ld-blk"><h3>Week by week</h3><p class="muted">Open a week to see its pull request, tickets, sign-off and AI use.</p><div id="dk-weeks">' + weeksHTML(null, l) + "</div></div>";
    var scores = '<div class="ld-blk"><h3>Scores so far</h3><dl class="dk-facts"><div><dt>Days finished</dt><dd>' + (l.daysCompleted == null ? "n/a" : esc(l.daysCompleted)) + "</dd></div>" +
      "<div><dt>This week’s mock interview</dt><dd>" + (l.weeklyInterviewDone ? "Done" : "Not yet") + "</dd></div>" +
      "<div><dt>Mock interview best</dt><dd>" + score(l.interviewBest) + "</dd></div><div><dt>Pair work best</dt><dd>" + score(l.collabBest) +
      "</dd></div><div><dt>System design best</dt><dd>" + score(l.sdBest) + (l.sdMastered ? ", mastered" : "") + "</dd></div>" +
      "<div><dt>Privacy notice</dt><dd>" + esc(privacyWord(l)) + "</dd></div></dl>" +
      '<h3 class="mt">Weak spots</h3><p>' + ((l.weakConcepts && l.weakConcepts.length) ? l.weakConcepts.slice(0, 6).map(esc).join(", ") : '<span class="dk-muted">None open</span>') + "</p></div>";
    // learner-panel-draft.html, Overview: Sections, then the Weekly report under it; Week by week beside them.
    var rep = '<div class="ld-blk rep" id="dk-rep">' + reportHTML(undefined, l) + "</div>";
    // The reason behind the circle's mark, first thing in Quick view, so a tap on a phone shows it too.
    var nd = lt ? needOf(l, lsch, lt) : null;
    var needLine = nd ? '<p class="ld-need" data-need="' + (nd.urgent ? "urgent" : "soon") + '">' + ic(nd.top.icon) + "<span><b>" + esc(nd.top.t) + "</b>" + (nd.top.d ? " " + esc(nd.top.d) + "." : "") +
      (nd.also ? " Also: " + esc(nd.also.t.charAt(0).toLowerCase() + nd.also.t.slice(1)) + "." : "") + "</span></p>" : "";
    var overview = needLine + '<div class="ld-grid"><div>' + secs + rep + "</div>" + weekBlk + "</div>" + '<div class="ld-grid mt">' + scores + "</div>";
    // Mockup order (trainer.js:290-307): repo and code review, then Deliverables. The client lead box has
    // no mockup block, so it follows them.
    // Friday PR review first (review-draft-8, his yes Dec 10: the tab opens on the two-column review):
    // the week's dev-to-main PR, files to read, tickets, scores, Codex, the review and Monday questions.
    // Drawn by trainer-final-pr.js when the tab opens. Their repo and the client lead follow it.
    // Charles, Dec 10: "I just want that pull request panel up top loaded, and that's really the only thing on
    // the client work ... maybe give it like a loading phase." The panel's own frame holds the space while it loads.
    var FPm = root.FDETrainerFinalPR;
    var work = '<div id="dk-final">' + (FPm && FPm.loadingHTML ? FPm.loadingHTML() : '<p class="dk-muted">Loading their pull request…</p>') + "</div>";
    var leadTab = '<div class="ld-grid cw"><section class="ld-blk"><h3>' + ic("git") + 'Their repo</h3><div id="dk-repo">' + (hasLead ? '<p class="dk-muted">Loading their fork…</p>' : '<p class="dk-muted">Their fork shows here once client leads are switched on.</p>') + "</div></section>" +
      "</div>" +
      // Client lead (trainer-additions.html section 2): counts and decisions, never the chat.
      (hasLead ? '<div class="tl-box mt" id="dk-lead"></div>' : "");
    // AI use (learner-panel-draft.html, AI use): Today, Flags, Last 7 days; filled by trainer-ai-use.js.
    var aiTab = '<div id="dk-ai"><p class="dk-muted">Loading their AI use…</p></div>';
    // Mock interviews and Designs: the mockup's empty state; only best scores are stored so far.
    var ivTab = '<p class="empty">None yet. One mock interview a week is expected.</p><p class="dk-muted">Only their best score is kept so far. It’s under Scores so far on Quick view.</p>';
    var sdTab = '<p class="empty">None yet. One design a week is expected.</p><p class="dk-muted">Only their best score is kept so far. It’s under Scores so far on Quick view.</p>';
    var sub = acc.only ? esc(cohortWord(l.cohort)) + ", " + esc(l.role || "") :
      esc(cohortWord(l.cohort)) + (p ? ' <span class="tr-pace" data-tone="' + p.tone + '">' + esc(p.w) + "</span>" : "") + ' <span class="ld-last">Last active ' + esc(lastWord(l.lastActive).toLowerCase()) + "</span>";
    return '<div class="ld"><div class="ld-head"><div><h2 id="dk-l-h">' + esc(l.name) + '</h2><p class="dk-sub">' + sub + '</p></div>' +
      '<div class="ld-acts">' + previewLinkHTML(l, acc) + '<button type="button" class="icon-btn" data-x aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div></div>' +
      '<div class="tabs" role="tablist" aria-label="About ' + esc(l.name) + '">' + keys.map(tabBtn).join("") + "</div>" +
      (acc.only ? "" : panel("overview", overview) + panel("work", work)) +
      panel("access", accessHTML(l, acc) + eraseBlockHTML(l)) +
      (acc.only ? "" : panel("lead", leadTab) + panel("ai", aiTab) + panel("interviews", ivTab) + panel("designs", sdTab)) +
      '<p class="privacy">Learners’ Ask chats and lead chats stay private. You see progress, counts, summaries and what they submit.</p></div>';
  }
  /* Tabs per the ARIA tabs pattern: click or arrow keys move the selection. */
  function wireTabs(d, onPick) {
    var tabs = Array.prototype.slice.call(d.querySelectorAll('[role="tab"]'));
    function pick(t, focusIt) {
      tabs.forEach(function (x) {
        var sel = x === t;
        x.setAttribute("aria-selected", String(sel));
        if (sel) x.removeAttribute("tabindex"); else x.setAttribute("tabindex", "-1");
        var pnl = d.querySelector("#" + x.getAttribute("aria-controls"));
        if (pnl) pnl.hidden = !sel;
      });
      if (focusIt) t.focus();
      if (onPick) onPick(t.getAttribute("data-tab"));
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { pick(t, false); });
      t.addEventListener("keydown", function (e) {
        var k = e.key, n = k === "ArrowRight" ? i + 1 : k === "ArrowLeft" ? i - 1 : k === "Home" ? 0 : k === "End" ? tabs.length - 1 : null;
        if (n == null) return;
        e.preventDefault(); pick(tabs[(n + tabs.length) % tabs.length], true);
      });
    });
  }
  function openLearner(id, from, focus, tab, fallback) {
    var l = S.learners.find(function (x) { return x.id === id; });
    if (!l && fallback && fallback.id === id) l = Object.assign({ _loginOnly: true }, fallback);
    if (!l) return;
    S.lastFocus = from || document.activeElement; S.lastId = id;
    var lsch = schedFor(l.cohort), t = lsch ? todayDay(lsch) : 0, p = lsch && t && !l._loginOnly ? pace(l, lsch, t) : null;
    var d = dialog("dk-learner", "dk-l-h"), acc = accessFor(l);
    d.innerHTML = learnerHTML(l, p, tab || tabFor(focus), !!TL(), acc);
    // The row of tabs is the shared one (next/shell.css .tabrow).
    d.querySelector(".ld > .tabs").classList.add("tabrow");
    d.querySelector("[data-x]").addEventListener("click", function () { hide(d); });
    var snapsLoaded = false, finalLoaded = false;
    var goWeek = 0;
    function onTab(k) {
      // The dialog keeps one size on every tab (next/trainer.css .dk-full); dk-pr only sizes the PR file viewer.
      d.classList.toggle("dk-pr", k === "work");
      if (k === "access" && acc.rollback && !snapsLoaded) { snapsLoaded = true; loadSnaps(d, l); }
      if (k === "work" && (!finalLoaded || goWeek)) loadFinal();
      if (k === "work" && root.FDETrainerFinalPR && root.FDETrainerFinalPR.shown) root.FDETrainerFinalPR.shown(d.querySelector("#dk-final"));
    }
    // The PR review loads as soon as the learner opens, in the background (Charles, Dec 10: "When we go to
    // click client work, hopefully it's already loaded"). Its newest PR, into main first, is the backend's pick.
    function loadFinal() {
      if (acc.only || !root.FDETrainerFinalPR || !S.bridge || !S.bridge.api) return;
      finalLoaded = true;
      root.FDETrainerFinalPR.mount(d.querySelector("#dk-final"), l, S.bridge.api, t ? weekOf(t) : 0, goWeek || undefined);
      goWeek = 0;
    }
    wireTabs(d, onTab);
    // Overview's "Review the PR" opens Client work on that week's review.
    d.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-go-pr]") : null, tb = d.querySelector("#dk-tb-work");
      if (!b || !tb) return;
      goWeek = Number(b.getAttribute("data-go-pr")) || 0;
      tb.click(); // pick() calls onTab("work"), which draws that week
    });
    wireAccess(d, l, acc);
    var eb = d.querySelector("[data-erase]");
    if (eb) eb.addEventListener("click", function () { S.lastFocus = null; hide(d); openErase(l); });
    d.classList.add("dk-wide", "dk-full");
    show(d);
    var h = d.querySelector("h2"); if (h) { h.tabIndex = -1; h.focus(); }
    var sel = d.querySelector('[role="tab"][aria-selected="true"]'); if (sel) onTab(sel.getAttribute("data-tab"));
    if (!finalLoaded) loadFinal();
    // The AI use tab draws from three answers as they arrive: their progress (ai), the lead (counts and
    // flags) and /trainer/burn (injection flags). Each one redraws it.
    var week = t ? weekOf(t) : 0;
    var ctx = { prog: null, lead: null, draw: function () {
      var AI = root.FDETrainerAI, box = d.querySelector("#dk-ai");
      if (!AI || !box) return;
      var c = ctx.lead && TL() && TL().counts ? TL().counts(ctx.lead, week) : null;
      var ai = ctx.prog ? (ctx.prog.fail ? { fail: ctx.prog.fail } : ctx.prog.ai || { metered: false }) : null;
      AI.renderPanel(box, ai, l, c ? c.messages + c.emails : null, c ? c.flags : [], function () {
        var r = AI.row(l.id);
        if (r && ai && ai.metered) { ai.limit = r.limit; ai.paused = r.paused; }
        ctx.draw();
      });
    } };
    if (!acc.only) {
      loadProgress(d, l, ctx);
      loadReport(d, l, false);
      if (root.FDETrainerAI) root.FDETrainerAI.load(false).then(ctx.draw);
    }
    var box = d.querySelector("#dk-lead");
    if (box && TL()) TL().renderLearner(box, l, S.bridge.api, { focus: focus || null, openLog: !!focus, week: week, onChange: leadChanged, onData: function (data) {
      var r = d.querySelector("#dk-repo"); if (r) r.innerHTML = repoHTML(data);
      ctx.lead = data; ctx.draw();
    } });
  }
  /* Access tab (mockup drawLearner, Access): saved points, a new code, revoke, move cohort.
     Same routes and confirms the Logins and Admin tabs used before: /trainer/learner/snapshots and
     /rollback, /auth/reset, /auth/revoke, /auth/set-cohort. */
  function ask(msg) { return typeof root.confirm === "function" ? root.confirm(msg) : false; }
  function failWord(res) { return (res && res.data && res.data.error) ? res.data.error : (res ? res.status : "no answer"); }
  function snapLabel(sn) {
    if (sn.kind === "before-rollback") return "Before a rollback on " + String(sn.at || "").slice(0, 16).replace("T", " ") + " UTC (undo)";
    return "End of " + String(sn.snapshot || "");
  }
  async function loadSnaps(d, l) {
    var msg = d.querySelector("#dk-sn-msg"), ul = d.querySelector("#dk-snaps");
    if (!msg || !ul || !S.bridge || !S.bridge.api) return;
    msg.textContent = "Loading saved points…"; ul.innerHTML = "";
    var res = await S.bridge.api("/trainer/learner/snapshots?id=" + encodeURIComponent(l.id));
    if (!res.ok) { msg.textContent = res.status === 403 ? "That learner isn't in your cohorts." : "Could not load saved points."; return; }
    var list = (res.data.snapshots || []).slice().reverse();
    if (!list.length) { msg.textContent = "No saved points yet. One is taken each day they have progress."; return; }
    msg.textContent = (res.data.name || l.name) + " has " + plural(Number(res.data.daysCompleted) || 0, "day", "days") + " done now.";
    ul.innerHTML = list.map(function (sn) {
      return "<li><span>" + esc(snapLabel(sn)) + ", " + plural(Number(sn.daysCompleted) || 0, "day", "days") + " done</span>" +
        '<button type="button" class="btn btn-outline btn-sm" data-snap="' + esc(sn.snapshot) + '">Roll back</button></li>';
    }).join("");
    ul.querySelectorAll("[data-snap]").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!ask("Roll " + l.name + "'s reading progress back to this point? What they have now is saved first, so you can undo it from this list.")) return;
        var r = await S.bridge.api("/trainer/learner/rollback", { method: "POST", body: JSON.stringify({ id: l.id, snapshot: b.getAttribute("data-snap") }) });
        if (!r.ok) { msg.textContent = "Could not roll back (" + failWord(r) + ")."; return; }
        await loadSnaps(d, l);
        msg.textContent = "Rolled back: " + r.data.from + " → " + r.data.to + " days done. It shows on their next page load.";
        if (S.bridge.reloadLearners) S.bridge.reloadLearners();
      });
    });
  }
  function wireAccess(d, l, acc) {
    var out = d.querySelector("#dk-acc-msg"), say = function (t) { if (out) out.textContent = t; };
    var re = d.querySelector('[data-do="reissue"]');
    if (re) re.addEventListener("click", async function () {
      if (!ask("Issue a new code for " + l.name + "? The old code stops working and its sessions end. Their reading progress, interview and system-design history carry over.")) return;
      re.disabled = true;
      var r = await S.bridge.api("/auth/reset", { method: "POST", body: JSON.stringify({ id: l.id }) });
      re.disabled = false;
      if (!r.ok) { say("Could not issue a new code (" + failWord(r) + ")."); return; }
      var co = d.querySelector("#dk-code-out");
      co.innerHTML = "New code for " + esc(l.name) + ': <b class="dk-code">' + esc(r.data.code) + "</b>. Share it now; it won’t be shown again.";
      co.hidden = false;
      if (S.bridge.reloadLogins) S.bridge.reloadLogins();
    });
    var rs = d.querySelector("#dk-role"), rb = d.querySelector('[data-do="role"]');
    if (rs && rb) {
      rs.addEventListener("change", function () { rb.disabled = rs.value === rs.getAttribute("data-was"); });
      rb.addEventListener("click", async function () {
        var to = rs.value, name = (ROLE_CHOICES.find(function (r) { return r[0] === to; }) || [to, to])[1];
        if (to === rs.getAttribute("data-was")) return;
        if (!ask("Make " + l.name + " a " + name + "? " + ROLE_EFFECT[to] + " Their code stays the same and everything saved under their login stays. They’re signed out and sign in again with the same code.")) return;
        rb.disabled = true; rs.disabled = true; say("Saving…");
        var r = await S.bridge.api("/trainer/login/role", { method: "POST", body: JSON.stringify({ id: l.id, role: to }) });
        rs.disabled = false;
        if (!r.ok) { rb.disabled = false; say("Could not change the role (" + failWord(r) + ")."); return; }
        rs.setAttribute("data-was", to);
        say("Now " + name + ". Same code; they sign in again.");
        if (S.bridge.reloadLogins) S.bridge.reloadLogins();
        if (S.bridge.reloadLearners) S.bridge.reloadLearners();
      });
    }
    var rv = d.querySelector('[data-do="revoke"]');
    if (rv) rv.addEventListener("click", async function () {
      if (!ask("Revoke " + l.name + "? They are signed out everywhere and their code stops working. You can restore them from Revoked on the Logins tab.")) return;
      var r = await S.bridge.api("/auth/revoke", { method: "POST", body: JSON.stringify({ id: l.id }) });
      if (!r.ok) { say("Could not revoke (" + failWord(r) + ")."); return; }
      hide(d);
      if (S.bridge.reloadLogins) S.bridge.reloadLogins();
      if (S.bridge.reloadLearners) S.bridge.reloadLearners();
    });
    var hd = d.querySelector('[data-do="hide"]');
    if (hd) hd.addEventListener("click", async function () {
      var hiding = hd.getAttribute("data-hidden") !== "1";
      hd.disabled = true;
      var r = S.bridge.setHidden ? await S.bridge.setHidden(l.id, hiding) : { ok: false, error: "unavailable" };
      hd.disabled = false;
      if (!r.ok) { say("Could not " + (hiding ? "hide" : "unhide") + " them (" + (r.error || "error") + ")."); return; }
      hd.setAttribute("data-hidden", hiding ? "1" : "0");
      hd.textContent = (hiding ? "Unhide " : "Hide ") + String(l.name || "").split(" ")[0];
      say(hiding ? "Hidden. Tick Show hidden learners on the roster to see them." : "Back on the desk.");
    });
    var mv = d.querySelector("#dk-mv");
    if (mv) mv.addEventListener("change", async function () {
      say("Saving…");
      var r = await S.bridge.api("/auth/set-cohort", { method: "POST", body: JSON.stringify({ id: l.id, cohort: mv.value }) });
      if (!r.ok) { say("Could not move them (" + failWord(r) + ")."); return; }
      say("Moved to " + (mv.value ? cohortWord(mv.value) : "UAT") + ".");
      if (S.bridge.reloadLogins) S.bridge.reloadLogins();
      if (S.bridge.reloadLearners) S.bridge.reloadLearners();
    });
  }
  /* After a trainer acts on a lead: refresh the markers, and once no scope change
     is left open for that learner, mark their scope-change bell items read. */
  async function leadChanged(id) {
    await refreshLead(true);
    if (S.lead && !leadOf(id).changes.length && leadOf(id).markers.length) {
      await TL().clearMarkers(S.bridge.api, S.lead, id);
      await refreshLead(true);
    }
  }
  async function refreshLead(force) {
    if (!TL() || !S.bridge || !S.bridge.api) return;
    if (!force && Date.now() - S.leadAt < 60000) return;
    S.leadAt = Date.now();
    try { S.lead = await TL().summary(S.bridge.api); } catch (e) { return; }
    render();
  }
  /* trainer.html?learner=<id>&change=<id> (or &escalation=) opens that learner, as
     the bell's scope-change and escalation links do. */
  function readDeepLink() {
    try {
      var q = new URLSearchParams(root.location ? root.location.search : "");
      var id = q.get("learner");
      if (!id || !/^[0-9a-f]{32}$/.test(id)) return null;
      var f = q.get("change") ? focusOf("change:" + q.get("change")) : q.get("escalation") ? focusOf("escalation:" + q.get("escalation")) : null;
      return { id: id, focus: f };
    } catch (e) { return null; }
  }
  function openPending() {
    if (!S.pending) return;
    var p = S.pending;
    if (!S.learners.some(function (x) { return x.id === p.id; })) return;
    S.pending = null;
    openLearner(p.id, null, p.focus);
  }

  /* ---- delete a learner's data: what's stored, a typed phrase, then a 10 s wait ---- */
  function eraseSummary(p) {
    var n = (p.kv || 0) + (p.sessions || 0) + (p.parked || 0), out = [n + " saved items on the platform"];
    if (typeof p.langfuse === "number") out.push(p.langfuse + " AI call logs");
    else if (p.langfuse === "unavailable") out.push("AI call logs couldn’t be checked just now");
    if (typeof p.d1 === "number" && p.d1) out.push(p.d1 + " curriculum changes");
    return out.join(", ") + ".";
  }
  /* The dialog follows trainer-additions.html section 6 (.dlg-in, "Stored now", the typed phrase,
     then "Delete in 10"). The server sets the phrase and the ten-second wait (handleLearnerErase). */
  async function openErase(l) {
    var d = dialog("dk-erase", "dk-e-h"), conf = null, timer = null;
    S.lastFocus = document.activeElement;
    d.innerHTML = '<form class="dlg-in" id="dk-e-form" novalidate><h2 id="dk-e-h">Delete ' + esc(l.name) + "’s data?</h2>" +
      '<p id="dk-e-what" aria-live="polite">Checking what’s stored…</p>' +
      '<p class="muted">This removes their login, progress, answers, chats, scores and reports, and the AI call logs tied to them. A short record stays: name, cohort, dates, days finished and best scores. It can’t be undone.</p>' +
      '<label class="fl" for="dk-e-type"><span>Type <b id="dk-e-phrase"></b> to confirm</span><input id="dk-e-type" autocomplete="off" disabled></label>' +
      '<p class="tr-err" id="dk-e-err" role="status" aria-live="polite"></p>' +
      '<div class="dlg-acts"><button type="button" class="btn btn-quiet" data-x>Cancel</button><button type="submit" class="btn btn-quiet btn-danger" disabled>Delete</button></div></form>';
    var what = d.querySelector("#dk-e-what"), err = d.querySelector("#dk-e-err"), input = d.querySelector("#dk-e-type"), btn = d.querySelector('button[type="submit"]');
    function close() { if (timer) clearInterval(timer); hide(d); }
    d.querySelector("[data-x]").addEventListener("click", close);
    function ready() {
      var left = conf ? Math.ceil((conf.notBefore - Date.now()) / 1000) : 0;
      btn.textContent = conf && left > 0 ? "Delete in " + left : "Delete";
      btn.disabled = !conf || left > 0 || input.value.trim().replace(/\s+/g, " ").toLowerCase() !== conf.phrase.toLowerCase();
      if (conf && left <= 0 && timer) { clearInterval(timer); timer = null; }
    }
    input.addEventListener("input", ready);
    d.querySelector("#dk-e-form").addEventListener("submit", async function (e) {
      e.preventDefault(); ready(); if (btn.disabled) return;
      btn.disabled = true; err.textContent = "Deleting…";
      try {
        var res = await S.bridge.api("/trainer/learner/erase", { method: "POST", body: JSON.stringify({ id: l.id, confirmId: conf.confirmId, typed: input.value }) });
        if (!res.ok) { err.textContent = res.status === 400 || res.status === 409 ? "That confirmation expired. Close this and start again." : "Couldn’t delete. Nothing was removed."; return; }
        S.learners = S.learners.filter(function (x) { return x.id !== l.id; });
        close(); render();
        if (S.bridge.reloadLearners) S.bridge.reloadLearners();
        if (S.bridge.reloadLogins) S.bridge.reloadLogins();
      } catch (x) { err.textContent = "The service is unavailable. Nothing was removed."; btn.disabled = false; }
    });
    show(d); input.focus();
    try {
      var r = await S.bridge.api("/trainer/learner/erase", { method: "POST", body: JSON.stringify({ id: l.id }) });
      if (!r.ok) { what.textContent = r.status === 403 ? "You can only delete learners in cohorts you train." : "Couldn’t check their data. Nothing changed."; return; }
      conf = r.data;
      what.textContent = "Stored now: " + eraseSummary(conf.plan || {});
      d.querySelector("#dk-e-phrase").textContent = conf.phrase;
      input.disabled = false; input.focus();
      ready();
      timer = setInterval(ready, 250);
    } catch (x) { what.textContent = "The service is unavailable. Nothing changed."; }
  }

  // The cohort's class Zoom link: https, on zoom.us or a subdomain, no user, password or port (fde-backend checks
  // the same on save and again before it serves the link to learners).
  function zoomOk(v) {
    var s = String(v == null ? "" : v);
    if (!s || s.length > 500) return false;
    var u;
    try { u = new URL(s); } catch (e) { return false; }
    var h = u.hostname.toLowerCase();
    return u.protocol === "https:" && !u.username && !u.password && !u.port && (h === "zoom.us" || /\.zoom\.us$/.test(h));
  }
  // What Save sends. zoom goes only when it changed, so saving dates never clears a link set elsewhere; "" clears it.
  function scheduleBody(c, start, holidays, zoom) {
    var body = { cohort: c.slug, holidays: holidays };
    if (start) body.start = start;
    var z = String(zoom == null ? "" : zoom).trim();
    if (z !== String(c.zoom || "")) body.zoom = z;
    return body;
  }

  function upcoming(n) {
    var dt = parse(S.today), out = [];
    while (out.length < n) { dt.setDate(dt.getDate() + 1); var w = dt.getDay(); if (w && w !== 6) out.push(iso(dt)); }
    return out;
  }
  function openSchedule(from) {
    var c = cohortRec(); if (!c) return;
    S.lastFocus = from || document.activeElement; S.lastId = null;
    var d = dialog("dk-sched-dlg", "dk-s-h"), all = (c.holidays || []).slice(), start = c.start || "", zoom = c.zoom || "";
    var past = all.filter(function (s) { return s <= S.today; }), pick = all.filter(function (s) { return s > S.today; }), days = upcoming(20);
    function lastDay(h) { return start && ISO.test(start) ? schedule(start, h)[DAYS - 1] : ""; }
    function draw(focusDay) {
      var before = lastDay(all), after = lastDay(past.concat(pick));
      d.innerHTML = '<form class="dk-dlg-in" id="dk-s-form" novalidate><h2 id="dk-s-h">' + esc(c.label || c.slug) + ' dates, holidays and Zoom</h2>' +
        '<div class="tr-field"><label for="dk-start">First class day</label><input id="dk-start" type="date" value="' + esc(start) + '"></div>' +
        '<div class="tr-field"><label for="dk-zoom">Class Zoom link</label><input id="dk-zoom" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://…zoom.us/j/…" aria-describedby="dk-zoom-h" value="' + esc(zoom) + '"></div>' +
        '<p class="dk-muted" id="dk-zoom-h">Signed-in learners in this cohort get a Join class button on the curriculum. Leave it empty to hide the button.</p>' +
        '<p class="dk-muted">Tap a day to mark it as a holiday. Lessons after it move one workday later.</p>' +
        '<div class="dk-hd">' + days.map(function (s) { return '<button type="button" class="dk-hd-d" data-d="' + s + '" aria-pressed="' + (pick.indexOf(s) > -1) + '"><span>' + parse(s).toLocaleDateString("en-US", { weekday: "short" }) + "</span><b>" + parse(s).toLocaleDateString("en-US", { month: "short", day: "numeric" }) + "</b></button>"; }).join("") + "</div>" +
        '<p class="dk-muted">Already passed: ' + (past.length ? past.map(function (s) { return esc(fmt(s)); }).join(", ") : "none") + "</p>" +
        '<p class="dk-eff" aria-live="polite">' + (!after ? "" : before === after ? "The last day stays " + esc(fmt(after)) + "." : before ? "The last day moves from " + esc(fmt(before)) + " to " + esc(fmt(after)) + "." : "The last day will be " + esc(fmt(after)) + ".") + "</p>" +
        '<p class="tr-err" id="dk-s-err" role="status" aria-live="polite"></p>' +
        '<div class="dk-acts"><button type="button" class="btn secondary" data-x>Cancel</button><button type="submit" class="btn">Save</button></div></form>';
      d.querySelector("#dk-start").addEventListener("change", function (e) { start = e.target.value; draw(); d.querySelector("#dk-start").focus(); });
      d.querySelector("#dk-zoom").addEventListener("input", function (e) { zoom = e.target.value; });
      d.querySelectorAll("[data-d]").forEach(function (b) {
        b.addEventListener("click", function () { var s = b.getAttribute("data-d"), i = pick.indexOf(s); if (i > -1) pick.splice(i, 1); else pick.push(s); draw(s); });
      });
      d.querySelector("[data-x]").addEventListener("click", function () { hide(d); });
      d.querySelector("#dk-s-form").addEventListener("submit", save);
      if (focusDay) { var f = d.querySelector('[data-d="' + focusDay + '"]'); if (f) f.focus(); }
    }
    async function save(e) {
      e.preventDefault();
      var err = d.querySelector("#dk-s-err"), btn = d.querySelector('button[type="submit"]');
      if (start && !ISO.test(start)) { err.textContent = "Pick a valid first class day."; return; }
      if (zoom.trim() && !zoomOk(zoom.trim())) { err.textContent = "Paste the class link from Zoom. It starts with https:// and is on zoom.us."; return; }
      var body = scheduleBody(c, start, past.concat(pick).sort(), zoom);
      btn.disabled = true; err.textContent = "Saving…";
      try {
        var res = await S.bridge.api("/trainer/cohort/schedule", { method: "POST", body: JSON.stringify(body) });
        if (!res.ok) { err.textContent = res.status === 403 ? "You can only change cohorts you train." : res.data && res.data.error === "bad_zoom" ? "That Zoom link wasn't accepted. Nothing changed." : "Could not save the dates. Nothing changed."; btn.disabled = false; return; }
        if (res.data && res.data.cohort) c = Object.assign(c, res.data.cohort); else { c.start = body.start || c.start; c.holidays = body.holidays; }
        hide(d); render();
        if (S.bridge.reloadCohorts) S.bridge.reloadCohorts();
      } catch (x) { err.textContent = "The service is unavailable. Nothing changed."; btn.disabled = false; }
    }
    draw(); show(d);
    var fi = d.querySelector("#dk-start"); if (fi) fi.focus();
  }

  root.FDETrainerDesk = {
    mount: function (el, bridge) { S.el = el; S.bridge = bridge; S.pending = readDeepLink(); if (root.FDETrainerAI) root.FDETrainerAI.use(bridge.api); render(); refreshLead(true); },
    /* The header's cohort: a slug, "__all" or "UAT". The roster and the AI use card follow it. */
    cohort: function () { return S.cohort || ALL; },
    update: function (data) {
      if (data.learners) S.learners = data.learners;
      if (data.cohorts) S.cohorts = data.cohorts;
      if ("counts" in data) S.counts = data.counts || null;
      if (data.today && ISO.test(data.today)) S.today = data.today;
      if (data.load) S.load = data.load;
      render();
      openPending();
      refreshLead(false);
    },
    /* The selected cohort's class day today (1 to 50), or 0 for "All cohorts", UAT or no start date. */
    classDay: function () { var sch = S.cohort && S.cohort !== ALL ? sched() : null; return sch ? todayDay(sch) : 0; },
    openLearner: openLearner,
    openErase: openErase,
    rosterInfo: rosterInfo,
    _test: { needOf: needOf, defaultCohort: defaultCohort, hasUat: hasUat, PICK_KEY: PICK_KEY, reportHTML: reportHTML, reportWeek: reportWeek, eraseBlockHTML: eraseBlockHTML, groups: groups, allHTML: allHTML, undatedHTML: undatedHTML, render: render, schedule: schedule, pace: pace, todayDay: todayDay, sectionOf: sectionOf, state: S, reasons: reasons, focusOf: focusOf, readDeepLink: readDeepLink, zoomOk: zoomOk, scheduleBody: scheduleBody, learnerHTML: learnerHTML, accessHTML: accessHTML, accessFor: accessFor, tabFor: tabFor, returnTo: returnTo, repoHTML: repoHTML, rosterInfo: rosterInfo, ticksHTML: ticksHTML, paceDay: paceDay, pctOf: pctOf, chip: chip, boardHTML: boardHTML, daysGridHTML: daysGridHTML, openedWords: openedWords, aheadOf: aheadOf, weeksHTML: weeksHTML, delivHTML: delivHTML, workCell: workCell, workState: workState }
  };
})(typeof window !== "undefined" ? window : globalThis);
