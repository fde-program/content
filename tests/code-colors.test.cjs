'use strict';
// Lesson code in VS Code's colors with bracket pairs (Charles, Dec 13: "Colorize the code like vscode as if it were on a
// monaco editor with colorized brackets and everything"; Dec 23: Week 3's code "didn't get colorized like we had planned").
// next/code-colors.js holds the one scanner the lessons and the trainer desk's file viewer share.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const C = require('../next/code-colors.js');
const lib = require('../next/tools/lesson-lib.cjs');

const PAGES = fs.readdirSync(path.join(ROOT, 'next')).filter((f) => /^w0[1-5]d[1-5]\.html$/.test(f)).sort();
const blocksOf = (page) => {
  const html = read('next/' + page);
  const pres = [...html.matchAll(/<pre>(?:<code(?: data-lang="([a-z]+)")?>)?([^<]*)(?:<\/code>)?<\/pre>/g)].map((m) => ({ page, label: m[1] || '', text: lib.decode(m[2]) }));
  assert.equal(pres.length, (html.match(/<pre\b/g) || []).length, page + ': every block is plain text in the page');
  const snips = [...html.matchAll(/ data-snippet="([^"]*)"/g)].map((m) => ({ page, label: '', text: lib.decode(m[1]) }));
  return pres.concat(snips);
};
const BLOCKS = PAGES.flatMap(blocksOf);
const color = (text, lang) => {
  const st = { blk: '', d: 0 };
  return text.split('\n').map((l) => C.scanLine(l, C.langSpec(lang), st));
};
const parts = (t, lang) => color(t, lang || 'python').flat().filter((x) => x.c).map((x) => x.c + ':' + x.t);

test('every lesson page loads the colors after its demos, so spot-the-problem code is painted too', () => {
  assert.equal(PAGES.length, 25);
  for (const f of ['tools/lesson.tpl.html'].concat(PAGES)) {
    assert.match(read('next/' + f), /<script src="demos\.js"><\/script>\n<script src="code-colors\.js"><\/script>/, f);
  }
});

test('coloring never changes a character of a lesson\'s code', () => {
  let painted = 0;
  for (const b of BLOCKS) {
    const lang = C.langOf(b.text, b.label);
    if (!lang) continue;
    assert.ok(C.langSpec(lang), b.page + ': ' + lang + ' has colors');
    assert.equal(color(b.text, lang).map((l) => l.map((x) => x.t).join('')).join('\n'), b.text, b.page);
    painted++;
  }
  assert.ok(painted > 100, painted + ' blocks painted');
});

test('Python is read as Python, and text that is not code stays plain', () => {
  for (const b of BLOCKS) {
    const lang = C.langOf(b.text, b.label);
    if (b.label) assert.ok(lang, b.page + ': a labelled block is painted');
    if (/^(from \S+ import |import \w+$|@tool|def \w+\(|class \w+\()/m.test(b.text)) assert.equal(lang, 'python', b.page + ': ' + b.text.slice(0, 60));
    if (/^(Story:|Read my |Review |Search this repo|Find every|Do an adversarial|Look at my|SYSTEM |Summarize )/.test(b.text)) assert.equal(lang, '', b.page + ': ' + b.text.slice(0, 60));
  }
  assert.equal(C.langOf('Given a clerk, when they ask, then the reply gives its status.\nreturn null; never guess'), '');
  assert.equal(C.langOf('model -> asks for [(\'get_permit\', {})]\ntools -> {"id": 1}'), '', 'a printed run');
  assert.equal(C.langOf('Check these:\n1. Approval middleware with\n   interrupt_mode="per_call"'), '', 'a prompt that quotes code');
  assert.equal(C.langOf('# never committed\nTRACING=true   # on\nKEY=...'), 'bash', 'a .env file');
  assert.equal(C.langOf('{\n "a": 1\n}'), 'json');
  assert.equal(C.langOf('// a comment\nMERGE (c:Case {id: 1})', 'sql'), 'cypher', 'Week 5 labels its graph queries sql');
  assert.equal(C.langOf('SELECT 1', 'sql'), 'sql');
});

test('Python reads as VS Code shows it: imports, types, calls, variables, f-strings, bracket pairs', () => {
  assert.deepEqual(parts('from langchain.tools import tool'), ['ct:from', 'va:langchain', 'va:tools', 'ct:import', 'va:tool']);
  assert.deepEqual(parts('def get_permit(permit_id: str) -> dict:'), ['kw:def', 'fn:get_permit', 'b0:(', 'va:permit_id', 'ty:str', 'b0:)', 'ty:dict']);
  assert.deepEqual(parts('model=ChatAnthropic(model=settings.MODEL)'), ['va:model', 'ty:ChatAnthropic', 'b0:(', 'va:model', 'va:settings', 'b0:)']);
  assert.deepEqual(parts('f"req-{uuid4().hex[:8]}\\n"'), ['kw:f', 'st:"req-', 'b0:{', 'fn:uuid4', 'b1:(', 'b1:)', 'va:hex', 'b1:[', 'nu:8', 'b1:]', 'b0:}', 'es:\\n', 'st:"']);
  assert.deepEqual(parts('r"^LK-P-\\d{4}$"'), ['kw:r', 'st:"^LK-P-', 'st:\\d', 'st:{4}$"']);
  assert.deepEqual(parts('x = """a {b}\nc"""\nif y:'), ['va:x', 'st:"""', 'st:a {b}', 'st:c"""', 'ct:if', 'va:y'], 'a long string carries over lines');
  assert.deepEqual(parts('{"a": [(1)]}'), ['b0:{', 'st:"a"', 'b1:[', 'b2:(', 'nu:1', 'b2:)', 'b1:]', 'b0:}']);
});

// A page's worth of DOM: enough for paint().
function el(tag, text) {
  const kids = text === undefined ? [] : [{ textContent: text }], attrs = {}, classes = new Set();
  const node = { tag, kids, attrs, ownerDocument: null,
    get children() { return kids.filter((k) => k.tag); },
    get textContent() { return kids.map((k) => k.textContent).join(''); },
    set textContent(v) { kids.length = 0; if (v) kids.push({ textContent: v }); },
    set className(v) { v.split(' ').forEach((c) => classes.add(c)); }, get className() { return [...classes].join(' '); },
    classList: { contains: (c) => classes.has(c), add: (c) => classes.add(c) },
    appendChild(k) { if (k.tag === '#frag') kids.push(...k.kids); else kids.push(k); return k; },
    querySelector: (t) => kids.find((k) => k.tag === t) || null,
    getAttribute: (a) => (a in attrs ? attrs[a] : null), setAttribute(a, v) { attrs[a] = String(v); } };
  node.ownerDocument = { createElement: (t) => el(t), createTextNode: (t) => ({ textContent: t }), createDocumentFragment: () => el('#frag') };
  return node;
}

test('painting keeps the block\'s text and line breaks, happens once, and leaves plain text alone', () => {
  for (const b of BLOCKS) {
    const pre = el('pre', b.text), was = C.langOf(b.text);
    assert.equal(C.paint(pre), !!was, b.page);
    assert.equal(pre.textContent, b.text, b.page + ': what a learner copies is unchanged');
    if (!was) { assert.equal(pre.className, ''); continue; }
    assert.equal(pre.className, 'ed');
    assert.equal(pre.querySelector('code').kids.length, b.text.split('\n').length, 'one row per line');
    assert.equal(C.paint(pre), false, 'a second pass does nothing');
  }
  const done = el('pre'); done.appendChild(el('code')).appendChild(el('span', 'x = 1'));
  assert.equal(C.paint(done), false, 'code someone else already marked up');
});

test('it reads and saves nothing of a learner\'s, and writes no HTML', () => {
  const js = read('next/code-colors.js').replace(/\/\*[\s\S]*?\*\/|\/\/ [^\n]*/g, '');
  assert.doesNotMatch(js, /localStorage|sessionStorage|fetch\(|XMLHttp|innerHTML|\.id\s*=|cookie/);
});

test('every color has a rule and a token in both themes, and reads at 4.5 to 1 or better', () => {
  const shell = read('next/shell.css'), css = read('next/lesson.css');
  const sets = [shell.slice(shell.indexOf(':root {'), shell.indexOf('@media (prefers-color-scheme: dark)')), shell.slice(shell.indexOf('@media (prefers-color-scheme: dark)'), shell.indexOf(':root[data-theme="dark"] {')), shell.slice(shell.indexOf(':root[data-theme="dark"] {'))]
    .map((s) => Object.fromEntries([...s.matchAll(/--code-([a-z0-9]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]])));
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  assert.deepEqual(sets[1], sets[2], 'the system setting and the switch give the same dark colors');
  const used = new Set(BLOCKS.flatMap((b) => { const l = C.langOf(b.text, b.label); return l ? color(b.text, l).flat().map((x) => x.c) : []; }).filter(Boolean));
  assert.ok(used.size >= 11, [...used].join(' '));
  for (const c of used) assert.ok(css.includes('.cc-' + c + ' { color: var(--code-' + c + '); }'), c + ' has a rule');
  for (const s of [sets[0], sets[1]]) {
    assert.deepEqual(Object.keys(s).sort(), ['b0', 'b1', 'b2', 'bg', 'cm', 'ct', 'es', 'fn', 'kw', 'ln', 'nu', 'pr', 'st', 'text', 'ty', 'va']);
    for (const [k, v] of Object.entries(s)) if (k !== 'bg') assert.ok(ratio(v, s.bg) >= 4.5, k + ' ' + v + ' on ' + s.bg + ' is ' + ratio(v, s.bg).toFixed(2));
  }
});

test('the trainer desk uses the same scanner and the same one list of colors, and reads at 4.5 to 1 on every line it paints', () => {
  const page = read('next/trainer.html');
  assert.match(page, /<script src="code-colors\.js"><\/script>\n<script src="\.\.\/assets\/js\/trainer-final-pr\.js"><\/script>/);
  require('../assets/js/trainer-final-pr.js');
  assert.equal(globalThis.FDETrainerFinalPR._test.scanLine, C.scanLine);
  const desk = read('assets/css/trainer-desk.css'), shell = read('next/shell.css'), dark = shell.indexOf('@media (prefers-color-scheme: dark)');
  assert.doesNotMatch(desk + read('next/trainer.css') + shell, /--sx-|--code-[a-z0-9]+:(?=[^}]*\.fp8)/, 'no second list');
  const rules = Object.fromEntries([...desk.matchAll(/\.fp8 \.cc-([a-z0-9]+) \{ color: color-mix\(in srgb, var\(--code-([a-z0-9]+)\) (\d+)%, var\(--code-text\)\); \}/g)].map((m) => { assert.equal(m[1], m[2]); return [m[1], Number(m[3]) / 100]; }));
  const tint = (k, t) => Number(new RegExp('\\.fp8 \\.ln\\[data-k="' + k + '"\\] \\{ background: color-mix\\(in srgb, var\\(--' + t + '\\) (\\d+)%, transparent\\); \\}').exec(desk)[1]) / 100;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, p) => a.map((x, i) => x * p + b[i] * (1 - p));
  const lum = (c) => c.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const part of [shell.slice(shell.indexOf(':root {'), dark), shell.slice(dark)]) {
    const of = (n) => rgb(new RegExp('--' + n + ':\\s*(#[0-9a-f]{6})', 'i').exec(part)[1]);
    const names = [...new Set([...part.matchAll(/--code-([a-z0-9]+):/g)].map((m) => m[1]))].filter((n) => !['bg', 'text', 'ln'].includes(n));
    assert.deepEqual(Object.keys(rules).sort(), names.sort(), 'every color on the list has its rule here');
    const base = of('surface-1');
    const grounds = { plain: base, quote: of('surface-2'), added: mix(of('healthy'), base, tint('add', 'healthy')), removed: mix(of('fault'), base, tint('del', 'fault')) };
    for (const [g, bg] of Object.entries(grounds)) {
      for (const n of names) { const r = ratio(mix(of('code-' + n), of('code-text'), rules[n]), bg); assert.ok(r >= 4.5, n + ' on ' + g + ' is ' + r.toFixed(2)); }
      for (const n of ['code-text', 'text-muted']) { const r = ratio(of(n), bg); assert.ok(r >= 4.5, n + ' on ' + g + ' is ' + r.toFixed(2)); }
    }
  }
});
