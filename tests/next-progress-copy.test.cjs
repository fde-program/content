'use strict';
/* One-time copy of earlier days to the server (owner, Dec 9: "If it won't slow them down keep it ... don't they risk
   losing progress of the change browser"). Days read in a browser before the server kept day parts (fde-backend
   PR 65) are sent once from the lesson page, with the same POST /me/day-part body it already sends for the open day.
   The server only adds positions, so a copy can't lower a day and a repeat send changes nothing. Runs with
   node --test, no browser. The learner id below is made up. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const core = require(path.join(ROOT, 'next', 'day-part-core.js'));
// JSON round trip: arrays made inside a vm context have another prototype, which deepEqual counts as different.
const plain = (v) => JSON.parse(JSON.stringify(v));
function parts() { const box = { window: {} }; vm.runInNewContext(read('next/day-parts.js'), box); return plain(box.window.FDE_DAY_PARTS); }
function quiz(day) { const box = { window: {} }; vm.runInNewContext(read('next/' + day + '-data.js'), box); return plain(box.window.QUIZ.questions); }

test('AC-COPY-1: day-parts.js carries each day\'s check slot map, the same as the lesson page counts it', () => {
  const P = parts();
  const qs = quiz('w01d2');
  assert.deepEqual(P.w01d2.of, core.slots(qs).of, 'slot of each check, by its position in the quiz');
  assert.equal(P.w01d2.ck.length, core.slots(qs).n);
  for (const [day, p] of Object.entries(P)) assert.ok(Array.isArray(p.of) && p.of.every((s) => s >= 0 && s < p.ck.length), day);
});

test('AC-COPY-2: copyBodies builds the lesson page\'s body for each earlier day, positions only', () => {
  const P = parts();
  const qs = quiz('w01d2');
  const pairAt = P.w01d2.of.findIndex((s, i) => P.w01d2.of.indexOf(s) !== i);   // second check of the AWS/GCP pair
  const store = {
    lesson: {
      w01d2: { reached: [2, 0, 0, 1], check: { 0: { done: true, sel: 1 }, [pairAt]: { done: true }, 1: { done: false } }, notes: 'my notes', pct: 30 },
      w01d3: { reached: [0] },
      w01d4: {},
    },
  };
  const out = core.copyBodies(store, P, 'w01d3');
  assert.equal(out.length, 1, 'w01d3 is the open day (its own send covers it); w01d4 has nothing to copy');
  const b = out[0];
  assert.deepEqual(b, {
    day: 'w01d2',
    chapters: { total: P.w01d2.ch.length, reached: [0, 1, 2] },
    checks: { total: P.w01d2.ck.length, done: [0, P.w01d2.of[pairAt]].sort((x, y) => x - y) },
  });
  // The same numbers the lesson page itself would send for that day.
  assert.deepEqual(b.checks.done, core.doneSlots(qs, store.lesson.w01d2.check));
  assert.doesNotMatch(JSON.stringify(out), /notes|sel|my notes|pct/, 'no answers, notes or typed text');
});

test('AC-COPY-3: skips copied days, unknown days, bad positions; safe to run twice', () => {
  const P = parts();
  const n = P.w01d2.ch.length;
  const store = {
    lesson: {
      w01d2: { reached: [0, n, -1, 1.5, '1', 1] },
      w01d5: { reached: [0] },
      w99d1: { reached: [0] },
      'w01d3-old': { reached: [0] },
    },
    dayPartCopied: { w01d5: 1 },
  };
  const out = core.copyBodies(store, P, 'w01d1');
  assert.deepEqual(out.map((b) => b.day), ['w01d2']);
  assert.deepEqual(out[0].chapters.reached, [0, 1], 'only whole positions inside the day count');
  assert.deepEqual(core.copyBodies(store, P, 'w01d1'), out, 'the same store gives the same bodies (nothing changes between runs)');
  assert.deepEqual(core.copyBodies(store, {}, 'w01d1'), [], 'no totals for a day: nothing is guessed');
  assert.equal(core.copyPending(store, 'w01d1'), true);
  store.dayPartCopied.w01d2 = 1;
  assert.equal(core.copyPending(store, 'w01d1'), false, 'every day copied: day-parts.js is not even loaded');
  assert.deepEqual(core.copyBodies(store, P, 'w01d1'), []);
  assert.equal(core.copyPending({}, 'w01d1'), false);
});

test('AC-COPY-4: the lesson page copies once, marks a day only when the server kept it, and sends positions only', () => {
  const src = read('next/lesson.js');
  const fn = src.slice(src.indexOf('function copyEarlierDays()'), src.indexOf('function checkStats()'));
  assert.match(fn, /"\/me\/day-part", \{ method: "POST"/);
  assert.match(fn, /authorization: "Bearer " \+ tok/);
  assert.match(fn, /if \(!tok \|\| !DP\.copyPending\(F\.readStore\(\), DAY\)\) return;/, 'signed out or nothing left: no request, no script load');
  assert.match(fn, /d && d\.ok && d\.kept === true && d\.day === b\.day\) F\.patchStore/, 'a practice login (kept: false) or a failure leaves the day to try again');
  assert.match(fn, /load\("day-parts\.js", own \? function \(\) \{ load\("day-parts-v2\.js", go\); \} : go\)/, "today's names, and the other version's only for a batch that reads it");
  assert.doesNotMatch(fn, /\.sel\b|\.notes|textContent|\.value/, 'no answers, notes or typed text');
  assert.doesNotMatch(fn, /DELETE|removeItem|writeStore|delete /, 'the copy only adds a mark; it removes nothing in the browser');
  assert.match(src, /notePart\(\);[^\n]*\n  copyEarlierDays\(\);/, 'runs at lesson boot, right after the open day\'s own send');
});

// The server half: fde-backend src/learner-profile.js saveDayPart (PR 65) only adds positions. Checked against a real
// SQLite table when a backend clone sits beside this repo (FDE_BACKEND_DIR or ../fde-backend); CI has none, so skipped.
test('AC-COPY-5: the server keeps the union: a copy never lowers a day and a repeat changes nothing', async (t) => {
  const dirs = [process.env.FDE_BACKEND_DIR, path.join(ROOT, '..', 'fde-backend'), path.join(ROOT, '..', '..', 'fde-backend')].filter(Boolean);
  const be = dirs.map((d) => path.join(d, 'src', 'learner-profile.js')).find((f) => fs.existsSync(f));
  let sqlite = null;
  try { sqlite = require('node:sqlite'); } catch (e) { sqlite = null; }
  if (!be || !sqlite) { t.skip('no backend clone or node:sqlite here'); return; }
  const m = await import(require('node:url').pathToFileURL(be).href);
  const raw = new sqlite.DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) || null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => raw.prepare(sql).run(...args),
  });
  const db = { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); } };
  const env = { CW_DB: db };
  const id = 'a'.repeat(32);
  const row = () => raw.prepare('SELECT ch_seen, chk_done FROM learner_day_part WHERE learner_id = ? AND day = ?').get(id, 'w01d2');
  // The server already has more than this browser (another device read further).
  await m.saveDayPart(env, id, m.cleanDayPart({ day: 'w01d2', chapters: { total: 9, reached: [0, 1, 2, 3, 4] }, checks: { total: 9, done: [0, 1, 2] } }));
  const before = row();
  // The browser's copy holds less, plus one chapter the server lacks.
  const copy = { day: 'w01d2', chapters: { total: 9, reached: [0, 1, 7] }, checks: { total: 9, done: [0] } };
  const p1 = await m.saveDayPart(env, id, m.cleanDayPart(copy));
  const after1 = row();
  assert.equal(after1.ch_seen, '0,1,2,3,4,7', 'positions the server had stay; the new one is added');
  assert.equal(after1.chk_done, before.chk_done, 'checks answered are not lowered');
  const p2 = await m.saveDayPart(env, id, m.cleanDayPart(copy));
  assert.deepEqual(row(), after1, 'the same copy sent twice changes nothing');
  assert.equal(p2, p1);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM learner_day_part').get().n, 1, 'one row per learner and day: no duplicates');
});

// The lesson page's runner itself, run with a fake server: practice (kept: false) and a failure leave the day
// unmarked; a kept day is marked; a second open sends nothing more and loads nothing.
test('AC-COPY-6: the runner marks only kept days and stops sending once everything is copied', async () => {
  const src = read('next/lesson.js');
  const body = src.slice(src.indexOf('  var copyBusy = false;'), src.indexOf('  function checkStats()'));
  const P = parts();
  let store = { lesson: { w01d2: { reached: [0, 1] }, w01d3: { reached: [0] }, w01d4: { reached: [2] } } };
  const F = { readStore: () => JSON.parse(JSON.stringify(store)), patchStore: (fn) => { const s = F.readStore(); fn(s); store = s; return s; } };
  const sent = [], loads = [];
  let answer = () => ({ ok: true, json: async () => ({}) });
  const fetch = (url, init) => { const b = JSON.parse(init.body); sent.push({ url, b, auth: init.headers.authorization }); return Promise.resolve(answer(b)); };
  const window = { FDE_DAY_PARTS: null };
  const document = { createElement: () => ({}), head: { appendChild: (sc) => { loads.push(sc.src); window.FDE_DAY_PARTS = P; sc.onload(); } } };
  const localStorage = { getItem: (k) => (k === 'fde_session' ? 'tok-123' : null) };
  const run = new Function('DP', 'F', 'DAY', 'runUrl', 'fetch', 'window', 'document', 'localStorage', body + '\nreturn copyEarlierDays;')(
    core, F, 'w01d1', () => 'https://run.example', fetch, window, document, localStorage);
  const settle = () => new Promise((r) => setTimeout(r, 20));
  // w01d2 kept, w01d3 practice-style (kept: false), w01d4 server error.
  answer = (b) => (b.day === 'w01d4' ? { ok: false, json: async () => ({}) } : { ok: true, json: async () => ({ ok: true, day: b.day, kept: b.day === 'w01d2' }) });
  run(); await settle();
  assert.deepEqual(loads, ['day-parts.js'], 'day-parts.js loaded once, only because days were left');
  assert.deepEqual(sent.map((s) => s.b.day), ['w01d2', 'w01d3', 'w01d4']);
  assert.ok(sent.every((s) => s.url === 'https://run.example/me/day-part' && s.auth === 'Bearer tok-123'));
  assert.deepEqual(store.dayPartCopied, { w01d2: 1 }, 'only the day the server kept is marked');
  assert.deepEqual(store.lesson.w01d2, { reached: [0, 1] }, 'the browser copy stays as it was');
  // Next lesson open: the two unmarked days go again; now the server keeps them.
  answer = (b) => ({ ok: true, json: async () => ({ ok: true, day: b.day, kept: true }) });
  sent.length = 0; run(); await settle();
  assert.deepEqual(sent.map((s) => s.b.day), ['w01d3', 'w01d4']);
  assert.deepEqual(store.dayPartCopied, { w01d2: 1, w01d3: 1, w01d4: 1 });
  sent.length = 0; run(); await settle();
  assert.equal(sent.length, 0, 'all copied: no more requests');
  assert.equal(loads.length, 1);
});
