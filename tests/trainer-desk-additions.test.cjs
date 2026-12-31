'use strict';
/* The trainer desk additions approved Dec 7: AI use, the counts-only client lead, Cohorts, email
   invites, the weekly report in the learner panel, Delete their data, Alert emails and one cohort picker.
   Names here are made up. Runs with node --test, no browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
function load(files, extra) {
  const ctx = { URL, URLSearchParams, console, Date, setInterval() {}, clearInterval() {}, ...extra };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32);
const page = read('next/trainer.html');

// ---- section 1: AI use today, now the AI tab's Today table (desk-ai-tab draft, approved Dec 15)
function burn() {
  return {
    metered: true,
    site: { date: '2026-12-07', usd: 4.2, n: 300, ceiling: 20, pct: 21 },
    learners: [
      { id: A, name: 'Synthetic Learner Alpha', cohort: 'C12', today: { usd: 0.9, n: 40, byFeature: { reading: { usd: 0.4, n: 12 } }, flags: { injection: 2 } }, paused: null, limit: 1, uncapped: false },
      { id: B, name: 'Synthetic <b>Beta</b>', cohort: 'C12', today: { usd: 1, n: 50, byFeature: {} }, paused: { reason: 'daily_cap', until: null }, limit: 1, uncapped: false },
      { id: C, name: 'Synthetic Gamma', cohort: 'C13', today: { usd: 0.1, n: 3, byFeature: {} }, paused: null, limit: 1, uncapped: false },
    ],
    events: [
      { type: 'injection', at: '2026-12-07T15:00:00Z', date: '2026-12-07', learnerId: A, feature: 'reading', notify: true },
      { type: 'site80', at: '2026-12-06T15:00:00Z', date: '2026-12-06', notify: true },
    ],
  };
}

test('AC-DADD-1: AI use today: one row per learner in the picked cohort, worded status, escaped names, flag counts only', () => {
  const T = load(['assets/js/trainer-ai-use.js']).FDETrainerAI._test;
  const h = T.rosterHTML(burn(), 'C12');
  assert.match(h, /<caption class="vh">AI use today, by learner<\/caption>/);
  assert.doesNotMatch(h, /Whole site/, 'the whole-site meters have their own strip, not a column in this table');
  assert.match(T.siteHTML(burn().site), /Lessons: <b class="num">\$4\.20<\/b> of \$20\.00/, 'owners see the whole-site meter');
  assert.equal(T.siteHTML(null), '', 'trainers do not');
  assert.match(h, /data-open="a{32}">Synthetic Learner Alpha<\/button>/);
  assert.match(h, /Synthetic &lt;b&gt;Beta&lt;\/b&gt;/, 'names are text');
  assert.doesNotMatch(h, /Synthetic Gamma/, 'another cohort is not shown');
  assert.match(T.rosterHTML(burn(), '__all'), /Synthetic Gamma<\/button><span class="rco">C13<\/span>/, 'All cohorts shows everyone with their cohort');
  assert.match(h, /<span class="wst" data-on="watch">Near limit<\/span>/);
  assert.match(h, /<span class="wst" data-on="off">Paused at limit<\/span>/);
  assert.match(h, /2 injection tries/);
  assert.match(h, /data-ai-limit="a{32}">Set limit<\/button>/);
  assert.match(h, /data-ai-unpause="b{32}">Unpause<\/button>/);
  assert.doesNotMatch(h, /never/, 'the tab says once that chats are private');
  const tab = page.slice(page.indexOf('id="panel-ai"'), page.indexOf('// ----- Logins panel'));
  assert.equal(tab.split('You never see what a learner wrote to the AI').length, 2, 'in the line under the table');
  assert.deepEqual({ ...T.parseLimit('') }, { ok: true, usd: null }, 'empty goes back to the default limit');
  assert.deepEqual({ ...T.parseLimit('$2.5') }, { ok: true, usd: 2.5 });
  assert.equal(T.parseLimit('-1').ok, false);
  T.state.data = burn();
  assert.equal(T.lastAlert().what, 'An injection try');
  assert.ok(page.includes('<div class="card" id="ai-card">'), 'the card sits on the AI tab');
});

test('AC-DADD-2: AI use: AI today, AI flags and Last 7 days, with no Paused column and no text from any chat', () => {
  const T = load(['assets/js/trainer-ai-use.js']).FDETrainerAI._test;
  T.state.data = burn();
  T.state.data.events.push({ type: 'distress', at: '2026-12-07T16:00:00Z', date: '2026-12-07', learnerId: A, feature: 'reading' });
  const ai = { metered: true, today: { usd: 0.9, n: 40, byFeature: { reading: { usd: 0.4, n: 12 } } }, limit: 1, paused: null, trend: [{ date: '2026-12-06', usd: 0.5, n: 20 }, { date: '2026-12-07', usd: 0.9, n: 40 }] };
  const h = T.aiTabHTML(ai, { id: A, name: 'Synthetic Learner Alpha' });
  assert.match(h, /<h3>AI today<\/h3>/);
  assert.match(h, /<dt>Of those, Ask<\/dt><dd class="num">12<\/dd>/, 'Ask is the meter feature "reading"');
  assert.equal(T.ASK_FEATURE, 'reading');
  assert.doesNotMatch(h, /Lead messages/, 'the client lead box below has those counts');
  assert.match(h, /<h3>Their own app<\/h3><\/div><p class="meter"><b class="num">\$0\.00<\/b>/, 'no app calls yet: zeros');
  assert.match(h, /<dt>Answered<\/dt><dd class="num">0<\/dd>/);
  assert.match(h, /<h3>AI flags<\/h3>/);
  assert.match(h, /<b>Injection try<\/b> In Ask\./);
  assert.equal((h.match(/<ul class="audit">(.*?)<\/ul>/s)[1].match(/<li>/g) || []).length, 1, 'only injection tries are listed; a distress flag is answered on Overview');
  assert.doesNotMatch(h, /distress/i);
  assert.match(h, /never what it said/);
  assert.match(h, /<h3>Last 7 days<\/h3>/);
  const days = /<ol class="d7">(.*?)<\/ol>/s.exec(h)[1].split('</li>').filter(Boolean).map((d) => d.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  assert.equal(days.length, 7);
  assert.deepEqual(days.slice(5), ['Sun, Dec 6: $0.50 . Sun 6', 'Mon, Dec 7: $0.90 . Today 7'], 'each day says its date and what it cost');
  assert.doesNotMatch(h, /Paused/, 'no per-day Paused column: the meter does not store it per day');
});

test('AC-DADD-2b: AI use tab shows the learner app gateway spend, requests today and busiest minute, numbers only', () => {
  const T = load(['assets/js/trainer-ai-use.js']).FDETrainerAI._test;
  T.state.data = burn();
  const ai = { metered: true, today: { usd: 0.2, n: 5, byFeature: { 'learner-gateway': { usd: 0.4567, n: 60, req: 63, peak: 14 } } }, limit: 1, paused: null, trend: [] };
  const h = T.aiTabHTML(ai, { id: A, name: 'Synthetic Learner Alpha' });
  assert.match(h, /<h3>Their own app<\/h3><\/div><p class="meter"><b class="num">\$0\.46<\/b> <span class="muted">today</);
  assert.match(h, /<dt>Requests<\/dt><dd class="num">63<\/dd>/);
  assert.match(h, /<dt>Busiest minute<\/dt><dd class="num">14<\/dd>/);
});

// ---- learner panel: tabs, weekly report under the name, scores and AI use together, Delete on Access
test('AC-DADD-3: learner panel: Practice and AI tab, weekly report under the name, Delete their data on Access', () => {
  const D = load(['assets/js/trainer-ui.js', 'assets/js/trainer-leads.js', 'assets/js/trainer-ai-use.js', 'assets/js/trainer-desk.js']).FDETrainerDesk._test;
  const l = { id: A, name: 'Synthetic Learner Alpha', role: 'learner', cohort: 'C12', furthestDay: 3 };
  const html = D.learnerHTML(l, null, 'overview', true, { reset: true, move: true, rollback: true, only: false });
  assert.deepEqual([...html.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]), ['overview', 'work', 'practice', 'access']);
  assert.match(html, /role="tab"[^>]*data-tab="practice"[^>]*>Practice and AI</);
  const panel = (k) => { const at = html.indexOf('id="dk-tab-' + k + '"'); const next = html.indexOf('id="dk-tab-', at + 5); return html.slice(at, next < 0 ? undefined : next); };
  assert.match(html, /<section class="ld-blk rep" id="dk-rep" tabindex="-1" aria-label="Weekly report" hidden>.*Make a new report.*<div class="tabs" role="tablist"/s, 'the weekly report opens above the tabs, so it is there on every one');
  assert.ok(panel('practice').includes('id="dk-ai"'));
  assert.match(panel('practice'), /AI interview<\/h3><p><span class="dk-muted">No score yet<\/span>/);
  assert.match(panel('practice'), /System design<\/h3><p><span class="dk-muted">No score yet<\/span>/);
  assert.ok(panel('access').includes('data-erase'), 'Delete their data is on Access');
  const can = { reset: true, rollback: true, only: false };
  assert.match(D.accessHTML(l, can), /Delete can’t be undone\.<\/p>.*class="btn btn-quiet btn-danger" data-erase aria-label="Delete their data">Delete<\/button>/);
  assert.doesNotMatch(D.accessHTML({ id: B, name: 'Synthetic Trainer', role: 'trainer' }, can), /data-erase|Delete/, 'never for a trainer login');
  const rep = D.reportHTML({ summary: 'Synthetic <summary>', weakPoints: ['a', 'b'], actionItems: ['Do x'], generatedAt: '2026-12-07T12:00:00Z' }, l);
  assert.match(rep, /Synthetic &lt;summary&gt;/);
  assert.match(rep, /<h4>Weak points<\/h4><p>a, b<\/p>/);
  assert.match(rep, /<li>Do x<\/li>/);
  assert.match(rep, /data-rep-gen>Make a new report<\/button>/);
  assert.doesNotMatch(rep, /Earlier reports/, 'no route for earlier reports yet');
  assert.match(D.reportHTML(null, l), /No report yet/);
});

// ---- section 8: one cohort picker
test('AC-DADD-4: one cohort picker: the header select has All cohorts, and the roster lost its own picker and Refresh', () => {
  const D = load(['assets/js/trainer-ui.js', 'assets/js/trainer-leads.js', 'assets/js/trainer-desk.js']).FDETrainerDesk._test;
  const S = D.state;
  const el = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  S.el = el;
  S.today = '2026-12-07';
  S.cohorts = [{ slug: 'C12', label: 'Cohort 12', start: '2026-11-23', holidays: [] }, { slug: 'C13', label: 'Cohort 13' }];
  S.learners = [
    { id: A, name: 'Synthetic Learner Alpha', role: 'learner', cohort: 'C12', furthestDay: 8, lastActive: '2026-12-07' },
    { id: C, name: 'Synthetic Gamma', role: 'learner', cohort: 'C13', furthestDay: 0 },
  ];
  S.cohort = '__all';
  S.bridge = { tools: { ...el } };
  D.render();
  const tools = S.bridge.tools.innerHTML;
  S.bridge = null;
  assert.match(tools, /<select id="dk-cohort"><option value="__all" selected>All cohorts<\/option><option value="C12">Cohort 12<\/option><option value="C13">Cohort 13<\/option><\/select>/);
  assert.match(el.innerHTML, /Synthetic Learner Alpha/);
  assert.match(el.innerHTML, /Where everyone is: Cohort 12/, 'one board per cohort with dates');
  assert.match(el.innerHTML, /<b>Cohort 13<\/b> has no start date yet/, 'a cohort with no dates says so');
  assert.match(el.innerHTML, /id="dk-nd-h">1 needs you<\/h2><p class="dk-nd-wait">Still checking.*?<\/div><div class="dk-nd-in"><ul><li class="dk-nd-r">.*Synthetic Learner Alpha <span class="dk-nd-at">Cohort 12<\/span>/s, 'one list for every cohort, each name with its cohort');
  assert.equal(el.innerHTML.match(/class="dk-nd"/g).length, 1, 'one list, not one per cohort');
  assert.equal(D.groups().length, 2);
  for (const id of ['id="ov-cohort"', 'id="ov-refresh"', 'id="rep-name"']) assert.ok(!page.includes(id), id + ' is gone from the roster');
  assert.match(page, /onCohort: function/, 'the header select drives the roster');
});

// ---- sections 4 and 7
test('AC-DADD-5: email invites say when they were sent; Alert emails shows a count, never an address', () => {
  const E = require('../assets/js/trainer-email-signin.js');
  const now = Date.parse('2026-12-07T15:00:00Z');
  assert.equal(E.sentWord('2026-12-07T09:00:00Z', now), 'Today');
  assert.equal(E.sentWord('2026-12-06T09:00:00Z', now), 'Yesterday');
  assert.equal(E.sentWord('2026-12-04T09:00:00Z', now), '3 days ago');
  assert.equal(E.sentWord('', now), '');
  let api = null;
  vm.runInNewContext(read('assets/js/trainer-alert-test.js'), { window: { __FDE_ALERT_TEST_EXPORT__: (x) => { api = x; } }, document: {}, localStorage: { getItem: () => '' } });
  assert.match(api.whoText(3), /^Sent to 3 people /);
  assert.match(api.whoText(1), /^Sent to 1 person /);
  assert.doesNotMatch(api.whoText(null), /@/);
});

// ---- nothing under next/ links to old pages (AC-TDESK-3 checks the page; this covers the new script)
test('AC-DADD-6: the AI use script is loaded by the desk, between the leads helper and the desk', () => {
  const at = (n) => page.indexOf(n);
  assert.ok(at('assets/js/trainer-leads.js') < at('assets/js/trainer-ai-use.js') && at('assets/js/trainer-ai-use.js') < at('assets/js/trainer-desk.js'));
  assert.doesNotMatch(read('assets/js/trainer-ai-use.js'), /href=/, 'no links to any page');
});
