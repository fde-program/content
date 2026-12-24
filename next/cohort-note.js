/* A note only one cohort sees: <aside class="cohort-note" data-cohort-note="2480" hidden>. GET /me/class-link
   answers with the learner's own cohort at the top level; an older answer has it only in link.cohort. Signed out or
   on any error nothing shows. */
(function (root) {
  "use strict";
  var D = root.document;

  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function signedIn() {
    try { return !!(root.localStorage.getItem("fde_identity") || root.localStorage.getItem("fde_session")); } catch (e) { return false; }
  }
  async function token() {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(false);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  function notes() { return D ? Array.prototype.slice.call(D.querySelectorAll("[data-cohort-note]")) : []; }
  // the cohort name contains the note's cohort as a whole word: "2480" and "Cohort 2480" match, "24801" doesn't
  function matches(cohort, want) {
    var c = String(cohort || ""), w = String(want || "").trim();
    return !!w && /^[0-9A-Za-z-]{1,20}$/.test(w) && new RegExp("(^|[^0-9A-Za-z])" + w + "([^0-9A-Za-z]|$)").test(c);
  }
  async function cohort() {
    if (!run() || !signedIn() || typeof root.fetch !== "function") return "";
    var t = await token();
    if (!t) return "";
    var res, body = null;
    try { res = await root.fetch(run() + "/me/class-link", { headers: { authorization: "Bearer " + t }, cache: "no-store" }); } catch (e) { return ""; }
    if (!res.ok) return "";
    try { body = await res.json(); } catch (e) { return ""; }
    return String((body && body.ok && (body.cohort || (body.link && body.link.cohort))) || "").slice(0, 40);
  }
  async function start() {
    var list = notes();
    if (!list.length) return;
    var c = await cohort();
    if (!c) return;
    list.forEach(function (n) { if (matches(c, n.getAttribute("data-cohort-note"))) n.hidden = false; });
  }
  root.FDE_COHORT_NOTE = { _test: { matches: matches, cohort: cohort, start: start } };
  if (D) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
