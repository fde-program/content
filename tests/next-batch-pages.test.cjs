'use strict';
// One site, pages by batch (next/open-weeks.js, FDE_BATCHES): a listed batch gets its own lesson files and open weeks;
// every other login, a signed-out visitor, a trainer and any error keep today's pages and list.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const NEXT = path.join(__dirname, '..', 'next');
const SRC = fs.readFileSync(path.join(NEXT, 'open-weeks.js'), 'utf8');
const LIVE_LIST = JSON.parse(/window\.FDE_OPEN_WEEKS = (\[[\d, ]+\]);/.exec(SRC)[1]);
const NEW = { cohort: '2601', open: [1], version: { 1: 'v2', 2: 'v2' } };
const TITLES = new Function('return ' + /window\.FDE_PAGE_VERSIONS = (\{[\s\S]*?\n\});/.exec(SRC)[1])().v2;
const NEW_MONDAY = TITLES[1].days[0].t;

// Runs the real file against stand-ins for the page, storage and server.
async function run({ page = 'index.html', who, answer, batches = [NEW], cache, links = [], blocked, down }) {
  const store = {};
  if (who) { store.fde_identity = JSON.stringify(who); store.fde_session = 's'; }
  if (cache) store.fde_batch = JSON.stringify(cache);
  const writes = [], calls = [], went = [];
  let reloads = 0;
  const anchors = links.map((href) => ({ href, className: '', innerHTML: '', getAttribute() { return this.href; }, setAttribute(k, v) { this.href = v; },
    parentNode: { replaceChild(s, a) { a.locked = true; }, querySelectorAll: () => [], appendChild() {} } }));
  const day = /^(w\d{2}d[1-5])(?:v\d)?\.html/.exec(page);
  const main = { hidden: false, parentNode: { insertBefore() {} } };
  const el = () => ({ setAttribute() {}, appendChild() {} });
  const document = { readyState: 'complete', documentElement: { classList: { add() {} } }, body: { appendChild() {} }, createElement: el, createTextNode: () => ({}),
    querySelector: (s) => (s.startsWith('meta') ? (day ? { getAttribute: () => day[1] } : null) : s === 'main' ? main : null),
    querySelectorAll: (s) => (s === 'a[href]' ? anchors : []), getElementById: () => null };
  const localStorage = { getItem: (k) => { if (blocked) throw new Error('blocked'); return k in store ? store[k] : null; }, setItem: (k, v) => { writes.push(k); store[k] = v; } };
  const [pathname, hash] = page.split('#');
  const location = { pathname: '/content/next/' + pathname, origin: 'https://site.test', search: '', hash: hash ? '#' + hash : '', replace: (u) => went.push(u), reload: () => { reloads++; } };
  const window = { FDE_RUN_URL: 'https://worker.test/', WEEKS: [{ w: 1, days: [{ t: 'Old Monday' }] }] };
  const fetch = async (u, o) => { calls.push([u, o]); if (down) throw new Error('offline'); return answer; };
  const src = SRC.replace(/window\.FDE_BATCHES = \[.*\];/, () => 'window.FDE_BATCHES = ' + JSON.stringify(batches) + ';');
  new Function('window', 'document', 'localStorage', 'location', 'fetch', src)(window, document, localStorage, location, fetch);
  const waited = !!window.FDE_BATCH_WAIT;
  await new Promise((r) => setTimeout(r, 5));
  return { open: window.FDE_OPEN_WEEKS, wait: window.FDE_BATCH_WAIT, waited, weeks: window.WEEKS, went, calls, writes, reloads, store, links: anchors.map((a) => (a.locked ? 'locked' : a.href)), gated: main.hidden };
}
const says = (cohort) => ({ ok: true, json: async () => ({ ok: true, link: null, cohort }) });
const A = { code: 'login-a', role: 'learner' }, B = { code: 'login-b', role: 'learner' }, T = { code: 'login-t', role: 'trainer' };
// What the browser remembers after the server named a login's batch.
async function remembered(who, cohort) { return JSON.parse((await run({ who, answer: says(cohort) })).store.fde_batch); }

test('AC-BATCH-1: with no batch listed, nothing is asked, saved or changed', async () => {
  for (const who of [undefined, A, T]) {
    const r = await run({ who, batches: [], page: 'w01d2.html', links: ['w01d3.html', 'w05d1.html'], answer: says('2601') });
    assert.deepEqual([r.open, r.calls, r.writes, r.went, r.reloads, r.links[0]], [LIVE_LIST, [], [], [], 0, 'w01d3.html']);
  }
});

test('AC-BATCH-2: cohort 2480 keeps its pages, open weeks and titles once another batch is listed', async () => {
  const cache = await remembered(A, '2480');
  for (const page of ['index.html', 'w01d1.html', 'w02d3.html#check', 'w03d1.html']) {
    const r = await run({ who: A, cache, page, answer: says('2480'), links: ['w01d1.html', 'w02d5.html#sources'] });
    assert.deepEqual([r.open, r.went, r.reloads, r.links, r.weeks[0].days[0].t, r.gated], [LIVE_LIST, [], 0, ['w01d1.html', 'w02d5.html#sources'], 'Old Monday', false]);
  }
  assert.equal((await run({ who: A, answer: says('2480') })).reloads, 0, 'learning that a login is 2480 changes nothing on the page');
});

test('AC-BATCH-3: the listed batch gets its own pages, open weeks and titles, through any link', async () => {
  const cache = await remembered(A, '2601');
  const hub = await run({ who: A, cache, links: ['w01d1.html', 'w01d3.html#check', 'w02d1.html', 'certifications.html', 'https://x.test/w01d1.html'] });
  assert.deepEqual(hub.open, [1]);
  assert.equal(hub.weeks[0].days[0].t, NEW_MONDAY);
  assert.deepEqual(hub.links, ['w01d1v2.html', 'w01d3v2.html#check', 'locked', 'certifications.html', 'https://x.test/w01d1.html']);
  const full = await run({ who: A, cache, links: ['https://site.test/content/next/w01d1.html?batch=2601', 'https://site.test/content/weeks/w01d1.html', 'https://site.test/content/next/w01d2v2.html?batch=2601'] });
  assert.deepEqual(full.links, ['https://site.test/content/next/w01d1v2.html?batch=2601', 'https://site.test/content/weeks/w01d1.html', 'https://site.test/content/next/w01d2v2.html?batch=2601'], 'batch-context.js writes links in full, and they still go straight to the new page');
  assert.deepEqual((await run({ who: A, cache, page: 'w01d2.html#check' })).went, ['w01d2v2.html#check'], 'an old link lands on the new page');
  assert.deepEqual((await run({ who: A, cache, page: 'w01d2v2.html' })).went, [], 'and stays there');
  assert.equal((await run({ who: A, cache, page: 'w03d1.html' })).gated, true, "a week open only for 2480 shows this batch the notice");
});

test('AC-BATCH-4: the first page after sign-in asks once, remembers, and redraws only for a listed batch', async () => {
  const first = await run({ who: A, answer: says('2601') });
  assert.deepEqual([first.calls.length, first.writes, first.reloads], [1, ['fde_batch'], 1]);
  assert.match(first.calls[0][0], /\/me\/class-link$/);
  assert.equal(first.calls[0][1].method, undefined, 'a read, never a write');
  const again = await run({ who: A, cache: JSON.parse(first.store.fde_batch) });
  assert.deepEqual([again.calls.length, again.reloads], [0, 0], 'no loop');
  assert.ok(!first.store.fde_batch.includes('login-a'), 'the login code is not copied');
});

test('AC-BATCH-5: unknown, signed out, server down, storage blocked or another login: today\'s pages', async () => {
  const cache = await remembered(A, '2601');
  for (const o of [{}, { who: A, down: true }, { who: A, answer: { ok: false, json: async () => ({}) } }, { who: A, blocked: true }, { who: B, cache, down: true }, { who: A, answer: says(null) }]) {
    const r = await run(Object.assign({ page: 'w01d1.html' }, o));
    assert.deepEqual([r.open, r.went, r.reloads], [LIVE_LIST, [], 0], JSON.stringify(o));
    assert.deepEqual((await run(Object.assign({ page: 'w01d1v2.html' }, o))).went, ['w01d1.html'], 'the new page sends them to today\'s');
  }
});

test('AC-BATCH-6: a trainer reads every version and is never sent elsewhere', async () => {
  for (const page of ['w01d1.html', 'w01d1v2.html']) {
    const r = await run({ who: T, page, answer: says('2601'), links: ['w01d2.html'] });
    assert.deepEqual([r.went, r.calls, r.links, r.open], [[], [], ['w01d2.html'], LIVE_LIST]);
  }
});

test('AC-BATCH-7: a version named in the live list has its five pages, each keeping its day id', () => {
  const live = new Function('return ' + /window\.FDE_BATCHES = (\[[\s\S]*?\]);\n/.exec(SRC)[1])();
  for (const b of live) for (const [w, v] of Object.entries(b.version || {})) for (let d = 1; d <= 5; d++) {
    const id = 'w' + String(w).padStart(2, '0') + 'd' + d, html = fs.readFileSync(path.join(NEXT, id + v + '.html'), 'utf8');
    assert.match(html, new RegExp('<meta name="fde-day" content="' + id + '">'));
  }
  assert.doesNotMatch(SRC, /method:\s*["'](POST|PUT|PATCH|DELETE)/i, 'this file never writes to the server');
  assert.doesNotMatch(SRC, /removeItem|\.clear\(/, 'and never clears anything saved in the browser');
});

test('AC-BATCH-8: a first visit holds its reading until the server names the batch, and a failure never lets it go', async () => {
  for (const o of [{ answer: says('2480') }, { answer: says('2601') }, { answer: says(null) }]) {
    const r = await run({ who: A, page: 'w01d1.html', ...o });
    assert.deepEqual([r.waited, r.wait], [true, null]);
  }
  for (const o of [{ answer: { ok: false } }, { down: true }]) {
    const r = await run({ who: A, page: 'w01d1.html', ...o });
    assert.ok(r.waited && r.wait, 'nothing may be sent by the wrong page\'s chapters');
  }
  assert.equal((await run({ who: A, page: 'w01d1.html', cache: { ...await remembered(A, '2480'), at: 0 }, down: true })).waited, false, 'a known batch never waits');
});

test('AC-BATCH-9: a QC auditor opens either version and is never sent to the other', async () => {
  const Q = { code: 'login-q', role: 'qc' }, GATE = fs.readFileSync(path.join(NEXT, 'batch-gate.js'), 'utf8');
  for (const page of ['w01d1.html', 'w01d1v2.html']) assert.deepEqual((await run({ who: Q, page, answer: says('2480') })).went, []);
  for (const [who, sent] of [[Q, 0], [T, 0], [A, 1]]) {
    const went = [], attrs = { 'data-day': 'w01d1', 'data-version': 'v2' }, window = {};
    new Function('window', 'document', 'localStorage', 'location', GATE)(window, { currentScript: { getAttribute: (k) => attrs[k] }, querySelector: () => null },
      { getItem: (k) => (k === 'fde_identity' ? JSON.stringify(who) : null) }, { search: '', hash: '', replace: (u) => went.push(u) });
    assert.equal(went.length, sent, who.role);
  }
});

test('AC-OPEN-5: Week 5 is open to every login without its own list, and not to the batch that has one', async () => {
  const live = new Function('return ' + /window\.FDE_BATCHES = (\[.*\]);/.exec(SRC)[1])();
  assert.ok(live.find((b) => b.cohort === '2512') && !live.some((b) => b.cohort === '2480'), 'only the later batch has a list of its own');
  const visit = async (cohort) => run({ who: A, batches: live, cache: await rememberedLive(cohort), page: 'w05d1.html', answer: says(cohort) });
  const rememberedLive = async (cohort) => JSON.parse((await run({ who: A, batches: live, answer: says(cohort) })).store.fde_batch);
  const now = await visit('2480'), later = await visit('2512');
  assert.deepEqual([now.open, now.gated], [[1, 2, 3, 4, 5], false]);
  assert.deepEqual([later.open, later.gated], [[1], true]);
});
