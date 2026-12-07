'use strict';
/* Bell, client lead and AI pause screens: the pure helpers, safe rendering of
   untrusted text, and the page wiring. Runs with node --test, no browser. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* A tiny element stand-in: enough for the render helpers, and it records whether
   anything was ever written through innerHTML. */
class FakeEl {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.className = ''; this._text = ''; this._html = null; this.attrs = {}; this.classList = { add: (c) => { this.className += ' ' + c; } }; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set innerHTML(v) { this._html = String(v); }
  get innerHTML() { return this._html; }
  appendChild(c) { this.children.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  find(cls) { if (this.className.split(/\s+/).includes(cls)) return this; for (const c of this.children) { const f = c.find && c.find(cls); if (f) return f; } return null; }
}
const fakeDoc = {
  createElement: (t) => new FakeEl(t),
  createTextNode: (s) => { const n = new FakeEl('#text'); n.textContent = s; return n; },
  addEventListener() {}, readyState: 'complete', getElementById: () => null,
};

function load(files, extra) {
  const ctx = { URL, console, setInterval() {}, clearInterval() {}, ...extra };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}

test('AI pause: only an ai_paused body is a pause, and its message is kept as plain text', () => {
  const w = load(['assets/js/ai-kit.js']);
  const p = w.FDEAI.pauseInfo({ ok: false, error: 'ai_paused', reason: 'burst', message: 'Take a short break.', retryAfter: 119.2 });
  assert.equal(p.reason, 'burst');
  assert.equal(p.message, 'Take a short break.');
  assert.equal(p.retryAfter, 120);
  assert.equal(w.FDEAI.pauseInfo({ ok: false, error: 'chat_cap', message: 'x' }), null);
  assert.equal(w.FDEAI.pauseInfo(null), null);
  const odd = w.FDEAI.pauseInfo({ error: 'ai_paused', reason: 'made_up', message: '' });
  assert.equal(odd.reason, 'unknown');
  assert.match(odd.message, /paused/);
  assert.equal(odd.retryAfter, null);
});

test('AI pause: wait wording and backend-origin check', () => {
  const w = load(['assets/js/ai-kit.js'], { FDE_RUN_URL: 'https://api.example.test/' });
  const t = w.FDEAI._test;
  assert.equal(t.waitWords(30), 'Try again in under a minute.');
  assert.equal(t.waitWords(120), 'Try again in about 2 minutes.');
  assert.equal(t.waitWords(3600), 'Try again in about 1 hour.');
  assert.ok(t.fromBackend('https://api.example.test/leads/chat'));
  assert.ok(t.fromBackend('https://fde-backend.jestercharles.workers.dev/coach/ask'));
  assert.ok(!t.fromBackend('https://evil.example/leads/chat'));
});

test('AI pause: the fetch watcher passes every response through untouched', async () => {
  const body = JSON.stringify({ ok: false, error: 'ai_paused', reason: 'loop', message: 'Paused.' });
  const res = { status: 429, url: 'https://fde-backend.jestercharles.workers.dev/x', clone() { return { json: async () => JSON.parse(body) }; }, json: async () => JSON.parse(body) };
  const w = load(['assets/js/ai-kit.js'], { fetch: async () => res });
  w.FDEAI._test.watchFetch();
  assert.ok(w.fetch.__fdeAiWatch);
  const got = await w.fetch('https://fde-backend.jestercharles.workers.dev/x');
  assert.equal(got, res);
  assert.equal((await got.json()).reason, 'loop');
});

test('AI mark is a drawn glyph with a worded label', () => {
  const w = load(['assets/js/ai-kit.js'], { document: fakeDoc });
  const m = w.FDEAI.mark('AI client lead');
  assert.equal(m.className, 'ai-mark');
  assert.match(m.innerHTML, /^<svg class="ai-mark-ic" viewBox="0 0 24 24" aria-hidden="true"/);
  assert.match(m.innerHTML, /stroke-width="2"/);
  assert.equal(m.textContent, 'AI client lead');
});

test('bell links: https and site paths only, mapped onto this site', () => {
  const w = load(['assets/js/notifications.js']);
  const h = w.FDENotifications._test.safeHref;
  assert.equal(h('/leads', '../'), '../client-lead.html');
  assert.equal(h('/trainer#learner-0123abcd', ''), 'trainer.html#learner-0123abcd');
  assert.equal(h('/weeks/w01/', ''), 'weeks/w01/');
  assert.equal(h('https://github.com/fde-program/content/pull/1', ''), 'https://github.com/fde-program/content/pull/1');
  for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', '//evil.example', '/\\evil.example', 'http://plain.example', 'data:text/html,x', '/../secret', '/a b', '', null, 'leads']) {
    assert.equal(h(bad, ''), null, `should refuse ${bad}`);
  }
  assert.equal(h('/leads#"><img src=x onerror=alert(1)>', ''), 'client-lead.html#imgsrc=xonerror=alert(1)');
});

test('bell wording: relative times and a capped badge', () => {
  const w = load(['assets/js/notifications.js']);
  const { ago, badgeWord } = w.FDENotifications._test;
  const now = Date.parse('2026-12-07T15:00:00Z');
  assert.equal(ago(now - 20e3, now), 'Just now');
  assert.equal(ago(now - 5 * 60e3, now), '5 min ago');
  assert.equal(ago(now - 3 * 3600e3, now), '3 hours ago');
  assert.equal(ago(now - 26 * 3600e3, now), 'Yesterday');
  assert.equal(badgeWord(7), '7');
  assert.equal(badgeWord(140), '99+');
});

test('client lead: decisions, usage and appeal follow the backend shapes', () => {
  const w = load(['assets/js/ai-kit.js', 'assets/js/client-lead.js']);
  const t = w.FDEClientLead._test;
  assert.equal(t.firstName('Dana Whitfield'), 'Dana');
  assert.equal(t.decisionOf('approved_with_conditions').w, 'Approved with conditions');
  assert.equal(t.decisionOf('not_ready').tone, 'muted');
  assert.equal(t.decisionOf('surprise').w, 'Decision recorded');
  assert.equal(t.usageWord({ chatToday: 12, chatCap: 40 }), '28 of 40 chat messages left today');
  assert.match(t.usageWord({ chatToday: 40, chatCap: 40 }), /Email still works/);
  assert.equal(t.canAppeal([{ decision: 'approved', at: 1 }, { decision: 'changes_requested', at: 2 }]), true);
  assert.equal(t.canAppeal([{ decision: 'changes_requested', at: 2, appeal: true }]), false);
  assert.equal(t.canAppeal([{ decision: 'changes_requested', at: 1 }, { decision: 'approved', at: 3 }]), false);
});

test('client lead: failures show the server\'s own words, AI pauses included', () => {
  const w = load(['assets/js/ai-kit.js', 'assets/js/client-lead.js']);
  const f = w.FDEClientLead._test.failWords;
  assert.equal(f({ status: 429, body: { error: 'ai_paused', reason: 'daily_cap', message: 'Limit reached.' } }, 'x'), 'Limit reached.');
  assert.equal(f({ status: 423, body: { error: 'paused', message: 'Dana is unavailable right now.' } }, 'x'), 'Dana is unavailable right now.');
  assert.match(f({ status: 0, body: null }, 'x'), /offline/);
  assert.equal(f({ status: 500, body: null }, 'Try again.'), 'Try again.');
});

test('client lead: messages render as text, never as HTML', () => {
  const w = load(['assets/js/ai-kit.js', 'assets/js/client-lead.js'], { document: fakeDoc });
  w.FDEClientLead._test.state.doc = fakeDoc;
  const evil = '<img src=x onerror="alert(1)"> please ship SSO';
  const li = w.FDEClientLead._test.renderMessage({ sender: 'lead', channel: 'email', subject: '<b>hi</b>', body: evil, at: Date.now() }, 'Dana Whitfield');
  assert.equal(li.find('cl-msg-body').textContent, evil);
  assert.equal(li.find('cl-msg-body').innerHTML, null);
  assert.equal(li.find('cl-msg-subject').textContent, '<b>hi</b>');
  assert.equal(li.find('ai-mark').textContent, 'AI client lead');
  const mine = w.FDEClientLead._test.renderMessage({ sender: 'learner', channel: 'chat', body: 'hi', at: Date.now() }, 'Dana');
  assert.equal(mine.find('ai-mark'), null, 'only the lead carries the AI mark');
});

test('new scripts only write fixed markup through innerHTML', () => {
  for (const f of ['assets/js/ai-kit.js', 'assets/js/notifications.js', 'assets/js/client-lead.js']) {
    const lines = read(f).split('\n').filter((l) => /\.innerHTML\s*=/.test(l));
    for (const l of lines) {
      assert.ok(!/\b(it|m|d|b|s|t|c|r|body|data|item|msg)\.\w+/.test(l.replace(/\bMARK_PATH\b|\bBELL\b/g, '')), `${f}: innerHTML takes data: ${l.trim()}`);
    }
  }
});

// Retired: the old root client-lead.html only forwards to next/client-lead.html now (tests/to-next.test.cjs checks the forwarders).

test('auth.js wires the AI kit everywhere and the bell for signed-in people', () => {
  const src = read('assets/js/auth.js');
  assert.match(src, /ai-kit\.js/);
  assert.match(src, /notifications\.js/);
  assert.match(src, /FDENotifications\.init\(document\)/);
  const css = read('assets/css/style.css');
  for (const sel of ['.ai-mark', '.ai-pause', '.nb-bell', '.nb-panel', '.nb-banner']) assert.ok(css.includes(sel), `style.css needs ${sel}`);
});

test('client lead: viewing a channel marks only that channel seen, once, then tells the top bar', async () => {
  const posts = [];
  let seenEvents = 0;
  const doc = { ...fakeDoc, hidden: false, querySelectorAll: () => [], querySelector: () => null,
    dispatchEvent: () => { seenEvents++; return true; } };
  const w = load(['assets/js/ai-kit.js', 'assets/js/client-lead.js'], {
    document: doc, CustomEvent: function (n) { this.type = n; },
    FDE_RUN_URL: 'https://example.invalid', FDE_ensureSession: async () => 'tok',
    fetch: async (url, o) => { posts.push([url, JSON.parse(o.body)]); return { ok: true, status: 200, json: async () => ({ ok: true }) }; },
  });
  const t = w.FDEClientLead._test;
  t.state.doc = doc;
  const d = { messages: [
    { sender: 'lead', channel: 'chat', at: 10 }, { sender: 'lead', channel: 'email', at: 20 }, { sender: 'learner', channel: 'chat', at: 99 },
  ] };
  t.setFilter('chat');
  await t.markSeen(d);
  assert.deepEqual(posts.map((p) => p[1].channel), ['chat'], 'the chat view clears chat only');
  assert.match(posts[0][0], /\/leads\/seen$/);
  assert.equal(seenEvents, 1);
  assert.equal(t.markSeen(d), null, 'nothing newer, no second call');
  t.setFilter('all');
  await t.markSeen(d);
  assert.deepEqual(posts.map((p) => p[1].channel), ['chat', 'email']);
  doc.hidden = true;
  d.messages.push({ sender: 'lead', channel: 'chat', at: 30 });
  assert.equal(t.markSeen(d), undefined, 'a hidden tab never marks seen');
  t.setFilter('bogus');
  assert.equal(t.state.filter, 'all');
});
