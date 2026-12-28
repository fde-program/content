/* learner-preview.js: the trainer's read-only "view as learner" on the client page and Your progress.
   Charles, Dec 18: "let's definitely do a read-only view for sure. That way I can just see what they visually see.
   But I can't like truly interact."

   It does nothing unless the address has ?preview=<the learner's 32-character id>. The trainer desk's
   "View as learner" link opens it. This file loads before every other script on the page, then:

   1. Reads the trainer's own session once, and fetches one answer from the backend:
        GET /trainer/learner/preview?id=<id>   (fde-backend src/learner-preview.js)
      The server checks that the session is the learner's trainer (or an owner) and logs one audit line per view.
   2. Answers the page's own backend calls from that one answer, as the learner's browser would get them:
        GET /leads/state, /leads/unread, /me/codex-review, /me/progress, /me/report
      Every other call to the backend, and any call that isn't a GET, gets 409 { ok:false, error:"preview" } and
      never leaves the browser. Calls to anything but the backend (the page's own files) go through as usual.
   3. Keeps this tab's saved browser storage apart: the page reads a learner identity with no access code, and any
      write the page makes stays in memory and is gone when the tab closes. The trainer's own sign-in, theme and
      lesson progress in this browser are left as they were.
   4. Turns off every button, field and tab on the page, and shows a bar that says whose view it is.

   Lead chat and email text never reaches this page: the server sends each message without its words (counts
   only, Charles Dec 7), and this script shows "Hidden in preview" in their place. */
(function (root) {
  "use strict";
  var m = /[?&]preview=([0-9a-f]{32})(?:&|#|$)/.exec(String((root.location && root.location.search) || ""));
  if (!m) return;
  var ID = m[1];
  var D = root.document;
  var HIDDEN = "Hidden in preview";
  var BLOCKED = { ok: false, error: "preview" };

  /* ---- 1. the trainer's own session, read once before the storage is kept apart ---- */
  var LS = null;
  try { LS = root.localStorage; } catch (e) { LS = null; }
  var proto = root.Storage && root.Storage.prototype;
  var realGet = proto && proto.getItem;
  var TOKEN = "";
  try { TOKEN = (LS && realGet ? realGet.call(LS, "fde_session") : "") || ""; } catch (e) { TOKEN = ""; }

  /* ---- 3. storage kept apart: reads see a learner, writes stay in this tab's memory ---- */
  var NAME = "Learner";
  var overlay = Object.create(null);           // key -> string, or null when the page removed it
  function identity() { return JSON.stringify({ code: "preview", name: NAME, role: "learner" }); }
  function previewGet(k) {
    k = String(k);
    if (Object.prototype.hasOwnProperty.call(overlay, k)) return overlay[k];
    if (k === "fde_identity") return identity();
    if (k === "fde_session") return "preview";
    if (k === "fde_trainee_name") return NAME;
    if (/^fde-d:tour:/.test(k)) return "done";  // no first-visit tour over the learner's page
    if (/^fde_/.test(k)) return null;            // the trainer's own saved records (progress, cloud, notes) stay out
    try { return realGet.call(LS, k); } catch (e) { return null; }   // theme and other display settings
  }
  if (LS && proto) {
    var realSet = proto.setItem, realRemove = proto.removeItem, realClear = proto.clear;
    proto.getItem = function (k) { return this === LS ? previewGet(k) : realGet.apply(this, arguments); };
    proto.setItem = function (k, v) { if (this === LS) { overlay[String(k)] = String(v); return; } return realSet.apply(this, arguments); };
    proto.removeItem = function (k) { if (this === LS) { overlay[String(k)] = null; return; } return realRemove.apply(this, arguments); };
    proto.clear = function () { if (this === LS) return; return realClear.apply(this, arguments); };
  }

  /* ---- 2. the backend calls, answered from one preview answer ---- */
  function run() { return String(root.FDE_RUN_URL || "").replace(/\/$/, ""); }
  var realFetch = typeof root.fetch === "function" ? root.fetch.bind(root) : null;
  var snap = null;
  function load() {
    if (snap) return snap;
    if (!run()) return Promise.resolve({ status: 0, body: null });   // the service address isn't set yet: try again on the next call
    if (!realFetch || !TOKEN) { snap = Promise.resolve({ status: TOKEN ? 0 : 401, body: null }); bar(null, snap); return snap; }
    snap = realFetch(run() + "/trainer/learner/preview?id=" + ID, { headers: { authorization: "Bearer " + TOKEN }, cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (b) { return { status: r.status, body: b }; }); })
      .catch(function () { return { status: 0, body: null }; });
    bar(null, snap);
    return snap;
  }

  // The lead page's messages come without their words; give each a stand-in so the page draws them.
  function leadState(st) {
    if (!st || !Array.isArray(st.messages)) return st;
    return Object.assign({}, st, {
      messages: st.messages.map(function (x) { return Object.assign({}, x, { body: HIDDEN }); })
    });
  }
  // path -> the part of the preview answer it reads. A fixed switch, so no page-made path can pick anything else.
  function partOf(path) {
    switch (path) {
      case "/leads/state": return "leads";
      case "/leads/unread": return "unread";
      case "/me/codex-review": return "codex";
      case "/me/progress": return "progress";
      case "/me/report": return "report";
      default: return "";
    }
  }
  // -> { status, body } like the route's own answer, or null when the preview has no such part.
  function pick(part, b) {
    if (part === "leads") return b.leads ? { status: 200, body: leadState(b.leads) } : null;
    if (part === "unread") return b.unread ? { status: 200, body: b.unread } : null;
    if (part === "codex") return b.codex || null;
    if (part === "progress") return b.progress || null;
    if (part === "report") return b.report || null;
    return null;
  }
  function respond(status, body) {
    var text = JSON.stringify(body);
    if (typeof root.Response === "function") return new root.Response(text, { status: status, headers: { "content-type": "application/json" } });
    return { ok: status >= 200 && status < 300, status: status, json: function () { return Promise.resolve(JSON.parse(text)); } };
  }
  function answer(path, method) {
    var part = method === "GET" ? partOf(path) : "";
    if (!part) return Promise.resolve(respond(409, BLOCKED));
    return load().then(function (s) {
      if (!s.body || !s.body.ok) return respond(s.status === 403 || s.status === 404 ? s.status : 503, { ok: false, error: "preview_unavailable" });
      var r = pick(part, s.body);
      return r ? respond(r.status, r.body) : respond(503, { ok: false, error: "preview_unavailable" });
    });
  }
  function previewFetch(input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || String(input);
    var base = run();
    if (!base || (url !== base && url.indexOf(base + "/") !== 0 && url.indexOf(base + "?") !== 0)) return realFetch(input, init);
    var method = String((init && init.method) || (input && typeof input === "object" && input.method) || "GET").toUpperCase();
    var path = url.slice(base.length).split(/[?#]/)[0] || "/";
    return answer(path, method);
  }
  if (realFetch) root.fetch = previewFetch;

  /* ---- 4. nothing on the page can be pressed; a bar says whose view it is ---- */
  var CONTROLS = "button, input, select, textarea, [role=button], [role=tab], [role=menuitem], [contenteditable]";
  function inBar(n) { return !!(n && n.closest && n.closest("#fde-preview-bar")); }
  function lock(scope) {
    if (!scope || !scope.querySelectorAll) return;
    var all = Array.prototype.slice.call(scope.querySelectorAll(CONTROLS));
    if (scope.matches && scope.matches(CONTROLS)) all.push(scope);
    all.forEach(function (n) {
      if (inBar(n)) return;
      if ("disabled" in n && !n.disabled) n.disabled = true;
      var ce = n.getAttribute("contenteditable");
      if (ce != null && ce !== "false") n.setAttribute("contenteditable", "false");   // only when it changes, or the observer loops
      n.setAttribute("aria-disabled", "true");
      n.setAttribute("data-preview-off", "");
    });
  }
  function stop(e) {
    var t = e.target;
    if (inBar(t)) return;
    if (e.type === "submit" || (t && t.closest && t.closest(CONTROLS))) { e.preventDefault(); e.stopPropagation(); }
  }
  function barText(s) {
    if (!s) return "Loading the learner's view…";
    if (s.body && s.body.ok) return "Preview of " + NAME + "'s view. Read only: nothing you press here is sent.";
    if (s.status === 401) return "Sign in on the trainer desk first, then open the preview again.";
    if (s.status === 403) return "This learner isn't in one of your cohorts, so there's nothing to preview.";
    if (s.status === 404) return "There's no learner with that id to preview.";
    return "The preview couldn't load just now. Reload the page to try again.";
  }
  // Draws the bar now, and again with the answer once the preview call settles.
  function bar(s, pending) {
    if (pending) pending.then(function (r) {
      var l = r.body && r.body.ok && r.body.learner;
      if (l && l.name) NAME = String(l.name);
      bar(r);
    });
    if (!D || !D.body) return;
    var b = D.getElementById("fde-preview-bar");
    if (!b) {
      b = D.createElement("div");
      b.id = "fde-preview-bar";
      b.setAttribute("role", "status");
      var t = D.createElement("span"); t.className = "pv-t"; b.appendChild(t);
      var a = D.createElement("a"); a.className = "pv-x"; a.setAttribute("href", "trainer.html"); a.textContent = "Back to the desk"; b.appendChild(a);
      D.body.insertBefore(b, D.body.firstChild);
    }
    b.querySelector(".pv-t").textContent = barText(s);
    b.setAttribute("data-state", s && s.body && s.body.ok ? "ok" : s ? "error" : "loading");
  }
  function style() {
    var c = D.createElement("style");
    c.textContent =
      "#fde-preview-bar{position:sticky;top:0;z-index:1000;display:flex;gap:16px;align-items:center;justify-content:space-between;" +
      "padding:10px 16px;background:var(--accent-wash,#eef);color:var(--text,#111);border-bottom:1px solid var(--hairline,#ccc);font:inherit}" +
      "#fde-preview-bar[data-state=error]{color:var(--fault,#a00)}" +
      "#fde-preview-bar .pv-x{color:var(--accent-ink,inherit);white-space:nowrap}" +
      "[data-preview-off]{cursor:not-allowed}";
    (D.head || D.documentElement).appendChild(c);
  }
  function start() {
    style();
    bar(null);
    load();
    D.documentElement.setAttribute("data-preview", "");
    lock(D);
    ["click", "submit", "keydown", "change", "input"].forEach(function (ev) {
      D.addEventListener(ev, function (e) {
        if (ev === "keydown" && !(e.key === "Enter" || e.key === " " || e.key === "Spacebar")) return;
        stop(e);
      }, true);
    });
    if (typeof root.MutationObserver === "function") {
      // New nodes are locked as they land, and a page script that turns a control back on is undone.
      new root.MutationObserver(function (list) {
        list.forEach(function (r) {
          if (r.type === "attributes") { if (r.target.nodeType === 1 && !inBar(r.target)) lock(r.target); return; }
          Array.prototype.forEach.call(r.addedNodes || [], function (n) { if (n.nodeType === 1) lock(n); });
        });
      }).observe(D.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "contenteditable"] });
    }
    // Links to the two previewed pages keep the preview; anything else opens as the trainer, as usual.
    D.addEventListener("click", function (e) {
      var a = e.target && e.target.closest && e.target.closest("a[href]");
      if (!a || inBar(a)) return;
      var href = a.getAttribute("href") || "";
      if (/^(client-lead|progress)\.html(?:[?#]|$)/.test(href) && !/[?&]preview=/.test(href)) {
        a.setAttribute("href", href.replace(/^([^?#]*)(\?[^#]*)?/, function (all, p, q) { return p + (q ? q + "&" : "?") + "preview=" + ID; }));
      }
    }, true);
  }
  if (D) {
    if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start);
    else start();
  }

  root.FDE_PREVIEW = {
    id: ID,
    _test: { previewGet: previewGet, previewFetch: previewFetch, leadState: leadState, barText: barText, overlay: overlay, partOf: partOf, HIDDEN: HIDDEN }
  };
})(typeof window !== "undefined" ? window : this);
