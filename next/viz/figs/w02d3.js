/* Week 2 Day 3 figure (viz/figkit.js). Text from w02d3's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w02d3 = { parts: [
  { template: "ladder", tab: "Hybrid retrieval", alt: "Two-stage hybrid retrieval pipeline",
    card: { k: "The query", lines: [
      { at: 0, lit: 0, text: "QUERY  \"How to catch an Alaskan Pollock\"" },
      { at: 0, lit: 0, text: "intent: fishing  ·  exact term: \"Alaskan Pollock\"" }] },
    rungs: [
      { at: 1, t: "Dense, semantic", d: "Meaning and synonyms; misses exact terms" },
      { at: 2, cls: "side", t: "Sparse, BM25 lexical", d: "Exact keywords and IDs; misses meaning" },
      { at: 3, t: "Fuse, normalize first", d: "alpha · dense + (1−alpha) · sparse" },
      { at: 4, cls: "side", t: "…or RRF", d: "Σ 1/(k+rank), scale-robust" },
      { at: 5, t: "Wide candidate set", d: "~100 + 100. Stage 1: high recall" },
      { at: 6, t: "Cross-encoder re-rank", d: "Cohere Rerank 3.5. Stage 2: restores precision" },
      { at: 6, cls: "key", t: "Final top-k", d: "→ LLM" },
      { at: 7, cls: "side", t: "Late interaction (ColBERT)", d: "Per-token embeddings, MaxSim, at the rerank stage" },
      { at: 7, cls: "side", t: "pgvector native hybrid", d: "vector + sparsevec columns" }] }
] };
