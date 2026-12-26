/* Friday PR review on the trainer desk (Charles, Dec 9): each learner's pull request
   from dev into main in their own fork, PRs into dev counted with links only, the
   changed files sorted against the week's asks, approved ticket titles, Monday
   questions, and each changed file viewable in place.
   Design: fde-program/friday-pr-review/review-draft-8/index.html (his yes Dec 10; element map in
   friday-pr-review/rebuild-205/element-map.md). Data (fde-backend src/final-pr.js):
     GET  /trainer/final-prs?cohort=&week=   -> { week, learners: [{ id, final, devPrs }] }
     GET  /trainer/learner/final-pr?id=&week= -> { pr, devPrs, files, asks, hasRules, tickets, questions, sha, codex, quality,
          qualityRound1, run }   files.review = the files picked to read, with sections and minutes (backend PR 89)
     POST /trainer/learner/final-pr/questions?id=&week=[&fresh=1]   409 { error, runsAt } while Sonnet waits
   The Friday rhythm (Charles, Dec 10): PR due at noon and Codex reviews it then, fixes by about 2 PM, Sonnet
   scores once after 2 PM (and waits for the fix commit when Codex found a major problem), one more round
   after the trainer requests changes, or on the trainer's press when the work moved to another pull request
   (&skip=1&pr=, Dec 24), demo Monday at 10:30 AM. Late PRs and late fixes are flagged.
     GET  /trainer/learner/final-pr/file?id=&week=&path=&view=changes|whole -> { text, url, ... }
   Fork code and model text are shown with textContent or escaped, never as HTML.
   Never shows Ask or lead chat text. */
(function (root) {
  "use strict";

  var S = { api: null, cohort: "", weeks: {}, reads: {}, at: 0, drafts: {} };
  var GH = /^https:\/\/github\.com\/[A-Za-z0-9._\/%-]+$/;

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
        var m = {};
        res.data.learners.forEach(function (x) { if (x && x.id) m[x.id] = { final: x.final || null, devPrs: Number(x.devPrs) || 0 }; });
        S.weeks[w] = m;
        return true;
      });
    })).then(function (r) { S.at = Date.now(); return r.some(Boolean); });
  }

  /* ---- the panel block ---- */
  var FAIL = { not_linked: "They haven’t linked their fork yet.", not_read: "Fork reading is switched off.", rate_limited: "GitHub is busy. Try again in a few minutes.", not_found: "GitHub can’t find their fork.", github_unavailable: "GitHub didn’t answer. Try again shortly." };
  function failWord(code) { return FAIL[code] || "Couldn’t read their fork (" + String(code || "no answer") + ")."; }

  /* ---- Draft 8 (fde-program/friday-pr-review/review-draft-8, his yes Dec 10; Dec 10 his words: "it needs
     to be draft 8"). Left: the files to read, each opening in place, with Mark reviewed in the viewer.
     Right: tickets, code quality, then one review section that is the form, waiting on their update, or
     Questions for Monday. Every element below is draft 8's; nothing is added that draft 8 doesn't show. ---- */
  function firstName(l) { return String((l && l.name) || "").split(" ")[0] || "They"; }
  /* "Friday, Dec 11 at 12:00 PM", as draft 8 writes a due time. */
  function dueWord(v) {
    var d = new Date(String(v || ""));
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) + " at " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  /* Reviewed marks stay in this browser only, per learner, week and commit. */
  function seenKey(d) { return "fde_fp_seen:" + (d.learnerId || "") + ":" + d.week + ":" + (d.sha || ""); }
  function seenOf(d) { try { return JSON.parse(root.localStorage.getItem(seenKey(d)) || "[]") || []; } catch (e) { return []; } }
  function seenSet(d, list) { try { root.localStorage.setItem(seenKey(d), JSON.stringify(list)); } catch (e) { /* private mode: marks last this view only */ } }
  var GH_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.82 1.23.82.72 1.23 1.88.87 2.34.67.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
  /* The file's own place on the pull request's Files changed tab (backend prUrl; Charles, Dec 23), else at the commit. */
  var GH_FILE = /^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+\/pull\/\d+\/files#diff-[0-9a-f]{64}(?:R\d+)?$/;
  function ghIcon(url, path, prUrl) {
    var inPr = GH_FILE.test(String(prUrl || "")), href = inPr ? prUrl : url;
    if (!inPr && !GH.test(String(url || ""))) return '<span class="gh" aria-hidden="true"></span>';
    return '<a class="gh" href="' + esc(href) + '" target="_blank" rel="noopener" aria-label="Open ' + esc(baseName(path)) + (inPr ? " in the pull request" : "") + ' on GitHub" title="' + (inPr ? "Open in the pull request" : "Open on GitHub") + '">' + GH_ICON + "</a>";
  }
  function addsHTML(f) { var r = Number(f.deletions) || 0; return '<span class="a">+' + (Number(f.additions) || 0) + "</span>" + (r ? '<span class="r">−' + r + "</span>" : ""); }
  /* One file to read: name (opens it in place), Reviewed once marked, its tickets, the line counts, GitHub. */
  /* Sonnet's suggested review comments (Charles, Dec 18: "3 and 5 comments, only addressing major issues",
     each on its file, for the trainer to approve or edit, with a "?" that shows the proof and why this one).
     Backend d.suggested = { items: [{ id, path, line, side, body, why, over, quote: [{ n, t }], ties: { metric, ticket, codex } }],
     leftOut: [text] }. Nothing posts until the trainer approves it and presses Post. */
  /* Ids carry the run's writtenAt, so after a rerun ("Score again") the new suggestions start fresh and never
     pick up an approve or dismiss from the last run's c1..c5. Comments already approved stay as the trainer's. */
  function sugItems(d) {
    if (!d || !d.suggested || !Array.isArray(d.suggested.items)) return [];
    var at = d.suggested.writtenAt ? String(d.suggested.writtenAt) + "|" : "";
    return d.suggested.items.filter(function (s) { return s && s.id && s.path && s.line && s.body; })
      .map(function (s) { return at ? Object.assign({}, s, { id: at + s.id }) : s; });
  }
  function sugFor(d, path) { return sugItems(d).filter(function (s) { return s.path === path; }); }
  /* Charles, Dec 18 2:17 PM: "bumps anything with a comment to be in the top ... from like most to least comments".
     The backend already sends them this way; this keeps it true for any list. Ties keep their order. */
  function byComments(list, d) {
    return list.map(function (f, i) { return [f, i, sugFor(d, f.path).length]; })
      .sort(function (a, b) { return b[2] - a[2] || a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  function reviewRow(f, i, d, seen) {
    var nums = (f.tickets || []).filter(function (n) { return (d.tickets || [])[n - 1]; });
    var id = "fp-v" + i, ns = sugFor(d, f.path).length;
    var sg = ns ? '<span class="fr-sg">' + plural(ns, "suggested comment", "suggested comments") + "</span>" : "";
    return '<li class="fr" data-i="' + i + '"><div class="fr-row">' +
      '<button type="button" class="fr-name vw" aria-expanded="false" aria-controls="' + id + '" data-path="' + esc(f.path) + '"' + (f.status === "removed" ? ' data-removed="1"' : "") + ' title="' + esc(f.path) + '">' + esc(f.path) + "</button>" +
      '<span class="fr-done"' + (seen.indexOf(f.path) > -1 ? "" : " hidden") + ">Reviewed</span>" +
      '<span class="fr-tk">' + (nums.length ? "Ticket " + nums.join(", ") : "") + "</span>" +
      '<span class="fr-d num">' + addsHTML(f) + "</span>" + ghIcon(f.url, f.path, f.prUrl) + "</div>" + (f.why && f.why[0] || sg ? '<p class="fr-why">' + (f.why && f.why[0] ? esc(f.why[0]) + (sg ? ", " : "") : "") + sg + "</p>" : "") +
      '<div class="fv" id="' + id + '" role="region" aria-label="' + esc(f.path) + ' at their commit" hidden></div></li>';
  }
  /* What the tab shows while the PR loads: the panel's own frame, so nothing moves when it arrives. */
  function loadingHTML(top) {
    return '<div class="ld-blk fp fp8 fp-load" aria-busy="true">' + (top || "") + '<p class="dk-muted fp-sub" role="status">Loading their pull request…</p>' +
      '<div class="fp-cols"><div class="fp-col"><i class="sk sk-h"></i><i class="sk"></i><i class="sk"></i><i class="sk"></i></div>' +
      '<div class="fp-col fp-side"><i class="sk sk-h"></i><i class="sk"></i><i class="sk"></i></div></div></div>';
  }
  /* Draft 8's "Also changed": one muted sentence naming the files not picked to read. */
  /* The changed files nobody picked to read, folded: one line each with why it was left out. */
  function alsoHTML(files) {
    var rows = (files.also || []).map(function (f) { return [f, ""]; })
      .concat((files.skipped || []).map(function (f) { return [f, f.why && f.why[0] ? "skipped, " + f.why[0] : "skipped, generated or setup file"]; }));
    if (!rows.length) return "";
    return '<details class="fr-more"><summary>Also changed, ' + plural(rows.length, "file", "files") + '</summary><ul class="fr-more-l">' + rows.map(function (r) {
      return '<li><span class="fr-more-p" title="' + esc(r[0].path) + '">' + esc(r[0].path) + '</span><span class="fr-d num">' + addsHTML(r[0]) + "</span>" + (r[1] ? '<span class="fr-more-w">' + esc(r[1]) + "</span>" : "") + "</li>";
    }).join("") + "</ul></details>";
  }
  /* Tickets signed off for this week (backend: approved ticket titles only). */
  function ticketsHTML(d) {
    var tl = d.tickets || [];
    var top = '<div class="hrow"><h3>Tickets signed off</h3><span class="dk-muted">' + (tl.length ? plural(tl.length, "ticket", "tickets") : "") + "</span></div>";
    if (!tl.length) return top + '<p class="dk-muted">No ticket signed off for this week yet.</p>';
    return top + '<ul class="tks">' + tl.map(function (t, i) {
      return '<li data-tone="healthy" data-n="' + (i + 1) + '"><div class="tk-s"><span class="tkn" aria-label="Ticket ' + (i + 1) + '">' + (i + 1) + '</span><span class="tkt">' + esc(t.title) + '</span><span class="pace" data-tone="healthy">Signed off</span></div></li>';
    }).join("") + "</ul>";
  }

  /* Code quality: five scores out of 10 as rings with a short label; a press shows the reason under them.
     In round 2 each ring shows its change since round 1. */
  var GAUGE_C = 2 * Math.PI * 24;
  var SHORT = [[/ticket/i, "Tickets"], [/error|input/i, "Errors"], [/test/i, "Tests"], [/secur/i, "Security"], [/read/i, "Readable"]];
  function shortOf(m) { for (var i = 0; i < SHORT.length; i++) if (SHORT[i][0].test(String(m))) return SHORT[i][1]; return String(m || ""); }
  function clamp10(v) { return Math.max(1, Math.min(10, Math.round(Number(v) || 0))); }
  function wasOf(r1, metric) {
    var w = r1 && r1.scores ? r1.scores.filter(function (y) { return y.metric === metric; })[0] : null;
    return w ? clamp10(w.score) : null;
  }
  function qualityHTML(qa, note, r1, old) {
    var two = !!(r1 && r1.scores && r1.scores.length);
    var top = '<div class="hrow"><h3>Code quality</h3><span class="dk-muted">Claude Sonnet, out of 10' + (two ? ", change since round 1" : "") + "</span></div>";
    if (!qa || !qa.scores || !qa.scores.length) return top + '<p class="dk-muted" role="status">' + esc(note || "Scored after 2 PM Friday, once Codex fixes are in.") + "</p>";
    var rows = '<ul class="gauges">' + qa.scores.map(function (x) {
      var n = clamp10(x.score), w0 = two ? wasOf(r1, x.metric) : null, dd = w0 == null ? 0 : n - w0;
      var why = String(x.why || "No reason given.").trim().replace(/([^.!?])$/, "$1.") + (w0 == null ? "" : dd ? " Was " + w0 + " in round 1." : " Same as round 1.");
      var band = n >= 8 ? "on" : n >= 5 ? "watch" : "off";
      return '<li><button type="button" class="gauge" data-b="' + band + '" aria-expanded="false" aria-label="' + esc(x.metric) + ", " + n + ' out of 10" data-metric="' + esc(x.metric) + '" data-why="' + esc(why) + '">' +
        '<svg viewBox="0 0 56 56" aria-hidden="true" focusable="false"><circle class="trk" cx="28" cy="28" r="24"/><circle class="val" cx="28" cy="28" r="24" stroke-dasharray="' + (GAUGE_C * n / 10).toFixed(1) + " " + GAUGE_C.toFixed(1) + '"/><text class="gn" x="28" y="33" text-anchor="middle">' + n + "</text></svg>" +
        '<span class="gl">' + esc(shortOf(x.metric)) + "</span>" + (two ? '<span class="gd"' + (dd < 0 ? " data-down" : "") + ">" + (dd ? (dd > 0 ? "+" : "−") + Math.abs(dd) : "") + "</span>" : "") + "</button></li>";
    }).join("") + "</ul>";
    return top + rows + (old ? '<p class="dk-muted">Scored on an earlier commit.</p>' : qa.codexPr ? '<p class="dk-muted">Scored with Codex’s findings from #' + esc(qa.codexPr) + ".</p>" : qa.noCodex ? '<p class="dk-muted">Scored without a Codex review.</p>' : qa.early ? '<p class="dk-muted">Scored early, before any Codex fixes.</p>' : "") + '<p class="why1" aria-live="polite"></p>';
  }

  /* Codex: its counts, each opening its findings on hover, focus or a tap, then a GitHub link.
     Codex's sentences are shown as text only. */
  var SEV = { major: "Major", unrated: "No priority", minor: "Minor" };
  var SEV_W = { major: "major", minor: "minor", unrated: "without a priority" };
  /* Sonnet's check on each finding (backend codexChecks, Charles Dec 10 8:04 PM): a green
     check when addressed, a yellow dash when mitigated, a red X when untouched. Before the
     Sonnet run there is no check, and the row keeps its severity dot. Matched by file, line
     and severity, then by the finding's sentence. */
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
    if (!k) return '<i class="dot"></i>';
    var m = CHK[k.status], why = String(k.why || "").trim();
    return '<span class="ck" data-ck="' + k.status + '" role="img" aria-label="' + esc(m.label + (why ? ": " + why : "")) + '" title="' + esc(m.label + (why ? ": " + why : "")) + '">' +
      '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + m.svg + "</svg></span>";
  }
  function codexHTML(c, checks) {
    var top = "<h3>Codex review</h3>";
    if (!c) return top + '<p class="dk-muted">Shows here once their fork can be read.</p>';
    if (c.error) return top + '<p class="dk-muted">Couldn’t read Codex’s review just now.</p>';
    var GH_CX = /^https:\/\/github\.com\/fde-program\/[A-Za-z0-9._-]+\/pull\/\d+(#pullrequestreview-\d+)?$/, link = GH_CX.test(String(c.url || "")) ? '<a class="linkish cx-gh" href="' + esc(c.url) + '" target="_blank" rel="noopener">Open on GitHub</a>' : "";
    // Findings from another pull request into main this week, named, until this one has its own (Charles, Dec 24).
    var e = c.status !== "reviewed" && c.earlier && c.earlier.fromPr ? c.earlier : null;
    if (c.status !== "reviewed" && !e) return top + '<p class="dk-muted">' + (c.status === "limited" ? "Codex hit its limit on this pull request." : "Codex hasn’t reviewed this pull request.") + "</p>" + link;
    if (e) {
      top += '<p class="dk-muted">' + (c.status === "limited" ? "Codex hit its limit on this pull request." : "Codex hasn’t reviewed this pull request.") + " These findings are from #" + esc(e.fromPr) + ", reviewed " + esc(when(e.reviewedAt)) + ".</p>";
      link = GH_CX.test(String(e.url || "")) ? '<a class="linkish cx-gh" href="' + esc(e.url) + '" target="_blank" rel="noopener">Open #' + esc(e.fromPr) + " on GitHub</a>" : "";
      c = e;
    }
    var fs = Array.isArray(c.findings) ? c.findings : [], counts = c.counts || null;
    var hovs = ["major", "minor", "unrated"].map(function (sev) {
      var list = fs.filter(function (f) { return (SEV[f.severity] ? f.severity : "minor") === sev; });
      var n = counts ? Number(counts[sev]) || 0 : list.length;
      if (sev === "unrated" && !n) return "";
      var rows = list.map(function (f) {
        var at = f.path ? baseName(f.path) + (f.line ? " " + f.line : "") : "";
                return '<li data-s="' + sev + '">' + markHTML(checkOf(f, checks)) + '<span title="'  + esc(f.text || "") + '">' + esc(f.text || "") + "</span>" +
          (at ? '<button type="button" class="linkish" data-fp-jump="' + esc(f.path) + '" data-line="' + esc(f.line || "") + '">' + esc(at) + "</button>" : "<span></span>") + "</li>";
      }).join("");
      var id = "fp-cx-" + sev;
      return '<div class="hov" data-s="' + sev + '"' + (rows ? "" : " data-empty") + '><button type="button" class="hv" aria-expanded="false"' + (rows ? ' aria-controls="' + id + '"' : "") + '><i class="dot"></i><b>' + n + "</b> " + SEV_W[sev] + "</button>" +
        (rows ? '<div class="pop" id="' + id + '" role="group" aria-label="' + esc(SEV[sev]) + ' findings"><ul class="fnd">' + rows + "</ul></div>" : "") + "</div>";
    }).join("");
    return top + '<div class="hovs">' + hovs + "</div>" + link;
  }

  /* Where the pull request stands, from GitHub (backend codex: changesRequestedAt, approvedAt, headAt).
     done: merged or closed, so there's nothing left to approve. While it's open the review form always shows
     (Charles, Dec 23: "because this is still in a PR, I need to be able to approve or merge"), on any week and
     after an approval; at says which line goes above it: first, wait (changes asked for, nothing pushed since),
     final (they pushed after that) or approved. */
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
    if (src.kind === "ticket") return "Ticket " + esc(src.ref);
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
  /* Client and technical questions (backend items[].kind, Charles Dec 21), each under its own heading.
     Questions written before Dec 21 carry no kind and show as one list, as before. */
  var KIND_HEAD = { client: "Client questions", technical: "Technical questions" };
  function mondayHTML(d, busy, err) {
    if (busy) return '<p class="dk-muted" role="status">Writing questions from the changed code…</p>';
    var q = d.questions;
    function list(items) {
      return '<ul class="mq">' + items.map(function (x) {
        var s = srcHTML(x.source, d);
        return '<li><p class="q">' + esc(x.text) + "</p>" + (s || x.why ? '<p class="src">' + (s ? "From " + s + ". " : "") + esc(x.why || "") + "</p>" : "") + "</li>";
      }).join("") + "</ul>";
    }
    if (q && q.items && q.items.length) {
      if (!q.items.some(function (x) { return KIND_HEAD[x.kind]; })) return list(q.items);
      return ["client", "technical"].map(function (k) {
        var mine = q.items.filter(function (x) { return (KIND_HEAD[x.kind] ? x.kind : "client") === k; });
        return mine.length ? '<h4 class="mq-h">' + KIND_HEAD[k] + "</h4>" + list(mine) : "";
      }).join("");
    }
    return '<p class="dk-muted">' + esc(err || "Written with the scores once Claude Sonnet runs.") + "</p>";
  }

  /* Which pull request is showing (Charles, Dec 10: "can we just have the same view on a non-dev PR just
     mention there's no need for review as it's not to main"). Backend PR 94: d.view is "final" or "dev". */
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

  /* Week switch on Client work (Charles, Dec 21: "a previous and current week type ordeal. That way I can look
     back at like the questions that had been generated for them."). Week 1 to this week, newest last, on the
     shared switch. The backend serves any week 1 to 10
     (fde-backend src/final-pr.js weekParam), so a past week shows its stored PR, files and Monday questions. */
  function weeksHTML(week, cur) {
    var last = Math.min(10, Math.max(cur || 0, week || 0));
    if (last < 2) return "";
    var h = "";
    for (var w = 1; w <= last; w++) {
      h += '<button type="button" data-fp-wk="' + w + '" aria-pressed="' + (w === week) + '">Week ' + w + (w === cur ? ", this week" : "") + "</button>";
    }
    // The shared switch for up to 4 weeks; more than that is the shared row of tabs (next/shell.css).
    return '<div class="fp-weeks ' + (last > 4 ? "tabrow" : "switcher") + '" role="group" aria-label="Week to review">' + h + "</div>";
  }
  function blockHTML(d, cur, l) {
    var pr = d.pr;
    var fork = d.fork && d.fork.reason ? '<p class="dk-muted">' + esc(failWord(d.fork.reason)) + "</p>" : "";
    var isDev = d.view === "dev" && d.devPr;
    if (!isDev && (!pr || pr.state === "missing")) {
      var other = pr && pr.otherMain ? " " + plural(pr.otherMain, "other pull request", "other pull requests") + " into main, not counted." : "";
      return '<div class="ld-blk fp fp8">' + weeksHTML(d.week, cur) + '<p class="dk-muted fp-sub">Week ' + esc(d.week) + " pull request into main.</p>" + fork + '<p class="dk-muted">' + (d.week >= cur ? "No pull request yet this week. The one into main is due Friday at 12:00 PM." : "No pull request into main for this week.") + esc(other) + "</p></div>";
    }
    var r = d.run || {};
    var sub = isDev ? "Week " + esc(d.week) + " pull request into dev, #" + esc(d.devPr.number) + (d.devPr.title ? ", " + esc(d.devPr.title) : "") + ", " + esc(DEV_WORD[d.devPr.state] || d.devPr.state) + "." : "Week " + esc(d.week) + " pull request into main, #" + esc(pr.number) + ", " + esc((WORD[pr.state] || String(pr.state)).toLowerCase()) + "." + (r.dueAt ? " Due " + esc(dueWord(r.dueAt)) + "." : "") +
      (r.prLate ? ' <b class="late">Opened after the noon deadline.</b>' : "") + (r.fixLate ? ' <b class="late">Fix pushed after 2 PM.</b>' : "");
    var files = d.files || null, left, count = "", heading = "";
    if (!files) left = '<p class="dk-muted">Loading the files…</p>';
    else if (files.error) left = '<p class="dk-muted">' + esc(failWord(files.error)) + "</p>";
    else {
      // Backend PR 89 sends Sonnet's picks as files.review; before it, the rules' look-first list stands in.
      var list = byComments(files.review && files.review.length ? files.review : files.lookFirst || [], d);
      var seen = seenOf(d), done = list.filter(function (f) { return seen.indexOf(f.path) > -1; }).length;
      /* The file count sits in the heading (Charles, Dec 9: "I don't notice that there's other files there"). */
      var all = Number(files.total) || list.length, picked = !!(files.review && files.review.length);
      if (picked && all > list.length) heading = "Files to review";
      else if (list.length > 1) heading = list.length + " changed files";
      var pickLine = picked && all > list.length ? '<p class="dk-muted fr-pick">Sonnet picked ' + list.length + " of the " + all + " changed files. The other " + (all - list.length) + " are under Also changed.</p>" : "";
      count = list.length ? '<span class="dk-muted num" data-fp-seen-n aria-live="polite">' + done + " of " + list.length + " reviewed</span>" : "";
      left = pickLine + (list.length ? '<ul class="files">' + list.map(function (f, i) { return reviewRow(f, i, d, seen); }).join("") + "</ul>" : '<p class="dk-muted">No changed file to read.</p>') +
        alsoHTML({ also: files.review && files.review.length ? files.also : [], skipped: [].concat(files.review && files.review.length ? [] : files.also || [], files.skipped || []) });
    }
    var right = '<section class="fp-sec">' + ticketsHTML(d) + "</section>" + (isDev
      ? '<section class="fp-sec">' + codexHTML(d.codex, null) + '</section><section class="fp-sec"><p class="dk-muted">Code quality, your review and the Monday questions are for the pull request into main.</p></section>'
      : '<section class="fp-sec fp-qa">' + qualityHTML(d.quality, "", d.qualityRound1, !!(d.run && d.run.briefOnEarlierCommit)) + scoreNowHTML(d) + rescoreHTML(d) + "</section>" +
      '<section class="fp-sec rv" id="fp-rv"></section>') +
      '<p class="privacy fp-privacy">You see what they submitted and counts. Their Ask and lead chats stay private.</p>';
    return '<div class="ld-blk fp fp8"' + (isDev ? " data-fp-dev" : "") + ">" + weeksHTML(d.week, cur) + '<div class="fp-top"><p class="dk-muted fp-sub">' + sub + "</p>" + pickHTML(d) + "</div>" + (isDev ? devNote(d, cur) : "") + fork +
      '<div class="fp-cols"><div class="fp-col" role="region" aria-label="Changed files"><div class="hrow"><h3>' + (heading || "Changed files") + "</h3>" + count + "</div>" + left + "</div>" +
      '<div class="fp-col fp-side" role="region" aria-label="Review">' + right + "</div></div></div>";
  }

  /* The viewer for one changed file, as draft 8 draws it. Changes shows each change with 3 lines around
     it; unchanged stretches over 6 lines fold into one "N unchanged lines" row, and a run of more than 40
     added or removed lines shows its first 25. Whole file shows every line with changes marked.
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
  /* VS Code look for the viewer (Charles, Dec 9: "colorization that matches... the bracket colorizer and
     how text is colorized in VS Code"). The scanner is next/code-colors.js, shared with the lessons: one line in,
     a list of { c: class, t: text } out, drawn with textContent, never HTML. trainer.html loads it first. */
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
  /* One code line, as draft 8 draws it: the line number (a button when GitHub can take a comment on the
     line), the +/− sign, the code, and a blue + that shows on hover. cm says the line is inside a change. */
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
    if (l.p && l.p.length) l.p.forEach(function (x) { if (!x.c) { tx.appendChild(doc.createTextNode(x.t)); return; } var sx = doc.createElement("span"); sx.className = "sx-" + x.c; sx.textContent = x.t; tx.appendChild(sx); });
    else tx.appendChild(doc.createTextNode(l.t));
    if (key) {
      var ad = doc.createElement("button"); ad.type = "button"; ad.className = "addc"; ad.tabIndex = -1; ad.setAttribute("aria-hidden", "true"); ad.setAttribute("data-ck", key); ad.textContent = "+";
      tx.appendChild(ad);
    }
    ln.appendChild(tx);
    return ln;
  }
  /* Draft 8's fold: "N unchanged lines", not a control. Whole file shows them. */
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

  /* Draft 8's viewer: Changes or Whole file, and Mark reviewed, over the code. mk = { done(), toggle() }. */
  function viewerFor(doc, api, base, pane, f, rv, mk) {
    var view = "changes", model = null;
    pane.textContent = "";
    var bar = doc.createElement("div"); bar.className = "fv-bar";
    var seg = doc.createElement("span"); seg.className = "switcher seg"; seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Show");
    var bCh = doc.createElement("button"), bWh = doc.createElement("button");
    [[bCh, "Changes", "changes"], [bWh, "Whole file", "whole"]].forEach(function (p) {
      p[0].type = "button"; p[0].textContent = p[1]; p[0].setAttribute("aria-pressed", String(p[2] === view)); p[0].setAttribute("data-v", p[2]); seg.appendChild(p[0]);
    });
    var mark = doc.createElement("button"); mark.type = "button"; mark.className = "btn btn-outline btn-sm mark";
    function markWord() { var on = !!(mk && mk.done()); mark.setAttribute("aria-pressed", String(on)); mark.textContent = on ? "Reviewed, undo" : "Mark reviewed"; }
    markWord();
    bar.appendChild(seg); bar.appendChild(mark);
    var wrap = doc.createElement("div"); wrap.className = "fv-code"; wrap.tabIndex = 0; wrap.setAttribute("role", "region"); wrap.setAttribute("aria-label", f.path);
    var code = doc.createElement("div"); code.className = "code-in"; code.setAttribute("data-path", f.path);
    wrap.appendChild(code);
    var foot = doc.createElement("div"); foot.className = "fv-foot"; foot.setAttribute("role", "status");
    pane.appendChild(bar); pane.appendChild(wrap); pane.appendChild(foot);
    seg.hidden = true; foot.textContent = "Loading…";
    var cm = rv ? { rv: rv, path: f.path } : null;
    function draw() { drawRows(doc, code, model, view, cm); if (rv) rv.paint(code, f.path); }
    /* The code sits in the page, with no scroll box of its own (Charles, Dec 10: the wheel got stuck in it).
       If the first changed line is off screen, bring it to the middle, so a long file opens on its edits. */
    function showEdits() {
      var el = code.querySelector('.ln[data-k="add"], .ln[data-k="del"]'), win = doc.defaultView;
      if (!el || !el.getBoundingClientRect || !win || !el.scrollIntoView) return;
      var r = el.getBoundingClientRect(), h = win.innerHeight || 0;
      if (h && r.height && (r.top < 0 || r.bottom > h - 40)) el.scrollIntoView({ block: "center" });
    }
    if (rv) code.addEventListener("click", function (e) { rv.click(e, code, f.path); });
    mark.addEventListener("click", function () { if (mk) mk.toggle(); markWord(); });
    seg.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!t || t.disabled) return;
      view = t.getAttribute("data-v");
      bCh.setAttribute("aria-pressed", String(view === "changes")); bWh.setAttribute("aria-pressed", String(view === "whole"));
      draw(); showEdits();
    });
    var q = base + "&path=" + encodeURIComponent(f.path);
    var wantWhole = f.status !== "removed";
    pane._fpReady = Promise.all([call(api, q + "&view=changes"), wantWhole ? call(api, q + "&view=whole") : Promise.resolve(null)]).then(function (r) {
      var ch = r[0] && r[0].data ? r[0].data : {}, wh = r[1] && r[1].ok && r[1].data ? r[1].data : null;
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
      seg.hidden = !model.whole || f.status === "added";
      foot.textContent = ch.cut ? "Only the first part of the changes is shown. Open on GitHub for the rest."
        : !patch ? (ch.note || "GitHub sent no line changes for this file.")
        : !model.whole && wantWhole ? "Only the changed parts can be shown for this file." : "";
      draw(); showEdits();
    });
    return { mark: markWord };
  }


  /* ---- Sending a review from the desk (Charles, Dec 9: "comment only" token, his name on GitHub,
     the trainer's name at the end). POST /trainer/learner/final-pr/review?id=&week= with
     { event, body, comments: [{ path, line, side, body }] }; the backend adds "From <name>, FDE trainer",
     sends it with DESK_REVIEW_TOKEN and writes a staff audit entry (who, learner, PR, kind, counts).
     It also carries pr and sha, the ones on screen: if they've moved, the backend sends nothing (pr_moved). ---- */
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
    rate_limited: "GitHub is busy. Try again in a few minutes.",
    pr_moved: "They pushed or opened a new pull request since you opened this. Nothing was sent. Refresh the page; your comments are kept."
  };
  function keyOf(l) {
    if (l.k === "del") return l.o ? "LEFT:" + l.o : "";
    return typeof l.n === "number" ? "RIGHT:" + l.n : "";
  }
  function lineWord(key) { var p = String(key).split(":"); return (p[0] === "LEFT" ? "removed line " : "line ") + p[1]; }
  function baseName(p) { return String(p).split("/").pop(); }
  /* A review being written is kept in this browser until it's posted (Charles, Dec 23: approved comments were
     lost on a refresh), one per learner and week, with the commit it was written on. If they push, it stays and
     says so, since a line may have moved. Nothing here is sent anywhere. */
  function draftKey(id, week) { return "fde_fp_draft:" + id + ":" + week; }
  function savedDraft(id, week) {
    try {
      var v = JSON.parse(root.localStorage.getItem(draftKey(id, week)) || "null");
      if (!v || !Array.isArray(v.comments)) return null;
      var ok = v.comments.filter(function (c) { return c && typeof c.path === "string" && typeof c.body === "string" && /^(LEFT|RIGHT):\d+$/.test(c.key) && Number(c.line) > 0; });
      return { comments: ok, body: typeof v.body === "string" ? v.body : "", event: EVENT[v.event] ? v.event : "COMMENT", sha: String(v.sha || ""), sg: v.sg && typeof v.sg === "object" ? v.sg : {}, approvedAt: v.approvedAt || null, approvedSha: String(v.approvedSha || "") };
    } catch (e) { return null; }
  }
  function saveDraft(st) {
    if (!st.key) return;
    try {
      if (!st.comments.length && !st.body && !Object.keys(st.sg || {}).length && !st.approvedAt) root.localStorage.removeItem(st.key);
      else root.localStorage.setItem(st.key, JSON.stringify({ comments: st.comments, body: st.body, event: st.event, sha: st.sha, sg: st.sg || {}, approvedAt: st.approvedAt || null, approvedSha: st.approvedSha || "" }));
    } catch (e) { /* private mode: the review lasts as long as this page */ }
  }
  function draftFor(id, week, sha) {
    var k = id + ":" + week, st = S.drafts[k];
    if (!st) { st = S.drafts[k] = savedDraft(id, week) || { comments: [], body: "", event: "COMMENT", sha: sha || "" }; st.key = draftKey(id, week); }
    st.stale = !!(st.comments.length && sha && st.sha && st.sha !== sha);
    if (!st.comments.length) st.sha = sha || "";
    return st;
  }
  /* The comment store for one mounted PR, drawn as draft 8 draws it: a comment sits under its line in the
     code, with edit and remove icons, and opens as a small box with Save and Cancel. */
  var PEN = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M11.1 1.6a1.5 1.5 0 0 1 2.1 0l1.2 1.2a1.5 1.5 0 0 1 0 2.1L5.6 13.7 2 14.5l.8-3.6 8.3-9.3zM3.9 11.4l-.3 1.3 1.3-.3 7.6-7.6-1-1-7.6 7.6z"/></svg>';
  var XS = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3.7 2.3 8 6.6l4.3-4.3 1.4 1.4L9.4 8l4.3 4.3-1.4 1.4L8 9.4l-4.3 4.3-1.4-1.4L6.6 8 2.3 3.7z"/></svg>';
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
  /* The "?" on a suggestion: the lines Sonnet read (checked by the backend against the diff), why it matters,
     and why it made the cut over what else Sonnet saw. */
  function sugWhyHTML(s, d) {
    var q = Array.isArray(s.quote) ? s.quote.filter(function (x) { return x && typeof x.t === "string"; }).slice(0, 6) : [];
    var ties = tiesOf(s, d);
    return (q.length ? '<p class="sw-h">The lines it read</p><pre class="sw-code">' + q.map(function (x) { return '<span class="sw-n">' + esc(x.n) + "</span>" + esc(x.t); }).join("\n") + "</pre>" : "") +
      (s.why ? '<p class="sw-h">Why it matters</p><p>' + esc(s.why) + "</p>" : "") +
      (s.over ? '<p class="sw-h">Why this one</p><p>' + esc(s.over) + "</p>" : "") +
      (ties.length ? '<p class="sw-t">' + ties.join(". ") + ".</p>" : "");
  }
  function makeReview(doc, st, box, d) {
    var editing = {}, rv = { st: st, onChange: null, d: d || null };
    if (!st.sg) st.sg = {}; // suggestion id -> "ok" (approved, in st.comments) or "no" (dismissed)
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
    function ib(cls, svg, attr, label) { var b = doc.createElement("button"); b.type = "button"; b.className = cls; b.setAttribute(attr, ""); b.setAttribute("aria-label", label); b.title = attr === "data-lc-edit" ? "Edit" : "Remove"; b.innerHTML = svg; return b; }
    function btn(cls, word, attr) { var b = doc.createElement("button"); b.type = "button"; b.className = cls; b.textContent = word; b.setAttribute(attr, ""); return b; }
    rv.paint = function (code, path) {
      Array.prototype.slice.call(code.querySelectorAll(".cmt:not(.edit)")).forEach(function (n) { n.parentNode.removeChild(n); });
      st.comments.forEach(function (c) {
        if (c.path !== path || editing[path + "|" + c.key]) return;
        var ln = lnOf(code, c.key);
        if (!ln) return; // inside a fold: still listed under Your review
        var n = doc.createElement("div"); n.className = "cmt"; n.setAttribute("data-ck", c.key);
        var t = doc.createElement("p"); t.textContent = c.body;
        var a = doc.createElement("span"); a.className = "cmt-acts";
        a.appendChild(ib("ib", PEN, "data-lc-edit", "Edit comment on " + lineWord(c.key))); a.appendChild(ib("ib x", XS, "data-lc-del", "Remove comment on " + lineWord(c.key)));
        var w = doc.createElement("span"); w.className = "cmt-w"; w.textContent = "Not on GitHub yet";
        n.appendChild(t); n.appendChild(w); n.appendChild(a);
        code.insertBefore(n, after(ln).nextSibling);
      });
      rv.pending().forEach(function (s) {
        var key = sugKey(s);
        if (s.path !== path || editing[path + "|" + key]) return;
        var ln = lnOf(code, key);
        if (!ln) return; // inside a fold: still listed under Your review
        var n = doc.createElement("div"); n.className = "cmt sug"; n.setAttribute("data-ck", key); n.setAttribute("data-sid", s.id);
        var hid = "sw-" + String(s.id).replace(/[^A-Za-z0-9_-]/g, "");
        n.innerHTML = '<div class="sg-h"><span>Suggested comment</span><span class="sgq"><button type="button" class="qm" data-sg-why aria-expanded="false" aria-controls="' + hid + '" aria-label="Why Sonnet suggests this comment">?</button>' +
          '<span class="sw" id="' + hid + '" role="note">' + sugWhyHTML(s, rv.d) + "</span></span></div>" +
          "<p>" + esc(s.body) + "</p>" +
          '<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-sg-ok>Approve</button><button type="button" class="btn btn-quiet btn-sm" data-sg-edit>Edit</button><button type="button" class="btn btn-quiet btn-sm" data-sg-no>Dismiss</button></div>';
        code.insertBefore(n, after(ln).nextSibling);
      });
    };
    rv.paintAll = function () {
      Array.prototype.forEach.call(box.querySelectorAll(".code-in[data-path]"), function (c) { rv.paint(c, c.getAttribute("data-path")); });
    };
    function changed() { saveDraft(st); rv.paintAll(); if (rv.onChange) rv.onChange(); }
    function openForm(code, path, key, sid) {
      var ln = lnOf(code, key);
      if (!ln) return;
      var old = code.querySelector('.cmt.edit[data-ck="' + key + '"]');
      if (old) { old.querySelector("textarea").focus(); return; }
      editing[path + "|" + key] = true; rv.paint(code, path);
      var i = find(path, key), id = "lc-" + Math.random().toString(36).slice(2, 9), sg = sid ? sugById(sid) : null;
      var f = doc.createElement("div"); f.className = "cmt edit"; f.setAttribute("data-ck", key);
      if (sg) f.setAttribute("data-sid", sg.id);
      var lb = doc.createElement("label"); lb.className = "vh"; lb.htmlFor = id; lb.textContent = (i > -1 ? "Edit comment on " : "Comment on ") + lineWord(key);
      var ta = doc.createElement("textarea"); ta.id = id; ta.rows = 1; ta.maxLength = LIM.comment; ta.value = sg ? (i > -1 ? st.comments[i].body + "\n\n" : "") + sg.body : i > -1 ? st.comments[i].body : "";
      var a = doc.createElement("div"); a.className = "acts";
      a.appendChild(btn("btn btn-primary btn-sm", "Save", "data-lc-save")); a.appendChild(btn("btn btn-quiet btn-sm", "Cancel", "data-lc-cancel"));
      f.appendChild(lb); f.appendChild(ta); f.appendChild(a);
      code.insertBefore(f, after(ln).nextSibling);
      ta.focus();
      if (ta.value) ta.setSelectionRange(ta.value.length, ta.value.length);
    }
    function closeForm(code, path, key, focusLine) {
      var f = code.querySelector('.cmt.edit[data-ck="' + key + '"]');
      if (f) f.parentNode.removeChild(f);
      delete editing[path + "|" + key];
      rv.paint(code, path);
      var b = focusLine && code.querySelector('button.lnb[data-ck="' + key + '"]');
      if (b) b.focus();
    }
    rv.click = function (e, code, path) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b || b.disabled) return;
      var holder = b.closest(".cmt"), key = b.getAttribute("data-ck") || (holder && holder.getAttribute("data-ck"));
      if (!key) return;
      var sid = holder && holder.getAttribute("data-sid");
      if (b.hasAttribute("data-sg-why")) { var on = b.getAttribute("aria-expanded") !== "true", sq = b.closest(".sgq"); b.setAttribute("aria-expanded", String(on)); if (on) sq.setAttribute("data-open", ""); else sq.removeAttribute("data-open"); placeWhy(sq); return; }
      if (b.hasAttribute("data-sg-edit") && sid) return openForm(code, path, key, sid);
      if (b.hasAttribute("data-sg-no") && sid) { st.sg[sid] = "no"; rv.paint(code, path); focusNear(code, key); return changed(); }
      if (b.hasAttribute("data-sg-ok") && sid) { approve(sugById(sid), null); focusNear(code, key); return changed(); }
      if (b.classList.contains("lnb") || b.classList.contains("addc")) return openForm(code, path, key);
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
    function approve(s, text) {
      if (!s) return;
      var key = sugKey(s), i = find(s.path, key), body = text || s.body;
      if (i > -1) st.comments[i] = Object.assign({}, st.comments[i], { body: st.comments[i].body + "\n\n" + body, from: s.id });
      else st.comments.push({ path: s.path, key: key, side: key.split(":")[0], line: s.line, body: body, from: s.id });
      st.sg[s.id] = "ok";
    }
    function focusNear(code, key) {
      var b = code.querySelector('.cmt[data-ck="' + key + '"] [data-lc-edit]') || code.querySelector('button.lnb[data-ck="' + key + '"]');
      if (b) b.focus();
    }
    rv.approve = function (id) { approve(sugById(id), null); changed(); };
    rv.dismiss = function (id) { st.sg[id] = "no"; changed(); };
    rv.restore = function (id) { delete st.sg[id]; changed(); };
    rv.remove = function (i) { if (st.comments[i] && st.comments[i].from) delete st.sg[st.comments[i].from]; st.comments.splice(i, 1); changed(); };
    // Posted: those suggestions are done; the ones left out can still be shown again.
    rv.clear = function () {
      var sent = {}; st.comments.forEach(function (c) { if (c.from) sent[c.from] = 1; });
      rv.sugs.forEach(function (x) { st.sg[x.id] = sent[x.id] || st.sg[x.id] === "ok" ? "done" : "no"; });
      st.comments = []; st.body = ""; st.event = "COMMENT"; st.stale = false; editing = {}; changed();
    };
    return rv;
  }

  /* Your review: the count of line comments, opening the list; each one jumps to its line. */
  function reviewListHTML(st, pend) {
    var n = st.comments.length, p = pend || [], gone = Object.keys(st.sg || {}).filter(function (k) { return st.sg[k] === "no"; }).length;
    var sg = p.length ? '<div class="hov" id="fp-sgh"><button type="button" class="hv" aria-expanded="false" aria-controls="fp-sgs">' + plural(p.length, "suggestion", "suggestions") + " to check</button>" +
      '<div class="pop pop-r" id="fp-sgs" role="group" aria-label="Suggested comments to check"><ul class="lcs">' + p.map(function (c) {
        return '<li><button type="button" class="linkish" data-fp-jump="' + esc(c.path) + '" data-line="' + esc(c.line) + '">' + esc(baseName(c.path) + " " + c.line) + "</button><span>" + esc(c.body) + "</span></li>";
      }).join("") + "</ul></div></div>" : "";
    return "<h3>Your review</h3><div class=\"hovs\">" + sg + "<div class=\"hov\" id=\"fp-lch\"" + (n ? "" : " data-empty") + '><button type="button" class="hv" aria-expanded="false"' + (n ? ' aria-controls="fp-lcs"' : "") + ">" + (n ? plural(n, "line comment", "line comments") : p.length ? "None approved yet" : "No line comments yet") + "</button>" +
      (gone ? '<button type="button" class="linkish sg-back" data-sg-back>' + plural(gone, "dismissed suggestion", "dismissed suggestions") + ", show again</button>" : "") +
      (n ? '<div class="pop pop-r" id="fp-lcs" role="group" aria-label="Your line comments">' + (st.stale ? '<p class="note">They pushed since you wrote these. Check each line still points where you meant.</p>' : "") +
        '<ul class="lcs">' + st.comments.map(function (c) {
          return '<li><button type="button" class="linkish" data-fp-jump="' + esc(c.path) + '" data-line="' + esc(c.line) + '">' + esc(baseName(c.path) + " " + c.line) + "</button><span>" + esc(c.body) + "</span></li>";
        }).join("") + "</ul></div>" : "") + "</div></div>";
  }
  /* The review section: GitHub and Questions, as two tabs (Charles, Dec 23: "We should probably just have a
     tab for questions and like GitHub approval"; "just put GitHub as the tab"). Merged or closed: the questions alone, unless comments written
     here were never posted. */
  function tabsOf(d, st, stg) { return stg.done && !st.comments.length ? ["q"] : ["gh", "q"]; }
  /* The line above the form: which round this is, and what changed since. */
  function standHTML(st, name, stg) {
    var who = esc(name), at = st.approvedAt || stg.approvedAt;
    if (at && !st.asked) return '<p class="need"><b data-ok>Approved ' + esc(when(at)) + ", not merged yet.</b>" + (stg.pushedAt && stg.at === "approved" && !st.approvedAt ? " " + who + " pushed again on " + esc(when(stg.pushedAt)) + ", after you approved." : "") + "</p>";
    if (stg.at === "wait" || st.asked) return '<p class="need"><b>Waiting on ' + who + "’s update.</b> You requested changes, and " + who + " hasn’t pushed since.</p>";
    if (stg.at === "final") return '<p class="need"><b>Approval needed.</b> ' + who + " pushed their update on " + esc(when(stg.pushedAt)) + ". This is the final round.</p>";
    return "";
  }
  function roundWord(d, stg) {
    if (canMove(d)) return "Round 2 of 2: a different pull request, not scored yet.";
    var q = d.quality;
    if (q && q.codexPr && d.run && Number(d.run.round) >= 2 && !d.run.briefOnEarlierCommit) return "Round 2 of 2: final PR, scored with Codex’s findings from #" + esc(q.codexPr) + ".";
    return stg.final ? "Round 2 of 2: final PR." + (d.codex && d.codex.status === "reviewed" ? " Codex findings are from round 1." : "") : "Round 1 of 2: first review";
  }
  function mergeHTML(d, stg, top) {
    if (stg.done || !d.pr || !RV_URL.test(String(d.pr.url || ""))) return "";
    return '<div class="mg"' + (top ? " data-top" : "") + '><h3>Merge into main</h3><p class="dk-muted">Merging is on GitHub, once you’ve approved.</p>' +
      '<a class="btn btn-outline btn-sm" href="' + esc(d.pr.url) + '" target="_blank" rel="noopener">Merge #' + esc(d.pr.number) + " on GitHub</a></div>";
  }
  function approvalHTML(d, st, name, stg, pend) {
    var ev = stg.done ? "COMMENT" : st.event, n = st.comments.length;
    function opt(v, word) {
      var off = stg.done && v !== "COMMENT";
      return '<label><input type="radio" name="fp-rv-ev" value="' + v + '"' + (ev === v ? " checked" : "") + (off ? " disabled" : "") + "> " + word + "</label>";
    }
    // Once it's approved, merging is what's left, so it sits first; before that, under the form.
    var top = !stg.done && !st.asked && !!(st.approvedAt || stg.approvedAt), mg = mergeHTML(d, stg, top);
    return (stg.done ? "" : standHTML(st, name, stg)) + (top ? mg : "") +
      (stg.done ? "" : '<p class="round">' + roundWord(d, stg) + "</p>") +
      '<div class="pair"><div>' + codexHTML(d.codex, d.codexChecks) + '</div><div data-rv-lc>' + reviewListHTML(st, pend) + "</div></div>" + choicesHTML(d) +
      '<label class="vh" for="fp-rv-body">Summary</label><textarea id="fp-rv-body" maxlength="' + LIM.body + '" placeholder="What they did well and what to fix first">' + esc(st.body) + "</textarea>" +
      "<fieldset><legend>Send as</legend>" + opt("COMMENT", "Comment") + opt("REQUEST_CHANGES", "Request changes") + opt("APPROVE", "Approve") + "</fieldset>" +
      '<p class="hint3" data-hint3' + (stg.final && ev === "REQUEST_CHANGES" ? "" : " hidden") + ">Requesting changes now would add a third round.</p>" +
      (stg.done ? '<p class="hint3">This pull request is ' + (d.pr.state === "merged" ? "merged" : "closed") + ", so only a comment fits.</p>" : "") +
      '<p class="topost" data-rv-n' + (n ? "" : " hidden") + ">" + toPost(n) + "</p>" +
      '<button type="button" class="btn btn-outline btn-sm" data-rv-check>Check and post</button>' +
      '<div class="conf" data-rv-confirm hidden></div><p class="out" data-rv-out aria-live="polite"></p>' + (top ? "" : mg);
  }
  function toPost(n) { return n ? plural(n, "comment isn’t", "comments aren’t") + " on GitHub yet. Check and post sends " + (n === 1 ? "it." : "them together.") : ""; }
  function questionsHTML(d, stg) {
    var end = d.pr && d.pr.state === "merged" ? "Merged" + (d.pr.mergedAt ? " " + when(d.pr.mergedAt) : "") : stg.done ? "Closed, not merged" : "";
    return '<div class="mon"><div class="hrow"><h3 id="fp-mon-h">Questions for Monday</h3>' + (end ? '<span class="dk-muted">' + esc(end) + "</span>" : "") + '</div><div id="fp-q">' + mondayHTML(d, false, "") + "</div></div>";
  }
  function reviewHTML(d, st, name, stg, pend) {
    var tabs = tabsOf(d, st, stg);
    if (tabs.length < 2) return questionsHTML(d, stg);
    var on = tabs.indexOf(st.tab) > -1 ? st.tab : "gh", W = { gh: "GitHub", q: "Questions" };
    return '<div class="switcher rv-tabs" role="tablist" aria-label="Review">' + tabs.map(function (k) {
      return '<button type="button" role="tab" id="fp-tb-' + k + '" data-rv-tab="' + k + '" aria-controls="fp-tp-' + k + '" aria-selected="' + (k === on) + '"' + (k === on ? "" : ' tabindex="-1"') + ">" + W[k] + "</button>";
    }).join("") + "</div>" +
      '<div role="tabpanel" id="fp-tp-gh" aria-labelledby="fp-tb-gh"' + (on === "gh" ? "" : " hidden") + ">" + approvalHTML(d, st, name, stg, pend) + "</div>" +
      '<div role="tabpanel" id="fp-tp-q" aria-labelledby="fp-tb-q"' + (on === "q" ? "" : " hidden") + ">" + questionsHTML(d, stg) + "</div>";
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
  /* Start the learner's final Codex review from the desk (backend /trainer/learner/codex-final, Charles Dec 18).
     It is their one final review this week, so the confirm step says so. "Also score right away" (off by
     default) starts the scoring run now too: round 1 of 2, before any Codex fixes. */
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
  /* The Codex step's two choices, side by side (Charles, Dec 24: "I don't see the ability to just say, do a Sonnet
     review instead"): start Codex's final review, or "Skip to Sonnet" (his words) to score it now without Codex. Each asks first, and its confirm holds the detail. */
  function runsLeft(d) { var r = (d && d.run) || {}; return Math.max(0, (Number(r.roundsMax) || 2) - (Number(r.roundsUsed) || 0)); }
  // The backend decides: run.canScoreNow, or canScoreMoved (moved=1) from one before Dec 24's second change. Not while the page is about to score this pull request by itself.
  function canSkip(d) { return !!(d && d.view !== "dev" && d.sha && d.pr && d.pr.number && d.pr.state === "open" && d.run && (d.run.canScoreNow || d.run.canScoreMoved) && (d.questions || !d.run.open)); }
  function choicesHTML(d) {
    var skip = canSkip(d);
    return '<div class="cxs" data-cxc' + (skip ? "" : " hidden") + '><div class="cx2" data-cx2><div data-cxs hidden></div>' +
      (skip ? '<button type="button" class="btn btn-outline btn-sm" data-skip-go>Skip to Sonnet</button>' : "") + "</div>" +
      '<div class="conf" data-cxc-confirm hidden></div><p class="out" data-cxc-out aria-live="polite"></p></div>';
  }
  function skipConfirm(d) {
    var c = d.codex || {}, e = c.status !== "reviewed" && c.earlier, n = runsLeft(d), auto = d.run && !d.run.roundsUsed && (d.run.waitingOn === "cutoff" || d.run.waitingOn === "fix");
    return "<p>Score #" + esc(d.pr.number) + " with Claude Sonnet now? You get the scores, suggested comments to approve and the Monday questions. " +
      (c.status === "reviewed" ? "It uses Codex’s review and doesn’t wait for more fixes." : "Codex isn’t asked" + (e ? "; Sonnet checks its findings from #" + esc(e.fromPr) + "." : ".")) +
      " " + (n === 1 ? "This uses the last of the 2 Sonnet runs this week." : n + " of 2 Sonnet runs are left this week, and this uses one.") +
      (auto ? " It takes the place of Friday’s automatic score." : "") + (d.run && d.run.roundsUsed ? " The earlier scores are kept." : "") + "</p>" +
      '<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-skip-post>Score with Sonnet</button><button type="button" class="btn btn-quiet btn-sm" data-cxc-back>Back</button></div>';
  }
  function startHTML(st) {
    if (st.used) return '<p class="dk-muted">Codex final review: ' + esc(st.used) + "</p>";
    return '<button type="button" class="btn btn-outline btn-sm" data-cx-go>Start Codex final review</button>';
  }
  /* Nothing scored yet: the switch to score now as well (Charles, Dec 18), off by default. */
  function startConfirm(d, name) {
    var scored = !!d.questions || canMove(d);
    return "<p>Start Codex’s final review on #" + esc(d.pr.number) + "? This uses up " + esc(name) + "’s one final review this week." +
      (scored ? " Scoring with Sonnet stays a separate press." : " Scoring waits for 2 PM Friday and Codex fixes, as usual.") + "</p>" +
      (scored ? "" : '<label class="owner-sw"><input type="checkbox" role="switch" data-cx-now> Also score right away</label><p class="dk-muted" data-cx-early hidden>Scoring starts now too and uses round 1 of 2, so it grades the code before any Codex fixes.</p>') +
      '<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-cx-post>Start review</button><button type="button" class="btn btn-quiet btn-sm" data-cxc-back>Back</button></div>';
  }
  function wireChoices(box, el, l, api, d, q) {
    var wrap = el.querySelector("[data-cxc]");
    if (!wrap) return;
    var row = wrap.querySelector("[data-cx2]"), slot = wrap.querySelector("[data-cxs]"), conf = wrap.querySelector("[data-cxc-confirm]"), out = wrap.querySelector("[data-cxc-out]"), skip = wrap.querySelector("[data-skip-go]");
    function close() { conf.hidden = true; conf.innerHTML = ""; row.hidden = false; }
    // One question at a time, in the buttons' place.
    function openConf(html, from, first) {
      out.textContent = ""; conf.innerHTML = html; conf.hidden = false; row.hidden = true;
      conf.querySelector("[data-cxc-back]").addEventListener("click", function () { close(); from.focus(); });
      var b = conf.querySelector(first); b.focus();
      return b;
    }
    if (skip) skip.addEventListener("click", function () {
      openConf(skipConfirm(d), skip, "[data-skip-post]").addEventListener("click", function () {
        var go = slot.querySelector("[data-cx-go]");
        close(); skip.disabled = true; if (go) go.disabled = true;
        out.textContent = "Scoring #" + d.pr.number + " with Claude Sonnet…";
        ask(box, l, api, d, q, false, false, function (err) { skip.disabled = false; if (go) go.disabled = false; out.textContent = err; skip.focus(); });
      });
    });
    if (!d.pr || !d.pr.number || (d.codex && d.codex.status === "reviewed")) return;
    var name = firstName(l), path = "/trainer/learner/codex-final?id=" + encodeURIComponent(l.id);
    call(api, path).then(function (res) {
      if (!box.contains(slot)) return;
      var st = startState(res && res.ok ? res.data : null, d, name);
      if (!st) return;
      slot.innerHTML = startHTML(st); slot.hidden = false; wrap.hidden = false;
      if (st.used) { slot.setAttribute("data-used", ""); return; } // a line of text: the full width, above the Sonnet button
      var go = slot.querySelector("[data-cx-go]");
      if (skip && skip.disabled) go.disabled = true; // a score is already running
      go.addEventListener("click", function () {
        var post = openConf(startConfirm(d, name), go, "[data-cx-post]"), now = conf.querySelector("[data-cx-now]"), note = conf.querySelector("[data-cx-early]");
        if (now) now.addEventListener("change", function () { note.hidden = !now.checked; });
        post.addEventListener("click", function () {
          var early = !!(now && now.checked);
          post.disabled = true; conf.querySelector("[data-cxc-back]").disabled = true; if (now) now.disabled = true; post.textContent = "Starting…";
          call(api, path, { method: "POST", body: JSON.stringify({ pr: d.pr.number }) }).then(function (r) {
            if (!box.contains(slot)) return;
            var data = r && r.data || {};
            close();
            if (r && r.ok && data.ok) {
              slot.hidden = true;
              out.textContent = "Codex is reviewing #" + d.pr.number + ". Its findings show here once it posts." + (early ? " Scoring is running now." : "");
              if (early && !d.questions) { if (skip) skip.disabled = true; ask(box, l, api, d, q, false, true); }
              return;
            }
            var f = CX_FAIL[data.error];
            out.textContent = r && r.status === 403 ? "That learner isn’t in your cohorts." : f ? f(name) : "Couldn’t start it (" + (data.error || (r ? r.status : "no answer")) + "). Nothing was sent.";
            go.focus();
          });
        });
      });
    });
  }
  // This week's scores are all from another pull request the work moved from (backend run.canScoreMoved).
  function canMove(d) { return !!(d && d.view !== "dev" && d.sha && d.pr && d.pr.number && d.run && d.run.canScoreMoved); }
  /* The two tabs: a press or the arrow keys, as on the desk's own tabs. The pick lasts while the page is open. */
  function wireTabs(el, st) {
    var tabs = Array.prototype.slice.call(el.querySelectorAll("[data-rv-tab]"));
    function pick(b, focus) {
      st.tab = b.getAttribute("data-rv-tab");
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
  function wireReview(box, l, api, d, q, rv) {
    var el = box.querySelector("#fp-rv");
    if (!el) return;
    var st = rv.st, name = firstName(l), stg = stageOf(d);
    // An approval or change request made here shows at once; GitHub's own answer is read again a few minutes later.
    if (st.approvedAt && st.approvedSha && st.approvedSha !== d.sha) st.approvedAt = null;
    el.innerHTML = reviewHTML(d, st, name, stg, rv.pending ? rv.pending() : []);
    wireTabs(el, st);
    wireChoices(box, el, l, api, d, q);
    var ta = el.querySelector("#fp-rv-body");
    if (!ta) { // merged or closed: a comment written here brings the form back, so it never sits unsent
      rv.onChange = function () { if (st.comments.length && box.contains(el)) { st.tab = "gh"; wireReview(box, l, api, d, q, rv); } };
      return;
    }
    var list = el.querySelector("[data-rv-lc]"), out = el.querySelector("[data-rv-out]"), conf = el.querySelector("[data-rv-confirm]"), go = el.querySelector("[data-rv-check]"), hint = el.querySelector("[data-hint3]");
    var nPost = el.querySelector("[data-rv-n]");
    rv.onChange = function () {
      if (!box.contains(list)) return;
      var n = st.comments.length;
      list.innerHTML = reviewListHTML(st, rv.pending());
      if (nPost) { nPost.textContent = toPost(n); nPost.hidden = !n; }
    };
    list.addEventListener("click", function (e) { var b = e.target && e.target.closest ? e.target.closest("[data-sg-back]") : null; if (!b) return; rv.sugs.forEach(function (x) { if (st.sg[x.id] === "no") delete st.sg[x.id]; }); saveDraft(st); rv.paintAll(); rv.onChange(); });
    ta.addEventListener("input", function () { st.body = ta.value; saveDraft(st); });
    el.querySelectorAll('input[name="fp-rv-ev"]').forEach(function (r) { r.addEventListener("change", function () { if (r.checked) { st.event = r.value; saveDraft(st); } if (hint) hint.hidden = !(stg.final && r.value === "REQUEST_CHANGES" && r.checked); }); });
    function lock(on) {
      ta.disabled = on;
      el.querySelectorAll('input[name="fp-rv-ev"]').forEach(function (r) { r.disabled = on || (r.value !== "COMMENT" && d.pr && (d.pr.state === "merged" || d.pr.state === "closed")); });
    }
    function checked() { var r = el.querySelector('input[name="fp-rv-ev"]:checked'); return r ? r.value : "COMMENT"; }
    go.addEventListener("click", function () {
      out.textContent = "";
      var plan = reviewPlan(st, checked());
      if (plan.error) { out.textContent = RV_FAIL[plan.error]; if (plan.error !== "too_many_comments") ta.focus(); return; }
      var s = plan.send, n = s.comments.length, left = rv.pending().length;
      // Counts only, for the staff audit (backend fromSuggested): how many sent comments started as suggestions.
      var orig = {}; rv.sugs.forEach(function (x) { orig[x.id] = x.body; });
      s.pr = d.pr.number; s.sha = d.sha;
      s.suggestedOffered = rv.sugs.length;
      s.suggestedKept = st.comments.filter(function (c) { return c.from && c.body === orig[c.from]; }).length;
      s.suggestedEdited = st.comments.filter(function (c) { return c.from && orig[c.from] != null && c.body !== orig[c.from]; }).length;
      conf.innerHTML = '<p>Post this ' + EVENT[s.event] + " on #" + esc(d.pr.number) + (d.fork && d.fork.repo ? " in " + esc(d.fork.repo) : "") + (n ? ", with " + plural(n, "line comment", "line comments") : "") + "?" +
        (left ? " " + plural(left, "suggestion you haven’t approved isn’t", "suggestions you haven’t approved aren’t") + " included." : "") + "</p>" +
        '<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-rv-post>Post to GitHub</button><button type="button" class="btn btn-quiet btn-sm" data-rv-back>Back</button></div>';
      conf.hidden = false; go.hidden = true; lock(true);
      var post = conf.querySelector("[data-rv-post]"), back = conf.querySelector("[data-rv-back]");
      post.focus();
      back.addEventListener("click", function () { conf.hidden = true; conf.innerHTML = ""; go.hidden = false; lock(false); go.focus(); });
      post.addEventListener("click", function () {
        post.disabled = true; back.disabled = true; post.textContent = "Posting…";
        call(api, "/trainer/learner/final-pr/review" + q + d.week, { method: "POST", body: JSON.stringify(s) }).then(function (res) {
          if (!box.contains(el)) return;
          var data = res && res.data || {};
          if (res && res.ok && data.ok) {
            var kind = s.event, url = data.review && data.review.url;
            rv.clear();
            if (kind === "APPROVE") { st.approvedAt = new Date().toISOString(); st.approvedSha = d.sha; st.asked = false; }
            else if (kind === "REQUEST_CHANGES") { st.asked = true; st.approvedAt = null; }
            saveDraft(st);
            wireReview(box, l, api, d, q, rv);
            var o = el.querySelector("[data-rv-out]");
            if (!o) return;
            o.textContent = "Posted to GitHub. ";
            if (RV_URL.test(String(url || ""))) { var a = (box.ownerDocument || root.document).createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Open it on GitHub"; o.appendChild(a); }
            return;
          }
          conf.hidden = true; conf.innerHTML = ""; go.hidden = false; lock(false);
          var code = data.error || (res ? res.status : 0);
          out.textContent = res && res.status === 403 ? "That learner isn’t in your cohorts." : code === "github_rejected" ? "GitHub turned it down" + (data.why ? ": " + String(data.why).slice(0, 300) : ".") + " Nothing was sent, and your comments are kept." : RV_FAIL[code] || (code ? "Couldn’t post it (" + code + "). Your comments are kept." : "No answer came back, so it may have posted. Check the pull request on GitHub before you post again.");
          go.focus();
        });
      });
    });
  }

  function fileOf(d, path) {
    var fs = d.files && !d.files.error ? [].concat(d.files.review || [], d.files.lookFirst || [], d.files.also || [], d.files.skipped || []) : [];
    for (var i = 0; i < fs.length; i++) if (fs[i].path === path) return fs[i];
    return { path: path };
  }
  /* Draw the block for one learner into box. cur = the cohort's week today. */
  function mount(box, l, api, cur, week, pr, focusWeek) {
    if (!box || !api || !l) return;
    var doc = box.ownerDocument || root.document, wk = week || cur || 1;
    var q = "?id=" + encodeURIComponent(l.id) + "&week=";
    box.innerHTML = loadingHTML(weeksHTML(wk, cur));
    box._fpAsk = null;
    box._fpCtx = { l: l, api: api, cur: cur };
    if (focusWeek) showWeek(box, true);
    var seq = (box._fpSeq = (box._fpSeq || 0) + 1);
    wireBox(box);
    call(api, "/trainer/learner/final-pr" + q + wk + (pr ? "&pr=" + encodeURIComponent(pr) : "")).then(function (res) {
      if (box._fpSeq !== seq) return;
      if (!res || !res.ok || !res.data) { box.innerHTML = '<div class="ld-blk fp fp8">' + weeksHTML(wk, cur) + '<p class="dk-muted">' + (res && res.status === 403 ? "That learner isn’t in your cohorts." : "Couldn’t load their final PR (" + esc((res && res.data && res.data.error) || (res ? res.status : "no answer")) + ").") + "</p></div>"; showWeek(box, focusWeek); return; }
      var d = res.data;
      d.learnerId = l.id;
      box.innerHTML = blockHTML(d, cur || d.week);
      showWeek(box, focusWeek);
      var dev = d.view === "dev" && d.devPr;
      var sel = box.querySelector("[data-fp-pr]");
      if (sel) sel.addEventListener("change", function () { mount(box, l, api, cur, d.week, sel.value); });
      var rv = !dev && d.pr && d.pr.state !== "missing" && d.sha ? makeReview(doc, draftFor(l.id, d.week, d.sha), box, d) : null;
      var base = "/trainer/learner/final-pr/file" + q + d.week + (dev ? "&pr=" + encodeURIComponent(d.devPr.number) : "");
      var rows = Array.prototype.slice.call(box.querySelectorAll(".files > .fr"));
      var counter = box.querySelector("[data-fp-seen-n]");
      function pathOf(li) { return li.querySelector(".vw").getAttribute("data-path"); }
      function isDone(li) { return seenOf(d).indexOf(pathOf(li)) > -1; }
      function count() { if (counter) counter.textContent = rows.filter(isDone).length + " of " + rows.length + " reviewed"; }
      /* One file open at a time; its tickets light up on the right. */
      function setOpen(li) {
        rows.forEach(function (r) {
          var on = r === li, b = r.querySelector(".vw"), pane = r.querySelector(".fv");
          if (on && !pane.firstChild) r._fpV = viewerFor(doc, api, base, pane, fileOf(d, pathOf(r)), rv, markFor(r));
          pane.hidden = !on; b.setAttribute("aria-expanded", String(on));
          if (on) r.setAttribute("data-open", ""); else r.removeAttribute("data-open");
        });
        var f = li ? fileOf(d, pathOf(li)) : null, tks = box.querySelector(".tks");
        if (tks) {
          tks.querySelectorAll("li[data-n]").forEach(function (t) { if (f && (f.tickets || []).indexOf(Number(t.getAttribute("data-n"))) > -1) t.setAttribute("data-on", ""); else t.removeAttribute("data-on"); });
          if (f) tks.setAttribute("data-focus", ""); else tks.removeAttribute("data-focus");
        }
      }
      /* Mark reviewed (draft 8): saved in this browser per commit; the file closes and the next unreviewed one opens. */
      function markFor(li) {
        return {
          done: function () { return isDone(li); },
          toggle: function () {
            var p = pathOf(li), list = seenOf(d).filter(function (x) { return x !== p; }), now = !isDone(li);
            if (now) list.push(p);
            seenSet(d, list);
            li.querySelector(".fr-done").hidden = !now;
            count();
            if (!now) return;
            var i = rows.indexOf(li), next = null;
            for (var k = 1; k < rows.length; k++) { var c = rows[(i + k) % rows.length]; if (!isDone(c)) { next = c; break; } }
            setOpen(next);
            var to = (next || li).querySelector(".vw");
            if (to.scrollIntoView) to.scrollIntoView({ block: "nearest" });
            to.focus();
          }
        };
      }
      rows.forEach(function (r) {
        r.querySelector(".vw").addEventListener("click", function () { setOpen(r.hasAttribute("data-open") ? null : r); });
      });
      box._fp = { d: d, rows: rows, setOpen: setOpen };
      box._fpMount = function () { mount(box, l, api, cur, d.week); };
      if (rows.length) setOpen(rows[0]);
      if (!dev) { wireScoreNow(box, l, api, d, q); wireRescore(box, l, api, d, q); }
      if (rv) wireReview(box, l, api, d, q, rv);
      else if (dev) { /* a PR into dev: nothing to post */ }
      else { var rb = box.querySelector("#fp-rv"); if (rb) rb.innerHTML = '<p class="dk-muted">Reviews open once GitHub has this pull request’s commit.</p>'; }
      // First open of a PR with no questions yet: write them once (kept per commit by the backend), with the
      // scores. Only when the run is open (backend runState): before 2 PM or while waiting on a fix, nothing is called.
      // Loaded in the background when the learner opens (Charles, Dec 10): the write waits until Client work
      // is on screen, so opening Overview alone never calls the model.
      if (!dev && d.sha && !d.questions && (!d.run || d.run.open)) {
        if (hiddenBox(box)) box._fpAsk = function () { ask(box, l, api, d, q, false); };
        else ask(box, l, api, d, q, false);
      }
    });
  }
  function hiddenBox(box) { for (var n = box; n && n.nodeType === 1; n = n.parentNode) if (n.hidden) return true; return false; }
  /* Client work came on screen: run the write that waited, once. */
  function shown(box) {
    var go = box && box._fpAsk;
    if (!go) return;
    box._fpAsk = null;
    go();
  }
  /* One set of listeners per box (it can be mounted again): counts that open their list, score rings, and
     buttons that jump to a file and line. */
  /* The "?" proof floats over the code. The code box scrolls sideways and clips anything inside it, so the
     proof is placed against the window (fixed), kept on screen, and closed when the page scrolls. */
  function placeWhy(q) {
    var sw = q && q.querySelector(".sw"), b = q && q.querySelector(".qm"), win = q && q.ownerDocument && q.ownerDocument.defaultView;
    if (!sw || !b || !win || !b.getBoundingClientRect) return;
    var r = b.getBoundingClientRect(), w = Math.min(416, (win.innerWidth || 800) - 24);
    sw.style.width = w + "px";
    sw.style.left = Math.max(12, Math.min(r.left - 12, (win.innerWidth || 800) - w - 12)) + "px";
    var below = r.bottom + 6, h = sw.offsetHeight || 0, vh = win.innerHeight || 0;
    sw.style.top = (vh && h && below + h > vh - 8 && r.top - 6 - h > 8 ? r.top - 6 - h : below) + "px";
  }
  function closeWhys(box) {
    box.querySelectorAll(".sgq[data-open]").forEach(function (q) { q.removeAttribute("data-open"); var b = q.querySelector(".qm"); if (b) b.setAttribute("aria-expanded", "false"); });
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
    // Week switch: one listener for every redraw; a press loads that week's review in place.
    box.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-fp-wk]") : null, c = box._fpCtx;
      if (!b || !c || b.getAttribute("aria-pressed") === "true") return;
      mount(box, c.l, c.api, c.cur, Number(b.getAttribute("data-fp-wk")), undefined, true);
    });
    ["mouseover", "focusin"].forEach(function (ev) {
      box.addEventListener(ev, function (e) { var q = e.target && e.target.closest ? e.target.closest(".sgq") : null; if (q) placeWhy(q); });
    });
    var win = box.ownerDocument && box.ownerDocument.defaultView;
    if (win) win.addEventListener("scroll", function () { closeWhys(box); var a = box.ownerDocument.activeElement; if (a && a.classList && a.classList.contains("qm")) a.blur(); }, true);
    box.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      var el;
      if ((el = t.closest("[data-fp-jump]"))) {
        var h0 = el.closest(".hov");
        if (h0) { h0.removeAttribute("data-open"); var hv0 = h0.querySelector(".hv"); if (hv0) hv0.setAttribute("aria-expanded", "false"); }
        jumpTo(box, el.getAttribute("data-fp-jump"), Number(el.getAttribute("data-line")) || 0);
        return;
      }
      if ((el = t.closest(".gauge"))) {
        var out = box.querySelector(".why1"), on = el.getAttribute("aria-expanded") !== "true";
        box.querySelectorAll(".gauge").forEach(function (x) { x.setAttribute("aria-expanded", "false"); });
        el.setAttribute("aria-expanded", String(on));
        if (out) out.textContent = on ? el.getAttribute("data-metric") + ": " + (el.getAttribute("data-why") || "No reason given.") : "";
        return;
      }
      if ((el = t.closest(".hov > .hv"))) {
        var h = el.parentNode, was = h.hasAttribute("data-open");
        box.querySelectorAll(".hov[data-open]").forEach(function (x) { x.removeAttribute("data-open"); var b = x.querySelector(".hv"); if (b) b.setAttribute("aria-expanded", "false"); });
        if (!was && !h.hasAttribute("data-empty")) { h.setAttribute("data-open", ""); el.setAttribute("aria-expanded", "true"); }
      }
    });
    box.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      var sq = e.target && e.target.closest ? e.target.closest(".sgq") : null;
      if (sq) { e.stopPropagation(); closeWhys(box); var qb = sq.querySelector(".qm"); if (qb) qb.blur(); return; }
      var h = e.target && e.target.closest ? e.target.closest(".hov[data-open]") : null;
      if (!h) return;
      e.stopPropagation(); h.removeAttribute("data-open");
      var b = h.querySelector(".hv"); if (b) { b.setAttribute("aria-expanded", "false"); b.focus(); }
    });
  }
  /* Open a file in place and bring a line into view (a Codex finding, a comment, a Monday question). */
  function jumpTo(box, path, line) {
    var fp = box._fp;
    if (!fp) return;
    var li = null;
    fp.rows.forEach(function (r) { if (!li && r.querySelector(".vw").getAttribute("data-path") === path) li = r; });
    if (!li) return;
    if (!li.hasAttribute("data-open")) fp.setOpen(li);
    var pane = li.querySelector(".fv");
    Promise.resolve(pane._fpReady).then(function () {
      var ln = line ? pane.querySelector('.ln[data-n="' + line + '"]') : null, to = ln ? ln.querySelector(".lnb") : li.querySelector(".vw");
      if (to && to.scrollIntoView) to.scrollIntoView({ block: "center" });
      if (to && !to.disabled) to.focus(); else if (ln) { ln.tabIndex = -1; ln.focus(); }
    });
  }
  /* Score this PR (Charles, Dec 18: "I want to be able to like do that ahead of time"). The scoring run waits for
     2 PM Friday or Codex's fix; this starts round 1 now, on its own, without touching Codex (backend
     /trainer/learner/final-pr/questions?now=1, which allows it only while waiting on the cutoff or a fix and
     only before any scoring this week). It shows only in that same state, so the backend's rule decides. */
  function canScoreNow(d) {
    var r = d && d.run;
    if (!d || d.view === "dev" || !d.sha || !d.pr || d.pr.state === "missing") return false;
    if (d.quality && d.quality.scores && d.quality.scores.length) return false;
    return !!r && !r.open && (r.waitingOn === "cutoff" || r.waitingOn === "fix") && !r.roundsUsed;
  }
  function scoreNowHTML(d) {
    if (!canScoreNow(d)) return "";
    return '<div class="fp-now" data-fp-now><button type="button" class="btn btn-outline btn-sm" data-fp-now-go>Score this PR</button>' +
      '<div class="conf" data-fp-now-confirm hidden></div></div>';
  }
  function scoreNowConfirm(d) {
    var wait = d.run && d.run.waitingOn === "fix" ? "before their fix for Codex’s findings" : "before 2 PM Friday and any Codex fixes";
    return "<p>Score #" + esc(d.pr.number) + " now? Claude Sonnet grades the code as it is, " + wait + ", and this uses round 1 of 2. Codex isn’t asked.</p>" +
      '<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-fp-now-post>Score this PR</button><button type="button" class="btn btn-quiet btn-sm" data-fp-now-back>Back</button></div>';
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
      post.addEventListener("click", function () {
        post.disabled = true; back.disabled = true;
        ask(box, l, api, d, q, false, true);
      });
    });
  }
  /* Score again (Charles, Dec 18 4:28 PM: "a little refresh button, and it will rerun that score if need be ...
     if something really goes wrong"). Only once this commit has its scores; it asks first, then reruns the same
     Sonnet call (backend ?fresh=1). The scores, Monday questions and suggestions on screen stay until the new run
     works; a new run replaces them, and the backend logs every rerun. It counts toward the AI limit. */
  function canRescore(d) {
    if (!d || d.view === "dev" || !d.sha || !d.pr || d.pr.state === "missing" || !d.questions) return false;
    if (!d.quality || !d.quality.scores || !d.quality.scores.length) return false;
    return !!d.run && !!d.run.open && !d.run.briefOnEarlierCommit;
  }
  var RESCORE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.5 2.5v3h-3"/></svg>';
  function rescoreHTML(d) {
    if (!canRescore(d)) return "";
    return '<div class="fp-re" data-fp-re><button type="button" class="btn btn-quiet btn-sm" data-fp-re-go>' + RESCORE_ICON + "Score again</button>" +
      '<div class="conf" data-fp-re-confirm hidden></div><p class="dk-muted" data-fp-re-msg role="status" hidden></p></div>';
  }
  function rescoreConfirm(d) {
    var n = sugItems(d).length;
    return "<p>Score #" + esc(d.pr.number) + " again? Claude Sonnet reads the same commit again and writes new scores, Monday questions" + (n ? " and suggested comments" : "") +
      ". If it doesn’t work, what you see now stays. It doesn’t use a round, but it counts toward the AI limit." + (n ? " Comments you already approved stay in your review." : "") + "</p>" +
      '<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-fp-re-post>Score again</button><button type="button" class="btn btn-quiet btn-sm" data-fp-re-back>Back</button></div>';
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
      post.addEventListener("click", function () {
        conf.hidden = true; conf.innerHTML = "";
        msg.textContent = "Scoring again… the current scores stay until it’s done."; msg.hidden = false;
        ask(box, l, api, d, q, true, false);
      });
    });
  }
  /* Why Sonnet didn't run yet (backend 409, Charles, Dec 10). Nothing was spent. */
  var HELD = {
    before_cutoff: function (at) { return "Scored after 2 PM Friday" + (at ? " (" + when(at) + ")" : "") + ", once Codex fixes are in."; },
    waiting_on_fix: function () { return "Codex found a major problem, so Claude Sonnet waits for their fix commit."; },
    no_changes_requested: function () { return "Round 2 runs after you request changes and they push an update."; },
    rounds_used: function () { return "Both rounds are scored for this pull request."; },
    early_not_allowed: function () { return "Scoring already ran this week, so it can’t start early."; },
    pr_moved: function () { return "Their pull request changed since you opened this. Open the learner again."; }
  };
  /* Writes the scores and the Monday questions once per commit (one Sonnet call). The scores show at once;
     the questions show when the trainer approves. skipFail: "Skip to Sonnet";
     what's on screen stays until it works, and skipFail says why if it doesn't. */
  function ask(box, l, api, d, q, fresh, now, skipFail) {
    var qb = box.querySelector("#fp-q"), qa0 = box.querySelector(".fp-qa");
    // One run at a time: no other scoring button works while this one is out.
    function hold(on) { if (box.querySelectorAll) Array.prototype.forEach.call(box.querySelectorAll("[data-skip-go], [data-fp-now-go], [data-fp-re-go]"), function (b) { b.disabled = on; }); }
    hold(true);
    if (qb && !fresh && !skipFail) qb.innerHTML = mondayHTML(d, true, "");
    if (now && qa0) qa0.innerHTML = qualityHTML(null, "Scoring the code now…", d.qualityRound1);
    call(api, "/trainer/learner/final-pr/questions" + q + d.week + (fresh ? "&fresh=1" : "") + (now ? "&now=1" : "") + (skipFail ? "&skip=1&moved=1&pr=" + encodeURIComponent(d.pr.number) : ""), { method: "POST" }).then(function (res) {
      if (!box._fp || box._fp.d !== d) return;
      hold(false);
      var qa = box.querySelector(".fp-qa"), err = "";
      if (res && res.ok && res.data && res.data.questions) {
        d.questions = res.data.questions; d.tickets = res.data.tickets || d.tickets; d.quality = res.data.quality || null;
        if (res.data.run) d.run = res.data.run;
        // New suggested comments sit on their files, so the block is drawn again from the panel (drafts are kept).
        if (res.data.suggested !== undefined) d.suggested = res.data.suggested;
        if ((fresh || skipFail || now || sugItems(res.data).length) && box._fpMount) { box._fpMount(); return; }
        if (qa) { qa.innerHTML = qualityHTML(d.quality, "", d.qualityRound1) + rescoreHTML(d); wireRescore(box, l, api, d, q); }
      } else {
        var e = res && res.data && res.data.error;
        err = res && res.status === 409 && HELD[e] ? HELD[e](res.data.runsAt) : e === "ai_paused" || (res && res.status === 429) ? "The AI limit is reached for now. Try again later." : "Couldn’t score it this time. Open the learner again to retry.";
        if (skipFail) { skipFail(err); return; }
        if (fresh) {
          // A rerun that didn't work: everything on screen stays; say so beside the button.
          var re = box.querySelector("[data-fp-re]");
          if (re) {
            var m = re.querySelector("[data-fp-re-msg]"), g = re.querySelector("[data-fp-re-go]");
            m.textContent = (err || "Couldn’t score it again this time.").replace(/ Open the learner again to retry\.$/, "") + " The scores below are from the last run."; m.hidden = false;
            if (g) g.hidden = false;
          }
          return;
        }
        if (qa && !(d.quality && d.quality.scores && d.quality.scores.length)) qa.innerHTML = qualityHTML(null, err, d.qualityRound1);
      }
      qb = box.querySelector("#fp-q");
      if (qb) qb.innerHTML = mondayHTML(d, false, err);
    });
  }

  root.FDETrainerFinalPR = {
    shown: shown,
    loadingHTML: loadingHTML,
    load: load, readState: readState, weekRead: weekRead, cellWeek: cellWeek, cellHTML: cellHTML, otherWord: otherWord, mount: mount, weekState: weekState,
    _test: { S: S, loadingHTML: loadingHTML, weeksHTML: weeksHTML, hiddenBox: hiddenBox, stateOf: stateOf, stageOf: stageOf, savedDraft: savedDraft, saveDraft: saveDraft, tabsOf: tabsOf, mergeHTML: mergeHTML, srcHTML: srcHTML, mondayHTML: mondayHTML, ticketsHTML: ticketsHTML, alsoHTML: alsoHTML, shortOf: shortOf, dueWord: dueWord, HELD: HELD, reviewRow: reviewRow, blockHTML: blockHTML, qualityHTML: qualityHTML, codexHTML: codexHTML, hunksOf: hunksOf, rowsOf: rowsOf, drawRows: drawRows, failWord: failWord,
      keyOf: keyOf, scanLine: scanLine, specOf: specOf, colorModel: colorModel, lineWord: lineWord, reviewHTML: reviewHTML, reviewListHTML: reviewListHTML, reviewPlan: reviewPlan, draftFor: draftFor, makeReview: makeReview, sugItems: sugItems, sugFor: sugFor, byComments: byComments, sugWhyHTML: sugWhyHTML, tiesOf: tiesOf, RV_FAIL: RV_FAIL, startState: startState, startHTML: startHTML, CX_FAIL: CX_FAIL, canScoreNow: canScoreNow, scoreNowHTML: scoreNowHTML, canRescore: canRescore, rescoreHTML: rescoreHTML, rescoreConfirm: rescoreConfirm, wireRescore: wireRescore, ask: ask, scoreNowConfirm: scoreNowConfirm, wireScoreNow: wireScoreNow, choicesHTML: choicesHTML, wireChoices: wireChoices, skipConfirm: skipConfirm, startConfirm: startConfirm, canSkip: canSkip, roundWord: roundWord }
  };
})(typeof window !== "undefined" ? window : globalThis);
