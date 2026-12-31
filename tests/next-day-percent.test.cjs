'use strict';
/* Day percent (owner Dec 9: "a % completion for each
   day that's tracable on the progress bar ... see what they're not interacting with so much", "80% counts",
   then "Build it"). The lesson page measures chapters reached + check slots answered and sends positions only
   (POST /me/day-part, fde-backend PR 65); the hub, Your progress and the trainer desk show it; on the desk a day at
   80% or more counts as finished for pace. Names are made up. Runs with node --test, no browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const core = require(path.join(ROOT, 'next', 'day-part-core.js'));

test('AC-DAYPCT-1: check slots: an AWS and a GCP check side by side share one slot, everything else gets its own', () => {
  const qs = [{}, {}, { cloud: 'aws' }, { cloud: 'gcp' }, {}, { cloud: 'gcp' }, {}];
  const s = core.slots(qs);
  assert.deepEqual(s.of, [0, 1, 2, 2, 3, 4, 5]);
  assert.equal(s.n, 6);
  assert.deepEqual(core.doneSlots(qs, { 3: { done: true }, 0: { done: true }, 1: { done: false } }), [0, 2], 'the GCP answer fills the shared slot');
  assert.deepEqual(core.doneSlots(qs, { 2: { done: true }, 3: { done: true } }), [2], 'both clouds answered still count once');
});

test('AC-DAYPCT-2: the percent matches the backend sum: (chapters reached + slots answered) / (chapters + slots)', () => {
  assert.equal(core.pct(5, [0, 1], 5, [0]), 30);
  assert.equal(core.pct(9, [0, 1, 2, 3, 4, 5, 6, 7, 8], 9, [0, 1, 2, 3, 4, 5, 6]), 89);
  assert.equal(core.pct(5, [0, 7, -1], 0, []), 20, 'positions past the total do not count');
  assert.equal(core.pct(0, [], 0, []), 0);
  assert.equal(core.COUNTS, 80, 'Charles, Dec 9: "80% counts"');
  // fde-backend src/learner-profile.js dayPct (PR 65) must give the same number. Checked when a backend clone sits
  // beside this repo (FDE_BACKEND_DIR or ../fde-backend or ../../fde-backend); CI has none, so it is skipped there.
  const dirs = [process.env.FDE_BACKEND_DIR, path.join(ROOT, '..', 'fde-backend'), path.join(ROOT, '..', '..', 'fde-backend')].filter(Boolean);
  const be = dirs.map((d) => path.join(d, 'src', 'learner-profile.js')).find((f) => fs.existsSync(f));
  if (!be) return;
  return import(require('node:url').pathToFileURL(be).href).then((m) => {
    for (const c of [[5, [0, 1], 5, [0]], [9, [0, 1, 2, 3, 4, 5, 6, 7, 8], 9, [0, 1, 2, 3, 4, 5, 6]], [10, [0, 3], 7, []], [3, [0, 1, 2], 0, []]]) {
      assert.equal(core.pct(...c), m.dayPct(...c), JSON.stringify(c));
    }
  });
});

test('AC-DAYPCT-3: next/day-parts.js is current with the built lesson pages (run node next/tools/build-day-parts.cjs)', () => {
  const { build } = require(path.join(ROOT, 'next', 'tools', 'build-day-parts.cjs'));
  assert.equal(read('next/day-parts.js'), build());
  const box = { window: {} }; vm.runInNewContext(read('next/day-parts.js'), box);
  const d = box.window.FDE_DAY_PARTS;
  assert.equal(d.w01d2.ch.length, (read('next/w01d2.html').match(/<section class="step core"/g) || []).length, 'one name per Core chapter');
  assert.equal(d.w01d2.ch[0], '"Which model should we use?" is a framework, not a leaderboard');
  assert.equal(d.w01d2.ck.length, 9, 'Day 2: 10 checks, the AWS and GCP pair is one slot');
  assert.equal(d.w01d2.ck[7], 'Cloud path check (AWS or Google Cloud version)');
});

test('AC-DAYPCT-4: the lesson page sends positions only, from the session, and keeps the percent for the hub', () => {
  const src = read('next/lesson.js');
  const send = src.slice(src.indexOf('function dayPart()'), src.indexOf('window.addEventListener("pagehide"'));
  assert.match(send, /day: DAY,\s+chapters: \{ total: cores\.length, reached: /);
  assert.match(send, /checks: \{ total: DP\.slots\(qs\)\.n, done: DP\.doneSlots\(qs, st\.check\) \}/);
  assert.match(send, /"\/me\/day-part", \{ method: "POST"/);
  assert.match(send, /authorization: "Bearer " \+ tok/);
  assert.doesNotMatch(send, /\.sel\b|\.notes|answer|textContent|value/, 'no answers, notes or typed text in what is sent');
  assert.match(send, /setLs\(function \(st\) \{ st\.pct = pc; \}\)/);
  assert.match(src, /renderNotes\(\); renderFinish\(\); updatePeek\(\);\n    notePart\(\);/, 'a check answered updates it');
  assert.match(src, /if \(coreN > -1 && !wasReached\) notePart\(\);/, 'a chapter reached updates it');
  for (const f of fs.readdirSync(path.join(ROOT, 'next')).filter((f) => /^w\d{2}d[1-5]\.html$/.test(f)).concat(['tools/lesson.tpl.html'])) {
    assert.match(read('next/' + f), /<script src="day-part-core\.js"><\/script>\n<script src="lesson\.js\?v=2"><\/script>/, f);
  }
});

function desk() {
  const ctx = { URL, URLSearchParams, console, Date, setInterval() {}, clearInterval() {} };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('next/day-part-core.js'), ctx);
  vm.runInContext(read('assets/js/trainer-desk.js'), ctx, { filename: 'trainer-desk.js' });
  return ctx.FDETrainerDesk._test;
}
const COHORT = { slug: 'C14', label: 'C14', start: '2026-12-07', holidays: [] };
const L = (o) => ({ id: o.name, name: o.name, role: 'learner', cohort: 'C14', weeklyInterviewDone: false, lastActive: '2026-12-09', ...o });
function week1(D) { D.state.cohorts = [COHORT]; D.state.today = '2026-12-09'; const sch = D.schedule(COHORT.start, []); return { sch, t: D.todayDay(sch) }; }

test('AC-DAYPCT-5: desk pace: a day at 80% or more right after the last finished day counts as finished, less does not', () => {
  const D = desk();
  const { sch, t } = week1(D);
  assert.equal(t, 3);
  const mira = L({ name: 'Mira Okafor', furthestDay: 1, dayPct: { w01d2: 85, w01d3: 30 } });
  assert.equal(D.paceDay(mira), 2);
  assert.equal(D.pace(mira, sch, t).w, 'On pace');
  const sam = L({ name: 'Sam Hartley', furthestDay: 0, dayPct: { w01d1: 40, w01d2: 30, w01d3: 10 } });
  assert.equal(D.paceDay(sam), 0);
  assert.equal(D.pace(sam, sch, t).w, '3 days behind');
  const gap = L({ name: 'Tess Morgan', furthestDay: 0, dayPct: { w01d2: 95 } });
  assert.equal(D.paceDay(gap), 0, 'a skipped day breaks the run');
  const none = L({ name: 'Priya Lindqvist', furthestDay: 1 });
  assert.equal(D.paceDay(none), 1, 'no dayPct (older backend): finished days only, as before');
});

test('AC-DAYPCT-6: roster ticks fill by percent; 80% or more draws as done; the label says which days are part read', () => {
  const D = desk();
  const { t } = week1(D);
  const h = D.ticksHTML(L({ name: 'Mira Okafor', furthestDay: 1, daysOpened: ['w01d2', 'w01d3'], dayPct: { w01d2: 85, w01d3: 30 } }), t);
  assert.match(h, /^<span class="dk-ticks" style="--n:10" role="img" aria-label="Foundation AI Engineering: 1 of 10 days done, part read: W1 D2 85%, counts as done, W1 D3 30%">/);
  assert.match(h, /<i class="done"><\/i><i class="done"><\/i><i class="part now" style="--p:0.3"><\/i>/);
  const old = D.ticksHTML(L({ name: 'Sam Hartley', furthestDay: 0, daysOpened: ['w01d1'] }), t);
  assert.match(old, /<i class="open"><\/i>/, 'opened before the percent existed: still the outlined tick');
});

test('AC-DAYPCT-7: week by week shows the percent in each part-read day', () => {
  const D = desk();
  const g = D.weeksHTML(null, L({ name: 'Sam Hartley', furthestDay: 0, daysOpened: ['w01d1', 'w01d2', 'w01d3'], dayPct: { w01d1: 40, w01d2: 30, w01d3: 10 } }), 3);
  assert.match(g, /<span class="wks-d" data-s="part">40%<span class="vh"> Day 1, part read\. <\/span><\/span>/);
  assert.match(g, /<span class="wks-d now" data-s="part">10%<span class="vh"> Day 3, today, part read\. /);
  assert.match(g, /80% or more counts as finished for pace/);
});

function dayUse(opts, data) {
  const ctx = { console, Date };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('next/day-parts.js'), ctx);
  vm.runInContext(read('assets/js/trainer-ui.js'), ctx);
  vm.runInContext(read('assets/js/trainer-day-use.js'), ctx);
  const U = ctx.FDETrainerDayUse;
  U._test.state.opts = opts;
  if (data) { U._test.state.day = data.day; U._test.state.data = data; }
  return U._test;
}

// Charles, Dec 28: "Least used. Perfect. Exactly where I want that." One list on Admin, lowest first.
test('AC-DAYPCT-8: least used card: counts only, one list fewest first, under half marked, real names', () => {
  const U = dayUse({ cohort: () => 'C14', cohorts: () => [{ slug: 'C14', name: 'Cohort A' }], classDay: () => 3 }, {
    ok: true, day: 'w01d2', learners: 9, opened: 7,
    chapters: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ i, reached: [7, 7, 6, 6, 5, 3, 3, 2, 2][i] })),
    checks: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ i, answered: [5, 5, 4, 4, 3, 3, 2, 1, 1][i] })),
  });
  assert.deepEqual(Array.from(U.days()), ['w01d1', 'w01d2', 'w01d3']);
  const h = U.cardHTML();
  assert.match(h, /<h2>Least used in a day<\/h2>/);
  assert.match(h, /7 of 9 opened this day\./);
  assert.match(h, /<option value="w01d2" selected>Week 1, Day 2<\/option>/);
  assert.doesNotMatch(h, /<h3>Chapters<\/h3>|<h3>Checks<\/h3>/, 'chapters and checks share one list');
  const counts = [...h.matchAll(/class="n">(\d+) of 9/g)].map((m) => +m[1]);
  assert.equal(counts.length, 5, 'the lowest five on the first page');
  assert.deepEqual(counts, [...counts].sort((a, b) => a - b), 'sorted fewest first');
  assert.match(h, /<span class="n">1 of 9<span class="vh"> learners used it, under half the cohort<\/span><\/span>/);
  assert.match(h, /<div class="du-row low"><span class="du-n" title="Check 8, Cloud path check \(AWS or Google Cloud version\)">/);
  assert.match(h, /1 to 5 of 18<\/span>.*aria-label="Previous parts" aria-disabled="true".*aria-label="Next parts">/, 'the rest is on the next pages');
  assert.doesNotMatch(h, /Mira Okafor|Sam Hartley|learner_id|"id"/, 'no names or ids');
});

test('AC-DAYPCT-9: on Admin the card picks a cohort itself, and says when nobody opened the day', () => {
  assert.match(dayUse({ cohort: () => '__all', cohorts: () => [], classDay: () => 0 }).cardHTML(), /No cohorts yet\./);
  const two = [{ slug: 'C14', name: 'Cohort A' }, { slug: 'C15', name: 'Cohort B' }];
  const picks = dayUse({ cohort: () => '__all', cohorts: () => two, classDay: () => 3 });
  assert.match(picks.cardHTML(), /<select id="du-cohort"><option value="C14" selected>Cohort A<\/option>/, 'under All cohorts the card starts on the first one');
  assert.doesNotMatch(dayUse({ cohort: () => 'C15', cohorts: () => two, classDay: () => 3 }).cardHTML(), /id="du-cohort"/, 'with a cohort picked in the bar, the card follows it');
  assert.doesNotMatch(dayUse({ cohort: () => 'C14', cohorts: () => [two[0]], classDay: () => 3 }).cardHTML(), /id="du-cohort"/, 'one cohort needs no picker');
  const U = dayUse({ cohort: () => 'C14', cohorts: () => [{ slug: 'C14', name: 'Cohort A' }], classDay: () => 3 }, { ok: true, day: 'w01d2', learners: 4, opened: 0, chapters: [], checks: [] });
  assert.match(U.cardHTML(), /Nobody has opened this day yet\./);
});

test('AC-DAYPCT-10: the desk page loads the helper and names file before the desk scripts, and mounts the card on Admin', () => {
  const h = read('next/trainer.html');
  assert.match(h, /<script src="day-part-core\.js"><\/script>\n<script src="day-parts\.js"><\/script>\n<script src="day-parts-v2\.js"><\/script>\n<script src="\.\.\/assets\/js\/trainer-desk\.js"><\/script>\n<script src="\.\.\/assets\/js\/trainer-day-use\.js"><\/script>/);
  assert.match(h, /id="du-card"><h2>Least used in a day<\/h2>/);
  const admin = h.slice(h.indexOf('id="panel-admin"'), h.indexOf('Outside the admin panel'));
  assert.ok(admin.includes('id="du-card"'), 'the card sits on the Admin tab');
  assert.ok(!h.slice(0, h.indexOf('id="panel-admin"')).includes('id="du-card"'), 'and is gone from the Roster tab');
  assert.match(h, /window\.FDETrainerDayUse\.onCohort\(\)/);
});

test('AC-DAYPCT-11: hub and Your progress fill for part of a day; the finished count does not change', () => {
  const hub = read('next/hub.js');
  assert.match(hub, /'<span class="num">' \+ part\(k\) \+ "%<\/span> through"/);
  assert.match(hub, /style="--p:' \+ p \/ 100/);
  assert.match(read('next/hub.css'), /\.tab-ticks i\[data-state="in-progress"\]\[style\] \{ background: linear-gradient\(to right, var\(--accent\) calc\(var\(--p, 1\) \* 100%\), var\(--hairline\) 0\); \}/);
  const ctx = { console, Date, localStorage: { getItem: () => null } };
  ctx.window = ctx;
  ctx.FDE = { dayPct: (k) => ({ w01d2: 60, w01d3: 20, w01d1: 100 })[k] ?? null };
  ctx.FDE_PROGRESS = { status: (k) => (k === 'w01d1' ? 'completed' : 'started') };
  vm.createContext(ctx);
  vm.runInContext(read('next/progress-data.js'), ctx);
  const parts = ctx.FDE_PROGRESS_DATA._test.realParts({ w01d3: 45, w02d1: 10 });
  assert.equal(parts[0], 1.05, 'Week 1: 60% + max(20%, server 45%), the finished day not counted again');
  assert.equal(parts[1], 0.1, 'a day read on another device counts from the server');
});
