/* Week 1 Day 3 figure (viz/figkit.js). Text from w01d3's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w01d3 = { parts: [
  { template: "ladder", tab: "Prompt anatomy", alt: "One engineered prompt, part by part",
    card: { k: "One real engineered prompt", lines: [
      { at: 1, lit: 0, text: "SYSTEM    you are a solicitation extractor · JSON only · never invent" },
      { at: 2, lit: 0, text: "EXAMPLES  …due 31 Mar 2026… → {\"due_date\":\"2026-03-31\"}" },
      { at: 3, lit: 0, text: "REASON    think in scratch, then emit only the JSON" },
      { at: 4, lit: 0, text: "USER      { the incoming RFP text }" },
      { at: 5, lit: 0, text: "→ {\"solicitation_number\":\"…\", \"due_date\":\"…\", \"set_aside\":\"…\"}" }] },
    rungs: [
      { at: 1, t: "System prompt", d: "Role, rules, format" },
      { at: 2, t: "Few-shot examples", d: "Zero, then one, then a few" },
      { at: 3, t: "Reasoning scaffold", d: "Chain-of-thought" },
      { at: 4, t: "User input slot", d: "Plus grounded context" },
      { at: 5, t: "Structured output", d: "A JSON schema" },
      { at: 6, cls: "key", t: "Eval set", d: "Measure, then iterate" }] },
  { template: "ladder", tab: "Ask to spec", alt: "A vague client ask turned into a testable spec",
    rungs: [
      { at: 0, cls: "req", t: "Vague client ask", d: "&ldquo;Can the AI just read these solicitations and pull out the important stuff so we triage faster?&rdquo;" },
      { at: 1, t: "Interrogate along 3 lenses", d: "Turn each vague noun into a concrete requirement" },
      { at: 2, t: "Structured? What shape must come back", d: "Return JSON <code>{priority, dept, due_date, summary}</code>, a typed extraction schema" },
      { at: 3, t: "Deterministic? Same input, same answer?", d: "Temperature 0, fixed schema. Same solicitation, same triage: two analysts must agree." },
      { at: 4, t: "Grounded? Which facts from the document", d: "Cite the solicitation section each field came from. Return null, never an invented deadline." },
      { at: 5, cls: "key", t: "Buildable spec", d: "Schema, temp 0, grounding, eval set. This is your Part 1 prompt." }] }
] };
