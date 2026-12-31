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
  ctx.document = { body: {}, querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => list[i++] || null }) };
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

test('AC-CV2-4: only model access and the lines that give a find away change: every other week and field stays', () => {
  const a = JSON.parse(run('').after), b = JSON.parse(run('v2').after);
  const w = (x) => x.insurance.weeks;
  assert.equal(w(b)[1].handover.length, w(a)[1].handover.length - 1);
  for (const n of [1, 2]) for (const f of ['handover', 'dig', 'quota']) if (f in w(a)[n]) w(b)[n][f] = w(a)[n][f];   // AC-CV2-3 and AC-CV2-6
  assert.deepEqual(b, a);
});

test('AC-CV2-5: the client page loads the words between the batch list, the data and what draws them', () => {
  for (const [f, draws] of [['client-lead.html', 'client-arch.js']]) {
    const h = read(f), at = ['open-weeks.js', 'client-delivery-data.js', 'client-v2.js', draws].map((s) => h.indexOf('src="' + s + '"'));
    assert.ok(at.every((n, i) => n > (i ? at[i - 1] : 0)), f + ' ' + at);
  }
  assert.match(read('client-arch.js'), /if \(window\.FDE_clientWords\)/);
});

test('AC-CV2-6: a batch on v2 isn\'t told what it should find, and every line left out is still on the page for the others', () => {
  const lines = (weeks) => [1, 2].flatMap((w) => weeks[w].dig.concat(weeks[w].handover));
  const all = lines(run('').weeks), left = lines(run('v2').weeks), page = decode(read(PAGE_WORDS)).replace(/\s+/g, ' ');
  assert.equal(left.length, all.length - 4, 'three questions and the records manager\'s note');
  assert.doesNotMatch(left.join('\n'), /250902|never left Polaris|never touch|list every document/);
  for (const t of ['what does its coverage snapshot hold', 'that limit never left Polaris', 'which documents do they never touch?', 'Pick a claim and list every document on file']) assert.ok(page.includes(t), t);
});

test('AC-CV2-7: the system board keeps the find out for that batch, and is untouched for everyone else', async () => {
  const load = async () => JSON.parse(JSON.stringify((await import(pathToFileURL(path.join(NEXT, 'board/specs/jv-architecture.js')).href)).default));
  const today = await load(), ctx = (v) => { const c = { window: { FDE_versionOf: () => v }, document: { body: {}, querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => null }) } }; vm.runInNewContext(SRC, c); return c.window; };
  assert.deepEqual(ctx('').FDE_clientBoard(await load()), today);
  const own = ctx('v2').FDE_clientBoard(await load());
  assert.deepEqual(own.scenarios.map((s) => s.id), ['morning']);
  assert.doesNotMatch(JSON.stringify(own), /250902|never left Polaris|Not migrated|gen1/);
  const ids = new Set(own.nodes.map((n) => n.id));
  assert.ok(own.edges.every((e) => ids.has(e.from) && ids.has(e.to)), 'no line to a block that is gone');
  const steps = own.scenarios[0].steps.map((s) => s.run || s.pass || s.wait).filter(Boolean);
  assert.ok(steps.every((id) => ids.has(id)), 'no step on a block that is gone');
});
