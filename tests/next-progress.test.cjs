"use strict";
// The Your progress page (next/progress.html, progress.js, progress-data.js).
// Charles, Dec 7: "draft and design a 'Your progress page' that shows a breakdown and graph of their work, you can
// have an example there while they still haven't completed any tasks which will get replaced one they finish some
// work on the system. Consider having a tour on that page when they first land there". Redrawn Dec 7 to the approved
// learner page draft (site-redesign-d/d/learner-progress-draft.html): weak points shown as "Focus next week", the pace
// as a plain fact with no "Behind"/"On pace" label, no injection flags or trainer-only parts.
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
// reply(url) -> {status, body} answers the backend; without it there is no backend (FDE_RUN_URL unset).
async function render({ identity, done, walkthrough, reply, cloud } = {}) {
  const doc = new Document("<html><head></head><body>" + body() + "</body></html>");
  doc.readyState = "complete";
  const status = (d) => ((done || []).includes(d) ? "completed" : "none");
  const calls = [], fetched = [], opened = [];
  const ls = identity ? { fde_identity: JSON.stringify(identity), fde_session: "SESSION-T" } : {};
  if (cloud) ls.fde_cloud_path = cloud;
  const win = { document: doc, localStorage: store(ls), FDE_OPEN_WEEKS: [1],
    FDE_PROGRESS: { status }, setTimeout: (f) => calls.push(f), addEventListener() {}, CustomEvent: function (t, i) { this.type = t; this.detail = i && i.detail; },
    FDE_AV: { seedOf: (s) => "fde-" + s.length, loginId: (i) => "code:" + i.code },
    FDE_CLOUD: { open: () => opened.push("cloud") },
    FDEViz: walkthrough === false ? undefined : { walkthrough: {
      start: (id, steps) => calls.push({ how: "start", id, steps }),
      firstVisit: (id, steps) => calls.push({ how: "first", id, steps }) } } };
  if (reply) {
    win.FDE_RUN_URL = "https://run.example.test";
    win.fetch = async (url, init) => { fetched.push({ url, init }); const r = reply(url); return { ok: r.status === 200, status: r.status, json: async () => r.body }; };
  }
  win.window = win;
  vm.runInNewContext(read("progress-data.js"), win);
  vm.runInNewContext(read("progress.js"), win);
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  calls.filter((c) => typeof c === "function").forEach((f) => f());
  return { doc, win, fetched, opened, tours: calls.filter((c) => typeof c === "object"), later: () => calls.filter((c) => typeof c === "object") };
}
const days = (doc) => doc.getElementById("pg-days").textContent;
const SIGNED = { code: "SYNTHETIC-CODE", name: "Avery Quinn" };

test("AC-PROG-1: one data function feeds the page; a signed-in learner gets their own work or nothing, never example work", async () => {
  const src = read("progress-data.js");
  assert.match(src, /root\.FDE_PROGRESS_DATA = \{ load: load/);
  assert.match(src, /root\.fetch\(run\(\) \+ path, \{ headers: \{ authorization: "Bearer " \+ t \} \}\)/, "one learner-scoped GET with the session");
  assert.match(src, /get\("\/me\/progress"\)/);
  assert.match(src, /get\("\/me\/report", false, true\)/, "the report never forces a second session refresh");
  assert.doesNotMatch(src, /XMLHttpRequest|sendBeacon|\?id=|learnerId|[?&]week=/, "nothing names a learner or week; the session does");
  const ctx = { window: {} }; ctx.window.window = ctx.window;
  ctx.window.localStorage = store({ fde_identity: JSON.stringify(SIGNED) });
  ctx.window.FDE_PROGRESS = { status: (d) => (["w01d1", "w01d2"].includes(d) ? "completed" : "none") };
  vm.runInNewContext(src, ctx.window);
  const d = await ctx.window.FDE_PROGRESS_DATA.load();
  assert.equal(d.signedIn, true);
  assert.equal(d.sections.days.source, "real");
  assert.deepEqual([...d.sections.days.weeks], [2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual({ ...d.position }, { source: "real", week: 1, day: 3 }, "the day after the last day finished");
  for (const k of ["pr", "codex", "tickets", "ai"]) { assert.equal(d.sections[k].source, "missing", k); assert.equal(d.sections[k].weeks, null, k); }
  assert.equal(d.report, null, "no backend: no report");
  assert.equal(d.reportRead, false, "and it says the report wasn't read");
  assert.equal(d.aiToday, null, "no backend: no meter");
});

test("AC-PROG-2: a signed-in learner with no work and no record sees every block with nothing made up, and the note says why", async () => {
  const { doc } = await render({ identity: SIGNED });
  assert.equal(doc.querySelectorAll(".pg-ex").length, 0, "no example work for a signed-in learner");
  assert.equal(doc.getElementById("pg-tiles").hidden, true, "no totals to show");
  assert.equal(doc.getElementById("pg-ai-note").textContent, "Today's AI use couldn't be loaded just now.", "no meter answer: says so instead of a made-up number");
  assert.equal(doc.getElementById("pg-ai-meter").hidden, true);
  const note = doc.getElementById("pg-note");
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /couldn't be loaded just now\. Parts of this page are missing or may be out of date/);
  assert.equal(doc.getElementById("pg-retry").hidden, false, "with a way to try again");
  assert.equal(doc.getElementById("pg-kicker").textContent, "Week 1, Day 1");
  assert.equal(doc.querySelectorAll("#pg-sp .ld-sp").length, 6, "the program's six sections");
  assert.equal(days(doc), "0 of 50 days");
  assert.equal(doc.getElementById("pg-pace").textContent, "You're on Week 1, Day 1.");
  assert.equal(doc.getElementById("pg-report").hidden, true, "no report route answer: the block is hidden");
  assert.equal(doc.getElementById("pg-day").hidden, false, "the next lesson stands in for the report");
  assert.equal(doc.getElementById("pg-weeks-off").hidden, false, "week by week says it couldn't be loaded");
  assert.equal(doc.querySelectorAll("#pg-tbody th").length, 0);
  const out = (await render()).doc;
  assert.deepEqual(out.querySelectorAll(".pg-tile dt").map((t) => t.childNodes[0].data), ["Pull requests merged to main", "Tickets done"]);
  assert.deepEqual(out.querySelectorAll("#pg-thead th").map((t) => t.textContent), ["Week", "Pull request", "Tickets done", "AI requests"]);
  assert.deepEqual(out.querySelectorAll("#pg-tbody th").map((t) => t.textContent), ["Week 4", "Week 3", "Week 2", "Week 1"], "newest first, as far as the example work goes");
});

test("AC-PROG-3: finished days count at once; the kicker, sections and pace follow", async () => {
  const { doc } = await render({ identity: SIGNED, done: ["w01d1", "w01d2", "w01d3"], reply: (u) => (u.endsWith("/me/report") ? { status: 404, body: {} } : { status: 200, body: routeBody({ week: 1 }) }) });
  assert.equal(doc.querySelectorAll(".pg-ex").length, 0);
  assert.equal(days(doc), "3 of 50 days");
  assert.equal(doc.getElementById("pg-days-bar").getAttribute("style"), "width:6%");
  assert.equal(doc.getElementById("pg-kicker").textContent, "Week 1, Day 4");
  assert.equal(doc.getElementById("pg-pace").textContent, "You're on Week 1, Day 4.");
  const first = doc.querySelectorAll("#pg-sp .ld-sp")[0];
  assert.match(first.textContent, /^Foundation AI Engineering Weeks 1–2/);
  assert.equal(first.querySelector(".num").textContent, "3 of 10");
  assert.equal(first.querySelector(".sp-bar i").getAttribute("style"), "width:30%");
  assert.equal(doc.querySelector("#pg-sections-h .pg-ex"), null);
  const now = doc.querySelector('#pg-tbody tr[aria-current="true"]');
  assert.equal(now.querySelector("th").textContent, "Week 1");
});

test("AC-PROG-4: signed out, everything is example work, the note asks them to sign in, and nothing is fetched", async () => {
  const { doc, tours, fetched } = await render({ reply: () => ({ status: 200, body: routeBody() }) });
  assert.equal(fetched.length, 0);
  assert.match(doc.getElementById("pg-note").textContent, /not signed in, so everything here is example work/);
  for (const id of ["pg-days", "pg-sections-h", "pg-next-h", "pg-week-h", "pg-ai-h", "pg-cert-h", "pg-weeks-h"]) assert.ok(doc.querySelector("#" + id + " .pg-ex"), id + " is labelled Example");
  assert.equal(doc.getElementById("pg-report").hidden, false);
  assert.equal(doc.getElementById("pg-cloud").textContent, "AWS");
  const now = doc.querySelector("#pg-tbody tr.is-now th");
  assert.equal(now && now.textContent, "Week 4", "the highlighted week matches the example kicker, Week 4");
  assert.equal(tours.length, 0, "no first-visit tour without a learner to remember it for");
});

test("AC-PROG-5: the first-visit tour runs once per learner, skips missing parts, and Show the tour replays it", async () => {
  const { doc, tours, later } = await render({ identity: SIGNED });
  assert.equal(tours.length, 1);
  assert.equal(tours[0].how, "first");
  assert.equal(tours[0].id, "progress-fde-19", "keyed to this learner's hashed login id, not to the browser alone");
  assert.deepEqual([...tours[0].steps.map((s) => s.title)], ["Your progress", "A note on this page", "Days finished", "Work on this next", "This week", "AI help today", "Your certification", "Week by week", "Your totals", "Come back any time"]);
  for (const s of tours[0].steps) if (typeof s.target === "string") assert.ok(doc.querySelector(s.target), s.target + " is on the page");
  const btn = doc.getElementById("pg-tour");
  assert.equal(btn.hidden, false);
  assert.equal(btn.textContent, "Show the tour");
  btn.dispatch("click");
  assert.equal(later()[1].how, "start", "the button always replays");
  const wt = read("viz/walkthrough.js");
  assert.match(wt, /var list = steps\.filter\(function \(s\) \{ return find\(s\.target\); \}\);/, "a step whose part is hidden is skipped");
  assert.match(wt, /data-wt="skip">Skip the tour/, "skippable");
});

test("AC-PROG-6: the page is in the shell, linked from the avatar menu and listed in search, with no outside calls", () => {
  assert.match(html, /<header class="topbar material">/);
  assert.match(html, /<script src="shell\.js"><\/script>[\s\S]*<script src="\.\.\/assets\/js\/auth\.js"><\/script>\s*<script src="learner\.js"><\/script>/, "the avatar menu shows here too, after auth.js (AC-AVATAR-ORDER)");
  assert.ok(html.indexOf('src="progress-data.js"') < html.indexOf('src="progress.js"'));
  assert.match(html, /<script src="cloud-pick\.js" data-cloud-pick><\/script>/, "Change cloud opens the same Your cloud dialog; learner.js won't load it twice");
  assert.match(html, /<link rel="stylesheet" href="viz\/walkthrough\.css">/);
  assert.doesNotMatch(html, /trainer\.css|trainer-desk|trainer\.js/, "a learner page loads no trainer files");
  assert.doesNotMatch(html, /href="\.\.\/(?!assets\/)/, "no links to old pages");
  assert.match(html, /href="certifications\.html#step-certs"/);
  assert.match(read("learner.js"), /prog\.setAttribute\("href", "progress\.html"\)/);
  assert.match(read("pages.js"), /file: "progress\.html", group: "Weekly work", title: "Your progress"/);
  assert.doesNotMatch(read("progress.js"), /fetch\(|XMLHttpRequest|sendBeacon|innerHTML|insertAdjacentHTML|outerHTML/, "the page itself makes no calls and writes no markup");
  assert.equal((read("progress-data.js").match(/fetch\(/g) || []).length, 1, "one call site, for GET /me/progress and GET /me/report");
  assert.doesNotMatch(read("progress-data.js"), /innerHTML/);
  const css = read("progress.css");
  for (const r of [".pg .ld-grid", ".pg .ld-blk", ".pg .ld-sp", ".pg .sp-bar", ".pg .wl-top", ".pg .wst", ".pg .rt", ".pg .tbl-wrap"]) assert.ok(css.includes(r + " {"), r + " is in progress.css");
  assert.match(css, /\.pg \.tbl-wrap \{ overflow-x: auto;/, "the table scrolls inside its block on a phone");
  assert.doesNotMatch(css.replace(/@media print[^]*$/, ""), /#[0-9a-f]{3,6}\b/i, "colours come from shell.css");
});

test("AC-PROG-10: the pace is a plain fact; no Behind or On pace label, no injection flags and no trainer-only parts", async () => {
  const src = read("progress.js").replace(/\/\*[^]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const page = body() + read("progress-data.js").replace(/\/\*[^]*?\*\//g, "") + src;
  assert.doesNotMatch(page, /\bBehind\b|\bOn pace\b/i, "no pace label in what the page can draw");
  assert.doesNotMatch(page, /injection|flagged|\bflags?\b|trainer note|whole-site|site spend|Set limit|roll back|sign-in link/i, "no trainer-only parts");
  for (const opts of [{ identity: SIGNED, done: ["w01d1"] }, {}, { identity: SIGNED, reply: (u) => (u.endsWith("/me/report") ? { status: 200, body: reportBody() } : { status: 200, body: routeBody() }) }]) {
    const { doc } = await render(opts);
    const text = doc.getElementById("main").textContent;
    assert.doesNotMatch(text, /\bBehind\b|\bOn pace\b|injection|flag/i);
    assert.match(doc.getElementById("pg-pace").textContent, /^You're on Week \d+, Day \d\.$/);
  }
});

test("AC-PROG-11: the weekly report shows Focus next week and Action items as text, and hides until the route has one", async () => {
  const both = (rep) => (u) => (u.endsWith("/me/report") ? rep : { status: 200, body: routeBody() });
  const hostile = reportBody({ focus: ["Retries and backoff", "<img src=x onerror=alert(1)>"], actionItems: ["Add jitter <b>now</b>.", "Rewrite one ticket."] });
  const { doc, fetched } = await render({ identity: SIGNED, reply: both({ status: 200, body: hostile }) });
  assert.deepEqual(fetched.map((f) => f.url), ["https://run.example.test/me/progress", "https://run.example.test/me/report"]);
  assert.equal(fetched[1].init.headers.authorization, "Bearer SESSION-T");
  const box = doc.getElementById("pg-report");
  assert.equal(box.hidden, false);
  assert.equal(doc.getElementById("pg-focus-h").textContent, "Focus next week");
  assert.equal(doc.getElementById("pg-actions-h").textContent, "Action items");
  assert.doesNotMatch(box.textContent, /Weak points|weak/i, "the owner's heading, not the desk's");
  assert.deepEqual(doc.querySelectorAll("#pg-focus li").map((li) => li.textContent), ["Retries and backoff", "<img src=x onerror=alert(1)>"], "report text is set as text");
  assert.deepEqual(doc.querySelectorAll("#pg-actions li").map((li) => li.textContent), ["Add jitter <b>now</b>.", "Rewrite one ticket."]);
  assert.equal(box.querySelectorAll("img, b").length, 0, "no markup from the report becomes an element");
  assert.equal(doc.getElementById("pg-report-date").textContent, ", Fri, Dec 11", "made Friday evening Eastern");
  assert.equal(doc.querySelector("#pg-next-h .pg-ex"), null);
  assert.match(read("progress.js"), /list\.appendChild\(el\("li", null, t\)\)/);
  for (const r of [{ status: 404, body: { ok: false, error: "not_found" } }, { status: 200, body: { ok: true, report: null } }, { status: 200, body: reportBody({ focus: [], actionItems: [] }) }, { status: 500, body: null }]) {
    const out = await render({ identity: SIGNED, reply: both(r) });
    assert.equal(out.doc.getElementById("pg-report").hidden, true, JSON.stringify(r));
  }
});

test("AC-PROG-12: AI use today shows the meter against the limit, requests, a midnight Eastern reset and the paused state", async () => {
  const ai = (over) => routeBody({ ai: Object.assign({ metered: true, today: { usd: 0.25, n: 31, byFeature: {} }, limit: 1, paused: null, trend: [] }, over) });
  const { doc } = await render({ identity: SIGNED, reply: (u) => (u.endsWith("/me/report") ? { status: 404, body: {} } : { status: 200, body: ai() }) });
  assert.equal(doc.getElementById("pg-ai").hidden, false);
  assert.equal(doc.getElementById("pg-ai-usd").textContent, "$0.25");
  assert.equal(doc.getElementById("pg-ai-of").textContent, "of $1.00");
  assert.equal(doc.getElementById("pg-ai-bar").getAttribute("style"), "width:25%");
  assert.equal(doc.getElementById("pg-ai-n").textContent, "31 requests. ");
  assert.match(doc.getElementById("pg-ai").textContent, /It starts over at midnight ET\./);
  assert.equal(doc.getElementById("pg-ai-state").textContent, "On");
  const page = { window: {} }; page.window.window = page.window; page.window.document = { getElementById: () => null };
  vm.runInNewContext(read("progress.js"), page.window);
  const st = page.window.FDE_PROGRESS_PAGE._test.aiState;
  assert.equal(st({ usd: 0.85, limit: 1, n: 1, paused: null }).word, "Near your limit");
  const paused = st({ usd: 1, limit: 1, n: 1, paused: { reason: "daily_cap" } });
  assert.equal(paused.word, "Paused");
  assert.equal(paused.tone, "off");
  assert.match(paused.note, /resets at midnight Eastern, and your trainer can lift it/);
  const off = await render({ identity: SIGNED, reply: (u) => (u.endsWith("/me/report") ? { status: 404, body: {} } : { status: 200, body: ai({ metered: false }) }) });
  assert.equal(off.doc.getElementById("pg-ai-state").textContent, "Not available");
  assert.equal(off.doc.getElementById("pg-ai-meter").hidden, true, "not metered: nothing made up");
  assert.doesNotMatch(off.doc.getElementById("pg-ai-note").textContent, /\$|\d/);
});

test("AC-PROG-13: Certification names the picked cloud's cert as the certifications page does, and Change cloud opens the picker", async () => {
  const certs = read("certifications.html");
  const page = { window: {} }; page.window.window = page.window; page.window.document = { getElementById: () => null };
  vm.runInNewContext(read("progress.js"), page.window);
  const CERT = page.window.FDE_PROGRESS_PAGE._test.CERT;
  for (const k of ["aws", "gcp"]) assert.ok(certs.includes("<h3>" + CERT[k] + "</h3>"), k + " cert name matches certifications.html");
  const both = (cloud) => (u) => (u.endsWith("/me/report") ? { status: 404, body: {} } : { status: 200, body: routeBody({ cloud }) });
  const g = await render({ identity: SIGNED, reply: both("gcp") });
  assert.equal(g.doc.getElementById("pg-cloud").textContent, "Google Cloud");
  assert.equal(g.doc.getElementById("pg-certname").textContent, "Google Cloud Professional Agentic Architect");
  assert.equal(g.doc.getElementById("pg-cloud-btn").textContent, "Change cloud");
  g.doc.getElementById("pg-cloud-btn").dispatch("click");
  assert.deepEqual(g.opened, ["cloud"]);
  assert.doesNotMatch(g.doc.getElementById("pg-cert").textContent, /Practice questions/, "the site keeps no practice count");
  const none = await render({ identity: SIGNED, reply: both(null) });
  assert.equal(none.doc.getElementById("pg-cloud").textContent, "Not picked yet");
  assert.equal(none.doc.getElementById("pg-cloud-btn").textContent, "Pick your cloud");
});

// The backend's GET /me/progress (fde-backend PR 43, src/progress.js), as its shape is in that PR.
function routeBody(over) {
  const wk = (w, extra) => Object.assign({ week: w, client: { key: "juniper", name: "Juniper Vale" }, ask: { title: "Ask " + w }, pr: null,
    ai: { n: 0, usd: 0 }, tickets: { total: 0, done: 0, open: 0, byKind: { task: 0, requirement: 0, user_story: 0 } }, signoff: null }, extra || {});
  return Object.assign({ ok: true, week: 2, cloud: "aws", leads: true,
    weeks: [wk(1, { pr: { number: 3, title: "Week 1 delivery", state: "merged", url: "https://github.com/fde-program/AQ-x/pull/3", createdAt: "2026-12-11T20:00:00Z", mergedAt: "2026-12-12T01:00:00Z", readAt: null },
      ai: { n: 41, usd: 0.12 }, tickets: { total: 6, done: 4, open: 2, byKind: { task: 3, requirement: 1, user_story: 2 } } }), wk(2, { ai: { n: 9, usd: 0.02 } })],
    forks: [{ client: "juniper", repo: "fde-program/AQ-x", read: true, readable: true, reason: null, readAt: "2026-12-14T15:00:00Z" }],
    codex: { available: false, reason: "not_connected" },
    ai: { metered: true, today: { usd: 0.02, n: 9, byFeature: {} }, limit: 1, paused: null, trend: [] } }, over || {});
}
// The backend's GET /me/report (fde-backend draft PR 53, src/progress.js "/me/report").
function reportBody(over) {
  return { ok: true, report: Object.assign({ week: "2026-W50", generatedAt: "2026-12-11T23:30:00Z", focus: ["Retries and backoff"], actionItems: ["Add jitter to the retries."] }, over || {}) };
}
async function loadWith({ identity, reply, done }) {
  const calls = [];
  const win = { localStorage: store(identity ? { fde_identity: JSON.stringify(identity), fde_session: "SESSION-T" } : {}), FDE_OPEN_WEEKS: [1],
    FDE_RUN_URL: "https://run.example.test/", FDE_PROGRESS: { status: (d) => ((done || []).includes(d) ? "completed" : "none") },
    fetch: async (url, init) => { calls.push({ url, init }); const r = typeof reply === "function" ? reply(calls.length) : reply; return { ok: r.status === 200, status: r.status, json: async () => r.body }; } };
  win.window = win;
  vm.runInNewContext(read("progress-data.js"), win);
  return { data: await win.FDE_PROGRESS_DATA.load(), calls };
}

test("AC-PROG-7: signed in, the page asks GET /me/progress with the session and fills PR, tickets and AI from it", async () => {
  const { data, calls } = await loadWith({ identity: { code: "SYNTHETIC-CODE", name: "Avery Quinn" }, reply: { status: 200, body: routeBody() } });
  assert.equal(calls.length, 2, "GET /me/progress, then GET /me/report");
  assert.equal(calls[0].url, "https://run.example.test/me/progress");
  assert.equal(calls[1].url, "https://run.example.test/me/report");
  assert.equal(calls[0].init.headers.authorization, "Bearer SESSION-T");
  assert.equal(calls[0].init.method, undefined, "a plain GET with no body");
  assert.equal(data.live, true);
  assert.equal(data.week, 2, "the week comes from the backend");
  assert.equal(data.sections.pr.source, "real");
  assert.deepEqual([...data.sections.pr.weeks.slice(0, 3)], ["merged", "upcoming", "upcoming"], "this week's PR isn't due until Friday");
  assert.equal(data.sections.tickets.source, "real");
  assert.deepEqual({ ...data.sections.tickets.weeks[0] }, { sent: 6, signed: 4 });
  assert.equal(data.sections.ai.source, "real");
  assert.deepEqual([...data.sections.ai.weeks.slice(0, 3)], [41, 9, 0]);
  assert.deepEqual({ ...data.aiToday }, { source: "real", usd: 0.02, limit: 1, n: 9, paused: null });
  assert.deepEqual({ ...data.cloud }, { source: "real", value: "aws" });
  assert.equal(data.report, null, "this answer isn't a report");
});

test("AC-PROG-8: Codex stays marked not connected while codex.available is false; an empty record reads as zeros", async () => {
  const empty = routeBody({ week: 3, weeks: [1, 2, 3].map((w) => ({ week: w, client: { key: "juniper", name: "Juniper Vale" }, ask: null, pr: null, ai: { n: 0, usd: 0 }, tickets: { total: 0, done: 0, open: 0, byKind: {} }, signoff: null })) });
  const { data } = await loadWith({ identity: { code: "SYNTHETIC-CODE", name: "Avery Quinn" }, reply: { status: 200, body: empty } });
  assert.equal(data.sections.codex.source, "missing");
  assert.equal(data.sections.codex.notConnected, true);
  for (const k of ["pr", "tickets", "ai"]) assert.equal(data.sections[k].source, "real", k + " is theirs, with nothing in it yet");
  assert.deepEqual([...data.sections.ai.weeks], Array(10).fill(0));
  const page = { window: {} }; page.window.window = page.window; page.window.document = { getElementById: () => null };
  vm.runInNewContext(read("progress.js"), page.window);
  assert.deepEqual([...page.window.FDE_PROGRESS_PAGE._test.tiles(data)].slice(1, 3).map((t) => (t.value + " " + t.of).trim()), ["0 of 2 due", "None written yet"]);
  // No tile or column for Codex. Since Dec 9 (Charles: a Codex review button, one a day) the draft's Code review block
  // is in the page but hidden; next/codex-review.js shows it only when GET /me/codex-review answers
  // (tests/next-codex-review.test.cjs). Nothing else on the page names Codex.
  assert.deepEqual([...page.window.FDE_PROGRESS_PAGE._test.tiles(data).map((t) => t.key)], ["days", "pr", "tickets"]);
  const cx = body().match(/<!-- Draft "Code review"[^>]*-->\s*<section class="ld-blk" id="pg-codex"[^>]*hidden>[\s\S]*?<\/section>/);
  assert.ok(cx, "the Code review block starts hidden");
  assert.doesNotMatch(body().replace(cx[0], ""), /Codex|Code review/);
  // a past week with no PR reads as not opened
  const mapped = (await loadWith({ identity: { code: "SYNTHETIC-CODE" }, reply: { status: 200, body: routeBody({ week: 3, weeks: routeBody().weeks.concat([{ week: 3, pr: { state: "closed" }, ai: { n: 0 }, tickets: {} }]) }) } })).data;
  assert.deepEqual([...mapped.sections.pr.weeks.slice(0, 4)], ["merged", "missing", "closed", "upcoming"]);
});

test("AC-PROG-9: signed out there is no request; a failed or refused request leaves no made-up work and says so", async () => {
  const out = await loadWith({ reply: { status: 200, body: routeBody() } });
  assert.equal(out.calls.length, 0, "no request without a sign-in");
  const bad = await loadWith({ identity: { code: "SYNTHETIC-CODE" }, reply: { status: 500, body: { ok: false } } });
  assert.equal(bad.data.live, false);
  for (const k of ["pr", "codex", "tickets", "ai"]) { assert.equal(bad.data.sections[k].source, "missing", k); assert.equal(bad.data.sections[k].weeks, null, k); }
  const twice = await loadWith({ identity: { code: "SYNTHETIC-CODE" }, reply: (n) => (n === 1 ? { status: 401, body: { ok: false } } : { status: 200, body: routeBody() }) });
  assert.equal(twice.calls.length, 3, "one retry after a 401 with a fresh session, then the report once");
  assert.deepEqual(twice.calls.map((c) => c.url.replace("https://run.example.test", "")), ["/me/progress", "/me/progress", "/me/report"]);
  assert.equal(twice.data.live, true);
  const page = { window: {} }; page.window.window = page.window; page.window.document = { getElementById: () => null };
  vm.runInNewContext(read("progress.js"), page.window);
  assert.match(page.window.FDE_PROGRESS_PAGE._test.noteText({ ...bad.data, signedIn: true }), /couldn't be loaded just now/);
});

test("AC-PROG-14: the page uses the shared title and note, says the learner's day once, and keeps every fact", async () => {
  const both = (u) => (u.endsWith("/me/report") ? { status: 200, body: reportBody() } : { status: 200, body: routeBody() });
  const { doc } = await render({ identity: SIGNED, done: ["w01d1", "w01d2"], reply: both });
  const main = doc.getElementById("main"), text = main.textContent, css = read("progress.css");
  assert.ok(doc.getElementById("pg-head").classList.contains("is-work"), "the shared work-page title");
  assert.ok(doc.getElementById("pg-note").classList.contains("callout"), "the shared note");
  assert.equal(text.match(/Week 1, Day 3/g).length, 1, "the learner's day is said once");
  assert.doesNotMatch(text, / · /, "commas and lists, not middle dots");
  for (const own of [".tr-kicker", ".pg-wrap", "box-shadow", "border: 1px"]) assert.ok(!css.includes(own), own + " is gone: the blocks sit on the page");
  assert.doesNotMatch(css, /font-size: (0\.\d+rem|1[0-2]px)/, "no text under 13px");
  for (const fact of ["Days finished", "2 of 50", "Pull requests merged to main", "1 of 1 due", "Tickets done", "4 of 6", "AI help today", "$0.02 of $1.00",
    "Foundation AI Engineering", "Delivery and Handover", "Retries and backoff", "Add jitter to the retries.", "Merged", "midnight ET", "AWS Certified Generative AI Developer"]) {
    assert.ok(text.includes(fact), fact);
  }
});
