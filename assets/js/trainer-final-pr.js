/* Friday PR review on the trainer desk (Charles, Dec 9): each learner's pull request
   from dev into main in their own fork, PRs into dev counted with links only, the
   changed files sorted against the week's asks, approved ticket titles, Monday
   questions, and each changed file viewable in place.
   Design: fde-program/friday-pr-review/draft/index.html (direction D, element map
   beside it). Data (fde-backend src/final-pr.js):
     GET  /trainer/final-prs?cohort=&week=   -> { week, learners: [{ id, final, devPrs }] }
     GET  /trainer/learner/final-pr?id=&week= -> { pr, devPrs, files, asks, hasRules, tickets, questions, sha }
     POST /trainer/learner/final-pr/questions?id=&week=[&fresh=1]
     GET  /trainer/learner/final-pr/file?id=&week=&path=&view=changes|whole -> { text, url, ... }
   Fork code and model text are shown with textContent or escaped, never as HTML.
   Never shows Ask or lead chat text. */
(function (root) {
  "use strict";

  var S = { api: null, cohort: "", weeks: {}, at: 0 };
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
      return '<div class="ld-blk fp">' + head + fork + '<p class="dk-muted">' + (week >= cur ? "No pull request from dev into main yet. It’s due Friday 11:59 PM." : "No pull request from dev into main for this week.") + esc(other) + "</p>" + dev + "</div>";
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
      left = '<h4 class="sub-h">Look at these first</h4>' + (files.lookFirst.length ? '<ul class="fl2">' + files.lookFirst.map(row).join("") + "</ul>" : '<p class="dk-muted">No changed file matches this week’s asks.</p>') +
        (files.also.length ? '<details class="more"><summary>Also changed, ' + plural(files.also.length, "file", "files") + '</summary><ul class="fl2">' + files.also.map(row).join("") + "</ul></details>" : "") +
        (files.skipped.length ? '<details class="more"><summary>Skipped, ' + plural(files.skipped.length, "file", "files") + '</summary><ul class="fl2">' + files.skipped.map(row).join("") + "</ul></details>" : "");
    }
    var asks = d.hasRules ? '<h4 class="sub-h">Week ' + week + ' asks these files touch</h4><ul class="ck">' + (d.asks || []).map(function (a) {
      return "<li>" + (a.files && a.files.length ? "<b>Touched</b>" : '<b data-t="no">Not seen</b>') + "<span>" + esc(a.label || a.text) + "</span></li>";
    }).join("") + '</ul><p class="note">Matched from file names and changed lines, not a test run. “Not seen” means no file looks like it, so ask.</p>'
      : '<p class="note">No file rules for Week ' + week + " yet, so the biggest code changes are listed first.</p>";
    var asked = !!d.questions;
    var tks = '<h4 class="sub-h fp-gap">Approved tickets</h4>' + ((d.tickets || []).length ? '<ul class="tk">' + d.tickets.map(function (t) {
      var where = !asked ? "Matched to files when the questions are written" : (t.files && t.files.length ? "Lands in " + t.files.map(function (p) { return p.split("/").pop(); }).join(", ") : "No changed file matches it, so ask");
      return "<li>" + esc(t.title) + "<span>" + esc(where) + "</span></li>";
    }).join("") + "</ul>" : '<p class="dk-muted">No ticket approved for this week yet.</p>');
    var codex = '<h4 class="sub-h fp-gap">Codex review</h4><p class="dk-muted">Not connected yet. The Friday Codex review’s flags show here once it runs on this PR.</p>';
    return '<div class="ld-blk fp">' + head + fork + line + '<div class="ld-grid"><div>' + left + "</div><div>" + asks + tks + codex + "</div></div>" + dev + "</div>" +
      '<div class="ld-blk fp-q" id="fp-q">' + questionsHTML(d.questions, false) + "</div>";
  }

  function questionsHTML(q, busy, err) {
    var top = '<div class="wl-top"><h3>Questions for Monday</h3>' + (q && q.writtenAt ? '<span class="dk-muted">Written ' + esc(when(q.writtenAt)) + " from this PR</span>" : "") + "</div>";
    if (busy) return top + '<p class="dk-muted" role="status">Writing questions from the changed code…</p>';
    var body = q && q.items && q.items.length ? '<ol class="qs">' + q.items.map(function (x) { return "<li>" + esc(x.text) + '<span class="about">' + esc(x.about || "") + "</span></li>"; }).join("") + "</ol>"
      : '<p class="dk-muted">' + (err ? esc(err) : "None yet.") + "</p>";
    var acts = '<div class="row-acts">' + (q && q.items && q.items.length ? '<button type="button" class="btn btn-quiet btn-sm" data-fp-copy>Copy questions</button><button type="button" class="btn btn-quiet btn-sm" data-fp-new>Write new questions</button>'
      : '<button type="button" class="btn btn-quiet btn-sm" data-fp-new>Write questions</button>') + '<span class="copied" role="status" aria-live="polite"></span></div>';
    return top + body + acts + '<p class="note">Claude Haiku writes these from the changed code and the week’s ask. Read them before Monday; they can be wrong.</p>';
  }

  /* The viewer for one changed file (draft: fde-program/friday-pr-review/viewer-draft, his yes Dec 9).
     Changes shows each change with 3 lines around it; unchanged stretches over 6 lines fold into one row
     that says how many lines it hides, and a run of more than 40 added or removed lines shows its first
     25. Previous and Next move between changes. Whole file shows every line with changes marked.
     Folds fill from the whole file (view=whole); without it, only the changes show. */
  var CTX_FOLD = 6, RUN_LONG = 40, RUN_SHOW = 25;
  /* GitHub's patch as hunks: { first, last, where, lines: [{ k: ctx|add|del, n, t }] }. n is the new-side line. */
  function hunksOf(patch) {
    var hs = [], h = null, n = 0;
    String(patch || "").split("\n").forEach(function (raw) {
      var m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(raw);
      if (m) { n = Number(m[1]); h = { start: n, where: m[2].replace(/^\s*(?:async\s+)?(?:def|function|class)\s+/, "").replace(/[\s(:{].*$/, ""), lines: [] }; hs.push(h); return; }
      if (!h || raw.charAt(0) === "\\") return;
      var c = raw.charAt(0);
      if (c === "+") h.lines.push({ k: "add", n: n++, t: raw.slice(1) });
      else if (c === "-") h.lines.push({ k: "del", n: "", t: raw.slice(1) });
      else h.lines.push({ k: "ctx", n: n++, t: raw.slice(1) });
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
  function lineEl(doc, l) {
    var ln = doc.createElement("span"); ln.className = "ln"; ln.setAttribute("data-k", l.k);
    var i = doc.createElement("i"); i.textContent = String(l.n);
    var b = doc.createElement("b"); b.textContent = l.k === "add" ? "+" : l.k === "del" ? "−" : "";
    ln.appendChild(i); ln.appendChild(b); ln.appendChild(doc.createTextNode(l.t));
    return ln;
  }
  function foldEl(doc, lines, word) {
    var f = doc.createElement("button"); f.type = "button"; f.className = "fold";
    var a = lines[0].n, z = lines[lines.length - 1].n;
    var b = doc.createElement("b"); b.textContent = "Show " + plural(lines.length, word + " line", word + " lines");
    var s = doc.createElement("span"); s.textContent = a !== "" && z !== "" ? "lines " + a + " to " + z : "";
    f.appendChild(b); f.appendChild(s);
    f.addEventListener("click", function () {
      var frag = doc.createDocumentFragment();
      lines.forEach(function (l) { frag.appendChild(lineEl(doc, l)); });
      f.parentNode.replaceChild(frag, f);
    });
    return f;
  }
  /* Draw rows into code. view: "changes" folds, "whole" draws every line. */
  function drawRows(doc, code, model, view) {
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
          run.slice(0, RUN_SHOW).forEach(function (l) { code.appendChild(lineEl(doc, l)); });
          code.appendChild(foldEl(doc, run.slice(RUN_SHOW), run[0].k === "add" ? "more new" : "more removed"));
        } else run.forEach(function (l) { code.appendChild(lineEl(doc, l)); });
        run = [];
      }
      r.h.lines.forEach(function (l) {
        if (l.k !== "ctx" && (!run.length || run[0].k === l.k)) { run.push(l); return; }
        flush();
        if (l.k === "ctx") code.appendChild(lineEl(doc, l)); else run.push(l);
      });
      flush();
    });
  }

  function viewerFor(doc, api, base, pane, f) {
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
    var code = doc.createElement("div"); code.className = "fv-code"; code.tabIndex = 0; code.setAttribute("aria-label", f.path + " at their commit");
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
    function draw() { drawRows(doc, code, model, view); go(cur, false); }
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
      box.innerHTML = blockHTML(d, cur || d.week);
      var sel = box.querySelector("[data-fp-week]");
      if (sel) sel.addEventListener("change", function () { mount(box, l, api, cur, Number(sel.value)); });
      box.querySelectorAll(".vw").forEach(function (b) {
        b.addEventListener("click", function () {
          var pane = box.querySelector("#" + b.getAttribute("aria-controls")), open = b.getAttribute("aria-expanded") === "true";
          if (!pane) return;
          if (!open && !pane.firstChild) viewerFor(doc, api, "/trainer/learner/final-pr/file" + q + d.week, pane, fileOf(d, b.getAttribute("data-path")));
          pane.hidden = open; b.setAttribute("aria-expanded", String(!open)); b.textContent = open ? "View" : "Hide";
        });
      });
      wireQuestions(box, l, api, d, q);
      // First open of a PR with no questions yet: write them once (kept per commit by the backend).
      if (d.sha && !d.questions) ask(box, l, api, d, q, false);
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
  function ask(box, l, api, d, q, fresh) {
    var qb = box.querySelector("#fp-q");
    if (!qb) return;
    qb.innerHTML = questionsHTML(d.questions, true);
    call(api, "/trainer/learner/final-pr/questions" + q + d.week + (fresh ? "&fresh=1" : ""), { method: "POST" }).then(function (res) {
      if (!box.contains(qb)) return;
      if (res && res.ok && res.data && res.data.questions) {
        d.questions = res.data.questions; d.tickets = res.data.tickets || d.tickets;
        // Ticket matches arrive with the questions: redraw the ticket list too.
        var tk = box.querySelector(".fp .tk");
        var fresh2 = blockHTML(d, Number((box.querySelector("[data-fp-week]") || {}).value) || d.week);
        var tmp = (box.ownerDocument || root.document).createElement("div"); tmp.innerHTML = fresh2;
        var tk2 = tmp.querySelector(".fp .tk");
        if (tk && tk2) tk.innerHTML = tk2.innerHTML;
        qb.innerHTML = questionsHTML(d.questions, false);
      } else {
        var e = res && res.data && res.data.error;
        qb.innerHTML = questionsHTML(d.questions, false, e === "ai_paused" || (res && res.status === 429) ? "The AI limit is reached for now. Try again later." : "Couldn’t write questions this time. Try again.");
      }
      wireQuestions(box, l, api, d, q);
    });
  }

  root.FDETrainerFinalPR = {
    load: load, cellHTML: cellHTML, mount: mount, weekState: weekState,
    _test: { S: S, stateOf: stateOf, blockHTML: blockHTML, questionsHTML: questionsHTML, hunksOf: hunksOf, rowsOf: rowsOf, drawRows: drawRows, failWord: failWord }
  };
})(typeof window !== "undefined" ? window : globalThis);
