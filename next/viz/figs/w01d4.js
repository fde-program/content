/* Week 1 Day 4 figure (viz/figkit.js). Text from w01d4's diagram data; bar lengths are the token counts in that data. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w01d4 = { parts: [
  { template: "budget", tab: "Trim the window", alt: "The same context window, trimmed lever by lever", max: 12500,
    key: "Each row is the same window. Dark is input you pay for; the rest is room to answer.",
    rows: [
      { at: 0, label: "Raw, everything", tokens: 12000, inText: "~12k in, mostly repeat or irrelevant", room: "" },
      { at: 1, label: "Cache the prefix", tokens: 7000, inText: "~7k in, prefix cached", room: "Room to answer" },
      { at: 2, label: "Compress history", tokens: 4000, inText: "~4k in", room: "More room" },
      { at: 3, label: "Assemble only what's needed", tokens: 2400, inText: "~2.4k in", room: "Lots of room" }],
    call: { at: 4, t: "API call, about 2,400 tokens", d: "cost = (in + out) × price" } },
  { template: "ladder", tab: "Check the output", alt: "A raw model response checked before it ships",
    card: { k: "Asked for JSON {total, due_date, vendor}. Got:", lines: [
      { at: 0, lit: 0, text: "Sure! Here's the data:  {\"total\": \"1,250.00\", \"vendor\": \"ACME\"}" }] },
    rungs: [
      { at: 0, cls: "req", t: "Model output", d: "Generated text, not guaranteed" },
      { at: 0, t: "Validate the shape", d: "Schema check before you act on it" },
      { at: 1, cls: "side", t: "Retry, feeding the error back", d: "Bounded: 1 to 3 tries, never an infinite loop" },
      { at: 2, t: "Grounded and cited?", d: "Valid shape isn't valid facts" },
      { at: 3, t: "Two places it can end", ends: { ok: ["Pass", "Ship it"], fb: ["Refused or out of tries", "Safe fallback"], never: "Never ship a wrong answer confidently." } }] }
] };
