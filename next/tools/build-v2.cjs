#!/usr/bin/env node
/* Builds the second version of Weeks 1 and 2, for batches that start after cohort 2480 (next/open-weeks.js FDE_BATCHES):
   next/w01d1v2.html to next/w02d5v2.html, their -data.js files and next/day-parts-v2.js.
   Run from the repository root:  node next/tools/build-v2.cjs            (write the files)
                                  node next/tools/build-v2.cjs --check    (exit 1 if any is out of date)

   Each page is built by build-lessons.cjs, the builder of every other lesson, from its source in next/tools/v2/<day>.html,
   and keeps its day id (w01d1), so a learner's progress works as on any page. On top of that a v2 page gets:
   - batch-gate.js, in the head before every other script file: a login that isn't in a batch on v2 is sent to today's page before anything here runs,
     so nobody else's saved progress can be measured against these chapters;
   - change.js and change.css: "Change one thing", "Ask your client" and colored code (next/tools/v2/colors.json, made by color-code.mjs);
   - the Week 3 visualizer on its own maps and detail (next/viz/v2/);
   - what Ask knows about the day, in the page's own data file.
   The pages of cohort 2480 are not read or written here. tests/next-v2-lessons.test.cjs guards all of it. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const B = require("./build-lessons.cjs");
const lib = require("./lesson-lib.cjs");
const { chapters, partsOf } = require("./build-day-parts.cjs");
const ROOT = path.resolve(__dirname, "..", ".."), COLORS = path.join(__dirname, "v2", "colors.json");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const V = "v2", SRC = (id) => "next/tools/v2/" + id + ".html";
const NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

/* The titles the curriculum page, the search box and the desk show come from open-weeks.js, so they are written once. */
const VERSIONS = (() => { const m = /window\.FDE_PAGE_VERSIONS = (\{[\s\S]*?\n\});/.exec(read("next/open-weeks.js")); return vm.runInNewContext("(" + m[1] + ")"); })();
const CLIENT = { 1: "Pellingbrook Catering", 2: "Thistlemere Nursery" };
/* check questions that sit right after the chapter they test, by the chapter's id, as in build-lessons.cjs */
const INLINE = {
  w01d1: { "the-week-s-tech": [1], "same-tech-different-client": [0], "tickets-a-client-can": [2], "your-first-call": [3] },
  w01d2: { "get-it-signed-then": [0], "which-failures-are-worth": [1, 2], "what-the-person-sees": [3] },
  w01d3: { "a-prompt-has-parts": [0], "an-email-is-something": [1], "answers-your-code-can": [2], "change-a-prompt-like": [3] },
  w01d4: { "read-the-bill": [0], "send-less-and-pay": [1], "check-the-answer-in": [2], "when-to-hand-it": [3] },
  w01d5: { "test-your-part-without": [0], "log-what-happened-not": [1], "the-pull-request-by": [2], "five-minutes-with-the": [3] },
  w02d1: { "same-tech-different-client": [0, 1], "tickets-for-a-search": [2], "cut-the-documents-into": [3] },
  w02d2: { "turn-meaning-into-numbers": [0], "save-it-once-load": [1], "look-at-what-comes": [2, 3] },
  w02d3: { "exact-words-still-matter": [0], "join-the-two-lists": [1], "give-the-short-list": [2], "answer-from-the-page": [3] },
  w02d4: { "questions-people-really-ask": [0], "list-what-it-missed": [1], "check-that-the-answer": [3], "prove-a-change-before": [2] },
  w02d5: { "one-customer-s-pages": [0, 3], "when-a-page-changes": [1], "two-audiences-one-demo": [2] },
};
const IDS = Object.keys(INLINE);
function dayOf(id) {
  const week = +id.slice(1, 3), day = +id[4], W = VERSIONS[V][week], next = W.days[day];
  return { week, day, weekday: NAMES[day - 1], short: W.days[day - 1].t, w3viz: true, layout: "board", inline: INLINE[id],
    weekTitle: W.title, phase: "Foundation AI Engineering", project: "Juniper Vale Mutual Loss Desk, solo, Weeks 1 to 5", video: W.days[day - 1].t,
    boards: [{ spec: id + "-flow.js", name: CLIENT[week] + ", Day " + day, start: "happy", save: "dayFlow" }],
    next: next ? { label: "Day " + (day + 1) + ": " + next.t, href: id.slice(0, 4) + (day + 1) + V + ".html", note: "Week " + week + ", " + NAMES[day] + "." }
      : week === 1 ? { label: "Week 2, Day 1: " + VERSIONS[V][2].days[0].t, href: "w02d1" + V + ".html", note: "Week 2, Monday." }
        : { label: "Week 3, Day 1: " + B.DAYS.w03d1.short, href: "w03d1.html", note: "Week 3, Monday." } };
}

/* ---------- code samples: every one on the ten pages, and its colored copy ---------- */
const keyOf = (lang, src) => lang + ":" + crypto.createHash("sha256").update(src).digest("hex").slice(0, 16);
const PRE = /<pre data-lang="([a-z]+)">([\s\S]*?)<\/pre>/g, CHANGE = /(<div class="w3-change" data-spec=")([^"]*)(")/g, SPOT = /(<div class="ix-spot"[^>]*?data-snippet=")([^"]*)(")/g;
const langOf = (src) => /\b(def|import|from|return|class)\b|=\s*\w+\(|\w+\(.*\)/.test(src) ? "python" : "text";
function eachSample(html, on) {
  return html.replace(PRE, (m, lang, body) => on.pre(lang, lib.decode(body)))
    .replace(CHANGE, (m, a, v, z) => { const s = JSON.parse(lib.decode(v)); for (const k of ["a", "b"]) s[k].lines = on.lines(s[k].lang, s[k].code); return a + lib.escAttr(JSON.stringify(s)) + z; })
    .replace(SPOT, (m, a, v, z) => { const src = lib.decode(v), lang = langOf(src); return a + v + z + ' data-lang="' + lang + '" data-hl="' + lib.escAttr(on.lines(lang, src).join("")) + '"'; });
}
const raw = {};
const built = (id) => raw[id] || (raw[id] = B.build(id, null, { file: id + V, src: SRC(id), D: dayOf(id) }));
function samples() {
  const out = [];
  for (const id of IDS) eachSample(built(id)["next/" + id + V + ".html"], { pre: (l, s) => { out.push([l, s]); return ""; }, lines: (l, s) => { out.push([l, s]); return []; } });
  return out;
}
let colors = null;
function linesOf(lang, src) {
  if (!colors) colors = JSON.parse(fs.readFileSync(COLORS, "utf8"));
  const l = colors[keyOf(lang, src)];
  if (!l) throw new Error("a code sample changed and has no colors yet. Run next/tools/color-code.mjs (see its first lines). The sample starts: " + src.slice(0, 60));
  return l;
}

/* ---------- one page ---------- */
const one = (s, a, b) => { if (s.split(a).length !== 2) throw new Error("expected once in the built page: " + a); return s.replace(a, () => b); };
const VIZ = (id, w) => ["v2/" + id + "-viz.js", "w3/viz-motion.js", "w3/viz-opt-detail.js", "v2/w" + w + "-viz-detail.js", "w3/viz-opt-core.js", "w3/viz-opt-a.js", "w3/viz-opt-b.js", "w3/w3-viz.js"];
// how long each day's video runs, in whole minutes; the shared page says 5
const MINUTES = { w01d1: 4, w01d2: 4, w01d3: 3, w01d4: 3, w01d5: 3, w02d1: 4, w02d2: 3, w02d3: 3, w02d4: 3, w02d5: 3 };
// what Ask knows on this page: its chapters, goals and the rest of the week, in the shape of ask-context.js
function askContext(id, D, html, L) {
  const W = VERSIONS[V][D.week].days, at = (n) => ({ d: n, day: NAMES[n - 1], t: W[n - 1].t, s: W[n - 1].s });
  const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => at(a + i));
  return { kind: "day", w: D.week, d: D.day, page: "Week " + D.week + ", " + D.weekday + ": " + D.short,
    delivers: chapters(html).filter((t, i, all) => i < all.length - 1), later: range(D.day + 1, 5), earlier: range(1, D.day - 1), goals: L.goals.map((g) => lib.decode(g)) };
}
function buildDay(id) {
  const D = dayOf(id), file = id + V, out = built(id);
  let h = out["next/" + file + ".html"], data = out["next/" + file + "-data.js"];
  if (lib.parse(read(SRC(id))) && D.short !== textOfH1(id)) throw new Error(id + ": the title in " + SRC(id) + " and in open-weeks.js differ");
  h = one(h, "Generated by next/tools/build-lessons.cjs from next/tools/lesson.tpl.html and " + SRC(id), "Generated by next/tools/build-v2.cjs from next/tools/lesson.tpl.html and " + SRC(id));
  h = one(h, '<link rel="stylesheet" href="learner.css">', '<script src="batch-gate.js" data-day="' + id + '" data-version="' + V + '"></script>\n<link rel="stylesheet" href="learner.css">');
  h = one(h, 'data-ask-context="' + id + '"', 'data-ask-context="' + file + '"');
  h = one(h, '<script src="' + id + '-data.js"></script>', '<script src="' + file + '-data.js"></script>');
  h = one(h, '<link rel="stylesheet" href="board/flow3d.css">', '<link rel="stylesheet" href="change.css">\n<link rel="stylesheet" href="board/flow3d.css">');
  h = one(h, '<script src="demos.js"></script>', '<script src="demos.js"></script>\n<script src="change.js"></script>');
  h = one(h, "<span>Video, 5 min</span>", "<span>Video, " + MINUTES[id] + " min</span>");
  h = one(h, "Today's video, 5 min", "Today's video, " + MINUTES[id] + " min");
  h = one(h, "<b>Today in 5 minutes.</b>", "<b>Today in " + MINUTES[id] + " minutes.</b>");
  const vizTags = (list) => list.map((f) => '<script src="viz/' + f + '"></script>\n').join("");
  h = one(h, vizTags(VIZ(id, D.week).map((f) => f.replace(/^v2\//, "w" + D.week + "/"))), vizTags(VIZ(id, D.week)));
  h = eachSample(h, { lines: linesOf, pre: (lang, src) => '<pre class="w3-code" data-lang="' + lang + '" tabindex="0"><code>' + linesOf(lang, src).join("") + "</code></pre>" });
  const box = { window: {} }; vm.runInNewContext(data, box);
  data = data.replace("Generated by next/tools/build-lessons.cjs", "Generated by next/tools/build-v2.cjs") +
    "window.ASK_EXTRA = " + JSON.stringify({ [file]: askContext(id, D, h, box.window.LESSON) }).replace(/</g, "\\u003c") + ";\n";
  return { ["next/" + file + ".html"]: h, ["next/" + file + "-data.js"]: data };
}
function textOfH1(id) { return lib.textOf(lib.first(lib.parse(read(SRC(id))), (n) => n.tag === "h1")).trim(); }
function all() {
  const out = Object.assign({}, ...IDS.map(buildDay)), parts = {};
  for (const id of IDS) { const box = { window: {} }; vm.runInNewContext(out["next/" + id + V + "-data.js"], box); parts[id] = partsOf(out["next/" + id + V + ".html"], box.window.QUIZ.questions); }
  out["next/day-parts-v2.js"] = "/* Generated by next/tools/build-v2.cjs: day-parts.js for the lessons of batches on version v2 (open-weeks.js). Do not edit. */\n" +
    "window.FDE_DAY_PARTS_BY_VERSION = { v2: " + JSON.stringify(parts) + " };\n";
  return out;
}
module.exports = { samples, keyOf, COLORS, all, IDS, SRC, VERSIONS };

if (require.main === module) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [f, body] of Object.entries(all())) {
    const p = path.join(ROOT, f), cur = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
    if (cur === body) continue;
    if (check) { stale++; console.error(f + " is out of date: run node next/tools/build-v2.cjs"); }
    else { fs.writeFileSync(p, body); console.log("wrote " + f); }
  }
  if (check && stale) process.exit(1);
}
