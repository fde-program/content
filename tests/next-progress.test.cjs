"use strict";
// The Your progress page (next/progress.html, progress.js, progress-data.js).
// Charles, Dec 7: "draft and design a 'Your progress page' that shows a breakdown and graph of their work, you can
// have an example there while they still haven't completed any tasks which will get replaced one they finish some
// work on the system. Consider having a tour on that page when they first land there".
// Runs the real scripts against the page model (tests/support/page-model.cjs) with a fake sign-in.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const NEXT = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const html = read("progress.html");

function store(init) { const m = new Map(Object.entries(init || {})); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
function body() { return html.slice(html.indexOf("<main"), html.indexOf("</main>") + 7); }

// Loads progress-data.js and progress.js into a page built from progress.html's <main>.
async function render({ identity, done, walkthrough } = {}) {
  const doc = new Document("<html><head></head><body>" + body() + "</body></html>");
  doc.readyState = "complete";
  const status = (d) => ((done || []).includes(d) ? "completed" : "none");
  const calls = [];
  const win = { document: doc, localStorage: store(identity ? { fde_identity: JSON.stringify(identity) } : {}), FDE_OPEN_WEEKS: [1],
    FDE_PROGRESS: { status }, setTimeout: (f) => calls.push(f), addEventListener() {},
    FDE_AV: { seedOf: (s) => "fde-" + s.length, loginId: (i) => "code:" + i.code },
    FDEViz: walkthrough === false ? undefined : { walkthrough: {
      start: (id, steps) => calls.push({ how: "start", id, steps }),
      firstVisit: (id, steps) => calls.push({ how: "first", id, steps }) } } };
  win.window = win;
  vm.runInNewContext(read("progress-data.js"), win);
  vm.runInNewContext(read("progress.js"), win);
  await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
  calls.filter((c) => typeof c === "function").forEach((f) => f());
  return { doc, win, tours: calls.filter((c) => typeof c === "object"), later: () => calls.filter((c) => typeof c === "object") };
}
const exampleKeys = (doc) => doc.querySelectorAll(".pg-tile.is-ex").map((t) => t.getAttribute("data-key"));

test("AC-PROG-1: one data function feeds the page; days finished are real once a day is done, the rest are labelled example", async () => {
  const src = read("progress-data.js");
  assert.match(src, /root\.FDE_PROGRESS_DATA = \{ load: load/);
  assert.match(src, /async function remote\(\) \{ return null; \}/, "the learner route plugs in here, and nothing is fetched today");
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest/, "no request from the data file");
  const ctx = { window: {} }; ctx.window.window = ctx.window;
  ctx.window.localStorage = store({ fde_identity: JSON.stringify({ code: "SYNTHETIC-CODE", name: "Avery Quinn" }) });
  ctx.window.FDE_PROGRESS = { status: (d) => (["w01d1", "w01d2"].includes(d) ? "completed" : "none") };
  vm.runInNewContext(src, ctx.window);
  const d = await ctx.window.FDE_PROGRESS_DATA.load();
  assert.equal(d.signedIn, true);
  assert.equal(d.sections.days.source, "real");
  assert.deepEqual([...d.sections.days.weeks], [2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  for (const k of ["pr", "codex", "tickets", "ai"]) { assert.equal(d.sections[k].source, "example", k); assert.equal(d.sections[k].weeks.length, 10, k); }
});

test("AC-PROG-2: a signed-in learner with no work sees every section as example work, with the note saying so", async () => {
  const { doc } = await render({ identity: { code: "SYNTHETIC-CODE", name: "Avery Quinn" } });
  assert.deepEqual(exampleKeys(doc), ["days", "pr", "codex", "tickets"]);
  assert.equal(doc.querySelectorAll(".pg-tile").length, 4);
  const note = doc.getElementById("pg-note");
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /Sections marked Example show sample work/);
  assert.equal(doc.getElementById("pg-sum").textContent, "Week 1 of 10.", "no day count until days are real");
  assert.equal(doc.querySelectorAll("#pg-tbody tr").length, 10, "a row for each week");
  assert.equal(doc.querySelectorAll("#pg-thead th .pg-ex").length, 5, "each example column says so in its header");
  assert.equal(doc.querySelectorAll("#pg-svg rect.pg-bar.is-ex").length, 4, "example bars are drawn in the example colour");
});

test("AC-PROG-3: finished days replace the example days at once; the current week is marked", async () => {
  const { doc } = await render({ identity: { code: "SYNTHETIC-CODE", name: "Avery Quinn" }, done: ["w01d1", "w01d2", "w01d3"] });
  assert.deepEqual(exampleKeys(doc), ["pr", "codex", "tickets"]);
  assert.equal(doc.querySelector('.pg-tile[data-key="days"] .pg-tile-v').textContent, "3 of 50");
  assert.equal(doc.getElementById("pg-sum").textContent, "Week 1 of 10. 3 of 50 days finished.");
  const row1 = doc.querySelectorAll("#pg-tbody tr")[0];
  assert.equal(row1.getAttribute("aria-current"), "true");
  assert.match(row1.textContent, /Week 1This week3 of 5/);
  assert.equal(doc.querySelectorAll("#pg-svg rect.pg-bar").length, 1);
  assert.equal(doc.querySelectorAll("#pg-svg rect.pg-bar.is-ex").length, 0);
});

test("AC-PROG-4: signed out, everything is example work and the note asks them to sign in", async () => {
  const { doc, tours } = await render({});
  assert.match(doc.getElementById("pg-note").textContent, /not signed in, so everything here is example work/);
  assert.equal(exampleKeys(doc).length, 4);
  assert.equal(tours.length, 0, "no first-visit tour without a learner to remember it for");
});

test("AC-PROG-5: the first-visit tour runs once per learner, skips missing parts, and Show the tour replays it", async () => {
  const { doc, tours, later } = await render({ identity: { code: "SYNTHETIC-CODE", name: "Avery Quinn" } });
  assert.equal(tours.length, 1);
  assert.equal(tours[0].how, "first");
  assert.equal(tours[0].id, "progress-fde-19", "keyed to this learner's hashed login id, not to the browser alone");
  assert.deepEqual([...tours[0].steps.map((s) => s.title)], ["Your progress", "Example work", "Your totals", "Each week at a glance", "Week by week", "Come back any time"]);
  const btn = doc.getElementById("pg-tour");
  assert.equal(btn.hidden, false);
  btn.dispatch("click");
  assert.equal(later()[1].how, "start", "the button always replays");
  const wt = read("viz/walkthrough.js");
  assert.match(wt, /var list = steps\.filter\(function \(s\) \{ return find\(s\.target\); \}\);/, "a step whose part is hidden is skipped");
  assert.match(wt, /data-wt="skip">Skip the tour/, "skippable");
});

test("AC-PROG-6: the page is in the shell, linked from the avatar menu and listed in search, with no outside calls", () => {
  assert.match(html, /<header class="topbar material">/);
  assert.match(html, /<script src="shell\.js"><\/script>\s*<script src="learner\.js"><\/script>/, "the avatar menu shows here too");
  assert.ok(html.indexOf('src="progress-data.js"') < html.indexOf('src="progress.js"'));
  assert.match(html, /<link rel="stylesheet" href="viz\/walkthrough\.css">/);
  assert.doesNotMatch(html, /href="\.\.\/(?!assets\/)/, "no links to old pages");
  assert.match(read("learner.js"), /prog\.setAttribute\("href", "progress\.html"\)/);
  assert.match(read("pages.js"), /file: "progress\.html", group: "Weekly work", title: "Your progress"/);
  for (const f of ["progress.js", "progress-data.js"]) assert.doesNotMatch(read(f), /fetch\(|XMLHttpRequest|sendBeacon|innerHTML/, f);
  const css = read("progress.css");
  assert.match(css, /\.pg-table \{ width: 100%; min-width: 600px;/);
  assert.match(css, /\.pg-tablewrap \{ overflow-x: auto;/, "the table scrolls inside its card on a phone");
  assert.match(css, /@media \(max-width: 899px\) \{ \.pg-tiles \{ grid-template-columns: repeat\(2/, "two tiles a row on narrow screens");
  assert.doesNotMatch(css.replace(/@media print[^]*$/, ""), /#[0-9a-f]{3,6}\b/i, "colours come from shell.css");
});
