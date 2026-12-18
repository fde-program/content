'use strict';
/* The learner panel's AI use tab shows today's practice tries and lets a trainer add one (Charles, Dec 18: "they should
   have like their number of tries for the like AI interview and system design, and I should be able to just add an
   additional attempt if need be"). Data from fde-backend GET /trainer/attempts and POST /trainer/attempts/grant
   (src/attempt-grants.js). Names are made up. Runs with node --test, no browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Document } = require('./support/page-model.cjs');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'assets/js/trainer-ai-use.js'), 'utf8');
const A = 'a'.repeat(32);
const L = { id: A, name: 'Synthetic Learner Alpha', role: 'learner' };
const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() { for (let i = 0; i < 12; i++) await tick(); }

function kinds(sdExtra, sdGrants) {
  return [
    { kind: 'iv', base: 4, extra: 0, allowed: 4, used: 2, left: 2, canAdd: true, grants: [] },
    { kind: 'sd', base: 1, extra: sdExtra, allowed: 1 + sdExtra, used: 1, left: sdExtra, canAdd: sdExtra < 5, grants: sdGrants || [] },
  ];
}
function setup(post) {
  const doc = new Document('<html><body><div id="dk-ai"></div></body></html>');
  const calls = [];
  const api = async (p, o) => {
    calls.push({ p, o });
    if (o && o.method === 'POST') return post(JSON.parse(o.body));
    if (p.startsWith('/trainer/attempts?id=')) return { ok: true, status: 200, data: { ok: true, date: '2026-12-18', practice: false, kinds: kinds(0) } };
    return { ok: false, status: 404 };
  };
  const ctx = { document: doc, URL, URLSearchParams, console, Date, setTimeout, clearTimeout, Promise };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: 'trainer-ai-use.js' });
  ctx.FDETrainerAI.use(api);
  return { doc, calls, AI: ctx.FDETrainerAI, box: doc.getElementById('dk-ai') };
}
const meterOff = { metered: false };
const txt = (el) => String(el.textContent).replace(/\s+/g, ' ');
const row = (box, word) => box.querySelectorAll('#dk-tries .tries li').map(txt).find((t) => t.startsWith(word)) || '';

test('AC-TRY-1: the AI use tab shows tries used and left for the mock interview and system design', async () => {
  const { AI, box, calls } = setup(() => ({ ok: false, status: 500 }));
  AI.renderPanel(box, meterOff, L, null, [], null);
  assert.match(txt(box.querySelector('#dk-tries')), /Loading their tries/);
  await settle();
  assert.deepEqual(calls.map((c) => c.p), ['/trainer/attempts?id=' + A]);
  assert.equal(txt(box.querySelector('#dk-tries-h')), 'Practice tries today');
  assert.equal(row(box, 'Mock interview'), 'Mock interview 2 of 4 used, 2 leftAdd a try');
  assert.equal(row(box, 'System design'), 'System design 1 of 1 used, 0 leftAdd a try');
  assert.equal(box.querySelectorAll('[data-try-add]').length, 2);
  assert.match(txt(box.querySelector('#dk-tries')), /keeps their past attempts and scores as they are/);
  assert.match(txt(box), /AI meter isn’t switched on/, 'tries show even with the meter off');
  const h = AI._test.triesHTML({ data: { kinds: kinds(0) } }, L);
  assert.match(h, /<b>System design<\/b> <span class="tries-n">1 of 1 used, 0 left<\/span>/);
  assert.doesNotMatch(h, /<table/, 'a list, so a phone never scrolls it sideways');
  assert.match(h, /aria-label="Add a system design try for Synthetic Learner Alpha"/);
});

test('AC-TRY-2: Add a try posts one grant for that learner and practice, then shows the new numbers', async () => {
  const sent = [];
  const { AI, box } = setup((b) => { sent.push(b); return { ok: true, status: 200, data: { ok: true, kinds: kinds(1, [{ at: '2026-12-18T19:14:00Z', by: 'Synthetic Owner' }]) } }; });
  AI.renderPanel(box, meterOff, L, null, [], null);
  await settle();
  box.querySelector('[data-try-add="sd"]').click();
  await settle();
  assert.deepEqual(sent, [{ id: A, kind: 'sd' }]);
  assert.equal(row(box, 'System design'), 'System design 1 of 2 used (1 added), 1 leftAdd a try');
  assert.match(txt(box.querySelector('#dk-tries')), /Added today: System design, Synthetic Owner at /);
  assert.equal(box.querySelector('#dk-tries-msg').textContent, 'Added. Synthetic Learner Alpha has 1 system design try left today.');
});

test('AC-TRY-3: a refused grant says why and changes nothing on the page', async () => {
  const { AI, box } = setup(() => ({ ok: false, status: 409, data: { ok: false, error: 'grant_limit' } }));
  AI.renderPanel(box, meterOff, L, null, [], null);
  await settle();
  box.querySelector('[data-try-add="iv"]').click();
  await settle();
  assert.equal(box.querySelector('#dk-tries-msg').textContent, 'That’s the most extra tries for one day. Nothing changed.');
  assert.equal(row(box, 'Mock interview'), 'Mock interview 2 of 4 used, 2 leftAdd a try');
  assert.equal(box.querySelector('[data-try-add="iv"]').disabled, false, 'the button works again');
});

test('AC-TRY-4: at the daily ceiling there is no button, and practice logins show no block', async () => {
  const { AI, box } = setup(() => ({ ok: false }));
  const h = AI._test.triesHTML({ data: { kinds: kinds(5) } }, L);
  assert.doesNotMatch(h, /data-try-add="sd"/);
  assert.match(h, /Most for one day/);
  const p = setup(() => ({ ok: false }));
  p.AI.renderPanel(p.box, meterOff, { id: A, name: 'Practice', role: 'practice' }, null, [], null);
  await settle();
  assert.equal(p.box.querySelector('#dk-tries').hidden, true);
  assert.equal(p.calls.length, 0, 'nothing is read for a practice login');
});

test('AC-TRY-5: redraws of the meter keep the tries without reading them again', async () => {
  const { AI, box, calls } = setup(() => ({ ok: false }));
  AI.renderPanel(box, meterOff, L, null, [], null);
  await settle();
  AI.renderPanel(box, { metered: true, today: { usd: 0.1, n: 2 }, limit: 1, trend: [] }, L, 3, [], null);
  await settle();
  assert.equal(calls.length, 1);
  assert.equal(row(box, 'Mock interview'), 'Mock interview 2 of 4 used, 2 leftAdd a try');
});
