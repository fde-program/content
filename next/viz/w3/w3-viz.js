/* Stands in for viz/stepdiagram.js (set, part, step). Load order: w03dN-viz.js, viz-motion.js, viz-opt-detail.js,
   viz-opt-core.js, viz-opt-a.js, viz-opt-b.js, then this file. */
(function () {
  "use strict";
  if (!window.VizMotion || !window.VizOpt || !window.VizOptA || !window.VizOptB || !window.W3VIZ_DETAIL) return;   // the step diagram stays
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
