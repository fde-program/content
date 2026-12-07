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

test('the trainer desk (next/trainer.html) loads the leads helper before the desk', () => {
  const html = read('next/trainer.html');
  const at = (n) => html.indexOf(n);
  assert.ok(at('assets/js/trainer-leads.js') > 0 && at('assets/js/trainer-leads.js') < at('assets/js/trainer-desk.js'));
  const css = read('assets/css/trainer-desk.css');
  for (const sel of ['.dk-lc-sc', '[data-tone="scope"]', '.tl-row', '.tl-msg--lead']) assert.ok(css.includes(sel), `trainer-desk.css needs ${sel}`);
});

// ---- Dec 6 rebuild for Monday: quoted replies from the client lead page (PR 134),
// direction D's learner tabs, worded status pills and the Announce dialog.

/* Just enough DOM for renderLearner and openBanner, which build with createElement and textContent. */
function fakeDoc() {
  const byId = {};
  class N {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.childNodes = []; this.attrs = {}; this.className = ''; this._t = ''; this.listeners = {}; this.style = {}; this.value = ''; }
    get children() { return this.childNodes.filter((c) => c instanceof N); }
    get textContent() { return this._t + this.childNodes.map((c) => c.textContent).join(''); }
    set textContent(v) { this.childNodes = []; this._t = String(v); }
    set id(v) { this.attrs.id = v; byId[v] = this; } get id() { return this.attrs.id; }
    appendChild(c) { this.childNodes.push(c); c.parentNode = this; return c; }
    append(...cs) { cs.forEach((c) => this.appendChild(typeof c === 'string' ? { textContent: c } : c)); }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') byId[v] = this; }
    getAttribute(k) { return this.attrs[k] == null ? null : this.attrs[k]; }
    removeAttribute(k) { delete this.attrs[k]; }
    hasAttribute(k) { return k in this.attrs; }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
    focus() {} showModal() { this.open = true; } close() { this.open = false; }
    all(pred, out = []) { for (const c of this.children) { if (pred(c)) out.push(c); c.all(pred, out); } return out; }
  }
  const doc = { createElement: (t) => { const n = new N(t); n.ownerDocument = doc; return n; }, createTextNode: (s) => ({ textContent: String(s) }), getElementById: (id) => byId[id] || null };
  doc.body = doc.createElement('body');
  return doc;
}
const ok = (data) => ({ ok: true, status: 200, data: { ok: true, ...data } });

test('AC-TL-QUOTE: a quoted reply from the client lead page splits the same way the page does', () => {
  const t = load(['assets/js/trainer-leads.js']).FDETrainerLeads._test;
  const q = t.splitQuote('> Dana Whitfield: Can you cap spend per adjuster?\n\nYes, at $5 a day.');
  assert.deepEqual({ ...q.quote }, { who: 'Dana Whitfield', text: 'Can you cap spend per adjuster?' });
  assert.equal(q.text, 'Yes, at $5 a day.');
  assert.equal(t.splitQuote('plain words').quote, null);
  assert.equal(t.splitQuote('> not a quote line').quote, null);
});

test('AC-TL-CONVO: the conversation shows a quote as a quote, never as a raw "> Who:" line', async () => {
  const L = load(['assets/js/trainer-leads.js']).FDETrainerLeads;
  const doc = fakeDoc(), box = doc.createElement('div');
  const api = async () => ok({ messages: [{ sender: 'learner', channel: 'chat', created_at: 1, body: '> Dana: Which model?\n\nHaiku behind the gateway.' }], items: [], signoffs: [], notes: [], scopeChanges: [], escalations: [] });
  await L.renderLearner(box, { id: A, name: 'Mira Okafor' }, api, {});
  const quote = box.all((n) => /\btl-quote\b/.test(n.className))[0];
  assert.ok(quote, 'a tl-quote element');
  assert.match(quote.textContent, /Dana/);
  assert.match(quote.textContent, /Which model\?/);
  const body = box.all((n) => /\btl-msg-body\b/.test(n.className))[0];
  assert.equal(body.textContent, 'Haiku behind the gateway.');
});

test('AC-TL-PILL: open trainer flags carry a worded status pill and rows use no side stripes', async () => {
  const L = load(['assets/js/trainer-leads.js']).FDETrainerLeads;
  const doc = fakeDoc(), box = doc.createElement('div');
  const api = async () => ok({ messages: [], items: [], signoffs: [], notes: [], scopeChanges: [], escalations: [{ esc_id: C, status: 'open', reason: 'distress', week: 1, created_at: 1 }, { esc_id: B, status: 'open', reason: 'learner_flag', week: 1, created_at: 2 }] });
  await L.renderLearner(box, { id: A, name: 'Mira Okafor' }, api, {});
  const pills = box.all((n) => /\btl-chip\b/.test(n.className)).map((n) => n.textContent);
  assert.ok(pills.includes('Urgent'), pills.join('|'));
  assert.ok(pills.includes('Open'), pills.join('|'));
  const blocks = box.all((n) => /\bdk-blk\b/.test(n.className));
  assert.ok(blocks.length >= 1, 'sections are direction D blocks');
  const css = read('assets/css/trainer-desk.css');
  const rule = (sel) => (css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}')) || [, ''])[1];
  assert.doesNotMatch(rule('.tl-row'), /border-left/);
  assert.doesNotMatch(rule('.tl-msg--lead'), /border-left/);
});

test('AC-TL-TABS: the learner dialog opens on Overview or Client work, and the lead lives in Client work', () => {
  const D = load(['assets/js/trainer-leads.js', 'assets/js/trainer-desk.js']).FDETrainerDesk._test;
  const l = { id: A, name: 'Mira Okafor', cohort: 'c12', role: 'learner' };
  const over = D.learnerHTML(l, null, 'overview', true);
  assert.match(over, /role="tablist"/);
  assert.match(over, /role="tab"[^>]*data-tab="overview"[^>]*aria-selected="true"[^>]*>Overview</);
  assert.match(over, /role="tab"[^>]*data-tab="work"[^>]*aria-selected="false"[^>]*>Client work</);
  assert.match(over, /id="dk-tab-overview"[^>]*role="tabpanel"/);
  assert.match(over, /id="dk-tab-work"[^>]*role="tabpanel"[^>]*hidden/);
  const work = D.learnerHTML(l, null, 'work', true);
  assert.match(work, /id="dk-tab-work"[^>]*role="tabpanel"(?![^>]*hidden)/);
  const workPanel = work.slice(work.indexOf('id="dk-tab-work"'));
  assert.ok(workPanel.includes('id="dk-lead"'), 'the lead box sits in Client work');
  assert.ok(workPanel.includes('Their repo'), 'Their repo sits in Client work (mockup d/trainer.js)');
  assert.ok(workPanel.includes('Weekly code review'), 'Weekly code review sits in Client work (mockup d/trainer.js)');
  assert.ok(!D.learnerHTML(l, null, 'work', false).includes('id="dk-lead"'), 'no lead box when the helper is missing');
  assert.equal(D.tabFor({ change: C }), 'work');
  assert.equal(D.tabFor(null), 'overview');
});

test('AC-TL-ANNOUNCE: the banner composer is the Announce dialog', () => {
  const L = load(['assets/js/trainer-leads.js', 'assets/js/trainer-desk.js']);
  const doc = fakeDoc();
  L.FDETrainerLeads.openBanner(doc, async () => ({ ok: false, status: 404, data: null }), { slug: 'c12', label: 'Cohort 12' }, null);
  const h = doc.getElementById('dk-bn-h');
  assert.equal(h.textContent, 'Announce to Cohort 12');
  assert.match(read('assets/js/trainer-desk.js'), /id="dk-banner">' \+ ic\("banner"\) \+ "Announce<\/button>/);
});

test('AC-TL-FOCUS: closing the learner dialog returns focus to that learner even after the desk redraws', () => {
  const D = load(['assets/js/trainer-leads.js', 'assets/js/trainer-desk.js']).FDETrainerDesk._test;
  const kept = { isConnected: true, focus() {} };
  assert.equal(D.returnTo(kept, null, A), kept, 'the same button when it is still on the page');
  const fresh = { focus() {} };
  let asked = '';
  const deskEl = { querySelector: (s) => { asked = s; return fresh; } };
  assert.equal(D.returnTo({ isConnected: false, focus() {} }, deskEl, A), fresh, 'the redrawn button for that learner');
  assert.equal(asked, '[data-open="' + A + '"]');
  assert.equal(D.returnTo(null, deskEl, 'not-an-id"]'), null, 'no selector built from a bad id');
});
