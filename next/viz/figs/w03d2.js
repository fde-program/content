/* Week 3 Day 2 figure (viz/figkit.js). Text from w03d2's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d2 = { parts: [
  { template: "ladder", tab: "MCP", alt: "MCP: one protocol, many servers",
    rungs: [
      { at: 0, cls: "req", t: "Host", d: "The AI application" },
      { at: 1, t: "Client A ↔ Server · Files", d: "One client per server, a 1:1 wire" },
      { at: 1, t: "Client B ↔ Server · GitHub", d: "Each server exposes resources, tools and prompts" },
      { at: 2, t: "Server offers", d: "Tools: model-controlled · Resources: app-controlled · Prompts: user-controlled" },
      { at: 2, cls: "side", t: "Client offers", d: "Sampling · Roots · Elicitation" },
      { at: 3, t: "tools/list → tools/call", d: "Name + arguments (JSON Schema)" },
      { at: 4, t: "Result", d: "content[] + structuredContent · isError:true = tool error" },
      { at: 5, t: "Transport", d: "stdio (local subprocess) · Streamable HTTP (POST + optional SSE)" },
      { at: 6, t: "2025-11-25 baseline", d: "initialize → capabilities" },
      { at: 7, cls: "key", t: "⚠ Human in the loop", d: "Tools = arbitrary code" },
      { at: 8, cls: "side", t: "Latest published: 2026-07-28", d: "2025-11-25 = deployed compatibility baseline" }] }
] };
