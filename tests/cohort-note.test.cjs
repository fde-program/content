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
