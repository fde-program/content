'use strict';
// Feedback button (next/feedback.js, feedback.css): loaded by shell.js on every page, files a report through
// fde-backend POST /feedback. Fake service only; nothing here reaches GitHub.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function load({ store = {}, fetchImpl, ensure, run = 'https://worker.test/' } = {}) {
  delete require.cache[require.resolve('../next/feedback.js')];
  const calls = [];
  globalThis.window = globalThis;
  globalThis.FDE_FEEDBACK_NO_AUTO = true;
  globalThis.FDE_FEEDBACK_READY = false;
  globalThis.FDE_RUN_URL = run;
  globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null) };
  if (ensure === null) delete globalThis.FDE_ensureSession; else globalThis.FDE_ensureSession = ensure || (async () => store.fde_session || '');
  globalThis.fetch = async (url, opts) => { calls.push({ url, opts }); return fetchImpl(url, opts); };
  globalThis.document = { readyState: 'complete', currentScript: { src: 'https://site.test/content/next/feedback.js' }, createElement: () => ({}), body: { appendChild() {} } };
  require('../next/feedback.js');
  return { api: globalThis.FDE_FEEDBACK_TEST, calls };
}
const reply = (status, body) => ({ status, json: async () => body });
const REPORT = { kind: 'bug', text: 'The chart overlaps.', page: { path: '/content/next/x.html', title: 'X', section: 'a', sectionTitle: 'A' }, meta: { week: 1, day: 2, screen: 'phone', theme: 'dark' } };

test('send: posts the report with the session as a bearer, to FDE_RUN_URL/feedback only', async () => {
  const { api, calls } = load({ store: { fde_session: 'tok' }, fetchImpl: async () => reply(200, { ok: true, issue: 212 }) });
  const r = await api.send(REPORT);
  assert.equal(r.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://worker.test/feedback');
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers.Authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(calls[0].opts.body), REPORT);
});

test('send: no session means no call (401 for the message), and a thrown fetch is a network failure', async () => {
  const a = load({ store: {}, fetchImpl: async () => reply(200, {}) });
  assert.equal((await a.api.send(REPORT)).status, 401);
  assert.equal(a.calls.length, 0);
  const b = load({ store: { fde_session: 't' }, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal((await b.api.send(REPORT)).status, 0);
  // Without auth.js on the page: the stored session, then an email sign-in's own token.
  const c = load({ store: { fde_identity: '{"code":"eml.tok","via":"email"}' }, ensure: null, fetchImpl: async () => reply(200, { ok: true }) });
  await c.api.send(REPORT);
  assert.equal(c.calls[0].opts.headers.Authorization, 'Bearer eml.tok');
});

test('outcome: each answer gets fixed words; the service text and odd links never show', () => {
  const { api } = load({ fetchImpl: async () => reply(200, {}) });
  const ok = api.outcome({ status: 200, data: { ok: true, issue: 212, url: 'https://github.com/fde-program/content/issues/212' } });
  assert.equal(ok.ok, true);
  assert.equal(ok.text, "Thanks. It's on the board as issue #212, and you'll see it get picked up there.");
  assert.equal(ok.url, 'https://github.com/fde-program/content/issues/212');
  assert.equal(api.outcome({ status: 200, data: { ok: true, issue: 3, url: 'javascript:alert(1)' } }).url, '');
  assert.equal(api.outcome({ status: 200, data: { ok: true, issue: 3, url: 'https://evil.test/issues/3' } }).url, '');
  assert.equal(api.outcome({ status: 200, data: { ok: true, duplicate: true, issue: 9 } }).text, 'You already sent this one, issue #9.');
  assert.equal(api.outcome({ status: 429, data: { error: 'daily_limit', limit: 5 } }).text, "You've sent 5 today. Thanks, try again tomorrow.");
  assert.equal(api.outcome({ status: 429, data: { error: 'site_busy' } }).err, 'busy');
  assert.equal(api.outcome({ status: 401, data: {} }).err, 'auth');
  assert.equal(api.outcome({ status: 503, data: { error: 'feedback_off' } }).text, "Feedback isn't switched on yet. Your text is kept.");
  assert.equal(api.outcome({ status: 502, data: { error: '<b>boom</b>' } }).text, "Couldn't send it just now. Your text is kept, so try again.");
  assert.equal(api.outcome({ status: 0, data: {} }).err, 'net');
});

test('context helpers: week and day only from a fde-day meta shape; screen buckets', () => {
  const { api } = load({ fetchImpl: async () => reply(200, {}) });
  assert.deepEqual(api.weekDayOf('w01d2'), { week: 1, day: 2 });
  assert.deepEqual(api.weekDayOf('w10d5'), { week: 10, day: 5 });
  assert.deepEqual(api.weekDayOf('w01d6'), { week: null, day: null });
  assert.deepEqual(api.weekDayOf('<script>'), { week: null, day: null });
  assert.equal(api.screenFor(375), 'phone');
  assert.equal(api.screenFor(800), 'tablet');
  assert.equal(api.screenFor(1440), 'desktop');
});

test('every page gets it: shell.js loads feedback.css and feedback.js; phones get it in the menu sheet', () => {
  const shell = read('next/shell.js');
  assert.match(shell, /function loadFeedback\(\)/);
  assert.match(shell, /SHELL_BASE \+ "feedback\.css"/);
  assert.match(shell, /SHELL_BASE \+ "feedback\.js"/);
  assert.match(shell, /footPrivacy\(\);\s*loadFeedback\(\);/);
  const nav = read('next/topnav.js');
  assert.match(nav, /window\.FDE_feedback\.open\(\)/);
  assert.match(nav, /"fde-feedback-ready", fillSheet/);
  assert.match(read('next/feedback.css'), /@media \(max-width: 639px\) \{ \.topbar\.nm \.fb-open \{ display: none; \} \}/);
});

test('safe by construction: text set with textContent, one fixed icon as markup, no inline handlers', () => {
  const js = read('next/feedback.js');
  const html = js.match(/innerHTML\s*=\s*[^;]+;/g) || [];
  assert.deepEqual(html, ['innerHTML = ICON;']);
  assert.doesNotMatch(js, /insertAdjacentHTML|outerHTML|document\.write|eval\(|new Function/);
  assert.match(js, /String\(window\.FDE_RUN_URL \|\| ""\)/, 'the address comes only from FDE_RUN_URL');
  assert.match(js, /setAttribute\("role", "dialog"\)/);
  assert.match(js, /aria-live", "polite"/);
  assert.match(js, /e\.key === "Escape"/);
  assert.match(js, /e\.key !== "Tab"/, 'focus stays in the sheet');
});

test('D tokens only: no hard-coded colors, motion is transform and opacity, reduced motion honored', () => {
  const css = read('next/feedback.css');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  assert.doesNotMatch(css, /transition:\s*all|text-transform:\s*uppercase|letter-spacing:\s*0\.[1-9]/);
  for (const m of css.matchAll(/transition:\s*([^;]+);/g)) assert.match(m[1], /^(transform|none)\b/, m[1]);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(css, /scale\(0\.97\)/);
  assert.doesNotMatch(css, /scale\(0\)/);
  for (const t of css.matchAll(/var\(--([a-z0-9-]+)\)/g)) assert.match(read('next/shell.css'), new RegExp(`--${t[1]}:`), t[1]);
});

test('the privacy notice says where feedback goes, in the page and the sign-in notice alike', () => {
  const page = read('next/privacy.html');
  const notice = read('assets/js/privacy-notice.js');
  const line = "what you send with the Feedback button goes on the program's public GitHub issue board";
  assert.ok(page.includes('<b>Feedback button:</b> ' + line));
  assert.ok(notice.includes('["Feedback button", "' + line));
});

test('the feedback sheet never styles the bare .fb class that lesson checks, demos and figures use', () => {
  // shell.js loads feedback.css on every page. A bare .fb rule there (position: fixed) pulled every quick-check
  // answer (lesson.js setFb), demo answer (demos.js) and figure ending (figkit.js "fk-end fb") out of its card.
  const css = read('next/feedback.css');
  assert.equal((css.match(/\.fb(?![-\w])/g) || []).length, 0, 'feedback.css must scope its rules to .fb-sheet');
  assert.ok(css.includes('.fb-sheet {'));
  const js = read('next/feedback.js');
  assert.ok(js.includes('el("div", "fb-sheet")'));
  assert.ok(!/el\("div", "fb"\)/.test(js));
  // the quick checks still write into .fb, and lesson.css still draws it inside the card
  assert.ok(read('next/lesson.js').includes('box.querySelector(".fb")'));
  assert.match(read('next/lesson.css'), /\n\.fb \{ margin: 10px 0 0;/);
});
