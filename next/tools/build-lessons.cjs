#!/usr/bin/env node
/* Builds the redesigned lessons after Week 1 Day 1: next/w01d2.html to next/w01d5.html, next/w02d1.html to
   next/w02d5.html, next/w03d1.html to next/w03d5.html, next/w04d1.html to next/w04d5.html, next/w05d1.html to next/w05d5.html, and their -data.js files.
   Run from the repository root:  node next/tools/build-lessons.cjs          (write the files)
                                  node next/tools/build-lessons.cjs --check  (exit 1 if any is out of date)
                                  node next/tools/build-lessons.cjs w01d3    (one day only)

   One source of truth, as for Day 1: each page is rebuilt from the current lesson (weeks/w01/dN.html, weeks/wNN/wNNdN.html) every time,
   through next/tools/lesson-lib.cjs, which keeps only clean, known markup. The layout is next/tools/lesson.tpl.html,
   shared with Day 1. What a day adds is listed in DAYS below; the shared visual templates it uses are listed in
   next/viz/registry.json. Day 1 keeps its own builder (build-w01d1.cjs) because its window figure is hand-made. */
"use strict";

// Plain text of a heading for the stepper label: drops everything between < and >, and any stray bracket.
// Callers decode it (lib.decode), because it is escaped again where it is written (lib.escText): an entity left
// in it would show as text, such as "The week&rsquo;s tech" (Dec 17).
function tagFree(s) {
  let out = "", inTag = false;
  for (const ch of String(s)) {
    if (ch === "<") inTag = true;
    else if (ch === ">") inTag = false;
    else if (!inTag) out += ch;
  }
  return out;
}
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const lib = require("./lesson-lib.cjs");
const core30 = require("./core30-minutes.cjs");

const ROOT = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const esc = lib.escAttr;
const words = (html) => lib.plain(html, { gap: " " }).split(/\s+/).filter(Boolean).length;

const PROJECT = { phase: "Foundation AI Engineering", project: "Juniper Vale Mutual Loss Desk, solo, Weeks 1 to 5" };
/* quietPlay: on the first page the video's button isn't solid, so Next is the only solid one there */
const WEEK1 = Object.assign({ weekTitle: "Production LLM Engineering on Bedrock & Claude Code", layout: "board", quietPlay: true }, PROJECT);
/* counted: a chapter's minutes come from core30-minutes.cjs, code and checks included. The day's total is the source's own
   "min required" line, which tests/test_lesson_minutes.py counts again */
const WEEK2 = Object.assign({ weekTitle: "RAG & Knowledge Retrieval", rag: true, layout: "board", counted: true }, PROJECT);
/* layout: the page's frame, see board-layout.cjs; a week without it keeps today's */
const WEEK3 = Object.assign({ weekTitle: "Single-Agent Design & Memory" }, PROJECT, { phase: "Agentic Systems", layout: "board", counted: true });
const WEEK5 = Object.assign({}, PROJECT, { weekTitle: "Neo4j Knowledge Graphs & Context Engineering", phase: "Agentic Systems", layout: "board", counted: true });
/* Week 2 shares one flow, the RAG pipeline the Week 2 videos play; each day shows the simple run and its own advanced one. */
const RAG_BOARD = (own) => [{ spec: "w02-rag-pipeline.js", name: "The RAG pipeline", start: "happy", runs: ["happy", own] }];
/* Week 3 gives each day its own short flow on the practice client, Lakeside County Permit Office (made up), from the
   approved draft v18. save: these pages opened the week's one flow until Dec 22, and learners' last run on it is in their
   browser as st.board. The day flows keep their run under st.dayFlow, so that saved run is never overwritten. */
const W3_DAY_FLOW = (id, n) => [{ spec: id + "-flow.js", name: "Lakeside permit desk, Day " + n, start: "happy", save: "dayFlow" }];
const WEEK4 = Object.assign({ weekTitle: "Multi-Agent Systems & Architecture Defense" }, PROJECT, { phase: "Agentic Systems", layout: "board", counted: true });
/* Week 4 gives each day its own short flow on the practice client, Bramblewick Press (made up), from the approved draft. */
const DAY_FLOW = (id, n) => [{ spec: id + "-flow.js", name: "Bramblewick year-end rush, Day " + n, start: "happy" }];
/* Week 5 does the same on its practice client, Harrowmere Valley Rail (made up). */
const SHOP_FLOW = (id, n) => [{ spec: id + "-flow.js", name: "Harrowmere repair shop, Day " + n, start: "happy" }];
/* Week 3's visualizer (w3viz below), in draft v18's order: the day's map, then the engine, the detail, the player,
   its two views and the mount. Its stylesheets go before the step diagram's, as in the draft. */
const W3VIZ_CSS = ["viz-opt-core.css", "viz-opt-a.css", "viz-opt-b.css"];
const W3VIZ_JS = ["viz-motion.js", "viz-opt-detail.js", "viz-opt-core.js", "viz-opt-a.js", "viz-opt-b.js", "w3-viz.js"];
/* Week 4 plays the same visualizer on its own day maps (next/viz/w4/<day>-viz.js) and adds its detail lines
   (next/viz/w4/w4-viz-detail.js) to Week 3's, before the player reads them. tests/w04-visualizer.test.cjs guards it.
   Week 5 does the same from next/viz/w5/, and adds its branching view (w5-hops.js) over the player for the chapters
   that open one hop at a time. tests/w05-visualizer.test.cjs guards it. */
const vizScripts = (D, id) => D.week === 3 ? [id + "-viz.js"].concat(W3VIZ_JS).map((f) => "w3/" + f)
  : ["w" + D.week + "/" + id + "-viz.js"].concat(W3VIZ_JS.map((f) => "w3/" + f)).flatMap((f) => f === "w3/viz-opt-detail.js" ? [f, "w" + D.week + "/w" + D.week + "-viz-detail.js"] : [f])
    .concat(D.week === 5 ? ["w5/w5-hops.js"] : []);
/* One entry per day. boards: the flow specs for the Flow tab (start: the run a flow opens on; runs: the ones the day shows, when not all; save: the name its last run is saved under, when not "board").
   next: where the page's "Next day" card goes. video: the title the day's video carries.
   rag: the day uses the Week 2 retrieval demos (next/viz/rag.js).
   bridges: Week 3 on, a source-bridge brief (by its id) that keeps only its first paragraphs, with a note for the rest.
   fig: the day's figure is drawn by the figure kit (next/viz/figkit.js) from next/viz/figs/<day>.js, not the generic step diagram.
   figWord: a word swap in the figure's captions, where the source names a colour the figure no longer has.
   w3viz: Week 3's visualizer (next/viz/w3/, from draft v18): the day's map next/viz/w3/<day>-viz.js played in two views,
   Live trace and Sequence lanes, with a toggle kept in localStorage fde_viz_view. It stands in for the step diagram
   (w3-viz.js sets FDEViz.stepDiagram), so a w3viz day has no fig. tests/w03-visualizer.test.cjs guards it.
   Weeks 4 and 5 use it too, with their maps and detail in next/viz/w4/ and next/viz/w5/ (vizScripts above).
   inline: check questions (by index) that sit right after the chapter they test (by the chapter's id), as Day 1 does;
   the rest stay at the end. Cloud-path questions stay at the end, side by side. */
const DAYS = {
  w01d2: Object.assign({ week: 1, day: 2, weekday: "Tuesday", short: "Model selection & API patterns",
    fig: true, inline: { "cost-and-latency-price": [1], "data-residency-the-axis": [0], "idempotency-make-a-retry": [3] },
    video: "Model Selection & API Patterns",
    boards: [{ spec: "w01d2-system1-cascade.js", name: "Pick, then route: the cascade" }, { spec: "w01d2-resilient-call.js", name: "The resilient call" }],
    next: { label: "Day 3: Prompt engineering & requirements synthesis", href: "w01d3.html", note: "Week 1, Wednesday." } }, WEEK1),
  w01d3: Object.assign({ week: 1, day: 3, weekday: "Wednesday", short: "Prompt engineering & requirements synthesis",
    fig: true, inline: { "a-prompt-is-an": [1], "problem-identification-through-structured": [3], "three-lenses-structured-deterministic": [4] },
    video: "Prompt Engineering & Requirements Synthesis",
    figWord: [/\bdark card\b/g, "card"],
    boards: [{ spec: "w01d3-prompt-template.js", name: "A versioned prompt template" }],
    next: { label: "Day 4: Token optimization & output guardrails", href: "w01d4.html", note: "Week 1, Thursday." } }, WEEK1),
  w01d4: Object.assign({ week: 1, day: 4, weekday: "Thursday", short: "Token optimization & output guardrails",
    fig: true, inline: { "prompt-caching-stop-paying": [0], "carry-less-and-measure": [1], "valid-json-can-still": [3, 4] },
    video: "Token Optimization & Output Guardrails",
    figWord: [/\bdark (part|bar)\b/g, "filled $1"],
    boards: [{ spec: "w01d4-output-hardening.js", name: "One hardened model call" }],
    next: { label: "Day 5: Build the LLM API client", href: "w01d5.html", note: "Week 1, Friday." } }, WEEK1),
  w01d5: Object.assign({ week: 1, day: 5, weekday: "Friday", short: "Build the LLM API client",
    fig: true, inline: { "production-means-planning-for": [1], "log-everything-that-helps": [0], "how-to-review-llm": [2] },
    video: "Build the LLM API Client",
    boards: [{ spec: "w01d5-llm-client.js", name: "The client, built in layers" }],
    next: { label: "Week 2, Day 1: RAG fundamentals & chunking", href: "w02d1.html", note: "Week 2, Monday." } }, WEEK1),
  w02d1: Object.assign({ week: 2, day: 1, weekday: "Monday", short: "RAG fundamentals & chunking",
    fig: true, inline: { "retrieval-vs-fine-tuning": [0], "size-the-corpus-first": [1], "three-families-of-chunking": [2] },
    deeperFig: { "ingestion-load-split-embed": "0.7" },
    video: "RAG: A Library Card for the Model", boards: RAG_BOARD("ingest"),
    next: { label: "Day 2: Embeddings & vector stores", href: "w02d2.html", note: "Week 2, Tuesday." } }, WEEK2),
  w02d2: Object.assign({ week: 2, day: 2, weekday: "Tuesday", short: "Embeddings & vector stores",
    fig: true, inline: { "ivfflat-lighter-and-faster": [3], "storable-is-not-indexable": [0], "dense-isn-t-the": [1] },
    video: "Embeddings & Vector Stores", boards: RAG_BOARD("dims"),
    next: { label: "Day 3: Retrieval strategies", href: "w02d3.html", note: "Week 2, Wednesday." } }, WEEK2),
  w02d3: Object.assign({ week: 2, day: 3, weekday: "Wednesday", short: "Retrieval strategies",
    fig: true, inline: { "dense-search-matches-meaning": [0], "you-can-t-just": [1], "rrf-fuse-by-rank": [2] },
    video: "Retrieval Strategies", boards: RAG_BOARD("hybrid"),
    next: { label: "Day 4: RAG evaluation", href: "w02d4.html", note: "Week 2, Thursday." } }, WEEK2),
  w02d4: Object.assign({ week: 2, day: 4, weekday: "Thursday", short: "RAG evaluation",
    fig: true, inline: { "context-precision-are-the": [2], "faithfulness-is-the-answer": [1], "how-the-scores-are": [3] },
    video: "RAG Evaluation", boards: RAG_BOARD("faith"),
    next: { label: "Day 5: The RAG eval harness, end to end", href: "w02d5.html", note: "Week 2, Friday." } }, WEEK2),
  w02d5: Object.assign({ week: 2, day: 5, weekday: "Friday", short: "The RAG eval harness, end to end",
    fig: true, inline: { "embeddings-go-into-an": [3], "the-cross-encoder-pays": [0], "four-metrics-score-what": [2] },
    video: "RAG Eval Harness + End-to-End", boards: RAG_BOARD("harness"),
    next: { label: "Week 3, Day 1: The week's tech, and what a client changes", href: "w03d1.html", note: "Week 3, Monday." } }, WEEK2),
  w03d1: Object.assign({ week: 3, day: 1, weekday: "Monday", short: "The week's tech, and what a client changes",
    w3viz: true, inline: { "the-weeks-tech-on": [0], "tickets-what-to-sign": [2], "your-first-agent-and": [1, 3] },
    video: "Agent Architectures & the ReAct Loop", boards: W3_DAY_FLOW("w03d1", 1),
    next: { label: "Day 2: Read tools you can trust", href: "w03d2.html", note: "Week 3, Tuesday." } }, WEEK3),
  w03d2: Object.assign({ week: 3, day: 2, weekday: "Tuesday", short: "Read tools you can trust",
    w3viz: true, inline: { "what-the-business-needs": [0], "check-the-input-and": [1], "when-a-check-says": [2], "instructions-hidden-in-data": [3] },
    video: "Tools & MCP", boards: W3_DAY_FLOW("w03d2", 2),
    next: { label: "Day 3: Nothing is written without a person", href: "w03d3.html", note: "Week 3, Wednesday." } }, WEEK3),
  w03d3: Object.assign({ week: 3, day: 3, weekday: "Wednesday", short: "Nothing is written without a person",
    w3viz: true, inline: { "what-the-approval-has": [0], "the-pause-approve-edit": [1], "a-pause-that-survives": [2], "one-booking-permission-first": [3] },
    video: "The Agent Framework Landscape", boards: W3_DAY_FLOW("w03d3", 3),
    next: { label: "Day 4: Remember the conversation, admit the gaps", href: "w03d4.html", note: "Week 3, Thursday." } }, WEEK3),
  w03d4: Object.assign({ week: 3, day: 4, weekday: "Thursday", short: "Remember the conversation, admit the gaps",
    w3viz: true, inline: { "two-kinds-of-memory": [0], "what-memory-may-keep": [1], "testing-memory-the-store": [3], "gaps-in-the-data": [2] },
    video: "Agent Memory", boards: W3_DAY_FLOW("w03d4", 4),
    next: { label: "Day 5: Show it works, then hand it in", href: "w03d5.html", note: "Week 3, Friday." } }, WEEK3),
  w03d5: Object.assign({ week: 3, day: 5, weekday: "Friday", short: "Show it works, then hand it in",
    w3viz: true, inline: { "your-tickets-as-tests": [0], "testing-the-approval-the": [1], "a-small-evaluation-and": [2], "review-readout-and-where": [3] },
    video: "Building a Production Single Agent", boards: W3_DAY_FLOW("w03d5", 5),
    next: { label: "Week 4, Day 1: Teams of agents, and when one is enough", href: "w04d1.html", note: "Week 4, Monday." } }, WEEK3),
  w04d1: Object.assign({ week: 4, day: 1, weekday: "Monday", short: "Teams of agents, and when one is enough",
    w3viz: true, inline: { "the-weeks-tech-on": [0], "same-tech-different-client": [1], "tickets-what-to-sign": [2], "your-first-graph-and": [3] },
    video: "Multi-Agent Orchestration Patterns", boards: DAY_FLOW("w04d1", 1),
    next: { label: "Day 2: Typed state and handoffs you can read", href: "w04d2.html", note: "Week 4, Tuesday." } }, WEEK4),
  w04d2: Object.assign({ week: 4, day: 2, weekday: "Tuesday", short: "Typed state and handoffs you can read",
    w3viz: true, inline: { "sign-off-today-and": [0], "one-shared-record-typed": [1], "send-an-envelope-not": [2], "handoffs-the-graph-can": [3] },
    video: "LangGraph State & Persistence", boards: DAY_FLOW("w04d2", 2),
    next: { label: "Day 3: Parallel reads with limits you set", href: "w04d3.html", note: "Week 4, Wednesday." } }, WEEK4),
  w04d3: Object.assign({ week: 4, day: 3, weekday: "Wednesday", short: "Parallel reads with limits you set",
    w3viz: true, inline: { "reads-side-by-side": [0], "limits-you-set-not": [1], "retries-that-dont-repeat": [2], "what-one-submission-costs": [3] },
    video: "Multi-Agent Framework Landscape", boards: DAY_FLOW("w04d3", 3),
    next: { label: "Day 4: Deep Agents, a hold that holds, and resume", href: "w04d4.html", note: "Week 4, Thursday." } }, WEEK4),
  w04d4: Object.assign({ week: 4, day: 4, weekday: "Thursday", short: "Deep Agents, a hold that holds, and resume",
    w3viz: true, inline: { "deep-agents-a-lead": [0], "a-graph-a-deep": [1], "a-hold-that-stays": [2], "pick-up-where-a": [3] },
    video: "Operating Multi-Agent Systems", boards: DAY_FLOW("w04d4", 4),
    next: { label: "Day 5: Defend the design, then hand it in", href: "w04d5.html", note: "Week 4, Friday." } }, WEEK4),
  w04d5: Object.assign({ week: 4, day: 5, weekday: "Friday", short: "Defend the design, then hand it in",
    w3viz: true, inline: { "test-the-route-not": [0], "a-run-with-no": [1], "defend-the-design": [2], "hand-it-in-and": [3] },
    video: "Multi-Agent Architecture Defense", boards: DAY_FLOW("w04d5", 5),
    next: { label: "Week 5, Day 1: What hangs together, and who needs to know", href: "w05d1.html", note: "Week 5, Monday." } }, WEEK4),
  w05d1: Object.assign({ week: 5, day: 1, weekday: "Monday", short: "What hangs together, and who needs to know",
    w3viz: true, inline: { "which-questions-need-a": [0, 1], "tickets-what-to-sign": [2], "your-first-graph": [3] },
    video: "What hangs together, and who needs to know", boards: SHOP_FLOW("w05d1", 1),
    next: { label: "Day 2: Model it, then load it twice", href: "w05d2.html", note: "Week 5, Tuesday." } }, WEEK5),
  w05d2: Object.assign({ week: 5, day: 2, weekday: "Tuesday", short: "Model it, then load it twice",
    w3viz: true, inline: { "a-model-you-can": [0], "one-id-one-node": [1], "keep-the-gaps-honest": [2], "what-gets-in-and": [3] },
    video: "Model it, then load it twice", boards: SHOP_FLOW("w05d2", 2),
    next: { label: "Day 3: Follow every branch, and know where each one ends", href: "w05d3.html", note: "Week 5, Wednesday." } }, WEEK5),
  w05d3: Object.assign({ week: 5, day: 3, weekday: "Wednesday", short: "Follow every branch, and know where each one ends",
    w3viz: true, inline: { "search-finds-the-start": [0], "every-branch-and-where": [1], "the-order-comes-from": [2], "what-a-query-costs": [3] },
    video: "Follow every branch, and know where each one ends", boards: SHOP_FLOW("w05d3", 3),
    next: { label: "Day 4: What’s allowed, what we did before, and an agent that asks", href: "w05d4.html", note: "Week 5, Thursday." } }, WEEK5),
  w05d4: Object.assign({ week: 5, day: 4, weekday: "Thursday", short: "What’s allowed, what we did before, and an agent that asks",
    w3viz: true, inline: { "what-fits-instead-and": [0], "past-repairs-with-the": [1], "the-graph-as-tools": [2], "when-a-model-writes": [3] },
    video: "What’s allowed, what we did before, and an agent that asks", boards: SHOP_FLOW("w05d4", 4),
    next: { label: "Day 5: Prove it, defend it, close it out", href: "w05d5.html", note: "Week 5, Friday." } }, WEEK5),
  w05d5: Object.assign({ week: 5, day: 5, weekday: "Friday", short: "Prove it, defend it, close it out",
    w3viz: true, inline: { "test-the-whole-answer": [0], "one-set-of-evidence": [1], "a-short-close-out": [2], "look-back-over-five": [3] },
    video: "Prove it, defend it, close it out", boards: SHOP_FLOW("w05d5", 5),
    next: { label: "Week 6, Day 1: Kafka foundations and event-driven judgement", href: "index.html#week-6", note: "Week 6, Monday. Opens soon on the curriculum page." } }, WEEK5),
};
/* The day's concept ids (the source lesson's fde-concepts meta): the end-of-day summary is graded against them. */
const conceptsOf = (html) => ((html.match(/<meta\s+name="fde-concepts"\s+content="([^"]*)"/) || [])[1] || "").split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9-]+$/.test(s)).join(",");
const srcOf = (D) => D.week === 1 ? "weeks/w01/d" + D.day + ".html" : "weeks/w0" + D.week + "/w0" + D.week + "d" + D.day + ".html";

/* a week whose diagrams, checks and labs live in its own script (D.script), read as data in a sandbox */
const weekScripts = {};
function weekData(D, id) {
  if (!D.script) return { depthSteps: !!D.depthSteps, optionalDepth: D.week >= 3 };
  if (!weekScripts[D.script]) {
    const ctx = { module: { exports: {} } };
    vm.createContext(ctx);
    vm.runInContext(read(D.script), ctx, { timeout: 1000 });
    weekScripts[D.script] = JSON.parse(JSON.stringify(ctx.module.exports.lessons || {}));
  }
  const L = weekScripts[D.script][id];
  if (!L) throw new Error(D.script + ": no entry for " + id);
  return { depthSteps: !!D.depthSteps, optionalDepth: D.week >= 3, lab: L.lab, diagrams: L.diagram ? [L.diagram] : [],
    quiz: { id: id + "-check", title: "Check your understanding", questions: L.checks || [] } };
}

const LINKS = { hub: "index.html", resources: "index.html#resources", client: "client-lead.html", news: "news.html" };
const MATCH_TEXT = { item: "answer", items: "answers", target: "situation" };

/* the week's client ask, as Day 1 shows it, from next/client-delivery-data.js; the link opens that week on the lead page's Requirements tab */
function clientAsk(week) {
  const cd = read("next/client-delivery-data.js");
  const w1 = cd.match(new RegExp(String.raw`\n\s*${week}:\s*\{[\s\S]*?\bask:\s*"((?:[^"\\]|\\.)*)"`));
  if (!w1) throw new Error("no Week " + week + " ask in next/client-delivery-data.js");
  const ask = JSON.parse('"' + w1[1] + '"');
  const firstSentence = (t) => { const f = ((t.match(/^.*?[.!?](\s|$)/) || [t])[0]).trim(); return f.length > 96 ? f.slice(0, 96).replace(/\s+\S*$/, "") : f; };
  return "This week&rsquo;s client ask, from Juniper Vale Mutual Loss Desk: " +
    '<a href="client-lead.html?w=' + week + '#requirements">&ldquo;' + lib.escText(firstSentence(ask.replace(/^Welcome to [^!]*!\s*/, ""))).replace(/[.!?]$/, "") + "…&rdquo;</a>";
}

function loadSpec(file, runs) {
  const ctx = { module: {} };
  vm.createContext(ctx);
  vm.runInContext(read("next/board/specs/" + file).replace(/export default/, "module.exports ="), ctx, { timeout: 1000 });
  const spec = ctx.module.exports;
  if (!runs) return spec;
  return Object.assign({}, spec, { scenarios: runs.map((id) => {
    const run = spec.scenarios.find((s) => s.id === id);
    if (!run) throw new Error(file + ": has no run " + id);
    return run;
  }) });
}

const flowHow = (specs) => specs.every((b) => lib.hasLevels(b.data)) ? lib.levelsHow(specs[0].data) : "Pick a run in the flow, then step through it:";

/* a check question, as Day 1 writes them; the matching wording is general here */
function questionHtml(q, i, label) {
  const qid = "q" + i;
  const num = '<span class="q-n">' + (label || "Quick check, not graded") + "</span>";
  const fb = '<div class="fb" aria-live="polite"></div>';
  const t = lib.escText;
  if (q.type === "scq" || q.type === "tf" || q.type === "mcq") {
    const opts = q.type === "tf" ? ["True", "False"] : q.options;
    const kind = q.type === "mcq" ? "checkbox" : "radio";
    return '<fieldset class="q quick" id="' + qid + '" data-q="' + i + '"><legend>' + num + t(q.stem) + "</legend>" +
      '<p class="hint js-only">' + (q.type === "mcq" ? "Pick every one that applies. Each pick is checked as you go." : "Your pick is checked at once. You can change it.") + "</p>" +
      opts.map((o, j) => '<label class="opt" data-j="' + j + '"><input type="' + kind + '" name="' + qid + '" value="' + j + '"><span>' + t(o) + '</span><span class="why"></span></label>').join("") +
      fb + "</fieldset>";
  }
  if (q.type === "match") {
    const rights = q.pairs.map((p) => p.r);
    const order = rights.map((_, k) => (k + 1) % rights.length);
    return '<div class="q quick match-q" id="' + qid + '" data-q="' + i + '" role="group" aria-labelledby="' + qid + '-stem">' +
      '<p class="q-stem" id="' + qid + '-stem">' + num + t(q.stem) + "</p>" +
      '<p class="hint js-only" id="' + qid + '-how">Drag each ' + MATCH_TEXT.item + " onto its " + MATCH_TEXT.target + ". Or press an " + MATCH_TEXT.item + ", then press a " + MATCH_TEXT.target + ".</p>" +
      '<ul class="dd-pool" aria-label="Answers" data-pool>' + order.map((k) =>
        '<li><button type="button" class="dd-chip" data-r="' + k + '" aria-pressed="false" aria-describedby="' + qid + '-how">' + t(rights[k]) + "</button></li>").join("") + "</ul>" +
      '<ol class="dd-targets">' + q.pairs.map((p, j) =>
        '<li class="dd-slot" data-j="' + j + '"><span class="dd-l" id="' + qid + "-l" + j + '">' + t(p.l) + "</span>" +
        '<button type="button" class="dd-drop" data-j="' + j + '" aria-describedby="' + qid + "-l" + j + '"><span class="dd-empty">Drop an answer here</span></button>' +
        '<span class="dd-why"></span></li>').join("") + "</ol>" +
      '<div class="nojs-only"><p class="hint">With JavaScript off, the pairs are:</p><ul>' +
      q.pairs.map((p) => "<li>" + t(p.l) + ": " + t(p.r) + "</li>").join("") + "</ul></div>" + fb + "</div>";
  }
  return '<div class="q quick" id="' + qid + '" data-q="' + i + '"><label class="q-stem" for="' + qid + '-in">' + num + t(q.stem) + "</label>" +
    '<p class="hint">' + t(q.hint || "") + "</p>" +
    '<textarea class="field" id="' + qid + '-in" name="' + qid + '" autocomplete="off" placeholder="In a sentence or two…"></textarea>' +
    '<details class="reveal model-a"><summary class="btn btn-outline">Show a model answer</summary><div class="reveal-body">' + t(q.model || "") + "</div></details></div>";
}
// questions for one cloud sit side by side in a cloud switch, so a learner answers the one for their path
function checksHtml(qs, skip) {
  let out = "", i = 0;
  while (i < qs.length) {
    if (skip && skip.has(i)) { i++; continue; }
    if (qs[i].cloud) {
      const run = [];
      while (i < qs.length && qs[i].cloud) { run.push(i); i++; }
      out += '<div class="cloudpath">' + run.map((k) => '<section class="cloud-pane" data-cloud="' + (qs[k].cloud === "gcp" ? "gcp" : "aws") + '">' +
        '<h3 class="cloud-h"><span class="cloud-tag">' + (qs[k].cloud === "gcp" ? "GCP" : "AWS") + "</span> Your cloud&rsquo;s check</h3>" + questionHtml(qs[k], k) + "</section>").join("") + "</div>";
    } else { out += questionHtml(qs[i], i); i++; }
  }
  return '<div class="checks">' + out + "</div>";
}

/* over: what to change about the day, for a caller that wants the same day built another way. tests/next-lesson-board.test.cjs
   builds a day with no layout, to keep the promises about a page off this layout now that every numbered day is on it.
   v: a second version of a day for one batch (build-v2.cjs): { file: "w01d1v2", D: the day's entry, src: its source }.
   Same day id, layout and markup; only the file name and the source differ. */
function build(id, over, v) {
  const D = v ? v.D : over ? Object.assign({}, DAYS[id], over) : DAYS[id];
  const BOARD = D.layout === "board";
  const src = v ? v.src : srcOf(D);
  const name = v ? v.file : id;
  const dayN = (D.week - 1) * 5 + D.day;
  const R = lib.readLesson(read(src), v ? "next/" + name + ".html" : src, null, v ? { optionalDepth: true, full: true } : weekData(D, id));
  if (!R.title || !R.seq.length || !R.quiz) throw new Error(src + ": could not read the lesson");
  // sanitize the diagram data: plain strings and numbers only, as the step diagram draws text, never markup
  const diagrams = JSON.parse(JSON.stringify(R.diagrams, (k, v) => typeof v === "string" ? lib.plain(v, { draw: true }).replace(...(D.figWord || ["", ""])) : v));

  const meta = R.coreMeta[0] || { words: 0, text: "" };
  const num = (re) => { const m = re.exec(meta.text); return m ? +m[1] : null; };
  const saidRead = num(/~(\d+)\s*min read/), saidWork = num(/~(\d+)\s*min required/);
  const READ_MIN = saidRead || 10;
  const REQ_MIN = saidWork || 30;
  if (BOARD && !saidWork) throw new Error(src + ": gives no minutes for the day");
  const dayTime = 'About <span class="num">' + saidWork + "</span> minutes of required work";
  const PACE = (meta.words || 1500) / READ_MIN;
  const minutes = (n) => Math.max(1, Math.round(n / PACE));

  const steps = R.seq.filter((s) => s.kind === "step");
  const briefs = R.seq.filter((s) => s.kind === "brief");

  // the video, when media.json names where this day's file is hosted
  let media = {};
  try { media = JSON.parse(read("next/tools/media.json")); } catch (e) { /* no media yet */ }
  const key = media.lessons && media.lessons[name];
  const BASE = media.base && key ? media.base.replace(/\/?$/, "/") : "";
  const launch = briefs[0] || { h: "Start here", none: true, html: BASE ? "<p>Watch today&rsquo;s video first, then read the Core 30 path step by step.</p>"
    : "<p>Read the Core 30 path step by step, then walk the flow and take the check.</p>" };
  const POSTER = "media/" + name + "-lesson-poster.jpg";
  const hasPoster = fs.existsSync(path.join(ROOT, "next", POSTER));
  const introFigure = BASE
    ? '<figure class="intro"><button type="button" class="intro-box dv-poster" data-dv-open aria-describedby="intro-cap">' +
      (hasPoster ? '<img src="' + POSTER + '" alt="" width="1280" height="720" loading="lazy">' : "") +
      '<span class="dv-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><span>Play today\'s video</span></span></button>' +
      '<figcaption id="intro-cap"><b>Today in 5 minutes.</b> Watch first, then read, walk the flow and explore. Captions are on the video, and the transcript is under it.</figcaption></figure>'
    : '<figure class="intro"><div class="intro-box intro-soon" aria-describedby="intro-cap"><span class="dv-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><span>Today\'s video is on its way</span></span></div>' +
      '<figcaption id="intro-cap"><b>Today in 5 minutes.</b> The day\'s video appears here once it is published. Until then, start with the reading.</figcaption></figure>';

  const coreSteps = steps.filter((s) => !s.optional), inline = D.inline || {};
  const slug = (h) => lib.plain(h).toLowerCase().replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").split("-").slice(0, 4).join("-") || "step";
  const work = {};
  if (D.counted) {
    const chapters = coreSteps.map((s) => ({ node: s.node, checks: (inline[slug(s.h)] || []).length }));
    for (const cloud of ["aws", "gcp", "both"]) work[cloud] = core30.count(lib, R.article, chapters,
      R.quiz.questions.filter((q) => cloud === "both" || !q.cloud || q.cloud === cloud).length, cloud);
    if (JSON.stringify([work.aws.total, work.aws.chapters]) !== JSON.stringify([work.gcp.total, work.gcp.chapters])) throw new Error(src + ": AWS and GCP take different minutes, and the page prints one figure");
  }
  const facts = "<li><span>Phase</span> " + lib.escText(D.phase) + "</li><li><span>Client project</span> " + lib.escText(D.project) + "</li>" +
    '<li><span>Core 30, required</span> <span class="num">about ' + REQ_MIN + " min</span>" +
    (D.counted && work.both.total !== REQ_MIN ? ', or <span class="num">' + work.both.total + "</span> with both clouds" : "") + "</li>";
  let html =
    '<section class="step" id="start" data-zone="window" data-fig="0.0" data-path aria-labelledby="start-h">' +
    '<div class="start-grid"><div class="start-text"><p class="summary">' + R.summary + "</p>" +
    (BOARD ? "" : '<ul class="facts">' + facts + "</ul>") +
    (R.dayNote ? '<aside class="mindset day-note" role="note"><p class="mindset-k">' + lib.escText(R.dayNote.label) + "</p>" + R.dayNote.html + "</aside>" : "") +
    (R.progress ? '<aside class="mindset"><p class="mindset-k">' + lib.escText(R.progress.label) + "</p>" + R.progress.html + "</aside>" : "") +
    "</div>" + introFigure + "</div>" +
    '<div class="launch"><h2 id="start-h" class="step-h">' + launch.h + '</h2>' + (launch.none ? "" : '<p class="step-sub">Start here, before the Core 30 path.</p>') +
    '<div class="prose">' + launch.html + "</div></div></section>";

  // checks that sit right after their chapter (D.inline: chapter id -> question indexes)
  const inlineQs = new Set();
  for (const [ch, list] of Object.entries(inline)) for (const k of list) {
    const q = R.quiz.questions[k];
    if (!q) throw new Error(id + ": inline check " + k + " (after " + ch + ") is not in the day's checks");
    if (q.cloud) throw new Error(id + ": inline check " + k + " is a cloud-path question; those stay at the end, side by side");
    if (inlineQs.has(k)) throw new Error(id + ": check " + k + " is placed twice");
    inlineQs.add(k);
  }
  const inlinePlaced = new Set();
  const checksAfter = (sid) => {
    if (!inline[sid]) return "";
    inlinePlaced.add(sid);
    return '<div class="checks checks-inline">' + inline[sid].map((k) => questionHtml(R.quiz.questions[k], k)).join("") + "</div>";
  };
  const items = [];
  let parent = "start", coreN = 0, pathN = -1, briefN = 0;
  const seen = {};
  const uid = (base) => { let u = base, k = 2; while (seen[u]) u = base + "-" + k++; seen[u] = 1; return u; };
  let partBrief = "", partWords = 0;
  for (const s of R.seq) {
    if (s.kind === "brief") {
      if (briefN++ === 0) continue; // the first brief is the start step's launch sequence
      // a later part's brief opens the next required step, under that step's heading: a part is a heading, not a step
      partBrief += '<div class="part-brief"><p class="part-k">Part ' + briefN + '</p><h3 class="part-h">' + s.h + '</h3><div class="prose">' + s.html + "</div></div>";
      partWords += words(s.html);
      continue;
    }
    if (s.kind === "bridge") {
      // a short required brief between steps; it keeps the figure of the step before it
      const prev = steps.filter((x) => R.seq.indexOf(x) < R.seq.indexOf(s)).pop();
      const cut = D.bridges && D.bridges[s.id];
      const body = cut ? s.html.split("</p>").slice(0, cut.keep).join("</p>") + "</p>" +
        '<p class="slot-note">' + lib.escText(cut.note) + " is coming to this page.</p>" : s.html;
      const bid = uid(slug(s.h));
      const mins = minutes(words(body));
      pathN++;
      parent = bid;
      html += '<section class="step core bridge" id="' + bid + '" data-zone="window" data-fig="' + (prev ? prev.part + "." + prev.step : "0.0") + '" data-core="' + pathN + '" data-path aria-labelledby="' + bid + '-h">' +
        '<p class="step-kicker"><i aria-hidden="true"></i>' + lib.escText(s.tag || "Brief") + ', <span class="num">about ' + mins + " min</span></p>" +
        '<h2 id="' + bid + '-h" class="step-h">' + s.h + '</h2><div class="prose">' + body + "</div></section>";
      items.push({ href: "#" + bid, t: lib.decode(tagFree(s.h)), m: mins + " min" });
      continue;
    }
    const sid = uid(slug(s.h));
    const fig = s.part + "." + s.step;
    const mins = minutes(words(s.html));
    if (!s.optional) {
      coreN++; pathN++;
      parent = sid;
      const total = D.counted ? work.aws.chapters[coreN - 1] : mins + (partWords ? minutes(partWords) : 0);
      html += '<section class="step core" id="' + sid + '" data-zone="window" data-fig="' + fig + '" data-core="' + pathN + '" data-path aria-labelledby="' + sid + '-h">' +
        '<p class="step-kicker"><i aria-hidden="true"></i>Core 30, chapter ' + coreN + " of " + coreSteps.length + ', <span class="num">about ' + total + " min</span></p>" +
        '<h2 id="' + sid + '-h" class="step-h">' + s.h + "</h2>" + partBrief + '<div class="prose">' + s.html + "</div>" + checksAfter(sid) + "</section>";
      items.push({ href: "#" + sid, t: lib.decode(tagFree(s.h)), m: total + " min" });
      partBrief = ""; partWords = 0;
    } else {
      html = lib.addDeepDive(html, { id: sid, fig: fig, title: s.h, mins: mins, body: s.html, kind: s.extra ? "Reference" : "Go deeper" });
    }
  }
  if (partBrief) throw new Error(id + ": a part brief has no required step after it");
  for (const ch of Object.keys(inline)) if (!inlinePlaced.has(ch)) throw new Error(id + ": inline checks name chapter " + ch + ", which is not a required chapter of the day");
  // a rewritten day: one click to go deeper under each chapter (lesson-lib oneClick)
  if (lib.isRewritten(id)) html = lib.oneClick(html, D.deeperFig);
  items.forEach((it, n) => { it.n = n; });

  // the flow board: one step, with a picker when the day has two flows
  const specs = D.boards.map((b) => Object.assign({}, b, { spec: "./board/specs/" + b.spec, data: loadSpec(b.spec, b.runs) }));
  const legend = '<div class="nojs-only board-legend"><h3 class="sub-h">What is in the flow</h3>' + specs.map((b) =>
    (specs.length > 1 ? "<h4>" + lib.escText(b.name) + "</h4>" : "") + '<dl class="legend">' + b.data.nodes.map((nd) =>
      "<div><dt>" + lib.escText(nd.name) + "</dt><dd>" + lib.escText(nd.does || "") + "</dd>" + (nd.fails ? '<dd class="legend-fails">' + lib.escText(nd.fails) + "</dd>" : "") + "</div>").join("") + "</dl>").join("") +
    '<p class="hint">The flow itself, its runs and its step-by-step play need JavaScript.</p></div>';
  const picker = specs.length > 1 ? '<div class="board-pick js-only" id="board-pick" role="group" aria-label="Pick a flow">' + specs.map((b, k) =>
    '<button type="button" class="chip" data-board="' + k + '" aria-pressed="' + (k === 0) + '">' + lib.escText(b.name) + "</button>").join("") + "</div>" : "";
  const boardN = pathN + 1;
  const how = '<p class="step-sub">The day&rsquo;s idea as a workflow. ' + flowHow(specs) + (specs.every((b) => lib.hasLevels(b.data)) ? " Each" : " each") + " step below lights up its block.</p>";
  const boardT = specs.length > 1 ? "Today, as two working systems" : specs[0].data.title || "Today, as a working system";
  const noDay = (t) => { const x = t.replace(/^Day \d+: /, ""); return x.charAt(0).toUpperCase() + x.slice(1); };   // the top line already names the day
  html += '<section class="step board-step" id="board" data-zone="board" data-core="' + boardN + '" data-path aria-labelledby="board-h">' +
    '<h2 id="board-h" class="step-h">' + lib.escText(BOARD ? noDay(boardT) : boardT) + "</h2>" + (BOARD ? "" : how) + picker +
    '<div class="board-slot" id="board-slot"></div>' +
    '<div class="plays-wrap js-only" id="plays-wrap" aria-live="off"><p class="board-wait" id="board-wait">The flow loads when you reach this step.</p></div>' +
    (BOARD ? '<details class="flow-how" id="flow-how"><summary>How this flow works</summary>' + how + "</details>" : "") + legend + "</section>";
  items.push({ href: "#board", t: BOARD ? "Full flow" : specs.length > 1 ? "Two working systems" : "As a working system", m: "Play it", n: boardN });

  const deep = R.deepDives.map((d) => '<details class="more"><summary>' + d.title + (d.meta ? ' <span class="more-meta">' + lib.escText(d.meta.replace(/\.$/, "")) + "</span>" : "") +
    '</summary><div class="more-body">' + d.html + "</div></details>").join("");
  // The last chapter is checks, notes and sources. Goals, the deliverable and Finish (the day summary) live in the
  // Notes panel beside it (Charles, Dec 3, 5:36 PM); the grid below shows only without JavaScript and in print.
  const finishT = BOARD ? "Finish the day" : R.closures.length || deep ? "Checks, notes and sources" : "Checks and sources";
  // Week 3 on: the cloud cert step takes its cloud's exam-style check; the rest of the checks keep their place
  const placed = new Set(inlineQs);
  let certHtml = "";
  if (R.cert) {
    for (const p of R.cert.panes) {
      const q = R.quiz.questions[p.q];
      if (!q || q.cloud !== p.cloud) throw new Error(id + ": the " + p.cloud + " cert step names check " + p.q + ", which is not a " + p.cloud + " question");
      placed.add(p.q);
    }
    certHtml = '<h3 class="sub-h">' + R.cert.h + "</h3>" + R.cert.intro + '<div class="cloudpath">' + R.cert.panes.map((p) =>
      '<section class="cloud-pane" data-cloud="' + p.cloud + '"><h3 class="cloud-h"><span class="cloud-tag">' + lib.escText(p.tag) + "</span>" + p.h + "</h3>" +
      p.intro + questionHtml(R.quiz.questions[p.q], p.q, "Exam-style check, not graded") + p.gap + "</section>").join("") + "</div>";
  }
  const rest = R.quiz.questions.some((q, k) => !placed.has(k));
  const nextLink = '<a class="next" href="' + D.next.href + '"><span class="next-label">Next</span><b>' + lib.escText(D.next.label.replace(/^(.*Day \d+):\s*/, "$1, ")) + "</b><span>" + lib.escText(D.next.note) + "</span></a>";
  const checksT = BOARD ? "Checks" : inlineQs.size ? "More checks" : "Check your understanding";
  let checks = "";
  if (rest || !R.cert) checks = '<h3 class="sub-h">' + checksT + "</h3>" + checksHtml(R.quiz.questions, placed);
  else if (BOARD) checks = '<h3 class="sub-h">' + checksT + '</h3><p>Today&rsquo;s checks are in the chapters, and your cloud cert check is below.<span class="js-only"> What&rsquo;s left today lists any you haven&rsquo;t done.</span></p>';
  const deliver = R.deliverable.map((d) => "<li>" + d + "</li>").join("");
  const goals = '<h3 class="sub-h">By the end of today you can</h3><ul class="goal-list">' + R.goals.map((g) => "<li>" + g + "</li>").join("") + "</ul>";
  const deliverable = '<h3 class="sub-h">Today’s deliverable</h3><p>Commit this to your project repo.</p><ul class="deliv">' + deliver + "</ul>";
  const delivId = R.last ? "" : ' id="deliverable"';   // with no project on the page, "what's left today" leads here
  const project = R.last ? '<section class="step core" id="project" data-zone="window" data-fig="' + R.last.fig + '" data-core="' + (boardN + 2) + '" data-path aria-labelledby="project-h">' +
    '<p class="step-kicker"><i aria-hidden="true"></i>Your project, last step</p><h2 id="project-h" class="step-h">' + R.last.h + "</h2>" + (BOARD ? '<div class="turn-board js-only" id="turn-board"></div>' : "") + '<div class="prose">' + R.last.html + "</div>" + (BOARD ? "" : nextLink) + "</section>" : "";
  const notes = R.closures.map((c) => '<h3 class="sub-h">' + c.h + '</h3><div class="prose">' + c.html + "</div>").join("") + (deep ? '<h3 class="sub-h">Deep dives, optional</h3>' + deep : "");
  const sources = R.sources.length ? '<h3 class="sub-h">Sources and further reading</h3><ul class="sources">' + R.sources.map((x) => "<li>" + x + "</li>").join("") + "</ul>" : "";
  const finishOpen = '<section class="step" id="finish" data-zone="notes" data-core="' + (boardN + 1) + '" data-path aria-labelledby="finish-h">' +
    '<h2 id="finish-h" class="step-h">' + finishT + "</h2>";
  items.push({ href: "#finish", t: finishT, m: "Wrap up", n: boardN + 1 });
  if (BOARD) {
    // Every day ends in one order: checks, your cloud's check, today's deliverable, notes, sources, the next day. The project
    // keeps its own step number and its #project address inside this page, so saved work and links still find it.
    const names = R.closures.map((c, k) => k ? c.h.charAt(0).toLowerCase() + c.h.slice(1) : c.h).concat(deep ? [R.closures.length ? "deep dives" : "Deep dives"] : []);
    html += finishOpen + checks + certHtml.replace("Your cloud cert, about", "Your cloud cert check, about") +
      '<div class="nojs-only">' + goals + '</div><div class="deliv-now"' + delivId + ">" + deliverable + "</div>" + project +
      (notes ? '<details class="finish-notes"><summary>' + names.join(", and ") + "</summary>" + notes + "</details>" : "") + sources + nextLink + "</section>";
  } else {
    html += finishOpen + checks + certHtml + '<div class="finish-grid nojs-only"><div>' + goals + "</div><div>" + deliverable + "</div></div>" + notes + sources + (R.last ? "" : nextLink) + "</section>" + project;
    // Week 3 on: the learner's own project comes last, and the Next link moves into it
    if (R.last) items.push({ href: "#project", t: lib.decode(tagFree(R.last.h)), m: "Your client", n: boardN + 2 });
  }

  const stepper = "<ol>" + items.map((it) =>
    '<li><a class="step-a" href="' + it.href + '" data-step="' + it.n + '"><span class="step-dot" aria-hidden="true">' + (it.n + 1) + "</span>" +
    '<span class="step-t">' + lib.escText(it.t) + '</span><span class="step-m num">' + lib.escText(it.m) + '</span><span class="sr-only"></span></a></li>').join("") + "</ol>";

  const LESSON = {
    id, week: D.week, day: D.day, dayOf: "Day " + dayN + " of 50", dayTitle: D.short, weekTitle: D.weekTitle,
    phase: D.phase, project: D.project, title: R.title, where: "Week " + D.week + ", Day " + D.day,
    viz: "diagram", layout: D.layout, diagrams, links: {}, atlas: {}, fig: D.fig ? id : undefined,
    boards: specs.map((b) => Object.assign({ spec: b.spec, name: b.name }, b.start ? { start: b.start } : {}, b.runs ? { runs: b.runs } : {}, b.save ? { save: b.save } : {})),
    text: { match: MATCH_TEXT },
    core: { words: meta.words, readMin: READ_MIN, text: meta.text },
    goals: R.goals, deliverable: R.deliverable, next: { label: D.next.label, href: D.next.href },
  };

  const transcriptFile = "next/tools/transcripts/" + name + ".html";
  const transcript = fs.existsSync(path.join(ROOT, transcriptFile)) ? read(transcriptFile).trim() : "";
  let video = "";
  if (BASE) {
    video = read("next/tools/video.part.html").split("@POSTER@").join(hasPoster ? POSTER : "").split("@VIDEO@").join(BASE + key)
      .split("@DAY_ID@").join(id).replace("@KICKER@", () => "Week " + D.week + ", Day " + D.day + " · Today's video, 5 min")
      .replace("@VIDEO_TITLE@", () => lib.escText(D.video));
    video = transcript ? video.replace("@TRANSCRIPT@", () => transcript) : video.replace(/\s*<details class="dv-tr">[\s\S]*?<\/details>/, "");
  }
  let page = read("next/tools/lesson.tpl.html")
    .replace("@CONCEPTS@", () => conceptsOf(read(src)))
    .replace("@GEN_NOTE@", "Generated by next/tools/build-lessons.cjs from next/tools/lesson.tpl.html and " + src + ". Edit those, not this file.")
    .replace("@PAGE_TITLE@", "Week " + D.week + " Day " + D.day + " Lesson")
    .replace("@DESCRIPTION@", () => lib.escAttr(R.title + ": Week " + D.week + ", Day " + D.day + " of the FDE program."))
    .split("@DAY_ID@").join(id)
    .replace("@FOOTER_DAY@", "Week " + D.week + " Day " + D.day)
    .replace("@EXTRA_CSS@", (D.w3viz ? W3VIZ_CSS.map((f) => '<link rel="stylesheet" href="viz/w3/' + f + '">\n').join("") : "") +
      (D.w3viz && D.week === 5 ? '<link rel="stylesheet" href="viz/w5/w5-hops.css">\n' : "") +
      '<link rel="stylesheet" href="viz/stepdiagram.css">\n<link rel="stylesheet" href="viz/cloudpath.css">' + (D.rag ? '\n<link rel="stylesheet" href="viz/rag.css">' : "") +
      (D.fig ? '\n<link rel="stylesheet" href="viz/figkit.css">' : ""))
    .replace("@EXTRA_JS@", '<script src="viz/stepdiagram.js"></script>\n' +
      (D.w3viz ? vizScripts(D, id).map((f) => '<script src="viz/' + f + '"></script>\n').join("") : "") +
      '<script src="viz/cloudpath.js"></script>' + (D.rag ? '\n<script src="viz/rag.js"></script>' : "") +
      (D.fig ? '\n<script src="viz/figkit.js"></script>\n<script src="viz/figs/' + id + '.js"></script>' : ""))
    .split("@HUB@#week-1").join(LINKS.hub + "#week-" + D.week)
    .split("@HUB@").join(LINKS.hub)
    .split("@RESOURCES@").join(LINKS.resources)
    .split("@CLIENT@").join(LINKS.client)
    .split("@NEWS@").join(LINKS.news)
    .replace("@STEPS@", () => html)
    .replace("@STEPPER@", () => stepper)
    .replace("@LESSON_TITLE@", () => lib.escText(R.title))
    .replace("@LESSON_WHERE@", () => "Week " + D.week + ", " + D.weekday + ". Day " + dayN + " of 50.")
    .replace("@CLIENT_ASK@", () => clientAsk(D.week))
    .replace("@VIDEO_DIALOG@\n", () => video)
    .replace("@VIDEO_KEY@", () => BASE ? "    <dt><kbd>v</kbd></dt><dd>Open today's video</dd>\n" : "")
    .replace("@VIDEO_SCRIPT@", () => BASE ? '<script src="dayvideo.js"></script>\n' : "")
    // Week 3 on: a note for one cohort sits under the lede, and cohort-note.js shows it to that cohort only
    .replace("    </header>\n\n    <nav class=\"stepper\"", () => "    </header>\n" + (R.cohortNote ? "    " + R.cohortNote + "\n" : "") + "\n    <nav class=\"stepper\"")
    .replace("@WEEK_LOCK@\n", () => require("./week-lock.cjs").WEEK_LOCK)
    .replace('<script src="brownfield-setup.js">', (tag) => (R.cohortNote ? '<script src="cohort-note.js"></script>\n' : "") + tag);
  if (BOARD) page = require("./board-layout.cjs").apply(page, {
    hub: LINKS.hub, week: D.week, weekday: D.weekday, dayN, dayTime, facts, video: !!BASE, lanes: !!D.w3viz, quietPlay: !!D.quietPlay, where: "Week " + D.week + ", " + D.weekday + ". Day " + dayN + " of 50.",
  });
  // #cloud is the day's cloud part: Cloud and certifications links straight to it, so "Start Day N" lands there.
  page = page.replace('<div class="cloudpath">', '<div class="cloudpath" id="cloud">');
  const data = "/* Generated by next/tools/build-lessons.cjs from " + src + ". Do not edit by hand. */\n" +
    "window.LESSON = " + JSON.stringify(LESSON).replace(/</g, "\\u003c") + ";\n" +
    "window.QUIZ = " + JSON.stringify(R.quiz).replace(/</g, "\\u003c") + ";\n";
  const leaks = lib.entityLeaks(page);
  if (leaks.length) throw new Error(id + ": entity text would show on the page, line " + leaks.map((l) => l.line + " " + l.text).join(", "));
  return { ["next/" + name + ".html"]: page, ["next/" + name + "-data.js"]: data };
}

const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const outputs = Object.assign({}, ...Object.keys(DAYS).filter((d) => !only.length || only.includes(d)).map((d) => build(d)));
module.exports = { outputs, DAYS, build };

if (require.main === module) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [f, body] of Object.entries(outputs)) {
    const p = path.join(ROOT, f);
    const cur = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
    if (cur === body) continue;
    if (check) { stale++; console.error(f + " is out of date: run node next/tools/build-lessons.cjs"); }
    else { fs.writeFileSync(p, body); console.log("wrote " + f); }
  }
  if (check && stale) process.exit(1);
}
