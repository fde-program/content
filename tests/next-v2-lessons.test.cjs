'use strict';
// Weeks 1 and 2, version v2 (next/tools/build-v2.cjs): the pages for batches after cohort 2480. They keep the day ids, so the
// main job here is that no other login ever runs one (batch-gate.js), and that a batch on v2 is counted by v2's own chapters.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..'), NEXT = path.join(ROOT, 'next');
const read = (p) => fs.readFileSync(path.join(NEXT, p), 'utf8');
const IDS = [1, 2].flatMap((w) => [1, 2, 3, 4, 5].map((d) => 'w0' + w + 'd' + d));
const OPEN = read('open-weeks.js'), GATE = read('batch-gate.js');
const VERSIONS = new Function('return ' + /window\.FDE_PAGE_VERSIONS = (\{[\s\S]*?\n\});/.exec(OPEN)[1])();
const load = (...files) => { const w = {}; const c = vm.createContext({ window: w, self: w, globalThis: w }); files.forEach((f) => vm.runInContext(read(f), c)); return w; };
const plain = (x) => JSON.parse(JSON.stringify(x));
// what a browser remembers for a login, written the way open-weeks.js writes it
const hash = (c) => { let h = 5381; for (const x of c) h = ((h * 33) ^ x.charCodeAt(0)) >>> 0; return h.toString(36); };

// Runs the gate as the browser would: after the day's tag, before any other script.
function gate(store, { page = 'w01d1', version = 'v2', blocked } = {}) {
  const went = [], wrote = []; let tag = true;
  const window = {};
  const meta = { parentNode: { removeChild() { tag = false; } } };
  const document = { currentScript: { getAttribute: (k) => ({ 'data-day': page, 'data-version': version })[k] }, querySelector: (s) => (s === 'meta[name="fde-day"]' && tag ? meta : null) };
  const localStorage = { getItem: (k) => { if (blocked) throw new Error('blocked'); return store[k] === undefined ? null : store[k]; }, setItem: (k) => wrote.push(k), removeItem: (k) => wrote.push(k) };
  new Function('window', 'document', 'localStorage', 'location', GATE)(window, document, localStorage, { search: '?x=1', hash: '#check', replace: (u) => went.push(u) });
  window.LESSON = { id: page };   // what the page's own data file does next
  return { went, wrote, tag, leaving: !!window.FDE_LEAVING, lesson: window.LESSON };
}
const store = (code, role, batch) => Object.assign({ fde_identity: JSON.stringify({ code, role }) }, batch ? { fde_batch: JSON.stringify(batch) } : {});
const V2 = { 1: 'v2', 2: 'v2' };

test('AC-V2-1: the ten pages, their data and the chapter names are what the sources build', () => {
  execFileSync(process.execPath, [path.join(NEXT, 'tools', 'build-v2.cjs'), '--check'], { cwd: ROOT, stdio: 'pipe' });
});

test('AC-V2-2: a login not known to be in a batch on v2 goes to today\'s page, and nothing on the v2 page starts or saves', () => {
  const k = hash('login-a');
  const others = {
    'signed out': {},
    'cohort 2480': store('login-a', 'learner', { k, c: '2480', at: 1, v: {} }),
    'a login the browser knows nothing about': store('login-a', 'learner'),
    'an entry saved before versions': store('login-a', 'learner', { k, c: '2601', at: 1 }),
    'someone else signed in after a v2 learner': store('login-b', 'learner', { k, c: '2601', at: 1, v: V2 }),
    'a batch with v2 for Week 2 only': store('login-a', 'learner', { k, c: '2601', at: 1, v: { 2: 'v2' } }),
    'a broken entry': { fde_identity: '{', fde_batch: '{' },
  };
  for (const [name, s] of Object.entries(others)) {
    assert.deepEqual(gate(s), { went: ['w01d1.html?x=1#check'], wrote: [], tag: false, leaving: true, lesson: undefined }, name);
  }
  assert.deepEqual(gate(store('login-a', 'trainer'), { blocked: true }).went, ['w01d1.html?x=1#check'], 'storage blocked');
  for (const odd of ['javascript:alert(1)//', '//elsewhere.test/w01d1', '<b>w01d1</b>', null]) assert.deepEqual(gate({}, { page: odd }).went, ['index.html?x=1#check'], 'markup that names no day goes to the curriculum');
});

test('AC-V2-3: the batch on v2 and trainers read the page', () => {
  const ok = { went: [], wrote: [], tag: true, leaving: false, lesson: { id: 'w02d3' } };
  assert.deepEqual(gate(store('login-a', 'learner', { k: hash('login-a'), c: '2601', at: 1, v: V2 }), { page: 'w02d3' }), ok);
  assert.deepEqual(gate(store('login-t', 'trainer'), { page: 'w02d3' }), ok);
});

test('AC-V2-4: on every page the gate runs right after the day\'s tag and before every script file; no live page loads it', () => {
  for (const id of IDS) {
    const h = read(id + 'v2.html');
    assert.equal((h.match(/<meta name="fde-day"/g) || []).length, 1, id);
    assert.ok(h.includes('<meta name="fde-day" content="' + id + '">'), id + ' keeps its day id');
    const first = /<script[^>]*\ssrc="([^"]+)"[^>]*>/.exec(h);
    assert.equal(first[0], '<script src="batch-gate.js" data-day="' + id + '" data-version="v2">', id);
    assert.ok(h.indexOf('name="fde-day"') < first.index, id);
    assert.doesNotMatch(read(id + '.html'), /batch-gate|d[1-5]v2|viz\/v2/, id + ' (today\'s page) is untouched');
  }
});

test('AC-V2-5: today\'s chapter names stay as they are; a v2 batch is counted by the v2 pages\' own chapters and checks', () => {
  const w = load('day-part-core.js', 'day-parts.js', 'day-parts-v2.js'), live = plain(w.FDE_DAY_PARTS), v2 = plain(w.FDE_DAY_PARTS_BY_VERSION.v2);
  assert.deepEqual(Object.keys(v2).sort(), IDS);
  for (const id of IDS) {
    const h = read(id + 'v2.html');
    // a chapter's position is its number in the path; the flow and the wrap-up sit between the last chapter and the project
    const at = [...h.matchAll(/<section class="step core"[^>]*data-core="(\d+)"/g)].map((m) => +m[1]);
    assert.deepEqual(v2[id].ch.flatMap((t, i) => (t ? [i] : [])), at, id + ' chapters');
    assert.equal(v2[id].ck.length, Math.max(...v2[id].of) + 1, id + ' checks');
  }
  const P = w.FDE_DAY_PART.partsFor;
  assert.deepEqual(plain(P(live, { v2 }, undefined)), live, 'no batches: today\'s');
  assert.deepEqual(plain(P(live, { v2 }, () => '')), live, 'cohort 2480: today\'s');
  const mine = plain(P(live, { v2 }, (n) => (n < 3 ? 'v2' : '')));
  for (const id of Object.keys(live)) assert.deepEqual(mine[id], IDS.includes(id) ? v2[id] : live[id], id);
  assert.equal(P(live, undefined, (n) => (n < 3 ? 'v2' : '')).w01d1, undefined, 'names missing: the day is left out, never counted by the other page\'s');
});

test('AC-V2-6: a page being left sends nothing to the server', () => {
  const src = read('lesson.js');
  for (const fn of ['sendPart', 'copyEarlierDays']) {
    const body = src.slice(src.indexOf('function ' + fn + '('));
    assert.match(body.slice(0, body.indexOf('return;') + 7), /window\.FDE_LEAVING\) return;/, fn);
  }
  assert.match(OPEN, /window\.FDE_LEAVING = true; location\.replace\(to\);/);
});

test('AC-V2-7: the visualizer plays each day\'s own map: a beat per stop, a line per lit part, every id explained', () => {
  const DT = require(path.join(NEXT, 'viz', 'w3', 'viz-opt-detail.js')), before = JSON.stringify([1, 2, 3, 4, 5].map((d) => DT.DAYS[d]));
  for (const w of [1, 2]) require(path.join(NEXT, 'viz', 'v2', 'w' + w + '-viz-detail.js')).addTo(DT);
  assert.ok(DT.DAYS[1].lanes.length);
  assert.equal(JSON.stringify([1, 2, 3, 4, 5].map((d) => DT.DAYS[d])), before, 'Week 3\'s own detail is unchanged');
  for (const id of IDS) {
    const w = load('viz/v2/' + id + '-viz.js'), map = plain(w.W3VIZ), key = w.W3VIZ_DAY, day = DT.DAYS[key], at = (i, s) => id + ' chapter ' + (i + 1) + ': ' + s;
    assert.equal(key, id.replace('0', ''));
    assert.deepEqual([...day.lanes].sort(), map.nodes.map((n) => n.id).sort(), id + ' lanes');
    assert.equal(day.chapters.length, map.scenes.length, id + ' chapters');
    map.scenes.forEach((s, i) => {
      const stops = (s.p || []).filter((x, j, a) => x !== a[j - 1]), c = day.chapters[i], lit = Array.isArray(s.l) ? s.l : [];
      assert.equal(c.beats.length, stops.length, at(i, 'beats'));
      assert.deepEqual((c.focus || []).map((f) => f.id).sort(), [...lit].sort(), at(i, 'lit parts'));
      for (const b of c.beats) assert.ok(b.k && (b.note || b.code), at(i, 'an empty beat'));
      for (const x of c.beats.concat(c.focus || [])) {
        for (const ref of x.ids || []) assert.ok(DT.GLOSS[ref], at(i, ref + ' isn\'t explained'));
        for (const ref of ((x.note || '') + ' ' + (x.t || '')).match(/\b(PB|TM)-[A-Z]+-\d+/g) || []) assert.ok((x.ids || []).includes(ref), at(i, ref + ' is named without its explanation'));
      }
    });
    const h = read(id + 'v2.html');
    assert.ok(h.includes('viz/v2/' + id + '-viz.js') && h.includes('viz/v2/w' + +id.slice(1, 3) + '-viz-detail.js'), id + ' loads its own map and detail');
    assert.doesNotMatch(h, /viz\/w3\/w03d/, id + ' loads no Week 3 map');
  }
});

test('AC-V2-8: titles are written once, links stay inside the version, and every linked file is here', () => {
  for (const id of IDS) {
    const h = read(id + 'v2.html'), d = VERSIONS.v2[+id.slice(1, 3)].days[+id[4] - 1];
    assert.ok(h.includes('<h1 id="lesson-title">' + d.t + '</h1>'), id + ' title');
    for (const m of h.matchAll(/(?:href|src)="(w0[12]d[1-5])(v\d)?(?:-data)?\.(?:html|js)/g)) assert.equal(m[2], 'v2', id + ' links ' + m[0]);
    for (const m of h.matchAll(/(?:href|src)="(?!https?:|#|mailto:|data:)([^"?#]+)/g)) assert.ok(fs.existsSync(path.join(NEXT, m[1])), id + ' links a missing file: ' + m[1]);
  }
});

test('AC-V2-9: Weeks 1 and 2 use the program\'s gateway keys from the first day, through ChatAnthropic', () => {
  const all = IDS.map((id) => read('tools/v2/' + id + '.html')).join('\n');
  assert.match(all, /ChatAnthropic/);
  assert.match(all, /claude-haiku-5-5/);
  assert.doesNotMatch(all, /ChatBedrock|boto3|bedrock-runtime|anthropic\.Anthropic\(|from anthropic import|short-lived key/i, 'no direct API calls: the anthropic package is imported only for its error names');
});

test('AC-V2-10: no draft notes, trainer notes or old names reach a page', () => {
  const files = IDS.flatMap((id) => [id + 'v2.html', id + 'v2-data.js', 'tools/v2/' + id + '.html', 'viz/v2/' + id + '-viz.js', 'board/specs/' + id + '-flow.js']).concat('viz/v2/w1-viz-detail.js', 'viz/v2/w2-viz-detail.js', 'day-parts-v2.js', 'change.js', 'batch-gate.js');
  for (const f of files) {
    const t = read(f);
    assert.doesNotMatch(t, /\u2014|\u2013/, f + ': a long dash');
    assert.doesNotMatch(t, /\b2463\b|\bTODO\b|\bTBD\b|lorem ipsum|trainer note|answer key|must-haves?\b/i, f);
    assert.doesNotMatch(t, /sk-ant-|AKIA[0-9A-Z]{8}|videos\.jestercharles\.com\/draft/, f);
  }
});

test('AC-V2-11: the words pass the content check, with one chapter over the length limit', () => {
  const { checkDay } = require(path.join(NEXT, 'tools', 'content-check.cjs'));
  // Kept as Charles read it in the draft: setup, first call and the key's limits belong together on Day 1. It may not grow.
  const LONG = { w01d1: /^your-first-call: required chapter is (\d+) words on (AWS|GCP) \(max 260\)$/ };
  for (const id of IDS) {
    const left = checkDay(id + 'v2').errors.filter((e) => { const m = LONG[id] && LONG[id].exec(e); return !(m && +m[1] <= 341); });
    assert.deepEqual(left, [], id);
  }
});
