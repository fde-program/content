/* Week 3 Day 3 figure (viz/figkit.js). Text from w03d3's chapters; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d3 = { parts: [
  { template: "ladder", tab: "A person approves every write", alt: "A person approves every write: The approval, The pause, Surviving the night, One booking, Your project",
    rungs: [
      { at: 0, t: "The approval", d: "visible · human · before · a reason on reject. Design A pauses before the real write; the paused run waits in the checkpointer." },
      { at: 1, t: "The pause", d: "approve · edit · reject. HumanInTheLoopMiddleware, per call, answered by interrupt id." },
      { at: 2, t: "Surviving the night", d: "database checkpointer · drafts table you own. Write the decision before resuming, and resume only a waiting interrupt." },
      { at: 3, t: "One booking", d: "permission first · one key per request. The guard runs before review; the tool checks again; a retry returns the first booking." },
      { at: 4, cls: "key", t: "Your project", d: "one write behind a check, an approval and a key. Your design paragraph, the pause, the record and the key." }] }
] };
