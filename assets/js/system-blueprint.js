/* Every answer and feedback line is written in the page's HTML; this file never adds curriculum claims. Without
   JavaScript the <details> still show each drill's path. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FDESystemBlueprint = api;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { api.init(document); });
    } else {
      api.init(document);
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function evaluateDrill(fieldset) {
    if (!fieldset) return { state: "empty", message: "Pick an option first." };
    var options = fieldset.querySelectorAll ? fieldset.querySelectorAll("input[type=radio]") : [];
    var checked = null;
    for (var i = 0; i < options.length; i += 1) {
      if (options[i].checked) { checked = options[i]; break; }
    }
    if (!checked) {
      return { state: "empty", message: "Pick an option first." };
    }
    if (checked.getAttribute("data-correct") === "1") {
      var confirmed = fieldset.getAttribute("data-feedback") || "Correct.";
      return { state: "correct", message: "Correct: " + confirmed };
    }
    var why = checked.getAttribute("data-why") || "that is not where the evidence points first.";
    return { state: "wrong", message: "Not the first look: " + why };
  }

  function scoreboard(section) {
    if (!section || !section.querySelectorAll) return { solved: 0, total: 0 };
    var drills = section.querySelectorAll("fieldset[data-drill]");
    var solved = 0;
    for (var i = 0; i < drills.length; i += 1) {
      if (drills[i].getAttribute("data-solved") === "1") solved += 1;
    }
    return { solved: solved, total: drills.length };
  }

  function updateScore(doc, sectionId) {
    var section = doc.getElementById(sectionId);
    if (!section) return;
    var out = section.querySelector("[data-score]");
    if (!out) return;
    var tally = scoreboard(section);
    out.textContent = tally.solved + " of " + tally.total + " worked through";
  }

  function wireDrill(doc, fieldset) {
    var button = fieldset.querySelector("button[data-check]");
    var status = fieldset.querySelector("[data-status]");
    if (!button || !status) return;
    button.addEventListener("click", function () {
      var result = evaluateDrill(fieldset);
      status.textContent = result.message;
      status.className = "sb-status" + (result.state === "correct" ? " is-correct" : "");
      if (result.state === "correct") {
        fieldset.setAttribute("data-solved", "1");
        var reveal = fieldset.querySelector("details");
        if (reveal) reveal.open = true;
        var section = fieldset.closest ? fieldset.closest("section[id]") : null;
        if (section) updateScore(doc, section.id);
      }
    });
  }

  /* The anchor's own jump runs after this handler and resets focus, so the focus move waits for it. */
  function focusSummary(target) {
    var summary = target.querySelector ? target.querySelector("summary") : null;
    if (summary && summary.focus) summary.focus();
  }
  function wireStrip(doc) {
    var stops = doc.querySelectorAll("a[data-week-stop]");
    for (var i = 0; i < stops.length; i += 1) {
      (function (stop) {
        stop.addEventListener("click", function () {
          var id = (stop.getAttribute("href") || "").slice(1);
          var target = id ? doc.getElementById(id) : null;
          if (!target) return;
          target.open = true;
          var view = doc.defaultView;
          if (view && typeof view.requestAnimationFrame === "function") {
            view.requestAnimationFrame(function () { focusSummary(target); });
          } else {
            focusSummary(target);
          }
        });
      })(stops[i]);
    }
  }

  function markEnhanced(doc) {
    var html = doc.documentElement;
    if (html && html.classList) html.classList.add("sb-js");
  }

  function init(doc) {
    if (!doc || !doc.querySelectorAll) return;
    markEnhanced(doc);
    var drills = doc.querySelectorAll("fieldset[data-drill]");
    for (var i = 0; i < drills.length; i += 1) wireDrill(doc, drills[i]);
    wireStrip(doc);
  }

  return {
    evaluateDrill: evaluateDrill,
    scoreboard: scoreboard,
    updateScore: updateScore,
    init: init
  };
});
