'use strict';
// When open-weeks.js fails to load (next/tools/week-lock.part.js): a locked week stays shut and an open one stays open,
// by the weeks this browser last saw for that login. Both files run for real against stand-ins; the logins are made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const NEXT = path.join(__dirname, '..', 'next');
const SRC = fs.readFileSync(path.join(NEXT, 'open-weeks.js'), 'utf8');
const PART = fs.readFileSync(path.join(NEXT, 'tools', 'week-lock.part.js'), 'utf8');
const { WEEK_LOCK, PAGES } = require('../next/tools/week-lock.cjs');
const LISTS = { 2480: [1, 2, 3, 4], 2512: [1] };
// The lists are fixed here, so opening a week on the site never changes what these tests mean.
const FILE = SRC.replace(/window\.FDE_OPEN_WEEKS = \[.*\];/, 'window.FDE_OPEN_WEEKS = [1, 2, 3, 4];')
  .replace(/window\.FDE_BATCHES = \[.*\];/, 'window.FDE_BATCHES = [{ cohort: "2512", open: [1], version: { 1: "v2", 2: "v2" } }];');
const who = (code, role = 'learner') => ({ code, role });

// One page. files: what each later request for open-weeks.js gets, null for a failed one. first: the file arrives with the page.
function visit({ week, me, store = {}, first, files = [], batch }) {
  if (me) { store.fde_identity = JSON.stringify(me); store.fde_session = 's'; } else delete store.fde_identity;
  const gone = [], timers = [], classes = new Set(), boxes = [];
  const main = { hidden: false, parentNode: { insertBefore(b) { b.parentNode = { removeChild: (x) => boxes.splice(boxes.indexOf(x), 1) }; boxes.push(b); } } };
  const named = { lesson: main, dv: { parentNode: { removeChild: () => gone.push('dv') } } };
  let reloads = 0, asked = 0, press;
  const run = (src) => new Function('window', 'document', 'localStorage', 'location', 'fetch', 'setTimeout', src)(window, document, localStorage, location, fetch, (f, ms) => timers.push([f, ms]));
  const document = { readyState: 'complete', documentElement: { classList: { add: (c) => classes.add(c) } },
    body: { appendChild(s) { if (s.src !== 'open-weeks.js') return; asked++; const f = files.shift(); if (f) { run(f); s.onload(); } else s.onerror(); } },
    createElement: () => ({ setAttribute() {}, appendChild() {}, querySelector: () => ({ addEventListener: (k, f) => { press = f; } }) }), createTextNode: () => ({}), getElementById: (id) => named[id] || null, querySelectorAll: () => [],
    querySelector: (s) => (s.startsWith('meta') ? (week ? { getAttribute: () => 'w0' + week + 'd1' } : null) : s === '.lock-gate' ? boxes[0] || null : s === 'main' ? main : null) };
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  const location = { pathname: '/next/' + (week ? 'w0' + week + 'd1.html' : 'index.html'), origin: 'https://site.test', search: '', hash: '', replace() {}, reload: () => { reloads++; } };
  const window = { FDE_RUN_URL: 'https://worker.test' };
  const fetch = async () => ({ ok: true, json: async () => ({ ok: true, cohort: batch }) });
  if (first) run(first);
  run(PART);
  return { window, store, timers, boxes, gone, classes, shut: () => main.hidden, reloads: () => reloads, asked: () => asked, press: () => press(),
    tick() { const t = timers.shift(); t[0](); return t[1]; } };
}
// A browser where the file loaded once for this login and the server named its batch.
async function known(batch, me = who('made-up-' + batch)) {
  const store = {};
  visit({ me, store, first: FILE, batch });
  await new Promise((r) => setTimeout(r, 5));
  return { me, store };
}

test('AC-LOCK-1: the file fails: each batch keeps exactly its own open weeks, in both directions', async () => {
  for (const batch of [2480, 2512]) {
    const b = await known(String(batch));
    for (let week = 1; week <= 5; week++) {
      const v = visit({ week, ...b });
      assert.equal(v.shut(), !LISTS[batch].includes(week), batch + ' week ' + week);
      assert.deepEqual([v.boxes.length, v.gone.length], v.shut() ? [1, 1] : [0, 0]);
      assert.deepEqual(v.window.FDE_OPEN_WEEKS, LISTS[batch]);
    }
  }
});

test('AC-LOCK-2: a week that opened since comes back by itself once the file loads', async () => {
  const b = await known('2480');
  const now5 = FILE.replace('[1, 2, 3, 4]', '[1, 2, 3, 4, 5]');
  const v = visit({ week: 5, ...b, files: [null, null, now5] });
  assert.equal(v.shut(), true);
  v.tick(); v.tick();
  assert.equal(v.reloads(), 0);
  v.tick();
  assert.equal(v.reloads(), 1);
  const after = visit({ week: 5, ...b, first: now5 });
  assert.deepEqual([after.shut(), after.timers.length], [false, 0], 'no loop');
  assert.equal(visit({ week: 5, ...b }).shut(), false, 'and the next failure knows Week 5 is open');
});

test('AC-LOCK-3: a week that was locked since is shut once the file loads, with one notice', async () => {
  const b = await known('2480');
  const v = visit({ week: 4, ...b, files: [FILE.replace('[1, 2, 3, 4]', '[1, 2, 3]')] });
  assert.equal(v.shut(), false);
  v.tick();
  assert.deepEqual([v.shut(), v.boxes.length, v.reloads()], [true, 1, 0]);
  const same = visit({ week: 5, ...b, files: [FILE] });
  same.tick();
  assert.deepEqual([same.shut(), same.boxes.length, same.reloads()], [true, 1, 0], 'the same week is not announced twice');
});

test('AC-LOCK-4: retries slow down and stop', async () => {
  const v = visit({ week: 5, ...await known('2480') }), waits = [];
  while (v.timers.length) waits.push(v.tick());
  assert.deepEqual(waits, [2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000, 60000, 60000]);
  assert.equal(v.asked(), 10);
});

test('AC-LOCK-5: another login never inherits the list, and a trainer is never shut out', async () => {
  const b = await known('2512');
  for (const me of [who('someone-else'), undefined]) {
    const v = visit({ week: 2, me, store: { ...b.store } });
    assert.equal(v.window.FDE_OPEN_WEEKS, undefined);
    assert.match(v.boxes[0].innerHTML, /load this lesson/);
  }
  assert.equal(visit({ week: 2, me: who('new-trainer', 'trainer') }).shut(), false);
  assert.equal(visit({ week: 2, me: who(b.me.code, 'trainer'), store: { ...b.store } }).shut(), false);
});

test('AC-LOCK-6: a browser that remembers a batch from before this change learns its weeks on the next load', async () => {
  for (const batch of ['2480', '2512']) {
    const b = await known(batch), old = JSON.parse(b.store.fde_batch), at = old.at;
    delete old.o;
    b.store.fde_batch = JSON.stringify(old);
    visit({ week: 1, ...b, first: FILE });
    const now = JSON.parse(b.store.fde_batch);
    assert.deepEqual([now.o, now.at], [LISTS[batch], at]);
  }
});

test('AC-LOCK-8: with nothing remembered, a lesson says it could not load, then the file decides', () => {
  for (const [me, role] of [[who('new-login'), 'learner'], [undefined, 'signed out'], [who('new-qc', 'qc'), 'qc']]) for (const week of [1, 5]) {
    const v = visit({ week, me, files: [null, null, FILE] });
    assert.deepEqual([v.shut(), v.boxes.length, v.gone.length], [true, 1, 1], role);
    assert.ok(v.boxes[0].innerHTML.includes('<h1 id="lock-h">Couldn’t load this lesson</h1><p>Part of the page didn’t arrive, so it can’t tell yet whether Week ' + week + ' is open for you. It keeps trying on its own, and your saved progress is safe.</p>'));
    v.tick(); v.tick(); v.tick();
    assert.equal(v.reloads(), week === 1 ? 1 : 0, 'an open week comes back by itself');
    if (week === 5) assert.ok(v.shut() && v.boxes.length === 1 && v.boxes[0].innerHTML.includes('Week 5 opens soon'), 'a locked week gets the usual notice instead');
  }
  const long = visit({ week: 1, me: who('new-login') });
  let last = 0;
  for (let i = 0; i < 40; i++) last = long.tick();
  assert.deepEqual([last, long.timers.length], [60000, 1], 'it keeps trying, once a minute, for as long as it says so');
  long.press();
  assert.equal(long.reloads(), 1);
  const shell = visit({ week: 1, me: who('new-login') });
  shell.window.FDE_softenLockedLinks = () => {}; shell.window.FDE_weekOpen = () => true;   // shell.js brought the file first
  shell.tick();
  assert.deepEqual([shell.reloads(), shell.asked()], [1, 0]);
  assert.equal(visit({ me: who('new-login') }).shut(), false, 'only lessons are covered');
});

test('AC-LOCK-7: every learner page that loads open-weeks.js carries the same lines, right after it', () => {
  const pages = fs.readdirSync(NEXT).filter((f) => f.endsWith('.html') && f !== 'trainer.html' && fs.readFileSync(path.join(NEXT, f), 'utf8').includes('src="open-weeks.js"></script>\n'));
  assert.ok(pages.length >= 40 && PAGES.every((p) => pages.includes(p)));
  for (const f of pages) assert.ok(fs.readFileSync(path.join(NEXT, f), 'utf8').includes(WEEK_LOCK), f + ': run node next/tools/week-lock.cjs, or the lesson builders');
  const words = (s) => s.slice(s.indexOf("'<h1 id=\"lock-h\">"), s.indexOf('Back to the curriculum</a>')).replace(/\s+/g, ' ');
  assert.equal(words(PART), words(SRC), 'the notice says the same as the one in open-weeks.js');
});
