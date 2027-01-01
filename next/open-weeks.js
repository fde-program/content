/* open-weeks.js: which weeks learners can open on the new site.
   Unlocking a week is a one-line change here, once its five pages are in next/.
   Locked weeks still show on the curriculum page, so learners can see what is coming.
   On a lesson page:
   - links to a locked week's pages become plain text marked "opens soon",
   - a locked week's own page shows a notice in place of the lesson for learners;
     trainers see the page with a preview note. */
window.FDE_OPEN_WEEKS = [1, 2, 3, 4];
/* Batches that get their own pages or open weeks (Charles, Dec 22: the next batch reuses the site, "what's going to
   render on their page is going to look different than what renders on the 2480 folks").
   One entry per batch:  { cohort: "2512", open: [1], version: { 1: "v2", 2: "v2" } }
     cohort   the batch id saved in Admin
     open     the weeks that batch can open, in place of the list above
     version  weeks where it gets its own lesson files: "v2" means w01d1v2.html in place of w01d1.html
   A login in no listed batch (cohort 2480), a trainer, a signed-out visitor and any error keep the list and pages above.
   While a batch is listed, a signed-in learner's browser asks which batch they are in, once an hour, and remembers it.
   With an empty list no request is made, and nothing is saved for a login this browser doesn't already remember.
   To open batch 2512's Week 2 by hand, make its list open: [1, 2]. To turn its pages off again, empty the list. */
window.FDE_BATCHES = [{ cohort: "2512", open: [1], version: { 1: "v2", 2: "v2" } }];
/* The titles of each version's weeks, for the curriculum page, the search box, Ask and the trainer desk. The pages are built by next/tools/build-v2.cjs, which reads these titles too. */
window.FDE_PAGE_VERSIONS = {
  v2: {
    1: { title: "LLM Engineering for Production", days: [
      { t: "What the model can see, and who’s asking",
        s: "The week's tech on a practice client; what a client changes; tickets; your first call" },
      { t: "Pick a model, then plan for the bad day",
        s: "Sign-off; the smallest model that passes; one place that calls it; what to do when it fails" },
      { t: "Ask clearly, get a shape you can use",
        s: "A prompt in parts; outside text kept apart; answers as fields; changing a prompt like code" },
      { t: "What it costs, and who catches a mistake",
        s: "The bill; sending less; checking an answer in code; when a person decides" },
      { t: "Prove it, ship it, say what it can’t do",
        s: "Tests without a model; a log with no client text; the pull request; a five-minute demo", star: true }
    ] },
    2: { title: "Retrieval: answers from the client’s own documents", days: [
      { t: "Look it up, then answer",
        s: "The week's tech on a practice client; what a client changes; tickets for a search; cutting documents" },
      { t: "Search by what people mean",
        s: "Sign-off; text as numbers; a store you can load twice; reading results; choosing a model and a store" },
      { t: "Find it both ways, then answer",
        s: "Exact words beside meaning; joining two lists; a second read; an answer with its source" },
      { t: "Show the misses",
        s: "Real questions; a list of misses; checking the answer; proving that a change helped" },
      { t: "Keep it private, keep it current, hand it in",
        s: "One customer's pages stay theirs; replacing a page; the pull request; a demo with a miss in it", star: true }
    ] }
  }
};
// The client lead chat and email page (client-lead.html) is live: the top bar shows its links and unread counts.
window.FDE_LEAD_PAGE = true;

(function () {
  "use strict";
  var ALL = window.FDE_OPEN_WEEKS;   // every other login's weeks, before a batch's own list replaces them
  var RULE = batchRule();
  if (RULE) applyRule(RULE);
  var OPEN = window.FDE_OPEN_WEEKS;
  function weekOf(href) {
    var m = /(?:^|\/)w(\d{2})d[1-5](?:v\d)?\.html(?:[?#].*)?$/.exec(href || "");
    return m ? +m[1] : 0;
  }
  function isOpen(w) { return OPEN.indexOf(w) !== -1; }
  window.FDE_weekOpen = isOpen;
  refresh();

  function role() {
    try { var i = JSON.parse(localStorage.getItem("fde_identity") || "null"); return i && i.role; } catch (e) { return ""; }
  }

  /* ---------- one batch's own pages and open weeks (FDE_BATCHES above) ----------
     The batch comes from the server (GET /me/class-link, picked from the login) and is remembered in this browser
     under "fde_batch" with a hash of the login, so the next page knows it at once and another login never inherits it.
     Progress is not touched: a day keeps its id (w01d1) in every version, and each login has its own records. */
  function ident() { try { return JSON.parse(localStorage.getItem("fde_identity") || "null") || {}; } catch (e) { return {}; } }
  function loginHash() {
    var c = String(ident().code || ""), h = 5381;
    for (var i = 0; i < c.length; i++) h = ((h * 33) ^ c.charCodeAt(i)) >>> 0;
    return c ? h.toString(36) : "";
  }
  function saved() {
    try { var b = JSON.parse(localStorage.getItem("fde_batch") || "null"); return b && b.k && b.k === loginHash() ? b : null; } catch (e) { return null; }
  }
  function ruleFor(cohort) {
    var c = String(cohort || "").trim().toLowerCase();
    return c && (window.FDE_BATCHES || []).filter(function (b) { return String(b.cohort).trim().toLowerCase() === c; })[0] || null;
  }
  // What this browser remembers: the batch, (v) which weeks it reads in another version, so batch-gate.js can tell before
  // anything on a v2 page runs, and (o) its open weeks, which a page falls back on when this file fails to load (the script
  // after this one's tag). Rewritten when the lists above changed since. False when storage is full or blocked.
  function remember(k, cohort, at) {
    var r = ruleFor(cohort);
    try { localStorage.setItem("fde_batch", JSON.stringify({ k: k, c: String(cohort || "").slice(0, 40), at: at, v: (r && r.version) || {}, o: openFor(r) })); return true; } catch (e) { return false; }
  }
  function openFor(r) { return r && Array.isArray(r.open) ? r.open : ALL; }
  function refresh() {
    var b = saved();
    if (b && JSON.stringify(b.o) !== JSON.stringify(openFor(ruleFor(b.c)))) remember(b.k, b.c, b.at);
  }
  function batchRule() {
    if (!(window.FDE_BATCHES || []).length || role() === "trainer") return null;
    var b = saved(), r = b ? ruleFor(b.c) : null;
    if (r && JSON.stringify(b.v || {}) !== JSON.stringify(r.version || {}) && !remember(b.k, b.c, b.at)) return null;
    return r;
  }
  // The lesson version a login's batch reads for a week, and the one a given batch reads (the trainer desk): "" is today's.
  window.FDE_versionOf = function (w) { return (RULE && RULE.version && RULE.version[w]) || ""; };
  window.FDE_versionFor = function (cohort, w) { var r = ruleFor(cohort); return (r && r.version && r.version[w]) || ""; };
  function applyRule(r) {
    if (Array.isArray(r.open)) window.FDE_OPEN_WEEKS = r.open.slice();
    (window.WEEKS || []).forEach(function (wk) {
      var v = (window.FDE_PAGE_VERSIONS || {})[(r.version || {})[wk.w]], own = v && v[wk.w];
      if (!own) return;
      wk.title = own.title; wk.days = own.days;
      own.days.forEach(function (d, i) {
        var id = "w" + (wk.w < 10 ? "0" : "") + wk.w + "d" + (i + 1);
        (window.PAGES || []).forEach(function (pg) { if (pg.file === id + ".html") { pg.title = "Week " + wk.w + ", Day " + (i + 1) + ": " + d.t; pg.purpose = d.s + "."; } });
      });
    });
    // Week 1's v2 pages use the model key from the first day (pages.js says "Week 2 on")
    if ((r.version || {})[1] === "v2") (window.PAGES || []).forEach(function (pg) { if (pg.file === "model-key.html") pg.when = "Week 1 on"; });
  }
  // The file this login should read for a lesson link, or "" when it already points there.
  function rightFile(href, rule) {
    // batch-context.js writes links out in full before this runs, so this folder's own address counts as this folder
    var here = location.origin ? location.origin + String(location.pathname || "").replace(/[^/]*$/, "") : "", h = String(href || "");
    var own = here && h.indexOf(here) === 0 ? here : "";
    var m = /^(?:\.\/)?(w(\d{2})d[1-5])(v\d)?\.html([?#].*)?$/.exec(h.slice(own.length));   // this folder's lesson pages only
    if (!m) return "";
    var want = (rule && rule.version && rule.version[+m[2]]) || "";
    return want === (m[3] || "") ? "" : own + m[1] + want + ".html" + (m[4] || "");
  }
  // An old link, a bookmark or the search box can still open the other version's page: go to the right one.
  function rightPage(rule) {
    if (role() === "trainer" || role() === "qc") return false;   // trainers and QC auditors read every version
    var to = rightFile((location.pathname || "").split("/").pop() + (location.search || "") + (location.hash || ""), rule);
    if (to) { window.FDE_LEAVING = true; location.replace(to); }   // lesson.js sends nothing from a page being left
    return !!to;
  }
  function askBatch() {
    var run = String(window.FDE_RUN_URL || "").replace(/\/$/, ""), k = loginHash(), had = saved();
    if (!run || !k || role() === "trainer" || role() === "qc" || typeof fetch !== "function") return;
    if (had && Date.now() - had.at < 36e5) return;
    var plain = ""; try { plain = localStorage.getItem("fde_session") || ""; } catch (e) { /* storage blocked */ }
    var known;   // settles once the server has answered
    var asked = new Promise(function (done) { known = done; }).then(function () { window.FDE_BATCH_WAIT = null; });
    function ask(tries) {
      Promise.resolve(typeof window.FDE_ensureSession === "function" ? window.FDE_ensureSession(false) : plain).then(function (t) {
        return t ? fetch(run + "/me/class-link", { headers: { authorization: "Bearer " + t }, cache: "no-store" }) : null;
      }).then(function (res) { return res && res.ok ? res.json() : null; }).then(function (b) {
        if (k !== loginHash()) return;   // someone else signed in meanwhile: change nothing
        if (!b || !b.ok) throw new Error("no answer");
        var before = had ? ruleFor(had.c) : null;
        if (remember(k, b.cohort, Date.now()) && ruleFor(b.cohort) !== before) { window.FDE_LEAVING = true; location.reload(); }
        known();
      }).catch(function () { if (tries) setTimeout(function () { ask(tries - 1); }, 4000); });
    }
    ask(2);
    // A first visit doesn't know its batch yet: lesson.js sends no reading until it does, so none goes by the wrong page's chapters.
    // With no answer at all, this visit's reading stays in the browser and goes with the next lesson opened.
    if (!had) window.FDE_BATCH_WAIT = asked;
  }
  // Trainers get one line on a lesson that has more than one version, with a link to each.
  function trainerVersions() {
    var m = /^(w(\d{2})d[1-5])(v\d)?\.html$/.exec((location.pathname || "").split("/").pop() || ""), n = document.getElementById("draft-note");
    if ((role() !== "trainer" && role() !== "qc") || !m || !n) return;
    var list = [["", "the pages above"]].concat(window.FDE_BATCHES.map(function (b) { return [(b.version && b.version[+m[2]]) || "", "batch " + b.cohort]; }));
    // a version no batch is on yet can still be read ahead, so the trainers can look it over
    Object.keys(window.FDE_PAGE_VERSIONS || {}).forEach(function (v) {
      if (window.FDE_PAGE_VERSIONS[v][+m[2]] && !list.some(function (x) { return x[0] === v; })) list.push([v, "the next batch"]);
    });
    list = list.filter(function (x, i) { return i === 0 || x[0]; });
    if (list.length < 2) return;
    var p = document.createElement("p");
    p.className = "lock-preview"; p.id = "batch-versions";
    p.appendChild(document.createTextNode("This day has " + list.length + " versions. "));
    list.forEach(function (x, i) {
      if (i) p.appendChild(document.createTextNode(", "));
      var here = x[0] === (m[3] || ""), el = document.createElement(here ? "strong" : "a");
      if (!here) el.href = m[1] + x[0] + ".html";
      el.textContent = i ? "For " + x[1] : "For every other batch";
      p.appendChild(el);
    });
    n.parentNode.insertBefore(p, n.nextSibling);
  }

  // Trainers preview locked weeks: the curriculum page links their days too.
  window.FDE_canPreview = function () { return role() === "trainer"; };

  function softenLinks(root) {
    if (RULE) Array.prototype.forEach.call((root || document).querySelectorAll("a[href]"), function (a) {
      var to = rightFile(a.getAttribute("href"), RULE);
      if (to) a.setAttribute("href", to);
    });
    if (role() === "trainer") return;   // trainers preview locked weeks, so their links stay live
    var pending = [];
    Array.prototype.forEach.call((root || document).querySelectorAll("a[href]"), function (a) {
      var href = a.getAttribute("href");
      if (/^(https?:|\.\.\/|\/)/.test(href)) return;   // only links to this folder's lesson pages
      var w = weekOf(href);
      if (!w || isOpen(w)) return;
      var s = document.createElement("span");
      s.className = (a.className ? a.className + " " : "") + "is-locked";
      s.setAttribute("aria-disabled", "true");
      s.innerHTML = a.innerHTML;
      var up = a.parentNode;
      up.replaceChild(s, a);
      var had = false;
      for (var i = 0; i < pending.length; i += 1) had = had || (pending[i][0] === up && pending[i][1] === w);
      if (!had) pending.push([up, w, s]);
    });
    /* The note is about the week, not the day, so it is said once and after the whole line: a row that names three of a
       closed week's days would otherwise say it three times, and break the list where it said it. */
    pending.forEach(function (e) {
      var note = document.createElement("span");
      note.className = "lock-note";
      note.textContent = "Week " + e[1] + " opens soon";
      (e[0].querySelectorAll(".is-locked").length > 1 ? e[0] : e[2]).appendChild(note);
    });
  }

  function gateThisPage() {
    if (((window.FDE_BATCHES || []).length || window.FDE_LEAVING) && rightPage(RULE)) return;
    var m = document.querySelector('meta[name="fde-day"]');
    var w = m ? weekOf((m.getAttribute("content") || "") + ".html") : 0;
    if (!w || isOpen(w)) return;
    if (role() === "trainer") {
      var n = document.getElementById("draft-note");
      if (n) { n.className = "lock-preview"; n.textContent = "Preview: Week " + w + " is locked for learners until it opens."; }
      return;
    }
    var main = document.getElementById("lesson") || document.querySelector("main");
    if (!main) return;
    // Learners see only the notice: the day's video sheet would otherwise open over it (dayvideo.js runs after this file).
    ["dv", "dv-fab"].forEach(function (id) { var n = document.getElementById(id); if (n) n.parentNode.removeChild(n); });
    document.documentElement.classList.add("week-locked");
    var box = document.createElement("section");
    box.className = "lock-gate wrap";
    box.setAttribute("aria-labelledby", "lock-h");
    box.innerHTML = '<h1 id="lock-h">Week ' + w + ' opens soon</h1>' +
      '<p>This week is still being moved to the new site. You can see what it covers on the curriculum page.</p>' +
      '<a class="btn btn-primary" href="index.html#week-' + w + '">Back to the curriculum</a>';
    main.hidden = true;
    var old = document.querySelector(".lock-gate");   // put there by the page itself while this file was missing
    if (old) old.parentNode.removeChild(old);
    main.parentNode.insertBefore(box, main);
  }

  window.FDE_softenLockedLinks = softenLinks;
  // The gate runs now, while the page is still loading: this file sits after the lesson markup and before dayvideo.js.
  gateThisPage();
  // A QC auditor's login (role "qc") gets the "Export this week" button on an open week's lesson page
  // (qc-export.js, built on qc-export-core.js). Nobody else loads either file.
  function qcExport() {
    if (role() !== "qc" || !/(?:^|\/)w\d{2}d[1-5](?:v\d)?\.html$/.test(location.pathname || "")) return;
    var core = document.createElement("script");
    core.src = "qc-export-core.js";
    core.onload = function () { var s = document.createElement("script"); s.src = "qc-export.js"; document.body.appendChild(s); };
    document.body.appendChild(core);
  }
  function boot() {
    softenLinks(document); qcExport();
    if ((window.FDE_BATCHES || []).length) askBatch();
    if ((window.FDE_BATCHES || []).length || /v\d\.html$/.test(location.pathname || "")) trainerVersions();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
