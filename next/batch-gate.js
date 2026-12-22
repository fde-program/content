/* batch-gate.js: runs first on a lesson page that only some batches read (next/w01d1v2.html and the like), in its head,
   right after the tag that names the day.
   Such a page keeps the day's id (w01d1) but has other chapters, so on any other login's page it would count that login's
   saved progress by the wrong chapters. This runs before every other script: a login this browser doesn't know to be in a
   batch on this version (open-weeks.js remembers it under "fde_batch") goes to today's page, and nothing here starts,
   reads or saves. Trainers read every version. It only reads what is saved, never writes it. */
(function () {
  "use strict";
  var me = document.currentScript, day = me.getAttribute("data-day"), version = me.getAttribute("data-version");
  function allowed() {
    try {
      var who = JSON.parse(localStorage.getItem("fde_identity") || "null") || {};
      if (who.role === "trainer") return true;
      var c = String(who.code || ""), h = 5381, b = JSON.parse(localStorage.getItem("fde_batch") || "null");
      for (var i = 0; i < c.length; i++) h = ((h * 33) ^ c.charCodeAt(i)) >>> 0;   // the same hash as open-weeks.js loginHash
      return !!(c && b && b.k === h.toString(36) && b.v && b.v[+day.slice(1, 3)] === version);
    } catch (e) { return false; }
  }
  if (allowed()) return;
  window.FDE_LEAVING = true;
  // lesson.js starts only when the page has a lesson, and progress.js marks only a page that names its day
  Object.defineProperty(window, "LESSON", { get: function () { return undefined; }, set: function () {} });
  var m = document.querySelector('meta[name="fde-day"]');
  if (m) m.parentNode.removeChild(m);
  location.replace(day + ".html" + location.search + location.hash);
})();
