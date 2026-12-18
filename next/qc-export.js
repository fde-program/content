/* qc-export.js: the "Export this week" button a QC auditor's login sees on a lesson page (owner, Dec 18: "They
   might benefit from like a button to extract the week's content, right? That would specifically show up for them
   where they could extract everything that's covered this week", and "Let's make their week report to extract be a
   MD output too"). Loaded by open-weeks.js only for a login whose role is "qc"; learners and trainers never load it.
   The export is built in the browser from the week's five published lesson pages by qc-export-core.js, which
   leaves out client specifics, answers and anything interactive. Nothing is sent to the server. */
(function () {
  "use strict";
  var core = window.FDE_QC_EXPORT;
  function isQC() { try { var i = JSON.parse(localStorage.getItem("fde_identity") || "null"); return !!(i && i.role === "qc"); } catch (e) { return false; } }
  var m = /(?:^|\/)w(\d{2})d([1-5])\.html$/.exec(location.pathname || "");
  if (!core || !m || !isQC()) return;
  var week = +m[1];
  if (typeof window.FDE_weekOpen === "function" && !window.FDE_weekOpen(week)) return;
  var lede = document.getElementById("lede");
  if (!lede || document.getElementById("qc-export")) return;

  var wrap = document.createElement("p");
  wrap.className = "qc-export";
  wrap.id = "qc-export";
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-outline";
  btn.textContent = "Export this week (.md)";
  var note = document.createElement("span");
  note.className = "qc-export-note";
  note.setAttribute("role", "status");
  note.setAttribute("aria-live", "polite");
  wrap.appendChild(btn);
  wrap.appendChild(document.createTextNode(" "));
  wrap.appendChild(note);
  lede.appendChild(wrap);

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function loadScript(src, ready) {
    return new Promise(function (res) {
      if (ready()) { res(); return; }
      var s = document.createElement("script");
      s.src = src; s.onload = function () { res(); }; s.onerror = function () { res(); };
      document.head.appendChild(s);
    });
  }
  function page(d) {
    return fetch("w" + pad(week) + "d" + d + ".html", { credentials: "same-origin" }).then(function (r) {
      if (!r.ok) throw new Error("Day " + d + " didn't load");
      return r.text();
    }).then(function (html) { return { day: d, html: html }; });
  }

  btn.addEventListener("click", function () {
    btn.disabled = true;
    note.textContent = "Building the week\u2019s file\u2026";
    Promise.all([
      loadScript("client-delivery-data.js", function () { return !!window.CLIENT; }),
      loadScript("client-lead-data.js", function () { return !!window.CLIENT_LEAD; })
    ]).then(function () {
      return Promise.all([1, 2, 3, 4, 5].map(page));
    }).then(function (days) {
      var now = new Date();
      var date = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
      var r = core.weekToMarkdown(days, { week: week, weekTitle: (window.LESSON && window.LESSON.weekTitle) || "", date: date, data: window });
      var name = "fde-program-week-" + week + "-lessons.md";
      var url = URL.createObjectURL(new Blob([r.md], { type: "text/markdown;charset=utf-8" }));
      var a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.parentNode.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      note.textContent = "Saved " + name + ". Client names, people and ids are left out.";
    }).catch(function (e) {
      note.textContent = "The export didn\u2019t finish: " + ((e && e.message) || "try again") + ".";
    }).then(function () { btn.disabled = false; });
  });
})();
