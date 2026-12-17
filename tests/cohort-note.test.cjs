'use strict';
// A note only one cohort sees (next/cohort-note.js): hidden in the markup, shown only when the signed-in
// learner's own cohort name (fde-backend GET /me/class-link) contains the note's cohort as a whole word.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const NEXT = path.join(__dirname, '..', 'next');
const SRC = fs.readFileSync(path.join(NEXT, 'cohort-note.js'), 'utf8');

function load() {
  const root = {};
  new Function('window', 'globalThis', SRC)(root, root);
  return root.FDE_COHORT_NOTE._test;
}

test('a cohort note matches its cohort as a whole word only', () => {
  const { matches } = load();
  assert.equal(matches('2480', '2480'), true);
  assert.equal(matches('Cohort 2480', '2480'), true);
  assert.equal(matches('24801', '2480'), false);
  assert.equal(matches('2479', '2480'), false);
  assert.equal(matches('', '2480'), false);
  assert.equal(matches('2480', ''), false);
  assert.equal(matches('2480', '.*'), false, 'a note id is never a pattern');
});

test('the live script shows nothing unless the backend names the cohort, and writes nothing', () => {
  assert.doesNotMatch(SRC, /DRAFT_SHOW_ALL|showDraft|Draft view/);
  assert.doesNotMatch(SRC, /method:\s*["'](POST|PUT|PATCH|DELETE)/i);
  assert.doesNotMatch(SRC, /localStorage\.setItem|localStorage\.removeItem/);
  assert.match(SRC, /\/me\/class-link/);
});

test('Week 3 lessons carry the holiday notes hidden, with the script that may show them', () => {
  for (let d = 1; d <= 5; d++) {
    const html = fs.readFileSync(path.join(NEXT, 'w03d' + d + '.html'), 'utf8');
    const notes = html.match(/<aside class="cohort-note" data-cohort-note="2480" hidden>/g) || [];
    assert.equal(notes.length, 1, 'w03d' + d + ' has one hidden note for cohort 2480');
    assert.match(html, /<script src="cohort-note\.js"><\/script>/);
  }
  const other = fs.readFileSync(path.join(NEXT, 'w02d5.html'), 'utf8');
  assert.doesNotMatch(other, /cohort-note/, 'pages without a note load no script for it');
});

// Dec 17: GET /me/class-link answers a top-level cohort (the learner's own) even when no Zoom link is saved, so the
// note no longer depends on a class link. Runs the real script against stand-in notes, storage and fetch.
function runPage({ store, answer, throws, notes = ['2480'] }) {
  const els = notes.map((id) => ({ hidden: true, getAttribute: (k) => (k === 'data-cohort-note' ? id : null) }));
  const calls = [];
  const root = {
    FDE_RUN_URL: 'https://worker.test/',
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem() { throw new Error('no writes'); }, removeItem() { throw new Error('no writes'); } },
    fetch: async (url, opts) => { calls.push({ url, opts }); if (throws) throw new Error('offline'); return answer; },
    document: {
      readyState: 'complete',
      querySelectorAll: (sel) => (sel === '[data-cohort-note]' ? els : []),
      querySelector: () => null,
      createElement: () => { throw new Error('the note script draws nothing'); },
    },
  };
  new Function('window', 'globalThis', SRC)(root, root);
  return { els, calls };
}
const SIGNED = { fde_identity: '{"name":"Sam","role":"learner"}', fde_session: 'tok' };
const ok = (body) => ({ ok: true, json: async () => body });
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };

test('cohort 2480 with no Zoom link saved (link:null) sees its note from the top-level cohort', async () => {
  const p = runPage({ store: SIGNED, answer: ok({ ok: true, link: null, cohort: '2480' }) });
  await settle();
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0].url, 'https://worker.test/me/class-link');
  assert.equal(p.calls[0].opts.method, undefined, 'a GET');
  assert.equal(p.els[0].hidden, false);
  // The older answer shape (cohort only inside link) still works.
  const old = runPage({ store: SIGNED, answer: ok({ ok: true, link: { url: 'https://example.zoom.us/j/0', cohort: '2480' } }) });
  await settle();
  assert.equal(old.els[0].hidden, false);
});

test('other cohorts, no cohort, signed out and errors keep the note hidden, and nothing is drawn', async () => {
  for (const [store, answer, throws] of [
    [SIGNED, ok({ ok: true, link: null, cohort: '2463' }), false],
    [SIGNED, ok({ ok: true, link: null, cohort: '12480' }), false],
    [SIGNED, ok({ ok: true, link: null, cohort: null }), false],
    [SIGNED, ok({ ok: true, link: null }), false],
    [SIGNED, { ok: false, json: async () => ({ ok: false, error: 'unauthorized' }) }, false],
    [SIGNED, null, true],
    [{}, ok({ ok: true, link: null, cohort: '2480' }), false],
  ]) {
    const p = runPage({ store, answer, throws });
    await settle();
    assert.equal(p.els[0].hidden, true, JSON.stringify(answer && store));
    if (!store.fde_session) assert.equal(p.calls.length, 0, 'signed out: nothing fetched');
  }
  // No Zoom element: the note script never builds one, and class-link.js draws only a checked link.
  assert.doesNotMatch(SRC.replace(/\/\*[\s\S]*?\*\//g, ''), /zoom|createElement|innerHTML|link\.url/i);
  const cl = fs.readFileSync(path.join(NEXT, 'class-link.js'), 'utf8');
  assert.match(cl, /if \(!l \|\| !zoomOk\(l\.url\)\) return null;/, 'link:null draws no Zoom button');
});
