/* Week 3 Day 1 figure (viz/figkit.js). Text from w03d1's chapters; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d1 = { parts: [
  { template: "ladder", tab: "Week 3 · one agent, built a part at a day", alt: "Week 3 · one agent, built a part at a day: The week's tech, What a client changes, Tickets, Your first agent, Your project",
    rungs: [
      { at: 0, t: "The week's tech", d: "loop · who is asking · checks · approval · memory · gaps. Each part answers a question the client cares about, and is built on the day shown." },
      { at: 1, t: "What a client changes", d: "the same parts, weighted by the client's work. The questions about the client's work decide what each part has to do." },
      { at: 2, t: "Tickets", d: "sign · backlog · keep. Given, when, then criteria with a no case and a failure. Compliance items are never backlogged." },
      { at: 3, t: "Your first agent", d: "create_agent + ChatAnthropic + two read tools. Tool names and descriptions decide which tool runs." },
      { at: 4, cls: "key", t: "Your project", d: "the client ask, tickets, first agent. Your own client's needs, tickets for sign-off, and your first agent." }] }
] };
