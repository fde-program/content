/* Made here from a number the reply already held: no model call, and the assistant never sees the line.
   FDE_usageNotice(left, total) returns { pct, left, total, text } the first time a day passes each 20%, else null. */
(function () {
  "use strict";

  var STEPS = [20, 40, 60, 80];   // 100% has its own message, at the cap

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function markKey() { return "fde-usage-mark-" + today(); }
  function getMark() {
    try { return parseInt(localStorage.getItem(markKey()) || "0", 10) || 0; } catch (e) { return 0; }
  }
  function setMark(v) { try { localStorage.setItem(markKey(), String(v)); } catch (e) {} }

  function phrase(pct, left, total) {
    var of = left + " of " + total + " left";
    if (pct >= 80) {
      return "You've used " + pct + "% of today's assistant budget — " + of + ". " +
        "Worth spending the rest on the things you're actually stuck on; the readings and the checks don't cost anything.";
    }
    if (pct >= 60) {
      return "You're " + pct + "% through today's assistant budget (" + of + "). " +
        "It's shared across every assistant on the site and resets tomorrow.";
    }
    return "Heads up: " + pct + "% of today's assistant budget used — " + of + ". " +
      "One pot across every assistant on the site.";
  }

  // left is null for a login with no daily limit.
  window.FDE_usageNotice = function (left, total) {
    if (left == null || !total) return null;
    var used = Math.max(0, total - left);
    var pct = Math.floor((used / total) * 100);

    var hit = 0;
    for (var i = 0; i < STEPS.length; i++) if (pct >= STEPS[i]) hit = STEPS[i];
    if (!hit) return null;

    var mark = getMark();
    if (hit <= mark) return null;
    setMark(hit);
    return { pct: hit, left: left, total: total, text: phrase(hit, left, total) };
  };
})();
