/* Week 3 Day 1 figure (viz/figkit.js). Text from w03d1's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d1 = { parts: [
  { template: "ladder", tab: "The agentic loop", alt: "The agentic loop: reason, act, observe",
    card: { k: "The loop, in code", lines: [
      { at: 5, lit: 5, text: "while stop_reason == tool_use:" },
      { at: 5, lit: 5, text: "  run tool → tool_result → re-send" },
      { at: 5, lit: 5, text: "exit on end_turn / max_tokens" }] },
    rungs: [
      { at: 0, cls: "req", t: "Augmented LLM", d: "Base model + retrieval · tools · memory. The model drives all three." },
      { at: 1, t: "Thought", d: "Reasoning trace: plan · track · re-plan" },
      { at: 2, t: "Action", d: "Structured call → external source" },
      { at: 2, t: "Observation", d: "The result feeds the next thought" },
      { at: 3, cls: "side", t: "Workflow vs agent", d: "Predefined code paths, or the model directs its own control" },
      { at: 4, t: "Tool-use contract", d: "The model emits a schema-validated request; it never executes" },
      { at: 5, t: "The agentic loop", d: "A while on stop_reason" },
      { at: 6, cls: "side", t: "Client vs server tools", d: "Client tools: you run them. Server tools: the provider runs the loop, pause_turn to continue." },
      { at: 7, cls: "key", t: "tool_choice", d: "auto · any/required · tool (named) · none" }] }
] };
