/* Reply when AI is paused: 429 { error: "ai_paused", reason, message, retryAfter }. This file watches for it on
   every call to the service, shows one notice and fires "fde-ai-paused"; each feature still handles its own
   failure. FDEAI.text() is for anything a person or the service wrote: it is never set as HTML. */
(function (root) {
  "use strict";

  var FALLBACK_RUN = "https://fde-backend.jestercharles.workers.dev";
  var REASONS = { burst: 1, loop: 1, daily_cap: 1, site_cap: 1, meter_unavailable: 1 };
  var TITLES = {
    burst: "AI is cooling down",
    loop: "This AI tool is paused for a few minutes",
    daily_cap: "You've reached today's AI limit",
    site_cap: "AI features are paused for today",
    meter_unavailable: "AI is briefly unavailable"
  };
  var GENERIC = "AI features are paused right now. Please try again later.";
  var MARK_PATH = '<path d="M11 4.5c.7 4.1 2.4 5.8 6.5 6.5-4.1.7-5.8 2.4-6.5 6.5-.7-4.1-2.4-5.8-6.5-6.5 4.1-.7 5.8-2.4 6.5-6.5z"/><path d="M18.5 3v3.5M16.75 4.75h3.5"/>';

  function svg(cls) {
    return '<svg class="' + cls + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + MARK_PATH + "</svg>";
  }

  function text(el, s) {
    if (el) el.textContent = s == null ? "" : String(s);
    return el;
  }

  function mark(label) {
    var doc = root.document;
    var span = doc.createElement("span");
    span.className = "ai-mark";
    span.innerHTML = svg("ai-mark-ic");
    span.appendChild(doc.createTextNode(label == null ? "AI" : String(label)));
    return span;
  }

  function origins() {
    var out = [];
    [root.FDE_RUN_URL, FALLBACK_RUN].forEach(function (u) {
      if (!u) return;
      try { var o = new URL(String(u)).origin; if (out.indexOf(o) < 0) out.push(o); } catch (e) { /* skip */ }
    });
    return out;
  }
  function fromBackend(url) {
    if (!url) return false;
    try { return origins().indexOf(new URL(String(url)).origin) >= 0; } catch (e) { return false; }
  }

  function pauseInfo(body) {
    if (!body || typeof body !== "object" || body.error !== "ai_paused") return null;
    var reason = REASONS[body.reason] ? body.reason : "unknown";
    var msg = typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 400) : GENERIC;
    var ra = Number(body.retryAfter);
    return { reason: reason, message: msg, retryAfter: isFinite(ra) && ra > 0 ? Math.min(Math.ceil(ra), 86400 * 2) : null };
  }

  function waitWords(sec) {
    if (!sec) return "";
    if (sec < 60) return "Try again in under a minute.";
    var m = Math.ceil(sec / 60);
    if (m < 60) return "Try again in about " + m + (m === 1 ? " minute." : " minutes.");
    var h = Math.round(m / 60);
    return "Try again in about " + h + (h === 1 ? " hour." : " hours.");
  }

  var notice = null, lastFocus = null;
  function showPause(p) {
    var doc = root.document;
    if (!p || !doc || !doc.body) return null;
    if (!notice || !notice.isConnected) {
      notice = doc.createElement("section");
      notice.className = "ai-pause";
      notice.setAttribute("role", "status");
      notice.setAttribute("aria-live", "polite");
      notice.setAttribute("aria-label", "AI paused");
      notice.innerHTML =
        '<div class="ai-pause-head"></div>' +
        '<p class="ai-pause-title"></p>' +
        '<p class="ai-pause-msg"></p>' +
        '<p class="ai-pause-wait"></p>' +
        '<button type="button" class="btn-soft ai-pause-close">Close</button>';
      notice.querySelector(".ai-pause-head").appendChild(mark("AI paused"));
      notice.querySelector(".ai-pause-close").addEventListener("click", hidePause);
      notice.addEventListener("keydown", function (e) { if (e.key === "Escape") hidePause(); });
      doc.body.appendChild(notice);
    }
    notice.setAttribute("data-reason", p.reason);
    text(notice.querySelector(".ai-pause-title"), TITLES[p.reason] || "AI is paused");
    text(notice.querySelector(".ai-pause-msg"), p.message);
    var wait = notice.querySelector(".ai-pause-wait");
    // The daily and site caps reset at midnight Eastern, which the message already says.
    var w = p.reason === "daily_cap" || p.reason === "site_cap" ? "" : waitWords(p.retryAfter);
    text(wait, w);
    wait.hidden = !w;
    notice.hidden = false;
    return notice;
  }
  function hidePause() {
    if (notice) notice.hidden = true;
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* gone */ }
    lastFocus = null;
  }

  function announce(p) {
    lastFocus = root.document && root.document.activeElement;
    showPause(p);
    try { root.dispatchEvent(new CustomEvent("fde-ai-paused", { detail: p })); } catch (e) { /* old browser */ }
  }

  /* Reads 429s from the service only, and from a clone, so the caller's own response is untouched. */
  function watchFetch() {
    if (typeof root.fetch !== "function" || root.fetch.__fdeAiWatch) return;
    var orig = root.fetch;
    var wrapped = function () {
      return orig.apply(this, arguments).then(function (res) {
        try {
          if (res && res.status === 429 && fromBackend(res.url)) {
            res.clone().json().then(function (b) { var p = pauseInfo(b); if (p) announce(p); }, function () {});
          }
        } catch (e) { /* never break the caller */ }
        return res;
      });
    };
    wrapped.__fdeAiWatch = true;
    root.fetch = wrapped;
  }

  root.FDEAI = {
    mark: mark, text: text, pauseInfo: pauseInfo, showPause: showPause, hidePause: hidePause,
    _test: { fromBackend: fromBackend, waitWords: waitWords, watchFetch: watchFetch, svg: svg }
  };
  if (root.document) watchFetch();
})(typeof window !== "undefined" ? window : globalThis);
