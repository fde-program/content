/* client-layout.js: the client workspace layout a learner sets for themselves (Charles, Dec 18: "maybe we also allow
   the chat sections to be draggable & collapsible"; the clickable draft was approved the same day).

   - Columns (1100px and wider): drag the edge of the conversations or notes column, or focus it and use the arrow
     keys (Shift for bigger steps, Home and End for the limits, Enter hides it); double-click puts the usual width back.
     The arrow in a column's header hides it and leaves a 48px strip with one button that brings it back.
   - Notes cards (every width): a card's title folds it; its grip moves it, by dragging or with the up and down keys.

   It all lives in this browser only (localStorage "fde-lead:layout-v1"). Nothing goes to the server, and no learner
   data in D1 or KV is read or changed. client-lead.js draws the markup (data-card, data-fold, data-grip, the hide and
   show buttons) and calls mount() once; this file handles the events and remembers the choices. */
(function (root) {
  "use strict";
  var KEY = "fde-lead:layout-v1";
  var LIM = { rail: [220, 380, 288], side: [260, 460, 300] };    // [least, most, usual] in px
  var MAIN_MIN = 420, STRIP = 48, WIDE = "(min-width: 1100px)", CLOSE_PAST = 90;
  var DEF_FOLD = { people: true };                                // People starts folded, as before
  var NAME = { rail: "conversations", side: "notes" };

  function blank() { return { rail: LIM.rail[2], side: LIM.side[2], railClosed: false, sideClosed: false, order: [], fold: {} }; }
  /* Whatever is stored is checked before use: a hand-edited or older value falls back to the usual layout. */
  function sane(x) {
    var b = blank();
    if (!x || typeof x !== "object") return b;
    ["rail", "side"].forEach(function (k) { var v = Number(x[k]); if (isFinite(v)) b[k] = Math.round(Math.max(LIM[k][0], Math.min(LIM[k][1], v))); });
    b.railClosed = x.railClosed === true; b.sideClosed = x.sideClosed === true;
    if (Array.isArray(x.order)) b.order = x.order.filter(function (s) { return typeof s === "string" && /^[a-z-]{1,24}$/.test(s); }).slice(0, 12);
    if (x.fold && typeof x.fold === "object") Object.keys(x.fold).forEach(function (k) { if (/^[a-z-]{1,24}$/.test(k) && typeof x.fold[k] === "boolean") b.fold[k] = x.fold[k]; });
    return b;
  }
  var L = blank(), D = null, ws = null, opts = {}, splits = {}, dragging = false, pending = false;
  function load() { try { L = sane(JSON.parse(root.localStorage.getItem(KEY) || "null")); } catch (e) { L = blank(); } return L; }
  function save() { try { root.localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) { /* storage blocked: the layout lasts for this visit */ } }
  load();

  function say(t) { if (typeof opts.say === "function") opts.say(t); }
  function wideNow() { return !!(root.matchMedia && root.matchMedia(WIDE).matches); }
  function folded(id) { return Object.prototype.hasOwnProperty.call(L.fold, id) ? L.fold[id] : !!DEF_FOLD[id]; }
  /* items: [{ id, node }] in the page's usual order. Saved ids come first in their saved order; any other card keeps
     its usual place after them. */
  function arrange(items) {
    var rank = function (id) { var i = L.order.indexOf(id); return i < 0 ? L.order.length + 1 : i; };
    return items.filter(function (x) { return x && x.node; }).map(function (x, i) { return { x: x, i: i, r: rank(x.id) }; })
      .sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (o) { return o.x.node; });
  }
  function busy() { return dragging; }
  /* client-lead.js asks before redrawing the notes; a redraw held during a drag runs once the card is dropped. */
  function hold() { if (dragging) { pending = true; return true; } return false; }

  /* ------------------------------------------------------------------ columns */
  function railEl() { return ws.querySelector(".sim-rail"); }
  function sideEl() { return ws.querySelector(".sim-side"); }
  function widthOf(k) { return L[k + "Closed"] ? STRIP : L[k]; }
  function maxOf(k) { var o = k === "rail" ? "side" : "rail"; return Math.max(LIM[k][0], Math.min(LIM[k][1], ws.clientWidth - widthOf(o) - MAIN_MIN)); }
  function clamp(k, v) { return Math.round(Math.max(LIM[k][0], Math.min(maxOf(k), v))); }
  function apply() {
    ws.style.setProperty("--ws-rail", widthOf("rail") + "px");
    ws.style.setProperty("--ws-side", widthOf("side") + "px");
    ws.setAttribute("data-rail", L.railClosed ? "closed" : "open");
    ws.setAttribute("data-side", L.sideClosed ? "closed" : "open");
    place();
  }
  function place() {
    if (!wideNow() || !splits.rail) return;
    var w = ws.getBoundingClientRect(), r = railEl(), s = sideEl();
    if (r) splits.rail.style.left = Math.round(r.getBoundingClientRect().right - w.left) + "px";
    if (s) splits.side.style.left = Math.round(s.getBoundingClientRect().left - w.left) + "px";
    ["rail", "side"].forEach(function (k) {
      var sp = splits[k];
      sp.setAttribute("aria-valuemin", String(LIM[k][0])); sp.setAttribute("aria-valuemax", String(maxOf(k)));
      sp.setAttribute("aria-valuenow", String(L[k])); sp.setAttribute("aria-valuetext", L[k] + " pixels wide");
    });
  }
  function focusIn(sel) { var n = ws.querySelector(sel); if (n) n.focus({ preventScroll: true }); }
  function setClosed(k, closed, moveFocus) {
    L[k + "Closed"] = closed; save(); apply();
    say("The " + NAME[k] + " column is " + (closed ? "hidden" : "shown") + ".");
    if (moveFocus) focusIn(closed ? "[data-" + k + "-show]" : "[data-" + k + "-hide]");
  }
  function makeSplit(k) {
    var sp = D.createElement("div");
    sp.className = "ws-split"; sp.setAttribute("data-split", k); sp.tabIndex = 0;
    sp.setAttribute("role", "separator"); sp.setAttribute("aria-orientation", "vertical");
    sp.setAttribute("aria-label", "Resize the " + NAME[k] + " column. Arrow keys resize it, Enter hides it.");
    sp.title = "Drag to resize. Double-click for the usual width.";
    var sign = k === "rail" ? 1 : -1, x0 = 0, w0 = 0;
    sp.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      e.preventDefault(); x0 = e.clientX; w0 = L[k];
      try { sp.setPointerCapture(e.pointerId); } catch (er) { /* old browser */ }
      sp.setAttribute("data-drag", ""); D.documentElement.setAttribute("data-ws-drag", "");
    });
    sp.addEventListener("pointermove", function (e) {
      if (!sp.hasAttribute("data-drag")) return;
      L[k] = clamp(k, w0 + sign * (e.clientX - x0)); apply();
    });
    function end(e) {
      if (!sp.hasAttribute("data-drag")) return;
      sp.removeAttribute("data-drag"); D.documentElement.removeAttribute("data-ws-drag");
      if (w0 + sign * (e.clientX - x0) < LIM[k][0] - CLOSE_PAST) { L[k] = w0; setClosed(k, true); return; }   // dragged well past the least width
      save(); say("The " + NAME[k] + " column is " + L[k] + " pixels wide.");
    }
    sp.addEventListener("pointerup", end); sp.addEventListener("pointercancel", end);
    sp.addEventListener("dblclick", function () { L[k] = clamp(k, LIM[k][2]); save(); apply(); say("The " + NAME[k] + " column is back to its usual width."); });
    sp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); setClosed(k, true, true); return; }
      var step = e.shiftKey ? 64 : 16, grow = k === "rail" ? "ArrowRight" : "ArrowLeft", shrink = k === "rail" ? "ArrowLeft" : "ArrowRight";
      var v = e.key === grow ? L[k] + step : e.key === shrink ? L[k] - step : e.key === "Home" ? LIM[k][0] : e.key === "End" ? maxOf(k) : null;
      if (v == null) return;
      e.preventDefault(); L[k] = clamp(k, v); save(); apply();
    });
    ws.appendChild(sp);
    return sp;
  }

  /* ------------------------------------------------------------------ notes cards */
  function cardsOf(side) { return Array.prototype.filter.call(side.children, function (n) { return n.hasAttribute("data-card"); }); }
  function nameOf(card) { return card.getAttribute("data-name") || "This card"; }
  function commit(side) { L.order = cardsOf(side).map(function (n) { return n.getAttribute("data-card"); }); save(); }
  function fold(btn) {
    var id = btn.getAttribute("data-fold"), body = D.getElementById(btn.getAttribute("aria-controls"));
    var f = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!f)); if (body) body.hidden = f;
    L.fold[id] = f; save();
  }
  function keyMove(grip, e) {
    var card = grip.closest("[data-card]"), side = card && card.parentNode;
    if (!card || !side) return;
    var list = cardsOf(side), i = list.indexOf(card), j = e.key === "ArrowUp" ? i - 1 : i + 1;
    e.preventDefault();
    if (j < 0 || j >= list.length) { say(nameOf(card) + " is already " + (j < 0 ? "first." : "last.")); return; }
    side.insertBefore(card, e.key === "ArrowUp" ? list[j] : list[j].nextSibling);
    grip.focus({ preventScroll: true }); commit(side);
    say(nameOf(card) + " moved to place " + (j + 1) + " of " + list.length + ".");
  }
  /* A pointer drag: the card lifts and follows the pointer; a dashed gap shows where it will land. Only transform
     moves while dragging. */
  function dragMove(grip, e) {
    var card = grip.closest("[data-card]"), side = card && card.parentNode;
    if (!card || !side || e.button !== 0) return;
    e.preventDefault();
    var r = card.getBoundingClientRect(), sr = side.getBoundingClientRect(), y0 = e.clientY, moved = false;
    var gap = D.createElement("div"); gap.className = "nc-gap"; gap.style.height = Math.round(r.height) + "px";
    dragging = true;
    side.insertBefore(gap, card);
    card.setAttribute("data-lift", "");
    card.style.left = Math.round(r.left - sr.left) + "px"; card.style.width = Math.round(r.width) + "px";
    card.style.top = Math.round(r.top - sr.top + side.scrollTop) + "px";
    try { grip.setPointerCapture(e.pointerId); } catch (er) { /* old browser */ }
    function move(ev) {
      var dy = ev.clientY - y0; if (Math.abs(dy) > 3) moved = true;
      card.style.transform = "translateY(" + dy + "px)";
      var mid = r.top + dy + r.height / 2, before = null, others = cardsOf(side).filter(function (n) { return n !== card; });
      for (var k = 0; k < others.length; k++) { var o = others[k].getBoundingClientRect(); if (mid < o.top + o.height / 2) { before = others[k]; break; } }
      if (!before) before = others.length ? others[others.length - 1].nextSibling : gap.nextSibling;
      if (gap.nextSibling !== before && gap !== before) side.insertBefore(gap, before);
    }
    function up() {
      grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up); grip.removeEventListener("pointercancel", up);
      side.insertBefore(card, gap); gap.remove();
      card.removeAttribute("data-lift"); card.style.left = card.style.width = card.style.top = card.style.transform = "";
      dragging = false;
      if (moved) { commit(side); say(nameOf(card) + " moved to place " + (cardsOf(side).indexOf(card) + 1) + " of " + cardsOf(side).length + "."); }
      if (pending) { pending = false; if (typeof opts.redraw === "function") opts.redraw(); }
    }
    grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", up); grip.addEventListener("pointercancel", up);
  }

  /* ------------------------------------------------------------------ mount */
  function mount(wsEl, o) {
    if (!wsEl || ws === wsEl) return;
    ws = wsEl; D = ws.ownerDocument; opts = o || {};
    splits.rail = makeSplit("rail"); splits.side = makeSplit("side");
    ws.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest("[data-fold],[data-grip],[data-rail-hide],[data-rail-show],[data-side-hide],[data-side-show],[data-layout-reset]") : null;
      if (!t) return;
      if (t.hasAttribute("data-grip")) { e.preventDefault(); e.stopPropagation(); return; }   // inside a summary: no toggle
      if (t.hasAttribute("data-fold")) { fold(t); return; }
      if (t.hasAttribute("data-layout-reset")) {
        L = blank(); try { root.localStorage.removeItem(KEY); } catch (er) { /* blocked */ }
        apply(); if (typeof opts.redraw === "function") opts.redraw();
        say("The workspace is back to its usual layout."); return;
      }
      ["rail", "side"].forEach(function (k) {
        if (t.hasAttribute("data-" + k + "-hide")) setClosed(k, true, true);
        if (t.hasAttribute("data-" + k + "-show")) setClosed(k, false, true);
      });
    });
    ws.addEventListener("keydown", function (e) {
      var g = e.target.closest && e.target.closest("[data-grip]");
      if (g && (e.key === "ArrowUp" || e.key === "ArrowDown")) keyMove(g, e);
    });
    ws.addEventListener("pointerdown", function (e) { var g = e.target.closest && e.target.closest("[data-grip]"); if (g) dragMove(g, e); });
    // People is a native disclosure: remember its state when it opens or shuts (toggle does not bubble, so capture)
    ws.addEventListener("toggle", function (e) {
      var d = e.target; if (!d || !d.hasAttribute || !d.hasAttribute("data-card")) return;
      var id = d.getAttribute("data-card"), f = !d.open;
      if (folded(id) !== f) { L.fold[id] = f; save(); }
    }, true);
    root.addEventListener("resize", function () { if (!wideNow()) return; L.rail = clamp("rail", L.rail); L.side = clamp("side", L.side); apply(); });
    if (typeof root.ResizeObserver === "function") new root.ResizeObserver(function () { place(); }).observe(ws);
    apply();
  }

  root.FDE_CLIENT_LAYOUT = {
    mount: mount, folded: folded, arrange: arrange, busy: busy, hold: hold, place: function () { if (ws) place(); },
    _test: { KEY: KEY, LIM: LIM, sane: sane, blank: blank, load: load, state: function () { return L; } }
  };
})(typeof window !== "undefined" ? window : globalThis);
