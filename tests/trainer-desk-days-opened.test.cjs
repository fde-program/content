'use strict';
/* Days opened on the trainer desk (Dec 9 2026). The overview's daysOpened and furthestOpened show how far
   past their last finished day a learner has read: a "+N" tab on the pace map, a plain first column in
   Weeks 1-2, the Needs you second line, an outlined roster tick and a day grid in the learner panel.
   Pace still counts finished days only. Names are made up. Runs with node --test, no browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
function load() {
  const ctx = { URL, URLSearchParams, console, Date, setInterval() {}, clearInterval() {} };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('assets/js/trainer-desk.js'), ctx, { filename: 'trainer-desk.js' });
  return ctx.FDETrainerDesk._test;
}
const COHORT = { slug: 'C14', label: 'C14', start: '2026-12-07', holidays: [] };
function learner(o) {
  return { id: o.name, name: o.name, role: 'learner', cohort: 'C14', weeklyInterviewDone: false, ...o };
}
// Wednesday of Week 1: today is program day 3.
function week1(D) {
  D.state.cohorts = [COHORT];
  D.state.today = '2026-12-09';
  const sch = D.schedule(COHORT.start, []);
  return { sch, t: D.todayDay(sch) };
}

test('the pace map circle gets a "+N" tab for days opened past the last day finished', () => {
  const D = load();
  const { sch, t } = week1(D);
  assert.equal(t, 3);
  const mira = D.chip(learner({ name: 'Mira Okafor', furthestDay: 1, furthestOpened: 3, daysOpened: ['w01d2', 'w01d3'], lastActive: '2026-12-09' }), sch, t);
  assert.match(mira, /<span class="dk-lc-x" aria-hidden="true">\+2<\/span>/);
  assert.match(mira, /furthest Week 1, Day 1, opened up to Week 1, Day 3,/);
  const priya = D.chip(learner({ name: 'Priya Lindqvist', furthestDay: 3, furthestOpened: 3, daysOpened: [], lastActive: '2026-12-09' }), sch, t);
  assert.doesNotMatch(priya, /dk-lc-x/, 'no tab when nothing is opened past the last day finished');
  const noLogin = D.chip(learner({ name: 'Tess Morgan', furthestDay: null, furthestOpened: null, daysOpened: null, lastActive: null }), sch, t);
  assert.doesNotMatch(noLogin, /dk-lc-x|opened up to/, 'no tab without opened-day data');
});

test('in Weeks 1-2 learners with no day finished sit in a plain "No day finished" column, later they are counted as "further back"', () => {
  const D = load();
  const { sch, t } = week1(D);
  const ls = [
    learner({ name: 'Sam Hartley', furthestDay: 0, furthestOpened: 3, daysOpened: ['w01d1', 'w01d2', 'w01d3'], lastActive: '2026-12-09' }),
    learner({ name: 'Priya Lindqvist', furthestDay: 3, furthestOpened: 3, daysOpened: [], lastActive: '2026-12-09' }),
  ];
  const early = D.boardHTML({ c: COHORT, sch, t, ls }, '', '');
  assert.match(early, /<div class="dk-col dk-none"><div class="dk-stack">.*Sam.*<\/div><div class="dk-dh"><b>No day finished<\/b><span>Opened or not<\/span>/s);
  assert.doesNotMatch(early, /further back/);
  assert.match(read('next/trainer.html'), /<b>\+2<\/b>Lessons opened ahead<\/span>/, 'the legend over the table explains the tab');

  D.state.today = '2026-12-30'; // Week 4, Day 3
  const t4 = D.todayDay(sch);
  assert.equal(t4, 18);
  const later = D.boardHTML({ c: COHORT, sch, t: t4, ls: [learner({ name: 'Ren Ito', furthestDay: 4, furthestOpened: 4, daysOpened: [], lastActive: '2026-12-30' })] }, '', '');
  assert.match(later, /data-to="2" data-slug="C14" data-tone="fault">.*1 further back<span class="vh">, show Week 2<\/span>/s);
  assert.doesNotMatch(later, /dk-none|Ren/, 'and not drawn on a day they did not finish');
});

test('Needs you names the furthest day opened, and keeps the old line without opened-day data', () => {
  const D = load();
  const { sch, t } = week1(D);
  const sam = D.reasons(learner({ name: 'Sam Hartley', furthestDay: 0, furthestOpened: 3, daysOpened: ['w01d1', 'w01d2', 'w01d3'], lastActive: '2026-12-09' }), sch, t)[0];
  assert.equal(sam.k, 'behind');
  assert.equal(sam.t, '3 days behind', 'pace still counts finished days only');
  assert.equal(sam.d, 'Opened up to W1 D3, none finished');
  const mira = D.reasons(learner({ name: 'Mira Okafor', furthestDay: 1, furthestOpened: 3, daysOpened: ['w01d2', 'w01d3'], lastActive: '2026-12-09' }), sch, t)[0];
  assert.equal(mira.d, 'Finished W1 D1, opened up to W1 D3');
  const tess = D.reasons(learner({ name: 'Tess Morgan', furthestDay: 0, furthestOpened: 0, daysOpened: [], lastActive: null }), sch, t)[0];
  assert.equal(tess.t, 'Hasn’t started');
  assert.equal(tess.d, 'Nothing opened yet');
  const old = D.reasons(learner({ name: 'Jonah Reyes', furthestDay: 1, lastActive: '2026-12-09' }), sch, t)[0];
  assert.equal(old.d, 'Finished W1 D1, cohort on W1 D3', 'an older backend without daysOpened keeps the old wording');
});

test('roster ticks mark opened days as outlined and count them in the label', () => {
  const D = load();
  week1(D);
  const h = D.ticksHTML(learner({ name: 'Mira Okafor', furthestDay: 1, furthestOpened: 3, daysOpened: ['w01d2', 'w01d3'] }), 3);
  const ticks = [...h.matchAll(/<i class="([^"]*)"><\/i>/g)].map((m) => m[1]);
  assert.deepEqual(ticks.slice(0, 5), ['done', 'open', 'open now', '', ' wk']);
  assert.match(h, /aria-label="Foundation AI Engineering: 1 of 10 days done, 2 more opened"/);
  const none = D.ticksHTML(learner({ name: 'Tess Morgan', furthestDay: 0, daysOpened: [] }), 3);
  assert.match(none, /aria-label="Foundation AI Engineering: 0 of 10 days done"/);
});

test('week by week shows each day as finished, opened or not opened, up to the week they reached', () => {
  const D = load();
  week1(D);
  const g = D.weeksHTML(null, learner({ name: 'Sam Hartley', furthestDay: 1, furthestOpened: 3, daysOpened: ['w01d2', 'w01d3'] }), 3);
  assert.match(g, /<span class="wks-d" data-s="done"><svg.*?<\/svg><span class="vh"> Day 1, finished\. /);
  assert.match(g, /<span class="wks-d" data-s="open">D2<span class="vh"> Day 2, opened, not finished\. /);
  assert.match(g, /<span class="wks-d now" data-s="open">D3<span class="vh"> Day 3, today, opened, not finished\. /);
  assert.match(g, /<span class="wks-d">D4<span class="vh"> Day 4, not opened\. /);
  assert.equal((g.match(/<th scope="row">/g) || []).length, 1, 'no row for a week nobody has reached');
  const ahead = D.weeksHTML(null, learner({ name: 'Ada Ahead', furthestDay: 6, daysOpened: [] }), 3);
  assert.equal((ahead.match(/<th scope="row">/g) || []).length, 2, 'a learner ahead of the class gets the week they reached');
  const old = D.weeksHTML(null, learner({ name: 'Tess Morgan', daysOpened: null }), 3);
  assert.doesNotMatch(old, /not opened/, 'without opened-day data it only says not finished');
});

test('the new marks use the D tokens in next/trainer.css', () => {
  const css = read('next/trainer.css');
  for (const rule of ['.dk-lc-x {', '.dk-far[data-tone="fault"] {', '.dk-ticks i.open {', '.dk-ticks i.now.open {', '.wks-d[data-s="open"] {', '.wks-d.now {']) {
    assert.ok(css.includes(rule), rule);
  }
});
