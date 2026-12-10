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
  assert.match(h, /<h3>Changed files<\/h3><\/div><h5 class="fp-lf">Look at these first<\/h5><ul class="fl2"><li><a class="fa" href="https:\/\/github\.com\/fde-program\/ada-fork\/blob\/abc1234\/src\/intake\/form\.py"/, 'direct link to the committed file');
  assert.match(h, /class="btn btn-quiet vw" aria-expanded="false" aria-controls="fp-v0" data-path="src\/intake\/form\.py">View</);
  assert.match(h, /id="fp-v0" role="region"[^>]*hidden><\/div>/, 'viewer pane stays closed until asked');
  assert.match(h, /Also changed, 1 file/);
  assert.match(h, /Skipped, 1 file/);
  assert.match(h, /<b>Touched<\/b><span>Intake form<\/span>/);
  assert.match(h, /<b data-t="no">Not seen<\/b><span>Audit log<\/span>/);
  assert.match(h, /Validate &lt;policy&gt; number<\/span><span class="tkd2">Lands in form\.py<\/span>/);
  assert.match(h, /<h3>Codex review<\/h3><\/div><p class="dk-muted">Codex’s answer shows here once their fork can be read/);
  assert.match(h, /Code quality<\/h3><span class="dk-muted">Claude Sonnet, out of 10<\/span><\/div><p class="dk-muted">No scores for this commit/);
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
  assert.match(due, /It’s due Friday at noon\./);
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

test('AC-FPR-4: the long-file viewer folds unchanged lines and long runs, from the patch and the whole file', () => {
  // A 60-line file with changes at line 5 and line 50, as GitHub would send them.
  const W = Array.from({ length: 60 }, (_, i) => 'line ' + (i + 1));
  W[4] = 'changed five <b>'; W[49] = 'changed fifty';
  const patch = ['@@ -2,7 +2,7 @@ def check_estimate(claim):', ' line 2', ' line 3', ' line 4', '-old five', '+changed five <b>', ' line 6', ' line 7', ' line 8',
    '@@ -47,7 +47,7 @@', ' line 47', ' line 48', ' line 49', '-old fifty', '+changed fifty', ' line 51', ' line 52', ' line 53', '\\ No newline at end of file'].join('\n');
  const hs = T.hunksOf(patch);
  assert.equal(hs.length, 2);
  assert.deepEqual([hs[0].first, hs[0].last, hs[0].where, hs[1].first, hs[1].last], [2, 8, 'check_estimate', 47, 53]);
  const m = T.rowsOf(patch, W.join('\n') + '\n');
  assert.equal(m.whole, true);
  assert.deepEqual(m.rows.map((r) => (r.gap ? 'gap' + r.gap.length : 'hunk' + r.hunk)), ['gap1', 'hunk0', 'gap38', 'hunk1', 'gap7']);
  const seen = []; m.rows.forEach((r) => (r.gap || r.h.lines).forEach((l) => { if (l.n !== '') seen.push(l.n); }));
  assert.deepEqual(seen, W.map((_, i) => i + 1), 'every line of the file once, in order');
  assert.equal(T.rowsOf(patch, 'something else\n').whole, false, 'a whole file that does not match the patch is not used');
  assert.equal(T.rowsOf(patch, null).rows.length, 2, 'no whole file: changes only');

  // Draw with a tiny stand-in for the DOM: folds over 6 lines, runs over 40 show 25.
  const el = (tag) => ({ tag, kids: [], attrs: {}, className: '', _t: '', set textContent(v) { this._t = String(v); this.kids = []; }, get textContent() { return this._t + this.kids.map((k) => k.textContent).join(''); },
    appendChild(k) { if (k.frag) this.kids.push(...k.kids); else this.kids.push(k); return k; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {}, classList: { toggle() {} } });
  const doc = { createElement: el, createTextNode: (t) => ({ textContent: t }), createDocumentFragment: () => Object.assign(el('#f'), { frag: true }) };
  const code = el('div');
  T.drawRows(doc, code, m, 'changes');
  const kinds = code.kids.map((k) => k.className || k.tag);
  assert.deepEqual(kinds.filter((k) => k === 'fold').length, 2, 'the 38 and 7 line gaps fold; the 1 line gap shows');
  assert.ok(code.kids.some((k) => k.className === 'hk' && k.textContent === 'Change 1, lines 2 to 8, in check_estimate'));
  assert.ok(code.kids.some((k) => k.className === 'fold' && /Show 38 unchanged lines/.test(k.textContent) && /lines 9 to 46/.test(k.textContent)));
  assert.ok(code.kids.some((k) => k.attrs['data-k'] === 'add' && /changed five <b>/.test(k.textContent)), 'fork code is text');
  T.drawRows(doc, code, m, 'whole');
  assert.equal(code.kids.filter((k) => k.className === 'ln').length, 62, 'whole file: 60 lines plus 2 removed');
  const added = '@@ -0,0 +1,100 @@\n' + Array.from({ length: 100 }, (_, i) => '+n' + i).join('\n');
  T.drawRows(doc, code, T.rowsOf(added, Array.from({ length: 100 }, (_, i) => 'n' + i).join('\n')), 'changes');
  assert.equal(code.kids.filter((k) => k.className === 'ln').length, 25);
  assert.ok(code.kids.some((k) => k.className === 'fold' && /Show 75 more new lines/.test(k.textContent)));

  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /ln\.appendChild\(doc\.createTextNode\(l\.t\)\)/, 'fork code is text, never HTML');
  assert.match(js, /call\(api, q \+ "&view=changes"\), wantWhole \? call\(api, q \+ "&view=whole"\)/);
  assert.match(js, /"\/trainer\/learner\/final-pr\/file" \+ q \+ d\.week/);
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
  for (const sel of ['.prline {', '.fl2 li {', '.fv .ln[data-k="add"]', '.fv-bar .seg button[aria-pressed="true"]', '.fp .ck b[data-t="no"]', '.fp-q .qs {', '.fv .fold {', '.fv .hk {', '.fv-bar .nav button {', '.fv-code {']) assert.ok(css.includes(sel), sel);
  const tcss = read('next/trainer.css');
  for (const sel of ['.wst[data-s="merged"]', '.wst[data-s="open"]', '.wst[data-s="closed"]']) assert.ok(tcss.includes(sel), sel);
});

test('AC-FPR-6: Overview week rows show the final PR and open its review (Charles, Dec 9 3:16 PM: tabs missing the PR)', () => {
  T.S.weeks = { 2: { a: { final: { state: 'open', late: false, number: 9 }, devPrs: 3 } }, 1: { a: { final: null, devPrs: 0 } } };
  assert.deepEqual(FP.weekState('a', 2, 2), { s: 'open', w: 'Open', number: 9 });
  assert.deepEqual(FP.weekState('a', 1, 2), { s: 'missing', w: 'No dev to main PR', number: 0 });
  assert.equal(FP.weekState('a', 3, 2), null, 'week not loaded');
  require('../assets/js/trainer-desk.js');
  const D = globalThis.FDETrainerDesk._test;
  const prog = { week: 2, weeks: [{ week: 1, tickets: {}, ai: {} }, { week: 2, tickets: {}, ai: {}, pr: { state: 'open', number: 4, url: 'https://github.com/fde-program/ada-fork/pull/4' } }] };
  const h = D.weeksHTML(prog, { id: 'a' });
  assert.match(h, /Pull request into main<\/h4><p><span class="wst" data-s="open">Open<\/span> #9 <button type="button" class="linkish" data-go-pr="2">Review the PR<\/button>/);
  assert.match(h, /data-s="missing">No dev to main PR<\/span> <button type="button" class="linkish" data-go-pr="1">/);
  assert.doesNotMatch(h, /pull\/4/, 'the any-PR link gives way to the final PR');
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /closest\("\[data-go-pr\]"\)/);
  assert.match(desk, /mount\(d\.querySelector\("#dk-final"\), l, S\.bridge\.api, t \? weekOf\(t\) : 0, goWeek \|\| undefined\)/);
  T.S.weeks = {};
});

test('AC-FPR-7: draft 8 layout: changed files on the left; tickets, quality, Codex beside your review, then questions on the right', () => {
  const h = T.blockHTML(panel(), 2);
  const at = (re) => { const m = re.exec(h); assert.ok(m, String(re)); return m.index; };
  const order = [/aria-label="Changed files"><div class="hrow"><h3>Changed files<\/h3>/, /PR into dev this week/, /aria-label="Review"/, /Tickets signed off<\/h3>/, /Code quality<\/h3>/, /<div class="pair"><div class="fp-cxw">/, /<h3>Codex review<\/h3>/, /data-rv-lc><h3>Your review<\/h3>/, /id="fp-rv"/, /Questions for Monday/, /asks these files touch/].map(at);
  assert.deepEqual(order, order.slice().sort((a, b) => a - b), 'in draft 8 order');
  assert.match(h, /<div class="fp-cols"><div class="fp-col" role="region" aria-label="Changed files">/, 'two columns');
  assert.match(h, /Week 1 asks these files touch <span class="wst" data-on="watch">1 ask not seen<\/span>/);
  const all = T.blockHTML(panel({ asks: [{ label: 'Intake form', files: ['a'] }] }), 2);
  assert.match(all, /data-on="on">Every ask touched</);
  assert.match(h, /<ul class="tks tk-s"><li data-tone="healthy"><span class="tkn" aria-hidden="true">1<\/span><span class="tkt"><span class="vh">Ticket 1: <\/span>Validate &lt;policy&gt; number<\/span><span class="tkd2">Lands in form\.py/);
  assert.doesNotMatch(T.blockHTML(panel({ pr: { state: 'missing' }, files: null }), 2), /fp-rv/, 'no review box without a PR');
});

test('AC-FPR-8: review from the desk: line keys, the box, checks before posting, and errors in plain words', () => {
  assert.equal(T.keyOf({ k: 'add', n: 12 }), 'RIGHT:12');
  assert.equal(T.keyOf({ k: 'ctx', n: 9, o: 8 }), 'RIGHT:9');
  assert.equal(T.keyOf({ k: 'del', n: '', o: 40 }), 'LEFT:40');
  assert.equal(T.keyOf({ k: 'ctx', n: 3 }), 'RIGHT:3');
  assert.equal(T.lineWord('LEFT:40'), 'removed line 40');
  // Old line numbers come from the patch so removed lines can take a comment.
  const hs = T.hunksOf('@@ -10,3 +10,3 @@\n a\n-b\n+c\n d');
  assert.deepEqual(hs[0].lines.map((l) => [l.k, l.n, l.o]), [['ctx', 10, 10], ['del', '', 11], ['add', 11, undefined], ['ctx', 12, 12]]);

  const st = T.draftFor('ada', 1, 'a'.repeat(40));
  assert.deepEqual([st.comments, st.body, st.event], [[], '', 'COMMENT']);
  assert.equal(T.draftFor('ada', 1, 'a'.repeat(40)), st, 'drafts kept per learner and week');
  const box = T.reviewHTML(panel(), st, 'Ada');
  assert.match(box, /Posts to GitHub on #7 under Charles Jester’s GitHub account and ends with “From \[your name\], FDE trainer”/);
  assert.match(box, /The desk keeps who sent it, never the text/);
  assert.match(box, /Summary for Ada<textarea id="fp-rv-body" rows="4" maxlength="4000"/);
  assert.match(box, /value="COMMENT" checked>/, "a merged PR takes a comment only");
  assert.match(box, /value="REQUEST_CHANGES" disabled/);
  assert.match(box, /value="APPROVE" disabled/);
  assert.match(box, /This pull request is merged, so only a comment fits/);
  const open = T.reviewHTML(panel({ pr: Object.assign(panel().pr, { state: 'open', mergedAt: null }) }), Object.assign({}, st, { event: 'APPROVE' }), 'Ada');
  assert.match(open, /value="APPROVE" checked>/);
  assert.doesNotMatch(open, /disabled/);
  assert.match(open, /data-rv-check>Check and post</);

  assert.match(T.reviewListHTML(st), /No line comments yet\. Open a file and press a line number/);
  const st2 = { comments: [{ path: 'src/a.py', key: 'RIGHT:4', side: 'RIGHT', line: 4, body: 'Why <here>?' }], body: '', event: 'COMMENT' };
  assert.match(T.reviewListHTML(st2), /<code>a\.py<\/code> line 4<\/span><span class="rv-t">Why &lt;here&gt;\?<\/span><button type="button" class="btn btn-quiet btn-sm" data-rv-del="0">Remove/);
  assert.match(T.reviewListHTML(Object.assign({ stale: true }, st2)), /They pushed since you wrote these/);

  assert.equal(T.reviewPlan({ comments: [], body: ' ' }, 'COMMENT').error, 'empty_review');
  assert.equal(T.reviewPlan({ comments: [], body: '' }, 'REQUEST_CHANGES').error, 'needs_summary');
  assert.deepEqual(T.reviewPlan({ comments: [], body: '' }, 'APPROVE').send, { event: 'APPROVE', body: '', comments: [] });
  assert.deepEqual(T.reviewPlan(st2, 'COMMENT').send.comments, [{ path: 'src/a.py', line: 4, side: 'RIGHT', body: 'Why <here>?' }], 'only path, line, side, body go to the server');
  assert.equal(T.reviewPlan({ comments: Array(26).fill(st2.comments[0]), body: 'x' }, 'COMMENT').error, 'too_many_comments');
  ['review_not_configured', 'not_in_pr', 'bad_line', 'needs_summary', 'empty_review', 'token_refused', 'pr_not_found', 'github_unavailable'].forEach((k) => assert.ok(T.RV_FAIL[k], k));

  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /"\/trainer\/learner\/final-pr\/review" \+ q \+ d\.week, \{ method: "POST", body: JSON\.stringify\(s\) \}/);
  assert.match(js, /data-rv-post>Post to GitHub</, 'a second step before anything is sent');
  assert.match(js, /t\.textContent = c\.body/, 'comment text drawn as text');
  assert.match(js, /RV_URL = \/\^https:\\\/\\\/github\\\.com\\\/fde-program\\\//, 'only links back to fde-program on GitHub');
  const css = read('assets/css/trainer-desk.css');
  assert.match(css, /\.fv \.lc-note, \.fv \.lc-form \{ display: block; position: sticky; left: 0;/);
});

test('AC-FPR-9: VS Code style colors: keywords, strings, comments, numbers, names, and bracket pairs by depth', () => {
  const parts = (t, p, st) => T.scanLine(t, T.specOf(p), st || { blk: '', d: 0 }).map((x) => x.c + ':' + x.t);
  assert.deepEqual(parts('def check(claim: Claim) -> bool:', 'a.py'), ['kw:def', ': ', 'fn:check', 'b0:(', ':claim: ', 'ty:Claim', 'b0:)', ': -> bool:']);
  assert.deepEqual(parts('x = {"a": [1, (2)]}  # cap', 'a.py'), [':x = ', 'b0:{', 'st:"a"', ':: ', 'b1:[', 'nu:1', ':, ', 'b2:(', 'nu:2', 'b2:)', 'b1:]', 'b0:}', ':  ', 'cm:# cap']);
  const st = { blk: '', d: 0 };
  assert.deepEqual(parts('if (a) { return foo(`x`); /* note', 'w.ts', st), ['ct:if', ': ', 'b0:(', ':a', 'b0:)', ': ', 'b0:{', ': ', 'ct:return', ': ', 'fn:foo', 'b1:(', 'st:`x`', 'b1:)', ':; ', 'cm:/*', 'cm: note']);
  assert.deepEqual(st, { blk: '*/', d: 1 }, 'an open comment and the depth carry to the next line');
  assert.deepEqual(parts('still */ }', 'w.ts', st), ['cm:still */', ': ', 'b0:}']);
  assert.deepEqual(parts('  name: "v"', 'c.yml'), [':  ', 'pr:name', ':: ', 'st:"v"']);
  assert.deepEqual(parts('{"key": 2}', 'p.json'), ['b0:{', 'pr:"key"', ':: ', 'nu:2', 'b0:}']);
  assert.equal(T.specOf('notes.md'), null, 'unknown kinds stay plain');
  // Removed lines are colored but don't move the state on; triple quotes carry in Python.
  const m = T.rowsOf('@@ -1,3 +1,3 @@\n x = """a\n-old (\n+b"""\n y()', null);
  T.colorModel(m, 'a.py');
  const L = m.rows[0].h.lines;
  assert.deepEqual(L.map((l) => l.p.map((x) => x.c).join(',')), [',st,st', 'st', 'st', 'fn,b0,b0'], 'the removed line sits inside the open string too');
  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /sx\.className = "sx-" \+ x\.c; sx\.textContent = x\.t;/, 'colored parts are text');
  const css = read('assets/css/trainer-desk.css');
  assert.match(css, /--sx-b0: #0431fa; --sx-b1: #319331; --sx-b2: #7b3814;/, 'VS Code Light+ bracket colors');
  assert.match(css, /:root\[data-theme="dark"\] \.fv \{ --sx-kw: #569cd6;/, 'Dark+ colors in dark mode');
});

test('AC-FPR-Q: quality shows a score out of 10 with a reason per metric and at most 3 major problems (Charles, Dec 9 4:06 PM)', () => {
  const qa = { scores: [{ metric: 'Matches the tickets', score: 8, why: 'Default <b>provider</b> set.' }, { metric: 'Input and errors', score: 6, why: 'No policy number crashes.' }, { metric: 'Tests', score: 2, why: 'None.' }], problems: ['One', 'Two', 'Three', 'Four'] };
  const h = T.blockHTML(panel({ quality: qa }), 2);
  assert.match(h, /class="gauge" data-b="on" aria-expanded="false" data-why="Default &lt;b&gt;provider&lt;\/b&gt; set\." data-metric="Matches the tickets">/);
  assert.match(h, /<span class="gl qa-m">Matches the tickets<span class="vh">: 8 out of 10<\/span>/);
  assert.match(h, /data-b="watch"[^>]*data-metric="Input and errors"/);
  assert.match(h, /data-b="off"[^>]*data-metric="Tests"/);
  assert.match(h, /stroke-dasharray="120\.6 150\.8"/, 'ring fills 8 of 10');
  assert.match(h, /<p class="why1" aria-live="polite">Press a score to see why\.<\/p>/);
  assert.match(h, /Default &lt;b&gt;provider&lt;\/b&gt; set\./, 'reasons escaped');
  assert.equal((h.match(/<ol class="qa-p">(.*?)<\/ol>/)[1].match(/<li>/g) || []).length, 3);
  assert.match(T.qualityHTML(null, false), /Scored after 2 PM Friday, with the Monday questions/);
  assert.match(T.qualityHTML({ scores: [{ metric: 'Tests', score: 9, why: '' }], problems: [] }, true), /No major problems found/);
});

test('AC-FPR-CX: Codex shows state, counts, one sentence and a GitHub link, never Codex text', () => {
  const c = { status: 'reviewed', counts: { major: 1, minor: 2 }, summary: '1 major finding to fix, 2 minor.', reviewedAt: '2026-12-11T22:00:00Z', url: 'https://github.com/fde-program/ada-fork/pull/7#pullrequestreview-501' };
  const h = T.codexHTML(c);
  assert.match(h, /<span class="wst" data-on="on">Reviewed<\/span>/);
  assert.match(h, /<b>1<\/b> major<\/button><\/div><div class="hov" data-s="minor" data-empty><button type="button" class="hv" aria-expanded="false" disabled><i class="dot"><\/i><b>2<\/b> minor<\/button>/, 'counts without finding rows open nothing');
  assert.match(h, /1 major finding to fix, 2 minor\./);
  assert.match(h, /href="https:\/\/github\.com\/fde-program\/ada-fork\/pull\/7#pullrequestreview-501"[^>]*>Open Codex’s review/);
  assert.equal(/href="https:\/\/evil/.test(T.codexHTML(Object.assign({}, c, { url: 'https://evil.example/x' }))), false, 'only fde-program PR links');
  assert.match(T.codexHTML({ status: 'not_reviewed', counts: null, summary: 'Codex hasn’t reviewed the latest commit yet.', url: 'https://github.com/fde-program/ada-fork/pull/7' }), /data-on="watch">Not reviewed yet/);
  assert.match(T.codexHTML({ error: 'rate_limited' }), /Couldn’t read Codex’s answer/);
});

test('AC-FPR-FULL: Client work grows the learner dialog to most of the page, and the code area with it', () => {
  const css = read('next/trainer.css');
  assert.match(css, /\.dk-dlg\.dk-full\.dk-pr \{ width: min\(1600px, calc\(100vw - 48px\)\); height: calc\(100dvh - 48px\)/);
  assert.match(css, /\.dk-dlg\.dk-pr \.fv-code \{ max-height: max\(20rem, calc\(100dvh - 300px\)\)/);
  assert.match(read('assets/js/trainer-desk.js'), /d\.classList\.toggle\("dk-pr", k === "work"\)/);
});

// Charles, Dec 10: PR due Friday noon and Codex reviews it then, fixes by about 2 PM, Sonnet once after 2 PM (waits
// for the fix commit when Codex found a major), one more round after changes are requested, late flagged clearly.
const run = (over) => Object.assign({ dueAt: '2026-12-11T17:00:00Z', after: '2026-12-11T19:00:00Z', prLate: false, codex: 'reviewed', needsFix: false, fixLanded: false, fixAt: null, fixLate: false, round: 1, roundsUsed: 0, roundsMax: 2, waitingOn: null, open: true }, over || {});

test('AC-FPR-RUN: the run line says when Sonnet scores, what it waits on, and flags a late PR or fix', () => {
  assert.match(T.runHTML(panel({ run: run() })), /<span>Due [^<]+<\/span><span>Round 1 of 2<\/span>/);
  assert.doesNotMatch(T.runHTML(panel({ run: run() })), /fp-wait/, 'an open run shows no wait line');
  assert.match(T.runHTML(panel({ run: run({ waitingOn: 'cutoff', open: false }) })), /Claude Sonnet scores this after 2 PM \([^)]+\), once Codex fixes are in\./);
  const fix = T.runHTML(panel({ codex: { status: 'reviewed', counts: { major: 2, minor: 0, unrated: 0 } }, run: run({ waitingOn: 'fix', needsFix: true, open: false }) }));
  assert.match(fix, /Codex found 2 major problems, so Claude Sonnet waits for their fix commit\./);
  assert.match(fix, /No fix commit since Codex’s review yet/);
  assert.match(T.runHTML(panel({ codex: { status: 'reviewed', counts: { major: 0, minor: 0, unrated: 1 } }, run: run({ waitingOn: 'fix', open: false }) })), /Codex left findings without a priority/);
  const late = T.runHTML(panel({ run: run({ prLate: true, fixLanded: true, fixAt: '2026-12-11T20:10:00Z', fixLate: true }) }));
  assert.match(late, /data-late="yes"/);
  assert.match(late, /<b class="late">Opened after the noon deadline<\/b>/);
  assert.match(late, /<b class="late">Fix pushed [^<]+, after 2 PM<\/b>/);
  assert.match(T.runHTML(panel({ run: run({ round: 2, roundsUsed: 1, waitingOn: 'changes_requested', open: false }) })), /Round 2 of 2[\s\S]*Round 2 runs when you request changes/);
  assert.match(T.runHTML(panel({ run: run({ waitingOn: 'rounds_used', open: false }) })), /Both rounds are scored/);
  assert.equal(T.runHTML(panel()), '', 'no run, no line');
  assert.match(T.blockHTML(panel({ run: run({ waitingOn: 'cutoff', open: false }) }), 1), /class="prline"[\s\S]*class="fp-run"[\s\S]*Changed files/);
});

test('AC-FPR-HELD: before 2 PM or while waiting on a fix the desk calls nothing, and a 409 reads in plain words', () => {
  const src = read('assets/js/trainer-final-pr.js');
  assert.match(src, /if \(d\.sha && !d\.questions && \(!d\.run \|\| d\.run\.open\)\) ask\(/);
  const waiting = panel({ questions: null, run: run({ waitingOn: 'cutoff', open: false }) });
  const q = T.questionsHTML(null, false, '', waiting);
  assert.match(q, /Written with the scores once Claude Sonnet runs\./);
  assert.doesNotMatch(q, /data-fp-new/, 'no Write button while Sonnet waits');
  assert.match(T.questionsHTML(null, false, '', panel({ run: run() })), /data-fp-new>Write questions/);
  assert.match(T.HELD.before_cutoff('2026-12-11T19:00:00Z'), /^Claude Sonnet runs after 2 PM Friday \(/);
  assert.match(T.HELD.waiting_on_fix(), /waits for their fix commit/);
  assert.match(T.HELD.no_changes_requested(), /request changes/);
  assert.match(T.HELD.rounds_used(), /Both rounds/);
  assert.match(src, /res\.status === 409 && HELD\[e\]/);
});

test('AC-FPR-PICK: the files to read show sections, minutes, ticket names and a Reviewed tick; the rest stay under Also changed', () => {
  const f1 = file('src/intake/form.py', { why: ['Validates the policy number'], tickets: [1], minutes: 6, sections: [{ n: 1, start: 40, changed: 12 }, { n: 3, start: 88, changed: 1 }] });
  const d = panel({ files: { review: [f1], minutes: 6, lookFirst: [f1], also: [file('README.md', { why: [] })], skipped: [], total: 2 } });
  const h = T.blockHTML(d, 1);
  assert.match(h, /<h3>Changed files<\/h3><span class="dk-muted num" data-fp-seen-n aria-live="polite">0 of 1 reviewed, about 6 minutes<\/span><\/div><ul class="files"><li class="fr"><div class="fr-row"><button type="button" class="fr-name vw" aria-expanded="false" aria-controls="fp-v0" data-path="src\/intake\/form\.py"/);
  assert.match(h, /<span class="fr-tk">Ticket 1<\/span>/, 'ticket number beside the file');
  assert.match(h, /<a class="gh" href="https:\/\/github\.com\/fde-program\/ada-fork\/blob\/abc1234\/src\/intake\/form\.py"/);
  assert.match(h, /About 6 minutes/);
  assert.match(h, /For Validate &lt;policy&gt; number/, 'ticket names escaped');
  assert.match(h, /<li>Lines 40 on, 12 changed<\/li><li>Line 88<\/li>/);
  assert.match(h, /<input type="checkbox" data-fp-seen="src\/intake\/form\.py"> Reviewed/);
  assert.match(h, /Also changed, 1 file/);
  assert.doesNotMatch(h, /Look at these first/);
  assert.match(T.blockHTML(panel(), 1), /Look at these first/, 'without picks the old list stays');
});

test('AC-FPR-CHK: Codex findings are a checklist, ticked when their lines changed after the review, and say changed not fixed', () => {
  const c = { status: 'reviewed', counts: { major: 1, minor: 1, unrated: 1 }, summary: 's', url: 'https://github.com/fde-program/ada-fork/pull/7', onEarlierCommit: true,
    findings: [{ severity: 'major', path: 'src/intake.py', line: 40, text: 'Reads <all> into memory', changedSince: true },
      { severity: 'unrated', path: 'src/q.py', line: 2, text: 'No priority one', changedSince: false },
      { severity: 'minor', path: null, line: null, text: 'General note', changedSince: null }] };
  const h = T.codexHTML(c);
  assert.match(h, /<b>1<\/b> major<\/button>.*<b>1<\/b> minor<\/button>.*<b>1<\/b> without a priority<\/button>/);
  assert.match(h, /aria-controls="fp-cx-major"><i class="dot"><\/i><b>1<\/b> major<\/button><div class="pop" id="fp-cx-major" role="group"/, 'each count opens its findings');
  assert.match(h, /Codex reviewed an earlier commit\. Their fix commit came after it\./);
  assert.match(h, /<p class="cx-moved">1 of 3 findings changed since the review<\/p>/);
  assert.match(h, /data-done="yes"><span class="cx-ck" aria-hidden="true"><svg/);
  assert.match(h, /Reads &lt;all&gt; into memory/, 'Codex text escaped');
  assert.match(h, /data-fp-jump="src\/intake\.py">intake\.py 40/);
  assert.match(h, /Not changed yet/);
  assert.doesNotMatch(h, /\bfixed\b/i);
  assert.equal(T.findingsHTML({ findings: [] }), '');
});

test('AC-FPR-SRC: quality shows the change since round 1, and each Monday question shows its source and why', () => {
  const qa = { scores: [{ metric: 'Readability', score: 8, why: 'Clear' }, { metric: 'Tests', score: 4, why: 'Few' }, { metric: 'Security', score: 6, why: 'ok' }] };
  const r1 = { scores: [{ metric: 'Readability', score: 5 }, { metric: 'Tests', score: 6 }, { metric: 'Security', score: 6 }] };
  const h = T.qualityHTML(qa, true, r1);
  assert.match(h, /data-up="yes">Up 3 from round 1 \(5\)/);
  assert.match(h, /data-up="no">Down 2 from round 1 \(6\)/);
  assert.match(h, /Same as round 1/);
  assert.doesNotMatch(T.qualityHTML(qa, true), /round 1/);
  const d = panel();
  assert.equal(T.srcWord({ kind: 'file', ref: 'src/intake/form.py', line: 40 }, d), 'form.py, line 40');
  assert.equal(T.srcWord({ kind: 'ticket', ref: '1' }, d), 'the ticket “Validate <policy> number”');
  assert.equal(T.srcWord({ kind: 'codex', ref: '2' }, d), 'Codex finding 2');
  assert.equal(T.srcWord({ kind: 'score', ref: 'Tests' }, d), 'the Tests score');
  const q = T.questionsHTML({ items: [{ text: 'Why check <it>?', about: 'How it works', source: { kind: 'ticket', ref: '1' }, why: 'Ticket asks <it>' }] }, false, '', d);
  assert.match(q, /<span class="src"><b>From the ticket “Validate &lt;policy&gt; number”\.<\/b> Ticket asks &lt;it&gt;<\/span>/);
});
