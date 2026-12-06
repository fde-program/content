'use strict';
/* Trainer side of the client leads and the banner composer: the pure helpers,
   the desk's scope-change markers and Needs you ordering, and the page wiring.
   Runs with node --test, no browser. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
function load(files, extra) {
  const ctx = { URL, URLSearchParams, console, setInterval() {}, clearInterval() {}, ...extra };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32);

test('banner links: https or a page on this site, nothing else', () => {
  const t = load(['assets/js/trainer-leads.js']).FDETrainerLeads._test;
  assert.deepEqual({ ...t.bannerLink('') }, { ok: true, value: '' });
  assert.equal(t.bannerLink('/weeks/w01/').value, '/weeks/w01/');
  assert.equal(t.bannerLink('https://github.com/fde-program').value, 'https://github.com/fde-program');
  for (const bad of ['javascript:alert(1)', 'http://plain.example', '//evil.example', '/\\evil', '/a b', 'data:text/html,x', '/' + 'x'.repeat(301)]) {
    assert.equal(t.bannerLink(bad).ok, false, `should refuse ${bad}`);
  }
});

test('failures are worded for trainers, dark services included', () => {
  const f = load(['assets/js/trainer-leads.js']).FDETrainerLeads._test.failWord;
  assert.match(f({ status: 503, data: { error: 'leads_disabled' } }, 'x'), /aren't switched on/);
  assert.match(f({ status: 503, data: { error: 'notifications_database_missing' } }, 'x'), /banners can't be posted/);
  assert.match(f({ status: 400, data: { error: 'note_required' } }, 'x'), /Add a note/);
  assert.match(f({ status: 403, data: { error: 'forbidden_cohort' } }, 'x'), /cohorts you train/);
  assert.match(f({ status: 0, data: null }, 'x'), /unavailable/);
  assert.equal(f({ status: 500, data: null }, 'Fallback.'), 'Fallback.');
});

test('summary keeps only well-formed rows and groups them by learner', async () => {
  const L = load(['assets/js/trainer-leads.js']).FDETrainerLeads;
  const api = async (p) => {
    if (p.startsWith('/trainer/leads/scope-changes')) return { ok: true, status: 200, data: { ok: true, changes: [{ change_id: C, learner_id: A, summary: 's' }, { learner_id: '../x' }] } };
    if (p.startsWith('/trainer/leads/escalations')) return { ok: true, status: 200, data: { ok: true, escalations: [{ esc_id: C, learner_id: B, reason: 'distress' }] } };
    return { ok: false, status: 503, data: { ok: false, error: 'notifications_database_missing' } };
  };
  const s = await L.summary(api);
  assert.equal(s.leadsOn, true);
  assert.equal(s.bellOn, false);
  assert.equal(s.changes.length, 1);
  assert.equal(L.forLearner(s, A).scope, true);
  assert.equal(L.forLearner(s, B).scope, false);
  assert.equal(L.forLearner(s, B).escalations.length, 1);
  assert.equal(L.urgent('distress'), true);
  assert.equal(L.reasonWord('made_up'), 'Needs a trainer');
});

test('desk: an open escalation outranks pace, a scope change outranks behind', () => {
  const w = load(['assets/js/trainer-leads.js', 'assets/js/trainer-desk.js']);
  const D = w.FDETrainerDesk._test;
  D.state.today = '2026-12-11';
  D.state.lead = { changes: [{ change_id: C, learner_id: A, summary: 'Add SSO', week: 1 }], escalations: [{ esc_id: C, learner_id: B, reason: 'learner_flag', week: 1 }], markers: [] };
  const sch = D.schedule('2026-12-07', []), t = D.todayDay(sch);
  const behind = D.reasons({ id: A, furthestDay: 1, lastActive: '2026-12-11', weeklyInterviewDone: true }, sch, t);
  assert.equal(behind.map((r) => r.k).join(','), 'scope,behind');
  assert.equal(behind[0].tone, 'scope');
  const flagged = D.reasons({ id: B, furthestDay: 0, lastActive: null, weeklyInterviewDone: true }, sch, t);
  assert.equal(flagged[0].k, 'esc');
  assert.equal(flagged[0].t, 'Asked a trainer to look');
  assert.deepEqual({ ...D.focusOf('change:' + C) }, { change: C });
  assert.equal(D.focusOf('change:../x'), null);
});

test('bell links to /trainer/leads land on the trainer desk with the learner', () => {
  const h = load(['assets/js/notifications.js']).FDENotifications._test.safeHref;
  assert.equal(h('/trainer/leads?learner=' + A + '&change=' + C, ''), 'trainer.html?learner=' + A + '&change=' + C);
});

test('trainer-leads.js never writes through innerHTML', () => {
  assert.ok(!/\.innerHTML\s*=/.test(read('assets/js/trainer-leads.js')));
});

test('trainer.html loads the leads helper before the desk', () => {
  const html = read('trainer.html');
  const at = (n) => html.indexOf(n);
  assert.ok(at('assets/js/trainer-leads.js') > 0 && at('assets/js/trainer-leads.js') < at('assets/js/trainer-desk.js'));
  const css = read('assets/css/trainer-desk.css');
  for (const sel of ['.dk-lc-sc', '[data-tone="scope"]', '.tl-row', '.tl-msg--lead']) assert.ok(css.includes(sel), `trainer-desk.css needs ${sel}`);
});
