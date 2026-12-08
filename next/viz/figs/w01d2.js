/* Week 1 Day 2 figure (viz/figkit.js). Text from w01d2's diagram data and lesson; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w01d2 = { parts: [
  { template: "scorecard", tab: "Pick the model", alt: "Scorecard for one task",
    task: { t: "Summarize a 40-page RFP into JSON", m: "About 50k calls a day, US-only data residency" },
    cands: [
      { id: "flag", name: "Flagship API", sub: "Opus class, US" },
      { id: "self", name: "Open-weight, self-hosted", sub: "Llama" },
      { id: "mid", name: "Mid-tier API", sub: "Sonnet or Flash class, US" }],
    axes: [
      { at: 1, label: "Capability", m: [["y", "Overkill"], ["m", "Good enough"], ["y", "Enough"]] },
      { at: 2, label: "Cost at volume", m: [["n", "Premium at volume"], ["y", "Infra only"], ["y", "Cheapest"]] },
      { at: 3, label: "Latency", m: [["m", "Slower"], ["m", "You size the hardware"], ["y", "Fast tier"]] },
      { at: 4, label: "Context", m: [["y", "1M"], ["y", "Fits 40 pages"], ["y", "200K+"]] },
      { at: 5, label: "Tooling", m: [["y", "Native JSON"], ["m", "DIY parsing"], ["y", "Native JSON"]] },
      { at: 6, label: "Residency", m: [["y", "BAA, US region"], ["y", "Full control"], ["y", "BAA, US region"]] }],
    out: { flag: { at: 2, why: "Out on cost" }, self: { at: 7, why: "Ops you don't need" } },
    pick: { id: "mid", at: 7 },
    seam: { at: 7, t: "Keep it swappable", d: "The pick sits behind one thin interface: build the request, send it, parse it. A model swap becomes a config change and a re-run of your evals." } },
  { template: "ladder", tab: "Call it reliably", alt: "One model call, start to finish",
    rungs: [
      { at: 0, cls: "req", t: "The request", d: '<code>POST /v1/messages</code> with <code>"stream": true</code>, over the network to a shared, metered service that can fail' },
      { at: 1, t: "Stream the tokens", d: "First words in about 0.4 s instead of a blank 12 s. Users feel time to first token.", viz: "ttft" },
      { at: 2, cls: "side", t: "Or batch it", d: "Nobody waiting? Run it async, often about half the price, and skip the live rate limits." },
      { at: 3, t: "Throttle yourself", d: "A gate under the provider's requests and tokens per minute. Don't send a call that will 429." },
      { at: 4, t: "Make the call, with a timeout", d: "LLM calls are slow and uneven, so the library's default timeout is the wrong one.", viz: "timeout" },
      { at: 5, cls: "side", t: "Retry 429 and 5xx only", d: "Try 1 at once, then wait up to 1 s, 2 s, 4 s (full jitter), 4 tries at most. A 4xx is never retried.", viz: "backoff" },
      { at: 6, cls: "key", t: "Same idempotency key every try", d: "A retry of a call that already worked can't do the work twice." },
      { at: 7, t: "Two places it can end", ends: { ok: ["200", "Ship the result"], fb: ["Out of tries, or a 4xx", "The fallback you chose"], never: "Never an exception the user sees." } }] }
] };
