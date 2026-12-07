'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'assets/js/trainer-alert-test.js'), 'utf8');

function load() {
  let api = null;
  const window = { __FDE_ALERT_TEST_EXPORT__: (x) => { api = x; } };
  vm.runInNewContext(SRC, { window, document: {}, localStorage: { getItem: () => '' } });
  return api;
}

test('the trainer desk (next/trainer.html) loads the test alert script after the desk', () => {
  const html = fs.readFileSync(path.join(ROOT, 'next', 'trainer.html'), 'utf8');
  const at = html.indexOf('assets/js/trainer-alert-test.js');
  assert.ok(at > html.indexOf('assets/js/trainer-desk.js'), 'loaded after trainer-desk.js');
});

test('the button mounts only inside the owner-only card and posts to the test route', () => {
  assert.match(SRC, /#panel-admin \[data-owner-only\]/);
  assert.match(SRC, /"\/trainer\/alerts\/test"/);
  assert.match(SRC, /method: "POST"/);
  assert.match(SRC, /Bearer /);
});

test('describe: sent, skipped with a reason, and errors', () => {
  const { describe } = load();
  assert.equal(describe(200, { ok: true, recipients: 2 }).tone, 'ok');
  assert.match(describe(200, { ok: true, recipients: 1 }).text, /Sent to 1 address\b/);
  assert.match(describe(409, { ok: false, skipped: 'no_api_key' }).text, /^Not sent: the email service key is not set/);
  assert.match(describe(409, { ok: false, skipped: 'daily_cap' }).text, /limit/);
  assert.match(describe(403, { ok: false, error: 'owner_only' }).text, /only an owner/);
  assert.match(describe(502, { ok: false, error: 'http_422' }).text, /^Error: http_422\.$/);
  assert.match(describe(500, null).text, /answered 500/);
});

test('describe never echoes markup from the server', () => {
  const { describe } = load();
  const t = describe(409, { ok: false, skipped: '<img src=x onerror=alert(1)>' }).text;
  assert.doesNotMatch(t, /[<>=()]/);
});
