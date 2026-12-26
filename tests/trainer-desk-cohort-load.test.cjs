'use strict';
/* The desk loads one cohort at a time (fde-backend GET /trainer/overview?cohort= and /trainer/burn?cohort=):
   it opens on the newest cohort that has started, remembers a pick for the tab, asks the Worker for only
   that cohort, and says plainly when only the owner can unpause someone over the daily limit.
   Names here are made up. Runs with node --test, no browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Document } = require('./support/page-model.cjs');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
function store() { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m }; }
function load(files, extra) {
  const ctx = { URL, URLSearchParams, console, Date, setInterval() {}, clearInterval() {}, ...extra };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
const COHORTS = [
  { slug: 'OLD1', label: 'OLD1', start: '2026-09-07', holidays: [] },
  { slug: 'NEW', label: 'NEW', start: '2026-12-07', holidays: [] },
  { slug: 'OLD2', label: 'OLD2', start: '2026-10-12', holidays: [] },
  { slug: 'NEXT', label: 'NEXT', start: '2027-01-11', holidays: [] },
];

test('the desk opens on the newest cohort that has started, not the biggest or a future one', () => {
  const ctx = load(['assets/js/trainer-desk.js'], { sessionStorage: store() });
  const D = ctx.FDETrainerDesk._test;
  D.state.cohorts = COHORTS;
  D.state.today = '2026-12-08';
  D.state.learners = [];
  D.state.counts = { OLD1: 20, NEW: 4, OLD2: 12 };
  assert.equal(D.defaultCohort(), 'NEW');
  // Before any cohort has started it falls back to the one with the most learners.
  D.state.today = '2026-09-01';
  assert.equal(D.defaultCohort(), 'OLD1');
});

test('a pick lasts for the tab and wins over the default; a stale pick is ignored', () => {
  const ss = store();
  const ctx = load(['assets/js/trainer-desk.js'], { sessionStorage: ss });
  const D = ctx.FDETrainerDesk._test;
  D.state.cohorts = COHORTS;
  D.state.today = '2026-12-08';
  ss.setItem(D.PICK_KEY, 'OLD2');
  assert.equal(D.defaultCohort(), 'OLD2');
  ss.setItem(D.PICK_KEY, '__all');
  assert.equal(D.defaultCohort(), '__all');
  ss.setItem(D.PICK_KEY, 'GONE');
  assert.equal(D.defaultCohort(), 'NEW');
});

test('UAT shows in the picker from the counts even when only one cohort is loaded', () => {
  const ctx = load(['assets/js/trainer-desk.js'], { sessionStorage: store() });
  const D = ctx.FDETrainerDesk._test;
  D.state.learners = [{ id: 'x', cohort: 'NEW', role: 'learner' }];
  D.state.counts = { NEW: 1, UAT: 2 };
  assert.equal(D.hasUat(), true);
  D.state.counts = { NEW: 1 };
  assert.equal(D.hasUat(), false);
});

test('the page asks the Worker for the picked cohort only, and drops an answer that arrives after a new pick', () => {
  const page = read('next/trainer.html');
  assert.match(page, /"\/trainer\/overview" \+ \(want && want !== "__all" \? "\?cohort=" \+ encodeURIComponent\(want\) : ""\)/);
  assert.match(page, /if \(seq !== OV_SEQ\) return;/);
  assert.match(page, /if \(OV_SCOPE === "__all"\) renderOverview\(\); else loadOverview\(\);/);
  assert.match(page, /counts: OV_COUNTS/);
});

function aiCtx(answers) {
  const calls = [];
  const ctx = load(['assets/js/trainer-ai-use.js'], { sessionStorage: store() });
  const api = async (p, opts) => { calls.push({ p, opts }); return answers(p, opts); };
  return { ctx, calls, api };
}
const el = () => ({ innerHTML: '', querySelectorAll: () => [], querySelector: () => null });

test('the AI use card reads one cohort, keeps the site total, and reloads only when a new pick is not loaded', async () => {
  let pick = 'NEW';
  const { ctx, calls, api } = aiCtx((p) => ({ ok: true, status: 200, data: { metered: true, site: null, learners: [], events: [], cohort: p.includes('?cohort=') ? decodeURIComponent(p.split('=')[1]) : '__all' } }));
  await ctx.FDETrainerAI.mountRoster(el(), { api, cohort: () => pick, open() {} });
  assert.deepEqual(calls.map((c) => c.p), ['/trainer/burn?cohort=NEW']);
  ctx.FDETrainerAI.renderRoster(); // same pick: no new read
  assert.equal(calls.length, 1);
  pick = '__all';
  ctx.FDETrainerAI.renderRoster();
  await ctx.FDETrainerAI.load(false);
  assert.equal(calls[1].p, '/trainer/burn');
  pick = 'OLD2'; // All cohorts covers every pick
  ctx.FDETrainerAI.renderRoster();
  assert.equal(calls.length, 2);
});

test('an older Worker that ignores ?cohort= counts as everyone loaded', async () => {
  let pick = 'NEW';
  const { ctx, calls, api } = aiCtx(() => ({ ok: true, status: 200, data: { metered: true, site: null, learners: [], events: [] } }));
  await ctx.FDETrainerAI.mountRoster(el(), { api, cohort: () => pick, open() {} });
  pick = 'OLD1';
  ctx.FDETrainerAI.renderRoster();
  assert.equal(calls.length, 1);
});

test('over the daily limit, a trainer is told only the owner can unpause', async () => {
  const host = new Document('<html><body><div id="ai-card"></div></body></html>').getElementById('ai-card');
  const paused = { id: 'b'.repeat(32), name: 'Avery Example', cohort: 'NEW', today: { usd: 1, n: 9 }, limit: 1, paused: { reason: 'daily_cap' }, trend: [] };
  const { ctx, api, calls } = aiCtx((p) => (p.startsWith('/trainer/burn/unpause')
    ? { ok: false, status: 403, data: { ok: false, error: 'owner_only_over_limit' } }
    : { ok: true, status: 200, data: { metered: true, site: null, learners: [paused], events: [], cohort: '__all' } }));
  ctx.confirm = () => assert.fail('no browser box');
  await ctx.FDETrainerAI.mountRoster(host, { api, cohort: () => '__all', open() {} });
  host.querySelector('[data-ai-unpause]').click();
  host.querySelector('[data-us="go"]').click();
  await new Promise((r) => setImmediate(r));
  assert.equal(calls.filter((c) => c.opts && c.opts.method === 'POST').length, 1);
  assert.match(host.querySelector('.us-said').textContent, /only the program owner can unpause them\. Nothing changed\./);
});
