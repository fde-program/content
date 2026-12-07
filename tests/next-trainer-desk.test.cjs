'use strict';
// AC-TDESK-1..6: the trainer desk in the new design (next/trainer.html), Charles's ask Dec 7:
// "trainer desk still links me to the old page design, we should have the new page up and running
// to the design we put together". Reference: the direction D mockup d/trainer.html + d/trainer.css.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const page = read('next/trainer.html');

test('AC-TDESK-1: the old trainer.html forwards to the new desk, keeping ?learner=…&change=… and the #hash', () => {
  const old = read('trainer.html');
  const js = /<script>\n([\s\S]*?)<\/script>/.exec(old)[1];
  for (const [search, hash] of [['', ''], ['?learner=abc&change=c1', ''], ['', '#learner-0123abcd'], ['?learner=a&escalation=e', '#x']]) {
    let went = null;
    vm.runInNewContext(js, { window: { location: { search, hash, replace(u) { went = u; } } } });
    assert.equal(went, 'next/trainer.html' + search + hash);
  }
  assert.match(old, /<noscript><meta http-equiv="refresh" content="0; url=next\/trainer\.html"><\/noscript>/, 'without JavaScript too');
  assert.match(old, /<a href="next\/trainer\.html">Open the trainer desk<\/a>/);
  assert.doesNotMatch(old, /trainer-desk\.js|roster\.js/, 'the old page loads no desk code');
});

test('AC-TDESK-2: every way in points at the new desk', () => {
  assert.match(read('next/learner.js'), /a\.href = ROOT \+ "next\/trainer\.html";/, 'the Trainer desk link on new pages');
  const auth = read('assets/js/auth.js');
  assert.match(auth, /let href = "next\/trainer\.html";/, 'the Trainer link on old pages');
  assert.match(auth, /replace\(\/index\\\.html\$\/, "next\/trainer\.html"\)/, 'from old subfolders too');
  // bell links (/trainer, /trainer/leads?learner=…) resolve relative to the page: from a new page that is next/trainer.html,
  // from an old page the root trainer.html, which forwards with the query kept (AC-TDESK-1).
  assert.match(read('assets/js/notifications.js'), /"\/trainer": "trainer\.html", "\/trainer\/leads": "trainer\.html"/);
  assert.ok(fs.existsSync(path.join(ROOT, 'next', 'trainer.html')));
});

test('AC-TDESK-3: the desk page is a D shell page and links no old page', () => {
  assert.match(page, /<link rel="stylesheet" href="shell\.css">/);
  assert.match(page, /localStorage\.getItem\("fde-d:theme"\)/, 'D theme before paint');
  assert.match(page, /<header class="topbar material">/);
  assert.match(page, /<a class="brand" href="index\.html"/);
  assert.match(page, /<span class="tr-role">Trainer<\/span>/, 'the role pill (d/trainer.html)');
  assert.match(page, /<body data-page="trainer" data-no-ask>/, 'no Ask button on the desk, as in the mockup');
  const hrefs = [...page.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(hrefs.filter((h) => /^\.\.\/.*\.html|weeks\//.test(h)), [], 'no old pages');
  assert.doesNotMatch(page, /Run the accepted Week 1–10 map/, 'the old launch card is gone; the mockup has none');
  for (const s of ['shell.js', '../assets/js/auth.js', '../assets/js/trainer-ui.js', '../assets/js/trainer-leads.js', '../assets/js/trainer-desk.js', '../assets/js/trainer-email-signin.js', '../assets/js/trainer-alert-test.js']) {
    assert.ok(page.includes('src="' + s + '"'), s);
  }
});

test('AC-TDESK-4: the desk head follows the mockup: today as the kicker, one h1, then the cohort, Holidays and Announce', () => {
  require('../assets/js/trainer-desk.js');
  const desk = globalThis.FDETrainerDesk._test;
  const el = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  Object.assign(desk.state, { el, cohorts: [{ slug: 'C12', label: 'Cohort 12', start: '2026-12-07', holidays: [] }], cohort: 'C12', today: '2026-12-09',
    learners: [{ id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', name: 'Test Learner', role: 'learner', cohort: 'C12', furthestDay: 1, lastActive: '2026-12-07' }] });
  globalThis.FDETrainerLeads = { forLearner: () => ({ changes: [], escalations: [], markers: [], scope: false }), urgent: () => false };
  desk.render();
  const h = el.innerHTML;
  assert.match(h, /<div class="dk-head"><div><p class="dk-sub" id="dk-today">Wednesday, Dec 9 · Cohort 12 is on Week 1, Day 3<\/p><h1 class="dk-h" id="dk-title">Trainer desk<\/h1><\/div>/);
  assert.equal((h.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(h, /<select id="dk-cohort">/);
  assert.match(h, /class="btn btn-quiet" id="dk-sched"/);
  assert.match(h, /class="btn btn-primary" id="dk-banner"/, 'Announce is the one orange action (d/trainer.css)');
  assert.match(h, /<h2 class="dk-sec-h" id="dk-alerts-h">Needs you/);
  delete globalThis.FDETrainerLeads;
});

test('AC-TDESK-5: every old token the desk styles use resolves to a D token on the desk page', () => {
  const shell = read('next/shell.css'), css = read('next/trainer.css');
  const defined = new Set([...shell.matchAll(/(--[\w-]+)\s*:/g), ...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const used = new Set();
  for (const f of ['assets/css/trainer-desk.css', 'next/trainer.css']) for (const m of read(f).matchAll(/var\((--[\w-]+)/g)) used.add(m[1]);
  for (const m of page.matchAll(/var\((--[\w-]+)/g)) used.add(m[1]);
  const local = new Set(['--tone', '--pc', '--n']); // set per element by the desk script
  const missing = [...used].filter((v) => !defined.has(v) && !local.has(v));
  assert.deepEqual(missing, [], 'tokens with no value on the desk page');
  assert.match(css, /body\[data-page="trainer"\] \{\n  --ink: var\(--text\);/, 'the bridge is scoped to the desk page');
});

test('AC-TDESK-6: the tabs, cards and tables take the mockup look', () => {
  const css = read('next/trainer.css');
  assert.match(css, /\.tr-tab\[aria-selected="true"\]::after \{[^}]*background: var\(--text\)/, 'underline in text colour (d/trainer.css .tabs)');
  assert.match(css, /\.tr-card \{[^}]*border-radius: var\(--r-panel\);[^}]*box-shadow: none;/, 'flat cards (d/trainer.css .card)');
  assert.match(css, /\.dk-col\.is-today \{[^}]*box-shadow: inset 0 0 0 2px var\(--accent\);/, 'today column (d/trainer.css .bd-col.is-today)');
  assert.match(css, /\.dk-al \{[^}]*border-top: 3px solid var\(--tone/, 'Needs you cards with a top rule (d/trainer.css .al)');
  assert.match(css, /\.dk-dlg::backdrop \{ background: var\(--scrim\); \}/, 'dialogs (d/trainer.css .dlg)');
});
