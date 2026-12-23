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

// Charles, Dec 23: the learners are in 2480; the next groups are N123, N124, N125 and up until their real numbers come.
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

test('AC-BATCH-TEMP: N123 and up is a temporary batch number, typed in either case', () => {
  for (const [typed, batch] of [['N123', 'N123'], [' n124 ', 'N124'], ['N125', 'N125'], ['N1000', 'N1000']]) {
    assert.equal(api.normalize(typed), batch);
    assert.equal(api.modelFor(config, typed).id, 'fde-temporary');
  }
  const storage = memoryStorage();
  const context = api.create(config, storage, { href: 'https://example.test/content/next/w03d2.html?batch=n123' });
  assert.equal(context.read(), 'N123');
  assert.deepEqual(context.write('n123'), { ok: true, value: 'N123', persisted: true });
  assert.equal(
    api.contextualizeHref('w03d3.html#predict', 'n123', 'https://example.test/content/next/w03d2.html'),
    'https://example.test/content/next/w03d3.html?batch=N123#predict',
  );
});

test('AC-BATCH-TEMP-only: numbers below N123, near misses and unknown numbers still get no lessons', () => {
  for (const batch of ['N122', 'N1', '9001', '24801']) assert.equal(api.modelFor(config, batch), null, batch);
  for (const bad of ['N', 'N0123', 'N-123', 'N12.3', 'NN123', '123N', 'X123', '-5', '0', '', null, 'N123 2480', '__proto__', 'constructor']) {
    assert.equal(api.normalize(bad), null, String(bad));
    assert.equal(api.modelFor(config, bad), null, String(bad));
  }
});

test('AC-BATCH-TEMP-own: a temporary batch that gets its own entry uses it, and a config with no rule still works', () => {
  const batch = { ...config.batch, models: { ...config.batch.models, N124: { id: 'other-fde' } } };
  assert.equal(api.modelFor({ batch }, 'N124').id, 'other-fde');
  assert.equal(api.modelFor({ batch }, 'N123').id, 'fde-temporary');
  assert.equal(api.modelFor({ batch: { models: config.batch.models } }, 'N123'), null);
});

test('AC-BATCH-DATA: the batch setting is the only thing batch-context.js reads, writes or removes in the browser', () => {
  const learner = { fde_progress_SYNTHETIC: '{"w03d2":{"done":true}}', fde_identity: '{"code":"SYNTHETIC"}', fde_session: 'token', 'fde-d:pr-w03d2': '{"a":1}' };
  for (const batch of ['2567', '2480', 'N123', '9001']) {
    const touched = new Set(), values = new Map(Object.entries(learner));
    const storage = {
      getItem(k) { touched.add(k); return values.has(k) ? values.get(k) : null; },
      setItem(k, v) { touched.add(k); values.set(k, String(v)); },
      removeItem(k) { touched.add(k); values.delete(k); },
    };
    const context = api.create(config, storage, { href: 'https://example.test/content/next/w03d2.html?batch=' + batch });
    context.write(context.read()); context.write('N124'); context.reset();
    assert.deepEqual([...touched], ['fde_batch_context']);
    assert.deepEqual(Object.fromEntries(values), learner);
  }
});
