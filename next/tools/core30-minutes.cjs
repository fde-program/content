/* Counts a lesson's required minutes from its source page (Weeks 2 to 4): the day's total and each chapter's own.
   What counts as required is tests/core30.py's rule, plus two things the lesson page adds: every chapter it numbers counts,
   even one the source keeps inside an optional wrapper (Week 2, Days 4 and 5), and so does a live demo inside a chapter. */
"use strict";
const RULE = require("./core30-minutes.json");

const SKIP_TAG = new Set(["script", "noscript", "button", "svg"]);
const SKIP_CLASS = ["reading-sources", "ix-future", "trifecta-auditor"];
const LINES = (text) => text.split("\n").filter((l) => l.trim()).length;

/* lib: lesson-lib.cjs. article: the source's reading column. chapters: [{ node, checks }], checks being the questions that sit
   in the chapter. questions: how many this learner answers. cloud: "aws", "gcp" or "both". */
function count(lib, article, chapters, questions, cloud) {
  const check = RULE.check[questions];
  if (!check) throw new Error("core30-minutes.json gives no minutes for a check of " + questions + " questions");
  const reached = new Set();
  const weigh = (top) => {
    const w = { text: [], code: 0, tasks: 0 };
    (function walk(n) {
      reached.add(n);
      for (const c of n.children) {
        if (c.text !== undefined) { w.text.push(lib.decode(c.text)); continue; }
        if (SKIP_TAG.has(c.tag) || SKIP_CLASS.some((k) => lib.has(c, k)) || c.attrs["data-core"] === "optional") continue;
        if (cloud !== "both" && c.attrs["data-cloud"] && c.attrs["data-cloud"] !== cloud) continue;
        if (c.attrs["data-core-interaction"] !== undefined || lib.isDemo(c)) w.tasks++;
        else if (c.tag === "pre") w.code += LINES(lib.textOf(c));
        else walk(c);
      }
    })(top);
    return { words: w.text.join(" ").split(/\s+/).filter(Boolean).length, code: w.code, tasks: w.tasks };
  };
  const sum = (list, key) => list.reduce((a, x) => a + x[key], 0);
  const page = weigh(article);
  const outside = chapters.filter((c) => !reached.has(c.node)).map((c) => weigh(c.node));
  const own = chapters.map((c) => weigh(c.node));
  const all = [page].concat(outside), words = sum(all, "words"), code = sum(all, "code"), tasks = sum(all, "tasks");
  const total = Math.round(words / RULE.wordsPerMinute) + RULE.diagram + RULE.interaction * tasks + check + Math.round(code / RULE.codeLinesPerMinute);
  const minutes = (x, checks) => x.words / RULE.wordsPerMinute + x.code / RULE.codeLinesPerMinute + RULE.interaction * x.tasks + check * checks / questions;
  const exact = own.map((x, i) => minutes(x, chapters[i].checks));
  const rest = minutes({ words: words - sum(own, "words"), code: code - sum(own, "code"), tasks: tasks - sum(own, "tasks") }, questions - sum(chapters, "checks"));
  const shares = share(total - RULE.diagram, exact.concat(rest));
  return { words, code, tasks, questions, total, chapters: shares.slice(0, -1), rest: shares[shares.length - 1] };
}

/* Whole minutes that add up to the total: each part rounded down (a chapter to 1 at least), then the minutes still missing go
   to the parts that lost the most. The last part is the first and last pages together. */
function share(total, exact) {
  const out = exact.map((e) => Math.max(1, Math.floor(e)));
  let left = total - out.reduce((a, b) => a + b, 0);
  for (; left > 0; left--) { const lost = exact.map((e, i) => e - out[i]); out[lost.indexOf(Math.max(...lost))]++; }
  for (; left < 0; left++) { const over = exact.map((e, i) => out[i] > 1 ? out[i] - e : -Infinity); out[over.indexOf(Math.max(...over))]--; }
  return out;
}

module.exports = { count };
