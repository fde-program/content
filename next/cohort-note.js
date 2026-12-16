/* cohort-note.js: a note on a lesson that only one cohort sees.
   Charles, Dec 16, for cohort 2480's holiday weeks: "for this group only (2480) they should see something that mentions that to them".
   Each note is <aside class="cohort-note" data-cohort-note="2480" hidden> in the page, so signed-out visitors, other
   cohorts and pages without JavaScript never see it.
   The same guard as class-link.js: signed in (saved identity or session) -> one GET /me/class-link, whose answer carries
   the learner's own cohort name (link.cohort), picked by the backend from the login. The note shows only when that name
   contains the note's cohort number as a whole word. UNVERIFIED: that answer has a cohort only when the cohort has a
   class link saved, and the cohort name's format was not checked. Nothing here writes anything. */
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
    return String((body && body.ok && body.link && body.link.cohort) || "").slice(0, 40);
  }
  async function start() {
    var list = notes();
    if (!list.length) return;
    var c = await cohort();
    if (!c) return;
    list.forEach(function (n) { if (matches(c, n.getAttribute("data-cohort-note"))) n.hidden = false; });
  }
  root.FDE_COHORT_NOTE = { _test: { matches: matches } };
  if (D) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
