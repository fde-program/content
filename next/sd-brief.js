/* sd-brief.js: System design's weekly challenge, loaded from the program when a week's tab opens, as the
   current System design page does. It sends through next/live.js only (the week, plus the learner's code in
   the body when signed in, which adds today's attempts). The brief, its real-world source and the Start
   button's scenario come back from the service; everything is set as text or escaped. */
(function () {
  "use strict";
  var L = window.FDE_LIVE, loaded = {};
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function weekOf(panel) { var m = /^sd-w(\d)$/.exec(panel && panel.id || ""); return m ? m[1] : null; }
  function safeLink(u) {
    try { var x = new URL(String(u)); return x.protocol === "https:" && !x.username && !x.password ? x.href : ""; } catch (e) { return ""; }
  }

  function load(panel) {
    var w = weekOf(panel); if (!w || loaded[w]) return;
    var slot = panel.querySelector("[data-sd-brief]"), start = panel.querySelector("[data-sd-start]"), note = panel.querySelector(".rd-act .rd-note");
    if (!slot) return;
    if (!L || !L.ready()) { slot.textContent = "This week's brief isn't available right now. Try again later."; return; }
    loaded[w] = true;
    slot.textContent = "Loading this week's brief…";
    var body = { w: w }, code = L.code();
    if (code) body.code = code;
    function fail() { loaded[w] = false; slot.textContent = "Couldn't load this week's brief. Open the tab again in a moment."; }
    L.post("/design/assignment", body).then(function (r) {
      var d = r.data || {}, sc = d.scenario;
      if (!r.ok || !d.ok || !sc) return fail();
      var box = slot.parentNode, link = safeLink(sc.sourceUrl), src = "";
      if (sc.liveSystem) {
        src = '<p class="rd-brief-src">Research ahead: this scenario is grounded in a real system, ' +
          (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(sc.liveSystem) + "</a>" : esc(sc.liveSystem)) +
          ". Read how they solved it before you design.</p>";
      }
      box.classList.add("rd-brief-live");
      box.innerHTML = '<p class="rd-brief-k">The client brief (deliberately vague, scope it)</p>' +
        '<p class="rd-brief-t">' + esc(sc.title || "This week's challenge") + "</p>" +
        '<p class="rd-brief-text" data-sd-brief>' + esc(sc.clientBrief || "") + "</p>" + src +
        (d.deadlineNote ? '<p class="rd-brief-due">' + esc(d.deadlineNote) + "</p>" : "");
      if (start) start.href = "ai-interview.html?sd=" + encodeURIComponent(sc.id || "");
      if (note && typeof d.attemptsToday === "number") {
        var left = Math.max(0, (d.perDayCap || 1) - d.attemptsToday);
        note.textContent = left > 0 ? left + " attempt" + (left > 1 ? "s" : "") + " left today, scored in the AI interview" : "No attempts left today. Back tomorrow.";
      }
      /* a paused attempt on this week's scenario: the button picks it up where it was left */
      if (code && start) L.post("/design/resume", { passcode: code }).then(function (r) {
        var x = r.data || {}, a = x.attempt;
        if (!(r.ok && x.ok && x.open && a && a.scenarioId === sc.id)) return;
        start.href = "ai-interview.html?resume=1"; start.textContent = "Continue your attempt";
        if (note) note.textContent = "Paused. Your place and the clock are saved.";
      }, function () { /* the Start button stays as it was */ });
    }, fail);
  }

  document.addEventListener("rd:tab", function (e) { if (e.detail && e.detail.name === "sdweek") load(e.detail.panel); });
  function first() {
    var open = document.querySelector('[data-tabs="sdweek"] > .rd-panel:not([hidden])');
    load(open || document.getElementById("sd-w1"));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", first); else first();
})();
