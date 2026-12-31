#!/usr/bin/env node
"use strict";
/* Adds checked brief stories to next/news-data.js.
   The page reads next/news-data.js; this is the build step the file's own header used to promise.

     node next/tools/news-add.cjs --in <file|dir> --checked YYYY-MM-DD [--apply] [--report <path>]

   --in       a JSON file holding one brief week or an array of them, or a directory of such files
   --checked  the day the stories in --in were read again against their sources
   --apply    write next/news-data.js; without it nothing is written
   --report   write the verdicts as JSON for a PR's proof folder

   What it guarantees, because the daily run leans on all four:
     public only   a story carries the fields below and no others, so a private field cannot reach the public repo
     sourced       every story has a source that opens over https, and every date, link and flag holds its shape
     playable      a story's own short words pass the page's own rules (next/news-rules.js, next/news-pics.js)
     idempotent    a story already in the file is left alone; the same input twice adds nothing the second time

   A story that fails any check is left out and named with its reason. Weeks already in the file keep their
   stored bytes unless a story joins them, so an earlier brief's saved facts cannot drift. */

const fs = require("fs");
const path = require("path");
const vm = require("node:vm");

const REPO = path.resolve(__dirname, "../..");
const DATA = path.join(REPO, "next/news-data.js");

require(path.join(REPO, "next/news-rules.js"));
require(path.join(REPO, "next/news-pics.js"));
const N = globalThis.FDE_NEWS;
const P = globalThis.FDE_NEWS_PICS;

/* ---------- the only fields a public story may carry ---------- */
const FIELDS = {
  week: ["week", "from", "to", "items"],
  story: ["id", "section", "badge", "published", "headline", "summary", "tags", "dates", "sources", "superseded", "flags", "links", "lines"],
  date: ["date", "label", "short", "passed"],
  source: ["org", "title", "kind", "url"],
  link: ["id", "w", "d", "label", "t", "strength", "why"],
  lines: ["head", "why", "act", "pic", "steps", "road"],
  pic: ["kind", "words", "thing", "gate"],
  step: ["date", "title", "say", "shut", "tag", "what", "back", "stay"],
  road: ["from", "old", "now", "to"],
};
const REQUIRED = {
  story: ["id", "section", "badge", "headline", "summary", "sources", "links"],
  date: ["date", "label"],
  source: ["org", "title", "kind", "url"],
  link: ["id", "w", "d", "label", "t"],
};
const SECTIONS = ["dev", "practice", "compliance"];
const BADGES = ["act_now", "plan", "fyi", "background"];
const KINDS = ["primary", "secondary"];

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.trim() !== "";

/* Every key outside the list above, named with its path, so a private field is reported and not guessed at. */
/* The allow-list has to go all the way down. A key the page reads as words, or as a list of words,
   may not hold an object: otherwise a private field rides into the public file inside an allowed
   field, past a check that only ever read the names at the top. NESTS says which keys hold their own
   kind of object; every other allowed key must be a plain value. */
const NESTS = { story: { dates: "date", sources: "source", links: "link", lines: "lines" }, lines: { pic: "pic", steps: "step", road: "road" } };
// A week's items are its stories, and checkStory reads each one whole; nothing here judges them.
const ELSEWHERE = new Set(["week.items"]);
// These hold a list. One object in place of the list reads as a single thing and quietly skips the
// checks written for the list, so it is refused by shape and not only by the names inside it.
const LISTS = new Set(["story.dates", "story.sources", "story.links", "lines.steps"]);

function strayKeys(value, kind, at, found) {
  if (!isObj(value)) return;
  for (const key of Object.keys(value)) {
    if (!FIELDS[kind].includes(key)) { found.push(`${at}.${key} is not a field the public page carries`); continue; }
    if (ELSEWHERE.has(`${kind}.${key}`)) continue;
    const inner = (NESTS[kind] || {})[key];
    const held = value[key];
    if (inner) {
      if (LISTS.has(`${kind}.${key}`) && held != null && !Array.isArray(held)) found.push(`${at}.${key} is not a list of ${inner}s`);
      else if (Array.isArray(held)) held.forEach((one, i) => {
        if (!isObj(one)) found.push(`${at}.${key}[${i}] is not the ${inner} the page draws`);
        else strayKeys(one, inner, `${at}.${key}[${i}]`, found);
      });
      else if (isObj(held)) strayKeys(held, inner, `${at}.${key}`, found);
      else if (held != null) found.push(`${at}.${key} is not the ${inner} the page draws`);
    } else if (isObj(held) || (Array.isArray(held) && held.some(isObj))) {
      found.push(`${at}.${key} holds an object where the page reads words`);
    }
  }
  for (const key of REQUIRED[kind] || []) if (!(key in value)) found.push(`${at}.${key} is missing`);
}

/* ---------- the lesson titles a link must match ---------- */
function lessons() {
  const win = {};
  new Function("window", fs.readFileSync(path.join(REPO, "next/data.js"), "utf8"))(win);
  const by = new Map();
  for (const w of win.WEEKS) w.days.forEach((day, i) => by.set(`${w.w}:${i + 1}`, day.t));
  return by;
}

/* ---------- one story ---------- */
function checkStory(story, week, checked, known, titles) {
  const bad = [];
  strayKeys(story, "story", "story", bad);
  if (bad.length) return bad;

  const id = story.id;
  if (!N.isId(id)) bad.push(`id ${JSON.stringify(id)} is not <year>-w<NN>-<section>-<NN>`);
  else if (!id.startsWith(week.week.toLowerCase() + "-")) bad.push(`id ${id} does not belong to ${week.week}`);
  else if (id.split("-")[2] !== story.section) bad.push(`id ${id} does not name its own section ${story.section}`);
  if (!SECTIONS.includes(story.section)) bad.push(`section ${JSON.stringify(story.section)} is not one of ${SECTIONS.join(", ")}`);
  if (!BADGES.includes(story.badge)) bad.push(`badge ${JSON.stringify(story.badge)} is not one of ${BADGES.join(", ")}`);
  if (story.published !== null && !N.isDate(story.published)) bad.push(`published ${JSON.stringify(story.published)} is not a date or null`);
  else if (story.published && story.published > checked) bad.push(`published ${story.published} is after the day it was checked, ${checked}`);
  for (const key of ["headline", "summary"]) if (!isStr(story[key])) bad.push(`${key} is missing or is not words`);
  for (const key of ["tags", "flags"]) if (!Array.isArray(story[key]) || !story[key].every(isStr)) bad.push(`${key} is not a list of words`);
  if (!(story.superseded === null || (N.isId(story.superseded) && story.superseded !== id))) bad.push(`superseded ${JSON.stringify(story.superseded)} is not another story's id or null`);

  // The front page cuts the summary at its first sentence, so the cut has to land on one.
  if (isStr(story.summary)) {
    const first = N.firstSentence(story.summary);
    const rest = story.summary.slice(first.length);
    if (first.length <= 25) bad.push(`the summary's first sentence is too short to stand alone: ${first}`);
    if (!/[.!?]["”)]?$/.test(first)) bad.push(`the summary's first sentence does not end like one: ${first}`);
    if (!(rest === "" || /^\s+\S/.test(rest))) bad.push("the summary's first sentence is cut inside a word or a number");
  }

  if (!Array.isArray(story.sources) || !story.sources.length) bad.push("the story has no source");
  else story.sources.forEach((src, i) => {
    strayKeys(src, "source", `sources[${i}]`, bad);
    if (!isStr(src.org) || !isStr(src.title)) bad.push(`sources[${i}] has no org or title`);
    if (!KINDS.includes(src.kind)) bad.push(`sources[${i}].kind ${JSON.stringify(src.kind)} is not primary or secondary`);
    if (!N.safeUrl(src.url)) bad.push(`sources[${i}].url ${JSON.stringify(src.url)} does not open over https, so a reader cannot check it`);
  });

  if (!Array.isArray(story.dates)) bad.push("dates is not a list");
  else story.dates.forEach((d, i) => {
    strayKeys(d, "date", `dates[${i}]`, bad);
    if (!N.isDate(d.date)) return bad.push(`dates[${i}].date ${JSON.stringify(d.date)} is not a real date`);
    if (!isStr(d.label)) bad.push(`dates[${i}] has no label`);
    if (d.passed !== (d.date <= checked)) bad.push(`dates[${i}] ${d.date} says passed ${d.passed}, but it was checked on ${checked}`);
    if (!d.passed && !(isStr(d.short) && d.short.length <= 40)) bad.push(`dates[${i}] ${d.date} is still ahead, so Coming up needs a short label of 40 characters or fewer`);
  });

  if (!Array.isArray(story.links)) bad.push("links is not a list");
  else story.links.forEach((l, i) => {
    strayKeys(l, "link", `links[${i}]`, bad);
    const title = titles.get(`${l.w}:${l.d}`);
    if (title === undefined) return bad.push(`links[${i}] names Week ${l.w}, Day ${l.d}, which is not a lesson`);
    if (l.t !== title) bad.push(`links[${i}] calls Week ${l.w} Day ${l.d} ${JSON.stringify(l.t)}; the lesson is ${JSON.stringify(title)}`);
    if (l.id !== `w${String(l.w).padStart(2, "0")}d${l.d}`) bad.push(`links[${i}].id ${JSON.stringify(l.id)} does not match Week ${l.w}, Day ${l.d}`);
    if (!isStr(l.why)) bad.push(`links[${i}] does not say why it touches that lesson`);
  });

  if ("lines" in story) bad.push(...checkLines(story));
  /* A story a person read and refused stays refused. Without this the morning run would offer it
     again every day, because it is in the feed and not on the page. next/news-held.json says why. */
  if (known.get(id)) bad.push(known.get(id));
  return bad;
}

/* The page's own rules for a story's short words. A story whose words claim to play must play;
   a still picture (swap, date, or a kind with no steps) must still draw. */
function checkLines(story) {
  const bad = [];
  const raw = story.lines;
  if (!isObj(raw)) return ["lines is not an object"];
  strayKeys(raw, "lines", "lines", bad);   // descends into pic, steps and road on its own
  if (bad.length) return bad;              // a nest that is the wrong shape makes every check below a guess

  const l = N.lines(story);
  for (const key of ["head", "why", "act"]) if (!l[key]) bad.push(`lines.${key} is missing or is not words`);
  if (!P.own(story)) bad.push("lines.pic does not draw: check the kind, its words, and that they are short enough to read (next/news-pics.js)");
  if (/[—<>]|\b(it.s not|isn.t just)\b/i.test(JSON.stringify(raw))) bad.push("lines holds words the page does not use: a long dash, an angle bracket, or \u201cit's not\u201d");

  // Checked before the early return: a still bar chart's lengths lie just as loudly as a playing one's.
  if (raw.pic.kind === "bars" && !barsAgree(raw.pic.words)) bad.push("the bars' lengths do not match the numbers shown beside them");

  const claimsToPlay = Array.isArray(raw.steps) || raw.road != null;
  if (!claimsToPlay) return bad;
  const play = P.play(story);
  if (!play) {
    bad.push("lines claims steps or a road but does not play; check every step's shut, back and stay, each road step's date, and that the road's words are short enough (next/news-rules.js)");
    return bad;
  }
  if (play.dated !== (raw.road != null)) bad.push("the road is broken, so its steps are not used");
  if (play.steps.length !== raw.steps.length) bad.push("a step is lost between the file and the page");
  if (!play.steps.every((x) => /^\S.*[.]$/.test(x.say))) bad.push("a step's sentence is not one");
  return bad;
}

// A bar's length has to come to what the words beside it claim.
const HOURS = { minute: 1 / 60, hour: 1, day: 24, week: 168, month: 730.5, year: 8766 };
function amount(shown) {
  const n = /(\d[\d,]*(?:\.\d+)?)\s*([kM])?/.exec(shown);
  const time = /\b(minute|hour|day|week|month|year)(s?)\b/.exec(shown);
  const count = n && Number(n[1].replace(/,/g, "")) * ({ k: 1e3, M: 1e6 }[n[2]] || 1);
  if (time) return { value: (count ?? (time[2] ? 2 : 1)) * HOURS[time[1]], unit: "time" };
  return n && { value: count, unit: /\d\s*%/.test(shown) ? "%" : /\d\s*(x|times)\b/.test(shown) ? "x" : "" };
}
function barsAgree(words) {
  if (!Array.isArray(words) || words.length !== 2) return false;
  const [a, b] = words;
  const x = amount(a[2]);
  const y = amount(b[2]);
  if (!x || !y || (x.unit !== y.unit && x.unit !== "x" && y.unit !== "x")) return false;
  const shown = x.unit === y.unit ? x.value / y.value : x.unit === "x" ? x.value : 1 / y.value;
  return Math.abs(a[1] / b[1] / shown - 1) < 0.05;
}

/* ---------- next/news-data.js as text, one week at a time ---------- */
// Only the weeks a story joins are written again, so every other week keeps the bytes it was checked with.
/* The stories a person read against their sources and refused, so the morning run stops offering them.
   Public by design: an id, a day, and one sentence of reason. It carries no story and nothing private. */
function held() {
  const at = path.join(REPO, "next/news-held.json");
  if (!fs.existsSync(at)) return {};
  const list = JSON.parse(fs.readFileSync(at, "utf8"));
  for (const [id, note] of Object.entries(list)) {
    const stray = Object.keys(note).filter((k) => !["why", "on"].includes(k));
    if (stray.length) throw new Error(`next/news-held.json: ${id} carries ${stray.join(", ")}; it may hold only why and on`);
    if (!note.why || !N.isDate(note.on)) throw new Error(`next/news-held.json: ${id} needs a why and a real on date`);
  }
  return list;
}

function readData() {
  const text = fs.readFileSync(DATA, "utf8");
  const open = text.indexOf("window.NEWS=[");
  if (open < 0) throw new Error("next/news-data.js does not start its list with window.NEWS=[");
  const start = open + "window.NEWS=[".length;
  const close = endOfArray(text, start);
  const box = {};
  box.window = box;
  vm.runInNewContext(text, box);
  const parts = splitWeeks(text.slice(start, close));
  if (parts.length !== box.NEWS.length) throw new Error("next/news-data.js reads as " + box.NEWS.length + " weeks but splits into " + parts.length);
  return { head: text.slice(0, start), weeks: box.NEWS, parts: parts, checked: box.NEWS_CHECKED || {} };
}
// The ] that closes window.NEWS, counting brackets and skipping strings, so a later statement in the file is safe.
function endOfArray(text, start) {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}") depth--;
    else if (c === "]") { if (depth === 0) return i; depth--; }
  }
  throw new Error("next/news-data.js never closes window.NEWS");
}
// Top-level commas of the array, counting brackets and skipping strings.
function splitWeeks(body) {
  const cuts = [];
  let depth = 0;
  let inStr = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") depth--;
    else if (c === "," && depth === 0) cuts.push(i);
  }
  const out = [];
  let from = 0;
  for (const cut of cuts.concat([body.length])) { out.push(body.slice(from, cut)); from = cut + 1; }
  return out;
}

function main(argv) {
  const arg = (name, fallback) => { const i = argv.indexOf(name); return i < 0 ? fallback : argv[i + 1]; };
  const inPath = arg("--in");
  const checked = arg("--checked");
  const apply = argv.includes("--apply");
  if (!inPath || !N.isDate(checked)) {
    console.error("usage: node next/tools/news-add.cjs --in <file|dir> --checked YYYY-MM-DD [--apply] [--report <path>]");
    return 1;
  }

  const files = fs.statSync(inPath).isDirectory()
    ? fs.readdirSync(inPath).filter((f) => f.endsWith(".json")).sort().map((f) => path.join(inPath, f))
    : [inPath];
  const incoming = [];
  for (const file of files) {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const w of Array.isArray(parsed) ? parsed : [parsed]) incoming.push(w);
  }

  const data = readData();
  /* Each id the run must not add, with the sentence it will print. A story already on the page, and a
     story a person read and refused: both are decisions already made, and neither is reopened here. */
  const known = new Map(data.weeks.flatMap((w) => w.items).map((s) => [s.id, "already in next/news-data.js"]));
  for (const [id, note] of Object.entries(held())) if (!known.has(id)) known.set(id, `held back in next/news-held.json: ${note.why}`);
  const titles = lessons();
  const verdicts = [];
  const touched = new Map();

  for (const week of incoming) {
    const weekBad = [];
    strayKeys(week, "week", "week", weekBad);
    if (!/^\d{4}-W\d{2}$/.test(week.week)) weekBad.push(`week ${JSON.stringify(week.week)} is not <year>-W<NN>`);
    if (!N.isDate(week.from) || !N.isDate(week.to) || week.from > week.to) weekBad.push("the week's from and to are not a span of real dates");
    if (!Array.isArray(week.items)) weekBad.push("the week has no items");
    if (weekBad.length) {
      verdicts.push({ week: week.week, id: null, kept: false, why: weekBad });
      continue;
    }
    const at = data.weeks.findIndex((w) => w.week === week.week);
    const into = touched.get(week.week) || (at < 0
      ? { week: week.week, from: week.from, to: week.to, items: [] }
      : JSON.parse(JSON.stringify(data.weeks[at])));
    let added = 0;
    for (const story of week.items) {
      const why = checkStory(story, week, checked, known, titles);
      verdicts.push({ week: week.week, id: story && story.id, kept: !why.length, why: why });
      if (why.length) continue;
      into.items.push(story);
      known.set(story.id, "already in next/news-data.js");
      added++;
    }
    if (added) touched.set(week.week, into);
  }

  // A superseded id has to name a story the page can actually reach.
  const after = data.weeks.map((w) => touched.get(w.week) || w).concat([...touched.values()].filter((w) => !data.weeks.some((x) => x.week === w.week)));
  const reachable = new Set(after.flatMap((w) => w.items).map((s) => s.id));
  for (const v of verdicts) {
    if (!v.kept) continue;
    const story = after.flatMap((w) => w.items).find((s) => s.id === v.id);
    if (story.superseded && !reachable.has(story.superseded)) {
      v.kept = false;
      v.why = [`superseded names ${story.superseded}, which is not a story on the page`];
      const week = touched.get(v.week);
      week.items = week.items.filter((s) => s.id !== v.id);
    }
  }

  /* A week a story joins is being read again today, so every date in it is marked against today, never
     against the day the week was last read. Nothing else in an earlier story is touched, and each flag
     that moves is named below so it shows up in the run as well as in the diff. */
  const moved = [];
  for (const week of touched.values()) for (const story of week.items) for (const d of story.dates || []) {
    const now = d.date <= checked;
    if (d.passed === now) continue;
    moved.push(`${story.id} ${d.date}: passed ${d.passed} becomes ${now}`);
    d.passed = now;   // the short label stays: Coming up still shows a date on the day it arrives
  }

  const kept = verdicts.filter((v) => v.kept);
  const left = verdicts.filter((v) => !v.kept);
  for (const m of moved) console.log(`date reached  ${m}`);
  for (const v of left) console.log(`left out  ${v.id || v.week}\n            ${v.why.join("\n            ")}`);
  console.log(`\n${kept.length} added, ${left.length} left out, into ${touched.size} brief week(s): ${[...touched.keys()].sort().join(", ") || "none"}`);

  const report = arg("--report");
  // Only the file names: this report is committed to a public repository, so no path off this machine goes in it.
  if (report) fs.writeFileSync(report, JSON.stringify({ checked: checked, in: files.map((f) => path.basename(f)), added: kept.map((v) => v.id), leftOut: left, datesReached: moved }, null, 2) + "\n");

  if (apply && touched.size) {
    const order = after.slice().sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : 0));
    const body = order.map((w) => {
      const at = data.weeks.indexOf(w);
      return at < 0 ? JSON.stringify(sortItems(w)) : data.parts[at];   // a touched week is a new object, so it is written again
    }).join(",");
    const days = { ...data.checked };
    for (const week of touched.keys()) days[week] = checked;
    const ordered = {};
    for (const w of order) if (days[w.week]) ordered[w.week] = days[w.week];
    fs.writeFileSync(DATA, data.head + body + "];\n" +
      "/* The day each brief week above was last read again against its sources. Every stored date's passed flag\n" +
      "   is true exactly when that date had gone by on that day. next/tools/news-add.cjs writes this line. */\n" +
      "window.NEWS_CHECKED=" + JSON.stringify(ordered) + ";\n");
    console.log(`wrote ${path.relative(REPO, DATA)}`);
  } else if (touched.size) {
    console.log("dry run: nothing written. Pass --apply to write.");
  }
  return left.length ? 2 : 0;
}

// Stories read newest-badge-first on the page, but the file keeps them by section and number so a diff stays readable.
function sortItems(week) {
  const rank = (s) => SECTIONS.indexOf(s.section) * 1000 + Number(s.id.split("-").pop());
  return { week: week.week, from: week.from, to: week.to, items: week.items.slice().sort((a, b) => rank(a) - rank(b)) };
}


if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { held, checkStory, checkLines, FIELDS, readData };
