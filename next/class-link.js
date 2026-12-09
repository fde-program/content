/* class-link.js: "Join class on Zoom" beside "Ask about this week" on the curriculum page (draft 3, Dec 9 reviews), for the signed-in learner's own cohort.
   Charles, Dec 7: each batch has its own class Zoom link, kept with the cohort in the backend and set by a trainer
   (trainer desk, "Dates, holidays and Zoom"). He added: "Have a guard that the button only renders when they're logged
   in as a user with an assigned batch".
   - Signed out (no saved identity or session): nothing is fetched and nothing is drawn, not even a placeholder.
   - Signed in: GET /me/class-link (fde-backend PR 46). The backend picks the cohort from the login itself and answers
     link:null for no cohort, no link or a trainer; then nothing is drawn either.
   - The link is checked again here (https, zoom.us) before it becomes a link, and opens in a new tab.
   - No link is ever written in this repository: it lives only in the backend's cohort record. */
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
  function zoomOk(v) {
    var s = String(v == null ? "" : v);
    if (!s || s.length > 500) return false;
    var u;
    try { u = new URL(s); } catch (e) { return false; }
    var h = u.hostname.toLowerCase();
    return u.protocol === "https:" && !u.username && !u.password && !u.port && (h === "zoom.us" || /\.zoom\.us$/.test(h));
  }

  // The backend's answer -> { url, cohort } to draw, or null to draw nothing.
  function pick(body) {
    var l = body && body.ok && body.link;
    if (!l || !zoomOk(l.url)) return null;
    return { url: String(l.url), cohort: String(l.cohort || "").slice(0, 40) };
  }

  // One fetch, no retry: a stale session just means no button this time (a forced refresh
  // would sign an email-link learner out, assets/js/auth.js ensureSession).
  async function load() {
    if (!run() || !signedIn() || typeof root.fetch !== "function") return null;
    var t = await token();
    if (!t) return null;
    var res, body = null;
    try { res = await root.fetch(run() + "/me/class-link", { headers: { authorization: "Bearer " + t }, cache: "no-store" }); } catch (e) { return null; }
    if (!res.ok) return null;
    try { body = await res.json(); } catch (e) { return null; }
    return pick(body);
  }

  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6.5" width="13" height="11" rx="2.5"/><path d="m15.5 10.5 6-3.5v10l-6-3.5z"/></svg>';

  // Zoom's own camera mark, white on Zoom blue, so learners spot it at a glance (Charles, Dec 9 review of PR 202).
  var ZOOM = '<svg class="zoom-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle class="zm-bg" cx="12" cy="12" r="12"/><path class="zm-fg" d="M5.5 9c0-.6.5-1.1 1.1-1.1h6.6c1 0 1.9.9 1.9 1.9v5.1c0 .6-.5 1.1-1.1 1.1H7.4c-1 0-1.9-.9-1.9-1.9V9zm10.3 1.8 2.8-2c.3-.2.7 0 .7.4v6.3c0 .4-.4.6-.7.4l-2.8-2v-3.1z"/></svg>';

  // Draft 3, after Charles's second Dec 9 review of PR 202: the link is a "Join class on Zoom" button beside
  // "Ask about this week" on the curriculum page (hub.js leaves a .wk-zoom slot in each week's header). Without
  // those slots it is the bar pill with words, so the link never goes missing.
  function draw(link) {
    if (!link) return null;
    var label = "Join class on Zoom" + (link.cohort ? ", " + link.cohort : "") + " (opens a new tab)";
    function make(cls) {
      var a = D.createElement("a");
      a.href = link.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.setAttribute("aria-label", label);
      a.className = cls;
      return a;
    }
    var slots = Array.prototype.slice.call(D.querySelectorAll(".wk-zoom"));
    if (slots.length) {
      if (slots.some(function (n) { return n.querySelector(".wk-zoombtn"); })) return null;
      var first = null;
      slots.forEach(function (slot) {
        var a = make("btn btn-quiet wk-zoombtn");
        a.innerHTML = ZOOM + '<span class="lbl">Join class on Zoom</span>';
        slot.appendChild(a);
        slot.hidden = false;
        first = first || a;
      });
      return first;
    }
    var bar = D.querySelector(".topbar-in");
    if (!bar || bar.querySelector(".class-link")) return null;
    var b = make("class-link");
    b.title = link.cohort ? link.cohort + " class on Zoom" : "Class on Zoom";
    b.innerHTML = ICON + '<span class="lbl">Join class</span>';
    var before = bar.querySelector(".search-btn") || bar.querySelector(".theme-toggle");
    bar.insertBefore(b, before || null);
    return b;
  }

  async function start() { draw(await load()); }

  root.FDE_CLASS_LINK = { _test: { zoomOk: zoomOk, pick: pick, draw: draw, load: load, signedIn: signedIn } };
  if (D && !root.FDE_CLASS_LINK_NO_AUTO) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
