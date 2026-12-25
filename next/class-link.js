/* GET /me/class-link answers { ok, cohort, link: { url, cohort } | null } for the learner's own cohort. Signed out,
   nothing is fetched or drawn. The link is checked again here (https, zoom.us). This repository is public: never
   write a class link in it. */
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

  function pick(body) {
    var l = body && body.ok && body.link;
    if (!l || !zoomOk(l.url)) return null;
    return { url: String(l.url), cohort: String(l.cohort || "").slice(0, 40) };
  }

  // One fetch, no retry: a forced refresh would sign an email learner out (ensureSession).
  async function load() {
    if (!run() || !signedIn() || typeof root.fetch !== "function") return null;
    var t = await token();
    if (!t) return null;
    var res, body = null;
    try { res = await root.fetch(run() + "/me/class-link", { headers: { authorization: "Bearer " + t }, cache: "no-store" }); } catch (e) { return null; }
    if (!res.ok) return null;
    try { body = await res.json(); } catch (e) { return null; }
    tellCohort(body);
    return pick(body);
  }
  // The top bar's Client menu (topnav.js) shows this cohort's next due date. The cohort comes with or without a link.
  function tellCohort(body) {
    var c = body && body.ok && (body.cohort || (body.link && body.link.cohort));
    if (!c) return;
    root.FDE_COHORT = String(c).slice(0, 40);
    try { D.dispatchEvent(new root.CustomEvent("fde-cohort")); } catch (e) { /* no page */ }
  }

  var ZOOM = '<svg class="zoom-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle class="zm-bg" cx="12" cy="12" r="12"/><path class="zm-fg" d="M5.5 9c0-.6.5-1.1 1.1-1.1h6.6c1 0 1.9.9 1.9 1.9v5.1c0 .6-.5 1.1-1.1 1.1H7.4c-1 0-1.9-.9-1.9-1.9V9zm10.3 1.8 2.8-2c.3-.2.7 0 .7.4v6.3c0 .4-.4.6-.7.4l-2.8-2v-3.1z"/></svg>';

  // Right after the logo, the same spot on every learner page (shell.js loads this file; never on the trainer desk).
  function draw(link) {
    var bar = link && D.querySelector(".topbar-in"), brand = bar && bar.querySelector(".brand");
    if (!brand || bar.querySelector(".class-link")) return null;
    var a = D.createElement("a");
    a.className = "class-link";
    a.href = link.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.title = "Class on Zoom" + (link.cohort ? ", " + link.cohort : "");
    a.setAttribute("aria-label", "Join class on Zoom" + (link.cohort ? ", " + link.cohort : "") + " (opens a new tab)");
    a.innerHTML = ZOOM + '<span class="lbl">Join class</span>';
    bar.insertBefore(a, bar.children[Array.prototype.indexOf.call(bar.children, brand) + 1] || null);
    bar.classList.add("has-class");
    return a;
  }

  async function start() { draw(await load()); }

  root.FDE_CLASS_LINK = { _test: { zoomOk: zoomOk, pick: pick, draw: draw, load: load, signedIn: signedIn } };
  if (D && !root.FDE_CLASS_LINK_NO_AUTO) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
