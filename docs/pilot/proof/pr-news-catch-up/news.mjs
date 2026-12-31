// The News page after the catch-up, as a learner sees it: newest first, paging, search, a story's page.
//   . .audit-release/screens/r43/walk/env.sh
//   ROOT=<news worktree> node .audit-release/screens/r66/news.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { files } from "../r65/serve.mjs";

const here = import.meta.dirname;
const root = path.resolve(process.env.ROOT);
const out = path.join(here, "img");
fs.mkdirSync(out, { recursive: true });

const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", json: "application/json" };
const server = http.createServer(files(root, TYPES)).listen(0, "127.0.0.1");
await new Promise((r) => server.on("listening", r));
const origin = "http://127.0.0.1:" + server.address().port;
const base = origin + "/next/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });

// What the page should be showing, read from the data rather than written down here.
const win = {};
new Function("window", fs.readFileSync(path.join(root, "next/news-data.js"), "utf8"))(win);
const newest = win.NEWS.reduce((a, b) => (b.from > a.from ? b : a));
const stories = win.NEWS.flatMap((w) => w.items);
const RANK = ["act_now", "plan", "fyi", "background"];
const open = newest.items.filter((s) => !s.superseded);
const topBadge = RANK.find((b) => open.some((s) => s.badge === b));
const lead = open.filter((s) => s.badge === topBadge).reduce((a, b) => ((b.published || "") > (a.published || "") ? b : a));
const headlineOf = (s) => (s.lines && s.lines.head) || s.headline;

const at = new Date(2026, 11, 31, 10);
const VIEWS = [[1280, "light"], [1280, "dark"], [390, "light"], [390, "dark"]];
const problems = [];
const note = (name, why) => { problems.push(name + ": " + why); };

// Words that leave their box, boxes that cross, and anything past the right edge.
const probe = () => {
  const seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
  const all = (q) => [...document.querySelectorAll(q)].filter(seen);
  const box = (e) => e.getBoundingClientRect();
  const name = (e) => (e.className.baseVal ?? e.className) + " " + e.textContent.trim().slice(0, 30);
  const cut = [];
  for (const e of all("main :is(a,button,h1,h2,h3,p,li,span,b,time)")) {
    const r = box(e);
    const range = document.createRange();
    range.selectNodeContents(e);
    for (const w of [...range.getClientRects()].filter((x) => x.width)) {
      if (w.right > r.right + 2 || w.bottom > r.bottom + 4 || w.left < r.left - 2) { cut.push(name(e)); break; }
    }
  }
  const text = document.querySelector("main").innerText;
  return {
    past: Math.max(document.documentElement.scrollWidth - innerWidth, 0),
    cut: cut,
    h1: all("h1").length,
    cards: all("#nw-list li").length,
    leadLink: (document.querySelector("#nw-lead a") || {}).hash || "",
    span: (document.querySelector("#nw-span") || {}).textContent || "",
    dates: all("#nw-dates time").length,
    odd: /undefined|null|NaN|-\d+ days/.test(text) ? text.match(/.{0,40}(undefined|null|NaN|-\d+ days).{0,40}/)[0] : "",
  };
};

async function shot(name, width, theme, go) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: theme, timezoneId: "America/New_York" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("page error: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console error: " + m.text()); });
  // Nothing on this page needs the service; a request to it is itself a finding.
  await context.route("**/*", (r) => (new URL(r.request().url()).origin === origin ? r.continue() : (errors.push("outside request " + r.request().url()), r.abort())));
  await context.addInitScript(() => localStorage.setItem("fde_identity", JSON.stringify({ code: "SYNTHETIC", name: "Avery Example", role: "learner" })));
  await page.clock.install({ time: at });
  const seen = await go(page);
  const facts = await page.evaluate(probe);
  await page.screenshot({ path: path.join(out, `${name}-${width}-${theme}.png`), fullPage: true });
  await context.close();
  const where = `${name} ${width} ${theme}`;
  for (const e of errors) note(where, e);
  if (facts.past > 0) note(where, `${facts.past}px past the right edge`);
  if (facts.cut.length) note(where, "words leave their box: " + facts.cut.join(" | "));
  if (facts.h1 !== 1) note(where, facts.h1 + " first-level headings");
  if (facts.odd) note(where, "shows " + JSON.stringify(facts.odd));
  return { ...facts, ...seen };
}

// The commit, not the folder: run.json is committed to a public repository.
const rev = execFileSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
const report = { checked: new Date().toISOString().slice(0, 10), rev: rev, stories: stories.length, briefs: win.NEWS.length, lead: lead.id, views: {} };

for (const [width, theme] of VIEWS) {
  // Newest brief first, with its own lead story and six dates ahead.
  const front = await shot("front", width, theme, async (page) => {
    await page.goto(base + "news.html");
    await page.waitForSelector("#nw.is-ready");
    return {};
  });
  if (front.leadLink !== "#" + lead.id) note(`front ${width} ${theme}`, `leads with ${front.leadLink}, not the newest brief's first story to act on, #${lead.id}`);
  if (front.dates !== 6) note(`front ${width} ${theme}`, front.dates + " dates under Coming up, not 6");
  if (front.cards < 1) note(`front ${width} ${theme}`, "no cards");

  // Show all opens the whole of this week.
  const paged = await shot("front-all", width, theme, async (page) => {
    await page.goto(base + "news.html");
    await page.waitForSelector("#nw.is-ready");
    const before = await page.locator("#nw-list li").count();
    await page.click("#nw-more");
    return { before: before, after: await page.locator("#nw-list li").count() };
  });
  if (!(paged.after > paged.before)) note(`front-all ${width} ${theme}`, `Show all went from ${paged.before} cards to ${paged.after}`);
  if (paged.after !== newest.items.length - 1) note(`front-all ${width} ${theme}`, `${paged.after} cards open, and the newest brief holds ${newest.items.length - 1} besides the lead`);

  // Search finds the page, and the story's own page carries its headline and its sources.
  const searched = await shot("search", width, theme, async (page) => {
    await page.goto(base + "news.html");
    await page.waitForSelector("#nw.is-ready");
    await page.click("[data-palette-open]");
    await page.waitForSelector("#pal-input", { state: "visible" });
    await page.fill("#pal-input", "kafka");
    await page.waitForTimeout(300);
    const hits = await page.locator("#pal-list .pal-opt").count();
    if (!hits) note(`search ${width} ${theme}`, "searching for kafka found nothing");
    const empty = await page.locator(".pal-empty").isVisible();
    if (empty) note(`search ${width} ${theme}`, "the search box says nothing matches kafka");
    return { hits: hits };
  });

  const story = await shot("story", width, theme, async (page) => {
    await page.goto(base + "news-story.html#" + lead.id);
    await page.waitForSelector(".ns-head");
    // The whole summary and the source list sit behind "Read the full detail", so open it the way a reader does.
    await page.click(".ns-full > summary");
    await page.waitForSelector(".ns-full[open] .ns-cols");
    const text = await page.locator("main").innerText();
    for (const want of [headlineOf(lead), lead.summary, ...lead.sources.map((s) => s.title)]) {
      if (!text.replace(/\s+/g, " ").includes(want.replace(/\s+/g, " "))) note(`story ${width} ${theme}`, "the page does not show " + JSON.stringify(want.slice(0, 50)));
    }
    const links = await page.locator('main a[target="_blank"]').count();
    if (links !== lead.sources.length) note(`story ${width} ${theme}`, `${links} sources open, and the story has ${lead.sources.length}`);
    return { sourceLinks: links };
  });

  report.views[`${width}-${theme}`] = { cards: front.cards, span: front.span.trim(), dates: front.dates, showAll: [paged.before, paged.after], sourceLinks: story.sourceLinks, searchHits: searched.hits };
}

report.problems = problems;
fs.writeFileSync(path.join(here, "run.json"), JSON.stringify(report, null, 2) + "\n");
await browser.close();
server.close();
console.log(`${stories.length} stories in ${win.NEWS.length} briefs, lead ${lead.id}`);
console.log(problems.length ? "PROBLEMS:\n  " + problems.join("\n  ") : "no problems found");
process.exit(problems.length ? 1 : 0);
