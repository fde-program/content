/* w3-viz.js: the Week 3 lessons' right-hand visualizer (version 8, from draft v18).
   It stands in for viz/stepdiagram.js on these pages (same interface: set(part, step), .part, .step), so the live
   lesson.js drives it as you scroll: each chapter is one scene of the day's map (w03dN-viz.js, window.W3VIZ).

   Version 8 keeps version 7's player (play, pause, step, scrubber, replay, keys, reduced motion as a step mode, pause
   off screen and in a background tab, the "Change one thing" runs) and draws each run in one of two views:
   Live trace (the map and its run log, the default) or Sequence lanes. A two-way toggle above the view switches
   them without restarting the run; the choice stays in this browser (viz-opt-core.js says how).
   Draft v18: Live trace holds every wait for a person that Sequence lanes draws, on the same clock (viz-opt-a.js),
   and under the map its run log no longer keeps empty room for steps not yet in (viz-opt-a.css).
   Player: viz-opt-core.js. Views: viz-opt-a.js (Live trace), viz-opt-b.js (Sequence lanes). Detail: viz-opt-detail.js.
   Timing: viz-motion.js. Styles: viz-opt-core.css, viz-opt-a.css, viz-opt-b.css.

   window.W3Viz.create(host, map, { day, trace }) makes one for any day map.
   In the repo these files live in next/viz/w3/; build-lessons.cjs (w3viz: true) loads them on next/w03d1.html to
   next/w03d5.html in this order: w03dN-viz.js, viz-motion.js, viz-opt-detail.js, viz-opt-core.js, viz-opt-a.js,
   viz-opt-b.js, w3-viz.js. tests/w03-visualizer.test.cjs guards it. */
(function () {
  "use strict";
  if (!window.VizMotion || !window.VizOpt || !window.VizOptA || !window.VizOptB || !window.W3VIZ_DETAIL) return;   // the live step diagram stays
  function create(host, V, opts) {
    opts = opts || {};
    return window.VizOpt.create(host, V, {
      day: opts.day || window.W3VIZ_DAY, trace: !!opts.trace, pace: window.VizOpt.PACES.view,
      views: [
        { key: "trace", label: "Live trace", renderer: window.VizOptA.renderer() },
        { key: "lanes", label: "Sequence lanes", renderer: window.VizOptB.renderer() }
      ]
    });
  }
  window.W3Viz = { create: create };
  if (window.FDEViz && window.W3VIZ) {
    window.FDEViz.stepDiagram = function (host) { return create(host, window.W3VIZ, { trace: true, day: window.W3VIZ_DAY }); };
  }
})();
