#!/usr/bin/env node
"use strict";
/* Turns the daily brief feed into the brief weeks next/tools/news-add.cjs takes.

     node next/tools/news-from-feed.cjs --feed <file> --out <file> [--today YYYY-MM-DD]

   The feed carries the brief-pipeline item shape (brief-pipeline/schema/brief-item.schema.json).
   The page carries a narrower one. This writes only the fields the page reads and drops the rest,
   so a field the page has no use for, a private field among them, cannot reach the public repo
   even if the feed grows one. next/tools/news-add.cjs then refuses anything that still does not fit.

   It invents nothing. A date whose label is too long for the page's "Coming up" line is left without
   a short label on purpose, and news-add.cjs refuses that story until someone writes one. An item with
   no links or no short words for the page is left out: the page cannot draw it, and guessing a lesson
   link or a headline is not this tool's job. */

const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "../..");
require(path.join(REPO, "next/news-rules.js"));
const N = globalThis.FDE_NEWS;
const { readData } = require("./news-add.cjs");

const SHORTEST_LABEL = 40;

/* The page prints the org and then the title, so a feed title that opens with its own org,
   "ClickHouse: the CVE record", is split rather than printed twice. A title that names no org
   keeps all its words and takes the item's org. */
function sourceFrom(source, item) {
  const at = source.title.indexOf(": ");
  const org = at > 0 ? source.title.slice(0, at) : item.source_org;
  const title = at > 0 ? source.title.slice(at + 2) : source.title;
  return { org: org, title: title, kind: source.kind, url: source.url };
}

function storyFrom(item, today) {
  const dates = (item.key_dates || []).map((k) => {
    const passed = k.date <= today;
    const short = String(k.label || "").length <= SHORTEST_LABEL ? k.label : undefined;
    return passed ? { date: k.date, label: k.label, passed: true } : { date: k.date, label: k.label, short: short, passed: false };
  });
  // The brief archive's own rule: say so when nobody's own page backs the story.
  const flags = item.sources.some((s) => s.kind === "primary") ? [] : ["Secondary source only"];
  return {
    id: item.id,
    section: item.section,
    badge: item.badge,
    published: item.published || null,
    headline: item.headline,
    summary: item.summary,
    tags: item.tags || [],
    dates: dates,
    sources: item.sources.map((s) => sourceFrom(s, item)),
    superseded: null,
    flags: flags,
    links: item.links,
    lines: item.lines,
  };
}

/* The brief weeks the page already holds set what a week number means; the briefs are numbered one ahead
   of the ISO week their Monday falls in, so counting ISO weeks forward from the newest stored brief keeps
   a new week in step with them without writing that offset down anywhere. */
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
function isoMonday(week) {
  const [year, num] = week.split("-W").map(Number);
  const jan4 = Date.UTC(year, 0, 4);
  return jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 864e5 + (num - 1) * 7 * 864e5;
}
function spanner(stored) {
  const known = new Map(stored.map((w) => [w.week, { from: w.from, to: w.to }]));
  const newest = stored.reduce((a, b) => (b.from > a.from ? b : a));
  return (week) => {
    if (known.has(week)) return known.get(week);
    const ahead = (isoMonday(week) - isoMonday(newest.week)) / (7 * 864e5);
    if (ahead < 1) throw new Error(week + " is not after the newest brief the page holds, " + newest.week);
    const from = day(Date.parse(newest.from) + ahead * 7 * 864e5);
    return { from: from, to: day(Date.parse(from) + 6 * 864e5) };
  };
}

function main(argv) {
  const arg = (name, fallback) => { const i = argv.indexOf(name); return i < 0 ? fallback : argv[i + 1]; };
  const feedPath = arg("--feed");
  const outPath = arg("--out");
  const today = arg("--today", N.today(new Date()));
  if (!feedPath || !outPath || !N.isDate(today)) {
    console.error("usage: node next/tools/news-from-feed.cjs --feed <file> --out <file> [--today YYYY-MM-DD]");
    return 1;
  }

  const feed = JSON.parse(fs.readFileSync(feedPath, "utf8"));
  const items = Array.isArray(feed) ? feed : feed.items;
  if (!Array.isArray(items)) throw new Error(path.basename(feedPath) + " holds no items list");

  const spanFor = spanner(readData().weeks);
  const weeks = new Map();
  const skipped = [];
  for (const item of items) {
    const why = [];
    if (!N.isId(String(item.id))) why.push("its id is not one the page can link to");
    if (!/^\d{4}-W\d{2}$/.test(String(item.week))) why.push("it names no ISO week");
    if (!Array.isArray(item.links) || !item.links.length) why.push("no lesson link is written for it yet");
    if (!item.lines) why.push("no short words are written for it yet");
    if (!Array.isArray(item.sources) || !item.sources.length) why.push("it has no source");
    if (why.length) { skipped.push({ id: item.id, why: why }); continue; }
    if (!weeks.has(item.week)) weeks.set(item.week, { week: item.week, ...spanFor(item.week), items: [] });
    weeks.get(item.week).items.push(storyFrom(item, today));
  }

  const out = [...weeks.values()].sort((a, b) => (a.from < b.from ? 1 : -1));
  fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + "\n");
  for (const s of skipped) console.log(`not for the page  ${s.id}: ${s.why.join("; ")}`);
  console.log(`\n${out.reduce((n, w) => n + w.items.length, 0)} stories in ${out.length} brief week(s) written to ${path.basename(outPath)}; ${skipped.length} left in the feed.`);
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { storyFrom, spanner, sourceFrom };
