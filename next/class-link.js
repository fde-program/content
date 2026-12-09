/* class-link.js: "Join class on Zoom" in the avatar menu (draft 3; the top bar before it), for the signed-in learner's own cohort.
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

  // Draft 3 (Charles, Dec 9): the link is a row in the avatar menu (learner.js), before Send feedback, and no longer a
  // button in the top bar. Without the avatar menu on the page it falls back to the bar, so the link never goes missing.
  function draw(link) {
    if (!link) return null;
    var menu = D.querySelector("#av-menu");
    var bar = D.querySelector(".topbar-in");
    if ((menu && menu.querySelector(".av-zoom")) || (bar && bar.querySelector(".class-link"))) return null;
    var a = D.createElement("a");
    a.href = link.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", "Join class on Zoom" + (link.cohort ? ", " + link.cohort : "") + " (opens a new tab)");
    if (menu) {
      a.className = "nm-item av-zoom";
      var b = D.createElement("b"); b.textContent = "Join class on Zoom";
      var d = D.createElement("span"); d.className = "d"; d.textContent = link.cohort ? link.cohort + " class link" : "Your cohort's class link";
      a.appendChild(b); a.appendChild(d);
      menu.insertBefore(a, menu.querySelector(".av-fb") || menu.querySelector(".av-out"));
      return a;
    }
    if (!bar) return null;
    a.className = "class-link";
    a.title = link.cohort ? link.cohort + " class on Zoom" : "Class on Zoom";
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
