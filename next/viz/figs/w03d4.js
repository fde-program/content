/* Week 3 Day 4 figure (viz/figkit.js). Text from w03d4's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d4 = { parts: [
  { template: "ladder", tab: "Agent memory", alt: "Agent memory in two tiers",
    card: { k: "One agent turn", lines: [
      { at: 0, lit: 0, text: "user: \"remind me what we decided about the auth migration\"" },
      { at: 0, lit: 0, text: "the model is stateless — memory is infrastructure you build around it" },
      { at: 0, lit: 0, text: "two tiers: short-term (in-window, this thread) · long-term (external)" }] },
    frame: "Context window, short-term: the main context (RAM)",
    rungs: [
      { at: 1, t: "System instructions", d: "Read-only" },
      { at: 1, t: "Message history", d: "This thread ↑ grows" },
      { at: 2, cls: "side", t: "⚠ Won't fit", d: "Trim or summarize" },
      { at: 3, cls: "ext", t: "External store", d: "Long-term (disk): outside the window, any thread" },
      { at: 4, t: "Namespace + key", d: "Folder / filename" },
      { at: 5, t: "Semantic · episodic · procedural", d: "Three flavors of memory" },
      { at: 6, cls: "side", t: "Working-context block", d: "Edited via function calls" },
      { at: 7, cls: "key", t: "In practice", d: "OpenAI Sessions (short-term) · Anthropic memory tool /memories (long-term): complementary" }] }
] };
