/* Week 2 Day 5 figure (viz/figkit.js). Text from w02d5's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w02d5 = { parts: [
  { template: "ladder", tab: "End-to-end RAG", alt: "End-to-end RAG, measured by the harness",
    card: { k: "Documents / corpus", lines: [
      { at: 0, lit: 0, text: "raw text in — grounded answer out" },
      { at: 0, lit: 0, text: "pipeline: chunk → index → retrieve → rerank → generate" }] },
    rungs: [
      { at: 1, t: "Recursive splitter", d: "Chunk" },
      { at: 2, t: "Embed → HNSW index", d: "Approximate search" },
      { at: 3, t: "Bi-encoder retrieve ~100", d: "A wide, cheap net" },
      { at: 4, t: "Cross-encoder rerank → top-k", d: "Precision where it counts" },
      { at: 5, t: "Generate", d: "A grounded answer" },
      { at: 6, cls: "key", t: "Ragas eval harness", d: "Four metrics score what the pipeline produced" },
      { at: 7, cls: "side", t: "Synthetic test set", d: "TestsetGenerator, from your own documents" }] }
] };
