/* Speech recognition works in Chrome and Edge only; everywhere else the learner types. */
(function () {
  var WORKER = (window.FDE_RUN_URL || "https://fde-backend.jestercharles.workers.dev");
  var MIN_CHARS = 250; // about 45 to 50 words

  function meta(n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute("content") : ""; }
  function ident() { try { return JSON.parse(localStorage.getItem("fde_identity") || "null"); } catch (e) { return null; } }
  function el(tag, cls, txt) { var d = document.createElement(tag); if (cls) d.className = cls; if (txt != null) d.textContent = txt; return d; }
  function pretty(id) { return String(id).replace(/-/g, " "); }
  function quizDone() {
    try {
      var all = JSON.parse(localStorage.getItem("fde_results") || "{}");
      var path = location.pathname;
      return Object.keys(all).some(function (k) { var r = all[k]; return r && r.type === "quiz" && r.page === path; });
    } catch (e) { return false; }
  }
  function summaryDone(partId) {
    try {
      var id = JSON.parse(localStorage.getItem("fde_identity") || "null");
      var code = (id && id.code) || "anon";
      return !!localStorage.getItem("fde_summary_" + code + "_" + partId);
    } catch (e) { return false; }
  }

  function init() {
    var day = meta("fde-day");
    var col = document.querySelector(".reading-col");
    if (!day || !col) return;

    var concepts = (meta("fde-concepts") || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    var nextHref = (window.FDE_NEXT && window.FDE_NEXT.href) || "";
    var nextLabel = (window.FDE_NEXT && window.FDE_NEXT.label) || "Next ▸";
    // Always false: every part of a multi-part day has the full check.
    var nextSameDay = false;
    var partId = (location.pathname.split("/").pop() || day).replace(/\.html$/, "");
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;

    var wrap = el("section", "day-summary");
    wrap.setAttribute("aria-label", "Summarize your day");
    wrap.appendChild(el("div", "ds-k", nextSameDay ? "Wrap this part" : "Summarize your day"));
    wrap.appendChild(el("h2", null, nextSameDay ? "Wrap this part — say your takeaway" : "Summarize Your Day"));
    wrap.appendChild(el("p", "ds-sub", nextSameDay
      ? "Out loud, ~30s: the one idea from this part and where you'd use it. Saves your part note."
      : "Out loud, 90-120 seconds: summarize today's content in your own words — the key ideas, how they connect, and where you'd use them at a client. This + the comprehension check completes the day and flags anything to revisit."));

    var checkRows = {};
    if (!nextSameDay) {
      var checklist = el("div", "ds-checklist");
      var addRow = function (key, label) {
        var row = el("div", "ds-check-row");
        var mark = el("span", "ds-check-mark");
        row.appendChild(mark); row.appendChild(el("span", "ds-check-label", label));
        checklist.appendChild(row);
        checkRows[key] = function (done) { row.classList.toggle("done", !!done); mark.textContent = done ? "✓" : "○"; };
        checkRows[key](false);
      };
      addRow("quiz", "Comprehension check");
      addRow("rec", "Spoken summary recorded");
      wrap.appendChild(checklist);
      checkRows.quiz(quizDone());
      checkRows.rec(summaryDone(partId));
      window.addEventListener("fde-quiz-done", function (e) {
        if (e && e.detail && e.detail.page !== location.pathname) return;
        checkRows.quiz(true);
        // The summary came first: finish the day now instead of asking for another click.
        if (box.value.trim().length >= minChars) runComplete();
      });
    }

    var box = el("textarea", "ds-box");
    box.placeholder = SR ? "Press Record and speak — your words land here to edit before saving." : "Speech capture isn't supported here. Type your summary.";
    var controls = el("div", "ds-controls");
    var recBtn = el("button", "ds-btn ds-rec", SR ? "🎙 Record" : "🎙 Not supported");
    recBtn.type = "button"; if (!SR) recBtn.disabled = true;
    var saveBtn = el("button", "ds-btn ds-save", nextSameDay ? "Save part note" : "Complete day ▸");
    saveBtn.type = "button"; saveBtn.disabled = true;
    var status = el("span", "ds-status");
    controls.appendChild(recBtn); controls.appendChild(saveBtn); controls.appendChild(status);
    var revisit = el("div", "ds-revisit"); revisit.style.display = "none";
    wrap.appendChild(box); wrap.appendChild(controls); wrap.appendChild(revisit);
    col.appendChild(wrap);

    var minChars = nextSameDay ? 8 : MIN_CHARS;
    function refresh() {
      var n = box.value.trim().length;
      saveBtn.disabled = n < minChars;
      if (!nextSameDay && n > 0 && n < minChars) status.textContent = "Keep going — aim for 90-120s (" + n + "/" + minChars + " chars).";
      else if (!listening) status.textContent = "";
    }

    var rec = null, listening = false, base = "";
    if (SR) {
      rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = "en-US";
      rec.onresult = function (e) {
        var fin = "", interim = "";
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var t = e.results[i][0].transcript;
          if (e.results[i].isFinal) fin += t; else interim += t;
        }
        if (fin) base = (base + " " + fin).trim();
        box.value = (base + " " + interim).trim();
        refresh();
      };
      rec.onend = function () { if (listening) { try { rec.start(); } catch (e) {} } };
      rec.onerror = function (ev) {
        if (ev && (ev.error === "not-allowed" || ev.error === "service-not-allowed")) {
          listening = false; recBtn.classList.remove("is-rec"); recBtn.textContent = "🎙 Record";
          status.textContent = "Mic blocked — type instead."; box.focus();
        }
      };
      recBtn.addEventListener("click", function () {
        if (listening) { listening = false; recBtn.classList.remove("is-rec"); recBtn.textContent = "🎙 Record"; status.textContent = ""; try { rec.stop(); } catch (e) {} refresh(); return; }
        base = box.value.trim(); listening = true; recBtn.classList.add("is-rec"); recBtn.textContent = "⏹ Stop"; status.textContent = "Listening…";
        try { rec.start(); } catch (e) {}
      });
    }
    box.addEventListener("input", refresh);

    // Runs from the button or from fde-quiz-done; the flag stops a second grading.
    var daycompleting = false;
    function runComplete() {
      if (daycompleting) return;
      var text = box.value.trim();
      if (text.length < minChars) return;
      // Leave the button live: fde-quiz-done runs this again.
      if (!quizDone()) {
        checkRows.rec && checkRows.rec(summaryDone(partId));
        status.textContent = "One more step — finish the Comprehension check (right) and the day completes automatically.";
        return;
      }
      daycompleting = true;
      if (listening) { listening = false; try { rec.stop(); } catch (e) {} recBtn.classList.remove("is-rec"); recBtn.textContent = "🎙 Record"; }
      var id = ident();
      var code = (id && id.code) || "anon";
      try {
        localStorage.setItem("fde_summary_" + code + "_" + partId,
          JSON.stringify({ day: day, part: partId, text: text, at: new Date().toISOString() }));
      } catch (e) {}
      if (checkRows.rec) checkRows.rec(true);

      saveBtn.disabled = true; recBtn.disabled = true; status.textContent = "Grading your summary…";
      fetch(WORKER + "/concept-check", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code, day: day, concepts: concepts, text: text }),
      }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (window.FDE_PROGRESS) window.FDE_PROGRESS.markCompleted(day);
        wrap.classList.add("is-done");
        status.textContent = "✓ Day complete.";
        var toRevisit = (d && (d.revisit || d.weak)) || [];
        revisit.innerHTML = "";
        if (toRevisit.length) {
          revisit.appendChild(el("div", "ds-revisit-k", "Worth a revisit before you move on:"));
          var ul = el("ul");
          toRevisit.forEach(function (c) { ul.appendChild(el("li", null, pretty(c))); });
          revisit.appendChild(ul);
          if (d && d.note) revisit.appendChild(el("p", "ds-note", d.note));
        } else {
          revisit.appendChild(el("div", "ds-revisit-k", "Solid — your summary covered the day's concepts. 👏"));
        }
        if (nextHref) {
          var a = el("a", "ds-next", nextHref.indexOf("index.html") >= 0 ? "Back to Program ▸" : (nextLabel || "Next day ▸"));
          a.setAttribute("href", nextHref); revisit.appendChild(a);
        }
        revisit.style.display = "";
      }).catch(function () {
        if (window.FDE_PROGRESS) window.FDE_PROGRESS.markCompleted(day);
        wrap.classList.add("is-done"); status.textContent = "✓ Day complete (grading unavailable).";
        if (nextHref) { revisit.innerHTML = ""; var a = el("a", "ds-next", nextLabel || "Next ▸"); a.setAttribute("href", nextHref); revisit.appendChild(a); revisit.style.display = ""; }
      });
    }
    saveBtn.addEventListener("click", runComplete);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
