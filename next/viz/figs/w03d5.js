/* Week 3 Day 5 figure (viz/figkit.js). Text from w03d5's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w03d5 = { parts: [
  { template: "ladder", tab: "Production agent", alt: "A production single agent, assembled",
    card: { k: "Three arguments make a working agent", lines: [
      { at: 1, lit: 1, text: "agent = create_agent(model=\"anthropic:claude-sonnet-5-5\", tools=[...])" },
      { at: 1, lit: 1, text: "agent.invoke({\"messages\":[{\"role\":\"user\",\"content\":\"Where is order 8812?\"}]})" }] },
    frame: "The agent loop · LangGraph runtime: model → tools → no more calls → answer",
    rungs: [
      { at: 2, t: "Middleware", d: "One concern each, composes freely" },
      { at: 3, t: "Hooks", d: "before_agent · before_model · wrap_model_call · after_model · wrap_tool_call · after_agent" },
      { at: 4, t: "Built-ins", d: "HumanInTheLoop · PII · Summarization · ModelCallLimit · ToolCallLimit · ModelFallback · ToolRetry" },
      { at: 5, t: "response_format", d: "→ typed object (Pydantic)" },
      { at: 6, t: "MCPAdapter", d: ".list_tools() → tools" },
      { at: 7, cls: "side", t: "stdio", d: "Local subprocess · JSON-RPC over stdin/stdout" },
      { at: 7, cls: "side", t: "Streamable HTTP", d: "Remote endpoint · single URL · optional SSE" },
      { at: 8, cls: "key", t: "Production single agent", d: "Loop + middleware + response_format + MCP" }] }
] };
