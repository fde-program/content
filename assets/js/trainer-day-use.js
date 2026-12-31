/* Least used in a day: the Admin tab card (owner Dec 9: "see what they're not interacting with so much and evaluate if it's truly worth
   being there").
   Data, counts only (fde-backend PR 65, src/progress.js): GET /trainer/day-use?day=w01d3&cohort=<slug> ->
   { day, learners, opened, chapters: [{ i, reached }], checks: [{ i, answered }] }. No ids, names or answers.
   Chapter and check names come from next/day-parts.js (built from the lesson pages by next/tools/build-day-parts.cjs).
   Rows are listed fewest learners first; a row reached by under half the cohort is marked. */
(function (root) {
  "use strict";
  var S = { el: null, opts: null, pick: "", page: 0, day: "", cohort: "", data: null, err: "", seq: 0 };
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
  function cohorts() { return S.opts && S.opts.cohorts ? S.opts.cohorts() : []; }
  // The cohort the desk is on. Under All cohorts the card has its own picker, which starts on the first one.
  function cohortNow() {
    var list = cohorts().map(function (c) { return c.slug; }), desk = S.opts && S.opts.cohort ? S.opts.cohort() : "__all";
    return list.indexOf(desk) > -1 || !list.length ? desk : S.pick || list[0];
  }
  function classDay() { return S.opts && S.opts.classDay ? num(S.opts.classDay(cohortNow())) : 0; }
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
      return '<div class="du-row' + (low ? " low" : "") + '"><span class="du-n" title="' + esc(r.name) + '">' + esc(r.name.replace(/`/g, "")) + '</span><span class="dk-sp-bar" aria-hidden="true"><i style="width:' + w + '%"></i></span>' +
        '<span class="n">' + r.n + " of " + total + '<span class="vh"> learners ' + key + (low ? ", under half the cohort" : "") + "</span></span></div>";
    }).join("") || '<p class="dk-muted">No ' + label + " for this day.</p>";
  }
  function pick(id, label, list, on) {
    return '<label class="vh" for="' + id + '">' + label + '</label><select id="' + id + '">' + list.map(function (o) {
      return '<option value="' + esc(o.slug) + '"' + (o.slug === on ? " selected" : "") + ">" + esc(o.name) + "</option>"; }).join("") + "</select>";
  }
  function cardHTML() {
    var list = days(), c = cohortNow(), title = "<h2>Least used in a day</h2>";
    if (!c || c === "__all") return title + '<p class="muted">No cohorts yet.</p>';
    if (list.indexOf(S.day) < 0) S.day = defaultDay(list);
    var head = '<div class="du-head">' + title + '<div class="du-pick">' + (cohorts().length > 1 && c !== (S.opts.cohort && S.opts.cohort()) ? pick("du-cohort", "Cohort", cohorts(), c) : "") +
      (list.length ? pick("du-day", "Day", list.slice().reverse().map(function (id) { return { slug: id, name: nameOf(id) }; }), S.day) : "") + "</div></div>";
    if (!list.length) return head + '<p class="muted">No lesson days yet.</p>';
    var d = S.data;
    if (S.err) return head + '<p class="muted">' + esc(S.err) + "</p>";
    if (!d || d.day !== S.day) return head + '<p class="muted">Loading…</p>';
    if (num(d.opened) === 0) return head + '<p class="muted">Nobody has opened this day yet.</p>';
    var p = parts(S.day), total = num(d.learners);
    var rows = (d.chapters || []).map(function (r) { return { i: num(r.i), n: num(r.reached), name: p.ch[num(r.i)] || "Chapter " + (num(r.i) + 1) }; })
      .concat((d.checks || []).map(function (r) { return { i: 100 + num(r.i), n: num(r.answered), name: "Check " + (num(r.i) + 1) + (p.ck[num(r.i)] ? ", " + p.ck[num(r.i)] : "") }; }))
      .sort(function (a, b) { return a.n - b.n || a.i - b.i; });
    var U = root.FDETrainerUI, at = U.pageOf(rows.length, 5, S.page);
    S.page = at.at;
    return head + '<div class="du"><div class="du-list">' + rowsHTML(rows.slice(at.from, at.to), total, "parts", "used it") + "</div>" +
      '<div class="du-foot"><p class="muted">' + num(d.opened) + " of " + total + " opened this day.</p>" + U.pagerHTML(at, "parts") + "</div></div>";
  }
  function wire() {
    var on = function (id, ev, fn) { var n = S.el.querySelector("#" + id); if (n) n.addEventListener(ev, function () { fn(n); var back = S.el.querySelector("#" + id); if (back) back.focus(); }); };
    on("du-day", "change", function (n) { S.day = n.value; S.page = 0; load(); });
    on("du-cohort", "change", function (n) { S.pick = n.value; S.data = null; S.err = ""; S.day = ""; S.page = 0; render(); });
  }
  function render() {
    if (!S.el) return;
    S.el.innerHTML = cardHTML();
    wire();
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
    wire();
  }
  root.FDETrainerDayUse = {
    /* opts: { api(path) -> { ok, status, data }, cohort(), classDay() } */
    mount: function (el, opts) { S.el = el; S.opts = opts || {}; root.FDETrainerUI.bindPager(el, ".du-list", function (step) { S.page += step; S.el.innerHTML = cardHTML(); wire(); }); render(); },
    onCohort: function () { S.data = null; S.err = ""; S.day = ""; S.page = 0; render(); },
    render: render,
    _test: { state: S, cardHTML: cardHTML, days: days, rowsHTML: rowsHTML }
  };
})(typeof window !== "undefined" ? window : globalThis);
