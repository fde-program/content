/* Week 2 Day 4 figure (viz/figkit.js). Text from w02d4's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w02d4 = { parts: [
  { template: "ladder", tab: "RAG evaluation", alt: "RAG evaluation: two halves, four metrics",
    card: { k: "One test case", lines: [
      { at: 0, lit: 0, text: "QUERY  \"How long do refunds take?\"" },
      { at: 0, lit: 0, text: "+ reference answer (ground truth)" },
      { at: 0, lit: 0, text: "→ retrieve top-k chunks → generate" }] },
    frame: "Retriever → retrieved context → LLM generation → response",
    rungs: [
      { at: 1, t: "Context recall", d: "Retrieval side: all needed info retrieved?" },
      { at: 2, t: "Context precision", d: "Retrieval side: relevant chunks ranked high?" },
      { at: 3, t: "Faithfulness", d: "Generation side: claims grounded in context?" },
      { at: 4, cls: "side", t: "LLM-as-judge", d: "Extract claims → verify. The engine under the scores." },
      { at: 5, t: "Noise sensitivity", d: "Errors under noisy context (lower is better)" },
      { at: 6, t: "Seven failure points", d: "FP1/FP2 = retrieval · FP4 = generation" },
      { at: 7, cls: "key", t: "Report by stage", d: "Lead with faithfulness + recall" }] }
] };
