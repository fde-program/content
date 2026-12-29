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

/* Class times: Charles, Dec 28: trainers mark them in Eastern, "and then anyone else seeing it sees it in their actual
   time". TZ is read by Node when it changes, so each reader below is a real time zone. */
const EASTERN = 'America/New_York';
const TIMES = [{ time: '10:30', zone: EASTERN }, { time: '13:30', zone: EASTERN }];
function said(cal, iso, tz) {
  const before = process.env.TZ;
  process.env.TZ = tz;
  try { const { api } = load(), w = api.words(api.calendar(cal), Date.parse(iso)); return w.lead + w.main + w.tail + (w.soon ? ' *' : ''); } finally { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; }
}
const CAL = { classTimes: TIMES, start: '2026-12-07', holidays: ['2026-12-25'] };

test('AC-CLASS-TIMES: each reader sees the next class today in their own time zone', () => {
  assert.equal(said(CAL, '2026-12-29T14:00:00Z', EASTERN), 'Join class, 10:30 AM');
  assert.equal(said(CAL, '2026-12-29T14:00:00Z', 'America/Los_Angeles'), 'Join class, 7:30 AM');
  assert.equal(said(CAL, '2026-12-29T14:00:00Z', 'Asia/Kolkata'), 'Join class, 9:00 PM');
  assert.equal(said(CAL, '2026-12-29T16:00:00Z', 'America/Los_Angeles'), 'Join class, 10:30 AM', 'then the afternoon one');
  assert.equal(said(CAL, '2026-12-29T15:30:00Z', 'Asia/Tokyo'), 'Join now *', 'half past midnight there, the class of the day before here');
});

test('AC-CLASS-TIMES: ten minutes before, it turns and counts down; then Join now for a quarter of an hour', () => {
  const at = (t) => said(CAL, '2026-12-29T' + t + 'Z', EASTERN);
  assert.equal(at('15:19:59'), 'Join class, 10:30 AM');
  assert.equal(at('15:20:00'), 'Class in 10 min *');
  assert.equal(at('15:29:30'), 'Class in 1 min *');
  assert.equal(at('15:30:00'), 'Join now *');
  assert.equal(at('15:44:59'), 'Join now *');
  assert.equal(at('15:45:00'), 'Join class, 1:30 PM');
  assert.equal(at('18:45:00'), 'Join class', 'nothing left today');
});

test('AC-CLASS-TIMES: no time on a weekend, a day off or before the first day, and none without a list', () => {
  for (const [day, why] of [['2026-12-26', 'Saturday'], ['2026-12-25', 'a day off'], ['2026-12-04', 'before class starts']]) assert.equal(said(CAL, day + 'T15:25:00Z', EASTERN), 'Join class', why);
  for (const cal of [{}, { classTimes: [] }, { classTimes: null }, { classTimes: [{ time: '25:00', zone: EASTERN }, { time: '10:30', zone: 'Not/AZone' }, { time: '10:30' }, null, 'x'] }]) assert.equal(said(cal, '2026-12-29T15:25:00Z', EASTERN), 'Join class');
});

test('AC-CLASS-CHANGES: the button follows a class that moved, and skips one that was cancelled', () => {
  const on = (...list) => ({ ...CAL, classChanges: list.map(([time, to, date = '2026-12-29', zone = EASTERN]) => ({ date, time, to, zone })) });
  const at = (cal, t) => said(cal, '2026-12-29T' + t + ':00Z', EASTERN);
  assert.equal(at(on(['13:30', '15:00']), '16:00'), 'Join class, 3:00 PM');
  assert.equal(at(on(['13:30', '15:00']), '18:30'), 'Join class, 3:00 PM', 'not Join now at the old time');
  assert.equal(at(on(['13:30', '15:00']), '20:00'), 'Join now *');
  assert.equal(at(on(['10:30', '']), '15:25'), 'Join class, 1:30 PM');
  assert.equal(at(on(['10:30', ''], ['13:30', '']), '15:25'), 'Join class', 'no class left that day');
  for (const [other, why] of [[['10:30', '', '2026-12-30'], 'another day'], [['09:00', ''], 'a time that is no class'], [['10:30', '25:00'], 'no real time']]) assert.equal(at(on(other), '15:00'), 'Join class, 10:30 AM', why);
});

test('AC-CLASS-TIMES: a clock change moves the moment, not the class', () => {
  const { api } = load();
  assert.equal(new Date(api.moment('2027-03-12', '10:30', EASTERN)).toISOString(), '2027-03-12T15:30:00.000Z');
  assert.equal(new Date(api.moment('2027-03-15', '10:30', EASTERN)).toISOString(), '2027-03-15T14:30:00.000Z');
  assert.ok(Number.isNaN(api.moment('2027-03-15', '', EASTERN)));
});

test('AC-CLASS-TIMES: the button carries the time in what is read out, and turns orange by its class', async () => {
  const real = Date.now;
  Date.now = () => Date.parse('2026-12-29T15:25:00Z');
  try {
    const { api, bar } = load({ store: SIGNED_IN, fetchImpl: async () => reply(200, { ok: true, link: { url: LINK, cohort: 'ALPHA' }, ...CAL }) });
    globalThis.setTimeout = ((keep) => { const f = () => { globalThis.setTimeout = keep; return 0; }; return f; })(globalThis.setTimeout);
    globalThis.document.addEventListener = () => {};
    globalThis.document.dispatchEvent = () => {};
    const a = api.draw(await api.load());
    assert.equal(bar.kids.length, 1);
    assert.equal(a.className, 'class-link is-soon');
    assert.equal(a.attrs['aria-label'], 'Class in 5 min, on Zoom, ALPHA (opens a new tab)');
    assert.match(a.innerHTML, /<span class="lbl-x">Class in <\/span>5 min/);
  } finally { Date.now = real; delete globalThis.FDE_CLASS; }
});
