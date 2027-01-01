'use strict';

// First-login privacy notice: shown only when the Worker says the learner still
// needs the current version, records acceptance with that version, never blocks
// learning when the route is missing, and matches next/privacy.html word for word.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../assets/js/privacy-notice.js'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, '..', 'next', 'privacy.html'), 'utf8');

function makeNode(tag) {
  const listeners = {};
  const n = {
    tagName: tag.toUpperCase(), className: '', textContent: '', children: [], attrs: {},
    disabled: false, checked: false, inert: false, parentNode: null,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(t, fn) { (listeners[t] ||= []).push(fn); },
    fire(t, e = {}) { return Promise.all((listeners[t] || []).map(fn => fn(e))); },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    append(...cs) { cs.forEach(c => this.appendChild(c)); },
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null; },
    focus() {},
    querySelectorAll() { return []; },
  };
  return n;
}

function harness(responses) {
  const store = new Map();
  const calls = [];
  const body = makeNode('body');
  const main = makeNode('main');
  body.appendChild(main);
  const created = [];
  const document = {
    currentScript: { src: 'https://site.test/content/assets/js/privacy-notice.js' },
    body,
    activeElement: null,
    createElement(tag) { const n = makeNode(tag); created.push(n); return n; },
    createTextNode(t) { return { textContent: t, tagName: '#text' }; },
  };
  const window = {
    FDE_RUN_URL: 'https://worker.test',
    FDE_ensureSession: async () => 'tok',
  };
  const fetch = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', body: opts.body, auth: opts.headers && opts.headers.authorization });
    const key = (opts.method || 'GET') + ' ' + url.replace('https://worker.test', '');
    const r = responses[key] || { status: 404, data: { ok: false } };
    return { status: r.status, json: async () => r.data };
  };
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) };
  const ctx = { window, document, fetch, localStorage, URL, setTimeout: (fn) => fn(), Array, JSON, Object };
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  const overlay = () => body.children.find(c => /privacy-overlay/.test(c.className));
  const find = (cls) => created.find(n => n.className === cls || (n.tagName === 'INPUT' && cls === 'input'));
  return { api: window.FDEPrivacyNotice, calls, store, body, main, overlay, find, created };
}

const V = '2026-12-24';

test('the page and the notice carry the same version and wording', () => {
  const h = harness({});
  assert.equal(h.api.version, V);
  assert.match(page, new RegExp('data-notice-version="' + V + '"'));
  for (const [label, text] of h.api.items) {
    assert.ok(page.includes('<b>' + label + ':</b> ' + text.replace(/&/g, '&amp;')), 'privacy.html is missing: ' + label);
  }
  // Charles's wording, word for word (Dec 24): backups can't start until learners are told.
  assert.equal(h.api.items.find(([l]) => l === 'Backups')[1], 'We copy learner data to a private backup every night and delete each copy after 35 days. If your data is deleted, it can stay in those copies until then.');
  const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
  const copy = main + h.api.items.map(i => i.join(' ')).join(' ');
  assert.doesNotMatch(copy, /2463/, 'say FDE program, not 2463, in notice copy');
});

test('a missing route never blocks learning', async () => {
  const h = harness({});
  await h.api.check();
  assert.equal(h.overlay(), undefined);
  assert.equal(h.main.inert, false);
});

test('a learner who already accepted is not asked, and is remembered locally', async () => {
  const h = harness({ 'GET /auth/privacy': { status: 200, data: { ok: true, version: V, needed: false, ack: { version: V, at: 'x' } } } });
  await h.api.check();
  assert.equal(h.overlay(), undefined);
  assert.equal(h.store.get('fde_privacy_ok'), V);
  const n = h.calls.length;
  await h.api.check();
  assert.equal(h.calls.length, n, 'no second network call once remembered');
});

test('a learner who still needs it sees it, must tick the box, and acceptance sends the version', async () => {
  const h = harness({
    'GET /auth/privacy': { status: 200, data: { ok: true, version: V, needed: true, ack: null } },
    'POST /auth/privacy/ack': { status: 200, data: { ok: true, version: V, needed: false, ack: { version: V, at: 'now' } } },
  });
  await h.api.check();
  const o = h.overlay();
  assert.ok(o, 'notice shown');
  assert.equal(o.attrs['aria-modal'], 'true');
  assert.equal(h.main.inert, true, 'page behind is inert');
  const box = h.created.find(n => n.tagName === 'INPUT');
  const go = h.created.find(n => n.tagName === 'BUTTON');
  assert.equal(go.disabled, true);
  box.checked = true; await box.fire('change');
  assert.equal(go.disabled, false);
  await go.fire('click');
  const ack = h.calls.find(c => c.method === 'POST');
  assert.equal(ack.url, 'https://worker.test/auth/privacy/ack');
  assert.deepEqual(JSON.parse(ack.body), { version: V });
  assert.equal(ack.auth, 'Bearer tok');
  assert.equal(h.overlay(), undefined, 'closed after saving');
  assert.equal(h.main.inert, false);
  assert.equal(h.store.get('fde_privacy_ok'), V);
});

test('a failed save keeps the notice open with a retry message', async () => {
  const h = harness({
    'GET /auth/privacy': { status: 200, data: { ok: true, version: V, needed: true, ack: null } },
    'POST /auth/privacy/ack': { status: 503, data: { ok: false } },
  });
  await h.api.check();
  const box = h.created.find(n => n.tagName === 'INPUT');
  const go = h.created.find(n => n.tagName === 'BUTTON');
  box.checked = true; await box.fire('change');
  await go.fire('click');
  assert.ok(h.overlay(), 'still open');
  assert.match(h.created.find(n => n.className === 'lc-err').textContent, /didn't save/);
  assert.equal(h.store.get('fde_privacy_ok'), undefined);
});

test('auth.js loads the notice for learners only', () => {
  const auth = fs.readFileSync(require.resolve('../assets/js/auth.js'), 'utf8');
  assert.match(auth, /idt\.role === "learner"[\s\S]{0,120}privacy-notice\.js/);
});

// The notice is findable: every new-design footer, the sign-in card and the old address all lead to next/privacy.html.
// The terms draft stays unlinked until legal review.
test('the notice is linked from the footer, the sign-in card and the old address; the terms draft is not linked', () => {
  const root = path.join(__dirname, '..');
  const shell = fs.readFileSync(path.join(root, 'next', 'shell.js'), 'utf8');
  assert.match(shell, /function footPrivacy\(\)/);
  assert.match(shell, /SHELL_BASE \+ "privacy\.html"/);
  assert.match(shell, /loadAsk\(\);\s*footPrivacy\(\);/, 'boot adds the footer link');
  const auth = fs.readFileSync(path.join(root, 'assets', 'js', 'auth.js'), 'utf8');
  assert.match(auth, /<p class="lc-privacy"><a><\/a><\/p>/);
  assert.match(auth, /AUTH_BASE \+ "\.\.\/\.\.\/next\/privacy\.html"/);
  assert.match(auth, /querySelectorAll\("input, button, a\[href\]"\)/, 'the link is inside the card focus loop');
  const old = fs.readFileSync(path.join(root, 'privacy.html'), 'utf8');
  assert.match(old, /http-equiv="refresh" content="0; url=next\/privacy\.html"/);
  assert.doesNotMatch(page, /src="\.\.\/assets\/js\/auth\.js"/, 'the notice opens without signing in');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'docs' ? [] :
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(root).filter((f) => /\.(html|js)$/.test(f))) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /terms-draft/, path.relative(root, f) + ' links the terms draft');
  }
  const terms = fs.readFileSync(path.join(root, 'docs', 'legal', 'terms-draft.md'), 'utf8');
  assert.match(terms, /Draft, pending legal review\. Not in effect\./);
  assert.match(terms, /\[CONTACT TO BE CONFIRMED BY LEGAL REVIEW\]/);
  assert.doesNotMatch(terms, /2463/);
});

test('AC-FIRST-VISIT: what waits for the notice goes ahead on Continue, or at once when there is nothing to accept', async () => {
  let clear = 0;
  const h = harness({ 'GET /auth/privacy': { status: 200, data: { ok: true, needed: true, version: V } }, 'POST /auth/privacy/ack': { status: 200, data: { ok: true } } });
  await h.api.check(() => { clear++; });
  assert.ok(h.overlay()); assert.equal(clear, 0, 'the notice is up, so nothing else opens');
  const box = h.find('input'), go = h.created.find(n => n.tagName === 'BUTTON');
  box.checked = true; await box.fire('change'); await go.fire('click');
  assert.equal(h.overlay(), undefined); assert.equal(clear, 1);
  for (const r of [{}, { 'GET /auth/privacy': { status: 200, data: { ok: true, needed: false } } }]) {
    clear = 0; await harness(r).api.check(() => { clear++; });
    assert.equal(clear, 1, 'a service that is down, or a notice already accepted, holds nothing back');
  }
});
