/* Least used in a day: the Roster tab card from the day-percent draft (fde-program/site-redesign-d/d/day-pct-draft.html,
   "Least used in a day"; owner Dec 9: "see what they're not interacting with so much and evaluate if it's truly worth
   being there"; approved "Build it").
   Data, counts only (fde-backend PR 65, src/progress.js): GET /trainer/day-use?day=w01d3&cohort=<slug> ->
   { day, learners, opened, chapters: [{ i, reached }], checks: [{ i, answered }] }. No ids, names or answers.
   Chapter and check names come from next/day-parts.js (built from the lesson pages by next/tools/build-day-parts.cjs).
   Rows are listed fewest learners first; a row reached by under half the cohort is marked. */
(function (root) {
  "use strict";
  var S = { el: null, opts: null, day: "", cohort: "", data: null, err: "", seq: 0 };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function num(v) { var n = Number(v); return isFinite(n) && n > 0 ? Math.floor(n) : 0; }
  function idOf(d) { var w = Math.ceil(d / 5); return "w" + (w < 10 ? "0" : "") + w + "d" + (((d - 1) % 5) + 1); }
  function nameOf(id) { var m = /^w(\d{2})d([1-5])$/.exec(id); return m ? "Week " + Number(m[1]) + ", Day " + m[2] : id; }
  // a batch on its own version of a week (next/open-weeks.js) gets that version's names (next/day-parts-v2.js)
  function parts(id) {
    var P = root.FDE_DAY_PARTS || {}, v = root.FDE_versionFor ? root.FDE_versionFor(cohortNow(), +id.slice(1, 3)) : "";
    var own = v && ((root.FDE_DAY_PARTS_BY_VERSION || {})[v] || {})[id];
    return own || P[id] || { ch: [], ck: [] };
  }
  function cohortNow() { return S.opts && S.opts.cohort ? S.opts.cohort() : "__all"; }
  function classDay() { return S.opts && S.opts.classDay ? num(S.opts.classDay()) : 0; }
  // The days a trainer can pick: the lesson days that have chapter names, up to today's class day.
  function days() {
    var P = root.FDE_DAY_PARTS || {}, t = classDay(), out = [];
    for (var d = 1; d <= Math.min(50, t); d++) if (P[idOf(d)]) out.push(idOf(d));
    return out;
  }
  function defaultDay(list) { var t = classDay(); var y = idOf(Math.max(1, t - 1)); return list.indexOf(y) > -1 ? y : list[list.length - 1] || ""; }

  function rowsHTML(items, total, label, key) {
    var sorted = items.slice().sort(function (a, b) { return a.n - b.n || a.i - b.i; });
    return sorted.map(function (r) {
      var low = total > 0 && r.n * 2 < total, w = total > 0 ? Math.round(r.n / total * 100) : 0;
      return '<div class="du-row' + (low ? " low" : "") + '"><span>' + esc(r.name) + '</span><span class="dk-sp-bar" aria-hidden="true"><i style="width:' + w + '%"></i></span>' +
        '<span class="n">' + r.n + " of " + total + '<span class="vh"> learners ' + key + (low ? ", under half the cohort" : "") + "</span></span></div>";
    }).join("") || '<p class="dk-muted">No ' + label + " for this day.</p>";
  }
  function cardHTML() {
    var list = days(), c = cohortNow(), head = '<h2 class="sub-h">Least used in a day</h2>';
    if (!c || c === "__all" || c === "UAT") return head + '<p class="muted">Pick one cohort at the top to see which chapters and checks few learners reach.</p>';
    if (!list.length) return head + '<p class="muted">This cohort has no class days with lessons yet.</p>';
    if (list.indexOf(S.day) < 0) S.day = defaultDay(list);
    var sel = '<label class="du-pick">Day <select id="du-day">' + list.slice().reverse().map(function (id) {
      return '<option value="' + esc(id) + '"' + (id === S.day ? " selected" : "") + ">" + esc(nameOf(id)) + "</option>";
    }).join("") + "</select></label>";
    var d = S.data, body;
    if (S.err) body = '<p class="muted">' + esc(S.err) + "</p>";
    else if (!d || d.day !== S.day) body = '<p class="muted">Loading…</p>';
    else {
      var p = parts(S.day), total = num(d.learners);
      var ch = (d.chapters || []).map(function (r) { return { i: num(r.i), n: num(r.reached), name: p.ch[num(r.i)] || "Chapter " + (num(r.i) + 1) }; });
      var ck = (d.checks || []).map(function (r) { return { i: num(r.i), n: num(r.answered), name: "Check " + (num(r.i) + 1) + ", " + (p.ck[num(r.i)] || "") }; });
      body = num(d.opened) === 0
        ? '<p class="muted">Nobody in this cohort has opened ' + esc(nameOf(S.day)) + " on the new lesson page since the percent started.</p>"
        : "<h3>Chapters</h3>" + rowsHTML(ch, total, "chapters", "reached it") + "<h3>Checks</h3>" + rowsHTML(ck, total, "checks", "answered it") +
          '<p class="dk-muted">Under half the cohort is marked in orange. Counts only, no names.</p>';
    }
    var lead = d && d.day === S.day && !S.err ? num(d.opened) + " of " + num(d.learners) + " learners opened this day." : "";
    return head + '<div class="du"><div class="du-head"><p class="muted" style="margin:0">' + esc(lead) + "</p>" + sel + "</div>" + body + "</div>";
  }
  function render() {
    if (!S.el) return;
    S.el.innerHTML = cardHTML();
    var sel = S.el.querySelector("#du-day");
    if (sel) sel.addEventListener("change", function () { S.day = sel.value; load(); });
    var c = cohortNow();
    if (c && c !== "__all" && c !== "UAT" && S.day && (!S.data || S.data.day !== S.day || S.cohort !== c) && !S.err) load();
  }
  async function load() {
    var c = cohortNow(), day = S.day, my = ++S.seq;
    if (!S.opts || !S.opts.api || !day || !c || c === "__all") return render();
    S.err = ""; S.cohort = c;
    var r;
    try { r = await S.opts.api("/trainer/day-use?day=" + encodeURIComponent(day) + "&cohort=" + encodeURIComponent(c)); } catch (e) { r = { ok: false, status: 0 }; }
    if (my !== S.seq) return;                                  // a newer pick won
    if (r && r.ok && r.data && r.data.ok) S.data = r.data;
    else { S.data = null; S.err = r && r.status === 403 ? "Your trainer session has expired. Sign in again to see this." : r && r.status === 404 ? "The backend doesn’t count parts of a day yet." : "This can’t be read right now."; }
    S.el.innerHTML = cardHTML();
    var sel = S.el.querySelector("#du-day");
    if (sel) sel.addEventListener("change", function () { S.day = sel.value; load(); });
  }
  root.FDETrainerDayUse = {
    /* opts: { api(path) -> { ok, status, data }, cohort(), classDay() } */
    mount: function (el, opts) { S.el = el; S.opts = opts || {}; render(); },
    onCohort: function () { S.data = null; S.err = ""; S.day = ""; render(); },
    render: render,
    _test: { state: S, cardHTML: cardHTML, days: days, rowsHTML: rowsHTML }
  };
})(typeof window !== "undefined" ? window : globalThis);
