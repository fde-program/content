/* Client work on the trainer desk: one learner's pull request from dev into main, read one ticket at a time. The top
   line holds the week, the pull request and its scores; the list and the change sit side by side; the review bar sits
   under the list, so the change fills the height. The roster's pull request column comes from here too.
   Fork code and model text are shown with textContent or escaped, never as HTML. Never shows Ask or lead chat text. */
(function (root) {
  "use strict";

  /* live: the box on screen now. busy, scored and codex are kept by learner and pull request, outside the box, because the
     box is a new element each time the panel opens and an answer can come back after that. */
  var S = { api: null, cohort: "", weeks: {}, reads: {}, at: 0, drafts: {}, live: null, busy: {}, scored: {}, codex: {}, disarm: null, read: {}, going: {}, files: {}, tabs: {}, folds: {} };
  var GH = /^https:\/\/github\.com\/[A-Za-z0-9._\/%-]+$/;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function when(v) {
    var d = new Date(typeof v === "number" ? v : String(v || ""));
    if (isNaN(d)) return "";
    return d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  /* An action can change what the next read says about its learner. */
  function forget(path) {
    var id = (/[?&]id=[^&]+/.exec(path) || [""])[0].slice(1);
    Object.keys(S.read).forEach(function (k) { if (k.indexOf(id) > -1) delete S.read[k]; });
    Object.keys(S.going).forEach(function (k) { if (k.indexOf(id) > -1) delete S.going[k]; });
  }
  /* The page's api() can throw on a dropped connection: answer like a failed call instead. */
  function call(api, path, opts) {
    if (opts && opts.method === "POST") forget(path);
    return Promise.resolve().then(function () { return api(path, opts); }).then(function (r) { return r || { ok: false, status: 0, data: null }; }, function () { return { ok: false, status: 0, data: null }; });
  }

  /* When a week's scoring opens: the service's own time when it isn't Friday 2 PM, as in a holiday week or one with more time. */
  function opensAt(at) {
    var d = new Date(at || NaN), z = { timeZone: "America/New_York" };
    if (isNaN(d)) return "2 PM Friday";
    var day = d.toLocaleDateString("en-US", Object.assign({ weekday: "long" }, z)), time = d.toLocaleTimeString("en-US", Object.assign({ hour: "numeric", minute: "2-digit" }, z));
    return day === "Friday" && time === "2:00 PM" ? "2 PM Friday" : time.replace(":00", "") + " ET on " + d.toLocaleDateString("en-US", Object.assign({ weekday: "long", month: "short", day: "numeric" }, z));
  }
  function scoredAfter(at) { return "Scored after " + opensAt(at) + ", once Codex fixes are in."; }

  /* The state of one week's final PR: { s: data-s, w: words }. week < cur with nothing in = missing. */
  var WORD = { merged: "Merged", open: "Open", closed: "Closed, not merged" };
  function stateOf(final, week, cur, due) {
    if (!final || final.state === "missing") {
      if (week >= cur) return { s: "due", w: "Due " + (due || "Friday") };
      return { s: "missing", w: "No dev to main PR" };
    }
    var w = WORD[final.state] || String(final.state);
    if (final.late) return { s: "late", w: "Late, " + w.toLowerCase() };
    return { s: final.state, w: w };
  }

  function otherWord(n) { return plural(n, "other PR", "other PRs") + " into main not counted"; }
  /* Roster column. Uses the newest week with a dev-to-main PR: this week, else last week. */
  function cellWeek(l, cur) {
    if (!l || !cur) return 0;
    var now = S.weeks[cur], prev = cur > 1 ? S.weeks[cur - 1] : null;
    if (!now && !prev) return 0; // not loaded: the desk keeps its older column
    var a = now && now[l.id];
    // This week's PR once it's in; until then last week's, which was due last Friday.
    return (a && a.final && a.final.state !== "missing") || !prev ? cur : cur - 1;
  }
  function cellHTML(l, cur, due) {
    var wk = cellWeek(l, cur);
    if (!wk) return null;
    var use = { wk: wk, r: S.weeks[wk][l.id] || { final: null, devPrs: 0 } };
    var st = stateOf(use.r.final, use.wk, cur, due), f = use.r.final, dev = use.r.devPrs || 0;
    var bits = [];
    if (f && f.number) bits.push("#" + f.number);
    if (f && f.otherMain) bits.push(otherWord(f.otherMain));
    bits.push(plural(dev, "PR", "PRs") + " into dev");
    return '<button type="button" class="linkish fp-cell" data-open="' + esc(l.id) + '" data-tab="work"><span class="wst" data-s="' + esc(st.s) + '">W' + use.wk + ": " + esc(st.w) + '</span></button><span class="was">' + esc(bits.join(", ")) + "</span>";
  }

  /* One learner's final PR for one week as the roster loaded it: { s, w, number, state } or null if not loaded.
     state is the pull request's own: open, merged, closed or missing, late or not. */
  function weekState(id, week, cur) {
    var m = S.weeks[week];
    if (!m || !id) return null;
    var r = m[id] || { final: null }, st = stateOf(r.final, week, cur || week);
    var out = { s: st.s, w: st.w, number: r.final && r.final.number ? r.final.number : 0, state: (r.final && r.final.state) || "missing" };
    if (r.final && r.final.otherMain) out.otherMain = Number(r.final.otherMain) || 0;
    if (r.devPrs) out.devPrs = r.devPrs;
    return out;
  }

  function weeksFor(cur) { return cur > 1 ? [cur, cur - 1] : [cur]; }
  function weekRead(cohort, w) { return (S.cohort === cohort && S.reads[w]) || "none"; }
  /* What became of the read for one cohort: "wait", "ok", "failed" (either week), or "none" when it was never asked. */
  function readState(cohort, cur) {
    var got = weeksFor(cur).map(function (w) { return weekRead(cohort, w); });
    return ["wait", "failed", "none"].find(function (k) { return got.indexOf(k) > -1; }) || "ok";
  }
  function columnOf(data) {
    var m = {};
    data.learners.forEach(function (x) { if (x && x.id) m[x.id] = { final: x.final || null, devPrs: Number(x.devPrs) || 0 }; });
    return m;
  }
  function columnKey(cohort, w) { return "/trainer/final-prs?" + cohort + "&" + w; }
  /* The column as this tab last read it, until load() answers. */
  function kept(cohort, cur) {
    if (S.cohort !== cohort) { S.cohort = cohort; S.weeks = {}; S.reads = {}; }
    weeksFor(cur).forEach(function (w) {
      var k = root.FDE_KEEP && root.FDE_KEEP.get(columnKey(cohort, w));
      if (k && !S.weeks[w]) { S.weeks[w] = columnOf(k.body); S.reads[w] = "ok"; }
    });
  }
  /* Fetch this week's and last week's column for one cohort. Resolves true if either loaded. */
  function load(api, cohort, cur) {
    S.api = api || S.api;
    if (!S.api || !cohort || cohort === "__all" || !cur) return Promise.resolve(false);
    if (S.cohort !== cohort) { S.cohort = cohort; S.weeks = {}; S.reads = {}; }
    return Promise.all(weeksFor(cur).map(function (w) {
      S.reads[w] = "wait";
      return call(S.api, "/trainer/final-prs?cohort=" + encodeURIComponent(cohort) + "&week=" + w).then(function (res) {
        if (S.cohort !== cohort) return false; // another cohort was picked since
        var ok = !!(res && res.ok && res.data && Array.isArray(res.data.learners));
        S.reads[w] = ok ? "ok" : "failed";
        if (!ok) return false;
        if (root.FDE_KEEP) root.FDE_KEEP.put(columnKey(cohort, w), res.data);
        S.weeks[w] = columnOf(res.data);
        return true;
      });
    })).then(function (r) { S.at = Date.now(); return r.some(Boolean); });
  }

  /* ---- the panel block ---- */
  var FAIL = { not_linked: "They haven’t linked their fork yet.", not_read: "Fork reading is switched off.", rate_limited: "GitHub is busy. Try again in a few minutes.", not_found: "GitHub can’t find their fork.", github_unavailable: "GitHub didn’t answer. Try again shortly." };
  function failWord(code) { return FAIL[code] || "Couldn’t read their fork (" + String(code || "no answer") + ")."; }

  function firstName(l) { return String((l && l.name) || "").split(" ")[0] || "They"; }
  /* "Thu 12/24 at noon" */
  function dueWord(v) {
    var d = new Date(String(v || ""));
    if (isNaN(d)) return "";
    var noon = d.getHours() === 12 && !d.getMinutes();
    return d.toLocaleDateString("en-US", { weekday: "short" }) + " " + (d.getMonth() + 1) + "/" + d.getDate() + " at " + (noon ? "noon" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
  }
  /* Reviewed marks stay in this browser only, per learner, week and commit. */
  function seenKey(d) { return "fde_fp_seen:" + (d.learnerId || "") + ":" + d.week + ":" + (d.sha || ""); }
  function seenOf(d) { try { return JSON.parse(root.localStorage.getItem(seenKey(d)) || "[]") || []; } catch (e) { return []; } }
  function seenSet(d, list) { try { root.localStorage.setItem(seenKey(d), JSON.stringify(list)); } catch (e) { /* private mode: marks last this view only */ } }
  var PIC = {
    chev: '<path d="M9 6l6 6-6 6"/>', tick: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', fold: '<path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5V17a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17z"/>',
    spark: '<path d="M12 3.5 13.8 9 19.5 10.5 13.8 12 12 17.5 10.2 12 4.5 10.5 10.2 9z"/><path d="M18.5 16.5v4M16.5 18.5h4"/>',
    say: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>', ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.3 4.6-5"/>',
    none: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3 3"/>', back: '<path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 0 1 5 5V18"/>',
    out: '<path d="M9 6H5v13h13v-4"/><path d="M13 5h6v6M19 5l-8 8"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    again: '<path d="M19 12a7 7 0 1 1-2-5"/><path d="M19.5 3.5V8H15"/>', why: '<circle cx="12" cy="12" r="8.5"/><path d="M9.8 9.6a2.3 2.3 0 1 1 3.3 2.1c-.8.4-1.1.8-1.1 1.6M12 16.4v.1"/>'
  };
  function pic(n) { return '<svg class="pic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + PIC[n] + "</svg>"; }
  var GH_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.82 1.23.82.72 1.23 1.88.87 2.34.67.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
  /* The file's own place on the pull request's Files changed tab, else at the commit. */
  var GH_FILE = /^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+\/pull\/\d+\/files#diff-[0-9a-f]{64}(?:R\d+)?$/;
  function ghIcon(url, path, prUrl) {
    var inPr = GH_FILE.test(String(prUrl || "")), href = inPr ? prUrl : url;
    if (!inPr && !GH.test(String(url || ""))) return '<span class="gh" aria-hidden="true"></span>';
    return '<a class="gh" href="' + esc(href) + '" target="_blank" rel="noopener" aria-label="Open ' + esc(baseName(path)) + (inPr ? " in the pull request" : "") + ' on GitHub" title="' + (inPr ? "Open in the pull request" : "Open on GitHub") + '">' + GH_ICON + "</a>";
  }
  function addsHTML(f) { var r = Number(f.deletions) || 0; return '<span class="a">+' + (Number(f.additions) || 0) + "</span>" + (r ? '<span class="r">−' + r + "</span>" : ""); }
  function sugItems(d) {
    if (!d || !d.suggested || !Array.isArray(d.suggested.items)) return [];
    var at = d.suggested.writtenAt ? String(d.suggested.writtenAt) + "|" : "", f = d.files && !d.files.error ? d.files : {};
    var read = (f.review && f.review.length ? f.review : f.lookFirst || []).map(function (x) { return x.path; });
    return d.suggested.items.filter(function (s) { return s && s.id && s.path && s.line && s.body; })
      .map(function (s) {
        var x = at ? Object.assign({}, s, { id: at + s.id }) : s;
        return read.indexOf(s.path) < 0 ? Object.assign({}, x, { aside: true }) : x;   // on a file Sonnet didn't pick
      });
  }
  function sugFor(d, path) { return sugItems(d).filter(function (s) { return s.path === path; }); }
  /* Files with the most suggested comments first; ties keep their order. */
  function byComments(list, d) {
    return list.map(function (f, i) { return [f, i, sugFor(d, f.path).length]; })
      .sort(function (a, b) { return b[2] - a[2] || a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  function filesOf(d) {
    var f = d.files;
    return !f || f.error ? [] : byComments(f.review && f.review.length ? f.review : f.lookFirst || [], d);
  }
  function moreOf(d) { var f = d.files; return !f || f.error ? [] : [].concat(f.also || [], f.skipped || []).filter(function (x) { return !(f.review && f.review.length) || f.review.every(function (r) { return r.path !== x.path; }); }); }
  /* Every changed file. The ones to read come first, by comments; the rest open too. */
  function allOf(d) { return filesOf(d).concat(moreOf(d)); }
  /* Each signed-off ticket with the files that name it, and what became of its suggestions and comments.
     A suggestion on a file two tickets share goes with the ticket it names. */
  function ticketRows(d, list, st) {
    var sg = (st && st.sg) || {}, posted = (st && st.posted) || {}, sugs = sugItems(d);
    return (d.tickets || []).map(function (t, i) {
      var n = i + 1, fs = list.filter(function (f) { return (f.tickets || []).indexOf(n) > -1; }).concat(moreOf(d).filter(function (f) {
        return sugs.some(function (s) { return s.aside && s.path === f.path && s.ties && s.ties.ticket === n; });
      }));
      function has(p) { return fs.filter(function (f) { return f.path === p; })[0]; }
      function ours(s) { var f = has(s.path), own = s.ties && s.ties.ticket; return !!f && (own && (s.aside || (f.tickets || []).indexOf(own) > -1) ? own === n : true); }
      var about = sugs.filter(ours);
      return { n: n, title: t.title, files: fs, had: about.length > 0,
        wait: about.filter(function (s) { return !sg[s.id]; }).length,
        sent: about.some(function (s) { return sg[s.id] === "done"; }) || fs.some(function (f) { return posted[d.sha + "|" + f.path]; }),
        mine: ((st && st.comments) || []).filter(function (c) { return ours(sugs.filter(function (s) { return s.id === c.from; })[0] || c); }).length };
    });
  }
  /* Only a scoring run that offers suggestions, on this commit, can say there is nothing to add. */
  function offers(d) {
    return !!(d.suggested && Array.isArray(d.suggested.items) && d.quality && d.quality.scores && d.quality.scores.length && !(d.run && d.run.briefOnEarlierCommit));
  }
  /* Two groups: tickets with a suggestion still to check, then the rest. A row says what became of its suggestion. */
  function groupsOf(d, list, st) {
    var rows = ticketRows(d, list, st);
    if (!rows.length) return [];
    if (!offers(d)) return [{ h: "Their tickets", k: "none", rows: rows }];
    return [{ h: "Needs your comment", k: "say", rows: rows.filter(function (r) { return r.wait; }) }, { h: "Nothing to add", k: "tick", rows: rows.filter(function (r) { return !r.wait; }) }].filter(function (g) { return g.rows.length; });
  }
  function rowWord(r, seen, read) {
    if (r.wait) return plural(r.wait, "comment", "comments") + (r.mine ? ", " + r.mine + " ready" : "");
    if (r.mine) return r.mine > 1 ? r.mine + " comments ready" : "Comment ready";
    if (r.sent) return "Comment sent";
    if (r.had) return "Dismissed";
    if (!r.files.length) return read ? "No files" : "";
    return r.files.every(function (f) { return seen.indexOf(f.path) > -1; }) ? "Reviewed" : plural(r.files.length, "file", "files");
  }
  /* The Tickets tab: one line a ticket. sel is what's showing: { n: ticket number or 0, path }. */
  function navHTML(d, st, sel) {
    var seen = seenOf(d), read = !!d.files && !d.files.error, cur = sel || {};
    var h = groupsOf(d, filesOf(d), st).map(function (g) {
      return '<h4 data-g="' + g.k + '">' + g.h + '</h4><ul class="tks">' + g.rows.map(function (r) {
        return '<li><button type="button" class="tk vw" data-tk="' + r.n + '" data-path="' + esc(r.files[0] ? r.files[0].path : "") + '" title="' + esc(r.title) + '"' + (cur.n === r.n ? ' aria-current="true"' : "") + '><span class="tk-i" data-g="' + g.k + '">' + pic(g.k) + '</span><span class="tk-id">T' + r.n + '</span><span class="tk-t">' + esc(r.title) + '</span><span class="tk-c">' + rowWord(r, seen, read) + "</span></button></li>";
      }).join("") + "</ul>";
    }).join("");
    return h || '<p class="dk-muted">No ticket signed off for this week yet. ' + (read ? "What they changed is under Files." : "") + "</p>";
  }
  /* The folder a file sits in: src/intake, tests, or Top folder. */
  function dirOf(path) { var z = String(path).split("/"); return z.length < 2 ? "" : z[0] === "src" && z.length > 2 ? z[0] + "/" + z[1] : z[0]; }
  function tagsOf(d, f) { var nt = (d.tickets || []).length; return (f.tickets || []).filter(function (n) { return n >= 1 && n <= nt; }); }
  function skipOf(d, f) { return moreOf(d).indexOf(f) > -1 && (d.files.skipped || []).indexOf(f) > -1 ? ((f.why && f.why[0]) || "generated or setup file") : ""; }
  /* The Files tab: every changed file, by folder. dirs says which folders are open. */
  function filesHTML(d, st, sel, dirs) {
    if (!d.files || d.files.error) return '<p class="dk-muted">' + esc(d.files ? failWord(d.files.error) : "The changed files didn’t come back.") + "</p>";
    var list = filesOf(d), more = moreOf(d), seen = seenOf(d), sg = (st && st.sg) || {}, by = Object.create(null), order = [], cur = sel || {}, open = dirs || Object.create(null);
    (d.files.review && d.files.review.length ? d.files.review : d.files.lookFirst || []).concat(more).forEach(function (f) { var k = dirOf(f.path); if (!by[k]) { by[k] = []; order.push(k); } });
    list.concat(more).forEach(function (f) { by[dirOf(f.path)].push(f); });
    if (!order.length) return '<p class="dk-muted">No changed file to read.</p>';
    function said(f) { return sugFor(d, f.path).filter(function (s) { return !sg[s.id]; }).length + ((st && st.comments) || []).filter(function (c) { return c.path === f.path; }).length; }
    var h = order.map(function (k, i) {
      var c = by[k].reduce(function (n, f) { return n + said(f); }, 0), on = !!open[k];
      return '<div class="fd"><button type="button" class="fd-b" data-fd="' + esc(k) + '" aria-expanded="' + on + '" aria-controls="fp-fd-' + i + '">' + pic("chev") + pic("fold") + '<span class="tk-t">' + esc(k || "Top folder") + '</span><span class="tk-c">' + (c ? "<b>" + plural(c, "comment", "comments") + "</b>, " : "") + by[k].length + '<span class="vh">' + (by[k].length === 1 ? " file" : " files") + '</span></span></button><ul class="tks" id="fp-fd-' + i + '"' + (on ? "" : " hidden") + ">" + by[k].map(function (f) {
        var plain = more.indexOf(f) > -1, tags = tagsOf(d, f).map(function (n) { return "T" + n; }).join(", "), w = said(f), skip = skipOf(d, f);
        return '<li><button type="button" class="tk fl vw" data-path="' + esc(f.path) + '" title="' + esc(f.path + (skip ? ", skipped, " + skip : "")) + '"' + (plain ? " data-plain" : "") + (f.path === cur.path ? ' aria-current="true"' : "") + '><span class="tk-t">' + esc(k ? f.path.slice(k.length + 1) : f.path) + "</span>" +
          (w ? '<span class="tk-i" data-g="say">' + pic("say") + '<span class="vh">' + plural(w, "comment", "comments") + "</span></span>" : "") + (seen.indexOf(f.path) > -1 ? '<span class="tk-i" data-g="tick">' + pic("tick") + '<span class="vh">Reviewed</span></span>' : "") +
          '<span class="tk-c num">' + (tags ? tags + " " : "") + addsHTML(f) + "</span></button></li>";
      }).join("") + "</ul></div>";
    }).join("");
    var all = Math.max(Number(d.files.total) || 0, list.length + more.length), rest = all - list.length;
    return h + (d.files.review && d.files.review.length && rest > 0 ? '<p class="fd-n">Sonnet picked ' + list.length + " of the " + all + " files. The other " + (rest === 1 ? "one is" : rest + " are") + " gray.</p>" : "");
  }
  /* Over the change: the ticket in full, the file's note, and a button for each of the ticket's files. */
  function headHTML(d, sel) {
    var n = sel.n, t = n && (d.tickets || [])[n - 1], f = sel.path ? fileOf(d, sel.path) : {}, fs = t ? filesOf(d).filter(function (x) { return (x.tickets || []).indexOf(n) > -1; }) : [];
    var also = tagsOf(d, f).filter(function (x) { return x !== n; }).map(function (x) { return "T" + x; }), skip = skipOf(d, f), why = skip ? "Sonnet skipped this file: " + skip : moreOf(d).indexOf(f) < 0 && f.why && f.why[0];
    if (!t && !why) return "";
    return "<p>" + (t ? '<span class="tk-id">T' + n + "</span> <b>" + esc(t.title) + "</b> " : "") + (t && also.length ? '<span class="dk-muted">' + esc(baseName(sel.path)) + " is also part of " + also.join(", ") + ".</span> " : "") + (why ? '<span class="dk-muted">' + esc(String(why).trim().replace(/([^.!?])$/, "$1.")) + "</span>" : "") + "</p>" +
      (fs.length > 1 ? '<div class="rv-chips" role="group" aria-label="Files in T' + n + '">' + fs.map(function (x) {
        return '<button type="button" data-chip="' + esc(x.path) + '" title="' + esc(x.path) + '" aria-pressed="' + (x.path === sel.path) + '">' + esc(baseName(x.path)) + "</button>";
      }).join("") + "</div>" : "");
  }
  /* The panel beside the change: Tickets, Files and, for the pull request into main, Questions. */
  function listTabs(isDev) { return [["t", "Tickets"], ["f", "Files"]].concat(isDev ? [] : [["q", "Questions"]]); }
  function countOf(d, k) {
    if (k === "t") return (d.tickets || []).length;
    if (k === "q") return d.questions && d.questions.items ? d.questions.items.length : 0;
    return Math.max(d.files && !d.files.error ? Number(d.files.total) || 0 : 0, allOf(d).length);
  }
  function listHTML(d, st, isDev, tab) {
    var tabs = listTabs(isDev), here = allOf(d).map(function (f) { return f.path; }), on = tabs.some(function (t) { return t[0] === tab; }) ? tab : (d.tickets || []).length ? "t" : "f";
    // Codex is at the top of the tab that opens first, so it is never behind a press.
    var cx = '<div class="rv-cx" data-rv-cx>' + codexHTML(d.codex, isDev ? null : d.codexChecks, function (p) { return here.indexOf(p) > -1; }) + (isDev ? "" : choicesHTML()) + "</div>", first = (d.tickets || []).length ? "t" : "f";
    function panel(k, body) { return '<div role="tabpanel" id="fp-tp-' + k + '" aria-labelledby="fp-tb-' + k + '" class="rv-p"' + (k === on ? "" : " hidden") + ">" + body + "</div>"; }
    return '<div class="switcher rv-tabs" role="tablist" aria-label="Tickets' + (isDev ? " and files" : ", files and questions") + '">' + tabs.map(function (t) {
      return '<button type="button" role="tab" id="fp-tb-' + t[0] + '" data-rv-tab="' + t[0] + '" aria-controls="fp-tp-' + t[0] + '" aria-selected="' + (t[0] === on) + '"' + (t[0] === on ? "" : ' tabindex="-1"') + ">" + t[1] + ' <span class="num rv-c" data-rv-n="' + t[0] + '">' + (countOf(d, t[0]) || "") + "</span></button>";
    }).join("") + "</div>" +
      panel("t", (first === "t" ? cx : "") + "<div data-rv-nav>" + navHTML(d, st, null) + "</div>" + (isDev ? '<p class="dk-muted">Scores, your review and the Monday questions are for the pull request into main.</p>' : "")) +
      panel("f", (first === "f" ? cx : "") + "<div data-rv-files>" + filesHTML(d, st, null, null) + "</div>") + (isDev ? "" : panel("q", '<div id="fp-q">' + mondayHTML(d, false, "") + "</div>"));
  }
  /* What the tab shows while the pull request loads: the same frame, so nothing moves when it arrives. */
  function loadingHTML(top) {
    return '<div class="ld-blk fp fp8 fp-load" aria-busy="true"><div class="rv-top">' + (top || "") + '<p class="dk-muted fp-sub" role="status">Loading their pull request…</p></div>' +
      '<div class="rv-cols"><div class="rv-list"><i class="sk sk-h"></i><i class="sk"></i><i class="sk"></i><i class="sk"></i></div>' +
      '<div class="rv-file"><i class="sk sk-h"></i><i class="sk"></i><i class="sk"></i></div><div class="rv-bar"><i class="sk"></i></div></div></div>';
  }
  /* Five scores out of 10, each a number over its word; a press shows the reason. */
  var SHORT = [[/ticket/i, "Tickets"], [/error|input/i, "Errors"], [/test/i, "Tests"], [/secur/i, "Security"], [/read/i, "Readable"]];
  function shortOf(m) { for (var i = 0; i < SHORT.length; i++) if (SHORT[i][0].test(String(m))) return SHORT[i][1]; return String(m || ""); }
  function clamp10(v) { return Math.max(1, Math.min(10, Math.round(Number(v) || 0))); }
  function wasOf(r1, metric) {
    var w = r1 && r1.scores ? r1.scores.filter(function (y) { return y.metric === metric; })[0] : null;
    return w ? clamp10(w.score) : null;
  }
  function qualityHTML(qa, note, r1, old) {
    var two = !!(r1 && r1.scores && r1.scores.length);
    if (!qa || !qa.scores || !qa.scores.length) return '<div class="sc-none"><b>Not scored yet</b><span>Tickets, errors, tests, readable, security</span></div><p class="sc-n" role="status">' + esc(note || scoredAfter()) + "</p>";
    var rows = '<span class="sc-h">Out of 10' + (two ? ", with the change since round 1" : "") + '</span><ul class="scs">' + qa.scores.map(function (x) {
      var n = clamp10(x.score), w0 = two ? wasOf(r1, x.metric) : null, dd = w0 == null ? 0 : n - w0;
      var why = String(x.why || "No reason given.").trim().replace(/([^.!?])$/, "$1.") + (w0 == null ? "" : dd ? " Was " + w0 + " in round 1." : " Same as round 1.");
      var band = n >= 8 ? "on" : n >= 5 ? "watch" : "off";
      return '<li><button type="button" class="score" data-b="' + band + '" aria-expanded="false" aria-label="' + esc(x.metric) + ", " + n + ' out of 10" data-metric="' + esc(x.metric) + '" data-why="' + esc(why) + '"><b class="sn">' + n + (dd ? '<span class="gd"' + (dd < 0 ? " data-down" : "") + ">" + (dd > 0 ? "+" : "−") + Math.abs(dd) + "</span>" : "") + '</b><span class="gl">' + esc(shortOf(x.metric)) + "</span></button></li>";
    }).join("") + "</ul>";
    var from = old ? "Scored on an earlier commit." : qa.codexPr ? "Scored with Codex’s findings from #" + esc(qa.codexPr) + "." : qa.noCodex ? "Scored without a Codex review." : qa.early ? "Scored early, before any Codex fixes." : "";
    return rows + (from ? '<p class="sc-n">' + from + "</p>" : "") + '<p class="why1" aria-live="polite"></p>';
  }

  /* Codex's own sentences are shown as text only. */
  var SEV = { major: "Major", unrated: "No priority", minor: "Minor" };
  var SEV_W = { major: "major", minor: "minor", unrated: "without a priority" };
  /* What became of each finding, by the last scoring run. Matched by file, line and severity, then by the sentence. */
  var CHK = {
    addressed: { label: "Addressed", svg: '<path d="M3 8.5l3.2 3L13 4.5"/>' },
    mitigated: { label: "Mitigated", svg: '<path d="M4 8h8"/>' },
    untouched: { label: "Untouched", svg: '<path d="M4 4l8 8M12 4l-8 8"/>' }
  };
  function checkOf(f, checks) {
    if (!Array.isArray(checks)) return null;
    var hit = checks.filter(function (k) { return k && k.path === f.path && (k.line || null) === (f.line || null) && k.severity === f.severity; })[0] ||
      checks.filter(function (k) { return k && k.text && k.text === f.text; })[0];
    return hit && CHK[hit.status] ? hit : null;
  }
  function markHTML(k) {
    return k ? '<span class="ck" data-ck="' + k.status + '"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + CHK[k.status].svg + "</svg></span>" : "";
  }
  /* How many of each severity, and what became of them once they were checked. bad: a major one isn't fixed. */
  function codexSum(fs, n, checks) {
    var bad = false, words = ["major", "minor", "unrated"].filter(function (sev) { return n[sev]; }).map(function (sev) {
      var mine = fs.filter(function (f) { return (SEV[f.severity] ? f.severity : "minor") === sev; }).map(function (f) { return (checkOf(f, checks) || {}).status; }), all = n[sev], w = " " + SEV_W[sev];
      function of(k) { return mine.filter(function (s) { return s === k; }).length; }
      var known = mine.length === all && mine.every(Boolean), done = of("addressed");
      if (sev === "major" && !(known && done === all)) bad = true;
      return !known ? all + w : done === all ? all + w + " fixed" : of("untouched") === all ? all + w + " not fixed" : of("mitigated") === all ? all + w + " partly fixed" : done + " of " + all + w + " fixed";
    });
    return { say: words.join(", ") || "no findings", bad: bad };
  }
  /* One line that opens to the findings. here(path): whether the file opens on this page. One that doesn't is named,
     with no button to nowhere. */
  function codexHTML(c, checks, here) {
    function top(w, a) { return '<div class="cx-h"><h3>' + w + "</h3>" + (a || "") + "</div>"; }
    if (!c) return top("Final Codex") + '<p class="dk-muted">Shows here once their fork can be read.</p>';
    if (c.error) return top("Final Codex") + '<p class="dk-muted">Couldn’t read Codex’s review just now.</p>';
    var GH_CX = /^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+\/pull\/\d+(#pullrequestreview-\d+)?$/;
    function link(u, w) { return GH_CX.test(String(u || "")) ? '<a class="gh" href="' + esc(u) + '" target="_blank" rel="noopener" aria-label="' + w + '" title="' + w + '">' + pic("out") + "</a>" : ""; }
    // Findings from another pull request into main this week, named, until this one has its own.
    var e = c.status !== "reviewed" && c.earlier && c.earlier.fromPr ? c.earlier : null, not = c.status === "limited" ? "Codex hit its limit on this pull request." : "", note = "";
    if (c.status !== "reviewed" && !e) return top("No final Codex review yet", link(c.url, "Open on GitHub")) + (not ? '<p class="dk-muted">' + not + "</p>" : "");
    if (e) note = top("No final Codex review yet") + '<p class="dk-muted">' + (not || "Codex hasn’t reviewed this pull request.") + " These findings are from #" + esc(e.fromPr) + ", reviewed " + esc(when(e.reviewedAt)) + ".</p>";
    c = e || c;
    var fs = Array.isArray(c.findings) ? c.findings : [], n = {}, order = ["major", "minor", "unrated"];
    function sevOf(f) { return SEV[f.severity] ? f.severity : "minor"; }
    order.forEach(function (sev) { n[sev] = c.counts ? Number(c.counts[sev]) || 0 : fs.filter(function (f) { return sevOf(f) === sev; }).length; });
    var sum = codexSum(fs, n, checks), name = e ? "Codex on #" + esc(e.fromPr) : "Final Codex", out = e ? link(e.url, "Open #" + esc(e.fromPr) + " on GitHub") : link(c.url, "Open Codex’s review on GitHub");
    var say = '<span class="tk-c"' + (sum.bad ? " data-bad" : "") + ">" + sum.say + "</span>";
    var rows = order.map(function (sev) {
      return fs.filter(function (f) { return sevOf(f) === sev; }).map(function (f) {
        var k = checkOf(f, checks), at = f.path ? baseName(f.path) + (f.line ? " " + f.line : "") : "", kw = k && String(k.why || "").trim();
        return '<li data-s="' + sev + '"><p><b class="fs">' + SEV[sev] + "</b> " + esc(f.text || "") + "</p>" +
          (at || k ? '<div class="fnd-at">' + (at ? here && !here(f.path) ? "<span>" + esc(at) + "</span>" : '<button type="button" class="linkish" data-fp-jump="' + esc(f.path) + '" data-line="' + esc(f.line || "") + '">' + esc(at) + "</button>" : "") +
          (k ? '<span class="ck-w">' + markHTML(k) + "<span>" + esc(CHK[k.status].label + (kw ? ": " + kw : "")) + "</span></span>" : "") + "</div>" : "") + "</li>";
      }).join("");
    }).join("");
    if (!rows) return note + '<div class="cx-h"><h3>' + name + "</h3>" + say + out + "</div>";
    return note + '<div class="cx-h"><button type="button" class="cx-b" data-cx-open aria-expanded="false" aria-controls="fp-fnd">' + pic("chev") + "<span>" + name + "</span>" + say + "</button>" + out + '</div><ul class="fnd" id="fp-fnd" hidden>' + rows + "</ul>";
  }

  /* Where the pull request stands, from GitHub. done: merged or closed, so there's nothing left to approve.
     at: first, wait (changes asked for, nothing pushed since), final (they pushed after that) or approved.
     final: this is the last round, by that push or by the service's own count. */
  function stageOf(d) {
    var c = d.codex || {}, asked = Date.parse(c.changesRequestedAt || "") || 0, head = Date.parse(c.headAt || "") || 0;
    var ok = Date.parse(c.approvedAt || "") || 0, state = d.pr && d.pr.state;
    var approved = ok && ok > asked, out = { done: state === "merged" || state === "closed", at: "first", final: false, approvedAt: approved ? c.approvedAt : null };
    if (approved) { out.at = "approved"; out.pushedAt = head > ok ? c.headAt : null; }
    else if (asked && head > asked) { out.at = "final"; out.pushedAt = c.headAt; }
    else if (asked) out.at = "wait";
    out.final = out.at === "final" || !!(d.run && Number(d.run.round) >= 2);
    return out;
  }
  /* A Monday question's source: a file line or Codex finding opens the file there. */
  function srcHTML(src, d) {
    if (!src || !src.kind) return "";
    function jump(path, line) { return '<button type="button" class="linkish" data-fp-jump="' + esc(path) + '" data-line="' + esc(line || "") + '">' + esc(baseName(path) + (line ? " " + line : "")) + "</button>"; }
    if (src.kind === "file") return jump(src.ref, src.line);
    if (src.kind === "ticket") {
      var t = d && d.tickets && d.tickets[Number(src.ref) - 1];
      return "ticket " + esc(src.ref) + (t && t.title ? ", " + esc(t.title) : "");
    }
    if (src.kind === "codex") {
      var f = d && d.codex && Array.isArray(d.codex.findings) ? d.codex.findings[Number(src.ref) - 1] : null;
      return f && f.path ? jump(f.path, f.line) : "Codex finding " + esc(src.ref);
    }
    if (src.kind === "score") {
      var s = d && d.quality && d.quality.scores ? d.quality.scores.filter(function (x) { return x.metric === src.ref || shortOf(x.metric) === shortOf(src.ref); })[0] : null;
      var w0 = s ? wasOf(d.qualityRound1, s.metric) : null, n = s ? clamp10(s.score) : null;
      return esc(shortOf(src.ref)) + " score" + (n == null ? "" : ", " + (w0 != null && w0 !== n ? w0 + " then " + n : n));
    }
    return "";
  }
  /* Client and technical questions, each under its own heading. A question opens to its reason and its source.
     Questions written before Dec 21 carry no kind and show as one list, as before. */
  var KIND_HEAD = { client: "Client", technical: "Technical" };
  /* What a question is about, in a word: its ticket, else the kind of source. */
  function tagOf(src, d) {
    if (!src || !src.kind) return "";
    if (src.kind === "ticket") return "T" + src.ref;
    if (src.kind === "score") return shortOf(src.ref);
    var f = src.kind === "codex" ? ((d.codex && d.codex.findings) || [])[Number(src.ref) - 1] : { path: src.ref }, t = f && f.path ? tagsOf(d, fileOf(d, f.path))[0] : 0;
    return t ? "T" + t : src.kind === "codex" ? "Codex" : "Code";
  }
  function mondayHTML(d, busy, err) {
    if (busy) return '<p class="dk-muted" role="status">Writing questions from the changed code…</p>';
    var q = d.questions, id = 0;
    function list(items) {
      return '<ul class="mq">' + items.map(function (x) {
        var s = srcHTML(x.source, d), tag = tagOf(x.source, d), n = "fp-mq-" + id++, k = x.source && x.source.kind, t = k === "ticket" && d.tickets && d.tickets[Number(x.source.ref) - 1];
        var ask = (tag ? '<span class="tk-id">' + esc(tag) + "</span>" : "") + "<span>" + esc(x.text) + "</span>";
        if (!s && !x.why) return '<li><p class="mq-b">' + ask + "</p></li>";
        return '<li><button type="button" class="mq-b" data-mq aria-expanded="false" aria-controls="' + n + '">' + ask + '</button><div class="mq-w" id="' + n + '" hidden>' + (x.why ? "<p>" + esc(x.why) + "</p>" : "") +
          (t ? '<button type="button" class="linkish" data-open-tk="' + esc(x.source.ref) + '">Open T' + esc(x.source.ref) + "</button>" : s ? "<p>" + (/data-fp-jump/.test(s) ? "Open " + s : "From " + s + ".") + "</p>" : "") + "</div></li>";
      }).join("") + "</ul>";
    }
    if (q && q.items && q.items.length) {
      if (!q.items.some(function (x) { return KIND_HEAD[x.kind]; })) return list(q.items);
      return ["client", "technical"].map(function (k) {
        var mine = q.items.filter(function (x) { return (KIND_HEAD[x.kind] ? x.kind : "client") === k; });
        return mine.length ? "<h4>" + KIND_HEAD[k] + "</h4>" + list(mine) : "";
      }).join("");
    }
    return '<p class="dk-muted">' + esc(err || "Written with the scores once Claude Sonnet runs.") + "</p>";
  }

  /* Which pull request is showing (Charles, Dec 10: "can we just have the same view on a non-dev PR just
     mention there's no need for review as it's not to main"). d.view is "final" or "dev". */
  var DEV_WORD = { merged: "merged", open: "open", closed: "closed" };
  function pickHTML(d) {
    var opts = [];
    if (d.pr && d.pr.number && d.pr.state !== "missing") opts.push({ n: d.pr.number, w: "#" + d.pr.number + " into main" });
    (d.devPrs || []).slice().sort(function (a, b) { return b.number - a.number; }).forEach(function (p) { opts.push({ n: p.number, w: "#" + p.number + " into dev, " + (DEV_WORD[p.state] || p.state) }); });
    if (opts.length < 2) return "";
    var cur = d.view === "dev" && d.devPr ? d.devPr.number : d.pr && d.pr.number;
    return '<label class="fp-pick"><span class="vh">Pull request</span><select data-fp-pr>' + opts.map(function (o) {
      return '<option value="' + esc(o.n) + '"' + (o.n === cur ? " selected" : "") + ">" + esc(o.w) + "</option>";
    }).join("") + "</select></label>";
  }
  function devNote(d, cur) {
    var main = d.pr && d.pr.number && d.pr.state !== "missing" ? "Their pull request into main is #" + esc(d.pr.number) + "." : d.week >= cur ? "Their pull request into main is due Friday at 12:00 PM." : "There was no pull request into main this week.";
    return '<p class="fp-devnote" role="note"><b>Into dev, not main, so it needs no review.</b> ' + main + "</p>";
  }

  /* Week switch: Week 1 to this week. A past week shows its stored pull request, files and Monday questions. */
  function weeksHTML(week, cur) {
    var last = Math.min(10, Math.max(cur || 0, week || 0));
    if (last < 2) return "";
    var h = "";
    for (var w = 1; w <= last; w++) {
      h += '<button type="button" data-fp-wk="' + w + '" aria-pressed="' + (w === week) + '">Week ' + w + (w === cur ? '<span class="vh">, this week</span>' : "") + "</button>";
    }
    // The shared switch for up to 4 weeks; more than that is the shared row of tabs (next/shell.css).
    return '<div class="fp-weeks ' + (last > 4 ? "tabrow" : "switcher") + '" role="group" aria-label="Week to review">' + h + "</div>";
  }
  /* The top line. The other pull requests into main are said once, here. */
  function prHTML(d, isDev) {
    var pr = isDev ? d.devPr : d.pr, r = d.run || {}, num = "#" + esc(pr.number), url = String(pr.url || ""), more = !isDev && Number(pr.otherMain) ? " " + otherWord(Number(pr.otherMain)) + "." : "";
    var state = isDev ? " " + (DEV_WORD[pr.state] || String(pr.state)).replace(/^./, function (c) { return c.toUpperCase(); }) + "." : pr.state === "open" ? "" : " " + (WORD[pr.state] || String(pr.state)) + (pr.state === "merged" && pr.mergedAt ? " " + when(pr.mergedAt) : "") + ".";
    return '<div class="rv-pr"><p class="rv-t">' + (GH.test(url) ? '<a class="rv-n" href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="Pull request ' + num + ' on GitHub">' + num + pic("out") + "</a>" : '<b class="rv-n">' + num + "</b>") + " <b>" + esc(pr.title || "") + "</b></p>" +
      '<p class="dk-muted fp-sub">' + (isDev ? "Into dev." : "dev into main.") + esc(state) + (!isDev && r.dueAt ? " Due " + esc(dueWord(r.dueAt)) + "." : "") +
      (!isDev && r.prLate ? ' <b class="late">Opened after the noon deadline.</b>' : "") + (!isDev && r.fixLate ? ' <b class="late">Fix pushed after 2 PM.</b>' : "") + esc(more) + "</p></div>";
  }
  function blockHTML(d, cur, st, tab) {
    var pr = d.pr;
    var fork = d.fork && d.fork.reason ? '<p class="fp-note">' + esc(failWord(d.fork.reason)) + "</p>" : "";
    var isDev = !!(d.view === "dev" && d.devPr);
    if (!isDev && (!pr || pr.state === "missing")) {
      var other = pr && pr.otherMain ? " " + plural(pr.otherMain, "other pull request", "other pull requests") + " into main, not counted." : "";
      return '<div class="ld-blk fp fp8"><div class="rv-top">' + weeksHTML(d.week, cur) + '</div><div class="rv-card">' + fork + "<p>" + (fork ? "" : d.week >= cur ? "No pull request yet this week. The one into main is due Friday at 12:00 PM." : "No pull request into main for this week.") + esc(other) + "</p></div></div>";
    }
    return '<div class="ld-blk fp fp8"' + (isDev ? " data-fp-dev" : "") + '><div class="rv-top">' + weeksHTML(d.week, cur) + prHTML(d, isDev) + pickHTML(d) +
      (isDev ? "" : '<section class="fp-qa" aria-label="Scores">' + scoresHTML(d) + "</section>") + "</div>" + (isDev ? devNote(d, cur) : "") + fork +
      '<div class="rv-cols"><section class="rv-list" aria-label="Tickets' + (isDev ? " and files" : ", files and questions") + '">' + listHTML(d, st, isDev, tab) + "</section>" +
      '<section class="rv-file" aria-label="The change"><div class="rv-head" data-rv-head hidden></div><p class="dk-muted" data-rv-none hidden></p></section>' +
      (isDev ? "" : '<section class="rv-bar" id="fp-rv" aria-label="Your review"></section>') + "</div></div>";
  }
  function scoresHTML(d) { return qualityHTML(d.quality, scoreNote(d), d.qualityRound1, !!(d.run && d.run.briefOnEarlierCommit)) + scoreNowHTML(d) + rescoreHTML(d) + skipHTML(d); }
  /* Who wrote the notes and scores, at the foot of the panel. */
  function creditWord(d) {
    return d.view === "dev" || !d.quality || !d.quality.scores ? "" : "Ticket notes and scores by Sonnet.";
  }
  function credit(box, d) {
    var ld = box.closest && box.closest(".ld"), at = ld && ld.querySelector("[data-fp-by]"), word = creditWord(d);
    if (at) at.innerHTML = word ? pic("ai") + "<span>" + word + "</span>" : "";
  }
  function scoreNote(d) { return d.run && !d.run.open && d.run.waitingOn === "fix" ? HELD.waiting_on_fix() : scoredAfter(d.run && d.run.after); }

  /* The viewer for one changed file. Changes shows each change with 3 lines around it; unchanged stretches over 6 lines
     fold into one "N unchanged lines" row. Whole file shows every line with changes marked.
     Folds fill from the whole file (view=whole); without it, only the changes show. */
  var CTX_FOLD = 6;
  /* GitHub's patch as hunks: { first, last, where, lines: [{ k: ctx|add|del, n, o, t }] }. n is the new-side
   line (blank on a removed line), o the old-side line (a removed or unchanged line). */
  function hunksOf(patch) {
    var hs = [], h = null, n = 0, o = 0;
    String(patch || "").split("\n").forEach(function (raw) {
      var m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(raw);
      if (m) { o = Number(m[1]); n = Number(m[2]); h = { start: n, where: m[3].replace(/^\s*(?:async\s+)?(?:def|function|class)\s+/, "").replace(/[\s(:{].*$/, ""), lines: [] }; hs.push(h); return; }
      if (!h || raw.charAt(0) === "\\") return;
      var c = raw.charAt(0);
      if (c === "+") h.lines.push({ k: "add", n: n++, t: raw.slice(1) });
      else if (c === "-") h.lines.push({ k: "del", n: "", o: o++, t: raw.slice(1) });
      else h.lines.push({ k: "ctx", n: n++, o: o++, t: raw.slice(1) });
    });
    hs.forEach(function (x) {
      var ns = x.lines.filter(function (l) { return l.n !== ""; });
      x.first = ns.length ? ns[0].n : x.start; x.last = ns.length ? ns[ns.length - 1].n : x.start;
    });
    return hs.filter(function (x) { return x.lines.length; });
  }
  /* Rows to draw: { gap: lines } between hunks (from the whole file) and { hunk: i, h }. With no whole
     file, or one that doesn't match the patch, the gaps are left out. */
  function rowsOf(patch, whole) {
    var hs = hunksOf(patch), rows = [], W = null, at = 1;
    if (typeof whole === "string") {
      W = whole.replace(/\n$/, "").split("\n");
      var fits = hs.every(function (h) { return h.lines.every(function (l) { return l.n === "" || W[l.n - 1] === l.t; }); });
      if (!fits) W = null;
    }
    function plain(a, b) { var out = []; for (var i = a; i <= b; i++) out.push({ k: "ctx", n: i, t: W[i - 1] }); return out; }
    hs.forEach(function (h, i) {
      if (W && h.first > at) rows.push({ gap: plain(at, h.first - 1) });
      rows.push({ hunk: i, h: h });
      at = h.last + 1;
    });
    if (W && at <= W.length) rows.push({ gap: plain(at, W.length) });
    if (W && !hs.length) rows.push({ gap: plain(1, W.length) });
    return { rows: rows, hunks: hs.length, total: W ? W.length : 0, whole: !!W };
  }
  /* The scanner is next/code-colors.js, shared with the lessons: one line in, a list of { c: class, t: text } out, drawn
     with textContent, never HTML. trainer.html loads it first. */
  var CC = root.FDECodeColors || require("../../next/code-colors.js");
  var specOf = CC.specOf, scanLine = CC.scanLine;
  /* Color every line of a viewer model in file order. Removed lines are colored without moving the
     state on, since the lines after them belong to the new file. Skipped past 6000 lines. */
  function colorModel(model, path) {
    var sp = specOf(path);
    if (!sp || !model) return;
    var all = [];
    model.rows.forEach(function (r) { (r.gap || r.h.lines).forEach(function (l) { all.push(l); }); });
    if (all.length > 6000) return;
    var st = { blk: "", d: 0 };
    all.forEach(function (l) {
      if (String(l.t).length > 1500) { l.p = null; return; }
      if (l.k === "del") { l.p = scanLine(l.t, sp, { blk: st.blk, d: st.d }); return; }
      l.p = scanLine(l.t, sp, st);
    });
  }
  /* One code line: its number (a button when GitHub can take a comment on the line), the +/− sign and the code. cm says
     the line is inside a change; GitHub refuses a comment anywhere else. */
  function lineEl(doc, l, cm) {
    var ln = doc.createElement("div"); ln.className = "ln"; ln.setAttribute("data-k", l.k === "add" || l.k === "del" ? l.k : "");
    if (typeof l.n === "number") ln.setAttribute("data-n", String(l.n));
    var key = cm ? keyOf(l) : "";
    var nb = doc.createElement("button"); nb.type = "button"; nb.className = "lnb"; nb.textContent = String(l.k === "del" ? l.o || "" : l.n);
    if (key) { nb.setAttribute("aria-label", "Comment on " + lineWord(key)); nb.setAttribute("data-ck", key); ln.setAttribute("data-ck", key); }
    else nb.disabled = true;
    var sg = doc.createElement("i"); sg.textContent = l.k === "add" ? "+" : l.k === "del" ? "−" : "";
    ln.appendChild(nb); ln.appendChild(sg);
    // Code is drawn as text only; colored parts are spans with textContent.
    var tx = doc.createElement("span"); tx.className = "tx";
    if (l.p && l.p.length) l.p.forEach(function (x) { if (!x.c) { tx.appendChild(doc.createTextNode(x.t)); return; } var sx = doc.createElement("span"); sx.className = "cc-" + x.c; sx.textContent = x.t; tx.appendChild(sx); });
    else tx.appendChild(doc.createTextNode(l.t));
    ln.appendChild(tx);
    return ln;
  }
  /* "N unchanged lines", not a control. Whole file shows them. */
  function foldEl(doc, lines) {
    var f = doc.createElement("div"); f.className = "fold"; f.textContent = plural(lines.length, "unchanged line", "unchanged lines");
    return f;
  }
  /* Draw rows into code. view: "changes" folds, "whole" draws every line. */
  function drawRows(doc, code, model, view, cm) {
    code.textContent = "";
    model.rows.forEach(function (r) {
      if (r.gap) {
        if (view === "whole" || r.gap.length <= CTX_FOLD) r.gap.forEach(function (l) { code.appendChild(lineEl(doc, l)); });
        else code.appendChild(foldEl(doc, r.gap));
        return;
      }
      // Every changed line shows, however long the run (Charles, Dec 10: no "Show more lines" click first).
      r.h.lines.forEach(function (l) { code.appendChild(lineEl(doc, l, cm)); });
    });
  }

  /* One file. mk = { done(), toggle(), count() } for its Reviewed mark. */
  var JUMP = '<button type="button" data-cj="-1" aria-label="Previous comment"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 15l6-6 6 6"/></svg></button><span class="num" role="status"></span>' +
    '<button type="button" data-cj="1" aria-label="Next comment"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6"/></svg></button>';
  function partsOf(base, f) {
    var q = base + "&path=" + encodeURIComponent(f.path);
    return f.status === "removed" ? [q + "&view=changes"] : [q + "&view=changes", q + "&view=whole"];
  }
  function viewerFor(doc, read1, base, pane, f, rv, mk) {
    var view = "changes", model = null, stop = "";
    pane.textContent = "";
    var bar = doc.createElement("div"); bar.className = "fv-bar";
    var name = doc.createElement("h3"); name.className = "fv-p"; name.textContent = f.path;
    var facts = doc.createElement("span"); facts.className = "fr-d num"; facts.innerHTML = addsHTML(f);
    var gh = doc.createElement("span"); gh.className = "fv-gh"; gh.innerHTML = ghIcon(f.url, f.path, f.prUrl);
    var seen = doc.createElement("span"); seen.className = "dk-muted num fv-n"; seen.setAttribute("data-fp-seen-n", ""); seen.setAttribute("aria-live", "polite"); seen.textContent = mk ? mk.count() : "";
    var whole = doc.createElement("button"); whole.type = "button"; whole.className = "btn btn-sm"; whole.textContent = "Whole file"; whole.setAttribute("data-v", "whole");
    var mark = doc.createElement("button"); mark.type = "button"; mark.className = "btn btn-sm mark";
    mark.hidden = !mk; // a file outside the picks opens here too, and isn't counted
    function markWord() { var on = !!(mk && mk.done()); mark.setAttribute("aria-pressed", String(on)); mark.textContent = on ? "Reviewed, undo" : "Mark reviewed"; }
    markWord();
    var acts = doc.createElement("div"); acts.className = "fv-acts";
    var jump = doc.createElement("div"); jump.className = "fv-jump"; jump.setAttribute("role", "group"); jump.setAttribute("aria-label", "Comments"); jump.innerHTML = JUMP; jump.hidden = true;
    [jump, seen, whole, mark].forEach(function (x) { acts.appendChild(x); });
    [name, facts, gh, acts].forEach(function (x) { bar.appendChild(x); });
    var hint = doc.createElement("p"); hint.className = "fv-hint";
    var lost = doc.createElement("p"); lost.className = "fv-hint fv-lost"; lost.tabIndex = -1; lost.hidden = true;
    var wrap = doc.createElement("div"); wrap.className = "fv-code"; wrap.tabIndex = 0; wrap.setAttribute("role", "region"); wrap.setAttribute("aria-label", f.path);
    var code = doc.createElement("div"); code.className = "code-in"; code.setAttribute("data-path", f.path);
    wrap.appendChild(code);
    var foot = doc.createElement("div"); foot.className = "fv-foot"; foot.setAttribute("role", "status");
    [bar, lost, hint, wrap, foot].forEach(function (x) { pane.appendChild(x); });
    whole.hidden = true; hint.hidden = true;
    var cm = rv ? { rv: rv, path: f.path } : null;
    function draw() {
      whole.setAttribute("aria-pressed", String(view === "whole"));
      drawRows(doc, code, model, view, cm);
      var all = lines();
      rove(all.filter(function (b) { return b.getAttribute("data-ck") === stop; })[0] || all[0]);
      lost.hidden = true;
      if (rv) rv.paint(code, f.path);
      tell();
    }
    function tell() {
      hint.hidden = !rv || !lines().length || offers(rv.d);
      hint.textContent = "Suggested comments show here once it’s scored.";
    }
    function lines() { return Array.prototype.slice.call(code.querySelectorAll("button.lnb[data-ck]")); }
    // One line is the Tab stop; the arrow keys, a press or a jump move it.
    function rove(to) { if (to) { lines().forEach(function (b) { b.tabIndex = b === to ? 0 : -1; }); stop = to.getAttribute("data-ck"); } }
    drawRows(doc, code, { rows: [] }, view, null);
    code.addEventListener("keydown", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button.lnb") : null, all = b ? lines() : [], i = all.indexOf(b);
      var n = { ArrowDown: Math.min(i + 1, all.length - 1), ArrowUp: Math.max(i - 1, 0), Home: 0, End: all.length - 1 }[e.key];
      if (i < 0 || n == null) return;
      e.preventDefault(); rove(all[n]); all[n].focus();
    });
    code.addEventListener("focusin", function (e) { rove(e.target && e.target.closest ? e.target.closest("button.lnb[data-ck]") : null); });
    /* A long file opens on its edits. Only the change's own scroll box moves, never the page. */
    function showEdits() {
      var el = code.querySelector('.ln[data-k="add"], .ln[data-k="del"]'), card = pane.parentNode;
      if (!el || !el.getBoundingClientRect || !card || !(card.scrollHeight > card.clientHeight + 1)) return;
      var r = el.getBoundingClientRect(), c = card.getBoundingClientRect();
      if (r.height && (r.top < c.top || r.bottom > c.bottom - 40)) card.scrollTop += r.top - c.top - c.height / 2;
    }
    if (rv) code.addEventListener("click", function (e) { rv.click(e, code, f.path); });
    mark.addEventListener("click", function () { if (mk) mk.toggle(); markWord(); });
    function pick(v) { view = v; draw(); showEdits(); }
    whole.addEventListener("click", function () { pick(view === "whole" ? "changes" : "whole"); });
    var wantWhole = f.status !== "removed";
    function read() {
      foot.textContent = "Loading…";
      pane._fpReady = Promise.all(partsOf(base, f).map(read1)).then(function (r) {
        var ch = r[0] && r[0].data ? r[0].data : {}, wh = r[1] && r[1].ok && r[1].data ? r[1].data : null;
        var patch = r[0] && r[0].ok && typeof ch.text === "string" ? ch.text : null;
        // A cut patch can't say what changed past the cut, so its gaps aren't filled from the whole file.
        var all = wh && typeof wh.text === "string" && !ch.cut ? wh.text : null;
        if (patch == null && all == null) {
          var e = ch.error || (wh && wh.error) || (r[0] && r[0].status) || "no answer";
          foot.textContent = ch.note || (e === "too_big" ? "The file is too large to show here. Open it on GitHub." : e === "not_text" || e === "no_patch" ? "GitHub has no text changes for this file. Open it on GitHub." : "Couldn’t load it (" + e + "). ");
          if (/^Couldn’t load it/.test(foot.textContent)) { var again = doc.createElement("button"); again.type = "button"; again.className = "btn btn-sm"; again.textContent = "Try again"; again.addEventListener("click", function () { read(); wrap.focus(); }); foot.appendChild(again); }
          return;
        }
        model = rowsOf(patch || "", all); // no patch but a whole file: shown plain
        colorModel(model, f.path);
        if (!patch) view = "whole";
        whole.hidden = !patch || !model.whole || f.status === "added";
        foot.textContent = ch.cut ? "Only the first part of the changes is shown. Open on GitHub for the rest."
          : !patch ? (ch.note || "GitHub sent no line changes for this file.")
          : !model.whole && wantWhole ? "Only the changed parts can be shown for this file." : "";
        draw(); showEdits();
      });
    }
    read();
    return { hint: function () { if (model) tell(); }, seen: function (w) { if (mk) seen.textContent = w; },
      jump: function (w) { var say = jump.querySelector("span"); jump.hidden = !w; if (say.textContent !== w) say.textContent = w; },
      stop: function (key) { if (key) stop = key; return stop; },
      // The line, or null. A key is a line in the change itself; a plain number inside a fold opens the whole file.
      line: function (line, key) {
        function at() { return key ? code.querySelector('.ln[data-ck="' + key + '"]') : line ? code.querySelector('.ln[data-n="' + line + '"]') : null; }
        lost.hidden = true;
        if (!at() && !key && line && model && model.whole && view !== "whole") pick("whole");
        return at();
      },
      // Says a line isn't here. False when the file itself didn't load, which says so already.
      gone: function (line, key) {
        if (!model) return false;
        lost.textContent = lineWord(key || "RIGHT:" + line).replace(/^./, function (c) { return c.toUpperCase(); }) + " isn’t in the change shown here.";
        lost.hidden = false; lost.focus();
        var file = lost.closest(".rv-file");
        if (file) file.scrollTop = 0; // clear of the file's own bar, which stays on top
        return true;
      } };
  }

  /* ---- Your review. Sent as { event, body, comments, pr, sha, ... }: pr and sha are the ones on screen, so a review
     never lands on a commit the trainer hasn't seen. ---- */
  var LIM = { body: 4000, comment: 2000, comments: 25 };
  var EVENT = { COMMENT: "comment", REQUEST_CHANGES: "request for changes", APPROVE: "approval" };
  var RV_URL = /^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+\/pull\/\d+(#pullrequestreview-\d+)?$/;
  var RV_FAIL = {
    review_not_configured: "Sending reviews isn’t switched on yet: the review key isn’t set on the server.",
    not_in_pr: "One comment is on a file this pull request doesn’t change. Remove it and try again.",
    bad_line: "One comment points at a line GitHub can’t place. Remove it and try again.",
    empty_comment: "One line comment is empty.", needs_summary: "Write a summary when you request changes.",
    empty_review: "Write a summary or add a line comment first.", body_too_long: "The summary is too long.",
    comment_too_long: "A line comment is too long.", too_many_comments: "That’s more line comments than one review takes (25).",
    token_refused: "GitHub refused the review key. It may have expired.", pr_not_found: "GitHub can’t find this pull request now.",
    no_final_pr: "There’s no pull request into main to review for this week.", not_linked: "They haven’t linked their fork.",
    not_reviewable: "This pull request can’t take a review from the desk.", github_unavailable: "GitHub didn’t answer, so it may have posted. Check the pull request on GitHub before you send it again.",
    rate_limited: "GitHub is busy. Try again in a few minutes.",
    pr_moved: "They pushed or opened a new pull request since you opened this. Nothing was sent. Refresh the page; your comments are kept."
  };
  function keyOf(l) {
    if (l.k === "del") return l.o ? "LEFT:" + l.o : "";
    return typeof l.n === "number" ? "RIGHT:" + l.n : "";
  }
  function lineWord(key) { var p = String(key).split(":"); return (p[0] === "LEFT" ? "removed line " : "line ") + p[1]; }
  function baseName(p) { return String(p).split("/").pop(); }
  /* A review being written is kept in this browser until it's posted, one per learner and week, with the commit it was
     written on. If they push, it stays and says so, since a line may have moved. Nothing here is sent anywhere.
     typing holds a line comment that is open and not added yet. unsure is a send whose answer never came: { pr, at }.
     A page that doesn't know either leaves it out. */
  function draftKey(id, week) { return "fde_fp_draft:" + id + ":" + week; }
  function savedDraft(id, week) {
    try {
      var v = JSON.parse(root.localStorage.getItem(draftKey(id, week)) || "null");
      if (!v || !Array.isArray(v.comments)) return null;
      var ok = v.comments.filter(function (c) { return c && typeof c.path === "string" && typeof c.body === "string" && /^(LEFT|RIGHT):\d+$/.test(c.key) && Number(c.line) > 0; });
      var typing = {};
      if (v.typing && typeof v.typing === "object") Object.keys(v.typing).forEach(function (k) { var t = v.typing[k]; if (/\|(LEFT|RIGHT):\d+$/.test(k) && t && typeof t.text === "string") typing[k] = { text: t.text, sid: String(t.sid || ""), on: 1 }; });
      var u = v.unsure && Number(v.unsure.pr) > 0 && Number(v.unsure.at) > 0 ? { pr: Number(v.unsure.pr), at: Number(v.unsure.at) } : null;
      return { comments: ok, body: typeof v.body === "string" ? v.body : "", event: EVENT[v.event] ? v.event : "COMMENT", sha: String(v.sha || ""), sg: v.sg && typeof v.sg === "object" ? v.sg : {}, approvedAt: v.approvedAt || null, approvedSha: String(v.approvedSha || ""), typing: typing, unsure: u };
    } catch (e) { return null; }
  }
  function typed(st) { return Object.keys(st.typing || {}).filter(function (k) { return st.typing[k].on && st.typing[k].text.trim(); }); }
  function written(st) { return !!(st.comments.length || st.body || typed(st).length); }
  function saveDraft(st) {
    if (!st.key) return;
    try {
      var more = typed(st), v = { comments: st.comments, body: st.body, event: st.event, sha: st.sha, sg: st.sg || {}, approvedAt: st.approvedAt || null, approvedSha: st.approvedSha || "" };
      if (more.length) { v.typing = {}; more.forEach(function (k) { v.typing[k] = { text: st.typing[k].text, sid: st.typing[k].sid || "" }; }); }
      if (st.unsure) v.unsure = { pr: st.unsure.pr, at: st.unsure.at };
      if (!written(st) && !st.unsure && !Object.keys(st.sg || {}).length && !st.approvedAt) root.localStorage.removeItem(st.key);
      else root.localStorage.setItem(st.key, JSON.stringify(v));
    } catch (e) { /* private mode: the review lasts as long as this page */ }
  }
  function draftFor(id, week, sha) {
    var k = id + ":" + week, st = S.drafts[k];
    if (!st) { st = S.drafts[k] = savedDraft(id, week) || { comments: [], body: "", event: "COMMENT", sha: sha || "" }; st.key = draftKey(id, week); }
    var lines = st.comments.length || typed(st).length;
    st.stale = !!(lines && sha && st.sha && st.sha !== sha);
    if (!lines) st.sha = sha || "";
    return st;
  }

  /* What a suggestion ties to, in plain words: a score, a signed-off ticket, a Codex finding. */
  function tiesOf(s, d) {
    var t = s.ties || {}, out = [];
    if (t.metric) {
      var sc = d && d.quality && d.quality.scores ? d.quality.scores.filter(function (x) { return x.metric === t.metric; })[0] : null;
      out.push(esc(shortOf(t.metric)) + " score" + (sc ? ", " + clamp10(sc.score) + " of 10" : ""));
    }
    if (t.ticket && d && d.tickets && d.tickets[t.ticket - 1]) out.push("Ticket " + esc(t.ticket) + ", " + esc(d.tickets[t.ticket - 1].title));
    if (t.codex && d && d.codex && Array.isArray(d.codex.findings) && d.codex.findings[t.codex - 1]) {
      var f = d.codex.findings[t.codex - 1], k = checkOf(f, d.codexChecks);
      out.push("Codex " + esc(SEV_W[f.severity] || "minor") + " finding" + (k ? ", " + esc(CHK[k.status].label.toLowerCase()) : ""));
    }
    return out;
  }
  /* The "?" on a suggestion: the lines it was written from, why it matters, and why it made the cut. */
  function sugWhyHTML(s, d) {
    var q = Array.isArray(s.quote) ? s.quote.filter(function (x) { return x && typeof x.t === "string"; }).slice(0, 6) : [];
    var ties = tiesOf(s, d), sp = specOf(s.path), at = { blk: "", d: 0 };
    function code(t) { return sp ? scanLine(t, sp, at).map(function (x) { return x.c ? '<span class="cc-' + x.c + '">' + esc(x.t) + "</span>" : esc(x.t); }).join("") : esc(t); }
    return (q.length ? '<p class="sw-h">The lines it read</p><pre class="sw-code">' + q.map(function (x) { return '<span class="sw-n">' + esc(x.n) + "</span>" + code(x.t); }).join("\n") + "</pre>" : "") +
      (s.why ? '<p class="sw-h">Why it matters</p><p>' + esc(s.why) + "</p>" : "") +
      (s.over ? '<p class="sw-h">Why this one</p><p>' + esc(s.over) + "</p>" : "") +
      (ties.length ? '<p class="sw-t">' + ties.join(". ") + ".</p>" : "");
  }
  /* The comment store for one mounted pull request. A comment sits under its line in the code, with Edit and Remove. */
  function makeReview(doc, st, box, d) {
    // onChange: the comments or suggestions changed. onTyping: only the words in an open comment box did.
    var rv = { st: st, onChange: null, onTyping: null, d: d || null };
    if (!st.sg) st.sg = {}; // suggestion id -> "ok" (added, in st.comments), "no" (dismissed) or "done" (posted)
    if (!st.typing) st.typing = {}; // path|key -> an open comment box: { text, sid, on: typed in }
    rv.sugs = sugItems(d);
    function sugById(id) { for (var i = 0; i < rv.sugs.length; i++) if (rv.sugs[i].id === id) return rv.sugs[i]; return null; }
    function sugKey(s) { return (s.side === "LEFT" ? "LEFT:" : "RIGHT:") + s.line; }
    // After Score again: a new suggestion that says word for word what an approved comment on the same line says
    // is that comment, so it counts as approved and isn't offered twice.
    rv.sugs.forEach(function (s) {
      if (st.sg[s.id]) return;
      var c = st.comments.filter(function (x) { return x.path === s.path && x.key === sugKey(s) && x.body === s.body; })[0];
      if (c) { c.from = s.id; st.sg[s.id] = "ok"; }
    });
    rv.pending = function () { return rv.sugs.filter(function (s) { return !st.sg[s.id]; }); };
    function find(path, key) { for (var i = 0; i < st.comments.length; i++) if (st.comments[i].path === path && st.comments[i].key === key) return i; return -1; }
    function lnOf(code, key) { return code.querySelector('.ln[data-ck="' + key + '"]'); }
    function after(ln) { var a = ln; while (a.nextElementSibling && a.nextElementSibling.classList.contains("cmt")) a = a.nextElementSibling; return a; }
    function btn(cls, word, attr) { var b = doc.createElement("button"); b.type = "button"; b.className = cls; b.textContent = word; b.setAttribute(attr, ""); return b; }
    function row(cls, key, lead, text) {
      var n = doc.createElement("div"); n.className = cls; n.setAttribute("data-ck", key);
      var w = doc.createElement("span"); w.className = "cmt-w"; w.innerHTML = lead; n.appendChild(w);
      var t = doc.createElement("p"); t.textContent = text; n.appendChild(t);
      var a = doc.createElement("span"); a.className = "cmt-acts"; n.appendChild(a);
      return { n: n, a: a };
    }
    rv.paint = function (code, path) {
      Array.prototype.slice.call(code.querySelectorAll(".cmt")).forEach(function (n) { if (!n.classList.contains("edit") || !st.typing[path + "|" + n.getAttribute("data-ck")]) n.parentNode.removeChild(n); });
      st.comments.forEach(function (c) {
        if (c.path !== path || st.typing[path + "|" + c.key]) return;
        var ln = lnOf(code, c.key);
        if (!ln) return; // the line isn't in the change any more: still listed in the review bar
        var r = row("cmt", c.key, pic("say") + "Not on GitHub yet", c.body), e = btn("btn btn-sm", "Edit", "data-lc-edit"), x = btn("btn btn-sm", "Remove", "data-lc-del");
        e.setAttribute("aria-label", "Edit comment on " + lineWord(c.key)); x.setAttribute("aria-label", "Remove comment on " + lineWord(c.key));
        r.a.appendChild(e); r.a.appendChild(x);
        code.insertBefore(r.n, after(ln).nextSibling);
      });
      rv.pending().forEach(function (s) {
        var key = sugKey(s);
        if (s.path !== path || st.typing[path + "|" + key]) return;
        var ln = lnOf(code, key);
        if (!ln) return;
        var r = row("cmt sug", key, pic("spark") + "Suggested", s.body); r.n.setAttribute("data-sid", s.id);
        var hid = "sw-" + String(s.id).replace(/[^A-Za-z0-9_-]/g, ""), why = sugWhyHTML(s, rv.d);
        r.a.innerHTML = (why ? '<span class="sgq"><button type="button" class="btn btn-sm qm" data-sg-why aria-expanded="false" aria-controls="' + hid + '" aria-label="Why this comment is suggested">' + pic("why") + "</button>" +
          '<span class="sw" id="' + hid + '" role="note" tabindex="0">' + why + "</span></span>" : "") +
          '<button type="button" class="btn btn-sm" data-sg-edit>Edit</button><button type="button" class="btn btn-sm" data-sg-ok>Add to ' + esc(lineWord(key)) + '</button><button type="button" class="btn btn-sm qm" data-sg-no aria-label="Dismiss this suggestion">' + pic("x") + "</button>";
        code.insertBefore(r.n, after(ln).nextSibling);
      });
      Object.keys(st.typing).forEach(function (k) {
        var key = k.slice(k.lastIndexOf("|") + 1);
        if (k.slice(0, k.lastIndexOf("|")) === path && !formOf(code, key)) form(code, path, key);
      });
    };
    rv.paintAll = function () {
      if (box._fp && box._fp.rv !== rv) return; // the box shows another week now
      Array.prototype.forEach.call(box.querySelectorAll(".code-in[data-path]"), function (c) { rv.paint(c, c.getAttribute("data-path")); });
    };
    function changed() { saveDraft(st); rv.paintAll(); if (rv.onChange) rv.onChange(); }
    function formOf(code, key) { return code.querySelector('.cmt.edit[data-ck="' + key + '"]'); }
    function form(code, path, key) {
      var ln = lnOf(code, key), t = st.typing[path + "|" + key];
      if (!ln || !t) return null;
      var id = "lc-" + Math.random().toString(36).slice(2, 9);
      var f = doc.createElement("div"); f.className = "cmt edit"; f.setAttribute("data-ck", key);
      if (t.sid) f.setAttribute("data-sid", t.sid);
      var lb = doc.createElement("label"); lb.className = "vh"; lb.htmlFor = id; lb.setAttribute("for", id); lb.textContent = (find(path, key) > -1 ? "Edit comment on " : "Comment on ") + lineWord(key);
      var ta = doc.createElement("textarea"); ta.id = id; ta.rows = 2; ta.maxLength = LIM.comment; ta.value = t.text;
      ta.addEventListener("input", function () { t.text = ta.value; t.on = 1; saveDraft(st); if (rv.onTyping) rv.onTyping(); });
      var a = doc.createElement("div"); a.className = "cmt-acts";
      a.appendChild(btn("btn btn-sm", "Save", "data-lc-save")); a.appendChild(btn("btn btn-sm", "Cancel", "data-lc-cancel"));
      f.appendChild(lb); f.appendChild(ta); f.appendChild(a);
      code.insertBefore(f, after(ln).nextSibling);
      return ta;
    }
    function openForm(code, path, key, sid) {
      var old = formOf(code, key);
      if (old) { old.querySelector("textarea").focus(); return; }
      if (!lnOf(code, key)) return;
      var i = find(path, key), sg = sid ? sugById(sid) : null;
      st.typing[path + "|" + key] = { text: sg ? (i > -1 ? st.comments[i].body + "\n\n" : "") + sg.body : i > -1 ? st.comments[i].body : "", sid: sg ? sg.id : "" };
      rv.paint(code, path);
      var ta = formOf(code, key).querySelector("textarea");
      ta.focus();
      if (ta.value) ta.setSelectionRange(ta.value.length, ta.value.length);
    }
    function closeForm(code, path, key, focusLine) {
      delete st.typing[path + "|" + key];
      saveDraft(st);
      rv.paint(code, path);
      if (rv.onTyping) rv.onTyping();
      var b = focusLine && code.querySelector('button.lnb[data-ck="' + key + '"]');
      if (b) b.focus();
    }
    rv.click = function (e, code, path) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b) { // anywhere on a line that can take a comment, unless words are being selected
        var on1 = e.target && e.target.closest ? e.target.closest(".ln[data-ck]") : null, pick = root.getSelection && root.getSelection();
        if (on1 && !(pick && String(pick))) openForm(code, path, on1.getAttribute("data-ck"));
        return;
      }
      if (b.disabled) return;
      var holder = b.closest(".cmt"), key = b.getAttribute("data-ck") || (holder && holder.getAttribute("data-ck"));
      if (!key) return;
      var sid = holder && holder.getAttribute("data-sid");
      if (b.hasAttribute("data-sg-why")) { var on = b.getAttribute("aria-expanded") !== "true", sq = b.closest(".sgq"); b.setAttribute("aria-expanded", String(on)); if (on) sq.setAttribute("data-open", ""); else sq.removeAttribute("data-open"); placeWhy(sq); return; }
      if (b.hasAttribute("data-sg-edit") && sid) return openForm(code, path, key, sid);
      if (b.hasAttribute("data-sg-no") && sid) { st.sg[sid] = "no"; rv.paint(code, path); focusNear(code, key); return changed(); }
      if (b.hasAttribute("data-sg-ok") && sid) { approve(sugById(sid)); focusNear(code, key); return changed(); }
      if (b.classList.contains("lnb")) return openForm(code, path, key);
      var i = find(path, key);
      if (b.hasAttribute("data-lc-edit")) return openForm(code, path, key);
      if (b.hasAttribute("data-lc-del")) { if (i > -1) { if (st.comments[i].from) delete st.sg[st.comments[i].from]; st.comments.splice(i, 1); } closeForm(code, path, key, true); return changed(); }
      if (b.hasAttribute("data-lc-cancel")) return closeForm(code, path, key, true);
      if (b.hasAttribute("data-lc-save")) {
        var ta = holder.querySelector("textarea"), text = String(ta.value || "").trim();
        if (!text) { ta.focus(); return; }
        if (i < 0 && st.comments.length >= LIM.comments) { ta.setCustomValidity && ta.setCustomValidity("25 line comments is the most one review takes."); ta.reportValidity && ta.reportValidity(); return; }
        var p = key.split(":"), from = holder.getAttribute("data-sid") || (i > -1 ? st.comments[i].from : "");
        var c = { path: path, key: key, side: p[0], line: Number(p[1]), body: text };
        if (from) { c.from = from; st.sg[from] = "ok"; }
        if (i > -1) st.comments[i] = c; else st.comments.push(c);
        closeForm(code, path, key, true);
        return changed();
      }
    };
    /* Approve: the suggestion becomes one of the trainer's line comments, word for word. On a line that already
       has their comment, it is added under it. */
    function approve(s) {
      if (!s) return;
      var key = sugKey(s), i = find(s.path, key);
      if (i > -1) st.comments[i] = Object.assign({}, st.comments[i], { body: st.comments[i].body + "\n\n" + s.body, from: s.id });
      else st.comments.push({ path: s.path, key: key, side: key.split(":")[0], line: s.line, body: s.body, from: s.id });
      st.sg[s.id] = "ok";
    }
    function focusNear(code, key) {
      var b = code.querySelector('.cmt[data-ck="' + key + '"] [data-lc-edit]') || code.querySelector('button.lnb[data-ck="' + key + '"]');
      if (b) b.focus();
    }
    rv.approve = function (id) { approve(sugById(id)); changed(); };
    rv.dismiss = function (id) { st.sg[id] = "no"; changed(); };
    rv.remove = function (i) { if (st.comments[i] && st.comments[i].from) delete st.sg[st.comments[i].from]; st.comments.splice(i, 1); changed(); };
    rv.drop = function (k) { delete st.typing[k]; changed(); };
    // A posted review: what was sent goes, and anything written while it was on its way stays.
    rv.clear = function (sent, words) {
      var gone = sent || st.comments.slice(), from = {};
      gone.forEach(function (c) { if (c.from) from[c.from] = 1; });
      st.comments = st.comments.filter(function (c) { return gone.indexOf(c) < 0; });
      var kept = {}; st.comments.forEach(function (c) { if (c.from) kept[c.from] = 1; });
      rv.sugs.forEach(function (x) { if (!kept[x.id]) st.sg[x.id] = from[x.id] || st.sg[x.id] === "ok" || st.sg[x.id] === "done" ? "done" : "no"; });
      if (words == null || st.body === words) { st.body = ""; st.event = "COMMENT"; }
      st.stale = false; changed();
    };
    return rv;
  }

  /* The line comments still in this browser, the suggestions to check and the dismissed ones, behind one button. */
  function reviewListHTML(st, pend, here) {
    var n = st.comments.length, p = pend || [], gone = Object.keys(st.sg || {}).filter(function (k) { return st.sg[k] === "no"; }).length, half = typed(st);
    // A suggestion on a file to read is already on its ticket and under its line. One on another file may have no line to sit under.
    if (!n && !gone && !half.length && !p.some(function (s) { return s.aside || (here && !here(s.path)); })) return "";
    function jump(path, line, key) {
      var w = esc(baseName(path) + " " + line);
      return here && !here(path) ? "<b>" + w + "</b>" : '<button type="button" class="linkish" data-fp-jump="' + esc(path) + '" data-line="' + esc(line) + '" data-key="' + esc(key) + '">' + w + "</button>";
    }
    function list(h, rows) { return rows.length ? "<h4>" + h + '</h4><ul class="lcs">' + rows.join("") + "</ul>" : ""; }
    var said = [n ? plural(n, "line comment", "line comments") + " not on GitHub yet" : "", half.length ? half.length + " not saved" : "", p.length ? plural(p.length, "suggestion", "suggestions") + " to check" : "", !n && !p.length && !half.length ? plural(gone, "dismissed suggestion", "dismissed suggestions") : ""].filter(Boolean).join(", ");
    return '<button type="button" class="linkish lc-b" data-lc-list aria-expanded="' + !!st.list + '" aria-controls="fp-lcs">' + said + "</button>" +
      (st.stale && (n || half.length) ? '<p class="need">They pushed since you wrote these. Check each line still points where you meant.</p>' : "") +
      '<div class="lc-l" id="fp-lcs"' + (st.list ? "" : " hidden") + ">" +
      list("Your line comments", st.comments.map(function (c, i) {
        return "<li>" + jump(c.path, c.line, c.key) + "<span>" + esc(c.body) + '</span><button type="button" class="btn btn-sm qm" data-lc-gone="' + i + '" aria-label="Remove comment on ' + esc(baseName(c.path) + " " + lineWord(c.key)) + '">' + pic("x") + "</button></li>";
      })) +
      list("Not saved", half.map(function (k) { var at = k.lastIndexOf("|"), key = k.slice(at + 1); return "<li>" + jump(k.slice(0, at), key.split(":")[1], key) + "<span>" + esc(st.typing[k].text) + '</span><button type="button" class="btn btn-sm qm" data-lc-drop="' + esc(k) + '" aria-label="Remove the unsaved comment on ' + esc(baseName(k.slice(0, at)) + " " + lineWord(key)) + '">' + pic("x") + "</button></li>"; })) +
      list("Suggestions to check", p.map(function (c) {
        var at = esc(baseName(c.path) + " " + c.line);
        return "<li>" + jump(c.path, c.line, (c.side === "LEFT" ? "LEFT:" : "RIGHT:") + c.line) + "<span>" + esc(c.body) + '</span><span class="lc-a"><button type="button" class="btn btn-sm" data-lc-ok="' + esc(c.id) + '" aria-label="Add the suggestion on ' + at + '">Add</button><button type="button" class="btn btn-sm qm" data-lc-no="' + esc(c.id) + '" aria-label="Dismiss the suggestion on ' + at + '">' + pic("x") + "</button></span></li>";
      })) +
      (gone ? '<button type="button" class="linkish" data-sg-back>' + plural(gone, "dismissed suggestion", "dismissed suggestions") + ", show again</button>" : "") + "</div>";
  }
  /* The last review sent from here, while this is still the commit it was about. */
  function lastOf(d, st) { var x = st.last; return x && d.pr && x.pr === d.pr.number && x.sha === d.sha ? x : null; }
  /* Merged or closed: no review to write, unless something written here was never posted, may have been, or was just
     posted as a comment. */
  function reviews(d, st, stg) { return !stg.done || written(st) || !!st.unsure || (lastOf(d, st) || {}).kind === "COMMENT"; }
  /* The line above the form: where the pull request stands, and what changed since. */
  function standHTML(st, name, stg) {
    var who = esc(name), at = st.approvedAt || stg.approvedAt;
    if (at && !st.asked) return '<p class="need"><b data-ok>Approved ' + esc(when(at)) + ", not merged yet.</b>" + (stg.pushedAt && stg.at === "approved" && !st.approvedAt ? " " + who + " pushed again on " + esc(when(stg.pushedAt)) + ", after you approved." : "") + "</p>";
    if (stg.at === "wait" || st.asked) return '<p class="need"><b>Waiting on ' + who + "’s update.</b> You requested changes, and " + who + " hasn’t pushed since.</p>";
    if (stg.at === "final") return '<p class="need"><b>Approval needed.</b> ' + who + " pushed their update on " + esc(when(stg.pushedAt)) + ". This is the final round.</p>";
    return "";
  }
  function merges(d, st, stg) { return !stg.done && !st.asked && !!(st.approvedAt || stg.approvedAt) && !!d.pr && RV_URL.test(String(d.pr.url || "")); }
  function mergeHTML(d, st, stg, solid) {
    return merges(d, st, stg) ? '<a class="btn' + (solid ? " go" : "") + '" href="' + esc(d.pr.url) + '" target="_blank" rel="noopener" data-merge>Merge on GitHub</a>' : "";
  }
  /* After an approval or a request for changes there's nothing left to write, so the form folds away, unless words or
     line comments are waiting. */
  function folds(st, stg) { return !stg.done && !st.form && !written(st) && (!!st.asked || stg.at === "wait" || !!(st.approvedAt || stg.approvedAt)); }
  function ago(at) { return Date.now() - at < 60000 ? "just now" : when(at); }
  /* What the last press here did. A comment leaves the pull request where it stood, so that line shows with it. */
  function lastHTML(d, st, name, stg) {
    var x = lastOf(d, st), stand = stg.done ? "" : standHTML(st, name, stg), num = "#" + esc(d.pr.number), link = x && RV_URL.test(String(x.url || "")) ? ' <a href="' + esc(x.url) + '" target="_blank" rel="noopener">Open it on GitHub</a>' : "";
    if (!x) return stand;
    return (x.kind === "COMMENT" ? stand : "") + '<p class="need" data-rv-last' + (x.kind === "REQUEST_CHANGES" ? "" : " data-done") + ' tabindex="-1">' + pic(x.kind === "APPROVE" ? "ok" : x.kind === "REQUEST_CHANGES" ? "back" : "say") + "<span>" + (x.kind === "APPROVE" ? "<b data-ok>Approved " + num + " " + esc(ago(x.at)) + ".</b>" : x.kind === "REQUEST_CHANGES" ? "<b>You asked for changes on " + num + ".</b> Waiting on " + esc(name) + "’s update." : "<b data-ok>Commented on " + num + " " + esc(ago(x.at)) + ".</b>" + (stg.done ? "" : " You can still add more.")) + link + "</span></p>";
  }
  var ACTS = [["COMMENT", "Comment", "say", "Confirm comment"], ["REQUEST_CHANGES", "Request changes", "back", "Confirm request"], ["APPROVE", "Approve", "ok", "Confirm approval"]];
  function approvalHTML(d, st, name, stg, pend, here) {
    var fold = folds(st, stg);
    return '<div class="rv-lines"><div data-rv-stand>' + lastHTML(d, st, name, stg) + "</div>" + (st.unsure ? '<p class="need" data-rv-unsure>The try on ' + esc(when(st.unsure.at)) + " may have posted. Check #" + esc(st.unsure.pr) + ' on GitHub before you send again. <button type="button" class="linkish" data-rv-checked>I’ve checked</button></p>' : "") + "<div data-rv-lc>" + reviewListHTML(st, pend, here) + "</div></div>" +
      '<div class="rv-fold"' + (fold ? "" : " hidden") + '><button type="button" class="btn" data-rv-more>Write another comment</button>' + mergeHTML(d, st, stg, true) + "</div>" +
      '<div class="rv-form"' + (fold ? " hidden" : "") + '><p class="rv-say" id="fp-rv-say" role="status"></p><label class="vh" for="fp-rv-body">Your words</label><textarea id="fp-rv-body" maxlength="' + LIM.body + '" placeholder="What they did well, and what to fix first">' + esc(st.body) + "</textarea>" +
      '<div class="rv-acts"><div class="rv-bs">' + ACTS.filter(function (a) { return !stg.done || a[0] === "COMMENT"; }).map(function (a) {
        return '<button type="button" class="btn" data-rv-send="' + a[0] + '" aria-describedby="fp-rv-say">' + pic(a[2]) + "<span>" + a[1] + "</span></button>";
      }).join("") + mergeHTML(d, st, stg, false) + "</div></div></div>";
  }
  /* The line over the buttons while nothing is armed. A press that is missing words says so and goes to the box. */
  function hintOf(d, st, stg) {
    if (st.comments.length > LIM.comments) return RV_FAIL.too_many_comments;
    var words = !!String(st.body || "").trim(), lines = st.comments.length;
    if (stg.done) return "This pull request is " + (d.pr.state === "merged" ? "merged" : "closed") + ", so only a comment fits." + (words || lines ? "" : " It needs words first.");
    return "";
  }
  /* The line over the buttons while one is armed: everything the second press will do. */
  function armedOf(d, st, stg, ev, left) {
    var n = st.comments.length, half = typed(st).length, not = [left ? plural(left, "suggestion", "suggestions") : "", half ? plural(half, "unsaved line comment", "unsaved line comments") : ""].filter(Boolean);
    return "Not sent yet. Press again to send this " + EVENT[ev] + " on #" + d.pr.number + (n ? ", with " + plural(n, "line comment", "line comments") : "") + "." +
      (not.length ? " Not included: " + not.join(" and ") + "." : "") +
      (ev === "REQUEST_CHANGES" && stg.final ? " It would add a third round." : "");
  }
  function reviewHTML(d, st, name, stg, pend, here) {
    return !reviews(d, st, stg) ? "" : d.sha ? approvalHTML(d, st, name, stg, pend, here) : '<p class="dk-muted">Reviews open once GitHub has this pull request’s commit.</p>';
  }
  /* What the trainer will send, or a reason it can't go yet. */
  function reviewPlan(st, ev) {
    var body = String(st.body || "").trim();
    if (st.comments.length > LIM.comments) return { error: "too_many_comments" };
    if (body.length > LIM.body) return { error: "body_too_long" };
    if (ev === "REQUEST_CHANGES" && !body) return { error: "needs_summary" };
    if (ev !== "APPROVE" && !body && !st.comments.length) return { error: "empty_review" };
    return { send: { event: ev, body: body, comments: st.comments.map(function (c) { return { path: c.path, line: c.line, side: c.side, body: c.body }; }) } };
  }
  /* Why a review didn't post. unsure: it may have. */
  function reviewFail(res) {
    var data = (res && res.data) || {}, code = data.error || (res ? res.status : 0);
    if (res && res.status === 403) return { text: "That learner isn’t in your cohorts." };
    if (code === "github_rejected") return { text: "GitHub turned it down" + (data.why ? ": " + String(data.why).slice(0, 300) : ".") + " Nothing was sent, and your comments are kept." };
    if (RV_FAIL[code]) return { text: RV_FAIL[code], unsure: code === "github_unavailable" };
    if (!code) return { text: "No answer came back, so it may have posted. Check the pull request on GitHub before you send it again.", unsure: true };
    return res.status >= 500 ? { text: "Couldn’t tell if it posted (" + code + "). Check the pull request on GitHub before you send it again. Your comments are kept.", unsure: true } : { text: "Couldn’t post it (" + code + "). Your comments are kept." };
  }
  /* Ask for the learner's final Codex review from the desk. It is their one for the week, so the confirm step says so.
     "Also score right away" is off by default; it starts round 1 now, before any Codex fixes. */
  var CX_FAIL = {
    final_used: function (n) { return n + " already used this week’s final review."; },
    not_final_pr: function () { return "That isn’t their pull request from dev into main."; },
    pr_not_open: function () { return "That pull request isn’t open anymore."; },
    review_not_configured: function () { return "The review token isn’t set up, so nothing was sent."; },
    token_refused: function () { return "GitHub refused the review token, so nothing was sent."; },
    rate_limited: function () { return "GitHub is limiting requests right now. Try again in a minute."; }
  };
  function startState(s, d, name) {
    if (!s || !s.ok || s.week !== d.week || !s.configured || s.reason) return null;
    if (s.finalUsed && s.final) return { used: (s.final.byTrainer ? "Asked from the desk" : name + " asked") + (s.final.at ? " on " + when(s.final.at) : "") + (s.final.pr ? ", on #" + s.final.pr : "") + "." };
    var open = (s.pulls || []).some(function (p) { return p.number === (d.pr && d.pr.number); });
    return open && d.pr.state === "open" ? { canStart: true } : null;
  }
  function runsLeft(d) { var r = (d && d.run) || {}; return Math.max(0, (Number(r.roundsMax) || 2) - (Number(r.roundsUsed) || 0)); }
  // The service decides. Not while the page is about to score this pull request by itself.
  function canSkip(d) { return !!(d && d.view !== "dev" && d.sha && d.pr && d.pr.number && d.pr.state === "open" && d.run && (d.run.canScoreNow || d.run.canScoreMoved) && (d.questions || !d.run.open)); }
  function choicesHTML() {
    return '<div class="cxs" data-cxc hidden><div class="cx2" data-cx2><div data-cxs hidden></div></div>' +
      '<div class="conf" data-cxc-confirm hidden></div><p class="out" data-cxc-out aria-live="polite"></p></div>';
  }
  function skipConfirm(d) {
    var c = d.codex || {}, e = c.status !== "reviewed" && c.earlier, n = runsLeft(d);
    return "<p>Score #" + esc(d.pr.number) + " with Claude Sonnet now? You get the scores, suggested comments to approve and the Monday questions. " +
      (c.status === "reviewed" ? "It uses Codex’s review and doesn’t wait for more fixes." : "Codex isn’t asked" + (e ? "; Sonnet checks its findings from #" + esc(e.fromPr) + "." : ".")) +
      " " + (n === 1 ? "This uses the last of the 2 Sonnet runs this week." : n + " of 2 Sonnet runs are left this week, and this uses one.") +
      (d.run && d.run.roundsUsed ? " The earlier scores are kept." : "") + "</p>" +
      '<div class="acts"><button type="button" class="btn go" data-skip-post>Score the code</button><button type="button" class="btn" data-cxc-back>Back</button></div>';
  }
  function startHTML(st, name) {
    if (st.used) return '<p class="dk-muted">Codex final review: ' + esc(st.used) + "</p>";
    return '<p class="dk-muted">' + esc(name || "They") + ' can ask, or you can. It’s their one for the week.</p><button type="button" class="btn btn-sm" data-cx-go aria-label="Ask for the final Codex review">Ask for it</button>';
  }
  function startConfirm(d, name) {
    var scored = !!d.questions || canMove(d);
    return "<p>Ask Codex for the final review of #" + esc(d.pr.number) + "? This uses up " + esc(name) + "’s one final review this week." +
      (scored ? " Scoring stays a separate press." : " Scoring waits for " + opensAt(d.run && d.run.after) + " and Codex fixes, as usual.") + "</p>" +
      (scored ? "" : '<label class="owner-sw"><input type="checkbox" role="switch" data-cx-now> Also score right away</label><p class="dk-muted" data-cx-early hidden>Scoring starts now too and uses round 1 of 2, so it grades the code before any Codex fixes.</p>') +
      '<div class="acts"><button type="button" class="btn go" data-cx-post>Ask Codex</button><button type="button" class="btn" data-cxc-back>Back</button></div>';
  }
  function busyKey(l, d, kind) { return l.id + ":" + ((d.pr && d.pr.number) || 0) + ":" + kind; }
  /* The panel was opened again since, so this block is no longer the one on screen. */
  function replaced(box) { return box.isConnected === false && S.live !== box; }
  /* The view on screen for this learner, week and pull request, or null. */
  function viewFor(l, d) {
    var v = S.live && S.live._fp;
    return v && v.l && v.l.id === l.id && v.d.week === d.week && !v.dev && v.d.pr && d.pr && v.d.pr.number === d.pr.number ? v : null;
  }
  function wireChoices(box, el, l, api, d, q) {
    var wrap = el.querySelector("[data-cxc]");
    if (!wrap || !d.pr || !d.pr.number || (d.codex && d.codex.status === "reviewed")) return;
    var row = wrap.querySelector("[data-cx2]"), slot = wrap.querySelector("[data-cxs]"), conf = wrap.querySelector("[data-cxc-confirm]"), out = wrap.querySelector("[data-cxc-out]"), key = busyKey(l, d, "codex");
    function close() { conf.hidden = true; conf.innerHTML = ""; row.hidden = false; }
    function say(w) { out.textContent = w; wrap.hidden = false; }
    var name = firstName(l), path = "/trainer/learner/codex-final?id=" + encodeURIComponent(l.id);
    if (S.busy[key]) say("Asking Codex to review #" + d.pr.number + "…"); else if (S.codex[key]) say(S.codex[key]);
    call(api, path).then(function (res) {
      if (!box.contains(slot)) return;
      if (!res || !res.ok) { slot.innerHTML = '<p class="dk-muted">Couldn’t check if you can ask for it.</p>'; slot.hidden = false; wrap.hidden = false; return; }
      var st = startState(res.data, d, name);
      if (!st) return;
      slot.innerHTML = startHTML(st, name); slot.hidden = false; wrap.hidden = false;
      if (st.used) return;
      var go = slot.querySelector("[data-cx-go]");
      if (S.busy[key]) go.disabled = true;
      go.addEventListener("click", function () {
        out.textContent = ""; delete S.codex[key]; conf.innerHTML = startConfirm(d, name); conf.hidden = false; row.hidden = true;
        conf.querySelector("[data-cxc-back]").addEventListener("click", function () { close(); go.focus(); });
        var post = conf.querySelector("[data-cx-post]"), now = conf.querySelector("[data-cx-now]"), note = conf.querySelector("[data-cx-early]");
        post.focus();
        if (now) now.addEventListener("change", function () { note.hidden = !now.checked; });
        post.addEventListener("click", function (e) {
          if (S.busy[key] || (e && e.detail > 1)) return;
          var early = !!(now && now.checked);
          S.busy[key] = 1;
          post.disabled = true; conf.querySelector("[data-cxc-back]").disabled = true; if (now) now.disabled = true; post.textContent = "Asking…";
          call(api, path, { method: "POST", body: JSON.stringify({ pr: d.pr.number }) }).then(function (r) {
            delete S.busy[key];
            var data = r && r.data || {}, ok = !!(r && r.ok && data.ok), code = data.error || (r ? r.status : 0), f = CX_FAIL[data.error], here = !replaced(box) && box.contains(slot), v = here ? null : viewFor(l, d);
            var text = ok ? "Codex is reviewing #" + d.pr.number + ". Its findings show here once it posts." + (early ? here ? " Scoring is running now." : " The panel was closed, so scoring didn’t start." : "")
              : r && r.status === 403 ? "That learner isn’t in your cohorts." : f ? f(name) : !code || r.status >= 500 ? "Couldn’t tell if it started (" + (code || "no answer") + "). Check the pull request on GitHub before you ask again." : "Couldn’t start it (" + code + ").";
            S.codex[key] = text;
            if (!here) { if (v) v.codex(); return; }
            close(); out.textContent = text;
            if (!ok) { go.focus(); return; }
            slot.hidden = true;
            if (out.focus) { out.tabIndex = -1; out.focus(); }
            if (early && !d.questions) ask(box, l, api, d, q, false, true);
          });
        });
      });
    });
  }
  // This week's scores are all from another pull request the work moved from.
  function canMove(d) { return !!(d && d.view !== "dev" && d.sha && d.pr && d.pr.number && d.run && d.run.canScoreMoved); }
  /* As on the desk's own tabs. The pick lasts while the page is open. */
  function wireTabs(el, key) {
    var tabs = Array.prototype.slice.call(el.querySelectorAll("[data-rv-tab]"));
    function pick(b, focus) {
      S.tabs[key] = b.getAttribute("data-rv-tab");
      tabs.forEach(function (x) {
        var on = x === b, p = el.querySelector("#" + x.getAttribute("aria-controls"));
        x.setAttribute("aria-selected", String(on));
        if (on) x.removeAttribute("tabindex"); else x.setAttribute("tabindex", "-1");
        if (p) p.hidden = !on;
      });
      if (focus) b.focus();
    }
    tabs.forEach(function (b, i) {
      b.addEventListener("click", function () { pick(b); });
      b.addEventListener("keydown", function (e) {
        var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (n == null) return;
        e.preventDefault(); pick(tabs[(n + tabs.length) % tabs.length], true);
      });
    });
  }
  function wireReview(v) {
    var box = v.box, l = v.l, d = v.d, rv = v.rv, st = rv.st, el = box.querySelector("#fp-rv"), stg = stageOf(d), arm = null, key = busyKey(l, d, "review");
    if (!el) return;
    // GitHub's own answer can lag, so an approval made here counts until they push.
    if (st.approvedAt && st.approvedSha && st.approvedSha !== d.sha) st.approvedAt = null;
    if (st.asked && st.last && st.last.sha !== d.sha) st.asked = false; // they pushed after the request
    el.innerHTML = reviewHTML(d, st, v.name, stg, rv.pending(), v.here);
    el.hidden = !el.innerHTML;
    var ta = el.querySelector("#fp-rv-body");
    if (!ta) { // merged or closed: a comment written here brings the form back, so it never sits unsent
      S.disarm = null; v.bar = function () {}; rv.onTyping = null;
      rv.onChange = function () {
        v.nav();
        if (!written(st) || !box.contains(el)) return;
        wireReview(v);
        if (st.comments.length) v.codex();
      };
      return;
    }
    var list = el.querySelector("[data-rv-lc]"), say = el.querySelector("#fp-rv-say"), warn = el.querySelector("[data-rv-unsure]"), form = el.querySelector(".rv-form"), fold = el.querySelector(".rv-fold");
    var bs = Array.prototype.slice.call(el.querySelectorAll("[data-rv-send]"));
    /* Charles, Dec 28: a press with an empty box sends nothing, says to write there first, and marks the box.
       nudge holds that press until the box has what it needs, so typing clears both the words and the mark. */
    var nudge = "";
    function askWords(ev) { return ev === "COMMENT" ? "Write your comment here first." : "Write what to change here first."; }
    function emptyBox(ev) { var e = reviewPlan(st, ev).error; return e === "needs_summary" || e === "empty_review"; }
    /* Everything in the bar that depends on the draft, without touching the words box. */
    function sync() {
      var busy = S.busy[key], shut = !busy && folds(st, stg);
      if (nudge && !reviewPlan(st, nudge).error) nudge = "";
      form.hidden = shut; fold.hidden = !shut;
      if (warn) warn.hidden = !!busy;
      ta.disabled = !!busy;
      bs.forEach(function (b, i) {
        var ev = b.getAttribute("data-rv-send"), a = ACTS.filter(function (x) { return x[0] === ev; })[0], on = !!arm && arm.ev === ev, err = reviewPlan(st, ev).error, off = !!busy || !!err && err !== "needs_summary" && err !== "empty_review"; // an empty box is told on the press
        if (off) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled");
        b.classList.toggle("go", on);
        b.querySelector("span").textContent = busy === ev ? "Sending…" : on ? a[3] : a[1];
      });
      var bad = st.fail && st.fail.pr === d.pr.number && st.fail.sha === d.sha ? st.fail.text : "";
      var ask = nudge && !busy && !arm ? emptyBox(nudge) ? askWords(nudge) : RV_FAIL[reviewPlan(st, nudge).error] : "";
      var text = busy ? "Sending your " + EVENT[busy] + " to GitHub…" : arm ? armedOf(d, st, stg, arm.ev, rv.pending().length) : ask || bad || hintOf(d, st, stg);
      if (say.textContent !== text) say.textContent = text;
      if ((ask || bad) && !arm && !busy) say.setAttribute("data-bad", ""); else say.removeAttribute("data-bad");
      if (nudge && emptyBox(nudge)) ta.setAttribute("aria-invalid", "true"); else ta.removeAttribute("aria-invalid");
    }
    function disarm() { if (!arm) return; arm = null; sync(); }
    function drawList() {
      var at = box.ownerDocument.activeElement, had = at && list.contains(at) ? at : null, sel = had && (had.hasAttribute("data-lc-list") ? "[data-lc-list]" : "[data-lc-gone], [data-lc-drop], [data-sg-back], [data-lc-list]");
      list.innerHTML = reviewListHTML(st, rv.pending(), v.here);
      if (had) (list.querySelector(sel) || ta).focus({ preventScroll: true });
    }
    v.bar = function () { disarm(); drawList(); sync(); };
    if (!replaced(box)) S.disarm = { away: function (t) { if (arm && !arm.btn.contains(t)) disarm(); }, esc: function () { if (!arm) return false; disarm(); return true; } };
    rv.onTyping = function () { if (box.contains(list)) { st.fail = null; v.bar(); } };
    rv.onChange = function () { if (box.contains(list)) { rv.onTyping(); v.nav(); } };
    list.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      if (b.hasAttribute("data-lc-list")) { st.list = !st.list; drawList(); return; }
      if (b.hasAttribute("data-lc-gone")) { rv.remove(Number(b.getAttribute("data-lc-gone"))); return; }
      if (b.hasAttribute("data-lc-drop")) { rv.drop(b.getAttribute("data-lc-drop")); return; }
      if (b.hasAttribute("data-lc-ok")) { rv.approve(b.getAttribute("data-lc-ok")); return; }
      if (b.hasAttribute("data-lc-no")) { rv.dismiss(b.getAttribute("data-lc-no")); return; }
      if (b.hasAttribute("data-sg-back")) { rv.sugs.forEach(function (x) { if (st.sg[x.id] === "no") delete st.sg[x.id]; }); saveDraft(st); rv.paintAll(); rv.onChange(); }
    });
    ta.addEventListener("input", function () { st.body = ta.value; st.form = true; st.fail = null; saveDraft(st); arm = null; sync(); });
    if (warn) warn.querySelector("[data-rv-checked]").addEventListener("click", function () {
      st.unsure = null; st.fail = null; saveDraft(st); wireReview(v);
      var to = folds(st, stg) ? "[data-rv-more]" : "#fp-rv-body";
      (el.querySelector(to) || el.querySelector("[data-fp-jump]") || box.querySelector("[data-fp-wk], .tk")).focus({ preventScroll: true });
    });
    el.querySelector("[data-rv-more]").addEventListener("click", function () { st.form = true; sync(); ta.focus(); });
    bs.forEach(function (b) {
      var ev = b.getAttribute("data-rv-send");
      b.addEventListener("blur", function () { if (arm && arm.btn === b) disarm(); });
      b.addEventListener("click", function (e) {
        if (S.busy[key]) return;
        if (reviewPlan(st, ev).error) { arm = null; nudge = ev; say.textContent = ""; sync(); if (emptyBox(ev)) ta.focus(); return; }
        if (!arm || arm.ev !== ev) {
          var mine = arm = { ev: ev, btn: b, ready: false };
          // A double-click is one press: the second only counts after a pause.
          (root.setTimeout || setTimeout)(function () { mine.ready = true; }, 400);
          st.fail = null; sync(); b.focus();
          return;
        }
        if (arm.ready && !(e && e.detail > 1)) send(ev);
      });
    });
    function send(ev) {
      var s = reviewPlan(st, ev).send, sent = st.comments.slice(), words = st.body, orig = {};
      // Counts only: how many sent comments started as suggestions.
      rv.sugs.forEach(function (x) { orig[x.id] = x.body; });
      s.pr = d.pr.number; s.sha = d.sha;
      s.suggestedOffered = rv.sugs.length;
      s.suggestedKept = st.comments.filter(function (c) { return c.from && c.body === orig[c.from]; }).length;
      s.suggestedEdited = st.comments.filter(function (c) { return c.from && orig[c.from] != null && c.body !== orig[c.from]; }).length;
      // Saved before the request goes: a reload while it is out can't know whether it posted.
      var before = st.unsure, mark = st.unsure = { pr: d.pr.number, at: Date.now() };
      arm = null; S.busy[key] = ev; saveDraft(st); sync();
      call(v.api, "/trainer/learner/final-pr/review" + v.q + d.week, { method: "POST", body: JSON.stringify(s) }).then(function (res) {
        var data = (res && res.data) || {}, ok = !!(res && res.ok && data.ok), bad = ok ? null : reviewFail(res);
        var live = S.live && S.live._fp, on = live && live.rv && live.rv.st === st ? live : null, now = on && viewFor(l, d);
        var at = box.ownerDocument.activeElement, bar = on && on.box.querySelector("#fp-rv"), held = !!now && !!at && (at.localName === "body" || (bar || el).contains(at));
        var was = on && !now && bar && bar.contains(at) ? placeOf(on.box) : null;
        delete S.busy[key];
        // A refusal says nothing about an earlier try that got no answer, so that one's warning comes back.
        if (st.unsure === mark && !(bad && bad.unsure)) st.unsure = ok ? null : before;
        if (ok) {
          st.fail = null; st.form = false;
          if (ev === "APPROVE") { st.approvedAt = new Date().toISOString(); st.approvedSha = d.sha; st.asked = false; }
          else if (ev === "REQUEST_CHANGES") { st.asked = true; st.approvedAt = null; }
          st.last = { kind: ev, pr: d.pr.number, sha: d.sha, at: Date.now(), url: data.review && data.review.url };
          st.posted = st.posted || {};
          sent.forEach(function (c) { st.posted[d.sha + "|" + c.path] = 1; });
          rv.onChange = null; rv.clear(sent, words); // the draft goes even if the panel has closed since
        } else {
          st.fail = { text: bad.text, pr: d.pr.number, sha: d.sha };
          saveDraft(st);
        }
        if (!on) return;
        if (ok) on.rv.paintAll();
        wireReview(on);
        if (ok) on.nav();
        if (ok && now) now.codex();
        if (was && on.box.querySelector(was.at)) putBack(on, was);
        var to = held && now.box.querySelector(ok ? "[data-rv-last]" : '[data-rv-send="' + ev + '"]');
        if (to) to.focus({ preventScroll: true });
      });
    }
    sync();
  }

  function fileOf(d, path) {
    var fs = d.files && !d.files.error ? [].concat(d.files.review || [], d.files.lookFirst || [], d.files.also || [], d.files.skipped || []) : [];
    for (var i = 0; i < fs.length; i++) if (fs[i].path === path) return fs[i];
    return { path: path };
  }
  /* Where the trainer is in the block, so a redraw puts them back: the file, the scroll, the focus and the caret. */
  function placeOf(box) {
    var v = box._fp, a = box.ownerDocument.activeElement, f = box.querySelector(".rv-file"), n = box.querySelector(".rv-p:not([hidden])"), now = v && v.sel && v.panes[v.sel.path];
    var p = { sel: v && v.sel, file: f ? f.scrollTop : 0, list: n ? n.scrollTop : 0, stop: now ? now.view.stop() : "" };
    if (!a || !box.contains(a)) return p;
    var c = a.closest(".cmt.edit"), by = ["data-fp-wk", "data-rv-tab", "data-rv-send", "data-tk", "data-fp-jump", "data-cj", "data-fd", "data-chip", "data-cx-open", "data-open-tk"].filter(function (k) { return a.hasAttribute(k); })[0];
    p.code = !!c || a.matches(".lnb[data-ck]");
    p.at = c ? '.cmt.edit[data-ck="' + c.getAttribute("data-ck") + '"] textarea' : p.code ? '.lnb[data-ck="' + a.getAttribute("data-ck") + '"]' : a.id === "fp-rv-body" ? "#fp-rv-body" : a.classList.contains("fl") ? flAt(a) : a.hasAttribute("data-mq") ? '[aria-controls="' + a.getAttribute("aria-controls") + '"]' : by ? "[" + by + '="' + a.getAttribute(by) + '"]' : ".fp-qa button";
    p.from = a.selectionStart; p.to = a.selectionEnd;
    return p;
  }
  function flAt(b) { return '.fl[data-path="' + String(b.getAttribute("data-path")).replace(/["\\]/g, "\\$&") + '"]'; }
  function focusAt(to, p) {
    to.focus({ preventScroll: true });
    if (p.from != null && to.localName === "textarea") to.setSelectionRange(p.from, p.to);
  }
  function putBack(v, p) {
    var box = v.box, pane = v.panes[v.sel.path], same = !!pane && v.sel.path === (p.sel || {}).path, f = box.querySelector(".rv-file"), n = box.querySelector(".rv-p:not([hidden])");
    if (f) f.scrollTop = p.file;
    if (n) n.scrollTop = p.list;
    // Their line isn't drawn until the file is read. Focus waits on the code, where a key does nothing.
    var to = p.at && box.querySelector(p.at), wait = p.at && !to && p.code && same ? pane.el.querySelector(".fv-code") : null;
    to = to || wait || (p.at && box.querySelector('[data-fp-wk][aria-pressed="true"]'));
    if (to) focusAt(to, p);
    if (!same) return;
    pane.view.stop(p.stop);
    Promise.resolve(pane.el._fpReady).then(function () {
      if (box._fp !== v || v.panes[v.sel.path] !== pane) return;
      if (f) f.scrollTop = p.file;
      var there = wait && v.doc.activeElement === wait && box.querySelector(p.at);
      if (there) focusAt(there, p);
    });
  }
  /* Draw the block for one learner into box. cur = the cohort's week today. again: the same pull request, read again
     after a scoring run. The old drawing stays until the answer is in; then everything is drawn new, the file is read
     again, and the trainer is put back where they were. */
  /* A file at one commit never changes, so it is read once while the page is open. */
  function readFile(api, path, sha) {
    var k = sha + path;
    return S.files[k] || (S.files[k] = call(api, path).then(function (r) {
      if (!r.ok || !r.data || r.data.error || r.data.sha !== sha) delete S.files[k];
      return r;
    }));
  }
  /* A pull request read before is drawn at once and says so while it is read again. It is drawn again only if something
     changed. Until then nothing is written: no scoring starts from an older read. */
  var CHECKING = "Shown as last read. Checking GitHub for newer work…", UNCHECKED = "Shown as last read. GitHub couldn’t be checked for newer work.";
  function freshness(box, say, retry) {
    var el = box.querySelector("[data-fp-fresh]"), top = box.querySelector(".rv-top");
    if (!say) { if (el) el.remove(); return; }
    if (!el && top) { el = box.ownerDocument.createElement("p"); el.className = "fp-fresh"; el.setAttribute("role", "status"); el.setAttribute("data-fp-fresh", ""); top.parentNode.insertBefore(el, top.nextSibling); }
    if (el) el.innerHTML = esc(say) + (retry ? ' <button type="button" class="btn btn-sm" data-fp-again>Try again</button>' : "");
  }
  function panelPath(id, wk) { return "/trainer/learner/final-pr?id=" + encodeURIComponent(id) + "&week=" + wk; }
  /* The learner a trainer is likely to open next, read once this one's first file is in: their pull request and its first file. */
  function ahead(api, id, wk) {
    var path = panelPath(id, wk);
    if (!id || S.read[path] || S.going[path]) return Promise.resolve();
    var on = S.going[path] = call(api, path);
    return on.then(function (r) {
      if (S.going[path] !== on) return; // an action on this learner came in between
      delete S.going[path];
      if (!r.ok || !r.data) return;
      S.read[path] = JSON.stringify(r.data);
      var f = r.data.sha && filesOf(r.data)[0];
      if (f) return Promise.all(partsOf("/trainer/learner/final-pr/file?id=" + encodeURIComponent(id) + "&week=" + r.data.week, f).map(function (p) { return readFile(api, p, r.data.sha); }));
    });
  }
  /* Reads nobody is waiting for: three at a time, so what a trainer presses still goes first. */
  var line = [], busy = 0;
  function quietly(job) { line.push(job); pump(); }
  function pump() {
    while (busy < 3 && line.length) { busy += 1; line.shift()().then(done, done); }
    function done() { busy -= 1; pump(); }
  }
  /* The cohort's client work for one week, read once the roster is up. */
  function warm(api, ids, wk) {
    line = [];
    ids.forEach(function (id) { quietly(function () { return ahead(api, id, wk); }); });
  }
  /* next: the id of the learner to read ahead. */
  function mount(box, l, api, cur, week, pr, focusWeek, again, next) {
    if (!box || !api || !l) return;
    var doc = box.ownerDocument || root.document, wk = week || cur || 1;
    var q = "?id=" + encodeURIComponent(l.id) + "&week=";
    if (!again) { box._fp = null; S.disarm = null; }
    var path = panelPath(l.id, wk) + (pr ? "&pr=" + encodeURIComponent(pr) : ""), had = again ? "" : S.read[path];
    if (!again && !had) box.innerHTML = loadingHTML(weeksHTML(wk, cur));
    box._fpAsk = null;
    box._fpCtx = { l: l, api: api, cur: cur, week: wk, pr: pr };
    S.live = box;
    if (focusWeek) showWeek(box, true);
    var seq = (box._fpSeq = (box._fpSeq || 0) + 1);
    wireBox(box);
    if (had) { draw({ ok: true, data: JSON.parse(had) }, false, true); freshness(box, CHECKING); }
    (S.going[path] || call(api, path)).then(function (res) {
      if (box._fpSeq !== seq) return;
      var now = res.ok && res.data ? JSON.stringify(res.data) : "";
      if (now) S.read[path] = now;
      if (!had) return draw(res, again);
      if (!now && res.status !== 403) return freshness(box, UNCHECKED, true);
      if (now !== had) return draw(res, true);
      freshness(box); firstAsk(box._fp.d);
    }).then(function () {
      var v = box._fp, on = v && v.panes[v.sel.path];
      if (next) Promise.resolve(on && on.el._fpReady).then(function () { ahead(api, next, wk); });
    });
    function draw(res, again, old) {
      if (!res || !res.ok || !res.data) {
        var no = res && res.status === 403;
        if (again && box._fp && !no) { scoresIn(box, l, api, box._fp.d, q); return; }
        box.innerHTML = '<div class="ld-blk fp fp8"><div class="rv-top">' + weeksHTML(wk, cur) + '</div><div class="rv-card"><p role="status">' + (no ? "That learner isn’t in your cohorts." : "Couldn’t load their pull request (" + esc((res && res.data && res.data.error) || (res && res.status) || "no answer") + ").") + "</p>" + (no ? "" : '<button type="button" class="btn btn-sm" data-fp-again>Try again</button>') + "</div></div>";
        showWeek(box, focusWeek); return;
      }
      var d = res.data, was = again ? placeOf(box) : null;
      d.learnerId = l.id;
      var dev = !!(d.view === "dev" && d.devPr), got = !dev && S.scored[busyKey(l, d, "score")];
      if (got && !d.questions && got.sha === d.sha) take(d, got.data); // answered while this read was on its way
      var rv = !dev && d.pr && d.pr.state !== "missing" && d.sha ? makeReview(doc, draftFor(l.id, d.week, d.sha), box, d) : null;
      var tabKey = l.id + ":" + d.week + ":" + (dev ? d.devPr.number : (d.pr && d.pr.number) || 0);
      box.innerHTML = blockHTML(d, cur || d.week, rv && rv.st, S.tabs[tabKey]);
      wireTabs(box, tabKey);
      showWeek(box, focusWeek);
      credit(box, d);
      var sel = box.querySelector("[data-fp-pr]");
      if (sel) sel.addEventListener("change", function () { mount(box, l, api, cur, d.week, sel.value); });
      var v = viewOf({ box: box, l: l, api: api, cur: cur, d: d, q: q, dev: dev, rv: rv, name: firstName(l), doc: doc, key: tabKey });
      box._fp = v;
      box._fpMount = function () { mount(box, l, api, cur, d.week, undefined, false, true); };
      v.first(was && was.sel);
      if (!dev) { wireScoreNow(box, l, api, d, q); wireRescore(box, l, api, d, q); }
      if (!dev) wireSkip(box, l, api, d, q);
      if (rv) { wireReview(v); if (!stageOf(d).done || rv.st.comments.length) wireChoices(box, box, l, api, d, q); }
      else if (!dev && d.pr && d.pr.state !== "missing") { var rb = box.querySelector("#fp-rv"); if (rb) { rb.innerHTML = reviewHTML(d, { comments: [] }, v.name, stageOf(d), []); rb.hidden = !rb.innerHTML; } }
      if (S.busy[busyKey(l, d, "score")]) scoring(box, d, S.busy[busyKey(l, d, "score")]);
      if (was) putBack(v, was);
      if (!old) firstAsk(d);
    }
    function firstAsk(d) {
      var dev = !!(d.view === "dev" && d.devPr);
      // First open of a pull request with no questions yet: write them once, with the scores. Only when the run is
      // open: before 2 PM or while waiting on a fix, nothing is called. The panel loads in the background when the
      // learner opens, so the write waits until Client work is on screen; opening Overview alone never calls the model.
      if (!dev && d.sha && !d.questions && (!d.run || d.run.open)) {
        if (hiddenBox(box)) box._fpAsk = function () { ask(box, l, api, d, q, false); };
        else ask(box, l, api, d, q, false);
      }
    }
  }
  /* What's on screen for one pull request: the chosen ticket and file, and the parts that redraw. */
  function viewOf(v) {
    var box = v.box, d = v.d, st = v.rv && v.rv.st, list = filesOf(d), every = allOf(d), base = "/trainer/learner/final-pr/file" + v.q + d.week + (v.dev ? "&pr=" + encodeURIComponent(d.devPr.number) : "");
    var side = box.querySelector(".rv-list"), nav = box.querySelector("[data-rv-nav]"), tree = box.querySelector("[data-rv-files]"), head = box.querySelector("[data-rv-head]"), card = box.querySelector(".rv-file"), none = box.querySelector("[data-rv-none]");
    function read1(path) { return readFile(v.api, path, d.sha); }
    v.sel = {}; v.panes = {}; v.bar = function () {};
    // Folders, Codex and questions the trainer opened stay open when the panel is drawn again.
    var kept = S.folds[v.key] || (S.folds[v.key] = { dirs: Object.create(null), open: Object.create(null) });
    v.dirs = kept.dirs;
    function foldKey(b) { return b.hasAttribute("data-cx-open") ? "codex" : "q " + b.textContent; }
    if (side) side.querySelectorAll("[data-cx-open], [data-mq]").forEach(function (b) { if (kept.open[foldKey(b)]) fold(b, side); });
    v.here = function (p) { return every.some(function (f) { return f.path === p; }); };
    function isDone(p) { return seenOf(d).indexOf(p) > -1; }
    function count() { return list.filter(function (f) { return isDone(f.path); }).length + " of " + list.length + " reviewed"; }
    /* Draws one part again and keeps the focus on the same button. */
    function redraw(host, html) {
      var a = v.doc.activeElement, had = host && a && host.contains(a) ? a : null, k = had && ["data-tk", "data-fd", "data-chip"].filter(function (x) { return had.hasAttribute(x); })[0];
      var by = had && (k ? "[" + k + '="' + String(had.getAttribute(k)).replace(/["\\]/g, "\\$&") + '"]' : had.classList.contains("fl") ? flAt(had) : "");
      if (!host) return;
      host.innerHTML = html;
      if (by && host.querySelector(by)) host.querySelector(by).focus({ preventScroll: true });
    }
    v.nav = function () {
      redraw(nav, navHTML(d, st, v.sel));
      redraw(tree, filesHTML(d, st, v.sel, v.dirs));
      redraw(head, headHTML(d, v.sel));
      if (head) head.hidden = !head.innerHTML;
      box.querySelectorAll("[data-rv-n]").forEach(function (n) { n.textContent = countOf(d, n.getAttribute("data-rv-n")) || ""; });
      sayJump();
    };
    /* Every comment in the files that open here: written, being written or suggested. In file order, then by line. */
    function stops() {
      if (!v.rv) return [];
      var had = {}, out = [], at = every.map(function (f) { return f.path; });
      function add(path, key) {
        if (at.indexOf(path) < 0 || had[path + "|" + key]) return;
        had[path + "|" + key] = 1;
        out.push({ path: path, key: key, file: at.indexOf(path), line: Number(key.split(":")[1]) });
      }
      st.comments.forEach(function (c) { add(c.path, c.key); });
      Object.keys(st.typing).forEach(function (k) { var i = k.lastIndexOf("|"); add(k.slice(0, i), k.slice(i + 1)); });
      v.rv.pending().forEach(function (s) { add(s.path, (s.side === "LEFT" ? "LEFT:" : "RIGHT:") + s.line); });
      return out.sort(byPlace);
    }
    function byPlace(a, b) { return a.file - b.file || a.line - b.line || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0); }
    /* The comment last jumped to, while its file is open. Else the top of the open file. */
    function placeNow() { return v.at && v.at.path === v.sel.path ? v.at : { file: every.map(function (f) { return f.path; }).indexOf(v.sel.path), line: 0, key: "" }; }
    function sayJump() {
      var all = stops(), now = placeNow(), i = all.findIndex(function (s) { return !byPlace(s, now); });
      var pane = v.panes[v.sel.path];
      if (pane && pane.view) pane.view.jump(!all.length ? "" : i < 0 ? plural(all.length, "comment", "comments") : "Comment " + (i + 1) + " of " + all.length);
    }
    /* The next comment after this place (step 1) or the one before it (-1). It goes round at either end, and focus
       stays on the arrow, in the bar of the file it opened. */
    v.step = function (step) {
      var all = stops(), now = placeNow();
      if (!all.length) return;
      var past = all.filter(function (s) { return step > 0 ? byPlace(s, now) > 0 : byPlace(s, now) < 0; });
      var to = step > 0 ? past[0] || all[0] : past[past.length - 1] || all[all.length - 1];
      jumpTo(box, to.path, to.line, to.key, function (el) {
        v.at = to; sayJump();
        box.querySelectorAll(".cmt[data-at]").forEach(function (n) { n.removeAttribute("data-at"); });
        var here = el.querySelector('.cmt[data-ck="' + to.key + '"]');
        if (here) here.setAttribute("data-at", "");
        var b = el.querySelector('[data-cj="' + step + '"]');
        if (b) b.focus({ preventScroll: true });
      });
    };
    v.codex = function () {
      var c = box.querySelector("[data-rv-cx]"), conf = c && c.querySelector("[data-cxc-confirm]");
      if (!c || (conf && !conf.hidden)) return; // a question is open there
      var was = c.querySelector("[data-cx-open]"), open = !!was && was.getAttribute("aria-expanded") === "true";
      c.innerHTML = codexHTML(d.codex, d.codexChecks, v.here) + choicesHTML();
      if (open) fold(c.querySelector("[data-cx-open]"), box);
      wireChoices(box, box, v.l, v.api, d, v.q);
    };
    /* Show one file, or say why there's none. n is the ticket it was opened from. */
    v.open = function (path, n) {
      if (!card) return;
      if (v.sel.path && v.panes[v.sel.path]) v.panes[v.sel.path].top = card.scrollTop;
      v.sel = { path: path || "", n: n || 0 };
      if (path) v.dirs[dirOf(path)] = true;
      Object.keys(v.panes).forEach(function (p) { v.panes[p].el.hidden = p !== path; });
      none.hidden = !!path;
      if (!path) none.textContent = d.files && d.files.error ? failWord(d.files.error) : !d.files ? "The changed files didn’t come back." : n ? "No changed file names this ticket. The other changed files are under Files." : "No changed file to read.";
      else if (!v.panes[path]) {
        var el = v.doc.createElement("div"); el.className = "fv"; el.setAttribute("role", "region"); el.setAttribute("aria-label", path + " at their commit");
        card.appendChild(el);
        v.panes[path] = { el: el, top: 0 };
        v.panes[path].view = viewerFor(v.doc, read1, base, el, fileOf(d, path), v.rv, list.some(function (f) { return f.path === path; }) ? markFor(path) : null);
        // The other files are read once this one is in, the next ones first, so moving on doesn't wait.
        Promise.resolve(el._fpReady).then(function () {
          var at = list.map(function (f) { return f.path; }).indexOf(path);
          if (box._fp === v) list.slice(at + 1).concat(list.slice(0, at)).slice(0, 12).forEach(function (f) { partsOf(base, f).forEach(function (p) { quietly(function () { return box._fp === v ? read1(p) : Promise.resolve(); }); }); });
        });
      }
      card.scrollTop = path ? v.panes[path].top : 0;
      v.nav();
    };
    /* Kept in this browser per commit. Marking one opens the next file that isn't. */
    function markFor(p) {
      return { count: count, done: function () { return isDone(p); }, toggle: function () {
        var seen = seenOf(d).filter(function (x) { return x !== p; }), now = !isDone(p);
        if (now) seen.push(p);
        seenSet(d, seen);
        Object.keys(v.panes).forEach(function (k) { v.panes[k].view.seen(count()); });
        v.nav();
        if (!now) return;
        var i = list.map(function (f) { return f.path; }).indexOf(p), next = null;
        for (var k = 1; k < list.length && !next; k++) if (!isDone(list[(i + k) % list.length].path)) next = list[(i + k) % list.length].path;
        if (!next) return;
        v.open(next, ticketOf(next));
        var to = side.querySelector('.rv-p:not([hidden]) .vw[aria-current="true"]') || card.querySelector(".fv:not([hidden]) .mark");
        if (to) { if (to.scrollIntoView) to.scrollIntoView({ block: "nearest" }); to.focus(); }
      } };
    }
    /* The ticket to light for a file: the one already open if it names the file, else the first in the list that does. */
    function ticketOf(path) {
      var rows = [].concat.apply([], groupsOf(d, list, st).map(function (g) { return g.rows; })).filter(function (r) { return r.files.some(function (f) { return f.path === path; }); });
      return (rows.filter(function (r) { return r.n === v.sel.n; })[0] || rows[0] || {}).n || 0;
    }
    v.ticketOf = ticketOf;
    v.first = function (sel) {
      if (sel && sel.path && v.here(sel.path)) return v.open(sel.path, sel.n);
      if (list.length || box.querySelector("[data-rv-none]")) v.open(list.length ? list[0].path : "", list.length ? ticketOf(list[0].path) : 0);
    };
    if (side) side.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target : null, b = t && t.closest(".vw"), dir = t && t.closest("[data-fd]"), tk = t && t.closest("[data-open-tk]"), shut = t && t.closest("[data-cx-open], [data-mq]");
      if (dir) { v.dirs[dir.getAttribute("data-fd")] = dir.getAttribute("aria-expanded") !== "true"; fold(dir, side); return; }
      if (shut) { fold(shut, side); kept.open[foldKey(shut)] = shut.getAttribute("aria-expanded") === "true"; return; }
      if (tk) b = nav.querySelector('[data-tk="' + tk.getAttribute("data-open-tk") + '"]');
      if (!b) return;
      var path = b.getAttribute("data-path");
      v.open(path, b.hasAttribute("data-tk") ? Number(b.getAttribute("data-tk")) : ticketOf(path));
      // Stacked on a phone, the change is below the list: bring it up.
      var win = v.doc.defaultView, r = card.getBoundingClientRect && card.getBoundingClientRect();
      if (win && r && r.height && r.top > (win.innerHeight || 0) * 0.6 && card.scrollIntoView) card.scrollIntoView({ block: "start" });
    });
    if (head) head.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-chip]") : null;
      if (b) v.open(b.getAttribute("data-chip"), v.sel.n);
    });
    return v;
  }
  /* A button that shows or hides the part it names. */
  function fold(b, host) {
    var part = b && host.querySelector("#" + b.getAttribute("aria-controls")), on = b && b.getAttribute("aria-expanded") !== "true";
    if (!part) return;
    b.setAttribute("aria-expanded", String(on)); part.hidden = !on;
  }
  function hiddenBox(box) { for (var n = box; n && n.nodeType === 1; n = n.parentNode) if (n.hidden) return true; return false; }
  function shown(box) {
    var go = box && box._fpAsk;
    if (!go) return;
    box._fpAsk = null;
    go();
  }
  /* The "?" proof floats over the code. The change scrolls and clips anything inside it, so the proof is placed against
     the window (fixed), on the side of its button with room, and never taller than that room. */
  function placeWhy(q) {
    var sw = q && q.querySelector(".sw"), b = q && q.querySelector(".qm"), win = q && q.ownerDocument && q.ownerDocument.defaultView;
    if (!sw || !b || !win || !b.getBoundingClientRect) return;
    var r = b.getBoundingClientRect(), wide = win.innerWidth || 800, w = Math.min(416, wide - 24);
    sw.style.width = w + "px";
    sw.style.left = Math.max(12, Math.min(r.left - 12, wide - w - 12)) + "px";
    sw.style.maxHeight = "";
    var h = sw.offsetHeight || 0, over = r.top - 14, under = (win.innerHeight || 0) - r.bottom - 14, up = h > under && over > under, tall = Math.min(h, Math.max(0, up ? over : under));
    if (tall < h) sw.style.maxHeight = tall + "px";
    sw.style.top = (up ? r.top - 6 - tall : r.bottom + 6) + "px";
  }
  /* Returns the "?" of the proof it closed, or null. */
  function closeWhys(box) {
    var b = null;
    box.querySelectorAll(".sgq[data-open]").forEach(function (q) { q.removeAttribute("data-open"); b = q.querySelector(".qm"); if (b) b.setAttribute("aria-expanded", "false"); });
    return b;
  }
  /* Escape puts one thing back at a time: an armed button, then an open proof. After that it closes the panel. */
  function escape(e) {
    if (e.key !== "Escape") return;
    if (!(S.disarm && S.disarm.esc())) {
      var box = S.live, dlg = box && box.closest("dialog"), b = !box || hiddenBox(box) || (dlg && !dlg.open) ? null : closeWhys(box);
      if (!b) return;
      b.focus();
    }
    e.preventDefault(); e.stopPropagation();
  }
  /* The picked week in view (a phone scrolls the switch sideways), and focus kept on it after a switch. */
  function showWeek(box, focus) {
    var on = box.querySelector('[data-fp-wk][aria-pressed="true"]'), g = on && on.parentNode;
    if (!on) return;
    if (g && g.scrollWidth > g.clientWidth) g.scrollLeft = Math.max(0, on.offsetLeft + on.offsetWidth - g.clientWidth);
    if (focus && on.focus) on.focus();
  }
  function wireBox(box) {
    if (box._fpWired) return;
    box._fpWired = true;
    box.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-fp-again]") : null, c = box._fpCtx;
      if (b && c) mount(box, c.l, c.api, c.cur, c.week, c.pr, true);
    });
    // Week switch: one listener for every redraw; a press loads that week's review in place.
    box.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-fp-wk]") : null, c = box._fpCtx;
      if (!b || !c || b.getAttribute("aria-pressed") === "true") return;
      mount(box, c.l, c.api, c.cur, Number(b.getAttribute("data-fp-wk")), undefined, true);
    });
    var win = box.ownerDocument && box.ownerDocument.defaultView;
    if (win && win.addEventListener) {
      win.addEventListener("scroll", function (e) { if (!(e.target && e.target.closest && e.target.closest(".sw"))) closeWhys(box); }, true);
      win.addEventListener("resize", function () { closeWhys(box); });
    }
    // A held Enter or Space is one press, on every button here: several of them send something.
    box.addEventListener("keydown", function (e) { if (e.repeat && (e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest("button")) e.preventDefault(); });
    var doc = box.ownerDocument;
    if (doc && !doc._fpAway) { doc._fpAway = true; doc.addEventListener("pointerdown", function (e) { if (S.disarm) S.disarm.away(e.target); }, true); doc.addEventListener("keydown", escape, true); }
    box.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      var el;
      if ((el = t.closest("[data-fp-jump]"))) {
        jumpTo(box, el.getAttribute("data-fp-jump"), Number(el.getAttribute("data-line")) || 0, el.getAttribute("data-key") || "");
        return;
      }
      if ((el = t.closest("[data-cj]"))) { if (box._fp) box._fp.step(Number(el.getAttribute("data-cj"))); return; }
      if ((el = t.closest(".score"))) {
        var out = box.querySelector(".why1"), on = el.getAttribute("aria-expanded") !== "true";
        box.querySelectorAll(".score").forEach(function (x) { x.setAttribute("aria-expanded", "false"); });
        el.setAttribute("aria-expanded", String(on));
        if (out) out.textContent = on ? el.getAttribute("data-metric") + ": " + (el.getAttribute("data-why") || "No reason given.") : "";
      }
    });
  }
  /* Open a file and bring a line into view (a Codex finding, a comment, a Monday question). */
  function jumpTo(box, path, line, key, then) {
    var v = box._fp;
    if (!v || !v.here(path)) return;
    if (v.sel.path !== path) v.open(path, v.ticketOf(path));
    var p = v.panes[path];
    Promise.resolve(p.el._fpReady).then(function () {
      if (v.sel.path !== path) return;
      var ln = p.view.line(line, key);
      if (then) then(p.el);
      if (!ln && line && p.view.gone(line, key)) return;
      var to = ln ? ln.querySelector(".lnb") : p.el.querySelector(".fv-code");
      if (to && to.scrollIntoView) to.scrollIntoView({ block: "center" });
      if (then) return;
      if (to && !to.disabled) to.focus({ preventScroll: true }); else if (ln) { ln.tabIndex = -1; ln.focus({ preventScroll: true }); }
    });
  }
  /* Score now, before 2 PM Friday or Codex's fix. Shown only while the service says it is waiting on one of those and
     nothing is scored this week. */
  function canScoreNow(d) {
    var r = d && d.run;
    if (!d || d.view === "dev" || !d.sha || !d.pr || d.pr.state === "missing") return false;
    if (d.quality && d.quality.scores && d.quality.scores.length) return false;
    return !!r && !r.open && (r.waitingOn === "cutoff" || r.waitingOn === "fix") && !r.roundsUsed;
  }
  function scoreNowHTML(d) {
    if (!canScoreNow(d)) return "";
    return '<div class="fp-now" data-fp-now><button type="button" class="btn" data-fp-now-go>' + pic("spark") + "Score the code</button>" +
      '<div class="conf" data-fp-now-confirm hidden></div></div>';
  }
  function scoreNowConfirm(d) {
    var wait = d.run && d.run.waitingOn === "fix" ? "before their fix for Codex’s findings" : "before " + opensAt(d.run && d.run.after) + " and any Codex fixes";
    return "<p>Score #" + esc(d.pr.number) + " now? Claude Sonnet grades the code as it is, " + wait + ", and this uses round 1 of 2. Codex isn’t asked. It takes the place of the automatic score.</p>" +
      '<div class="acts"><button type="button" class="btn go" data-fp-now-post>Score the code</button><button type="button" class="btn" data-fp-now-back>Back</button></div>';
  }
  function wireScoreNow(box, l, api, d, q) {
    var wrap = box.querySelector("[data-fp-now]");
    if (!wrap) return;
    var go = wrap.querySelector("[data-fp-now-go]"), conf = wrap.querySelector("[data-fp-now-confirm]");
    go.addEventListener("click", function () {
      conf.innerHTML = scoreNowConfirm(d);
      conf.hidden = false; go.hidden = true;
      var post = conf.querySelector("[data-fp-now-post]"), back = conf.querySelector("[data-fp-now-back]");
      post.focus();
      back.addEventListener("click", function () { conf.hidden = true; conf.innerHTML = ""; go.hidden = false; go.focus(); });
      post.addEventListener("click", function (e) {
        if (e && e.detail > 1) return;
        post.disabled = true; back.disabled = true;
        ask(box, l, api, d, q, false, true);
      });
    });
  }
  /* The same button once a run was used or the work moved to another pull request: it scores this one and uses a round. */
  function skipHTML(d) {
    if (!canSkip(d) || canScoreNow(d)) return "";
    return '<div class="fp-now" data-skip><button type="button" class="btn" data-skip-go>' + pic("spark") + (canRescore(d) ? "New round, " + runsLeft(d) + " left" : "Score the code") + '</button><div class="conf" data-skip-confirm hidden></div><p class="out" data-skip-out role="status"></p></div>';
  }
  function wireSkip(box, l, api, d, q) {
    var wrap = box.querySelector("[data-skip]");
    if (!wrap) return;
    var go = wrap.querySelector("[data-skip-go]"), conf = wrap.querySelector("[data-skip-confirm]"), out = wrap.querySelector("[data-skip-out]");
    function close() { conf.hidden = true; conf.innerHTML = ""; go.hidden = false; }
    go.addEventListener("click", function () {
      out.textContent = ""; conf.innerHTML = skipConfirm(d); conf.hidden = false; go.hidden = true;
      conf.querySelector("[data-cxc-back]").addEventListener("click", function () { close(); go.focus(); });
      var post = conf.querySelector("[data-skip-post]"); post.focus();
      post.addEventListener("click", function (e) {
        if (e && e.detail > 1) return;
        close(); out.textContent = "Scoring #" + d.pr.number + " now…"; out.tabIndex = -1; out.focus();
        ask(box, l, api, d, q, false, false, function (err) { out.textContent = err; go.focus(); });
      });
    });
  }
  /* Rerun: the same commit, once it has its scores. What's on screen stays until the new run works. It uses no
     round, but it counts toward the AI limit. */
  function canRescore(d) {
    if (!d || d.view === "dev" || !d.sha || !d.pr || d.pr.state === "missing" || !d.questions) return false;
    if (!d.quality || !d.quality.scores || !d.quality.scores.length) return false;
    return !!d.run && !!d.run.open && !d.run.briefOnEarlierCommit;
  }
  function rescoreHTML(d) {
    if (!canRescore(d)) return "";
    return '<div class="fp-re" data-fp-re><button type="button" class="btn" data-fp-re-go>' + pic("again") + "Rerun</button>" +
      '<div class="conf" data-fp-re-confirm hidden></div><p class="dk-muted" data-fp-re-msg role="status" hidden></p></div>';
  }
  function rescoreConfirm(d) {
    var n = sugItems(d).length;
    return "<p>Rerun the scores for #" + esc(d.pr.number) + "? Claude Sonnet reads the same commit again and writes new scores, Monday questions" + (n ? " and suggested comments" : "") +
      ". If it doesn’t work, what you see now stays. It doesn’t use a round, but it counts toward the AI limit." + (n ? " Comments you already approved stay in your review." : "") + "</p>" +
      '<div class="acts"><button type="button" class="btn go" data-fp-re-post>Rerun</button><button type="button" class="btn" data-fp-re-back>Back</button></div>';
  }
  function wireRescore(box, l, api, d, q) {
    var wrap = box.querySelector("[data-fp-re]");
    if (!wrap || wrap._fpWired) return;
    wrap._fpWired = true;
    var go = wrap.querySelector("[data-fp-re-go]"), conf = wrap.querySelector("[data-fp-re-confirm]"), msg = wrap.querySelector("[data-fp-re-msg]");
    go.addEventListener("click", function () {
      conf.innerHTML = rescoreConfirm(d);
      conf.hidden = false; go.hidden = true; msg.hidden = true;
      var post = conf.querySelector("[data-fp-re-post]"), back = conf.querySelector("[data-fp-re-back]");
      post.focus();
      back.addEventListener("click", function () { conf.hidden = true; conf.innerHTML = ""; go.hidden = false; go.focus(); });
      post.addEventListener("click", function (e) {
        if (e && e.detail > 1) return;
        conf.hidden = true; conf.innerHTML = "";
        msg.textContent = "Scoring again… the current scores stay until it’s done."; msg.hidden = false; msg.tabIndex = -1; msg.focus();
        ask(box, l, api, d, q, true, false);
      });
    });
  }
  /* Why scoring didn't run yet. Nothing was spent. */
  var HELD = {
    before_cutoff: function (at) { return opensAt(at) === "2 PM Friday" && at ? "Scored after 2 PM Friday (" + when(at) + "), once Codex fixes are in." : scoredAfter(at); },
    waiting_on_fix: function () { return "Codex found a major problem, so Claude Sonnet waits for their fix commit."; },
    no_changes_requested: function () { return "Round 2 runs after you request changes and they push an update."; },
    rounds_used: function () { return "Both rounds are scored for this pull request."; },
    early_not_allowed: function () { return "Scoring already ran this week, so it can’t start early."; },
    pr_moved: function () { return "Their pull request changed since you opened this. Open the learner again."; }
  };
  /* One run at a time: while one is out, no scoring button works. */
  function scoring(box, d, how) {
    var qb = box.querySelector("#fp-q"), qa = box.querySelector(".fp-qa"), none = !(d.quality && d.quality.scores && d.quality.scores.length);
    if (qb && how === "first") qb.innerHTML = mondayHTML(d, true, "");
    if (qa && none && how !== "skip") qa.innerHTML = qualityHTML(null, "Scoring the code now…", d.qualityRound1);
    if (box.querySelectorAll) Array.prototype.forEach.call(box.querySelectorAll("[data-skip-go], [data-fp-now-go], [data-fp-re-go]"), function (b) { b.disabled = true; });
  }
  /* The scores section and what hangs on it, drawn in place. */
  function scoresIn(box, l, api, d, q, note) {
    var qa = box.querySelector(".fp-qa"), qb = box.querySelector("#fp-q"), none = !(d.quality && d.quality.scores && d.quality.scores.length);
    if (qa) {
      qa.innerHTML = (none && note ? qualityHTML(null, note, d.qualityRound1) + scoreNowHTML(d) + skipHTML(d) : scoresHTML(d));
      wireScoreNow(box, l, api, d, q); wireRescore(box, l, api, d, q); wireSkip(box, l, api, d, q);
    }
    credit(box, d);
    if (qb) qb.innerHTML = mondayHTML(d, false, note);
    var v = box._fp;
    if (v && v.nav) { v.nav(); Object.keys(v.panes).forEach(function (p) { v.panes[p].view.hint(); }); }
  }
  function take(d, data) {
    d.questions = data.questions; d.tickets = data.tickets || d.tickets; d.quality = data.quality || null;
    if (data.run) d.run = data.run;
    if (data.suggested !== undefined) d.suggested = data.suggested;
  }
  /* Writes the scores and the Monday questions, once per commit. fresh: score again. now: before 2 PM or a fix.
     skipFail: score this pull request on a round; what's on screen stays until it works, and skipFail says why if it
     doesn't. */
  function ask(box, l, api, d, q, fresh, now, skipFail) {
    var key = busyKey(l, d, "score"), how = skipFail ? "skip" : fresh ? "again" : now ? "now" : "first", sent = d;
    if (S.busy[key]) { scoring(box, d, S.busy[key]); return; }
    S.busy[key] = how;
    scoring(box, d, how);
    call(api, "/trainer/learner/final-pr/questions" + q + d.week + (fresh ? "&fresh=1" : "") + (now ? "&now=1" : "") + (skipFail ? "&skip=1&moved=1&pr=" + encodeURIComponent(d.pr.number) : ""), { method: "POST" }).then(function (res) {
      delete S.busy[key];
      var same = !replaced(box) && box._fp && box._fp.d === d, v = same ? null : viewFor(l, d), ok = !!(res && res.ok && res.data && res.data.questions), err = "";
      if (ok) S.scored[key] = { sha: d.sha, data: res.data };
      if (!same) { // the panel was closed, redrawn or moved on while this was out
        if (!v) return;
        box = v.box; d = v.d;
        if (d.sha !== sent.sha) { scoresIn(box, l, v.api, d, q); return; }
      }
      if (box.querySelectorAll) Array.prototype.forEach.call(box.querySelectorAll("[data-skip-go], [data-fp-now-go], [data-fp-re-go]"), function (b) { b.disabled = false; });
      if (ok) {
        take(d, res.data);
        // Suggested comments sit on their files, so the block is read and drawn again.
        if ((fresh || skipFail || now || sugItems(res.data).length) && box._fpMount) { box._fpMount(); return; }
        scoresIn(box, l, api, d, q);
        return;
      }
      var e = res && res.data && res.data.error;
      err = res && res.status === 409 && HELD[e] ? HELD[e](res.data.runsAt) : e === "ai_paused" || (res && res.status === 429) ? "The AI limit is reached for now. Try again later." : !res || !res.status ? "No answer came back, so it may still be scoring. Open the learner again in a minute." : "Couldn’t score it this time. Open the learner again to retry.";
      if (skipFail && same) { skipFail(err); return; }
      if (fresh) {
        // A rerun that didn't work: everything on screen stays; say so beside the button.
        var re = box.querySelector("[data-fp-re]");
        if (re) {
          var m = re.querySelector("[data-fp-re-msg]"), g = re.querySelector("[data-fp-re-go]");
          m.textContent = err.replace(/ Open the learner again to retry\.$/, "") + " The scores shown are from the last run."; m.hidden = false;
          if (g) g.hidden = false;
        }
        return;
      }
      if (skipFail) { var o = box.querySelector("[data-skip-out]"); if (o) o.textContent = err; return; }
      scoresIn(box, l, api, d, q, err);
    });
  }

  root.FDETrainerFinalPR = {
    shown: shown,
    loadingHTML: loadingHTML,
    load: load, kept: kept, warm: warm, readState: readState, weekRead: weekRead, cellWeek: cellWeek, cellHTML: cellHTML, otherWord: otherWord, mount: mount, weekState: weekState,
    _test: { S: S, loadingHTML: loadingHTML, weeksHTML: weeksHTML, hiddenBox: hiddenBox, stateOf: stateOf, stageOf: stageOf, savedDraft: savedDraft, saveDraft: saveDraft, reviews: reviews, mergeHTML: mergeHTML, srcHTML: srcHTML, mondayHTML: mondayHTML, navHTML: navHTML, filesHTML: filesHTML, headHTML: headHTML, ghIcon: ghIcon, listHTML: listHTML, shortOf: shortOf, dueWord: dueWord, HELD: HELD, blockHTML: blockHTML, qualityHTML: qualityHTML, codexHTML: codexHTML, hunksOf: hunksOf, rowsOf: rowsOf, drawRows: drawRows, failWord: failWord,
      keyOf: keyOf, scanLine: scanLine, specOf: specOf, colorModel: colorModel, lineWord: lineWord, reviewHTML: reviewHTML, reviewListHTML: reviewListHTML, reviewPlan: reviewPlan, hintOf: hintOf, creditWord: creditWord, armedOf: armedOf, reviewFail: reviewFail, draftFor: draftFor, makeReview: makeReview, sugItems: sugItems, sugFor: sugFor, byComments: byComments, sugWhyHTML: sugWhyHTML, tiesOf: tiesOf, RV_FAIL: RV_FAIL, startState: startState, startHTML: startHTML, CX_FAIL: CX_FAIL, canScoreNow: canScoreNow, scoreNowHTML: scoreNowHTML, canRescore: canRescore, rescoreHTML: rescoreHTML, rescoreConfirm: rescoreConfirm, wireRescore: wireRescore, ask: ask, scoreNowConfirm: scoreNowConfirm, wireScoreNow: wireScoreNow, wireChoices: wireChoices, skipConfirm: skipConfirm, skipHTML: skipHTML, startConfirm: startConfirm, canSkip: canSkip }
  };
})(typeof window !== "undefined" ? window : globalThis);
