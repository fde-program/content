/* The cohort report and the one-learner report on the trainer desk (next/trainer-report.css draws them).
   They use the roster the desk already has and the learner panel's own reads, four at a time at most.
   Nothing here writes to the service or to the browser's storage. */
(function (root) {
  "use strict";
  var AT_ONCE = 4, FRESH = 60000, PER_WEEK = 5, WEEKS = 10, TOTAL = PER_WEEK * WEEKS;
  /* on: "" when closed, "class", or a learner's id. notes: what was typed here; kept: what a downloaded report holds.
     seen: learners opened here, as last drawn, so one who leaves the roster keeps their page.
     back and at: where the Roster and the cohort report were scrolled to when they were left.
     to: where a step back is heading, or null. want: the report to show again once the roster is in. */
  var S = { el: null, btn: null, panel: null, on: "", slug: "", got: {}, q: [], run: 0, notes: {}, kept: {}, seen: {}, back: 0, at: null, drawn: {}, to: null, want: null, hash: "", waits: false };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function desk() { return root.FDETrainerDesk; }
  function known(v) { return typeof v === "number" && isFinite(v); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function sum(list) { return list.reduce(function (a, b) { return a + b; }, 0); }
  function range(n) { return Array.from({ length: n }, function (_, i) { return i + 1; }); }
  function andWords(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  function upper(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function weeksWord(list) {
    var run = list.length > 2 && list[list.length - 1] - list[0] === list.length - 1;
    return (list.length === 1 ? "week " : "weeks ") + (run ? list[0] + " to " + list[list.length - 1] : andWords(list));
  }
  function usd(n) { return n > 0 && n < 0.01 ? "under $0.01" : "$" + n.toFixed(2); }
  function dollars(n) { return n > 0 && n < 1 ? "<$1" : "$" + Math.round(n); }
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  function day(s, year) {
    if (!ISO.test(String(s || ""))) return "";
    var p = s.split("-"), o = { month: "short", day: "numeric" };
    if (year) o.year = "numeric";
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-US", o);
  }
  function weekday(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-US", { weekday: "long" }); }
  var ICON = {
    back: '<path d="M9 5 4.5 9.5 9 14"/><path d="M4.5 9.5h9a5 5 0 0 1 0 10H11"/>',
    merged: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', open: '<circle cx="12" cy="12" r="7"/>', closed: '<path d="m7 7 10 10M17 7 7 17"/>'
  };
  function icon(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + "</svg>"; }
  var WAIT = '<span class="bone"></span><span class="vh">Loading</span>', UNKNOWN = "Not known", FAILED = "Couldn’t load";

  /* ---- the reads ---- */
  var PATH = { p: "/trainer/learner/progress?id=", r: "/trainer/report?id=" };
  function ask(kind, id, first) {
    var key = kind + id;
    if (S.got[key]) return;
    var at = S.q.indexOf(key);
    if (at > -1) { if (!first) return; S.q.splice(at, 1); }
    if (first) S.q.unshift(key); else S.q.push(key);
  }
  function pump() {
    while (S.run < AT_ONCE && S.q.length) send(S.q.shift());
  }
  function send(key) {
    var kind = key[0], id = key.slice(1);
    S.run++; S.got[key] = { is: "wait" };
    desk().report.api(PATH[kind] + encodeURIComponent(id)).then(function (r) {
      var d = r && r.ok && r.data, ok = kind === "p" ? d && Array.isArray(d.weeks) : d;
      S.got[key] = ok ? { is: "ok", at: Date.now(), data: d } : { is: "failed", status: r && r.status };
      S.run--; pump(); draw();
    });
  }
  // Read again: what failed, and with old, what was read over a minute ago. With an id, that learner's reads only.
  function forget(old, id) {
    Object.keys(S.got).forEach(function (k) {
      var g = S.got[k];
      if ((!id || k.slice(1) === id) && (g.is === "failed" || (old && g.is === "ok" && Date.now() - g.at > FRESH))) delete S.got[k];
    });
  }
  function got(kind, id) { return S.got[kind + id] || { is: "wait" }; }

  /* ---- the class's dates ----
     due: how many days are due by today. prDue: when this week's pull request is due. weekEnd: this week's last class day.
     A record that keeps how its days off are made up holds its end date (makeup-days.js); any other uses the desk's dates. */
  function calendar(f) {
    var none = { start: "", end: "", due: 0, cur: 0, prDue: "", weekEnd: "" }, MU = root.FDEMakeUp, rec = f.rec;
    if (!f.sch) return none;
    if (!MU || !Array.isArray(rec.shiftedDays)) {
      var cur = Math.ceil(f.day / PER_WEEK);
      return { start: f.sch[0], end: f.sch[f.sch.length - 1], due: f.day, cur: cur, prDue: f.prDue, weekEnd: f.sch[cur * PER_WEEK - 1] || "" };
    }
    var p = MU.plan(rec.start, Array.isArray(rec.holidays) ? rec.holidays : [], rec.shiftedDays, MU.RULES.ltm);
    var today = p.days.filter(function (d) { return d <= f.today; }).pop(), due = 0;
    // The last week holds no lessons, so its days count one by one up to the final delivery.
    if (f.today >= p.last) due = TOTAL;
    else if (today) due = p.on[today].length ? p.on[today][p.on[today].length - 1] : TOTAL - PER_WEEK + p.weeks[WEEKS].days.indexOf(today) + 1;
    var w = Math.ceil(due / PER_WEEK), week = p.weeks[w];
    return { start: p.first, end: p.last, due: due, cur: w, prDue: week ? week.pr : "", weekEnd: (week && week.days[week.days.length - 1]) || "" };
  }

  /* ---- the numbers ----
     One rule for all of them: null is a number nobody gave us. It is shown as Not known, never as none or 0, and stays
     out of every total and average. */
  // Days finished in each week. The weeks are null when a missed day can't be placed, never a guess.
  function daysOf(l, weeks) {
    var far = l.furthestDay || 0, total = l.daysCompleted, missed = {}, gaps = far - total;
    if (!known(total)) return { total: null, by: null };
    if (gaps) {
      (Array.isArray(l.daysOpened) ? l.daysOpened : []).forEach(function (id) {
        var m = /^w(\d{2})d([1-5])$/.exec(String(id)), d = m ? (+m[1] - 1) * PER_WEEK + +m[2] : 0;
        if (d && d <= far) missed[d] = true;
      });
      if (Object.keys(missed).length !== gaps) return { total: total, by: null };
    }
    return { total: total, by: range(weeks).map(function (w) {
      return range(PER_WEEK).filter(function (i) { var d = (w - 1) * PER_WEEK + i; return d <= far && !missed[d]; }).length;
    }) };
  }
  // wait: a newer interview is still being graded, so its overall score isn't in yet.
  function score(v, wait) { return v === null ? { none: true, wait: wait, w: wait ? "Score pending" : "No score yet" } : known(v) ? { n: v, wait: wait, w: String(v) } : { w: UNKNOWN }; }
  function noneYet(l) { return l.iv.none && !l.iv.wait && l.sd.none; }
  function weakOf(l) {
    var seen = {};
    if (!Array.isArray(l.weakConcepts)) return null;
    return l.weakConcepts.map(function (x) { return String(x == null ? "" : x).trim(); }).filter(function (x) { var k = x.toLowerCase(), had = seen[k]; seen[k] = true; return x && !had; });
  }
  function lastOf(l) {
    var v = l.lastActive, at;
    if (v === null || v === "") return "No visit yet";
    if (typeof v !== "string") return UNKNOWN;
    at = ISO.test(v) ? null : new Date(v);
    return day(v) || (isNaN(at) ? UNKNOWN : at.toLocaleDateString("en-US", { month: "short", day: "numeric" }));
  }
  var PR = { merged: "Merged", open: "Open", closed: "Closed, not merged", unknown: UNKNOWN, failed: FAILED };
  // soon: this week's isn't due yet, and isn't merged, so it isn't counted.
  function prAt(l, w, c, prog, row) {
    var early = w === c.cur && !c.ended && (!c.prDue || c.today < c.prDue), soon = function (o) { o.soon = early && o.s !== "merged"; return o; };
    if (c.lost.indexOf(w) > -1) return { s: "failed", w: FAILED };
    var pr = desk().report.prOf(l, w, c.deskWeek, prog);
    if (pr.state === "loading" || pr.state === "failed") return { s: pr.state, w: PR.failed };
    if (pr.state === "none" || (pr.state === "missing" && !pr.words && !(row && "pr" in row))) return soon({ s: "unknown", w: UNKNOWN });
    if (pr.state === "missing") {
      var not = early ? (c.prDue ? "Due " + weekday(c.prDue) : "Not due yet") : pr.words ? "No dev to main PR" : "Not in";
      return soon({ s: "missing", w: pr.words ? not + pr.words.replace(/^[^,]*/, "") : not });
    }
    return soon({ s: pr.state, w: PR[pr.state] || UNKNOWN });
  }
  // Adds up pull requests for one learner's weeks, or everyone's.
  function prSum(prs) {
    var n = function (f) { return prs.filter(f).length; }, soon = n(function (p) { return p.soon; });
    var lost = n(function (p) { return p.s === "unknown" && !p.soon; }), failed = n(function (p) { return p.s === "failed"; });
    return { merged: n(function (p) { return p.s === "merged"; }), of: prs.length - soon - lost - failed, soon: soon, lost: lost, failed: failed };
  }
  function learnerOf(l, c) {
    var read = got("p", l.id), ok = read.is === "ok", prog = ok ? read.data : read.is === "failed" ? { fail: true } : null, metered = ok && !(prog.ai && prog.ai.metered === false);
    var rows = range(c.cur).map(function (w) {
      var row = ok ? prog.weeks.find(function (x) { return x && x.week === w; }) || null : null, t = row && row.tickets, ai = row && row.ai;
      return { w: w, pr: prAt(l, w, c, prog, row), t: t && known(t.total) && known(t.done) ? { done: t.done, total: t.total } : null,
        so: !row || row.signoff === undefined ? null : row.signoff ? desk().report.signoffWord(row.signoff) || null : "Not yet", ai: metered && ai && known(ai.usd) ? ai.usd : null };
    });
    var tk = rows.filter(function (r) { return r.t; }), ai = rows.filter(function (r) { return r.ai != null; });
    return { id: l.id, name: String(l.name || "").trim().replace(/\s+/g, " ") || "No name", days: daysOf(l, c.weeks), last: lastOf(l),
      iv: score(l.interviewBest, l.interviewPending === true), sd: score(l.sdBest), pair: score(l.collabBest), weak: weakOf(l), rows: rows,
      is: ok && rows.some(function (r) { return r.pr.s === "loading"; }) ? "wait" : read.is, status: read.status, pr: prSum(rows.map(function (r) { return r.pr; })),
      tk: { done: sum(tk.map(function (r) { return r.t.done; })), total: sum(tk.map(function (r) { return r.t.total; })), lost: rows.length - tk.length },
      ai: ai.length ? sum(ai.map(function (r) { return r.ai; })) : null, aiLost: rows.length - ai.length };
  }
  function model() {
    var f = desk().report.now(), c = calendar(f), far = f.learners.map(function (l) { return Math.ceil((l.furthestDay || 0) / PER_WEEK); });
    c.slug = f.slug; c.name = f.name; c.load = f.load; c.why = f.why; c.hidden = f.hidden; c.today = f.today;
    c.deskWeek = Math.ceil(f.day / PER_WEEK);
    c.ended = !!c.end && f.today > c.end;
    c.weeks = Math.min(WEEKS, Math.max.apply(null, [1, c.cur].concat(far)));
    c.lost = range(c.cur).filter(function (w) { return f.prRead(w) === "failed"; });
    c.anyPr = range(c.cur).filter(function (w) { return f.prRead(w) === "none"; });
    c.raw = f.learners;
    c.ls = f.learners.map(function (l) { return learnerOf(l, c); });
    // Two people with one name are numbered in the order of their logins, which never changes.
    var same = {}, firsts = {};
    c.ls.forEach(function (l) { var k = l.name.toLowerCase(); (same[k] = same[k] || []).push(l); });
    Object.keys(same).forEach(function (k) {
      if (same[k].length > 1) same[k].sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (l, i) { l.name += " " + (i + 1); });
    });
    c.ls.sort(function (a, b) { return a.name.localeCompare(b.name); });
    c.ls.forEach(function (l) { var k; l.first = l.name.split(" ")[0]; k = l.first.toLowerCase(); firsts[k] = (firsts[k] || 0) + 1; });
    c.ls.forEach(function (l) { l.short = firsts[l.first.toLowerCase()] > 1 ? l.name : l.first; });
    return c;
  }
  // One learner. After they leave the roster it's what this page last showed.
  function find(c, id) {
    var l = c.ls.find(function (x) { return x.id === id; }), was = S.seen[id];
    if (l) { S.seen[id] = { slug: c.slug, l: l, raw: c.raw.find(function (x) { return x.id === id; }) }; return l; }
    if (!was || was.slug !== c.slug) return null;
    l = was.l.is === "ok" ? was.l : Object.assign(learnerOf(was.raw, c), { name: was.l.name, first: was.l.first, short: was.l.short });
    was.l = l;
    return Object.assign({}, l, { gone: c.load !== "ready" ? "" : c.hidden.indexOf(id) > -1 ? "Hidden from the desk now." : "No longer in this cohort." });
  }

  /* ---- words both reports use ---- */
  function datesWord(c) {
    if (!c.start) return "no start date yet";
    return day(c.start, c.start.slice(0, 4) !== c.end.slice(0, 4)) + " to " + day(c.end, true);
  }
  function whereWord(c) { return !c.start || c.ended ? "" : !c.due ? "Not started yet. " : "Week " + c.cur + " of " + WEEKS + " so far. "; }
  function classSub(c) {
    return c.name + ", " + datesWord(c) + ". " + whereWord(c) + (c.ls.length ? plural(c.ls.length, "learner", "learners") + "." : "") + (c.hidden.length ? " " + plural(c.hidden.length, "hidden learner is", "hidden learners are") + " left out." : "");
  }
  function lastWord(l) { return l.last === "No visit yet" ? "No visit yet." : l.last === UNKNOWN ? "Last visit not known." : "Last visit " + l.last + "."; }
  function oneSub(c, l) { return c.name + ", " + datesWord(c) + ". " + whereWord(c) + lastWord(l) + (l.gone ? " " + l.gone : ""); }
  function spanWord(c) { return c.cur > 1 ? (c.cur === WEEKS ? "All " + WEEKS + " weeks" : "Weeks 1 to " + c.cur) : c.cur ? "Week 1" : ""; }
  function tile(color, value, label) { return '<div data-c="' + color + '"><dt>' + label + "</dt><dd>" + value + "</dd></div>"; }
  function tiles(list) { return '<dl class="rp-kp">' + list.join("") + "</dl>"; }
  function card(cls, title, side, body) { return '<section class="rp-card ' + cls + '"><div class="rp-t"><h3>' + title + "</h3>" + (side ? "<p>" + side + "</p>" : "") + "</div>" + body + "</section>"; }
  function none(words) { return '<p class="rp-none">' + words + "</p>"; }
  function foot(words) { return words ? '<p class="rp-foot">' + esc(words) + "</p>" : ""; }
  function dueWord(c, n) { return n && c.due && c.due < TOTAL ? ", " + c.due * n + " due so far" : ""; }
  function daysWord(l) { return l.days.total == null ? UNKNOWN : l.days.total + " of " + TOTAL; }
  function shortOf(c, l) {
    if (l.days.total == null || !c.start) return UNKNOWN;
    if (!c.due) return "None due yet";
    var n = Math.max(0, c.due - l.days.total);
    return n ? plural(n, "day", "days") + " short" : "None short";
  }
  function prCount(pr) { return pr.of ? pr.merged + " of " + pr.of : pr.failed ? FAILED : pr.lost ? UNKNOWN : "None due yet"; }
  function prMore(pr) { return (pr.of || pr.failed || pr.lost) && pr.soon ? ", " + pr.soon + " not due yet" : ""; }
  function prLost(pr) { return pr.of && pr.lost ? ", " + pr.lost + " not known" : ""; }
  function prLabel(c, pr) { return "pull requests merged" + prMore(pr) + prLost(pr) + (pr.of && pr.failed ? ", without " + weeksWord(c.lost) : ""); }
  function off(l, v) { return l.is === "wait" ? WAIT : l.is === "failed" ? FAILED : v; }
  function prWord(l) { return off(l, prCount(l.pr) + prMore(l.pr) + prLost(l.pr) + (l.pr.of && l.pr.failed ? ", " + plural(l.pr.failed, "week", "weeks") + " couldn’t load" : "")); }
  function lostWeeks(n) { return n ? ", " + plural(n, "week", "weeks") + " not known" : ""; }
  function ticketWord(l) { return off(l, l.tk.total ? l.tk.done + " of " + l.tk.total + lostWeeks(l.tk.lost) : l.tk.lost ? UNKNOWN : "None yet"); }
  function aiWord(l) { return off(l, !l.rows.length ? "No weeks yet" : l.ai == null ? UNKNOWN : usd(l.ai) + lostWeeks(l.aiLost)); }
  function pairWord(a, b, both, one, two) {
    if (a.none && a.wait) return b.none ? [a.w, one] : [a.w + " and " + b.w, both];
    if (a.n == null && b.n == null) return [a.none && b.none ? "No scores yet" : UNKNOWN, both];
    return a.none ? [b.w, two] : b.none ? [a.w, one] : [a.w + " and " + b.w, both];
  }
  function average(ls, k) {
    var v = ls.map(function (l) { return l[k].n; }).filter(known);
    return v.length ? { n: v.length, w: String(Math.round(sum(v) / v.length)) } : { none: ls.every(function (l) { return l[k].none; }), w: UNKNOWN };
  }
  // How many people an average covers, when that isn't everyone.
  function coverWord(a, b, n) {
    var of = [a.n, b.n].filter(known);
    if (of.every(function (x) { return x === n; })) return "";
    return ", for " + (of[0] === of[of.length - 1] ? of[0] : of.join(" and ")) + " of " + plural(n, "learner", "learners");
  }
  function anyPrWord(c) {
    if (!c.anyPr.length) return "";
    return "For " + weeksWord(c.anyPr) + ", any pull request into main counts, not only dev to main.";
  }
  function keepLine() { return foot("Scores are each person’s best, out of 100. AI use is spend only, never what anyone typed. Once you download a report, the site can’t delete that copy. Keep it somewhere private."); }
  // A score outside 0 to 100 keeps its number and gets no bar.
  function bar(color, s, label) {
    var on = s.n != null && s.n >= 0 && s.n <= 100;
    return '<div class="rp-bar" data-c="' + color + '">' + (on ? '<i style="--p:' + s.n / 100 + '"></i>' : "") + '<b><span class="vh">' + label + ": </span>" + esc(s.w) + "</b></div>";
  }
  // list: { w, n, t }. n null: no bar, so it can't be read as 0.
  function barsHTML(list, few) {
    var top = Math.max.apply(null, list.map(function (r) { return r.n || 0; })) || 1;
    return '<ol class="rp-bars"' + (few ? " data-few" : list.length > 5 ? " data-many" : "") + ">" + list.map(function (r) {
      return "<li><b>" + r.t + "</b>" + (r.n == null ? "" : '<i style="--p:' + r.n / top + '"></i>') + '<span><span class="vh">Week </span>' + r.w + "</span></li>";
    }).join("") + "</ol>";
  }
  function title(w) { var x = (Array.isArray(root.WEEKS) ? root.WEEKS : []).find(function (y) { return y && y.w === w; }); return x && x.title ? String(x.title) : ""; }

  /* ---- what is old, partial or failed: the same sentences on screen and in both files ---- */
  function expired(c, l) {
    var reads = l ? [got("p", l.id), got("r", l.id)] : c.ls.map(function (x) { return got("p", x.id); });
    return reads.some(function (r) { return r.status === 401; }) || (reads.length > 0 && reads.every(function (r) { return r.status === 403; }));
  }
  function warnings(c, l) {
    var out = [], bad = (l ? [l] : c.ls).filter(function (x) { return x.is === "failed"; });
    if (c.load === "error") out.push("The newest roster couldn’t be loaded, so days and scores are from the read before.");
    if (bad.length) out.push(l ? "Their pull requests, tickets and AI spend couldn’t be loaded." : "Pull requests, tickets and AI spend couldn’t be loaded for " + (bad.length === c.ls.length ? "anyone" : andWords(bad.map(function (x) { return x.short; }))) + ".");
    if (c.lost.length) out.push("Pull requests for " + weeksWord(c.lost) + " couldn’t be loaded, so they’re left out of the total.");
    if (out.length && expired(c, l)) out.push("Your trainer session has expired. Sign in again.");
    return out;
  }
  function warnHTML(c, l, file) {
    var list = warnings(c, l);
    return list.length ? '<div class="rp-fail"><div>' + list.map(function (w) { return "<p>" + esc(w) + "</p>"; }).join("") + "</div>" + (file || expired(c, l) ? "" : '<button type="button" class="btn" data-rp-again>Try again</button>') + "</div>" : "";
  }

  /* ---- the cohort report. file: the copy to download, with no buttons in it ---- */
  function nameHTML(l, file) {
    var last = l.name.slice(l.first.length), words = "<b>" + esc(l.first) + "</b>" + (last ? "<span" + (l.short === l.name ? "" : ' class="rp-last"') + ">" + esc(last) + "</span>" : "");
    return file ? '<span class="rp-name">' + words + "</span>" : '<button type="button" class="rp-name" data-rp-one="' + esc(l.id) + '">' + words + "</button>";
  }
  function gridHTML(c, file) {
    var running = c.cur && c.today <= c.weekEnd ? " Week " + c.cur + " is still running." : "";
    return '<table class="rp-hm" aria-label="Days finished each week"><thead><tr><th scope="col"><span class="vh">Learner</span></th>' + range(c.weeks).map(function (w) { return '<th scope="col"><span class="vh">Week </span>' + w + "</th>"; }).join("") + "</tr></thead><tbody>" +
      c.ls.map(function (l) {
        return '<tr><th scope="row">' + nameHTML(l, file) + "</th>" + (l.days.by ? l.days.by.map(function (n) { return '<td data-n="' + n + '">' + n + "</td>"; }).join("") :
          '<td class="rp-gap" colspan="' + c.weeks + '">' + (l.days.total == null ? "Days not known" : plural(l.days.total, "day", "days") + " finished, weeks not known") + "</td>") + "</tr>";
      }).join("") + "</tbody></table>" + foot("Each number is days finished, out of 5." + running);
  }
  function scoresHTML(c) {
    if (c.ls.every(noneYet)) return none("No scores yet.");
    return '<ul class="rp-sc">' + c.ls.map(function (l) {
      return "<li><span>" + esc(l.name) + "</span>" + (noneYet(l) ? "<p>No scores yet</p>" : "<div>" + bar(1, l.iv, "Interview") + bar(2, l.sd, "Design") + "</div>") + "</li>";
    }).join("") + "</ul>";
  }
  function weakHTML(c) {
    var topics = {}, names = function (f) { return andWords(c.ls.filter(f).map(function (l) { return l.short; })); };
    var clear = names(function (l) { return l.weak && !l.weak.length; }), lost = names(function (l) { return !l.weak; });
    c.ls.forEach(function (l) { (l.weak || []).forEach(function (x) { var k = x.toLowerCase(); (topics[k] = topics[k] || { t: x, who: [] }).who.push(l.short); }); });
    var list = Object.keys(topics).map(function (k) { return topics[k]; }).sort(function (a, b) { return b.who.length - a.who.length || a.t.localeCompare(b.t); });
    if (!list.length && !lost) return none("None recorded yet.");
    return (list.length ? '<dl class="rp-weak">' + list.map(function (x) { return "<div><dt>" + esc(x.t) + "</dt><dd>" + x.who.map(function (n) { return '<span class="rp-chip">' + esc(n) + "</span>"; }).join(" ") + "</dd></div>"; }).join("") + "</dl>" : "") +
      foot([clear ? "None recorded for " + clear + "." : "", lost ? "Not known for " + lost + "." : ""].filter(Boolean).join(" "));
  }
  // The roles keep it a table for a screen reader when a phone stacks its rows.
  function tableHTML(cls, name, heads, rows) {
    return '<table class="rp-tbl ' + cls + '" role="table" aria-label="' + name + '"><thead role="rowgroup"><tr role="row">' + heads.map(function (h) { return '<th scope="col" role="columnheader">' + h + "</th>"; }).join("") + '</tr></thead><tbody role="rowgroup">' +
      rows.map(function (r) { return '<tr role="row"><th scope="row" role="rowheader">' + r[0] + "</th>" + r.slice(1).map(function (x, i) { return '<td role="cell" data-l="' + heads[i + 1] + '"><span>' + x + "</span></td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  }
  function everyHTML(c, file) {
    return tableHTML("rp-every", "Every learner", ["Learner", "Days", "Days due", "Pull requests", "Tickets", "Interview", "Design", "AI spend", "Last visit"], c.ls.map(function (l) {
      return [nameHTML(l, file), daysWord(l), shortOf(c, l), prWord(l), ticketWord(l), esc(l.iv.w) + (l.iv.wait && !l.iv.none ? ", a newer one is pending" : ""), esc(l.sd.w), aiWord(l), l.last];
    }));
  }
  function waiting(c) { return c.ls.some(function (l) { return l.is === "wait"; }); }
  // One total a week: what each kind of use cost isn't sent.
  function classSpendHTML(c) {
    if (waiting(c)) return none(WAIT);
    if (!c.cur) return none("No weeks yet.");
    var ok = c.ls.filter(function (l) { return l.is === "ok"; }), part = [];
    if (!ok.length) return none("Couldn’t load.");
    var weeks = range(c.cur).map(function (w) {
      var v = ok.map(function (l) { return l.rows[w - 1].ai; }).filter(known), n = v.length ? sum(v) : null;
      if (v.length < c.ls.length) part.push(w);
      return { w: w, n: n, t: n == null ? '<span aria-hidden="true">–</span><span class="vh">' + UNKNOWN + "</span>" : esc(dollars(n)) };
    });
    var left = part.length ? upper(weeksWord(part)) + (part.length === 1 ? " leaves" : " leave") + " out anyone whose spend isn’t known." : "";
    if (weeks.every(function (r) { return r.n == null; })) return none("AI spend isn’t known for these weeks.");
    if (!left && weeks.every(function (r) { return !r.n; })) return none("No AI spend yet.");
    return barsHTML(weeks, true) + foot("Each bar is everyone’s spend that week, to the nearest dollar." + (left ? " " + left : ""));
  }
  function classSpendTile(c, ok) {
    var n = c.ls.length, some = ok.filter(function (l) { return l.ai != null; }), full = some.filter(function (l) { return !l.aiLost; });
    if (!c.cur) return tile(2, "No weeks yet", "AI spend");
    if (!some.length) return tile(2, ok.length ? UNKNOWN : FAILED, "AI spend");
    return tile(2, usd(sum(some.map(function (l) { return l.ai; }))), "AI spend" + (some.length < n ? " for " + some.length + " of " + plural(n, "learner", "learners") : "") +
      (full.length ? ", " + usd(sum(full.map(function (l) { return l.ai; })) / full.length) + " a learner" + (full.length < some.length ? " for " + full.length + " of " + n : "") : "") + lostWeeks(sum(some.map(function (l) { return l.aiLost; }))));
  }
  function classHTML(c, file) {
    var n = c.ls.length, sure = c.ls.filter(function (l) { return l.days.total != null; }), bad = c.ls.filter(function (l) { return l.is === "failed"; }), ok = c.ls.filter(function (l) { return l.is === "ok"; }), wait = waiting(c);
    var iv = average(c.ls, "iv"), sd = average(c.ls, "sd"), avg = pairWord(iv, sd, "average best interview and design", "average best interview, no design score yet", "average best design, no interview score yet");
    var pr = prSum([].concat.apply([], ok.map(function (l) { return l.rows.map(function (r) { return r.pr; }); }))), without = function (k) { return k ? ", without " + plural(k, "learner", "learners") : ""; };
    return warnHTML(c, null, file) +
      tiles([tile(1, sure.length ? sum(sure.map(function (l) { return l.days.total; })) + " of " + sure.length * TOTAL : UNKNOWN, "days finished" + dueWord(c, sure.length) + (sure.length ? without(n - sure.length) : "")),
        wait ? tile(3, WAIT, "pull requests merged") : !ok.length ? tile(3, FAILED, "pull requests merged") : tile(3, prCount(pr), prLabel(c, pr) + without(bad.length)),
        tile(4, avg[0], avg[1] + coverWord(iv, sd, n)),
        wait ? tile(2, WAIT, "AI spend") : classSpendTile(c, ok)]) +
      '<div class="rp-g">' + card("rp-a", "AI use by week", spanWord(c), classSpendHTML(c)) + card("rp-b", "Days finished each week", "", gridHTML(c, file)) +
      card("", "Best scores", '<span class="rp-key" data-c="1">Interview</span> <span class="rp-key" data-c="2">Design</span>', scoresHTML(c)) + card("", "Still weak on", "", weakHTML(c)) + "</div>" +
      card("", "Every learner", "", everyHTML(c, file) + foot(anyPrWord(c)) + keepLine());
  }

  /* ---- the one-learner report ---- */
  function spendHTML(l) {
    if (l.is === "wait") return none(WAIT);
    if (l.is === "failed") return none("Couldn’t load.");
    if (!l.rows.length) return none("No weeks yet.");
    if (l.ai == null) return none("AI spend isn’t known for these weeks.");
    if (!l.ai && !l.aiLost) return none("No AI spend yet.");
    return barsHTML(l.rows.map(function (r) { return { w: r.w, n: r.ai, t: r.ai == null ? UNKNOWN : usd(r.ai) }; }));
  }
  function blocks(n) { return range(PER_WEEK).map(function (i) { return "<i" + (i <= n ? ' class="on"' : "") + "></i>"; }).join(""); }
  function weekDaysHTML(l) {
    if (!l.days.by) return none(l.days.total == null ? "Not known for them." : plural(l.days.total, "day", "days") + " finished. Which weeks the missed days were in isn’t known.");
    return '<ol class="rp-days">' + l.days.by.map(function (n, i) { return "<li><b>" + n + '<span class="vh"> of 5 days</span></b><span class="rp-stack" aria-hidden="true">' + blocks(n) + '</span><span><span class="vh">Week </span>' + (i + 1) + "</span></li>"; }).join("") + "</ol>";
  }
  var NO_REPORT = "Their weekly report couldn’t be loaded.";
  function shortHTML(c, l, file) {
    var r = got("r", l.id), rep = r.is === "ok" ? r.data.report : null, at = rep && rep.generatedAt ? new Date(rep.generatedAt) : null, text = rep && typeof rep.summary === "string" ? rep.summary.trim() : "";
    var body = r.is === "wait" ? none(WAIT) : r.is === "failed" ? none(NO_REPORT) + (file || expired(c, l) ? "" : '<button type="button" class="btn rp-again" data-rp-again>Try again</button>') : text ? '<p class="rp-short">' + esc(text) + "</p>" : none("No weekly report yet.");
    return card("", "In short", text && at && !isNaN(at) ? "From the weekly report made " + at.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "", body +
      "<h4>Still weak on</h4>" + (!l.weak ? none("Not known.") : l.weak.length ? '<p class="rp-chips">' + l.weak.map(function (x) { return '<span class="rp-chip">' + esc(x) + "</span>"; }).join(" ") + "</p>" : none("None recorded.")));
  }
  function bestHTML(l) {
    return '<ul class="rp-best">' + [["Interview", l.iv, 1], ["Design", l.sd, 2], ["Pair session", l.pair, 0]].map(function (x) { return "<li><span>" + x[0] + "</span>" + bar(x[2], x[1], x[0]) + "</li>"; }).join("") + "</ul>" + (l.iv.wait && !l.iv.none ? foot("A newer interview score is pending.") : "");
  }
  function prHTML(pr) { return pr.s === "loading" ? WAIT : '<span class="rp-pr" data-s="' + pr.s + '">' + (ICON[pr.s] ? icon(pr.s) : "") + esc(pr.w) + "</span>"; }
  function weeksHTML(c, l) {
    if (!l.rows.length) return none(c.start ? "The first week hasn’t started." : "This cohort has no start date, so there are no weeks to show yet.");
    return tableHTML("rp-weeks", "Week by week", ["Week", "Days, of 5", "Pull request", "Tickets", "Client sign-off", "AI spend"], l.rows.map(function (r) {
      var n = l.days.by ? l.days.by[r.w - 1] : null, t = title(r.w);
      return [r.w + "." + (t ? " " + esc(t) : " Week " + r.w), n == null ? UNKNOWN : '<span class="rp-five" aria-hidden="true">' + blocks(n) + "</span>" + n, prHTML(r.pr),
        off(l, !r.t ? UNKNOWN : r.t.total ? r.t.done + " of " + r.t.total : "None yet"), off(l, esc(r.so || UNKNOWN)), off(l, r.ai == null ? UNKNOWN : usd(r.ai))];
    })) + foot(anyPrWord(c));
  }
  function daysCard(l) { return card("", "Days finished each week", "", weekDaysHTML(l)); }
  function weeksCard(c, l) { return card("", "Week by week", "", weeksHTML(c, l)); }
  function oneHTML(c, l, file) {
    var best = pairWord(l.iv, l.sd, "best interview and design", "best interview, no design score yet", "best design, no interview score yet");
    return warnHTML(c, l, file) +
      tiles([tile(1, daysWord(l), "days finished" + dueWord(c, 1)), tile(3, off(l, prCount(l.pr)), l.is === "ok" ? prLabel(c, l.pr) : "pull requests merged"), tile(4, best[0], best[1]),
        tile(2, off(l, l.rows.length ? l.ai == null ? UNKNOWN : usd(l.ai) : "No weeks yet"), "AI spend" + (l.is === "ok" && l.ai != null ? lostWeeks(l.aiLost) : ""))]) +
      '<div class="rp-g">' + card("rp-a", "AI use by week", spanWord(c), spendHTML(l)) +
      '<div class="rp-b">' + shortHTML(c, l, file) + card("", "Best scores", "Out of 100", bestHTML(l)) + "</div></div>";
  }

  /* ---- the page ---- */
  function headHTML(name, back) {
    return '<div class="rp-hd"><button type="button" class="icon-btn" id="rp-back" aria-label="' + back + '">' + icon("back") + '</button><h2 id="rp-h" tabindex="-1">' + esc(name) + '</h2><p class="rp-sub" id="rp-sub"></p>' +
      '<div class="rp-dl" id="rp-dl"><button type="button" class="btn go" id="rp-get">Download report</button><button type="button" class="btn btn-quiet" id="rp-csv">Download tables</button></div></div><p class="rp-said" id="rp-said" role="status"></p>';
  }
  // The note sits outside the three parts draw() fills, so a read that lands never touches what is being typed.
  function noteHTML(l) {
    return '<div class="rp-g"><div id="rp-days"></div><section class="rp-card rp-note"><h3><label for="rp-note">Your note</label></h3><p id="rp-note-p"></p><textarea id="rp-note" rows="4" aria-describedby="rp-note-p">' + esc(S.notes[l.id] || "") + '</textarea></section></div><div id="rp-weeks"></div>' + keepLine();
  }
  function noteWord(id) {
    var now = (S.notes[id] || "").trim();
    return !now ? "Kept on this page only, until you download the report." : now === S.kept[id] ? "It’s in the report you downloaded. This page forgets it when you close or reload it." : "Not in a file yet. Download the report to keep it. Closing or reloading this page loses it.";
  }
  function unsaved(id) { var n = (S.notes[id] || "").trim(); return !!n && n !== S.kept[id]; }
  // Learners of this cohort with a note that isn't in a file.
  function noted(c) { return Object.keys(S.notes).filter(function (id) { return unsaved(id) && S.seen[id] && S.seen[id].slug === c.slug; }).map(function (id) { return find(c, id); }); }
  // Someone who left the roster has no name to press in the report, so their unsaved note gets its own way back.
  function strayHTML(c) {
    return noted(c).filter(function (l) { return l.gone; }).map(function (l) {
      return '<div class="rp-fail"><p>Your note on ' + esc(l.name) + " isn’t in a file yet. " + esc(l.gone) + '</p><button type="button" class="btn" data-rp-one="' + esc(l.id) + '">Open their report</button></div>';
    }).join("");
  }
  function $(q) { return S.el.querySelector(q); }
  function put(q, html) {
    var n = $(q);
    if (!n || S.drawn[q] === html) return;
    var a = n.ownerDocument.activeElement, one = a && n.contains(a) ? a.getAttribute("data-rp-one") || "again" : "", inTable = one && !!a.closest(".rp-tbl");
    n.innerHTML = html; S.drawn[q] = html;
    if (one) (linkTo(n, one, inTable) || $("#rp-h")).focus({ preventScroll: true });
  }
  function linkTo(n, id, inTable) { return Array.from(n.querySelectorAll("[data-rp-one]")).filter(function (b) { return b.getAttribute("data-rp-one") === id && !!b.closest(".rp-tbl") === inTable; })[0]; }
  function say(words, waits) { var n = $("#rp-said"); S.waits = !!waits; if (n) n.textContent = words; }
  function waitHTML() {
    var line = '<p class="rp-none"><span class="bone" data-n="l"></span></p>';
    return '<p class="vh">Loading the report.</p><div aria-busy="true">' + tiles([1, 3, 4, 2].map(function (k) { return tile(k, '<span class="bone"></span>', '<span class="bone" data-n="l"></span>'); })) + '<div class="rp-g">' + card("rp-a", '<span class="bone"></span>', "", line + line + line + line) + card("rp-b", '<span class="bone"></span>', "", line + line + line + line) + "</div></div>";
  }
  function emptyHTML(c) {
    if (c.load === "loading") return waitHTML();
    if (c.load === "error") return '<div class="rp-fail"><p>The learners couldn’t be loaded. ' + esc(c.why) + '</p><button type="button" class="btn" data-rp-again>Try again</button></div>';
    return none(c.hidden.length ? "Every learner here is hidden." : "No learners in this cohort yet.");
  }
  function draw() {
    if (!S.on) return;
    var c = model(), l = S.on === "class" ? null : find(c, S.on), some = !!l || c.ls.length > 0, wait;
    if (S.on !== "class" && !l) return;
    (l ? [l] : c.ls).forEach(function (x) { ask("p", x.id, !!l); if (l) ask("r", x.id, true); });
    pump();
    put("#rp-sub", esc(l ? oneSub(c, l) : classSub(c)));
    put("#rp-body", l ? oneHTML(c, l) : strayHTML(c) + (some ? classHTML(c) : emptyHTML(c)));
    if (l) { put("#rp-days", daysCard(l)); put("#rp-weeks", weeksCard(c, l)); $("#rp-h").textContent = l.name; }
    $("#rp-dl").hidden = !some;
    wait = busy(c, l);
    ["#rp-get", "#rp-csv"].forEach(function (q) { if (wait) $(q).setAttribute("aria-disabled", "true"); else $(q).removeAttribute("aria-disabled"); });
    if (!wait && S.waits) say("");
  }
  function busy(c, l) { return (l ? [l] : c.ls).some(function (x) { return x.is === "wait"; }) || (!!l && got("r", l.id).is === "wait"); }
  // Nothing scrolls or takes focus while another tab is showing.
  function goTo(y, n) {
    if (S.panel.hidden) return;
    if (root.scrollTo) root.scrollTo({ top: y, behavior: "instant" });
    n.focus({ preventScroll: true });
  }
  function start(on, html) {
    S.on = on; S.drawn = {}; S.waits = false; S.el.innerHTML = html;
    S.panel.classList.add("is-report"); S.el.hidden = false;
    draw();
  }
  function showClass() {
    var back = S.at, from = S.on;
    S.at = null;
    start("class", headHTML("Cohort report", "Back to the roster") + '<div id="rp-body"></div>');
    goTo(back ? back.y : 0, (back && linkTo(S.el, from, back.table)) || $("#rp-h"));
  }
  function showOne(id, table) {
    S.at = S.on ? { y: root.scrollY || 0, table: !!table } : null;
    forget(true, id);
    start(id, headHTML(find(model(), id).name, "Back to the cohort report") + '<div id="rp-body"></div>' + noteHTML({ id: id }));
    $("#rp-note-p").textContent = noteWord(id);
    goTo(0, $("#rp-h"));
  }
  // quiet: another part of the desk is taking over, so focus and scroll are its own.
  function shut(quiet) {
    S.on = ""; S.q = []; S.at = null; S.drawn = {};
    S.panel.classList.remove("is-report"); S.el.hidden = true; S.el.innerHTML = "";
    if (!quiet) goTo(S.back, S.btn);
  }
  // Opens the cohort report from the Roster, or one learner's; "" is the Roster.
  function show(on, table) {
    if (!on) return S.on && shut();
    if (!S.on) { S.slug = desk().report.now().slug; S.back = root.scrollY || 0; S.at = null; forget(true); }
    if (on === "class") showClass(); else showOne(on, table);
  }

  /* ---- the browser's Back and Forward ----
     The cohort report and a learner's report each add one step at the same address, so Back goes learner, cohort report,
     Roster. A step holds { rp, slug }: what S.on was, and for which cohort. */
  function steps() { return root.history && root.history.pushState ? root.history : null; }
  function stepOf(state) { return state && state.rp ? state : null; }
  function open(on, table) {
    var h = steps();
    if (S.to != null || !desk().report.now().slug) return;
    if (h && !S.on) { S.hash = root.location.hash; h.scrollRestoration = "manual"; }
    show(on, table);
    if (h) h.pushState({ rp: S.on, slug: S.slug }, "");
  }
  // The page's own Back. A step that isn't the one it's heading for is passed over.
  function stepTo(on, quiet) {
    var h = steps();
    if (quiet) shut(true);
    if (S.to != null) { if (quiet) S.to = on; return; }
    if (h && stepOf(h.state)) { S.to = on; h.back(); }
    else if (!quiet) show(on);
  }
  function close(quiet) { if (S.on) stepTo("", quiet); }
  function canShow(at) { var c = model(); return c.slug === at.slug && (at.rp === "class" || !!find(c, at.rp)); }
  function onStep(e) {
    var h = steps(), at = stepOf(e.state), rp = at ? at.rp : "", to = S.to;
    if (to != null) {
      if (at && rp !== to) return h.back();
      S.to = null;
    } else if (!at && S.on && root.location.hash !== S.hash) {
      // A link to a place on this page, such as Skip to the trainer desk: the report stays open.
      S.hash = root.location.hash;
      return h.replaceState({ rp: S.on, slug: S.slug }, "");
    }
    S.hash = root.location.hash; S.want = null;
    if (!at) h.scrollRestoration = "auto";
    if (rp === S.on && (!at || at.slug === S.slug)) return;
    if (at && desk().report.now().load === "loading" && !canShow(at)) { S.want = at; return; }
    if (at && !canShow(at)) return h.back();
    if (S.panel.hidden) S.el.ownerDocument.getElementById("tab-reports").click();
    show(rp);
  }

  function again(b) {
    var f = desk().report.now();
    if (f.load === "error" || model().lost.length) desk().report.again();
    forget();
    if (b.closest("#rp-body")) $("#rp-h").focus({ preventScroll: true });
    draw();
  }
  function sync() {
    if (!S.el) return;
    var f = desk().report.now(), at = S.want;
    S.btn.disabled = !f.slug;
    S.btn.hidden = !f.slug && f.load !== "loading";      // it keeps its place while the desk loads, so nothing below it jumps
    if (S.on && f.slug !== S.slug) close(true);
    if (at && f.load !== "loading") {
      S.want = null;
      if (canShow(at)) show(at.rp); else steps().back();
    }
    draw();
  }

  /* ---- the two files ---- */
  // A spreadsheet runs a cell that starts with one of these, so it gets an apostrophe in front.
  function cell(v) {
    var s = String(v == null ? "" : v);
    if (/^[\s\u0000-\u001f\ufeff]*[=+\-@\uff1d\uff0b\uff0d\uff20]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function csv(rows, notes) {
    var all = notes.length ? rows.concat([[]], notes.map(function (n) { return ["Note: " + n]; })) : rows;
    return "\ufeff" + all.map(function (r) { return r.map(cell).join(","); }).join("\r\n") + "\r\n";
  }
  function fileNotes(c, l) {
    return warnings(c, l).concat(l && l.gone ? [l.gone] : [], l && got("r", l.id).is === "failed" ? [NO_REPORT] : [], anyPrWord(c) || []);
  }
  function readable(l, v) { return l.is === "failed" ? FAILED : v == null ? UNKNOWN : v; }
  function cents(n) { return n == null ? null : Math.round(n * 1e4) / 1e4; }
  function classRows(c) {
    var by = function (words) { return range(c.weeks).map(function (w) { return "Week " + w + ", " + words; }); };
    var head = ["Learner", "Days finished", "Days in the program", "Days due", "Pull requests merged", "Pull requests counted", "Pull requests not due yet", "Pull requests not known", "Pull requests that couldn’t load", "Weeks so far", "Tickets done", "Tickets", "Weeks of tickets not known",
      "Best interview, of 100", "Best design, of 100", "Still weak on", "AI spend, US dollars", "Weeks of AI spend not known", "Last visit"];
    return [head.concat(by("days finished"), by("AI spend, US dollars"))].concat(c.ls.map(function (l) {
      var tk = l.tk.lost === l.rows.length && l.tk.lost ? { done: null, total: null } : l.tk, pr = l.pr.of || !(l.pr.lost + l.pr.failed) ? l.pr.merged : l.pr.failed ? FAILED : null;
      return [l.name, l.days.total == null ? UNKNOWN : l.days.total, TOTAL, shortOf(c, l), readable(l, pr), readable(l, l.pr.of), readable(l, l.pr.soon), readable(l, l.pr.lost), readable(l, l.pr.failed), c.cur, readable(l, tk.done), readable(l, tk.total), readable(l, l.tk.lost),
        l.iv.w, l.sd.w, !l.weak ? UNKNOWN : l.weak.join("; ") || "None recorded", l.rows.length ? readable(l, cents(l.ai)) : "No weeks yet", readable(l, l.aiLost), l.last].concat(
        range(c.weeks).map(function (w, i) { return l.days.by ? l.days.by[i] : UNKNOWN; }),
        range(c.weeks).map(function (w, i) { return l.rows[i] ? readable(l, cents(l.rows[i].ai)) : "Not started yet"; }));
    }));
  }
  function oneRows(l) {
    return [["Learner", "Week", "Title", "Days finished, of 5", "Pull request", "Tickets done", "Tickets", "Client sign-off", "AI spend, US dollars"]].concat(l.rows.map(function (r) {
      return [l.name, r.w, title(r.w), l.days.by ? l.days.by[r.w - 1] : UNKNOWN, r.pr.w, readable(l, r.t && r.t.done), readable(l, r.t && r.t.total), readable(l, r.so), readable(l, cents(r.ai))];
    }));
  }
  /* The page's own rules for the report go in the file, so it opens with nothing else and looks as it did here. */
  function styles() {
    var OURS = /(^|,\s*)(:root(?!\[)|\*|html|body(?!\[)|\.ai-viz|\.vh|\.rp)/, out = [];
    function take(rules) {
      return Array.from(rules).map(function (r) {
        if (r.selectorText) return OURS.test(r.selectorText) && r.selectorText.indexOf("dark") < 0 ? r.cssText : "";
        var when = r.cssRules ? r.cssText.slice(0, r.cssText.indexOf("{")) : "", inner = when && when.indexOf("color-scheme") < 0 ? take(r.cssRules) : "";
        return inner ? when + "{" + inner + "}" : "";
      }).filter(Boolean).join("\n");
    }
    Array.from(S.el.ownerDocument.styleSheets || []).forEach(function (sheet) { try { out.push(take(sheet.cssRules)); } catch (e) { /* a sheet from elsewhere can't be read */ } });
    return out.join("\n");
  }
  function fileHTML(c, l) {
    var name = l ? l.name : "Cohort report", note = l ? (S.notes[l.id] || "").trim() : "";
    return '<!doctype html>\n<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' + esc(name + ", " + c.name) + "</title><style>" + styles() + "</style></head>" +
      '<body><main class="rp-file"><div class="rp ai-viz"><div class="rp-hd"><h1>' + esc(name) + '</h1><p class="rp-sub">' + esc((l ? oneSub(c, l) : classSub(c)) + " Downloaded " + day(c.today, true) + ".") + "</p></div>" +
      (l ? oneHTML(c, l, true) + '<div class="rp-g">' + daysCard(l) + (note ? '<section class="rp-card rp-note"><h3>Trainer’s note</h3><p class="rp-short">' + esc(note) + "</p></section>" : "") + "</div>" + weeksCard(c, l) + keepLine() : classHTML(c, true)) + "</div></main></body></html>";
  }
  // Letters and numbers of any language stay; the rest become a dash.
  function slugWord(s) { return Array.from(String(s).normalize("NFC").replace(/[^\p{L}\p{N}\p{M}]+/gu, "-").toLowerCase()).slice(0, 60).join("").replace(/^-+|-+$/g, "") || "cohort"; }
  function save(name, type, text) {
    var doc = S.el.ownerDocument, url = root.URL.createObjectURL(new root.Blob([text], { type: type })), a = doc.createElement("a");
    a.href = url; a.setAttribute("download", name);
    doc.body.appendChild(a); a.click(); a.remove();
    root.setTimeout(function () { root.URL.revokeObjectURL(url); }, FRESH);
  }
  function download(tables) {
    var c = model(), l = S.on === "class" ? null : find(c, S.on), left;
    if (busy(c, l)) return say("Still loading. You can download once everything is in.", true);
    var base = slugWord(l ? l.name : c.name) + "-report-" + c.today;
    try {
      if (tables) save(base + ".csv", "text/csv;charset=utf-8", csv(l ? oneRows(l) : classRows(c), fileNotes(c, l)));
      else save(base + ".html", "text/html;charset=utf-8", fileHTML(c, l));
    } catch (e) { return say("The file couldn’t be made in this browser. Nothing was saved."); }
    if (l && !tables) { S.kept[l.id] = (S.notes[l.id] || "").trim(); $("#rp-note-p").textContent = noteWord(l.id); }
    left = l ? [] : noted(c).map(function (x) { return x.name; });
    say((tables ? "Your browser is saving the tables." : "Your browser is saving the report.") + (l && tables && unsaved(l.id) ? " Your note isn’t in them. Download the report to keep it." : "") +
      (left.length ? " Your " + (left.length === 1 ? "note" : "notes") + " on " + andWords(left) + (left.length === 1 ? " isn’t" : " aren’t") + " in a file yet. Download each learner’s own report to keep them." : ""));
  }

  function mount(el, btn) {
    var h = steps();
    S.el = el; S.btn = btn; S.panel = el.parentNode;
    btn.addEventListener("click", function () { open("class"); });
    el.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      if (b.id === "rp-back") stepTo(S.on === "class" ? "" : "class");
      else if (b.id === "rp-get" || b.id === "rp-csv") download(b.id === "rp-csv");
      else if (b.hasAttribute("data-rp-again")) again(b);
      else if (b.hasAttribute("data-rp-one")) open(b.getAttribute("data-rp-one"), b.closest(".rp-tbl"));
    });
    el.addEventListener("input", function (e) {
      if (!e.target || e.target.id !== "rp-note") return;
      S.notes[S.on] = e.target.value;
      $("#rp-note-p").textContent = noteWord(S.on);
    });
    root.addEventListener("beforeunload", function (e) {
      if (Object.keys(S.notes).some(unsaved)) { e.preventDefault(); e.returnValue = ""; }
    });
    if (h) {
      root.addEventListener("popstate", onStep);
      S.hash = root.location.hash;
      S.want = stepOf(h.state); // reloaded with a report open
    }
    sync();
  }

  root.FDETrainerReport = { mount: mount, sync: sync, close: close, _test: { state: S, daysOf: daysOf, cell: cell, model: model } };
})(typeof window !== "undefined" ? window : globalThis);
