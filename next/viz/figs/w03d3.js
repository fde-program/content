/* Week 3 Day 3 figure (viz/figkit.js). Text from w03d3's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d3 = { parts: [
  { template: "ladder", tab: "Framework landscape", alt: "The 2026 agent framework landscape",
    card: { k: "The decision", lines: [
      { at: 0, lit: 0, text: "DECISION  \"which agent framework do we standardize on?\"" },
      { at: 0, lit: 0, text: "2026 board: 4 live options · none dominates · pick on axes" }] },
    frame: "The agent loop: model → tool calls → repeat",
    rungs: [
      { at: 1, t: "LangChain / LangGraph 1.0", d: "create_agent + middleware → durable graph runtime" },
      { at: 2, t: "OpenAI Agents SDK", d: "Agents · handoffs · guardrails · sessions · tracing" },
      { at: 3, cls: "side", t: "Handoff =", d: "transfer_to_refund_agent" },
      { at: 4, t: "CrewAI 1.15 (standalone)", d: "Crews: autonomous, role-based · Flows: @start/@listen, deterministic" },
      { at: 5, t: "Microsoft Agent Framework 1.0", d: "AutoGen ⊕ Semantic Kernel · agents + graph workflows" },
      { at: 6, cls: "key", t: "Decision axes", d: "Control model · provider lock-in · enterprise/state features · ecosystem maturity" },
      { at: 7, cls: "side", t: "First ask: does this even need an agent?", d: "Write a function to handle it, then do that instead" }] }
] };
