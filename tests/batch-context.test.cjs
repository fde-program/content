'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../assets/js/batch-context.js');
const config = require('../assets/js/curriculum-config.js');

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

test('deep-link batch wins over persisted state and remains the selected model on reload', () => {
  const storage = memoryStorage({ fde_batch_context: '2463' });
  const location = { href: 'https://example.test/content/index.html?batch=2567#trainer-start' };
  const context = api.create(config, storage, location);

  assert.equal(context.read(), '2567');
  assert.equal(context.write(context.read()).persisted, true);
  assert.equal(storage.getItem('fde_batch_context'), '2567');
  assert.equal(api.modelFor(config, context.read()).id, 'ltm-2567');
});

test('supported cohorts resolve explicitly and unrelated cohorts do not inherit 2567 content', () => {
  assert.equal(api.modelFor(config, '2567').id, 'ltm-2567');
  assert.equal(api.modelFor(config, '2463'), null);
  assert.equal(api.modelFor(config, '987654321'), null);
  assert.deepEqual(config.batch.next, { id: null, label: 'Next batch', status: 'unconfigured' });
});

test('curriculum navigation carries batch context without dropping route state', () => {
  assert.equal(
    api.contextualizeHref('client-delivery.html?w=5#packet', '2567', 'https://example.test/content/index.html'),
    'https://example.test/content/client-delivery.html?w=5&batch=2567#packet',
  );
  assert.equal(
    api.contextualizeHref('../../index.html#curriculum', '2567', 'https://example.test/content/weeks/w06/w06d1.html'),
    'https://example.test/content/index.html?batch=2567#curriculum',
  );
  assert.equal(
    api.contextualizeHref('d2.html?cloud=gcp#exercise', '2567', 'https://example.test/content/weeks/w01/d1.html'),
    'https://example.test/content/weeks/w01/d2.html?cloud=gcp&batch=2567#exercise',
  );
  assert.equal(
    api.contextualizeHref('https://outside.test/lesson', '2567', 'https://example.test/content/index.html'),
    'https://outside.test/lesson',
  );
});

test('Week 1 history, reload, and unsupported deep links resolve without cohort leakage', () => {
  const storage = memoryStorage({ fde_batch_context: '2567' });
  const location = { href: 'https://example.test/content/weeks/w01/d3.html?batch=9001&cloud=aws#exercise' };
  const context = api.create(config, storage, location);

  assert.equal(context.read(), '9001');
  assert.equal(api.modelFor(config, context.read()), null);
  assert.equal(context.write(context.read()).persisted, true);
  assert.equal(storage.getItem('fde_batch_context'), '9001');

  location.href = 'https://example.test/content/weeks/w01/d3.html?batch=2567&cloud=aws#exercise';
  assert.equal(context.read(), '2567');
  assert.equal(api.modelFor(config, context.read()).id, 'ltm-2567');

  // Reload keeps the deep-link model authoritative over stale persisted state.
  storage.setItem('fde_batch_context', '9001');
  const reloaded = api.create(config, storage, location);
  assert.equal(reloaded.read(), '2567');
  assert.equal(api.modelFor(config, reloaded.read()).id, 'ltm-2567');

  // Simulated back navigation restores the unsupported URL and never inherits 2567.
  location.href = 'https://example.test/content/weeks/w01/d3.html?batch=9001&cloud=aws#exercise';
  assert.equal(reloaded.read(), '9001');
  assert.equal(api.modelFor(config, reloaded.read()), null);
});

test('storage outage keeps the selected page context explicit without inventing a cohort', () => {
  const brokenStorage = {
    getItem() { throw new Error('offline'); },
    setItem() { throw new Error('offline'); },
    removeItem() { throw new Error('offline'); },
  };
  const location = { href: 'https://example.test/content/weeks/w01/d1.html?batch=2567' };
  const context = api.create(config, brokenStorage, location);
  assert.equal(context.read(), '2567');
  assert.deepEqual(context.write('2567'), { ok: true, value: '2567', persisted: false });
  assert.equal(context.write('next').ok, false);
  assert.equal(config.batch.next.id, null);
});

// Charles, Dec 23: the learners are in 2480; a group with no real number yet is "1234, then 1235".
const temp = config.batch.temporary, first = String(temp.first);

test('AC-BATCH-2480: batch 2480 is supported, and a browser saved on 2567 or 2480 keeps its own setting', () => {
  assert.equal(api.modelFor(config, '2480').id, 'ltm-2480');
  for (const saved of ['2567', '2480']) {
    const storage = memoryStorage({ fde_batch_context: saved });
    const context = api.create(config, storage, { href: 'https://example.test/content/next/w03d2.html' });
    assert.equal(context.read(), saved);
    context.write(context.read());
    assert.equal(storage.getItem('fde_batch_context'), saved);
  }
});

test('AC-BATCH-TEMP: the first temporary number and the ones after it open the lessons, from a link or the batch box', () => {
  for (const n of [temp.first, temp.first + 1, temp.first + 2, temp.last]) assert.equal(api.modelFor(config, n).id, 'fde-temporary', String(n));
  assert.equal(first, '1234');
  const storage = memoryStorage();
  const context = api.create(config, storage, { href: 'https://example.test/content/next/w03d2.html?batch=' + first });
  assert.equal(context.read(), first);
  assert.deepEqual(context.write(first), { ok: true, value: first, persisted: true });
  assert.equal(
    api.contextualizeHref('w03d3.html#predict', first, 'https://example.test/content/next/w03d2.html'),
    'https://example.test/content/next/w03d3.html?batch=' + first + '#predict',
  );
});

test('AC-BATCH-TEMP-only: numbers outside the range and near misses still get no lessons', () => {
  for (const batch of [temp.first - 1, temp.last + 1, 1, 123, 2463, 2481, 9001, 12340, 24801]) assert.equal(api.modelFor(config, batch), null, String(batch));
  for (const bad of ['N123', '-5', '0', '1.5', '1e1', '', null, '1 2480', '__proto__', 'constructor']) {
    assert.equal(api.modelFor(config, bad), null, String(bad));
  }
  for (const real of Object.keys(config.batch.models)) assert.ok(+real < temp.first || +real > temp.last, real + ' is not a temporary number');
});

test('AC-BATCH-TEMP-own: a temporary batch that gets its own entry uses it, and a config with no rule still works', () => {
  const next = String(temp.first + 1);
  const batch = { ...config.batch, models: { ...config.batch.models, [next]: { id: 'other-fde' } } };
  assert.equal(api.modelFor({ batch }, next).id, 'other-fde');
  assert.equal(api.modelFor({ batch }, first).id, 'fde-temporary');
  assert.equal(api.modelFor({ batch: { models: config.batch.models } }, first), null);
});

test('AC-BATCH-DATA: the batch setting is the only thing batch-context.js reads, writes or removes in the browser', () => {
  const learner = { fde_progress_SYNTHETIC: '{"w03d2":{"done":true}}', fde_identity: '{"code":"SYNTHETIC"}', fde_session: 'token', 'fde-d:pr-w03d2': '{"a":1}' };
  for (const batch of ['2567', '2480', first, '9001']) {
    const touched = new Set(), values = new Map(Object.entries(learner));
    const storage = {
      getItem(k) { touched.add(k); return values.has(k) ? values.get(k) : null; },
      setItem(k, v) { touched.add(k); values.set(k, String(v)); },
      removeItem(k) { touched.add(k); values.delete(k); },
    };
    const context = api.create(config, storage, { href: 'https://example.test/content/next/w03d2.html?batch=' + batch });
    context.write(context.read()); context.write(String(temp.first + 1)); context.reset();
    assert.deepEqual([...touched], ['fde_batch_context']);
    assert.deepEqual(Object.fromEntries(values), learner);
  }
});
