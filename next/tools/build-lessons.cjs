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
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const lib = require("./lesson-lib.cjs");

const ROOT = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const esc = lib.escAttr;
const words = (html) => html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

const PROJECT = { phase: "Foundation AI Engineering", project: "Juniper Vale Mutual Loss Desk, solo, Weeks 1 to 5" };
const WEEK1 = Object.assign({ weekTitle: "Production LLM Engineering on Bedrock & Claude Code" }, PROJECT);
const WEEK2 = Object.assign({ weekTitle: "RAG & Knowledge Retrieval", rag: true }, PROJECT);
const WEEK3 = Object.assign({ weekTitle: "Single-Agent Design & Memory" }, PROJECT, { phase: "Agentic Systems" });
/* Week 5 keeps its diagrams, checks and decision labs in its own script, not in the pages (see weekData below). */
const WEEK5 = Object.assign({}, PROJECT, { weekTitle: "Neo4j Knowledge Graphs & Context Engineering", phase: "Agentic Systems",
  script: "assets/js/curriculum-week5.js", depthSteps: true });
/* Week 5 shares one flow, the governed GraphRAG service the week builds; each day opens on its own run. */
const GRAPH_BOARD = (start) => [{ spec: "w05-graphrag-service.js", name: "The governed GraphRAG service", start }];
/* Week 2 shares one flow, the RAG pipeline the Week 2 videos play; each day opens on its own run. */
const RAG_BOARD = (start) => [{ spec: "w02-rag-pipeline.js", name: "The RAG pipeline", start }];
/* Week 3 shares one flow too: the Loss Desk's single agent, built up over the week; each day opens on its own run. */
const AGENT_BOARD = (start) => [{ spec: "w03-single-agent.js", name: "The single agent", start }];
const WEEK4 = Object.assign({ weekTitle: "Multi-Agent Systems & Architecture Defense" }, PROJECT, { phase: "Agentic Systems" });
/* Week 4 shares one flow, the claims triage flow split into agents; each day opens on its own run. */
const TEAM_BOARD = (start) => [{ spec: "w04-multi-agent-triage.js", name: "The multi-agent triage flow", start }];
/* One entry per day. boards: the flow specs for the Flow tab (start: the run a shared flow opens on).
   next: where the page's "Next day" card goes. video: the title the day's video carries.
   rag: the day uses the Week 2 retrieval demos (next/viz/rag.js).
   bridges: Week 3 on, a source-bridge brief (by its id) that keeps only its first paragraphs, with a note for the rest.
   fig: the day's figure is drawn by the figure kit (next/viz/figkit.js) from next/viz/figs/<day>.js, not the generic step diagram.
   inline: check questions (by index) that sit right after the chapter they test (by the chapter's id), as Day 1 does;
   the rest stay at the end. Cloud-path questions stay at the end, side by side.
   runner: code the learner edits and runs in the page (next/runner/), by chapter id: the parts of
   next/runner/ex/<day>/exercise.json that sit at the end of that chapter, before its checks. */
const DAYS = {
  w01d2: Object.assign({ week: 1, day: 2, weekday: "Tuesday", short: "Model selection & API patterns",
    fig: true, inline: { "cost-and-latency-price": [1], "data-residency-the-axis": [0], "idempotency-make-a-retry": [3] },
    video: "Model Selection & API Patterns",
    boards: [{ spec: "w01d2-system1-cascade.js", name: "Pick, then route: the cascade" }, { spec: "w01d2-resilient-call.js", name: "The resilient call" }],
    next: { label: "Day 3: Prompt engineering & requirements synthesis", href: "w01d3.html", note: "Week 1, Wednesday. In the new design." } }, WEEK1),
  w01d3: Object.assign({ week: 1, day: 3, weekday: "Wednesday", short: "Prompt engineering & requirements synthesis",
    fig: true, inline: { "a-prompt-is-an": [1], "problem-identification-through-structured": [3], "three-lenses-structured-deterministic": [4] },
    video: "Prompt Engineering & Requirements Synthesis",
    boards: [{ spec: "w01d3-prompt-template.js", name: "A versioned prompt template" }],
    next: { label: "Day 4: Token optimization & output guardrails", href: "w01d4.html", note: "Week 1, Thursday. In the new design." } }, WEEK1),
  w01d4: Object.assign({ week: 1, day: 4, weekday: "Thursday", short: "Token optimization & output guardrails",
    fig: true, inline: { "prompt-caching-stop-paying": [0], "carry-less-and-measure": [1], "valid-json-can-still": [3, 4] },
    video: "Token Optimization & Output Guardrails",
    boards: [{ spec: "w01d4-output-hardening.js", name: "One hardened model call" }],
    next: { label: "Day 5: Build the LLM API client", href: "w01d5.html", note: "Week 1, Friday. In the new design." } }, WEEK1),
  w01d5: Object.assign({ week: 1, day: 5, weekday: "Friday", short: "Build the LLM API client",
    fig: true, inline: { "production-means-planning-for": [1], "log-everything-that-helps": [0], "how-to-review-llm": [2] },
    video: "Build the LLM API Client",
    boards: [{ spec: "w01d5-llm-client.js", name: "The client, built in layers" }],
    next: { label: "Week 2, Day 1: RAG fundamentals & chunking", href: "w02d1.html", note: "Week 2, Monday. In the new design." } }, WEEK1),
  w02d1: Object.assign({ week: 2, day: 1, weekday: "Monday", short: "RAG fundamentals & chunking",
    fig: true, inline: { "retrieval-vs-fine-tuning": [0], "size-the-corpus-first": [1], "three-families-of-chunking": [2] },
    runner: { "overlap-stitching-context-across": ["split", "ask"] },
    video: "RAG: A Library Card for the Model", boards: RAG_BOARD("ingest"),
    next: { label: "Day 2: Embeddings & vector stores", href: "w02d2.html", note: "Week 2, Tuesday. In the new design." } }, WEEK2),
  w02d2: Object.assign({ week: 2, day: 2, weekday: "Tuesday", short: "Embeddings & vector stores",
    fig: true, inline: { "ivfflat-lighter-and-faster": [3], "storable-is-not-indexable": [0], "dense-isn-t-the": [1] },
    video: "Embeddings & Vector Stores", boards: RAG_BOARD("dims"),
    next: { label: "Day 3: Retrieval strategies", href: "w02d3.html", note: "Week 2, Wednesday. In the new design." } }, WEEK2),
  w02d3: Object.assign({ week: 2, day: 3, weekday: "Wednesday", short: "Retrieval strategies",
    fig: true, inline: { "dense-search-matches-meaning": [0], "you-can-t-just": [1], "rrf-fuse-by-rank": [2] },
    video: "Retrieval Strategies", boards: RAG_BOARD("hybrid"),
    next: { label: "Day 4: RAG evaluation", href: "w02d4.html", note: "Week 2, Thursday. In the new design." } }, WEEK2),
  w02d4: Object.assign({ week: 2, day: 4, weekday: "Thursday", short: "RAG evaluation",
    fig: true, inline: { "context-precision-are-the": [2], "faithfulness-is-the-answer": [1], "how-the-scores-are": [3] },
    video: "RAG Evaluation", boards: RAG_BOARD("faith"),
    next: { label: "Day 5: The RAG eval harness, end to end", href: "w02d5.html", note: "Week 2, Friday. In the new design." } }, WEEK2),
  w02d5: Object.assign({ week: 2, day: 5, weekday: "Friday", short: "The RAG eval harness, end to end",
    fig: true, inline: { "embeddings-go-into-an": [3], "the-cross-encoder-pays": [0], "four-metrics-score-what": [2] },
    video: "RAG Eval Harness + End-to-End", boards: RAG_BOARD("harness"),
    next: { label: "Week 3, Day 1: Agent architectures & the ReAct loop", href: "w03d1.html", note: "Week 3, Monday. In the new design." } }, WEEK2),
  w03d1: Object.assign({ week: 3, day: 1, weekday: "Monday", short: "Agent architectures & the ReAct loop",
    fig: true, inline: { "the-thought-action-observation": [1], "workflows-vs-agents-and": [2], "tool-use-is-a": [0] },
    video: "Agent Architectures & the ReAct Loop", boards: AGENT_BOARD("loop"),
    next: { label: "Day 2: Tools & MCP", href: "w03d2.html", note: "Week 3, Tuesday. In the new design." } }, WEEK3),
  w03d2: Object.assign({ week: 3, day: 2, weekday: "Tuesday", short: "Tools & MCP",
    fig: true, inline: { "host-client-server-and": [0], "two-kinds-of-error": [1], "a-tool-is-arbitrary": [2] },
    video: "Tools & MCP", boards: AGENT_BOARD("tools"),
    // the policy lab is read whole: its Python sample comes over as the lab chapter's code sample (rewritten day)
    next: { label: "Day 3: The agent framework landscape", href: "w03d3.html", note: "Week 3, Wednesday. In the new design." } }, WEEK3),
  w03d3: Object.assign({ week: 3, day: 3, weekday: "Wednesday", short: "The agent framework landscape",
    fig: true, inline: { "openai-agents-sdk-five": [2], "handoffs-are-just-tool": [1], "microsoft-agent-framework-autogen": [0] },
    video: "The Agent Framework Landscape", boards: AGENT_BOARD("framework"),
    next: { label: "Day 4: Agent memory", href: "w03d4.html", note: "Week 3, Thursday. In the new design." } }, WEEK3),
  w03d4: Object.assign({ week: 3, day: 4, weekday: "Thursday", short: "Agent memory",
    fig: true, inline: { "working-memory-is-bounded": [0], "long-term-memory-lives": [1], "the-memory-store-namespaces": [2] },
    video: "Agent Memory", boards: AGENT_BOARD("memory"),
    next: { label: "Day 5: Building a production single agent", href: "w03d5.html", note: "Week 3, Friday. In the new design." } }, WEEK3),
  w03d5: Object.assign({ week: 3, day: 5, weekday: "Friday", short: "Building a production single agent",
    fig: true, inline: { "an-agent-is-a": [0], "built-in-middleware-for": [1], "response-format-folds-structure": [2] },
    video: "Building a Production Single Agent", boards: AGENT_BOARD("prod"),
    next: { label: "Week 4, Day 1: Multi-agent orchestration patterns", href: "w04d1.html", note: "Week 4, Monday. In the new design." } }, WEEK3),
  w04d1: Object.assign({ week: 4, day: 1, weekday: "Monday", short: "Multi-agent orchestration patterns",
    video: "Multi-Agent Orchestration Patterns", boards: TEAM_BOARD("handoff"),
    next: { label: "Day 2: LangGraph state & persistence", href: "w04d2.html", note: "Week 4, Tuesday. In the new design." } }, WEEK4),
  w04d2: Object.assign({ week: 4, day: 2, weekday: "Tuesday", short: "LangGraph state & persistence",
    video: "LangGraph State & Persistence", boards: TEAM_BOARD("resume"),
    next: { label: "Day 3: Multi-agent framework landscape", href: "w04d3.html", note: "Week 4, Wednesday. In the new design." } }, WEEK4),
  w04d3: Object.assign({ week: 4, day: 3, weekday: "Wednesday", short: "Multi-agent framework landscape",
    video: "Multi-Agent Framework Landscape", boards: TEAM_BOARD("port"),
    next: { label: "Day 4: Operating multi-agent systems", href: "w04d4.html", note: "Week 4, Thursday. In the new design." } }, WEEK4),
  w04d4: Object.assign({ week: 4, day: 4, weekday: "Thursday", short: "Operating multi-agent systems",
    video: "Operating Multi-Agent Systems", boards: TEAM_BOARD("fanout"),
    next: { label: "Day 5: Multi-agent architecture defense", href: "w04d5.html", note: "Week 4, Friday. In the new design." } }, WEEK4),
  w04d5: Object.assign({ week: 4, day: 5, weekday: "Friday", short: "Multi-agent architecture defense",
    video: "Multi-Agent Architecture Defense", boards: TEAM_BOARD("defend"),
    next: { label: "Week 5, Day 1: Property-graph domain model", href: "w05d1.html", note: "Week 5, Monday. In the new design." } }, WEEK4),
  w05d1: Object.assign({ week: 5, day: 1, weekday: "Monday", short: "Property-graph domain model",
    video: "Model the Client Domain as a Property Graph", boards: GRAPH_BOARD("model"),
    next: { label: "Day 2: Governed graph schema", href: "w05d2.html", note: "Week 5, Tuesday. In the new design." } }, WEEK5),
  w05d2: Object.assign({ week: 5, day: 2, weekday: "Tuesday", short: "Governed graph schema",
    video: "Design a Governed Graph Schema and Import", boards: GRAPH_BOARD("import"),
    next: { label: "Day 3: GraphRAG construction", href: "w05d3.html", note: "Week 5, Wednesday. In the new design." } }, WEEK5),
  w05d3: Object.assign({ week: 5, day: 3, weekday: "Wednesday", short: "GraphRAG construction",
    video: "Construct a Knowledge Graph and Choose a Retriever", boards: GRAPH_BOARD("extract"),
    next: { label: "Day 4: Production context engineering", href: "w05d4.html", note: "Week 5, Thursday. In the new design." } }, WEEK5),
  w05d4: Object.assign({ week: 5, day: 4, weekday: "Thursday", short: "Production context engineering",
    video: "Engineer Production Context with Graph and Vector Retrieval", boards: GRAPH_BOARD("context"),
    next: { label: "Day 5: GraphRAG model review", href: "w05d5.html", note: "Week 5, Friday. In the new design." } }, WEEK5),
  w05d5: Object.assign({ week: 5, day: 5, weekday: "Friday", short: "GraphRAG model review",
    video: "Review the Graph Model and Defend the GraphRAG Service", boards: GRAPH_BOARD("review"),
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

function loadSpec(file) {
  const ctx = { module: {} };
  vm.createContext(ctx);
  vm.runInContext(read("next/board/specs/" + file).replace(/export default/, "module.exports ="), ctx, { timeout: 1000 });
  return ctx.module.exports;
}

/* a check question, as Day 1 writes them; the matching wording is general here */
/* One in-page code runner panel (next/runner/). Text comes from next/runner/ex/<day>/exercise.json. */
function runnerHtml(day, part, ex) {
  const P = ex && ex.parts[part];
  if (!P) throw new Error(day + ": runner part " + part + " is not in next/runner/ex/" + day + "/exercise.json");
  for (const f of P.files) if (!fs.existsSync(path.join(ROOT, "next/runner/ex", day, f))) throw new Error(day + ": runner file " + f + " is missing");
  const rid = "run-" + part, e = lib.escText, a = lib.escAttr;
  const tabs = P.files.map((f, i) => '<button class="chip" type="button" data-file="' + a(f) + '" aria-pressed="' + (i === 0) + '">' +
    e(f) + ((ex.readOnly || []).includes(f) ? ' <span class="tab-note">read only</span>' : "") + "</button>").join("");
  const key = P.key ? '<div class="runner-key"><label class="field-label" for="runner-key">Your FDE gateway key</label>' +
    '<p class="field-help" id="runner-key-help">Your own fdeg_ key from the program site. It stays in this page&rsquo;s memory only, goes only to the program&rsquo;s model gateway, and is gone when you reload.</p>' +
    '<div class="key-row"><input id="runner-key" class="text-in mono" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="runner-key-help" placeholder="Paste the key">' +
    '<button class="btn btn-outline" type="button" data-act="use-key">Use key</button><p class="key-held" hidden>Key held in this page&rsquo;s memory.</p>' +
    '<button class="btn btn-quiet" type="button" data-act="forget-key" hidden>Forget key</button></div></div>' +
    '<label class="field-label" for="' + rid + '-q">Question</label><input id="' + rid + '-q" class="text-in" type="text" data-role="question" value="' + a(P.question || "") + '">' : "";
  const result = P.key
    ? '<div class="ask-result" hidden><h4 class="result-h">What it sent</h4><p class="sent-meta"></p><pre class="sent-pre"></pre>' +
      '<h4 class="result-h">Answer</h4><p class="answer-label"></p><blockquote class="answer"></blockquote></div>'
    : '<div class="runner-result" hidden><h4 class="result-h">Checks</h4><ul class="check-list"></ul><p class="run-error" hidden></p>' +
      '<div class="run-output"><h4 class="result-h">Output, <span class="out-count"></span></h4><pre class="out-pre" tabindex="0"></pre></div></div>';
  return '<div class="runner" id="' + rid + '" role="group" data-ex="' + a(day) + '" data-part="' + a(part) + '" aria-labelledby="' + rid + '-h">' +
    '<div class="runner-head"><h3 id="' + rid + '-h" class="runner-h">' + e(P.title) + '</h3><p class="runner-sub">' + e(P.sub) +
    (P.mins ? ' <span class="num">About ' + P.mins + " min.</span>" : "") + "</p></div>" +
    '<p class="runner-nojs nojs-only">This exercise runs in your browser and needs JavaScript turned on.</p>' +
    '<div class="runner-tabs js-only" role="group" aria-label="Files">' + tabs + "</div>" +
    '<div class="editor-host js-only" aria-label="Code editor"></div>' + key +
    '<div class="runner-actions js-only"><button class="btn btn-primary" type="button" data-act="run">' + e(P.action) + "</button>" +
    (P.key ? "" : '<button class="btn btn-quiet" type="button" data-act="reset">Reset this file</button>') +
    '<p class="runner-status" aria-live="polite"></p></div>' + result + "</div>";
}

function questionHtml(q, i) {
  const qid = "q" + i;
  const num = '<span class="q-n">Quick check, not graded</span>';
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

function build(id) {
  const D = DAYS[id];
  const src = srcOf(D);
  const dayN = (D.week - 1) * 5 + D.day;
  const R = lib.readLesson(read(src), src, null, weekData(D, id));
  if (!R.title || !R.seq.length || !R.quiz) throw new Error(src + ": could not read the lesson");
  // sanitize the diagram data: plain strings and numbers only, as the step diagram draws text, never markup
  const diagrams = JSON.parse(JSON.stringify(R.diagrams, (k, v) => typeof v === "string" ? v.replace(/<[^>]+>/g, "") : v));

  const meta = R.coreMeta[0] || { words: 0, text: "" };
  const num = (re) => { const m = re.exec(meta.text); return m ? +m[1] : null; };
  const READ_MIN = num(/~(\d+)\s*min read/) || 10;
  const REQ_MIN = num(/~(\d+)\s*min required/) || 30;
  const PACE = (meta.words || 1500) / READ_MIN;
  const minutes = (n) => Math.max(1, Math.round(n / PACE));

  const steps = R.seq.filter((s) => s.kind === "step");
  const briefs = R.seq.filter((s) => s.kind === "brief");

  // the video, when media.json names where this day's file is hosted
  let media = {};
  try { media = JSON.parse(read("next/tools/media.json")); } catch (e) { /* no media yet */ }
  const key = media.lessons && media.lessons[id];
  const BASE = media.base && key ? media.base.replace(/\/?$/, "/") : "";
  const launch = briefs[0] || { h: "Start here", none: true, html: BASE ? "<p>Watch today&rsquo;s video first, then read the Core 30 path step by step.</p>"
    : "<p>Read the Core 30 path step by step, then walk the flow and take the check.</p>" };
  const POSTER = "media/" + id + "-lesson-poster.jpg";
  const hasPoster = fs.existsSync(path.join(ROOT, "next", POSTER));
  const introFigure = BASE
    ? '<figure class="intro"><button type="button" class="intro-box dv-poster" data-dv-open aria-describedby="intro-cap">' +
      (hasPoster ? '<img src="' + POSTER + '" alt="" width="1280" height="720" loading="lazy">' : "") +
      '<span class="dv-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><span>Play today\'s video</span></span></button>' +
      '<figcaption id="intro-cap"><b>Today in 5 minutes.</b> Watch first, then read, walk the flow and explore. Captions are on the video, and the transcript is under it.</figcaption></figure>'
    : '<figure class="intro"><div class="intro-box intro-soon" aria-describedby="intro-cap"><span class="dv-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><span>Today\'s video is on its way</span></span></div>' +
      '<figcaption id="intro-cap"><b>Today in 5 minutes.</b> The day\'s video appears here once it is published. Until then, start with the reading.</figcaption></figure>';

  let html =
    '<section class="step" id="start" data-zone="window" data-fig="0.0" data-path aria-labelledby="start-h">' +
    '<div class="start-grid"><div class="start-text"><p class="summary">' + R.summary + "</p>" +
    '<ul class="facts"><li><span>Phase</span> ' + lib.escText(D.phase) + "</li><li><span>Client project</span> " + lib.escText(D.project) + "</li>" +
    '<li><span>Core 30, required</span> <span class="num">about ' + REQ_MIN + " min</span></li></ul>" +
    (R.progress ? '<aside class="mindset"><p class="mindset-k">' + lib.escText(R.progress.label) + "</p>" + R.progress.html + "</aside>" : "") +
    "</div>" + introFigure + "</div>" +
    '<div class="launch"><h2 id="start-h" class="step-h">' + launch.h + '</h2>' + (launch.none ? "" : '<p class="step-sub">Start here, before the Core 30 path.</p>') +
    '<div class="prose">' + launch.html + "</div></div></section>";

  // checks that sit right after their chapter (D.inline: chapter id -> question indexes)
  const inline = D.inline || {};
  const inlineQs = new Set();
  for (const [ch, list] of Object.entries(inline)) for (const k of list) {
    const q = R.quiz.questions[k];
    if (!q) throw new Error(id + ": inline check " + k + " (after " + ch + ") is not in the day's checks");
    if (q.cloud) throw new Error(id + ": inline check " + k + " is a cloud-path question; those stay at the end, side by side");
    if (inlineQs.has(k)) throw new Error(id + ": check " + k + " is placed twice");
    inlineQs.add(k);
  }
  const inlinePlaced = new Set();
  // in-page code runners (next/runner/): the panel's frame is static; next/runner/runner.js fills the editor and runs it
  const runnerMap = D.runner || {};
  const runnerEx = Object.keys(runnerMap).length ? JSON.parse(read("next/runner/ex/" + id + "/exercise.json")) : null;
  const runnerPlaced = new Set();
  const runnerAfter = (sid) => {
    if (!runnerMap[sid]) return "";
    runnerPlaced.add(sid);
    return runnerMap[sid].map((part) => runnerHtml(id, part, runnerEx)).join("");
  };
  const checksAfter = (sid) => {
    if (!inline[sid]) return "";
    inlinePlaced.add(sid);
    return '<div class="checks checks-inline">' + inline[sid].map((k) => questionHtml(R.quiz.questions[k], k)).join("") + "</div>";
  };
  const coreSteps = steps.filter((s) => !s.optional);
  const items = [];
  let parent = "start", coreN = 0, pathN = -1, briefN = 0;
  const seen = {};
  const uid = (base) => { let u = base, k = 2; while (seen[u]) u = base + "-" + k++; seen[u] = 1; return u; };
  const slug = (h) => h.replace(/<[^>]+>/g, "").toLowerCase().replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").split("-").slice(0, 4).join("-") || "step";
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
      items.push({ href: "#" + bid, t: s.h.replace(/<[^>]+>/g, ""), m: mins + " min" });
      continue;
    }
    const sid = uid(slug(s.h));
    const fig = s.part + "." + s.step;
    const mins = minutes(words(s.html));
    if (!s.optional) {
      coreN++; pathN++;
      parent = sid;
      const total = mins + (partWords ? minutes(partWords) : 0);
      html += '<section class="step core" id="' + sid + '" data-zone="window" data-fig="' + fig + '" data-core="' + pathN + '" data-path aria-labelledby="' + sid + '-h">' +
        '<p class="step-kicker"><i aria-hidden="true"></i>Core 30, chapter ' + coreN + " of " + coreSteps.length + ', <span class="num">about ' + total + " min</span></p>" +
        '<h2 id="' + sid + '-h" class="step-h">' + s.h + "</h2>" + partBrief + '<div class="prose">' + s.html + "</div>" + runnerAfter(sid) + checksAfter(sid) + "</section>";
      items.push({ href: "#" + sid, t: s.h.replace(/<[^>]+>/g, ""), m: total + " min" });
      partBrief = ""; partWords = 0;
    } else {
      html = lib.addDeepDive(html, { id: sid, fig: fig, title: s.h, mins: mins, body: s.html, kind: s.extra ? "Reference" : "Go deeper" });
    }
  }
  if (partBrief) throw new Error(id + ": a part brief has no required step after it");
  for (const ch of Object.keys(runnerMap)) if (!runnerPlaced.has(ch)) throw new Error(id + ": runner names chapter " + ch + ", which is not a required chapter of the day");
  for (const ch of Object.keys(inline)) if (!inlinePlaced.has(ch)) throw new Error(id + ": inline checks name chapter " + ch + ", which is not a required chapter of the day");
  // a rewritten day: one click to go deeper under each chapter (lesson-lib oneClick)
  if (lib.isRewritten(id)) html = lib.oneClick(html);
  items.forEach((it, n) => { it.n = n; });

  // the flow board: one step, with a picker when the day has two flows
  const specs = D.boards.map((b) => Object.assign({}, b, { spec: "./board/specs/" + b.spec, data: loadSpec(b.spec) }));
  const legend = '<div class="nojs-only board-legend"><h3 class="sub-h">What is in the flow</h3>' + specs.map((b) =>
    (specs.length > 1 ? "<h4>" + lib.escText(b.name) + "</h4>" : "") + '<dl class="legend">' + b.data.nodes.map((nd) =>
      "<div><dt>" + lib.escText(nd.name) + "</dt><dd>" + lib.escText(nd.does || "") + "</dd>" + (nd.fails ? '<dd class="legend-fails">' + lib.escText(nd.fails) + "</dd>" : "") + "</div>").join("") + "</dl>").join("") +
    '<p class="hint">The flow itself, its runs and its step-by-step play need JavaScript.</p></div>';
  const picker = specs.length > 1 ? '<div class="board-pick js-only" id="board-pick" role="group" aria-label="Pick a flow">' + specs.map((b, k) =>
    '<button type="button" class="chip" data-board="' + k + '" aria-pressed="' + (k === 0) + '">' + lib.escText(b.name) + "</button>").join("") + "</div>" : "";
  const boardN = pathN + 1;
  html += '<section class="step board-step" id="board" data-zone="board" data-core="' + boardN + '" data-path aria-labelledby="board-h">' +
    '<h2 id="board-h" class="step-h">' + lib.escText(specs.length > 1 ? "Today, as two working systems" : specs[0].data.title || "Today, as a working system") + "</h2>" +
    '<p class="step-sub">The day&rsquo;s idea as a workflow. Pick a run in the flow, then step through it: each step below lights up its block.</p>' + picker +
    '<div class="board-slot" id="board-slot"></div>' +
    '<div class="plays-wrap js-only" id="plays-wrap" aria-live="off"><p class="board-wait" id="board-wait">The flow loads when you reach this step.</p></div>' + legend + "</section>";
  items.push({ href: "#board", t: specs.length > 1 ? "Two working systems" : "As a working system", m: "Play it", n: boardN });

  const deep = R.deepDives.map((d) => '<details class="more"><summary>' + d.title + (d.meta ? ' <span class="more-meta">' + lib.escText(d.meta.replace(/\.$/, "")) + "</span>" : "") +
    '</summary><div class="more-body">' + d.html + "</div></details>").join("");
  // The last chapter is checks, notes and sources. Goals, the deliverable and Finish (the day summary) live in the
  // Notes panel beside it (Charles, Dec 3, 5:36 PM); the grid below shows only without JavaScript and in print.
  const finishT = R.closures.length || deep ? "Checks, notes and sources" : "Checks and sources";
  html += '<section class="step" id="finish" data-zone="notes" data-core="' + (boardN + 1) + '" data-path aria-labelledby="finish-h">' +
    '<h2 id="finish-h" class="step-h">' + finishT + '</h2>' +
    '<h3 class="sub-h">' + (inlineQs.size ? "More checks" : "Check your understanding") + "</h3>" + checksHtml(R.quiz.questions, inlineQs) +
    '<div class="finish-grid nojs-only"><div><h3 class="sub-h">By the end of today you can</h3><ul class="goal-list">' + R.goals.map((g) => "<li>" + g + "</li>").join("") + "</ul></div>" +
    '<div><h3 class="sub-h">Today’s deliverable</h3><p>Commit this to your project repo.</p><ul class="deliv">' + R.deliverable.map((d) => "<li>" + d + "</li>").join("") + "</ul></div></div>" +
    R.closures.map((c) => '<h3 class="sub-h">' + c.h + '</h3><div class="prose">' + c.html + "</div>").join("") +
    (deep ? '<h3 class="sub-h">Deep dives, optional</h3>' + deep : "") +
    (R.sources.length ? '<h3 class="sub-h">Sources and further reading</h3><ul class="sources">' + R.sources.map((x) => "<li>" + x + "</li>").join("") + "</ul>" : "") +
    '<a class="next" href="' + D.next.href + '"><span class="next-label">Next</span><b>' + lib.escText(D.next.label.replace(/^(.*Day \d+):\s*/, "$1, ")) + "</b><span>" + lib.escText(D.next.note) + "</span></a></section>";
  items.push({ href: "#finish", t: finishT, m: "Wrap up", n: boardN + 1 });

  const stepper = "<ol>" + items.map((it) =>
    '<li><a class="step-a" href="' + it.href + '" data-step="' + it.n + '"><span class="step-dot" aria-hidden="true">' + (it.n + 1) + "</span>" +
    '<span class="step-t">' + lib.escText(it.t) + '</span><span class="step-m num">' + lib.escText(it.m) + '</span><span class="sr-only"></span></a></li>').join("") + "</ol>";

  const LESSON = {
    id, week: D.week, day: D.day, dayOf: "Day " + dayN + " of 50", dayTitle: D.short, weekTitle: D.weekTitle,
    phase: D.phase, project: D.project, title: R.title, where: "Week " + D.week + ", Day " + D.day,
    viz: "diagram", diagrams, links: {}, atlas: {}, fig: D.fig ? id : undefined,
    boards: specs.map((b) => Object.assign({ spec: b.spec, name: b.name }, b.start ? { start: b.start } : {})),
    text: { match: MATCH_TEXT },
    core: { words: meta.words, readMin: READ_MIN, text: meta.text },
    goals: R.goals, deliverable: R.deliverable, next: { label: D.next.label, href: D.next.href },
  };

  const transcriptFile = "next/tools/transcripts/" + id + ".html";
  const transcript = fs.existsSync(path.join(ROOT, transcriptFile)) ? read(transcriptFile).trim() : "";
  let video = "";
  if (BASE) {
    video = read("next/tools/video.part.html").split("@POSTER@").join(hasPoster ? POSTER : "").split("@VIDEO@").join(BASE + key)
      .split("@DAY_ID@").join(id).replace("@KICKER@", () => "Week " + D.week + ", Day " + D.day + " · Today's video, 5 min")
      .replace("@VIDEO_TITLE@", () => lib.escText(D.video));
    video = transcript ? video.replace("@TRANSCRIPT@", () => transcript) : video.replace(/\s*<details class="dv-tr">[\s\S]*?<\/details>/, "");
  }
  const page = read("next/tools/lesson.tpl.html")
    .replace("@CONCEPTS@", () => conceptsOf(read(src)))
    .replace("@GEN_NOTE@", "Generated by next/tools/build-lessons.cjs from next/tools/lesson.tpl.html and " + src + ". Edit those, not this file.")
    .replace("@PAGE_TITLE@", "Week " + D.week + " Day " + D.day + " Lesson")
    .replace("@DESCRIPTION@", () => lib.escAttr(R.title + ": Week " + D.week + ", Day " + D.day + " of the FDE program."))
    .split("@DAY_ID@").join(id)
    .replace("@FOOTER_DAY@", "Week " + D.week + " Day " + D.day)
    .replace("@EXTRA_CSS@", '<link rel="stylesheet" href="viz/stepdiagram.css">\n<link rel="stylesheet" href="viz/cloudpath.css">' + (D.rag ? '\n<link rel="stylesheet" href="viz/rag.css">' : "") +
      (D.fig ? '\n<link rel="stylesheet" href="viz/figkit.css">' : "") + (D.runner ? '\n<link rel="stylesheet" href="runner/runner.css">' : ""))
    .replace("@EXTRA_JS@", '<script src="viz/stepdiagram.js"></script>\n<script src="viz/cloudpath.js"></script>' + (D.rag ? '\n<script src="viz/rag.js"></script>' : "") +
      (D.fig ? '\n<script src="viz/figkit.js"></script>\n<script src="viz/figs/' + id + '.js"></script>' : "") +
      (D.runner ? '\n<script src="runner/runner.js" defer></script>' : ""))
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
    .replace("@VIDEO_SCRIPT@", () => BASE ? '<script src="dayvideo.js"></script>\n' : "");
  const data = "/* Generated by next/tools/build-lessons.cjs from " + src + ". Do not edit by hand. */\n" +
    "window.LESSON = " + JSON.stringify(LESSON).replace(/</g, "\\u003c") + ";\n" +
    "window.QUIZ = " + JSON.stringify(R.quiz).replace(/</g, "\\u003c") + ";\n";
  return { ["next/" + id + ".html"]: page, ["next/" + id + "-data.js"]: data };
}

const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const outputs = Object.assign({}, ...Object.keys(DAYS).filter((d) => !only.length || only.includes(d)).map(build));
module.exports = { outputs, DAYS };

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
