'use strict';
/* The desk's AI tab, from the draft Charles approved on Dec 15 (fde-program/desk-ai-tab/index.html): "Give us an AI
   section as a tab on the training desk to represent each of the learners on a graph plus their other information for
   AI usage. Otherwise, trainers should also have a spot to generate & use their own key through the gateway", with his
   one change: "have a list of keys where the key itself is going to be hidden after the first generate ... should be the
   same for us". The chart reads the same /trainer/burn fields as the Today table and the learner panel (gateway PRs 114
   and 231). Names are made up. Runs with node --test, no browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Document } = require('./support/page-model.cjs');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SRC = read('assets/js/trainer-ai-use.js');
const PAGE = read('next/trainer.html');
const CSS = read('assets/css/trainer-desk.css');
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32);
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 12; i++) await tick(); }

function burn(site) {
  return {
    metered: true,
    site: site === null ? null : { date: '2026-12-15', usd: 2.31, n: 210, ceiling: 10, byFeature: { 'learner-gateway': { usd: 0.62, n: 223 }, 'trainer-gateway': { usd: 0.08, n: 14 } }, budgets: { learnerApps: 5, trainerKeys: 5 } },
    learners: [
      { id: B, name: 'Marisol Example', cohort: '2480', today: { usd: 0.86, n: 61, byFeature: { 'learner-gateway': { usd: 0.18, n: 64, req: 64, peak: 9 } } }, paused: null, limit: 1, uncapped: false,
        trend: [{ date: '2026-12-14', usd: 0.18, n: 19, byFeature: {} }, { date: '2026-12-15', usd: 0.86, n: 61, byFeature: { 'learner-gateway': { usd: 0.18, n: 64 } } }] },
      { id: A, name: 'Avery Example', cohort: '2480', today: { usd: 0.41, n: 38, byFeature: {} }, paused: null, limit: 1, uncapped: false,
        trend: [{ date: '2026-12-09', usd: 0.21, n: 22, byFeature: {} }] },
      { id: C, name: 'Kofi Example', cohort: '2481', today: { usd: 0.1, n: 3, byFeature: {} }, paused: null, limit: 1, uncapped: false, trend: [] },
    ],
    me: { trainerKey: { usd: 0.08, n: 3, req: 14 } },
    events: [],
  };
}
function setup(data, opts) {
  opts = opts || {};
  const doc = new Document('<html><body><div id="ai-chart"></div><div id="ai-card"></div><div id="ai-site" hidden></div></body></html>');
  const calls = [];
  const sent = [];
  const api = async (p, o) => {
    calls.push(p);
    if (o && o.method === 'POST') { sent.push({ p, body: JSON.parse(o.body) }); return { ok: true, status: 200, data: { ok: true, active: false } }; }
    // Today's service keeps no record of past days, so the cost view falls back to each learner's trend.
    if (p.startsWith('/trainer/burn/history')) return { ok: false, status: 404, data: { ok: false } };
    if (p.startsWith('/trainer/burn')) return { ok: true, status: 200, data };
    const id = decodeURIComponent((p.split('id=')[1] || ''));
    if (p.startsWith('/trainer/gateway?id=')) return { ok: true, status: 200, data: id === A ? { ok: true, active: true, expiresAt: '2026-12-17T20:00:00Z' } : id === B ? { ok: true, active: false, endedByTrainer: true } : { ok: true, active: false } };
    return { ok: false, status: 404 };
  };
  const ctx = { confirm: () => assert.fail('no browser box'), document: doc, URL, URLSearchParams, console, Date, setTimeout, clearTimeout, Promise };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: 'trainer-ai-use.js' });
  const AI = ctx.FDETrainerAI;
  const o = { api, cohort: () => opts.cohort || '2480', site: doc.getElementById('ai-site'), owner: () => true, label: (slug) => 'Batch ' + slug, open() {} };
  return { doc, calls, sent, AI, T: AI._test, mount: async () => { AI.mountRoster(doc.getElementById('ai-card'), o); AI.mountChart(doc.getElementById('ai-chart'), o); await settle(); } };
}

test('AC-DESKAI-1 AI tab: a tab of its own, Usage, after Roster, holding the chart, Today, Your model key and the privacy line', () => {
  const tabs = PAGE.match(/data-tab="(\w+)"/g).map((m) => m.slice(10, -1));
  assert.deepEqual(tabs, ['reports', 'ai', 'facts', 'logins', 'admin'], 'the approved order: Roster, Usage, Working assumptions, Logins, Admin');
  const panel = PAGE.slice(PAGE.indexOf('id="panel-ai"'), PAGE.indexOf('// ----- Logins panel'));
  assert.match(panel, /id="ai-chart"/);
  assert.doesNotMatch(panel, /id="ai-site"/, 'the whole site is a line and a caption now, not a strip');
  assert.match(panel, /id="ai-card"/);
  assert.match(panel, /id="mk-root"/);
  assert.match(panel, /You never see what a learner wrote to the AI or what their apps sent\./);
  assert.match(PAGE, /<script src="model-key\.js"><\/script>/, 'trainers use the same key cards as learners');
  assert.match(PAGE, /window\.FDE_MODEL_KEY\.mount\(mk\)/);
});

test('AC-DESKAI-1 AI tab cost: a cohort\u2019s own days come from the trends, Platform and their apps apart', () => {
  const { T } = setup(burn());
  const mine = burn().learners.filter((l) => l.cohort === '2480');
  const h = T.daysFromRows(mine);
  assert.equal(h.since, '2026-12-09', 'the record starts at the first day a trend holds');
  assert.deepEqual({ ...h.days['2026-12-15'].platform }, { usd: 0.86, n: 61 });
  assert.deepEqual({ ...h.days['2026-12-15'].apps }, { usd: 0.18, n: 64 }, 'their apps are their own, never added to Platform');
  assert.equal(h.days['2026-12-10'], undefined, 'a day with no row is absent, not a zero');
  const bs = T.SPANS.day.buckets('2026-12-15', '2026-12-15');
  assert.deepEqual([...T.lineOf(h, 'platform', 'usd', bs, false, 'days', '2026-12-15')], [0.21, 0, 0, 0, 0, 0.18, 0.86], 'inside the record a day with no row is a real zero');
  assert.deepEqual([...T.lineOf(h, 'apps', 'usd', bs, false, 'days', '2026-12-15')], [0, 0, 0, 0, 0, 0, 0.18]);
  assert.equal(T.lineOf(h, 'platform', 'usd', T.SPANS.day.buckets('2026-12-11', '2026-12-15'), false, 'days', '2026-12-15')[0], null, 'and before it, a gap');
  assert.match(CSS, /--ai-s1:#257de0; --ai-s2:#f47230;/, 'two lines, so two colors');
  assert.match(CSS, /:root\[data-theme="dark"\] \.ai-viz \{ --ai-s1:#338ced;/, 'dark steps for the dark surface');
});

test('AI tab cost card: two line graphs, the whole site as the owner\u2019s caption, numbers by day behind one click', async () => {
  const s2 = setup(burn());
  await s2.mount();
  const el = s2.doc.getElementById('ai-chart');
  assert.equal(el.querySelector('.ai-legend'), null);
  assert.deepEqual([...el.querySelectorAll('.mk-two h3').map((t) => t.textContent)], ['Platform', 'Their apps']);
  assert.deepEqual([...el.querySelectorAll('.mk-big').map((t) => t.textContent.trim())], ['$1.27 today', '$0.18 today'], 'each kind keeps its own total, today read from the meter itself');
  assert.deepEqual([...el.querySelectorAll('.mk-cap').map((t) => t.textContent)], [
    'Whole site: $2.31 of $10.',
    'Whole site: $0.62 of $5. Trainers\u2019 own keys: $0.08 of $5, their own budget.',
  ], 'every site budget, said apart and never added in');
  assert.equal(el.querySelector('#aic-tbl').hidden, true);
  el.querySelector('[data-cost-tbl]').click();
  assert.equal(el.querySelector('#aic-tbl').hidden, false);
  assert.equal(el.querySelector('[data-cost-tbl]').getAttribute('aria-expanded'), 'true');
  const line = (name) => el.querySelectorAll('#aic-tbl tbody tr').find((r) => r.querySelector('th').textContent === name).querySelectorAll('td');
  assert.equal(el.querySelectorAll('#aic-tbl thead th').length, 8, 'the line, then its seven days');
  assert.deepEqual([...el.querySelectorAll('#aic-tbl tbody th').map((t) => t.textContent)], ['Platform', 'Their apps'], 'a row each, never one summed row');
  assert.equal(line('Platform')[6].textContent, '$1.27', 'today, from the meter itself');
  assert.equal(line('Their apps')[6].textContent, '$0.18');
  el.querySelector('[data-cost-metric]').click();
  assert.equal(line('Platform')[6].textContent, '99');
  assert.equal(line('Their apps')[6].textContent, '64');
  const t = setup(burn(null));
  await t.mount();
  assert.deepEqual([...t.doc.getElementById('ai-chart').querySelectorAll('.mk-cap').map((x) => x.textContent)], [], 'other trainers see no site numbers');
});

test('AI tab cost: draws the cohort\u2019s own line with its limit marked, and no site line without a record', async () => {
  const s2 = setup(burn());
  await s2.mount();
  const box = s2.doc.getElementById('aic-platform');
  box.clientWidth = 700;
  s2.AI.drawChart();
  const svg = box.querySelector('svg');
  assert.equal(svg.querySelectorAll('.ln').length, 1, 'today\u2019s service keeps no record of the whole site by day');
  assert.deepEqual([...svg.querySelectorAll('.lbl').map((l) => l.textContent)], [], 'and one line needs no name');
  assert.deepEqual([...svg.querySelectorAll('.ln').map((l) => l.getAttribute('stroke'))], ['var(--ai-s2)']);
  assert.equal([...svg.querySelectorAll('.limt').map((t) => t.textContent)][0], 'Limit $10 a day', 'and the limit is marked');
});

test('AC-DESKAI-2 AI tab Today: lessons, their apps with requests and busiest minute, model key status, and only key dates', async () => {
  const s = setup(burn());
  await s.mount();
  const card = s.doc.getElementById('ai-card');
  const head = card.querySelectorAll('thead th').map((th) => th.textContent);
  assert.deepEqual([...head], ['Learner', 'Platform', 'Their apps', 'Status', 'Model key', 'Flags', 'Actions']);
  const rows = card.querySelectorAll('tbody tr');
  const mar = rows.find((r) => /Marisol/.test(r.textContent));
  assert.match(mar.textContent, /\$0\.18/);
  assert.match(mar.textContent, /64 requests, busiest minute 9/);
  assert.match(mar.textContent, /Ended by a trainer/);
  const av = rows.find((r) => /Avery/.test(r.textContent));
  assert.match(av.textContent, /Works until \w{3}/);
  assert.deepEqual(s.calls.filter((c) => c.startsWith('/trainer/gateway')).sort(), ['/trainer/gateway?id=' + A, '/trainer/gateway?id=' + B], 'only the shown cohort');
  await s.AI.renderRoster(); await settle();
  assert.equal(s.calls.filter((c) => c.startsWith('/trainer/gateway')).length, 2, 'each key is read once a minute at most');
  assert.doesNotMatch(SRC, /\/gateway\/key\/reveal/, 'the tab never shows a key');
});

test('AI tab: practice and trainer rows stay out of the cost and the table (only learner ids), and nothing reads chat text', async () => {
  const d = burn();
  d.learners.push({ id: 'trainer-1', name: 'Some Trainer', cohort: '2480', today: { usd: 1, n: 1 }, trend: [{ date: '2026-12-15', usd: 1, n: 1, byFeature: {} }] });
  const s2 = setup(d);
  await s2.mount();
  assert.doesNotMatch(s2.doc.getElementById('ai-card').textContent, /Some Trainer/);
  assert.equal(s2.doc.getElementById('ai-chart').querySelectorAll('.mk-big')[0].textContent.trim(), '$1.27 today', 'and their spend is not in the total');
  assert.doesNotMatch(SRC, /\b(r|row|l)\.(prompt|messages|content|text)\b/, 'no learner text is read');
});

test('AC-DESKAI-4 AI tab Today: End key on a live key only, asks first, then ends it through the trainer revoke route (Charles, Dec 15: "yes it should")', async () => {
  const s = setup(burn());
  await s.mount();
  const card = s.doc.getElementById('ai-card');
  const rows = card.querySelectorAll('tbody tr');
  assert.ok(rows.find((r) => /Avery/.test(r.textContent)).querySelector('[data-ai-endkey]'), 'a live key gets End key');
  assert.equal(rows.find((r) => /Marisol/.test(r.textContent)).querySelector('[data-ai-endkey]'), null, 'an ended key gets none');
  card.querySelector('[data-ai-endkey]').click(); await settle();
  assert.match(card.querySelector('.us-ask').textContent, /End Avery Example’s model key now\?/);
  assert.equal(s.sent.length, 0, 'the question ends nothing');
  card.querySelector('[data-us="no"]').click(); await settle();
  assert.equal(card.querySelector('.us-ask'), null);
  assert.equal(s.sent.length, 0, 'saying no to the question ends nothing');
  card.querySelector('[data-ai-endkey]').click(); await settle();
  card.querySelector('[data-us="go"]').click(); await settle();
  assert.deepEqual(s.sent.map((x) => [x.p, x.body.id]), [['/trainer/gateway/revoke', A]]);
  assert.match(card.textContent, /Ended\. Avery Example can make a new key/);
});

test('AC-DESKAI-7 Their apps: spend under a cent shows, and requests that got no answer show', async () => {
  const d = burn();
  d.learners[0].today.byFeature['learner-gateway'] = { usd: 0.0042, n: 12, req: 300, peak: 20 };
  d.learners[1].today.byFeature = { 'learner-gateway': { usd: 0.0004, n: 5, req: 5, peak: 1 } };
  const s = setup(d);
  await s.mount();
  const rows = s.doc.getElementById('ai-card').querySelectorAll('tbody tr');
  const mar = rows.find((r) => /Marisol/.test(r.textContent));
  assert.match(mar.textContent, /\$0\.004/, 'not $0.00');
  assert.match(mar.textContent, /300 requests, 12 answered, busiest minute 20/);
  const av = rows.find((r) => /Avery/.test(r.textContent));
  assert.match(av.textContent, /under \$0\.001/);
  assert.match(av.textContent, /5 requests, busiest minute 1/, 'no answered count when every request was answered');
});
