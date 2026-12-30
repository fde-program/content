'use strict';
// Pull request review on the trainer desk (approved Dec 25): the week, the pull request and its scores on top; Codex and
// the tickets on the left; the chosen change beside them; the review bar under both. What pressing does is in
// next-desk-review.test.cjs, on the real page. Process (Charles, Dec 9 7:15 PM): PR due Friday noon, Codex reviews,
// fixes by about 2 PM, Sonnet once after 2 PM, one round of updates, then the final PR.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { textOf } = require("./support/text-of.cjs");
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

require('../assets/js/trainer-final-pr.js');
const FP = globalThis.FDETrainerFinalPR;
const T = FP._test;

const file = (p, over) => Object.assign({ path: p, status: 'modified', additions: 10, deletions: 2, why: ['Week 1: intake form'], hasPatch: true, url: 'https://github.com/fde-program/ada-fork/blob/abc1234/' + p }, over || {});
const f1 = file('src/intake/form.py', { tickets: [1, 2] });
const panel = (over) => Object.assign({
  ok: true, week: 1, client: { key: 'juniper', name: 'Juniper Vale' }, fork: { repo: 'fde-program/ada-fork', reason: null },
  pr: { state: 'open', late: false, number: 7, title: 'Week 1 <intake>', url: 'https://github.com/fde-program/ada-fork/pull/7', createdAt: '2026-12-11T16:00:00Z', otherMain: 0 },
  files: { review: [f1], lookFirst: [f1], also: [file('README.md', { why: [] })], skipped: [file('package-lock.json', { why: ['lock file'] })], total: 3 },
  hasRules: true, tickets: [{ title: 'Validate <policy> number' }, { title: 'Audit log' }],
  questions: { items: [{ text: 'Why <validate> on the server?', source: { kind: 'file', ref: 'src/intake/form.py', line: 40 }, why: 'It moved <x>' }] },
  codex: null, run: { dueAt: '2026-12-11T17:00:00Z', prLate: false, fixLate: false, round: 1, open: true }, sha: 'abc1234'
}, over || {});
// What's inside one of the panel's tabs (Tickets: t, Files: f, Questions: q).
const panelOf = (h, k) => { const m = new RegExp('<div role="tabpanel" id="fp-tp-' + k + '"[^>]*>([^]*?)</div>(?=<div role="tabpanel"|</section>|$)').exec(h); assert.ok(m, 'no ' + k + ' tab'); return m[1]; };
const cx = (over) => Object.assign({ status: 'reviewed', counts: { major: 1, minor: 1, unrated: 0 }, url: 'https://github.com/fde-program/ada-fork/pull/7#pullrequestreview-501',
  findings: [{ severity: 'major', path: 'src/intake/form.py', line: 40, text: 'Reads <all> into memory', changedSince: true }, { severity: 'minor', path: null, line: null, text: 'General note', changedSince: null }] }, over || {});

test('AC-FPR-1: the top line names the pull request; the list holds their tickets by title, then every other changed file', () => {
  const h = T.blockHTML(panel(), 2);
  assert.match(h, /^<div class="ld-blk fp fp8"><div class="rv-top"><div class="fp-weeks switcher" role="group" aria-label="Week to review">[^]*?<\/div><div class="rv-pr"><p class="rv-t"><a class="rv-n" href="https:\/\/github\.com\/fde-program\/ada-fork\/pull\/7" target="_blank" rel="noopener" aria-label="Pull request #7 on GitHub">#7<svg[^]*?<\/a> <b>Week 1 &lt;intake&gt;<\/b><\/p><p class="dk-muted fp-sub">dev into main\. Due Fri 12\/11 at [^<.]+\.<\/p><\/div><section class="fp-qa"/, 'the week switch, the number and title, where it goes and when it was due, then the scores');
  assert.doesNotMatch(h, /<select|PR into dev|Copy questions/);
  assert.match(h, /<div class="rv-cols"><section class="rv-list" aria-label="Tickets, files and questions"><div class="switcher rv-tabs" role="tablist"/, 'the panel beside the change, with its tabs on top');
  assert.match(panelOf(h, 't'), /^<div class="rv-cx" data-rv-cx>[^]*<\/div><div data-rv-nav><h4 data-g="none">Their tickets<\/h4><ul class="tks"><li>/, 'Codex first, then the tickets');
  assert.match(h, /<li><button type="button" class="tk vw" data-tk="1" data-path="src\/intake\/form\.py" title="Validate &lt;policy&gt; number"><span class="tk-i" data-g="none"><svg[^]*?<\/svg><\/span><span class="tk-id">T1<\/span><span class="tk-t">Validate &lt;policy&gt; number<\/span><span class="tk-c">1 file<\/span><\/button><\/li><li><button type="button" class="tk vw" data-tk="2"/, 'one line a ticket: its number, its title and how many files');
  const files = panelOf(h, 'f');
  assert.match(files, /<p class="fd-n">Sonnet picked 1 of the 3 files\. The other 2 are gray\.<\/p>/, 'Sonnet picked 1 of 3: one line says so (Charles, Dec 9)');
  assert.match(h, /<\/section><section class="rv-file" aria-label="The change">[^]*?<\/section><section class="rv-bar" id="fp-rv" aria-label="Your review"><\/section><\/div><\/div>$/, 'the panel, the change, then the review under the change (Charles, Dec 30)');
  const nums = '<span class="a">\\+10<\\/span><span class="r">−2<\\/span>';
  for (const [p, tip] of [['README\\.md', ''], ['package-lock\\.json', ', skipped, lock file']]) assert.match(files, new RegExp('<button type="button" class="tk fl vw" data-path="' + p + '" title="' + p + tip + '" data-plain><span class="tk-t">' + p + '<\\/span><span class="tk-c num">' + nums), 'a file outside the picks is gray, opens like the rest, and a skipped one says why');
  // A changed file no ticket names is a plain row in its folder.
  assert.match(T.blockHTML(panel({ files: { review: [f1, file('src/spare.py')], also: [], skipped: [], total: 2 } }), 2), /data-path="src\/spare\.py" title="src\/spare\.py"><span class="tk-t">spare\.py<\/span><span class="tk-c num"><span class="a">\+10/);
  assert.match(T.filesHTML(panel({ files: { review: [f1], also: [], skipped: [file('a.lock', { why: [] })] } }), { comments: [] }), /title="a\.lock, skipped, generated or setup file"/);
  assert.match(T.blockHTML(panel({ files: { lookFirst: [f1], also: [], skipped: [], total: 1 } }), 2), /data-path="src\/intake\/form\.py"/, 'without picks the look-first files are the ones to read');
  const late = T.blockHTML(panel({ run: Object.assign(panel().run, { prLate: true, fixLate: true }) }), 2);
  assert.match(late, /<b class="late">Opened after the noon deadline\.<\/b> <b class="late">Fix pushed after 2 PM\.<\/b><\/p>/);
});

test('AC-FPR-2: only github.com links; missing and due states; fork read failures in plain words', () => {
  const bad = T.blockHTML(panel({ pr: Object.assign(panel().pr, { url: 'javascript:alert(1)' }), files: { review: [file('a.js', { url: 'https://evil.example/a' })], also: [], skipped: [], total: 1 } }), 1);
  assert.doesNotMatch(bad, /javascript:|evil\.example/);
  assert.match(bad, /<p class="rv-t"><b class="rv-n">#7<\/b> /, 'the number without a link');
  assert.equal(T.ghIcon('https://evil.example/a', 'a.js'), '<span class="gh" aria-hidden="true"></span>', 'no link, same row width');
  const miss = T.blockHTML(panel({ pr: { state: 'missing', otherMain: 2 }, files: null }), 3);
  assert.match(miss, /<div class="rv-card"><p>No pull request into main for this week\. 2 other pull requests into main, not counted\.<\/p><\/div>/);
  assert.doesNotMatch(miss, /fp-rv|Questions for Monday/, 'no review or questions without a PR');
  assert.match(T.blockHTML(panel({ week: 2, pr: null, files: null }), 2), /No pull request yet this week\. The one into main is due Friday at 12:00 PM\./);
  const noFiles = T.blockHTML(panel({ files: { error: 'rate_limited' } }), 2);
  assert.doesNotMatch(noFiles, /No changed file|are gray/, 'files that couldn’t be read are never “none”');
  assert.match(T.failWord('rate_limited'), /GitHub is busy/);
  assert.match(T.blockHTML(panel({ fork: { reason: 'not_linked' } }), 2), /They haven’t linked their fork yet\./);
  assert.match(T.failWord('weird'), /Couldn’t read their fork \(weird\)/);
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
  assert.match(a, /data-open="a" data-tab="work"><span class="wst" data-s="merged">W1: Merged<\/span><\/button><span class="was">#7, 2 PRs into dev<\/span>/, 'last week until this week is in');
  const b = FP.cellHTML({ id: 'b' }, 2);
  assert.match(b, /data-s="open">W2: Open<.*#9, 1 other PR into main not counted, 3 PRs into dev/);
  assert.match(FP.cellHTML({ id: 'zz' }, 2), /data-s="missing">W1: No dev to main PR</);
  const bad = () => Promise.reject(new Error('offline'));
  assert.equal(await FP.load(bad, 'c2', 2), false, 'a dropped connection is not a crash');
});

test('AC-FPR-4: the viewer draws each line: number button, sign, code as text, and "N unchanged lines" folds', () => {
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

  // A tiny stand-in for the DOM.
  const el = (tag) => ({ tag, kids: [], attrs: {}, className: '', disabled: false, _t: '', set textContent(v) { this._t = String(v); this.kids = []; }, get textContent() { return this._t + this.kids.map((k) => k.textContent).join(''); },
    appendChild(k) { if (k.frag) this.kids.push(...k.kids); else this.kids.push(k); return k; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {}, classList: { toggle() {} } });
  const doc = { createElement: el, createTextNode: (t) => ({ textContent: t }), createDocumentFragment: () => Object.assign(el('#f'), { frag: true }) };
  const code = el('div');
  T.drawRows(doc, code, m, 'changes', { path: 'a.py' });
  assert.equal(code.kids.filter((k) => k.className === 'hk').length, 0, 'no change headers in draft 8');
  assert.deepEqual(code.kids.filter((k) => k.className === 'fold').map((k) => k.textContent), ['38 unchanged lines', '7 unchanged lines'], 'the 1 line gap shows');
  const add = code.kids.find((k) => k.attrs['data-k'] === 'add' && /changed five <b>/.test(k.textContent));
  assert.ok(add, 'fork code is text');
  assert.deepEqual(add.kids.map((k) => k.tag + (k.className ? '.' + k.className : '')), ['button.lnb', 'i', 'span.tx']);
  assert.equal(add.kids[0].textContent, '5');
  assert.equal(add.kids[0].attrs['aria-label'], 'Comment on line 5');
  assert.equal(add.kids[1].textContent, '+');
  assert.deepEqual([add.attrs['data-ck'], add.kids[0].attrs['data-ck'], add.kids[2].textContent], ['RIGHT:5', 'RIGHT:5', 'changed five <b>'], 'the whole line takes the comment, so no + is drawn in the code');
  const del = code.kids.find((k) => k.attrs['data-k'] === 'del');
  assert.deepEqual([del.kids[0].textContent, del.kids[1].textContent, del.attrs['data-ck']], ['5', '−', 'LEFT:5'], 'a removed line shows its old number');
  const first = code.kids.find((k) => k.className === 'ln');
  assert.ok(first.kids[0].disabled, 'a line outside the changes takes no comment');
  T.drawRows(doc, code, m, 'whole', { path: 'a.py' });
  assert.equal(code.kids.filter((k) => k.className === 'ln').length, 62, 'whole file: 60 lines plus 2 removed');
  const added = '@@ -0,0 +1,100 @@\n' + Array.from({ length: 100 }, (_, i) => '+n' + i).join('\n');
  T.drawRows(doc, code, T.rowsOf(added, Array.from({ length: 100 }, (_, i) => 'n' + i).join('\n')), 'changes', { path: 'a.py' });
  assert.equal(code.kids.filter((k) => k.className === 'ln').length, 100, 'a long added run shows every line (Charles, Dec 10)');
  assert.ok(!code.kids.some((k) => /fold/.test(k.className || '')), 'no "Show more lines" button and no fold in an all-new file');

  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /tx\.appendChild\(doc\.createTextNode\(l\.t\)\)/, 'fork code is text, never HTML');
  assert.match(js, /\? \[q \+ "&view=changes"\] : \[q \+ "&view=changes", q \+ "&view=whole"\]/, 'the whole file is read with the changes, unless it was deleted');
  assert.match(js, /"\/trainer\/learner\/final-pr\/file" \+ v\.q \+ d\.week/);
  assert.match(js, /whole\.textContent = "Whole file"/);
  assert.match(js, /whole\.setAttribute\("aria-pressed", String\(view === "whole"\)\)/, 'one button that is on or off');
  assert.match(js, /mark\.textContent = on \? "Reviewed, undo" : "Mark reviewed"/);
});

test('AC-FPR-5: wired into the desk page; no chat text; the approved styles sit under .fp8', () => {
  const page = read('next/trainer.html');
  assert.ok(page.indexOf('trainer-final-pr.js') > -1 && page.indexOf('trainer-final-pr.js') < page.indexOf('trainer-desk.js'), 'loads before the desk');
  assert.match(page, /const week = Math\.ceil\(day \/ 5\);[\s\S]{0,200}FP\.load\(deskApi, want, week\)/);
  assert.match(page, /openLearner\(b\.getAttribute\("data-open"\), b, null, b\.getAttribute\("data-tab"\) \|\| null\)/);
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /root\.FDETrainerFinalPR\.mount\(d\.querySelector\("#dk-final"\)/);
  const js = read('assets/js/trainer-final-pr.js');
  for (const route of ['"/trainer/final-prs?cohort="', '"/trainer/learner/final-pr?id="', '"/trainer/learner/final-pr/questions"']) assert.ok(js.includes(route), route);
  assert.doesNotMatch(js, /"\/(leads|ask|trainer\/leads)[\/?"]/, "never calls Ask or lead chat routes");
  const css = read('assets/css/trainer-desk.css');
  // The approved drawing: two columns that scroll by themselves over a bar that stays, long lines that wrap, and marks
  // that change more than a color.
  for (const r of [
    '.fp8 .rv-cols { flex: 1 1 0; display: grid; grid-template-columns: minmax(17.5rem, 22.5rem) minmax(0, 1fr);',
    '.fp8 .rv-list, .fp8 .rv-file { position: relative; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }',
    '.fp8 .rv-p { flex: 1 1 0; min-height: 0; margin-top: 8px; overflow-y: auto; overscroll-behavior: contain; }', '.fp8 .ln { display: grid; grid-template-columns: 3.6em 2em minmax(0, 1fr); padding-right: 20px; }',
    '.fp8 .tx { white-space: pre-wrap; overflow-wrap: anywhere; }',
    '.fp8 .ln[data-k="add"] { background: color-mix(in srgb, var(--healthy) 9%, transparent); }',
    '.fp8 .ln[data-k="del"] { background: color-mix(in srgb, var(--fault) 8%, transparent); }',
    '.fp8 .tk[aria-current="true"] { background: var(--surface-3); }', '.fp8 .rv-say { flex: 1 1 100%;',
    '.fp8 .btn { min-height: 44px;', '.fp8 .btn.go { background: var(--text); color: var(--surface-1); }',
  ]) assert.ok(css.includes(r), r);
  assert.doesNotMatch(css, /#0969da|#4493f8|\.fp8 \.(addc|pop|hov|gauge|dot)\b/, 'the round scores, the hover lists and the blue + are gone');
  for (const old of ['.prline', '.fl2', '.fv .hk', '.fv-bar .nav', '.fv .lc-note', '.fp-rv .rv-', '.fp-q ', '.fp-run', '.cx-fs', '.fp .ck', '.fp-wk']) assert.ok(!css.includes(old), 'old rule gone: ' + old);
  const tcss = read('next/trainer.css');
  for (const sel of ['.wst[data-s="merged"]', '.wst[data-s="open"]', '.wst[data-s="closed"]']) assert.ok(tcss.includes(sel), sel);
});

test('AC-FPR-6: Overview week rows show the final PR and open its review (Charles, Dec 9 3:16 PM: tabs missing the PR)', () => {
  T.S.weeks = { 2: { a: { final: { state: 'open', late: false, number: 9 }, devPrs: 3 } }, 1: { a: { final: null, devPrs: 0 } } };
  Object.assign(T.S, { cohort: 'C12', reads: { 1: 'ok', 2: 'ok' } });
  assert.deepEqual(FP.weekState('a', 2, 2), { s: 'open', w: 'Open', number: 9, state: 'open', devPrs: 3 });
  assert.deepEqual(FP.weekState('a', 1, 2), { s: 'missing', w: 'No dev to main PR', number: 0, state: 'missing' });
  assert.equal(FP.weekState('a', 3, 2), null, 'week not loaded');
  require('../assets/js/trainer-desk.js');
  const D = globalThis.FDETrainerDesk._test;
  const prog = { week: 2, weeks: [{ week: 1, tickets: {}, ai: {} }, { week: 2, tickets: {}, ai: {}, pr: { state: 'open', number: 4, url: 'https://github.com/fde-program/ada-fork/pull/4' } }] };
  const h = D.weeksHTML(prog, { id: 'a', cohort: 'C12' });
  assert.match(h, /Pull request into main<\/h4><p><span class="wst" data-s="open">Open<\/span> #9 <button type="button" class="linkish" data-go-pr="2">Review the PR<\/button>/);
  assert.match(h, /data-s="missing">No dev to main PR<\/span> <button type="button" class="linkish" data-go-pr="1">/);
  assert.doesNotMatch(h, /pull\/4/, 'the any-PR link gives way to the final PR');
  assert.doesNotMatch(D.weeksHTML(prog, { id: 'a', cohort: 'C13' }), /No dev to main PR/, 'a read for one cohort says nothing about a learner in another');
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /closest\("\[data-go-pr\]"\)/);
  assert.match(desk, /mount\(d\.querySelector\("#dk-final"\), l, S\.bridge\.api, t \? weekOf\(t\) : 0, goWeek \|\| undefined, undefined, undefined, undefined, nextOn\(l\.id\)\)/);
  Object.assign(T.S, { weeks: {}, cohort: '', reads: {} });
});

test('AC-FPR-7: reading order: the pull request, its scores, Codex, the tickets, the change, then the review bar', () => {
  const h = T.blockHTML(panel({ quality: { scores: [{ metric: 'Tests', score: 4, why: 'Few' }] } }), 2);
  const at = (re) => { const m = re.exec(h); assert.ok(m, String(re)); return m.index; };
  const order = [/data-fp-wk="1"/, /aria-label="Pull request #7 on GitHub"/, /<section class="fp-qa" aria-label="Scores">/, /Final Codex<\/h3>/, /data-tk="1"/, /data-tk="2"/, /id="fp-tp-f"/, /id="fp-tp-q"/, /<section class="rv-file" aria-label="The change">/, /<section class="rv-bar" id="fp-rv"/].map(at);
  assert.deepEqual(order, order.slice().sort((a, b) => a - b), 'in the approved order');
  assert.match(read('assets/js/trainer-desk.js'), /Chats stay private, except a flagged message\. You see counts, scores and what they hand in\./, 'the privacy line is the panel’s own, once, under every tab');
  assert.doesNotMatch(T.blockHTML(panel({ pr: { state: 'missing' }, files: null }), 2), /fp-rv/, 'no review box without a PR');
  const lit = T.navHTML(panel(), { comments: [], sg: {} }, { n: 2, path: f1.path });
  assert.match(lit, /data-tk="2" data-path="src\/intake\/form\.py" title="[^"]*" aria-current="true"/, 'the open ticket is marked');
  assert.equal((lit.match(/aria-current/g) || []).length, 1, 'and only that one');
});

test('AC-FPR-8: your review: line comments in the code, the list, checks before posting, and errors in plain words', () => {
  assert.equal(T.keyOf({ k: 'add', n: 12 }), 'RIGHT:12');
  assert.equal(T.keyOf({ k: 'ctx', n: 9, o: 8 }), 'RIGHT:9');
  assert.equal(T.keyOf({ k: 'del', n: '', o: 40 }), 'LEFT:40');
  assert.equal(T.lineWord('LEFT:40'), 'removed line 40');
  const hs = T.hunksOf('@@ -10,3 +10,3 @@\n a\n-b\n+c\n d');
  assert.deepEqual(hs[0].lines.map((l) => [l.k, l.n, l.o]), [['ctx', 10, 10], ['del', '', 11], ['add', 11, undefined], ['ctx', 12, 12]]);

  const st = T.draftFor('ada', 1, 'a'.repeat(40));
  assert.deepEqual([st.comments, st.body, st.event], [[], '', 'COMMENT']);
  assert.equal(T.draftFor('ada', 1, 'a'.repeat(40)), st, 'drafts kept per learner and week');
  const d = panel({ codex: cx() });
  const box = T.reviewHTML(d, st, 'Ada', T.stageOf(d));
  assert.doesNotMatch(box, /Round \d of/, 'no round line');
  assert.match(box, /<div data-rv-lc><\/div>/, 'no line comments: nothing said');
  assert.match(box, /<p class="rv-say" id="fp-rv-say" role="status"><\/p><label class="vh" for="fp-rv-body">Your words<\/label><textarea id="fp-rv-body" maxlength="4000" placeholder="What they did well, and what to fix first"><\/textarea>/, 'what a press will do is said over the box, so the buttons under it never move');
  assert.deepEqual([...box.matchAll(/<button type="button" class="btn" data-rv-send="([A-Z_]+)" aria-describedby="fp-rv-say"><svg[^]*?<\/svg><span>([^<]+)<\/span><\/button>/g)].map((m) => [m[1], m[2]]), [['COMMENT', 'Comment'], ['REQUEST_CHANGES', 'Request changes'], ['APPROVE', 'Approve']]);
  const mergedPanel = panel({ pr: Object.assign(panel().pr, { state: 'merged' }) });
  const merged = T.reviewHTML(mergedPanel, { comments: [{ path: 'a', key: 'RIGHT:1', line: 1, body: 'x' }], body: '', event: 'APPROVE' }, 'Ada', T.stageOf(mergedPanel));
  assert.deepEqual([...merged.matchAll(/data-rv-send="([A-Z_]+)"/g)].map((m) => m[1]), ['COMMENT']);
  assert.equal(T.hintOf(mergedPanel, { comments: [{}], body: '' }, T.stageOf(mergedPanel)), 'This pull request is merged, so only a comment fits.');

  const st2 = { comments: [{ path: 'src/a.py', key: 'RIGHT:4', side: 'RIGHT', line: 4, body: 'Why <here>?' }], body: '', event: 'COMMENT' };
  assert.match(T.reviewListHTML(st2), /aria-controls="fp-lcs">1 line comment not on GitHub yet<\/button><div class="lc-l" id="fp-lcs" hidden><h4>Your line comments<\/h4><ul class="lcs"><li><button type="button" class="linkish" data-fp-jump="src\/a\.py" data-line="4" data-key="RIGHT:4">a\.py 4<\/button><span>Why &lt;here&gt;\?<\/span><button type="button" class="btn btn-sm qm" data-lc-gone="0" aria-label="Remove comment on a\.py line 4">/);
  assert.match(T.reviewListHTML(Object.assign({ stale: true }, st2)), /They pushed since you wrote these/);

  assert.equal(T.reviewPlan({ comments: [], body: ' ' }, 'COMMENT').error, 'empty_review');
  assert.equal(T.reviewPlan({ comments: [], body: '' }, 'REQUEST_CHANGES').error, 'needs_summary');
  assert.deepEqual(T.reviewPlan({ comments: [], body: '' }, 'APPROVE').send, { event: 'APPROVE', body: '', comments: [] });
  assert.deepEqual(T.reviewPlan(st2, 'COMMENT').send.comments, [{ path: 'src/a.py', line: 4, side: 'RIGHT', body: 'Why <here>?' }], 'only path, line, side, body go to the server');
  assert.equal(T.reviewPlan({ comments: Array(26).fill(st2.comments[0]), body: 'x' }, 'COMMENT').error, 'too_many_comments');
  ['review_not_configured', 'not_in_pr', 'bad_line', 'needs_summary', 'empty_review', 'token_refused', 'pr_not_found', 'github_unavailable'].forEach((k) => assert.ok(T.RV_FAIL[k], k));

  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /"\/trainer\/learner\/final-pr\/review" \+ v\.q \+ d\.week, \{ method: "POST", body: JSON\.stringify\(s\) \}/);
  assert.equal((js.match(/send\(ev\)/g) || []).length, 2, 'one place sends, and one place defines it');
  assert.match(js, /if \(arm\.ready && !\(e && e\.detail > 1\)\) send\(ev\);/, 'a second step before anything is sent');
  assert.equal(T.armedOf(d, st2, T.stageOf(d), 'REQUEST_CHANGES', 2), 'Not sent yet. Press again to send this request for changes on #7, with 1 line comment. Not included: 2 suggestions.', 'the armed line names what goes where');
  assert.match(js, /t\.textContent = text; n\.appendChild\(t\);/, 'comment text drawn as text');
  assert.match(js, /RV_URL = \/\^https:\\\/\\\/github\\\.com\\\/fde-program\\\//, 'only links back to fde-program on GitHub');
  assert.match(js, /cmt edit/, 'a comment is written in place under its line');
  assert.match(js, /data-lc-edit[\s\S]*data-lc-del/, 'each comment has edit and delete');
});

test('AC-FPR-Q: five scores out of 10 as numbers with short labels; a press shows why', () => {
  const qa = { scores: [{ metric: 'Matches the tickets', score: 8, why: 'Default <b>provider</b> set' }, { metric: 'Input and errors', score: 6, why: 'No crash.' }, { metric: 'Tests', score: 2, why: 'None.' }] };
  const h = T.qualityHTML(qa);
  assert.match(h, /^<span class="sc-h">Out of 10<\/span><ul class="scs">/);
  assert.match(h, /<button type="button" class="score" data-b="on" aria-expanded="false" aria-label="Matches the tickets, 8 out of 10" data-metric="Matches the tickets" data-why="Default &lt;b&gt;provider&lt;\/b&gt; set\."><b class="sn">8<\/b>/, 'the number itself, so color is never the only sign');
  assert.equal(T.creditWord(panel({ quality: qa })), 'Ticket notes and scores by Sonnet.', 'said once, at the foot of the panel');
  assert.equal(T.creditWord(panel({ quality: null })), '');
  assert.match(h, /<span class="gl">Tickets<\/span>/);
  assert.match(h, /data-b="watch"[^>]*data-metric="Input and errors"[\s\S]*?<span class="gl">Errors<\/span>/);
  assert.match(h, /data-b="off"[^>]*data-metric="Tests"/);
  assert.match(h, /<p class="why1" aria-live="polite"><\/p>/);
  assert.deepEqual(['Matches the tickets', 'Input and errors', 'Tests', 'Security', 'Readability'].map(T.shortOf), ['Tickets', 'Errors', 'Tests', 'Security', 'Readable']);
  assert.match(T.qualityHTML(null), /role="status">Scored after 2 PM Friday, once Codex fixes are in\./);
  assert.doesNotMatch(T.blockHTML(panel({ quality: qa }), 2), /qa-p|major problems/i, 'no problem list: draft 8 has none');
});

test('AC-FPR-CX: Codex counts open their findings, each jumps to its line; empty states in plain words', () => {
  const h = T.codexHTML(cx());
  assert.match(h, /^<div class="cx-h"><button type="button" class="cx-b" data-cx-open aria-expanded="false" aria-controls="fp-fnd"><svg[^]*?<\/svg><span>Final Codex<\/span><span class="tk-c" data-bad>1 major, 1 minor<\/span><\/button>[^]*?<\/div><ul class="fnd" id="fp-fnd" hidden><li data-s="major"><p><b class="fs">Major<\/b> Reads &lt;all&gt; into memory<\/p><div class="fnd-at"><button type="button" class="linkish" data-fp-jump="src\/intake\/form\.py" data-line="40">form\.py 40<\/button><\/div><\/li><li data-s="minor"><p><b class="fs">Minor<\/b> General note<\/p><\/li><\/ul>$/, 'one line with the counts, and every finding under it');
  assert.match(T.codexHTML(cx(), null, () => false), /<div class="fnd-at"><span>form\.py 40<\/span><\/div>/, 'a file that doesn’t open here is named, with no button to nowhere');
  assert.match(T.codexHTML(cx({ counts: { major: 0, minor: 0, unrated: 0 }, findings: [] })), /Final Codex<\/h3><span class="tk-c">no findings<\/span>/);
  assert.doesNotMatch(h, /without a priority/, 'a zero count is left out');
  assert.match(T.codexHTML(cx({ counts: { major: 0, minor: 0, unrated: 2 }, findings: [] })), /Final Codex<\/h3><span class="tk-c">2 without a priority<\/span>/);
  assert.match(h, /<a class="gh" href="https:\/\/github\.com\/fde-program\/ada-fork\/pull\/7#pullrequestreview-501" target="_blank" rel="noopener" aria-label="Open Codex’s review on GitHub"/);
  assert.doesNotMatch(T.codexHTML(cx({ url: 'https://evil.example/x' })), /evil/, 'only fde-program PR links');
  assert.match(T.codexHTML(null), /Shows here once their fork can be read\./);
  assert.match(T.codexHTML({ error: 'rate_limited' }), /Couldn’t read Codex’s review just now\./);
  for (const x of [null, { error: 'rate_limited' }]) assert.doesNotMatch(T.codexHTML(x), /No final Codex|no findings/, 'a read that failed is never “none”');
  assert.match(T.codexHTML({ status: 'not_reviewed' }), /No final Codex review yet<\/h3>/);
  assert.match(T.codexHTML({ status: 'limited' }), /No final Codex review yet<\/h3><\/div><p class="dk-muted">Codex hit its limit on this pull request\.<\/p>/);
});

test('AC-FPR-CK: after the Sonnet run each Codex finding shows a green check, yellow dash or red X with its word; before it, neither', () => {
  const before = T.codexHTML(cx(), null);
  assert.doesNotMatch(before, /class="ck"/, 'no mark before the Sonnet pass');
  assert.match(before, /<li data-s="major"><p><b class="fs">Major<\/b> Reads &lt;all&gt; into memory<\/p>/);
  const checks = [
    { severity: 'minor', path: null, line: null, text: 'General note', status: 'mitigated', why: 'Now only logs <b>it</b>.' },
    { severity: 'major', path: 'src/intake/form.py', line: 40, text: 'Reads <all> into memory', status: 'addressed', why: 'Streams the file now.' },
  ];
  const h = T.codexHTML(cx(), checks);
  assert.match(h, /<li data-s="major">[^]*?<span class="ck-w"><span class="ck" data-ck="addressed"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 8\.5l3\.2 3L13 4\.5"\/><\/svg><\/span><span>Addressed: Streams the file now\.<\/span><\/span>/, 'the check and its word and reason, all on the page');
  assert.match(h, /<li data-s="minor">[^]*?<span class="ck" data-ck="mitigated"><svg[^]*?<\/svg><\/span><span>Mitigated: Now only logs &lt;b&gt;it&lt;\/b&gt;\.<\/span>/, 'matched by sentence when there is no file or line; reason escaped');
  assert.match(h, /<span class="tk-c">1 major fixed, 1 minor partly fixed<\/span>/, 'the line says what became of them, and is not red once the major one is fixed');
  const f = (n, severity) => ({ severity, path: 'a.py', line: n, text: 'Finding ' + n }), k = (n, status) => ({ severity: 'major', path: 'a.py', line: n, status });
  const many = (checks) => /class="tk-c"( data-bad)?>([^<]+)</.exec(T.codexHTML(cx({ counts: { major: 3, minor: 0, unrated: 0 }, findings: [1, 2, 3].map((n) => f(n, 'major')) }), checks)).slice(1);
  assert.deepEqual(many([k(1, 'addressed'), k(2, 'untouched'), k(3, 'mitigated')]), [' data-bad', '1 of 3 major fixed']);
  assert.deepEqual(many([1, 2, 3].map((n) => k(n, 'untouched'))), [' data-bad', '3 major not fixed']);
  assert.deepEqual(many([k(1, 'addressed')]), [' data-bad', '3 major'], 'one that was not checked: no word on what became of them');
  const x = T.codexHTML(cx(), [{ severity: 'major', path: 'src/intake/form.py', line: 40, text: 'Reads <all> into memory', status: 'untouched', why: '' }]);
  assert.match(x, /data-ck="untouched"><svg[^>]*><path d="M4 4l8 8M12 4l-8 8"\/><\/svg><\/span><span>Untouched<\/span>/);
  assert.match(x, /<li data-s="minor"><p><b class="fs">Minor<\/b> General note<\/p><\/li>/, 'a finding Sonnet did not rate has no mark');
  assert.doesNotMatch(T.codexHTML(cx(), [{ severity: 'major', path: 'src/intake/form.py', line: 40, status: 'fixed' }]), /class="ck"/, 'unknown status shows nothing');
  const css = read('assets/css/trainer-desk.css');
  assert.match(css, /\.fp8 \.ck\[data-ck="addressed"\] \{ color: var\(--healthy\); \}/);
  assert.match(css, /\.fp8 \.ck\[data-ck="mitigated"\] \{ color: var\(--degraded\); \}/);
  assert.match(css, /\.fp8 \.ck\[data-ck="untouched"\] \{ color: var\(--fault\); \}/);
  const checked = T.blockHTML(panel({ codex: cx(), codexChecks: checks }), 2);
  assert.match(checked, /data-ck="addressed"/, 'the panel passes the checks in');
  assert.match(read('assets/js/trainer-final-pr.js'), /codexHTML\(d\.codex, d\.codexChecks, v\.here\)/, 'and again when that part is drawn again');
});

test('AC-FPR-RUN: the form shows whatever the review state while the pull request is open (Charles, Dec 23), with one line on where it stands', () => {
  const asked = '2026-12-11T18:00:00Z';
  const at = (over, d) => { const x = T.stageOf(Object.assign(panel(Object.assign({ codex: cx(over) }, d)))); return [x.at, x.done, x.final]; };
  assert.deepEqual(at({}), ['first', false, false]);
  assert.deepEqual(at({ changesRequestedAt: asked }), ['wait', false, false]);
  assert.deepEqual(at({ changesRequestedAt: asked, headAt: '2026-12-11T19:30:00Z' }), ['final', false, true]);
  assert.deepEqual(at({ approvedAt: asked }), ['approved', false, false]);
  assert.deepEqual(at({ changesRequestedAt: asked, approvedAt: '2026-12-11T17:00:00Z' }), ['wait', false, false], 'an approval older than the latest change request doesn’t count');
  assert.deepEqual(at({ changesRequestedAt: asked, approvedAt: '2026-12-12T09:00:00Z' }), ['approved', false, false], 'approved after the changes');
  const st = () => ({ comments: [], body: '', event: 'COMMENT' });
  const gh = (over, s) => { const d = panel({ codex: cx(over) }); return T.reviewHTML(d, Object.assign(st(), s), 'Ada', T.stageOf(d)); };
  const all = [gh({}), gh({ changesRequestedAt: asked }), gh({ changesRequestedAt: asked, headAt: '2026-12-11T19:30:00Z' }), gh({ approvedAt: asked })];
  const top = '^<div class="rv-lines"><div data-rv-stand>';
  all.forEach((h) => assert.match(h, /data-rv-send="COMMENT"[^]*data-rv-send="REQUEST_CHANGES"[^]*data-rv-send="APPROVE"/, 'all three can be sent'));
  assert.match(all[1], new RegExp(top + '<p class="need"><b>Waiting on Ada’s update\\.</b> You requested changes, and Ada hasn’t pushed since\\.</p>'));
  assert.match(all[2], new RegExp(top + '<p class="need"><b>Approval needed\\.</b> Ada pushed their update on [^<]+\\. This is the final round\\.</p>'));
  const final = panel({ codex: cx({ changesRequestedAt: asked, headAt: '2026-12-11T19:30:00Z' }) });
  assert.match(T.armedOf(final, st(), T.stageOf(final), 'REQUEST_CHANGES', 0), / It would add a third round\.$/);
  assert.doesNotMatch(T.armedOf(final, st(), T.stageOf(final), 'APPROVE', 0) + T.armedOf(panel(), st(), T.stageOf(panel()), 'REQUEST_CHANGES', 0), /third round/, 'said only when it is true');
  assert.match(all[3], new RegExp(top + '<p class="need"><b data-ok>Approved [^<]+, not merged yet\\.</b></p>'));
  // Nothing left to write: the form folds behind one button. Approved: merging is what's left, so it is the solid one.
  const fold = (h) => /<div class="rv-fold"( hidden)?>[^]*?<div class="rv-form"( hidden)?>/.exec(h).slice(1).map((x) => !x);
  assert.deepEqual(all.map(fold), [[false, true], [true, false], [false, true], [true, false]]);
  assert.match(all[3], /data-rv-more>Write another comment<\/button><a class="btn go" href="https:\/\/github\.com\/fde-program\/ada-fork\/pull\/7" target="_blank" rel="noopener" data-merge>Merge on GitHub<\/a>/);
  all.slice(0, 3).forEach((h) => assert.doesNotMatch(h, /data-merge/, 'no merge before an approval'));
  assert.deepEqual(fold(gh({ approvedAt: asked }, { body: 'One more thing' })), [false, true], 'words waiting are never folded away');
  assert.match(gh({ approvedAt: asked, headAt: '2026-12-11T19:30:00Z' }), /not merged yet\.<\/b> Ada pushed again on [^<]+, after you approved\.<\/p>/);
  assert.match(gh({}, { approvedAt: asked }), new RegExp(top + '<p class="need"><b data-ok>Approved '), 'an approval just posted here shows before GitHub is read again');
  assert.match(gh({ approvedAt: asked }, { asked: true }), new RegExp(top + '<p class="need"><b>Waiting on Ada’s update\\.'), 'changes just asked for beat an older approval');
  const ok = { done: false, approvedAt: asked };
  assert.match(T.mergeHTML(panel(), st(), ok), /Merge on GitHub/);
  assert.equal(T.mergeHTML(panel({ pr: Object.assign(panel().pr, { url: 'javascript:alert(1)' }) }), st(), ok), '', 'only a pull request in fde-program');
});

test('AC-FPR-TABS: Tickets, Files and Questions are three tabs with their counts, and the review is always in reach (Charles, Dec 30)', () => {
  const st = (over) => Object.assign({ comments: [], body: '', event: 'COMMENT' }, over);
  const one = { path: 'src/a.py', key: 'RIGHT:4', side: 'RIGHT', line: 4, body: 'Why?' };
  const html = (d, s) => T.reviewHTML(d, s, 'Ada', T.stageOf(d));
  const tabs = (h) => [...h.matchAll(/<button type="button" role="tab" id="fp-tb-(\w)" data-rv-tab="\1" aria-controls="fp-tp-\1" aria-selected="(\w+)"( tabindex="-1")?>(\w+) <span class="num rv-c" data-rv-n="\1">(\d*)<\/span>/g)].map((m) => [m[4], m[5], m[2] === 'true', !m[3]]);
  // Any week: Week 2 seen in Week 3 used to lose the form.
  for (const d of [panel(), panel({ week: 2, cur: 3 })]) {
    assert.deepEqual(tabs(T.blockHTML(d, 3)), [['Tickets', '2', true, true], ['Files', '3', false, false], ['Questions', '1', false, false]]);
    assert.match(html(d, st()), /data-rv-send="APPROVE"/);
  }
  const q = T.blockHTML(panel(), 2, null, 'q');
  assert.deepEqual(tabs(q).map((t) => t[2]), [false, false, true], 'the tab the trainer picked');
  for (const k of ['t', 'f']) assert.match(q, new RegExp('id="fp-tp-' + k + '" aria-labelledby="fp-tb-' + k + '" class="rv-p" hidden>'));
  assert.match(panelOf(q, 'q'), /^<div id="fp-q"><ul class="mq">/);
  assert.deepEqual(tabs(T.blockHTML(panel({ tickets: [] }), 2)).map((t) => [t[0], t[2]]), [['Tickets', false], ['Files', true], ['Questions', false]], 'no tickets yet: it opens on the files');
  // Added comments that never reached GitHub are counted in the review bar.
  const w = html(panel(), st({ comments: [one, Object.assign({}, one, { line: 5, key: 'RIGHT:5' })] }));
  assert.match(w, /data-lc-list aria-expanded="false" aria-controls="fp-lcs">2 line comments not on GitHub yet<\/button>/);
  assert.match(html(panel(), st({ comments: [one] })), />1 line comment not on GitHub yet<\/button>/);
  // Merged: no review to write, unless comments written here were never posted.
  const merged = panel({ pr: Object.assign(panel().pr, { state: 'merged', mergedAt: '2026-12-12T15:00:00Z' }) });
  assert.equal(html(merged, st()), '');
  assert.match(T.blockHTML(merged, 2), /dev into main\. Merged [^<]+\./, 'the top line says when it was merged');
  const left = html(merged, st({ comments: [one] }));
  assert.match(left, /data-rv-send="COMMENT"/);
  assert.doesNotMatch(left, /data-merge|data-rv-send="(APPROVE|REQUEST_CHANGES)"/);
  assert.match(T.blockHTML(panel({ pr: Object.assign(panel().pr, { state: 'closed' }) }), 2), /dev into main\. Closed, not merged\./);
});

test('AC-FPR-KEEP: a review being written survives a refresh, and is cleared once posted (Charles, Dec 23)', () => {
  const store = new Map(), had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
  try {
    const refresh = () => { T.S.drafts = {}; };
    const box = { querySelectorAll: () => [] }, sha = 'a'.repeat(40);
    const d = panel({ sha, suggested: { writtenAt: 't1', items: [sug(), sug({ id: 'c2', line: 70, body: 'Second one is long enough to show.' })] } });
    const open = (s) => T.makeReview({ createElement: () => ({}) }, T.draftFor('keep', 3, s || sha), box, d);
    let rv = open();
    rv.approve('t1|c1');
    rv.st.body = 'Good work'; rv.st.event = 'REQUEST_CHANGES'; T.saveDraft(rv.st);
    refresh();
    rv = open();
    assert.deepEqual(rv.st.comments.map((c) => [c.path, c.line, c.from]), [['src/intake/form.py', 64, 't1|c1']]);
    assert.deepEqual([rv.st.body, rv.st.event, rv.st.stale], ['Good work', 'REQUEST_CHANGES', false]);
    assert.deepEqual(rv.pending().map((x) => x.id), ['t1|c2'], 'the approved one isn’t offered twice');
    refresh();
    assert.equal(T.draftFor('keep', 3, 'b'.repeat(40)).stale, true, 'they pushed: kept, and it says so');
    assert.equal(T.draftFor('other', 3, sha).comments.length, 0, 'another learner has their own');
    assert.equal(T.draftFor('keep', 2, sha).comments.length, 0, 'so does another week');
    refresh();
    rv = open(); rv.clear();
    refresh();
    rv = open();
    assert.deepEqual([rv.st.comments, rv.st.body, rv.pending()], [[], '', []], 'posted: nothing left to send twice');
    assert.deepEqual([rv.st.sg['t1|c1'], rv.st.sg['t1|c2']], ['done', 'no'], 'the one left out can be shown again');
    for (const bad of ['{', '[]', '{"comments":[{"path":1}]}', '{"comments":[{"path":"a","body":"b","key":"x\\"onx","line":1}],"event":"MERGE"}']) {
      store.set('fde_fp_draft:bad:1', bad);
      refresh();
      const st = T.draftFor('bad', 1, sha);
      assert.deepEqual([st.comments, st.event], [[], 'COMMENT'], 'a broken save is an empty review');
    }
  } finally { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; T.S.drafts = {}; }
  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /row\("cmt", c\.key, pic\("say"\) \+ "Not on GitHub yet", c\.body\)/, 'said on each comment in the code');
  assert.match(js, /s\.pr = d\.pr\.number; s\.sha = d\.sha;/, 'the backend posts only to what’s on screen');
  assert.ok(T.RV_FAIL.pr_moved);
  assert.equal(T.reviewFail({ status: 422, data: { error: 'github_rejected', why: 'Line is not in the diff' } }).text, 'GitHub turned it down: Line is not in the diff Nothing was sent, and your comments are kept.', 'GitHub’s own reason shows');
});

test('AC-FPR-LINK: a file’s GitHub link opens it on the pull request’s Files changed tab (Charles, Dec 23)', () => {
  const url = 'https://github.com/fde-program/ada-fork/pull/7/files#diff-' + 'a1'.repeat(32) + 'R5';
  const row = (over) => { const f = file('src/a.py', over); return T.ghIcon(f.url, f.path, f.prUrl); };
  assert.match(read('assets/js/trainer-final-pr.js'), /gh\.className = "fv-gh"; gh\.innerHTML = ghIcon\(f\.url, f\.path, f\.prUrl\);/, 'the open file’s own link is the same one');
  assert.ok(row({ prUrl: url }).includes('<a class="gh" href="' + url + '" target="_blank" rel="noopener" aria-label="Open a.py in the pull request on GitHub" title="Open in the pull request">'));
  assert.match(row({}), /href="https:\/\/github\.com\/fde-program\/ada-fork\/blob\//, 'the commit link until the backend sends it');
  assert.match(row({ prUrl: 'https://evil.example/pull/7/files#diff-' + 'a1'.repeat(32) }), /\/blob\//);
});

test('AC-FPR-DEV: a pull request into dev shows in the same view, marked as needing no review, with nothing to post (Charles, Dec 10)', () => {
  const dev = panel({ view: 'dev', pr: null, files: { lookFirst: [f1], also: [], skipped: [], total: 1 }, devPr: { number: 10, title: 'Intake <form>', state: 'merged' }, devPrs: [{ number: 9, state: 'merged' }, { number: 10, state: 'merged' }], quality: null, questions: null, run: null, codex: { status: 'none' } });
  const h = T.blockHTML(dev, 1);
  assert.match(h, /data-fp-dev/);
  assert.match(h, /<b class="rv-n">#10<\/b> <b>Intake &lt;form&gt;<\/b><\/p><p class="dk-muted fp-sub">Into dev\. Merged\.<\/p>/, 'the title is escaped');
  assert.match(h, /<b>Into dev, not main, so it needs no review\.<\/b> Their pull request into main is due Friday at 12:00 PM\./);
  assert.match(h, /<h4 data-g="none">Their tickets<\/h4>/, 'the same list');
  assert.match(h, /No final Codex review yet<\/h3>/);
  assert.equal(/id="fp-rv"|data-rv-send|class="fp-qa"|data-cxc/.test(h), false, 'no review bar, scores or Codex ask on a PR into dev');
  assert.match(h, /Scores, your review and the Monday questions are for the pull request into main\./);
  // The switcher lists the PR into main first, then the PRs into dev, newest first.
  const both = T.blockHTML(panel({ view: 'dev', devPr: { number: 10, state: 'open' }, devPrs: [{ number: 9, state: 'merged' }, { number: 10, state: 'open' }] }), 1);
  assert.match(both, /<select data-fp-pr><option value="7">#7 into main<\/option><option value="10" selected>#10 into dev, open<\/option><option value="9">#9 into dev, merged<\/option><\/select>/);
  assert.match(both, /Their pull request into main is #7\./);
  // With one pull request there is nothing to switch.
  assert.equal(T.blockHTML(panel({ devPrs: [] }), 1).includes('data-fp-pr'), false);
  // The desk asks the backend for that PR and its files, and never makes a review or asks Sonnet for it.
  const src = read('assets/js/trainer-final-pr.js');
  assert.match(src, /v\.dev \? "&pr=" \+ encodeURIComponent\(d\.devPr\.number\)/);
  assert.match(src, /var rv = !dev && /);
  assert.match(src, /if \(!dev && d\.sha && !d\.questions/);
});

test('AC-FPR-HELD: before 2 PM or while waiting on a fix the desk calls nothing, and a 409 reads in plain words', () => {
  const src = read('assets/js/trainer-final-pr.js');
  assert.match(src, /if \(!dev && d\.sha && !d\.questions && \(!d\.run \|\| d\.run\.open\)\) \{\n\s*if \(hiddenBox\(box\)\) box\._fpAsk = function \(\) \{ ask\(box, l, api, d, q, false\); \};\n\s*else ask\(box, l, api, d, q, false\);/);
  assert.match(T.mondayHTML(panel({ questions: null }), false), /Written with the scores once Claude Sonnet runs\./);
  assert.match(T.mondayHTML(panel({ questions: null }), true), /role="status">Writing questions from the changed code…/);
  assert.match(T.HELD.before_cutoff('2026-12-11T19:00:00Z'), /^Scored after 2 PM Friday \([^)]+\), once Codex fixes are in\.$/);
  assert.match(T.HELD.waiting_on_fix(), /waits for their fix commit/);
  assert.match(T.HELD.no_changes_requested(), /request changes/);
  assert.match(T.HELD.rounds_used(), /Both rounds/);
  assert.match(src, /res\.status === 409 && HELD\[e\]/);
});

test('AC-FPR-PICK: Mark reviewed saves per learner, week and commit, and moves to the next file', () => {
  assert.doesNotMatch(T.blockHTML(panel(), 1), /Reviewed/, 'nothing is marked until it is');
  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /function seenKey\(/);
  assert.match(js, /localStorage/);
  assert.match(js, / of " \+ [^;]+ reviewed"/, 'the count beside Mark reviewed');
  assert.match(js, /v\.open\(next, ticketOf\(next\)\)/, 'opens the next file to read');
  const lost = T.navHTML(panel({ files: { review: [file('x.py', { tickets: [9] })], also: [], skipped: [], total: 1 } }), { comments: [], sg: {} });
  const x9 = panel({ files: { review: [file('x.py', { tickets: [9] })], also: [], skipped: [], total: 1 } });
  assert.match(T.filesHTML(x9, { comments: [] }), /class="tk fl vw" data-path="x\.py" title="x\.py"><span class="tk-t">x\.py<\/span><span class="tk-c num"><span class="a">/, 'a file on a ticket the week doesn’t have is still reachable, with no ticket tag');
  assert.doesNotMatch(lost, /data-tk="9"/);
});

test('AC-FPR-SRC: scores show the change since round 1, and each Monday question shows its source', () => {
  const qa = { scores: [{ metric: 'Readability', score: 8, why: 'Clear' }, { metric: 'Tests', score: 4, why: 'Few' }, { metric: 'Security', score: 6, why: 'ok' }] };
  const r1 = { scores: [{ metric: 'Readability', score: 5 }, { metric: 'Tests', score: 6 }, { metric: 'Security', score: 6 }] };
  const h = T.qualityHTML(qa, null, r1);
  assert.match(h, /<span class="sc-h">Out of 10, with the change since round 1<\/span>/);
  assert.match(h, /data-why="Clear\. Was 5 in round 1\."[\s\S]*?<span class="gd">\+3<\/span>/);
  assert.match(h, /data-why="Few\. Was 6 in round 1\."[\s\S]*?<span class="gd" data-down>−2<\/span>/);
  assert.match(h, /data-why="ok\. Same as round 1\."><b class="sn">6<\/b>/);
  assert.doesNotMatch(T.qualityHTML(qa), /round 1|class="gd"/);
  assert.match(T.blockHTML(panel({ quality: qa, run: Object.assign(panel().run, { briefOnEarlierCommit: true }) }), 2), /<p class="sc-n">Scored on an earlier commit\.<\/p>/);
  const d = panel({ codex: cx() });
  assert.equal(T.srcHTML({ kind: 'file', ref: 'src/intake/form.py', line: 40 }, d), '<button type="button" class="linkish" data-fp-jump="src/intake/form.py" data-line="40">form.py 40</button>');
  assert.equal(T.srcHTML({ kind: 'ticket', ref: '1' }, d), 'ticket 1, Validate &lt;policy&gt; number');
  assert.match(T.srcHTML({ kind: 'codex', ref: '1' }, d), /data-fp-jump="src\/intake\/form\.py" data-line="40"/);
  assert.equal(T.srcHTML({ kind: 'score', ref: 'Tests' }, panel({ quality: qa, qualityRound1: r1 })), 'Tests score, 6 then 4');
  const mon = T.mondayHTML(d, false, '');
  assert.match(mon, /^<ul class="mq"><li><button type="button" class="mq-b" data-mq aria-expanded="false" aria-controls="fp-mq-0"><span class="tk-id">T1<\/span><span>Why &lt;validate&gt; on the server\?<\/span><\/button><div class="mq-w" id="fp-mq-0" hidden><p>It moved &lt;x&gt;<\/p><p>Open <button type="button" class="linkish" data-fp-jump="src\/intake\/form\.py" data-line="40">form\.py 40<\/button><\/p><\/div><\/li><\/ul>$/, 'its ticket beside it, the reason and the source one press away');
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
  assert.match(js, /sx\.className = "cc-" \+ x\.c; sx\.textContent = x\.t;/, 'colored parts are text');
  // The one list of code colors is next/shell.css, shared with the lessons.
  const list = read('next/shell.css');
  assert.match(list, /--code-b0: #0431fa; --code-b1: #2b832b; --code-b2: #7b3814;/, 'VS Code Light+ bracket colors, the green darkened to read on white');
  assert.match(list, /--code-kw: #569cd6;/, 'Dark+ colors in dark mode');
  assert.doesNotMatch(read('assets/css/trainer-desk.css') + js, /--sx-|"sx-/, 'the desk keeps no list of its own');
});

test('AC-FPR-FULL: Client work grows the learner dialog to most of the page, and the code area with it', () => {
  const css = read('next/trainer.css');
  // One fixed frame for every tab (Charles, Dec 10: "make sure the modal doesn't jump around so much"): same size on every tab, the panel scrolls inside.
  assert.match(css, /\.dk-dlg\.dk-full \{ width: min\(1600px, calc\(100vw - 48px\)\); height: calc\(100dvh - 48px\)/);
  assert.match(css, /\.dk-dlg\.dk-full \.ld > \[role="tabpanel"\] \{ flex: 1 1 auto; min-height: 0; overflow-y: auto;/);
  assert.doesNotMatch(css, /\.dk-dlg\.dk-full\.dk-pr \{/, 'Client work no longer resizes the dialog');
  assert.match(css, /\.dk-dlg\.dk-pr \.fv-code \{ font-size: 13\.5px; line-height: 1\.55; \}/, 'the code area grows with the file; its card scrolls, not the code');
  assert.match(read('assets/js/trainer-desk.js'), /d\.classList\.toggle\("dk-pr", k === "work"\)/);
});


test('AC-FPR-LOAD: Client work loads in the background with a loading frame, and the model write waits until the tab is shown (Charles, Dec 10)', () => {
  const lh = T.loadingHTML();
  assert.match(lh, /^<div class="ld-blk fp fp8 fp-load" aria-busy="true"><div class="rv-top"><p class="dk-muted fp-sub" role="status">Loading their pull request…<\/p><\/div><div class="rv-cols"><div class="rv-list">[^]*<div class="rv-file">[^]*<div class="rv-bar">/, 'the same four parts it will have');
  assert.equal(T.hiddenBox({ nodeType: 1, hidden: false, parentNode: { nodeType: 1, hidden: true, parentNode: null } }), true, 'inside a hidden tab');
  assert.equal(T.hiddenBox({ nodeType: 1, hidden: false, parentNode: { nodeType: 1, hidden: false, parentNode: { nodeType: 9 } } }), false);
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /if \(!finalLoaded\) loadFinal\(\);/, 'mounted when the learner opens');
  assert.match(desk, /root\.FDETrainerFinalPR\.shown\(d\.querySelector\("#dk-final"\)\)/, 'a waiting write runs when Client work shows');
  const src = read('assets/js/trainer-final-pr.js');
  assert.match(src, /if \(!again && !had\) box\.innerHTML = loadingHTML\(weeksHTML\(wk, cur\)\);\n\s*box\._fpAsk = null;/, 'the loading frame keeps the week switch on top');
  const css = read('assets/css/trainer-desk.css');
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce) { .fp8 .sk { animation: none; } }'));
});

test('AC-FPR-COUNT: the files under a ticket are counted and listed; a week with no tickets lists its files; no file button row (Charles, Dec 9)', () => {
  const three = { review: [file('src/a.py', { tickets: [1] }), file('src/b.py', { tickets: [1] }), file('tests/c.py')], also: [], skipped: [], total: 3 };
  const many = T.navHTML(panel({ files: three }), { comments: [], sg: {} }, { n: 1, path: 'src/b.py' }), tree = T.filesHTML(panel({ files: three }), { comments: [], sg: {} }, { n: 1, path: 'src/b.py' }, { src: true });
  assert.match(many, /data-tk="1"[^]*?<span class="tk-c">2 files<\/span>/);
  const head = T.headHTML(panel({ files: three }), { n: 1, path: 'src/b.py' });
  assert.match(head, /^<p><span class="tk-id">T1<\/span> <b>Validate &lt;policy&gt; number<\/b> <span class="dk-muted">Week 1: intake form\.<\/span><\/p><div class="rv-chips" role="group" aria-label="Files in T1"><button type="button" data-chip="src\/a\.py" title="src\/a\.py" aria-pressed="false">a\.py<\/button><button type="button" data-chip="src\/b\.py" title="src\/b\.py" aria-pressed="true">b\.py<\/button><\/div>$/, 'the ticket in full, the file’s note, and a button for each of its files');
  assert.match(T.headHTML(panel({ files: { review: [file('src/a.py', { tickets: [1, 2] })] } }), { n: 1, path: 'src/a.py' }), /a\.py is also part of T2\./);
  assert.match(tree, /data-fd="src" aria-expanded="true"[^]*data-path="src\/b\.py"[^>]*aria-current="true"[^]*data-fd="tests" aria-expanded="false" aria-controls="fp-fd-1">[^]*<ul class="tks" id="fp-fd-1" hidden><li><button type="button" class="tk fl vw" data-path="tests\/c\.py"/, 'by folder, and only the open one shows its files');
  assert.match(many, /data-tk="2" data-path=""[^]*?<span class="tk-c">No files<\/span>/, 'a ticket with no file says so');
  assert.doesNotMatch(many, /fp-strip|fp-chip/, 'the file button row is gone');
  const one = T.blockHTML(panel({ tickets: [], files: { review: [file('src/a.py')], also: [], skipped: [], total: 1 } }), 2);
  assert.match(one, /No ticket signed off for this week yet\. What they changed is under Files\./);
  assert.equal(T.stripHTML, undefined);
  const picked = T.blockHTML(panel({ files: { review: [file('src/a.py'), file('src/b.py')], also: [file('README.md')], skipped: [file('x.lock')], total: 9 } }), 2);
  assert.match(picked, /Sonnet picked 2 of the 9 files\. The other 7 are gray\./, 'never counts only the picks as all the changed files');
  const css = read('assets/css/trainer-desk.css');
  assert.doesNotMatch(css, /fp-strip|fp-chip/);
});

test('AC-FPR-SCROLL: the code has no scroll box inside its card and opens long files on their edits (Charles, Dec 10)', () => {
  const css = read('assets/css/trainer-desk.css') + read('next/trainer.css');
  const rules = css.split('}').filter((r) => /\.fv-code\s*\{/.test(r));
  assert.ok(rules.length >= 2);
  for (const r of rules) {
    assert.doesNotMatch(r, /max-height/, 'no height cap, so the wheel scrolls the page: ' + r.trim());
    assert.doesNotMatch(r, /overscroll-behavior/, 'nothing stops the wheel passing to the page');
  }
  const js = read('assets/js/trainer-final-pr.js');
  assert.doesNotMatch(js, /moreEl|RUN_LONG|more-run/, 'no "Show more lines" button for long runs');
  assert.match(js, /function pick\(v\) \{ view = v; draw\(\); showEdits\(\); \}/, 'switching Whole file on or off brings the edits into view');
  assert.match(js, /"Only the changed parts can be shown for this file\." : "";\n\s+draw\(\); showEdits\(\);/, 'opening a file brings its first edit into view');
  assert.match(js, /code\.querySelector\('\.ln\[data-k="add"\], \.ln\[data-k="del"\]'\)/, 'the first added or removed line');
  assert.match(js, /if \(r\.height && \(r\.top < c\.top \|\| r\.bottom > c\.bottom - 40\)\) card\.scrollTop \+=/, 'only when it is out of the card’s view, never while the tab is hidden, and never by moving the page');
});

test('AC-FPR-CXS: the trainer can start the final Codex review, with "Also score right away" off by default (Charles, Dec 18)', () => {
  const d = panel();
  const ok = { ok: true, configured: true, week: 1, reason: null, finalUsed: false, final: null, pulls: [{ number: 7 }] };
  assert.deepEqual(T.startState(ok, d, 'Ada'), { canStart: true });
  const h = T.startHTML({ canStart: true });
  assert.equal(h, '<p class="dk-muted">They can ask, or you can. It’s their one for the week.</p><button type="button" class="btn btn-sm" data-cx-go aria-label="Ask for the final Codex review">Ask for it</button>');
  // The switch is in the confirm, unchecked, and only while nothing is scored yet.
  const conf = T.startConfirm(panel({ questions: null, quality: null }), 'Ada');
  assert.match(conf, /This uses up Ada’s one final review this week\. Scoring waits for 2 PM Friday and Codex fixes, as usual\.<\/p><label class="owner-sw"><input type="checkbox" role="switch" data-cx-now> Also score right away<\/label><p class="dk-muted" data-cx-early hidden>Scoring starts now too and uses round 1 of 2/);
  assert.doesNotMatch(conf, /checked/);
  assert.doesNotMatch(T.startConfirm(panel({ questions: { items: [] } }), 'Ada'), /data-cx-now/);
  // Nothing to press: another week, no token, fork not readable, or the PR isn't the open one into main.
  assert.equal(T.startState(Object.assign({}, ok, { week: 2 }), d, 'Ada'), null);
  assert.equal(T.startState(Object.assign({}, ok, { configured: false }), d, 'Ada'), null);
  assert.equal(T.startState(Object.assign({}, ok, { reason: 'not_read' }), d, 'Ada'), null);
  assert.equal(T.startState(Object.assign({}, ok, { pulls: [] }), d, 'Ada'), null);
  assert.equal(T.startState(ok, panel({ pr: Object.assign({}, d.pr, { state: 'merged' }) }), 'Ada'), null);
  // Used: who asked, no button.
  const used = (byTrainer) => T.startState(Object.assign({}, ok, { finalUsed: true, final: { pr: 7, at: '2026-12-18T15:30:00Z', byTrainer } }), d, 'Ada');
  assert.match(used(true).used, /^Asked from the desk on .+, on #7\.$/);
  assert.match(used(false).used, /^Ada asked on .+, on #7\.$/);
  assert.match(T.startHTML(used(true)), /^<p class="dk-muted">Codex final review: Asked from the desk/);
  assert.equal(T.CX_FAIL.final_used('Ada'), 'Ada already used this week’s final review.');
  assert.match(T.HELD.early_not_allowed(), /already ran this week/);
  // The early-score mark shows under the scores.
  assert.match(T.qualityHTML({ early: true, scores: [{ metric: 'Tests', score: 6, why: 'x' }] }, ''), /Scored early, before any Codex fixes\./);
  assert.doesNotMatch(T.qualityHTML({ scores: [{ metric: 'Tests', score: 6, why: 'x' }] }, ''), /Scored early/);
  const src = read('assets/js/trainer-final-pr.js');
  assert.match(src, /"&now=1"/);
});

test('AC-FPR-NOW: Score this PR starts round 1 on its own while scoring waits on 2 PM or a fix, after a confirm (Charles, Dec 18)', async () => {
  const wait = (waitingOn, over) => panel(Object.assign({ questions: null, quality: null, run: { round: 1, roundsUsed: 0, open: false, waitingOn } }, over || {}));
  // Shown only where the backend allows ?now=1: waiting on the cutoff or a fix, nothing scored yet.
  assert.equal(T.canScoreNow(wait('cutoff')), true);
  assert.equal(T.canScoreNow(wait('fix')), true);
  assert.equal(T.canScoreNow(panel()), false, 'run already open: the normal run writes it');
  assert.equal(T.canScoreNow(wait('changes_requested')), false);
  assert.equal(T.canScoreNow(wait('rounds_used')), false);
  assert.equal(T.canScoreNow(wait('cutoff', { run: { open: false, waitingOn: 'cutoff', roundsUsed: 1 } })), false, 'a round already ran');
  assert.equal(T.canScoreNow(wait('cutoff', { quality: { scores: [{ metric: 'Tests', score: 6 }] } })), false, 'already scored');
  assert.equal(T.canScoreNow(wait('cutoff', { sha: null })), false);
  assert.equal(T.canScoreNow(wait('cutoff', { pr: { state: 'missing' } })), false);
  assert.equal(T.canScoreNow(wait('cutoff', { view: 'dev', devPr: { number: 3, state: 'open' } })), false, 'never on a PR into dev');
  // Where it sits: under the code quality note, inside the scores section that a scoring run redraws.
  const h = T.blockHTML(wait('cutoff'), 1);
  assert.match(h, /<section class="fp-qa" aria-label="Scores"><div class="sc-none"><b>Not scored yet<\/b>[^]*?Scored after 2 PM Friday, once Codex fixes are in\.<\/p><div class="fp-now" data-fp-now><button type="button" class="btn" data-fp-now-go><svg[^]*?<\/svg>Score the code<\/button><div class="conf" data-fp-now-confirm hidden><\/div><\/div><\/section>/);
  assert.doesNotMatch(T.blockHTML(panel(), 1), /data-fp-now/);
  // The confirm says what it does and what it uses.
  assert.equal(T.scoreNowConfirm(wait('cutoff')).replace(/<div class="acts">.*$/, ''), '<p>Score #7 now? Claude Sonnet grades the code as it is, before 2 PM Friday and any Codex fixes, and this uses round 1 of 2. Codex isn’t asked. It takes the place of the automatic score.</p>');
  assert.match(T.scoreNowConfirm(wait('fix')), /before their fix for Codex’s findings,/);
  // Pressing: Score this PR -> confirm -> Back puts the button back with no call; Score this PR -> confirm -> Score this PR posts once with now=1.
  const el = () => ({ hidden: false, disabled: false, innerHTML: '', _on: {}, addEventListener(t, f) { this._on[t] = f; }, click() { if (this._on.click) this._on.click(); }, focus() {} });
  const go = el(), post = el(), back = el(), conf = Object.assign(el(), { hidden: true }), qa = el();
  conf.querySelector = (s) => (s === '[data-fp-now-post]' ? post : s === '[data-fp-now-back]' ? back : null);
  const wrap = { querySelector: (s) => (s === '[data-fp-now-go]' ? go : s === '[data-fp-now-confirm]' ? conf : null) };
  const d = wait('cutoff');
  const box = { querySelector: (s) => (s === '[data-fp-now]' ? wrap : s === '.fp-qa' ? qa : null), _fp: null };
  box._fp = { d };
  const calls = [];
  const api = (p, o) => { calls.push([p, o && o.method]); return Promise.resolve({ ok: true, status: 200, data: { questions: { items: [] }, quality: { early: true, scores: [{ metric: 'Tests', score: 7, why: 'ok' }] }, run: { open: true } } }); };
  T.wireScoreNow(box, { id: 'abc' }, api, d, '?id=abc&week=');
  go.click();
  assert.equal(go.hidden, true); assert.equal(conf.hidden, false);
  assert.match(conf.innerHTML, /data-fp-now-post>Score the code<\/button><button type="button" class="btn" data-fp-now-back>Back<\/button>/);
  back.click();
  assert.equal(go.hidden, false); assert.equal(conf.hidden, true); assert.equal(calls.length, 0, 'Back sends nothing');
  go.click(); post.click();
  assert.equal(post.disabled, true);
  assert.match(qa.innerHTML, /Scoring the code now…/);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [['/trainer/learner/final-pr/questions?id=abc&week=1&now=1', 'POST']], 'one POST, now=1, no fresh, no Codex call');
  assert.match(qa.innerHTML, /Scored early, before any Codex fixes\./);
  assert.equal(d.run.open, true);
  // A 409 from the backend reads in plain words.
  assert.match(T.HELD.early_not_allowed(), /already ran this week/);
  // Wired only for a PR into main.
  assert.match(read('assets/js/trainer-final-pr.js'), /if \(!dev\) \{ wireScoreNow\(box, l, api, d, q\); wireRescore\(box, l, api, d, q\); \}/);
});

// Charles, Dec 24: "I can just bypass": the trainer can score moved work before Codex has reviewed it.
test('AC-FPR-MOVE: work moved to a new pull request: the desk says Codex hasn’t reviewed it, names where the findings are from, and one press scores it', async () => {
  const st = { body: '', comments: [], sg: {}, event: 'COMMENT' };
  const from = () => ({ status: 'not_reviewed', counts: null, url: 'https://github.com/fde-program/x/pull/7', earlier: { fromPr: 4, reviewedAt: '2026-12-16T15:30:00Z', url: 'https://github.com/fde-program/x/pull/4#pullrequestreview-9', counts: cx().counts, findings: cx().findings } });
  const moved = (over) => panel(Object.assign({ codex: from(), quality: { scores: [{ metric: 'Tests', score: 5, why: 'x' }] },
    run: { round: 2, roundsUsed: 1, open: false, waitingOn: 'changes_requested', briefOnEarlierCommit: true, moved: true, canScoreMoved: true, canScoreNow: true } }, over || {}));
  // This one isn't reviewed; the findings are named as another one's.
  const c = T.codexHTML(from(), null);
  assert.match(c, /No final Codex review yet<\/h3>[^]*<p class="dk-muted">Codex hasn’t reviewed this pull request\. These findings are from #4, reviewed [^<]*Dec 16[^<]*\.<\/p><div class="cx-h"><button[^>]*data-cx-open[^]*Codex on #4<\/span>[^]*<ul class="fnd"/);
  assert.match(c, /href="[^"]*pull\/4#pullrequestreview-9"[^>]*aria-label="Open #4 on GitHub"/);
  assert.match(T.codexHTML(Object.assign(from(), { status: 'limited' }), null), /Codex hit its limit on this pull request\. These findings are from #4/);
  assert.doesNotMatch(T.codexHTML(Object.assign(cx(), { earlier: from().earlier }), null), /#4/, 'its own review wins');
  // Scoring sits with the scores, asking Codex with Codex.
  const all = (d) => T.blockHTML(d, 1) + T.reviewHTML(d, st, 'Ada', T.stageOf(d), []);
  const h = all(moved());
  assert.match(h, /<section class="fp-qa"[^]*<div class="fp-now" data-skip><button type="button" class="btn" data-skip-go><svg[^]*?<\/svg>Score the code<\/button><div class="conf" data-skip-confirm hidden><\/div><p class="out" data-skip-out role="status"><\/p><\/div><\/section>/);
  assert.match(h, /data-rv-cx>[^]*<div class="cxs" data-cxc hidden><div class="cx2" data-cx2><div data-cxs hidden><\/div><\/div>/);
  assert.match(T.skipConfirm(moved()), /^<p>Score #7 with Claude Sonnet now\? You get the scores, suggested comments to approve and the Monday questions\. Codex isn’t asked; Sonnet checks its findings from #4\. This uses the last of the 2 Sonnet runs this week\. The earlier scores are kept\.<\/p>/);
  // After the run, the scores and the GitHub tab name whose findings they used.
  const done = moved({ quality: { codexPr: 4, early: true, scores: [{ metric: 'Tests', score: 7, why: 'x' }] }, run: { round: 2, roundsUsed: 2, open: true, moved: false, canScoreMoved: false, canScoreNow: false } });
  assert.match(T.qualityHTML(done.quality, ''), /<p class="sc-n">Scored with Codex’s findings from #4\.<\/p>/);
  assert.doesNotMatch(all(done), /data-skip-go/);

  // One POST that names the pull request; a failure leaves the scores and questions alone and says why.
  const calls = [], said = [], q = { innerHTML: 'old questions' }, qa = { innerHTML: 'old scores' };
  const d = moved(), box = { querySelector: (s) => (s === '#fp-q' ? q : s === '.fp-qa' ? qa : null), _fp: { d }, mounted: 0 };
  box._fpMount = () => { box.mounted++; };
  let answer = { ok: false, status: 409, data: { error: 'pr_moved' } };
  const api = (p, o) => { calls.push([p, o.method]); return Promise.resolve(answer); };
  const go = () => { T.ask(box, { id: 'abc' }, api, d, '?id=abc&week=', false, false, (e) => said.push(e)); return new Promise((r) => setTimeout(r, 0)); };
  await go();
  assert.deepEqual(calls, [['/trainer/learner/final-pr/questions?id=abc&week=1&skip=1&moved=1&pr=7', 'POST']]);
  assert.deepEqual(said, ['Their pull request changed since you opened this. Open the learner again.']);
  assert.deepEqual([q.innerHTML, qa.innerHTML, box.mounted], ['old questions', 'old scores', 0]);
  answer = { ok: true, status: 200, data: { questions: { items: [] }, quality: done.quality, run: done.run } };
  await go();
  assert.equal(box.mounted, 1, 'drawn again from the backend');
});

// Charles, Dec 24: "I don't see the ability to just say, do a Sonnet review instead, right? No codex."
test('AC-FPR-SKIP: any open pull request into main can be scored while a run is left, also when Codex can’t be read', () => {
  const run = (over) => Object.assign({ round: 1, roundsUsed: 0, roundsMax: 2, open: false, waitingOn: 'cutoff', canScoreNow: true }, over || {});
  const none = (over) => panel(Object.assign({ questions: null, quality: null, codex: { status: 'not_reviewed', counts: null }, run: run() }, over || {}));
  const btns = (d) => [...T.blockHTML(d, 1).matchAll(/data-(skip-go|fp-now-go|fp-re-go)><svg[^]*?<\/svg>([^<]+)<\/button>/g)].map((m) => m[1] + ': ' + m[2]);
  // Never moved, nothing scored, Codex not run: one button scores it. Two that do the same thing never show together.
  assert.deepEqual(btns(none()), ['fp-now-go: Score the code']);
  assert.equal(T.canSkip(none()), true);
  // A run was used and this commit has its scores: score the same commit again, or spend a round.
  const scored = none({ questions: { items: [] }, quality: { scores: [{ metric: 'Tests', score: 5, why: 'x' }] }, run: { round: 1, roundsUsed: 1, open: true, canScoreNow: true } });
  assert.deepEqual(btns(scored), ['fp-re-go: Rerun', 'skip-go: New round, 1 left']);
  // The press that spends a round names the one it spends; Friday's automatic score is past by then.
  assert.match(T.skipConfirm(scored), /Codex isn’t asked\. This uses the last of the 2 Sonnet runs this week\. The earlier scores are kept\.<\/p>/);
  // A backend from before this change says canScoreMoved only.
  assert.equal(T.canSkip(none({ questions: { items: [] }, run: { round: 2, roundsUsed: 1, open: false, waitingOn: 'changes_requested', canScoreMoved: true } })), true);
  // Codex can't be read: the choice stays.
  const unread = none({ codex: { error: 'rate_limited' }, run: run({ roundsUsed: 1, waitingOn: 'changes_requested' }) });
  assert.match(T.blockHTML(unread, 1), /Couldn’t read Codex’s review just now\./);
  assert.deepEqual(btns(unread), ['skip-go: Score the code']);
  // Codex already reviewed it: skips the wait for fixes.
  const rev = none({ codex: cx(), run: run({ waitingOn: 'fix' }) });
  assert.deepEqual(btns(rev), ['fp-now-go: Score the code']);
  const again = Object.assign({}, scored, { codex: cx() });
  assert.deepEqual(btns(again), ['fp-re-go: Rerun', 'skip-go: New round, 1 left']);
  assert.match(T.skipConfirm(again), /It uses Codex’s review and doesn’t wait for more fixes\. This uses the last of the 2 Sonnet runs this week\. The earlier scores are kept\.<\/p>/);
  // Not when the backend says no, on a PR into dev, once closed, or while the page scores it by itself.
  for (const d of [none({ run: run({ canScoreNow: false }) }), none({ view: 'dev', devPr: { number: 3 } }), none({ pr: Object.assign({}, panel().pr, { state: 'merged' }) }), none({ run: run({ open: true, waitingOn: null }) })]) assert.equal(T.canSkip(d), false);
  assert.match(T.qualityHTML({ noCodex: true, early: true, scores: [{ metric: 'Tests', score: 6, why: 'x' }] }, ''), /<p class="sc-n">Scored without a Codex review\.<\/p>/);
});

test('AC-FPR-CXS-PRESS: starting Codex sends one request that names the pull request; the switch adds one score, Back adds nothing', async () => {
  const el = () => ({ hidden: false, disabled: false, checked: false, innerHTML: '', textContent: '', _on: {}, addEventListener(t, f) { this._on[t] = f; }, fire(t) { return this._on[t] && this._on[t](); }, focus() {} });
  async function drive(now, answer) {
    const d = panel({ questions: null, quality: null, codex: { status: 'not_reviewed' }, run: { round: 1, roundsUsed: 0, open: false, waitingOn: 'cutoff', canScoreNow: true } });
    const p = { go: el(), post: el(), back: el(), now: el(), note: el(), skip: el(), row: el(), out: el() }, calls = [];
    const slot = Object.assign(el(), { querySelector: (s) => (s === '[data-cx-go]' ? p.go : null) });
    const conf = Object.assign(el(), { querySelector: (s) => ({ '[data-cx-post]': p.post, '[data-cxc-back]': p.back, '[data-cx-now]': p.now, '[data-cx-early]': p.note })[s] || null });
    const wrap = Object.assign(el(), { querySelector: (s) => ({ '[data-cx2]': p.row, '[data-cxs]': slot, '[data-cxc-confirm]': conf, '[data-cxc-out]': p.out, '[data-skip-go]': p.skip })[s] || null });
    const box = { contains: () => true, querySelector: () => null, _fp: { d } };
    const api = (u, o) => { calls.push([u, (o && o.method) || 'GET', (o && o.body) || null]); return Promise.resolve(o && o.method === 'POST' ? answer : { ok: true, status: 200, data: { ok: true, configured: true, week: 1, finalUsed: false, pulls: [{ number: 7 }] } }); };
    const tick = () => new Promise((r) => setTimeout(r, 0));
    T.wireChoices(box, { querySelector: () => wrap }, { id: 'abc', name: 'Ada B' }, api, d, '?id=abc&week=');
    await tick();
    p.go.fire('click'); p.back.fire('click');
    assert.equal(calls.length, 1, 'Back sends nothing');
    p.go.fire('click'); p.now.checked = now; p.now.fire('change');
    assert.equal(p.note.hidden, !now);
    p.post.fire('click');
    await tick(); await tick();
    return { p, posts: calls.slice(1) };
  }
  const START = ['/trainer/learner/codex-final?id=abc', 'POST', '{"pr":7}'], ok = { ok: true, status: 200, data: { ok: true } };
  const plain = await drive(false, ok);
  assert.deepEqual(plain.posts, [START]);
  assert.match(plain.p.out.textContent, /^Codex is reviewing #7\./);
  assert.deepEqual((await drive(true, ok)).posts, [START, ['/trainer/learner/final-pr/questions?id=abc&week=1&now=1', 'POST', null]]);
  const no = await drive(true, { ok: false, status: 409, data: { error: 'final_used' } });
  assert.deepEqual(no.posts, [START], 'a refused start scores nothing');
  assert.equal(no.p.out.textContent, 'Ada already used this week’s final review.');
});

// ---- Suggested review comments (Charles, Dec 18 2:08 PM ET; draft 4zW4wjoQUYNkrapJ7skVgp, his "approved" 2:16 PM) ----
// Sonnet's up-to-5 major-issue comments sit under their lines with Add, Edit and Dismiss and a "?" for the proof.
// Nothing posts until the trainer adds one and sends the review. Files with comments come first, most first (2:17 PM).
const sug = (over) => Object.assign({ id: 'c1', path: 'src/intake/form.py', line: 64, side: 'RIGHT', body: 'This reads every <upload> first. I’d check the size first.',
  why: 'Ticket 1 caps <b>uploads</b>.', over: 'Over naming nits.', quote: [{ n: 64, t: '    data = [f.read() for f in <files>]' }], ties: { ticket: 1, codex: 1, metric: 'Input and errors' } }, over || {});

test('AC-FPR-SC-1: a row says how many suggestions wait on it, files with the most come first, and tickets are grouped by what is left', () => {
  const a = file('a.py'), b = file('b.py'), c = file('c.py');
  const d = panel({ files: { review: [a, b, c], lookFirst: [a, b, c], also: [], skipped: [], total: 3 },
    suggested: { items: [sug({ id: 'c1', path: 'c.py' }), sug({ id: 'c2', path: 'b.py' }), sug({ id: 'c3', path: 'c.py', line: 70 })] } });
  assert.deepEqual(T.byComments([a, b, c], d).map((f) => f.path), ['c.py', 'b.py', 'a.py']);
  const h = T.blockHTML(d, 2);
  assert.ok(h.indexOf('data-path="c.py"') < h.indexOf('data-path="b.py"') && h.indexOf('data-path="b.py"') < h.indexOf('data-path="a.py"'), 'drawn in that order');
  const rows = (p) => new RegExp('data-path="' + p + '\\.py"[^]*?</button>').exec(h)[0];
  assert.match(rows('c'), /<span class="vh">2 comments<\/span>/);
  assert.doesNotMatch(rows('a'), /comment/, 'no count on a file without one');
  // Nothing to add is said only when a scoring run that offers suggestions answered for this commit.
  const st = { comments: [], sg: {} }, scored = { quality: { scores: [{ metric: 'Tests', score: 5 }] }, files: { review: [file('a.py', { tickets: [1] }), file('b.py', { tickets: [2] })], also: [], skipped: [], total: 2 }, suggested: { items: [sug({ path: 'a.py', ties: {} })] } };
  const heads = (over, s) => [...T.navHTML(panel(Object.assign({}, scored, over)), s || st).matchAll(/<h4 data-g="\w+">([^<]+)<\/h4>/g)].map((m) => m[1]);
  assert.deepEqual(heads(), ['Needs your comment', 'Nothing to add']);
  assert.deepEqual(heads({}, { comments: [{ path: 'a.py' }], sg: { c1: 'ok' } }), ['Nothing to add'], 'a ticket leaves the first group once nothing waits on it');
  assert.deepEqual(heads({ suggested: null }), ['Their tickets'], 'a run that offered none says nothing about it');
  assert.deepEqual(heads({ quality: null }), ['Their tickets']);
  assert.deepEqual(heads({ run: { briefOnEarlierCommit: true } }), ['Their tickets'], 'scores from an earlier commit don’t speak for this one');
  assert.deepEqual(T.sugItems({ suggested: { items: [{ id: 'x' }, sug()] } }).map((s) => s.id), ['c1'], 'a suggestion missing its line or text is not shown');
  assert.deepEqual(T.sugItems({}), []);
});

test('AC-FPR-SC-2: the "?" shows the lines read, why it matters and why this one, as text, with what it ties to', () => {
  const d = panel({ codex: cx(), codexChecks: [{ severity: 'major', path: 'src/intake/form.py', line: 40, text: 'Reads <all> into memory', status: 'mitigated', why: 'x' }],
    quality: { scores: [{ metric: 'Input and errors', score: 4, why: 'w' }] } });
  const h = T.sugWhyHTML(sug(), d);
  assert.match(h, /^<p class="sw-h">The lines it read<\/p><pre class="sw-code"><span class="sw-n">64<\/span>/);
  assert.equal(textOf(h.split('</span>').slice(1).join('</span>').split('</pre>')[0]), '    data = [f.read() for f in &lt;files&gt;]', 'the line itself, colored like the code, still escaped');
  assert.match(h, /<p class="sw-h">Why it matters<\/p><p>Ticket 1 caps &lt;b&gt;uploads&lt;\/b&gt;\.<\/p><p class="sw-h">Why this one<\/p><p>Over naming nits\.<\/p>/);
  assert.match(h, /<p class="sw-t">Errors score, 4 of 10\. Ticket 1, Validate &lt;policy&gt; number\. Codex major finding, mitigated\.<\/p>$/);
  assert.equal(T.sugWhyHTML(sug({ quote: [], why: '', over: '', ties: {} }), d), '', 'nothing to show, nothing drawn');
});

test('AC-FPR-SC-3: the bar lists suggestions to check apart from added comments, and dismissed ones can come back', () => {
  const st = { comments: [], sg: {} };
  const mine = { path: 'src/a.py', key: 'RIGHT:4', side: 'RIGHT', line: 4, body: 'Why?' };
  const h = T.reviewListHTML({ comments: [mine], sg: {} }, [sug()]);
  assert.match(h, />1 line comment not on GitHub yet, 1 suggestion to check<\/button>/);
  assert.match(h, /<h4>Your line comments<\/h4>[^]*<h4>Suggestions to check<\/h4><ul class="lcs"><li><button type="button" class="linkish" data-fp-jump="src\/intake\/form\.py" data-line="64" data-key="RIGHT:64">form\.py 64<\/button><span>This reads every &lt;upload&gt; first\./);
  // On its own, a suggestion is already on its ticket and under its line. One whose file doesn't open here is listed.
  assert.equal(T.reviewListHTML(st, [sug()], () => true), '');
  assert.match(T.reviewListHTML(st, [sug()], () => false), /1 suggestion to check<\/button>[^]*<b>form\.py 64<\/b>[^]*data-lc-ok="c1" aria-label="Add the suggestion on form\.py 64">Add<\/button>/);
  assert.match(T.reviewListHTML({ comments: [], sg: { c1: 'no' } }, []), /data-sg-back>1 dismissed suggestion, show again<\/button>/);
  assert.equal(T.reviewListHTML({ comments: [], sg: { c1: 'done' } }, []), '', 'a posted one is closed, not dismissed');
});

test('AC-FPR-SC-4: approve, edit and dismiss change only the draft in this page; only approved ones are sent', () => {
  const st = T.draftFor('sc-learner', 2, 'abc1234');
  const box = { querySelectorAll: () => [] };
  const rv = T.makeReview({ createElement: () => ({}) }, st, box, panel({ suggested: { items: [sug(), sug({ id: 'c2', line: 70, body: 'Second one is long enough to show.' })] } }));
  assert.deepEqual(rv.pending().map((s) => s.id), ['c1', 'c2']);
  rv.approve('c1');
  assert.deepEqual(st.comments.map((c) => [c.path, c.line, c.side, c.from, c.body]), [['src/intake/form.py', 64, 'RIGHT', 'c1', 'This reads every <upload> first. I’d check the size first.']], 'approved word for word');
  assert.deepEqual(rv.pending().map((s) => s.id), ['c2']);
  rv.dismiss('c2');
  assert.deepEqual(rv.pending(), []);
  rv.remove(0);
  assert.deepEqual(rv.pending().map((s) => s.id), ['c1'], 'removing an approved suggestion puts it back to check, and the dismissed one stays dismissed');
  const plan = T.reviewPlan(st, 'COMMENT');
  assert.equal(plan.error, 'empty_review', 'a pending suggestion alone is never sent');
  const js = read('assets/js/trainer-final-pr.js');
  assert.match(js, /armedOf\(d, st, stg, arm\.ev, rv\.pending\(\)\.length\)/, 'the armed line counts the ones left out');
  assert.match(js, /s\.suggestedKept = st\.comments\.filter/, 'counts only go with the review, for the staff audit');
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest/, 'the panel calls nothing new: approvals live in the page');
});

test('AC-FPR-SC-5: suggestion styles live under .fp8, the proof floats above the code, motion-free', () => {
  const css = read('assets/css/trainer-desk.css');
  assert.match(css, /\.fp8 \.cmt \{[^}]*background: var\(--surface-2\)/, 'a suggestion sits on a quiet fill, with no side stripe');
  assert.doesNotMatch(css, /\.fp8 \.(cmt|tk)[^{]*\{[^}]*border-left/);
  assert.match(css, /\.fp8 \.sw \{ display: none; position: fixed;/, 'fixed, so the change’s scroll box does not clip it');
  assert.match(css, /\.fp8 \.sgq\[data-open\] \.sw \{ display: block; \}/);
  assert.doesNotMatch(css, /\.sgq:hover|\.sgq:focus/, 'a press opens it, the same with a mouse, a finger or the keyboard');
  assert.match(css, /\.fp8 \.qm \{ width: 44px;/);
});

// ---- Score again (Charles, Dec 18 4:28 PM: "a little refresh button, and it will rerun that score if need be") ----
test('AC-FPR-RE-1: Rerun shows only once this commit has its scores, and asks first', () => {
  const scored = (over) => panel(Object.assign({ quality: { scores: [{ metric: 'Tests', score: 6, why: 'w' }] }, run: { round: 1, roundsUsed: 1, open: true } }, over || {}));
  assert.equal(T.canRescore(scored()), true);
  assert.equal(T.canRescore(scored({ quality: null })), false, 'nothing scored yet: the first run writes it');
  assert.equal(T.canRescore(scored({ questions: null })), false);
  assert.equal(T.canRescore(scored({ run: { open: false, waitingOn: 'changes_requested' } })), false);
  assert.equal(T.canRescore(scored({ run: { open: true, briefOnEarlierCommit: true } })), false, 'scores from an earlier commit: this commit gets its own first run');
  assert.equal(T.canRescore(scored({ view: 'dev', devPr: { number: 3, state: 'open' } })), false);
  assert.equal(T.canRescore(scored({ pr: { state: 'missing' } })), false);
  const h = T.blockHTML(scored(), 1);
  assert.match(h, /<\/ul>(<p class="sc-n">[^<]*<\/p>)?<p class="why1" aria-live="polite"><\/p><div class="fp-re" data-fp-re><button type="button" class="btn" data-fp-re-go><svg[^]*?<\/svg>Rerun<\/button><div class="conf" data-fp-re-confirm hidden><\/div><p class="dk-muted" data-fp-re-msg role="status" hidden><\/p><\/div><\/section>/, 'beside the scores, inside their section');
  assert.doesNotMatch(T.blockHTML(scored({ quality: null }), 1), /data-fp-re/);
  assert.equal(T.rescoreConfirm(scored()).replace(/<div class="acts">.*$/, ''), '<p>Rerun the scores for #7? Claude Sonnet reads the same commit again and writes new scores, Monday questions. If it doesn’t work, what you see now stays. It doesn’t use a round, but it counts toward the AI limit.</p>');
  assert.match(T.rescoreConfirm(scored({ suggested: { writtenAt: 't1', items: [sug()] } })), /new scores, Monday questions and suggested comments\. If it doesn’t work, what you see now stays\.[^<]* Comments you already approved stay in your review\.<\/p>/);
});

function reBox(d) {
  const el = () => ({ hidden: false, disabled: false, innerHTML: '', textContent: '', _on: {}, addEventListener(t, f) { this._on[t] = f; }, click() { if (this._on.click) this._on.click(); }, focus() {} });
  const go = el(), post = el(), back = el(), conf = Object.assign(el(), { hidden: true }), msg = Object.assign(el(), { hidden: true }), qa = el(), qb = el();
  conf.querySelector = (s) => (s === '[data-fp-re-post]' ? post : s === '[data-fp-re-back]' ? back : null);
  const wrap = { querySelector: (s) => (s === '[data-fp-re-go]' ? go : s === '[data-fp-re-confirm]' ? conf : s === '[data-fp-re-msg]' ? msg : null) };
  const box = { querySelector: (s) => (s === '[data-fp-re]' ? wrap : s === '.fp-qa' ? qa : s === '#fp-q' ? qb : null), _fp: { d }, mounts: 0 };
  box._fpMount = () => { box.mounts++; };
  return { go, post, back, conf, msg, qa, qb, box };
}

test('AC-FPR-RE-2: Rerun posts fresh=1 once; a failed run leaves the scores, questions and suggestions as they were', async () => {
  const d = panel({ quality: { scores: [{ metric: 'Tests', score: 6, why: 'w' }] }, run: { round: 1, roundsUsed: 1, open: true }, suggested: { writtenAt: 't1', items: [sug()] } });
  const before = JSON.stringify(d);
  const x = reBox(d);
  const calls = [];
  let reply = { ok: false, status: 502, data: { ok: false, error: 'questions_failed' } };
  const api = (p, o) => { calls.push([p, o && o.method]); return Promise.resolve(reply); };
  T.wireRescore(x.box, { id: 'abc' }, api, d, '?id=abc&week=');
  x.go.click();
  assert.equal(x.go.hidden, true); assert.equal(x.conf.hidden, false);
  x.back.click();
  assert.equal(x.go.hidden, false); assert.equal(calls.length, 0, 'Back sends nothing');
  x.qb.innerHTML = 'QUESTIONS'; x.qa.innerHTML = 'GAUGES';
  x.go.click(); x.post.click();
  assert.match(x.msg.textContent, /Scoring again… the current scores stay until it’s done\./);
  assert.equal(x.qa.innerHTML, 'GAUGES', 'the scores stay on screen while it runs');
  assert.equal(x.qb.innerHTML, 'QUESTIONS', 'so do the questions');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [['/trainer/learner/final-pr/questions?id=abc&week=1&fresh=1', 'POST']]);
  assert.equal(JSON.stringify(d), before, 'nothing in the page data changed');
  assert.equal(x.qa.innerHTML, 'GAUGES'); assert.equal(x.box.mounts, 0);
  assert.equal(x.msg.textContent, 'Couldn’t score it this time. The scores shown are from the last run.');
  assert.equal(x.go.hidden, false, 'the button is back to try again');
  // The AI limit reads plainly too.
  reply = { ok: false, status: 429, data: { error: 'ai_paused' } };
  x.go.click(); x.post.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(x.msg.textContent, 'The AI limit is reached for now. Try again later. The scores shown are from the last run.');
  // A run that works redraws the whole block from the panel, so new files, scores and suggestions all show.
  reply = { ok: true, status: 200, data: { questions: { items: [] }, quality: { scores: [{ metric: 'Tests', score: 8, why: 'w' }] }, suggested: null, run: { open: true } } };
  x.go.click(); x.post.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(x.box.mounts, 1, 'redrawn once, even with no suggestions this time');
  assert.equal(d.suggested, null);
});

test('AC-FPR-RE-3: after a rerun, new suggestions start fresh and comments already approved stay', () => {
  const st = T.draftFor('re-learner', 2, 'abc1234');
  const box = { querySelectorAll: () => [] };
  const first = panel({ suggested: { writtenAt: '2026-12-18T20:00:00Z', items: [sug(), sug({ id: 'c2', line: 70, body: 'Second one is long enough to show.' })] } });
  const rv1 = T.makeReview({ createElement: () => ({}) }, st, box, first);
  rv1.approve(rv1.sugs[0].id); rv1.dismiss(rv1.sugs[1].id);
  assert.deepEqual(rv1.pending(), []);
  const again = panel({ suggested: { writtenAt: '2026-12-18T21:00:00Z', items: [sug({ body: 'A new first one.' }), sug({ id: 'c2', line: 80, body: 'A new second one, long enough.' })] } });
  const rv2 = T.makeReview({ createElement: () => ({}) }, st, box, again);
  assert.deepEqual(rv2.pending().map((s) => s.body), ['A new first one.', 'A new second one, long enough.'], 'the last run’s approve and dismiss do not carry over to new c1 and c2');
  assert.deepEqual(st.comments.map((c) => c.body), ['This reads every <upload> first. I’d check the size first.'], 'the approved comment stays in the review');
  assert.deepEqual(T.sugItems(again).map((s) => s.id), ['2026-12-18T21:00:00Z|c1', '2026-12-18T21:00:00Z|c2']);
  // A new suggestion that says exactly what an approved comment on that line says is that comment, not a second offer.
  const same = panel({ suggested: { writtenAt: '2026-12-18T22:00:00Z', items: [sug(), sug({ id: 'c2', line: 90, body: 'Another one, long enough to show.' })] } });
  const rv3 = T.makeReview({ createElement: () => ({}) }, st, box, same);
  assert.deepEqual(rv3.pending().map((s) => s.line), [90]);
  assert.equal(st.comments[0].from, '2026-12-18T22:00:00Z|c1', 'counted as kept from this run when posted');
});

test('AC-FPR-WEEKS: Client work can switch between past weeks and this week (Charles, Dec 21)', async () => {
  // Week 1 to this week, the picked one pressed, this week named; nothing to switch in Week 1.
  const w = T.weeksHTML(2, 3);
  assert.equal(w, '<div class="fp-weeks switcher" role="group" aria-label="Week to review"><button type="button" data-fp-wk="1" aria-pressed="false">Week 1</button><button type="button" data-fp-wk="2" aria-pressed="true">Week 2</button><button type="button" data-fp-wk="3" aria-pressed="false">Week 3<span class="vh">, this week</span></button></div>');
  assert.equal(T.weeksHTML(1, 1), '', 'Week 1 has no earlier week');
  assert.equal(T.weeksHTML(1, 0), '', 'no start date set: no switch');
  assert.equal((T.weeksHTML(10, 12).match(/data-fp-wk=/g) || []).length, 10, 'the program has ten weeks');
  // A past week with no PR into main says so in the past tense, with the switch still there to go back.
  const none = T.blockHTML(panel({ week: 1, pr: { state: 'missing', otherMain: 0 } }), 3);
  assert.match(none, /^<div class="ld-blk fp fp8"><div class="rv-top"><div class="fp-weeks switcher"[^]*data-fp-wk="1" aria-pressed="true"[^]*Week 3<span class="vh">, this week<\/span><\/button><\/div><\/div><div class="rv-card">/);
  assert.match(none, /No pull request into main for this week\./);
  // A press loads that week's review in place: the GET asks for that week, and the loading frame keeps the switch.
  const calls = [], listeners = {};
  let html = '';
  const box = {
    ownerDocument: null,
    set innerHTML(v) { html = v; }, get innerHTML() { return html; },
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); }
  };
  const api = (p) => { calls.push(p); return Promise.resolve({ ok: false, status: 500, data: { error: 'test' } }); };
  const tick = () => new Promise((res) => setImmediate(res));
  FP.mount(box, { id: 'ada' }, api, 3);
  await tick();
  assert.match(calls[0], /^\/trainer\/learner\/final-pr\?id=ada&week=3$/, 'opens on this week, as before');
  assert.match(html, /data-fp-wk="3" aria-pressed="true"/, 'an error still shows the switch');
  const btn = (n, on) => ({ getAttribute: (a) => (a === 'data-fp-wk' ? String(n) : a === 'aria-pressed' ? String(on) : null) });
  const press = (b) => listeners.click.forEach((fn) => fn({ target: { closest: (s) => (s === '[data-fp-wk]' ? b : null) } }));
  press(btn(3, true));
  await tick();
  assert.equal(calls.length, 1, 'pressing the week already shown loads nothing');
  press(btn(2, false));
  assert.match(html, /fp-load[^]*data-fp-wk="2" aria-pressed="true"[^]*Week 3<span class="vh">, this week/, 'the loading frame shows Week 2 picked');
  await tick();
  assert.match(calls[1], /^\/trainer\/learner\/final-pr\?id=ada&week=2$/, 'Week 2 asks for Week 2');
  assert.match(html, /data-fp-wk="2" aria-pressed="true"/, 'Week 2 stays picked after it answers');
  // The desk still opens Client work on this week; Overview's Review the PR still opens a given week.
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /mount\(d\.querySelector\("#dk-final"\), l, S\.bridge\.api, t \? weekOf\(t\) : 0, goWeek \|\| undefined, undefined, undefined, undefined, nextOn\(l\.id\)\)/);
  const css = read('assets/css/trainer-desk.css');
  assert.doesNotMatch(css, /\.fp-weeks (button|\[aria-pressed)/, 'the shared switch draws it (next/shell.css .switcher)');
  assert.match(T.weeksHTML(6, 6), /^<div class="fp-weeks tabrow"/, 'past Week 4 it is the shared row of tabs, so a phone lists every week');
});

test('AC-FPR-MON: Monday questions are split client and technical (Charles, Dec 21)', () => {
  // Kinds: a heading each, client first; older questions with no kind stay one list.
  const mixed = panel({ questions: { items: [
    { kind: 'technical', text: 'How did you decide which ticket to build first?', source: { kind: 'ticket', ref: '1' }, why: 'Two tickets.' },
    { kind: 'client', text: 'What happens to a claim with no policy number?', source: { kind: 'score', ref: 'Input and errors' }, why: 'Low score.' },
  ] } });
  const h = T.mondayHTML(mixed, false, '');
  assert.match(h, /^<h4>Client<\/h4><ul class="mq"><li><button[^>]*><span class="tk-id">Errors<\/span><span>What happens to a claim with no policy number\?<\/span>[^]*<\/ul><h4>Technical<\/h4><ul class="mq"><li><button[^>]*><span class="tk-id">T1<\/span><span>How did you decide which ticket to build first\?<\/span>[^]*data-open-tk="1">Open T1<\/button>/);
  assert.match(T.mondayHTML(panel(), false, ''), /^<ul class="mq"><li>/, 'no kind: one list, as before');
});

/* Charles, Dec 30: a cohort's own dates everywhere. 2480's Week 4 scoring opens at the end of Monday, January 4. */
test('AC-FPR-WHEN: a week that opens later says its own time, not Friday', () => {
  const run = { waitingOn: 'cutoff', canScoreNow: true, open: false };
  assert.equal(T.HELD.before_cutoff('2027-01-05T04:59:00Z'), 'Scored after 11:59 PM ET on Monday, Jan 4, once Codex fixes are in.');
  assert.match(T.scoreNowConfirm({ pr: { number: 7 }, run: { ...run, after: '2027-01-05T04:59:00Z' } }), /before 11:59 PM ET on Monday, Jan 4 and any Codex fixes/);
  assert.match(T.scoreNowConfirm({ pr: { number: 7 }, run: { ...run, after: '2026-12-11T19:00:00Z' } }), /before 2 PM Friday and any Codex fixes/);
});

test('AC-FPR-ASIDE: a suggestion on a file Sonnet did not pick counts on its ticket and stays in the review bar', () => {
  const st = { comments: [], body: '', event: 'COMMENT', sg: {} };
  const d = panel({ quality: { scores: [{ metric: 'Tests', score: 6, why: 'w' }] }, suggested: { items: [sug({ path: 'README.md', line: 3, ties: { ticket: 2 } })] } });
  const nav = T.navHTML(d, st, null);
  assert.match(nav, /Needs your comment<\/h4><ul class="tks"><li><button type="button" class="tk vw" data-tk="2"[^]*?1 comment</, 'the ticket it names asks for the comment');
  const open = (p) => T.sugItems(d).length && d.files.also.concat(d.files.review, d.files.skipped).some((f) => f.path === p);
  assert.match(T.reviewListHTML(st, T.sugItems(d), open), /1 suggestion to check[^]*data-lc-ok="c1"[^]*data-lc-no="c1"/, 'Add and Dismiss are there even if the file shows no lines');
  const mine = Object.assign({}, st, { comments: [{ path: 'README.md', line: 9, key: 'RIGHT:9', body: 'Mine.' }] });
  assert.match(T.navHTML(d, mine, null), /1 comment, 1 ready</, 'a written one shows beside the one still waiting');
  const picked = panel({ suggested: { items: [sug()] } });
  assert.equal(T.reviewListHTML(st, T.sugItems(picked), open), '', 'one on a file to read is already under its line');
});

test('AC-FPR-DIRS: folders named like built-in words are only folders', () => {
  const names = ['constructor/a.py', 'toString/b.py', '__proto__/c.py'], fs3 = names.map((n) => file(n));
  const h = T.filesHTML(panel({ files: { review: fs3, lookFirst: fs3, also: [], skipped: [], total: 3 } }), null, null, null);
  for (const n of names) assert.match(h, new RegExp('data-fd="' + n.split('/')[0] + '" aria-expanded="false"'));
});

test('AC-FPR-FIRST: Codex is in the tab that opens first, once, and a skipped file says why over its code', () => {
  for (const [tickets, on, off] of [[panel().tickets, 't', 'f'], [[], 'f', 't']]) {
    const h = T.blockHTML(panel({ tickets, codex: cx() }), 2);
    assert.match(panelOf(h, on), /data-rv-cx/); assert.doesNotMatch(panelOf(h, off), /data-rv-cx/);
  }
  assert.match(textOf(T.headHTML(panel(), { path: 'package-lock.json', n: 0 })), /Sonnet skipped this file: lock file\./);
});

test('AC-FPR-FOLDS: a folder and Codex the trainer opened stay open when newer work is drawn', async () => {
  const { Document } = require('./support/page-model.cjs');
  const doc = new Document('<html><body><div id="b"></div></body></html>'), box = doc.getElementById('b');
  let d = panel({ codex: cx({ findings: [{ severity: 'major', text: 'One.', path: 'README.md', line: 1 }] }) });
  const api = (p) => Promise.resolve(p.includes('/file') ? { ok: false, status: 500, data: {} } : { ok: true, status: 200, data: JSON.parse(JSON.stringify(d)) });
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };
  const at = (q) => box.querySelector(q).getAttribute('aria-expanded');
  FP.mount(box, { id: 'folds', name: 'Ada' }, api, 1); await settle();
  assert.deepEqual([at('[data-fd=""]'), at('[data-cx-open]')], ['false', 'false']);
  box.querySelector('[data-fd=""]').click(); box.querySelector('[data-cx-open]').click();
  assert.deepEqual([at('[data-fd=""]'), at('[data-cx-open]')], ['true', 'true']);
  box.querySelector('[data-cx-open]').focus();
  d = Object.assign({}, d, { hasRules: false }); box._fpMount(); await settle();
  assert.deepEqual([at('[data-fd=""]'), at('[data-cx-open]')], ['true', 'true'], 'still open after the redraw');
  assert.equal(box.querySelector('#fp-fnd').hidden, false);
  assert.ok(doc.activeElement.hasAttribute('data-cx-open'), 'and the focus is where it was');
});
