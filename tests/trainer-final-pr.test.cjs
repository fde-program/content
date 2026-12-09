'use strict';
// AC-FPR-1..5: Friday PR review on the trainer desk (Charles, Dec 9). Each learner's dev-to-main PR
// in their fork, PRs into dev counted with links only, files sorted against the week's asks, approved
// tickets, Monday questions, and changed files viewable in place. Design:
// fde-program/friday-pr-review/draft/index.html (direction D). Data: fde-backend src/final-pr.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

require('../assets/js/trainer-final-pr.js');
const FP = globalThis.FDETrainerFinalPR;
const T = FP._test;

const file = (p, over) => Object.assign({ path: p, status: 'modified', additions: 10, deletions: 2, why: ['Week 1: intake form'], hasPatch: true, url: 'https://github.com/fde-program/ada-fork/blob/abc1234/' + p }, over || {});
const panel = (over) => Object.assign({
  ok: true, week: 1, client: { key: 'juniper', name: 'Juniper Vale' }, fork: { repo: 'fde-program/ada-fork', reason: null },
  pr: { state: 'merged', late: false, number: 7, title: 'Week 1 <intake>', url: 'https://github.com/fde-program/ada-fork/pull/7', createdAt: '2026-12-11T21:00:00Z', mergedAt: '2026-12-11T22:00:00Z', otherMain: 0 },
  devPrs: [{ number: 5, title: 'form', state: 'merged', url: 'https://github.com/fde-program/ada-fork/pull/5' }],
  files: { lookFirst: [file('src/intake/form.py')], also: [file('README.md', { why: [] })], skipped: [file('package-lock.json', { why: ['lock file'] })], total: 3 },
  asks: [{ text: 'Intake form', label: 'Intake form', files: ['src/intake/form.py'] }, { text: 'Audit log', label: 'Audit log', files: [] }],
  hasRules: true, tickets: [{ title: 'Validate <policy> number', files: ['src/intake/form.py'] }],
  questions: { items: [{ text: 'Why <validate> on the server?', about: 'src/intake/form.py' }], writtenAt: '2026-12-11T22:05:00Z', model: 'claude-haiku-5-5' },
  codex: null, sha: 'abc1234'
}, over || {});

test('AC-FPR-1: the panel block shows the PR, files with GitHub links and View, asks, tickets, Codex slot, dev PRs and questions', () => {
  const h = T.blockHTML(panel(), 2);
  assert.match(h, /<h3>Week 1 final PR<\/h3><span class="wst" data-s="merged">Merged<\/span>/);
  assert.match(h, /href="https:\/\/github\.com\/fde-program\/ada-fork\/pull\/7"/);
  assert.match(h, /#7 Week 1 &lt;intake&gt;/, 'titles escaped');
  assert.match(h, /3 files, \+30 −6/);
  assert.match(h, /<h4 class="sub-h">Look at these first<\/h4><ul class="fl2"><li><a class="fa" href="https:\/\/github\.com\/fde-program\/ada-fork\/blob\/abc1234\/src\/intake\/form\.py"/, 'direct link to the committed file');
  assert.match(h, /class="btn btn-quiet vw" aria-expanded="false" aria-controls="fp-v0" data-path="src\/intake\/form\.py">View</);
  assert.match(h, /id="fp-v0" role="region"[^>]*hidden><\/div>/, 'viewer pane stays closed until asked');
  assert.match(h, /Also changed, 1 file/);
  assert.match(h, /Skipped, 1 file/);
  assert.match(h, /<b>Touched<\/b><span>Intake form<\/span>/);
  assert.match(h, /<b data-t="no">Not seen<\/b><span>Audit log<\/span>/);
  assert.match(h, /Validate &lt;policy&gt; number<span>Lands in form\.py<\/span>/);
  assert.match(h, /Codex review<\/h4><p class="dk-muted">Not connected yet/);
  assert.match(h, /1 PR into dev this week<\/summary>/);
  assert.match(h, /href="https:\/\/github\.com\/fde-program\/ada-fork\/pull\/5"/, 'dev PRs: links only');
  assert.match(h, /<ol class="qs"><li>Why &lt;validate&gt; on the server\?<span class="about">src\/intake\/form\.py<\/span>/);
  assert.match(h, /data-fp-copy>Copy questions</);
  assert.match(h, /data-fp-new>Write new questions</);
  assert.match(h, /<option value="2">Week 2<\/option><option value="1" selected>Week 1<\/option>/, 'week picker');
});

test('AC-FPR-2: only github.com links; no rules, missing and due states; fork read failures in plain words', () => {
  const bad = T.blockHTML(panel({ pr: Object.assign(panel().pr, { url: 'javascript:alert(1)' }), files: { lookFirst: [file('a.js', { url: 'https://evil.example/a' })], also: [], skipped: [], total: 1 } }), 1);
  assert.doesNotMatch(bad, /javascript:|evil\.example/);
  const nr = T.blockHTML(panel({ hasRules: false, asks: [] }), 3);
  assert.match(nr, /No file rules for Week 1 yet/);
  const late = T.blockHTML(panel({ pr: Object.assign(panel().pr, { late: true, state: 'open', mergedAt: null }) }), 2);
  assert.match(late, /data-s="late">Late, open</);
  const miss = T.blockHTML(panel({ pr: { state: 'missing', otherMain: 2 }, files: null, questions: null }), 2);
  assert.match(miss, /data-s="missing">No dev to main PR</);
  assert.match(miss, /No pull request from dev into main for this week\. 2 other pull requests into main, not counted\./);
  assert.doesNotMatch(miss, /Questions for Monday/, 'no questions without a PR');
  const due = T.blockHTML(panel({ week: 2, pr: null, files: null, questions: null }), 2);
  assert.match(due, /data-s="due">Due Friday</);
  assert.match(due, /It’s due Friday 11:59 PM\./);
  const err = T.blockHTML(panel({ files: { error: 'rate_limited' } }), 2);
  assert.match(err, /GitHub is busy/);
  assert.match(T.blockHTML(panel({ fork: { reason: 'not_linked' } }), 2), /They haven’t linked their fork yet\./);
  assert.match(T.failWord('weird'), /Couldn’t read their fork \(weird\)/);
  assert.match(T.questionsHTML(null, true), /Writing questions from the changed code/);
  assert.match(T.questionsHTML(null, false), /data-fp-new>Write questions</);
});

test('AC-FPR-3: the roster cell reads the dev-to-main PR and opens Client work', async () => {
  const calls = [];
  const api = (p) => { calls.push(p); const wk = /week=(\d+)/.exec(p)[1];
    return Promise.resolve({ ok: true, status: 200, data: { ok: true, week: +wk, learners: wk === '2' ? [{ id: 'a', final: null, devPrs: 1 }, { id: 'b', final: { state: 'open', number: 9, late: false, otherMain: 1 }, devPrs: 3 }]
      : [{ id: 'a', final: { state: 'merged', number: 7, late: false, otherMain: 0 }, devPrs: 2 }, { id: 'b', final: null, devPrs: 0 }] } }); };
  assert.equal(FP.cellHTML({ id: 'a' }, 2), null, 'nothing loaded yet: the desk keeps its older column');
  assert.equal(await FP.load(api, '__all', 2), false, 'no load for All cohorts');
  assert.equal(await FP.load(api, 'c1', 2), true);
  assert.deepEqual(calls.sort(), ['/trainer/final-prs?cohort=c1&week=1', '/trainer/final-prs?cohort=c1&week=2']);
  const a = FP.cellHTML({ id: 'a' }, 2);
  assert.match(a, /data-open="a" data-tab="work"><span class="wst" data-s="merged">W1 · Merged<\/span><\/button><span class="was">#7, 2 PRs into dev<\/span>/, 'last week until this week is in');
  const b = FP.cellHTML({ id: 'b' }, 2);
  assert.match(b, /data-s="open">W2 · Open<.*#9, 1 other PR into main not counted, 3 PRs into dev/);
  assert.match(FP.cellHTML({ id: 'zz' }, 2), /data-s="missing">W1 · No dev to main PR</);
  const bad = () => Promise.reject(new Error('offline'));
  assert.equal(await FP.load(bad, 'c2', 2), false, 'a dropped connection is not a crash');
});

test('AC-FPR-4: the viewer turns GitHub patches and whole files into numbered lines', () => {
  const lines = T.patchLines('@@ -1,2 +10,3 @@ def f():\n ctx\n-old <b>\n+new <b>\n+more\n\\ No newline at end of file');
  assert.deepEqual(lines.map((x) => [x.k, x.n, x.t]), [['hunk', '', '@@ -1,2 +10,3 @@ def f():'], ['ctx', 10, 'ctx'], ['del', '', 'old <b>'], ['add', 11, 'new <b>'], ['add', 12, 'more'], ['hunk', '', '\\ No newline at end of file']]);
  assert.deepEqual(T.wholeLines('a\nb\n').map((x) => [x.n, x.t]), [[1, 'a'], [2, 'b']]);
  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /i\.textContent = String\(x\.n\)/);
  assert.match(js, /ln\.appendChild\(doc\.createTextNode\(x\.t\)\)/, 'fork code is text, never HTML');
  assert.match(js, /"\/trainer\/learner\/final-pr\/file" \+ q \+ d\.week/);
  assert.match(js, /"&view=" \+ v/);
});

test('AC-FPR-5: wired into the desk page; no chat text; styles from the draft', () => {
  const page = read('next/trainer.html');
  assert.ok(page.indexOf('trainer-final-pr.js') > -1 && page.indexOf('trainer-final-pr.js') < page.indexOf('trainer-desk.js'), 'loads before the desk');
  assert.match(page, /FP\.load\(deskApi, want, Math\.ceil\(day \/ 5\)\)/);
  assert.match(page, /openLearner\(b\.getAttribute\("data-open"\), b, null, b\.getAttribute\("data-tab"\) \|\| null\)/);
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /root\.FDETrainerFinalPR\.mount\(d\.querySelector\("#dk-final"\)/);
  const js = read('assets/js/trainer-final-pr.js');
  for (const route of ['"/trainer/final-prs?cohort="', '"/trainer/learner/final-pr"', '"/trainer/learner/final-pr/questions"']) assert.ok(js.includes(route), route);
  assert.doesNotMatch(js, /"\/(leads|ask|trainer\/leads)[\/?"]/, "never calls Ask or lead chat routes");
  const css = read('assets/css/trainer-desk.css');
  for (const sel of ['.prline {', '.fl2 li {', '.fv .ln[data-k="add"]', '.fv-bar .seg button[aria-pressed="true"]', '.fp .ck b[data-t="no"]', '.fp-q .qs {']) assert.ok(css.includes(sel), sel);
  const tcss = read('next/trainer.css');
  for (const sel of ['.wst[data-s="merged"]', '.wst[data-s="open"]', '.wst[data-s="closed"]']) assert.ok(tcss.includes(sel), sel);
});
