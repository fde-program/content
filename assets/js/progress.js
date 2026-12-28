// The service's record is the source of truth. localStorage draws the page at once and holds writes made offline.
// The two merge by none < started < completed and never downgrade.
window.FDE_PROGRESS = (function () {
  "use strict";

  var WORKER = (window.FDE_RUN_URL || "https://fde-backend.jestercharles.workers.dev");
  // Only days with reading pages; the calendar follows this order.
  var ORDER = ["w01d1", "w01d2", "w01d3", "w01d4", "w01d5", "w02d1", "w02d2", "w02d3", "w02d4", "w02d5", "w03d1", "w03d2", "w03d3", "w03d4", "w03d5", "w04d1", "w04d2", "w04d3", "w04d4", "w04d5", "w05d1", "w05d2", "w05d3", "w05d4", "w05d5", "w06d1", "w06d2", "w06d3", "w06d4", "w06d5", "w07d1", "w07d2", "w07d3", "w07d4", "w07d5", "w08d1", "w08d2", "w08d3", "w08d4", "w08d5", "w09d1", "w09d2", "w09d3", "w09d4", "w09d5", "w10d1", "w10d2", "w10d3", "w10d4", "w10d5"];
  var RANK = { none: 0, started: 1, completed: 2 };

  function code() {
    // A QC auditor's login is view-only and never counted as a learner: its progress stays in this browser.
    try { var id = JSON.parse(localStorage.getItem("fde_identity") || "null"); return (id && id.role !== "qc" && id.code) || ""; }
    catch (e) { return ""; }
  }
  function cacheKey() { var c = code(); return "fde_progress" + (c ? "_" + c : ""); }
  function read() {
    try { return JSON.parse(localStorage.getItem(cacheKey()) || "{}") || {}; }
    catch (e) { return {}; }
  }
  function write(p) {
    try { localStorage.setItem(cacheKey(), JSON.stringify(p)); } catch (e) { /* no-op */ }
  }
  function higher(a, b) { return (RANK[b] || 0) > (RANK[a] || 0) ? b : (a || "none"); }

  function status(day) { return read()[day] || "none"; }

  // Marks only this day, never the days skipped, and never downgrades.
  function set(day, st) {
    var p = read();
    var next = higher(p[day], st);
    if (next === p[day]) { push(day, next); return; }
    p[day] = next; write(p); push(day, next);
  }
  function markStarted(day) { set(day, "started"); }
  function markCompleted(day) { set(day, "completed"); }

  function push(day, st, attempt) {
    var c = code(); if (!c || !WORKER) return;
    attempt = attempt || 0;
    try {
      fetch(WORKER + "/uprog", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: c, day: day, status: st }), keepalive: true,
      }).then(function (r) {
        // Retry once, then warn. The browser copy still holds it and sync() sends it on the next load.
        if (!r || !r.ok) throw new Error("uprog " + (r && r.status));
      }).catch(function (e) {
        if (attempt < 1) { setTimeout(function () { push(day, st, attempt + 1); }, 1500); }
        else { try { console.warn("[FDE] progress push failed for", day, st, "— cached, will heal on next load:", e && e.message); } catch (x) {} }
      });
    } catch (e) { /* offline — cache holds it; reconcile on next load */ }
  }

  function sync() {
    var c = code(); if (!c || !WORKER) return;
    // The code goes in the body, never the URL (URLs end up in logs and history).
    fetch(WORKER + "/uprog/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: c })
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.ok) return;
        // A newer reset epoch means the server was cleared on purpose: drop this browser's copy once, so it can't
        // refill it.
        try {
          var ep = String(d.resetEpoch || "0");
          if (ep !== "0" && ep !== (localStorage.getItem("fde_reset_epoch") || "0")) {
            Object.keys(localStorage).filter(function (k) { return /^fde_(progress|summary)_/.test(k); })
              .forEach(function (k) { localStorage.removeItem(k); });
            localStorage.setItem("fde_reset_epoch", ep);
            try { window.dispatchEvent(new CustomEvent("fde-progress-sync")); } catch (e) {}
            return;
          }
        } catch (e) { /* no-op */ }
        var server = d.progress || {};
        var local = read();
        var merged = {}, changedLocal = false, changedServer = false;
        var days = {}; Object.keys(server).forEach(function (k) { days[k] = 1; }); Object.keys(local).forEach(function (k) { days[k] = 1; });
        Object.keys(days).forEach(function (day) {
          merged[day] = higher(server[day], local[day]);
          if (merged[day] !== (local[day] || undefined)) changedLocal = true;
          if (merged[day] !== (server[day] || undefined)) changedServer = true;
        });
        if (changedLocal) write(merged);
        // Send up progress only this browser has, such as a day finished offline.
        if (changedServer) {
          try {
            fetch(WORKER + "/uprog", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ code: c, progress: merged }),
            }).catch(function () {});
          } catch (e) { /* no-op */ }
        }
        try { window.dispatchEvent(new CustomEvent("fde-progress-sync")); } catch (e) {}
      })
      .catch(function () { /* offline — cache stands */ });
  }

  function autoTrack() {
    var m = document.querySelector('meta[name="fde-day"]');
    if (m && m.getAttribute("content")) markStarted(m.getAttribute("content"));
    sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoTrack);
  else autoTrack();

  return { ORDER: ORDER, read: read, status: status, markStarted: markStarted, markCompleted: markCompleted, sync: sync };
})();
