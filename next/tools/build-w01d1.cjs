#!/usr/bin/env node
/* Builds next/w01d1.html and next/w01d1-data.js, the redesigned Week 1 Day 1 lesson.
   Run from the repository root:  node next/tools/build-w01d1.cjs        (write the files)
                                  node next/tools/build-w01d1.cjs --check (exit 1 if they are out of date)

   One source of truth: the lesson text, the predict question and the six-question check are read from the
   current lesson, weeks/w01/d1.html, every time. A content fix there reaches this page on the next build, and
   tests/next-shell.test.cjs fails until it does. The Week 1 client ask comes from next/client-delivery-data.js.

   The page layout is next/tools/lesson.tpl.html (the approved direction D draft), shared with every lesson in the new
   design (next/tools/build-lessons.cjs builds the other days). The video modal is next/tools/video.part.html with the
   transcript from next/tools/transcripts/w01d1.html; it is only built in when next/tools/media.json names where the
   videos are hosted and the day's file (videos stay out of git). Without it the first step shows that the video is on its way. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const lib = require("./lesson-lib.cjs");

const ROOT = path.resolve(__dirname, "..", "..");
const NEXT = path.join(ROOT, "next");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const words = (html) => lib.plain(html, { gap: " " }).split(/\s+/).filter(Boolean).length;
const unattr = (s) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/* Where the links go. The hub, resources and client pages are in the new design; news still points at the
   current site's page. Each later pull request swaps its own entry when its page lands. */
const LINKS = {
  hub: "index.html",
  nextDay: "w01d2.html",
  resources: "index.html#resources",
  client: "client-lead.html",
  clientWeek1: "client-lead.html?w=1#requirements",
  news: "news.html",
  atlas: "atlas.html",
};

/* ---------- 1. the current lesson ---------- */
const conceptsOf = (html) => ((html.match(/<meta\s+name="fde-concepts"\s+content="([^"]*)"/) || [])[1] || "").split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9-]+$/.test(s)).join(",");
const PAGE_PATH = "weeks/w01/d1.html";
const page = read(PAGE_PATH);
const SOURCES = lib.sources(page, PAGE_PATH);

// Every reading step, in order: <section class="step" data-step="n"> or <details class="... step" data-step="n">.
function stepBlocks(h) {
  const out = [];
  const open = /<(section|details) class="([^"]*\bstep\b[^"]*)"[^>]*data-step="(\d+)"[^>]*>/g;
  let m;
  while ((m = open.exec(h))) {
    const tag = m[1];
    const scan = new RegExp("<" + tag + "[\\s>]|</" + tag + ">", "g");
    scan.lastIndex = open.lastIndex;
    let depth = 1, x;
    while (depth && (x = scan.exec(h))) depth += x[0][1] === "/" ? -1 : 1;
    if (!x) throw new Error("unclosed <" + tag + "> for step " + m[3]);
    out.push({ optional: /\boptional\b/.test(m[2]), step: +m[3], inner: h.slice(open.lastIndex, x.index) });
    open.lastIndex = x.index;
  }
  return out;
}
// Nested <details class="deep"> blocks are the current page's own extras (a live call, a code sample); the new
// layout keeps the paragraphs, lists and the interactive demos (div.ix-*) that sit in the step itself.
function dropDetails(s) {
  let t = s, prev;
  do { prev = t; t = t.replace(/<details[^>]*>(?:(?!<details)[\s\S])*?<\/details>/g, ""); } while (t !== prev);
  return t;
}
const oneLine = (s) => s.replace(/\s*\n\s*/g, " ");
function stepBody(inner) {
  const t = dropDetails(inner);
  const tag = (t.match(/<div class="tag">([\s\S]*?)<\/div>/) || [])[1] || "";
  const h2 = (t.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) || [])[1] || "";
  const parts = [...t.matchAll(/<(p|ol|ul)\b[^>]*>[\s\S]*?<\/\1>|<div class="ix-(?:temp|spot)"[\s\S]*?<\/div>/g)]
    .map((x) => x[1] ? oneLine(x[0]).replace(/^<(p|ol|ul)\b[^>]*>/, "<$1>") : x[0]);
  // The live call (div.ix-run) needs the signed-in backend the new site doesn't have yet, so it is left out with no
  // placeholder note (Charles, Dec 3). next/tools/content-check.cjs flags a sentence that ends in a colon with nothing
  // after it, so the text never points at something that isn't there.
  const out = parts;
  return { tag: oneLine(tag).trim(), h2: oneLine(h2).trim(), html: out.join("") };
}

const sections = stepBlocks(page).map((b) => {
  const body = stepBody(b.inner);
  return { step: b.step, core: !b.optional, tag: b.optional ? "Go deeper" : body.tag, h2: body.h2, html: body.html };
});
if (sections.length !== 13) throw new Error("expected 13 reading steps in " + PAGE_PATH + ", found " + sections.length);

// the check: window.QUIZ in the page's inline script
const quizSrc = (page.match(/window\.QUIZ\s*=\s*\{[\s\S]*?\n\};/) || [])[0];
if (!quizSrc) throw new Error("no window.QUIZ in " + PAGE_PATH);
const qctx = { window: {} };
vm.createContext(qctx);
vm.runInContext(quizSrc, qctx);
const QUIZ = JSON.parse(JSON.stringify(qctx.window.QUIZ));

// the predict prompt is the core interaction's data-q / data-a
const predictTag = (page.match(/<div class="ix-predict"(?:\s+[\w-]+(?:="[^"]*")?)*\s*>/) || [])[0] || "";
const attr = (tag, name) => { const m = new RegExp("\\b" + name + '="([^"]*)"').exec(tag); return m ? unattr(m[1]) : ""; };
const predict = { q: attr(predictTag, "data-q"), a: attr(predictTag, "data-a") };
if (!predict.q || !predict.a) throw new Error("no predict question in " + PAGE_PATH);

// Core 30 numbers, title, launch sequence, goals and deliverable
const coreText = oneLine((page.match(/<span class="core30-meta"[^>]*>([\s\S]*?)<\/span>/) || [])[1] || "");
const coreWords = +((page.match(/data-core-words="(\d+)"/) || [])[1] || 0);
const pageTitle = lib.plain(oneLine((page.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "")).trim();

/* Fixed lesson facts. The summary is reworded for this layout (the figure sits beside the reading here, not in
   a right-hand panel); everything else is the current lesson's own text. */
const FACTS = {
  id: "w01d1", week: 1, day: 1, dayOf: "Day 1 of 50", dayTitle: "LLM fundamentals",
  weekTitle: "Production LLM Engineering on Bedrock & Claude Code",
  phase: "Foundation AI Engineering", project: "Juniper Vale Mutual Loss Desk, solo, Weeks 1 to 5",
  summary: "Every superpower and every failure of an LLM traces back to one finite resource: the <strong>context window</strong>. Today you learn to think like the model's accountant: to work out what the system can actually <em>see</em> when it answers, and what it's quietly missing. That diagnosis is the first thing a Forward Deployed Engineer does in week one at a client. As you read, the window figure assembles one real request slice by slice, then shows what happens when it overflows.",
  next: { label: "Day 2: Model selection & API patterns", href: LINKS.nextDay },
};

const launchBlock = (page.match(/<section class="w1-core-brief"[\s\S]*?<\/section>/) || [])[0] || "";
const launch = {
  h2: "Launch sequence",
  html: [...dropDetails(launchBlock).matchAll(/<(p|ol|ul)\b[^>]*>[\s\S]*?<\/\1>/g)]
    .filter((x) => !/^<p class="w1-source-anchor"/.test(x[0])).map((x) => oneLine(x[0])).join(" "),
};
const listAfter = (re) => {
  const m = re.exec(page);
  if (!m) return [];
  const list = page.slice(m.index).match(/<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/);
  return list ? [...list[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((x) => oneLine(x[1]).trim()) : [];
};

const LESSON = Object.assign({}, FACTS, {
  title: pageTitle,
  where: "Week 1, Day 1",
  viz: "window",
  layout: "board",
  links: { atlas: LINKS.atlas },
  atlas: {
    notes: { href: LINKS.atlas, text: "The Mindset: six traits, principles and traps" },
    board: { href: LINKS.atlas, text: "App Modernization: diagnose before you build, spec before code" },
  },
  boards: [{ spec: "./board/specs/w01d1-agent-session.js", name: "One Claude Code session" }],
  text: {
    mcq: { yes: "Yes, a window problem", no: "Not a window problem", also: "Also a window problem", all: "The window problems are", say: "the window problems" },
    match: { item: "mechanism", items: "mechanisms", target: "symptom" },
  },
  core: { words: coreWords, text: coreText },
  launch,
  sections,
  predict,
  goals: listAfter(/<div class="ma-k">By the end of today you can<\/div>/),
  deliverable: listAfter(/<div class="ma-k">Deliverable/),
});

/* ---------- 2. the Week 1 client ask, from next/client-delivery-data.js ---------- */
const cd = read("next/client-delivery-data.js");
const w1 = cd.match(/\n\s*1:\s*\{[\s\S]*?\bask:\s*"((?:[^"\\]|\\.)*)"/);
if (!w1) throw new Error("no Week 1 ask in next/client-delivery-data.js");
const w1Ask = JSON.parse('"' + w1[1] + '"');
const firstSentence = (t) => { const f = ((t.match(/^.*?[.!?](\s|$)/) || [t])[0]).trim(); return f.length > 96 ? f.slice(0, 96).replace(/\s+\S*$/, "") : f; };
const clientAsk = "This week&rsquo;s client ask, from Juniper Vale Mutual Loss Desk: " +
  '<a href="' + LINKS.clientWeek1 + '">&ldquo;' + esc(firstSentence(w1Ask.replace(/^Welcome to [^!]*!\s*/, ""))).replace(/[.!?]$/, "") + "…&rdquo;</a>";

/* ---------- 3. the board spec (no-JavaScript legend) ---------- */
const specCtx = { module: {} };
vm.createContext(specCtx);
vm.runInContext(read("next/board/specs/w01d1-agent-session.js").replace(/export default/, "module.exports ="), specCtx);
const SPEC = specCtx.module.exports;

/* ---------- 4. media (hosted outside git) ---------- */
// media.json: { "base": "<the video host, an https origin ending in />", "lesson": "<object key of the day's video>" }. The poster is small and
// lives in git at next/media/, so the page shows it even before the video loads.
let media = { base: "" };
try { media = JSON.parse(read("next/tools/media.json")); } catch (e) { /* no media yet */ }
const MEDIA = media.base && media.lesson ? media.base.replace(/\/?$/, "/") : "";
const VIDEO_URL = MEDIA ? MEDIA + media.lesson : "";
const POSTER = "media/w01d1-lesson-poster.jpg";

/* ---------- 5. the steps (layout from the direction D draft) ---------- */
const metaParts = lib.plain(coreText).split(/\s*·\s*/);
const metaNum = (re) => { for (const p of metaParts) { const m = re.exec(p); if (m) return +m[1]; } return null; };
const READ_MIN = metaNum(/~(\d+)\s*min read/), REQ_MIN = metaNum(/~(\d+)\s*min required/);
if (!READ_MIN || !REQ_MIN || !coreWords) throw new Error(PAGE_PATH + ": gives no reading time, required time or word count");   // printed on the page, so never a default
const PACE = coreWords / READ_MIN;
const minutes = (n) => Math.max(1, Math.round(n / PACE));

// Each reading step's id, in source order (two required chapters open the day, then the slices).
const SHORT = ["one-window", "capabilities-limits", "system-prompt", "few-shot", "retrieved-context", "history", "user-question",
  "room-to-answer", "budget-math", "sampling", "claude-sampling", "hallucination", "claude-code"];
// where each check question goes, by step id: the chapter it tests (history, room to answer, sampling on Claude,
// hallucination); the matching question spans four chapters, so it closes the day
const QS_IN = { history: [0], "room-to-answer": [2], "claude-sampling": [5], hallucination: [1, 3] };
const QS_FINISH = [4];
const PREDICT_BEFORE = SHORT.indexOf("history");
const ATLAS = {
  history: { text: "The Mindset: the XY problem, when a client asks for Y and needs X" },
  hallucination: { text: "App Modernization: diagnose before you build" },
  "claude-code": { text: "App Modernization: spec-driven development, explore, plan, then code" },
};
const atlasLink = (a) => '<p class="atlas-link"><a href="' + LINKS.atlas + '"><span class="atlas-k">In the Mindset Atlas</span>' + esc(a.text) + "</a></p>";

function questionHtml(i) {
  const q = QUIZ.questions[i];
  if (!q) throw new Error("the check has no question " + i);
  const qid = "q" + i;
  const num = '<span class="q-n">Quick check, not graded</span>';
  const fb = '<div class="fb" aria-live="polite"></div>';
  if (q.type === "scq" || q.type === "tf" || q.type === "mcq") {
    const opts = q.type === "tf" ? ["True", "False"] : q.options;
    const kind = q.type === "mcq" ? "checkbox" : "radio";
    return '<fieldset class="q quick" id="' + qid + '" data-q="' + i + '"><legend>' + num + esc(q.stem) + "</legend>" +
      '<p class="hint js-only">' + (q.type === "mcq" ? "Pick every one that applies. Each pick is checked as you go." : "Your pick is checked at once. You can change it.") + "</p>" +
      opts.map((o, j) => '<label class="opt" data-j="' + j + '"><input type="' + kind + '" name="' + qid + '" value="' + j + '"><span>' + esc(o) + '</span><span class="why"></span></label>').join("") +
      fb + "</fieldset>";
  }
  if (q.type === "match") {
    const rights = q.pairs.map((p) => p.r);
    const order = rights.map((_, k) => (k + 1) % rights.length); // a fixed shuffle: no chip starts beside its symptom
    return '<div class="q quick match-q" id="' + qid + '" data-q="' + i + '" role="group" aria-labelledby="' + qid + '-stem">' +
      '<p class="q-stem" id="' + qid + '-stem">' + num + esc(q.stem) + "</p>" +
      '<p class="hint js-only" id="' + qid + '-how">Drag each mechanism onto its symptom. Or press a mechanism, then press a symptom.</p>' +
      '<ul class="dd-pool" aria-label="Mechanisms" data-pool>' + order.map((k) =>
        '<li><button type="button" class="dd-chip" data-r="' + k + '" aria-pressed="false" aria-describedby="' + qid + '-how">' + esc(rights[k]) + "</button></li>").join("") + "</ul>" +
      '<ol class="dd-targets">' + q.pairs.map((p, j) =>
        '<li class="dd-slot" data-j="' + j + '"><span class="dd-l" id="' + qid + "-l" + j + '">' + esc(p.l) + "</span>" +
        '<button type="button" class="dd-drop" data-j="' + j + '" aria-describedby="' + qid + "-l" + j + '"><span class="dd-empty">Drop a mechanism here</span></button>' +
        '<span class="dd-why"></span></li>').join("") + "</ol>" +
      '<div class="nojs-only"><p class="hint">With JavaScript off, the pairs are:</p><ul>' +
      q.pairs.map((p) => "<li>" + esc(p.l) + ": " + esc(p.r) + "</li>").join("") + "</ul></div>" + fb + "</div>";
  }
  return '<div class="q quick" id="' + qid + '" data-q="' + i + '"><label class="q-stem" for="' + qid + '-in">' + num + esc(q.stem) + "</label>" +
    '<p class="hint">' + esc(q.hint || "") + "</p>" +
    '<textarea class="field" id="' + qid + '-in" name="' + qid + '" autocomplete="off" placeholder="Low temperature is right because…"></textarea>' +
    '<details class="reveal model-a"><summary class="btn btn-outline">Show a model answer</summary><div class="reveal-body">' + esc(q.model) + "</div></details></div>";
}

const cores = [];
sections.forEach((s, i) => { if (s.core) cores.push(i); });
const secMinutes = (i) => minutes(words(sections[i].html) + (i === PREDICT_BEFORE ? words(predict.q + predict.a) : 0));
const ids = sections.map((s, i) => SHORT[i]);
const checksIn = (list) => list.length ? '<div class="checks">' + list.map(questionHtml).join("") + "</div>" : "";

const introFigure = MEDIA
  ? '<figure class="intro"><button type="button" class="intro-box dv-poster" data-dv-open aria-describedby="intro-cap">' +
    '<img src="' + POSTER + '" alt="" width="1280" height="720" loading="lazy">' +
    '<span class="dv-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><span>Play today\'s video</span></span></button>' +
    '<figcaption id="intro-cap"><b>Today in 5 minutes.</b> Watch first, then read, walk the flow and explore. Captions are on the video, and the transcript is under it.</figcaption></figure>'
  : '<figure class="intro"><div class="intro-box intro-soon" aria-describedby="intro-cap"><span class="dv-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><span>Today\'s video is on its way</span></span></div>' +
    '<figcaption id="intro-cap"><b>Today in 5 minutes.</b> The day\'s video appears here once it is published. Until then, start with the reading.</figcaption></figure>';

let steps =
  '<section class="step" id="start" data-zone="window" data-fig="0" data-path aria-labelledby="start-h">' +
  '<div class="start-grid"><div class="start-text"><p class="summary">' + LESSON.summary + "</p></div>" +
  introFigure + "</div>" +
  '<div class="launch"><h2 id="start-h" class="step-h">' + esc(launch.h2) + '</h2><p class="step-sub">Start here, before the Core 30 path.</p>' +
    '<div class="prose">' + launch.html + "</div></div></section>";

let parent = "start";
sections.forEach((s, i) => {
  const id = ids[i];
  if (i === PREDICT_BEFORE) {
    steps +=
      '<section class="step" id="predict" data-zone="window" data-path aria-labelledby="predict-h">' +
      '<h2 id="predict-h" class="step-h">Predict before you read on</h2>' +
      '<p class="step-sub">The next chapter answers this. Write your diagnosis first.</p>' +
      '<div class="predict"><p class="predict-q">' + esc(predict.q) + "</p>" +
      '<label for="predict-in">Your diagnosis, in a sentence or two</label>' +
      '<textarea class="field" id="predict-in" name="prediction" autocomplete="off" placeholder="The likely cause is…"></textarea>' +
      '<details class="reveal" id="predict-a"><summary class="btn btn-outline">Reveal the answer</summary><div class="reveal-body">' + predict.a + "</div></details></div></section>";
  }
  const extra = checksIn(QS_IN[id] || []) + (ATLAS[id] ? atlasLink(ATLAS[id]) : "");
  if (s.core) {
    const n = cores.indexOf(i) + 1;
    parent = id;
    steps +=
      '<section class="step core" id="' + id + '" data-zone="window" data-fig="' + s.step + '" data-core="' + (n - 1) + '" data-path aria-labelledby="' + id + '-h">' +
      '<p class="step-kicker"><i aria-hidden="true"></i>Core 30, chapter ' + n + " of " + cores.length + ', <span class="num">about ' + secMinutes(i) + " min</span></p>" +
      '<h2 id="' + id + '-h" class="step-h">' + s.h2 + "</h2>" +
      '<div class="prose">' + s.html + "</div>" + extra + "</section>";
  } else {
    let ddExtra = extra;
    if (lib.isRewritten("w01d1") && ATLAS[id]) {
      // one click to go deeper: a Go deeper never links away, so the Mindset Atlas pointer sits in the chapter itself
      ddExtra = checksIn(QS_IN[id] || []);
      const at = steps.lastIndexOf("<section "), dv = steps.indexOf('<div class="deeper">', at);
      const cut = dv >= 0 ? dv : steps.length - "</section>".length;
      steps = steps.slice(0, cut) + atlasLink(ATLAS[id]) + steps.slice(cut);
    }
    steps = lib.addDeepDive(steps, { id: id, fig: s.step, title: s.h2, mins: secMinutes(i), body: s.html, extra: ddExtra });
  }
});
// a rewritten day: one click to go deeper under each chapter (lesson-lib oneClick)
if (lib.isRewritten("w01d1")) steps = lib.oneClick(steps);

const boardLegend = '<div class="nojs-only board-legend"><h3 class="sub-h">What is in the flow</h3><dl class="legend">' + SPEC.nodes.map((n) =>
  "<div><dt>" + esc(n.name) + "</dt><dd>" + esc(n.does) + "</dd>" + (n.fails ? '<dd class="legend-fails">' + esc(n.fails) + "</dd>" : "") + "</div>").join("") +
  '</dl><p class="hint">The flow itself, its sessions and its step-by-step play need JavaScript.</p></div>';

steps +=
  '<section class="step board-step" id="board" data-zone="board" data-core="' + cores.length + '" data-path aria-labelledby="board-h">' +
  '<h2 id="board-h" class="step-h">Inside one Claude Code session</h2>' +
  '<div class="board-slot" id="board-slot"></div>' +
  '<div class="plays-wrap js-only" id="plays-wrap" aria-live="off"><p class="board-wait" id="board-wait">The flow loads when you reach this step.</p></div>' +
  '<details class="flow-how" id="flow-how"><summary>How this flow works</summary><p class="step-sub">The launch sequence and today’s window as a workflow. ' + lib.levelsHow(SPEC) + " Each step below lights up its block.</p></details>" +
  boardLegend + "</section>";

steps +=
  '<section class="step" id="finish" data-zone="notes" data-core="' + (cores.length + 1) + '" data-path aria-labelledby="finish-h">' +
  '<h2 id="finish-h" class="step-h">Finish the day</h2><h3 class="sub-h">Checks</h3>' +
  checksIn(QS_FINISH) +
  '<div class="nojs-only"><h3 class="sub-h">By the end of today you can</h3><ul class="goal-list">' + LESSON.goals.map((g) => "<li>" + g + "</li>").join("") + "</ul></div>" +
  '<div class="deliv-now" id="deliverable"><h3 class="sub-h">Today’s deliverable</h3><p>Commit this to your project repo.</p><ul class="deliv">' + LESSON.deliverable.map((d) => "<li>" + d + "</li>").join("") + "</ul></div>" +
  (SOURCES.length ? '<h3 class="sub-h">Sources and further reading</h3><ul class="sources">' + SOURCES.map((x) => "<li>" + x + "</li>").join("") + "</ul>" : "") +
  '<a class="next" href="' + LINKS.nextDay + '"><span class="next-label">Next</span><b>' + esc(FACTS.next.label.replace(/^Day 2:\s*/, "Day 2, ")) + "</b>" +
  "<span>Week 1, Tuesday.</span></a></section>";

const stepItems = cores.map((i, n) => ({ href: "#" + ids[i], t: lib.plain(sections[i].h2), m: secMinutes(i) + " min", n }));
stepItems.push({ href: "#board", t: "Full flow", m: "Play it", n: cores.length });
stepItems.push({ href: "#finish", t: "Finish the day", m: "Wrap up", n: cores.length + 1 });
const stepper = "<ol>" + stepItems.map((it) =>
  '<li><a class="step-a" href="' + it.href + '" data-step="' + it.n + '">' +
  '<span class="step-dot" aria-hidden="true">' + (it.n + 1) + "</span>" +
  '<span class="step-t">' + esc(it.t) + "</span>" +
  '<span class="step-m num">' + esc(it.m) + '</span><span class="sr-only"></span></a></li>').join("") + "</ol>";

/* ---------- 6. write ---------- */
const video = MEDIA ? read("next/tools/video.part.html").split("@POSTER@").join(POSTER).split("@VIDEO@").join(VIDEO_URL)
  .replace("@DAY_ID@", "w01d1").replace("@KICKER@", () => "Week 1, Day 1 · Today's video, 5 min").replace("@VIDEO_TITLE@", "How an LLM spends its attention")
  .replace("@TRANSCRIPT@", () => read("next/tools/transcripts/w01d1.html").trim()) : "";
const WHERE = "Week " + LESSON.week + ", Monday. " + esc(LESSON.dayOf) + ".";
const frame = read("next/tools/lesson.tpl.html")
  .replace("@CONCEPTS@", () => conceptsOf(page))
  .replace("@WEEK_LOCK@\n", () => require("./week-lock.cjs").WEEK_LOCK)
  .replace("@GEN_NOTE@", "Generated by next/tools/build-w01d1.cjs from next/tools/lesson.tpl.html and weeks/w01/d1.html. Edit those, not this file.")
  .replace("@PAGE_TITLE@", "Week 1 Day 1 Lesson")
  .replace("@DESCRIPTION@", "How an LLM actually spends its attention: Week 1, Day 1 of the FDE program.")
  .split("@DAY_ID@").join("w01d1")
  .replace("@FOOTER_DAY@", "Week 1 Day 1")
  .replace("@EXTRA_CSS@\n", "")
  .replace("@EXTRA_JS@\n", "")
  .split("@HUB@#week-1").join(LINKS.hub + "#week-1")
  .split("@HUB@").join(LINKS.hub)
  .split("@RESOURCES@").join(LINKS.resources)
  .split("@CLIENT@").join(LINKS.client)
  .split("@NEWS@").join(LINKS.news)
  .replace("@STEPS@", () => steps)
  .replace("@STEPPER@", () => stepper)
  .replace("@LESSON_TITLE@", () => esc(LESSON.title))
  .replace("@LESSON_WHERE@", () => WHERE)
  .replace("@CLIENT_ASK@", () => clientAsk)
  .replace("@VIDEO_DIALOG@\n", () => video)
  .replace("@VIDEO_KEY@", () => MEDIA ? "    <dt><kbd>v</kbd></dt><dd>Open today's video</dd>\n" : "")
  .replace("@VIDEO_SCRIPT@", () => MEDIA ? '<script src="dayvideo.js"></script>\n' : "");
const html = require("./board-layout.cjs").apply(frame, {
  hub: LINKS.hub, week: LESSON.week, weekday: "Monday", dayN: LESSON.day, where: WHERE, video: !!MEDIA, lanes: false, quietPlay: true, long: true,
  dayTime: 'About <span class="num">' + REQ_MIN + "</span> minutes of required work",
  facts: "<li><span>Phase</span> " + esc(LESSON.phase) + "</li><li><span>Client project</span> " + esc(LESSON.project) + "</li>" +
    '<li><span>Core 30, required</span> <span class="num">about ' + REQ_MIN + " min</span></li>",
});

const data = "/* Generated by next/tools/build-w01d1.cjs from " + PAGE_PATH + ". Do not edit by hand. */\n" +
  "window.LESSON = " + JSON.stringify(LESSON) + ";\n" +
  "window.QUIZ = " + JSON.stringify(QUIZ) + ";\n";

const outputs = { "next/w01d1.html": html, "next/w01d1-data.js": data };
module.exports = { outputs, LESSON, QUIZ };

if (require.main === module) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [f, body] of Object.entries(outputs)) {
    const p = path.join(ROOT, f);
    const cur = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
    if (cur === body) continue;
    if (check) { stale++; console.error(f + " is out of date: run node next/tools/build-w01d1.cjs"); }
    else { fs.writeFileSync(p, body); console.log("wrote " + f); }
  }
  if (check && stale) process.exit(1);
}
