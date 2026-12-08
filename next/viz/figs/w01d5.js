/* Week 1 Day 5 figure (viz/figkit.js). Text from w01d5's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w01d5 = { parts: [
  { template: "ladder", tab: "The client", alt: "The LLM API client, built in layers",
    card: { k: "Config, loaded once at boot", lines: [
      { at: 0, lit: 0, text: "MODEL     = claude-haiku-5-5        # chosen Tue" },
      { at: 0, lit: 0, text: "API_KEY   = env(\"ANTHROPIC_KEY\")     # never in code" },
      { at: 0, lit: 0, text: "TIMEOUT_S = 20   MAX_TOKENS = 512" }] },
    frame: "LLM API client, the seam you own",
    rungs: [
      { at: 1, t: "Config", d: "Key from env, defaults" },
      { at: 2, t: "Model adapter", d: "One interface" },
      { at: 3, t: "Request builder", d: "Plus the token budget" },
      { at: 4, t: "Resilient transport", d: "Timeout, retry", viz: "timeout" },
      { at: 4, cls: "ext", t: "LLM provider API", d: "Claude or Bedrock" },
      { at: 5, cls: "side", t: "Streaming", d: "Time to first token, partial output, cancel", viz: "ttft" },
      { at: 6, t: "Validator", d: "The guardrail" },
      { at: 7, t: "Logger", d: "Metrics, never secrets or PII" },
      { at: 8, cls: "key", t: "Assembled", d: "What you code-review on Friday, layer by layer" }] }
] };
