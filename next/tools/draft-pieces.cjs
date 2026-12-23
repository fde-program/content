#!/usr/bin/env node
/* What an approved lesson draft holds, day by day, so a content move can't lose a piece without anyone saying so.
   On Dec 17 the Week 3 move left out the draft's five daily flows. A working note recorded it, nobody told the owner,
   and every test stayed green.

   node next/tools/draft-pieces.cjs <draft folder> w04    writes next/tools/approved/w04.json from the approved draft
   node next/tools/draft-pieces.cjs --compare             prints what each week's pages lack

   tests/approved-drafts.test.cjs compares every list with the built pages, once a week's move has started.
   - A piece that should not move goes in the list's leftOut: { piece, day, why, asked, answer }. "piece" may be the start
     of a piece's name, and with no day it covers the week. "asked" is the day the owner was asked and "answer" is what the
     owner said. No answer, no pass.
   - A piece with a new name goes in renamed: { day, piece, to }. The new name has to be on the page.
   Never edit the pieces by hand to get green. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const NEXT = path.join(__dirname, ".."), APPROVED = path.join(__dirname, "approved");
const DAYS = [1, 2, 3, 4, 5];
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: "...", middot: "·" };
const decode = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] != null ? ENT[e] : m);
// plain words of a piece of markup: how a title is compared, whatever its quotes, tags or "outside Core 30" tail
const plain = (h) => decode(decode(String(h).replace(/<[^>]*>/g, " "))).replace(/[’‘]/g, "'").replace(/\s+/g, " ").replace(/\s*·.*$/, "").trim();
const key = (s) => plain(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const words = (h) => decode(decode(String(h).replace(/<[^>]*>/g, " "))).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); // the whole page, nothing cut
const LEVEL = /^(Simple|Intermediate|Advanced, optional|Advanced): /;
// practice the draft draws under another name on the site. Anything else keeps its own name.
const SAME_PRACTICE = { "w3-ask": "ix-predict" };
const PRACTICE = { "ix-spot": "Spot the problem", "ix-predict": "Ask your client or predict", "w3-change": "Change one thing: run it before and after one change" };

function data(dir, id) { const c = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(dir, id + "-data.js"), "utf8"), c); return c.window; }
function flow(dir, spec) { const c = { module: {} }; vm.runInNewContext(fs.readFileSync(path.join(dir, spec), "utf8").replace(/export default/, "module.exports ="), c); return c.module.exports; }

function pieces(dir, id) {
  const html = fs.readFileSync(path.join(dir, id + ".html"), "utf8"), w = data(dir, id);
  const steps = (html.match(/<div class="steps"[\s\S]*?<\/main>/) || [""])[0], out = [];
  const add = (kind, name) => { if (name) out.push(kind + ": " + name); };
  for (const m of steps.matchAll(/<section class="step([^"]*)"[^>]*>([\s\S]*?)<h2[^>]*>([\s\S]*?)<\/h2>/g)) if (!/board-step/.test(m[1])) add("chapter", plain(m[3]));
  for (const b of (w.LESSON && w.LESSON.boards) || []) {
    const f = flow(dir, b.spec); add("flow", plain(f.title));
    for (const s of f.scenarios) { const l = (s.name.match(LEVEL) || [])[1]; if (l) add("flow level", l + " (" + plain(f.title) + ")"); }
  }
  if ([...html.matchAll(/src="([^"]*)"/g)].some((m) => m[1].endsWith(id + "-viz.js"))) add("visualizer", "the day's own map");
  for (const m of steps.matchAll(/<thead>([\s\S]*?)<\/thead>/g)) add("table", [...m[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((x) => plain(x[1])).filter(Boolean).join(" | "));
  const n = {};
  for (const m of steps.matchAll(/class="(ix-spot|ix-predict|w3-change|w3-ask)["\s]/g)) { const k = SAME_PRACTICE[m[1]] || m[1]; n[k] = (n[k] || 0) + 1; }
  for (const k of Object.keys(n)) for (let i = 1; i <= n[k]; i++) add("practice", PRACTICE[k] + (n[k] > 1 ? ", " + i + " of " + n[k] : ""));
  for (const m of steps.matchAll(/<details class="(?:deep-dive|more)"[^>]*>\s*<summary>([\s\S]*?)<\/summary>/g)) add("go deeper", plain((m[1].match(/<span class="dd-t">([\s\S]*?)<\/span>/) || [0, m[1]])[1]));
  add("checks", String(((w.QUIZ && w.QUIZ.questions) || []).length) + " questions");
  for (const m of steps.matchAll(/class="cloud-pane" data-cloud="(\w+)"/g)) add("cloud cert step", m[1]);
  const last = [...steps.matchAll(/<section class="step[^"]*"[^>]*id="([^"]+)"/g)].pop(); if (last) add("last section", last[1]);
  return [...new Set(out)];
}
// what the approved draft holds and the page doesn't. A title may move to another place on the page, such as into Go deeper.
function missing(list, dir, id) {
  const html = fs.readFileSync(path.join(dir, id + ".html"), "utf8"), have = new Set(pieces(dir, id).map(key)), text = " " + words(html) + " ";
  return list.filter((p) => {
    if (have.has(key(p))) return false;
    const m = p.match(/^(chapter|go deeper|table): (.*)$/);
    return !(m && text.includes(" " + key(m[2].replace(/ \| /g, " ")) + " "));
  });
}
const weeks = () => fs.readdirSync(APPROVED).filter((f) => /^w\d\d\.json$/.test(f)).sort().map((f) => JSON.parse(fs.readFileSync(path.join(APPROVED, f), "utf8")));
const holds = (dir, id, p) => !missing([p], dir, id).length;
// true once a week's pages hold at least half of its draft. Before that the pages are still the old ones, and nothing has been left out yet.
function moved(week, dir) {
  let all = 0, gone = 0; for (const d of DAYS) { const id = week.week + "d" + d; all += week.days[id].length; gone += missing(week.days[id], dir || NEXT, id).length; }
  return gone * 2 < all;
}
// one row per piece the page lacks, with what is on record about it
function report(week, dir) {
  const out = [], at = dir || NEXT;
  for (const d of DAYS) { const id = week.week + "d" + d;
    for (const piece of missing(week.days[id], at, id)) {
      const r = (week.renamed || []).find((x) => x.day === id && x.piece === piece); if (r && holds(at, id, r.to)) continue;
      out.push({ day: id, piece, leftOut: (week.leftOut || []).find((x) => (!x.day || x.day === id) && piece.startsWith(x.piece)) || null });
    } }
  return out;
}
module.exports = { pieces, missing, moved, weeks, report };

if (require.main === module) {
  const [a, w] = process.argv.slice(2);
  if (a === "--compare") { for (const k of weeks()) { if (!moved(k)) { console.log(k.week + ": not moved onto its pages yet"); continue; } const r = report(k); console.log(k.week + ": " + r.length + " piece(s) of the approved draft not on the page"); for (const x of r) console.log("  " + x.day + "  " + x.piece + "  " + (x.leftOut ? "on record, answer: " + (x.leftOut.answer || "none yet") : "NOT ON RECORD: ask the owner")); } }
  else if (a && /^w\d\d$/.test(w || "")) {
    const f = path.join(APPROVED, w + ".json"), old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
    const days = {}; for (const d of DAYS) days[w + "d" + d] = pieces(a, w + "d" + d);
    fs.writeFileSync(f, JSON.stringify({ week: w, draft: path.basename(path.dirname(path.resolve(a))) + "/" + path.basename(path.resolve(a)), days, renamed: old.renamed || [], leftOut: old.leftOut || [] }, null, 1) + "\n"); console.log("wrote " + path.relative(process.cwd(), f));
  } else { console.error("usage: draft-pieces.cjs <draft folder> wNN | --compare"); process.exit(2); }
}
