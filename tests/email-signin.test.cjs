'use strict';
// Email sign-in on the site (assets/js/email-signin.js, auth.js) and the trainer
// desk's invite list parser (assets/js/trainer-email-signin.js). Every address,
// name and token here is synthetic; nothing leaves the process.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Document } = require('./support/page-model.cjs');

const ROOT = path.join(__dirname, '..');
const EMAIL_SRC = fs.readFileSync(path.join(ROOT, 'assets/js/email-signin.js'), 'utf8');
const AUTH_SRC = fs.readFileSync(path.join(ROOT, 'assets/js/auth.js'), 'utf8');
const desk = require('../assets/js/trainer-email-signin.js');

const TOKEN = 'a'.repeat(64);
const tick = () => new Promise((r) => setImmediate(r));

function page(hash, responses) {
  const doc = new Document('<html><body><main id="m"></main></body></html>');
  const proto = Object.getPrototypeOf(doc.createElement('div'));
  if (!proto.append) proto.append = function (...nodes) { nodes.forEach((n) => this.appendChild(n)); };
  const calls = [];
  const location = { hash, pathname: '/next/', search: '' };
  const history = { replaceState(_s, _t, url) { location.hash = ''; location.replaced = url; } };
  const fetch = async (url, init = {}) => {
    const p = new URL(url).pathname;
    calls.push({ path: p, body: init.body ? JSON.parse(init.body) : null });
    const [status, data] = (responses[p] || (() => [404, { ok: false }]))(init.body ? JSON.parse(init.body) : null);
    return { ok: status === 200, status, async json() { return data; } };
  };
  const window = { FDE_RUN_URL: 'https://run.test', location, history };
  window.window = window;
  vm.runInNewContext(EMAIL_SRC, { window, document: doc, fetch, URL, setTimeout: (fn) => fn(), console, Array, Object, JSON, String, Promise });
  return { doc, window, calls, location };
}

test('a sign-in link is scrubbed from the address bar and used only on the button press', async () => {
  const done = [];
  const p = page('#signin=' + TOKEN, { '/auth/email/link': () => [200, { ok: true, token: 'p.s', name: 'Ada Synthetic', role: 'learner' }] });
  const link = p.window.FDEEmailSignin.takeLink();
  assert.deepEqual({ ...link }, { kind: 'signin', token: TOKEN });
  assert.equal(p.location.hash, '', 'token leaves the address bar at once');
  p.window.FDEEmailSignin.showLink(link, (r) => done.push(r));
  await tick();
  assert.equal(p.calls.length, 0, 'opening the page (or a mail scanner) does not use the link');
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.deepEqual(p.calls.map((c) => c.path), ['/auth/email/link']);
  assert.deepEqual(p.calls[0].body, { token: TOKEN });
  assert.equal(done[0].name, 'Ada Synthetic');
});

test('a used or expired sign-in link offers a fresh email instead', async () => {
  const p = page('#signin=' + TOKEN, { '/auth/email/link': () => [401, { ok: false, error: 'bad_link' }] });
  p.window.FDEEmailSignin.showLink(p.window.FDEEmailSignin.takeLink(), () => {});
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.ok(p.doc.getElementById('es-email'), 'email form shown');
  assert.match(p.doc.body.textContent, /already used or has expired/);
});

test('an invite signs the learner in with one press and no access code', async () => {
  const done = [];
  const p = page('#invite=' + TOKEN, { '/auth/email/claim': () => [200, { ok: true, token: 'p.s', name: 'Ada Synthetic', role: 'learner' }] });
  p.window.FDEEmailSignin.showLink(p.window.FDEEmailSignin.takeLink(), (r) => done.push(r));
  await tick();
  assert.equal(p.calls.length, 0, 'opening the page (or a mail scanner) does not use the link');
  assert.equal(p.doc.getElementById('es-invite-code'), null, 'no access code field');
  assert.doesNotMatch(p.doc.body.textContent, /access code/i);
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.deepEqual(p.calls.map((c) => c.path), ['/auth/email/claim']);
  assert.deepEqual(p.calls[0].body, { token: TOKEN });
  assert.equal(done[0].name, 'Ada Synthetic');
});

test('a used or expired invite says so and offers email sign-in', async () => {
  const p = page('#invite=' + TOKEN, { '/auth/email/claim': () => [401, { ok: false, error: 'bad_invite' }] });
  p.window.FDEEmailSignin.showLink(p.window.FDEEmailSignin.takeLink(), () => {});
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.match(p.doc.querySelector('.lc-err').textContent, /within 48 hours.*resend the invite/);
  assert.ok(p.doc.querySelector('.lc-alt'), 'offers email sign-in');
});

test('an older invite asks for the access code once, then posts it with the token', async () => {
  const done = [];
  let answer = [400, { ok: false, error: 'code_needed' }];
  const p = page('#invite=' + TOKEN, { '/auth/email/claim': () => answer });
  p.window.FDEEmailSignin.showLink(p.window.FDEEmailSignin.takeLink(), (r) => done.push(r));
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.deepEqual(p.calls[0].body, { token: TOKEN });
  assert.ok(p.doc.getElementById('es-invite-code'), 'code field appears for an older invite');
  answer = [401, { ok: false, error: 'name_mismatch' }];
  p.doc.getElementById('es-invite-code').value = 'SYNTH-CODE';
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.deepEqual(p.calls[1].body, { token: TOKEN, code: 'SYNTH-CODE' });
  assert.match(p.doc.querySelector('.lc-err').textContent, /doesn't match this invite/);
  answer = [401, { ok: false, error: 'bad_code', left: 2 }];
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.match(p.doc.querySelector('.lc-err').textContent, /2 tries left before this link locks/);
  answer = [401, { ok: false, error: 'invite_locked' }];
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.match(p.doc.querySelector('.lc-err').textContent, /5th wrong access code.*resend the invite/);
  assert.equal(p.doc.querySelector('.lc-go').disabled, true, 'no more tries on a dead link');
});

test('email then code: the start answer never says whether the address is known', async () => {
  const done = [];
  const p = page('', {
    '/auth/email/status': () => [200, { ok: true, on: true }],
    '/auth/email/start': () => [200, { ok: true }],
    '/auth/email/verify': (b) => (b.code === '123456' ? [200, { ok: true, token: 'p.s', name: 'Ada', role: 'learner' }] : [401, { ok: false, error: 'bad_code' }]),
  });
  const card = p.doc.createElement('div');
  card.className = 'login-card';
  p.doc.body.appendChild(card);
  p.window.FDEEmailSignin.offer(card, (r) => done.push(r));
  await tick(); await tick();
  card.querySelector('.lc-alt').click();
  p.doc.getElementById('es-email').value = 'ada@example.test';
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.match(card.textContent, /If that address is on your trainer's list/);
  p.doc.getElementById('es-code').value = '000000';
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.match(card.querySelector('.lc-err').textContent, /didn't work/);
  p.doc.getElementById('es-code').value = '123 456';
  p.doc.querySelector('.lc-go').click();
  await tick();
  assert.deepEqual(p.calls.at(-1).body, { email: 'ada@example.test', code: '123456' });
  assert.equal(done.length, 1);
});

test('no email option while the backend has it switched off', async () => {
  const p = page('', { '/auth/email/status': () => [200, { ok: true, on: false }] });
  const card = p.doc.createElement('div');
  p.doc.body.appendChild(card);
  p.window.FDEEmailSignin.offer(card, () => {});
  await tick(); await tick();
  assert.equal(card.querySelector('.lc-alt'), null);
});

function authWith(identity) {
  const store = new Map([['fde_identity', JSON.stringify(identity)]]);
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const window = { FDE_RUN_URL: 'https://run.test' };
  const document = { currentScript: null, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } };
  vm.runInNewContext(AUTH_SRC, { window, document, localStorage, location: { pathname: '/', hash: '', reload() {} }, URL, setTimeout: () => 0, Promise, console, atob, Date, JSON });
  return { window, store };
}
const tokenFor = (exp) => Buffer.from(JSON.stringify({ sub: 'x', exp })).toString('base64url') + '.sig';

test('an email session is used as is, and forgotten once it expires (no code to re-mint)', async () => {
  const live = tokenFor(Date.now() + 60_000);
  const a = authWith({ code: live, name: 'Ada', role: 'learner', via: 'email' });
  assert.equal(a.window.FDE_getIdentity().code, live);
  a.store.delete('fde_session');
  assert.equal(await a.window.FDE_ensureSession(false), live);
  assert.equal(await a.window.FDE_ensureSession(true), '', 'a refused token signs the learner out');
  assert.equal(a.store.has('fde_identity'), false);

  const b = authWith({ code: tokenFor(Date.now() - 1), name: 'Ada', role: 'learner', via: 'email' });
  assert.equal(b.window.FDE_getIdentity(), null);
  assert.equal(b.store.has('fde_identity'), false);
});

test('desk: pasted invite lists parse in the usual shapes and flag bad lines', () => {
  const lines = desk.parseInviteLines([
    'Ada Synthetic, ada@example.test',
    'bea@example.test, Bea Synthetic',
    'Cy Synthetic <cy@example.test>',
    'Di Synthetic\tdi@example.test',
    '',
    'no email here',
    'ed@example.test',
  ].join('\n'));
  assert.deepEqual(lines.filter((x) => !x.bad).map(({ name, email }) => ({ name, email })), [
    { name: 'Ada Synthetic', email: 'ada@example.test' },
    { name: 'Bea Synthetic', email: 'bea@example.test' },
    { name: 'Cy Synthetic', email: 'cy@example.test' },
    { name: 'Di Synthetic', email: 'di@example.test' },
  ]);
  assert.deepEqual(lines.filter((x) => x.bad).map((x) => x.line), ['no email here', 'ed@example.test']);
});

test('desk: everything about email ships hidden and the page loads its scripts', () => {
  const html = fs.readFileSync(path.join(ROOT, 'next', 'trainer.html'), 'utf8');
  const parts = html.match(/<[a-z]+ [^>]*\bei-col\b[^>]*>/g);
  assert.ok(parts.length >= 4, 'the Email column (and its waiting rows), Bulk invite and Invites waiting');
  for (const tag of parts) assert.match(tag, / hidden>$/, tag);
  assert.match(html, /<div id="f-email-f" hidden>/, 'and the email box on Add a login');
  assert.match(html, /<script src="\.\.\/assets\/js\/trainer-email-signin\.js">/);
  assert.match(html, /<script src="\.\.\/assets\/js\/trainer-logins\.js">/);
  assert.equal(desk.emailCell({ id: 'x', role: 'learner', email: 'a…@example.test' }), '', 'no email cell while off');
});

// Dec 10: trainers sign in by email too (fde-backend PR 98). Only an owner may set a trainer's email, and owner
// logins stay code-only, so the owner's own row and every trainer row a non-owner sees still say "Code only".
test('desk: an owner can add an email to a trainer row; their own row and non-owners see Code only', async () => {
  assert.equal(desk.emailCell({ id: 't', role: 'trainer' }), '', 'still nothing while email sign-in is off');
  const src = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'trainer-email-signin.js'), 'utf8');
  const mod = { exports: {} };
  const fetch = async () => ({ ok: true, status: 200, async json() { return { ok: true, on: true }; } });
  vm.runInNewContext(src, { module: mod, fetch, document: { getElementById: () => null }, console, Array, Object, JSON, String, Promise });
  const d = mod.exports;
  let you = { id: 'owner1', owner: true };
  assert.equal(await d.mount({ run: 'https://run.test', headers: () => ({}), reload() {}, you: () => you }), true);
  assert.match(d.emailCell({ id: 'bryan', role: 'trainer' }), /data-email-add="bryan">Add email/);
  assert.match(d.emailCell({ id: 'owner1', role: 'trainer' }), /Code only/);
  assert.match(d.emailCell({ id: 'ada', role: 'learner' }), /Add email/);
  you = { id: 'tr2', owner: false };
  assert.match(d.emailCell({ id: 'bryan', role: 'trainer' }), /Code only/);
  assert.match(src, /owner_code_only: "Owner logins sign in with their access code only\."/);
});

// The browser's confirm box became the check step on Dec 26. AC-LOGINS-BULK in next-desk-logins.test.cjs runs it: every
// name and full address, the cohort and the count show before anything is sent.
test('desk: a bad invite line keeps its place and a best guess at its two parts, and no browser box is left', () => {
  const lines = desk.parseInviteLines('Ada Synthetic, ada@example.test\n\nBea Synthetic, bea.example\ncy@example.test\nDi Synthetic');
  assert.deepEqual(lines.map((l) => [l.at, l.name, l.email, l.bad]), [
    [0, 'Ada Synthetic', 'ada@example.test', false], [2, 'Bea Synthetic', 'bea.example', true], [3, '', 'cy@example.test', true], [4, 'Di Synthetic', '', true],
  ]);
  for (const f of ['trainer-email-signin.js', 'trainer-logins.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', f), 'utf8'), /\b(?:confirm|alert|prompt)\(/, f);
  }
  const html = fs.readFileSync(path.join(__dirname, '..', 'next', 'trainer.html'), 'utf8');
  assert.match(html, /<select id="ei-cohort">/);
  assert.doesNotMatch(html, /type their access code once/);
});
