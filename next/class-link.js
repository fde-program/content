/* class-link.js: "Join class on Zoom" as a Zoom icon next to the avatar (draft 3, Dec 9 review), for the signed-in learner's own cohort.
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
  var ZOOM = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M4 8.2C4 7.5 4.5 7 5.2 7h7.6c1.2 0 2.2 1 2.2 2.2v5.6c0 .7-.5 1.2-1.2 1.2H6.2C5 16 4 15 4 13.8V8.2zm12 2.1 3.2-2.3c.4-.3.8 0 .8.4v7.2c0 .5-.4.7-.8.4L16 13.7v-3.4z"/></svg>';

  // Draft 3, after Charles's Dec 9 review of PR 202: the link is a round Zoom icon in the top bar, right next to the
  // avatar, so it is one click and the avatar menu stays short. Without the avatar on the page it is the bar pill
  // with words instead, so the link never goes missing.
  function draw(link) {
    if (!link) return null;
    var bar = D.querySelector(".topbar-in");
    if (!bar || bar.querySelector(".class-link")) return null;
    var a = D.createElement("a");
    a.href = link.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", "Join class on Zoom" + (link.cohort ? ", " + link.cohort : "") + " (opens a new tab)");
    a.title = link.cohort ? "Join " + link.cohort + " class on Zoom" : "Join class on Zoom";
    var badge = bar.querySelector(".id-badge");
    if (badge) {
      a.className = "class-link class-zoom";
      a.innerHTML = ZOOM;
      bar.insertBefore(a, badge);
      return a;
    }
    a.className = "class-link";
    a.innerHTML = ICON + '<span class="lbl">Join class</span>';
    var before = bar.querySelector(".search-btn") || bar.querySelector(".theme-toggle");
    bar.insertBefore(a, before || null);
    return a;
  }

  async function start() { draw(await load()); }

  root.FDE_CLASS_LINK = { _test: { zoomOk: zoomOk, pick: pick, draw: draw, load: load, signedIn: signedIn } };
  if (D && !root.FDE_CLASS_LINK_NO_AUTO) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
