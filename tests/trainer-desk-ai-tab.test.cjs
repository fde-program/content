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
  assert.match(panel, /id="ai-card"/);
  assert.match(panel, /id="mk-root"/);
  assert.match(panel, /You never see what a learner wrote to the AI or what their apps sent\./);
  assert.match(PAGE, /<script src="model-key\.js"><\/script>/, 'trainers use the same key cards as learners');
  assert.match(PAGE, /window\.FDE_MODEL_KEY\.mount\(mk\)/);
});

test('AC-DESKAI-1 AI tab chart: 7 days ending today, lessons plus their own apps, missing days as zero, the cohort only', () => {
  const { T } = setup(burn());
  const cd = T.chartLines(burn(), '2480');
  assert.deepEqual([...cd.days], ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
  assert.deepEqual([...cd.lines.map((l) => l.name)], ['Marisol Example', 'Avery Example'], 'Kofi is in another cohort');
  const m = cd.lines[0];
  assert.deepEqual({ ...m.pts[6] }, { lessonUsd: 0.86, lessonN: 61, appUsd: 0.18, appN: 64 });
  assert.deepEqual({ ...m.pts[0] }, { lessonUsd: 0, lessonN: 0, appUsd: 0, appN: 0 }, 'a day with no use is zero');
  assert.equal(cd.lines[1].pts[0].lessonUsd, 0.21);
  assert.equal(cd.lines.find((l) => l.name === 'Avery Example').slot, 1, 'colors go by name, so a learner keeps theirs');
  assert.equal(cd.lines.find((l) => l.name === 'Marisol Example').slot, 2);
});

test('AI tab chart: past 4 learners the rest fold into Everyone else, in gray, and each learner drawn has a slot of their own', () => {
  const { T } = setup(burn());
  const many = { ...burn(), learners: Array.from({ length: 10 }, (_, i) => ({ id: String(i).repeat(32).slice(0, 32).replace(/\d/g, 'abcdef0123'[i]), name: 'Learner ' + i, cohort: '2480', today: { usd: i / 10, n: i }, trend: [{ date: '2026-12-15', usd: i / 10, n: i, byFeature: {} }] })) };
  const cd = T.chartLines(many, '2480');
  assert.deepEqual([...cd.lines.map((l) => l.name)], ['Learner 9', 'Learner 8', 'Learner 7', 'Everyone else']);
  const other = cd.lines.find((l) => l.other);
  assert.equal(other.slot, undefined, 'gray, never a learner color');
  assert.equal(Math.round(other.pts[6].lessonUsd * 10), 0 + 1 + 2 + 3 + 4 + 5 + 6, 'the seven others, summed');
  assert.deepEqual([...cd.lines.filter((l) => !l.other).map((l) => l.slot)].sort(), [1, 2, 3]);
  assert.equal(cd.all.length, 10, 'and the numbers by day keep every learner');
  assert.match(CSS, /--ai-s1:#257de0; --ai-s2:#f47230; --ai-s3:#00b894; --ai-s4:#f2a600; --ai-s5:#ee7fac; --ai-s6:#008a17; --ai-s7:#6a4ce2; --ai-s8:#ec4647;/, 'the reference palette in its fixed order');
  assert.match(CSS, /:root\[data-theme="dark"\] \.ai-viz \{ --ai-s1:#338ced;/, 'dark steps for the dark surface');
});

test('AI tab chart card: no legend beside the named lines, numbers by day behind one click, Spend and Requests, owner site meters', async () => {
  const s = setup(burn());
  await s.mount();
  const el = s.doc.getElementById('ai-chart');
  assert.equal(el.querySelector('#aic-h').textContent, 'AI use, last 7 days');
  assert.equal(el.querySelector('.ai-legend'), null);
  el.querySelector('#aic-box').clientWidth = 700;
  s.AI.drawChart();
  assert.deepEqual(el.querySelectorAll('#aic-svg .lbl').map((t) => t.textContent), ['Marisol Example', 'Avery Example'], 'each line is named at its end');
  assert.equal(el.querySelectorAll('#aic-ends li').length, 0, 'and only there');
  const tbl = el.querySelector('#aic-tbl');
  assert.equal(tbl.hidden, true);
  const btn = el.querySelector('#aic-tbl-btn');
  btn.click();
  assert.equal(tbl.hidden, false);
  assert.equal(btn.getAttribute('aria-expanded'), 'true');
  const day = (name) => el.querySelectorAll('#aic-tbl tbody tr').find((r) => r.querySelector('th').textContent === name).querySelectorAll('td');
  assert.equal(tbl.querySelectorAll('thead th').length, 8, 'the learner, then 7 days');
  assert.equal(tbl.querySelectorAll('tbody tr').length, 2, 'a row for each learner');
  assert.equal(day('Marisol Example').length, 7);
  assert.equal(day('Marisol Example')[6].textContent, '$1.04', 'today: Marisol lessons $0.86 plus apps $0.18');
  el.querySelectorAll('.seg button')[1].click();
  assert.equal(el.querySelectorAll('.seg button')[1].getAttribute('aria-pressed'), 'true');
  assert.equal(day('Marisol Example')[6].textContent, '125', 'requests: 61 lessons plus 64 apps');
  const site = s.doc.getElementById('ai-site');
  assert.equal(site.hidden, false);
  assert.equal(el.querySelector('#aic-site'), null, 'the site meters are not inside the AI use card');
  assert.match(site.textContent, /Whole site today/);
  assert.match(site.textContent, /Every cohort together/);
  assert.match(site.textContent, /Lessons: \$2\.31 of \$10\.00/);
  assert.match(site.textContent, /Learner apps: \$0\.62 of \$5\.00/);
  assert.match(site.textContent, /Trainer keys: \$0\.08 of \$5\.00/);
  const t = setup(burn(null));
  await t.mount();
  assert.equal(t.doc.getElementById('ai-site').hidden, true, 'other trainers see no site meters');
});

test('AI tab chart: draws one line per learner with end labels spaced apart once the tab has a width', async () => {
  const s = setup(burn());
  await s.mount();
  const box = s.doc.getElementById('aic-box');
  box.clientWidth = 700;
  s.doc.getElementById('aic-svg').clientHeight = 260;
  s.AI.drawChart();
  const svg = s.doc.getElementById('aic-svg');
  assert.equal(svg.querySelectorAll('.ln').length, 2);
  const labels = svg.querySelectorAll('.lbl');
  assert.deepEqual(labels.map((l) => l.textContent).sort(), ['Avery Example', 'Marisol Example']);
  const ys = labels.map((l) => Number(l.getAttribute('y'))).sort((a, b) => a - b);
  assert.ok(ys[1] - ys[0] >= 15, 'labels never overlap');
  assert.deepEqual(svg.querySelectorAll('.ln').map((l) => l.getAttribute('stroke')).sort(), ['var(--ai-s1)', 'var(--ai-s2)']);
});

test('AC-DESKAI-2 AI tab Today: lessons, their apps with requests and busiest minute, model key status, and only key dates', async () => {
  const s = setup(burn());
  await s.mount();
  const card = s.doc.getElementById('ai-card');
  const head = card.querySelectorAll('thead th').map((th) => th.textContent);
  assert.deepEqual(head, ['Learner', 'Lessons', 'Their apps', 'Status', 'Model key', 'Flags', 'Actions']);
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

test('AI tab: practice and trainer rows stay off the chart (only learner ids), and nothing reads chat text', () => {
  const { T } = setup(burn());
  const d = burn();
  d.learners.push({ id: 'trainer-1', name: 'Some Trainer', cohort: '2480', today: { usd: 1, n: 1 }, trend: [] });
  assert.equal(T.chartLines(d, '2480').lines.some((l) => l.name === 'Some Trainer'), false);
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
