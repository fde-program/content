/* Week 3 Day 2 figure (viz/figkit.js). Text from w03d2's chapters; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d2 = { parts: [
  { template: "ladder", tab: "Safe read tools · checks around every call", alt: "Safe read tools · checks around every call: The business need, Input and identity, Refusals and failures, Deny by default, Your project",
    rungs: [
      { at: 0, t: "The business need", d: "who may see · cost of a wrong answer · audit · patience. Code that decides, whatever the model writes, meets all four." },
      { at: 1, t: "Input and identity", d: "schema on every argument · the user from your server. Runtime context carries the signed-in user beside the conversation." },
      { at: 2, t: "Refusals and failures", d: "results the model can explain · bugs still raise. One wrap_tool_call turns refusals and expected failures into tool results." },
      { at: 3, t: "Deny by default", d: "notes are data · only a match says yes. What a fooled agent can do is what your code allows." },
      { at: 4, cls: "key", t: "Your project", d: "the same checks on your two read tools. Signed tickets, schemas, runtime context and deny by default." }] }
] };
