/* Stands in for viz/stepdiagram.js (set, part, step). Load order: w03dN-viz.js, viz-motion.js, viz-opt-detail.js,
   viz-opt-core.js, viz-opt-a.js, viz-opt-b.js, then this file. */
(function () {
  "use strict";
  if (!window.VizMotion || !window.VizOpt || !window.VizOptA || !window.VizOptB || !window.W3VIZ_DETAIL) return;   // the step diagram stays
  // still: the whole day's map stays in view, and both views set apart the parts a step uses (VizMotion.usedBy).
  function create(host, V, opts) {
    opts = opts || {};
    return window.VizOpt.create(host, V, {
      day: opts.day || window.W3VIZ_DAY, trace: !!opts.trace, pace: window.VizOpt.PACES.view,
      views: [
        { key: "trace", label: opts.still ? "Diagram" : "Live trace", renderer: window.VizOptA.renderer({ still: opts.still }) },
        { key: "lanes", label: opts.still ? "Lanes" : "Sequence lanes", renderer: window.VizOptB.renderer({ still: opts.still }) }
      ]
    });
  }
  window.W3Viz = { create: create };
  if (window.FDEViz && window.W3VIZ) {
    window.FDEViz.stepDiagram = function (host, _diagrams, o) { return create(host, window.W3VIZ, { trace: true, day: window.W3VIZ_DAY, still: !!(o && o.still) }); };
  }
})();
