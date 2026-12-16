/* Week 3 Day 4 figure (viz/figkit.js). Text from w03d4's chapters; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d4 = { parts: [
  { template: "ladder", tab: "Memory you can see, and gaps you can name", alt: "Memory you can see, and gaps you can name: Two kinds of memory, What may be kept, Testing memory, Gaps in the data, Your project",
    rungs: [
      { at: 0, t: "Two kinds of memory", d: "thread · store. The checkpointer keeps the conversation; the store keeps the clerk, in a namespace your server builds." },
      { at: 1, t: "What may be kept", d: "allowlist · retention · approver · see and clear. The client signs what is kept; users see and clear all of it." },
      { at: 2, t: "Testing memory", d: "carries over · stays with its owner · allowlist · clear. Tests check the store and what the model was sent, not the reply." },
      { at: 3, t: "Gaps in the data", d: "not_migrated · not_applicable · unknown. A missing field stays missing in the draft; acting alone is the client's call." },
      { at: 4, cls: "key", t: "Your project", d: "memory and gap checks for what your client signed. The save path, view and clear, gap statuses and your short answer." }] }
] };
