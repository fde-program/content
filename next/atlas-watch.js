/* atlas-watch.js: the "Watch this first" row at the top of the Mindset atlas (next/atlas.html #at-videos).
   The page itself carries one card, the public talk, so a signed-out visitor still gets it. A signed-in learner may
   be offered more: GET /me/watch-first answers { ok: true, videos: [{ title, by, url }] } and this file draws up to
   three cards in all, in the order the service sends them. Nothing is stored and nothing is sent.
   A link is only drawn when it is https and its host is one of the video hosts below, so a reply can never point a
   learner at an address of its own choosing. Everything is built with text nodes.
   No card gets a button to mark it seen: nothing on this site keeps that. */
(function (root) {
  "use strict";
  var D = root.document;
  var MOST = 3;
  // Hosts a video may come from. A host is this name or a name under it.
  var HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "zoom.us", "drive.google.com", "loom.com"];
  var NS = "http://www.w3.org/2000/svg";

  function el(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  function signedIn() { try { var me = JSON.parse(root.localStorage.getItem("fde_identity") || "null"); return !!(me && me.code); } catch (e) { return false; } }
  async function token() {
    if (typeof root.FDE_ensureSession === "function") return root.FDE_ensureSession(false);
    try { return root.localStorage.getItem("fde_session") || ""; } catch (e) { return ""; }
  }
  function allowed(url) {
    var u;
    try { u = new root.URL(String(url)); } catch (e) { return ""; }
    if (u.protocol !== "https:") return "";
    var host = u.hostname.toLowerCase();
    return HOSTS.some(function (h) { return host === h || host.slice(-(h.length + 1)) === "." + h; }) ? u.href : "";
  }
  // One card a video the service sent, with a title and a line saying who it is from.
  function card(v) {
    var href = allowed(v && v.url), title = String((v && v.title) || "").trim().slice(0, 80), by = String((v && v.by) || "").trim().slice(0, 60);
    if (!href || !title) return null;
    var a = el("a", "at-video"), mark = D.createElementNS(NS, "svg"), path = D.createElementNS(NS, "path"), box = el("span");
    mark.setAttribute("viewBox", "0 0 24 24"); mark.setAttribute("aria-hidden", "true"); mark.setAttribute("focusable", "false");
    path.setAttribute("d", "M8 5v14l11-7z");
    mark.appendChild(path);
    box.appendChild(el("b", null, title));
    if (by) box.appendChild(el("span", "at-meta", by));
    a.setAttribute("href", href); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener");
    a.appendChild(mark); a.appendChild(box);
    return a;
  }
  function draw(list) {
    var row = D.getElementById("at-videos"), head = D.getElementById("at-watch-h");
    if (!row || !head) return 0;
    var room = MOST - row.querySelectorAll(".at-video").length, added = 0;
    var pub = row.querySelector(".at-video");        // the public talk stays last, as drawn
    list.forEach(function (v) {
      if (added >= room) return;
      var a = card(v);
      if (!a) return;
      row.insertBefore(a, pub);
      added++;
    });
    if (added) head.textContent = "Watch these first";
    return added;
  }

  async function boot() {
    if (!D.getElementById("at-videos") || !signedIn() || !run() || typeof root.fetch !== "function") return;
    var t = await token();
    if (!t) return;
    var res, body;
    try { res = await root.fetch(run() + "/me/watch-first", { headers: { authorization: "Bearer " + t } }); } catch (e) { return; }
    try { body = await res.json(); } catch (e) { body = null; }
    if (!res.ok || !body || !body.ok || !Array.isArray(body.videos)) return;
    draw(body.videos);
  }

  root.FDE_ATLAS_WATCH = { boot: boot, _test: { allowed: allowed, card: card, draw: draw, HOSTS: HOSTS, MOST: MOST } };
  if (D && D.getElementById && D.getElementById("at-videos")) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof window !== "undefined" ? window : this);
