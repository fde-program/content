(window.FDEViz = window.FDEViz || {}).figs = window.FDEViz.figs || {};
window.FDEViz.figs.w02d1 = { parts: [
  { template: "ladder", tab: "RAG pipeline", alt: "RAG pipeline, corpus to grounded answer",
    card: { k: "The query", lines: [
      { at: 0, lit: 0, text: "QUERY  \"how do I rotate the API key?\"" },
      { at: 0, lit: 0, text: "corpus = 5,000 pages · far past a 200K window" },
      { at: 0, lit: 0, text: "→ retrieve the right few chunks → answer, grounded" }] },
    rungs: [
      { at: 0, cls: "req", t: "Your corpus", d: "Non-parametric memory" },
      { at: 0, cls: "side", t: "LLM weights, frozen", d: "Parametric memory" },
      { at: 1, t: "Retrieval vs fine-tuning?", d: "Retrieval for changing facts, fine-tuning for voice. If the corpus fits under ~200K tokens, paste it in." },
      { at: 2, t: "Ingest", d: "① Load · ② Split · ③ Embed · ④ Index" },
      { at: 3, t: "Split: recursive ★", d: "Paragraphs, then lines, then words, then characters. The default for prose." },
      { at: 3, cls: "side", t: "Fixed-size or semantic", d: "The other two families" },
      { at: 4, t: "chunk_overlap 10–20%", d: "A fact cut at a boundary survives in the next chunk" },
      { at: 5, t: "Embeddings → vectors", d: "Titan V2: 1024 · 512 · 256d · Matryoshka: shrink dims" },
      { at: 6, t: "Vector store", d: "pgvector HNSW / IVFFlat · Chroma (MiniLM 384d)" },
      { at: 7, cls: "req", t: "The user's question" },
      { at: 7, t: "Question → vector", d: "Same embedding model as the chunks" },
      { at: 7, t: "Search the store: dense + BM25", d: "Nearest vectors, plus the question's exact words" },
      { at: 7, cls: "key", t: "Top-k chunks come back", d: "→ grounded answer" }] }
] };
