/* rag.js: the Week 2 retrieval demos, one template for every lesson that teaches RAG. See next/viz/registry.json.
   Ported from assets/js/interactive-rag.js (the current site). All client-side with baked sample data; the live
   search panels of the current site are left out because the new site calls no backend from a lesson.
   Each demo is declared by markup and set up on load:
     <div class="ix-chunk" data-overlap="1" data-strategy="1"></div>    where a split lands, and what overlap recovers
     <div class="ix-sim" data-mode="dims"></div>                         cut the vector, watch the right match lose its margin
     <div class="ix-retrieve" data-scenario="apikey|partno" data-mode="hybrid|alpha|rerank|biencoder"></div>
     <div class="ix-dims"></div>                                         vector size against accuracy and storage, by corpus size
     <div class="ix-precision"></div>                                    context precision at k
     <div class="ix-faith" data-scenario="refund"></div>                 faithfulness, claim by claim
     <div class="ix-ragas"></div>                                        a scorecard split by retrieval and generation
   Styles: rag.css, on the shell tokens. */
(function () {
  const esc = (s) => (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const norm = (a) => Math.sqrt(dot(a, a));
  const cosine = (a, b) => { const d = norm(a) * norm(b); return d ? dot(a, b) / d : 0; };

  /* ---------- 1. CHUNK SPLITTER ------------------------------------------ */
  // A real (small) recursive/fixed splitter over a baked document. Shows where
  // each strategy cuts, whether the retry fact survives in one chunk, and what
  // overlap costs in repeated text.
  const SAMPLE_DOC =
    "A retry is attempted with exponential backoff. The base delay doubles each " +
    "attempt and is capped at eight seconds. The maximum retry count is 5, after " +
    "which the job is marked failed and moved to the dead-letter queue. Operators " +
    "are paged only when the dead-letter queue depth exceeds fifty messages.";

  // char-based splitter; approximates tokens at ~4 chars/token for the labels.
  function splitFixed(text, size, overlap) {
    const out = []; let i = 0;
    while (i < text.length) { out.push(text.slice(i, i + size)); if (i + size >= text.length) break; i += Math.max(1, size - overlap); }
    return out;
  }
  function splitRecursive(text, size, overlap) {
    // hierarchical: sentences, then merge greedily up to size, keep overlap tail.
    const sents = text.match(/[^.!?]+[.!?]+\s*/g) || [text];
    const chunks = []; let cur = "";
    for (const s of sents) {
      if ((cur + s).length > size && cur) {
        chunks.push(cur.trim());
        const tail = overlap > 0 ? cur.slice(Math.max(0, cur.length - overlap)) : "";
        cur = tail + s;
      } else cur += s;
    }
    if (cur.trim()) chunks.push(cur.trim());
    return chunks;
  }
  // the fact a question will ask about; it has to land whole in one chunk.
  const FACT = "maximum retry count is 5, after which the job is marked failed";

  function chunkWidget(elist) {
    elist.forEach(el => {
      const custom = el.dataset.doc && el.dataset.doc !== "sample";
      const doc = custom ? el.dataset.doc : SAMPLE_DOC;
      const showStrat = el.dataset.strategy !== "0";
      const showOverlap = el.dataset.overlap !== "0";
      let strat = 0; // Fixed first: it is the split that can cut the fact, and the tab below says so.
      el.innerHTML =
        `<p class="demo-k">Try it <span>chunk the document · watch the boundaries move</span></p>` +
        (showStrat ? `<div class="rag-tabs" role="group" aria-label="Splitting strategy">${["Fixed", "Recursive"].map((s, i) =>
          `<button type="button" class="chip rag-tab${i === strat ? " on" : ""}" aria-pressed="${i === strat}" data-s="${i}">${s}</button>`).join("")}</div>` : "") +
        `<div class="ix-grid rag-controls">` +
        `<label>chunk size (chars) <b class="cz-v">160</b><input class="demo-range ix-range cz" type="range" min="60" max="300" value="160"></label>` +
        (showOverlap ? `<label>overlap (chars) <b class="ov-v">0</b><input class="demo-range ix-range ov" type="range" min="0" max="80" value="0"></label>` : "") +
        `</div>` +
        `<div class="rag-note cz-note" aria-live="polite"></div>` +
        `<div class="rag-chunks"></div>`;
      const czR = el.querySelector(".cz"), ovR = el.querySelector(".ov");
      const czV = el.querySelector(".cz-v"), ovV = el.querySelector(".ov-v");
      const box = el.querySelector(".rag-chunks"), note = el.querySelector(".cz-note");
      const tabs = Array.from(el.querySelectorAll(".rag-tab"));
      function render() {
        const size = +czR.value; czV.textContent = size;
        const ov = ovR ? +ovR.value : 0; if (ovV) ovV.textContent = ov;
        const chunks = strat === 0 ? splitFixed(doc, size, ov) : splitRecursive(doc, size, ov);
        box.innerHTML = chunks.map((c, i) =>
          `<div class="rag-chunk rag-c${i % 6}">` +
          `<span class="rag-chunk-h">chunk ${i + 1} · ~${Math.ceil(c.length / 4)} tok</span>` +
          `<div>${esc(c)}</div></div>`).join("");
        // what overlap costs: characters stored more than once.
        const stored = chunks.reduce((s, c) => s + c.length, 0);
        const repeat = Math.max(0, stored - doc.trim().length);
        const cost = repeat ? ` Overlap stores <b>${repeat}</b> characters twice (~${Math.ceil(repeat / 4)} tokens, ${Math.round(repeat / doc.length * 100)}% of the document) in ${chunks.length} chunks.` : ` ${chunks.length} chunks, no text stored twice.`;
        if (custom) { note.innerHTML = cost.trim(); return; }
        const whole = chunks.some(c => c.includes(FACT));
        if (whole && ov === 0) note.innerHTML = `<span class="ok">✓ Intact.</span> No boundary falls inside "the maximum retry count is <b>5</b>…", so one chunk can answer it.` + cost;
        else if (whole) note.innerHTML = `<span class="ok">✓ Recovered.</span> Overlap put "the maximum retry count is <b>5</b>…" back in one chunk.` + cost + (repeat > doc.length * 0.25 ? ` That is a lot of repeated text to embed and pay for; try less overlap.` : "");
        else note.innerHTML = `<span class="bad">⚠ Split fact.</span> A boundary cuts "the maximum retry count is 5, after which…", so no single chunk holds the answer. Raise overlap, or switch to Recursive, which cuts at sentence ends.` + cost;
      }
      tabs.forEach(t => t.addEventListener("click", () => { strat = +t.dataset.s; tabs.forEach(x => { x.classList.toggle("on", x === t); x.setAttribute("aria-pressed", String(x === t)); }); render(); }));
      czR.addEventListener("input", render); if (ovR) ovR.addEventListener("input", render);
      render();
    });
  }

  /* ---------- 2. SHORTER VECTORS: does the right match still win? ------- */
  // Baked 6-dim toy vectors, three pairs of paraphrases. Pick a query, cut the
  // vector, and watch the margin between its paraphrase and the best wrong
  // phrase shrink until a wrong one ties or wins. Toy vectors: a real
  // Matryoshka model is trained so its leading dimensions carry the meaning.
  const PHRASES = {
    "how do I reset my password":        [0.62, 0.55, 0.10, 0.20, 0.05, 0.30],
    "steps to recover a forgotten login":[0.58, 0.60, 0.12, 0.18, 0.08, 0.28],
    "what is the refund policy":         [0.10, 0.12, 0.70, 0.55, 0.20, 0.15],
    "can I get my money back":           [0.12, 0.10, 0.66, 0.58, 0.18, 0.20],
    "the server room is on floor 3":     [0.15, 0.10, 0.10, 0.12, 0.72, 0.55],
    "where are the data-center machines": [0.18, 0.14, 0.12, 0.10, 0.68, 0.58],
  };
  const NAMES = Object.keys(PHRASES);
  const partner = (n) => NAMES[NAMES.indexOf(n) ^ 1]; // phrases are stored in paraphrase pairs
  function simWidget(elist) {
    elist.forEach(el => {
      el.innerHTML =
        `<p class="demo-k">Try it <span>cut the vector · does the right match still win?</span></p>` +
        `<div class="ix-grid"><label>query<select class="sim-a">${NAMES.map(p => `<option>${esc(p)}</option>`).join("")}</select></label></div>` +
        `<label class="sim-dimwrap">keep dimensions <b class="dm-v">6</b> / 6<input class="demo-range ix-range dm" type="range" min="1" max="6" value="6"></label>` +
        `<div class="sim-out" aria-live="polite"></div>`;
      const selA = el.querySelector(".sim-a"), dmR = el.querySelector(".dm"), dmV = el.querySelector(".dm-v");
      const out = el.querySelector(".sim-out");
      function render() {
        const q = selA.value, k = +dmR.value; dmV.textContent = k;
        const match = partner(q);
        const ranked = NAMES.filter(n => n !== q)
          .map(n => ({ n, s: cosine(PHRASES[q].slice(0, k), PHRASES[n].slice(0, k)) }))
          .sort((a, b) => b.s - a.s);
        const pos = ranked.findIndex(x => x.n === match);
        const gap = ranked[pos].s - ranked.find(x => x.n !== match).s;
        out.innerHTML = ranked.map((x, i) =>
          `<div class="rag-row${x.n === match ? " gold" : ""}"><span class="rag-score">${x.s.toFixed(3)}</span>` +
          `<span class="rag-doc">${i + 1}. ${esc(x.n)}${x.n === match ? ' <span class="rag-tag">right match</span>' : ""}</span></div>`).join("") +
          `<p class="rag-foot">` + (pos === 0 && gap >= 0.2
            ? `<span class="ok">Clear margin.</span> The right match leads the best wrong phrase by <b>${gap.toFixed(3)}</b>.`
            : pos === 0 && gap > 0.02
              ? `<span class="bad">Thin margin.</span> The right match still leads, but by only <b>${gap.toFixed(3)}</b>. On real data, a little noise could flip this.`
              : `<span class="bad">Cut too far.</span> At ${k} dimension${k > 1 ? "s" : ""} a wrong phrase ${pos === 0 ? "ties" : "beats"} the right match, so search returns the wrong chunk.`) +
          ` Shorter vectors are cheaper to store and search; the cost shows up as a shrinking margin before it shows up as a wrong answer. These are toy 6-number vectors; a real Matryoshka model is trained to keep meaning in its leading dimensions, so it degrades far more slowly.</p>`;
      }
      selA.addEventListener("change", render); dmR.addEventListener("input", render);
      render();
    });
  }

  /* ---------- 3. RETRIEVAL ENGINE (hybrid / alpha / rerank / biencoder) -- */
  // Baked scenarios. Each doc carries a dense (semantic) score, a sparse (BM25/
  // lexical) score and a rerank (cross-encoder) score, all 0..1, for the
  // scenario's exact-words query. `para` holds [dense, sparse] for a reworded
  // query with the same right answer; `hard` holds [dense, sparse, rerank] for a
  // query where both first-stage searches rank a near-miss above the answer.
  // Tuned so each single search fails one query and the fix is visible.
  const SCENARIOS = {
    apikey: {
      query: "how do I rotate the API key",
      gold: "d2",
      docs: [
        { id: "d1", t: "Credential rotation runbook: replacing secrets on a schedule", dense: .82, sparse: .10, rerank: .74 },
        { id: "d2", t: "Rotate the API key: generate a new key, update the secret, revoke the old", dense: .74, sparse: .95, rerank: .97 },
        { id: "d3", t: "API rate limits and throttling behavior", dense: .55, sparse: .60, rerank: .28 },
        { id: "d4", t: "How authentication tokens are validated on each request", dense: .60, sparse: .22, rerank: .40 },
        { id: "d5", t: "Onboarding: getting your first API key issued", dense: .48, sparse: .70, rerank: .35 },
        { id: "d6", t: "Incident postmortem: leaked key forced an emergency rotation", dense: .66, sparse: .58, rerank: .62 },
        { id: "d7", t: "Billing FAQ: how usage is metered per key", dense: .30, sparse: .45, rerank: .12 },
        { id: "d8", t: "Deprecation notice for the v1 keys endpoint", dense: .35, sparse: .52, rerank: .20 },
      ],
      para: { query: "how do I swap out an old access token for a fresh one",
        s: { d1: [.78, .48], d2: [.86, .45], d3: [.40, .15], d4: [.55, .60], d5: [.50, .52], d6: [.70, .20], d7: [.25, .30], d8: [.30, .35] } },
      hard: { query: "safe way to rotate keys without downtime",
        s: { d1: [.80, .62, .70], d2: [.62, .38, .95], d3: [.40, .35, .15], d4: [.58, .40, .35], d5: [.45, .50, .30], d6: [.78, .75, .55], d7: [.25, .30, .10], d8: [.34, .70, .25] } },
    },
    partno: {
      query: "part number BX-4471 torque spec",
      gold: "p3",
      docs: [
        { id: "p1", t: "Fastener torque guidelines for structural bolts", dense: .78, sparse: .30, rerank: .55 },
        { id: "p2", t: "General assembly and tightening procedures", dense: .70, sparse: .12, rerank: .30 },
        { id: "p3", t: "BX-4471 flange bolt — torque 42 Nm, grade 10.9", dense: .40, sparse: .98, rerank: .96 },
        { id: "p4", t: "Corrosion handling for coastal installations", dense: .35, sparse: .08, rerank: .10 },
        { id: "p5", t: "BX-4470 spec sheet (superseded)", dense: .38, sparse: .80, rerank: .44 },
        { id: "p6", t: "Choosing the right torque wrench for the job", dense: .58, sparse: .40, rerank: .33 },
        { id: "p7", t: "Material properties of grade 10.9 steel", dense: .52, sparse: .34, rerank: .48 },
        { id: "p8", t: "Warranty terms for replacement hardware", dense: .22, sparse: .18, rerank: .08 },
      ],
      para: { query: "how hard do I tighten the flange fasteners",
        s: { p1: [.80, .35], p2: [.60, .55], p3: [.86, .45], p4: [.30, .10], p5: [.62, .15], p6: [.60, .48], p7: [.50, .20], p8: [.20, .12] } },
    },
  };
  // one query's docs with its own dense/sparse/rerank scores.
  function queryDocs(sc, which) {
    if (which === "exact" || !sc[which]) return sc.docs;
    const s = sc[which].s;
    return sc.docs.map(d => ({ id: d.id, t: d.t, dense: s[d.id][0], sparse: s[d.id][1], rerank: s[d.id][2] == null ? d.rerank : s[d.id][2] }));
  }
  // dense and sparse scales differ, so each is divided by its top score before blending.
  function blendRank(docs, a) {
    const mxD = Math.max(...docs.map(d => d.dense)) || 1, mxS = Math.max(...docs.map(d => d.sparse)) || 1;
    return docs.map(d => ({ d, s: a * (d.dense / mxD) + (1 - a) * (d.sparse / mxS) })).sort((x, y) => y.s - x.s);
  }
  const goldRank = (ranked, gold) => ranked.findIndex(x => (x.d || x).id === gold) + 1;

  function retrieveWidget(elist) {
    elist.forEach(el => {
      const sc = SCENARIOS[el.dataset.scenario] || SCENARIOS.apikey;
      const mode = el.dataset.mode || "hybrid";
      const subs = { hybrid: "two queries · dense, BM25 and hybrid each rank them", alpha: "blend dense + sparse with α · find the band that serves both queries", rerank: "fused shortlist, then a cross-encoder re-rank · pick the shortlist size", biencoder: "the cheap wide net — did the gold chunk make the shortlist?" };
      const rank = (key) => sc.docs.slice().sort((a, b) => b[key] - a[key]);
      const chip = (d, score, extra) =>
        `<div class="rag-row${d.id === sc.gold ? " gold" : ""}">` +
        `<span class="rag-score">${score.toFixed(2)}</span>` +
        `<span class="rag-doc">${esc(d.t)}${d.id === sc.gold ? ' <span class="rag-tag">gold</span>' : ""}</span>${extra || ""}</div>`;
      const queryTabs = (label) => `<div class="rag-tabs" role="group" aria-label="${label}">` +
        [["exact", "Exact words"], ["para", "Reworded"]].map(([k, l], i) =>
          `<button type="button" class="chip rag-tab${i === 0 ? " on" : ""}" aria-pressed="${i === 0}" data-q="${k}">${l}</button>`).join("") + `</div>`;
      const bindTabs = (render) => {
        const tabs = Array.from(el.querySelectorAll(".rag-tab[data-q]"));
        tabs.forEach(t => t.addEventListener("click", () => { tabs.forEach(x => { x.classList.toggle("on", x === t); x.setAttribute("aria-pressed", String(x === t)); }); render(t.dataset.q); }));
      };
      const qText = (which) => which === "exact" || !sc[which] ? sc.query : sc[which].query;

      el.innerHTML = `<p class="demo-k">Try it <span>${subs[mode]}</span></p>` +
        (mode === "hybrid" || mode === "alpha" ? queryTabs("Query") : "") +
        `<div class="rag-query">query: <b class="rq-t"></b></div><div class="rt-body" aria-live="polite"></div>`;
      const body = el.querySelector(".rt-body"), qEl = el.querySelector(".rq-t");
      qEl.textContent = "“" + qText(mode === "rerank" && sc.hard ? "hard" : "exact") + "”";

      if (mode === "hybrid") {
        const methods = [["Dense only", 1], ["BM25 only", 0], ["Hybrid (½+½)", .5]];
        const ranksFor = (which) => methods.map(([, a]) => goldRank(blendRank(queryDocs(sc, which), a), sc.gold));
        const exactR = ranksFor("exact"), paraR = ranksFor("para");
        function render(which) {
          qEl.textContent = "“" + qText(which) + "”";
          const docs = queryDocs(sc, which);
          body.innerHTML = `<div class="rag-cols">` + methods.map(([h, a]) =>
            `<div class="rag-col"><div class="rag-col-h">${h}</div>` +
            blendRank(docs, a).slice(0, 4).map(x => chip(x.d, x.s)).join("") + `</div>`).join("") + `</div>` +
            `<p class="rag-note">Gold chunk's rank · exact-words query: dense <b>#${exactR[0]}</b>, BM25 <b>#${exactR[1]}</b>, hybrid <b>#${exactR[2]}</b> · reworded query: dense <b>#${paraR[0]}</b>, BM25 <b>#${paraR[1]}</b>, hybrid <b>#${paraR[2]}</b></p>` +
            `<p class="rag-foot">${which === "exact"
              ? "BM25 wins on the exact words; dense ranks a doc about the same idea above the answer. Switch to the reworded query."
              : "Reworded, the answer shares few words with the query, so BM25 drops it and dense wins."} Each search alone fails one of the two queries; hybrid puts the gold chunk first on both. The price: two indexes to build and keep in sync, and a blend weight to tune (Day 3).</p>`;
        }
        bindTabs(render); render("exact");
      }

      else if (mode === "alpha") {
        // the α values where both queries put the gold chunk first.
        const both = [];
        for (let i = 0; i <= 20; i++) { const a = i / 20; if (goldRank(blendRank(queryDocs(sc, "exact"), a), sc.gold) === 1 && goldRank(blendRank(queryDocs(sc, "para"), a), sc.gold) === 1) both.push(a); }
        const band = both.length ? `Both queries put the gold chunk first for α from <b>${both[0].toFixed(2)}</b> to <b>${both[both.length - 1].toFixed(2)}</b>.` : `No single α puts the gold chunk first on both queries.`;
        body.innerHTML = `<label class="sim-dimwrap">α (dense weight) <b class="al-v">0.50</b><input class="demo-range ix-range al" type="range" min="0" max="100" step="5" value="50"></label>` +
          `<div class="al-hint"></div><div class="al-list"></div><p class="rag-foot">${band} Outside that band one kind of query breaks. If your traffic mixes both, stay inside the band, or pick α per query as the lesson describes.</p>`;
        const alR = body.querySelector(".al"), alV = body.querySelector(".al-v"), list = body.querySelector(".al-list"), hint = body.querySelector(".al-hint");
        let which = "exact";
        function render() {
          const a = alR.value / 100; alV.textContent = a.toFixed(2);
          qEl.textContent = "“" + qText(which) + "”";
          const rE = goldRank(blendRank(queryDocs(sc, "exact"), a), sc.gold), rP = goldRank(blendRank(queryDocs(sc, "para"), a), sc.gold);
          const mark = (r) => r === 1 ? `<span class="ok">#1</span>` : `<span class="bad">#${r}</span>`;
          hint.innerHTML = `Gold chunk at α ${a.toFixed(2)}: exact words ${mark(rE)} · reworded ${mark(rP)}`;
          list.innerHTML = blendRank(queryDocs(sc, which), a).slice(0, 5).map(x => chip(x.d, x.s)).join("");
        }
        bindTabs((q) => { which = q; render(); });
        alR.addEventListener("input", render); render();
      }

      else if (mode === "rerank") {
        const docs = queryDocs(sc, sc.hard ? "hard" : "exact");
        const fusedAll = docs.map(d => ({ d, s: .5 * d.dense + .5 * d.sparse })).sort((a, b) => b.s - a.s);
        const goldBefore = goldRank(fusedAll, sc.gold);
        const sizes = [3, 6, docs.length];
        body.innerHTML = `<div class="rag-tabs" role="group" aria-label="Shortlist size">` + sizes.map((k, i) =>
          `<button type="button" class="chip rag-tab${i === 1 ? " on" : ""}" aria-pressed="${i === 1}" data-k="${k}">top ${k}${k === docs.length ? " (all)" : ""}</button>`).join("") +
          `</div><div class="rr-out"></div>`;
        const outEl = body.querySelector(".rr-out");
        function render(k) {
          const fused = fusedAll.slice(0, k);
          const reranked = fused.slice().sort((a, b) => b.d.rerank - a.d.rerank);
          const posBefore = {}; fused.forEach((x, i) => posBefore[x.d.id] = i);
          const goldAfter = goldRank(reranked, sc.gold);
          outEl.innerHTML = `<div class="rag-cols">` +
            `<div class="rag-col"><div class="rag-col-h">Fused top ${k} (before)</div>` +
            fused.map(x => chip(x.d, x.s)).join("") + `</div>` +
            `<div class="rag-col"><div class="rag-col-h">After cross-encoder</div>` +
            reranked.map((x, i) => {
              const delta = posBefore[x.d.id] - i;
              const tag = delta > 0 ? `<span class="rag-delta up">▲${delta}</span>` : delta < 0 ? `<span class="rag-delta down">▼${-delta}</span>` : `<span class="rag-delta">–</span>`;
              return chip(x.d, x.d.rerank, tag);
            }).join("") + `</div></div>` +
            `<p class="rag-foot">${goldAfter
              ? `<span class="ok">Lifted.</span> Both searches ranked a near-miss higher, so the gold chunk entered at #${goldBefore}; the cross-encoder reads query and doc together and moves it to <b>#${goldAfter}</b>.`
              : `<span class="bad">Cut before re-ranking.</span> The gold chunk entered at #${goldBefore}, below a top-${k} shortlist, so the re-ranker never sees it. No re-ranker can fix a recall miss.`}` +
            ` Cost: <b>${k}</b> cross-encoder passes for this one query, one per candidate. A bigger shortlist catches more answers and costs more on every query; that is why re-ranking runs on a shortlist, never the whole corpus.</p>`;
        }
        const tabs = Array.from(body.querySelectorAll(".rag-tab[data-k]"));
        tabs.forEach(t => t.addEventListener("click", () => { tabs.forEach(x => { x.classList.toggle("on", x === t); x.setAttribute("aria-pressed", String(x === t)); }); render(+t.dataset.k); }));
        render(6);
      }

      else if (mode === "biencoder") {
        const shortlist = 5;
        const ranked = rank("dense");
        const goldPos = ranked.findIndex(d => d.id === sc.gold);
        body.innerHTML = ranked.slice(0, 6).map((d, i) =>
          `<div class="rag-row${d.id === sc.gold ? " gold" : ""}${i < shortlist ? " kept" : " cut"}">` +
          `<span class="rag-score">${d.dense.toFixed(2)}</span>` +
          `<span class="rag-doc">${esc(d.t)}${d.id === sc.gold ? ' <span class="rag-tag">gold</span>' : ""}</span>` +
          `<span class="rag-keep">${i < shortlist ? "in top-" + shortlist : "cut"}</span></div>`).join("") +
          `<p class="rag-foot">${goldPos < shortlist
            ? `✓ The <b>gold</b> chunk ranked #${goldPos + 1} — it survived the wide net, so the re-ranker still has a shot at it. The bi-encoder's only job is <b>recall</b>: get the answer into the shortlist cheaply.`
            : `⚠ The <b>gold</b> chunk ranked #${goldPos + 1}, below the top-${shortlist} cutoff. If it doesn't make the shortlist, no re-ranker downstream can save it — a recall failure that caps the whole pipeline.`}</p>`;
      }

    });
  }

  /* ---------- 4. DIMENSIONALITY (storage vs accuracy, by corpus size) --- */
  function dimsWidget(elist) {
    elist.forEach(el => {
      // Amazon Titan Text Embeddings V2 selectable sizes + AWS-documented accuracy
      // retention (512 ≈ 99%, 256 ≈ 97% of the 1024-dim accuracy). Storage is raw
      // float32 vector bytes (dims × 4 × chunks), before any index overhead.
      const DIMS = [1024, 512, 256];
      const RECALL = { 1024: 1.00, 512: 0.99, 256: 0.97 };
      const CORPUS = [[1e5, "100k chunks"], [1e6, "1M chunks"], [1e7, "10M chunks"]];
      const MAX_GB = CORPUS[CORPUS.length - 1][0] * 1024 * 4 / 1e9; // the largest case fills the bar
      const gb = (n, d) => n * d * 4 / 1e9;
      const fmt = (g) => g < 1 ? Math.round(g * 1000) + " MB" : (g < 10 ? g.toFixed(1) : Math.round(g)) + " GB";
      el.innerHTML = `<p class="demo-k">Try it <span>Titan V2 Matryoshka · what each size costs at your scale</span></p>` +
        `<div class="rag-tabs" role="group" aria-label="Corpus size">${CORPUS.map(([, l], i) =>
          `<button type="button" class="chip rag-tab${i === 1 ? " on" : ""}" aria-pressed="${i === 1}" data-n="${i}">${l}</button>`).join("")}</div>` +
        `<label class="sim-dimwrap">dimensions <b class="dz-v">1024</b><input class="demo-range ix-range dz" type="range" min="0" max="2" value="0"></label>` +
        `<div class="dz-out" aria-live="polite"></div>`;
      const r = el.querySelector(".dz"), v = el.querySelector(".dz-v"), out = el.querySelector(".dz-out");
      const tabs = Array.from(el.querySelectorAll(".rag-tab[data-n]"));
      let ci = 1;
      function render() {
        const d = DIMS[+r.value]; v.textContent = d;
        const [n, label] = CORPUS[ci];
        const recall = RECALL[d], g = gb(n, d), full = gb(n, 1024), saved = full - g;
        const advice = d === 1024
          ? (ci === 0 ? `At ${label} even full size is ${fmt(full)}. Storage is not your problem here; keep 1024.`
            : `Full quality. Drag down to see what a smaller vector saves at ${label}.`)
          : ci === 0 ? `It saves ${fmt(saved)}, which buys you almost nothing at ${label}, for ~${Math.round((1 - recall) * 100)}% less accuracy. Not worth it at this scale.`
          : ci === 1 ? `It saves ${fmt(saved)} for ~${Math.round((1 - recall) * 100)}% less accuracy. Worth it if the index must fit in a smaller database's memory; otherwise keep 1024.`
          : `It saves ${fmt(saved)}, enough to change the size of database you pay for, at ~${Math.round((1 - recall) * 100)}% less accuracy. At this scale, test ${d} against your own evaluation set first.`;
        out.innerHTML =
          `<div class="ix-bar-row"><span class="ix-bar-l">accuracy vs 1024</span><span class="ix-bar"><i class="acc-green" style="width:${recall * 100}%"></i></span><span class="ix-bar-p">${(recall * 100).toFixed(0)}%</span></div>` +
          `<div class="ix-bar-row"><span class="ix-bar-l">vector storage</span><span class="ix-bar"><i class="acc-blue" style="width:${Math.max(1, g / MAX_GB * 100)}%"></i></span><span class="ix-bar-p">${fmt(g)}</span></div>` +
          `<p class="rag-foot">${d} dims × 4 bytes × ${label} = <b>${fmt(g)}</b> of raw vectors, before index overhead. ${advice}` +
          ` The catch: the size is fixed at ingestion, so changing it later means re-embedding all ${label}. Titan V2 tops out at 1024, under pgvector's 2,000-dimension index limit.</p>`;
      }
      tabs.forEach(t => t.addEventListener("click", () => { ci = +t.dataset.n; tabs.forEach(x => { x.classList.toggle("on", x === t); x.setAttribute("aria-pressed", String(x === t)); }); render(); }));
      r.addEventListener("input", render); render();
    });
  }

  /* ---------- 5. PRECISION@K (drag to reorder) -------------------------- */
  function precisionWidget(elist) {
    elist.forEach(el => {
      // baked retrieved list; learner toggles relevance + reorders.
      let items = [
        { t: "Refund window is 30 days from delivery", rel: true },
        { t: "Shipping and handling fees explained", rel: false },
        { t: "Refunds are issued to the original payment method", rel: true },
        { t: "How to track your order", rel: false },
        { t: "Damaged items qualify for a full refund", rel: true },
      ];
      el.innerHTML = `<p class="demo-k">Try it <span>context precision@k · rank matters, not just presence</span></p>` +
        `<p class="rag-foot" style="margin-top:0">Toggle which chunks are <b>relevant</b>, drag to reorder. Precision@k rewards relevant chunks near the <b>top</b>.</p>` +
        `<ol class="prec-list"></ol><div class="prec-out"></div>`;
      const list = el.querySelector(".prec-list"), out = el.querySelector(".prec-out");
      let dragI = null;
      function apAtK() {
        // average precision — position-sensitive.
        let hits = 0, sum = 0, relTotal = items.filter(i => i.rel).length;
        items.forEach((it, i) => { if (it.rel) { hits++; sum += hits / (i + 1); } });
        return relTotal ? sum / relTotal : 0;
      }
      function pAtK(k) { const top = items.slice(0, k); return top.filter(i => i.rel).length / k; }
      function render() {
        list.innerHTML = items.map((it, i) =>
          `<li class="prec-row${it.rel ? " rel" : ""}" draggable="true" data-i="${i}">` +
          `<span class="prec-rank">${i + 1}</span>` +
          `<button type="button" class="prec-toggle">${it.rel ? "✓ relevant" : "✗ not"}</button>` +
          `<span class="prec-doc">${esc(it.t)}</span><span class="prec-grip">⠿</span></li>`).join("");
        out.innerHTML = `<div class="prec-metrics">` +
          `<span>P@1 <b>${pAtK(1).toFixed(2)}</b></span><span>P@3 <b>${pAtK(3).toFixed(2)}</b></span>` +
          `<span>P@5 <b>${pAtK(5).toFixed(2)}</b></span><span>Avg-Precision <b>${apAtK().toFixed(3)}</b></span></div>` +
          `<p class="rag-foot">Move a relevant chunk down and Avg-Precision drops even though the same chunks are present — that position penalty is the point. The re-ranker exists to raise this number.</p>`;
        bind();
      }
      function bind() {
        list.querySelectorAll(".prec-toggle").forEach(b => b.addEventListener("click", e => {
          const i = +e.target.closest(".prec-row").dataset.i; items[i].rel = !items[i].rel; render();
        }));
        list.querySelectorAll(".prec-row").forEach(row => {
          row.addEventListener("dragstart", () => dragI = +row.dataset.i);
          row.addEventListener("dragover", e => e.preventDefault());
          row.addEventListener("drop", e => {
            e.preventDefault(); const to = +row.dataset.i;
            if (dragI === null || dragI === to) return;
            const [m] = items.splice(dragI, 1); items.splice(to, 0, m); dragI = null; render();
          });
        });
      }
      render();
    });
  }

  /* ---------- 6. FAITHFULNESS (claim decomposition) -------------------- */
  const FAITH = {
    refund: {
      answer: "You can return the item within 30 days for a full refund, and we'll also cover return shipping. Refunds are processed within 24 hours.",
      context: "Our return policy allows returns within 30 days of delivery for a full refund. Customers are responsible for return shipping costs. Refunds are processed within 5–7 business days.",
      claims: [
        { c: "Returns are allowed within 30 days for a full refund", ok: true, why: "Stated verbatim in the context." },
        { c: "The company covers return shipping", ok: false, why: "Context says the customer pays return shipping — contradicted." },
        { c: "Refunds are processed within 24 hours", ok: false, why: "Context says 5–7 business days — unsupported/contradicted." },
      ],
    },
  };
  function faithWidget(elist) {
    elist.forEach(el => {
      const sc = FAITH[el.dataset.scenario] || FAITH.refund;
      el.innerHTML = `<p class="demo-k">Try it <span>faithfulness · decompose the answer, check each claim</span></p>` +
        `<div class="faith-grid"><div class="faith-box"><div class="faith-h">Answer</div><p>${esc(sc.answer)}</p></div>` +
        `<div class="faith-box"><div class="faith-h">Retrieved context</div><p>${esc(sc.context)}</p></div></div>` +
        `<button type="button" class="btn btn-outline faith-go">Extract claims</button><div class="faith-claims"></div><div class="faith-score"></div>`;
      const go = el.querySelector(".faith-go"), box = el.querySelector(".faith-claims"), score = el.querySelector(".faith-score");
      let step = 0;
      go.addEventListener("click", () => {
        if (step >= sc.claims.length) return;
        const cl = sc.claims[step];
        const row = document.createElement("div");
        row.className = "faith-claim " + (cl.ok ? "ok" : "bad");
        row.innerHTML = `<span class="faith-mark">${cl.ok ? "✓ supported" : "✗ unsupported"}</span>` +
          `<span class="faith-txt">“${esc(cl.c)}”<span class="faith-why">${esc(cl.why)}</span></span>`;
        box.appendChild(row);
        step++;
        if (step >= sc.claims.length) {
          const sup = sc.claims.filter(c => c.ok).length;
          score.innerHTML = `<div class="faith-final">Faithfulness = supported / total = <b>${sup}/${sc.claims.length} = ${(sup / sc.claims.length).toFixed(2)}</b></div>` +
            `<p class="rag-foot">A fluent answer scored well below 1.0 — two claims the sources don't back. This is the metric that catches confident hallucination, and why it's a first-priority signal in regulated settings.</p>`;
          go.disabled = true; go.textContent = "All claims checked";
        } else { go.textContent = `Next claim (${step}/${sc.claims.length})`; }
      });

    });
  }

  /* ---------- 7. RAGAS SCORECARD --------------------------------------- */
  function ragasWidget(elist) {
    elist.forEach(el => {
      // baked per-question metrics over a tiny labeled set.
      const Q = [
        { q: "What's the refund window?", recall: 1.0, precision: 0.83, faith: 1.0, noise: 0.10 },
        { q: "How is the API key rotated?", recall: 1.0, precision: 0.50, faith: 0.67, noise: 0.35 },
        { q: "Torque spec for BX-4471?", recall: 0.50, precision: 1.0, faith: 1.0, noise: 0.05 },
        { q: "What are the rate limits?", recall: 1.0, precision: 0.67, faith: 0.80, noise: 0.20 },
      ];
      const avg = (k) => Q.reduce((s, x) => s + x[k], 0) / Q.length;
      el.innerHTML = `<p class="demo-k">Try it <span>Ragas-style scorecard · retrieval vs generation</span></p>` +
        `<button type="button" class="btn btn-outline ragas-go">Run eval over ${Q.length} questions</button>` +
        `<div class="ragas-card" hidden></div>`;
      const go = el.querySelector(".ragas-go"), card = el.querySelector(".ragas-card");
      function meter(label, val, invert) {
        const good = invert ? val <= 0.2 : val >= 0.8;
        const warn = invert ? val <= 0.35 : val >= 0.6;
        const cls = good ? "acc-green" : warn ? "acc-orange" : "acc-red";
        const pct = (invert ? 1 - val : val) * 100;
        return `<div class="ix-bar-row"><span class="ix-bar-l">${label}</span><span class="ix-bar"><i class="${cls}" style="width:${pct}%"></i></span><span class="ix-bar-p">${val.toFixed(2)}</span></div>`;
      }
      go.addEventListener("click", () => {
        card.hidden = false; go.disabled = true;
        card.innerHTML = `<div class="ragas-cols"><div class="ragas-col"><div class="ragas-col-h">Retrieval</div>` +
          meter("recall", avg("recall")) + meter("precision", avg("precision")) + `</div>` +
          `<div class="ragas-col"><div class="ragas-col-h">Generation</div>` +
          meter("faithfulness", avg("faith")) + meter("noise sensitivity", avg("noise"), true) + `</div></div>` +
          `<p class="rag-foot">Recall is high but precision/faithfulness lag → the retriever <b>finds</b> the answer but drags in noise and the generator drifts. The stage-split tells you to fix <b>generation</b> (re-ranking + grounding), not recall. That diagnosis is the whole reason to split the scorecard.</p>`;
      });
    });
  }

  /* ---------- init ------------------------------------------------------ */
  function init() {
    document.querySelectorAll(".ix-chunk, .ix-sim, .ix-retrieve, .ix-dims, .ix-precision, .ix-faith, .ix-ragas").forEach(el => el.classList.add("demo", "rag-demo"));
    chunkWidget(document.querySelectorAll(".ix-chunk"));
    simWidget(document.querySelectorAll(".ix-sim"));
    retrieveWidget(document.querySelectorAll(".ix-retrieve"));
    dimsWidget(document.querySelectorAll(".ix-dims"));
    precisionWidget(document.querySelectorAll(".ix-precision"));
    faithWidget(document.querySelectorAll(".ix-faith"));
    ragasWidget(document.querySelectorAll(".ix-ragas"));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
