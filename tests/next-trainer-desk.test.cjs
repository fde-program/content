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
  // bell links (/trainer, /trainer/leads?learner=…) open next/trainer.html from every page, with the query kept (AC-TDESK-1).
  assert.match(read('assets/js/notifications.js'), /"\/trainer": "trainer\.html", "\/trainer\/leads": "trainer\.html"/);
  assert.ok(fs.existsSync(path.join(ROOT, 'next', 'trainer.html')));
});

test('AC-TDESK-3: the desk page is a D shell page and links no old page', () => {
  assert.match(page, /<link rel="stylesheet" href="shell\.css">/);
  assert.match(page, /localStorage\.getItem\("fde-d:theme"\)/, 'D theme before paint');
  assert.match(page, /<header class="topbar material">/);
  assert.match(page, /<a class="brand" href="index\.html"/);
  // Charles, Dec 8: the desk should not feel like a different nav bar from the rest of the platform, so it carries
  // the shared top bar (same links and Search as news.html) plus its own Trainer desk link; no separate role pill.
  assert.doesNotMatch(page, /class="tr-role"/, 'no role pill: the avatar menu already says Trainer');
  const navOf = (html) => /<nav class="topnav"[\s\S]*?<\/nav>/.exec(html)[0];
  const shared = navOf(read('next/news.html')).replace(/ aria-current="page"/, '').replace(/\s*<\/nav>$/, '');
  assert.equal(navOf(page), shared + '\n      <a href="trainer.html" class="trainer-nav" aria-current="page">Trainer desk</a>\n    </nav>', 'the shared links, then Trainer desk');
  assert.match(page, /<button type="button" class="search-btn" data-palette-open/, 'Search, as on every other page');
  assert.match(page, /<body data-page="trainer" data-no-ask>/, 'no Ask button on the desk, as in the mockup');
  const hrefs = [...page.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(hrefs.filter((h) => /^\.\.\/.*\.html|weeks\//.test(h)), [], 'no old pages');
  assert.doesNotMatch(page, /Run the accepted Week 1–10 map/, 'the old launch card is gone; the mockup has none');
  for (const s of ['shell.js', '../assets/js/auth.js', '../assets/js/trainer-ui.js', '../assets/js/trainer-leads.js', '../assets/js/trainer-desk.js', '../assets/js/trainer-email-signin.js', '../assets/js/trainer-logins.js', '../assets/js/trainer-alert-test.js']) {
    assert.ok(page.includes('src="' + s + '"'), s);
  }
});

test('AC-TDESK-4: the desk is one bar: one h1 for screen readers, then the cohort, Configure cohort and Announce', () => {
  require('../assets/js/trainer-desk.js');
  const desk = globalThis.FDETrainerDesk._test;
  const el = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  Object.assign(desk.state, { el, cohorts: [{ slug: 'C12', label: 'Cohort 12', start: '2026-12-07', holidays: [] }], cohort: 'C12', today: '2026-12-09',
    learners: [{ id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', name: 'Test Learner', role: 'learner', cohort: 'C12', furthestDay: 1, lastActive: '2026-12-07' }] });
  globalThis.FDETrainerLeads = { forLearner: () => ({ changes: [], escalations: [], markers: [], scope: false }), urgent: () => false };
  const bridge = { tools: { ...el }, week: { ...el } };
  desk.state.bridge = bridge;
  desk.render();
  const h = el.innerHTML, tools = bridge.tools.innerHTML;
  assert.equal((page.match(/'<h1 class="vh" id="dk-title">Trainer desk<\/h1>'/g) || []).length, 1, 'one h1, kept for screen readers');
  assert.doesNotMatch(h + tools + bridge.week.innerHTML, /<h1|page-head/);
  assert.match(tools, /<b class="dk-co" id="dk-co">Cohort 12<\/b>/, 'one cohort is a name, not a picker');
  assert.match(tools, /class="btn" id="dk-sched">.*Configure cohort<\/button>/);
  assert.match(tools, /class="btn" id="dk-banner">.*Announce<\/button>/);
  assert.doesNotMatch(h + tools, /btn-primary/, 'nothing on the Roster is solid');
  assert.match(bridge.week.innerHTML, /<h2 class="dk-wk-h">Week 1<\/h2>/);
  desk.state.bridge = null;
  // One list beside the board says who needs you, and the circle keeps its mark.
  assert.match(h, /<section class="dk-nd" aria-labelledby="dk-nd-h"><div class="dk-nd-in"><h2 class="dk-nd-h" id="dk-nd-h">1 needs you<\/h2>/);
  assert.match(h, /aria-label="Where everyone is, Weeks 1 and 2"/);
  assert.match(h, /<button type="button" class="dk-lc"[^>]* data-open="a{32}" data-need="(urgent|soon)" data-tip="Test Learner: [^"]+"[^>]* aria-label="Test Learner, needs you: [^"]+"/);
  assert.match(h, /<span class="dk-lc-nd" aria-hidden="true">!<\/span>/);
  delete globalThis.FDETrainerLeads;
});

test('AC-TDESK-5: every old token the desk styles use resolves to a D token on the desk page', () => {
  const shell = read('next/shell.css'), css = read('next/trainer.css');
  const defined = new Set([...shell.matchAll(/(--[\w-]+)\s*:/g), ...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const used = new Set();
  for (const f of ['assets/css/trainer-desk.css', 'next/trainer.css']) for (const m of read(f).matchAll(/var\((--[\w-]+)/g)) used.add(m[1]);
  for (const m of page.matchAll(/var\((--[\w-]+)/g)) used.add(m[1]);
  const local = new Set(['--tone', '--pc', '--n', '--p']); // set per element by the desk script (--p: share of a day read)

  const missing = [...used].filter((v) => !defined.has(v) && !local.has(v));
  assert.deepEqual(missing, [], 'tokens with no value on the desk page');
  assert.match(css, /body\[data-page="trainer"\] \{\n  --ink: var\(--text\);/, 'the bridge is scoped to the desk page');
});

test('AC-TDESK-6: the tabs, cards and tables take the mockup look', () => {
  const css = read('next/trainer.css');
  assert.match(page, /class="tabrow tr-tabs" role="tablist"/, 'the shared row of tabs (next/shell.css .tabrow)');
  assert.match(css, /\.tr-card \{[^}]*border-radius: var\(--r-panel\);[^}]*box-shadow: none;/, 'flat cards (d/trainer.css .card)');
  assert.match(css, /\.dk-col\.is-today \{ background: var\(--surface-2\); border-bottom-color: var\(--accent\);/, 'today is shaded with one accent line');
  assert.match(css, /\.dk-lc-nd \{ position: absolute; top: -6px; right: -7px;[^}]*background: var\(--nd\);/, 'Needs you is a mark on the circle (Charles, Dec 10)');
  assert.match(css, /\.dk-lc\[data-need="urgent"\] \{ --nd: var\(--fault\); \}/, 'red when urgent, amber otherwise');
  assert.match(css, /\.dk-dlg::backdrop \{ background: var\(--scrim\); \}/, 'dialogs (d/trainer.css .dlg)');
});

// AC-TDESK-7..11: behaviour checked against the mockup's script, d/trainer.js (Dec 7). Only what the
// backend already serves is built: pace, section ticks and last active come from /trainer/overview
// (furthestDay, lastActive, weeklyInterviewDone) and the cohort's dates; the fork from
// /trainer/leads/learner (forks[]). Nudges, one-on-ones, weekly designs, deliverable reviews and the
// code review have no service yet and stay unbuilt.
function freshDesk() {
  delete require.cache[require.resolve('../assets/js/trainer-desk.js')];
  require('../assets/js/trainer-desk.js');
  const D = globalThis.FDETrainerDesk;
  Object.assign(D._test.state, { cohorts: [{ slug: 'C12', label: 'Cohort 12', start: '2026-12-07', holidays: [] }, { slug: 'C14', label: 'Cohort 14' }], cohort: 'C12', today: '2026-12-10' });
  return D;
}

test('AC-TDESK-7: the roster gets pace, the section ticks and last active from the desk (mockup renderRoster)', () => {
  const D = freshDesk();
  const on = D.rosterInfo({ id: 'a', name: 'A B', role: 'learner', cohort: 'C12', furthestDay: 4, lastActive: '2026-12-10' });
  assert.deepEqual([on.pace.k, on.pace.w, on.last], ['on', 'On pace', 'Today']);
  assert.match(on.ticks, /role="img" aria-label="Foundation AI Engineering: 4 of 10 days done"/);
  assert.equal((on.ticks.match(/<i class="done/g) || []).length, 4, 'one filled tick per finished day');
  assert.equal((on.ticks.match(/ now"/g) || []).length, 1, 'today is marked once');
  const behind = D.rosterInfo({ id: 'b', name: 'C D', role: 'learner', cohort: 'C12', furthestDay: 1, lastActive: '2026-12-10' });
  assert.equal(behind.pace.k, 'behind');
  assert.equal(D.rosterInfo({ id: 'p', name: 'Practice', role: 'practice', cohort: 'C12', furthestDay: 1 }), null, 'practice logins get no pace');
  assert.equal(D.rosterInfo({ id: 'c', name: 'E F', role: 'learner', cohort: 'C14', furthestDay: 1 }), null, 'no start date, no pace');
});

// AC-TDESK-8, updated Dec 9 (roster-cleanup draft 4, his "draft looks great"): a filter section in place of the chips.
test('AC-TDESK-8: roster filters, and the interview count opens the roster filtered (mockup data-filter)', () => {
  for (const id of ['ovf-pace', 'ovf-act', 'ovf-iv', 'ovf-work']) assert.match(page, new RegExp('<label class="fl">[A-Za-z ]+<select id="' + id + '">'), id);
  assert.match(page, /<option value="behind">Behind or inactive<\/option><option value="stuck">Inactive 2\+ days<\/option>/);
  assert.match(page, /<option value="quiet">Not in the last 60 days<\/option>/);
  assert.match(page, /<option value="back">A ticket sent back<\/option><option value="none">No tickets yet<\/option>/);
  assert.match(page, /<label class="chk"><input type="checkbox" id="ovf-hid"> Show hidden learners<\/label>/);
  assert.match(page, /count\.textContent = "Showing " \+ rows\.length \+ " of " \+ inCohort\.length;/);
  assert.doesNotMatch(page, /data-ovf=/, 'the old chips are gone');
  assert.match(page, /<th scope="col" id="ov-sec-h">This section<\/th><th scope="col">Pace<\/th><th scope="col">Last active<\/th><th scope="col" id="ov-iv-h">AI interview<span class="vh">, this week<\/span><\/th>/);
  assert.match(page, /roster: function \(cohort, filter\) \{\n\s+if \(filter === "behind" \|\| filter === "due"\) setOvFilter\(filter === "due" \? \{ iv: "due" \} : \{ pace: "behind" \}\);/);
  assert.match(page, /deskUpdate\(\);\s+\/\/ the desk first/, 'the roster renders after the desk has the dates');
  const desk = read('assets/js/trainer-desk.js');
  assert.doesNotMatch(desk, /more in the roster/, 'the list scrolls, so no overflow link');
  assert.match(desk, /data-roster="due">' \+ words \+ '<span class="vh">, show the ' \+ owe \+ " who still owe this week’s AI interview<\/span>/);
  assert.match(desk, /S\.bridge\.roster\(S\.cohort, b\.getAttribute\("data-roster"\)\)/);
});

test('AC-TDESK-9: the learner Overview compares last week with this week, and has no block of section totals', () => {
  const D = freshDesk();
  globalThis.FDETrainerLeads = { forLearner: () => ({ changes: [], escalations: [], markers: [], scope: false }), urgent: () => false };
  D._test.state.today = '2026-12-16';
  const html = D._test.learnerHTML({ id: 'a', name: 'A B', role: 'learner', cohort: 'C12', furthestDay: 7, dayPct: { w02d3: 40 } }, null, 'overview', true);
  assert.match(html, /<h3>Last week <span>Week 1<\/span><\/h3><b class="num">100%<span class="vh"> of its lessons read<\/span><\/b><\/div><span class="sp-bar"><i style="width:100%"><\/i><\/span>/);
  assert.match(html, /<h3>This week <span>Week 2<\/span><\/h3><b class="num">48%<span class="vh"> of its lessons read<\/span><\/b><\/div><span class="sp-bar"><i style="width:48%"><\/i><\/span>/);
  assert.match(html, /<dt>Lessons<\/dt><dd><b>2 of 5<\/b><\/dd>/);
  assert.match(html, /<dt>Furthest finished<\/dt><dd>Week 2, Day 2<\/dd>/);
  assert.doesNotMatch(html, /Sections|overall/i, 'no section totals and no overall progress');
});

test('AC-TDESK-10: Their repo shows the linked fork, read by the backend, and nothing guessed (mockup Client work)', () => {
  const D = freshDesk();
  const r = D._test.repoHTML;
  assert.match(r(null), /can’t be read right now/);
  assert.match(r({ forks: [] }), /No fork linked yet\./);
  const ok = r({ forks: [{ client: 'juniper-vale', repo: 'fde-program/AB-fde-pc-insurance-modernization', readable: true, aheadBy: 7,
    pulls: [{ number: 3, title: 'Claims intake <b>', head: 'feat/intake', base: 'main' }] }] });
  assert.match(ok, /Juniper Vale: <a href="https:\/\/github\.com\/fde-program\/AB-fde-pc-insurance-modernization" target="_blank" rel="noopener noreferrer">/);
  assert.match(ok, /<dt>Commits ahead of the original<\/dt><dd>7<\/dd>/);
  assert.match(ok, /<dt>Open pull requests<\/dt><dd>1<\/dd>/);
  assert.match(ok, /#3 Claims intake &lt;b&gt; <span class="dk-muted">feat\/intake into main<\/span>/, 'learner-written titles are escaped');
  const bad = r({ forks: [{ client: 'morrowfield', repo: 'javascript:alert(1)', readable: false, reason: 'private' }] });
  assert.doesNotMatch(bad, /<a /, 'no link unless it is owner/repo');
  assert.match(bad, /Their fork is private, so you can't see it\./);
});

test('AC-TDESK-11: the new parts take the mockup look', () => {
  const css = read('next/trainer.css');
  for (const rule of ['.dk-ticks {', '.dk-ticks i.now { height: 16px; background: var(--accent); }', '.tr-pace::before {', '.wkc .sp-bar {', '.dk-cw-stats {']) {
    assert.ok(css.includes(rule), rule);
  }
});

// AC-TDESK-12..15: Charles, Dec 7 (17:29): "the bottom section still looks pretty poor. It doesn't look like anything
// like how we initially designed ... whenever we're updating pages, we should always be referencing that design."
// The Roster, Logins and Admin tabs and the learner panel are rebuilt on the mockup's own markup:
// d/trainer.js renderRoster, renderLogins, renderOwner and drawLearner (fde-program/site-redesign-d).
test('AC-TDESK-12: Roster is the mockup roster: a .filt section, then a .tbl-wrap table.rt whose names open the learner', () => {
  assert.match(page, /'<div class="filt" role="search" aria-label="Filter the roster">' \+/);
  assert.match(page, /'<div class="tbl-wrap">' \+\n\s+'<table class="rt" id="ov-tbl"/);
  // Draft 4 drops System design best; Client work adds ticket counts (GET /trainer/ticket-counts, counts only).
  assert.match(page, /<th scope="col">Learner<\/th><th scope="col" id="ov-sec-h">This section<\/th><th scope="col">Pace<\/th><th scope="col">Last active<\/th><th scope="col" id="ov-iv-h">AI interview<span class="vh">, this week<\/span><\/th><th scope="col" id="ov-tk-h">Tickets<span class="vh">, this week<\/span><\/th><th scope="col">Pull request<\/th>/);
  assert.doesNotMatch(page, /System design best|l\.sdBest/);
  // Draft 4 (roster-cleanup Main.dc.html:138): tickets get their own "Tickets, week N" column, in the draft's words.
  assert.match(page, /'<td>' \+ \(l\.role === "practice" \? na : ticketWord\(l\)\) \+ '<\/td>' \+\n\s+'<td>' \+ \(i \? prCell\(i\) : na\) \+ '<\/td><\/tr>'/);
  assert.match(page, /if \(!t\.reviewed\) return nothing\("No tickets yet"\);/);
  assert.match(page, /tkh\.innerHTML = 'Tickets<span class="vh">, ' \+ \(wk && filter !== "__all" \? "week " \+ wk : "this week"\) \+ "<\/span>";/);
  assert.match(page, /deskApi\("\/trainer\/ticket-counts\?cohort=" \+ encodeURIComponent\(cohort\) \+ "&week=" \+ encodeURIComponent\(week\)\)/);
  assert.match(page, /<p class="privacy">Hidden learners keep their login and all their work\. Only the desk stops listing them\.<\/p>/);
  assert.match(page, /class="linkish rname" data-open="/, 'the name is the mockup .rname button');
  assert.doesNotMatch(page, /class="tr-ov"|class="ov-who"/, 'no old roster table');
});

// AC-TDESK-13, updated Dec 26 (Logins, Add a login and Bulk invite, approved Dec 23): search and role, two buttons, then
// the table beside a column with the other two. Each button opens a pop-up (native dialog). next-desk-logins runs them.
test('AC-TDESK-13: Logins is a search, four buttons that open pop-ups, and the table with Access', () => {
  const at = page.indexOf('// ----- Logins panel');
  const logins = page.slice(at, page.indexOf('// ----- Admin panel'));
  assert.match(logins, /'<div class="lg-find" role="search" aria-label="Find a login">' \+/);
  assert.match(logins, /<input id="lg-q" type="text" aria-label="Find a name"/);
  assert.match(logins, /<select id="lgf-role" aria-label="Role"><option value="all">Any role<\/option>/);
  assert.match(logins, /<p class="lg-n" id="lg-count" role="status"><\/p>/, 'how many match is announced');
  assert.match(logins, /<button type="button" class="linkish" id="lg-hid-b" aria-pressed="false">/, 'the hidden count is the way to see them');
  assert.doesNotMatch(logins, /lgf-act|lgf-hid|60 days/, 'the last-active filter and the Show hidden tick are gone');
  const buttons = [...logins.matchAll(/data-lg-open="([\w-]+)" aria-haspopup="dialog"( hidden)?>([^<]+)</g)].map((m) => [m[1], m[3]]);
  assert.deepEqual(buttons, [['lg-add', 'Add a login'], ['lg-invite', 'Bulk invite'], ['lg-cohorts', 'Edit cohorts'], ['lg-revoked', 'Show revoked']]);
  assert.match(logins, /class="btn btn-quiet btn-sm ei-col" data-lg-open="lg-invite" aria-haspopup="dialog" hidden>/, 'Bulk invite hides while email sign-in is off');
  for (const id of ['lg-add', 'lg-invite', 'lg-revoked', 'lg-cohorts']) {
    assert.match(logins, new RegExp('<dialog class="dk-dlg lg-dlg" id="' + id + '" aria-labelledby="' + id + '-h">'), id);
  }
  assert.match(logins, /<dialog class="dk-dlg lg-dlg" id="lg-email" aria-labelledby="lg-email-h" aria-describedby="em-who">/, 'Add an email, from a row');
  assert.ok(logins.indexOf('id="list-tbl"') < logins.indexOf('<dialog'), 'the table sits right under the buttons; the forms live in pop-ups');
  assert.match(logins, /<label for="f-name">First name<\/label><input id="f-name"/);
  assert.match(logins, /<label for="f-last">Last name <span>if they have one<\/span><\/label><input id="f-last"/);
  assert.match(logins, /<button type="submit" class="btn go" id="f-go">Create code<\/button>/);
  assert.equal((logins.match(/type="submit"/g) || []).length, 3, 'one button per form answers Enter: add, check the list, add an email');
  assert.match(logins, /<p id="rv-msg" class="muted">Nothing revoked\.<\/p><ul class="lst" id="rv-list"><\/ul>/);
  assert.match(logins, /<ul class="ce-list" id="c-list">/);
  assert.match(logins, /<div class="dlg-acts" data-owner-only hidden><button type="button" class="btn go" id="c-new">New cohort<\/button>/);
  assert.match(logins, /<section class="ei-col" aria-labelledby="iv-h" hidden><h2 id="iv-h" tabindex="-1">Invites waiting<\/h2><div id="iv-list"><\/div>/, 'Invites waiting hides while email sign-in is off');
  // Owner-only New cohort beside the cohort selects on Add a login and Bulk invite.
  assert.match(logins, /data-owner-only hidden data-newco="f" aria-haspopup="dialog">New cohort<\/button>/);
  assert.match(logins, /data-owner-only hidden data-newco="ei" aria-haspopup="dialog">New cohort<\/button>/);
  assert.match(page, /setupOver\(b\.closest\("dialog"\), null, \(added, saved, unsure\) => \{\s+if \(added\) sel\.value = added;\s+\(added \? sel : b\)\.focus\(\);\s+document\.getElementById\(k \+ "-err"\)\.textContent = unsure;\s+\}\);/);
  // Table: Name, Role, Email (only while email sign-in is on), Last active, Access; it follows the header's cohort.
  assert.match(logins, /<th scope="col">Name<\/th><th scope="col">Role<\/th><th scope="col" class="ei-col" hidden>Email<\/th><th scope="col">Last active<\/th><th scope="col"><span class="vh">Actions<\/span><\/th>/);
  assert.match(page, /const inScope = LOGINS\.filter\(l => l\.role === "trainer" \|\| want === "__all" \|\| l\.cohort === want\);/);
  assert.match(page, /class="linkish" data-access="/, 'each row has Access, which opens the learner panel');
  assert.match(page, /window\.FDETrainerDesk\.openLearner\(l\.id, b, null, "access", l\)/);
  assert.doesNotMatch(page, /class="tr-reset" data-id|class="tr-revoke" data-id|class="tr-cohort"/, 'reset, revoke and cohort moved into the Access tab');
  assert.doesNotMatch(logins, /class="cards2"|no mockup page yet/, 'the old side-by-side cards are gone');
  // Closing a pop-up hands focus back to the button that opened it.
  assert.match(page, /d\.addEventListener\("close", \(\) => \{ if \(d\._aside\) \{ d\._aside = false; return; \} if \(d\._opener && d\._opener\.focus\) d\._opener\.focus\(\); \}\);/);
});

// Hide from the desk (roster-cleanup draft 4; backend draft PR 96 GET /trainer/hidden, POST /trainer/hide). Never deletes.
test('AC-TDESK-13b: hidden learners leave the roster, pace map and Needs you, and Access can hide or unhide them', () => {
  assert.match(page, /const r = await deskApi\("\/trainer\/hidden"\);\n\s+if \(!r\.ok \|\| !Array\.isArray\(r\.data\.hidden\)\) return;/);
  assert.match(page, /deskApi\("\/trainer\/hide", \{ method: "POST", body: JSON\.stringify\(\{ id, hidden: !!hidden \}\) \}\)/);
  assert.match(page, /\(OV_FILTER\.hid \|\| !HIDDEN\.has\(l\.id\)\)/);
  const D = freshDesk();
  const l = { id: 'a', name: 'Ada Byron', role: 'learner', cohort: 'C12', furthestDay: 3, lastActive: '2026-12-10' };
  const shown = D._test.learnerHTML(l, null, 'access', false, { reset: true, move: true, rollback: true, only: false, hide: true });
  assert.match(shown, /<h3>Remove access<\/h3><p>Hide takes them off the desk\. Revoke stops their sign-in, and Logins can restore it\. Delete can’t be undone\.<\/p>/);
  assert.match(shown, /data-do="hide" data-hidden="0">Hide from desk<\/button>/);
  const none = D._test.learnerHTML(l, null, 'access', false, { reset: true, move: true, rollback: true, only: false, hide: false });
  assert.doesNotMatch(none, /data-do="hide"|Hide takes/, 'no Hide button until the backend answers /trainer/hidden');
  D._test.state.bridge = { you: () => ({ id: 'me', owner: true }), loginOf: () => null, hideOk: () => true, hidden: (id) => id === 'a' };
  assert.equal(D._test.accessFor({ id: 'a', role: 'learner' }).hide, true);
  assert.equal(D._test.accessFor({ id: 't', role: 'trainer' }).hide, false, 'trainer logins are not hidden from the desk');
  assert.equal(D._test.accessFor({ id: 'me', role: 'learner' }).hide, false, 'no hiding yourself');
  const back = D._test.learnerHTML(l, null, 'access', false, { reset: true, move: true, rollback: true, only: false, hide: true });
  assert.match(back, /data-do="hide" data-hidden="1">Show on desk<\/button>/);
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /l\.role !== "practice" && !isHidden\(l\.id\)/, 'the pace map and Needs you skip hidden learners');
  assert.doesNotMatch(desk + page, /\/trainer\/hide[^"]*", \{ method: "DELETE"/, 'hiding never deletes');
});

test('AC-TDESK-14: Admin is owners only and holds the mockup cards; rollback moved into the learner panel', () => {
  assert.match(page, /data-tab="admin" tabindex="-1" type="button" data-owner-only hidden>Admin<\/button>/, 'the mockup hides Admin from non-owners (class="owner-only")');
  const admin = page.slice(page.indexOf('// ----- Admin panel'), page.indexOf("'</div>';\n\n    // tab switching"));
  assert.match(admin, /'<div class="cards2 ad-cards">' \+\n\s+'<section class="card" aria-labelledby="tc-h"><h2 id="tc-h">Who sees which cohort<\/h2>'/);
  assert.match(admin, /<section class="card" aria-labelledby="au-h"><h2 id="au-h">What trainers did<\/h2>/);
  assert.match(admin, /<section class="card" id="bk-card" aria-labelledby="bk-card-h"><h2 id="bk-card-h">Change a whole cohort<\/h2>/);
  assert.match(admin, /<button class="hold" id="bk-hold" type="button" aria-describedby="bk-how" disabled hidden><i class="fill"><\/i><span>Hold for 10 seconds<\/span><\/button>/);
  assert.match(admin, /<ul class="ad-log" id="au-list"><\/ul>/);
  assert.doesNotMatch(page, /id="sn-who"|Roll back reading progress<\/h2>/, 'per-learner rollback is on the Access tab now');
  const ui = read('assets/js/trainer-ui.js');
  assert.match(ui, /const shown = tabs\.filter\(function \(t\) \{ return !t\.hidden; \}\);/, 'arrow keys skip the hidden Admin tab');
});

test('AC-TDESK-15: the learner panel is the mockup drill-down, with an Access tab wired to the live routes', () => {
  const D = freshDesk();
  const l = { id: 'a', name: 'Ada Byron', role: 'learner', cohort: 'C12', furthestDay: 3, lastActive: '2026-12-10' };
  const html = D._test.learnerHTML(l, null, 'access', false, { reset: true, move: true, rollback: true, only: false });
  assert.match(html, /^<div class="ld"><div class="ld-head"><div class="ld-who"><h2 id="dk-l-h">Ada Byron<\/h2><p class="dk-sub"><span class="ld-last">Last active today<\/span><\/p><\/div><div class="ld-acts"><button type="button" class="btn btn-quiet" id="dk-rep-b" aria-expanded="false" aria-controls="dk-rep">Weekly report<\/button><button type="button" class="icon-btn" data-x aria-label="Close">/);
  D._test.state.cohort = '__all';
  assert.match(D._test.learnerHTML(l, null, 'access', false), /Last active today<\/span><span class="ld-last">Cohort 12<\/span>/, 'with All cohorts on show the panel says which one');
  D._test.state.cohort = 'C12';
  assert.match(html, /<div class="tabs" role="tablist" aria-label="About Ada Byron">/);
  assert.deepEqual([...html.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]), ['overview', 'work', 'practice', 'access']);
  assert.match(html, /id="dk-tab-access"[^>]*class="ld-body">/, 'Access is open');
  assert.match(html, /<h3>Roll back reading progress<\/h3>/);
  assert.match(html, /<h3>Can’t sign in\?<\/h3>.*data-do="reissue">Issue new code<\/button><\/div><p class="code-out" id="dk-code-out" hidden><\/p>/);
  assert.match(html, /<h3>Remove access<\/h3>.*class="btn btn-quiet" data-do="revoke">Revoke<\/button><button type="button" class="btn btn-quiet btn-danger" data-erase aria-label="Delete their data">Delete<\/button><\/div><p class="dk-muted ac-msg" role="status" aria-live="polite"><\/p><\/section><section class="ld-blk ac-wide"><h3>Roll back reading progress<\/h3>/, 'Delete follows Revoke and ends its block, with only the roll back below it');
  assert.doesNotMatch(html, /id="dk-mv"|Move to/, 'a learner stays in their cohort');
  assert.match(html, /<p class="privacy">Chats stay private, except a flagged message\. You see counts, scores and what they hand in\.<\/p><\/div>$/, 'the last line on every tab');
  assert.doesNotMatch(html, /Saved points|Their login/, 'the old bottom buttons are gone; their jobs are on Access');
  // A trainer login (owner view) opened from Logins: Access only, no rollback or move.
  const t = D._test.learnerHTML({ id: 't', name: 'Tess Trainer', role: 'trainer', cohort: '', _loginOnly: true }, null, 'access', false, { reset: true, move: false, rollback: false, only: true });
  assert.deepEqual([...t.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]), ['access']);
  assert.doesNotMatch(t, /Roll back reading progress|id="dk-mv"|data-erase|id="dk-rep/);
  // What a trainer may do follows the old Logins rules: no change to yourself; only an owner changes a trainer.
  D._test.state.bridge = { you: () => ({ id: 'me', owner: false }), loginOf: (id) => ({ t: { id: 't', role: 'trainer' }, me: { id: 'me', role: 'trainer' } })[id] || null };
  assert.deepEqual(D._test.accessFor({ id: 'a', role: 'learner' }), { reset: true, rollback: true, only: false, hide: false });
  assert.deepEqual(D._test.accessFor({ id: 't', role: 'trainer' }), { reset: false, rollback: false, only: false, hide: false });
  assert.equal(D._test.accessFor({ id: 'me', role: 'trainer' }).reset, false);
  const desk = read('assets/js/trainer-desk.js');
  for (const route of ['"/trainer/learner/snapshots?id="', '"/trainer/learner/rollback"', '"/auth/reset"', '"/auth/revoke"']) assert.ok(desk.includes(route), route);
  assert.ok(!desk.includes('/auth/set-cohort'), 'no moving a learner from here');
  const css = read('next/trainer.css');
  for (const rule of ['.ld-head {', '.ld-blk {', '.ld > .tabrow {', '.rt th, .rt td {', '.cards2 {', '.audit li {', '.hold .fill {', '.dk-dlg.dk-full {']) assert.ok(css.includes(rule), rule);
});

// Charles, Dec 18: "I can't change somebody's role on their access. So I need to be able to do that."
// Access shows a Role picker with every role a login can have; Change role confirms, then calls
// POST /trainer/login/role, which keeps the same code and login id.
test('AC-TDESK-15c: Access has a Role picker that changes the role in place, owners alone see Trainer', () => {
  const D = freshDesk();
  const l = { id: 'a', name: 'Ada Byron', role: 'learner', cohort: 'C12', furthestDay: 3, lastActive: '2026-12-10' };
  D._test.state.bridge = { you: () => ({ id: 'me', owner: false }), loginOf: () => null };
  const html = D._test.learnerHTML(l, null, 'access', false, { reset: true, move: true, rollback: true, only: false });
  assert.match(html, /<h3 id="dk-role-h">Role<\/h3><p>Their code and saved work stay the same\.<\/p>/);
  assert.match(html, /<select id="dk-role" aria-labelledby="dk-role-h" data-was="learner"><option value="learner" selected>Learner<\/option><option value="qc">QC auditor \(view only\)<\/option><option value="practice">Practice \(not scored\)<\/option><\/select><button type="button" class="btn btn-quiet" data-do="role" disabled>Change role<\/button>/);
  assert.doesNotMatch(html, /value="trainer"/, 'a trainer who is not an owner is not offered Trainer');
  assert.doesNotMatch(html, /data-do="qc"/, 'the one-way QC button is gone; the picker covers it');
  D._test.state.bridge = { you: () => ({ id: 'me', owner: true }), loginOf: () => null };
  const owner = D._test.learnerHTML(l, null, 'access', false, { reset: true, move: true, rollback: true, only: false });
  assert.match(owner, /<option value="trainer">Trainer<\/option><\/select>/, 'an owner can make someone a trainer');
  const qc = D._test.learnerHTML({ ...l, role: 'qc' }, null, 'access', false, { reset: true, move: true, rollback: true, only: false });
  assert.match(qc, /data-was="qc"><option value="learner">Learner<\/option><option value="qc" selected>/);
  const none = D._test.learnerHTML(l, null, 'access', false, { reset: false, move: false, rollback: false, only: false });
  assert.doesNotMatch(none, /id="dk-role"/, 'no picker where this trainer may not change the login (themselves, or a trainer when not an owner)');
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /if \(!ask\("Make " \+ l\.name \+ " a " \+ name \+ "\? " \+ ROLE_EFFECT\[to\] \+ " Their code stays the same and everything saved under their login stays\./, 'a confirm step comes first');
  assert.match(desk, /S\.bridge\.api\("\/trainer\/login\/role", \{ method: "POST", body: JSON\.stringify\(\{ id: l\.id, role: to \}\) \}\)/);
});

// Week by week, Deliverables and the Client work column (D mockup trainer.js:256, 280-284, 305-307),
// fed by fde-backend GET /trainer/learner/progress and /trainer/overview weekPrs.
test('AC-TDESK-16: learner panel shows Week by week and Deliverables from the trainer progress route; roster has Client work', () => {
  require('../assets/js/trainer-desk.js');
  const T = globalThis.FDETrainerDesk._test;
  const prog = { week: 2, weeks: [
    { week: 1, pr: { number: 4, title: 'Week 1 <intake>', state: 'merged', url: 'https://github.com/fde-program/x/pull/4' }, tickets: { total: 3, done: 2, open: 1, byKind: { task: 1, requirement: 1, user_story: 1 } }, signoff: { decision: 'approved', overridden: false, summary: 'Looks good' }, ai: { n: 12, usd: 0.034 } },
    { week: 2, pr: null, tickets: { total: 0, done: 0, open: 0, byKind: { task: 0, requirement: 0, user_story: 0 } }, signoff: null, ai: { n: 1, usd: 0 } }] };
  const l = { id: 'a', name: 'Ada', weeklyInterviewDone: true };
  const html = T.weeksHTML(prog, l);
  assert.ok(html.indexOf('Week 2') < html.indexOf('Week 1'), 'newest week first');
  assert.match(html, /<details class="wk" open><summary><b>Week 2<\/b>/);
  assert.match(html, /<b>Interview done<\/b>/);
  assert.match(html, /<span class="wst" data-s="merged">Merged<\/span>/, 'merged, not reviewed: Friday review is Codex and the trainer');
  assert.match(html, /<b class="num">2\/3<\/b> tickets/);
  assert.match(html, /<b class="num">12<\/b> AI/);
  assert.match(html, /Week 1 &lt;intake&gt;/, 'titles are escaped');
  assert.match(html, /href="https:\/\/github\.com\/fde-program\/x\/pull\/4"/);
  assert.match(html, /1 request</);
  const bad = T.weeksHTML({ week: 1, weeks: [{ week: 1, pr: { number: 1, title: 't', state: 'open', url: 'javascript:alert(1)' }, tickets: { byKind: {} }, ai: {} }] }, l);
  assert.doesNotMatch(bad, /javascript:/, 'only github.com links');
  const rows = (p) => Object.fromEntries(T.weeksHTML(p, l).split('<details').slice(1).map((h) => [/Week (\d)/.exec(h)[1], (/<span class="wst" data-s="(\w+)">([^<]+)<\/span><\/summary>/.exec(h) || []).slice(1).join()]));
  assert.equal(rows(prog)[1], 'merged,Merged');
  assert.doesNotMatch(rows(prog)[2], /missing|Not in/, 'this week is not due yet');
  assert.equal(rows({ week: 3, weeks: [{ week: 1, pr: null }, { week: 2, pr: { state: 'open', title: 'x' } }, { week: 3, pr: null }] })[1], 'missing,Not in');
  assert.match(T.weeksHTML({ fail: 'Could not load their weeks (404).' }, l), /Could not load their weeks/);
  const js = read('assets/js/trainer-desk.js');
  assert.match(js, /"\/trainer\/learner\/progress\?id=" \+ encodeURIComponent\(l\.id\)/);
  assert.match(js, /Week by week and more<\/summary>.*[\s\S]{0,700}<div id="dk-weeks">' \+ weeksHTML\(null, l\)/, 'every week is one press away on Overview');
  // Client work now holds the Friday PR review (trainer-final-pr.js), which replaces the Deliverables list.
  assert.match(js, /var work = '<div id="dk-final">' \+ \(FPm && FPm\.loadingHTML \? FPm\.loadingHTML\(\) : '<p class="dk-muted">Loading their pull request…<\/p>'\) \+ "<\/div>";/, 'the final PR review comes first on Client work, with its loading frame');
  assert.doesNotMatch(js, /<h3 class="cw-dh">Deliverables<\/h3>/);
  const css = read('next/trainer.css');
  for (const sel of ['.wk summary', '.wk-b h4', '.wst[data-s="missing"]', '.wl-top', '.cw-dh']) assert.ok(css.includes(sel), sel);
});

test('AC-TDESK-D4: the desk head goes straight to "Where everyone is", and the learner dialog keeps one size on every tab (draft 4; Charles, Dec 10)', () => {
  const js = read('assets/js/trainer-desk.js');
  assert.doesNotMatch(js, /sectionsHTML|class="dk-sp"/, 'no section strip above the board');
  assert.match(js, /topHTML\(boardHTML\(one, "", ""\), needsHTML\(gs\)\)/, 'the board, then who needs you');
  const css = read('next/trainer.css');
  assert.match(css, /\.dk-dlg\.dk-full \{ width: min\(1600px, calc\(100vw - 48px\)\); height: calc\(100dvh - 48px\); max-height: calc\(100dvh - 48px\); padding: 0; overflow: hidden; \}/);
  assert.match(css, /scrollbar-gutter: stable;/);
});

test('AC-TDESK-D4b: phone fixes from the PR 213 screenshots: section heading wraps, tabs wrap, close stays on the name line; filter and board use draft 4 words', () => {
  const css = read('next/trainer.css');
  assert.match(css, /#ov-sec-h \{ white-space: normal; width: 9rem; min-width: 9rem; \}/);
  assert.match(css, /@media \(max-width: 559px\) \{ \.ld \.tabrow \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.ld-head \{ display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; \}/);
  assert.doesNotMatch(css, /#dk-repo \{ min-height/);
  assert.match(page, /<label class="fl">Tickets<select id="ovf-work">/);
  assert.match(read('assets/js/trainer-desk.js'), /aria-label="Where everyone is' \+/);
});

test('AC-TDESK-NEED: Needs you is a mark on the circle; hover or focus shows the short reason; a click opens the same pop-up as a roster name; Overview leads with the reason (Charles, Dec 10)', () => {
  const desk = read('assets/js/trainer-desk.js');
  // one function opens the pop-up from the board and from the roster
  assert.match(desk, /openLearner\(b\.getAttribute\("data-open"\), b, focusOf\(b\.getAttribute\("data-focus"\)\), b\.getAttribute\("data-tab"\) \|\| null\)/);
  assert.match(page, /window\.FDETrainerDesk\.openLearner\(b\.getAttribute\("data-open"\)/);
  for (const ev of ['mouseenter', 'focus', 'mouseleave', 'blur']) assert.match(desk, new RegExp('b\\.addEventListener\\("' + ev + '"'), ev);
  assert.match(read('next/trainer.css'), /\.dk-tipbox \{ position: fixed;/, 'the reason box is fixed to the window, so the board scroll never clips it');
  delete require.cache[require.resolve('../assets/js/trainer-desk.js')];
  require('../assets/js/trainer-desk.js');
  const D = globalThis.FDETrainerDesk._test;
  globalThis.FDETrainerLeads = { forLearner: () => ({ changes: [], escalations: [], markers: [], scope: false }), urgent: () => false };
  Object.assign(D.state, { cohorts: [{ slug: 'C12', label: 'Cohort 12', start: '2026-12-07', holidays: [] }], cohort: 'C12', today: '2026-12-11' });
  const gone = { id: 'b'.repeat(32), name: 'Casey Demo', role: 'learner', cohort: 'C12', furthestDay: 2, lastActive: '2026-12-08' };
  const fine = { id: 'c'.repeat(32), name: 'Jordan Sample', role: 'learner', cohort: 'C12', furthestDay: 5, lastActive: '2026-12-11' };
  const sch = D.schedule('2026-12-07', []), t = D.todayDay(sch);
  const n = D.needOf(gone, sch, t);
  assert.ok(n && n.urgent, 'gone 2+ class days is urgent');
  assert.equal(D.needOf(fine, sch, t), null, 'on pace: no mark');
  assert.match(D.chip(gone, sch, t), /data-need="urgent" data-tip="Casey Demo: Gone \d class days\. Last finished W1 D2\."/);
  assert.doesNotMatch(D.chip(fine, sch, t), /data-need|dk-lc-nd/);
  const q = D.learnerHTML(gone, null, 'overview', true);
  assert.match(q, /id="dk-tab-overview"[^>]*><div class="ov"><section class="ld-blk look-c"[^>]*><h3 id="dk-look-h" tabindex="-1">Needs a look<\/h3><div class="tl-lead" id="dk-flags"><\/div><div id="dk-again"><\/div><ul class="look" id="dk-look"><li data-tone="fault">.*?<b>Gone \d class days<\/b><small>Last finished W1 D2<\/small>/);
  assert.doesNotMatch(D.learnerHTML(fine, null, 'overview', true), /class days<\/b>|data-tone="fault"/);
  delete globalThis.FDETrainerLeads;
});

test('AC-TDESK-NEED2: round 3 screenshot fixes: the behind reason agrees with its count, Escape hides the hover box, no focus ring on the pop-up heading, phone Pace cell fits (Dec 10)', () => {
  const desk = read('assets/js/trainer-desk.js');
  assert.match(desk, /doc\.addEventListener\("keydown", function \(e\) \{ if \(e\.key === "Escape" \|\| e\.key === "Esc"\) tipHide\(\); \}\);/);
  assert.match(desk, /\n    tipEscape\(\);\n/, 'bind() wires Escape');
  const css = read('next/trainer.css');
  assert.match(css, /\.dk-dlg h2\[tabindex="-1"\]:focus \{ outline: none; \}/);
  assert.match(css, /@media \(max-width: 639px\) \{\n  #ov-tbl th, #ov-tbl td \{ padding: 10px 8px; \}\n  #ov-tbl tbody th \{ white-space: normal; \}\n  #ov-sec-h \{ width: 7rem; min-width: 7rem; \}\n\}/);
  assert.ok(css.indexOf('#ov-sec-h { width: 7rem') > css.indexOf('#ov-sec-h { white-space: normal'), 'the phone rule comes after the base rule, so it wins');
  assert.match(css, /\.rname \{[^}]*display: block; text-align: left; \}/, 'a wrapped name stays left-aligned');
  delete require.cache[require.resolve('../assets/js/trainer-desk.js')];
  require('../assets/js/trainer-desk.js');
  const D = globalThis.FDETrainerDesk._test;
  globalThis.FDETrainerLeads = { forLearner: () => ({ changes: [], escalations: [], markers: [], scope: false }), urgent: () => false };
  Object.assign(D.state, { cohorts: [{ slug: 'C12', label: 'Cohort 12', start: '2026-12-07', holidays: [] }], cohort: 'C12', today: '2026-12-11' });
  const sch = D.schedule('2026-12-07', []), t = D.todayDay(sch);
  assert.equal(t, 5);
  const alex = { id: 'a'.repeat(32), name: 'Alex Example', role: 'learner', cohort: 'C12', furthestDay: 3, lastActive: '2026-12-11' };
  const r = D.reasons(alex, sch, t)[0];
  assert.equal(r.t, '2 days behind');
  assert.equal(r.d, 'Finished W1 D3, cohort on W1 D5', 'D3 to D5 is the 2 days the count says');
  const pct = { ...alex, furthestDay: 2, dayPct: { w01d3: 90 } };
  assert.equal(D.reasons(pct, sch, t)[0].d, 'Finished W1 D3, cohort on W1 D5', 'a day at 80% or more counts, as in the pace math');
  delete globalThis.FDETrainerLeads;
});

test('AC-TDESK-PARTS: the desk uses the shared head, tabs and switches, keeps every tab, and says when learners could not load', () => {
  const css = read('next/trainer.css') + read('assets/css/trainer-desk.css') + read('next/trainer-facts.css');
  const scripts = ['trainer-desk', 'trainer-final-pr', 'trainer-ai-use', 'trainer-facts', 'trainer-leads', 'trainer-alert-test'].map((f) => read('assets/js/' + f + '.js')).join('\n');
  assert.match(page, /'<div class="dk-bar">' \+\n\s+'<div class="tabrow tr-tabs"/, 'one bar, on the shared row of tabs');
  assert.match(scripts, /'<div class="switcher seg" role="group" aria-label="Show">/, 'Spend and Requests');
  assert.match(scripts, /'<div class="switcher" role="group" aria-label="Show">/, 'the Settled filter');
  assert.match(scripts, /querySelector\("\.ld > \.tabs"\)\.classList\.add\("tabrow"\)/, 'the learner panel tabs');
  assert.match(scripts, /'<div class="rv-h"><div class="switcher rv-tabs" role="tablist"/, 'Your review and Questions');
  for (const own of ['.tr-tab[', '.tr-tab {', '.ld .tabs', '.fp8 .seg {', '.ai-viz .seg', '.dk-h {']) assert.ok(!css.includes(own), own + ' is drawn by the shared parts now');
  assert.doesNotMatch(css, /border-(top|left): [34]px/, 'no colored stripe on a card');
  // Text the desk draws uses commas and colons, never a middle dot. Comments may still use one.
  const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code(scripts), / · /);
  // A failed or unfinished read is never told as "no learners".
  delete require.cache[require.resolve('../assets/js/trainer-desk.js')];
  require('../assets/js/trainer-desk.js');
  const D = globalThis.FDETrainerDesk, el = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
  Object.assign(D._test.state, { el, learners: [], cohorts: [{ slug: 'C12', label: 'Cohort 12', start: '2026-12-07', holidays: [] }], cohort: 'C12', today: '2026-12-09' });
  for (const [load, words] of [['loading', /aria-busy="true".*Loading who needs you\./s], ['error', /The learners couldn’t be loaded\.<\/b>.*data-again>Try again<\/button>/s], ['ready', /No learners in this cohort yet\./]]) {
    D._test.state.load = load;
    D._test.render();
    assert.match(el.innerHTML, words);
  }
});
