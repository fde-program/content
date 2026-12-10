/* Friday PR review on the trainer desk (Charles, Dec 9): each learner's pull request
   from dev into main in their own fork, PRs into dev counted with links only, the
   changed files sorted against the week's asks, approved ticket titles, Monday
   questions, and each changed file viewable in place.
   Design: fde-program/friday-pr-review/draft/index.html (direction D, element map
   beside it). Data (fde-backend src/final-pr.js):
     GET  /trainer/final-prs?cohort=&week=   -> { week, learners: [{ id, final, devPrs }] }
     GET  /trainer/learner/final-pr?id=&week= -> { pr, devPrs, files, asks, hasRules, tickets, questions, sha, codex, quality,
          qualityRound1, run }   files.review = the files picked to read, with sections and minutes (backend PR 89)
     POST /trainer/learner/final-pr/questions?id=&week=[&fresh=1]   409 { error, runsAt } while Sonnet waits
   The Friday rhythm (Charles, Dec 10): PR due at noon and Codex reviews it then, fixes by about 2 PM, Sonnet
   scores once after 2 PM (and waits for the fix commit when Codex found a major problem), one more round
   after the trainer requests changes, demo Monday at 10:30 AM. Late PRs and late fixes are flagged.
     GET  /trainer/learner/final-pr/file?id=&week=&path=&view=changes|whole -> { text, url, ... }
   Fork code and model text are shown with textContent or escaped, never as HTML.
   Never shows Ask or lead chat text. */
(function (root) {
  "use strict";

  var S = { api: null, cohort: "", weeks: {}, at: 0, drafts: {} };
  var GH = /^https:\/\/github\.com\/[A-Za-z0-9._\/%-]+$/;
  var EXT = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6 3H3v10h10v-3M9 3h4v4M13 3 7 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function when(v) {
    var d = new Date(String(v || ""));
    if (isNaN(d)) return "";
    return d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  /* The page's api() can throw on a dropped connection: answer like a failed call instead. */
  function call(api, path, opts) {
    return Promise.resolve().then(function () { return api(path, opts); }).then(function (r) { return r || { ok: false, status: 0, data: null }; }, function () { return { ok: false, status: 0, data: null }; });
  }
  function ghLink(url, inner, cls) {
    return GH.test(String(url || "")) ? '<a' + (cls ? ' class="' + cls + '"' : "") + ' href="' + esc(url) + '" target="_blank" rel="noopener">' + inner + '<span class="vh"> (opens on GitHub)</span></a>' : inner;
  }

  /* The state of one week's final PR: { s: data-s, w: words }. week < cur with nothing in = missing. */
  var WORD = { merged: "Merged", open: "Open", closed: "Closed, not merged" };
  function stateOf(final, week, cur) {
    if (!final || final.state === "missing") {
      if (week >= cur) return { s: "due", w: "Due Friday" };
      return { s: "missing", w: "No dev to main PR" };
    }
    var w = WORD[final.state] || String(final.state);
    if (final.late) return { s: "late", w: "Late, " + w.toLowerCase() };
    return { s: final.state, w: w };
  }

  /* Roster column. Uses the newest week with a dev-to-main PR: this week, else last week. */
  function cellHTML(l, cur) {
    if (!l || !cur) return null;
    var now = S.weeks[cur], prev = cur > 1 ? S.weeks[cur - 1] : null;
    if (!now && !prev) return null; // not loaded: the desk keeps its older column
    var a = now && now[l.id], b = prev && prev[l.id];
    var none = { final: null, devPrs: 0 };
    // This week's PR once it's in; until then last week's, which was due last Friday.
    var use = (a && a.final && a.final.state !== "missing") || !prev ? { wk: cur, r: a || none } : { wk: cur - 1, r: b || none };
    var st = stateOf(use.r.final, use.wk, cur), f = use.r.final, dev = use.r.devPrs || 0;
    var bits = [];
    if (f && f.number) bits.push("#" + f.number);
    if (f && f.otherMain) bits.push(plural(f.otherMain, "other PR", "other PRs") + " into main not counted");
    bits.push(plural(dev, "PR", "PRs") + " into dev");
    return '<button type="button" class="linkish fp-cell" data-open="' + esc(l.id) + '" data-tab="work"><span class="wst" data-s="' + esc(st.s) + '">W' + use.wk + " · " + esc(st.w) + '</span></button><span class="was">' + esc(bits.join(", ")) + "</span>";
  }

  /* One learner's final PR for one week as the roster loaded it: { s, w, number } or null if not loaded. */
  function weekState(id, week, cur) {
    var m = S.weeks[week];
    if (!m || !id) return null;
    var r = m[id] || { final: null }, st = stateOf(r.final, week, cur || week);
    return { s: st.s, w: st.w, number: r.final && r.final.number ? r.final.number : 0 };
  }

  /* Fetch this week's and last week's column for one cohort. Resolves true if either loaded. */
  function load(api, cohort, cur) {
    S.api = api || S.api;
    if (!S.api || !cohort || cohort === "__all" || !cur) return Promise.resolve(false);
    if (S.cohort !== cohort) { S.cohort = cohort; S.weeks = {}; }
    var weeks = cur > 1 ? [cur, cur - 1] : [cur];
    return Promise.all(weeks.map(function (w) {
      return call(S.api, "/trainer/final-prs?cohort=" + encodeURIComponent(cohort) + "&week=" + w).then(function (res) {
        if (!res || !res.ok || !res.data || !Array.isArray(res.data.learners)) return false;
        var m = {};
        res.data.learners.forEach(function (x) { if (x && x.id) m[x.id] = { final: x.final || null, devPrs: Number(x.devPrs) || 0 }; });
        S.weeks[w] = m;
        return true;
      });
    })).then(function (r) { S.at = Date.now(); return r.some(Boolean); });
  }

  /* ---- the panel block ---- */
  function fileRow(f, i, viewer) {
    var name = "<code>" + esc(f.path) + "</code>" + EXT;
    var ch = f.status === "added" ? "new, +" + f.additions : f.status === "removed" ? "deleted" : "+" + f.additions + " −" + f.deletions;
    var why = Array.isArray(f.why) ? f.why.join("; ") : (f.why || "");
    var id = "fp-v" + i;
    return "<li>" + ghLink(f.url, name, "fa") +
      '<span class="end"><span class="ch">' + esc(ch) + "</span>" +
      (viewer ? '<button type="button" class="btn btn-quiet vw" aria-expanded="false" aria-controls="' + id + '" data-path="' + esc(f.path) + '"' + (f.status === "removed" ? ' data-removed="1"' : "") + ">View</button>" : "") + "</span>" +
      (why ? '<span class="why">' + esc(why) + "</span>" : "") +
      (viewer ? '<div class="fv" id="' + id + '" role="region" aria-label="' + esc(f.path) + ' at their commit" hidden></div>' : "") + "</li>";
  }
  var FAIL = { not_linked: "They haven’t linked their fork yet.", not_read: "Fork reading is switched off.", rate_limited: "GitHub is busy. Try again in a few minutes.", not_found: "GitHub can’t find their fork.", github_unavailable: "GitHub didn’t answer. Try again shortly." };
  function failWord(code) { return FAIL[code] || "Couldn’t read their fork (" + String(code || "no answer") + ")."; }

  /* Where the week's one Sonnet run stands (backend runState): when it runs, what it waits on, and late flags. */
  var WAIT = {
    cutoff: function (r) { return "Claude Sonnet scores this after 2 PM" + (r.after ? " (" + when(r.after) + ")" : "") + ", once Codex fixes are in."; },
    fix: function (r, d) { var c = d.codex && d.codex.counts || {}; return (Number(c.major) ? "Codex found " + plural(Number(c.major), "major problem", "major problems") : "Codex left findings without a priority") + ", so Claude Sonnet waits for their fix commit."; },
    changes_requested: function () { return "Round 1 is scored. Round 2 runs when you request changes and they push an update."; },
    rounds_used: function () { return "Both rounds are scored. No more Sonnet runs on this pull request."; }
  };
  function runHTML(d) {
    var r = d.run;
    if (!r) return "";
    var bits = [];
    if (r.dueAt) bits.push(r.prLate ? '<b class="late">Opened after the noon deadline</b>' : "Due " + esc(when(r.dueAt)));
    if (r.fixLanded) bits.push(r.fixLate ? '<b class="late">Fix pushed ' + esc(when(r.fixAt)) + ", after 2 PM</b>" : "Fix pushed " + esc(when(r.fixAt)));
    else if (r.needsFix) bits.push("No fix commit since Codex’s review yet");
    bits.push("Round " + (Number(r.round) || 1) + " of " + (Number(r.roundsMax) || 2));
    var wait = r.waitingOn && WAIT[r.waitingOn] ? WAIT[r.waitingOn](r, d) : "";
    return '<p class="fp-run" data-late="' + (r.prLate || r.fixLate ? "yes" : "no") + '">' + bits.map(function (b) { return "<span>" + b + "</span>"; }).join("") + "</p>" +
      (wait ? '<p class="fp-wait" role="status">' + esc(wait) + "</p>" : "");
  }
  /* Read these first (backend PR 89): Sonnet's 5 to 10 picks with the sections to read and minutes, kept to
     about 20 to 30 minutes. "Reviewed" ticks stay in this browser only, per commit. */
  function secWord(x) { return x.changed > 1 ? "Lines " + x.start + " on, " + x.changed + " changed" : "Line " + x.start; }
  function seenKey(d) { return "fde_fp_seen:" + (d.learnerId || "") + ":" + d.week + ":" + (d.sha || ""); }
  function seenOf(d) { try { return JSON.parse(root.localStorage.getItem(seenKey(d)) || "[]") || []; } catch (e) { return []; } }
  function seenSet(d, list) { try { root.localStorage.setItem(seenKey(d), JSON.stringify(list)); } catch (e) { /* private mode: ticks last this view only */ } }
  function reviewRow(f, i, d, seen) {
    var tk = (f.tickets || []).map(function (n) { var t = (d.tickets || [])[n - 1]; return t ? t.title : null; }).filter(Boolean);
    var secs = (f.sections || []).map(function (x) { return "<li>" + esc(secWord(x)) + "</li>"; }).join("");
    var on = seen.indexOf(f.path) > -1;
    return fileRow(f, i, true).replace(/<\/li>$/, "") +
      '<span class="fr-meta"><span class="num">About ' + esc(plural(Number(f.minutes) || 1, "minute", "minutes")) + "</span>" +
      (tk.length ? "<span>For " + tk.map(esc).join(", ") + "</span>" : "") + "</span>" +
      (secs ? '<ul class="fr-secs" aria-label="Sections to read in ' + esc(f.path) + '">' + secs + "</ul>" : "") +
      '<label class="fr-done"><input type="checkbox" data-fp-seen="' + esc(f.path) + '"' + (on ? " checked" : "") + "> Reviewed<span class=\"vh\"> " + esc(f.path) + "</span></label></li>";
  }

  function blockHTML(d, cur) {
    var week = d.week, pr = d.pr, st = stateOf(pr, week, cur);
    var opts = "";
    for (var w = Math.max(cur, week); w >= 1; w--) opts += '<option value="' + w + '"' + (w === week ? " selected" : "") + ">Week " + w + "</option>";
    var head = '<div class="wl-top"><h3>Week ' + week + ' final PR</h3><span class="wst" data-s="' + esc(st.s) + '">' + esc(st.w) + "</span>" +
      '<label class="fp-wk"><span class="vh">Week</span><select data-fp-week>' + opts + "</select></label></div>";
    var fork = d.fork && d.fork.reason ? '<p class="dk-muted">' + esc(failWord(d.fork.reason)) + "</p>" : "";
    var devList = (d.devPrs || []).map(function (x) { return "<li>" + ghLink(x.url, esc("#" + x.number + " " + (x.title || ""))) + ' <span class="dk-muted">' + esc(WORD[x.state] || x.state) + "</span></li>"; }).join("");
    var dev = '<details class="more"><summary>' + plural((d.devPrs || []).length, "PR", "PRs") + " into dev this week</summary>" + (devList ? '<ul class="tk">' + devList + "</ul>" : '<p class="dk-muted">None.</p>') + "</details>";
    if (!pr || pr.state === "missing") {
      var other = pr && pr.otherMain ? " " + plural(pr.otherMain, "other pull request", "other pull requests") + " into main, not counted." : "";
      return '<div class="ld-blk fp">' + head + fork + '<p class="dk-muted">' + (week >= cur ? "No pull request from dev into main yet. It’s due Friday at noon." : "No pull request from dev into main for this week.") + esc(other) + "</p>" + dev + "</div>";
    }
    var files = d.files || null, total = files && !files.error ? files.total : 0;
    var adds = 0, dels = 0;
    if (files && !files.error) [].concat(files.lookFirst, files.also, files.skipped).forEach(function (f) { adds += f.additions || 0; dels += f.deletions || 0; });
    var line = '<p class="prline">' + ghLink(pr.url, esc("#" + pr.number + " " + (pr.title || ""))) + "<span>dev into main</span>" +
      (files && !files.error ? '<span class="num">' + plural(total, "file", "files") + ", +" + adds + " −" + dels + "</span>" : "") +
      "<span>opened " + esc(when(pr.createdAt)) + "</span>" + (pr.mergedAt ? "<span>merged " + esc(when(pr.mergedAt)) + "</span>" : "") + "</p>";
    var left;
    if (!files) left = '<p class="dk-muted">Loading the files…</p>';
    else if (files.error) left = '<p class="dk-muted">' + esc(failWord(files.error)) + "</p>";
    else {
      var n = 0, row = function (f) { return fileRow(f, n++, true); };
      if (files.review && files.review.length) {
        var seen = seenOf(d), done = files.review.filter(function (f) { return seen.indexOf(f.path) > -1; }).length;
        left = '<div class="wl-top"><h5 class="fp-lf">Read these</h5><span class="dk-muted num" data-fp-seen-n aria-live="polite">' + done + " of " + files.review.length + " reviewed, about " + esc(plural(Number(files.minutes) || 0, "minute", "minutes")) + "</span></div>" +
          '<ul class="fl2 fr">' + files.review.map(function (f) { return reviewRow(f, n++, d, seen); }).join("") + "</ul>" +
          (files.also.length ? '<details class="more"><summary>Also changed, ' + plural(files.also.length, "file", "files") + '</summary><ul class="fl2">' + files.also.map(row).join("") + "</ul></details>" : "") +
          (files.skipped.length ? '<details class="more"><summary>Skipped, ' + plural(files.skipped.length, "file", "files") + '</summary><ul class="fl2">' + files.skipped.map(row).join("") + "</ul></details>" : "");
      } else
      left = '<h5 class="fp-lf">Look at these first</h5>' + (files.lookFirst.length ? '<ul class="fl2">' + files.lookFirst.map(row).join("") + "</ul>" : '<p class="dk-muted">No changed file matches this week’s asks.</p>') +
        (files.also.length ? '<details class="more"><summary>Also changed, ' + plural(files.also.length, "file", "files") + '</summary><ul class="fl2">' + files.also.map(row).join("") + "</ul></details>" : "") +
        (files.skipped.length ? '<details class="more"><summary>Skipped, ' + plural(files.skipped.length, "file", "files") + '</summary><ul class="fl2">' + files.skipped.map(row).join("") + "</ul></details>" : "");
    }
    var asked = !!d.questions;
    var tks = '<h4 class="sub-h fp-gap">Tickets signed off</h4>' + ((d.tickets || []).length ? '<ul class="tk tk-s">' + d.tickets.map(function (t) {
      var where = !asked ? "Matched to files when the questions are written" : (t.files && t.files.length ? "Lands in " + t.files.map(function (p) { return p.split("/").pop(); }).join(", ") : "No changed file matches it, so ask");
      return "<li>" + esc(t.title) + "<span>" + esc(where) + "</span></li>";
    }).join("") + "</ul>" : '<p class="dk-muted">No ticket signed off for this week yet.</p>');
    // How it's operating (d/trainer.js "Weekly code review" panel): the week's asks against the changed
    // files, the quality scores (backend #74) and Codex's answer on this PR, high level only.
    var unseen = (d.asks || []).filter(function (a) { return !(a.files && a.files.length); }).length;
    var opPill = d.hasRules && (d.asks || []).length ? '<span class="wst" data-on="' + (unseen ? "watch" : "on") + '">' + (unseen ? plural(unseen, "ask", "asks") + " not seen" : "Every ask touched") + "</span>" : "";
    var asks = d.hasRules ? '<ul class="ck">' + (d.asks || []).map(function (a) {
      return "<li>" + (a.files && a.files.length ? "<b>Touched</b>" : '<b data-t="no">Not seen</b>') + "<span>" + esc(a.label || a.text) + "</span></li>";
    }).join("") + '</ul><p class="note">Matched from file names and changed lines, not a test run. “Not seen” means no file looks like it, so ask.</p>'
      : '<p class="note">No file rules for Week ' + week + " yet, so the biggest code changes are listed first.</p>";
    var op = '<div class="fp-op cw-rev"><div class="wl-top"><h4 class="sub-h">How it’s operating</h4>' + opPill + "</div>" +
      '<h4>Week ' + week + ' asks these files touch</h4>' + asks +
      '<div class="fp-qa">' + qualityHTML(d.quality, asked, d.qualityRound1) + "</div>" +
      codexHTML(d.codex) + "</div>";
    return '<div class="ld-blk fp">' + head + fork + line + runHTML(d) + '<h4 class="sub-h fp-gap">Changed files</h4>' + left + tks + op + dev + "</div>" +
      '<div class="ld-blk fp-rv" id="fp-rv"></div>' +
      '<div class="ld-blk fp-q" id="fp-q">' + questionsHTML(d.questions, false, "", d) + "</div>";
  }

  /* Quality (Charles, Dec 9 4:06 PM: "numbers out of 10"): a score and a one-line reason per
     metric, then at most 3 major problems. Written with the Monday questions, per commit. */
  function qualityHTML(qa, asked, r1) {
    var top = '<h4>Code quality</h4>';
    if (!qa || !qa.scores || !qa.scores.length) return top + '<p class="dk-muted">' + (asked ? "No scores for this commit." : "Scored after 2 PM Friday, with the Monday questions.") + "</p>";
    var rows = '<ul class="qa">' + qa.scores.map(function (x) {
      var n = Math.max(1, Math.min(10, Math.round(Number(x.score) || 0)));
      var was = r1 && r1.scores ? r1.scores.filter(function (y) { return y.metric === x.metric; })[0] : null;
      var w0 = was ? Math.max(1, Math.min(10, Math.round(Number(was.score) || 0))) : null;
      var delta = w0 == null ? "" : n === w0 ? '<span class="qa-d">Same as round 1</span>' : '<span class="qa-d" data-up="' + (n > w0 ? "yes" : "no") + '">' + (n > w0 ? "Up " : "Down ") + Math.abs(n - w0) + " from round 1 (" + w0 + ")</span>";
      return '<li><span class="qa-m">' + esc(x.metric) + '</span><b class="qa-n" data-band="' + (n >= 8 ? "on" : n >= 5 ? "watch" : "off") + '">' + n + '<span class="vh"> out of 10</span><small aria-hidden="true">/10</small></b><span class="qa-w">' + delta + esc(x.why || "") + "</span></li>";
    }).join("") + "</ul>";
    var probs = qa.problems && qa.problems.length ? '<h5 class="fp-lf">Major problems</h5><ol class="qa-p">' + qa.problems.slice(0, 3).map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ol>"
      : '<p class="dk-muted">No major problems found.</p>';
    return top + rows + probs + '<p class="note">Claude Sonnet scores the changed code only. Treat it as a first read, not a grade.</p>';
  }

  /* Codex on this PR, high level only (his 4:06 PM ask): state, counts, one fixed sentence the
     backend builds from the counts, and a link to the review on GitHub. Codex's words stay there. */
  var CX_STATE = { reviewed: ["Reviewed", "on"], not_reviewed: ["Not reviewed yet", "watch"], limited: ["Hit its limit", "watch"] };
  function codexHTML(c) {
    var top = '<div class="wl-top fp-cx"><h4>Codex review</h4>';
    if (!c) return top + '</div><p class="dk-muted">Codex’s answer shows here once their fork can be read.</p>';
    if (c.error) return top + '</div><p class="dk-muted">Couldn’t read Codex’s answer just now.</p>';
    var st = CX_STATE[c.status] || ["Unknown", "watch"];
    var counts = c.counts ? '<p class="cx-n"><b>' + (Number(c.counts.major) || 0) + "</b> major <b>" + (Number(c.counts.minor) || 0) + "</b> minor" +
      (Number(c.counts.unrated) ? " <b>" + Number(c.counts.unrated) + "</b> without a priority" : "") + "</p>" : "";
    var link = /^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+\/pull\/\d+(#pullrequestreview-\d+)?$/.test(String(c.url || "")) ? '<p class="cx-a"><a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + (c.status === "reviewed" ? "Open Codex’s review" : "Open the PR") + '<span class="vh"> (opens on GitHub)</span></a></p>' : "";
    return top + '<span class="wst" data-on="' + st[1] + '">' + esc(st[0]) + "</span></div>" + counts +
      '<p class="cx-s">' + esc(c.summary || "") + (c.reviewedAt ? ' <span class="dk-muted">' + esc(when(c.reviewedAt)) + "</span>" : "") + "</p>" +
      (c.onEarlierCommit ? '<p class="note">Codex reviewed an earlier commit. Their fix commit came after it.</p>' : "") + findingsHTML(c) + link;
  }
  /* Codex's findings as a checklist (Charles, Dec 10: "have them like checked off if they've been addressed").
     A finding is ticked when the lines it points at changed after Codex's review (backend changedSince). That
     shows the code moved, not that the fix is right, so the words say "changed", never "fixed". Codex's
     sentences are shown as text only. */
  var SEV = { major: "Major", unrated: "No priority", minor: "Minor" };
  var TICK = '<svg viewBox="0 0 16 16" focusable="false"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function findingsHTML(c) {
    var fs = Array.isArray(c.findings) ? c.findings : [];
    if (!fs.length) return "";
    var moved = fs.filter(function (f) { return f.changedSince === true; }).length;
    var known = fs.some(function (f) { return f.changedSince === true || f.changedSince === false; });
    var rows = fs.map(function (f, i) {
      var st = f.changedSince === true ? "Changed since the review" : f.changedSince === false ? "Not changed yet" : "";
      var at = f.path ? baseName(f.path) + (f.line ? " " + f.line : "") : "";
      return '<li data-s="' + esc(SEV[f.severity] ? f.severity : "minor") + '" data-done="' + (f.changedSince === true ? "yes" : "no") + '">' +
        '<span class="cx-ck" aria-hidden="true">' + (f.changedSince === true ? TICK : "") + "</span>" +
        '<span class="cx-f"><b>' + esc(SEV[f.severity] || "Minor") + ".</b> " + esc(f.text || "") + "</span>" +
        (at ? '<button type="button" class="linkish" data-fp-jump="' + esc(f.path) + '">' + esc(at) + '<span class="vh">, open this file</span></button>' : "") +
        (st ? '<span class="cx-st">' + esc(st) + "</span>" : "") + "</li>";
    }).join("");
    return '<details class="more cx-l"' + (fs.length <= 5 ? " open" : "") + "><summary>" + plural(fs.length, "finding", "findings") +
      (known ? ", " + moved + " changed since the review" : "") + '</summary><ol class="cx-fs">' + rows + "</ol>" +
      '<p class="note">Ticked when the lines a finding points at changed after Codex’s review. Read the change to see whether it fixes it.</p></details>';
  }

  /* A question's source in plain words (backend sourceOf checks each one; a question without one is dropped). */
  function srcWord(src, d) {
    if (!src || !src.kind) return "";
    if (src.kind === "file") return baseName(src.ref) + (src.line ? ", line " + src.line : "");
    if (src.kind === "ticket") { var t = d && (d.tickets || [])[Number(src.ref) - 1]; return t ? "the ticket “" + t.title + "”" : "ticket " + src.ref; }
    if (src.kind === "codex") return "Codex finding " + src.ref;
    if (src.kind === "score") return "the " + src.ref + " score";
    return "";
  }
  function questionsHTML(q, busy, err, d) {
    var top = '<div class="wl-top"><h3>Questions for Monday</h3>' + (q && q.writtenAt ? '<span class="dk-muted">Written ' + esc(when(q.writtenAt)) + " from this PR</span>" : "") + "</div>";
    if (busy) return top + '<p class="dk-muted" role="status">Writing questions from the changed code…</p>';
    var waiting = !!(d && d.run && !d.run.open);
    var body = q && q.items && q.items.length ? '<ol class="qs">' + q.items.map(function (x) {
      var src = srcWord(x.source, d);
      return "<li>" + esc(x.text) + '<span class="about">' + esc(x.about || "") + "</span>" +
        (src || x.why ? '<span class="src">' + (src ? "<b>From " + esc(src) + ".</b> " : "") + esc(x.why || "") + "</span>" : "") + "</li>";
    }).join("") + "</ol>"
      : '<p class="dk-muted">' + (err ? esc(err) : waiting ? "Written with the scores once Claude Sonnet runs." : "None yet.") + "</p>";
    var has = q && q.items && q.items.length;
    var acts = '<div class="row-acts">' + (has ? '<button type="button" class="btn btn-quiet btn-sm" data-fp-copy>Copy questions</button>' : "") +
      (waiting ? "" : '<button type="button" class="btn btn-quiet btn-sm" data-fp-new>' + (has ? "Write new questions" : "Write questions") + "</button>") +
      '<span class="copied" role="status" aria-live="polite"></span></div>';
    return top + body + acts + '<p class="note">Claude Sonnet writes these from the changed code and the week’s ask. Read them before Monday; they can be wrong.</p>';
  }

  /* The viewer for one changed file (draft: fde-program/friday-pr-review/viewer-draft, his yes Dec 9).
     Changes shows each change with 3 lines around it; unchanged stretches over 6 lines fold into one row
     that says how many lines it hides, and a run of more than 40 added or removed lines shows its first
     25. Previous and Next move between changes. Whole file shows every line with changes marked.
     Folds fill from the whole file (view=whole); without it, only the changes show. */
  var CTX_FOLD = 6, RUN_LONG = 40, RUN_SHOW = 25;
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
  /* VS Code look for the viewer (Charles, Dec 9: "colorization that matches... the bracket colorizer and
     how text is colorized in VS Code"). A small line scanner, not a parser: keywords, strings, comments,
     numbers, function and type names, and brackets colored by depth like VS Code's bracket pairs.
     Block comments, Python triple quotes and bracket depth carry from line to line in file order.
     Output is a list of { c: class, t: text } drawn with textContent, never HTML. */
  var KW = {
    py: "and as assert async await class def del False global import in is lambda None nonlocal not or pass True with from self cls",
    js: "class const let var function new this super typeof instanceof in of void delete async await import export from default extends static get set null undefined true false yield",
    java: "class interface enum extends implements new this super public private protected static final abstract void int long double float boolean char byte short null true false import package var record",
    go: "package import func var const type struct interface map chan go defer select nil true false",
    sh: "function local export readonly declare in true false",
    sql: "select from where join left right inner outer on as insert into values update set delete create table index primary key not null and or order group by having limit distinct alter drop references default"
  };
  var CTL = {
    py: "if elif else for while break continue return try except finally raise yield",
    js: "if else for while do break continue return try catch finally throw switch case",
    java: "if else for while do break continue return try catch finally throw throws switch case",
    go: "if else for range break continue return switch case fallthrough goto",
    sh: "if then else elif fi for while do done case esac return exit",
    sql: "case when then else end"
  };
  var LANG = { py: "py", js: "js", mjs: "js", cjs: "js", jsx: "js", ts: "js", tsx: "js", json: "json", java: "java", kt: "java", go: "go", sh: "sh", bash: "sh", yml: "yaml", yaml: "yaml", toml: "yaml", sql: "sql", css: "css" };
  function setOf(str) { var m = {}; String(str || "").split(" ").forEach(function (w) { if (w) m[w] = 1; }); return m; }
  var SPEC = {};
  function specOf(path) {
    var ext = (String(path).split("/").pop().split(".").pop() || "").toLowerCase(), k = LANG[ext];
    if (!k) return null;
    if (!SPEC[k]) {
      var base = k === "json" || k === "yaml" || k === "css" ? "" : k;
      SPEC[k] = { k: k, kw: setOf(KW[base]), ctl: setOf(CTL[base]), ci: k === "sql",
        line: k === "py" || k === "sh" || k === "yaml" ? "#" : k === "sql" ? "--" : k === "json" ? "" : "//",
        block: k === "js" || k === "java" || k === "go" || k === "css" ? ["/*", "*/"] : null, triple: k === "py" };
    }
    return SPEC[k];
  }
  var OPEN = "([{", CLOSE = ")]}", Q3 = ['"""', "'''"];
  /* One line into colored parts. st = { blk: end marker of an open comment or string, or "", d: bracket depth }. */
  function scanLine(t, sp, st) {
    var out = [], i = 0, n = t.length, buf = "";
    function push(c, x) { if (!x) return; if (buf) { out.push({ c: "", t: buf }); buf = ""; } out.push({ c: c, t: x }); }
    while (i < n) {
      if (st.blk) {
        var e = t.indexOf(st.blk, i), kind = st.blk === "*/" ? "cm" : "st";
        if (e < 0) { push(kind, t.slice(i)); i = n; break; }
        push(kind, t.slice(i, e + st.blk.length)); i = e + st.blk.length; st.blk = ""; continue;
      }
      var ch = t.charAt(i), rest = t.slice(i);
      if (sp.line && rest.indexOf(sp.line) === 0 && !(sp.k === "sh" && i > 0 && /\S/.test(t.charAt(i - 1)))) { push("cm", rest); break; }
      if (sp.block && rest.indexOf(sp.block[0]) === 0) { st.blk = sp.block[1]; push("cm", sp.block[0]); i += 2; continue; }
      if (sp.triple && (rest.indexOf(Q3[0]) === 0 || rest.indexOf(Q3[1]) === 0)) { st.blk = rest.slice(0, 3); push("st", st.blk); i += 3; continue; }
      if (ch === '"' || ch === "'" || (ch === "`" && sp.k === "js")) {
        var j = i + 1;
        while (j < n && t.charAt(j) !== ch) j += t.charAt(j) === "\\" ? 2 : 1;
        var str = t.slice(i, Math.min(n, j + 1));
        // A JSON or YAML key reads as a name, like VS Code's property color.
        push((sp.k === "json" || sp.k === "yaml") && /^\s*:/.test(t.slice(j + 1)) ? "pr" : "st", str); i += str.length; continue;
      }
      var num = /^\d[\w.]*/.exec(rest);
      if (num && !/[\w$]/.test(t.charAt(i - 1) || "")) { push("nu", num[0]); i += num[0].length; continue; }
      var id = /^[A-Za-z_$@][\w$]*/.exec(rest);
      if (id) {
        var w = id[0], lw = sp.ci ? w.toLowerCase() : w, after = t.slice(i + w.length);
        var c = sp.ctl[lw] ? "ct" : sp.kw[lw] ? "kw" : w.charAt(0) === "@" ? "fn" : /^\s*\(/.test(after) ? "fn"
          : sp.k === "yaml" && /^\s*:/.test(after) && !/\S/.test(t.slice(0, i).replace(/-/g, "")) ? "pr" : /^[A-Z][a-z]/.test(w) && sp.k !== "sql" ? "ty" : "";
        if (c) push(c, w); else buf += w;
        i += w.length; continue;
      }
      var o = OPEN.indexOf(ch), cl = CLOSE.indexOf(ch);
      if (o > -1) { push("b" + (st.d % 3), ch); st.d++; i++; continue; }
      if (cl > -1) { st.d = Math.max(0, st.d - 1); push("b" + (st.d % 3), ch); i++; continue; }
      buf += ch; i++;
    }
    if (buf) out.push({ c: "", t: buf });
    return out;
  }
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
  /* One code line. cm (a line inside a change, which GitHub can take a comment on) makes the line
     number a button that opens a comment box under the line. */
  function lineEl(doc, l, cm) {
    var ln = doc.createElement("span"); ln.className = "ln"; ln.setAttribute("data-k", l.k);
    var key = cm ? keyOf(l) : "", i;
    if (key) {
      i = doc.createElement("button"); i.type = "button"; i.className = "lc"; i.textContent = String(l.n);
      i.setAttribute("aria-label", "Comment on " + lineWord(key)); i.setAttribute("data-ck", key);
      ln.setAttribute("data-ck", key);
    } else { i = doc.createElement("i"); i.textContent = String(l.n); }
    var b = doc.createElement("b"); b.textContent = l.k === "add" ? "+" : l.k === "del" ? "−" : "";
    ln.appendChild(i); ln.appendChild(b);
    // Code is drawn as text only; colored parts are spans with textContent.
    if (l.p && l.p.length) {
      var tx = doc.createElement("span"); tx.className = "tx";
      l.p.forEach(function (x) { if (!x.c) { tx.appendChild(doc.createTextNode(x.t)); return; } var sx = doc.createElement("span"); sx.className = "sx-" + x.c; sx.textContent = x.t; tx.appendChild(sx); });
      ln.appendChild(tx);
    } else ln.appendChild(doc.createTextNode(l.t));
    return ln;
  }
  function foldEl(doc, lines, word, cm) {
    var f = doc.createElement("button"); f.type = "button"; f.className = "fold";
    var a = lines[0].n, z = lines[lines.length - 1].n;
    var b = doc.createElement("b"); b.textContent = "Show " + plural(lines.length, word + " line", word + " lines");
    var s = doc.createElement("span"); s.textContent = a !== "" && z !== "" ? "lines " + a + " to " + z : "";
    f.appendChild(b); f.appendChild(s);
    f.addEventListener("click", function () {
      var frag = doc.createDocumentFragment();
      var code = f.parentNode;
      lines.forEach(function (l) { frag.appendChild(lineEl(doc, l, cm)); });
      code.replaceChild(frag, f);
      if (cm && cm.rv) cm.rv.paint(code, cm.path);
    });
    return f;
  }
  /* Draw rows into code. view: "changes" folds, "whole" draws every line. */
  function drawRows(doc, code, model, view, cm) {
    code.textContent = "";
    model.rows.forEach(function (r) {
      if (r.gap) {
        if (view === "whole" || r.gap.length <= CTX_FOLD) r.gap.forEach(function (l) { code.appendChild(lineEl(doc, l)); });
        else code.appendChild(foldEl(doc, r.gap, "unchanged"));
        return;
      }
      if (model.hunks > 1 || model.whole) {
        var hd = doc.createElement("span"); hd.className = "hk"; hd.setAttribute("data-h", String(r.hunk));
        hd.textContent = "Change " + (r.hunk + 1) + ", lines " + r.h.first + " to " + r.h.last + (r.h.where ? ", in " + r.h.where : "");
        code.appendChild(hd);
      }
      var run = [];
      function flush() {
        if (view === "changes" && run.length > RUN_LONG) {
          run.slice(0, RUN_SHOW).forEach(function (l) { code.appendChild(lineEl(doc, l, cm)); });
          code.appendChild(foldEl(doc, run.slice(RUN_SHOW), run[0].k === "add" ? "more new" : "more removed", cm));
        } else run.forEach(function (l) { code.appendChild(lineEl(doc, l, cm)); });
        run = [];
      }
      r.h.lines.forEach(function (l) {
        if (l.k !== "ctx" && (!run.length || run[0].k === l.k)) { run.push(l); return; }
        flush();
        if (l.k === "ctx") code.appendChild(lineEl(doc, l, cm)); else run.push(l);
      });
      flush();
    });
  }

  function viewerFor(doc, api, base, pane, f, rv) {
    var view = "changes", cur = 0, model = null, meta = {};
    pane.textContent = "";
    var bar = doc.createElement("div"); bar.className = "fv-bar";
    var nav = doc.createElement("span"); nav.className = "nav"; nav.setAttribute("role", "group"); nav.setAttribute("aria-label", "Changes");
    var prev = doc.createElement("button"), next = doc.createElement("button"), out = doc.createElement("output");
    prev.type = next.type = "button"; prev.textContent = "↑"; next.textContent = "↓";
    prev.setAttribute("aria-label", "Previous change"); next.setAttribute("aria-label", "Next change"); out.setAttribute("aria-live", "polite");
    nav.appendChild(prev); nav.appendChild(out); nav.appendChild(next);
    var seg = doc.createElement("span"); seg.className = "seg"; seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Show");
    var bCh = doc.createElement("button"), bWh = doc.createElement("button");
    [[bCh, "Changes", "changes"], [bWh, "Whole file", "whole"]].forEach(function (p) {
      p[0].type = "button"; p[0].textContent = p[1]; p[0].setAttribute("aria-pressed", String(p[2] === view)); p[0].setAttribute("data-v", p[2]); seg.appendChild(p[0]);
    });
    var sum = doc.createElement("span"); sum.className = "sum";
    var sp = doc.createElement("span"); sp.className = "sp";
    var gh = doc.createElement("a"); gh.textContent = "Open on GitHub"; gh.target = "_blank"; gh.rel = "noopener"; gh.hidden = true;
    if (GH.test(String(f.url || ""))) { gh.href = f.url; gh.hidden = false; }
    bar.appendChild(nav); bar.appendChild(seg); bar.appendChild(sum); bar.appendChild(sp); bar.appendChild(gh);
    var code = doc.createElement("div"); code.className = "fv-code"; code.tabIndex = 0; code.setAttribute("data-path", f.path); code.setAttribute("aria-label", f.path + " at their commit");
    var foot = doc.createElement("div"); foot.className = "fv-foot"; foot.setAttribute("role", "status");
    pane.appendChild(bar); pane.appendChild(code); pane.appendChild(foot);
    nav.hidden = true; seg.hidden = true; foot.textContent = "Loading…";
    function go(i, move) {
      var n = model ? model.hunks : 0;
      cur = Math.max(0, Math.min(n - 1, i));
      out.textContent = n ? "Change " + (cur + 1) + " of " + n : "No changes";
      prev.disabled = cur <= 0; next.disabled = cur >= n - 1;
      Array.prototype.forEach.call(code.querySelectorAll(".hk"), function (h) { h.classList.toggle("on", Number(h.getAttribute("data-h")) === cur); });
      var h = code.querySelector('.hk[data-h="' + cur + '"]');
      if (h && move) code.scrollTop = h.offsetTop - code.offsetTop;
    }
    var cm = rv ? { rv: rv, path: f.path } : null;
    function draw() { drawRows(doc, code, model, view, cm); if (rv) rv.paint(code, f.path); go(cur, false); }
    if (rv) code.addEventListener("click", function (e) { rv.click(e, code, f.path); });
    prev.addEventListener("click", function () { go(cur - 1, true); });
    next.addEventListener("click", function () { go(cur + 1, true); });
    seg.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!t || t.disabled) return;
      view = t.getAttribute("data-v");
      bCh.setAttribute("aria-pressed", String(view === "changes")); bWh.setAttribute("aria-pressed", String(view === "whole"));
      draw();
    });
    var q = base + "&path=" + encodeURIComponent(f.path);
    var wantWhole = f.status !== "removed";
    Promise.all([call(api, q + "&view=changes"), wantWhole ? call(api, q + "&view=whole") : Promise.resolve(null)]).then(function (r) {
      var ch = r[0] && r[0].data ? r[0].data : {}, wh = r[1] && r[1].ok && r[1].data ? r[1].data : null;
      if (GH.test(String(ch.url || ""))) { gh.href = ch.url; gh.hidden = false; }
      var patch = r[0] && r[0].ok && typeof ch.text === "string" ? ch.text : null;
      // A cut patch can't say what changed past the cut, so its gaps aren't filled from the whole file.
      var whole = wh && typeof wh.text === "string" && !ch.cut ? wh.text : null;
      if (patch == null && whole == null) {
        var e = ch.error || (wh && wh.error) || (r[0] ? r[0].status : "no answer");
        foot.textContent = ch.note || (e === "too_big" ? "The file is too large to show here. Open it on GitHub." : e === "not_text" || e === "no_patch" ? "GitHub has no text changes for this file. Open it on GitHub." : "Couldn’t load it (" + e + ").");
        return;
      }
      model = rowsOf(patch || "", whole); // no patch but a whole file: shown plain
      colorModel(model, f.path);
      if (!patch) view = "whole";
      sum.textContent = "+" + (f.additions || 0) + " −" + (f.deletions || 0) + (model.total ? ", " + plural(model.total, "line", "lines") : "");
      nav.hidden = model.hunks < 2;
      seg.hidden = !model.whole || f.status === "added";
      foot.textContent = ch.cut ? "Only the first part of the changes is shown. Open on GitHub for the rest."
        : !patch ? (ch.note || "GitHub sent no line changes for this file.")
        : !model.whole && wantWhole ? "Only the changed parts can be shown for this file." : "";
      draw();
    });
  }


  /* ---- Sending a review from the desk (Charles, Dec 9: "comment only" token, his name on GitHub,
     the trainer's name at the end). POST /trainer/learner/final-pr/review?id=&week= with
     { event, body, comments: [{ path, line, side, body }] }; the backend adds "From <name>, FDE trainer",
     sends it with DESK_REVIEW_TOKEN and writes a staff audit entry (who, learner, PR, kind, counts).
     Drafts live in this page only (S.drafts), per learner and week, and are gone on reload. ---- */
  var REVIEW_AS = "Charles Jester’s GitHub account";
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
    not_reviewable: "This pull request can’t take a review from the desk.", github_unavailable: "GitHub didn’t answer. Try again shortly.",
    rate_limited: "GitHub is busy. Try again in a few minutes."
  };
  function keyOf(l) {
    if (l.k === "del") return l.o ? "LEFT:" + l.o : "";
    return typeof l.n === "number" ? "RIGHT:" + l.n : "";
  }
  function lineWord(key) { var p = String(key).split(":"); return (p[0] === "LEFT" ? "removed line " : "line ") + p[1]; }
  function baseName(p) { return String(p).split("/").pop(); }
  function draftFor(id, week, sha) {
    var k = id + ":" + week, st = S.drafts[k];
    if (!st) st = S.drafts[k] = { comments: [], body: "", event: "COMMENT", sha: sha || "" };
    st.stale = !!(st.comments.length && sha && st.sha && st.sha !== sha);
    if (!st.comments.length) st.sha = sha || "";
    return st;
  }
  /* The comment store for one mounted PR: paints notes into open viewers and keeps the review box in step. */
  function makeReview(doc, st, box) {
    var editing = {}, rv = { st: st, onChange: null };
    function find(path, key) { for (var i = 0; i < st.comments.length; i++) if (st.comments[i].path === path && st.comments[i].key === key) return i; return -1; }
    function lnOf(code, key) { return code.querySelector('.ln[data-ck="' + key + '"]'); }
    function btn(cls, word, attr) { var b = doc.createElement("button"); b.type = "button"; b.className = cls; b.textContent = word; b.setAttribute(attr, ""); return b; }
    rv.paint = function (code, path) {
      Array.prototype.slice.call(code.querySelectorAll(".lc-note")).forEach(function (n) { n.parentNode.removeChild(n); });
      st.comments.forEach(function (c) {
        if (c.path !== path || editing[path + "|" + c.key]) return;
        var ln = lnOf(code, c.key);
        if (!ln) return; // inside a fold: still listed in the review box
        var n = doc.createElement("div"); n.className = "lc-note"; n.setAttribute("data-ck", c.key);
        var h = doc.createElement("b"); h.textContent = "Your comment on " + lineWord(c.key);
        var t = doc.createElement("p"); t.textContent = c.body;
        var a = doc.createElement("span"); a.className = "row-acts";
        a.appendChild(btn("btn btn-quiet btn-sm", "Edit", "data-lc-edit")); a.appendChild(btn("btn btn-quiet btn-sm", "Remove", "data-lc-del"));
        n.appendChild(h); n.appendChild(t); n.appendChild(a);
        code.insertBefore(n, ln.nextSibling);
      });
    };
    rv.paintAll = function () {
      Array.prototype.forEach.call(box.querySelectorAll(".fv-code[data-path]"), function (c) { rv.paint(c, c.getAttribute("data-path")); });
    };
    function changed() { rv.paintAll(); if (rv.onChange) rv.onChange(); }
    function openForm(code, path, key) {
      var ln = lnOf(code, key);
      if (!ln) return;
      var old = code.querySelector('.lc-form[data-ck="' + key + '"]');
      if (old) { old.querySelector("textarea").focus(); return; }
      editing[path + "|" + key] = true; rv.paint(code, path);
      var i = find(path, key), id = "lc-" + Math.random().toString(36).slice(2, 9);
      var f = doc.createElement("div"); f.className = "lc-form"; f.setAttribute("data-ck", key);
      var lb = doc.createElement("label"); lb.className = "fl"; lb.htmlFor = id; lb.textContent = "Comment on " + lineWord(key) + " of " + baseName(path);
      var ta = doc.createElement("textarea"); ta.id = id; ta.rows = 3; ta.maxLength = LIM.comment; ta.value = i > -1 ? st.comments[i].body : "";
      var a = doc.createElement("span"); a.className = "row-acts";
      a.appendChild(btn("btn btn-outline btn-sm", i > -1 ? "Save comment" : "Add to review", "data-lc-save")); a.appendChild(btn("btn btn-quiet btn-sm", "Cancel", "data-lc-cancel"));
      f.appendChild(lb); f.appendChild(ta); f.appendChild(a);
      code.insertBefore(f, ln.nextSibling);
      ta.focus();
    }
    function closeForm(code, path, key, focusLine) {
      var f = code.querySelector('.lc-form[data-ck="' + key + '"]');
      if (f) f.parentNode.removeChild(f);
      delete editing[path + "|" + key];
      rv.paint(code, path);
      var b = focusLine && code.querySelector('button.lc[data-ck="' + key + '"]');
      if (b) b.focus();
    }
    rv.click = function (e, code, path) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      var holder = b.closest(".lc-form, .lc-note"), key = b.getAttribute("data-ck") || (holder && holder.getAttribute("data-ck"));
      if (!key) return;
      if (b.classList.contains("lc")) return openForm(code, path, key);
      var i = find(path, key);
      if (b.hasAttribute("data-lc-edit")) return openForm(code, path, key);
      if (b.hasAttribute("data-lc-del")) { if (i > -1) st.comments.splice(i, 1); closeForm(code, path, key, true); return changed(); }
      if (b.hasAttribute("data-lc-cancel")) return closeForm(code, path, key, true);
      if (b.hasAttribute("data-lc-save")) {
        var ta = holder.querySelector("textarea"), text = String(ta.value || "").trim();
        if (!text) { ta.focus(); return; }
        if (i < 0 && st.comments.length >= LIM.comments) { ta.setCustomValidity && ta.setCustomValidity("25 line comments is the most one review takes."); ta.reportValidity && ta.reportValidity(); return; }
        var p = key.split(":");
        var c = { path: path, key: key, side: p[0], line: Number(p[1]), body: text };
        if (i > -1) st.comments[i] = c; else st.comments.push(c);
        closeForm(code, path, key, true);
        return changed();
      }
    };
    rv.remove = function (i) { st.comments.splice(i, 1); changed(); };
    rv.clear = function () { st.comments = []; st.body = ""; st.event = "COMMENT"; st.stale = false; editing = {}; changed(); };
    return rv;
  }

  function reviewListHTML(st) {
    if (!st.comments.length) return '<p class="dk-muted rv-none">No line comments yet. Open a file above and press a line number to comment on that line.</p>';
    return '<h4 class="sub-h">Line comments, ' + st.comments.length + "</h4>" + (st.stale ? '<p class="note">They pushed since you wrote these. Check each line still points where you meant.</p>' : "") +
      '<ul class="rv-c">' + st.comments.map(function (c, i) {
        var t = c.body.length > 90 ? c.body.slice(0, 88) + "…" : c.body;
        return "<li><span><code>" + esc(baseName(c.path)) + "</code> " + esc(lineWord(c.key)) + "</span><span class=\"rv-t\">" + esc(t) + '</span><button type="button" class="btn btn-quiet btn-sm" data-rv-del="' + i + '">Remove<span class="vh"> comment on ' + esc(baseName(c.path) + " " + lineWord(c.key)) + "</span></button></li>";
      }).join("") + "</ul>";
  }
  function reviewHTML(d, st, name) {
    var done = d.pr && (d.pr.state === "merged" || d.pr.state === "closed");
    var ev = done ? "COMMENT" : st.event;
    function opt(v, word, hint) {
      var off = done && v !== "COMMENT";
      return '<label class="rv-o"><input type="radio" name="fp-rv-ev" value="' + v + '"' + (ev === v ? " checked" : "") + (off ? " disabled" : "") + "><span><b>" + word + "</b>" + hint + "</span></label>";
    }
    return '<div class="wl-top"><h3>Your review</h3></div>' +
      '<p class="dk-muted">Posts to GitHub on #' + esc(d.pr.number) + " under " + REVIEW_AS + " and ends with “From [your name], FDE trainer”. The desk keeps who sent it, never the text.</p>" +
      '<label class="fl" for="fp-rv-body">Summary' + (name ? " for " + esc(name) : "") + '<textarea id="fp-rv-body" rows="4" maxlength="' + LIM.body + '" placeholder="What works, and what to change before Monday">' + esc(st.body) + "</textarea></label>" +
      '<div class="rv-list" data-rv-list>' + reviewListHTML(st) + "</div>" +
      '<fieldset class="rv-kind"><legend>Send as</legend>' + opt("COMMENT", "Comment", "Notes only. It doesn’t approve.") + opt("REQUEST_CHANGES", "Request changes", "Asks for fixes before it merges.") + opt("APPROVE", "Approve", "Signs off on the pull request.") + "</fieldset>" +
      (done ? '<p class="note">This pull request is ' + (d.pr.state === "merged" ? "merged" : "closed") + ", so only a comment fits.</p>" : "") +
      '<div class="row-acts"><button type="button" class="btn btn-quiet btn-sm" data-rv-check>Check and post</button><span class="rv-out" role="status" aria-live="polite"></span></div>' +
      '<div class="rv-confirm" data-rv-confirm hidden></div>';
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
  function wireReview(box, l, api, d, q, rv) {
    var el = box.querySelector("#fp-rv");
    if (!el) return;
    var st = rv.st, name = String(l.name || "").split(" ")[0];
    el.innerHTML = reviewHTML(d, st, name);
    var ta = el.querySelector("#fp-rv-body"), list = el.querySelector("[data-rv-list]"), out = el.querySelector(".rv-out"), conf = el.querySelector("[data-rv-confirm]"), go = el.querySelector("[data-rv-check]");
    rv.onChange = function () { list.innerHTML = reviewListHTML(st); };
    ta.addEventListener("input", function () { st.body = ta.value; });
    el.querySelectorAll('input[name="fp-rv-ev"]').forEach(function (r) { r.addEventListener("change", function () { if (r.checked) st.event = r.value; }); });
    list.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-rv-del]") : null;
      if (b) { rv.remove(Number(b.getAttribute("data-rv-del"))); go.focus(); }
    });
    function lock(on) {
      ta.disabled = on; go.disabled = on;
      el.querySelectorAll('input[name="fp-rv-ev"]').forEach(function (r) { r.disabled = on || (r.value !== "COMMENT" && d.pr && (d.pr.state === "merged" || d.pr.state === "closed")); });
    }
    function checked() { var r = el.querySelector('input[name="fp-rv-ev"]:checked'); return r ? r.value : "COMMENT"; }
    go.addEventListener("click", function () {
      out.textContent = "";
      var plan = reviewPlan(st, checked());
      if (plan.error) { out.textContent = RV_FAIL[plan.error]; if (plan.error !== "too_many_comments") ta.focus(); return; }
      var s = plan.send, n = s.comments.length;
      conf.innerHTML = '<p>Post this ' + EVENT[s.event] + " on #" + esc(d.pr.number) + (d.fork && d.fork.repo ? " in " + esc(d.fork.repo) : "") + (n ? ", with " + plural(n, "line comment", "line comments") : "") +
        "? It goes on GitHub under " + REVIEW_AS + " with your name at the end, and the desk can’t take it back.</p>" +
        '<div class="row-acts"><button type="button" class="btn btn-primary btn-sm" data-rv-post>Post to GitHub</button><button type="button" class="btn btn-quiet btn-sm" data-rv-back>Back</button></div>';
      conf.hidden = false; lock(true);
      var post = conf.querySelector("[data-rv-post]"), back = conf.querySelector("[data-rv-back]");
      post.focus();
      back.addEventListener("click", function () { conf.hidden = true; conf.innerHTML = ""; lock(false); go.focus(); });
      post.addEventListener("click", function () {
        post.disabled = true; back.disabled = true; post.textContent = "Posting…";
        call(api, "/trainer/learner/final-pr/review" + q + d.week, { method: "POST", body: JSON.stringify(s) }).then(function (res) {
          if (!box.contains(el)) return;
          var data = res && res.data || {};
          if (res && res.ok && data.ok) {
            rv.clear();
            wireReview(box, l, api, d, q, rv);
            var o = el.querySelector(".rv-out"), url = data.review && data.review.url;
            o.textContent = "Posted to GitHub. ";
            if (RV_URL.test(String(url || ""))) { var a = (box.ownerDocument || root.document).createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Open it on GitHub"; o.appendChild(a); }
            return;
          }
          conf.hidden = true; conf.innerHTML = ""; lock(false);
          var code = data.error || (res ? res.status : 0);
          out.textContent = res && res.status === 403 ? "That learner isn’t in your cohorts." : code === "github_rejected" ? "GitHub turned it down" + (data.message ? ": " + String(data.message).slice(0, 200) : ".") : (RV_FAIL[code] || "Couldn’t post it (" + code + "). Nothing was sent.");
          go.focus();
        });
      });
    });
  }

  function fileOf(d, path) {
    var fs = d.files && !d.files.error ? [].concat(d.files.lookFirst, d.files.also, d.files.skipped) : [];
    for (var i = 0; i < fs.length; i++) if (fs[i].path === path) return fs[i];
    return { path: path };
  }
  /* Draw the block for one learner into box. cur = the cohort's week today. */
  function mount(box, l, api, cur, week) {
    if (!box || !api || !l) return;
    var doc = box.ownerDocument || root.document, wk = week || cur || 1;
    var q = "?id=" + encodeURIComponent(l.id) + "&week=";
    box.innerHTML = '<p class="dk-muted">Reading their pull requests…</p>';
    var seq = (box._fpSeq = (box._fpSeq || 0) + 1);
    call(api, "/trainer/learner/final-pr" + q + wk).then(function (res) {
      if (box._fpSeq !== seq) return;
      if (!res || !res.ok || !res.data) { box.innerHTML = '<p class="dk-muted">' + (res && res.status === 403 ? "That learner isn’t in your cohorts." : "Couldn’t load their final PR (" + esc((res && res.data && res.data.error) || (res ? res.status : "no answer")) + ").") + "</p>"; return; }
      var d = res.data;
      d.learnerId = l.id;
      box.innerHTML = blockHTML(d, cur || d.week);
      wireSeen(box, d);
      wireJump(box);
      var rv = d.pr && d.pr.state !== "missing" && d.sha ? makeReview(doc, draftFor(l.id, d.week, d.sha), box) : null;
      var sel = box.querySelector("[data-fp-week]");
      if (sel) sel.addEventListener("change", function () { mount(box, l, api, cur, Number(sel.value)); });
      box.querySelectorAll(".vw").forEach(function (b) {
        b.addEventListener("click", function () {
          var pane = box.querySelector("#" + b.getAttribute("aria-controls")), open = b.getAttribute("aria-expanded") === "true";
          if (!pane) return;
          if (!open && !pane.firstChild) viewerFor(doc, api, "/trainer/learner/final-pr/file" + q + d.week, pane, fileOf(d, b.getAttribute("data-path")), rv);
          pane.hidden = open; b.setAttribute("aria-expanded", String(!open)); b.textContent = open ? "View" : "Hide";
        });
      });
      if (rv) wireReview(box, l, api, d, q, rv);
      else { var rb = box.querySelector("#fp-rv"); if (rb) rb.innerHTML = '<p class="dk-muted">Reviews open once GitHub has this pull request’s commit.</p>'; }
      wireQuestions(box, l, api, d, q);
      // First open of a PR with no questions yet: write them once (kept per commit by the backend).
      // Only when the run is open (backend runState): before 2 PM or while waiting on a fix, nothing is called.
      if (d.sha && !d.questions && (!d.run || d.run.open)) ask(box, l, api, d, q, false);
    });
  }
  function wireSeen(box, d) {
    var n = box.querySelector("[data-fp-seen-n]");
    box.querySelectorAll("[data-fp-seen]").forEach(function (c) {
      c.addEventListener("change", function () {
        var list = seenOf(d).filter(function (p) { return p !== c.getAttribute("data-fp-seen"); });
        if (c.checked) list.push(c.getAttribute("data-fp-seen"));
        seenSet(d, list);
        var all = (d.files && d.files.review) || [];
        if (n) n.textContent = n.textContent.replace(/^\d+ of/, all.filter(function (f) { return list.indexOf(f.path) > -1; }).length + " of");
      });
    });
  }
  /* A Codex finding's file button opens that file's viewer in place. */
  function wireJump(box) {
    box.querySelectorAll("[data-fp-jump]").forEach(function (b) {
      b.addEventListener("click", function () {
        var path = b.getAttribute("data-fp-jump"), v = null;
        box.querySelectorAll(".vw").forEach(function (x) { if (!v && x.getAttribute("data-path") === path) v = x; });
        if (!v) return;
        var det = v.closest ? v.closest("details") : null;
        if (det) det.open = true;
        if (v.getAttribute("aria-expanded") !== "true") v.click();
        v.focus();
      });
    });
  }
  function wireQuestions(box, l, api, d, q) {
    var qb = box.querySelector("#fp-q");
    if (!qb) return;
    var c = qb.querySelector("[data-fp-copy]"), n = qb.querySelector("[data-fp-new]"), out = qb.querySelector(".copied");
    if (c) c.addEventListener("click", function () {
      var text = (d.questions.items || []).map(function (x, i) { return (i + 1) + ". " + x.text; }).join("\n");
      var nav = root.navigator;
      Promise.resolve().then(function () { return nav.clipboard.writeText(text); }).then(function () { out.textContent = "Copied"; }, function () { out.textContent = "Couldn’t copy here"; });
    });
    if (n) n.addEventListener("click", function () { ask(box, l, api, d, q, !!d.questions); });
  }
  /* Why Sonnet didn't run yet (backend 409, Charles, Dec 10). Nothing was spent. */
  var HELD = {
    before_cutoff: function (at) { return "Claude Sonnet runs after 2 PM Friday" + (at ? " (" + when(at) + ")" : "") + ", once Codex fixes are in."; },
    waiting_on_fix: function () { return "Codex found a major problem, so Claude Sonnet waits for their fix commit."; },
    no_changes_requested: function () { return "Round 2 runs after you request changes and they push an update."; },
    rounds_used: function () { return "Both rounds are scored for this pull request."; }
  };
  function ask(box, l, api, d, q, fresh) {
    var qb = box.querySelector("#fp-q");
    if (!qb) return;
    qb.innerHTML = questionsHTML(d.questions, true, "", d);
    call(api, "/trainer/learner/final-pr/questions" + q + d.week + (fresh ? "&fresh=1" : ""), { method: "POST" }).then(function (res) {
      if (!box.contains(qb)) return;
      if (res && res.ok && res.data && res.data.questions) {
        d.questions = res.data.questions; d.tickets = res.data.tickets || d.tickets; d.quality = res.data.quality || null;
        // Ticket matches arrive with the questions: redraw the ticket list too.
        var tk = box.querySelector(".fp .tk-s");
        var fresh2 = blockHTML(d, Number((box.querySelector("[data-fp-week]") || {}).value) || d.week);
        var tmp = (box.ownerDocument || root.document).createElement("div"); tmp.innerHTML = fresh2;
        var tk2 = tmp.querySelector(".fp .tk-s");
        if (tk && tk2) tk.innerHTML = tk2.innerHTML;
        var qa = box.querySelector(".fp-qa"), qa2 = tmp.querySelector(".fp-qa");
        if (qa && qa2) qa.innerHTML = qa2.innerHTML;
        if (res.data.run) d.run = res.data.run;
        qb.innerHTML = questionsHTML(d.questions, false, "", d);
      } else {
        var e = res && res.data && res.data.error;
        qb.innerHTML = questionsHTML(d.questions, false, res && res.status === 409 && HELD[e] ? HELD[e](res.data.runsAt) : e === "ai_paused" || (res && res.status === 429) ? "The AI limit is reached for now. Try again later." : "Couldn’t write questions this time. Try again.", d);
      }
      wireQuestions(box, l, api, d, q);
    });
  }

  root.FDETrainerFinalPR = {
    load: load, cellHTML: cellHTML, mount: mount, weekState: weekState,
    _test: { S: S, stateOf: stateOf, runHTML: runHTML, findingsHTML: findingsHTML, srcWord: srcWord, HELD: HELD, reviewRow: reviewRow, blockHTML: blockHTML, questionsHTML: questionsHTML, qualityHTML: qualityHTML, codexHTML: codexHTML, hunksOf: hunksOf, rowsOf: rowsOf, drawRows: drawRows, failWord: failWord,
      keyOf: keyOf, scanLine: scanLine, specOf: specOf, colorModel: colorModel, lineWord: lineWord, reviewHTML: reviewHTML, reviewListHTML: reviewListHTML, reviewPlan: reviewPlan, draftFor: draftFor, RV_FAIL: RV_FAIL }
  };
})(typeof window !== "undefined" ? window : globalThis);
