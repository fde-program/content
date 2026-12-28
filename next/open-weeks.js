/* open-weeks.js: which weeks learners can open on the new site.
   Unlocking a week is a one-line change here, once its five pages are in next/.
   Locked weeks still show on the curriculum page, so learners can see what is coming.
   On a lesson page:
   - links to a locked week's pages become plain text marked "opens soon",
   - a locked week's own page shows a notice in place of the lesson for learners;
     trainers see the page with a preview note. */
window.FDE_OPEN_WEEKS = [1, 2, 3, 4];
// The client lead chat and email page (client-lead.html) is live: the top bar shows its links and unread counts.
window.FDE_LEAD_PAGE = true;

(function () {
  "use strict";
  var OPEN = window.FDE_OPEN_WEEKS;
  function weekOf(href) {
    var m = /(?:^|\/)w(\d{2})d[1-5]\.html(?:[?#].*)?$/.exec(href || "");
    return m ? +m[1] : 0;
  }
  function isOpen(w) { return OPEN.indexOf(w) !== -1; }
  window.FDE_weekOpen = isOpen;

  function role() {
    try { var i = JSON.parse(localStorage.getItem("fde_identity") || "null"); return i && i.role; } catch (e) { return ""; }
  }

  // Trainers preview locked weeks: the curriculum page links their days too.
  window.FDE_canPreview = function () { return role() === "trainer"; };

  function softenLinks(root) {
    if (role() === "trainer") return;   // trainers preview locked weeks, so their links stay live
    Array.prototype.forEach.call((root || document).querySelectorAll("a[href]"), function (a) {
      var href = a.getAttribute("href");
      if (/^(https?:|\.\.\/|\/)/.test(href)) return;   // only links to this folder's lesson pages
      var w = weekOf(href);
      if (!w || isOpen(w)) return;
      var s = document.createElement("span");
      s.className = (a.className ? a.className + " " : "") + "is-locked";
      s.setAttribute("aria-disabled", "true");
      s.innerHTML = a.innerHTML;
      // one note per week in a line, so a row that names several of a closed week's days says it once
      var said = "Week " + w + " opens soon", up = a.parentNode;
      var twice = Array.prototype.some.call(up.querySelectorAll(".lock-note"), function (n) { return n.textContent === said; });
      if (!twice) {
        var note = document.createElement("span");
        note.className = "lock-note";
        note.textContent = said;
        s.appendChild(note);
      }
      up.replaceChild(s, a);
    });
  }

  function gateThisPage() {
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
    main.parentNode.insertBefore(box, main);
  }

  window.FDE_softenLockedLinks = softenLinks;
  // The gate runs now, while the page is still loading: this file sits after the lesson markup and before dayvideo.js.
  gateThisPage();
  // A QC auditor's login (role "qc") gets the "Export this week" button on an open week's lesson page
  // (qc-export.js, built on qc-export-core.js). Nobody else loads either file.
  function qcExport() {
    if (role() !== "qc" || !/(?:^|\/)w\d{2}d[1-5]\.html$/.test(location.pathname || "")) return;
    var core = document.createElement("script");
    core.src = "qc-export-core.js";
    core.onload = function () { var s = document.createElement("script"); s.src = "qc-export.js"; document.body.appendChild(s); };
    document.body.appendChild(core);
  }
  function boot() { softenLinks(document); qcExport(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
