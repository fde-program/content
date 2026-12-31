"use strict";
// The day, week and month maths behind the Usage tab's two line graphs, and everything the page reads out of the burn
// service's answers. A trainer far from Eastern time: here it is already Thursday when the meter's day is Wednesday.
process.env.TZ = "Pacific/Auckland";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
// The page script in this realm, with a bare window: nothing here touches the document.
const where = { ResizeObserver: undefined };
new Function("window", fs.readFileSync(path.join(__dirname, "../assets/js/trainer-ai-use.js"), "utf8"))(where);
const T = where.FDETrainerAI._test;
const TODAY = "2026-12-23";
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
