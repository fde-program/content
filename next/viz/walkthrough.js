/* FDEViz.walkthrough.firstVisit(id, steps)  runs once per browser
   FDEViz.walkthrough.start(id, steps)       runs now
   steps: [{ target: selector, element or function, title, text }]
   A missing or hidden target is skipped, so one list serves wide and narrow layouts. Done state: localStorage
   "fde-d:tour:<id>" and a cookie. */
(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  var KEY = function (id) { return "fde-d:tour:" + id; };
  var active = null;

  function find(t) { var el = typeof t === "function" ? t() : typeof t === "string" ? document.querySelector(t) : t; return el && visible(el) ? el : null; }
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; }
  function cookie(id) { return "fde_tour_" + String(id).replace(/[^a-z0-9_-]/gi, ""); }
  function done(id) {
    try { if (localStorage.getItem(KEY(id)) === "done") return true; } catch (e) { return true; }
    return document.cookie.split("; ").indexOf(cookie(id) + "=done") > -1;
  }
  function setDone(id) {
    try { localStorage.setItem(KEY(id), "done"); } catch (e) {}
    try { document.cookie = cookie(id) + "=done; max-age=31536000; path=/; samesite=lax"; } catch (e) {}
  }

  function start(id, steps, opts) {
    opts = opts || {};
    if (active) active.end(false);
    var list = steps.filter(function (s) { return find(s.target); });
    if (!list.length) return null;
    setDone(id);                           // seen once it shows, so leaving mid-tour never brings it back
    var back = document.activeElement;
    var root = document.createElement("div");
    root.className = "wt";
    root.innerHTML =
      '<div class="wt-block" aria-hidden="true"></div><div class="wt-hole" aria-hidden="true"></div>' +
      '<div class="wt-card" role="dialog" aria-modal="true" aria-labelledby="wt-title" aria-describedby="wt-text">' +
        '<p class="wt-count num" id="wt-count"></p><h2 class="wt-title" id="wt-title" tabindex="-1"></h2><p class="wt-text" id="wt-text"></p>' +
        '<div class="wt-row"><button type="button" class="btn btn-quiet" data-wt="skip">Skip the tour</button><span class="wt-sp"></span>' +
        '<button type="button" class="btn btn-outline" data-wt="back">Back</button><button type="button" class="btn btn-primary" data-wt="next">Next</button></div>' +
      "</div>";
    document.body.appendChild(root);
    document.documentElement.classList.add("wt-on");
    var hole = root.querySelector(".wt-hole"), card = root.querySelector(".wt-card"), k = 0, target = null;

    function place() {
      if (!target) return;
      // clientWidth leaves out the scrollbar, so the card never sits under it.
      var r = target.getBoundingClientRect(), pad = 6, vw = document.documentElement.clientWidth || window.innerWidth, vh = window.innerHeight;
      // Keep the ring inside the window: a target in the top bar would otherwise lose its top edge.
      var ht = Math.max(3, r.top - pad), hl = Math.max(3, r.left - pad);
      var hb = Math.min(vh - 3, r.bottom + pad), hr = Math.min(vw - 3, r.right + pad);
      hole.style.left = hl + "px"; hole.style.top = ht + "px";
      hole.style.width = Math.max(0, hr - hl) + "px"; hole.style.height = Math.max(0, hb - ht) + "px";
      var cw = card.offsetWidth, ch = card.offsetHeight, gap = 14;
      if (vw < 640) { card.style.left = ""; card.style.top = ""; root.setAttribute("data-sheet", ""); return; }
      root.removeAttribute("data-sheet");
      var edge = 16, top, left;
      if (r.bottom + gap + ch < vh) { top = r.bottom + gap; left = r.left; }
      else if (r.top - gap - ch > 0) { top = r.top - gap - ch; left = r.left; }
      else if (r.right + gap + cw < vw - edge) { top = Math.max(edge, Math.min(r.top, vh - ch - edge)); left = r.right + gap; }
      else if (r.left - gap - cw > edge) { top = Math.max(edge, Math.min(r.top, vh - ch - edge)); left = r.left - gap - cw; }
      else { top = vh - ch - edge; left = vw - cw - edge; }
      left = Math.min(Math.max(edge, left), vw - cw - edge);
      top = Math.min(Math.max(edge, top), vh - ch - edge);
      card.style.left = left + "px"; card.style.top = top + "px";
    }
    function show(n) {
      k = Math.max(0, Math.min(list.length - 1, n));
      var s = list[k];
      target = find(s.target);
      if (!target) { if (k < list.length - 1) return show(k + 1); return end(true); }
      target.scrollIntoView({ block: target.getBoundingClientRect().height > window.innerHeight * 0.6 ? "start" : "center", behavior: reduce && reduce.matches ? "auto" : "smooth" });
      root.querySelector("#wt-count").textContent = "Tour, " + (k + 1) + " of " + list.length;
      root.querySelector("#wt-title").textContent = s.title;
      root.querySelector("#wt-text").innerHTML = s.text;            // the page's own trusted wording
      root.querySelector('[data-wt="back"]').hidden = k === 0;
      root.querySelector('[data-wt="next"]').textContent = k === list.length - 1 ? "Done" : "Next";
      place();
      setTimeout(place, reduce && reduce.matches ? 0 : 360);       // after the smooth scroll settles
      root.querySelector("#wt-title").focus({ preventScroll: true });
    }
    function end(finished) {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("keydown", onKey, true);
      root.remove();
      document.documentElement.classList.remove("wt-on");
      setDone(id);
      active = null;
      if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true });
      if (opts.onEnd) opts.onEnd(!!finished);
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(false); return; }
      if (e.key === "ArrowRight" && !e.target.closest("input, textarea")) { e.preventDefault(); e.stopPropagation(); if (k < list.length - 1) show(k + 1); else end(true); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); if (k > 0) show(k - 1); return; }
      if (e.key === "Tab") {
        var f = Array.prototype.filter.call(card.querySelectorAll("button"), function (b) { return !b.hidden; });
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
      e.stopPropagation();                                         // the page's own single-key shortcuts wait
    }
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-wt]");
      if (!b) return;
      var a = b.getAttribute("data-wt");
      if (a === "skip") end(false);
      else if (a === "back") show(k - 1);
      else if (k < list.length - 1) show(k + 1);
      else end(true);
    });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("keydown", onKey, true);
    active = { end: end };
    show(0);
    return active;
  }
  function firstVisit(id, steps, opts) {
    if (done(id) || /[?&]tour=off\b/.test(location.search)) return;
    // Never over the sign-in card, the privacy notice or an open window such as the day's video: it waits its turn.
    (window.FDE_FIRST_VISIT_CLEAR || Promise.resolve()).then(function next() {
      setTimeout(function () {
        if (done(id) || active) return;
        var d = document.querySelector("dialog[open]");
        if (d) d.addEventListener("close", next, { once: true });
        else start(id, steps, opts);
      }, 0);
    });
  }

  window.FDEViz = window.FDEViz || {};
  window.FDEViz.walkthrough = { start: start, firstVisit: firstVisit, seen: done };
})();
