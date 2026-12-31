"use strict";
process.env.TZ = "America/New_York";
// Admin, the whole-cohort pop-up, Announce and the course team's list on the real page scripts; the service is a stub. Names are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage } = require("./support/page-model.cjs");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const RUN = ["trainer-ui.js", "trainer-leads.js","trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "trainer-cohort.js", "trainer-desk.js", "trainer-alert-test.js", "trainer-team.js"];
// Also keeps the window's own listeners, so a test can take the focus away from the whole window.
const SETUP = `window.URLSearchParams = function (q) { return new URL("https://desk.test/?" + String(q || "").replace(/^\\?/, "")).searchParams; };
window.MutationObserver = window.MutationObserver || function () { return { observe() {} }; };
(function () { var add = window.addEventListener; window.__on = {}; window.addEventListener = function (t, f) { (window.__on[t] = window.__on[t] || []).push(f); add.call(window, t, f); }; })();
window.FDETrainerLogins = { mount: function (kit) { window.__kit = kit; }, redrawLists: function () {}, startEmail: function () {}, opening: function () {} };\n`;
// Keeps what the page hands the desk, so a test can ask for the cohorts again the way the desk does.
const BRIDGE = `;(function (D) { var mount = D.mount; D.mount = function (el, bridge) { window.__bridge = bridge; return mount.apply(D, arguments); }; })(window.FDETrainerDesk);`;
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const drop = () => { throw new Error("dropped"); };
const refuse = (status, error) => () => ({ status, body: { ok: false, error } });
const gate = () => { let free; const wait = new Promise((r) => { free = r; }); return { wait, free }; };
const CONFIRM = "/owner/confirm", BACK = "/owner/cohort/rollback", DELETE = "/trainer/cohort/delete", TICKS = "/owner/trainer-cohorts", BANNER = "/trainer/banner";
const PHRASE = "roll back C-A", BAN = id("a");
const LOGINS = [
  { id: id(9), name: "Trainer One", role: "trainer", owner: true, cohorts: ["C-A", "C-B"] }, { id: id(8), name: "Trainer Two", role: "trainer", cohorts: ["C-A"] },
  { id: id(1), name: "Avery Example", role: "learner", cohort: "C-A" }, { id: id(2), name: "Blake Example", role: "learner", cohort: "C-A" }, { id: id(3), name: "Casey Example", role: "learner", cohort: "C-A" },
];
const LOG = [
  { at: "2026-12-20T15:00:00Z", actorName: "Trainer Two", action: "moved a login", targetName: "Casey Example", cohort: "C-A" },
  { at: "2026-12-22T15:00:00Z", actorName: "Trainer One", action: "did a brand new thing", cohort: "C-B" },
];

async function open({ owner = true, over = {}, hidden = [], counts = { "C-A": 3 }, logins = LOGINS } = {}) {
  const live = { over, owner, logins: structuredClone(logins), cohorts: [{ slug: "C-A", label: "Cohort A", start: "2026-12-07", holidays: [] }, { slug: "C-B", label: "Cohort B", start: "2027-01-11", holidays: [] }] };
  const page = await openPage("next/trainer.html", {
    run: RUN, identity: { id: id(9), role: "trainer", name: "Trainer One" }, now: Date.parse("2026-12-23T17:00:00Z"),
    // auth.js, which this leaves out, is what loads notifications.js on a real page.
    files: { "trainer-ui.js": SETUP + read("assets/js/trainer-ui.js") + ";\n" + read("assets/js/notifications.js"), "trainer-desk.js": read("assets/js/trainer-desk.js") + BRIDGE },
    async answer(route, init) {
      const at = route.split("?")[0], body = init.body ? JSON.parse(init.body) : null;
      if (live.over[at]) return live.over[at](body);
      return { ok: true, ...({
        "/trainer/cohorts": { cohorts: structuredClone(live.cohorts) },
        "/auth/list": { you: { id: id(9), owner: live.owner, cohorts: ["C-A", "C-B"] }, logins: structuredClone(live.logins), revoked: [] },
        "/trainer/overview": { today: "2026-12-23", learners: [], counts }, "/trainer/hidden": { hidden }, "/trainer/ticket-counts": { learners: [] }, "/trainer/final-prs": { week: 3, learners: [] },
        "/trainer/leads/scope-changes": { changes: [] }, "/trainer/leads/escalations": { escalations: [] }, "/trainer/notifications/markers": { markers: [] },
        "/owner/audit": { entries: LOG }, [CONFIRM]: { confirmId: "c1", phrase: PHRASE, notBefore: 0 }, [BACK]: { results: [{}, {}, { skipped: true }] },
        "/trainer/alerts/test": { recipients: 2 }, [BANNER]: { id: BAN }, "/trainer/banner/status": { banner: { expiresAt: Date.parse("2026-12-30T17:00:00Z") }, closed: [1], open: [1, 2] },
      }[at] || {}) };
    },
  });
  page.live = live;
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  let up = [];
  page.closed = () => { const now = page.$$("dialog").filter((d) => d.open), gone = up.filter((d) => !d.open); up = now; gone.forEach((d) => { d.dispatch("close"); if (d.onclose) d.onclose(); }); if (gone.length) page.closed(); };
  page.settleAll = async () => { for (let i = 0; i < 30; i++) await page.settle(); page.closed(); };
  await page.settleAll();
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden);
  page.click = async (q, more = {}) => { const n = typeof q === "string" ? page.$(q) : q; assert.ok(page.shown(n) && !n.disabled && !n.hasAttribute("disabled"), q + " is there to press"); n.focus(); n.dispatch("click", more); await page.settleAll(); };
  page.fill = async (q, value) => { const n = page.$(q); n.focus(); n.value = value; n.dispatch("input"); n.dispatch("change"); await page.settleAll(); };
  page.escape = async (q) => { let stop = false; page.$(q).dispatch("cancel", { preventDefault() { stop = true; } }); if (!stop) page.$(q).close(); await page.settleAll(); return !stop; };
  page.say = (q) => words(page.$(q));
  page.sent = (...paths) => page.requests.map((q) => [new URL(q.url).pathname, q.init.body ? JSON.parse(q.init.body) : null]).filter((q) => paths.includes(q[0]));
  page.up = () => page.$$("dialog").filter((d) => d.open).map((d) => d.id);
  page.at = (q, why) => assert.ok(page.doc.activeElement === page.$(q), why || "focus is on " + q);
  page.admin = () => page.click("#tab-admin");
  page.tickAt = (who, slug) => page.$$("#tc-list input").find((b) => b.getAttribute("data-tc") === who && b.getAttribute("value") === slug);
  page.tick = async (who, slug, on) => { const b = page.tickAt(who, slug); assert.ok(page.shown(b) && !b.disabled && !b.hasAttribute("disabled")); b.focus(); b.checked = on; b.dispatch("change"); await page.settleAll(); };
  page.on = (who, slug) => page.tickAt(who, slug).hasAttribute("checked");
  page.pick = async (action = "cohort.rollback") => { await page.admin(); await page.click(`[data-bulk="${action}"]`); await page.fill("#bk-cohort", "C-A"); if (action === "cohort.rollback") await page.fill("#bk-date", "2026-12-18"); };
  page.arm = async (action, typed = PHRASE) => { await page.pick(action); await page.click("#bk-start"); await page.fill("#bk-typed", typed); };
  page.down = (more = {}) => page.$("#bk-hold").dispatch("pointerdown", { button: 0, isPrimary: true, pointerId: 1, ...more });
  page.key = (type, key, more = {}) => page.$("#bk-hold").dispatch(type, { key, repeat: false, ...more });
  page.hold = async (ms = 10000) => { page.down(); await page.wait(ms); await page.settleAll(); };
  page.changes = () => page.sent(BACK, DELETE);
  page.rows = () => page.sent(TICKS).map((q) => q[1].cohorts);
  page.unsure = () => page.$$("#tc-list td").filter((td) => /Not confirmed/.test(td.textContent)).map((td) => td.querySelector("input").getAttribute("value"));
  page.reread = async () => { page.window.__kit.reload(); await page.settleAll(); };
  page.recohort = async () => { page.window.__bridge.reloadCohorts(); await page.settleAll(); };
  // A list read that has begun and seen today's list, and lands when it's let go.
  page.slowRead = async () => {
    const g = gate(), was = structuredClone(page.live.logins), before = page.live.over["/auth/list"];
    page.live.over["/auth/list"] = async () => { await g.wait; return { ok: true, you: { id: id(9), owner: true, cohorts: [] }, logins: was, revoked: [] }; };
    await page.reread();
    if (before) page.live.over["/auth/list"] = before; else delete page.live.over["/auth/list"];
    return async () => { g.free(); await page.settleAll(); };
  };
  return page;
}

/* ---- AC-ADMIN-SEES ---- */
test("AC-ADMIN-SEES: only an admin gets the tab, and it opens on five cards without sending anything", async () => {
  const other = await open({ owner: false });
  assert.ok(!other.shown(other.$("#tab-admin")));
  assert.deepEqual(other.sent("/owner/audit"), [], "a trainer never asks for the log");
  const page = await open();
  const before = page.requests.length;
  await page.admin();
  assert.equal(page.requests.length, before);
  assert.deepEqual(page.$$("#panel-admin .ad-cards h2").map(words), ["Who sees which cohort", "What trainers did", "Change a whole cohort", "Alert emails", "Least used in a day"]);
  assert.ok(page.$$("#panel-admin .btn.go").every((b) => b.closest("dialog")), "no solid button on the tab itself");
  assert.deepEqual(page.up(), []);
});

test("AC-ADMIN-SEES: one row a trainer and one column a cohort, and every tick has a name", async () => {
  const page = await open();
  await page.admin();
  assert.deepEqual(page.$$("#tc-list th").map(words), ["Trainer", "Cohort A", "Cohort B", "Test logins", "Trainer Two"]);
  assert.deepEqual(page.$$("#tc-list input").map((b) => [b.getAttribute("aria-label"), b.hasAttribute("checked")]), [["Trainer Two can see Cohort A", true], ["Trainer Two can see Cohort B", false], ["Trainer Two can see Test logins", false]]);
});

test("AC-ADMIN-SEES: a tick saves at once with the whole row, and says so", async () => {
  const page = await open();
  await page.admin();
  await page.tick(id(8), "C-B", true);
  assert.deepEqual(page.sent(TICKS), [[TICKS, { id: id(8), cohorts: ["C-A", "C-B"] }]]);
  assert.equal(page.say("#tc-said"), "Saved. Trainer Two can see Cohort B.");
  assert.ok(page.on(id(8), "C-B"));
  assert.ok(page.doc.activeElement === page.tickAt(id(8), "C-B"), "focus stays on the tick");
  await page.tick(id(8), "C-A", false);
  assert.deepEqual(page.sent(TICKS)[1][1].cohorts, ["C-B"]);
});

test("AC-ADMIN-SEES: a refused tick goes back and says so", async () => {
  const page = await open({ over: { [TICKS]: refuse(403, "owner_only") } });
  await page.admin();
  await page.tick(id(8), "C-B", true);
  assert.ok(!page.on(id(8), "C-B") && page.on(id(8), "C-A"));
  assert.match(page.say("#tc-said"), /wasn’t saved \(owner_only\), so it’s back as it was/);
});

test("AC-ADMIN-SEES: with no answer the list is read again, and it is never called a failure", async () => {
  for (const lost of [drop, refuse(502, "bad_gateway")]) {
    const page = await open({ over: { [TICKS]: lost } });
    await page.admin();
    const reads = page.sent("/auth/list").length;
    page.live.logins[1].cohorts = ["C-A", "C-B"]; // it had saved
    await page.tick(id(8), "C-B", true);
    assert.equal(page.sent("/auth/list").length, reads + 1);
    assert.ok(page.on(id(8), "C-B"), "the tick shows what the list says");
    assert.equal(page.say("#tc-said"), "We didn’t hear back, so we read the list again. It shows your change.");
    assert.deepEqual(page.unsure(), []);
    assert.equal(page.sent(TICKS).length, 1);
  }
});

test("AC-ADMIN-SEES: a tick with no answer stays as they left it and goes with the next save, for ticking and for unticking", async () => {
  for (const [slug, on, first, second] of [["C-B", true, ["C-A", "C-B"], ["C-A", "C-B", "UAT"]], ["C-A", false, [], ["UAT"]]]) {
    let lost = true;
    const page = await open({ over: { [TICKS]: () => (lost ? drop() : { ok: true }) } });
    await page.admin();
    await page.tick(id(8), slug, on); // and the list read again is still the old one
    assert.equal(page.on(id(8), slug), on);
    assert.deepEqual(page.unsure(), [slug]);
    assert.match(page.tickAt(id(8), slug).getAttribute("aria-label"), /, not confirmed$/);
    assert.match(page.say("#tc-said"), /your change isn’t confirmed\. The list doesn’t show it yet.*goes with the next change you make for Trainer Two\.$/);
    assert.doesNotMatch(page.say("#tc-said"), /fail|wasn’t saved|try again/i);
    const asked = page.requests.length;
    await page.wait(300000); await page.settleAll();
    assert.equal(page.requests.slice(asked).filter((q) => /auth\/list|trainer-cohorts/.test(q.url)).length, 0, "nothing is asked again on a timer");
    lost = false;
    await page.tick(id(8), "UAT", true);
    assert.deepEqual(page.rows(), [first, second]);
    assert.equal(page.on(id(8), slug), on);
    assert.deepEqual(page.unsure(), []);
  }
});

test("AC-ADMIN-SEES: a later read that agrees settles an unconfirmed tick, and one that doesn't leaves it", async () => {
  const page = await open({ over: { [TICKS]: drop } });
  await page.admin();
  await page.tick(id(8), "C-B", true);
  await page.wait(120000);
  await page.reread();
  assert.deepEqual([page.unsure(), page.on(id(8), "C-B")], [["C-B"], true]);
  page.live.logins[1].cohorts = ["C-A", "C-B"];
  await page.reread();
  assert.deepEqual([page.unsure(), page.on(id(8), "C-B")], [[], true]);
});

test("AC-ADMIN-SEES: a refused tick after an unconfirmed one takes back only itself", async () => {
  let n = 0;
  const page = await open({ over: { [TICKS]: () => (++n === 1 ? drop() : refuse(403, "owner_only")()) } });
  await page.admin();
  await page.tick(id(8), "C-B", true);
  await page.tick(id(8), "UAT", true);
  assert.deepEqual([page.on(id(8), "C-A"), page.on(id(8), "C-B"), page.on(id(8), "UAT")], [true, true, false]);
  assert.deepEqual(page.unsure(), ["C-B"]);
});

test("AC-ADMIN-SEES: a list read that began before a tick or its answer never draws over it, nor gets into the next save", async () => {
  const after = async (page) => {
    assert.ok(page.on(id(8), "C-B"), "the tick stays");
    page.live.over[TICKS] = () => ({ ok: true });
    await page.tick(id(8), "UAT", true);
    assert.deepEqual(page.rows()[1], ["C-A", "C-B", "UAT"]);
  };
  const one = await open(); // read begins, tick, answer, read lands
  await one.admin();
  const land = await one.slowRead();
  await one.tick(id(8), "C-B", true);
  await land();
  await after(one);

  for (const first of ["read", "answer"]) { // tick, read begins, then one lands before the other
    const g = gate(), page = await open({ over: { [TICKS]: () => g.wait } });
    await page.admin();
    await page.tick(id(8), "C-B", true);
    const lands = await page.slowRead(), answers = async () => { g.free({ ok: true }); await page.settleAll(); };
    if (first === "read") { await lands(); assert.ok(page.on(id(8), "C-B")); await answers(); } else { await answers(); await lands(); }
    await after(page);
  }

  const late = await open(); // a read right after the answer can still be the old list; a minute on, the list is right
  await late.admin();
  await late.tick(id(8), "C-B", true);
  await late.reread();
  assert.ok(late.on(id(8), "C-B"));
  await late.wait(60000);
  await late.reread();
  assert.ok(!late.on(id(8), "C-B"));
});

test("AC-ADMIN-SEES: without the cohorts there is nothing to tick, since a save sends the whole row", async () => {
  const page = await open({ over: { "/trainer/cohorts": drop } });
  await page.admin();
  assert.equal(page.$$("#tc-list input").length, 0);
  assert.equal(page.say("#tc-list"), "The cohorts couldn’t be loaded. Reload the page to try again.");
});

test("AC-ADMIN-SEES: a row waiting for its answer takes no second tick, and a cohort the desk doesn't list isn't dropped", async () => {
  const g = gate(), page = await open({ over: { [TICKS]: () => g.wait }, logins: LOGINS.map((l) => (l.id === id(8) ? { ...l, cohorts: ["C-A", "C-OLD"] } : l)) });
  await page.admin();
  await page.tick(id(8), "C-B", true);
  assert.ok(page.$$("#tc-list input").every((b) => b.hasAttribute("disabled")));
  page.tickAt(id(8), "UAT").checked = true;
  page.tickAt(id(8), "UAT").dispatch("change"); // one that slips past the disabled box
  await page.settleAll();
  assert.deepEqual(page.sent(TICKS),[[TICKS, { id: id(8), cohorts: ["C-A", "C-B", "C-OLD"] }]]);
  g.free({ ok: true });
  await page.settleAll();
  assert.ok(page.$$("#tc-list input").every((b) => !b.hasAttribute("disabled")));
});

test("AC-ADMIN-SEES: what trainers did is newest first, dated, and an unknown kind shows its own words", async () => {
  const page = await open();
  await page.admin();
  await page.fill("#dk-cohort", "__all");
  assert.equal(page.sent("/owner/audit").length, 1);
  assert.deepEqual(page.$$("#au-list li").map(words), ["Trainer One did a brand new thing, Cohort BTue, Dec 22", "Trainer Two moved a login, Casey Example, Cohort ASun, Dec 20"]);
  assert.equal(page.$$("#au-card [data-pg]").length, 0, "one page needs no page buttons");
});

test("AC-ADMIN-SEES: older entries come a page at a time with no request, markup stays text, and a failed read keeps the list", async () => {
  const many = Array.from({ length: 7 }, (_, i) => ({ at: `2026-12-0${i + 1}T15:00:00Z`, actorName: "<img src=x>", action: "a" + i }));
  const page = await open({ over: { "/owner/audit": () => ({ ok: true, entries: many }) } });
  await page.admin();
  await page.fill("#dk-cohort", "__all");
  const before = page.requests.length;
  assert.equal(page.$$("#au-list li").length, 5);
  assert.match(page.say("#au-pg"), /1 to 5 of 7/);
  assert.match(page.say("#au-list"), /<img src=x> a6/);
  await page.click('#au-card [data-pg="1"]');
  assert.match(page.say("#au-pg"), /6 to 7 of 7/);
  assert.equal(page.$$("#au-list li").length, 2);
  page.at('#au-card [data-pg="1"]', "the focus stays on the button");
  assert.equal(page.$('#au-card [data-pg="1"]').getAttribute("aria-disabled"), "true");
  await page.click('#au-card [data-pg="-1"]');
  assert.equal(page.$$("#au-list li").length, 5);
  assert.equal(page.requests.length, before);
  assert.equal(page.$$("#au-list img").length, 0);
  page.live.over["/owner/audit"] = drop;
  await page.click("#tab-admin");
  assert.equal(page.say("#au-msg"), "Roster service is temporarily unavailable. This is the list from before.");
  assert.equal(page.$$("#au-list li").length, 5);
});

test("AC-ADMIN-SEES: an entry with no usable date shows none and sorts last, odd fields get plain words", async () => {
  const entries = [{ at: null, actorName: "Null" }, { at: 0, actorName: "Zero" }, { at: "soon", actorName: "Word" }, { at: {}, actorName: { a: 1 }, action: { b: 1 }, targetName: [], cohort: {} }, ...LOG];
  const page = await open({ over: { "/owner/audit": () => ({ ok: true, entries }) } });
  await page.admin();
  await page.fill("#dk-cohort", "__all");
  const first = page.$$("#au-list li").map(words), title = page.$$("#au-list .muted")[1].getAttribute("title");
  await page.click('#au-card [data-pg="1"]');
  assert.deepEqual([...first, ...page.$$("#au-list li").map(words)].slice(1), ["Trainer Two moved a login, Casey Example, Cohort ASun, Dec 20", "Null made a changeNo date", "Zero made a changeNo date", "Word made a changeNo date", "Someone made a changeNo date"]);
  assert.match(first[0], /^Trainer One did a brand new thing/);
  assert.match(title, /10:00 AM/, "the exact time is on hover");
});

test("AC-ADMIN-SEES: the log follows the cohort in the bar, and All cohorts brings everything back", async () => {
  const page = await open();
  await page.admin();
  await page.fill("#dk-cohort", "C-A");
  assert.deepEqual(page.$$("#au-list li").map(words), ["Trainer Two moved a login, Casey ExampleSun, Dec 20"]);
  page.live.over["/owner/audit"] = () => ({ ok: true, entries: [LOG.find((e) => e.cohort === "C-A")] });
  await page.click("#tab-admin");
  await page.fill("#dk-cohort", "C-B");
  assert.equal(page.say("#au-msg"), "Nothing logged for Cohort B.");
  page.live.over["/owner/audit"] = () => ({ ok: true, entries: LOG });
  await page.click("#tab-admin");
  await page.fill("#dk-cohort", "__all");
  assert.equal(page.$$("#au-list li").length, 2);
  assert.equal(page.say("#au-msg"), "");
});

test("AC-ADMIN-SAFE: the card and the pop-up promise a saved copy for a roll back, and none for a delete", async () => {
  const page = await open();
  await page.admin();
  assert.match(page.say("#bk-card"), /Roll back progress puts everyone’s.*Each learner’s progress is saved first/);
  assert.match(page.say("#bk-card"), /Delete a cohort takes.*No copy of the cohort is saved/);
  await page.pick("cohort.delete");
  assert.match(page.say("#bk-what"), /Their work is kept\. No copy of the cohort is saved/);
  assert.doesNotMatch(page.say("#bk-what"), /saved first/);
});

test("AC-ADMIN-SEES: an older answer for the log doesn't replace a newer one", async () => {
  const gates = [gate(), gate()];
  let n = 0;
  const page = await open({ over: { "/owner/audit": () => gates[n++].wait } });
  await page.admin();
  await page.click("#tab-admin");
  gates[1].free({ ok: true, entries: [{ ...LOG[0], actorName: "Newer" }] });
  await page.settleAll();
  gates[0].free({ ok: true, entries: [{ ...LOG[0], actorName: "Older" }] });
  await page.settleAll();
  assert.match(page.say("#au-list"), /^Newer/);
});

/* ---- AC-ADMIN-SAFE ---- */
test("AC-ADMIN-SAFE: a finger that slides off the button sends nothing, though a touch is held to where it began", async () => {
  const page = await open(), btn = page.$("#bk-hold");
  let held = true;
  btn.hasPointerCapture = () => held;
  btn.releasePointerCapture = () => { held = false; };
  await page.arm();
  page.down();
  page.at("#bk-hold", "a press puts the focus there, so losing it stops the hold");
  await page.wait(5000);
  if (!held) btn.dispatch("pointerleave", { pointerId: 1 }); // a browser says so only once the touch is let go
  await page.wait(20000);
  await page.settleAll();
  assert.deepEqual(page.changes(), []);
  assert.equal(page.say("#bk-err"), "You let go early, so nothing was sent.");
});

test("AC-ADMIN-SAFE: the roll back sends today's two requests, in order, after the phrase and ten full seconds", async () => {
  const page = await open();
  await page.pick();
  assert.deepEqual(page.sent(CONFIRM), [], "nothing is asked for until Continue");
  await page.click("#bk-start");
  assert.deepEqual(page.sent(CONFIRM), [[CONFIRM, { action: "cohort.rollback", target: "C-A" }]]);
  page.at("#bk-typed");
  assert.equal(page.say("#bk-phrase"), PHRASE);
  assert.ok(page.$("#bk-hold").disabled);
  await page.fill("#bk-typed", "  Roll  back c-a ");
  assert.ok(!page.$("#bk-hold").disabled, "spacing and capitals are forgiven, as today");
  await page.hold(9999);
  assert.deepEqual(page.changes(), []);
  await page.wait(1);
  await page.settleAll();
  assert.deepEqual(page.changes(), [[BACK, { cohort: "C-A", date: "2026-12-18", confirmId: "c1", typed: "  Roll  back c-a " }]]);
  assert.deepEqual(page.up(), []);
  assert.equal(page.say("#bk-said"), "Rolled back 2 of 3 learners in Cohort A. Each one can be undone from their own saved points. 1 was skipped.");
  page.at('[data-bulk="cohort.rollback"]');
  const all = page.requests.map((q) => new URL(q.url).pathname);
  assert.deepEqual(all.slice(all.lastIndexOf(BACK) + 1).filter((p) => /auth\/list|overview/.test(p)), ["/auth/list", "/trainer/overview"]);
});

test("AC-ADMIN-SAFE: the delete sends today's two requests and the cohort leaves the desk", async () => {
  const page = await open({ over: { [CONFIRM]: () => ({ ok: true, confirmId: "c2", phrase: "delete C-A", notBefore: 0 }) } });
  await page.arm("cohort.delete", "delete C-A");
  assert.ok(page.$("#bk-date-f").hidden);
  await page.hold();
  assert.deepEqual(page.sent(CONFIRM, DELETE), [[CONFIRM, { action: "cohort.delete", target: "C-A" }], [DELETE, { cohort: "C-A", confirmId: "c2", typed: "delete C-A" }]]);
  assert.equal(page.say("#bk-said"), "Cohort A deleted. Its learners now count as UAT; nothing of theirs was removed.");
});

test("AC-ADMIN-SAFE: nothing but the exact phrase arms the hold", async () => {
  const page = await open();
  await page.arm("cohort.rollback", "");
  for (const typed of ["", "roll back", "roll back C-B", "rollback C-A", "roll back C-A.", "delete C-A"]) {
    await page.fill("#bk-typed", typed);
    assert.ok(page.$("#bk-hold").disabled, typed);
    await page.hold(12000);
  }
  assert.deepEqual(page.changes(), []);
});

const LETGO = {
  "the finger lifts": (p) => p.$("#bk-hold").dispatch("pointerup", { pointerId: 1 }),
  "the finger slides off": (p) => p.$("#bk-hold").dispatch("pointerleave", { pointerId: 1 }),
  "the system takes the touch": (p) => p.$("#bk-hold").dispatch("pointercancel", { pointerId: 1 }),
  "the button loses focus": (p) => p.$("#bk-hold").dispatch("blur"),
  "a second finger lands": (p) => p.doc.dispatch("pointerdown", { pointerId: 2, isPrimary: false }),
  "the phrase isn't the one on screen any more": (p) => { p.$("#bk-typed").value = "roll back C-B"; },
  "the pick isn't the one on screen any more": (p) => { p.$("#bk-cohort").value = "C-B"; },
  "the cohort leaves the list": async (p) => { p.live.cohorts.shift(); await p.recohort(); },
  "admin rights end": async (p) => { p.live.owner = false; await p.reread(); },
  "any key is pressed": (p) => p.doc.dispatch("keydown", { key: "Escape" }),
  "the tab is hidden": (p) => { p.doc.hidden = true; p.doc.dispatch("visibilitychange"); p.doc.hidden = false; },
  "the window loses focus": (p) => p.window.__on.blur.forEach((f) => f({})),
  "the pop-up closes": (p) => p.escape("#lg-bulk"),
  "the cohort changes": (p) => p.fill("#bk-cohort", "C-B"),
  "the date changes": (p) => p.fill("#bk-date", "2026-12-17"),
  "the phrase changes": (p) => p.fill("#bk-typed", "roll back C-"),
};
for (const [why, act] of Object.entries(LETGO)) {
  test("AC-ADMIN-SAFE: nothing is sent when " + why, async () => {
    const page = await open();
    await page.arm();
    await page.hold(9000);
    await act(page);
    await page.wait(60000);
    await page.settleAll();
    assert.deepEqual(page.changes(), []);
    assert.ok(!page.$("#bk-hold").classList.contains("holding"));
    assert.equal(page.say("#bk-hold"), "Hold for 10 seconds to roll back");
  });
}

test("AC-ADMIN-SAFE: letting go says nothing was sent, and the next hold starts from zero", async () => {
  const page = await open();
  await page.arm();
  await page.hold(9000);
  page.$("#bk-hold").dispatch("pointerup");
  assert.equal(page.say("#bk-err"), "You let go early, so nothing was sent.");
  await page.hold(9999);
  assert.deepEqual(page.changes(), []);
  await page.wait(1);
  await page.settleAll();
  assert.equal(page.changes().length, 1);
});

test("AC-ADMIN-SAFE: a right button, a second finger or a hidden page can't start a hold", async () => {
  const page = await open();
  await page.arm();
  page.down({ button: 2 }); await page.wait(11000);
  page.down({ isPrimary: false, pointerId: 2 }); await page.wait(11000);
  page.doc.hidden = true; page.down(); await page.wait(11000);
  await page.settleAll();
  assert.deepEqual(page.changes(), []);
});

test("AC-ADMIN-SAFE: Space or Enter held works, a repeat never starts one, and letting the key go stops it", async () => {
  for (const key of [" ", "Enter"]) {
    const page = await open();
    await page.arm();
    page.key("keydown", key, { repeat: true });
    await page.wait(11000);
    assert.deepEqual(page.changes(), [], "a key already down when the button got focus");
    page.key("keydown", key);
    await page.wait(5000);
    page.key("keydown", key, { repeat: true });
    assert.equal(page.say("#bk-live"), "5 seconds left.");
    page.key("keyup", key);
    await page.wait(11000);
    assert.deepEqual(page.changes(), []);
    page.key("keydown", key);
    await page.wait(10000);
    await page.settleAll();
    assert.equal(page.changes().length, 1);
  }
});

test("AC-ADMIN-SAFE: a finger or mouse pressed while a key is held stops the hold", async () => {
  const page = await open();
  await page.arm();
  page.key("keydown", " ");
  await page.wait(5000);
  page.doc.dispatch("pointerdown", { pointerId: 1, isPrimary: true });
  await page.wait(20000);
  await page.settleAll();
  assert.deepEqual(page.changes(), []);
});

test("AC-ADMIN-SAFE: while a change is out, X and Escape leave the pop-up up and it says it's waiting", async () => {
  const g = gate(), page = await open({ over: { [BACK]: () => g.wait } });
  await page.arm();
  await page.hold();
  await page.click('#lg-bulk [aria-label="Close"]');
  assert.deepEqual(page.up(), ["lg-bulk"]);
  assert.match(page.say("#bk-err"), /^Still waiting for the answer/);
  for (let i = 0; i < 3; i++) {
    let stopped = false;
    page.doc.dispatch("keydown", { key: "Escape", preventDefault() { stopped = true; } });
    assert.ok(stopped, "a browser closes on a second Escape unless the key itself is stopped");
  }
  page.$("#lg-bulk").close(); // and if it closes anyway
  await page.settleAll();
  assert.deepEqual(page.up(), ["lg-bulk"]);
  page.$("#bk-hold").disabled = false;
  await page.hold(20000);
  assert.equal(page.changes().length, 1, "not even a button that's on by mistake sends it again");
  g.free({ ok: true, results: [{}] });
  await page.settleAll();
  assert.deepEqual(page.up(), []);
  assert.match(page.say("#bk-said"), /^Rolled back 1 of 1 learners in Cohort A\./);
});

test("AC-ADMIN-SAFE: a 200 that can't be read, or has no list in it, is never called done", async () => {
  for (const body of [null, {}, { ok: true }, { ok: true, results: "x" }]) {
    const page = await open({ over: { [BACK]: () => body } });
    await page.arm();
    await page.hold();
    assert.match(page.say("#bk-err"), /^The service sent no answer we can read\. Some or all of Cohort A may have been rolled back\./);
    assert.deepEqual(page.up(), ["lg-bulk"]);
  }
  const none = await open({ over: { [BACK]: () => ({ ok: true, results: [] }) } });
  await none.arm();
  await none.hold();
  assert.equal(none.say("#bk-said"), "Nobody in Cohort A was rolled back. The answer had no learners in it.");
});

test("AC-ADMIN-SAFE: an error inside a 200 is a refusal", async () => {
  const page = await open({ over: { [BACK]: refuse(200, "confirm_required") } });
  await page.arm();
  await page.hold();
  assert.equal(page.say("#bk-err"), "That confirmation expired. Start again.");
  assert.ok(page.$("#bk-step").hidden && page.shown(page.$("#bk-start")));
});

test("AC-ADMIN-SAFE: a cohort that leaves the list says so and clears the step, but a change already out keeps its answer", async () => {
  const page = await open();
  await page.arm();
  page.live.cohorts.shift();
  await page.recohort();
  assert.equal(page.say("#bk-err"), "Cohort A is no longer in the list, so nothing was sent.");
  assert.ok(page.$("#bk-step").hidden && page.$("#bk-hold").disabled && page.shown(page.$("#bk-start")));
  assert.equal(page.$("#bk-cohort").value, "");
  page.at("#bk-cohort");

  for (const [answer, where, said] of [[{ ok: true, results: [{}] }, "#bk-said", /^Rolled back 1 of 1 learners in Cohort A\./], [{}, "#bk-err", /^The service sent no answer we can read\. Some or all of Cohort A/]]) {
    const g = gate(), out = await open({ over: { [BACK]: () => g.wait } });
    await out.arm();
    await out.hold();
    out.live.cohorts.shift();
    await out.recohort();
    assert.deepEqual([out.say("#bk-h"), out.say("#bk-err")], ["Roll back Cohort A", "Sent. Waiting for the answer…"]);
    g.free(answer);
    await out.settleAll();
    await out.recohort();
    assert.match(out.say(where), said);
    assert.equal(out.changes().length, 1);
  }

  const lost = await open({ over: { [DELETE]: drop } });
  await lost.arm("cohort.delete");
  await lost.hold();
  lost.live.cohorts.shift(); // it had been deleted
  await lost.recohort();
  assert.match(lost.say("#bk-err"), /^We didn’t hear back\. Cohort A may have been deleted\./, "it never turns into nothing was sent");
});

test("AC-ADMIN-SAFE: when admin rights end, the pop-up closes, or stays for the answer if a change is out", async () => {
  const idle = await open();
  await idle.arm();
  idle.live.owner = false;
  await idle.reread();
  assert.deepEqual(idle.up(), []);

  for (const [answer, said] of [[() => ({ ok: true, results: [{}] }), /^Rolled back 1 of 1/], [refuse(409, "confirm_phrase_mismatch"), /^The phrase doesn't match/], [drop, /^We didn’t hear back/]]) {
    const g = gate(), page = await open({ over: { [BACK]: async () => { await g.wait; return answer(); } } });
    await page.arm();
    await page.hold();
    let shut = 0;
    page.$("#lg-bulk").addEventListener("close", () => { shut += 1; });
    page.live.owner = false;
    await page.reread();
    assert.deepEqual([page.up(), shut], [["lg-bulk"], 0], "it isn't even shut and opened again");
    assert.ok(page.shown(page.$("#lg-bulk")), "nothing around it hides it");
    assert.ok(!page.shown(page.$("#tab-admin")) && ["#bk-cohort", "#bk-date", "#bk-typed", "#bk-hold"].every((q) => page.$(q).disabled));
    g.free();
    await page.settleAll();
    assert.deepEqual(page.up(), ["lg-bulk"]);
    assert.match(page.say("#bk-err"), said);
    assert.ok(["#bk-form", "#bk-start", "#bk-hold"].every((q) => page.$(q).hidden), "only Close is left");
    await page.click("#bk-cancel");
    assert.deepEqual(page.up(), []);
    page.at("#tab-reports");
  }
});

test("AC-ADMIN-SAFE: one hold sends once, and nothing can be sent or changed while it waits", async () => {
  const g = gate(), page = await open({ over: { [BACK]: () => g.wait } });
  await page.arm();
  await page.hold();
  assert.equal(page.changes().length, 1);
  page.at("#bk-h");
  assert.ok(["#bk-cohort", "#bk-date", "#bk-typed", "#bk-cancel", "#bk-hold"].every((q) => page.$(q).disabled));
  await page.hold(20000);
  page.key("keydown", " "); await page.wait(20000);
  assert.equal(await page.escape("#lg-bulk"), false, "Escape waits for the answer");
  assert.equal(page.changes().length, 1);
  g.free({ ok: true, results: [{}] });
  await page.settleAll();
  await page.wait(20000);
  assert.equal(page.changes().length, 1);
});

test("AC-ADMIN-SAFE: nothing is picked for them, focus starts on the cohort, and Continue asks for what's missing", async () => {
  const page = await open();
  await page.admin();
  await page.click('[data-bulk="cohort.rollback"]');
  page.at("#bk-cohort");
  assert.deepEqual([page.$("#bk-cohort").value, page.$("#bk-date").value, page.say("#bk-h")], ["", "", "Roll back a cohort"]);
  assert.ok(page.$("#bk-hold").hidden && page.$("#bk-what").hidden);
  await page.click("#bk-start");
  assert.equal(page.say("#bk-err"), "Pick a cohort.");
  await page.fill("#bk-cohort", "C-A");
  await page.click("#bk-start");
  assert.equal(page.say("#bk-err"), "Pick the date to roll back to.");
  await page.fill("#bk-date", "2026-12-24");
  assert.ok(page.$("#bk-what").hidden, "nothing is promised for a day that hasn't come");
  await page.click("#bk-start");
  assert.equal(page.say("#bk-err"), "Pick the date to roll back to.");
  page.at("#bk-date");
  assert.deepEqual(page.sent(CONFIRM), []);
  await page.fill("#bk-date", "2026-12-23");
  await page.click("#bk-start");
  assert.equal(page.sent(CONFIRM).length, 1, "today is allowed");
  await page.fill("#bk-date", "2026-12-18");
  await page.click("#lg-bulk [aria-label=\"Close\"]");
  await page.click('[data-bulk="cohort.delete"]');
  assert.deepEqual([page.$("#bk-cohort").value, page.$("#bk-date").value], ["", ""], "a pick isn't kept for next time");
});

test("AC-ADMIN-SAFE: changing the cohort or the date clears the phrase and the hold", async () => {
  for (const [q, v] of [["#bk-cohort", "C-B"], ["#bk-date", "2026-12-17"]]) {
    const page = await open();
    await page.arm();
    await page.fill(q, v);
    assert.equal(page.$("#bk-typed").value, "");
    assert.ok(page.$("#bk-step").hidden && page.$("#bk-hold").hidden && page.$("#bk-hold").disabled);
    assert.ok(page.shown(page.$("#bk-start")));
  }
});

test("AC-ADMIN-SAFE: a phrase that comes back for an older pick is dropped", async () => {
  const g = gate(), page = await open({ over: { [CONFIRM]: () => g.wait } });
  await page.pick();
  await page.click("#bk-start");
  await page.click("#bk-start");
  assert.equal(page.sent(CONFIRM).length, 1, "a double press asks once");
  await page.fill("#bk-cohort", "C-B");
  g.free({ ok: true, confirmId: "c1", phrase: PHRASE });
  await page.settleAll();
  assert.ok(page.$("#bk-step").hidden && page.$("#bk-hold").disabled);
});

test("AC-ADMIN-SAFE: the pop-up names the change, the cohort, how many learners, and counts hidden ones", async () => {
  const page = await open({ hidden: [id(3)] });
  await page.pick();
  assert.equal(page.say("#bk-h"), "Roll back Cohort A");
  assert.equal(page.say("#bk-what"), "Up to 3 learners go back to the reading progress they had at the end of Fri, Dec 18. One of them is hidden from the desk. Some can be skipped, and the result says how many. Each learner’s state is saved first.");
  await page.escape("#lg-bulk");
  await page.click('[data-bulk="cohort.delete"]');
  await page.fill("#bk-cohort", "C-A");
  assert.match(page.say("#bk-what"), /^Cohort A is deleted, and its 3 learners become test logins\. One of them is hidden.*Their work is kept/);
});

test("AC-ADMIN-SAFE: when the count isn't known the pop-up gives none", async () => {
  for (const more of [{ over: { "/trainer/overview": refuse(500, "down") } }, { counts: { "C-B": 2 } }]) {
    const page = await open(more);
    await page.pick();
    assert.match(page.say("#bk-what"), /^Learners in Cohort A go back/);
    assert.doesNotMatch(page.say("#bk-what"), /\d+ learner|no learners/);
  }
  const empty = await open({ counts: { "C-A": 0 } });
  await empty.pick();
  assert.match(empty.say("#bk-what"), /^The desk shows no learners in Cohort A\./);
});

test("AC-ADMIN-SAFE: no answer is never called a failure; it says what may have happened and how to check", async () => {
  for (const [action, lost] of [["cohort.rollback", drop], ["cohort.delete", drop], ["cohort.rollback", refuse(503, "busy")]]) {
    const page = await open({ over: { [BACK]: lost, [DELETE]: lost } });
    await page.arm(action);
    await page.hold();
    const said = page.say("#bk-err");
    assert.match(said, /may have been (rolled back|deleted)\..*(To check|reload)/);
    assert.doesNotMatch(said, /Nothing was changed|failed|try again/i);
    assert.ok(page.$("#bk-form").hidden && page.$("#bk-hold").hidden && page.$("#bk-start").hidden, "the only thing left is Close");
    assert.equal(page.say("#bk-cancel"), "Close");
    await page.click("#bk-cancel");
    assert.equal(page.say("#bk-said"), said, "the words stay on the card");
    assert.equal(page.changes().length, 1);
  }
});

test("AC-ADMIN-SAFE: each refusal keeps today's words, and only a wrong phrase keeps the step", async () => {
  for (const [code, status, said, kept] of [["confirm_too_soon", 409, "The hold ended too early. Start again.", false], ["confirm_phrase_mismatch", 409, "The phrase doesn't match.", true], ["confirm_required", 409, "That confirmation expired. Start again.", false], ["owner_only", 403, "Could not finish (owner_only).", false]]) {
    const page = await open({ over: { [BACK]: refuse(status, code) } });
    await page.arm();
    await page.hold();
    assert.equal(page.say("#bk-err"), said);
    assert.equal(!page.$("#bk-step").hidden, kept, code);
    assert.equal(page.changes().length, 1);
  }
  for (const [over, said] of [[refuse(403, "x"), "Owner session required."], [refuse(429, "slow"), "Could not start (slow)."], [drop, "Roster service is temporarily unavailable. Nothing was changed."]]) {
    const page = await open({ over: { [CONFIRM]: over } });
    await page.pick();
    await page.click("#bk-start");
    assert.equal(page.say("#bk-err"), said);
    assert.ok(page.$("#bk-hold").disabled);
  }
});

test("AC-ADMIN-SAFE: the hold button keeps its width while its words change", () => {
  const css = read("next/trainer-admin.css");
  assert.match(css, /#lg-bulk \.hold \{ flex: none; width: min\(100%, 19rem\);/);
  assert.match(css, /@media \(max-width: 479px\) \{[^@]*#lg-bulk \.hold \{ width: 100%; \}/);
});

/* ---- AC-ADMIN-KEEP ---- */
test("AC-ADMIN-KEEP: the test email sends once a press and says only what came back", async () => {
  const page = await open();
  await page.admin();
  assert.match(page.say("[data-alert-test]"), /Sent when AI spending nears or hits its daily ceiling/);
  await page.click("[data-alert-test-go]");
  assert.equal(page.sent("/trainer/alerts/test").length, 1);
  assert.match(page.say("[data-alert-test-out]"), /^Sent to 2 addresses\./);
  assert.match(page.say("[data-alert-test-last]"), /^sent, today 12:00 PM$/);
  page.live.over["/trainer/alerts/test"] = drop;
  await page.click("[data-alert-test-go]");
  assert.match(page.say("[data-alert-test-out]"), /a test email may have gone out/);
  assert.match(page.say("[data-alert-test-last]"), /^not confirmed, today/);
  assert.ok(!page.$("[data-alert-test-out]").classList.contains("tr-err"), "no answer isn't shown as a failure");
});

/* ---- AC-ANNOUNCE ---- */
const announce = async (more) => { const page = await open(more); await page.click("#dk-banner"); return page; };
const post = async (page) => { page.$("#dk-banner-dlg form").dispatch("submit", { preventDefault() {} }); await page.settleAll(); };

test("AC-ANNOUNCE: the preview is the very piece learners get, and what's typed stays text", async () => {
  const page = await announce();
  await page.fill("#dk-bn-title", "<b>Class</b> at 10");
  await page.fill("#dk-bn-body", "Bring <script>x</script>\nTwo lines");
  await page.fill("#dk-bn-link", "https://example.com/plan");
  const box = page.$(".an-see .nb-banner");
  const same = page.window.FDENotifications.banner(page.doc, { title: "<b>Class</b> at 10", body: "Bring <script>x</script>\nTwo lines", link: "https://example.com/plan" });
  const shape = (n) => [n.localName, n.getAttribute("class"), n.getAttribute("aria-label"), n.href || "", n.children.length ? n.children.map(shape) : n.textContent];
  assert.deepEqual(shape(box), shape(same));
  assert.equal(page.$$(".an-see b, .an-see script").length, 0);
  assert.equal(page.$(".an-see").children[1].inert, true, "it is for looking at");
  assert.match(read("assets/js/notifications.js"), /var b = banner\(doc, it\);/, "and learners' pages draw with it");
});

// Every page that loads auth.js, which is what loads notifications.js.
const PAGES = [".", "next", ...fs.readdirSync(path.join(ROOT, "weeks")).map((w) => "weeks/" + w)].filter((d) => fs.statSync(path.join(ROOT, d)).isDirectory())
  .flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith(".html")).map((f) => path.posix.join(d, f)))
  .map((f) => [f, (/<script[^>]*src="([^"]*assets\/js\/auth\.js[^"]*)"/.exec(read(f)) || [])[1]]).filter((x) => x[1]);
const LINKS = {
  "/weeks/w01/": "next/index.html#week-1", "/weeks/w10": "next/index.html#week-10", "/weeks/w01/d1.html": "weeks/w01/d1.html", "/next/w01d1.html#s2": "next/w01d1.html#s2",
  "/": "next/index.html", "/leads#chat": "next/client-lead.html#chat", "/trainer?learner=abc": "next/trainer.html?learner=abc", "/trainer/leads": "next/trainer.html",
  "/news.html": "next/news.html", "/w01d2.html#start": "next/w01d2.html#start",
  ...Object.fromEntries(fs.readdirSync(ROOT).filter((f) => f.endsWith(".html") && !fs.existsSync(path.join(ROOT, "next", f))).map((f) => ["/" + f, f])),
};
test("AC-ANNOUNCE: a page link opens the same real page from every page that shows announcements, in a subfolder too", async () => {
  const { siteHref } = (await open()).window.FDENotifications._test;
  assert.ok(PAGES.length > 80 && ["market-brief.html", "next/index.html", "weeks/w06/w06d1.html"].every((f) => PAGES.some((p) => p[0] === f)));
  for (const site of ["https://site.test/", "https://site.test/content/"]) for (const [f, src] of PAGES) for (const [link, to] of Object.entries(LINKS)) {
    const href = siteHref(link, { querySelector: () => ({ getAttribute: () => src }) });
    assert.equal(new URL(href, site + f).href, site + to, f + " " + link);
  }
  for (const to of Object.values(LINKS)) assert.ok(fs.existsSync(path.join(ROOT, to.split(/[?#]/)[0])), to);
  assert.match(read("next/hub.js"), /\/\^week-\(\\d\{1,2\}\)\$\//, "the curriculum opens on the week in its address");
});

test("AC-ANNOUNCE: the bell, the banner and the desk's preview use that one answer, and older pages keep the word Close", async () => {
  for (const [f, close] of [["next/index.html", ""], ["weeks/w06/w06d1.html", "Close"], ["market-brief.html", "Close"]]) {
    const item = { id: "n1", kind: "info", title: "T", link: "/weeks/w01/", read: true, createdAt: 1 };
    const page = await openPage(f, { run: ["auth.js"], identity: { id: id(1), role: "learner", name: "Avery Example" }, files: { "auth.js": 'window.FDE_ensureSession = async () => "t";' + read("assets/js/notifications.js") }, answer: (route) => ({ ok: true, unread: 0, items: route.includes("unread") ? [] : [item] }) });
    page.window.FDENotifications.init(page.doc);
    for (let i = 0; i < 20; i++) await page.settle();
    page.doc.querySelector(".nb-bell").dispatch("click");
    for (let i = 0; i < 20; i++) await page.settle();
    const at = (q) => new URL(page.doc.querySelector(q).href, "https://site.test/" + f).pathname;
    assert.deepEqual([at(".nb-banner-link"), at(".nb-open")], ["/next/index.html", "/next/index.html"], f);
    assert.equal(words(page.doc.querySelector(".nb-banner-close")), close, f);
  }
  const desk = await announce();
  await desk.fill("#dk-bn-link", "/weeks/w01/");
  assert.equal(new URL(desk.$(".an-see .nb-banner a").href, "https://site.test/next/trainer.html").pathname, "/next/index.html");
});

test("AC-ANNOUNCE: a link learners' pages would drop is refused with the reason", async () => {
  const page = await announce();
  await page.fill("#dk-bn-title", "Hello");
  for (const bad of ["/weeks/w01/%20a", "/weeks/../x", "/a(b)"]) {
    await page.fill("#dk-bn-link", bad);
    await post(page);
    assert.match(page.say("#dk-banner-dlg .tr-err"), /^Learners wouldn’t get that link\./, bad);
    page.at("#dk-bn-link");
  }
  assert.deepEqual(page.sent(BANNER), []);
});

test("AC-ANNOUNCE: an answer that comes back with another cohort's pop-up up says nothing there, and a posted draft is gone", async () => {
  const g = gate(), page = await announce({ over: { [BANNER]: () => g.wait } });
  await page.fill("#dk-bn-title", "For A");
  await post(page);
  await page.escape("#dk-banner-dlg");
  page.window.FDETrainerLeads.openBanner(page.doc, () => {}, { slug: "C-B", label: "Cohort B" });
  await page.fill("#dk-bn-title", "For B");
  g.free({ ok: true, id: BAN });
  await page.settleAll();
  assert.deepEqual([page.say("#dk-banner-dlg .tr-err"), page.$("#dk-bn-title").value], ["", "For B"]);
  await page.escape("#dk-banner-dlg");
  await page.click("#dk-banner");
  assert.match(page.say("#dk-banner-dlg .tr-err"), /^Posted\./);
  assert.equal(page.$("#dk-bn-title").value, "");
  await page.escape("#dk-banner-dlg");
  await page.click("#dk-banner");
  assert.equal(page.$("#dk-bn-title").value, "", "and it stays gone");
});

test("AC-ANNOUNCE: a double press posts once with today's fields, then the post is listed and can be ended", async () => {
  const g = gate(), page = await announce({ over: { [BANNER]: () => g.wait } });
  await page.fill("#dk-bn-title", " Class at 10 ");
  await page.fill("#dk-bn-body", "Bring your laptop");
  await page.fill("#dk-bn-link", "/weeks/w01/");
  await page.fill("#dk-bn-exp", "7");
  await post(page); await post(page);
  assert.deepEqual(page.sent(BANNER), [[BANNER, { cohort: "C-A", title: "Class at 10", body: "Bring your laptop", link: "/weeks/w01/", expiresInDays: 7 }]]);
  g.free({ ok: true, id: BAN });
  await page.settleAll();
  assert.match(page.say("#dk-banner-dlg .tr-err"), /^Posted\./);
  assert.equal(page.$("#dk-bn-title").value, "");
  assert.match(page.say(".an-past"), /Class at 10Ends .*Closed by 1 of 3/);
  const end = page.$(".an-past button");
  let kept = true;
  end.dispatch("keydown", { key: "Enter", repeat: true, preventDefault() { kept = false; } });
  assert.ok(!kept, "a held Enter presses it once, not twice");
  await page.click(end, { detail: 1 });
  await page.click(end, { detail: 2 });
  assert.deepEqual(page.sent("/trainer/banner/end"), [], "a double click only asks");
  await page.click(end, { detail: 1 });
  assert.deepEqual(page.sent("/trainer/banner/end"), [["/trainer/banner/end", { id: BAN }]]);
});

test("AC-ANNOUNCE: the pop-up itself holds back a second post, not only the desk's own guard on requests", async () => {
  const page = await open(), g = gate(), asked = [];
  page.window.FDETrainerLeads.openBanner(page.doc, (at) => { asked.push(at); return g.wait; }, { slug: "C-B", label: "Cohort B" });
  await page.fill("#dk-bn-title", "Hello");
  await post(page); await post(page);
  assert.deepEqual(asked, [BANNER]);
});

test("AC-ANNOUNCE: a missing title or a bad link sends nothing", async () => {
  const page = await announce();
  await post(page);
  assert.equal(page.say("#dk-banner-dlg .tr-err"), "Add a title.");
  await page.fill("#dk-bn-title", "Hello");
  for (const bad of ["http://example.com", "javascript:alert(1)", "//example.com", "example.com"]) {
    await page.fill("#dk-bn-link", bad);
    await post(page);
    assert.match(page.say("#dk-banner-dlg .tr-err"), /must be an https link/, bad);
    assert.equal(page.$$(".an-see a").length, 0);
  }
  assert.deepEqual(page.sent(BANNER), []);
});

test("AC-ANNOUNCE: closing keeps what was typed for that cohort only, and saves nothing in the browser", async () => {
  const page = await announce();
  await page.fill("#dk-bn-title", "Half written");
  await page.click('#dk-banner-dlg [aria-label="Close"]');
  assert.deepEqual(page.up(), []);
  page.window.FDETrainerLeads.openBanner(page.doc, () => {}, { slug: "C-B", label: "Cohort B" });
  assert.equal(page.$("#dk-bn-title").value, "", "another cohort starts empty");
  await page.escape("#dk-banner-dlg");
  await page.click("#dk-banner");
  assert.equal(page.$("#dk-bn-title").value, "Half written");
  assert.equal(page.window.localStorage.getItem("fde_recent_banners"), null);
});

test("AC-ANNOUNCE: with no answer it never says it failed, keeps the words, and posting again is a separate choice", async () => {
  for (const lost of [drop, refuse(502, "bad")]) {
    const page = await announce({ over: { [BANNER]: lost } });
    await page.fill("#dk-bn-title", "Class at 10");
    await post(page);
    assert.match(page.say("#dk-banner-dlg .tr-err"), /couldn't be confirmed\. Check/);
    assert.doesNotMatch(page.say("#dk-banner-dlg .tr-err"), /didn't post|Nothing was sent/);
    assert.equal(page.$("#dk-bn-title").value, "Class at 10");
    assert.equal(page.say("#dk-banner-dlg .lg-go button"),"Post it again anyway");
    assert.equal(page.$$("#dk-banner-dlg .btn.go").length, 0);
    await page.escape("#dk-banner-dlg");
    await page.click("#dk-banner");
    assert.match(page.say("#dk-banner-dlg .tr-err"), /couldn't be confirmed\. Check/, "the reason is there again beside the button");
    const again = page.$("#dk-banner-dlg .lg-go button");
    assert.equal(again.type || again.getAttribute("type"), "button", "Enter in a field presses only a submit button");
    await post(page);
    assert.equal(page.sent(BANNER).length, 1);
    await page.click(again);
    assert.equal(page.sent(BANNER).length, 2);
  }
});

test("AC-ANNOUNCE: the places it names really show announcements", async () => {
  const page = await announce();
  assert.match(page.say("#dk-banner-dlg .lg-go"), /Top of Home, lessons and the client page, and in their bell\./);
  assert.match(read("assets/js/notifications.js"), /items\.slice\(0, 3\)/);
  for (const f of ["next/index.html", "next/w01d1.html", "next/w03d2.html", "next/client-lead.html"]) assert.match(read(f), /assets\/js\/auth\.js/, f);
  assert.match(read("assets/js/auth.js"), /notifications\.js/);
});

/* ---- AC-TEAM-LIST ---- */
test("AC-TEAM-LIST: every trainer gets one closed line at the foot of the Roster, dated, never called current", async () => {
  for (const owner of [true, false]) {
    const page = await open({ owner });
    const box = page.$("#panel-reports #tm-list");
    assert.ok(page.shown(box) && !box.hasAttribute("open"));
    assert.equal(words(box.querySelector("summary")), "For the course teamLessons to update from the news of Nov 23 to 29, 2026");
    assert.match(words(box.children[1]), /^Typed by hand on Dec 3, 2026, so check a lesson/);
    assert.doesNotMatch(words(box), /\b(currently|up to date|latest|being updated)\b/i);
    assert.equal(box.querySelectorAll("li").length, 5);
  }
});

test("AC-TEAM-LIST: each line keeps its status and its own lessons, and each link names the lesson it opens", async () => {
  const page = await open();
  assert.deepEqual(page.$$("#tm-list li").map((li) => [words(li.children[2].children[0]), ...li.querySelectorAll("a").map((a) => a.href)]), [
    ["Partly merged", "w01d2.html"],
    ["Decided, fix to draft", "w01d1.html", "w01d2.html", "w01d4.html", "w01d5.html"],
    ["Merged", "w03d3.html", "w04d2.html", "w04d4.html"],
    ["Flagged", "w03d2.html"],
    ["Flagged", "../weeks/w09/w09d3.html"],
  ]);
  page.$$("#tm-list a").forEach((a) => {
    const [, w, day] = /^W(\d+) (\w+)$/.exec(words(a));
    assert.match(a.href, new RegExp("w" + w.padStart(2, "0") + "d" + (["Mon", "Tue", "Wed", "Thu", "Fri"].indexOf(day) + 1) + "\\.html$"));
  });
});

test("AC-TEAM-LIST: every lesson it links to is there, and no other page loads the file", async () => {
  const page = await open();
  const links = page.$$("#tm-list a");
  assert.equal(links.length, 10);
  links.forEach((a) => assert.ok(fs.existsSync(path.join(ROOT, "next", a.getAttribute("href") || a.href)), a.href));
  const from = ["next", "assets/js", "."].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.(html|js)$/.test(f)).map((f) => path.join(d, f)));
  assert.deepEqual(from.filter((f) => read(f).includes("trainer-team.js")), ["next/trainer.html"]);
});
