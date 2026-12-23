'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('../assets/js/trainer-desk.js');

const desk = globalThis.FDETrainerDesk._test;

test('lesson schedule skips weekends and cohort holidays', () => {
  const sch = desk.schedule('2026-11-23', ['2026-11-26']);
  assert.equal(sch.length, 50);
  assert.deepEqual(sch.slice(0, 5), ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-30']);
  assert.ok(sch.every((d) => { const w = new Date(d + 'T12:00:00').getDay(); return w !== 0 && w !== 6; }));
});

test('pace marks inactive, behind, on pace and ahead from furthest day and last activity', () => {
  const sch = desk.schedule('2026-11-23', ['2026-11-26']);
  desk.state.today = '2026-12-03';
  const t = desk.todayDay(sch);
  assert.equal(t, 8);
  assert.equal(desk.pace({ furthestDay: 8, lastActive: '2026-12-03' }, sch, t).k, 'on');
  assert.equal(desk.pace({ furthestDay: 10, lastActive: '2026-12-03' }, sch, t).k, 'ahead');
  assert.equal(desk.pace({ furthestDay: 5, lastActive: '2026-12-03' }, sch, t).k, 'behind');
  const gone = desk.pace({ furthestDay: 6, lastActive: '2026-12-01' }, sch, t);
  assert.equal(gone.k, 'stuck');
  assert.equal(gone.gone, 2);
  assert.equal(desk.pace({ furthestDay: 0, lastActive: null }, sch, t).w, 'Not started');
});

test('inactivity warns only learners who are behind (Dec 18: ahead learners were marked inactive)', () => {
  // A 2480-shaped cohort: starts Mon Dec 7, today Fri Dec 18 is class day 10 (Week 2, Day 5).
  const sch = desk.schedule('2026-12-07', ['2026-12-25', '2027-01-01', '2027-01-18']);
  desk.state.today = '2026-12-18';
  const t = desk.todayDay(sch);
  assert.equal(t, 10);
  // Finished through Friday's day on Tuesday, then only ticket work: on pace, not inactive.
  const done = desk.pace({ furthestDay: 10, lastActive: '2026-12-15' }, sch, t);
  assert.equal(done.k, 'on');
  assert.equal(done.tone, 'healthy');
  // Read into Week 3 early, then went quiet: ahead, not inactive.
  assert.equal(desk.pace({ furthestDay: 11, lastActive: '2026-12-15' }, sch, t).k, 'ahead');
  // Today's day not finished yet (one short) and quiet two class days: still on pace.
  assert.equal(desk.pace({ furthestDay: 9, lastActive: '2026-12-16' }, sch, t).k, 'on');
  // A day at 80% or more counts for pace, so it counts here too (w02d5 at 94%).
  assert.equal(desk.pace({ furthestDay: 9, lastActive: '2026-12-15', dayPct: { w02d5: 94 } }, sch, t).k, 'on');
  // Two days short and quiet two class days: the warning stays.
  const gone = desk.pace({ furthestDay: 8, lastActive: '2026-12-16' }, sch, t);
  assert.equal(gone.k, 'stuck');
  assert.equal(gone.gone, 2);
  assert.equal(gone.w, 'Inactive 2 class days');
  // Behind but active: plain behind, no inactivity warning.
  assert.equal(desk.pace({ furthestDay: 7, lastActive: '2026-12-18' }, sch, t).k, 'behind');
  // Needs you follows pace: nothing for the on-pace quiet learner, the behind-and-gone reason for the other.
  const L = (o) => Object.assign({ id: 'a'.repeat(32), name: 'Synthetic Learner', role: 'learner', cohort: '2480', weeklyInterviewDone: true }, o);
  assert.equal(desk.reasons(L({ furthestDay: 10, lastActive: '2026-12-15' }), sch, t).filter((r) => r.k === 'stuck' || r.k === 'behind').length, 0);
  const r = desk.reasons(L({ furthestDay: 8, lastActive: '2026-12-16' }), sch, t)[0];
  assert.equal(r.k, 'stuck');
  assert.equal(r.t, 'Gone 2 class days');
  assert.equal(r.d, 'Last finished W2 D3');
});

test('weeks map to the six program sections', () => {
  assert.equal(desk.sectionOf(1).name, 'Foundation AI Engineering');
  assert.equal(desk.sectionOf(5).name, 'Agentic Systems');
  assert.equal(desk.sectionOf(7).name, 'Production AI Systems');
  assert.equal(desk.sectionOf(8).name, 'AI Observability');
  assert.equal(desk.sectionOf(9).name, 'Production and Security');
  assert.equal(desk.sectionOf(10).name, 'Delivery and Handover');
});

// ---- Delete a learner's data: asks the Worker what's stored, waits for the typed
// phrase and the ten-second hold, then sends the confirmation and drops the row.
function fakeEl() {
  const on = {};
  return {
    textContent: '', value: '', disabled: false, innerHTML: '',
    addEventListener(t, fn) { (on[t] ||= []).push(fn); },
    fire(t, e = {}) { return Promise.all((on[t] || []).map((fn) => fn({ preventDefault() {}, ...e }))); },
    focus() {}, setAttribute() {},
  };
}
function eraseHarness(responses) {
  const els = {};
  const sel = (s) => (els[s] ||= fakeEl());
  const d = fakeEl();
  d.open = false;
  d.showModal = () => { d.open = true; };
  d.close = () => { d.open = false; };
  d.querySelector = sel;
  d.querySelectorAll = () => [];
  const realDoc = globalThis.document, realTimeout = globalThis.setTimeout;
  const realInterval = globalThis.setInterval, realClear = globalThis.clearInterval;
  globalThis.document = { getElementById: () => d, activeElement: null };
  const timers = [], ticks = [];
  globalThis.setTimeout = (fn) => { timers.push(fn); return timers.length; };
  // The "Delete in N" countdown (trainer-additions.html section 6) ticks on an interval; the test drives it by hand.
  globalThis.setInterval = (fn) => { ticks.push(fn); return ticks.length; };
  globalThis.clearInterval = () => {};
  const calls = [];
  const state = globalThis.FDETrainerDesk._test.state;
  state.el = null;
  state.learners = [{ id: 'L1', name: 'Synthetic Learner', role: 'learner' }, { id: 'L2', name: 'Other', role: 'learner' }];
  let reloaded = 0;
  state.bridge = {
    reloadLearners: () => { reloaded++; },
    api: async (path, opts) => { const b = JSON.parse(opts.body); calls.push(b); return responses(b); },
  };
  return {
    d, sel, calls, state, timers, ticks, reloaded: () => reloaded,
    restore() { globalThis.document = realDoc; globalThis.setTimeout = realTimeout; globalThis.setInterval = realInterval; globalThis.clearInterval = realClear; },
  };
}

test('deleting a learner needs the typed phrase and the wait, then sends the confirmation', async () => {
  const notBefore = Date.now() + 60_000;
  const h = eraseHarness((b) => b.confirmId
    ? { ok: true, status: 200, data: { ok: true } }
    : { ok: true, status: 200, data: { ok: true, confirmId: 'c'.repeat(32), phrase: 'delete Synthetic Learner', notBefore, plan: { kv: 20, sessions: 2, parked: 0, langfuse: 7, d1: 0 } } });
  try {
    await globalThis.FDETrainerDesk.openErase({ id: 'L1', name: 'Synthetic Learner', role: 'learner' });
    assert.equal(h.sel('#dk-e-what').textContent, 'Stored now: 22 saved items on the platform, 7 AI call logs.');
    assert.equal(h.sel('#dk-e-phrase').textContent, 'delete Synthetic Learner');
    const input = h.sel('#dk-e-type'), btn = h.sel('button[type="submit"]');
    input.value = 'delete synthetic  learner';
    await input.fire('input');
    assert.equal(btn.disabled, true, 'still inside the ten-second hold');
    assert.match(btn.textContent, /^Delete in \d+$/, 'the button counts down the hold');
    assert.equal(h.ticks.length, 1, 'one countdown ticker');
    await h.sel('#dk-e-form').fire('submit');
    assert.equal(h.calls.length, 1, 'nothing sent before the hold ends');
    h.calls.length = 0;
  } finally { h.restore(); }
  const h2 = eraseHarness((b) => b.confirmId
    ? { ok: true, status: 200, data: { ok: true } }
    : { ok: true, status: 200, data: { ok: true, confirmId: 'c'.repeat(32), phrase: 'delete Synthetic Learner', notBefore: 0, plan: { kv: 3 } } });
  try {
    await globalThis.FDETrainerDesk.openErase({ id: 'L1', name: 'Synthetic Learner', role: 'learner' });
    const input = h2.sel('#dk-e-type'), btn = h2.sel('button[type="submit"]');
    input.value = 'delete someone else';
    await input.fire('input');
    assert.equal(btn.disabled, true, 'wrong phrase');
    input.value = 'Delete Synthetic Learner';
    await input.fire('input');
    assert.equal(btn.disabled, false);
    await h2.sel('#dk-e-form').fire('submit');
    assert.deepEqual(h2.calls[1], { id: 'L1', confirmId: 'c'.repeat(32), typed: 'Delete Synthetic Learner' });
    assert.deepEqual(h2.state.learners.map((l) => l.id), ['L2']);
    assert.equal(h2.reloaded(), 1);
    assert.equal(h2.d.open, false);
  } finally { h2.restore(); }
});

test('a failed delete keeps the learner and says nothing was removed', async () => {
  const h = eraseHarness((b) => b.confirmId
    ? { ok: false, status: 503, data: { ok: false } }
    : { ok: true, status: 200, data: { ok: true, confirmId: 'c'.repeat(32), phrase: 'delete Synthetic Learner', notBefore: 0, plan: {} } });
  try {
    await globalThis.FDETrainerDesk.openErase({ id: 'L1', name: 'Synthetic Learner', role: 'learner' });
    h.sel('#dk-e-type').value = 'delete Synthetic Learner';
    await h.sel('#dk-e-form').fire('submit');
    assert.equal(h.sel('#dk-e-err').textContent, 'Couldn’t delete. Nothing was removed.');
    assert.equal(h.state.learners.length, 2);
  } finally { h.restore(); }
});

test('a cohort with no start date still lists its own learners, so switching cohorts shows them', () => {
  const s = desk.state;
  s.cohorts = [{ slug: 'A1', label: 'A1' }, { slug: 'B2', label: 'B2' }];
  s.learners = [
    { id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', name: 'Test Learner', role: 'learner', cohort: 'A1', furthestDay: 3 },
    { id: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', name: 'Sample Person', role: 'learner', cohort: 'B2', furthestDay: 0 },
    { id: 'cccccccccccccccccccccccccccccccc', name: 'Practice Seat', role: 'practice', cohort: 'B2' },
  ];
  s.cohort = 'B2';
  const html = desk.undatedHTML();
  assert.match(html, /data-open="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"/);
  assert.doesNotMatch(html, /aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/);
  assert.doesNotMatch(html, /cccccccccccccccccccccccccccccccc/);
  s.cohort = 'A1';
  assert.match(desk.undatedHTML(), /data-open="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"/);
  s.learners = [];
  assert.match(desk.undatedHTML(), /No learners in this cohort yet/);
});

// ---- Class Zoom link in the cohort dates dialog: sent only when it changed, so saving dates
// never clears it; "" clears it on purpose. Fake links only.
test('cohort dates Save sends the Zoom link only when it changed', () => {
  const c = { slug: 'ALPHA', zoom: 'https://example.zoom.us/j/0' };
  assert.deepEqual(desk.scheduleBody(c, '2026-12-07', [], 'https://example.zoom.us/j/0'), { cohort: 'ALPHA', holidays: [], start: '2026-12-07' });
  assert.equal(desk.scheduleBody(c, '', [], '  https://zoom.us/j/1 ').zoom, 'https://zoom.us/j/1');
  assert.equal(desk.scheduleBody(c, '', [], '').zoom, '');
  assert.equal('zoom' in desk.scheduleBody({ slug: 'BRAVO' }, '', [], ''), false);
});

test('the dialog accepts only https Zoom links', () => {
  assert.ok(desk.zoomOk('https://example.zoom.us/j/0'));
  assert.ok(desk.zoomOk('https://zoom.us/j/1'));
  for (const bad of ['http://zoom.us/j/1', 'https://zoom.us.evil.example/j/1', 'https://notzoom.us/j/1', 'https://a:b@zoom.us/j/1', 'https://zoom.us:444/j/1', 'zoom.us/j/1', '']) {
    assert.equal(desk.zoomOk(bad), false, bad);
  }
});
