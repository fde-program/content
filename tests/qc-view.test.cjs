'use strict';
// QC auditor login (Charles, Dec 18): "a QC role or flag ... effectively still like a learner where they can see all the
// information. But they don't have to, perform any additional actions". "Lessons and briefs only". The week export is
// Markdown and leaves out client specifics: "dont include client specifics. This may poison the context of their QC".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const NEXT = path.join(ROOT, 'next');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const core = require(path.join(NEXT, 'qc-export-core.js'));

function clientData() {
  const win = {};
  for (const f of ['client-delivery-data.js', 'client-lead-data.js']) {
    new Function('window', 'globalThis', read('next/' + f))(win, win);
  }
  return win;
}

function weeksOnDisk() {
  const out = [];
  for (let w = 1; w <= 9; w++) {
    const files = [1, 2, 3, 4, 5].map((d) => path.join(NEXT, 'w0' + w + 'd' + d + '.html'));
    if (files.every((f) => fs.existsSync(f))) out.push(w);
  }
  return out;
}

const DATA = clientData();
const WEEKS = weeksOnDisk();

function exportWeek(week) {
  const days = [1, 2, 3, 4, 5].map((day) => ({ day, html: fs.readFileSync(path.join(NEXT, 'w0' + week + 'd' + day + '.html'), 'utf8') }));
  return core.weekToMarkdown(days, { week, weekTitle: 'Week ' + week, date: '2026-12-18', data: DATA });
}

test('there are lesson weeks to export', () => {
  assert.ok(WEEKS.length >= 3, 'expected at least weeks 1-3 on disk, found ' + WEEKS.join(','));
});

for (const week of WEEKS) {
  test('AC-QC-1: week ' + week + ' export names no client, person or record id', () => {
    const r = exportWeek(week);
    assert.ok(r.md.length > 5000, 'export looks empty');
    assert.deepEqual(core.leaks(r.md, r.terms), []);
    for (const term of core.BASE_TERMS) {
      assert.equal(new RegExp('\\b' + term + '\\b').test(r.md), false, term + ' is in week ' + week);
    }
    const ids = r.md.match(core.ID_RE) || [];
    assert.deepEqual(ids.filter((x) => x !== 'EXAMPLE-ID'), []);
  });

  test('AC-QC-2: week ' + week + ' export keeps every day and leaves out answers', () => {
    const r = exportWeek(week);
    for (const d of [1, 2, 3, 4, 5]) assert.match(r.md, new RegExp('^## Day ' + d + ':', 'm'));
    assert.match(r.md, /^# FDE program, Week /m);
    assert.match(r.md, /Client project work:/);
    // Model answers live in data-a / data-q attributes and the "why" feedback spans; none of it is exported.
    assert.doesNotMatch(r.md, /data-a=|data-q=|\*\*Model answer/i);
    assert.doesNotMatch(r.md, /<script|<\/?div|<\/?span/i);
  });
}

test('AC-QC-1: the scrubber catches a client name and an id that slip through', () => {
  const terms = core.BASE_TERMS.concat(core.dataTerms(DATA));
  const out = core.scrub('Kwame at Juniper Vale opened JVM-HO-22118.', terms);
  assert.equal(out.left, 3);
  assert.deepEqual(core.leaks(out.md, terms), []);
  assert.doesNotMatch(out.md, /Kwame|Juniper|JVM/);
});

test('AC-QC-3: the export button and its code load only for a QC login on a lesson page', () => {
  const ow = read('next/open-weeks.js');
  assert.match(ow, /role\(\) !== "qc"/);
  assert.match(ow, /qc-export-core\.js/);
  const btn = read('next/qc-export.js');
  assert.match(btn, /Export this week \(\.md\)/);
  assert.match(btn, /role !== "qc"|role === "qc"/);
  assert.doesNotMatch(btn, /method:\s*"POST"/, 'the export sends nothing to the server');
});

test('AC-QC-4: a QC login sees lessons and client briefs only, and does nothing', () => {
  const nav = read('next/topnav.js');
  assert.match(nav, /isQC\(\)/);
  assert.match(read('next/practice.js'), /The practice interview is for learners/);
  const cl = read('next/client-lead.js');
  assert.match(cl, /function qcMode\(\)/);
  assert.match(cl, /idt\.role === "qc"/);
  assert.match(read('assets/js/progress.js'), /"qc"/);
  assert.match(read('next/lesson.js'), /qcLogin\(\)/);
  assert.match(read('assets/js/auth.js'), /QC, view only/);
});

test('AC-QC-5: the desk can add a QC login and switch one, keeping the same login id', () => {
  const html = read('next/trainer.html');
  assert.match(html, /<option value="qc">QC auditor/);
  assert.match(html, /<option value="qc">QC, view only<\/option>/);
  const desk = read('assets/js/trainer-desk.js');
  // Dec 18: switching now goes through the desk's Role picker (AC-TDESK-15c), which keeps the same code too.
  assert.match(desk, /"\/trainer\/login\/role", \{ method: "POST", body: JSON\.stringify\(\{ id: l\.id, role: to \}\) \}/);
  assert.match(desk, /\["qc", "QC auditor \(view only\)"\]/);
});
