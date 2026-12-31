"use strict";
// A trainer far from Eastern time: here it is already Thursday when the meter's day is Wednesday.
process.env.TZ = "Pacific/Auckland";
// The Usage tab and the AI actions in the learner panel on the real page scripts; the service is a stub that keeps its
// own meter, so a write shows up in the next read. Names are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage, readRepo } = require("./support/page-model.cjs");

const RUN = ["trainer-ui.js", "trainer-leads.js", "trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "trainer-cohort.js", "trainer-desk.js"];
const SETUP = `window.URLSearchParams = function (q) { return new URL("https://desk.test/?" + String(q || "").replace(/^\\?/, "")).searchParams; };\n`;
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const TODAY = "2026-12-23", NOW = Date.parse(TODAY + "T17:00:00Z");
const DAYS = ["2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", TODAY];
const LIMIT = "/trainer/burn/limit", UNPAUSE = "/trainer/burn/unpause", END = "/trainer/gateway/revoke", GRANT = "/trainer/attempts/grant";
const BURN = "/trainer/burn", KEY = "/trainer/gateway", TRIES = "/trainer/attempts", OVER = "/trainer/overview";
const HIST = "/trainer/burn/history";
const SITE = { date: TODAY, usd: 2.31, n: 210, ceiling: 10, byFeature: { "learner-gateway": { usd: 0.62 }, "trainer-gateway": { usd: 0.08 } }, budgets: { learnerApps: 5, trainerKeys: 5 } };
const COHORTS = [{ slug: "C-A", label: "Cohort A", start: "2026-12-07", holidays: [] }, { slug: "C-B", label: "Cohort B", start: "2026-12-07", holidays: [] }];
const PAUSED = { reason: "daily_cap", at: TODAY + "T15:00:00Z" };
// week: lesson dollars for each of the seven days, today last. asks: requests a day, 10 a day unless it matters.
function one(n, name, week, { app, asks = [10, 10, 10, 10, 10, 10, 10], tries = 0, ...more } = {}) {
  const by = app ? { "learner-gateway": app } : {};
  return { id: id(n), name, cohort: "C-A", limit: 1, paused: null, uncapped: false, today: { usd: week[6], n: asks[6], byFeature: by, flags: { injection: tries } }, trend: DAYS.map((date, i) => ({ date, usd: week[i], n: asks[i], byFeature: i === 6 ? by : {} })), ...more };
}
const flat = (v) => [v, v, v, v, v, v, v];
const PEOPLE = [
  one(1, "Avery Example", flat(0.5), { app: { usd: 0.31, n: 42, req: 42, peak: 6 } }),
  one(2, "Blake Example", flat(0.88), { app: { usd: 0.0004, n: 15, req: 18, peak: 4 } }),
  one(3, "Casey Example", flat(1), { paused: PAUSED }),
  one(4, "Drew Example", flat(0), { limit: 0 }),
  one(5, "Emery Example", flat(0.2), { uncapped: true, limit: null, asks: flat(400) }),
  one(6, "Harper Example", flat(0.1), { tries: 2 }),
];
// One set of made-up days for the tests that need a service with the history route.
const RECORD = (over = {}) => {
  const days = [];
  for (let d = 1; d <= 23; d++) days.push({ date: `2026-12-${String(d).padStart(2, "0")}`, platform: { usd: 2, n: 4 }, apps: { usd: 1, n: 2 } });
  return { since: "2026-12-01", days, site: days.map((d) => ({ ...d, platform: { usd: 3, n: 5 } })), limits: { day: { platform: 10, apps: 6 }, month: { platform: 200, apps: 500 } }, ...over };
};
const drop = () => { throw new Error("dropped"); };
const refuse = (status, error) => () => ({ status, body: { ok: false, error } });
function gate() { let free; const until = new Promise((r) => { free = r; }); return { until, free }; }

/* The service change this screen waits for: a limit per budget, in dollars, that an owner may raise, for today or
   until they change it. `soon` makes the stub answer that way; without it the stub is today's live service. */
const LIMS = (platform = 1, apps = 5, when = null) => ({ platform: { usd: platform, base: 1, for: when }, apps: { usd: apps, base: 5, for: when } });
async function open({ people = PEOPLE, owner = true, metered = true, over = {}, tab = true, cohorts = COHORTS, now = NOW, history = null, soon = false, lims = null } = {}) {
  const live = { over, history, soon, people: structuredClone(people), keys: { [id(1)]: "on", [id(6)]: "ended" }, extra: 0, asked: [] };
  if (soon) live.people.forEach((l) => { l.limits = l.limits || LIMS(l.limit == null ? null : l.limit); });
  if (soon && lims) live.people.find((l) => l.id === id(1)).limits = lims;
  const who = (n) => live.people.find((l) => l.id === n);
  const kinds = () => [{ kind: "iv", used: 2, allowed: 3 + live.extra, extra: live.extra, left: 1 + live.extra, canAdd: true }, { kind: "sd", used: 1, allowed: 3, extra: 0, left: 2, canAdd: true }];
  // What the service does when a request reaches it, whether or not its answer makes it back.
  live.does = {
    [LIMIT](b) {
      const l = who(b.id);
      if (!live.soon) { l.limit = b.usd === null ? 1 : b.usd; return { ok: true, ...(b.usd === null ? {} : { limit: b.usd }) }; }
      for (const k of ["platform", "apps"]) {
        if (b[k] === undefined) continue;
        const bound = k === "platform" ? SITE.ceiling : SITE.budgets.learnerApps;
        if (b[k] !== null && b[k] > bound) return { status: 400, body: { ok: false, error: "above_site_limit", max: bound } };
        if (b[k] !== null && !owner && b[k] > l.limits[k].base) return { status: 403, body: { ok: false, error: "owner_only_raise", base: l.limits[k].base } };
        const was = b[k] === null ? l.limits[k].base : b[k];
        l.limits[k] = { ...l.limits[k], usd: was + (l.limits[k].allowance || 0), for: b[k] === null ? null : b["for"] };
      }
      if (b.platform !== undefined) l.limit = l.limits.platform.usd;
      return { ok: true, limit: l.limit, limits: l.limits, stopped: { platform: false, apps: false } };
    },
    [UNPAUSE](b) { who(b.id).paused = null; return { ok: true }; },
    [END](b) { live.keys[b.id] = "ended"; return { ok: true, active: false }; },
    [GRANT]() { live.extra += 1; return { ok: true, kinds: kinds() }; },
  };
  const rows = (co) => live.people.filter((l) => !co || l.cohort === co);
  const page = await openPage("next/trainer.html", {
    run: RUN, identity: { id: id(9), role: "trainer", name: "Trainer One" }, now,
    files: { "trainer-ui.js": SETUP + fs.readFileSync(path.join(__dirname, "../assets/js/trainer-ui.js"), "utf8") },
    async answer(route, init) {
      const at = route.split("?")[0], body = init.body ? JSON.parse(init.body) : null, co = (/cohort=([^&]+)/.exec(route) || [])[1], who1 = (/id=([^&]+)/.exec(route) || [])[1];
      if (live.over[at]) { const own = await live.over[at](body, route); if (own) return own; }
      if (live.does[at] && body) return live.does[at](body);
      // Today's service has no history route at all. A test that wants one hands over what it answers.
      if (at === HIST) return live.history ? { ok: true, ...live.history(route) } : { status: 404, body: { ok: false } };
      return structuredClone({ ok: true, ...({
        "/trainer/cohorts": { cohorts }, "/auth/list": { you: { id: id(9), owner, cohorts: ["C-A", "C-B"] }, logins: live.people.map((l) => ({ id: l.id, name: l.name, role: "learner", cohort: l.cohort })), revoked: [] },
        [OVER]: { today: TODAY, cohort: co, learners: rows(co).map((l) => ({ id: l.id, name: l.name, role: "learner", cohort: l.cohort, lastActive: TODAY, furthestDay: 13, daysCompleted: 13, daysOpened: [], dayPct: {} })), counts: {} },
        [BURN]: { metered, cohort: co || "__all", site: owner && metered ? SITE : null, learners: metered ? rows(co) : [], events: [], ...(soon ? { canRaise: owner } : {}) },
        [KEY]: { active: live.keys[who1] === "on", expiresAt: "2026-12-24T17:00:00Z", endedByTrainer: live.keys[who1] === "ended" },
        [TRIES]: { date: TODAY, kinds: kinds() },
        "/trainer/learner/progress": { week: 3, weeks: [], ai: { metered: true, today: (who(who1) || {}).today, limit: (who(who1) || {}).limit, paused: (who(who1) || {}).paused, trend: [] } },
        "/trainer/hidden": { hidden: [] }, "/trainer/ticket-counts": { learners: [] }, "/trainer/final-prs": { week: 3, learners: [] },
        "/trainer/leads/scope-changes": { changes: [] }, "/trainer/leads/escalations": { escalations: [] }, "/trainer/notifications/markers": { markers: [] },
        "/trainer/leads/learner": { learner: { cohort: "C-A" }, paused: false, messageCounts: [], flags: [], signoffs: [], notes: [], items: [], escalations: [], scopeChanges: [] },
      }[at] || {}) });
    },
  });
  for (const box of ["confirm", "prompt", "alert"]) page.window[box] = (t) => { live.asked.push(t); return null; };
  page.live = live;
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.settleAll = async () => { for (let i = 0; i < 40; i++) await page.settle(); };
  await page.settleAll();
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden);
  page.say = (q) => words(page.$(q));
  page.click = async (q, more = {}) => { const n = typeof q === "string" ? page.$(q) : q; assert.ok(page.shown(n) && !n.disabled, q + " is there to press"); n.focus(); n.dispatch("click", more); await page.settleAll(); };
  page.key = async (key, more = {}) => { let stopped = false; page.doc.activeElement.dispatch("keydown", { key, preventDefault() { stopped = true; }, ...more }); await page.settleAll(); return stopped; };
  page.type = (value) => { page.$("#us-lim").value = value; };
  page.fill = (k, value) => { const n = page.$(`[data-us-lim="${k}"]`); n.value = value; n.dispatch("input", { target: n }); };
  page.at = (q, why) => assert.ok(!!page.$(q) && page.doc.activeElement === page.$(q), why || "focus is on " + q);
  page.row = (n) => `[data-us-row="${id(n)}"]`;
  page.cell = (n, i) => words(page.$(page.row(n)).querySelectorAll("th, td")[i]);
  page.opener = (what, n) => `#ai-card [data-ai-${what}="${id(n)}"]`;
  page.ask = (what, n) => page.click(page.opener(what, n));
  page.top = () => Object.fromEntries(page.$$("#ai-top dl > div").map((d) => [words(d.querySelector("dt")), words(d.querySelector("dd"))]));
  page.names = () => page.$$("#ai-card .rname").map(words);
  page.sent = () => page.requests.filter((r) => r.init.method === "POST").map((r) => [new URL(r.url).pathname, JSON.parse(r.init.body)]).filter(([p]) => p in live.does);
  page.reads = (at) => page.requests.filter((r) => new URL(r.url).pathname === at && r.init.method !== "POST").length;
  page.pick = async (slug) => { const s = page.$("#dk-tools select"); s.value = slug; s.dispatch("change", { target: s }); await page.settleAll(); };
  page.draw = (width) => { page.$$(".ai-chart").forEach((b) => { b.clientWidth = width; }); page.window.FDETrainerAI.drawChart(); };
  page.svg = (kind) => page.$("#aic-" + kind + " svg");
  page.lines = (kind) => page.$$("#aic-" + kind + " svg .lbl").map(words);
  page.marks = () => { page.draw(900); return page.$$("#ai-chart .limt").map(words); };
  page.now = () => page.$$("#ai-top .mk-now").map(words);
  page.big = () => page.$$("#ai-chart .mk-big").map(words);
  page.caps = () => page.$$("#ai-chart .mk-cap").map(words);
  page.span = (word) => page.click(`#ai-top [data-cost-span="${word}"]`);
  page.panel = async (n) => { await page.click(`#ai-card [data-open="${id(n)}"]`); await page.click("#dk-tb-practice"); };
  if (tab) await page.click("#tab-ai");
  return page;
}
const GO = '[data-us="go"]', NO = '[data-us="no"]', TRY = '[data-try-add="iv"]';
const only = (n) => PEOPLE.slice(0, n);

test("AC-USAGE-TOP: the meter's day, who is paused, and each budget's own total", async () => {
  const page = await open();
  assert.equal(page.say("#ai-top h2"), "Wednesday, Dec 23", "Eastern, though it is Thursday where this trainer sits");
  assert.deepEqual(page.now(), ["1 paused now", "1 near their daily limit"]);
  assert.deepEqual(page.big(), ["$2.68 today", "$0.31 today"], "Platform and Their apps, never one number for both");
  const status = page.$$("#ai-card tbody tr").map((r) => words(r.querySelectorAll("td")[2]));
  assert.deepEqual(["Paused at limit", "Near limit", "AI off"].map((w) => status.filter((s) => s === w).length), [1, 1, 1], "a limit of 0 is off, not paused");
});

test("AC-USAGE-TOP: the numbers follow the cohort in the bar", async () => {
  const page = await open({ people: [...only(2), one(7, "Parker Example", flat(0.4), { cohort: "C-B" })] });
  assert.equal(page.big()[0], "$1.38 today");
  await page.pick("C-B");
  assert.deepEqual(page.names(), ["Parker Example"]);
  assert.equal(page.big()[0], "$0.40 today");
  await page.pick("__all");
  assert.equal(page.big()[0], "$1.78 today");
});

test("AC-USAGE-TOP: bones, never a zero, before the read lands", async () => {
  const g = gate(), page = await open({ over: { [BURN]: async () => { await g.until; } } });
  assert.equal(page.say("#ai-top h2"), "Wednesday, Dec 23");
  assert.ok(page.$("#ai-top .mk-now .bone") && page.$("#ai-card .bone"));
  for (const q of ["#ai-top", "#ai-chart", "#ai-card"]) assert.doesNotMatch(page.say(q), /\$|\b0\b/, q);
  g.free();
  await page.settleAll();
  assert.deepEqual(page.now(), ["1 paused now", "1 near their daily limit"]);
});

test("AC-USAGE-COST: one line graph each, the picked cohort in its own colour, and the limit marked", async () => {
  const page = await open();
  page.draw(900);
  assert.deepEqual(page.$$("#ai-chart h3").map(words), ["Platform", "Their apps"]);
  assert.deepEqual(page.$$("#ai-chart .mk-src").map(words), ["The site’s own AI, on the Anthropic key", "The apps learners build, on the Bedrock key"]);
  assert.deepEqual(page.marks(), ["Limit $10 a day", "Limit $5 a day"], "each budget against its own limit");
  const line = (k) => page.$(`#aic-${k} svg .ln`).getAttribute("points").split(" ").map((p) => +p.split(",")[1]);
  assert.equal(new Set(line("platform")).size, 1, "a flat week of lessons draws flat");
  assert.notEqual(page.$("#aic-platform svg .dot").getAttribute("fill"), page.$("#aic-apps svg .dot").getAttribute("fill"));
  assert.equal(page.$$("#ai-chart .ai-chart").length, 2, "two graphs, never a third that adds them");
});

test("AC-USAGE-COST: the whole site is the owner's gray line and caption; other trainers see neither", async () => {
  const page = await open();
  assert.deepEqual(page.caps(), [
    "Whole site: $2.31 of $10.",
    "Whole site: $0.62 of $5. Trainers’ own keys: $0.08 of $5, their own budget.",
  ]);
  page.draw(900);
  assert.deepEqual(page.lines("platform"), [], "today's service keeps no site history, so there is no gray line");
  const plain = await open({ owner: false });
  assert.deepEqual(plain.caps(), [], "a trainer who isn't an owner is told nothing about the whole site");
  assert.deepEqual(plain.marks(), [], "and no limit they can't be told");
});

test("AC-USAGE-COST: Daily, Weekly and Monthly in that order; without the record the last two say so", async () => {
  const page = await open();
  assert.deepEqual(page.$$("#ai-top [data-cost-span]").map(words), ["Daily", "Weekly", "Monthly"]);
  assert.equal(page.$("#ai-top [data-cost-span=\"day\"]").getAttribute("aria-pressed"), "true");
  await page.span("week");
  assert.equal(page.say("#ai-top h2"), "Week of Dec 21");
  assert.match(page.say("#aic-draw"), /^Full weeks and months aren’t saved yet, so only the daily view has numbers\.$/);
  await page.span("month");
  assert.equal(page.say("#ai-top h2"), "December");
  await page.span("day");
  assert.deepEqual(page.big(), ["$2.68 today", "$0.31 today"], "Daily still comes from the seven-day trend");
  assert.equal(page.reads(HIST), 1, "a service without the route is asked once, never again");
});

test("AC-USAGE-COST: with the record, Weekly's mark is a guide and Monthly runs up toward the month's limit", async () => {
  const page = await open({ history: () => RECORD() });
  await page.span("week");
  assert.deepEqual(page.marks(), ["$46, a week of $200", "$115, a week of $500"]);
  page.marks().forEach((t) => assert.doesNotMatch(t, /limit/i, "there is no weekly limit, so the mark never claims one"));
  assert.equal(page.big()[0], "$6.68 this week", "Dec 21 to 23");
  await page.span("month");
  assert.deepEqual(page.marks(), ["Limit $200 a month", "Limit $500 a month"]);
  assert.equal(page.big()[0], "$46.68 this month");
  assert.match(page.caps()[0], /^Whole site: \$68\.31 of \$200\. About \$92 by Dec 31 at this pace\.$/);
  page.draw(900);
  assert.deepEqual(page.lines("platform").sort(), ["Cohort A", "Whole site"], "the cohort in colour, the whole site in gray");
});

test("AC-USAGE-COST: the earlier arrow walks back where there is a record, and never past the meter's own day", async () => {
  const bare = await open();
  assert.ok(bare.$("#ai-top [data-cost-go=\"-1\"]").disabled, "nothing earlier is saved, so there is nowhere to go");
  assert.ok(bare.$("#ai-top [data-cost-go=\"1\"]").disabled, "there is no day after today");
  const page = await open({ history: () => RECORD() });
  await page.click("#ai-top [data-cost-go=\"-1\"]");
  assert.equal(page.say("#ai-top h2"), "Tuesday, Dec 22");
  page.draw(900);
  assert.deepEqual(page.$$("#aic-platform svg .ax").map(words).slice(-1), ["Tue"], "an earlier day is named, never called Today");
  await page.click("#ai-top [data-cost-go=\"1\"]");
  assert.equal(page.say("#ai-top h2"), "Wednesday, Dec 23");
  assert.ok(page.$("#ai-top [data-cost-go=\"1\"]").disabled);
});

test("AC-USAGE-COST: every grid label is the exact value of its line", async () => {
  for (const [spend, want] of [[1.25, ["$0", "$5", "$10", "$15"]], [0, ["$0", "$5", "$10", "$15"]]]) {
    const page = await open({ people: [one(1, "Avery Example", flat(spend))] });
    page.draw(900);
    assert.deepEqual(page.$$("#aic-platform svg .ax").map(words).filter((t) => t.startsWith("$")), want, "the grid keeps a step of room above the limit, so its words are never cut");
    assert.equal(page.$$("#aic-platform svg .ax").map(words).at(-1), "Today");
  }
  const plain = await open({ owner: false, people: [one(1, "Avery Example", flat(1.25))] });
  plain.draw(900);
  assert.deepEqual(plain.$$("#aic-platform svg .ax").map(words).filter((t) => t.startsWith("$")), ["$0", "$0.50", "$1.00", "$1.50"], "with no limit to mark, the lines set it");
});

test("AC-USAGE-COST: arrow keys read each point aloud, and the numbers behind the cards open", async () => {
  const page = await open();
  page.draw(900);
  const box = page.$("#aic-platform");
  box.focus(); box.dispatch("focus");
  await page.key("ArrowLeft");
  assert.match(page.say("#aic-platform ~ .ai-say"), /^Platform, Tue\. \$2\.68\.$/);
  await page.key("ArrowRight");
  assert.match(page.say("#aic-platform ~ .ai-say"), /^Platform, Today\./);
  await page.click("#ai-chart [data-cost-tbl]");
  assert.deepEqual(page.$$("#aic-tbl tbody th").map(words), ["Platform", "Their apps"]);
  assert.equal(words(page.$("#aic-tbl thead").querySelectorAll("th").at(-1)), "Today");
});

test("AC-USAGE-COST: requests instead of spend drops the dollar marks and the whole-site caption", async () => {
  const page = await open();
  await page.click("#ai-chart [data-cost-metric]");
  assert.deepEqual(page.marks(), []);
  assert.deepEqual(page.caps(), []);
  assert.deepEqual(page.big(), ["450 today", "57 today"]);
  await page.click("#ai-chart [data-cost-metric]");
  assert.deepEqual(page.big(), ["$2.68 today", "$0.31 today"]);
});

test("AC-USAGE-TABLE: paused first, then near their limit, then by name, with everything each row knows", async () => {
  const page = await open();
  assert.deepEqual(page.names(), ["Casey Example", "Blake Example", "Avery Example", "Drew Example", "Emery Example", "Harper Example"]);
  assert.deepEqual([1, 2, 3, 4, 5].map((i) => page.cell(1, i)), ["$0.50 of $1.0010 requests", "$0.3142 requests, busiest minute 6", "On", "Works until Fri", "0"]);
  assert.equal(page.cell(2, 2), "under $0.00118 requests, 15 answered, busiest minute 4");
  assert.equal(page.cell(3, 2), "Not today");
  assert.deepEqual([3, 4, 5].map((n) => page.cell(n, 3)), ["Paused at limit", "AI off", "No limit"]);
  assert.deepEqual([page.cell(6, 4), page.cell(6, 5)], ["Ended by a trainer", "2 injection tries"]);
  assert.ok(!page.$(page.opener("limit", 3)) && !page.$(page.opener("endkey", 6)), "only what can be done now");
});

test("AC-USAGE-TABLE: the cohort shows under each name only when several are listed", async () => {
  const page = await open({ people: [...only(1), one(7, "Parker Example", flat(0.4), { cohort: "C-B" })] });
  assert.equal(page.cell(1, 0), "Avery Example");
  await page.pick("__all");
  assert.deepEqual([page.cell(1, 0), page.cell(7, 0)], ["Avery ExampleC-A", "Parker ExampleC-B"]);
});

test("AC-USAGE-TABLE: a key read that lands late changes its own cell, not the amount being typed or the focus", async () => {
  const g = gate(), page = await open({ over: { [KEY]: async () => { await g.until; } } });
  await page.ask("limit", 1);
  page.type("0.7");
  const box = page.$("#us-lim"), other = page.$(page.row(2)).querySelector("td");
  g.free();
  await page.settleAll();
  assert.equal(page.cell(1, 4), "Works until Fri");
  assert.ok(page.$("#us-lim") === box && box.value === "0.7" && page.doc.activeElement === box);
  assert.ok(page.$(page.row(2)).querySelector("td") === other, "the other cells are the same nodes");
});

test("AC-USAGE-TABLE: rows keep their places while someone is working in one, and sort again after", async () => {
  const page = await open();
  await page.ask("limit", 6);
  page.live.people[0].paused = PAUSED;
  await page.window.FDETrainerAI.load(true);
  await page.settleAll();
  assert.equal(page.cell(1, 3), "Paused at limit");
  assert.equal(page.names()[2], "Avery Example", "still where it was");
  page.at("#us-lim");
  await page.click(NO);
  page.$("#tab-ai").focus();
  page.window.FDETrainerAI.renderRoster();
  assert.deepEqual(page.names().slice(0, 3), ["Avery Example", "Casey Example", "Blake Example"]);
});

test("AC-USAGE-LIMIT: asks in the row from their limit, and sends the amount that was typed", async () => {
  const page = await open();
  await page.ask("limit", 1);
  assert.equal(page.say("#us-q"), "Daily AI limit for Avery Example, in dollars. 0 turns their AI off.");
  assert.ok(page.$(page.row(1)).contains(page.$(".us-ask")));
  assert.equal(page.$("#us-lim").value, "1.00");
  page.at("#us-lim");
  assert.equal(page.$(page.opener("limit", 1)).getAttribute("aria-expanded"), "true");
  assert.deepEqual(page.sent(), []);
  page.type("0.6");
  await page.click(GO);
  assert.deepEqual(page.sent(), [[LIMIT, { id: id(1), usd: 0.6 }]]);
  assert.match(page.say(page.row(1)), /Saved\. Avery Example’s limit is \$0\.60 a day\./);
  assert.match(page.cell(1, 1), /^\$0\.50 of \$0\.60/);
  assert.deepEqual(page.now()[1], "2 near their daily limit", "$0.50 of $0.60 is near it");
  page.at(page.opener("limit", 1), "back on the button that opened it");
  assert.deepEqual(page.live.asked, [], "no browser box");
});

test("AC-USAGE-LIMIT: going back to the default is its own button, and an empty field sends nothing", async () => {
  const page = await open();
  await page.ask("limit", 4);
  for (const v of ["", "ten", "-1", "0.001"]) {
    page.type(v);
    await page.click(GO);
    assert.match(page.say(page.row(4)), /Enter a dollar amount like 0\.50, or press Use the default\./, JSON.stringify(v));
    page.at("#us-lim");
  }
  assert.deepEqual(page.sent(), []);
  await page.click('[data-us="default"]');
  assert.deepEqual(page.sent(), [[LIMIT, { id: id(4), usd: null }]]);
  assert.match(page.say(page.row(4)), /back on the default limit/);
  assert.equal(page.cell(4, 3), "On");
});

test("AC-USAGE-LIMIT: 0 turns their AI off, and that is not counted as paused", async () => {
  const page = await open();
  await page.ask("limit", 1);
  page.type("0");
  await page.click(GO);
  assert.equal(page.cell(1, 3), "AI off");
  assert.deepEqual(page.now()[0], "1 paused now");
});

test("AC-USAGE-LIMIT: Cancel and Escape send nothing and go back to the button; one question at a time", async () => {
  const page = await open();
  await page.ask("limit", 1);
  await page.click(NO);
  page.at(page.opener("limit", 1));
  await page.ask("limit", 1);
  assert.ok(await page.key("Escape"), "the key is used up here");
  page.at(page.opener("limit", 1));
  await page.ask("limit", 1);
  await page.ask("endkey", 1);
  await page.ask("unpause", 3);
  assert.equal(page.$$(".us-ask").length, 1);
  assert.match(page.say("#us-q"), /^Unpause Casey/);
  assert.equal(page.$(page.opener("limit", 1)).getAttribute("aria-expanded"), "false");
  assert.deepEqual(page.sent(), []);
});

test("AC-USAGE-LIMIT: Enter saves once; held, pressed twice or double-clicked it is still sent once", async () => {
  const g = gate(), page = await open({ over: { [LIMIT]: async () => { await g.until; } } });
  await page.ask("limit", 1);
  page.type("0.6");
  await page.key("Enter", { repeat: true });
  assert.deepEqual(page.sent(), [], "a key still held from the button does nothing");
  await page.key("Enter");
  await page.key("Enter");
  page.$(GO).dispatch("click");
  page.$(GO).dispatch("click", { detail: 2 });
  await page.key("Escape");
  assert.ok(page.$(".us-ask"), "it stays while it saves");
  assert.equal(page.say(GO), "Saving…");
  assert.ok(page.$(page.opener("limit", 1)).disabled);
  g.free();
  await page.settleAll();
  assert.equal(page.sent().length, 1);
  assert.ok(!page.$(".us-ask"));
});

test("AC-USAGE-UNPAUSE: says what it gives before it sends, then the row and the count follow", async () => {
  const page = await open();
  await page.ask("unpause", 3);
  assert.equal(page.say("#us-q"), "Unpause Casey Example’s AI? Over their daily limit, this gives them one more day’s allowance today.");
  page.at(NO, "on the safe answer");
  assert.deepEqual(page.sent(), []);
  await page.click(GO);
  assert.deepEqual(page.sent(), [[UNPAUSE, { id: id(3) }]]);
  assert.match(page.say(page.row(3)), /Unpaused\. Their AI tools work again\./);
  assert.deepEqual(page.now()[0], "0 paused now");
  page.at(page.opener("limit", 3), "on what took the button's place");
});

test("AC-USAGE-UNPAUSE: a yes from the service shows in the row even when the next read fails", async () => {
  const page = await open();
  page.live.over[BURN] = refuse(500, "");
  await page.ask("unpause", 3);
  await page.click(GO);
  assert.match(page.say(page.row(3)), /Unpaused\. Their AI tools work again\./);
  assert.ok(!page.$(page.opener("unpause", 3)) && page.cell(3, 3) !== "Paused at limit");
  assert.deepEqual(page.now()[0], "0 paused now");
});

test("AC-USAGE-UNPAUSE: a double-click opens the question and never answers it", async () => {
  const page = await open();
  const b = page.$(page.opener("unpause", 3));
  b.dispatch("click", { detail: 1 });
  b.dispatch("click", { detail: 2 });
  await page.settleAll();
  assert.ok(page.$(".us-ask"));
  page.$(GO).dispatch("click", { detail: 2 });
  await page.settleAll();
  assert.deepEqual(page.sent(), []);
});

test("AC-USAGE-KEY: End key is there for a live key only, asks, then says it ended", async () => {
  const page = await open();
  assert.deepEqual(page.$$("#ai-card [data-ai-endkey]").map((b) => b.getAttribute("data-ai-endkey")), [id(1)]);
  await page.ask("endkey", 1);
  assert.equal(page.say("#us-q"), "End Avery Example’s model key now? Their apps stop working until they make a new key, which doesn’t count as a rotation.");
  await page.click(GO);
  assert.deepEqual(page.sent(), [[END, { id: id(1) }]]);
  assert.match(page.say(page.row(1)), /Ended\. Avery Example can make a new key/);
  assert.equal(page.cell(1, 4), "Ended by a trainer");
  page.at(page.opener("limit", 1));
});

test("AC-USAGE-TRY: a try with no answer is not sent again until the risk is named and pressed", async () => {
  const page = await open({ over: { [GRANT]: drop } });
  await page.panel(1);
  await page.click(TRY);
  assert.match(page.say("#dk-tries-msg"), /couldn’t be confirmed\. AI interview reads 2 of 3 used, 1 left now\. Check it/);
  await page.click(TRY);
  assert.equal(page.sent().length, 1, "the press asks first");
  assert.match(page.say("#dk-tries .us-ask"), /Add another AI interview try for Avery Example\? If the first one went through, this adds a second\./);
  page.live.over = {};
  await page.click(GO);
  assert.equal(page.sent().length, 2);
  assert.match(page.say("#dk-tries-msg"), /^Added\. Avery Example has 2 AI interview tries left today\./);
});

test("AC-USAGE-TRY: pressed again and again while it sends, one try is added", async () => {
  const g = gate(), page = await open({ over: { [GRANT]: async () => { await g.until; } } });
  await page.panel(1);
  const b = page.$(TRY);
  b.dispatch("click");
  b.dispatch("click");
  await page.settleAll();
  page.$(TRY).dispatch("click");
  g.free();
  await page.settleAll();
  assert.equal(page.sent().length, 1);
  assert.match(page.say("#dk-tries-msg"), /2 AI interview tries left/);
});

test("AC-USAGE-TRY: a try that went through without its answer is found in the next read", async () => {
  const page = await open();
  page.live.over[GRANT] = (b) => { page.live.does[GRANT](b); drop(); };
  await page.panel(1);
  await page.click(TRY);
  assert.match(page.say("#dk-tries-msg"), /couldn’t be confirmed at first\. AI interview reads 2 of 4 used \(1 added\), 2 left now\./);
  page.live.over = {};
  await page.click(TRY);
  assert.equal(page.sent().length, 2, "nothing is in doubt, so a new press is a new try");
});

test("AC-USAGE-TRY: the panel's Set limit and Unpause ask in the panel, and Escape leaves the panel open", async () => {
  const page = await open();
  await page.panel(3);
  await page.click("#dk-ai [data-ai-unpause]");
  assert.match(page.say("#dk-ai .us-ask"), /one more day’s allowance today/);
  assert.ok(await page.key("Escape"));
  assert.ok(page.$("#dk-learner").open);
  page.at("#dk-ai [data-ai-unpause]");
  await page.click("#dk-ai [data-ai-unpause]");
  await page.click(GO);
  assert.deepEqual(page.sent(), [[UNPAUSE, { id: id(3) }]]);
  assert.equal(page.say("#dk-ai-msg"), "Unpaused. Their AI tools work again.");
  assert.equal(page.cell(3, 3), "Near limit", "and the table behind it knows");
});

test("AC-USAGE-UNSURE: a 4xx says nothing changed and why, and the question stays", async () => {
  for (const [status, error, why] of [[403, "owner_only_over_limit", /only the program owner can unpause them\. Nothing changed\./], [403, "", /only change learners in cohorts you train\. Nothing changed\./], [401, "", /session has expired\. Sign in again\. Nothing changed\./], [429, "", /They weren’t unpaused\. The service refused it \(error 429\)\. Nothing changed\./]]) {
    const page = await open({ over: { [UNPAUSE]: refuse(status, error) } });
    await page.ask("unpause", 3);
    const reads = page.reads(BURN);
    await page.click(GO);
    assert.match(page.say(page.row(3)), why);
    assert.equal(page.say("#us-q").includes("again"), false);
    assert.equal(page.reads(BURN), reads, "nothing to check");
  }
});

test("AC-USAGE-UNSURE: a drop or a 5xx is read again, never called a failure, and a repeat names its risk", async () => {
  for (const [what, n, at, risk, shows] of [["unpause", 3, UNPAUSE, /second extra day’s allowance/, /Casey Example still shows as paused\./], ["endkey", 1, END, /this ends any new key/, /Their key still works\./]]) for (const answer of [drop, refuse(502, "")]) {
    const page = await open({ over: { [at]: answer } });
    await page.ask(what, n);
    await page.click(GO);
    const said = page.say(page.row(n) + " .us-said");
    assert.match(said, /^This couldn’t be confirmed\./);
    assert.match(said, shows);
    assert.doesNotMatch(said, /Nothing changed|weren’t|didn’t/);
    assert.equal(page.sent().length, 1);
    assert.match(page.say("#us-q"), risk);
    assert.match(page.say(GO), /again anyway$/);
    await page.click(NO);
    await page.ask(what, n);
    assert.match(page.say("#us-q"), risk, "still, after closing and asking again");
    assert.equal(page.sent().length, 1);
    await page.click(GO);
    assert.equal(page.sent().length, 2, "a press that names the risk is the only repeat");
  }
});

test("AC-USAGE-UNSURE: an unpause that went through is found by the read, with nothing left to repeat", async () => {
  const page = await open();
  page.live.over[UNPAUSE] = (b) => { page.live.does[UNPAUSE](b); drop(); };
  await page.ask("unpause", 3);
  await page.click(GO);
  assert.match(page.say(page.row(3)), /couldn’t be confirmed at first\. Casey Example isn’t paused now\./);
  assert.ok(!page.$(".us-ask") && !page.$(page.opener("unpause", 3)));
  assert.deepEqual(page.now()[0], "0 paused now");
});

test("AC-USAGE-UNSURE: when the read fails too, it says neither could be read, and the doubt outlives a new pick", async () => {
  const page = await open({ people: [...PEOPLE, one(7, "Parker Example", flat(0.4), { cohort: "C-B" })], over: { [UNPAUSE]: drop } });
  await page.ask("unpause", 3);
  page.live.over[BURN] = refuse(500, "");
  await page.click(GO);
  assert.match(page.say(page.row(3)), /couldn’t be confirmed, and whether they’re paused couldn’t be read\. Check it/);
  page.live.over = {};
  await page.pick("C-B");
  await page.pick("C-A");
  await page.ask("unpause", 3);
  assert.match(page.say("#us-q"), /second extra day’s allowance/);
  assert.equal(page.sent().length, 1);
});

test("AC-USAGE-UNSURE: a limit in doubt says what it reads now, and that saving it twice is harmless", async () => {
  const page = await open({ over: { [LIMIT]: drop } });
  await page.ask("limit", 1);
  page.type("0.6");
  await page.click(GO);
  assert.match(page.say(page.row(1)), /couldn’t be confirmed\. Their limit reads \$1\.00 a day now\. .*twice does no harm\./);
  assert.equal(page.$("#us-lim").value, "0.6", "what was typed is kept");
  page.live.over = {};
  await page.click(GO);
  assert.match(page.say(page.row(1)), /Saved\. Avery Example’s limit is \$0\.60 a day\./);
});

test("AC-USAGE-UNSURE: a read that began before the write is not taken for the one after it", async () => {
  const page = await open(), old = gate();
  const before = structuredClone(page.live.people);
  let n = 0;
  page.live.over[BURN] = async () => { if (n++) return null; await old.until; return { ok: true, metered: true, cohort: "C-A", site: SITE, learners: before, events: [] }; };
  page.window.FDETrainerAI.load(true);
  page.live.over[UNPAUSE] = (b) => { page.live.does[UNPAUSE](b); drop(); };
  await page.ask("unpause", 3);
  await page.click(GO);
  old.free();
  await page.settleAll();
  assert.match(page.say(page.row(3)), /isn’t paused now/);
  assert.equal(n, 2);
});

test("AC-USAGE-STATES: a failed read says so once, shows no numbers, and Try again reads", async () => {
  const page = await open({ over: { [BURN]: refuse(500, "") } });
  assert.match(page.say("#aic-note"), /^AI use can’t be read right now\. ?Try again$/);
  assert.equal(page.$$("#ai-top dd").length, 0);
  assert.ok(!page.shown(page.$("#ai-card")) && !page.shown(page.$("#aic-draw")));
  const reads = page.reads(BURN);
  page.live.over = {};
  await page.click("#aic-note [data-us-again]");
  assert.equal(page.reads(BURN), reads + 1);
  assert.ok(page.shown(page.$("#ai-card")) && page.names().length === 6);
  page.at("#aic-h", "focus isn't lost with the button");
});

test("AC-USAGE-STATES: older numbers stay after a failed read, with when they were read", async () => {
  const page = await open();
  page.live.over[BURN] = refuse(500, "");
  await page.window.FDETrainerAI.load(true);
  await page.settleAll();
  assert.match(page.say("#ai-top .us-fail"), /can’t be read right now\. These numbers were read \w{3} \d+:\d\d [AP]M\./);
  assert.equal(page.big()[0], "$2.68 today");
  assert.equal(page.names().length, 6);
  page.live.over = {};
  await page.click("#ai-top [data-us-again]");
  assert.equal(page.say("#ai-top .us-fail"), "");
});

test("AC-USAGE-STATES: an expired session and a meter that is off each say so, with no numbers", async () => {
  for (const [more, said] of [[{ over: { [BURN]: refuse(403, "") } }, /session has expired\. Sign in again to see AI use\./], [{ metered: false }, /AI meter isn’t switched on/]]) {
    const page = await open(more);
    assert.match(page.say("#aic-note"), said);
    assert.equal(page.$$("#ai-top dd").length, 0, "no numbers");
    assert.ok(!page.shown(page.$("#ai-card")));
  }
});

test("AC-USAGE-STATES: a new cohort never shows the last one's numbers, while it loads or after it fails", async () => {
  const page = await open({ people: [...PEOPLE, one(7, "Parker Example", flat(0.4), { cohort: "C-B" })] }), g = gate();
  await page.ask("limit", 1);
  page.live.over[BURN] = async () => { await g.until; return { status: 500, body: { ok: false } }; };
  await page.pick("C-B");
  const all = () => page.say("#ai-top") + page.say("#ai-chart") + page.say("#ai-card");
  assert.doesNotMatch(all(), /Example|\$\d/);
  assert.ok(page.$("#ai-card .bone") && !page.$(".us-ask"));
  g.free();
  await page.settleAll();
  assert.doesNotMatch(all(), /Example|\$\d/);
  assert.match(page.say("#aic-note"), /Try again/);
});

const B7 = one(7, "Parker Example", flat(0.4), { cohort: "C-B" });
// A meter read that began now and lands when the gate opens, with today's answer. Reads after it get `then`.
function slowRead(page, until, then) {
  const learners = structuredClone(page.live.people);
  let n = 0;
  page.live.over[BURN] = async () => { if (n++) return then && then(); await until; return { ok: true, metered: true, cohort: "C-A", site: SITE, learners, events: [] }; };
  page.window.FDETrainerAI.load(true);
}
const line = (page, n) => (page.$(page.row(n) + " .us-said") ? page.say(page.row(n) + " .us-said") : "");
const readAgain = async (page) => { await page.window.FDETrainerAI.load(true); await page.settleAll(); };

test("AC-USAGE-UNSURE: asked again in the panel, a read that finds them not paused closes the question and says so", async () => {
  const page = await open();
  await page.panel(3);
  page.live.over = { [UNPAUSE]: (b) => { page.live.does[UNPAUSE](b); drop(); }, [BURN]: refuse(500, "") };
  await page.click("#dk-ai [data-ai-unpause]");
  await page.click(GO);
  assert.match(page.say("#dk-ai-msg"), /couldn’t be confirmed, and whether they’re paused couldn’t be read/);
  await page.click(NO);
  page.live.over = {};
  await page.click("#dk-ai [data-ai-unpause]");
  assert.ok(!page.$(".us-ask") && !page.$("#dk-ai [data-ai-unpause]"));
  assert.equal(page.say("#dk-ai-msg"), "Casey Example isn’t paused now.");
  assert.equal(page.say("#dk-ai .wst"), "Near limit");
  page.at("#dk-ai [data-ai-limit]", "on what is left to press");
  assert.equal(page.sent().length, 1);
});

test("AC-USAGE-UNPAUSE: a yes is not undone by a read that began before it, even when the next one fails", async () => {
  const old = gate(), page = await open();
  slowRead(page, old.until, refuse(500, ""));
  await page.ask("unpause", 3);
  await page.click(GO);
  old.free();
  await page.settleAll();
  assert.match(line(page, 3), /^Unpaused\./);
  assert.equal(page.cell(3, 3), "Near limit");
  assert.deepEqual(page.now()[0], "0 paused now");
  assert.ok(!page.$(page.opener("unpause", 3)), "nothing offers a second allowance");
});

test("AC-USAGE-UNPAUSE: a yes in the panel outlives the panel's own older read, on other tabs and when opened again", async () => {
  const g = gate(), page = await open();
  await page.panel(3);
  page.live.over[BURN] = refuse(500, "");
  await page.click("#dk-ai [data-ai-unpause]");
  await page.click(GO);
  const offered = () => page.$("#dk-ai [data-ai-unpause]") || page.$(page.opener("unpause", 3));
  assert.match(page.say("#dk-ai-msg"), /^Unpaused\./);
  assert.ok(!offered());
  await page.click("#dk-tb-access");
  await page.click("#dk-tb-practice");
  await page.window.FDETrainerAI._test.state.open.refresh();
  assert.ok(!offered());
  page.$("#dk-learner").close();
  page.live.over["/trainer/learner/progress"] = async () => { await g.until; };
  await page.panel(3);
  assert.ok(!offered());
  g.free();
  await page.settleAll();
  assert.ok(!offered());
  assert.deepEqual(page.now()[0], "0 paused now");
});

test("AC-USAGE-UNPAUSE: when the read after a yes still shows them paused, it says so and a repeat names its risk", async () => {
  const page = await open({ over: { [UNPAUSE]: () => ({ ok: true }) } });
  await page.ask("unpause", 3);
  await page.click(GO);
  assert.match(line(page, 3), /Casey Example still shows as paused\. Check it before you try again\./);
  await page.ask("unpause", 3);
  assert.match(page.say("#us-q"), /second extra day’s allowance/);
  assert.equal(page.sent().length, 1);
});

test("AC-USAGE-LIMIT: a saved limit is not undone by a read that began before it", async () => {
  const old = gate(), page = await open();
  slowRead(page, old.until, refuse(500, ""));
  await page.ask("limit", 1);
  page.type("0.6");
  await page.click(GO);
  old.free();
  await page.settleAll();
  assert.match(page.cell(1, 1), /^\$0\.50 of \$0\.60/);
  await page.ask("limit", 1);
  assert.equal(page.$("#us-lim").value, "0.60");
});

test("AC-USAGE-TRY: a late panel read keeps the focus in the open question, so Escape closes only that", async () => {
  const g = gate(), page = await open({ over: { [GRANT]: drop, "/trainer/learner/progress": async () => { await g.until; } } });
  await page.panel(1);
  await page.click(TRY);
  await page.click(TRY);
  page.at(NO);
  g.free();
  await page.settleAll();
  assert.match(page.say("#dk-ai"), /AI today/);
  page.at(NO, "still in the question");
  assert.ok(await page.key("Escape"));
  assert.ok(!page.$(".us-ask") && page.$("#dk-learner").open);
  page.at(TRY);
});

test("AC-USAGE-UNSURE: a read from before an unpause with no answer doesn't settle it", async () => {
  const page = await open({ people: PEOPLE.map((l) => (l.id === id(3) ? { ...l, paused: null } : l)) });
  page.live.people[2].paused = PAUSED;
  page.live.over = { [BURN]: refuse(500, ""), [UNPAUSE]: drop };
  await page.panel(3);
  await page.click("#dk-ai [data-ai-unpause]");
  await page.click(GO);
  await page.click(NO);
  for (const n of [1, 3]) { page.$("#dk-learner").close(); await page.panel(n); }
  await page.click("#dk-ai [data-ai-unpause]");
  assert.match(page.say("#us-q"), /second extra day’s allowance/);
  assert.match(page.say(GO), /again anyway$/);
});

test("AC-USAGE-KEY: once it says Ended, End key is gone even when the key can't be read again", async () => {
  const page = await open();
  await page.ask("endkey", 1);
  page.live.over[KEY] = refuse(500, "");
  await page.click(GO);
  assert.match(line(page, 1), /^Ended\./);
  assert.ok(!page.$(page.opener("endkey", 1)));
  assert.equal(page.cell(1, 4), "Ended by a trainer");
});

test("AC-USAGE-LIMIT: after Use the default no amount shows until one is read", async () => {
  const page = await open({ people: [one(1, "Avery Example", flat(0.5), { limit: 5 }), PEOPLE[4]] });
  assert.equal(page.cell(5, 3), "No limit");
  page.live.over[BURN] = refuse(500, "");
  await page.ask("limit", 5);
  await page.click('[data-us="default"]');
  assert.equal(page.cell(5, 3), "Limit not read");
  await page.ask("limit", 1);
  await page.click('[data-us="default"]');
  assert.match(line(page, 1), /back on the default limit/);
  assert.equal(page.cell(1, 1), "$0.5010 requests");
  assert.equal(page.cell(1, 3), "Limit not read");
  await page.ask("limit", 1);
  assert.equal(page.$("#us-lim").value, "");
  await page.click(NO);
  page.live.over = {};
  await readAgain(page);
  assert.match(page.cell(1, 1), /^\$0\.50 of \$1\.00/);
});

test("AC-USAGE-LIMIT: an answer with no limit in it says what was sent, not that they're on the default", async () => {
  const page = await open();
  page.live.over[LIMIT] = (b) => { page.live.does[LIMIT](b); return { ok: true }; };
  await page.ask("limit", 4);
  page.type("0.6");
  await page.click(GO);
  assert.equal(line(page, 4), "Saved. The limit sent for Drew Example was $0.60 a day.");
  assert.match(page.cell(4, 1), /^\$0\.00 of \$0\.60/);
});

test("AC-USAGE-STATES: older numbers keep their line and Try again under another cohort's name", async () => {
  const page = await open({ people: [...PEOPLE, B7] });
  await page.pick("__all");
  page.live.over[BURN] = refuse(500, "");
  await readAgain(page);
  await page.pick("C-B");
  assert.equal(page.big()[0], "$0.40 today");
  assert.match(page.say("#ai-top .us-fail"), /can’t be read right now\. These numbers were read \w{3} \d+:\d\d [AP]M\. ?Try again$/);
  page.live.over = {};
  await page.click("#ai-top [data-us-again]");
  assert.equal(page.say("#ai-top .us-fail"), "");
});

test("AC-USAGE-STATES: what came of a write goes once a later read shows otherwise, and not before", async () => {
  const page = await open(), was = [];
  await page.ask("unpause", 3);
  await page.click(GO);
  await readAgain(page);
  was.push(line(page, 3));
  page.live.people[2].paused = PAUSED;
  await readAgain(page);
  was.push(line(page, 3));
  await page.ask("limit", 1);
  page.type("0.6");
  await page.click(GO);
  await readAgain(page);
  was.push(line(page, 1));
  page.live.people[0].limit = 2;
  await readAgain(page);
  was.push(line(page, 1));
  await page.ask("endkey", 1);
  await page.click(GO);
  page.live.keys[id(1)] = "on";
  await page.wait(61000);
  await readAgain(page);
  was.push(line(page, 1));
  assert.deepEqual(was, ["Unpaused. Their AI tools work again.", "", "Saved. Avery Example’s limit is $0.60 a day.", "", ""]);
});

test("AC-USAGE-TRY: a try with no answer after the panel closed is told in their row, or on top with their name", async () => {
  for (const away of [false, true]) {
    const g = gate(), page = await open({ people: [...PEOPLE, B7], over: { [GRANT]: async () => { await g.until; drop(); } } });
    await page.panel(1);
    await page.click(TRY);
    page.$("#dk-learner").close();
    if (away) await page.pick("C-B");
    g.free();
    await page.settleAll();
    const told = away ? page.say("#ai-top > .us-said") : line(page, 1);
    assert.match(told, away ? /^Avery Example\. This couldn’t be confirmed\. AI interview reads 2 of 3 used/ : /^This couldn’t be confirmed\. AI interview reads 2 of 3 used/);
  }
});

test("AC-USAGE-TABLE: spend under a cent reads the same in the learner panel", async () => {
  const page = await open({ people: [one(1, "Avery Example", flat(0.004))] });
  assert.match(page.cell(1, 1), /^\$0\.004 of \$1\.00/);
  await page.panel(1);
  assert.match(page.say("#dk-ai .meter"), /^\$0\.004 of \$1\.00 today/);
  page.draw(900);
  page.$("#dkc-platform").focus(); page.$("#dkc-platform").dispatch("focus");
  await page.key("ArrowRight");
  assert.match(page.say("#dkc-platform ~ .ai-say"), /\$0\.004\.$/, "today isn't rounded away");
});

test("AC-USAGE-STATES: the tab still loads when the roster's own read fails", async () => {
  const page = await open({ over: { [OVER]: refuse(500, "") } });
  assert.equal(page.names().length, 6);
});

test("AC-USAGE-ROLES: the whole site is the owner's; other trainers get the rest, on the same day", async () => {
  const page = await open();
  assert.deepEqual(page.caps(), [
    "Whole site: $2.31 of $10.",
    "Whole site: $0.62 of $5. Trainers’ own keys: $0.08 of $5, their own budget.",
  ], "every site budget an owner was told before, still said apart");
  const other = await open({ owner: false });
  assert.deepEqual(other.caps(), []);
  assert.equal(other.say("#ai-top h2"), "Wednesday, Dec 23", "with no date from the meter");
  assert.deepEqual(other.now(), page.now());
  assert.deepEqual(other.big(), page.big(), "their cohort's own numbers are theirs either way");
  assert.ok(other.$(other.opener("limit", 1)) && other.$(other.opener("unpause", 3)));
});

// The approved pictures (r62, e-day, e-week, e-month): the bar always there, an empty cohort named, the whole site
// as a caption under each card, and Your model key as one full-width card.
test("AC-DESK-USAGE-1: the bar on top follows the pick and reads zero for a cohort with nothing in it yet", async () => {
  const page = await open();
  assert.deepEqual(page.now(), ["1 paused now", "1 near their daily limit"]);
  assert.deepEqual(page.big(), ["$2.68 today", "$0.31 today"]);
  await page.pick("C-B");
  assert.equal(page.say("#ai-top h2"), "Wednesday, Dec 23", "the date stays");
  assert.deepEqual(page.now(), ["0 paused now", "0 near their daily limit"]);
  await page.pick("C-A");
  assert.equal(page.big()[0], "$2.68 today", "and comes back with the cohort");
});

test("AC-DESK-USAGE-2: an empty cohort says so under its own name; a failed or loading read keeps its own words", async () => {
  const page = await open();
  await page.pick("C-B");
  assert.equal(page.say("#aic-note"), "No AI use in Cohort B yet. Its cost and table show here after the first learner uses it.");
  await page.pick("__all");
  assert.equal(page.say("#aic-note"), "", "every cohort together still has use");
  const none = await open({ people: [] });
  await none.pick("__all");
  assert.equal(none.say("#aic-note"), "No AI use in any cohort yet. The cost and table show here after the first learner uses it.");
  const failed = await open({ over: { [BURN]: refuse(500, "") } });
  assert.doesNotMatch(failed.say("#aic-note"), /No AI use/);
  const g = gate(), loading = await open({ over: { [BURN]: async () => { await g.until; } } });
  assert.doesNotMatch(loading.say("#aic-note"), /No AI use/);
  g.free();
});

test("AC-DESK-USAGE-3: the whole site is a line and a caption of its own, never added into the cohort's", async () => {
  const page = await open({ history: () => RECORD() });
  const CAP = /^Whole site: \$2\.31 of \$10\.$/;   // today is the meter's own number, never the record's
  assert.match(page.caps()[0], CAP);
  page.draw(900);
  assert.deepEqual(page.lines("platform").sort(), ["Cohort A", "Whole site"]);
  assert.deepEqual(page.lines("apps").sort(), ["Cohort A", "Whole site"]);
  assert.equal(page.big()[0], "$2.68 today", "the cohort's own number is the cohort's alone");
  for (const slug of ["__all", "C-A"]) {
    await page.pick(slug);
    assert.match(page.caps()[0], CAP, slug + " still reads the whole site the same way");
  }
  await page.pick("C-B");
  assert.deepEqual(page.caps(), [], "a cohort with nothing in it says so instead");
});

test("AC-DESK-USAGE-4: Your model key is one full-width card on the desk, and nothing else uses that look", async () => {
  const page = await open();
  const card = page.$("#mk-card");
  assert.ok(card && card.closest("#panel-ai"), "the card is on the Usage tab");
  assert.ok(card.className.split(/\s+/).includes("card"), "and is a card of the page, not a column inside one");
  const sheets = ["next/trainer.css", "next/trainer-usage.css", "assets/css/trainer-desk.css"].map(readRepo).join("\n");
  assert.doesNotMatch(sheets, /\.ai-key[^{,]*\{[^}]*max-width/, "nothing holds it to a narrow column");
  const columns = sheets.split("\n").filter((line) => /grid-template-columns/.test(line) && /\.kp-grid/.test(line));
  assert.ok(columns.length, "the desk lays the key grid out itself");
  columns.forEach((line) => assert.match(line, /\.ai-key\s/, "scoped to the desk: " + line.trim()));
  assert.equal([...readRepo("next/model-key.html").matchAll(/ai-key/g)].length, 0, "the Model key page never takes it");
  assert.equal([...readRepo("next/learner.js").matchAll(/ai-key/g)].length, 0, "nor the lesson dialog");
});

test("AC-USAGE-ROLES: the tab asks for nothing more than before: the meter once, and each key once", async () => {
  const page = await open();
  assert.equal(page.reads(BURN), 1);
  assert.equal(page.reads(KEY), 6);
  assert.deepEqual(page.sent(), []);
});

/* ---- raising a limit in dollars: the service change this screen waits for (r62, e-raise) ---- */

test("AC-USAGE-RAISE: a field per budget, only what the trainer changed is sent, and for how long", async () => {
  const page = await open({ soon: true });
  await page.ask("limit", 1);
  assert.equal(page.say("#us-q"), "Avery Example’s daily limits");
  assert.deepEqual(page.$$(".us-ask label").map(words), ["Platform", "Their apps"], "one dollar field each");
  assert.deepEqual(page.$$(".us-ask [data-us-lim]").map((n) => n.value), ["1.00", "5.00"], "each starts at the limit it has now");
  assert.deepEqual(page.$$(".us-ask [data-us-note]").map(words), ["$0.50 used today, $0.50 left at this limit", "$0.31 used today, $4.69 left at this limit"]);
  assert.deepEqual(page.$$(".us-ask [data-us-for]").map(words), ["Today only", "Until I change it"]);
  assert.equal(page.$('[data-us-for="today"]').getAttribute("aria-pressed"), "true", "today only, until the trainer says otherwise");
  assert.equal(page.say("[data-us-back]"), "Back to $1.00 and $5.00 at midnight Eastern");
  page.fill("platform", "2.50");
  assert.equal(page.say('[data-us-note="platform"]'), "$0.50 used today, $2.00 left at this limit");
  await page.click(GO);
  assert.deepEqual(page.sent(), [[LIMIT, { id: id(1), platform: 2.5, for: "today" }]], "their apps were left alone, so nothing was sent for them");
  assert.match(page.say(page.row(1)), /Saved\. Avery Example’s limits read \$2\.50 for Platform and \$5 for Their apps today only\./);
  assert.match(page.cell(1, 1), /^\$0\.50 of \$2\.50/);
});

test("AC-USAGE-RAISE: an unpause's extra day is not a figure anyone typed, and still says what is left", async () => {
  // usd is the figure in force: the $1.00 they were given plus the $0.75 an unpause added for today.
  const lims = LIMS();
  lims.platform = { usd: 1.75, base: 1, allowance: 0.75, for: "today" };
  const page = await open({ soon: true, lims });
  await page.ask("limit", 1);
  assert.equal(page.$$(".us-ask [data-us-lim]").map((n) => n.value)[0], "1.00", "the field shows what a trainer set, not the extra day");
  assert.equal(page.say('[data-us-note="platform"]'), "$0.50 used today, $1.25 left at this limit", "what is left is measured against the figure in force");
  await page.click(GO);
  assert.deepEqual(page.sent(), [], "nothing was changed, so nothing is sent");
  assert.match(page.say(page.row(1)), /Change an amount or how long first, or press Cancel\./);
});

test("AC-USAGE-RAISE: Until I change it says so, and sends both fields when both were typed", async () => {
  const page = await open({ soon: true });
  await page.ask("limit", 1);
  await page.click('[data-us-for="changed"]');
  assert.equal(page.say("[data-us-back]"), "Until someone changes it again");
  assert.equal(page.$('[data-us-for="changed"]').getAttribute("aria-pressed"), "true");
  page.fill("platform", "3");
  page.fill("apps", "4.25");
  await page.click(GO);
  assert.deepEqual(page.sent(), [[LIMIT, { id: id(1), platform: 3, apps: 4.25, for: "changed" }]]);
  assert.match(page.say(page.row(1)), /read \$3 for Platform and \$4\.25 for Their apps until someone changes them\.$/);
});

test("AC-USAGE-RAISE: a learner stopped at their limit is offered Raise limit; a loop pause still needs Unpause", async () => {
  const page = await open({ soon: true, people: [PEOPLE[2], one(7, "Parker Example", flat(1), { paused: { reason: "loop", at: TODAY + "T15:00:00Z" } })] });
  assert.equal(page.say(page.opener("limit", 3)), "Raise limit", "in place of Unpause, as the drawing has it");
  assert.ok(!page.$(page.opener("unpause", 3)));
  assert.equal(page.say(page.opener("unpause", 7)), "Unpause", "a loop pause is not about the limit");
  assert.ok(!page.$(page.opener("limit", 7)));
  await page.ask("limit", 3);
  page.fill("platform", "2");
  await page.click(GO);
  assert.deepEqual(page.sent(), [[LIMIT, { id: id(3), platform: 2, for: "today" }]]);
});

test("AC-USAGE-RAISE: a trainer who is not the owner may lower a limit but never raise one past the default", async () => {
  const page = await open({ soon: true, owner: false });
  await page.ask("limit", 1);
  assert.match(page.say(".us-ask"), /Only the program owner can raise one above the default\./);
  page.fill("platform", "2.50");
  await page.click(GO);
  assert.deepEqual(page.sent(), [], "the page never offers what the service would refuse");
  assert.match(page.say(page.row(1)), /Only the program owner can take Platform above \$1\.00 a day\./);
  assert.equal(page.$('[data-us-lim="platform"]').getAttribute("aria-invalid"), "true");
  page.fill("platform", "0.40");
  await page.click(GO);
  assert.deepEqual(page.sent(), [[LIMIT, { id: id(1), platform: 0.4, for: "today" }]]);
  // The service says the same thing in its own words where a trainer gets past the page.
  page.live.over[LIMIT] = () => ({ status: 403, body: { ok: false, error: "owner_only_raise", base: 1 } });
  await page.ask("limit", 1);
  page.fill("apps", "4");
  await page.click(GO);
  assert.match(page.say(page.row(1)), /Only the program owner can raise a limit above the default, which is \$1\.00 a day\. Nothing changed\.$/);
});

test("AC-USAGE-RAISE: above the whole site's own limit the service refuses, and says which limit", async () => {
  const page = await open({ soon: true });
  await page.ask("limit", 1);
  assert.match(page.say(".us-ask"), /The whole site still stops at \$10 a day for Platform and \$5 for apps\./);
  page.fill("platform", "12");
  await page.click(GO);
  assert.deepEqual(page.sent(), [[LIMIT, { id: id(1), platform: 12, for: "today" }]]);
  assert.match(page.say(page.row(1)), /That’s more than the whole site allows in a day, which is \$10\. Nothing changed\.$/);
  assert.match(page.cell(1, 1), /^\$0\.50 of \$1\.00/, "and nothing was saved");
});

test("AC-USAGE-RAISE: a reply that never arrives is settled by a re-read, and is never sent twice", async () => {
  const page = await open({ soon: true });
  page.live.over[LIMIT] = (b) => { page.live.does[LIMIT](b); drop(); };   // it reaches the service; the answer never comes back
  await page.ask("limit", 1);
  page.fill("platform", "2.50");
  await page.click(GO);
  assert.match(page.say(page.row(1)), /This couldn’t be confirmed at first\. Platform reads \$2\.50 and Their apps \$5 now, today only\.$/, "the re-read settles it");
  assert.equal(page.sent().length, 1, "and the amount reached the service once");
  await page.ask("limit", 1);
  assert.equal(page.$('[data-us-lim="platform"]').value, "2.50", "and the form opens on what is now true");
});

test("AC-USAGE-RAISE: the old single field is what today's service still gets", async () => {
  const page = await open();
  await page.ask("limit", 1);
  assert.equal(page.$$("[data-us-lim]").length, 0, "no per-budget fields the service couldn't honor");
  assert.equal(page.$$("[data-us-for]").length, 0, "and no How long it couldn't keep");
  assert.equal(page.$("#us-lim").value, "1.00");
  assert.equal(page.say(page.opener("unpause", 3)), "Unpause", "a paused learner is unpaused, never raised");
});

/* The day, week and month maths behind the two line graphs, and everything the page reads out of the burn service's
   answers, with no document in the way. These live here rather than in a file of their own so the test shards stay
   as they are: one more file in tests/ moves every later file to another shard, and one shard then runs long. */
// The page script in this realm, with a bare window: nothing here touches the document.
const where = { ResizeObserver: undefined };
new Function("window", fs.readFileSync(path.join(__dirname, "../assets/js/trainer-ai-use.js"), "utf8"))(where);
const T = where.FDETrainerAI._test;
const spanAt = (mode, at, today = TODAY) => T.SPANS[mode].buckets(at, today);
const labels = (bs) => bs.map((b) => b.label);
const ends = (bs) => bs.map((b) => b.from + ".." + b.to);
// The page keeps the day on show in one place; these tests set it the way a press on the bar does.
function at(mode, day, metric = "usd") { T.cost.mode = mode; T.cost.at = day; T.cost.today = TODAY; T.cost.metric = metric; }

test("AC-COST-SPAN-1: Daily is the seven days ending on the day shown, and only the meter's own day reads Today", () => {
  assert.deepEqual(ends(spanAt("day", TODAY)).map((x) => x.split("..")[0]),
    ["2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
  assert.deepEqual(labels(spanAt("day", TODAY)), ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Today"]);
  assert.deepEqual(labels(spanAt("day", "2026-12-20")).at(-1), "Sun", "an earlier day is named, never called Today");
  assert.equal(T.SPANS.day.title(TODAY), "Wednesday, Dec 23");
});

test("AC-COST-SPAN-2: Weekly is that month's Monday weeks, cut at the month's own edges, across a year's end too", () => {
  assert.deepEqual(ends(spanAt("week", TODAY)),
    ["2026-12-01..2026-12-06", "2026-12-07..2026-12-13", "2026-12-14..2026-12-20", "2026-12-21..2026-12-27", "2026-12-28..2026-12-31"]);
  assert.deepEqual(labels(spanAt("week", TODAY)), ["Dec 1", "Dec 7", "Dec 14", "This week", "Dec 28"]);
  assert.deepEqual(ends(spanAt("week", "2027-01-03", "2027-01-03")).slice(0, 2), ["2027-01-01..2027-01-03", "2027-01-04..2027-01-10"]);
  assert.deepEqual(T.SPANS.week.period(TODAY, TODAY), { from: "2026-12-21", to: "2026-12-27" });
  assert.equal(T.SPANS.week.title(TODAY), "Week of Dec 21");
});

test("AC-COST-SPAN-3: Monthly is the month's own days, and its line is the month's running total", () => {
  const bs = spanAt("month", TODAY);
  assert.equal(bs.length, 31);
  assert.deepEqual(T.SPANS.month.period(TODAY, TODAY), { from: "2026-12-01", to: TODAY });
  assert.equal(T.SPANS.month.title(TODAY), "December");
  const h = { is: "ok", since: "2026-12-01", days: {}, site: null };
  [1, 2, 3].forEach((d) => { h.days["2026-12-0" + d] = { platform: { usd: 1, n: 2 }, apps: { usd: 0, n: 0 } }; });
  at("month", TODAY);
  const run = T.lineOf(h, "platform", "usd", bs, true, "days", TODAY);
  assert.deepEqual(run.slice(0, 5), [1, 2, 3, 3, 3], "each day carries the month so far");
  assert.equal(run[22], 3);
  assert.equal(run[23], null, "nothing is drawn past the meter's own day");
});

test("AC-COST-SPAN-4: stepping back and forward never runs past the meter's own day", () => {
  assert.equal(T.normAt("day", T.SPANS.day.step(TODAY, -1), TODAY), "2026-12-22");
  assert.equal(T.normAt("day", T.SPANS.day.step(TODAY, 1), TODAY), TODAY);
  assert.equal(T.normAt("week", T.SPANS.week.step(TODAY, -1), TODAY), "2026-12-14");
  assert.equal(T.normAt("week", T.SPANS.week.step("2026-12-14", 1), TODAY), TODAY, "a step into this week lands on today");
  assert.equal(T.normAt("month", T.SPANS.month.step(TODAY, -1), TODAY), "2026-11-30");
  assert.equal(T.normAt("month", T.SPANS.month.step("2026-11-30", 1), TODAY), TODAY);
});

test("AC-COST-GAP-1: a day before the record starts is a gap in the line; a day inside it with no row is a real zero", () => {
  at("day", TODAY);
  const h = { is: "ok", since: "2026-12-21", days: { "2026-12-22": { platform: { usd: 2, n: 4 }, apps: { usd: 0, n: 0 } } }, site: null };
  const pts = T.lineOf(h, "platform", "usd", spanAt("day", TODAY), false, "days", TODAY);
  assert.deepEqual(pts, [null, null, null, null, 0, 2, 0]);
  assert.equal(T.costAt(h, "platform", "usd", "2026-12-17", "2026-12-20", "days"), null, "a window wholly before the record has no number");
  assert.equal(T.costAt(h, "platform", "n", "2026-12-21", TODAY, "days"), 4);
});

test("AC-COST-MARK-1: the daily and monthly marks are limits; the weekly mark is a guide and never says limit", () => {
  const lims = { day: { platform: 10, apps: 6 }, month: { platform: 200, apps: 500 } };
  assert.deepEqual(T.markOf("day", "platform", "usd", lims), { v: 10, t: "Limit $10 a day" });
  assert.deepEqual(T.markOf("month", "apps", "usd", lims), { v: 500, t: "Limit $500 a month" });
  assert.deepEqual(T.markOf("week", "platform", "usd", lims), { v: 46, t: "$46, a week of $200" });
  assert.deepEqual(T.markOf("week", "apps", "usd", lims), { v: 115, t: "$115, a week of $500" });
  assert.doesNotMatch(T.markOf("week", "platform", "usd", lims).t, /limit|of \$200 a/i);
  assert.equal(T.markOf("week", "platform", "usd", { day: { platform: 10 }, month: null }), null, "no month, no weekly guide");
  assert.deepEqual(T.markOf("day", "platform", "usd", { day: { platform: 3 } }, true), { v: 3, t: "Their limit, $3 a day" });
});

test("AC-COST-MARK-2: the requests view has no dollar mark, and a trainer with no site numbers gets none either", () => {
  assert.equal(T.markOf("day", "platform", "n", { day: { platform: 10 } }), null);
  assert.equal(T.siteLimits({ site: null }), null);
  assert.deepEqual(T.siteLimits({ site: { ceiling: 10, budgets: { learnerApps: 6 } } }), { day: { platform: 10, apps: 6 }, month: null });
  assert.deepEqual(T.ownLimits({ limit: 3, uncapped: false }), { day: { platform: 3, apps: null }, month: null });
  assert.equal(T.ownLimits({ limit: null, uncapped: true }), null);
});

test("AC-COST-WIRE-1: no history route is not a failure, and a whole-site line is drawn only when the answer carries one", () => {
  assert.deepEqual(T.historyOf({ ok: false, status: 404 }), { is: "none" });
  assert.deepEqual(T.historyOf({ ok: false, status: 500 }), { is: "failed" });
  assert.deepEqual(T.historyOf({ ok: false, status: 0 }), { is: "failed" });
  const got = T.historyOf({ ok: true, status: 200, data: { since: "2026-12-01", days: [{ date: TODAY, platform: { usd: 1, n: 2 }, apps: { usd: 3, n: 4 } }], limits: { day: { platform: 10 } } } });
  assert.equal(got.is, "ok");
  assert.equal(got.site, null, "no site in the answer, no whole-site line");
  assert.deepEqual(got.days[TODAY], { platform: { usd: 1, n: 2 }, apps: { usd: 3, n: 4 } });
  assert.deepEqual(got.limits, { day: { platform: 10 } });
  assert.ok(T.historyOf({ ok: true, status: 200, data: { since: "2026-12-01", days: [], site: [{ date: TODAY, platform: { usd: 9 } }] } }).site[TODAY]);
  assert.match(T.historyPath({ from: "2026-12-01", to: TODAY, cohort: "C-A" }), /^\/trainer\/burn\/history\?from=2026-12-01&to=2026-12-23&cohort=C-A$/);
  assert.match(T.historyPath({ from: "2026-12-01", to: TODAY, id: "ab" }), /&id=ab$/);
});

test("AC-COST-WIRE-2: a learner with no limits is on today's service, and only a limit the trainer changed is sent", () => {
  assert.equal(T.limitsOf({ id: "a" }), null, "today's service: one amount, no form");
  T.state.data = { canRaise: true };
  // usd is what stops them today and takes in an unpause's extra allowance; the typed figure is what a trainer set.
  const L = T.limitsOf({ id: "a", limits: { platform: { usd: 4, allowance: 1, base: 3, for: "today" }, apps: { usd: 2, base: 2, for: null } } });
  assert.deepEqual(L.platform, { usd: 4, typed: 3, allow: 1, base: 3, when: "today" }, "an unpause's extra day is not a figure anyone typed");
  assert.deepEqual(L.apps, { usd: 2, typed: 2, allow: 0, base: 2, when: null }, "with nothing added, the two are the same");
  assert.equal(L.canRaise, true);
  T.state.data = { canRaise: false };
  assert.equal(T.limitsOf({ id: "a", canRaise: true, limits: { platform: { usd: 4 } } }).canRaise, false, "who may raise is said once for the whole read, never per learner");
  assert.deepEqual(T.limitBody({ id: "a", send: { platform: 4, when: "today" } }), { id: "a", platform: 4, for: "today" });
  assert.deepEqual(T.limitBody({ id: "a", send: { platform: null, apps: null, when: "changed" } }), { id: "a", platform: null, apps: null, for: "changed" });
});

test("AC-COST-WIRE-3: without the history route the daily view still comes from the seven-day trend, and never adds the two budgets", () => {
  const rows = [{ trend: [{ date: "2026-12-22", usd: 1, n: 3, byFeature: { "learner-gateway": { usd: 0.5, n: 7 } } }, { date: TODAY, usd: 2, n: 4 }] }];
  const h = T.daysFromRows(rows);
  assert.equal(h.since, "2026-12-22");
  assert.deepEqual(h.days["2026-12-22"], { platform: { usd: 1, n: 3 }, apps: { usd: 0.5, n: 7 } });
  assert.deepEqual(h.days[TODAY], { platform: { usd: 2, n: 4 }, apps: { usd: 0, n: 0 } });
  assert.equal(h.site, null, "the trend knows nothing about the whole site");
  at("day", TODAY);
  assert.deepEqual(T.lineOf(h, "platform", "usd", spanAt("day", TODAY), false, "days", TODAY).slice(-2), [1, 2]);
  assert.deepEqual(T.lineOf(h, "apps", "usd", spanAt("day", TODAY), false, "days", TODAY).slice(-2), [0.5, 0]);
});

test("AC-COST-TICKS-1: a grid step is a round amount, so every grid label is exact in the digits it shows", () => {
  assert.equal(T.stepOf(10, true), 5);
  assert.equal(T.stepOf(0.03, true), 0.01);
  assert.equal(T.stepOf(200, true), 50);
  assert.equal(T.stepOf(0, true), 0.01);
  assert.equal(T.stepOf(9, false), 5);
});

test("AC-COST-GAP-2: a day whose own kind is missing is a gap, and the record starts at its first day without a since", () => {
  const h = T.historyOf({ ok: true, status: 200, data: { days: [
    { date: "2026-12-21", platform: { usd: 1, n: 2 }, apps: { usd: 0.5, n: 1 } },
    { date: "2026-12-22", partial: true, platform: { usd: 2, n: 3 }, apps: null },
    { date: "2026-12-23", platform: { usd: 0, n: 0 }, apps: { usd: 0, n: 0 } },
  ] } });
  assert.equal(h.since, "2026-12-21", "without a since, the record starts where its days do");
  const bs = T.SPANS.day.buckets("2026-12-23", "2026-12-23");
  assert.deepEqual([...T.lineOf(h, "apps", "usd", bs, false, "days", "2026-12-23")],
    [null, null, null, null, 0.5, null, 0], "the day the service could not finish is a gap, never a zero");
  assert.deepEqual([...T.lineOf(h, "platform", "usd", bs, false, "days", "2026-12-23")],
    [null, null, null, null, 1, 2, 0], "and the kind it did write is still a number");
  assert.equal(T.costAt(h, "apps", "usd", "2026-12-21", "2026-12-23", "days"), null,
    "a span holding that day is a gap too, because a total that left it out would read as the truth");
  assert.equal(T.costAt(h, "platform", "usd", "2026-12-21", "2026-12-23", "days"), 3, "the kind it did write still adds up");
});

const bare = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ \./g, ".").trim();
test("AC-COST-PAST-1: a total names its own day, week or month, and one the record can't give says so instead of loading", () => {
  const card = (mode, day, total) => {
    at(mode, day);
    return bare(T.cardsHTML({ idbase: "x", cls: "c", by: "day", spec: () => ({ total, money: true }) }));
  };
  assert.match(card("day", TODAY, 2), /\$2\.00 today/);
  assert.match(card("day", "2026-12-20", 2), /\$2\.00 that day/);
  assert.match(card("week", TODAY, 2), /\$2\.00 this week/);
  assert.match(card("week", "2026-12-09", 2), /\$2\.00 that week/);
  assert.match(card("month", TODAY, 2), /\$2\.00 this month/);
  assert.match(card("month", "2026-11-30", 2), /\$2\.00 that month/);
  assert.match(card("day", "2026-12-20", null), /No full record for that day/);
  assert.match(card("month", TODAY, null), /No full record for this month/);
  at("month", TODAY);
  assert.doesNotMatch(T.cardsHTML({ idbase: "x", cls: "c", by: "day", spec: () => ({ total: null, money: true }) }), /class="bone"/, "a finished read never looks like one still loading");
});

test("AC-COST-PAST-2: only a month still running gets a pace", () => {
  const h = { is: "ok", since: "2026-11-01", days: {}, site: { "2026-11-10": { platform: { usd: 30, n: 3 }, apps: { usd: 0, n: 0 } }, "2026-12-10": { platform: { usd: 23, n: 3 }, apps: { usd: 0, n: 0 } } } };
  at("month", TODAY);
  assert.match(bare(T.capHTML("platform", h, null, {})), /Whole site: \$23\.00\. About \$\d+ by Dec 31 at this pace/);
  at("month", "2026-11-30");
  assert.equal(bare(T.capHTML("platform", h, null, {})), "Whole site: $30.00.");
});

test("AC-COST-MARK-3: a cohort is read against the whole site's own limit, a learner against their own", () => {
  const site = { usd: 2, n: 9, ceiling: 10, budgets: { learnerApps: 5 }, byFeature: { "learner-gateway": { usd: 1, n: 4 } } };
  const rec = { limits: { day: { platform: 1, apps: 2 }, month: { platform: 200, apps: 500 } } };
  // The record's day limits are a learner's default, so they never set the mark on a cohort's own line.
  assert.deepEqual(T.siteLimits({ site }, rec), { day: { platform: 10, apps: 5 }, month: { platform: 200, apps: 500 } });
  const kinds = { ...site, kinds: { platform: { usd: 3, n: 9, limit: 12 }, apps: { usd: 1, n: 4, limit: 6 } } };
  assert.deepEqual(T.siteLimits({ site: kinds }, rec).day, { platform: 12, apps: 6 }, "where the service says it by kind, that is the limit");
  T.state.data = { canRaise: false };
  const own = { id: "a", limits: { platform: { usd: 3, limit: 3, base: 1, for: "today" }, apps: {} } };
  assert.deepEqual(T.ownLimits(own, rec).day, { platform: 3, apps: 2 }, "their own figure, then the default for the one they have none for");
  assert.deepEqual(T.ownLimits({ id: "b", limit: null, uncapped: true }, rec).day, { platform: 1, apps: 2 }, "and the default alone for a learner with none");
});
