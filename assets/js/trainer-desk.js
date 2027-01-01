/* Trainer desk: the "Where everyone is" board and the "need you" list for one cohort, plus the
   learner detail dialog. It reads only what the trainer page
   already loads (/trainer/overview + /trainer/cohorts) and writes only a
   cohort and its schedule (openSetup). Everything that has no service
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
    sliders: '<path d="M4 8h8M18 8h2M4 16h2M12 16h8"/><circle cx="15" cy="8" r="2.5"/><circle cx="9" cy="16" r="2.5"/>',
    back: '<path d="M14.5 6 8.5 12l6 6"/>',
    fwd: '<path d="m9.5 6 6 6-6 6"/>',
    git: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="9" r="2.2"/><path d="M6 8.2v7.6M18 11.2c0 3-3 3.8-9.8 5.6"/>',
    scope: '<path d="M4 7h11M4 12h7M4 17h9"/><path d="m15 15 2.5 2.5L21 13"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    spark: '<path d="M12 3.5 13.8 9 19.5 10.5 13.8 12 12 17.5 10.2 12 4.5 10.5 10.2 9z"/><path d="M18.5 16.5v4M16.5 18.5h4"/>',
    banner: '<path d="M4 10v4l3 .5V9.5zM7 9.5 18 5v14L7 14.5"/><path d="M9 15l1 4.5h2.5L12 16"/>',
    next: '<path d="m9 5 7 7-7 7"/>',
    done: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    out: '<path d="M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9"/>'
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
  /* The date of each of the 50 program days when days off are made up (makeup-days.js): a crunched day's lessons share a
     date, and the last week counts back from the end date. */
  function madeUp(c) {
    var MU = root.FDEMakeUp, p = MU.plan(c.start, c.holidays || [], c.shiftedDays, MU.RULES.ltm), out = [], end = p.weeks[DAYS / 5].days, i;
    p.days.forEach(function (d) { p.on[d].forEach(function (n) { out[n - 1] = d; }); });
    for (i = 0; i < 5; i++) out[DAYS - 5 + i] = end[Math.max(0, end.length - 5 + i)] || p.last;
    for (i = DAYS - 1; i >= 0; i--) if (!out[i]) out[i] = out[i + 1]; // a lesson its week can't hold
    return out;
  }
  function wk(d) { return Math.ceil(d / 5); }
  function dIn(d) { return ((d - 1) % 5) + 1; }
  function dayName(d) { return "Week " + wk(d) + ", Day " + dIn(d); }
  function shortDay(d) { return "W" + wk(d) + " D" + dIn(d); }
  function wks(s) { return s.a === s.b ? "Week " + s.a : "Weeks " + s.a + "–" + s.b; }
  function sectionOf(w) { for (var i = 0; i < SECTIONS.length; i++) if (w >= SECTIONS[i].a && w <= SECTIONS[i].b) return SECTIONS[i]; return SECTIONS[SECTIONS.length - 1]; }

  /* ---- state ---- */
  var S = { el: null, bridge: null, learners: [], cohorts: [], today: iso(new Date()), cohort: "", lastFocus: null, lead: null, leadAt: 0, leadSeq: 0, leadWait: false, noCohorts: false, pending: null, counts: null, week: {}, load: "loading", why: "", saving: {}, mailUnsure: {}, needPage: 0, needPer: 8 };
  function TL() { return root.FDETrainerLeads || null; }
  function leadOf(id) { return TL() ? TL().forLearner(S.lead, id) : { changes: [], escalations: [], markers: [], scope: false }; }

  function cohortRec() { return S.cohorts.find(function (c) { return c.slug === S.cohort; }) || null; }
  function schedOf(c) { return !c || !ISO.test(c.start || "") ? null : root.FDEMakeUp && Array.isArray(c.shiftedDays) ? madeUp(c) : schedule(c.start, c.holidays || []); }
  function sched() { return schedOf(cohortRec()); }
  function schedFor(slug) { return schedOf(S.cohorts.find(function (c) { return c.slug === slug; }) || null); }
  function todayDay(sch) { var n = 0; sch.forEach(function (d, i) { if (d <= S.today) n = i + 1; }); return n; }
  /* Hidden learners (roster-cleanup draft 4) leave the pace map and Needs you; their records stay as they are. */
  function isHidden(id) { return !!(S.bridge && S.bridge.hidden && S.bridge.hidden(id)); }
  function cohortLearners() { return S.learners.filter(function (l) { return (S.cohort === ALL || l.cohort === S.cohort) && l.role !== "practice" && !isHidden(l.id); }); }
  /* One cohort picker: the bar's select drives the pace map, Needs you
     and the roster together. ALL is "All cohorts"; UAT holds logins in no cohort. */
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
  /* What each pace map and Needs you reads: one group per cohort shown. hid holds its hidden learners. */
  function groups() {
    var slugs = S.cohort === ALL ? S.cohorts.map(function (c) { return c.slug; }) : [S.cohort];
    return slugs.map(function (slug) {
      var c = S.cohorts.find(function (x) { return x.slug === slug; }) || null, sch = schedOf(c), inIt = S.learners.filter(function (l) { return l.cohort === slug && l.role !== "practice"; });
      return { c: c, sch: sch, t: sch ? todayDay(sch) : 0, ls: inIt.filter(function (l) { return !isHidden(l.id); }), hid: inIt.filter(function (l) { return isHidden(l.id); }) };
    });
  }
  /* Class days since the learner last finished anything: weekends and holidays don't count. */
  function idle(l, sch) {
    if (!l.lastActive) return null;
    return sch.filter(function (d, i) { return d > l.lastActive && d <= S.today && d !== sch[i - 1]; }).length;
  }
  /* Day percent (Dec 9): GET /trainer/overview gives dayPct, { "w01d2": 85 } for days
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
  /* Days opened (Dec 9): GET /trainer/overview gives daysOpened (day ids opened but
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

  /* The roster's "This section" column (ticksHTML): one tick per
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
  /* Client work by week: the roster column, Week by week and Deliverables.
     A week's client work is the pull request into their fork's main, as fde-backend reads it
     (GET /trainer/learner/progress weeks[].pr; GET /trainer/overview weekPrs). There is no trainer
     review step yet, so a merged PR shows as Merged, not Reviewed (Charles, Dec 9: Friday review is
     Codex and his own read). The roster column and the Client work tab now read each learner's
     dev-to-main PR from trainer-final-pr.js, and Week by week asks prOf for the same. */
  var PR_WORD = { merged: ["merged", "Merged"], open: ["submitted", "PR open"], closed: ["late", "Closed, not merged"], unknown: ["late", "Status unknown"] };
  function weekOf(day) { return day ? Math.ceil(day / 5) : 0; }
  function workState(prs, wk, cur) {
    var st = prs && prs[wk];
    if (st) { var word = PR_WORD[st] || PR_WORD.unknown; return { s: word[0], w: word[1] }; }
    if (wk < cur) return { s: "missing", w: "Not in" };
    return null; // this week's isn't due until Friday
  }
  function mondayOf(s) { var mon = parse(s); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7); return mon; }
  function weekRule(name, mon) { return root.FDE_COHORT_DAYS ? root.FDE_COHORT_DAYS.days(name, mon) : { pr: 4, prDay: "Friday" }; }
  function prDay(slug) { return weekRule(cohortWord(slug) + " " + slug, mondayOf(S.today)).prDay; }
  // The pull request day of the calendar week that s is in.
  function dueOn(name, s) { var mon = mondayOf(s); mon.setDate(mon.getDate() + weekRule(name, mon).pr); return iso(mon); }
  function workCell(l, cur) {
    var FP = root.FDETrainerFinalPR, due = prDay(l.cohort), got = FP ? finalOf(l, FP.cellWeek(l, cur), cur) : null;
    if (got) return { html: FP.cellHTML(l, cur, due), state: got.state };
    var prs = l.weekPrs || {}, wk = prs[cur] ? cur : cur - 1;
    if (wk < 1) return { html: '<span class="muted">Due ' + due + "</span>", state: "" };
    var st = workState(prs, wk, cur);
    return { html: '<span class="wst" data-s="' + st.s + '">W' + wk + ": " + esc(st.w) + "</span>", state: prs[wk] || "" };
  }
  function finalOf(l, w, cur) {
    var FP = root.FDETrainerFinalPR;
    if (!FP || !FP.weekState || (FP.readState && FP.readState(l.cohort, cur) === "none")) return null;
    var got = FP.weekState(l.id, w, cur);
    return got && got.state === "missing" && !scored(l) ? null : got;
  }
  function scored(l) { return l.role !== "practice"; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function signoffWord(so) {
    if (!so) return "";
    var w = { approved: "Signed off", changes_requested: "Changes asked for", rejected: "Not signed off" }[so.decision] || String(so.decision || "");
    return w + (so.overridden ? " (trainer decision)" : "");
  }
  /* Week by week: a row a week, newest first, up to the class's week or theirs if they are ahead. The days come from the
     roster, so they show while the rest is read. tix: each week's ticket verdicts, read when the list is opened. */
  function weeksHTML(prog, l, lt, tix) {
    var ok = prog && !prog.fail, cur = ok ? prog.week || 0 : lt ? wk(lt) : 0, list = (ok && prog.weeks) || [];
    var last = Math.max.apply(null, [cur, wk(reachOf(l))].concat(list.map(function (w) { return w.week; }))), rows = "";
    var why = !prog ? (last ? "" : "Loading their weeks…") : prog.fail || (last ? "" : "No weeks yet.");
    for (var w = last; w > 0; w--) rows += weekRow(w, cur, prog, l, lt, tix || {});
    return (why ? '<p class="dk-muted">' + esc(why) + "</p>" : "") + (rows ? '<table class="wks"><caption class="vh">Week by week</caption><thead><tr><th scope="col">Week</th><th scope="col">Days</th><th scope="col">Pull request</th><th scope="col">Tickets</th><th scope="col">Lesson AI</th><th scope="col"><span class="vh">Review</span></th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<p class="dk-muted">A check is a finished day. A part-read day shows its percent, and 80% or more counts as finished for pace.</p>' : "");
  }
  function weekRow(w, cur, prog, l, lt, tix) {
    var row = ((prog && prog.weeks) || []).find(function (x) { return x.week === w; }), ai = (row && row.ai) || {}, money = (root.FDETrainerAI || {}).spent || function (v) { return "$" + Number(v || 0).toFixed(2); };
    var cell = function (name, html) { return '<td data-l="' + name + '"><span>' + html + "</span></td>"; };
    return '<tr><th scope="row">Week ' + w + (w === cur ? ' <span class="wks-now">Now</span>' : "") + "</th>" + cell("Days", daysHTML(l, w, lt)) +
      cell("Pull request", prHTML(prOf(l, w, cur, prog), w < cur) || dim("Checking…")) + cell("Tickets", ticketsHTML(tix[w], row && row.tickets)) +
      cell("Lesson AI", !prog ? bone("s") : prog.fail ? dim("Couldn’t load") : ai.n || ai.usd ? '<b class="num">' + esc(money(ai.usd)) + "</b> " + dim(esc(plural(ai.n || 0, "request", "requests"))) : dim("None")) +
      "<td>" + (root.FDETrainerFinalPR ? '<button type="button" class="btn btn-quiet btn-sm" data-go-pr="' + w + '">Review<span class="vh"> Week ' + w + "</span></button>" : "") + "</td></tr>";
  }
  function daysHTML(l, w, lt) {
    var h = "", o = openedSet(l);
    for (var i = 1; i <= 5; i++) {
      var d = (w - 1) * 5 + i, done = d <= (l.furthestDay || 0), p = done ? 0 : pctOf(l, d), st = done ? "done" : p ? "part" : o[d] ? "open" : "";
      h += '<span class="wks-d' + (d === lt ? " now" : "") + '"' + (st ? ' data-s="' + st + '"' : "") + ">" + (done ? ic("check") : p ? p + "%" : "D" + i) +
        '<span class="vh"> Day ' + i + (d === lt ? ", today" : "") + (done ? ", finished" : p ? ", part read" : st ? ", opened, not finished" : l.daysOpened == null ? ", not finished" : ", not opened") + ". </span></span>";
    }
    return h;
  }
  /* A ticket's verdict comes by email (the ticket-counts read). Only a service without that read falls back to the lead's list. */
  function ticketsHTML(x, old) {
    if (!x || x === "wait") return bone("s");
    if (x === "failed") return dim("Couldn’t load");
    if (x === "gone") return old && old.total ? '<b class="num">' + esc(old.done + " of " + old.total) + "</b> signed off" : dim("None yet");
    return !x.approved && !x.sentBack ? dim("None yet") : '<b class="num">' + esc(x.approved) + "</b> signed off" + (x.sentBack ? ', <b class="num">' + esc(x.sentBack) + "</b> sent back" : "");
  }
  function dim(x) { return '<span class="dk-muted">' + x + "</span>"; }
  /* A pull request's state and number. Empty while it is being read. */
  function prHTML(pr, past) {
    if (pr.state === "loading") return "";
    if (pr.state === "failed") return dim("Couldn’t load");
    if (pr.state === "none") return dim("None yet");
    if (pr.state === "missing") return dim(esc(pr.words || (past ? "Not in" : "Not yet")));
    return "<span>" + esc(PR_WORD[pr.state][1].replace("PR open", "Open")) + "</span> " + (!pr.number ? "" : pr.url ? '<a href="' + esc(pr.url) + '" target="_blank" rel="noopener">#' + esc(pr.number) + ic("out") + '<span class="vh"> on GitHub</span></a>' : "<b>#" + esc(pr.number) + "</b>");
  }
  async function loadTickets(l, ctx) {
    if (!S.bridge || !S.bridge.api || !TL() || !l.cohort) return;
    await Promise.all(ctx.weeks().filter(function (w) { return !ctx.tix[w]; }).map(async function (w) {
      ctx.tix[w] = "wait";
      var res = await S.bridge.api("/trainer/ticket-counts?cohort=" + encodeURIComponent(l.cohort) + "&week=" + w);
      ctx.tix[w] = res.ok ? TL().verdictRow(res.data, l.id) || "failed" : res.status === 404 ? "gone" : "failed";
      ctx.draw();
    }));
  }
  async function loadProgress(l, ctx) {
    if (!S.bridge || !S.bridge.api) return;
    var res = await S.bridge.api("/trainer/learner/progress?id=" + encodeURIComponent(l.id)), prog;
    if (res.ok && res.data && res.data.weeks) prog = res.data;
    else prog = { fail: res.status === 403 ? "That learner isn’t in your cohorts." : "Could not load their weeks (" + failWord(res) + ").", ai: res.status === 403 ? "That learner isn’t in your cohorts." : "Their AI use couldn’t be loaded (" + failWord(res) + ")." };
    ctx.prog = prog;
    ctx.draw();
  }

  function rosterInfo(l) {
    if (!l || l.role === "practice") return null;
    var sch = schedFor(l.cohort), t = sch ? todayDay(sch) : 0;
    if (!t) return null;
    var work = workCell(l, weekOf(t));
    return { pace: pace(l, sch, t), ticks: ticksHTML(l, t), last: lastWord(l.lastActive), work: work.html, pr: work.state, week: weekOf(t), sec: (function (s) { return s.name + ", " + wks(s).replace("–", " to "); })(sectionOf(weekOf(t))) };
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

  /* Draws into bridge.tools, bridge.week and S.el. */
  function render() {
    if (!S.el) return;
    if (!S.cohort || !validCohort(S.cohort)) S.cohort = defaultCohort();
    // One cohort has no picker, so a remembered "All cohorts" would be a dead end.
    if (S.cohort === ALL && S.load !== "loading" && S.cohorts.length === 1 && !hasUat()) S.cohort = S.cohorts[0].slug;
    var v = view(), b = S.bridge || {}, focus = focused();
    tipHide();
    if (b.tools) b.tools.innerHTML = v.tools;
    if (b.week) b.week.innerHTML = v.week;
    S.el.innerHTML = v.main;
    bind();
    fitNeeds();
    if (focus) focusBack(focus);
    if (S.panel) S.panel();
    if (root.FDETrainerReport) root.FDETrainerReport.sync();
  }
  function places() { var b = S.bridge || {}; return [b.tools, b.week, S.el].filter(Boolean); }
  function all(q) { return places().reduce(function (list, p) { return list.concat(Array.from(p.querySelectorAll(q) || [])); }, []); }
  // A redraw replaces the buttons, so focus is found again.
  function focused() {
    var doc = S.el.ownerDocument, a = doc && doc.activeElement;
    return a && a.closest && a !== S.el && places().some(function (p) { return p.contains(a); }) ? a : null;
  }
  function focusBack(old) {
    var key = ["id", "data-roster", "data-go", "data-open", "data-pg"].find(function (k) { return old.hasAttribute(k); }), inList = !!old.closest(".dk-nd");
    var on = function (list) { return list.find(function (x) { return !x.hasAttribute("disabled") && x.getAttribute("data-slug") === old.getAttribute("data-slug"); }); };
    var n = key && on(all("[" + key + "]").filter(function (x) { return x.getAttribute(key) === old.getAttribute(key) && !!x.closest(".dk-nd") === inList; }));
    (n || on(all(".icon-btn[data-go]")) || desk()).focus({ preventScroll: true });
  }
  function desk() { S.el.tabIndex = -1; return S.el; }

  function view() {
    var c = cohortRec(), sch = sched(), many = S.cohort === ALL;
    var gs = many ? groups().filter(function (g) { return g.ls.length || g.hid.length; }) : groups();
    var ls = [].concat.apply([], gs.map(function (g) { return g.ls; }));
    var wait = S.load === "loading" && !ls.length, fail = S.load === "error" || (S.noCohorts && S.load !== "loading") ? failHTML() : "";
    var row = function (title) { return '<h2 class="dk-wk-h">' + title + "</h2>"; };
    var one = gs[0], week = many ? row("All cohorts") : S.cohort === UAT ? row("UAT logins") : one && one.t ? weekHTML(one, "h2") : row(sch ? "Not started" : "No dates yet");
    if (!S.cohorts.length) week = row(wait ? bone("s") : fail ? "Roster" : "No cohorts yet");
    if (one && one.sch && !one.t) wait = false; // nothing to wait for before the first class day
    if (gs.some(function (g) { return g.t; }) || wait) week += countHTML(gs, wait);
    var main;
    if (wait) main = topHTML(waitHTML(one), needsWaitHTML());
    else if (many) main = fail + (S.cohorts.length || ls.length ? (gs.length ? topHTML(allHTML(gs), needsHTML(gs), true) : fail ? "" : noneHTML("No learners in your cohorts yet.")) : fail ? "" : '<p class="tr-msg">Add a cohort in Logins to see its board.</p>');
    else if (S.cohort === UAT) main = fail + '<p class="tr-msg">UAT logins aren’t in a cohort, so there’s no board.</p>' + undatedHTML();
    else if (!c) main = fail || '<p class="tr-msg">Add a cohort in Logins to see its board.</p>';
    else if (!sch) main = fail + '<div class="dk-empty"><p><b>Set this cohort’s start date</b> to see who is on pace. Lesson days skip weekends and any holidays you mark.</p><button type="button" class="btn" id="dk-sched2">Set start date</button></div>' + undatedHTML();
    else if (!one.t) main = fail + startsHTML(one, "");
    else if (!ls.length && !one.hid.length) main = fail || boardHTML(one, "", "");
    else main = fail + topHTML(boardHTML(one, "", ""), needsHTML(gs));
    return { tools: toolsHTML(c, wait), week: week, main: main };
  }
  function bone(n) { return '<span class="bone" data-n="' + n + '"></span>'; }
  function toolsHTML(c, wait) {
    var opt = function (v, w) { return '<option value="' + esc(v) + '"' + (v === S.cohort ? " selected" : "") + ">" + esc(w) + "</option>"; };
    if (!S.cohorts.length) return wait ? bone("s") : "";
    return (S.cohorts.length === 1 && !hasUat() ? '<b class="dk-co" id="dk-co">' + esc(S.cohorts[0].label || S.cohorts[0].slug) + "</b>" :
      '<div class="tr-field"><label for="dk-cohort">Cohort</label><select id="dk-cohort">' + opt(ALL, "All cohorts") +
        S.cohorts.map(function (x) { return opt(x.slug, x.label || x.slug); }).join("") + (hasUat() ? opt(UAT, "UAT") : "") + "</select></div>") +
      (c ? '<button type="button" class="btn" id="dk-sched">' + ic("sliders") + "Configure cohort</button>" : "") +
      (c && TL() ? '<button type="button" class="btn" id="dk-banner">' + ic("banner") + "Announce</button>" : "");
  }
  function topHTML(board, needs, many) { return '<div class="dk-top' + (many ? " is-many" : "") + '">' + needs + '<div class="dk-boards">' + board + "</div></div>"; }
  function failHTML() {
    return '<div class="dk-fail" role="alert"><p><b>The ' + (S.cohorts.length ? "learners" : "cohorts") + ' couldn’t be loaded.</b> ' + esc(S.why || "Check your connection and try again.") + '</p><button type="button" class="btn" data-again>Try again</button></div>';
  }
  /* From Day 3 the count opens the table on who still owes one. */
  function countHTML(gs, wait) {
    if (wait) return '<p class="dk-sum">' + bone("l") + "</p>";
    var on = gs.filter(function (g) { return g.t; }), ls = [].concat.apply([], on.map(function (g) { return g.ls; }));
    if (!ls.length) return "";
    var done = ls.filter(function (l) { return l.weeklyInterviewDone; }).length, owe = on.some(function (g) { return dIn(g.t) >= 3; }) ? ls.length - done : 0;
    var back = gs.length === 1 && shownWeek(gs[0]) !== wk(gs[0].t), words = done + " of " + ls.length + " AI interviews done" + (back ? " this week" : "");
    return '<p class="dk-sum">' + (owe ? '<button type="button" class="dk-link" data-roster="due">' + words + '<span class="vh">, show the ' + owe + " who still owe this week’s AI interview</span></button>" : words) + "</p>";
  }

  function slugOf(g) { return (g.c && g.c.slug) || ""; }
  function firstWeek(g) { return Math.min(2, wk(g.t)); } // Weeks 1 and 2 share the first board
  function shownWeek(g) { var w = wk(g.t), n = S.week[slugOf(g)] || w; return Math.max(firstWeek(g), Math.min(w, n)); }
  function weekHTML(g, tag, title) {
    var w = shownWeek(g), slug = esc(slugOf(g));
    var arrow = function (to, on, icon, word) {
      return '<button type="button" class="icon-btn" data-go="' + (icon === "back" ? "-1" : "1") + '" data-to="' + to + '" data-slug="' + slug + '" aria-label="' + (on ? word + " week, Week " + to : "No " + word.toLowerCase() + " week") + '"' + (on ? "" : " disabled") + ">" + ic(icon) + "</button>";
    };
    return '<div class="dk-wk">' + arrow(w - 1, w > firstWeek(g), "back", "Earlier") + "<" + tag + ' class="dk-wk-h">' + (title ? title + ", " : "") + "Week " + w + "</" + tag + ">" + arrow(w + 1, w < wk(g.t), "fwd", "Later") + "</div>";
  }
  function goWeek(b) {
    var slug = b.getAttribute("data-slug"), to = Number(b.getAttribute("data-to")), first = to === 1 ? 1 : to - 1;
    var g = groups().find(function (x) { return slugOf(x) === slug; });
    // The current week isn't kept as a pick, so the board follows the class into the next one.
    if (g && to >= wk(g.t)) delete S.week[slug]; else S.week[slug] = to;
    render();
    say("Showing Weeks " + first + " and " + (first + 1) + ".");
  }
  function say(words) { var doc = S.el.ownerDocument, n = doc && doc.getElementById && doc.getElementById("dk-said"); if (n) n.textContent = words; }

  function noneHTML(words) { return '<p class="tr-msg">' + words + "</p>"; }
  function emptyHTML(g, title) {
    return noneHTML(g.hid && g.hid.length ? "Everyone in " + (title || "this cohort") + " is hidden. To see them, open Filter and tick Show hidden learners." : "No learners in this cohort yet.");
  }
  function allHTML(gs) {
    return gs.map(function (g, i) {
      var name = esc(g.c.label || g.c.slug);
      if (!g.sch) return '<p class="tr-msg"><b>' + name + "</b> has no start date yet. Pick it above to set one.</p>";
      return (g.t && g.ls.length ? weekHTML(g, "h3", name) : "") + boardHTML(g, String(i + 1), name);
    }).join("");
  }

  // A cohort with no start date still lists its learners, so a trainer can switch to
  // a past cohort and open anyone's details. No pace colours without dates.
  function undatedHTML() {
    var ls = cohortLearners();
    if (!ls.length) return emptyHTML(groups()[0], "");
    return '<h3 class="dk-h3" id="dk-undated-h">Learners</h3><div class="dk-stack dk-undated" role="group" aria-labelledby="dk-undated-h">' + ls.map(function (l) {
      var nm = String(l.name || "").trim().split(/\s+/);
      return '<button type="button" class="dk-lc" data-tone="none" data-open="' + esc(l.id) + '" aria-label="' + esc(l.name) + ", furthest " + (l.furthestDay ? esc(dayName(l.furthestDay)) : "none yet") + '">' +
        '<span class="dk-lc-n">' + esc(nm[0]) + '</span><span class="dk-lc-i">' + esc(nm[1] ? nm[1][0] + "." : "") + "</span></button>";
    }).join("") + "</div>";
  }

  /* Needs you, on the circle (Charles, Dec 10: "applied it as a symbol over the top panel with the circles?
     then we click and it'll show their progress page"). A learner needs you when their first reason is one
     Needs you used to card: client lead flag, behind (inactive 2+ class days ranks first), or client scope change. */
  // The reasons that need a person, worst first: the circle, the list and the panel all name the first one.
  function asks(l, sch, t) { return reasons(l, sch, t).filter(function (r) { return RANK[r.k] != null; }).sort(function (a, b) { return weight(a) - weight(b); }); }
  function needOf(l, sch, t) {
    if (!t) return null;
    var r = asks(l, sch, t), top = r[0];
    if (!top) return null;
    return { top: top, also: r[1] || null, urgent: top.tone === "fault", words: top.t + (top.d ? ". " + top.d : "") + "." };
  }
  function opensHTML(r) {
    var f = r && r.focus;
    return (f ? ' data-focus="' + esc(f.change ? "change:" + f.change : "escalation:" + f.escalation) + '"' : "") + (r && r.tab ? ' data-tab="' + r.tab + '"' : "");
  }
  function chip(l, sch, t) {
    var p = pace(l, sch, t), nm = String(l.name || "").trim().split(/\s+/), iv = l.role === "practice" ? null : !!l.weeklyInterviewDone, sc = leadOf(l.id).scope;
    var x = l.daysOpened == null ? 0 : aheadOf(l), r = reachOf(l), nd = needOf(l, sch, t);
    return '<button type="button" class="dk-lc" data-tone="' + p.tone + '" data-k="' + p.k + '"' + (sc ? ' data-sc="1"' : "") + ' data-open="' + esc(l.id) + '"' +
      (nd ? ' data-need="' + (nd.urgent ? "urgent" : "soon") + '"' : "") + ' data-tip="' + esc(l.name + ": " + (nd ? nd.words : p.w + ".")) + '"' + opensHTML(nd && nd.top) +
      ' aria-label="' + esc(l.name) + (nd ? ", needs you: " + esc(nd.words) : "") + ", " + esc(p.w) +
      ", furthest " + (l.furthestDay ? esc(dayName(l.furthestDay)) : "none yet") + (x ? ", opened up to " + esc(dayName(r)) : "") + ", this week’s AI interview " + (iv ? "done" : "not yet") + (sc ? ", client scope changed, needs review" : "") + '">' +
      (x ? '<span class="dk-lc-x" aria-hidden="true">+' + x + "</span>" : "") +
      (nd ? '<span class="dk-lc-nd" aria-hidden="true">!</span>' : sc ? '<span class="dk-lc-sc" aria-hidden="true"></span>' : "") +
      '<span class="dk-lc-n">' + esc(nm[0]) + '</span><span class="dk-lc-i">' + esc(nm[1] ? nm[1][0] + "." : "") + "</span></button>";
  }

  function dateWord(s) { return parse(s).toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  function colHTML(cls, stack, said, name, date, across) {
    return '<div class="dk-col' + cls + '"' + (across > 1 ? ' data-x="' + across + '"' : "") + '><div class="dk-stack">' + stack + '</div><div class="dk-dh">' + (said ? '<span class="vh">' + said + "</span>" : "") + "<b>" + name + "</b><span>" + date + "</span></div></div>";
  }
  function startsHTML(g, title) { return noneHTML((title ? "<b>" + title + "</b> starts " : "This cohort starts ") + esc(fmt(g.sch[0], true)) + "."); }
  function boardHTML(g, key, title) {
    var ls = g.ls, sch = g.sch, t = g.t, wait = !!g.wait;
    if (!ls.length && !wait) return emptyHTML(g, title);
    if (!t) return startsHTML(g, title);
    var now = wk(t), w = shownWeek(g), weeks = w === 1 ? [1, 2] : [w - 1, w], lo = (weeks[0] - 1) * 5 + 1, hi = weeks[1] * 5, early = weeks[0] === 1;
    var hol = ((g.c && g.c.holidays) || []), off = [], daysOff = function (from, to) { return hol.filter(function (x) { return x > from && x < to && parse(x).getDay() % 6 !== 0; }).sort(); }, chips = function (list) { return list.map(function (l) { return chip(l, sch, t); }).join(""); };
    var before = ls.filter(function (l) { return (l.furthestDay || 0) < lo; }), after = w < now ? ls.filter(function (l) { return (l.furthestDay || 0) > hi; }) : [];
    var jump = function (list, to, back) {
      return list.length ? '<button type="button" class="btn dk-far" data-go="' + (back ? "far" : "near") + '" data-to="' + to + '" data-slug="' + esc(slugOf(g)) + '"' + (back ? ' data-tone="fault"' : "") + ">" + (back ? ic("back") : "") + list.length + (back ? " further back" : " further on") + '<span class="vh">, show Week ' + to + "</span>" + (back ? "" : ic("fwd")) + "</button>" : "";
    };
    var nearest = wk(Math.max.apply(null, before.map(function (l) { return l.furthestDay || 1; }).concat(1)));
    var h = '<div class="dk-bd-scroll" id="dk-board' + (key ? "-" + key : "") + '" role="region" aria-label="Where everyone is' + (title ? ": " + title : "") + ", Weeks " + weeks[0] + " and " + weeks[1] + '" tabindex="0"' + (wait ? ' aria-busy="true"' : "") + '><p class="vh">Each learner is on the furthest day they finished.</p><div class="dk-bd">';
    weeks.forEach(function (wn, i) {
      h += '<div class="dk-week"' + (wn === now ? ' data-now="1"' : "") + '><div class="dk-wl">Week ' + wn + (wn === now ? ", this week" : wn === now - 1 ? ", last week" : wn === now + 1 ? ", next week" : "") + "</div>" +
        (i ? jump(after, Math.min(now, w + 1), false) : early ? "" : jump(before, Math.max(2, nearest), true)) + '<div class="dk-days">';
      // Weeks 1 and 2: no day finished yet is a plain column, not "behind".
      if (!i && early && before.length) h += colHTML(" dk-none", chips(before), "", "No day finished", "Opened or not", across(before.length));
      for (var d = (wn - 1) * 5 + 1; d <= wn * 5; d++) {
        off = d > 1 ? daysOff(sch[d - 2], sch[d - 1]) : [];
        if (off.length) h += offHTML(off);
        var here = wait ? [] : ls.filter(function (l) { var f = l.furthestDay || 0; return f === d || (w === now && d === hi && f > hi); });
        h += colHTML((sch[d - 1] === S.today ? " is-today" : "") + (d > t ? " is-future" : ""), wait ? circles(d - lo) : chips(here), "Week " + wn + ", Day " + dIn(d) + ": ",
          sch[d - 1] === S.today ? "Today" : parse(sch[d - 1]).toLocaleDateString("en-US", { weekday: "short" }), esc(dateWord(sch[d - 1])), across(here.length));
      }
      // A day off after the last class day on show belongs to no week yet; on that day the board still marks today.
      off = i && sch[hi] ? daysOff(sch[hi - 1], sch[hi]) : [];
      if (off.indexOf(S.today) > -1) h += offHTML(off);
      h += "</div></div>";
    });
    return h + "</div></div>";
  }
  function offHTML(off) {
    var now = off.indexOf(S.today) > -1;
    return colHTML(" dk-hol" + (now ? " is-today" : ""), "", now ? "Today, " : "", "No class", esc(dateWord(off[0]) + (off.length > 1 ? " to " + dateWord(off[off.length - 1]) : "")), 1);
  }
  // Circles side by side in a crowded day, so the board stays about four rows tall.
  function across(n) { return Math.max(1, Math.min(4, Math.ceil(n / 4))); }

  function circles(i) { return new Array([1, 0, 1, 1, 0, 1, 3, 2, 1, 0][i] || 0).fill('<span class="bone dk-lc-w"></span>').join(""); }
  function waitHTML(g) {
    if (g && g.sch && g.t) return boardHTML(Object.assign({ wait: true }, g), "", "");
    var days = function (from) { return [0, 1, 2, 3, 4].map(function (i) { return colHTML("", circles(from + i), "", bone("xs"), bone("xs"), 1); }).join(""); };
    return '<div class="dk-bd-scroll" aria-busy="true"><div class="dk-bd">' + [0, 5].map(function (from) { return '<div class="dk-week"><div class="dk-wl">' + bone("s") + '</div><div class="dk-days">' + days(from) + "</div></div>"; }).join("") + "</div></div>";
  }
  function needsWaitHTML() {
    return '<section class="dk-nd" aria-busy="true"><div class="dk-nd-h"><p class="vh">Loading who needs you.</p>' + bone("s") + '</div><div class="dk-nd-in"><ul>' + new Array(9).fill('<li class="dk-nd-r">' + bone("s") + bone("l") + "</li>").join("") + "</ul></div></section>";
  }

  /* Pull requests waiting for review are listed but put no mark on the circle. */
  function prWaiting(l, t) {
    var cur = wk(t);
    return [cur, cur - 1].some(function (w) { var s = w > 0 && finalOf(l, w, cur); return !!s && s.state === "open"; });
  }
  // How bad a row is. An urgent flag comes before someone who stopped, any other flag after.
  function weight(r) { return r.k === "esc" ? (r.tone === "fault" ? 0 : 2) : { stuck: 1, scope: 3, behind: 4, pr: 5 }[r.k]; }
  function needRows(gs) {
    var rows = [], add = function (l, list, more) {
      if (!list.length) return;
      rows.push(Object.assign({ l: l, list: list, w: weight(list[0]), size: 0, at: "" }, more));
    };
    gs.forEach(function (g) {
      if (!g.t) return;
      g.ls.forEach(function (l) {
        var list = asks(l, g.sch, g.t), p = pace(l, g.sch, g.t);
        if (S.cohort !== ALL && prWaiting(l, g.t)) list.push({ k: "pr", t: "Pull request to review", tab: "work" });
        add(l, list, { size: p.k === "stuck" && !p.gone ? 999 : p.gone || g.t - paceDay(l),
          at: l.furthestDay && list.some(function (r) { return r.k === "stuck" || r.k === "behind"; }) ? ", at " + shortDay(l.furthestDay) : "" });
      });
      // Hidden learners stay off the desk, but a flag their client lead raised still needs a person.
      g.hid.forEach(function (l) { add(l, asks(l, g.sch, g.t).filter(function (r) { return r.k === "esc"; }), { at: ", hidden from the desk" }); });
    });
    return rows.sort(function (a, b) { return a.w - b.w || b.size - a.size || String(a.l.name).localeCompare(String(b.l.name)); });
  }
  /* The reads the list speaks for, each "ok", "wait", "failed" or, for pull requests, "none" (never asked) or "all"
     (All cohorts, which doesn't load them). */
  function reads(g) {
    var lead = function (on) { return !TL() ? "ok" : S.leadWait || !S.lead ? "wait" : S.lead[on] === false ? "failed" : "ok"; }, FP = root.FDETrainerFinalPR;
    return [
      { name: "learners", is: { loading: "wait", error: "failed" }[S.load] || "ok" },
      { name: "client lead flags", is: lead("escalationsOn") },
      { name: "scope changes", is: lead("changesOn") },
      { name: "pull requests", is: !FP ? "ok" : S.cohort === ALL ? "all" : FP.readState(slugOf(g), wk(g.t)) }];
  }
  function andWords(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]; }
  function needsHTML(gs) {
    var on = gs.filter(function (g) { return g.t; });
    return on.length ? '<section class="dk-nd" aria-labelledby="dk-nd-h">' + needsIn(gs, on) + "</section>" : "";
  }
  function needsIn(gs, on) {
    var rows = needRows(on), many = gs.length > 1, rd = reads(on[0]), named = function (is) { return andWords(rd.filter(function (r) { return r.is === is; }).map(function (r) { return r.name; })); };
    var wait = named("wait"), failed = named("failed"), pr = rd[3].is, all = rd.every(function (r) { return r.is === "ok"; });
    var note = (failed ? failed.charAt(0).toUpperCase() + failed.slice(1) + " couldn’t be checked just now. " : "") +
      (pr === "all" ? "Pull requests aren’t checked for all cohorts at once. Pick one cohort to see its pull requests." : pr === "none" ? "Pull requests haven’t been checked. Reload the page to check them." : "");
    if (!rows.length && all) note = on.some(function (g) { return g.ls.length; }) ? "Everyone is on pace, with nothing waiting on you." : "No hidden learner has an open client lead flag.";
    var U = root.FDETrainerUI, at = U.pageOf(rows.length, S.needPer, S.needPage);
    S.needPage = at.at;
    return '<div class="dk-nd-h"><h2 id="dk-nd-h">' +
      (rows.length ? rows.length + (rows.length === 1 ? " needs" : " need") + " you" : all ? "No one needs you" : wait ? "Checking who needs you" : "Not everything was checked") + "</h2>" +
      (wait && rows.length ? '<p class="dk-nd-wait">Still checking<span class="vh"> ' + wait + "</span></p>" : "") + U.pagerHTML(at, "learners who need you") + '</div><div class="dk-nd-in">' +
      (note ? '<p class="dk-nd-note">' + note.trim() + "</p>" : "") +
      (rows.length ? "<ul>" + rows.slice(at.from, at.to).map(function (r) { return needHTML(r, many); }).join("") + "</ul>" : "") +
      (wait && !rows.length ? '<p class="dk-nd-note">Still checking<span> ' + wait + "</span></p>" : "") + "</div>";
  }
  // Only a change of width can move the boards, and a phone's bar sliding away changes the height alone.
  var refitAt = 0, refitW = 0;
  function refit() {
    if (root.innerWidth === refitW) return;
    refitW = root.innerWidth;
    root.clearTimeout(refitAt);
    refitAt = root.setTimeout(function () { var was = focused(); fitNeeds(); if (was && was.isConnected === false) focusBack(was); }, 150);
  }
  function drawNeeds(nd) {
    var gs = groups().filter(function (g) { return S.cohort !== ALL || g.ls.length || g.hid.length; });
    tipHide();
    nd.innerHTML = needsIn(gs, gs.filter(function (g) { return g.t; }));
    bindRows(nd);
  }
  /* A page holds as many learners as fit beside the boards, five at least, so the list never stretches them and never
     scrolls inside itself. Under 1200px it stands alone and a page holds eight. */
  function fitNeeds() {
    var nd = S.el.querySelector(".dk-nd"), boards = S.el.querySelector(".dk-boards"), per = 8;
    if (!nd || nd.getAttribute("aria-busy") || !nd.querySelector("li")) return;
    if (boards && root.matchMedia && root.matchMedia("(min-width: 1200px)").matches) {
      S.needPer = Infinity; drawNeeds(nd);
      var ul = nd.querySelector("ul"), top = ul.getBoundingClientRect().top - nd.getBoundingClientRect().top, li = Array.from(ul.children);
      var full = ul.offsetHeight, tall = Math.max.apply(null, li.map(function (x) { return x.offsetHeight; }));
      nd.style.display = "none";
      var room = boards.offsetHeight - top - 8;
      nd.style.display = "";
      if (tall > 0) per = full <= room ? li.length : Math.max(5, Math.floor(room / tall));
    }
    S.needPer = per; drawNeeds(nd);
  }
  /* The row says the main reason only. The name is the control, the same one the roster table draws, and a press
     opens that learner's panel. Every reason is in its spoken label, shown on hover or focus, and in the panel. */
  function needHTML(r, many) {
    var top = r.list[0], who = r.l.name + (many ? ", " + cohortWord(r.l.cohort) : ""), low = function (x, i) { return i ? x.t.charAt(0).toLowerCase() + x.t.slice(1) : x.t; };
    var more = r.list.filter(function (x) { return x.d; }).map(function (x) { return " " + x.d + "."; }).join(""), tip = aheadOf(r.l) || r.list.length > 1 || r.list.some(function (x) { return x.k === "esc" || x.k === "scope"; });
    var label = who + ": " + r.list.map(low).join(", ") + r.at + "." + more;
    return '<li class="dk-nd-r"><button type="button" class="linkish rname" data-open="' + esc(r.l.id) + '"' + opensHTML(top) + (tip ? ' data-tip="' + esc(label) + '"' : "") + ' aria-label="' + esc(label) + '">' + esc(r.l.name) + (many ? ' <span class="dk-nd-at">' + esc(cohortWord(r.l.cohort)) + "</span>" : "") + "</button> <span>" +
      (top.tone === "fault" ? '<span class="dk-nd-bad">' + esc(top.t) + "</span>" : esc(top.t)) + (r.at ? '<span class="dk-nd-at">' + r.at + "</span>" : "") + "</span></li>";
  }

  /* Needs you: only what needs an action now. A circle gets the mark when a learner is behind (and
     inactive 2+ class days ranks above plain behind), flagged by the client lead or has a client scope change. This week's
     interview stays in the count over the board. */
  var RANK = { esc: 0, stuck: 1, scope: 2, behind: 3 };
  /* "N days behind" is today's class day minus the last day that counts for pace (paceDay), as in the approved
     day-pct and days-opened drafts ("2 days behind" with "Finished W1 D1" on Day 3). So the second line names
     that last day, and the two agree: finished W1 D3, cohort on W1 D5 is 2 days. */
  function behindWords(l, t) {
    var f = paceDay(l);
    return (f ? "Finished " + shortDay(f) : "None finished") + ", cohort on " + shortDay(t);
  }
  function reasons(l, sch, t, ld) {
    var r = leadReasons(l, ld);
    if (scored(l)) r = r.concat(paceReasons(l, sch, t));
    return r.sort(function (a, b) { return (RANK[a.k] == null ? 9 : RANK[a.k]) - (RANK[b.k] == null ? 9 : RANK[b.k]); });
  }
  function leadReasons(l, ld) {
    var r = [];
    ld = ld || leadOf(l.id);
    if (ld.escalations.length) {
      var e = ld.escalations.slice().sort(function (a, b) { return (TL().urgent(b.reason) ? 1 : 0) - (TL().urgent(a.reason) ? 1 : 0); })[0];
      r.push({ k: "esc", icon: "flag", tone: TL().urgent(e.reason) ? "fault" : "degraded", t: TL().reasonWord(e.reason), d: "Client lead, week " + String(e.week) + (ld.escalations.length > 1 ? ", " + ld.escalations.length + " open" : ""), focus: { escalation: e.esc_id } });
    }
    if (ld.scope) r.push({ k: "scope", icon: "scope", tone: "scope", t: "Client scope changed", d: ld.changes.length ? String(ld.changes[0].summary || "").slice(0, 140) : "Review it in their client lead", focus: ld.changes.length ? { change: ld.changes[0].change_id } : null });
    return r;
  }
  function paceReasons(l, sch, t) {
    var p = pace(l, sch, t), r = [];
    // Second line names the furthest day opened when the overview has it.
    var ow = l.daysOpened == null ? "" : openedWords(l);
    if (p.k === "stuck") r.push({ k: "stuck", icon: "alert", tone: "fault", t: p.gone ? "Gone " + p.gone + " class days" : "Hasn’t started", d: ow || (l.furthestDay ? "Last finished " + shortDay(l.furthestDay) : "No lessons finished yet") });
    else if (p.k === "behind") r.push({ k: "behind", icon: "clock", tone: "degraded", t: p.w, d: ow || behindWords(l, t) });
    if (!l.weeklyInterviewDone && dIn(t) >= 3) r.push({ k: "iv", icon: "mic", tone: "degraded", t: "This week’s AI interview not done", d: "" });
    return r;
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
    var sel = all("#dk-cohort")[0];
    if (sel) sel.addEventListener("change", function () { S.cohort = sel.value; S.needPage = 0; remember(S.cohort); render(); if (S.bridge && S.bridge.onCohort) S.bridge.onCohort(S.cohort); });
    all("#dk-sched, #dk-sched2").forEach(function (b) { b.addEventListener("click", function () { openSetup({ slug: S.cohort, from: b }); }); });
    all("[data-go]").forEach(function (b) { b.addEventListener("click", function () { goWeek(b); }); });
    all("[data-again]").forEach(function (b) { b.addEventListener("click", function () { if (S.bridge && S.bridge.again) S.bridge.again(); }); });
    bindRows(S.el);
    tipEscape();
    var bn = all("#dk-banner")[0];
    if (bn) bn.addEventListener("click", function () { TL().openBanner(document, S.bridge.api, cohortRec(), bn); });
    all("[data-roster]").forEach(function (b) { b.addEventListener("click", function () { if (S.bridge && S.bridge.roster) S.bridge.roster(S.cohort, b.getAttribute("data-roster")); }); });
  }
  // The names and circles in a box: a press opens the learner, a hover or focus says why they need you.
  function bindRows(box) {
    box.querySelectorAll("[data-open]").forEach(function (b) { b.addEventListener("click", function () { openLearner(b.getAttribute("data-open"), b, focusOf(b.getAttribute("data-focus")), b.getAttribute("data-tab") || null); }); });
    // Charles, Dec 10: "it hovers the short details then when you click it opens their panel like it would on the
    // name in the roster". Hover or keyboard focus shows the reason beside the circle; a click goes through
    // openLearner, the same call the roster's names make.
    box.querySelectorAll("[data-tip]").forEach(function (b) {
      b.addEventListener("mouseenter", function () { tipShow(b); });
      b.addEventListener("focus", function () { tipShow(b); });
      b.addEventListener("mouseleave", tipHide);
      b.addEventListener("blur", tipHide);
      b.addEventListener("click", tipHide);
    });
  }

  /* ---- dialogs ---- */
  function dialog(id, label) {
    var d = document.getElementById(id);
    if (!d) { d = document.createElement("dialog"); d.id = id; d.className = "dk-dlg"; d.setAttribute("aria-labelledby", label); document.body.appendChild(d); d.addEventListener("close", function () { if (d._closed) { var after = d._closed; d._closed = null; after(); return; } var t = returnTo(S.lastFocus, S.el, S.lastId); if (!t || (t.closest && t.closest("[hidden]"))) t = rosterSpot(); if (t && t.focus) t.focus(); }); }
    return d;
  }
  /* Where focus goes when a dialog closes: the button that opened it, or, when the desk
     redrew while the dialog was open, that learner's new button in the same place (list, board or table). */
  function returnTo(last, deskEl, id) {
    if (last && last.isConnected !== false) return last;
    if (deskEl && last && last.id) return deskEl.ownerDocument.getElementById(last.id);
    if (!deskEl || !/^[0-9a-f]{32}$/.test(String(id || ""))) return null;
    var its = '[data-open="' + id + '"]', table = last && last.closest && last.closest("tr") && deskEl.ownerDocument.getElementById("ov-body");
    var place = last && last.closest ? [".dk-nd ", ".dk-boards "].find(function (p) { return last.closest(p.trim()); }) : "";
    return (table && table.querySelector(its)) || (place && deskEl.querySelector(place + its)) || deskEl.querySelector(its);
  }
  // The learner is off the Roster, or another tab is up.
  function rosterSpot() {
    if (!S.el || !S.el.closest) return null;
    return S.el.closest("[hidden]") ? S.el.ownerDocument.querySelector('[role="tab"][aria-selected="true"]') : desk();
  }
  function show(d) { if (typeof d.showModal === "function") { if (!d.open) d.showModal(); } else d.setAttribute("open", ""); }
  function hide(d) { if (typeof d.close === "function") d.close(); else d.removeAttribute("open"); }

  function focusOf(v) {
    var m = /^(change|escalation):([0-9a-f]{32})$/.exec(String(v || ""));
    if (!m) return null;
    var o = {}; o[m[1]] = m[2]; return o;
  }
  // The roles a login can have (backend MANAGED_LOGIN_ROLES), as the Add login form names them.
  var ROLE_CHOICES = [["learner", "Learner"], ["qc", "QC auditor (view only)"], ["practice", "Practice (not scored)"], ["trainer", "Trainer"]];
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
    var acc = { reset: !self && !(trainer && !me.owner), rollback: !trainer, only: !!l._loginOnly, hide: hideOk && !trainer && !self }, mail = b.emailOf && b.emailOf(l.id);
    if (mail) acc.email = mail;
    return acc;
  }
  function cohortWord(slug) { var c = S.cohorts.find(function (x) { return x.slug === slug; }); return c ? (c.label || c.slug) : (slug || "UAT"); }
  var ACC_MSG = '<p class="dk-muted ac-msg" role="status" aria-live="polite"></p>';
  /* One card for both ways in, so Access stays three cards whether or not the login has an email. */
  function signInHTML(acc) {
    var mail = acc.email;
    return '<section class="ld-blk ac"' + (mail ? ' id="dk-mail"' : "") + '><div class="ac-w"><h3' + (mail ? ' tabindex="-1"' : "") + '>Can’t sign in?</h3>' + (acc.reset ? "<p>Give them a new code yourself. It replaces the old one and signs them out.</p>" : "") +
      (mail ? '<p id="dk-mail-is">They can sign in with ' + esc(mail) + ".</p>" : "") + '</div><div class="ac-a">' + (acc.reset ? '<button type="button" class="btn btn-quiet" data-do="reissue">Issue new code</button>' : "") +
      (mail ? '<button type="button" class="btn btn-quiet" data-do="email">Remove email</button>' : "") + "</div>" +
      (mail ? '<div class="dk-cf-ask" hidden><p id="dk-mail-q"></p><div class="dk-cf-acts"><button type="button" class="btn btn-quiet" data-mail="no" aria-describedby="dk-mail-q">Keep the email</button><button type="button" class="btn btn-quiet btn-danger" data-mail="yes">Remove email</button></div></div>' : "") +
      '<p class="code-out" id="dk-code-out" hidden></p>' + ACC_MSG + "</section>";
  }
  function accessHTML(l, acc) {
    var h = "", erase = l.role !== "trainer", hid = isHidden(l.id);
    if (acc.reset) {
      var lgRole = ((S.bridge && S.bridge.loginOf && S.bridge.loginOf(l.id)) || l).role || l.role;
      var meOwner = !!((S.bridge && S.bridge.you && S.bridge.you()) || {}).owner;
      var roles = ROLE_CHOICES.filter(function (r) { return r[0] !== "trainer" || meOwner || lgRole === "trainer"; });
      h += signInHTML(acc) +
        '<section class="ld-blk ac"><div class="ac-w"><h3 id="dk-role-h">Role</h3><p>Their code and saved work stay the same.</p></div>' +
        '<div class="ac-a"><select id="dk-role" aria-labelledby="dk-role-h" data-was="' + esc(lgRole) + '">' +
        roles.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === lgRole ? " selected" : "") + ">" + esc(r[1]) + "</option>"; }).join("") +
        '</select><button type="button" class="btn btn-quiet" data-do="role" disabled>Change role</button></div>' + ACC_MSG + "</section>";
    }
    if (!acc.reset && acc.email) h += signInHTML(acc);
    if (acc.hide || acc.reset || erase) h += '<section class="ld-blk ac"><div class="ac-w"><h3>Remove access</h3><p>' +
        [acc.hide ? "Hide takes them off the desk." : "", acc.reset ? "Revoke stops their sign-in, and Logins can restore it." : "", erase ? "Delete can’t be undone." : ""].filter(Boolean).join(" ") + "</p></div>" +
        '<div class="ac-a">' + (acc.hide ? '<button type="button" class="btn btn-quiet" data-do="hide" data-hidden="' + (hid ? "1" : "0") + '">' + hideWord(hid) + "</button>" : "") +
        (acc.reset ? '<button type="button" class="btn btn-quiet" data-do="revoke">Revoke</button>' : "") +
        (erase ? '<button type="button" class="btn btn-quiet btn-danger" data-erase aria-label="Delete their data">Delete</button>' : "") + "</div>" + ACC_MSG + "</section>";
    if (!acc.reset && !acc.hide) h += '<p class="dk-muted">' + (erase ? "You can’t change this login’s code or role." : "You can’t change this login.") + "</p>";
    h = '<div class="ac-row">' + h + "</div>";
    if (acc.rollback) h += '<section class="ld-blk"><h3>Roll back reading progress</h3><p>A point is saved each day they make progress. Rolling back saves what it replaces, so you can undo it here.</p>' +
      '<p class="dk-muted" id="dk-sn-msg" role="status" aria-live="polite">Loading saved points…</p><ul class="lst" id="dk-snaps"></ul></section>';
    return '<div class="ac-grid">' + h + "</div>";
  }
  function hideWord(hid) { return hid ? "Show on desk" : "Hide from desk"; }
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
    var rep = res.ok && res.data ? (res.data.report || null) : { fail: res.status === 403 ? "That learner isn’t in your cohorts." : gen ? (res.status === 0 ? UNSURE : "Couldn’t make a report (" + failWord(res) + ").") : "Couldn’t load their report (" + failWord(res) + ")." };
    box.innerHTML = reportHTML(rep, l, gen && res.ok ? "New report made." : "");
    var nb = box.querySelector("[data-rep-gen]");
    if (nb) nb.addEventListener("click", function () { loadReport(d, l, true); });
  }

  function hasStarted(l) {
    return !!(l.lastActive || reachOf(l) || Object.keys(openedSet(l)).length || Object.keys(l.dayPct || {}).length || (l.privacyAck && l.privacyAck.at) ||
      l.interviewBest != null || l.sdBest != null || l.collabBest != null || l.interviewPending === true || l.weeklyInterviewDone);
  }
  function usedOf(l, prog) {
    var AI = root.FDETrainerAI;
    return AI && AI.used ? AI.used(l, prog && !prog.fail ? prog.ai : null) : "unknown";
  }
  function workedOf(prog) {
    if (!prog || prog.fail) return "unknown";
    return prog.weeks.some(function (w) { return w && (w.pr || w.signoff || (w.tickets && w.tickets.total) || (w.ai && w.ai.n)); }) ? "yes" : "no";
  }
  function wroteOf(lead) {
    if (lead.is === "none") return "no";
    var d = lead.data || {}, n = function (c) { return c ? (Number(c.learner) || 0) + (Number(c.lead) || 0) : 0; };
    var said = Array.isArray(d.messageCounts) ? d.messageCounts.filter(function (w) { return w && n(w.chat) + n(w.email) + (Number(w.held) || 0) > 0; }) : d.messages;
    if ((said && said.length) || (d.signoffs && d.signoffs.length)) return "yes";
    return Array.isArray(said) && Array.isArray(d.signoffs) ? "no" : "unknown";
  }
  function pushedOf(l, cur) {
    var FP = root.FDETrainerFinalPR, weeks = [cur, cur - 1].filter(function (w) { return w > 0; });
    if (!FP || !FP.weekState || !FP.weekRead) return "no";
    if (weeks.some(function (w) { var got = FP.weekState(l.id, w, cur); return got && (got.state !== "missing" || got.otherMain || got.devPrs); })) return "yes";
    return weeks.every(function (w) { return prRead(l, w) === "ok"; }) ? "no" : "unknown";
  }
  function startedOf(l, cur, prog, lead) {
    var says = [hasStarted(l) ? "yes" : "no", usedOf(l, prog), workedOf(prog), wroteOf(lead), pushedOf(l, cur)];
    return says.indexOf("yes") > -1 ? "yes" : says.indexOf("unknown") > -1 ? "unknown" : "no";
  }
  function first(l) { return String(l.name || "").trim().split(/\s+/)[0] || "They"; }
  function prUrl(pr) { return pr && /^https:\/\/github\.com\//.test(String(pr.url || "")) ? pr.url : ""; }
  function prRead(l, w) { var FP = root.FDETrainerFinalPR; return FP && FP.weekRead ? FP.weekRead(l.cohort, w) : "none"; }
  function prOf(l, w, cur, prog) {
    var is = prRead(l, w), blank = function (state) { return { state: state, number: 0, url: "" }; }, known = function (state) { return PR_WORD[state] ? state : "unknown"; };
    if (is === "wait") return blank("loading");
    var fw = is === "failed" ? null : finalOf(l, w, cur), row = ((prog && prog.weeks) || []).find(function (x) { return x.week === w; }), pr = row && row.pr;
    if (fw && fw.state !== "missing") return { state: known(fw.state), number: fw.number, url: pr && pr.number === fw.number ? prUrl(pr) : "" };
    if (fw) {
      var other = fw.otherMain || (pr ? 1 : 0), word = w < cur ? fw.w : "Due " + prDay(l.cohort);
      return { state: "missing", number: 0, url: "", words: other ? word + ", " + root.FDETrainerFinalPR.otherWord(other) : "" };
    }
    if (!prog) return blank("loading");
    if (prog.fail) return blank("failed");
    return pr ? { state: known(pr.state), number: pr.number, url: prUrl(pr) } : blank(row && scored(l) ? "missing" : "none");
  }
  var SHOWN_IN = { esc: "escalations", scope: "scopeChanges" };
  var LISTS = { escalations: { roster: "escalations", at: "escalationsAt", id: "esc_id" }, scopeChanges: { roster: "changes", at: "changesAt", id: "change_id" } };
  var AGAIN = '<button type="button" class="btn btn-quiet" data-lead-again>Try again<span class="vh"> reading their client lead</span></button>';
  function listed(lead, key) { return !!lead.data && Array.isArray(lead.data[key]); }
  function openIn(lead, key) { return listed(lead, key) ? lead.data[key].filter(function (x) { return x && x.status === "open"; }) : []; }
  function rosterOnly(l, lead, key) {
    var k = LISTS[key], mine = leadOf(l.id)[k.roster];
    if (!listed(lead, key)) return mine;
    if (!S.lead || !(lead.began <= S.lead[k.at])) return [];
    return mine.filter(function (x) { return !lead.data[key].some(function (y) { return y && y[k.id] === x[k.id]; }); });
  }
  function lookRows(l, sch, t, prog, lead) {
    var cur = t ? wk(t) : 0, rows = [], see = function (at, w) { return '<button type="button" class="btn btn-quiet" data-see="' + at + '">' + w + "</button>"; };
    var again = lead.is === "loading" ? "" : AGAIN, marks = leadOf(l.id).markers, changes = rosterOnly(l, lead, "scopeChanges");
    var ld = { escalations: rosterOnly(l, lead, "escalations"), changes: changes, markers: marks, scope: changes.length > 0 || marks.length > 0 };
    (sch && t ? reasons(l, sch, t, ld) : leadReasons(l, ld)).forEach(function (r) {
      var b = "", key = SHOWN_IN[r.k], word = r.t;
      if (key) {
        if (r.focus || !listed(lead, key)) { b = again; again = ""; }
        else if (openIn(lead, key).length) return;
        else b = see("lead", "Client lead");
      } else if (r.k === "iv") b = see("practice", "See practice");
      else b = hasStarted(l) ? see("report", "Weekly report") : see("access", "See access");
      if (r.k === "stuck" && word === "Hasn’t started" && startedOf(l, cur, prog, lead) !== "no") word = "No lesson finished yet";
      rows.push({ icon: r.icon, tone: r.tone, t: word, d: r.d, b: b });
    });
    [cur, cur - 1].forEach(function (w) {
      var pr = w > 0 ? prOf(l, w, cur, prog) : null;
      if (pr && pr.state === "open") rows.push({ icon: "git", tone: "none", t: "Pull request" + (pr.number ? " #" + pr.number : "") + " is waiting for your review", d: "Week " + w, b: '<button type="button" class="btn btn-quiet" data-go-pr="' + w + '">Review</button>' });
    });
    return rows;
  }
  function lookHTML(rows) {
    return rows.map(function (r) { return '<li data-tone="' + r.tone + '">' + ic(r.icon) + "<span><b>" + esc(r.t) + "</b>" + (r.d ? "<small>" + esc(r.d) + "</small>" : "") + "</span>" + r.b + "</li>"; }).join("");
  }
  function againHTML(rows, lead) {
    return lead.is === "failed" && !rows.some(function (r) { return r.b === AGAIN; }) ? '<div class="row-acts">' + AGAIN + "</div>" : "";
  }
  function lookSaid(l, lead) {
    var of = function (key) { return openIn(lead, key).concat(rosterOnly(l, lead, key)); }, words = [];
    of("escalations").forEach(function (e) { words.push(TL().reasonWord(e.reason)); });
    if (of("scopeChanges").length || leadOf(l.id).markers.length) words.push("Client scope changed");
    return words.length ? "Open from their client lead: " + words.join(", ") + "." : "";
  }
  function lookNote(l, t, prog, rows, lead) {
    var cur = t ? wk(t) : 0, prs = [cur, cur - 1].filter(function (w) { return w > 0; }).map(function (w) { return prOf(l, w, cur, prog).state; });
    var leads = lead.is === "none" ? (S.leadWait || !S.lead ? "wait" : S.lead.escalationsOn && S.lead.changesOn ? "ok" : "failed") : lead.is;
    var fail = [t ? "" : S.noCohorts ? "The class dates couldn’t be loaded, so there’s no pace to check." : "This cohort’s class days haven’t started or aren’t set, so there’s no pace to check.", prs.indexOf("failed") > -1 || prs.indexOf("unknown") > -1 ? "Pull requests couldn’t be checked just now." : "", lead.is === "none" && leads === "failed" ? "Client lead flags couldn’t be checked just now." : ""].filter(Boolean).join(" ");
    if (fail) return fail;
    if (prs.indexOf("loading") > -1) return "Checking pull requests…";
    if (lead.is === "none" && leads === "wait") return "Checking client lead flags…";
    var clear = !rows.length && (leads === "ok" || (leads === "ready" && !openIn(lead, "escalations").length && !openIn(lead, "scopeChanges").length));
    return clear ? "Nothing needs a look." : "";
  }
  function weekCard(l, w, cur, prog) {
    var from = (w - 1) * 5 + 1, f = l.furthestDay || 0, done = 0, read = 0, wait = bone("s");
    for (var d = from; d < from + 5; d++) { var p = d <= f ? 100 : pctOf(l, d); read += p; if (p >= COUNTS) done++; }
    var pct = Math.round(read / 5), row = ((prog && prog.weeks) || []).find(function (x) { return x.week === w; }), t = row && row.tickets, pr = prOf(l, w, cur, prog);
    var ok = ic("done"), off = dim("Couldn’t load");
    var rows = [["Lessons", (done === 5 ? ok : "") + "<b>" + done + " of 5</b>"],
      ["Tickets", !prog ? wait : prog.fail || (t && t.total === null) ? off : t && t.total ? (t.done >= t.total ? ok : "") + "<b>" + esc(t.done + " of " + t.total) + "</b>" : dim("None yet")]];
    rows.push(["Pull request", (pr.state === "merged" ? ok : "") + (prHTML(pr, w < cur) || wait)]);
    if (w === cur && scored(l)) rows.push(["AI interview", l.weeklyInterviewDone ? ok + "<b>Done</b>" : dim("Not yet")]);
    return '<section class="ld-blk wkc"><div class="wkc-h"><h3>' + (w === cur ? "This week" : "Last week") + " <span>Week " + w + '</span></h3><b class="num">' + pct + '%<span class="vh"> of its lessons read</span></b></div>' +
      '<span class="sp-bar"><i style="width:' + pct + '%"></i></span><dl>' + rows.map(function (r) { return "<div><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>"; }).join("") + "</dl></section>";
  }
  function showsHTML(l, title, line, list) {
    return '<section class="ld-blk shows"><h3>' + esc(title) + "</h3><p>" + esc(line) + "</p><ul>" + list.map(function (x) { return "<li>" + ic(x[0]) + esc(x[1]) + "</li>"; }).join("") + "</ul></section>";
  }
  function weekCards(l, t, prog, lead) {
    if (startedOf(l, t ? wk(t) : 0, prog, lead) === "no") return showsHTML(l, first(l) + " hasn’t started yet", "No lesson opened and nothing finished so far. This fills in once they sign in and start.",
      [["done", "Lessons finished, last week and this week"], ["scope", "Tickets signed off or sent back"]].concat(scored(l) ? [["mic", "This week’s AI interview"]] : [], [["git", "The week’s pull request, with a link"]]));
    if (!t) return "";
    var cur = wk(t);
    return (cur > 1 ? weekCard(l, cur - 1, cur, prog) : "") + weekCard(l, cur, cur, prog);
  }
  function factsHTML(l) {
    return "<div><dt>Days finished</dt><dd>" + (l.daysCompleted == null ? "n/a" : esc(l.daysCompleted)) + "</dd></div>" +
      "<div><dt>Furthest finished</dt><dd>" + (l.furthestDay ? esc(dayName(l.furthestDay)) : "None yet") + "</dd></div><div><dt>Privacy notice</dt><dd>" + esc(privacyWord(l)) + "</dd></div>";
  }
  function overviewHTML(l, sch, t) {
    var lead = { is: TL() ? "loading" : "none" }, rows = lookRows(l, sch, t, null, lead);
    return '<div class="ov"><section class="ld-blk look-c" aria-labelledby="dk-look-h"><h3 id="dk-look-h" tabindex="-1">Needs a look</h3><div class="tl-lead" id="dk-flags"></div><div id="dk-again"></div>' +
      '<ul class="look" id="dk-look">' + lookHTML(rows) + '</ul><p class="dk-muted" id="dk-look-note" role="status">' + esc(lookNote(l, t, null, rows, lead)) + '</p><p class="vh" id="dk-look-said" role="status">' + esc(lookSaid(l, lead)) + "</p></section>" +
      '<div class="ov-wks" id="dk-wks">' + weekCards(l, t, null, lead) + "</div></div>" +
      '<details class="ld-blk more"' + (t ? "" : " open") + '><summary>' + ic("next") + 'Week by week and more</summary><dl class="dk-facts">' + factsHTML(l) + '</dl><div id="dk-weeks">' + weeksHTML(null, l, t) + "</div></details>";
  }

  function scoresHTML(l) {
    var card = function (icon, title, v, note, wait) { return '<section class="ld-blk pr-c"><h3>' + ic(icon) + title + "</h3><p>" + (v == null ? '<span class="dk-muted">' + (wait ? "Score pending" : "No score yet") + "</span>" : '<b class="num">' + esc(v) + "</b> best score") + "</p>" + (wait && v != null ? '<p class="dk-muted">A newer score is pending</p>' : "") + (note ? '<p class="dk-muted">' + note + "</p>" : "") + "</section>"; };
    var weak = l.weakConcepts || [];
    return card("mic", "AI interview", l.interviewBest, !scored(l) ? "" : l.weeklyInterviewDone ? "This week’s is done" : "This week’s isn’t done yet", l.interviewPending === true) +
      card("sliders", "System design", l.sdBest, l.sdMastered ? "Mastered" : "") + card("scope", "Pair work", l.collabBest, "") +
      '<section class="ld-blk pr-c"><h3>Weak spots</h3><p>' + (weak.length ? weak.slice(0, 6).map(esc).join(", ") : '<span class="dk-muted">None open</span>') + "</p></section>";
  }
  function practiceHTML(l, hasLead) {
    return '<p class="pr-none" id="dk-none" hidden>' + esc(first(l)) + " hasn’t practiced or used AI yet. Scores and AI use show here once they start.</p>" +
      '<div class="pr-g">' + scoresHTML(l) + '</div><div id="dk-ai" tabindex="-1"></div>' + (hasLead ? '<div class="tl-box" id="dk-lead" tabindex="-1"></div>' : "");
  }

  function subHTML(l, p, acc) {
    var where = l.cohort === S.cohort && !acc.only ? "" : '<span class="ld-last">' + esc(!acc.only ? cohortWord(l.cohort) : (l.role === "trainer" ? "" : cohortWord(l.cohort) + ", ") + (ROLE_CHOICES.find(function (r) { return r[0] === l.role; }) || ["", ""])[1]) + "</span>";
    return (p ? '<span class="ld-pace" data-tone="' + p.tone + '">' + esc(p.w) + "</span>" : "") +
      (acc.only ? "" : '<span class="ld-last">' + (l.lastActive ? "Last active " + esc(lastWord(l.lastActive).toLowerCase()) : "No activity yet") + "</span>") + where;
  }
  function learnerHTML(l, p, tab, hasLead, acc) {
    acc = acc || { reset: false, rollback: l.role !== "trainer", only: !!l._loginOnly };
    var WORD = { overview: "Overview", work: "Client work", practice: "Practice and AI", access: "Access" };
    var keys = acc.only ? ["access"] : Object.keys(WORD), on = keys.indexOf(tab) > -1 ? tab : keys[0];
    function tabBtn(key) {
      return '<button type="button" role="tab" id="dk-tb-' + key + '" data-tab="' + key + '" aria-selected="' + (on === key) + '" aria-controls="dk-tab-' + key + '"' + (on === key ? "" : ' tabindex="-1"') + ">" + WORD[key] + "</button>";
    }
    function panel(key, html) {
      return '<div id="dk-tab-' + key + '" role="tabpanel" aria-labelledby="dk-tb-' + key + '" tabindex="0" class="ld-body"' + (on === key ? "" : " hidden") + ">" + html + "</div>";
    }
    var lsch = schedFor(l.cohort), lt = lsch ? todayDay(lsch) : 0;
    var FPm = root.FDETrainerFinalPR;
    var work = '<div id="dk-final">' + (FPm && FPm.loadingHTML ? FPm.loadingHTML() : '<p class="dk-muted">Loading their pull request…</p>') + "</div>";
    return '<div class="ld"><div class="ld-head"><div class="ld-who"><h2 id="dk-l-h">' + esc(l.name) + '</h2><p class="dk-sub">' + subHTML(l, p, acc) + '</p></div><div class="ld-acts">' +
      (acc.only ? "" : '<button type="button" class="btn btn-quiet" id="dk-rep-b" aria-expanded="false" aria-controls="dk-rep">Weekly report</button>') +
      '<button type="button" class="icon-btn" data-x aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div></div>' +
      (acc.only ? "" : '<section class="ld-blk rep" id="dk-rep" tabindex="-1" aria-label="Weekly report" hidden>' + reportHTML(undefined, l) + "</section>") +
      '<div class="tabs" role="tablist" aria-label="About ' + esc(l.name) + '">' + keys.map(tabBtn).join("") + "</div>" +
      (acc.only ? "" : panel("overview", overviewHTML(l, lsch, lt)) + panel("work", work) + panel("practice", practiceHTML(l, hasLead))) +
      panel("access", accessHTML(l, acc)) +
      '<div class="ld-foot"><p class="privacy">Chats stay private, except a flagged message. You see counts, scores and what they hand in.</p><p class="fp-by" data-fp-by></p></div></div>';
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
    var lsch, t, p, gone = false;
    function place() {
      var now = S.learners.find(function (x) { return x.id === id; });
      gone = !now && !l._loginOnly;
      if (gone) return;
      l = now || l; lsch = schedFor(l.cohort); t = lsch ? todayDay(lsch) : 0;
      p = lsch && t && !l._loginOnly && scored(l) ? pace(l, lsch, t) : null;
    }
    place();
    var d = dialog("dk-learner", "dk-l-h"), acc = accessFor(l);
    d.innerHTML = learnerHTML(l, p, tab, !!TL(), acc);
    // The row of tabs is the shared one (next/shell.css .tabrow).
    d.querySelector(".ld > .tabs").classList.add("tabrow");
    var frame = d.querySelector(".ld"), put = function (q, html) { putIn(frame, q, html); }, here = function () { return frame.isConnected !== false; };
    S.panel = null;
    d.querySelector("[data-x]").addEventListener("click", function () { hide(d); });
    var snapsLoaded = false, finalLoaded = false;
    var goWeek = 0;
    function onTab(k) {
      // The dialog keeps one size on every tab (next/trainer.css .dk-full); dk-pr only sizes the PR file viewer.
      d.classList.toggle("dk-pr", k === "work");
      if (k === "access" && acc.rollback && !snapsLoaded) { snapsLoaded = true; loadSnaps(frame, l); }
      if (k === "work" && (!finalLoaded || goWeek)) loadFinal();
      if (k === "work" && root.FDETrainerFinalPR && root.FDETrainerFinalPR.shown) root.FDETrainerFinalPR.shown(d.querySelector("#dk-final"));
    }
    // The PR review loads as soon as the learner opens, in the background (Charles, Dec 10: "When we go to
    // click client work, hopefully it's already loaded"). Its newest PR, into main first, is the backend's pick.
    function nextOn(id) {
      var ids = Array.prototype.map.call(d.ownerDocument.querySelectorAll("#ov-body .rname[data-open]"), function (b) { return b.getAttribute("data-open"); }), at = ids.indexOf(id);
      return at < 0 ? "" : ids[at + 1] || ids[at - 1];
    }
    function loadFinal() {
      if (acc.only || !root.FDETrainerFinalPR || !S.bridge || !S.bridge.api) return;
      finalLoaded = true;
      root.FDETrainerFinalPR.mount(d.querySelector("#dk-final"), l, S.bridge.api, t ? weekOf(t) : 0, goWeek || undefined, undefined, undefined, undefined, nextOn(l.id));
      goWeek = 0;
    }
    wireTabs(d, onTab);
    var repB = d.querySelector("#dk-rep-b"), rep = d.querySelector("#dk-rep");
    function report(on) { rep.hidden = !on; repB.setAttribute("aria-expanded", String(on)); }
    if (repB) repB.addEventListener("click", function () { report(rep.hidden); });
    frame.addEventListener("click", function (e) {
      if (!e.target || !e.target.closest) return;
      var retry = e.target.closest("[data-lead-again]");
      if (retry) { leadAgain(retry); return; }
      var b = e.target.closest("[data-go-pr]"), see = e.target.closest("[data-see]"), at = see && see.getAttribute("data-see");
      if (b) goWeek = Number(b.getAttribute("data-go-pr")) || 0;
      if (at === "report") { report(true); rep.focus(); return; }
      var tb = b ? d.querySelector("#dk-tb-work") : at ? d.querySelector("#dk-tb-" + (at === "lead" ? "practice" : at)) : null, lead = at === "lead" && d.querySelector("#dk-lead");
      if (!tb) return;
      tb.click(); // pick() calls onTab("work"), which draws that week
      (lead || tb).focus();
    });
    wireAccess(frame, l, acc, function () { if (here() && d.open) hide(d); });
    var eb = d.querySelector("[data-erase]");
    if (eb) eb.addEventListener("click", function () { S.lastFocus = null; hide(d); openErase(l); });
    d.classList.add("dk-wide", "dk-full");
    show(d);
    var h = d.querySelector("h2"); if (h) { h.tabIndex = -1; h.focus(); }
    var sel = d.querySelector('[role="tab"][aria-selected="true"]'); if (sel) onTab(sel.getAttribute("data-tab"));
    if (!finalLoaded) loadFinal();
    var week = t ? weekOf(t) : 0, lead = { is: TL() ? "loading" : "none" }, lent = null;
    function drawOverview() {
      var was = l.role;
      if (here()) place();
      if (!here() || gone) return;
      var rows = lookRows(l, lsch, t, ctx.prog, lead), none = frame.querySelector("#dk-none"), idle = startedOf(l, t ? wk(t) : 0, ctx.prog, lead) === "no";
      put(".ld-who .dk-sub", subHTML(l, p && p.w === "Not started" && !idle ? { w: "No lesson finished yet", tone: p.tone } : p, acc));
      put(".dk-facts", factsHTML(l)); put(".pr-g", scoresHTML(l));
      put("#dk-again", againHTML(rows, lead)); put("#dk-look", lookHTML(rows)); put("#dk-look-note", esc(lookNote(l, t, ctx.prog, rows, lead))); put("#dk-look-said", esc(lookSaid(l, lead)));
      put("#dk-wks", weekCards(l, t, ctx.prog, lead)); put("#dk-weeks", weeksHTML(ctx.prog, l, t, ctx.tix));
      if (more && more.open) loadTickets(l, ctx);
      if (none) none.hidden = !idle;
      if (l.role !== was) drawAI();
    }
    function leadAgain(b) {
      if (!lent || b.getAttribute("aria-disabled") === "true") return;
      b.setAttribute("aria-disabled", "true"); // disabled would drop focus
      lent.again().then(function () { b.removeAttribute("aria-disabled"); });
    }
    var more = frame.querySelector("details.more");
    var ctx = { prog: null, tix: {}, draw: function () { drawOverview(); drawAI(); }, weeks: function () { return Array.from(more.querySelectorAll("[data-go-pr]")).map(function (b) { return Number(b.getAttribute("data-go-pr")); }); } };
    if (more) more.addEventListener("toggle", function () {
      if (!more.open) return;
      Object.keys(ctx.tix).forEach(function (w) { if (ctx.tix[w] === "failed") delete ctx.tix[w]; });
      drawOverview();
    });
    function drawAI() {
      var AI = root.FDETrainerAI, box = frame.querySelector("#dk-ai");
      if (!AI || !box || !here()) return;
      var ai = ctx.prog ? (ctx.prog.fail ? { fail: ctx.prog.ai } : ctx.prog.ai || { metered: false }) : null;
      AI.renderPanel(box, ai, l, ctx.draw, drawOverview);
    }
    if (acc.only) return;
    S.panel = drawOverview;
    ctx.draw();
    loadProgress(l, ctx);
    loadReport(frame, l, false);
    if (root.FDETrainerAI) root.FDETrainerAI.load(false).then(ctx.draw);
    if (!TL()) return;
    lent = TL().renderLearner(frame.querySelector("#dk-lead"), l, S.bridge.api, { look: frame.querySelector("#dk-flags"), focus: focus || null, week: week, onChange: function (who) {
      leadChanged(who).then(drawOverview);
      var a = d.ownerDocument.activeElement, spot = frame.querySelector(frame.querySelector("#dk-tab-practice").hidden ? "#dk-look-h" : "#dk-lead");
      if (here() && (!a || a === d || a === d.ownerDocument.body || a.isConnected === false)) spot.focus();
    }, onFocus: function (item) {
      if (d.ownerDocument.activeElement === h) item.focus({ preventScroll: true });
    }, onData: function (now) {
      lead = now;
      drawOverview();
    } });
  }
  function putIn(frame, q, html) {
    var n = frame.querySelector(q);
    if (!n || n._was === html) return;
    var at = n.ownerDocument.activeElement, had = at && n.contains(at) ? at : null, same = function (x) {
      return x.tagName === had.tagName && x.textContent === had.textContent && x.getAttribute("data-go-pr") === had.getAttribute("data-go-pr");
    };
    var open = n._was == null ? null : Array.from(n.querySelectorAll("details")).map(function (x) { return x.open; });
    n.innerHTML = html; n._was = html;
    if (open) n.querySelectorAll("details").forEach(function (x, i) { if (i < open.length) x.open = open[i]; });
    if (had) (Array.from(n.querySelectorAll("a, button, summary")).find(same) || frame.querySelector("#dk-look-h")).focus({ preventScroll: true });
  }
  function ask(msg) { return typeof root.confirm === "function" ? root.confirm(msg) : false; }
  function failWord(res) { return (res && res.data && res.data.error) || (res && res.status) || "no answer"; }
  var UNSURE = "This couldn’t be confirmed, so it may have gone through. Check before you try again.";
  function safe(api) {
    var none = { ok: false, status: 0, data: null }, out = {};
    return function (path, opts) {
      var key = opts && opts.method === "POST" ? path + " " + opts.body : "", asked;
      if (key && out[key]) return out[key];
      try { asked = Promise.resolve(api(path, opts)); } catch (e) { asked = Promise.resolve(none); }
      asked = asked.then(function (r) { return r && (r.ok || r.data || r.status >= 300) ? r : none; }, function () { return none; });
      if (key) { out[key] = asked; asked.then(function () { delete out[key]; }); }
      return asked;
    };
  }
  function safeHide(bridge) {
    var out = {};
    return function (id, on) {
      var key = id + " " + on;
      if (!out[key]) out[key] = Promise.resolve(bridge.setHidden(id, on)).then(function (r) { return !r.ok && /^2\d\d$/.test(r.error) ? { ok: false, status: 0 } : r; }, function () { return { ok: false, status: 0 }; })
        .then(function (r) { delete out[key]; return r; });
      return out[key];
    };
  }
  function bridgeOf(bridge) {
    var mine = Object.create(bridge);
    if (bridge.api) mine.api = safe(bridge.api);
    if (bridge.setHidden) mine.setHidden = safeHide(bridge);
    return mine;
  }
  function taken(key, say) {
    if (S.saving[key]) say("The last change is still saving. Wait for it before you try again.");
    return S.saving[key];
  }
  function snapLabel(sn) {
    if (sn.kind === "before-rollback") return "Before a rollback on " + String(sn.at || "").slice(0, 16).replace("T", " ") + " UTC (undo)";
    var day = String(sn.snapshot || ""), at = new Date(day + "T12:00:00Z");
    return "End of " + (isNaN(at) ? day : at.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }));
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
      return "<li><b>" + esc(snapLabel(sn)) + '</b><span class="dk-muted num">' + plural(Number(sn.daysCompleted) || 0, "day", "days") + " done</span>" +
        '<button type="button" class="btn btn-outline btn-sm" data-snap="' + esc(sn.snapshot) + '">Roll back<span class="vh"> to ' + esc(snapLabel(sn).replace(/^E/, "e").replace(/^B/, "b")) + "</span></button></li>";
    }).join("");
    ul.querySelectorAll("[data-snap]").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!ask("Roll " + l.name + "'s reading progress back to this point? What they have now is saved first, so you can undo it from this list.")) return;
        var key = "rollback " + l.id, lock = function (on) { S.saving[key] = on; ul.querySelectorAll("[data-snap]").forEach(function (x) { x.disabled = on; }); };
        if (taken(key, function (t) { msg.textContent = t; })) return;
        lock(true);
        var r = await S.bridge.api("/trainer/learner/rollback", { method: "POST", body: JSON.stringify({ id: l.id, snapshot: b.getAttribute("data-snap") }) });
        lock(false);
        if (!r.ok) { msg.textContent = r.status === 0 ? UNSURE : "Could not roll back (" + failWord(r) + ")."; return; }
        await loadSnaps(d, l);
        msg.textContent = "Rolled back: " + r.data.from + " → " + r.data.to + " days done. It shows on their next page load.";
        if (S.bridge.reloadLearners) S.bridge.reloadLearners();
      });
    });
  }
  /* Removing an email asks in the page. A try with no clear answer is checked against the logins list before it can be sent again. */
  function wireMail(box, l, teller) {
    if (!box) return;
    var b = box.querySelector('[data-do="email"]'), q = box.querySelector(".dk-cf-ask"), yes = q.querySelector('[data-mail="yes"]'), no = q.querySelector('[data-mail="no"]'), say = teller(b), key = "email " + l.id;
    // The panel can be closed before an answer, so a result goes on the Logins tab too.
    function result(words, tab) { say(words); S.bridge.said(tab || l.name + "’s email: " + words); }
    function show(on) { q.hidden = !on; b.hidden = on; (on ? no : b).focus(); }
    function gone(words, tab) { q.hidden = true; b.hidden = true; box.querySelector("#dk-mail-is").textContent = "They sign in with their access code."; result(words, tab); box.querySelector("h3").focus(); }
    function lost() { delete S.mailUnsure[l.id]; var words = "The answer was lost, but the list shows no email for " + l.name + " now."; gone(words, words); }
    b.addEventListener("click", async function () {
      if (taken(key, say)) return;
      say("");
      if (S.mailUnsure[l.id]) {
        S.saving[key] = true; say("Checking the list…");
        var read = await S.bridge.reloadLogins();
        S.saving[key] = false;
        if (read && !S.bridge.emailOf(l.id)) return lost();
        if (!read) return result("The logins couldn’t be loaded, so nothing was sent. Try again in a moment.");
        say("");
      }
      box.querySelector("#dk-mail-q").textContent = (S.mailUnsure[l.id] ? "The last try couldn’t be confirmed, and the list still shows an email. " : "") + "Remove " + l.name + "’s email? Email sign-in stops for them at once, including any sign-in link already sent. Their access code keeps working. If you think their inbox was taken over, also use Issue new code, or Revoke to end every session.";
      show(true);
    });
    no.addEventListener("click", function () { if (!S.saving[key]) show(false); });
    q.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!S.saving[key]) show(false); } });
    yes.addEventListener("click", async function (e) {
      if (e.detail > 1 || taken(key, say)) return;
      S.saving[key] = true; say("Removing…");
      [yes, no].forEach(function (x) { x.setAttribute("aria-disabled", "true"); });
      var r = await S.bridge.api("/auth/set-email", { method: "POST", body: JSON.stringify({ id: l.id, email: "" }) });
      var no4 = r.status >= 400 && r.status < 500, read = await S.bridge.reloadLogins();
      S.saving[key] = false;
      [yes, no].forEach(function (x) { x.removeAttribute("aria-disabled"); });
      if (r.ok) { delete S.mailUnsure[l.id]; return gone("Email removed.", l.name + "’s email was removed."); }
      if (!no4 && read && !S.bridge.emailOf(l.id)) return lost();
      show(false);
      if (no4) return result(r.status === 403 ? "Your trainer session has expired. Sign in again. Nothing changed." : "Could not remove the email (" + failWord(r) + "). Nothing changed.");
      S.mailUnsure[l.id] = true;
      result("This couldn’t be confirmed, so the email may be removed. " + (read ? "The list still shows it, and can take a minute to catch up." : "The list couldn’t be loaded either.") + " Press Remove email to check again.");
    });
  }
  function wireAccess(d, l, acc, shut) {
    var teller = function (b) { return function (t) { b.closest(".ac").querySelector(".ac-msg").textContent = t; }; };
    var re = d.querySelector('[data-do="reissue"]');
    if (re) re.addEventListener("click", async function () {
      var say = teller(re); say("");
      if (!ask("Issue a new code for " + l.name + "? The old code stops working and its sessions end. Their reading progress, interview and system-design history carry over.")) return;
      re.disabled = true;
      var r = await S.bridge.api("/auth/reset", { method: "POST", body: JSON.stringify({ id: l.id }) });
      re.disabled = false;
      if (!r.ok) { say(r.status === 0 ? UNSURE : "Could not issue a new code (" + failWord(r) + ")."); return; }
      var co = d.querySelector("#dk-code-out");
      co.innerHTML = "New code for " + esc(l.name) + ': <b class="dk-code">' + esc(r.data.code) + "</b>. Share it now; it won’t be shown again.";
      co.hidden = false;
      if (S.bridge.reloadLogins) S.bridge.reloadLogins();
    });
    var rs = d.querySelector("#dk-role"), rb = d.querySelector('[data-do="role"]');
    if (rs && rb) {
      rs.addEventListener("change", function () { rb.disabled = rs.value === rs.getAttribute("data-was"); });
      rb.addEventListener("click", async function () {
        var say = teller(rb), to = rs.value, name = (ROLE_CHOICES.find(function (r) { return r[0] === to; }) || [to, to])[1];
        if (to === rs.getAttribute("data-was")) return;
        if (!ask("Make " + l.name + " a " + name + "? " + ROLE_EFFECT[to] + " Their code stays the same and everything saved under their login stays. They’re signed out and sign in again with the same code.")) { rs.value = rs.getAttribute("data-was"); rb.disabled = true; return; }
        var key = "role " + l.id;
        if (taken(key, say)) return;
        S.saving[key] = true; rb.disabled = true; rs.disabled = true; say("Saving…");
        var r = await S.bridge.api("/trainer/login/role", { method: "POST", body: JSON.stringify({ id: l.id, role: to }) });
        S.saving[key] = rs.disabled = false;
        if (!r.ok) { rb.disabled = false; say(r.status === 0 ? UNSURE : "Could not change the role (" + failWord(r) + ")."); return; }
        rs.setAttribute("data-was", to);
        say("Now " + name + ". Same code; they sign in again.");
        if (S.bridge.reloadLogins) S.bridge.reloadLogins();
        if (S.bridge.reloadLearners) S.bridge.reloadLearners();
      });
    }
    wireMail(d.querySelector("#dk-mail"), l, teller);
    var rv = d.querySelector('[data-do="revoke"]');
    if (rv) rv.addEventListener("click", async function () {
      var say = teller(rv);
      if (!ask("Revoke " + l.name + "? They are signed out everywhere and their code stops working. You can restore them from Revoked on the Logins tab.")) return;
      rv.disabled = true;
      var r = await S.bridge.api("/auth/revoke", { method: "POST", body: JSON.stringify({ id: l.id }) });
      rv.disabled = false;
      if (!r.ok) { say(r.status === 0 ? UNSURE : "Could not revoke (" + failWord(r) + ")."); return; }
      shut();
      if (S.bridge.reloadLogins) S.bridge.reloadLogins();
      if (S.bridge.reloadLearners) S.bridge.reloadLearners();
    });
    var hd = d.querySelector('[data-do="hide"]');
    if (hd) hd.addEventListener("click", async function () {
      var say = teller(hd), hiding = hd.getAttribute("data-hidden") !== "1";
      hd.disabled = true;
      var r = S.bridge.setHidden ? await S.bridge.setHidden(l.id, hiding) : { ok: false, error: "unavailable" };
      hd.disabled = false;
      if (!r.ok) { say(r.status === 0 ? UNSURE : "Could not " + (hiding ? "hide" : "unhide") + " them (" + (r.error || "error") + ")."); return; }
      hd.setAttribute("data-hidden", hiding ? "1" : "0");
      hd.textContent = hideWord(hiding);
      say(hiding ? "Hidden. Tick Show hidden learners on the roster to see them." : "Back on the desk.");
    });
  }
  /* After a trainer acts on a lead: refresh the markers, and once no scope change
     is left open for that learner, mark their scope-change bell items read. */
  async function leadChanged(id) {
    await refreshLead(true);
    if (S.lead && S.lead.changesOn && !leadOf(id).changes.length && leadOf(id).markers.length) {
      await TL().clearMarkers(S.bridge.api, S.lead, id);
      await refreshLead(true);
    }
  }
  async function refreshLead(force) {
    if (!TL() || !S.bridge || !S.bridge.api) return;
    if (!force && Date.now() - S.leadAt < 60000) return;
    S.leadAt = Date.now(); S.leadWait = true;
    var seq = ++S.leadSeq, was = S.lead, now;
    try { now = await TL().summary(S.bridge.api); } catch (e) { now = { changesOn: false, escalationsOn: false, changes: [], escalations: [], markers: [] }; }
    if (seq !== S.leadSeq) return;
    // A read that failed this time keeps the flags it found last time.
    if (was && now.changesOn === false) { now.changes = was.changes; now.changesAt = was.changesAt; }
    if (was && now.escalationsOn === false) { now.escalations = was.escalations; now.escalationsAt = was.escalationsAt; }
    S.lead = now; S.leadWait = false;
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
  /* The dialog has (.dlg-in, "Stored now", the typed phrase,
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
      var res = await S.bridge.api("/trainer/learner/erase", { method: "POST", body: JSON.stringify({ id: l.id, confirmId: conf.confirmId, typed: input.value }) });
      if (res.status === 0) { err.textContent = UNSURE; btn.disabled = false; return; }
      if (!res.ok) { err.textContent = res.status === 400 || res.status === 409 ? "That confirmation expired. Close this and start again." : "Couldn’t delete. Nothing was removed."; return; }
      S.learners = S.learners.filter(function (x) { return x.id !== l.id; });
      close(); render();
      if (S.bridge.reloadLearners) S.bridge.reloadLearners();
      if (S.bridge.reloadLogins) S.bridge.reloadLogins();
    });
    show(d); input.focus();
    var r = await S.bridge.api("/trainer/learner/erase", { method: "POST", body: JSON.stringify({ id: l.id }) });
    if (!r.ok) { what.textContent = r.status === 403 ? "You can only delete learners in cohorts you train." : "Couldn’t check their data. Nothing changed."; return; }
    conf = r.data;
    what.textContent = "Stored now: " + eraseSummary(conf.plan || {});
    d.querySelector("#dk-e-phrase").textContent = conf.phrase;
    input.disabled = false; input.focus();
    ready();
    timer = setInterval(ready, 250);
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
  // withZoom: an unconfirmed save carried the link, so c.zoom may be out of date and it goes again.
  function scheduleBody(c, start, holidays, zoom, withZoom) {
    var body = { cohort: c.slug, holidays: holidays };
    if (start) body.start = start;
    var z = String(zoom == null ? "" : zoom).trim();
    if (withZoom || z !== String(c.zoom || "")) body.zoom = z;
    return body;
  }

  /* ---- cohort setup (trainer-cohort.js draws it) ---- */
  function aboutCohort(c) {
    var n = S.bridge.people ? S.bridge.people(c.slug) : null;
    return (c.label || c.slug) + (n == null ? "" : ", " + plural(n, "learner", "learners"));
  }
  function cohortSaved(slug, body, got) {
    var c = S.cohorts.find(function (x) { return x.slug === slug; });
    if (c && got) Object.assign(c, got); else if (c) { c.start = body.start || c.start; c.holidays = body.holidays; if ("zoom" in body) c.zoom = body.zoom; if ("shiftedDays" in body) c.shiftedDays = body.shiftedDays; if ("events" in body) c.events = body.events; if ("classTimes" in body) c.classTimes = body.classTimes; if ("classChanges" in body) c.classChanges = body.classChanges; }
    render();
    say(cohortWord(slug) + " saved.");
    if (S.bridge.reloadCohorts) S.bridge.reloadCohorts();
  }
  /* o.slug: the cohort, or none for a new one. o.closed runs instead of the usual focus return, with what to say about
     new cohorts that were never confirmed. o.saved gets the cohort's name. */
  function openSetup(o) {
    var c = o.slug ? S.cohorts.find(function (x) { return x.slug === o.slug; }) : null;
    if (o.slug && !c) return;
    S.lastFocus = o.from || document.activeElement; S.lastId = null;
    root.FDETrainerCohort.open({
      api: S.bridge.api, today: S.today, ISO: ISO, iso: iso, parse: parse, fmt: fmt, esc: esc, schedule: schedule, dayName: dayName, dueOn: dueOn,
      zoomOk: zoomOk, body: scheduleBody, UNSURE: UNSURE, about: aboutCohort, cohorts: function () { return S.cohorts; },
      recheck: function () { return S.bridge.reloadCohorts(); }, added: function (rec) { S.bridge.cohortAdded(rec); }, saved: function (c, body, got) { cohortSaved(c.slug, body, got); if (o.saved) o.saved(c.label || c.slug); },
      dialog: dialog, hide: hide, show: function (d) { d._closed = o.closed ? function () { o.closed(root.FDETrainerCohort.unconfirmed(S.cohorts)); } : null; show(d); }
    }, { c: c, added: o.added });
  }

  root.FDETrainerDesk = {
    mount: function (el, bridge) { S.el = el; S.bridge = bridgeOf(bridge); S.pending = readDeepLink(); if (root.FDETrainerAI) root.FDETrainerAI.use(S.bridge.api); root.FDETrainerUI.bindPager(el, ".dk-nd ul", function (step) { S.needPage += step; drawNeeds(el.querySelector(".dk-nd")); }); if (root.addEventListener) root.addEventListener("resize", refit); render(); refreshLead(true); },
    /* The bar's cohort: a slug, "__all" or "UAT". The roster and the AI use card follow it. */
    cohort: function () { return S.cohort || ALL; },
    /* Draws again with no request. */
    redraw: function (load) { if (load) S.load = load; render(); },
    update: function (data) {
      if (data.learners) S.learners = data.learners;
      if (data.cohorts) S.cohorts = data.cohorts;
      if ("counts" in data) S.counts = data.counts || null;
      if (data.today && ISO.test(data.today)) S.today = data.today;
      if (data.load) S.load = data.load;
      S.why = data.why || ""; S.noCohorts = !!data.noCohorts;
      refreshLead(false);
      render();
      openPending();
    },
    /* The selected cohort's class day today (1 to 50), or 0 for "All cohorts", UAT or no start date. */
    classDay: function (slug) { var sch = slug ? schedFor(slug) : S.cohort && S.cohort !== ALL ? sched() : null; return sch ? todayDay(sch) : 0; },
    openLearner: openLearner,
    openErase: openErase,
    setup: openSetup,
    rosterInfo: rosterInfo,
    // What the reports read (trainer-report.js), so they use the desk's rows, dates and words. No slug: no one cohort is picked.
    report: {
      now: function () {
        var c = S.cohort === ALL || S.cohort === UAT ? null : cohortRec(), sch = c ? schedOf(c) : null, g = c ? groups()[0] : null;
        var t = sch ? todayDay(sch) : 0;
        return { slug: c ? c.slug : "", name: c ? c.label || c.slug : "", rec: c, sch: sch, day: t, prDue: t ? dueOn(cohortWord(c.slug) + " " + c.slug, sch[t - 1]) : "", prRead: function (w) { return prRead({ cohort: c.slug }, w); },
          today: S.today, learners: g ? g.ls : [], hidden: g ? g.hid.map(function (l) { return l.id; }) : [], load: S.load, why: S.why || "" };
      },
      api: function (path) { return S.bridge.api(path); },
      again: function () { S.bridge.again(); },
      prOf: prOf, signoffWord: signoffWord
    },
    _test: { needOf: needOf, defaultCohort: defaultCohort, hasUat: hasUat, PICK_KEY: PICK_KEY, reportHTML: reportHTML, accessHTML: accessHTML, groups: groups, undatedHTML: undatedHTML, render: render, schedule: schedule, schedOf: schedOf, pace: pace, todayDay: todayDay, sectionOf: sectionOf, state: S, reasons: reasons, focusOf: focusOf, zoomOk: zoomOk, scheduleBody: scheduleBody, learnerHTML: learnerHTML, accessFor: accessFor, returnTo: returnTo, rosterInfo: rosterInfo, ticksHTML: ticksHTML, paceDay: paceDay, chip: chip, boardHTML: boardHTML, weeksHTML: weeksHTML }
  };
})(typeof window !== "undefined" ? window : globalThis);
