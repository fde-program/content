'use strict';
/* Decisions on the trainer desk: figures that need a call, other questions the service sends, and the settled figures. From the draft Charles approved on Dec 15 ("Build it as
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
      if (p === '/trainer/leads/flags/decide' && opts.late) return { ok: false, status: 409, data: { ok: false, error: 'decided', message: 'This one changed a moment ago. Nothing was saved.' } };
      if (p === '/trainer/leads/flags/decide') return { ok: true, status: 200, data: /^(ask|approve)$/.test(b.choice) && !b.confirm ? { ok: true, preview: true, drafts: [{ learner: 'L2', to: 'Avery Example', from: 'Wen Example', channel: 'email', subject: 'Re: Letter', body: 'Hi Avery, one more question.', ok: true }] } : { ok: true, choice: b.choice, sent: /^(ask|approve)$/.test(b.choice) ? 1 : 0 } };
      if (b.confirm || b.action === 'keep' || b.action === 'official') return { ok: true, status: 200, data: { ok: true, status: b.action === 'remove' ? 'removed' : 'official', value: b.value || '4,000', sent: 2, held: 0 } };
      return { ok: true, status: 200, data: { ok: true, preview: true, value: b.value || '4,000', drafts: [
        { learner: 'L1', from: 'Wen Example', channel: 'chat', subject: '', body: 'Quick correction: it is closer to 4,000 a day.', ok: true },
        { learner: 'L2', from: 'Wen Example', channel: 'email', subject: 'Re: Claims volume', body: 'Correction on the figure I gave you.', ok: opts.held ? false : true }].slice(opts.told === 0 ? 2 : 0) } };
    }
    if (p === '/trainer/leads/facts') return opts.fail ? { ok: false, status: opts.fail, data: {} } : { ok: true, status: 200, data };
    if (p.startsWith('/trainer/leads/fact/conversation') && opts.convo && opts.convo.length) return opts.convo.shift();
    if (/^\/trainer\/leads\/(fact|flag)\/conversation/.test(p)) return { ok: true, status: 200, data: { ok: true, reply: { id: 'm2', at: T0 - 3500e3, from: 'lead', who: 'Wen', channel: 'chat', body: 'Plan for about 1,200 a day.' }, before: [{ id: 'm1', at: T0 - 3600e3, from: 'learner', channel: 'chat', body: 'How many claims a day at peak?' }] } };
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

test('FACTS-1 page: a Decisions tab after AI with a count, its panel, script and stylesheet', () => {
  const tabs = PAGE.match(/data-tab="(\w+)"/g).map((m) => m.slice(10, -1));
  assert.deepEqual(tabs, ['reports', 'ai', 'facts', 'logins', 'admin']);
  assert.match(PAGE, /id="tab-facts"[^>]*>Decisions <span class="num tab-n" id="tab-facts-n"><\/span>/);
  assert.match(PAGE, /id="panel-facts" role="tabpanel" aria-labelledby="tab-facts" data-panel="facts" hidden/);
  assert.match(PAGE, /<script src="\.\.\/assets\/js\/trainer-facts\.js"><\/script>/);
  assert.match(PAGE, /<link rel="stylesheet" href="trainer-facts\.css">/);
  assert.match(PAGE, /mountFacts\(\);/, 'mounted with the desk, so the count shows before the tab opens');
});

const card = (s, id) => s.root.querySelectorAll('.dc').find((c) => c.getAttribute('data-fa-card') === id);
const marks = (n) => n.querySelectorAll('mark').map(txt);

test('FACTS-2 Needs your call: the title is the question, who asked and why under it, both answers, and two buttons that name the choice', async () => {
  const s = setup({ data: (d) => { d.facts[0].question = 'How many claims come in on a peak day?'; return d; } }); await s.mount();
  assert.equal(txt(s.root.querySelector('#fa-need-h')), 'Needs your call 1');
  assert.equal(s.root.querySelectorAll('.dc').length, 1, 'the 2481 fact is another cohort');
  const c = card(s, 'f1');
  assert.equal(txt(c.querySelector('h3')), 'How many claims come in on a peak day?');
  assert.equal(txt(c.querySelector('.dc-why')), 'Marisol Example and Avery Example asked Wen. Two sources disagree by a lot.');
  assert.deepEqual(c.querySelectorAll('.dc-two dt').map(txt), ['Learners were told', 'Research found']);
  assert.deepEqual(c.querySelectorAll('.dc-two dd').map(txt), ['1,200', '4,000']);
  assert.deepEqual(c.querySelectorAll('.dc-acts button').map(txt), ['Keep 1,200', 'Use 4,000']);
  assert.equal(txt(s.doc.getElementById('tab-facts-n')), '1');
  assert.match(txt(s.root), /Next research run Tue 2:30 PM/);
});

test('FACTS-2b a service that sends no question yet still gets a card, and a long or missing answer gets a button that reads', async () => {
  const s = setup({ data: (d) => { d.facts[0].value = 'Not needed this week; put it in your backlog.'; d.facts[0].proposed = null; return d; } }); await s.mount();
  const c = card(s, 'f1');
  assert.equal(txt(c.querySelector('h3')), 'Claims a day at peak');
  assert.match(txt(c.querySelectorAll('.dc-two dd')[1]), /^No figure was found\.$/);
  assert.deepEqual(c.querySelectorAll('.dc-acts button').map(txt), ['Keep this answer', 'Use another one']);
});

test('FACTS-2c only the words that differ are marked, and two answers with nothing in common get no marks', () => {
  const { T } = setup(), cut = (a, b) => JSON.parse(JSON.stringify(T.diff(a, b))), two = (a, b) => cut(a, b).map((side) => side.filter((p) => p.on).map((p) => p.t.trim()));
  assert.deepEqual(two('1,200', '4,000'), [['1,200'], ['4,000']]);
  assert.deepEqual(two('About 3% a year', 'About 4% a year'), [['3%'], ['4%']]);
  assert.deepEqual(two('One clerk opens every letter on the day it arrives.', 'Two clerks open every letter on the day it arrives.'), [['One clerk opens'], ['Two clerks open']]);
  assert.deepEqual(two('Approve it.', 'Send it back.'), [['Approve it.'], ['Send it back.']]);
  assert.deepEqual(two('The same words.', 'The same words.'), [[], []]);
  assert.deepEqual(two('Keep the post in the blue cabinet.', 'Customers hear back before noon, whatever happens.'), [[], []]);
  for (const [a, b] of [['a  b c', 'a d c'], ['<b>x</b> y', 'z y']]) assert.deepEqual(cut(a, b).map((side) => side.map((p) => p.t).join('')), [a, b], 'no character is lost');
});

test('FACTS-2d opening a card shows the talk with times, what each choice does, the sources, history, and Edit and Remove', async () => {
  const s = setup(); await s.mount();
  const c = card(s, 'f1'), open = c.querySelector('h3 button'), more = c.querySelector('.dc-x');
  assert.deepEqual([open.getAttribute('aria-expanded'), more.hidden], ['false', true]);
  assert.equal(s.calls.filter((x) => x.includes('conversation')).length, 0, 'read only when opened');
  open.click(); await settle();
  assert.deepEqual([open.getAttribute('aria-expanded'), more.hidden, c.hasAttribute('data-open')], ['true', false, true]);
  assert.match(txt(more), /Marisol Example in chat, Tue 1:12 PM\s*How many claims a day at peak\?/);
  assert.match(txt(more), /Keep 1,200\s*It becomes official\. No email: learners already have it\./);
  assert.match(txt(more), /Use 4,000\s*It becomes official\. You read the correction first, then it goes to 2 learners\./);
  assert.match(txt(more), /Also asked by Avery Example \(Tue 1:42 PM\)\./);
  assert.equal(more.querySelectorAll('.wa-src a').length, 1, 'a non-https source is dropped');
  assert.match(txt(more), /Research: Sources disagree; your call\./);
  assert.deepEqual(more.querySelectorAll('.dc-own button').map(txt), ['Edit the figure', 'Remove it']);
  s.F.rerender();
  assert.ok(card(s, 'f1').hasAttribute('data-open'), 'a redraw keeps it open');
  card(s, 'f1').querySelector('.dc-why').click(); await settle();
  assert.equal(card(s, 'f1').querySelector('.dc-x').hidden, true, 'a click on the card closes it again');
  card(s, 'f1').querySelector('.dc-why').click(); await settle();
  card(s, 'f1').querySelector('.dc-x').click(); await settle();
  assert.equal(card(s, 'f1').querySelector('.dc-x').hidden, false, 'reading what is open never closes it');
  assert.equal(s.calls.filter((x) => x.includes('conversation')).length, 1, 'read once');
});

const QUESTION = { id: 'q|1', cohort: '2480', title: 'Should the letter to <b>Pat</b> go out?', why: 'Avery Example asked Wen, and two people answered.', learnerId: 'L2', learner: 'Avery Example', from: 'Wen', at: T0 - 9e6,
  sides: [{ label: 'First answer', text: 'Send it today.', note: 'The customer waits.' }, { label: 'Second answer', text: null, missing: 'The second answer wasn’t saved.' }],
  details: [{ label: 'Avery’s reason', text: null, missing: 'No reason was saved.' }], links: [{ label: 'The letter', url: 'https://example.org/letter' }, { label: 'Bad', url: 'javascript:alert(1)' }],
  choices: [{ id: 'leave', label: 'Yes, leave it', does: 'Nothing is sent.' }, { id: 'ask', label: 'Ask Avery', email: true, does: 'You read an email first.' }] };
const withQuestion = (more) => ({ data: (d) => Object.assign(d, { cards: [QUESTION, Object.assign({}, QUESTION, { id: 'q|2', cohort: '2481' })] }, more) });

test('FACTS-2e a question from the service is drawn the same way, oldest first, and says what wasn’t saved', async () => {
  const s = setup(withQuestion()); await s.mount();
  assert.equal(txt(s.root.querySelector('#fa-need-h')), 'Needs your call 2');
  assert.equal(txt(s.doc.getElementById('tab-facts-n')), '2');
  assert.deepEqual(s.root.querySelectorAll('.dc').map((c) => c.getAttribute('data-fa-card')), ['q|1', 'f1']);
  const c = card(s, 'q|1');
  assert.equal(txt(c.querySelector('h3')), 'Should the letter to <b>Pat</b> go out?');
  assert.deepEqual(c.querySelectorAll('.dc-two dd').map(txt), ['Send it today. The customer waits.', 'The second answer wasn’t saved.']);
  assert.deepEqual(marks(c), [], 'nothing to compare with');
  c.querySelector('h3 button').click(); await settle();
  assert.match(txt(c.querySelector('.dc-x')), /No reason was saved\./);
  assert.deepEqual(c.querySelectorAll('.dc-links a').map((a) => a.getAttribute('href')), ['https://example.org/letter']);
  assert.equal(c.querySelectorAll('.dc-own').length, 0, 'only a figure can be edited or removed');
  assert.deepEqual(s.calls.filter((x) => x.includes('conversation')), ['/trainer/leads/flag/conversation?id=q%7C1']);
});

test('FACTS-2f leaving it saves at once; asking shows the email, and sends only what was read, after the press', async () => {
  const s = setup(withQuestion()); await s.mount();
  btns(card(s, 'q|1'), /^Ask Avery/)[0].click(); await settle();
  assert.deepEqual(s.posts, [{ id: 'q|1', choice: 'ask' }]);
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.equal(dlg.open, true);
  assert.equal(dlg.querySelector('[data-fa-valwrap]').hidden, true);
  reads(dlg, [['Re: Letter', 'WE', 'Wen Example', 'To Avery Example', 'Not sent yet', 'Hi Avery, one more question.']]);
  assert.equal(txt(dlg.querySelector('[data-fa-send]')), 'Send this email');
  await s.T.send(); await settle();
  assert.deepEqual(s.posts[1], { id: 'q|1', choice: 'ask', confirm: true, body: 'Hi Avery, one more question.' });
  assert.match(txt(s.root.querySelector('[data-fa-toast]')), /The email went to Avery Example\./);
  btns(card(s, 'q|1'), /^Yes, leave it/)[0].click(); await settle();
  assert.deepEqual(s.posts[2], { id: 'q|1', choice: 'leave' });
  assert.match(txt(s.root.querySelector('[data-fa-toast]')), /Saved\. Nothing was sent\./);
});

// An email in the window reads like one in the inbox: subject, sender, who it's to, its state, the message. No table, no box.
function reads(dlg, want) {
  const mails = dlg.querySelectorAll('.wa-mail');
  assert.deepEqual(mails.map((m) => ['h2', '.wa-av', '.wa-mail-h b', '.wa-mail-h p span', '.wa-mail-h > span', '.wa-body'].map((q) => txt(q === '.wa-mail-h > span' ? m.querySelector('[data-fa-state]') : m.querySelector(q)))), want);
  assert.equal(dlg.querySelectorAll('dl').length, 0);
  assert.doesNotMatch(txt(dlg), /From|Subject|The email|drafted in/);
  assert.equal(dlg.querySelector('[data-fa-h]').hidden, true, 'the subject is the heading');
  assert.equal(dlg.getAttribute('aria-labelledby'), mails[0].querySelector('h2').getAttribute('id'));
}

const FINAL = [
  { id: 'leave', label: 'Keep both', does: 'Nothing is sent.' },
  { id: 'new', label: 'Use the new one', confirm: true, does: 'The older line comes off. This can’t be undone.', done: 'The older line is off the list. Nothing was sent.' },
  { id: 'approve', label: 'Approve it instead', email: true, send: 'Approve and send', sending: 'Sending approves it. This can’t be undone.', does: 'You read an email first. This can’t be undone.', done: 'It’s approved. The email went to Avery.' },
];
const withFinal = (more = {}) => { const o = withQuestion(), data = o.data; return { ...o, ...more, data: (d) => { const out = data(d); out.cards[0] = { ...out.cards[0], choices: FINAL }; return out; } }; };

test('FACTS-2h a choice with no undo opens a dialog that says what it does, and saves only after its own button', async () => {
  const s = setup(withFinal()); await s.mount();
  btns(card(s, 'q|1'), /^Use the new one/)[0].click(); await settle();
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.deepEqual([dlg.open, s.posts.length], [true, 0], 'opening it saves nothing');
  assert.equal(txt(dlg.querySelector('[data-fa-h]')), 'Use the new one');
  assert.deepEqual([dlg.querySelector('[data-fa-h]').hidden, dlg.querySelector('[data-fa-sending]').hidden, dlg.getAttribute('aria-labelledby')], [false, true, 'fa-dr-h']);
  assert.match(txt(dlg.querySelector('[data-fa-lede]')), /comes off\. This can’t be undone\./);
  const both = card(s, 'q|1').querySelectorAll('.dc-two dd').map(txt);
  assert.deepEqual(dlg.querySelectorAll('.dc-two dd').map(txt), both, 'both lines are there to read');
  assert.doesNotMatch(txt(dlg), /The email|Subject/);
  assert.equal(txt(dlg.querySelector('[data-fa-send]')), 'Use the new one');
  s.T.send(); s.T.send(); await settle();
  assert.deepEqual(s.posts, [{ id: 'q|1', choice: 'new', confirm: true }], 'pressed twice, asked once');
  assert.match(txt(s.root.querySelector('[data-fa-toast]')), /The older line is off the list\. Nothing was sent\./);
  assert.equal(dlg.open, false);
});

test('FACTS-2i an email that also changes the answer names both on its button and says both when it’s done', async () => {
  const s = setup(withFinal()); await s.mount();
  btns(card(s, 'q|1'), /^Approve it instead/)[0].click(); await settle();
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.equal(txt(dlg.querySelector('[data-fa-send]')), 'Approve and send');
  assert.equal(txt(dlg.querySelector('.dlg-acts [data-fa-sending]')), 'Sending approves it. This can’t be undone.', 'beside the buttons');
  assert.equal(dlg.querySelector('[data-fa-lede]').hidden, true, 'said once');
  reads(dlg, [['Re: Letter', 'WE', 'Wen Example', 'To Avery Example', 'Not sent yet', 'Hi Avery, one more question.']]);
  s.T.send(); s.T.send(); await settle();
  assert.deepEqual(s.posts.slice(1), [{ id: 'q|1', choice: 'approve', confirm: true, body: 'Hi Avery, one more question.' }]);
  assert.match(txt(s.root.querySelector('[data-fa-toast]')), /It’s approved\. The email went to Avery\./);
});

test('FACTS-2j a choice that came too late says so, can’t be pressed again, and closing it loads the cards again', async () => {
  const s = setup(withFinal({ late: true })); await s.mount();
  const loads = () => s.calls.filter((c) => c === '/trainer/leads/facts').length, was = loads();
  btns(card(s, 'q|1'), /^Use the new one/)[0].click(); await s.T.send(); await settle();
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.match(txt(dlg.querySelector('[data-fa-err]')), /changed a moment ago/);
  assert.equal(dlg.querySelector('[data-fa-send]').disabled, true);
  btns(dlg, /^Cancel/)[0].click(); await settle();
  assert.equal(loads(), was + 1);
});

test('FACTS-2g questions that couldn’t be read are named, and the page never says nothing waits', async () => {
  const s = setup({ data: (d) => Object.assign(d, { facts: [], cards: [], cardsFailed: true }) }); await s.mount();
  assert.match(txt(s.root), /Some questions and settled tickets couldn’t be loaded\. Reload the page to try again\./);
  assert.doesNotMatch(txt(s.root), /Nothing waits on you/);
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
  btns(s.root, /^Keep 1,200/)[0].click(); await settle();
  assert.deepEqual(s.posts[0], { id: 'f1', action: 'keep' });
  assert.match(txt(s.root.querySelector('[data-fa-toast]')), /No email: learners already have it\./);
  btns(s.root, /^Use 4,000/)[0].click(); await settle();
  assert.deepEqual(s.posts[1], { id: 'f1', action: 'use_research' }, 'preview first, nothing sent');
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.equal(dlg.open, true);
  assert.match(txt(dlg.querySelector('[data-fa-valwrap]')), /^Claims a day at peak\s*Learners were told 1,200\.$/);
  reads(dlg, [['Chat message', 'WE', 'Wen Example', 'To Marisol Example', 'Not sent yet', 'Quick correction: it is closer to 4,000 a day.'], ['Re: Claims volume', 'WE', 'Wen Example', 'To Avery Example', 'Not sent yet', 'Correction on the figure I gave you.']]);
  assert.equal(txt(dlg.querySelector('[data-fa-sending]')), 'Sending also makes 4,000 official.');
  assert.equal(txt(dlg.querySelector('[data-fa-send]')), 'Send 2 corrections');
  assert.equal(dlg.querySelector('[data-fa-send]').disabled, false);
  await s.T.send(); await settle();
  assert.deepEqual(s.posts[2], { id: 'f1', action: 'use_research', confirm: true });
  assert.match(txt(s.root.querySelector('[data-fa-toast]')), /Claims a day at peak is now 4,000\. The correction went to 2 learners\./);
  assert.equal(dlg.open, false);
});

test('FACTS-5 Edit keeps Send off until the value changes; Remove marks removed, never deletes', async () => {
  const s = setup(); await s.mount();
  const ed = card(s, 'f1').querySelector('[data-fa-act="edit"]'); ed.click(); await settle();
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.equal(dlg.querySelector('[data-fa-send]').disabled, true, 'unchanged value: nothing to send');
  assert.equal(dlg.querySelector('[data-fa-sending]').hidden, true, 'and nothing to say about sending');
  assert.equal(s.posts.length, 0);
  dlg.querySelector('[data-fa-val]').value = '2,500';
  s.T.preview(); await settle();
  assert.deepEqual(s.posts[0], { id: 'f1', action: 'edit', value: '2,500' });
  assert.equal(dlg.querySelector('[data-fa-send]').disabled, false);
  dlg.querySelector('[data-fa-cancel]').click();
  assert.equal(dlg.open, false);
  assert.equal(s.doc.activeElement, ed, 'focus returns to the button that opened it');
  card(s, 'f1').querySelector('[data-fa-act="remove"]').click(); await settle();
  assert.equal(txt(dlg.querySelector('[data-fa-send]')), 'Send and remove');
  assert.equal(dlg.querySelector('[data-fa-valwrap]').hidden, true);
  assert.equal(txt(dlg.querySelector('[data-fa-sending]')), 'Sending also removes “Claims a day at peak”. It stays on file.');
  assert.deepEqual(s.posts[1], { id: 'f1', action: 'remove' });
  assert.ok(!/method:\s*"DELETE"|action:\s*"delete"/i.test(SRC), 'the module never calls a delete');
});

test('FACTS-5b a figure nobody was told, and a correction the checks stopped: the line and the button promise no email that won’t go', async () => {
  const s = setup({ told: 0 }); await s.mount();
  btns(s.root, /^Use 4,000/)[0].click(); await settle();
  const dlg = s.root.querySelector('[data-fa-dlg]');
  assert.equal(dlg.querySelectorAll('.wa-mail').length, 0);
  assert.match(txt(dlg.querySelector('[data-fa-drafts]')), /No learner was told this figure, so no email goes out\./);
  assert.deepEqual([txt(dlg.querySelector('[data-fa-sending]')), txt(dlg.querySelector('[data-fa-send]'))], ['This makes 4,000 official.', 'Make it official']);
  assert.equal(txt(dlg.querySelector('#' + dlg.getAttribute('aria-labelledby'))), 'Claims a day at peak');
  const h = setup({ held: true }); await h.mount();
  btns(h.root, /^Use 4,000/)[0].click(); await settle();
  const mails = h.root.querySelectorAll('.wa-mail');
  assert.deepEqual(mails.map((m) => txt(m.querySelector('[data-fa-state]'))), ['Not sent yet', 'Won’t be sent']);
  assert.match(txt(mails[1]), /didn’t pass the checks, so it won’t be sent\./);
  assert.equal(txt(h.root.querySelector('[data-fa-send]')), 'Send 1 correction');
});

const DONE = (more) => ({ id: 'd1', cohort: '2480', title: 'Was it right to send T7 back?', why: 'Avery Example sent it to Wen.', learnerId: 'L2', learner: 'Avery Example', ticket: 'T7', at: T0 - 9000e3,
  sides: [{ label: 'First read', text: 'Approve it.' }, { label: 'Second read', text: null, missing: 'The answer is no longer on file.' }], details: [{ label: 'Avery’s reason', text: null, missing: 'No reason was saved.' }],
  links: [{ label: 'Ticket T7', url: 'https://example.org/t7' }, { label: 'Bad', url: 'javascript:alert(1)' }], chose: 'Approve it instead', did: 'T7 was approved, with one email to Avery.', by: 'You', decidedAt: T0, emailed: true, ...more });
const withDone = (list, more = {}) => ({ ...more, data: (d) => ({ ...d, settled: list }) });

test('FACTS-3b a settled ticket decision is one line: the question, the choice, whose ticket, who decided and when', async () => {
  const s = setup(withDone([DONE(), DONE({ id: 'd2', title: 'Do <b>T3</b> and T9 both hold?', ticket: 'T9', chose: 'Keep both', by: 'Robin Example', decidedAt: T0 - 864e5 * 9, emailed: false }), DONE({ id: 'd3', cohort: '2481' })])); await s.mount();
  assert.deepEqual(s.root.querySelectorAll('[data-fa-filter]').map(txt), ['All 5', 'Tickets 2', 'Confirmed 2', 'Official 0', 'Removed 1'], 'another cohort’s isn’t counted');
  const rows = s.root.querySelectorAll('.wa-list .wa-row').filter((r) => r.getAttribute('data-status') === 'ticket');
  assert.deepEqual(rows.map((r) => [txt(r.querySelector('.wa-topic')), txt(r.querySelector('.wa-val')), txt(r.querySelector('.wa-who'))]), [
    ['Was it right to send T7 back?', 'Approve it instead', 'Avery Example, T7 Decided by you, Dec 15, 2:12 PM'],
    ['Do <b>T3</b> and T9 both hold?', 'Keep both', 'Avery Example, T9 Decided by Robin Example, Dec 6, 2:12 PM']]);
  assert.equal(rows[0].querySelectorAll('.al-acts button').length, 0, 'a decision can’t be changed from here');
  assert.equal(txt(s.doc.getElementById('tab-facts-n')), '1', 'a settled one waits on nobody');
  s.root.querySelector('[data-fa-filter="ticket"]').click(); await settle();
  assert.equal(s.root.querySelectorAll('.wa-list .wa-row').length, 2);
});

test('FACTS-3c its details open in the side panel: what was chosen, both answers, the talk with the email that went out, and what wasn’t saved', async () => {
  const s = setup(withDone([DONE()])); await s.mount();
  assert.equal(s.calls.filter((x) => x.includes('conversation')).length, 0, 'read only when opened');
  const b = s.root.querySelector('[data-fa-convo="d1"]');
  assert.equal(txt(b), 'Show details: Was it right to send T7 back?');
  b.click(); await settle();
  const p = s.root.querySelector('#fa-sheet');
  assert.deepEqual([p.hidden, txt(p.querySelector('h2')), b.getAttribute('aria-expanded')], [false, 'Was it right to send T7 back?', 'true']);
  assert.match(txt(p), /What was chosen\s*Approve it instead\s*T7 was approved, with one email to Avery\.\s*Decided by you, Dec 15, 2:12 PM/);
  assert.match(txt(p), /Approve it\.\s*Second read\s*The answer is no longer on file\./);
  assert.match(txt(p), /No reason was saved\./);
  assert.match(txt(p), /The email that was sent is no longer on file\./, 'the service sent none back');
  assert.deepEqual(p.querySelectorAll('a').map((a) => a.getAttribute('href')), ['https://example.org/t7']);
  assert.deepEqual(s.calls.filter((x) => x.includes('conversation')), ['/trainer/leads/flag/conversation?id=d1']);
  assert.equal(p.querySelectorAll('[data-fa-choice], [data-fa-act]').length, 0);
  assert.deepEqual(s.posts, []);
});

test('FACTS-3d a service that sends no settled decisions yet changes nothing, and a failed read says so', async () => {
  const s = setup(); await s.mount();
  assert.deepEqual(s.root.querySelectorAll('[data-fa-filter]').map(txt), ['All 3', 'Confirmed 2', 'Official 0', 'Removed 1']);
  const f = setup({ data: (d) => ({ ...d, cards: [], cardsFailed: true }) }); await f.mount();
  assert.match(txt(f.root), /Some questions and settled tickets couldn’t be loaded\./);
});

test('FACTS-6 the conversation opens in a side panel, is read only then, and the panel gives the focus back', async () => {
  const s = setup(); await s.mount();
  const sheet = s.root.querySelector('#fa-sheet'), one = () => s.root.querySelector('[data-fa-convo="f3"]'), row = () => one().closest('li');
  const reads = () => s.calls.filter((c) => c.includes('conversation'));
  assert.equal(sheet.hidden, true);
  assert.equal(reads().length, 0);
  one().click(); await settle();
  assert.deepEqual(reads(), ['/trainer/leads/fact/conversation?asker=as4']);
  assert.equal(sheet.hidden, false);
  assert.equal(s.doc.activeElement, sheet.querySelector('h2'));
  assert.equal(txt(sheet.querySelector('h2')), 'Retention period');
  assert.ok(row().hasAttribute('data-open'), 'the row it belongs to is outlined');
  assert.equal(one().getAttribute('aria-expanded'), 'true');
  assert.match(txt(sheet), /Only trainers see this\. Learners aren’t told\./);
  assert.match(txt(sheet), /Avery Example in chat, Tue 1:12 PM\s*How many claims a day at peak\?/);
  assert.match(txt(sheet), /Asked by\s*Avery Example \(Tue 11:42 AM\)\. Given by Rowan\./);
  assert.match(txt(sheet), /History.*Rowan: Follow-up sent\./);
  assert.match(txt(sheet), /No sources were kept\./);
  s.F.rerender();
  assert.ok(row().hasAttribute('data-open'), 'a redraw under it keeps the panel open');
  s.doc.dispatch('keydown', { key: 'Escape', target: s.doc.body, preventDefault() {} });
  assert.equal(sheet.hidden, true);
  assert.equal(s.doc.activeElement, one(), 'focus goes back to the button, even after a redraw');
  assert.ok(!row().hasAttribute('data-open'));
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
  const b = s.root.querySelector('[data-fa-convo="f3"]'), sheet = s.root.querySelector('#fa-sheet');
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
