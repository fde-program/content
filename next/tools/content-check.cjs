#!/usr/bin/env node
/* next/tools/content-check.cjs: checks that a lesson's words fit the new design (Charles, Dec 3: "everything feels
   like it fits in a spot"). It reads the GENERATED pages (next/wNNdN.html), so build them first.

   Run from the repository root:
     node next/tools/content-check.cjs            report every lesson in next/, rewritten days first
     node next/tools/content-check.cjs w01d2      report one day
   tests/next-content.test.cjs runs the same rules and fails on any error for a rewritten day: one that has a rewrite
   note, next/tools/rewritten/<day>.md (what each chapter became, what moved where). The note is added in the pull
   request that rewrites the day, one file per day so parallel rewrites never touch the same file. Days without a
   note are reported, never failed.

   Rules (errors fail the test; warnings are for the reviewer):
   - A required chapter's text, as a learner on one cloud reads it, fits CHAPTER_MAX words (deep dives, code and the
     other cloud's text don't count). Longer ideas split into two chapters, or their detail moves to a deep dive.
   - No paragraph in required text over PARA_MAX words.
   - One click to go deeper (Charles, Dec 3, 5:10 PM: "If they want a deeper dive, it should be a single click and then
     it gives them the information to dive into"): a chapter has at most one thing to open, its Go deeper
     (details.deep-dive). Nothing opens inside it (no expander inside an expander), no tabs sit in a chapter or its Go
     deeper, and a Go deeper never links to another section or page of the site (outside sources are fine). Answer
     reveals (details.reveal, details.ix-cloud-answer) belong to an exercise and don't count.
   - A Go deeper is self-contained, each of its topics at most DEEP_MAX words for one cloud, and it belongs to its
     chapter's part of the day (its figure point is in the same part).
   - No end-of-page "Deep dives, optional" block: every deep dive opens under the chapter it extends.
   - No "is coming to this page" placeholder notes, and no sentence ending in a colon with nothing after it.
   - No words that assume one layout ("on the right", "the sidebar", "the modal", "see above"): the page reflows
     from phone to desktop, so things are named, never located.
   - No two step headings alike; headings at most HEADING_MAX characters.
   - Optional text never calls itself the part that matters most (then it belongs in the required path).
   - Every place the source lesson names the check's size ("7-Q check", "six-question interactive check",
     "8 questions across...") gives the number of questions a learner on that cloud actually gets: questions tagged
     with one cloud only count on that cloud's path. The count comes from the lesson's own window.QUIZ.
   Warnings: em dashes per 1,000 words over DASH_WARN, sentences over SENTENCE_WARN words. */
"use strict";
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const lib = require("./lesson-lib.cjs");
const { parse, all, first, has, textOf } = lib;

const ROOT = path.resolve(__dirname, "..", "..");
/* Days whose text has been rewritten for the new design: each has a note in next/tools/rewritten/. */
const NOTES = path.join(__dirname, "rewritten");
const REWRITTEN = fs.existsSync(NOTES) ? fs.readdirSync(NOTES).filter((f) => /^w\d\dd[1-5]\.md$/.test(f)).map((f) => f.slice(0, -3)).sort() : [];
const LIMITS = { CHAPTER_MAX: 260, PARA_MAX: 90, DEEP_MAX: 330, HEADING_MAX: 80, DASH_WARN: 4, SENTENCE_WARN: 38 };
const LAYOUT_WORDS = /\b(on the (right|left)( side)?|(in|from) the sidebar|the sidebar|the (modal|pop-?up)|in a (modal|pop-?up)|(see|shown|listed|described) (above|below)|click the (button|card|tab)|the panel on the)\b/i;
const MATTERS_MOST = /\b(the (rep|part|step|thing) that matters most|the most important (part|step|rep)|this is (essential|required reading))\b/i;

const words = (t) => t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
const clean = (t) => t.replace(/\s+/g, " ").trim();

/* the text a learner on one cloud reads in a node: drops code, deep dives, code samples, collapsed
   "Deeper practice" blocks inside a chapter (outside Core 30, as the Core 30 contract counts them) and the
   other cloud's panes */
function readText(n, cloud, opts) {
  opts = opts || {};
  if (n.text !== undefined) return lib.decode(n.text);
  if (["pre", "script", "style", "button", "svg"].includes(n.tag)) return " ";
  if (n.tag === "details" && (has(n, "deep-dive") || has(n, "code-more") || has(n, "more")) && !opts.inDeep) return " ";
  if (has(n, "cloud-pane") && n.attrs["data-cloud"] && n.attrs["data-cloud"] !== cloud) return " ";
  if (has(n, "deeper") && !opts.inDeep) return " ";
  if (has(n, "step-nav")) return " ";
  return (n.children || []).map((c) => readText(c, cloud, opts)).join(" ");
}

function checkDay(id) {
  const file = path.join(ROOT, "next", id + ".html");
  const root = parse(fs.readFileSync(file, "utf8"));
  const errors = [], warnings = [];
  const err = (where, msg) => errors.push(where + ": " + msg);
  const warn = (where, msg) => warnings.push(where + ": " + msg);
  const steps = all(root, (x) => x.tag === "section" && has(x, "step"));
  const stats = { chapters: 0, deepDives: 0, requiredWords: { aws: 0, gcp: 0 }, longest: 0 };
  const headings = {};

  for (const s of steps) {
    const sid = s.attrs.id;
    const h = first(s, (x) => has(x, "step-h"));
    const ht = h ? clean(textOf(h)) : "";
    if (ht) {
      if (headings[ht.toLowerCase()]) err(sid, 'heading repeats "' + ht + '"');
      headings[ht.toLowerCase()] = 1;
      if (ht.length > LIMITS.HEADING_MAX) err(sid, "heading is " + ht.length + " characters (max " + LIMITS.HEADING_MAX + ")");
    }
    const isChapter = has(s, "core");
    if (isChapter) {
      stats.chapters++;
      // the chapter's own text: its prose, plus a part brief that opens it
      for (const cloud of ["aws", "gcp"]) {
        const w = words(readText({ children: s.children.filter((c) => c.tag && (has(c, "prose") || has(c, "part-brief"))) }, cloud));
        stats.requiredWords[cloud] += w;
        stats.longest = Math.max(stats.longest, w);
        if (w > LIMITS.CHAPTER_MAX) err(sid, "required chapter is " + w + " words on " + cloud.toUpperCase() + " (max " + LIMITS.CHAPTER_MAX + ")");
      }
      const seenP = new Set();
      for (const cloud of ["aws", "gcp"]) {
        const ps = all({ children: s.children.filter((c) => c.tag && (has(c, "prose") || has(c, "part-brief"))) }, (x) => x.tag === "p");
        for (const p of ps) {
          if (seenP.has(p)) continue;
          // paragraphs inside a deep dive or code sample are checked as deep dive text, not here
          const w = words(readText(p, cloud));
          if (w > LIMITS.PARA_MAX && !insideDeep(s, p)) { seenP.add(p); err(sid, "paragraph of " + w + ' words: "' + clean(textOf(p)).slice(0, 70) + '…"'); }
        }
      }
    }
    // a sentence that introduces something (ends in a colon) must have that something after it
    for (const p of all(s, (x) => x.tag === "p")) {
      if (!/:\s*$/.test(textOf(p))) continue;
      const par = findParent(s, p), sibs = par ? par.children.filter((c) => c.tag) : [];
      let nx = sibs[sibs.indexOf(p) + 1];
      if (nx && has(nx, "code-cap")) nx = sibs[sibs.indexOf(nx) + 1];   // the caption belongs to the code sample under it
      if (!nx || nx.tag === "p" && !has(nx, "ix-cloud-q") || /^h[1-6]$/.test(nx.tag)) err(sid, 'sentence ends in a colon with nothing after it: "' + clean(textOf(p)).slice(-70) + '"');
    }
    // deep dives under this chapter
    const dds = all(s, (x) => x.tag === "details" && has(x, "deep-dive"));
    // one click to go deeper: one thing to open per chapter, nothing opening inside it, no tabs, no links away
    const isReveal = (x) => has(x, "reveal") || has(x, "ix-cloud-answer");
    const outer = all(s, (x) => x.tag === "details" && !isReveal(x)).filter((d) => !all(s, (o) => o !== d && o.tag === "details" && !isReveal(o)).some((o) => all(o, (y) => y === d).length));
    if (isChapter && outer.length > 1) err(sid, outer.length + " things to open under one chapter (" + outer.map((d) => {
      const sm = first(d, (x) => x.tag === "summary"); return '"' + clean(sm ? textOf(sm) : "?").slice(0, 40) + '"'; }).join(", ") + "): one Go deeper, max 1");
    for (const d of dds) for (const inner of all(d, (x) => x.tag === "details" && !isReveal(x))) {
      const sm = first(inner, (x) => x.tag === "summary");
      err(sid, 'something opens inside a Go deeper: "' + clean(sm ? textOf(sm) : "?").slice(0, 60) + '" (show it open)');
    }
    if (first(s, (x) => x.attrs && (x.attrs.role === "tablist" || x.attrs.role === "tab"))) err(sid, "tabs inside a chapter: show the text in place");
    for (const d of dds) for (const a of all(d, (x) => x.tag === "a" && x.attrs.href !== undefined)) {
      const href = a.attrs.href;
      if (!/^https?:\/\//i.test(href) || /fde-program\.github\.io/i.test(href)) err(sid, 'a Go deeper links away to "' + href.slice(0, 60) + '": put the text in place, or link an outside source');
    }
    const part = String(s.attrs["data-fig"] || "").split(".")[0];
    for (const d of dds) {
      stats.deepDives++;
      const t = first(d, (x) => has(x, "dd-t"));
      const dt = t ? clean(textOf(t)) : "(untitled)";
      // each topic of the Go deeper (split at its h3.dd-sub headings) fits DEEP_MAX
      const body = first(d, (x) => has(x, "dd-body"));
      const topics = [];
      for (const c of body ? body.children : []) {
        if (c.tag === "h3" && has(c, "dd-sub")) topics.push({ name: clean(textOf(c)), children: [] });
        else { if (!topics.length) topics.push({ name: dt, children: [] }); topics[topics.length - 1].children.push(c); }
      }
      for (const t of topics) for (const cloud of ["aws", "gcp"]) {
        const w = words(readText(t, cloud, { inDeep: true }));
        if (w > LIMITS.DEEP_MAX) { err(sid, 'deep dive "' + t.name.slice(0, 60) + '" is ' + w + " words on " + cloud.toUpperCase() + " (max " + LIMITS.DEEP_MAX + ")"); break; }
      }
      const dpart = String(d.attrs["data-fig"] || "").split(".")[0];
      // lessons whose figure points are "part.step" (Day 2 on) keep a deep dive in its own part; Day 1's window figure has no parts
      if (String(s.attrs["data-fig"] || "").includes(".") && dpart && dpart !== part && isChapter) err(sid, 'deep dive "' + dt + '" is from part ' + dpart + " but sits under a part " + part + " chapter");
      if (MATTERS_MOST.test(textOf(d))) err(sid, 'deep dive "' + dt + '" calls itself essential: make it required, or reword');
    }
    // placeholders and layout words, anywhere on the step
    for (const n of all(s, (x) => has(x, "slot-note"))) err(sid, 'placeholder: "' + clean(textOf(n)).slice(0, 80) + '"');
    const txt = readText(s, "aws", { inDeep: true }) + " " + readText(s, "gcp", { inDeep: true });
    const lw = txt.match(new RegExp(LAYOUT_WORDS.source, "gi"));
    if (lw) err(sid, "layout words: " + [...new Set(lw.map((x) => x.toLowerCase()))].join(", "));
    // warnings
    const dashes = (txt.match(/—/g) || []).length / 2;
    const tw = words(txt) / 2;
    if (tw > 80 && dashes / tw * 1000 > LIMITS.DASH_WARN) warn(sid, Math.round(dashes) + " em dashes in about " + Math.round(tw) + " words");
    for (const p of all(s, (x) => x.tag === "p" && !has(x, "step-kicker"))) {
      for (const sen of readText(p, "aws", { inDeep: true }).split(/(?<=[.!?])\s+/)) {
        if (words(sen) > LIMITS.SENTENCE_WARN) warn(sid, "long sentence (" + words(sen) + ' words): "' + clean(sen).slice(0, 60) + '…"');
      }
    }
    if (sid === "finish") {
      for (const h3 of all(s, (x) => x.tag === "h3")) if (/deep dives/i.test(textOf(h3))) err("finish", 'end-of-page "Deep dives" block: move each under the chapter it extends');
    }
  }
  for (const e of quizCountErrors(id)) err("check", e);
  return { id, errors, warnings, stats };
}

/* the check's size, counted from the source lesson's window.QUIZ, against every place the lesson names it */
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
function sourceOf(id) {
  const m = /^w(\d\d)d(\d)$/.exec(id);
  if (!m) return null;
  return path.join(ROOT, "weeks", "w" + m[1], m[1] === "01" ? "d" + m[2] + ".html" : id + ".html");
}
function quizCountErrors(id) {
  const src = sourceOf(id);
  if (!src || !fs.existsSync(src)) return [];
  const page = fs.readFileSync(src, "utf8");
  const code = (page.match(/window\.QUIZ\s*=\s*\{[\s\S]*?\n\};/) || [])[0];
  if (!code) return [];
  const ctx = { window: {} };
  try { vm.runInNewContext(code, ctx, { timeout: 1000 }); } catch (e) { return ["could not read the lesson's quiz: " + e.message]; }
  const qs = (ctx.window.QUIZ && ctx.window.QUIZ.questions) || [];
  const count = { aws: qs.filter((q) => !q.cloud || q.cloud === "aws").length, gcp: qs.filter((q) => !q.cloud || q.cloud === "gcp").length };
  const out = [];
  const num = (t) => /^\d+$/.test(t) ? +t : NUMBER_WORDS.indexOf(t.toLowerCase());
  const said = (n, where, cloud) => {
    const want = cloud ? [count[cloud]] : [...new Set([count.aws, count.gcp])];
    if (want.length > 1) out.push(where + ' says "' + n + '" questions, but AWS learners get ' + count.aws + " and GCP learners " + count.gcp + ": name each cloud's count");
    else if (num(String(n)) !== want[0]) out.push(where + ' says "' + n + '" questions; the quiz gives ' + (cloud ? cloud.toUpperCase() + " learners " : "learners ") + want[0]);
  };
  // the Core 30 label, per cloud where the span names one
  for (const m of page.matchAll(/<span class="core30-meta"([^>]*)>([\s\S]*?)<\/span>/g)) {
    const c = (/data-cloud="(aws|gcp)"/.exec(m[1]) || [])[1];
    const q = /(\d+)-Q check/.exec(m[2]);
    if (q) said(q[1], "the Core 30 label" + (c ? " (" + c.toUpperCase() + ")" : ""), c);
  }
  const text = page.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<span class="core30-meta"[\s\S]*?<\/span>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
  const words = "(\\d+|" + NUMBER_WORDS.join("|") + ")";
  for (const m of text.matchAll(new RegExp("\\b" + words + "-question(?: interactive)? check\\b", "gi"))) said(m[1], 'the page ("' + m[0] + '")');
  for (const m of text.matchAll(new RegExp("\\b" + words + " questions across\\b", "gi"))) said(m[1], 'the page ("' + m[0] + '")');
  return out;
}
function findParent(root, target) {
  for (const c of root.children || []) {
    if (c === target) return root;
    const f = c.tag ? findParent(c, target) : null;
    if (f) return f;
  }
  return null;
}
function insideDeep(root, target) {
  let found = false;
  (function walk(n, inDeep) {
    if (found) return;
    for (const c of n.children || []) {
      if (c === target) { if (inDeep) found = true; return; }
      if (c.tag) walk(c, inDeep || (c.tag === "details"));
    }
  })(root, false);
  return found;
}

function lessonIds() {
  return fs.readdirSync(path.join(ROOT, "next")).filter((f) => /^w\d\dd[1-5]\.html$/.test(f)).map((f) => f.slice(0, -5)).sort();
}

module.exports = { checkDay, lessonIds, REWRITTEN, LIMITS };

if (require.main === module) {
  const only = process.argv.slice(2);
  const ids = (only.length ? only : lessonIds()).sort((a, b) => (REWRITTEN.includes(b) - REWRITTEN.includes(a)) || a.localeCompare(b));
  let failing = 0;
  for (const id of ids) {
    const r = checkDay(id);
    const tag = REWRITTEN.includes(id) ? "rewritten" : "not yet rewritten";
    console.log("\n" + id + " (" + tag + "): " + r.stats.chapters + " chapters, " + r.stats.deepDives + " deep dives, required text " +
      r.stats.requiredWords.aws + " words AWS / " + r.stats.requiredWords.gcp + " GCP, longest chapter " + r.stats.longest);
    console.log("  " + r.errors.length + " errors, " + r.warnings.length + " warnings");
    for (const e of r.errors) console.log("  ERROR " + e);
    if (only.length) for (const w of r.warnings) console.log("  warn  " + w);
    if (REWRITTEN.includes(id) && r.errors.length) failing++;
  }
  if (failing) process.exit(1);
}
