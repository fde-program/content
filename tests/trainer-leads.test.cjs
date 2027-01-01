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
  assert.equal(s.changesOn, true);
  assert.equal(s.escalationsOn, true);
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
  for (const sel of ['.dk-lc-sc', '[data-tone="scope"]']) assert.ok(css.includes(sel), `trainer-desk.css needs ${sel}`);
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

// Owner decision, Dec 7: counts only. No client-lead chat or email text anywhere on the desk
const BODY = 'Synthetic lead body: the adjuster cap is five dollars';
const SUBJECT = 'Synthetic subject line for the week two brief';
const LEARNER_SAID = 'Synthetic learner reply about the gateway';
function leadData(extra) {
  return {
    // An old backend still sends messages with their text: it is counted, never shown.
    messages: [
      { week: 2, channel: 'chat', sender: 'lead', status: 'sent', created_at: 1765100000000, body: BODY },
      { week: 2, channel: 'chat', sender: 'learner', status: 'sent', created_at: 1765100100000, body: LEARNER_SAID, flag: 'break_attempt' },
      { week: 2, channel: 'email', sender: 'lead', status: 'sent', created_at: 1765100200000, subject: SUBJECT, body: BODY },
      { week: 1, channel: 'chat', sender: 'lead', status: 'sent', created_at: 1764500000000, body: BODY },
    ],
    items: [{ week: 2, kind: 'task', source: 'lead', status: 'done', title: 'Synthetic ticket title', body: BODY }, { week: 2, kind: 'requirement', source: 'lead', status: 'open', title: 't2' }, { week: 2, kind: 'note', source: 'brief', status: 'open' }],
    signoffs: [], notes: [], scopeChanges: [], escalations: [],
    ...extra,
  };
}
function allText(n) {
  const out = [n.textContent || ''];
  for (const v of Object.values(n.attrs || {})) out.push(String(v));
  if (n.value) out.push(String(n.value));
  for (const c of n.children || []) out.push(allText(c));
  return out.join('\n');
}

test('AC-TL-NOTEXT: the lead box never shows a chat or email body or subject, old backend or new', async () => {
  const L = load(['assets/js/trainer-leads.js']).FDETrainerLeads;
  for (const data of [
    leadData(),
    leadData({ messageCounts: [{ week: 2, chat: { learner: 1, lead: 1 }, email: { learner: 0, lead: 1 }, held: 0 }], flags: [{ at: 1765100100000, week: 2, channel: 'chat', sender: 'learner', flag: 'break_attempt' }] }),
  ]) {
    const doc = fakeDoc(), box = doc.createElement('div');
    let seen = null;
    await lead(L, box, { id: A, name: 'Synthetic Learner Alpha' }, async () => ok(data), { week: 2, onData: (d) => { seen = d; } });
    const text = allText(box);
    for (const secret of [BODY, SUBJECT, LEARNER_SAID, 'adjuster', 'gateway', 'Synthetic ticket title']) assert.ok(!text.includes(secret), 'never shown: ' + secret);
    assert.ok(box.all((n) => /\btl-lead\b/.test(n.className)).length === 1, 'one client lead block');
    assert.match(text, /Client lead, Dana/);
    assert.match(text, /Messages this week\s*2/);
    assert.match(text, /Emails this week\s*1/);
    assert.match(text, /Tickets sent\s*2/);
    assert.match(text, /Signed off\s*1 of 2/);
    assert.match(text, /Break attempt From Synthetic in chat, week 2\./, 'a flag is its time, kind and where');
    assert.ok(seen.is === 'ready' && seen.data.items === data.items, 'the raw data still reaches the panel for counting');
    assert.equal(box.all((n) => /\btl-msg\b|\btl-quote\b|\btl-convo\b/.test(n.className)).length, 0, 'no conversation log');
  }
});

test('AC-TL-COUNTS: counts come from messageCounts and flags, and fall back to counting old messages', () => {
  const t = load(['assets/js/trainer-leads.js']).FDETrainerLeads._test;
  const fresh = t.counts({ messageCounts: [{ week: 3, chat: { learner: 4, lead: 5 }, email: { learner: 1, lead: 2 }, held: 1 }, { week: 2, chat: { learner: 9, lead: 9 }, email: { learner: 0, lead: 0 }, held: 0 }], flags: [{ at: 2, week: 3, channel: 'email', sender: 'learner', flag: 'distress' }] }, 3);
  assert.deepEqual({ week: fresh.week, messages: fresh.messages, emails: fresh.emails, held: fresh.held, flags: fresh.flags.length }, { week: 3, messages: 9, emails: 3, held: 1, flags: 1 });
  const old = t.counts(leadData(), 2);
  assert.deepEqual({ messages: old.messages, emails: old.emails, flags: old.flags.length }, { messages: 2, emails: 1, flags: 1 });
  assert.equal(JSON.stringify(t.summarize(leadData().messages)).includes(BODY), false, 'the fallback keeps no text');
  assert.equal(t.leadName(2), 'Dana');
  assert.equal(t.leadName(7), 'Marcus');
  assert.deepEqual({ ...t.tickets(leadData().items, 2) }, { total: 2, done: 1 });
});

test('AC-TL-PILL: open trainer flags carry a worded status pill in the D audit list', async () => {
  const L = load(['assets/js/trainer-leads.js']).FDETrainerLeads;
  const doc = fakeDoc(), box = doc.createElement('div');
  const api = async () => ok(leadData({ escalations: [{ esc_id: C, status: 'open', reason: 'distress', week: 1, created_at: 1 }, { esc_id: B, status: 'open', reason: 'learner_flag', week: 1, created_at: 2 }] }));
  await lead(L, box, { id: A, name: 'Synthetic Learner Alpha' }, api, {});
  const pills = box.all((n) => /\bwst\b/.test(n.className)).map((n) => n.textContent);
  assert.ok(pills.includes('Urgent'), pills.join('|'));
  assert.ok(pills.includes('Open'), pills.join('|'));
  assert.ok(box.all((n) => n.tagName === 'UL' && /\baudit\b/.test(n.className)).length >= 1, 'rows are the D .audit list');
  const handled = box.all((n) => n.tagName === 'BUTTON' && n.textContent === 'Mark handled');
  assert.equal(handled.length, 2, 'the trainer can still close each one');
});

test('AC-TL-TABS: the learner dialog opens on Overview or the tab asked for; Client work is the PR review, and the lead box is on Practice and AI', () => {
  const D = load(['assets/js/trainer-leads.js', 'assets/js/trainer-desk.js']).FDETrainerDesk._test;
  const l = { id: A, name: 'Mira Okafor', cohort: 'c12', role: 'learner' };
  const over = D.learnerHTML(l, null, 'overview', true);
  assert.match(over, /role="tablist"/);
  assert.match(over, /role="tab"[^>]*data-tab="overview"[^>]*aria-selected="true"[^>]*>Overview</);
  assert.match(over, /role="tab"[^>]*data-tab="work"[^>]*aria-selected="false"[^>]*>Client work</);
  assert.match(over, /role="tab"[^>]*data-tab="practice"[^>]*aria-selected="false"[^>]*>Practice and AI</);
  assert.doesNotMatch(over, /Quick view|data-tab="(lead|ai|interviews|designs)"/);
  assert.match(over, /id="dk-tab-overview"[^>]*role="tabpanel"/);
  assert.match(over, /id="dk-tab-work"[^>]*role="tabpanel"[^>]*hidden/);
  const work = D.learnerHTML(l, null, 'work', true);
  assert.match(work, /id="dk-tab-work"[^>]*role="tabpanel"(?![^>]*hidden)/);
  const workPanel = work.slice(work.indexOf('id="dk-tab-work"'), work.indexOf('id="dk-tab-practice"'));
  assert.ok(workPanel.includes('id="dk-final"'), 'the Friday PR review sits in Client work');
  assert.ok(!workPanel.includes('Their repo'), 'and nothing else does');
  const leadPanel = work.slice(work.indexOf('id="dk-tab-practice"'), work.indexOf('id="dk-tab-access"'));
  assert.ok(leadPanel.includes('id="dk-lead"') && !workPanel.includes('id="dk-lead"'), 'the lead box sits on Practice and AI');
  assert.match(over.slice(over.indexOf('id="dk-tab-overview"'), over.indexOf('id="dk-tab-work"')), /<div class="tl-lead" id="dk-flags">/, 'open flags and scope changes are answered on Overview');
  assert.ok(!workPanel.includes('Weekly code review'), 'the old code review slot is gone; Codex sits inside the PR review');
  assert.ok(!D.learnerHTML(l, null, 'work', false).includes('id="dk-lead"'), 'no lead box when the helper is missing');
  assert.match(D.learnerHTML(l, null, null, true), /data-tab="overview"[^>]*aria-selected="true"/, 'a bell link names no tab, so it opens where the flags are');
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

test('review tickets again: the server refusal is shown as written, and the result says what the learner gets', () => {
  const t = load(['assets/js/trainer-leads.js']).FDETrainerLeads._test;
  assert.equal(t.reviewAgainWord({ status: 409, data: { error: 'already_reviewed', message: 'A ticket verdict was already saved after their newest email.' } }), 'A ticket verdict was already saved after their newest email. Nothing changed.');
  assert.match(t.reviewAgainWord({ status: 0, data: null }), /couldn't be confirmed.*before you try again/);
  assert.doesNotMatch(t.reviewAgainWord({ status: 0, data: null }) + t.failWord({ status: 0 }, 'x'), /[Nn]othing/, 'no answer says nothing about what changed');
  assert.equal(t.reviewAgainWord({ status: 500, data: null }), "That didn't run. Nothing changed.");
  assert.equal(t.reviewAgainDone({ ticketReviews: 6, held: 'brief' }, 'Dana'), "Dana's reply was held for review, so the learner gets no message. 6 verdicts saved.");
  assert.equal(t.reviewAgainDone({ ticketReviews: 1, held: null }, 'Dana'), '1 verdict saved. Dana\'s reply lands like an email, within about 30 minutes.');
});

test('review tickets again: a Week 1 button beside Pause, behind a confirm, calling the trainer route with the learner id', () => {
  const src = read('assets/js/trainer-leads.js');
  assert.match(src, /if \(Number\(c\.week\) === 1\) \{/);
  assert.match(src, /reviewBtn\("Review tickets again", false,/);
  assert.match(src, /w\.confirm\(ask\)/);
  assert.match(src, /path = "\/trainer\/leads\/review-tickets", b = guard\(/);
  assert.match(src, /send\(path, folder \? \{ id: id, folder: true \} : \{ id: id \}, "lead"/);
});

test('review the rest: a second Week 1 button that sends folder: true behind its own confirm', () => {
  const src = read('assets/js/trainer-leads.js');
  assert.match(src, /reviewBtn\("Review the rest", true, ln \+ " will read "/);
  assert.match(src, /rr\.append\(rw, rb, rb2\)/);
  const t = load(['assets/js/trainer-leads.js']).FDETrainerLeads._test;
  assert.equal(t.reviewAgainWord({ status: 409, data: { error: 'all_reviewed', message: 'Every ticket in their folder already has a verdict.' } }), 'Every ticket in their folder already has a verdict. Nothing changed.');
});

test('AC-TL-VERDICTS: Signed off counts the ticket verdicts the roster counts, not old lead items (Charles, Dec 10)', async () => {
  const L = load(['assets/js/trainer-leads.js']).FDETrainerLeads;
  const t = L._test;
  // A learner with 6 verdicts this week, one sent back, and no lead items: was "0 of 0".
  const seen = [];
  const api = async (p) => {
    seen.push(p);
    if (p.startsWith('/trainer/ticket-counts')) return ok({ week: 2, learners: [{ id: B, reviewed: 1, approved: 1, sentBack: 0 }, { id: A.toUpperCase(), reviewed: 6, approved: 5, sentBack: 1 }] });
    return ok(leadData({ items: [], learner: { id: A, name: 'Synthetic Learner Alpha', cohort: 'c12' } }));
  };
  const doc = fakeDoc(), box = doc.createElement('div');
  await lead(L, box, { id: A, name: 'Synthetic Learner Alpha' }, api, { week: 2 });
  const text = allText(box);
  assert.match(text, /Tickets reviewed\s*6/);
  assert.match(text, /Signed off\s*5 of 6/);
  assert.ok(!/0 of 0/.test(text), 'no 0 of 0');
  assert.ok(seen.includes('/trainer/ticket-counts?cohort=c12&week=2'), seen.join(' | '));
  // A learner the route doesn't list has no verdicts yet; a failed or old route falls back to lead items.
  assert.deepEqual({ ...t.verdictRow({ learners: [] }, A) }, { reviewed: 0, approved: 0, sentBack: 0 });
  assert.equal(t.verdictRow({ ok: false }, A), null);
  assert.equal(JSON.stringify(t.ticketTiles(leadData().items, 2, null)), JSON.stringify([['Tickets sent', '2'], ['Signed off', '1 of 2']]));
  assert.equal(JSON.stringify(t.ticketTiles([], 2, { reviewed: 6, approved: 5, sentBack: 1 })), JSON.stringify([['Tickets reviewed', '6'], ['Signed off', '5 of 6']]));
});

// Dec 15 (Charles: "I can't see the actual question or what happened"), his yes to bending Counts
// only for this, trainer-only like the Dec 9 interview review sheet: an open escalation gets a
// "Show the message" button. Nothing is fetched or shown until it is pressed.
const ESC_ASKED = 'Synthetic: could I have two more days on the tickets?';
const ESC_SUBJECT = 'Synthetic subject: week two tickets';
const ESC_BEFORE = 'Synthetic earlier line from the lead';
const ESC_AFTER = 'Synthetic reply: I have passed this to your trainer';
function escContext() {
  return {
    flagged: { at: 1765100100000, channel: 'email', from: 'learner', who: null, flag: 'needs_trainer', held: false, subject: ESC_SUBJECT, body: ESC_ASKED, cut: false },
    before: [{ at: 1765100000000, channel: 'email', from: 'lead', who: 'Tomás Reyes', subject: '', body: ESC_BEFORE }],
    after: [{ at: 1765100200000, channel: 'email', from: 'lead', who: 'Dana Whitfield', subject: 'Re: tickets', body: ESC_AFTER }],
  };
}
// The open items go in the look box, the rest of the lead in its own.
async function lead(L, box, l, api, opts) {
  const look = box.ownerDocument.createElement('div'), rest = box.ownerDocument.createElement('div');
  box.append(look, rest);
  await L.renderLearner(rest, l, api, { ...opts, look }).ready;
}
async function escBox(escRes) {
  const L = load(['assets/js/trainer-leads.js']).FDETrainerLeads;
  const doc = fakeDoc(), box = doc.createElement('div');
  const calls = [];
  const api = async (p) => {
    calls.push(p);
    if (p.startsWith('/trainer/leads/escalation?')) return typeof escRes === 'function' ? escRes(calls) : escRes;
    return ok(leadData({ escalations: [{ esc_id: C, status: 'open', reason: 'needs_trainer', week: 2, created_at: 1765100100000, detail: 'The learner asked for something only program staff can give.' }] }));
  };
  await lead(L, box, { id: A, name: 'Synthetic Learner Alpha' }, api, { week: 2 });
  const show = box.all((n) => n.tagName === 'BUTTON' && n.textContent === 'Show the message')[0];
  const region = box.all((n) => /\btl-esc\b/.test(n.className))[0];
  return { box, calls, show, region, press: () => show.listeners.click[0]() };
}

test('AC-TL-ESCMSG: nothing from the conversation is fetched or shown until the trainer presses Show the message', async () => {
  const { box, calls, show, region } = await escBox(ok({ context: escContext() }));
  assert.ok(show, 'each open escalation has the button');
  assert.equal(show.getAttribute('aria-expanded'), 'false');
  assert.equal(show.getAttribute('aria-controls'), region.id);
  assert.ok(region.hasAttribute('hidden'));
  assert.equal(calls.filter((p) => p.startsWith('/trainer/leads/escalation?')).length, 0, 'no fetch before the press');
  const text = allText(box);
  for (const secret of [ESC_ASKED, ESC_SUBJECT, ESC_BEFORE, ESC_AFTER]) assert.ok(!text.includes(secret), 'not shown before the press: ' + secret);
  assert.ok(box.all((n) => n.tagName === 'BUTTON' && n.textContent === 'Mark handled').length === 1, 'Mark handled stays beside it');
});

test('AC-TL-ESCMSG: the press loads the flagged message with what came before and after, then hides and shows without a second fetch', async () => {
  const { calls, show, region, press } = await escBox(ok({ context: escContext() }));
  await press();
  assert.deepEqual(calls.filter((p) => p.startsWith('/trainer/leads/escalation?')), ['/trainer/leads/escalation?id=' + C]);
  const text = allText(region);
  for (const said of [ESC_ASKED, ESC_SUBJECT, ESC_BEFORE, ESC_AFTER]) assert.ok(text.includes(said), 'shown after the press: ' + said);
  assert.ok(text.indexOf(ESC_ASKED) < text.indexOf(ESC_AFTER) && text.indexOf(ESC_AFTER) < text.indexOf(ESC_BEFORE), 'flagged first, then the reply, then earlier ones');
  const earlier = region.all((n) => n.tagName === 'DETAILS')[0];
  assert.ok(earlier, 'earlier messages sit behind one click');
  assert.match(allText(earlier), /^Earlier messages \(1\)/);
  assert.ok(allText(earlier).includes(ESC_BEFORE) && !allText(earlier).includes(ESC_ASKED), 'only the earlier ones are folded');
  assert.match(text, /Flagged Synthetic by email/);
  assert.match(text, /Tomás Reyes by email/);
  assert.match(text, /Only trainers see this\./);
  assert.ok(!region.hasAttribute('hidden'));
  assert.equal(show.getAttribute('aria-expanded'), 'true');
  assert.equal(show.textContent, 'Hide the message');
  assert.equal(region.all((n) => /\btl-esc-flagged\b/.test(n.className)).length, 1, 'one message is marked flagged');
  await press();
  assert.ok(region.hasAttribute('hidden'));
  assert.equal(show.textContent, 'Show the message');
  await press();
  assert.ok(!region.hasAttribute('hidden'));
  assert.equal(calls.filter((p) => p.startsWith('/trainer/leads/escalation?')).length, 1, 'loaded once');
});

test('AC-TL-ESCMSG: a refusal or an empty alert is worded, and a second press tries again', async () => {
  const notMine = await escBox({ ok: false, status: 404, data: { ok: false, error: 'not_found' } });
  await notMine.press();
  assert.match(allText(notMine.region), /isn't in a cohort you train, or it's gone/);
  assert.equal(notMine.show.disabled, false);
  await notMine.press();
  assert.equal(notMine.calls.filter((p) => p.startsWith('/trainer/leads/escalation?')).length, 2, 'retries after a failure');

  const off = await escBox({ ok: false, status: 503, data: { ok: false, error: 'leads_disabled' } });
  await off.press();
  assert.match(allText(off.region), /aren't switched on/);

  const empty = await escBox(ok({ context: null }));
  await empty.press();
  assert.match(allText(empty.region), /No message is saved with this alert/);
});

test('AC-TL-ESCMSG: message text is set as text, so markup in a message stays words', async () => {
  const ctx = escContext();
  ctx.flagged.body = '<img src=x onerror=alert(1)> Synthetic';
  const { region, press } = await escBox(ok({ context: ctx }));
  await press();
  assert.ok(allText(region).includes('<img src=x onerror=alert(1)> Synthetic'));
  assert.equal(region.all((n) => n.tagName === 'IMG').length, 0);
});

test('AC-TL-ESCMSG: each message reads in one column, not the audit row grid (Charles, Dec 15: "looks awful")', () => {
  const css = read('next/trainer.css');
  const rule = css.match(/\.tl-lead \.tl-esc-list li \{([^}]*)\}/);
  assert.ok(rule, 'the nested list has its own row rule');
  assert.match(rule[1], /grid-template-columns:\s*minmax\(0, 1fr\)/, 'one column, so .audit li 9.5rem | 1fr does not split meta and body');
  assert.match(rule[1], /border-top:\s*0/);
  assert.match(rule[1], /max-width:\s*42rem/, 'readable line length');
  assert.match(css, /\.tl-lead \.tl-esc-body \{[^}]*white-space:\s*pre-wrap/, 'line breaks and numbered lists kept');
});

test('AC-TL-ESCMSG: a learner-pressed alert with no flagged message shows the earlier messages directly', async () => {
  const ctx = escContext();
  const { region, press } = await escBox(ok({ context: { flagged: null, before: ctx.before, after: [] } }));
  await press();
  assert.ok(allText(region).includes(ESC_BEFORE));
  assert.equal(region.all((n) => n.tagName === 'DETAILS').length, 0);
  assert.equal(region.all((n) => /\btl-esc-flagged\b/.test(n.className)).length, 0);
});
