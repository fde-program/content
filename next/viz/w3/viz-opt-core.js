/* viz-opt-core.js: the Week 3 visualizer's player, shared by its two views.
   Same controls and clock as w3-viz.js v7 (v15): play, pause, step back and forward, a scrubber with one tick per
   stage, replay, arrow keys on the scrubber, pause off screen and in a background tab, and reduced motion as a step
   mode (Play cuts from stage to stage; a chapter opens on its last stage). It also plays the "Change one thing" runs.

   New in v17: one player, two views of the same run on the same clock. Live trace (viz-opt-a.js, the map and its run
   log) is the default; Sequence lanes (viz-opt-b.js) is the other. A two-way radio group above the view switches
   between them. Switching only changes what is drawn: the time, the stage and play or pause stay as they are.
   The choice is kept in this browser only (localStorage, key fde_viz_view, "trace" or "lanes"); nothing is sent
   anywhere and nothing is tied to a learner. A missing or unknown value, or no storage, means Live trace.
   It is read again each time a chapter loads, so a choice made on one day page applies on the next chapter and the
   next day.

   v18: each view takes only its own height. The view that is off is display: none (viz-opt-core.css .vo-v[hidden]),
   never kept in the layout, and nothing reserves the taller view's height. On a switch the frame eases from the old
   view's height to the new one's over 300 ms (--dur-swap), so what is below moves once and smoothly by the views'
   natural difference; with reduced motion it cuts. (The v17 gap under Live trace was its own run log, not this frame:
   see viz-opt-a.css.)

   Timing comes from viz-motion.js (planScene, planTrace, sceneAt, captionStage); the detail from viz-opt-detail.js
   (forPlan, forTrace, detailAt), so a line of detail never shows before its stage's caption time, in either view.

   VizOpt.create(host, map, { day, views, pace, trace }) returns { set(part, step), play, pause, setView, view, ... }.
   views: [{ key, label, renderer }], the first is the default. A renderer is { mount(body, ctx), load(plan, entries,
   ctx), draw(view, t, shown, ctx), reset() }; view is VizMotion.sceneAt's output, shown is detailAt's.
   Pure helpers (VizOpt.plan, VizOpt.PACES, VizOpt.readView, VizOpt.KEY) also load in Node for the tests. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VizOpt = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  var VM = root.VizMotion || (typeof require === "function" ? require("./viz-motion.js") : null);
  var DT = root.W3VIZ_DETAIL || (typeof require === "function" ? require("./viz-opt-detail.js") : null);

  // One pace for both views (viz-motion.js PACE overrides): a hop carries a line of detail, so it holds longer than
  // v15's 1.45 s. Both views draw from the same plan, so a stage starts at the same second in either one.
  var PACES = { v15: {}, view: { hop: 2.0, last: 2.8, read: 1.6 } };
  var KEY = "fde_viz_view", VIEWS = ["trace", "lanes"];
  function plan(map, si, o) {
    o = o || {};
    return VM.planScene(map, si, { pace: o.pace, prevShown: o.prevShown, frameFrom: o.frameFrom });
  }
  // The stored view. A value that is not one of the two means Live trace. With no value (storage blocked or full),
  // the choice made on this page (mem) holds until the page closes; with none either, Live trace.
  function readView(store, mem) {
    var v = null;
    try { v = store ? store.getItem(KEY) : null; } catch (e) { v = null; }
    if (VIEWS.indexOf(v) >= 0) return v;
    return v == null && VIEWS.indexOf(mem) >= 0 ? mem : "trace";
  }
  function writeView(store, v) { try { if (store) store.setItem(KEY, v); } catch (e) {} }

  if (typeof document === "undefined") return { PACES: PACES, KEY: KEY, VIEWS: VIEWS, plan: plan, readView: readView };

  var reduceMQ = root.matchMedia ? root.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  // the page's own text (with entities and `code`) as safe HTML: decode, escape, then mark code
  var tx = function (s) { return esc(DT.decode(s)).replace(/`([^`]+)`/g, "<code>$1</code>"); };
  var store = (function () { try { return root.localStorage || null; } catch (e) { return null; } })(), mem = null;
  var ICON = {
    back: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fwd: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  var uid = 0;

  function create(host, V, opts) {
    opts = opts || {};
    var id = "vo" + (++uid), day = opts.day, pace = opts.pace || PACES.view;
    var views = opts.views || [], keys = views.map(function (w) { return w.key; });
    var cur = keys.indexOf(readView(store, mem)) >= 0 ? readView(store, mem) : keys[0];
    var pick = views.length > 1 ?
      '<div class="vo-view" role="radiogroup" aria-labelledby="' + id + '-vl"><span class="vo-view-l" id="' + id + '-vl">View</span><span class="vo-seg">' +
      views.map(function (w) {
        return '<label class="vo-opt"><input type="radio" name="' + id + '-view" value="' + esc(w.key) + '"' + (w.key === cur ? " checked" : "") + "><span>" + esc(w.label) + "</span></label>";
      }).join("") + "</span></div>" : "";
    host.innerHTML = '<div class="vo"><div class="vo-head"><p class="vo-title" id="' + id + '-t">' + esc(V.title) + "</p>" + pick + "</div>" +
      '<div class="vo-body" role="img" aria-labelledby="' + id + "-t " + id + '-d">' +
      views.map(function (w) { return '<div class="vo-v" data-view="' + esc(w.key) + '"' + (w.key === cur ? "" : " hidden") + "></div>"; }).join("") + "</div>" +
      '<p class="vo-now" aria-live="polite"></p>' +
      '<div class="vo-bar" role="group" aria-label="Map player">' +
        '<button type="button" class="vo-ib" data-act="back" aria-label="Previous stage">' + ICON.back + "</button>" +
        '<button type="button" class="vo-play" data-act="play">Play</button>' +
        '<button type="button" class="vo-ib" data-act="fwd" aria-label="Next stage">' + ICON.fwd + "</button>" +
        '<div class="vo-track"><div class="vo-rail"></div><div class="vo-fill"></div><div class="vo-ticks"></div><div class="vo-knobw"><span class="vo-knob"></span></div>' +
          '<input type="range" min="0" max="1000" step="1" value="0" aria-label="Position in this chapter"></div>' +
        '<span class="vo-count" aria-hidden="true"></span>' +
      "</div>" +
      '<p class="vo-cap" id="' + id + '-d"></p></div>';
    var q = function (s) { return host.querySelector(s); };
    var body = q(".vo-body"), nowEl = q(".vo-now"), capEl = q(".vo-cap"), playBtn = q('[data-act="play"]'), range = q(".vo-track input");
    var fill = q(".vo-fill"), knobw = q(".vo-knobw"), ticks = q(".vo-ticks"), count = q(".vo-count"), wrap = q(".vo");
    var ctx = { map: V, day: day, reduce: reduce, esc: esc, tx: tx, VM: VM, DT: DT, host: host, redraw: function () { draw(); } };
    var panes = {}, R = {};
    Array.prototype.forEach.call(host.querySelectorAll(".vo-v"), function (el) { panes[el.getAttribute("data-view")] = el; });
    views.forEach(function (w) { R[w.key] = w.renderer; w.renderer.mount(panes[w.key], ctx); });
    wrap.setAttribute("data-view", cur);

    var P = null, entries = [], t = 0, playing = false, raf = 0, lastTs = 0, last = null, lastStage = null, swap = null;
    var part = -1, step = -1, tr = null, emitted = -1, autoPaused = false, userPaused = false, inView = true;
    function reduce() { return !!reduceMQ.matches; }
    function settle(k) { var s = P.stages[k]; return Math.min(s.end != null ? s.end - 0.01 : P.duration, s.capAt + 0.75); }
    function atEnd() { return P && t >= settle(P.stages.length - 1) - 1e-3; }

    function draw() {
      if (!P) return;
      var rd = reduce(), v = VM.sceneAt(P, t, { reduce: rd, pace: pace });
      last = v;
      var shown = DT.detailAt(entries, rd ? (v.stage >= 0 ? P.stages[v.stage].capAt : -1) : t, { reduce: rd });
      R[cur].draw(v, t, shown, ctx);
      // captions: the stage's line, from the stage's caption time (never before its motion); a run's row line under it
      if (v.stage !== lastStage) {
        lastStage = v.stage; nowEl.textContent = v.cap;
        if (P.mode === "trace") capEl.innerHTML = v.capHtml;
      }
      nowEl.style.opacity = v.capOp.toFixed(3);
      var p = P.duration ? t / P.duration : 0;
      fill.style.transform = "scaleX(" + p.toFixed(4) + ")";
      knobw.style.transform = "translateX(" + (p * 100).toFixed(3) + "%)";
      if (document.activeElement !== range) range.value = String(Math.round(p * 1000));
      var n = P.stages.length, si = Math.max(0, v.stage);
      count.textContent = (si + 1) + " of " + n;
      range.setAttribute("aria-valuetext", "Stage " + (si + 1) + " of " + n + (v.cap ? ": " + v.cap : ""));
      if (P.mode === "trace" && tr && v.stage >= 0 && v.stage !== emitted) {
        emitted = v.stage;
        document.dispatchEvent(new root.CustomEvent("w3:tracestep", { detail: { el: tr.el, key: tr.key, i: P.stages[v.stage].row } }));
      }
    }
    function setPlaying(on) {
      playing = on;
      var ended = !on && atEnd();
      playBtn.textContent = on ? "Pause" : ended ? "Replay" : "Play";
      playBtn.setAttribute("aria-label", on ? "Pause" : ended ? "Replay this chapter" : "Play this chapter");
      nowEl.setAttribute("aria-live", on ? "off" : "polite");
      if (on && !raf) { lastTs = 0; raf = requestAnimationFrame(tick); }
      if (!on && raf) { cancelAnimationFrame(raf); raf = 0; }
    }
    function tick(ts) {
      raf = 0;
      if (!playing || !P) return;
      var dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
      lastTs = ts;
      // with reduced motion the clock runs the same; sceneAt shows each stage settled, so Play cuts from stage to stage
      t = Math.min(P.duration, t + dt);
      draw();
      if (t >= P.duration) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    }
    function canRun() { return inView && !document.hidden; }
    function play() {
      if (!P) return;
      if (atEnd()) { t = 0; emitted = -1; }
      userPaused = false;
      if (!canRun()) { autoPaused = true; draw(); return; }
      autoPaused = false;
      setPlaying(true);
    }
    function seek(to) { t = Math.max(0, Math.min(P.duration, to)); draw(); setPlaying(false); }
    function stepBy(dir) {
      if (!P) return;
      var k = VM.captionStage(P, t), n = P.stages.length;
      var to = dir < 0 ? (k >= 0 && t > settle(k) + 0.05 ? k : k - 1) : k + 1;
      userPaused = true; autoPaused = false;
      seek(settle(Math.max(0, Math.min(n - 1, to))));
    }

    /* ---------- the view: what is drawn changes, the run does not ---------- */
    function setView(k, o) {
      o = o || {};
      if (keys.indexOf(k) < 0) k = keys[0];
      if (o.persist) { mem = k; writeView(store, k); }
      Array.prototype.forEach.call(host.querySelectorAll(".vo-view input"), function (inp) { inp.checked = inp.value === k; });
      if (k === cur) return;
      var h0 = body.offsetHeight || 0;
      cur = k;
      keys.forEach(function (key) { panes[key].hidden = key !== cur; });
      wrap.setAttribute("data-view", cur);
      if (R[cur].reset) R[cur].reset();
      draw();
      ease(h0, body.offsetHeight || 0);
    }
    // the frame's height eases from the old view's to the new one's (Web Animations, nothing kept afterwards)
    function ease(h0, h1) {
      if (swap) { var old = swap; swap = null; old.cancel(); body.style.overflow = ""; }
      if (!h0 || !h1 || Math.abs(h1 - h0) < 2 || reduce() || typeof body.animate !== "function") return;
      body.style.overflow = "hidden";
      var a = body.animate([{ height: h0 + "px" }, { height: h1 + "px" }], { duration: 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
      var done = function () { if (swap !== a) return; body.style.overflow = ""; swap = null; };
      swap = a; a.onfinish = done; a.oncancel = done;
    }
    // a choice made here also switches any other visualizer on the same page (a page may hold more than one)
    Array.prototype.forEach.call(host.querySelectorAll(".vo-view input"), function (inp) {
      inp.addEventListener("change", function () {
        if (!inp.checked) return;
        setView(inp.value, { persist: true });
        document.dispatchEvent(new root.CustomEvent("vo:view", { detail: { view: inp.value, from: id } }));
      });
    });
    function onOther(e) { if (e.detail && e.detail.from !== id) setView(e.detail.view); }
    document.addEventListener("vo:view", onOther);

    /* ---------- loading a chapter or a run ---------- */
    function onScreen() { return last ? Object.keys(last.nodes).filter(function (nid) { return last.nodes[nid].vis > 0.5; }) : []; }
    // autoplay from the start, or (reduced motion, or the reader paused) show stage `show`, the last by default
    function load(p, es, autoplay, show) {
      P = p; entries = es; lastStage = null; emitted = -1; autoPaused = false;
      ticks.innerHTML = P.stages.map(function (s) { return '<i style="left:' + (s.capAt / P.duration * 100).toFixed(3) + '%"></i>'; }).join("");
      if (P.mode !== "trace") capEl.textContent = P.sceneCaption;
      keys.forEach(function (k) { R[k].load(P, entries, ctx); });
      setPlaying(false);
      if (autoplay && !reduce() && !userPaused) { t = 0; draw(); play(); }
      else { t = settle(show == null ? P.stages.length - 1 : Math.max(0, Math.min(P.stages.length - 1, show))); draw(); setPlaying(false); }
    }
    function set(pt, s) {
      s = Math.max(0, Math.min(V.scenes.length - 1, s | 0));
      if (s === step && tr === null) return;
      part = 0; step = s; tr = null; userPaused = false;      // a new chapter plays again, even if the last one was paused
      setView(readView(store, mem));                               // the stored choice, if it changed on another page
      var p = plan(V, s, { pace: pace, prevShown: onScreen(), frameFrom: last && last.frame });
      load(p, DT.forPlan(day, p), true);
    }
    // a "Change one thing" run on the map: rows by first word -> parts (V.map), outcome from the row's ok
    function mapRow(k) { var w = String(k).split(/\s+/)[0], m = V.map || {}; return m[w] || m[k] || null; }
    function runTrace(d) {
      var sec = d.el && d.el.closest ? d.el.closest("section[data-fig]") : null;
      if (sec) { var sx = +(sec.getAttribute("data-fig").split(".")[1] || 0); if (sx !== step) { step = sx; part = 0; } }
      var rows = d.trace, ids = rows.map(function (r) { return mapRow(r.k); });
      tr = d;
      var p = VM.planTrace(V, Math.max(0, step), rows, ids, {
        pace: pace, prevShown: onScreen(), frameFrom: last && last.frame,
        capHtml: function (i) { return "<b>" + esc(d.label) + "</b>, step " + (i + 1) + " of " + rows.length + ". " + esc(DT.decode(rows[i].k)) + ": " + tx(rows[i].t); }
      });
      userPaused = false;
      if (d.at == null) load(p, DT.forTrace(p, rows), true, 0);   // reduced motion opens a run on its first row
      else load(p, DT.forTrace(p, rows), false, d.at);           // a row click: straight to that row, paused
    }
    function onTrace(e) { runTrace(e.detail); }
    if (opts.trace) document.addEventListener("w3:trace", onTrace);

    /* ---------- controls ---------- */
    playBtn.addEventListener("click", function () { if (playing) { userPaused = true; setPlaying(false); } else play(); });
    q('[data-act="back"]').addEventListener("click", function () { stepBy(-1); });
    q('[data-act="fwd"]').addEventListener("click", function () { stepBy(1); });
    range.addEventListener("input", function () { if (!P) return; userPaused = true; autoPaused = false; seek(+range.value / 1000 * P.duration); });
    range.addEventListener("keydown", function (e) {
      var k = e.key;
      if (!P) return;
      if (k === "ArrowLeft" || k === "ArrowDown" || k === "PageDown") stepBy(-1);
      else if (k === "ArrowRight" || k === "ArrowUp" || k === "PageUp") stepBy(1);
      else if (k === "Home") { userPaused = true; seek(settle(0)); }
      else if (k === "End") { userPaused = true; seek(settle(P.stages.length - 1)); }
      else return;
      e.preventDefault();
    });
    // pause off screen and in a background tab; pick up where it left off when it is back
    function sync() {
      if (!canRun() && playing) { autoPaused = true; setPlaying(false); }
      else if (canRun() && autoPaused && !userPaused) { autoPaused = false; setPlaying(true); }
    }
    var io = root.IntersectionObserver ? new IntersectionObserver(function (es) { inView = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0.2 }) : null;
    if (io) io.observe(body);
    function onMQ() { if (reduce() && playing) setPlaying(false); draw(); }
    document.addEventListener("visibilitychange", sync);
    if (reduceMQ.addEventListener) reduceMQ.addEventListener("change", onMQ);
    function destroy() {
      setPlaying(false); P = null;
      if (swap) { var a0 = swap; swap = null; a0.cancel(); }
      if (io) io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      if (opts.trace) document.removeEventListener("w3:trace", onTrace);
      document.removeEventListener("vo:view", onOther);
      if (reduceMQ.removeEventListener) reduceMQ.removeEventListener("change", onMQ);
      keys.forEach(function (k) { if (R[k].destroy) R[k].destroy(); });
    }

    return {
      set: set, play: play, pause: function () { userPaused = true; setPlaying(false); }, redraw: draw, destroy: destroy, setView: setView,
      get view() { return cur; }, get playing() { return playing; }, get stage() { return last ? last.stage : -1; },
      get count() { return 1; }, get part() { return part; }, get step() { return step; }, get plan() { return P; }, get t() { return t; }
    };
  }

  return { PACES: PACES, KEY: KEY, VIEWS: VIEWS, plan: plan, readView: readView, create: create, esc: esc };
});
