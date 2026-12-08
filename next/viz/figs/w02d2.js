/* Week 2 Day 2 figure (viz/figkit.js). Text from w02d2's diagram data; no new content. */
(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w02d2 = { parts: [
  { template: "ladder", tab: "Embedding pipeline", alt: "Embedding pipeline, text to ranked match",
    card: { k: "One chunk, one vector", lines: [
      { at: 0, lit: 0, text: "CHUNK  \"to reset your password, open Settings -> Security\"" },
      { at: 0, lit: 0, text: "embed()  ->  [ 0.021, -0.134, 0.087, 0.004, ... ]" },
      { at: 0, lit: 0, text: "ONE fixed-length vector  ·  same length for any input" }] },
    rungs: [
      { at: 0, cls: "req", t: "Embedding vector", d: "[ 0.021, -0.134, 0.087, ... ]" },
      { at: 1, t: "Dims: 1024 / 512 / 256", d: "A budget: more nuance, more storage" },
      { at: 2, t: "Matryoshka", d: "Cut the tail to 256 dims (re-normalize if manual)" },
      { at: 3, t: "Similarity metric", d: "cosine · dot / inner product · L2. Fixed at index creation." },
      { at: 4, t: "HNSW graph", d: "High recall, fast query; slow build, more memory" },
      { at: 5, cls: "side", t: "IVFFlat lists", d: "Probe a subset: lighter, lower recall" },
      { at: 6, t: "Vector stores", d: "pgvector · Chroma · Pinecone" },
      { at: 7, cls: "key", t: "Sparse + dense = hybrid", d: "Sparse indexes use dotproduct" }] }
] };
