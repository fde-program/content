/* The pick is shared with assets/js/cloud-path.js (same localStorage key). ?cloud= picks for this visit only.
   Without JavaScript both panes show. */
(function () {
  "use strict";
  var KEY = "fde_cloud_path", NAMES = { aws: "AWS", gcp: "Google Cloud", both: "Both" };
  function read() {
    var q = new URLSearchParams(location.search).get("cloud");
    if (q && NAMES[q]) return q;
    try { var v = localStorage.getItem(KEY); if (NAMES[v]) return v; } catch (e) {}
    return "aws";
  }
  var pick = read();
  var groups = Array.prototype.slice.call(document.querySelectorAll(".cloudpath"));
  function apply() {
    groups.forEach(function (g) {
      g.querySelectorAll(".cloud-pane").forEach(function (p) { p.hidden = pick !== "both" && p.getAttribute("data-cloud") !== pick; });
      g.querySelectorAll("[data-cloud-pick]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-cloud-pick") === pick)); });
    });
  }
  groups.forEach(function (g, n) {
    var bar = document.createElement("div");
    bar.className = "cloud-switch";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Your cloud");
    bar.innerHTML = '<span class="cloud-switch-l" aria-hidden="true">Your cloud</span>' + ["aws", "gcp", "both"].map(function (k) {
      return '<button type="button" class="chip" data-cloud-pick="' + k + '" aria-pressed="false">' + NAMES[k] + "</button>";
    }).join("");
    g.insertBefore(bar, g.firstChild);
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-cloud-pick]");
      if (!b) return;
      pick = b.getAttribute("data-cloud-pick");
      try { localStorage.setItem(KEY, pick); } catch (er) {}
      apply();
      document.dispatchEvent(new CustomEvent("fde-cloud-path-change", { detail: { path: pick } }));
    });
  });
  apply();
})();
