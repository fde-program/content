'use strict';
// next/client-v2.js: a batch on version v2 of Week 1 reads about its own gateway key on the client pages; everyone else
// keeps today's words.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const NEXT = path.join(__dirname, '..', 'next');
const read = (f) => fs.readFileSync(path.join(NEXT, f), 'utf8');
const SRC = read('client-v2.js');
const SWAPS = new Function('return ' + /var SWAPS = (\[[\s\S]*?\n  \]);/.exec(SRC)[1])();
const PAGE_WORDS = 'client-lead.html';
const decode = (s) => s.replace(/<[^>]+>/g, '\n').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function run(version, nodes) {
  const ctx = { window: {} };
  vm.runInNewContext(read('client-delivery-data.js'), ctx);
  const before = JSON.stringify(ctx.window.CLIENT), list = (nodes || []).map((t) => ({ nodeValue: t }));
  if (version !== undefined) ctx.window.FDE_versionOf = (w) => (w === 1 ? version : '');
  let i = 0;
  ctx.document = { body: {}, createTreeWalker: () => ({ nextNode: () => list[i++] || null }) };
  vm.runInNewContext(SRC, ctx);
  return { before, after: JSON.stringify(ctx.window.CLIENT), text: list.map((n) => n.nodeValue), words: ctx.window.FDE_clientWords, weeks: ctx.window.CLIENT.insurance.weeks };
}

test('AC-CV2-1: cohort 2480, a trainer and a page without batches keep every word', async () => {
  const page = decode(read(PAGE_WORDS)).split('\n');
  for (const v of ['', undefined]) {
    const r = run(v, page);
    assert.equal(r.after, r.before);
    assert.deepEqual(r.text, page);
    for (const [old] of SWAPS) assert.equal(r.words(old), old);
  }
});

test('AC-CV2-2: every sentence to swap is still on the pages, so none goes stale unseen', async () => {
  const board = read('board/specs/jv-architecture.js'), all = [decode(read(PAGE_WORDS)), read('client-delivery-data.js'), board].join('\n');
  for (const [old] of SWAPS) assert.ok(all.includes(old), old);
});

test('AC-CV2-3: a batch on v2 reads about its gateway key from Day 1, in the data, on the page and on the board', async () => {
  const r = run('v2', decode(read(PAGE_WORDS)).split('\n'));
  const board = (await import(pathToFileURL(path.join(NEXT, 'board', 'specs', 'jv-architecture.js')))).default;
  const seen = JSON.stringify([r.weeks[1], r.weeks[2]]) + r.text.join('\n') + r.words(JSON.stringify(board));
  assert.doesNotMatch(seen, /short-lived Amazon Bedrock key|no model key|no key on Day 1|From Week 2,? (your code|one FDE)/);
  assert.match(r.weeks[1].handover.join(' '), /from Day 1 your code reaches Claude through the FDE gateway, with one key that you make under Model key/);
  assert.equal((r.text.join('\n').match(/One FDE gateway key that each learner makes under Model key, from Week 1 on\./g) || []).length, 1);
  for (const [, now] of SWAPS) assert.doesNotMatch(now, /\u2014|\u2013|2463/);
});

test('AC-CV2-4: only model access changes: every other week and field stays', () => {
  const a = JSON.parse(run('').after), b = JSON.parse(run('v2').after);
  const w = (x) => x.insurance.weeks;
  w(b)[1].handover[3] = w(a)[1].handover[3]; w(b)[2].quota = w(a)[2].quota;
  assert.deepEqual(b, a);
});

test('AC-CV2-5: both client pages load the words between the batch list, the data and what draws them', () => {
  for (const [f, draws] of [['client-lead.html', 'client-arch.js'], ['client-delivery.html', 'client-delivery.js']]) {
    const h = read(f), at = ['open-weeks.js', 'client-delivery-data.js', 'client-v2.js', draws].map((s) => h.indexOf('src="' + s + '"'));
    assert.ok(at.every((n, i) => n > (i ? at[i - 1] : 0)), f + ' ' + at);
  }
  assert.match(read('client-arch.js'), /if \(window\.FDE_clientWords\)/);
});
