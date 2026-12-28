'use strict';
// Join class button (next/class-link.js): drawn only for a signed-in caller whose own cohort has a
// Zoom link (fde-backend GET /me/class-link). Fake links only; the real one never goes in this repo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const LINK = 'https://example.zoom.us/j/0';

function fakeBar() {
  const kids = [];
  const nav = { className: 'topnav' }, brand = { className: 'brand' };
  return {
    kids, nav, children: [brand, nav], classList: { add() {} },
    querySelector(sel) {
      if (sel === '.class-link') return kids.find((k) => k.className === 'class-link') || null;
      if (sel === '.brand') return brand;
      return null;
    },
    insertBefore(node, before) { node.before = before; kids.push(node); },
  };
}
function fakeEl(tag) {
  const attrs = {};
  return { tag, attrs, setAttribute(k, v) { attrs[k] = String(v); }, innerHTML: '', className: '' };
}

// Loads the module into a fresh global with its own storage, fetch and top bar.
function load({ store = {}, fetchImpl, ensure } = {}) {
  delete require.cache[require.resolve('../next/class-link.js')];
  const bar = fakeBar();
  const calls = [];
  globalThis.FDE_CLASS_LINK_NO_AUTO = true;
  globalThis.FDE_RUN_URL = 'https://worker.test/';
  globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null) };
  globalThis.FDE_ensureSession = ensure || (async () => store.fde_session || '');
  globalThis.fetch = async (url, opts) => { calls.push({ url, opts }); return fetchImpl ? fetchImpl(url, opts) : { ok: true, json: async () => ({ ok: true, link: null }) }; };
  globalThis.document = {
    readyState: 'complete',
    querySelector: (sel) => (sel === '.topbar-in' ? bar : null),
    createElement: fakeEl,
  };
  require('../next/class-link.js');
  return { api: globalThis.FDE_CLASS_LINK._test, bar, calls };
}
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const SIGNED_IN = { fde_identity: '{"name":"Sam","role":"learner"}', fde_session: 'tok' };

test('signed out: nothing is fetched and nothing is drawn', async () => {
  const { api, bar, calls } = load({ store: {} });
  assert.equal(await api.load(), null);
  assert.equal(calls.length, 0);
  api.draw(await api.load());
  assert.equal(bar.kids.length, 0);
});

test('signed in with no cohort (link:null), a 401 or a failed call: no button', async () => {
  for (const r of [reply(200, { ok: true, link: null }), reply(401, { ok: false }), reply(503, { ok: false })]) {
    const { api, bar, calls } = load({ store: SIGNED_IN, fetchImpl: async () => r });
    api.draw(await api.load());
    assert.equal(calls.length, 1, 'one call, no retry');
    assert.equal(bar.kids.length, 0);
  }
  const thrown = load({ store: SIGNED_IN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(await thrown.api.load(), null);
});

test('signed in with an assigned cohort that has a link: one Join class link right after the logo', async () => {
  const { api, bar, calls } = load({ store: SIGNED_IN, fetchImpl: async () => reply(200, { ok: true, link: { url: LINK, cohort: 'ALPHA' } }) });
  const link = await api.load();
  assert.deepEqual(link, { url: LINK, cohort: 'ALPHA' });
  assert.equal(calls[0].url, 'https://worker.test/me/class-link');
  assert.equal(calls[0].opts.headers.authorization, 'Bearer tok');
  const a = api.draw(link);
  assert.equal(bar.kids.length, 1);
  assert.equal(a.href, LINK);
  assert.equal(a.target, '_blank');
  assert.equal(a.rel, 'noopener noreferrer');
  assert.equal(a.before, bar.nav);
  assert.match(a.attrs['aria-label'], /^Join class on Zoom, ALPHA/);
  assert.match(a.innerHTML, /Join class/);
  api.draw(link);
  assert.equal(bar.kids.length, 1, 'drawn once');
});

test('a link that is not https on zoom.us is never drawn', async () => {
  const { api } = load();
  for (const bad of ['http://example.zoom.us/j/0', 'https://zoom.us.example.com/j/0', 'https://examplezoom.us/j/0',
    'https://user:pw@example.zoom.us/j/0', 'https://example.zoom.us:8443/j/0', 'javascript:alert(1)', '', null]) {
    assert.equal(api.pick({ ok: true, link: { url: bad, cohort: 'ALPHA' } }), null, String(bad));
  }
  assert.equal(api.pick({ ok: false, link: { url: LINK } }), null);
  assert.ok(api.zoomOk('https://zoom.us/j/1'));
});

test('every page but the trainer desk loads the module once, from shell.js, and no real Zoom link is in the site', () => {
  const root = path.join(__dirname, '..');
  const next = path.join(root, 'next');
  const shell = fs.readFileSync(path.join(next, 'shell.js'), 'utf8');
  assert.match(shell, /getAttribute\("data-page"\) === "trainer"[^\n]*return;\s*[^\n]*"class-link\.js"/);
  assert.match(fs.readFileSync(path.join(next, 'trainer.html'), 'utf8'), /<body data-page="trainer"/);
  for (const f of fs.readdirSync(next).filter((n) => n.endsWith('.html'))) {
    const page = fs.readFileSync(path.join(next, f), 'utf8');
    assert.doesNotMatch(page, /class-link\.js/, f + ' would load it twice');
    // shell.html is the style reference; without roster.js a page has no service address, so no Join class
    if (f !== 'shell.html' && /class="topbar/.test(page)) assert.match(page, /assets\/js\/roster\.js/, f);
  }
  const src = fs.readFileSync(path.join(root, 'next/class-link.js'), 'utf8') + fs.readFileSync(path.join(root, 'assets/js/trainer-desk.js'), 'utf8');
  assert.doesNotMatch(src, /zoom\.us\/j\/\d{6,}/, 'a meeting id in the code');
  assert.doesNotMatch(src, /pwd=/, 'a passcode in the code');
});
