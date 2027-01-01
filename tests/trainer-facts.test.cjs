'use strict';
/* Working assumptions on the trainer desk (cohort fact log), from the draft Charles approved on Dec 15 ("Build it as
   drawn", fde-program/cohort-fact-log/draft/working-assumptions.html) with his two changes: the heading reads "Needs your
   call", and tier 3 shows as a count on the tab. The data shapes are fde-backend src/leads/facts-desk.js. Names are made
   up. Runs with node --test, no browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Document } = require('./support/page-model.cjs');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SRC = read('assets/js/trainer-facts.js');
const PAGE = read('next/trainer.html');
const CSS = read('next/trainer-facts.css');
const LEAD = read('next/client-lead.js');
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 12; i++) await tick(); }
const T0 = Date.UTC(2026, 11, 15, 19, 12); // Tue Dec 15 2:12 PM ET

function facts() {
  return [
    { id: 'f1', cohort: '2480', label: 'Claims a day at peak', category: 'volume', kind: 'number', value: '1,200', status: 'assumed', origin: 'stakeholder', tier: 3,
      reason: 'Two sources disagree by a lot.', proposed: '4,000', needsCall: true, hisCall: null,
      sources: [{ url: 'https://example.org/report', title: 'Industry report', quote: 'about 4,000 claims a day' }, { url: 'javascript:alert(1)', title: 'Bad link', quote: '' }],
      askers: [{ asker: 'as1', learnerId: 'L1', learner: 'Marisol Example', from: 'Wen', channel: 'chat', week: 2, told: '1,200', at: T0 - 3600e3, followedUpAt: null },
               { asker: 'as2', learnerId: 'L2', learner: 'Avery Example', from: 'Wen', channel: 'email', week: 2, told: '1,200', at: T0 - 1800e3, followedUpAt: null }],
      learners: 2, events: [{ at: T0 - 3600e3, who: 'Wen', action: 'assumed', from: null, to: '1,200', note: '' }, { at: T0 - 600e3, who: 'Research', action: 'researched', from: '1,200', to: '1,200', note: 'Sources disagree; your call.' }],
      createdAt: T0 - 3600e3, updatedAt: T0 - 600e3 },
    { id: 'f2', cohort: '2480', label: 'Policy document count', category: 'volume', kind: 'number', value: '210', status: 'confirmed', origin: 'stakeholder', tier: 1,
      reason: 'Matches the doc store size.', proposed: null, needsCall: false, sources: [{ url: 'https://example.org/a', title: 'A', quote: 'q' }],
      askers: [{ asker: 'as3', learnerId: 'L1', learner: 'Marisol Example', from: 'Agnes', channel: 'chat', at: T0 - 7200e3, followedUpAt: null }],
      learners: 1, events: [{ at: T0 - 7200e3, who: 'Agnes', action: 'assumed', from: null, to: '210', note: '' }], createdAt: T0 - 7200e3, updatedAt: T0 - 7000e3 },
    { id: 'f3', cohort: '2480', label: 'Retention period', category: 'policy', kind: 'text', value: '7 years', status: 'confirmed', origin: 'stakeholder', tier: 2,
      reason: 'Research found the state rule.', proposed: null, needsCall: false, sources: [],
      askers: [{ asker: 'as4', learnerId: 'L2', learner: 'Avery Example', from: 'Rowan', channel: 'email', at: T0 - 9000e3, followedUpAt: T0 - 5000e3 }],
      learners: 1, events: [{ at: T0 - 9000e3, who: 'Rowan', action: 'assumed', from: null, to: '5 years', note: '' }, { at: T0 - 5000e3, who: 'Rowan', action: 'researched', from: '5 years', to: '7 years', note: 'Follow-up sent.' }],
      createdAt: T0 - 9000e3, updatedAt: T0 - 5000e3 },
    { id: 'f4', cohort: '2480', label: 'Old SLA', kind: 'text', value: '2 hours', status: 'removed', tier: 3, needsCall: false, sources: [], askers: [], learners: 0, events: [], createdAt: 1, updatedAt: 2 },
    { id: 'f5', cohort: '2481', label: 'Other cohort fact', kind: 'text', value: 'x', status: 'assumed', tier: 3, needsCall: true, sources: [], askers: [], learners: 0, events: [], createdAt: 1, updatedAt: 2 },
  ];
}
function setup(opts) {
  opts = opts || {};
  const doc = new Document('<html><body><button id="tab-facts"><span id="tab-facts-n"></span></button><div id="facts-root"></div></body></html>');
  const calls = [], posts = [];
  let data = { ok: true, facts: facts(), needsCall: 2, schedule: { fromHour: 8, toHour: 18, nextRun: T0 + 18 * 60e3, on: true } };
  if (opts.data) data = opts.data(data);
  const api = async (p, o) => {
    calls.push(p);
    if (o && o.method === 'POST') {
      const b = JSON.parse(o.body); posts.push(b);
      if (b.confirm || b.action === 'keep' || b.action === 'official') return { ok: true, status: 200, data: { ok: true, status: b.action === 'remove' ? 'removed' : 'official', value: b.value || '4,000', sent: 2, held: 0 } };
      return { ok: true, status: 200, data: { ok: true, preview: true, value: b.value || '4,000', drafts: [
        { learner: 'L1', channel: 'chat', subject: '', body: 'Quick correction: it is closer to 4,000 a day.', ok: true },
        { learner: 'L2', channel: 'email', subject: 'Re: Claims volume', body: 'Correction on the figure I gave you.', ok: true }] } };
    }
    if (p === '/trainer/leads/facts') return opts.fail ? { ok: false, status: opts.fail, data: {} } : { ok: true, status: 200, data };
    if (p.startsWith('/trainer/leads/fact/conversation') && opts.convo && opts.convo.length) return opts.convo.shift();
    if (p.startsWith('/trainer/leads/fact/conversation')) return { ok: true, status: 200, data: { ok: true, reply: { id: 'm2', at: T0 - 3500e3, from: 'lead', who: 'Wen', channel: 'chat', body: 'Plan for about 1,200 a day.' }, before: [{ id: 'm1', at: T0 - 3600e3, from: 'learner', channel: 'chat', body: 'How many claims a day at peak?' }] } };
    return { ok: false, status: 404 };
  };
  const ctx = { document: doc, console, Date, setTimeout, clearTimeout, Promise, Intl, JSON, encodeURIComponent };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: 'trainer-facts.js' });
  const F = ctx.FDETrainerFacts;
  const root = doc.getElementById('facts-root');
  return { doc, root, calls, posts, F, T: F._test, mount: async () => { F.mount(root, { api, cohort: () => opts.cohort || '2480' }); await settle(); } };
}
const txt = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
const btns = (root, re) => root.querySelectorAll('button').filter((b) => re.test(txt(b)));

test('FACTS-1 page: a Working assumptions tab after AI with a count, its panel, script and stylesheet', () => {
  const tabs = PAGE.match(/data-tab="(\w+)"/g).map((m) => m.slice(10, -1));
  assert.deepEqual(tabs, ['reports', 'ai', 'facts', 'logins', 'admin']);
  assert.match(PAGE, /id="tab-facts"[^>]*>Working assumptions <span class="num tab-n" id="tab-facts-n"><\/span>/);
  assert.match(PAGE, /id="panel-facts" role="tabpanel" aria-labelledby="tab-facts" data-panel="facts" hidden/);
  assert.match(PAGE, /<script src="\.\.\/assets\/js\/trainer-facts\.js"><\/script>/);
  assert.match(PAGE, /<link rel="stylesheet" href="trainer-facts\.css">/);
  assert.match(PAGE, /mountFacts\(\);/, 'mounted with the desk, so the count shows before the tab opens');
});

test('FACTS-2 Needs your call: tier 3 cards for the desk cohort only, actions as drawn, count on the tab', async () => {
  const s = setup(); await s.mount();
  assert.equal(txt(s.root.querySelector('#fa-need-h')), 'Needs your call 1');
  const cards = s.root.querySelectorAll('.wa-need .al');
  assert.equal(cards.length, 1, 'the 2481 fact is another cohort');
  const c = cards[0];
  assert.equal(txt(c.querySelector('.al-name')), 'Claims a day at peak');
  assert.match(txt(c.querySelector('.wa-two')), /Working\s*1,200\s*Research\s*4,000/);
  assert.equal(txt(c.querySelector('[data-fa-convo]')), 'Show conversation: Claims a day at peak, 2 asked');
  assert.deepEqual(c.querySelectorAll('.al-acts button').map(txt), ['Keep', 'Use research', 'Edit', 'Remove'].map((w) => w + ': Claims a day at peak'));
  assert.equal(txt(s.doc.getElementById('tab-facts-n')), '1');
  assert.match(txt(s.root), /Next research run Tue 2:30 PM/);
});

test('FACTS-3 Settled list: filters with counts, removed last, one line each, "was", and tier and follow-up in the side panel', async () => {
  const s = setup(); await s.mount();
  assert.deepEqual(s.root.querySelectorAll('[data-fa-filter]').map(txt), ['All 3', 'Confirmed 2', 'Official 0', 'Removed 1']);
  const rows = s.root.querySelectorAll('.wa-list .wa-row');
  assert.deepEqual(rows.map((r) => r.getAttribute('data-status')), ['confirmed', 'confirmed', 'removed']);
  const ret = rows.find((r) => /Retention period/.test(txt(r)));
  assert.match(txt(ret.querySelector('.wa-val')), /^7 years was 5 years$/);
  assert.deepEqual(ret.querySelectorAll('.al-acts button').map(txt), ['Make official', 'Edit', 'Remove'].map((w) => w + ': Retention period'));
  ret.querySelector('[data-fa-convo]').click(); await settle();
  assert.match(txt(s.root.querySelector('#fa-sheet')), /Tier 2, follow-up sent on its own\.\s*Sent by Rowan, Tue 12:48 PM\./);
  rows.find((r) => /Policy document count/.test(txt(r))).querySelector('[data-fa-convo]').click(); await settle();
  assert.match(txt(s.root.querySelector('#fa-sheet')), /None needed: the figure held/);
  assert.equal(txt(rows[2].querySelector('[data-fa-convo]')), 'Show history: Old SLA', 'no one asked, so it promises no conversation');
  assert.equal(rows[2].querySelectorAll('.al-acts button').length, 0, 'a removed fact has no actions');
  s.root.querySelector('[data-fa-filter="removed"]').click(); await settle();
  assert.equal(s.root.querySelectorAll('.wa-list .wa-row').length, 1);
});

test('FACTS-4 Keep and Make official save at once with no email; Use opens the correction drafts first', async () => {
  const s = setup(); await s.mount();
  btns(s.root, /^Keep:/)[0].click(); await settle();
  assert.deepEqual(s.posts[0], { id: 'f1', action: 'keep' });
  assert.match(txt(s.root.querySelector('[data-fa-toast]')), /No email: learners already have it\./);
  btns(s.root, /^Use research:/)[0].click(); await settle();
  assert.deepEqual(s.posts[1], { id: 'f1', action: 'use_research' }, 'preview first, nothing sent');
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.equal(dlg.open, true);
  assert.match(txt(dlg.querySelector('[data-fa-h]')), /^Change claims a day at peak$/);
  assert.match(txt(dlg.querySelector('[data-fa-lede]')), /Learners were told 1,200\. Wen sends this correction/);
  const drafts = dlg.querySelectorAll('.wa-drafts li');
  assert.equal(drafts.length, 2);
  assert.match(txt(drafts[0]), /To\s*Marisol Example/);
  assert.match(txt(drafts[1]), /To\s*Avery Example\s*Subject\s*Re: Claims volume/);
  assert.equal(dlg.querySelector('[data-fa-send]').disabled, false);
  await s.T.send(); await settle();
  assert.deepEqual(s.posts[2], { id: 'f1', action: 'use_research', confirm: true });
  assert.match(txt(s.root.querySelector('[data-fa-toast]')), /Claims a day at peak is now 4,000\. The correction went to 2 learners\./);
  assert.equal(dlg.open, false);
});

test('FACTS-5 Edit keeps Send off until the value changes; Remove marks removed, never deletes', async () => {
  const s = setup(); await s.mount();
  const ed = btns(s.root, /^Edit:/)[0]; ed.click(); await settle();
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.equal(dlg.querySelector('[data-fa-send]').disabled, true, 'unchanged value: nothing to send');
  assert.equal(s.posts.length, 0);
  dlg.querySelector('[data-fa-val]').value = '2,500';
  s.T.preview(); await settle();
  assert.deepEqual(s.posts[0], { id: 'f1', action: 'edit', value: '2,500' });
  assert.equal(dlg.querySelector('[data-fa-send]').disabled, false);
  dlg.querySelector('[data-fa-cancel]').click();
  assert.equal(dlg.open, false);
  assert.equal(s.doc.activeElement, ed, 'focus returns to the button that opened it');
  btns(s.root, /^Remove:/)[0].click(); await settle();
  assert.equal(txt(dlg.querySelector('[data-fa-send]')), 'Send and remove');
  assert.equal(dlg.querySelector('[data-fa-valwrap]').hidden, true);
  assert.deepEqual(s.posts[1], { id: 'f1', action: 'remove' });
  assert.ok(!/method:\s*"DELETE"|action:\s*"delete"/i.test(SRC), 'the module never calls a delete');
});

test('FACTS-6 the conversation opens in a side panel, is read only then, and the panel gives the focus back', async () => {
  const s = setup(); await s.mount();
  const sheet = s.root.querySelector('#fa-sheet'), one = () => s.root.querySelector('[data-fa-convo="f1"]'), card = () => one().closest('li');
  const reads = () => s.calls.filter((c) => c.includes('conversation'));
  assert.equal(sheet.hidden, true);
  assert.equal(reads().length, 0);
  one().click(); await settle();
  assert.deepEqual(reads(), ['/trainer/leads/fact/conversation?asker=as1']);
  assert.equal(sheet.hidden, false);
  assert.equal(s.doc.activeElement, sheet.querySelector('h2'));
  assert.equal(txt(sheet.querySelector('h2')), 'Claims a day at peak');
  assert.ok(card().hasAttribute('data-open'), 'the card it belongs to is outlined');
  assert.equal(one().getAttribute('aria-expanded'), 'true');
  assert.match(txt(sheet), /Only trainers see this\. Learners aren’t told\./);
  assert.match(txt(sheet), /Marisol Example in chat, Tue 1:12 PM\s*How many claims a day at peak\?/);
  assert.match(txt(sheet), /Asked by\s*Marisol Example \(Tue 1:12 PM\) and Avery Example \(Tue 1:42 PM\)\. Given by Wen\./);
  assert.match(txt(sheet), /History.*Research: Sources disagree; your call\./);
  const links = sheet.querySelectorAll('.wa-src a');
  assert.equal(links.length, 1, 'a non-https source is dropped');
  assert.equal(links[0].getAttribute('rel'), 'noopener noreferrer');
  s.F.rerender();
  assert.ok(card().hasAttribute('data-open'), 'a redraw under it keeps the panel open');
  s.doc.dispatch('keydown', { key: 'Escape', target: s.doc.body, preventDefault() {} });
  assert.equal(sheet.hidden, true);
  assert.equal(s.doc.activeElement, one(), 'focus goes back to the button, even after a redraw');
  assert.ok(!card().hasAttribute('data-open'));
  one().click(); await settle();
  assert.equal(reads().length, 1, 'read once');
  s.root.querySelector('[data-fa-convo="f2"]').click(); await settle();
  assert.equal(txt(sheet.querySelector('h2')), 'Policy document count', 'another one takes the panel over');
  assert.equal(s.root.querySelectorAll('li[data-open]').length, 1);
  sheet.querySelector('[data-fa-sheet-x]').click();
  assert.equal(sheet.hidden, true);
});

test('FACTS-6b a conversation that failed to load says so, and opening it again asks again', async () => {
  const s = setup({ convo: [{ ok: false, status: 500 }] }); await s.mount();
  const b = s.root.querySelector('[data-fa-convo="f1"]'), sheet = s.root.querySelector('#fa-sheet');
  b.click(); await settle();
  assert.match(txt(sheet), /couldn’t be loaded/);
  b.click(); b.click(); await settle();
  assert.match(txt(sheet), /How many claims a day at peak\?/);
});

test('FACTS-7 empty, expired and off states say so plainly', async () => {
  let s = setup({ data: (d) => Object.assign(d, { facts: [] }) }); await s.mount();
  assert.match(txt(s.root), /Nothing waits on you\./);
  assert.equal(txt(s.doc.getElementById('tab-facts-n')), '', 'no count when nothing waits');
  s = setup({ fail: 403 }); await s.mount();
  assert.match(txt(s.root), /trainer session has expired/);
  s = setup({ data: (d) => Object.assign(d, { schedule: { on: false } }) }); await s.mount();
  assert.match(txt(s.root), /The fact log is off on the server/);
});

test('FACTS-8 text is escaped: a figure or quote with markup shows as text', async () => {
  const s = setup({ data: (d) => { d.facts[1].value = '<img src=x onerror=alert(1)>'; return d; } }); await s.mount();
  assert.equal(s.root.querySelectorAll('img').length, 0);
  assert.match(txt(s.root), /<img src=x onerror=alert\(1\)>/);
});

test('FACTS-9 styles are scoped to the panel and the tab, and the client page warns about the 8 AM–6 PM window', () => {
  const sel = CSS.replace(/\/\*[\s\S]*?\*\//g, '').match(/(^|})\s*([^{}@]+)\{/g).map((m) => m.replace(/^}?\s*/, '').replace(/\{$/, '').trim())
    .filter((x) => !/^(from|to)$/.test(x));
  const loose = sel.filter((x) => x.split(',').some((p) => !/^(#panel-facts|\.tr-tabs|\.tr-tab)/.test(p.trim())));
  assert.deepEqual(loose, [], 'every rule is under #panel-facts or the tab row');
  assert.match(LEAD, /Your client team works 8 AM to 6 PM ET on weekdays, so if someone gives you a working figure late in the day, they'll confirm it or send a correction the next morning\./);
});

/* Charles, Dec 30: "The correction couldn't be drafted, try again, right? I'm not able to save it." The page's own
   request helper dropped the sign-in key when a call brought its own headers, so the service refused every action. */
test('FACTS-10 every request from the desk carries the sign-in key, with or without its own headers', async () => {
  const src = PAGE.match(/async function deskApi\([\s\S]*?\n {2}\}/)[0], sent = [];
  const ctx = { RUN: 'https://run.test', authHeaders: () => ({ 'content-type': 'application/json', Authorization: 'Bearer key' }), fetch: async (url, init) => { sent.push(init); return { ok: true, status: 200, json: async () => ({ ok: true }) }; } };
  vm.createContext(ctx);
  const api = vm.runInContext('(' + src + ')', ctx);
  for (const opts of [undefined, { method: 'POST', body: '{}' }, { method: 'POST', body: '{}', headers: { 'x-extra': '1' } }]) assert.equal((await api('/trainer/leads/facts/action', opts)).ok, true);
  assert.deepEqual(sent.map((s) => [s.method, s.headers.Authorization]), [[undefined, 'Bearer key'], ['POST', 'Bearer key'], ['POST', 'Bearer key']]);
  assert.equal(sent[2].headers['x-extra'], '1');
});

test('FACTS-11 a filter that hides the open row closes its panel, and the focus stays on the filter', async () => {
  const s = setup(); await s.mount();
  s.root.querySelector('[data-fa-convo="f2"]').click(); await settle();
  s.root.querySelector('[data-fa-filter="removed"]').click(); await settle();
  assert.equal(s.root.querySelector('#fa-sheet').hidden, true);
  assert.equal(s.doc.activeElement.getAttribute('data-fa-filter'), 'removed');
});

test('FACTS-12 with no next run the page still says when research runs, and that nothing is emailed first', async () => {
  const s = setup({ data: (d) => Object.assign(d, { schedule: { fromHour: 8, toHour: 18, on: true } }) }); await s.mount();
  assert.match(txt(s.root), /Research runs every 30 min, 8 AM–6 PM ET weekdays\./);
  assert.match(txt(s.root), /nothing is emailed before you do\./);
});
