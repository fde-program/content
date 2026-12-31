"use strict";
process.env.TZ = "America/New_York";
// The Logins tab, Add a login, Bulk invite, invites, emails and Revoked on the real page scripts; the service is a stub
// that keeps its own lists. Names and addresses are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["trainer-ui.js", "trainer-leads.js", "trainer-ai-use.js", "code-colors.js", "trainer-final-pr.js", "cohort-days.js", "trainer-cohort.js", "trainer-desk.js", "trainer-email-signin.js", "trainer-logins.js"];
const SETUP = `window.URLSearchParams = function (q) { return new URL("https://desk.test/?" + String(q || "").replace(/^\\?/, "")).searchParams; };\n`;
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const id = (n) => String(n).repeat(32).slice(0, 32);
const TODAY = "2026-12-23", NOW = Date.parse(TODAY + "T17:00:00Z");
const ago = (days) => new Date(NOW - days * 864e5).toISOString();
const INVITE = "/auth/email/invite", INVITES = "/auth/email/invites", RESEND = "/auth/email/invite/resend", CANCEL = "/auth/email/invite/cancel";
const SET = "/auth/set-email", ADD = "/auth/add", RESTORE = "/auth/restore", LIST = "/auth/list", OVER = "/trainer/overview";
const COHORTS = [{ slug: "C-A", label: "Cohort A", start: "2026-12-07", holidays: [] }, { slug: "C-B", label: "Cohort B", start: "2027-01-04", holidays: [] }];
const PEOPLE = [
  { id: id(9), name: "Trainer One", role: "trainer", owner: true, cohorts: ["C-A", "C-B"] },
  { id: id(8), name: "Trainer Two", role: "trainer", cohorts: ["C-A"] },
  { id: id(1), name: "Avery Example", role: "learner", cohort: "C-A", cloud: "aws" },
  { id: id(2), name: "Blake Example", role: "learner", cohort: "C-A", email: "b…@example.com", cloud: "gcp" },
  { id: id(3), name: "Zoë Example", role: "learner", cohort: "C-A", email: "z…@example.org" },
  { id: id(4), name: "Harper Example", role: "learner", cohort: "C-A" },
  { id: id(5), name: "Practice One", role: "practice", cohort: "C-A" },
  { id: id(6), name: "Drew Example", role: "learner", cohort: "C-B" },
];
const WAITING = [
  { ref: "r1", name: "Casey Example", email: "c…@example.com", sentAt: ago(1), state: "sent" },
  { ref: "r2", name: "Emery Example", email: "e…@example.com", sentAt: ago(3), state: "expired" },
];
const ROWS = [
  { id: id(1), name: "Avery Example", role: "learner", cohort: "C-A", lastActive: TODAY },
  { id: id(2), name: "Blake Example", role: "learner", cohort: "C-A", lastActive: "2026-12-22" },
  { id: id(3), name: "Zoë Example", role: "learner", cohort: "C-A", lastActive: null },
  { id: id(4), name: "Harper Example", role: "learner", cohort: "C-A", lastActive: "2026-12-10" },
];
const drop = () => { throw new Error("dropped"); };
const refuse = (status, error) => () => ({ status, body: { ok: false, error } });
const hint = (email) => email[0] + "…" + email.slice(email.indexOf("@"));
function gate() { let free; const wait = new Promise((r) => { free = r; }); return { wait, free }; }

async function open({ mail = true, owner = true, over = {}, people = PEOPLE, waiting = WAITING, revoked = [{ id: id(7), name: "Riley Example", role: "learner", cohort: "C-A", revokedAt: "2026-12-01T00:00:00Z" }], cohorts = COHORTS, hidden = [id(4)], tab = true, copy } = {}) {
  const live = { over, people: structuredClone(people), waiting: structuredClone(waiting), revoked: structuredClone(revoked), n: 0, code: "MADE-UP-CODE" };
  // What the service does when a request reaches it, whether or not its answer makes it back.
  live.does = {
    [ADD](b) { live.n += 1; live.people.push({ id: "new" + live.n, name: b.name, role: b.role, cohort: b.cohort }); return { ok: true, code: live.code, name: b.name }; },
    [INVITE](b) {
      return { ok: true, sent: b.entries.length, results: b.entries.map((e) => {
        live.n += 1;
        if (b.cohort && !live.people.some((l) => l.name === e.name)) live.people.push({ id: "new" + live.n, name: e.name, role: "learner", cohort: b.cohort });
        live.waiting = live.waiting.filter((v) => v.name !== e.name).concat({ ref: "s" + live.n, name: e.name, email: hint(e.email), sentAt: new Date(NOW).toISOString(), state: "sent" });
        return { ok: true, email: hint(e.email) };
      }) };
    },
    [RESEND](b) { const v = live.waiting.find((x) => x.ref === b.ref); v.ref += "+"; v.sentAt = new Date(NOW).toISOString(); v.state = "sent"; return { ok: true }; },
    [CANCEL](b) { live.waiting = live.waiting.filter((x) => x.ref !== b.ref); return { ok: true }; },
    [SET](b) { const l = live.people.find((x) => x.id === b.id); if (b.email) l.email = hint(b.email); else delete l.email; return { ok: true }; },
    [RESTORE](b) { const l = live.revoked.find((x) => x.id === b.id); live.revoked = live.revoked.filter((x) => x !== l); live.people.push({ ...l, revokedAt: undefined }); return { ok: true }; },
  };
  const page = await openPage("next/trainer.html", {
    run: RUN, identity: { id: owner ? id(9) : id(8), role: "trainer", name: "Trainer" }, now: NOW,
    files: { "trainer-ui.js": SETUP + fs.readFileSync(path.join(__dirname, "../assets/js/trainer-ui.js"), "utf8") },
    async answer(route, init) {
      const at = route.split("?")[0], body = init.body ? JSON.parse(init.body) : null;
      if (live.over[at]) return live.over[at](body);
      if (live.does[at]) return live.does[at](body);
      return { ok: true, ...({
        "/auth/email/status": { on: mail }, [INVITES]: { invites: structuredClone(live.waiting) },
        "/trainer/cohorts": { cohorts: structuredClone(cohorts) },
        [LIST]: { you: { id: owner ? id(9) : id(8), owner, cohorts: ["C-A", "C-B"] }, logins: structuredClone(live.people), revoked: structuredClone(live.revoked) },
        [OVER]: { today: TODAY, learners: ROWS, counts: { "C-A": 4 } },
        "/trainer/hidden": { hidden }, "/trainer/ticket-counts": { learners: [] }, "/trainer/final-prs": { week: 3, learners: [] },
        "/trainer/leads/scope-changes": { changes: [] }, "/trainer/leads/escalations": { escalations: [] }, "/trainer/notifications/markers": { markers: [] },
      }[at] || {}) };
    },
  });
  page.live = live;
  page.window.navigator = { clipboard: { writeText: copy || (async (t) => { live.copied = t; }) } };
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  let up = [];
  page.closed = () => { const now = page.$$("dialog").filter((d) => d.open), gone = up.filter((d) => !d.open); up = now; gone.forEach((d) => d.dispatch("close")); if (gone.length) page.closed(); };
  page.settleAll = async () => { for (let i = 0; i < 30; i++) await page.settle(); page.closed(); };
  await page.settleAll();
  page.shown = (n) => !!n && [n, ...n.ancestors()].every((e) => !e.hidden);
  page.click = async (q, more = {}) => { const n = typeof q === "string" ? page.$(q) : q; assert.ok(page.shown(n) && !n.disabled, q + " is there to press"); n.focus(); n.dispatch("click", more); await page.settleAll(); };
  page.fill = async (q, value) => { const n = typeof q === "string" ? page.$(q) : q; assert.ok(page.shown(n), q + " is there to fill"); n.focus(); n.value = value; n.dispatch("input"); n.dispatch("change"); await page.settleAll(); };
  page.escape = async (q) => { let stop = false; page.$(q).dispatch("cancel", { target: page.$(q), preventDefault() { stop = true; } }); if (!stop) page.$(q).close(); await page.settleAll(); };
  page.submit = async (q) => { page.$(q).dispatch("submit", { preventDefault() {} }); await page.settleAll(); };
  page.say = (q) => words(page.$(q));
  page.sent = (...paths) => page.requests.filter((q) => q.init.method === "POST").map((q) => [new URL(q.url).pathname, JSON.parse(q.init.body)]).filter(([p]) => p.startsWith("/auth/") && (!paths.length || paths.includes(p)));
  page.reads = (p) => page.requests.filter((q) => new URL(q.url).pathname === p).length;
  page.at = (q, why) => assert.ok(page.doc.activeElement === (typeof q === "string" ? page.$(q) : q), why || "focus is on " + q);
  page.up = () => page.$$("dialog").filter((d) => d.open).map((d) => d.id);
  page.names = () => page.$$("#list-body th").map((n) => words(n).replace(/ (C-[AB].*|Cohort [AB])$/, ""));
  page.row = (name) => page.$$("#list-body tr").find((r) => words(r.children[0]).startsWith(name));
  page.press = (box, text) => page.click(page.$$(box + " button").find((b) => page.shown(b) && words(b).startsWith(text)));
  page.buttons = (box) => page.$$(box + " button").filter((b) => page.shown(b) && b.getAttribute("aria-label") !== "Close").map(words);
  page.x = (dlg) => page.click(`#${dlg} [data-lg-close]`);
  if (tab) await page.click("#tab-logins");
  return page;
}
const adding = async (more) => { const page = await open(more); await page.click('[data-lg-open="lg-add"]'); return page; };
const typing = async (page, name = "Morgan Example", email = "morgan@example.com") => { const [first, ...rest] = name.split(" "); await page.fill("#f-name", first); await page.fill("#f-last", rest.join(" ")); if (email) await page.fill("#f-email", email); };
const bulk = async (text, more) => { const page = await open(more); await page.click('[data-lg-open="lg-invite"]'); if (text) { await page.fill("#ei-list", text); await page.submit("#ei-form"); } return page; };
const happens = (page) => page.$$("#ei-rows tr").map((r) => words(r.children[2].querySelector("span")));
const access = async (page, name) => { await page.click(page.row(name).querySelector("[data-access]")); };

/* ---- AC-LOGINS-LIST ---- */
test("AC-LOGINS-LIST: the table has each person once with role, email and last active, and hidden people stay out", async () => {
  const page = await open();
  assert.deepEqual(page.names(), ["Trainer One", "Trainer Two", "Avery Example", "Blake Example", "Zoë Example", "Practice One"]);
  const cells = (name) => page.row(name).children.map(words);
  assert.deepEqual(cells("Trainer One").slice(1), ["Trainer, owner", "Code only", "—", ""], "no Access on your own row");
  assert.deepEqual(cells("Trainer Two").slice(1), ["Trainer", "Add email for Trainer Two", "—", "Access for Trainer Two"]);
  assert.deepEqual(cells("Avery").slice(3, 4), ["Today"]);
  assert.deepEqual(cells("Blake").slice(2, 4), ["b…@example.com", "Yesterday"]);
  assert.equal(cells("Zoë")[3], "Not yet");
  assert.match(cells("Practice One")[3], /Not known/, "no roster row is not the same as never here");
});

test("AC-LOGINS-LIST: search matches names whatever the case or accents, says how many, and clears", async () => {
  const page = await open();
  assert.equal(page.say("#lg-count"), "");
  await page.fill("#lg-q", "zoe");
  assert.deepEqual(page.names(), ["Zoë Example"]);
  assert.equal(page.say("#lg-count"), "1 of 6 people matches.");
  assert.equal(page.$("#lg-count").getAttribute("role"), "status");
  await page.fill("#lg-q", "nobody like this");
  assert.ok(!page.shown(page.$("#list-tbl")));
  assert.match(page.say("#list-msg"), /^No one matches/);
  await page.click("#lg-clear");
  assert.equal(page.names().length, 6);
  assert.equal(page.$("#lg-q").value, "");
  page.at("#lg-q");
  await page.fill("#lgf-role", "practice");
  assert.deepEqual(page.names(), ["Practice One"]);
});

test("AC-LOGINS-LIST: an email search uses the first letter and the domain, and never claims more than that", async () => {
  const page = await open();
  await page.fill("#lg-q", "blake@example.com");
  assert.deepEqual(page.names(), ["Blake Example"]);
  assert.match(page.say("#lg-count"), /only has the first letter and the domain of an email, so check the name/);
  await page.fill("#lg-q", "@example.org");
  assert.deepEqual(page.names(), ["Zoë Example"]);
  await page.fill("#lg-q", "x@example.com");
  assert.equal(page.names().length, 0);
});

test("AC-LOGINS-LIST: the hidden count shows hidden people in the table, and back", async () => {
  const page = await open();
  assert.equal(page.say("#lg-hid"), "Hidden from the deskShow 1");
  await page.click("#lg-hid-b");
  assert.deepEqual(page.names(), ["Harper Example"]);
  assert.equal(words(page.row("Harper").children[1]), "Learner, hidden");
  assert.ok(page.row("Harper").querySelector("[data-access]"), "Access is where Show on desk is");
  assert.equal(page.say("#lg-count"), "1 person hidden from the desk.");
  await page.click("#lg-hid-b");
  assert.equal(page.names().length, 6);
  const none = await open({ hidden: [] });
  assert.equal(none.say("#lg-hid"), "No one is hidden from the desk.");
});

test("AC-LOGINS-LIST: the side column has cohorts, clouds, invites and the way to Edit cohorts and Show revoked", async () => {
  const page = await open();
  assert.deepEqual(page.$$("#lg-cos > div").map((d) => d.children.map(words)), [["Cohort A", "4 learners"], ["Cohort B", "Starts Jan 4"]]);
  assert.deepEqual(page.$$("#cloud-count > div").map((d) => d.children.map(words)), [["AWS", "1"], ["Google Cloud", "1"], ["Not picked yet", "2"]]);
  assert.deepEqual(page.$$(".lg-side h2").map(words), ["Cohorts", "Clouds picked", "Invites waiting", "Hidden and revoked"]);
  await page.click('[data-lg-open="lg-cohorts"]');
  assert.deepEqual(page.up(), ["lg-cohorts"]);
});

test("AC-LOGINS-LIST: it keeps to the bar's cohort, and every cohort shows whose each person is", async () => {
  const page = await open();
  assert.ok(!page.names().includes("Drew Example"));
  const pick = page.$("#dk-tools select");
  pick.value = "__all"; pick.dispatch("change"); await page.settleAll();
  assert.ok(page.names().includes("Drew Example"));
  assert.match(words(page.row("Drew").children[0]), /Cohort B$/);
});

test("AC-LOGINS-LIST: while it loads the table keeps its shape, and says nothing it doesn't know", async () => {
  const hold = gate();
  const page = await open({ over: { [LIST]: async () => { await hold.wait; return { status: 503, body: {} }; } } });
  assert.ok(page.$$("#list-body tr .bone").length > 20);
  assert.ok(!page.shown(page.$("#list-msg")));
  hold.free(); await page.settleAll();
  assert.ok(!page.shown(page.$("#list-tbl")));
});

test("AC-LOGINS-INVITES: while the invites load, the card says so and not that none wait", async () => {
  const hold = gate();
  const page = await open({ waiting: [], over: { [INVITES]: async () => { await hold.wait; return { ok: true, invites: [] }; } } });
  assert.match(page.say("#iv-list"), /^Loading/);
  hold.free(); await page.settleAll();
  assert.match(page.say("#iv-list"), /^No invites waiting/);
});

test("AC-LOGINS-LIST: a failed read says what failed, and Try again repeats only that", async () => {
  const page = await open({ over: { [LIST]: drop } });
  assert.match(page.say("#lg-fail"), /^The logins couldn’t be loaded\. Check your connection/);
  assert.doesNotMatch(page.say("#panel-logins"), /No logins/);
  const before = page.reads(OVER);
  page.live.over = {};
  await page.press("#lg-fail", "Try again");
  assert.equal(page.names().length, 6);
  assert.equal(page.say("#lg-fail"), "");
  assert.equal(page.reads(OVER), before);
  page.at("#lg-q", "focus stays on the page");
});

test("AC-LOGINS-LIST: a failed overview never reads as no activity", async () => {
  const page = await open({ over: { [OVER]: drop } });
  assert.equal(words(page.row("Avery").children[3]), "Couldn’t be loaded");
  assert.match(page.say("#lg-fail"), /^Last active and the learner counts couldn’t be loaded\./);
  assert.doesNotMatch(page.say("#panel-logins"), /Not yet|No learners yet|No activity/);
  page.live.over = {};
  await page.press("#lg-fail", "Try again");
  assert.equal(words(page.row("Avery").children[3]), "Today");
});

test("AC-LOGINS-LIST: a reload that fails keeps the rows and says they may be old", async () => {
  const page = await open();
  page.live.over = { [LIST]: refuse(403, "forbidden") };
  await page.click('[data-lg-open="lg-revoked"]');
  await page.click("[data-restore]");
  assert.equal(page.names().length, 6);
  assert.match(page.say("#lg-fail"), /trainer session has expired.*may be out of date/);
});

/* ---- AC-LOGINS-ADD ---- */
test("AC-LOGINS-ADD: a learner gets an email, in the bar's cohort, from one press", async () => {
  const page = await adding();
  assert.equal(page.$("#f-cohort").value, "C-A");
  assert.deepEqual(page.buttons("#f-form .lg-go"), ["Give me a code instead", "Add and send email"]);
  await typing(page);
  await page.fill("#f-name", "  Morgan ");
  await page.fill("#f-last", " Example  ");
  await page.submit("#f-form");
  assert.deepEqual(page.sent(), [[INVITE, { entries: [{ name: "Morgan Example", email: "morgan@example.com" }], cohort: "C-A" }]]);
  assert.match(page.say("#f-done"), /^Morgan Example is in Cohort A\. The login email went to morgan@example\.com\. ?It sits under Invites waiting/);
  assert.deepEqual(page.buttons("#lg-add"), ["Add another", "Done"]);
  assert.match(page.say("#iv-list"), /Morgan Example, sent today/);
  assert.ok(page.names().includes("Morgan Example"));
  page.at('#f-done [data-a="done"]');
  await page.press("#f-done", "Done");
  assert.deepEqual(page.up(), []);
  page.at('[data-lg-open="lg-add"]', "focus is back on the button that opened it");
});

test("AC-LOGINS-ADD: it asks for what is missing before anything is sent", async () => {
  const page = await adding();
  const asks = async (field, text) => { await page.submit("#f-form"); assert.match(page.say("#f-err"), text); page.at(field); assert.equal(page.$(field).getAttribute("aria-invalid"), "true"); };
  await asks("#f-name", /^Enter a first name/);
  await page.fill("#f-name", "Morgan");
  assert.equal(page.$("#f-name").getAttribute("aria-invalid"), null);
  await asks("#f-email", /Type their email, or press “Give me a code instead”/);
  await page.fill("#f-email", "morgan@example");
  await asks("#f-email", /isn’t an email address/);
  await page.fill("#f-email", "morgan@example.com");
  await page.fill("#f-cohort", "");
  await asks("#f-cohort", /^Pick a cohort/);
  assert.deepEqual(page.sent(), []);
});

test("AC-LOGINS-ADD: someone with one name can be added, and Add another keeps the cohort", async () => {
  const page = await adding();
  assert.match(words(page.$('label[for="f-last"]')), /if they have one/);
  await typing(page, "Prince");
  await page.submit("#f-form");
  assert.equal(page.sent()[0][1].entries[0].name, "Prince");
  await page.press("#f-done", "Add another");
  page.at("#f-name");
  assert.deepEqual(["#f-name", "#f-last", "#f-email", "#f-cohort"].map((q) => page.$(q).value), ["", "", "", "C-A"]);
});

test("AC-LOGINS-ADD: a name with a login and no email says the link goes there, and moves nobody", async () => {
  const page = await adding();
  await typing(page, "avery example", "avery@example.com");
  assert.match(page.say("#f-note"), /already has a login in Cohort A, with no email\. The link goes to that login, and nobody is moved\./);
  assert.ok(page.buttons("#f-form .lg-go").includes("Send the email"));
  await page.submit("#f-form");
  assert.match(page.say("#f-done"), /^The link went to avery example’s login in Cohort A\./);
});

test("AC-LOGINS-ADD: a name with an email, a trainer's name or a shared name sends nothing and says where to go", async () => {
  const twins = [...PEOPLE, { id: "t1", name: "Sam Example", role: "learner", cohort: "C-A" }, { id: "t2", name: "Sam Example", role: "learner", cohort: "C-B" }];
  for (const [name, text] of [["Blake Example", /with the email b…@example\.com\. Nothing is sent\. To change the email, press Access on their row/], ["Trainer Two", /a link only goes to a learner’s login/], ["Sam Example", /2 logins are called Sam Example.*Add email on the right row/]]) {
    const page = await adding({ people: twins });
    await typing(page, name);
    assert.match(page.say("#f-note"), text);
    await page.submit("#f-form");
    assert.match(page.say("#f-err"), text);
    assert.deepEqual(page.sent(), []);
  }
});

test("AC-LOGINS-ADD: names are checked against a loaded list, or nothing is sent", async () => {
  const page = await adding({ over: { [LIST]: drop } });
  await typing(page);
  await page.fill("#f-cohort", "C-A");
  await page.submit("#f-form");
  assert.match(page.say("#f-err"), /couldn’t be loaded, so this name couldn’t be checked\. Nothing was sent/);
  assert.deepEqual(page.sent(), []);
});

test("AC-LOGINS-ADD: a refusal says nothing changed and keeps what was typed", async () => {
  for (const [over, text] of [[refuse(403, ""), /session has expired\. Sign in again in another tab/], [refuse(400, "bad_cohort"), /The email wasn’t sent: that cohort doesn't exist\. Nothing changed\./], [refuse(400, "site_url_not_set"), /sign-in emails aren't set up yet, and nothing was sent/]]) {
    const page = await adding({ over: { [INVITE]: over } });
    await typing(page);
    await page.submit("#f-form");
    assert.match(page.say("#f-err"), text);
    assert.equal(page.$("#f-email").value, "morgan@example.com");
    assert.ok(page.buttons("#f-form .lg-go").includes("Add and send email"), "it can simply be pressed again");
  }
  const page = await adding({ over: { [INVITE]: () => ({ ok: true, sent: 0, results: [{ ok: false, error: "daily_cap" }] }) } });
  await typing(page);
  await page.submit("#f-form");
  assert.match(page.say("#f-err"), /^Not sent: today's email limit is reached; try tomorrow\./);
});

test("AC-LOGINS-ADD: closing with something typed asks once; with nothing typed it just closes", async () => {
  const page = await adding();
  await page.escape("#lg-add");
  assert.deepEqual(page.up(), []);
  await page.click('[data-lg-open="lg-add"]');
  await page.fill("#f-name", "Morgan");
  await page.escape("#lg-add");
  assert.match(page.say("#lg-add .dk-cf-ask"), /^Close without adding them\?/);
  assert.equal(page.buttons("#f-form .lg-go").length, 0, "the question takes the place of the form's buttons");
  await page.click("#lg-add [data-keep]");
  assert.equal(page.$("#f-name").value, "Morgan");
  await page.x("lg-add");
  await page.click("#lg-add [data-drop]");
  assert.deepEqual(page.up(), []);
  await page.click('[data-lg-open="lg-add"]');
  assert.equal(page.$("#f-name").value, "", "a fresh form next time");
});

test("AC-LOGINS-ADD: New cohort steps aside without asking, and loses nothing typed", async () => {
  const page = await adding();
  await typing(page);
  await page.click('[data-newco="f"]');
  assert.deepEqual(page.up(), ["dk-sched-dlg"]);
  await page.click("#dk-sched-dlg [data-x]");
  assert.deepEqual(page.up(), ["lg-add"]);
  assert.deepEqual([page.$("#f-name").value, page.$("#f-email").value], ["Morgan", "morgan@example.com"]);
});

/* ---- AC-LOGINS-CODE ---- */
test("AC-LOGINS-CODE: a code shows once with Copy, no email is sent, and it leaves the page on closing", async () => {
  const page = await adding();
  await typing(page, "Morgan Example", "");
  await page.click("#f-code");
  assert.deepEqual(page.sent(), [[ADD, { name: "Morgan Example", role: "learner", cohort: "C-A" }]]);
  assert.match(page.say("#f-done"), /^Morgan Example is in Cohort A\. Give them this code now\. It can’t be shown again\. ?MADE-UP-CODE ?Copy ?No email was sent\./);
  await page.press("#f-done", "Copy");
  assert.equal(page.live.copied, "MADE-UP-CODE");
  assert.equal(page.say("#f-said"), "Copied.");
  await page.press("#f-done", "Done");
  assert.deepEqual(page.up(), []);
  assert.doesNotMatch(page.doc.body.textContent, /MADE-UP-CODE/);
});

test("AC-LOGINS-CODE: a code nobody copied asks once before it goes, on Done, Escape and Add another", async () => {
  for (const leave of [(p) => p.press("#f-done", "Done"), (p) => p.escape("#lg-add"), (p) => p.press("#f-done", "Add another")]) {
    const page = await adding({ copy: async () => { throw new Error("blocked"); } });
    await typing(page, "Morgan Example", "");
    await page.click("#f-code");
    await page.press("#f-done", "Copy");
    assert.match(page.say("#f-said"), /couldn’t be copied\. Select the code/);
    await leave(page);
    assert.match(page.say("#lg-add .dk-cf-ask"), /without the code\? It hasn’t been copied, and it can’t be shown again/);
    assert.match(page.say("#r-code"), /MADE-UP-CODE/);
    await page.click("#lg-add [data-drop]");
    assert.doesNotMatch(page.doc.body.textContent, /MADE-UP-CODE/);
  }
});

test("AC-LOGINS-CODE: a second login with the same name takes one more press", async () => {
  const page = await adding();
  await typing(page, "Avery Example", "");
  await page.click("#f-code");
  assert.deepEqual(page.sent(), []);
  assert.match(page.say("#f-err"), /already has a login in Cohort A\. A new code makes another person with the same name\. Press “Make a second login”/);
  await page.click("#f-code", { detail: 2 });
  assert.deepEqual(page.sent(), [], "the second half of a double-click is not that press");
  await page.press("#f-form", "Make a second login");
  assert.equal(page.sent().length, 1);
  assert.match(page.say("#f-done"), /MADE-UP-CODE/);
});

/* ---- AC-LOGINS-BULK ---- */
const LISTED = ["Morgan Example, morgan@example.com", "casey@example, Casey Example", "Blake Example, blake@example.com", "Morgan Example <morgan@example.com>", "Avery Example\tavery@example.com", "quinn@example.com"].join("\n");
test("AC-LOGINS-BULK: the check shows every line in order, with its full address and what happens", async () => {
  const page = await bulk(LISTED);
  assert.deepEqual(page.sent(), [], "nothing sends from the list step");
  assert.deepEqual(happens(page), ["Gets an email", "No email. Add it here", "Already has a login in Cohort A. Skipped", "Listed twice, sent once", "Goes to the login they already have in Cohort A.", "No name. Add it here"].map((w, i) => (i === 1 ? "Not an email address. Fix it here" : w)));
  assert.match(page.say("#ei-rows"), /morgan@example\.com.*blake@example\.com.*avery@example\.com/);
  assert.match(page.say("#ei-sum"), /^2 people get an email\. 1 joins Cohort A, and 1 goes to the login they already have\. 2 need a fix/);
  assert.match(page.say("#ei-sum"), /whoever opens a link is signed in as that person/);
  assert.deepEqual(page.buttons("#ei-check .lg-go"), ["Back to the list", "Send 2 emails"]);
});

test("AC-LOGINS-BULK: a fix in place changes the count, and exactly the counted lines are sent", async () => {
  const page = await bulk(LISTED, { waiting: [] });
  const box = page.$('#ei-rows input[data-k="email"]');
  assert.match(box.getAttribute("aria-label"), /Email, line 2/);
  await page.fill(box, "casey@example.com");
  page.at(box, "typing keeps its place");
  assert.equal(happens(page)[1], "Gets an email");
  await page.fill('#ei-rows input[data-k="name"]', "Quinn Example");
  assert.match(page.say("#ei-sum"), /^4 people/);
  await page.press("#ei-check", "Send 4 emails");
  assert.deepEqual(page.sent(), [[INVITE, { entries: [
    { name: "Morgan Example", email: "morgan@example.com" }, { name: "Casey Example", email: "casey@example.com" },
    { name: "Avery Example", email: "avery@example.com" }, { name: "Quinn Example", email: "quinn@example.com" }], cohort: "C-A" }]]);
  assert.match(page.say("#ei-done"), /^4 emails sent\./);
  assert.deepEqual(page.buttons("#ei-done"), ["Done"]);
});

test("AC-LOGINS-BULK: Back to the list keeps the text, with the fixes in it", async () => {
  const page = await bulk(LISTED);
  await page.fill('#ei-rows input[data-k="email"]', "casey@example.com");
  await page.press("#ei-check", "Back to the list");
  assert.equal(page.$("#ei-list").value.split("\n")[1], "Casey Example, casey@example.com");
  assert.equal(page.$("#ei-list").value.split("\n").length, 6);
});

test("AC-LOGINS-BULK: with nothing to send there is no send button", async () => {
  const page = await bulk("Blake Example, blake@example.com");
  assert.match(page.say("#ei-sum"), /^Nobody gets an email yet/);
  assert.deepEqual(page.buttons("#ei-check .lg-go"), ["Back to the list"]);
});

test("AC-LOGINS-BULK: 41 lines or an empty list are stopped at the list", async () => {
  const page = await bulk(Array.from({ length: 41 }, (_, i) => `Person ${i}, p${i}@example.com`).join("\n"));
  assert.match(page.say("#ei-err"), /^That’s 41 lines\. Up to 40 at a time/);
  await page.fill("#ei-list", " \n ");
  await page.submit("#ei-form");
  assert.match(page.say("#ei-err"), /Paste at least one line/);
  assert.ok(page.shown(page.$("#ei-form")));
});

test("AC-LOGINS-BULK: the last step is the service's own answer, line by line, and only what is left goes back", async () => {
  const results = [{ ok: true }, { ok: false, error: "send_failed" }, { ok: false, error: "login_has_email" }];
  const page = await bulk("A One, a@example.com\nB Two, b@example.com\nC Three, c@example.com\nD Four, d@example", { over: { [INVITE]: () => ({ ok: true, sent: 1, results }) } });
  await page.press("#ei-check", "Send 3 emails");
  const said = page.say("#ei-done");
  assert.match(said, /^1 email sent\. A One is in Cohort A\./);
  assert.match(said, /B Two wasn’t sent: the email didn't send; try again\./);
  assert.match(said, /C Three wasn’t sent: this login already has an email\./);
  assert.match(said, /D Four was left out\. The address needs a fix\./);
  await page.press("#ei-done", "Fix the 2 left");
  assert.equal(page.$("#ei-list").value, "B Two, b@example.com\nD Four, d@example");
});

test("AC-LOGINS-BULK: every code the service can answer has plain words", async () => {
  const page = await bulk();
  for (const [code, text] of Object.entries(page.window.FDETrainerEmail.RESULT_TEXT)) {
    page.live.over = { [INVITE]: () => ({ ok: true, sent: 0, results: [{ ok: false, error: code }] }) };
    await page.fill("#ei-list", "Morgan Example, morgan@example.com");
    await page.submit("#ei-form");
    await page.press("#ei-check", "Send 1 email");
    assert.match(page.say("#ei-done"), /^No emails were sent\./);
    assert.ok(page.say("#ei-done").includes("Morgan Example wasn’t sent: " + text + "."), code);
    await page.press("#ei-done", "Done");
    await page.click('[data-lg-open="lg-invite"]');
  }
});

test("AC-LOGINS-BULK: a refused list stays on the check, and closing it asks first", async () => {
  const page = await bulk("Morgan Example, morgan@example.com", { over: { [INVITE]: refuse(403, "") } });
  await page.press("#ei-check", "Send 1 email");
  assert.match(page.say("#ei-said"), /Sign in again in another tab.*What you typed stays here/);
  await page.escape("#lg-invite");
  assert.match(page.say("#lg-invite .dk-cf-ask"), /^Close without sending\?/);
  await page.click("#lg-invite [data-keep]");
  assert.deepEqual(page.buttons("#ei-check .lg-go"), ["Back to the list", "Send 1 email"]);
});

/* ---- AC-LOGINS-INVITES ---- */
test("AC-LOGINS-INVITES: each one has a name, a hint, when it was sent, and its state when it no longer works", async () => {
  const page = await open();
  const rows = page.$$("#iv-list li").map(words);
  assert.match(rows[0], /^Casey Example, sent yesterday ?c…@example\.com/);
  assert.doesNotMatch(rows[0], /Expired/);
  assert.match(rows[1], /^Emery Example, sent 3 days ago ?Expired/);
});

test("AC-LOGINS-INVITES: Resend asks in the page, names the cohort, and sends once", async () => {
  const page = await open();
  await page.press('#iv-list [data-ref="r1"]', "Resend");
  assert.match(page.say(".lg-ivq"), /^Send Casey Example \(c…@example\.com\) a sign-in link\? It works once, within 48 hours.*The old link stops working\. If they have no login yet, one is added in Cohort A\./);
  assert.deepEqual(page.sent(), []);
  page.at('#iv-list [data-iv="no"]');
  await page.press('#iv-list [data-ref="r2"]', "Cancel");
  assert.equal(page.$$(".lg-ivq").length, 1, "one question at a time");
  assert.match(page.say(".lg-ivq"), /^Cancel Emery Example’s invite\? The link stops working\./);
  await page.press(".lg-ivq", "Keep the invite");
  await page.press('#iv-list [data-ref="r1"]', "Resend");
  await page.press(".lg-ivq", "Send a new link");
  assert.deepEqual(page.sent(), [[RESEND, { ref: "r1", cohort: "C-A" }]]);
  assert.match(page.say("#iv-said"), /^A new link went to Casey Example/);
});

test("AC-LOGINS-INVITES: with every cohort in the bar no cohort is sent or named", async () => {
  const page = await open();
  const pick = page.$("#dk-tools select");
  pick.value = "__all"; pick.dispatch("change"); await page.settleAll();
  await page.press('#iv-list [data-ref="r1"]', "Resend");
  assert.doesNotMatch(page.say(".lg-ivq"), /Cohort/);
  await page.press(".lg-ivq", "Send a new link");
  assert.deepEqual(page.sent(), [[RESEND, { ref: "r1" }]]);
});

test("AC-LOGINS-INVITES: Cancel takes it off the list; a failed read and none waiting are different words", async () => {
  const page = await open();
  await page.press('#iv-list [data-ref="r1"]', "Cancel");
  await page.press(".lg-ivq", "Cancel the invite");
  assert.deepEqual(page.sent(), [[CANCEL, { ref: "r1" }]]);
  assert.equal(page.$$("#iv-list li").length, 1);
  assert.equal(page.say("#iv-said"), "Casey Example’s invite is cancelled.");
  assert.equal((await open({ waiting: [] })).say("#iv-list"), "No invites waiting.");
  const bad = await open({ over: { [INVITES]: drop } });
  assert.match(bad.say("#iv-list"), /^The invites couldn’t be loaded\./);
  bad.live.over = {};
  await bad.press("#iv-list", "Try again");
  assert.equal(bad.$$("#iv-list li").length, 2);
});

/* ---- AC-LOGINS-EMAIL ---- */
test("AC-LOGINS-EMAIL: Add email opens a small pop-up, sends today's request, and comes back to the row", async () => {
  const page = await open();
  await page.click(page.row("Avery").querySelector("[data-email-add]"));
  assert.deepEqual(page.up(), ["lg-email"]);
  assert.match(page.say("#em-who"), /^Email for Avery Example\. Use this when an invite can’t be used/);
  await page.submit("#em-form");
  assert.match(page.say("#em-err"), /^Type their email/);
  await page.fill("#em-email", "avery@example.com");
  await page.submit("#em-form");
  assert.deepEqual(page.sent(), [[SET, { id: id(1), email: "avery@example.com" }]]);
  assert.deepEqual(page.up(), []);
  assert.equal(page.say("#lg-said"), "Avery Example can sign in with avery@example.com now.");
  assert.equal(words(page.row("Avery").children[2]), "a…@example.com");
  assert.ok(page.row("Avery").contains(page.doc.activeElement), "focus is on the same person's row");
});

test("AC-LOGINS-EMAIL: a refusal keeps the words and what was typed", async () => {
  for (const [error, text] of [["email_in_use", "That email is already on another login."], ["bad_email", "That isn't an email address."], ["owner_code_only", "Owner logins sign in with their access code only."]]) {
    const page = await open({ over: { [SET]: refuse(400, error) } });
    await page.click(page.row("Avery").querySelector("[data-email-add]"));
    await page.fill("#em-email", "avery@example.com");
    await page.submit("#em-form");
    assert.equal(page.say("#em-err"), text);
    assert.equal(page.$("#em-email").value, "avery@example.com");
  }
});

test("AC-LOGINS-EMAIL: Remove email is on the Access tab, asks in the page, and says what stops", async () => {
  const page = await open();
  assert.equal(page.$$("#list-body button").filter((b) => /Remove/.test(words(b))).length, 0);
  await access(page, "Blake");
  assert.match(page.say("#dk-mail"), /They can sign in with b…@example\.com/);
  await page.click('[data-do="email"]');
  assert.match(page.say("#dk-mail-q"), /^Remove Blake Example’s email\? Email sign-in stops for them at once, including any sign-in link already sent\. Their access code keeps working\./);
  page.at('[data-mail="no"]');
  assert.deepEqual(page.sent(), []);
  await page.click('[data-mail="yes"]');
  assert.deepEqual(page.sent(), [[SET, { id: id(2), email: "" }]]);
  assert.match(page.say("#dk-mail"), /Email removed\./);
  assert.equal(words(page.row("Blake").children[2]), "Add email for Blake Example");
  const none = await open();
  await access(none, "Avery");
  assert.ok(!none.$("#dk-mail"), "nothing to remove");
});

test("AC-LOGINS-EMAIL: the new code and the email share one card, so Access is three cards with an email or without", async () => {
  const cards = (page) => page.$$(".ac-row > .ac h3").map(words), three = ["Can’t sign in?", "Role", "Remove access"];
  const page = await open();
  await access(page, "Avery");
  assert.deepEqual(cards(page), three);
  assert.ok(!page.$('[data-do="email"]'));
  const mail = await open();
  await access(mail, "Blake");
  assert.deepEqual(cards(mail), three);
  assert.deepEqual(Array.from(mail.$("#dk-mail").querySelectorAll(".ac-a button"), words), ["Issue new code", "Remove email"]);
  await mail.click('[data-do="email"]');
  await mail.click('[data-mail="yes"]');
  assert.match(mail.say("#dk-mail"), /They sign in with their access code\./);
  assert.ok(!mail.$('[data-do="reissue"]').hidden, "a new code can still be issued");
});

/* ---- AC-LOGINS-REVOKED ---- */
test("AC-LOGINS-REVOKED: the list and Restore are in the pop-up, and the outcome is a line there", async () => {
  const page = await open();
  await page.click('[data-lg-open="lg-revoked"]');
  assert.match(page.say("#rv-list"), /^Riley Example Learner, 2026-12-01/);
  page.live.over = { [RESTORE]: refuse(409, "name_taken") };
  await page.click("[data-restore]");
  assert.equal(page.say("#rv-said"), "Could not restore Riley Example (name_taken). Nothing changed.");
  page.live.over = {};
  await page.click("[data-restore]");
  assert.deepEqual(page.sent().at(-1), [RESTORE, { id: id(7) }]);
  assert.equal(page.say("#rv-said"), "Riley Example is restored.");
  assert.equal(page.say("#rv-msg"), "Nothing revoked.");
  assert.ok(page.names().includes("Riley Example"));
});

/* ---- AC-LOGINS-UNSURE ---- */
const LOST = [["dropped", drop], ["a 503", refuse(503, "unavailable")], ["a page that isn't an answer", () => ({ status: 200, body: null })]];
test("AC-LOGINS-UNSURE: an email with no answer is never called unsent, and only a named risk repeats it", async () => {
  for (const [why, lost] of LOST) {
    const page = await adding({ over: { [INVITE]: lost } });
    await typing(page);
    await page.submit("#f-form");
    const said = page.say("#f-err");
    assert.match(said, /^This couldn’t be confirmed, so the email may have gone out\. Morgan Example isn’t in the lists yet\..*Press “Send it again anyway” only if you’re sure it’s missing: they could get two emails\./, why);
    assert.doesNotMatch(said, /[Nn]othing (was sent|changed)/, why);
    assert.deepEqual(page.buttons("#f-form .lg-go"), ["Send it again anyway", "Check the lists"]);
    await page.submit("#f-form");
    assert.equal(page.sent(INVITE).length, 1, "Enter only reads the lists: " + why);
    page.live.over = {};
    await page.click("#f-again");
    assert.equal(page.sent(INVITE).length, 2);
    assert.match(page.say("#f-done"), /The login email went to morgan@example\.com/);
  }
});

test("AC-LOGINS-UNSURE: when the lists show the email went out, that is the answer", async () => {
  const page = await adding();
  page.live.over = { [INVITE]: (b) => { page.live.does[INVITE](b); return drop(); } };
  await typing(page);
  await page.submit("#f-form");
  assert.match(page.say("#f-done"), /^Morgan Example’s email went out\. The answer was lost, but the lists show it, sent today\./);
  await page.press("#f-done", "Done");
  await page.click('[data-lg-open="lg-add"]');
  await typing(page);
  assert.match(page.say("#f-note"), /The lists show that Morgan Example’s email went out\. To send another, press Resend/);
  await page.submit("#f-form");
  assert.equal(page.sent(INVITE).length, 1);
});

test("AC-LOGINS-UNSURE: it is remembered across closing and across Bulk invite, for the name or the address", async () => {
  const page = await adding({ over: { [INVITE]: drop } });
  await typing(page);
  await page.submit("#f-form");
  await page.escape("#lg-add"); await page.click("#lg-add [data-drop]");
  await page.click('[data-lg-open="lg-invite"]');
  await page.fill("#ei-list", "M Example, MORGAN@example.com\nQuinn Example, quinn@example.com");
  await page.submit("#ei-form");
  assert.deepEqual(happens(page), ["The last try couldn’t be confirmed, so it may have been sent", "Gets an email"]);
  assert.ok(page.buttons("#ei-check .lg-go").includes("Send 1 email"));
  await page.press("#ei-rows", "Send it again anyway");
  assert.match(happens(page)[0], /may get two/);
  assert.ok(page.buttons("#ei-check .lg-go").includes("Send 2 emails"));
});

test("AC-LOGINS-UNSURE: if the lists can't be read either, nothing offers to send again", async () => {
  const page = await adding({ over: { [INVITE]: drop } });
  page.live.over[INVITES] = drop;
  await typing(page);
  await page.submit("#f-form");
  assert.match(page.say("#f-err"), /The lists couldn’t be loaded either\. Press “Check the lists”/);
  assert.deepEqual(page.buttons("#f-form .lg-go"), ["Check the lists"]);
});

test("AC-LOGINS-UNSURE: a code whose answer was lost points to a new code, and is not made twice", async () => {
  const page = await adding();
  page.live.over = { [ADD]: (b) => { page.live.does[ADD](b); return drop(); } };
  await typing(page, "Morgan Example", "");
  await page.click("#f-code");
  assert.match(page.say("#f-done"), /^Morgan Example has a login in Cohort A\. The answer was lost, and the code with it\. To get a new one, press Access on their row, then Issue new code\./);
  assert.equal(page.sent(ADD).length, 1);
});

test("AC-LOGINS-UNSURE: a bulk send with no answer says what the lists show for each person", async () => {
  const page = await bulk("Morgan Example, morgan@example.com\nQuinn Example, quinn@example.com");
  page.live.over = { [INVITE]: (b) => { page.live.does[INVITE]({ ...b, entries: b.entries.slice(0, 1) }); return drop(); } };
  await page.press("#ei-check", "Send 2 emails");
  assert.match(page.say("#ei-done"), /^This couldn’t be confirmed\. Some or all of the 2 emails may have gone out\..*Morgan Example went out, sent today\..*Quinn Example isn’t in the lists yet\./);
  assert.deepEqual(page.buttons("#ei-done"), ["Send 1 again anyway", "Check the lists"]);
  page.live.over = {};
  await page.press("#ei-done", "Send 1 again anyway");
  assert.deepEqual(page.sent(INVITE)[1][1].entries, [{ name: "Quinn Example", email: "quinn@example.com" }], "only the one the lists don't show");
  assert.match(page.say("#ei-done"), /^1 email sent\./);
});

test("AC-LOGINS-UNSURE: an answer with the wrong number of lines is no answer", async () => {
  const page = await bulk("Morgan Example, morgan@example.com\nQuinn Example, quinn@example.com", { over: { [INVITE]: () => ({ ok: true, sent: 1, results: [{ ok: true }] }) } });
  await page.press("#ei-check", "Send 2 emails");
  assert.match(page.say("#ei-done"), /^This couldn’t be confirmed/);
});

test("AC-LOGINS-UNSURE: nothing sends twice while a send is out, and closing can't lose its result", async () => {
  const hold = gate(), page = await adding();
  page.live.over = { [INVITE]: async (b) => { await hold.wait; return page.live.does[INVITE](b); } };
  await typing(page);
  await page.submit("#f-form");
  await page.submit("#f-form");
  await page.click("#f-go", { detail: 2 });
  await page.click("#lg-add [data-lg-close]");
  await page.escape("#lg-add");
  assert.deepEqual(page.up(), ["lg-add"]);
  assert.equal(page.$("#f-go").getAttribute("aria-disabled"), "true");
  page.$("#lg-add").close(); await page.settleAll(); // what a browser may force
  hold.free(); await page.settleAll();
  assert.equal(page.sent(INVITE).length, 1);
  assert.deepEqual(page.up(), ["lg-add"], "it comes back with the result");
  assert.match(page.say("#f-done"), /^Morgan Example is in Cohort A/);
});

test("AC-LOGINS-UNSURE: Enter held down never submits", async () => {
  const page = await adding();
  let stopped = 0;
  const key = (repeat) => page.$("#f-name").dispatch("keydown", { key: "Enter", repeat, preventDefault() { stopped += 1; } });
  key(false); assert.equal(stopped, 0);
  key(true); assert.equal(stopped, 1);
});

test("AC-LOGINS-UNSURE: resend, cancel, an email and a restore each check before they repeat", async () => {
  const page = await open();
  page.live.over = { [RESEND]: drop, [SET]: drop, [RESTORE]: drop };
  await page.press('#iv-list [data-ref="r1"]', "Resend");
  await page.press(".lg-ivq", "Send a new link");
  assert.match(page.say("#iv-said"), /^This couldn’t be confirmed, so a new link may have gone out\. The list still shows the invite sent yesterday\./);
  await page.press('#iv-list [data-ref="r1"]', "Resend");
  assert.match(page.say(".lg-ivq"), /^The last resend couldn’t be confirmed, so this may be a second email\./);
  assert.ok(page.buttons(".lg-ivq").includes("Send it again anyway"));
  await page.press(".lg-ivq", "Don’t send");

  await page.click(page.row("Avery").querySelector("[data-email-add]"));
  await page.fill("#em-email", "avery@example.com");
  await page.submit("#em-form");
  assert.match(page.say("#em-err"), /^This couldn’t be confirmed, so it may have been saved\./);
  await page.submit("#em-form");
  assert.equal(page.sent(SET).length, 1, "the main button only checks the list");
  page.live.does[SET]({ id: id(1), email: "avery@example.com" });
  await page.submit("#em-form");
  assert.deepEqual(page.up(), []);
  assert.match(page.say("#lg-said"), /The answer was lost, but the list shows an email for Avery Example/);

  await page.click('[data-lg-open="lg-revoked"]');
  await page.click("[data-restore]");
  assert.match(page.say("#rv-said"), /couldn’t be confirmed, so it may have gone through/);
  assert.match(page.say("[data-restore]"), /^Restore again anyway/);
});

test("AC-LOGINS-UNSURE: removing an email with no answer says what the list shows", async () => {
  const page = await open({ over: { [SET]: refuse(502, "bad_gateway") } });
  await access(page, "Blake");
  await page.click('[data-do="email"]');
  await page.click('[data-mail="yes"]');
  assert.match(page.say("#dk-mail .ac-msg"), /^This couldn’t be confirmed, so the email may be removed\. The list still shows it/);
  await page.click('[data-do="email"]');
  assert.match(page.say("#dk-mail-q"), /^The last try couldn’t be confirmed, and the list still shows an email\./);
  assert.equal(page.sent(SET).length, 1);
});

test("AC-LOGINS-UNSURE: nothing about people, codes or unconfirmed sends is saved in the browser", async () => {
  const page = await adding({ over: { [INVITE]: drop } });
  const set = [];
  for (const s of [page.window.localStorage, page.window.sessionStorage]) { const was = s.setItem; s.setItem = (k, v) => { set.push(k + "=" + v); was(k, v); }; }
  await typing(page);
  await page.submit("#f-form");
  await typing(page, "Quinn Example", "");
  await page.fill("#f-email", "");
  await page.click("#f-code");
  assert.match(page.say("#r-code"), /MADE-UP-CODE/);
  assert.ok(!set.some((x) => /Morgan|Quinn|example\.com|MADE-UP/.test(x)), set.join("; "));
});

/* ---- AC-LOGINS-ROLES ---- */
test("AC-LOGINS-ROLES: other roles have no email box and one button that gives a code", async () => {
  const page = await adding();
  for (const [role, help] of [["practice", /Not scored/], ["qc", /View only/], ["trainer", /Gets this desk/]]) {
    await page.fill("#f-role", role);
    assert.ok(!page.shown(page.$("#f-email")), role);
    assert.deepEqual(page.buttons("#f-form .lg-go"), ["Create code"]);
    assert.match(page.say("#f-role-h"), help);
  }
  await page.fill("#f-name", "Trainer Three");
  await page.submit("#f-form");
  assert.deepEqual(page.sent(), [[ADD, { name: "Trainer Three", role: "trainer", cohort: "C-A" }]]);
  assert.match(page.say("#f-done"), /^Trainer Three has a trainer login\./);
});

test("AC-LOGINS-ROLES: a trainer who isn't the owner sees no owner-only thing", async () => {
  const page = await adding({ owner: false });
  assert.ok(!page.shown(page.$('#f-role option[value="trainer"]')) && !page.shown(page.$('[data-newco="f"]')));
  await page.escape("#lg-add");
  assert.equal(words(page.row("Trainer One").children[4]), "", "no Access on a trainer's row");
  assert.equal(words(page.row("Trainer Two").children[2]), "Code only");
  assert.ok(page.row("Avery").querySelector("[data-access]"));
});

/* ---- AC-LOGINS-OFF ---- */
test("AC-LOGINS-OFF: with email sign-in off nothing about email shows, and the form gives a code", async () => {
  const page = await adding({ mail: false });
  assert.ok(!page.shown(page.$("#f-email")) && !page.shown(page.$('[data-lg-open="lg-invite"]')) && !page.shown(page.$("#iv-h")));
  assert.equal(page.$$("#list-tbl thead th").filter((n) => page.shown(n)).length, 4);
  assert.equal(page.row("Avery").children.length, 4);
  assert.equal(page.$("#lg-q").getAttribute("aria-label"), "Find a name");
  assert.equal(page.reads(INVITES), 0);
  assert.deepEqual(page.buttons("#f-form .lg-go"), ["Create code"]);
  await typing(page, "Morgan Example", "");
  await page.submit("#f-form");
  assert.deepEqual(page.sent(), [[ADD, { name: "Morgan Example", role: "learner", cohort: "C-A" }]]);
});

/* ---- the fix round: nobody is added or emailed twice, the button says exactly what is sent, no result is lost ---- */
const listOf = (live) => ({ ok: true, you: { id: id(9), owner: true, cohorts: ["C-A", "C-B"] }, logins: structuredClone(live.people), revoked: structuredClone(live.revoked) });
// Both lists keep answering with what they show now, as they do for a minute after a change. Returns what ends that.
const lagging = (page) => {
  const old = structuredClone({ people: page.live.people, revoked: page.live.revoked, waiting: page.live.waiting });
  page.live.over = { ...page.live.over, [LIST]: () => listOf(old), [INVITES]: () => ({ ok: true, invites: old.waiting }) };
  return () => { page.live.over = {}; };
};
// Starts a read of the logins, or of the invites, that lands only when the returned function is called.
const lateLogins = async (page) => {
  const hold = gate();
  page.live.over = { [LIST]: async () => { await hold.wait; return listOf(page.live); } };
  await page.click(page.row("Avery").querySelector("[data-email-add]"));
  await page.fill("#em-email", "avery@example.com");
  await page.submit("#em-form");
  return async () => { hold.free(); await page.settleAll(); };
};
const lateInvites = async (page) => {
  const hold = gate();
  page.live.over = { [INVITES]: async () => { await hold.wait; return { ok: true, invites: structuredClone(page.live.waiting) }; } };
  await page.press('#iv-list [data-ref="r2"]', "Cancel");
  await page.press(".lg-ivq", "Cancel the invite");
  return async () => { hold.free(); await page.settleAll(); };
};
const openBulk = async (page, text) => { await page.click('[data-lg-open="lg-invite"]'); await page.fill("#ei-list", text); await page.submit("#ei-form"); };
const forced = async (page, dlg) => { page.$("#" + dlg).close(); await page.settleAll(); }; // what a browser may do on a second Escape
const MORGAN = "Morgan Example, morgan@example.com";

test("AC-LOGINS-ADD: an email that just went out counts as sent until the lists show it", async () => {
  const page = await adding(), catchUp = lagging(page);
  await typing(page);
  await page.submit("#f-form");
  assert.match(page.say("#f-done"), /The login email went to morgan@example\.com/);
  await page.press("#f-done", "Add another");
  await typing(page);
  assert.match(page.say("#f-note"), /^An email already went to morgan@example\.com for Morgan Example, and the lists don’t show it yet\. Press “Send it again anyway” only if you’re sure: they could get two emails\./);
  assert.deepEqual(page.buttons("#f-form .lg-go"), ["Send it again anyway", "Check the lists"]);
  await page.submit("#f-form");
  assert.equal(page.sent(INVITE).length, 1, "the main button and Enter only read the lists");
  assert.match(page.say("#f-err"), /The lists don’t show it yet/);
  await typing(page, "Someone Else", "MORGAN@example.com");
  assert.match(page.say("#f-note"), /already went to morgan@example\.com for Morgan Example/, "the address counts too");
  await typing(page);
  catchUp();
  await page.submit("#f-form");
  assert.match(page.say("#f-err"), /The lists show that Morgan Example’s email went out\. To send another, press Resend/);
  assert.equal(page.sent(INVITE).length, 1);
  assert.ok(!page.buttons("#f-form .lg-go").includes("Send it again anyway"));
});

test("AC-LOGINS-ADD: the press that names the risk does send again", async () => {
  const page = await adding(); lagging(page);
  await typing(page);
  await page.submit("#f-form");
  await page.press("#f-done", "Add another");
  await typing(page);
  await page.click("#f-again");
  assert.equal(page.sent(INVITE).length, 2);
});

test("AC-LOGINS-CODE: a login just made with a code isn't made twice while the list catches up", async () => {
  const page = await adding(), catchUp = lagging(page);
  const code = async () => { await typing(page, "Morgan Example", ""); };
  await code();
  await page.click("#f-code");
  await page.press("#f-done", "Copy");
  await page.press("#f-done", "Add another");
  await code();
  assert.match(page.say("#f-note"), /^Morgan Example was just added with a code, and the lists don’t show it yet\. Press “Add it again anyway” only if you’re sure: it could make two people\./);
  assert.ok(!page.shown(page.$("#f-code")));
  await page.submit("#f-form");
  assert.equal(page.sent(ADD).length, 1);
  catchUp();
  await page.submit("#f-form");
  assert.match(page.say("#f-note"), /Morgan Example already has a login in Cohort A/);
  assert.equal(page.sent(ADD).length, 1);
});

test("AC-LOGINS-BULK: a list sent twice is left out line by line, before and after the lists show it", async () => {
  const page = await open(), catchUp = lagging(page), TWO = MORGAN + "\nParker Example, parker@example.com";
  await openBulk(page, TWO);
  await page.press("#ei-check", "Send 2 emails");
  await page.press("#ei-done", "Done");
  await openBulk(page, TWO);
  assert.deepEqual(happens(page), ["An email already went to morgan@example.com for Morgan Example, and the lists don’t show it yet", "An email already went to parker@example.com for Parker Example, and the lists don’t show it yet"]);
  assert.deepEqual(page.buttons("#ei-check"), ["Send it again anyway", "Send it again anyway", "Back to the list"]);
  await page.press("#ei-check", "Back to the list");
  catchUp();
  await page.submit("#ei-form");
  assert.match(happens(page)[0], /^An email already went to morgan@example\.com for Morgan Example, and the invite is still waiting$/);
  assert.deepEqual(page.buttons("#ei-check"), ["Send it again anyway", "Send it again anyway", "Back to the list"]);
  assert.equal(page.sent(INVITE).length, 1);
  await page.press("#ei-rows", "Send it again anyway");
  await page.press("#ei-check", "Send 1 email");
  assert.deepEqual(page.sent(INVITE)[1][1].entries, [{ name: "Morgan Example", email: "morgan@example.com" }]);
});

test("AC-LOGINS-BULK: an invite someone else sent, still waiting at the same address, holds the line and the form", async () => {
  const page = await bulk("casey example, casey@example.com\nCasey Example, casey@example.org\nEmery Example, emery@example.com");
  assert.equal(happens(page)[0], "An invite to c…@example.com, sent yesterday, is still waiting");
  assert.match(happens(page)[1], /^Gets an email\. An invite to c…@example\.com, sent yesterday, is still waiting\. If that address is wrong, cancel it first\.$/, "another address is told, not held");
  assert.equal(happens(page)[2], "Gets an email", "an expired invite isn't waiting");
  const one = await adding();
  await typing(one, "Casey Example", "casey@example.com");
  assert.match(one.say("#f-note"), /^An invite to c…@example\.com, sent yesterday, is still waiting\. Nothing is sent\. To send another, press Resend under Invites waiting\./);
  await one.submit("#f-form");
  one.at("#f-name");
  assert.deepEqual(one.sent(), []);
});

test("AC-LOGINS-BULK: when the lists change under the check, the rows and the count change before anything is sent", async () => {
  const page = await open(), land = await lateLogins(page);
  await openBulk(page, "Blake Example, blake@example.com\nQuinn Example, quinn@example\nParker Example, parker@example.com");
  assert.ok(page.buttons("#ei-check").includes("Send 1 email"));
  const box = page.$('#ei-rows input[data-k="email"]');
  box.focus(); box.value = "quinn@example.or"; box.dispatch("input"); await page.settleAll();
  assert.ok(page.buttons("#ei-check").includes("Send 2 emails"));
  delete page.live.people.find((l) => l.name === "Blake Example").email;
  await land();
  assert.equal(happens(page)[0], "Goes to the login they already have in Cohort A.");
  assert.ok(page.buttons("#ei-check").includes("Send 3 emails"));
  assert.match(page.say("#ei-said"), /^The lists changed while this was open\. 3 emails will be sent now, not 2\./);
  assert.ok(page.$('#ei-rows input[data-k="email"]') === box && box.value === "quinn@example.or");
  page.at(box, "typing keeps its place");
  await page.press("#ei-check", "Send 3 emails");
  assert.deepEqual(page.sent(INVITE)[0][1].entries.map((e) => e.name), ["Blake Example", "Quinn Example", "Parker Example"]);
});

test("AC-LOGINS-BULK: a press for one reason doesn't carry over to a new one", async () => {
  const page = await open(), land = await lateInvites(page);
  await openBulk(page, "Riley Example, riley@example.com");
  assert.deepEqual(page.buttons("#ei-check"), ["Send it anyway", "Back to the list"]);
  await page.press("#ei-rows", "Send it anyway");
  assert.ok(page.buttons("#ei-check").includes("Send 1 email"));
  page.live.waiting.push({ ref: "r7", name: "Riley Example", email: "r…@example.com", sentAt: ago(0), state: "sent" });
  await land();
  assert.match(happens(page)[0], /still waiting\. A revoked login/);
  assert.deepEqual(page.buttons("#ei-check"), ["Send it again anyway", "Back to the list"]);
  assert.match(page.say("#ei-said"), /Nothing will be sent now, not 1 email\./);
});

const TYPO = "morgan@exmaple.com";
test("AC-LOGINS-UNSURE: a lost send to a mistyped address never passes for the corrected one", async () => {
  const page = await adding();
  page.live.over = { [INVITE]: (b) => { page.live.does[INVITE](b); return drop(); } };
  await typing(page, "Morgan Example", TYPO);
  await page.submit("#f-form");
  assert.match(page.say("#f-done"), /It went to morgan@exmaple\.com\./);
  page.live.over = {};
  await page.press("#f-done", "Add another");
  await typing(page);
  const said = /An email for Morgan Example went to morgan@exmaple\.com, not to this address\. Cancel that invite under Invites waiting first/;
  assert.match(page.say("#f-note"), said);
  await page.submit("#f-form");
  assert.match(page.say("#f-err"), said);
  page.at("#f-email");
  assert.ok(!page.shown(page.$("#f-done")) && !/morgan@example\.com/.test(page.say("#lg-add")), "the new address is never called sent");
  assert.equal(page.sent(INVITE).length, 1);
  await page.escape("#lg-add"); await page.click("#lg-add [data-drop]");
  await openBulk(page, MORGAN);
  assert.match(happens(page)[0], said);
  assert.deepEqual(page.buttons("#ei-check"), ["Back to the list"], "it can't be sent until that invite is cancelled");
  await page.escape("#lg-invite"); await page.click("#lg-invite [data-drop]");
  await page.press("#iv-list li:last-child", "Cancel");
  await page.press(".lg-ivq", "Cancel the invite");
  await page.click('[data-lg-open="lg-add"]');
  await typing(page);
  await page.submit("#f-form");
  assert.match(page.say("#f-done"), /The link went to Morgan Example’s login in Cohort A\. The login email went to morgan@example\.com/);
});

test("AC-LOGINS-UNSURE: until the lists show it, a mistyped address only may have been sent to", async () => {
  const page = await adding({ over: { [INVITE]: drop } });
  await typing(page, "Morgan Example", TYPO);
  await page.submit("#f-form");
  await page.fill("#f-email", "morgan@example.com");
  assert.match(page.say("#f-note"), /^An email for Morgan Example may have gone to morgan@exmaple\.com, not to this address\. If that invite shows under Invites waiting, cancel it there first\./);
  await page.submit("#f-form");
  assert.equal(page.sent(INVITE).length, 1);
  await openBulk(page, MORGAN);
  assert.match(happens(page)[0], /may have gone to morgan@exmaple\.com, not to this address/);
  assert.ok(!page.buttons("#ei-check").some((b) => /^Send \d/.test(b)));
});

test("AC-LOGINS-LIST: a search that finds nobody here says where the match is", async () => {
  const page = await open();
  const finds = async (text, count) => { await page.fill("#lg-q", text); assert.equal(page.say("#lg-count"), count); };
  await finds("Harper", "No one here matches. 1 match is hidden from the desk.");
  assert.equal(page.say("#list-msg"), "No one in this table matches.");
  await finds("Drew", "No one here matches. 1 match is in Cohort B.");
  await finds("r", "4 of 6 people match. 1 more match is hidden from the desk. 1 more match is in Cohort B.");
  await finds("nobody", "No one matches.");
  assert.doesNotMatch(page.say("#list-msg"), /everyone/);
  await page.fill("#lg-q", "Harper");
  await page.fill("#lgf-role", "practice");
  assert.match(page.say("#lg-count"), /^No one here matches\. 1 match is left out by the role filter\./);
});

test("AC-LOGINS-BULK: a name with a revoked login waits for its own press, in the form's words", async () => {
  const page = await adding();
  await typing(page, "Riley Example", "riley@example.com");
  const words = page.say("#f-note");
  assert.match(words, /^A revoked login is called Riley Example\. If it’s the same person, restore it with Show revoked instead\.$/);
  await page.escape("#lg-add"); await page.click("#lg-add [data-drop]");
  await openBulk(page, "Riley Example, riley@example.com");
  assert.deepEqual(happens(page), [words]);
  assert.deepEqual(page.buttons("#ei-check"), ["Send it anyway", "Back to the list"]);
  await page.press("#ei-rows", "Send it anyway");
  await page.press("#ei-check", "Send 1 email");
  assert.equal(page.sent(INVITE).length, 1);
});

test("AC-LOGINS-ADD: a waiting invite is named for someone with no login, for an email and for a code", async () => {
  const page = await adding();
  await typing(page, "Casey Example", "");
  assert.equal(page.say("#f-note"), "An invite to c…@example.com, sent yesterday, is still waiting.");
  await page.fill("#f-role", "practice");
  assert.equal(page.say("#f-note"), "An invite to c…@example.com, sent yesterday, is still waiting.");
});

test("AC-LOGINS-BULK: invites that couldn't be read are read once more, then the check says so before anything is sent", async () => {
  const waiting = [{ ref: "r9", name: "Harper Example", email: "h…@example.com", sentAt: ago(1), state: "sent" }], over = { [INVITES]: refuse(503, "unavailable") };
  const page = await open({ waiting, over });
  const before = page.reads(INVITES);
  await openBulk(page, "Harper Example, harper@example.com");
  assert.equal(page.reads(INVITES), before + 1);
  assert.match(page.say("#ei-sum"), /The invites waiting couldn’t be loaded, so an earlier invite can’t be ruled out\./);
  assert.deepEqual(page.sent(), []);
  const back = await open({ waiting, over: { ...over } });
  back.live.over = {};
  await openBulk(back, "Harper Example, harper@example.com");
  assert.match(happens(back)[0], /^An invite to h…@example\.com, sent yesterday, is still waiting$/);
  assert.doesNotMatch(back.say("#ei-sum"), /couldn’t be loaded/);
});

test("AC-LOGINS-ADD: with the invites unread, the first press sends nothing and says why", async () => {
  const page = await adding({ over: { [INVITES]: refuse(503, "unavailable") } });
  await typing(page);
  await page.submit("#f-form");
  assert.match(page.say("#f-err"), /^The invites waiting couldn’t be loaded, so an earlier invite can’t be ruled out\. Nothing was sent\. Press “Send without checking”/);
  assert.equal(page.say("#f-note"), "", "said once");
  assert.deepEqual(page.sent(), []);
  assert.ok(page.buttons("#f-form .lg-go").includes("Send without checking"));
  await page.submit("#f-form");
  assert.equal(page.sent(INVITE).length, 1);
});

test("AC-LOGINS-REVOKED: closing during a restore is held, so its answer is read", async () => {
  const page = await open(), hold = gate();
  page.live.over = { [RESTORE]: async () => { await hold.wait; return refuse(409, "bad_cohort")(); } };
  await page.click('[data-lg-open="lg-revoked"]');
  await page.press("#rv-list", "Restore");
  await page.click("#lg-revoked [data-lg-close]");
  await page.escape("#lg-revoked");
  assert.deepEqual(page.up(), ["lg-revoked"]);
  await forced(page, "lg-revoked");
  hold.free(); await page.settleAll();
  assert.deepEqual(page.up(), ["lg-revoked"], "it comes back with the answer");
  assert.match(page.say("#rv-said"), /^Could not restore Riley Example \(that cohort doesn't exist\)\. Nothing changed\./);
  await page.x("lg-revoked");
  assert.deepEqual(page.up(), []);
});

test("AC-LOGINS-EMAIL: a removal whose panel was closed says how it ended on the tab, with the name", async () => {
  for (const [answer, text] of [[(b, live) => live.does[SET](b), /^Blake Example’s email was removed\.$/], [refuse(403, ""), /^Blake Example’s email: Your trainer session has expired.*Nothing changed\.$/], [refuse(502, ""), /^Blake Example’s email: This couldn’t be confirmed, so the email may be removed\./]]) {
    const page = await open(), hold = gate();
    page.live.over = { [SET]: async (b) => { await hold.wait; return answer(b, page.live); } };
    await access(page, "Blake");
    await page.click('[data-do="email"]');
    await page.click('[data-mail="yes"]');
    await forced(page, "dk-learner");
    hold.free(); await page.settleAll();
    assert.match(page.say("#lg-said"), text);
  }
});

test("AC-LOGINS-BULK: lines left after a send aren't lost by closing", async () => {
  for (const leave of [(p) => p.press("#ei-done", "Done"), (p) => p.x("lg-invite"), (p) => p.escape("#lg-invite")]) {
    const page = await bulk(MORGAN + "\nParker Example, parker.example\nQuinn Example");
    await page.press("#ei-check", "Send 1 email");
    await leave(page);
    assert.deepEqual(page.up(), ["lg-invite"]);
    assert.match(page.say("#lg-invite .dk-cf-ask"), /^Close with 2 lines left\? They weren’t sent, and closing loses them\./);
    await page.click("#lg-invite [data-keep]");
    await page.press("#ei-done", "Fix the 2 left");
    assert.equal(page.$("#ei-list").value, "Parker Example, parker.example\nQuinn Example");
  }
  const lost = await bulk(MORGAN + "\nParker Example, parker.example", { over: { [INVITE]: drop } });
  await lost.press("#ei-check", "Send 1 email");
  assert.match(lost.say("#ei-done"), /Parker Example was left out\. The address needs a fix\./);
  assert.ok(lost.buttons("#ei-done").includes("Fix the one left"));
});

test("AC-LOGINS-INVITES: after a lost cancel or resend, the question names the one that got no answer", async () => {
  for (const [first, yes, path, then, text, button] of [
    ["Cancel", "Cancel the invite", CANCEL, "Resend", /^The last try to cancel this couldn’t be confirmed, so it may be cancelled already\. Send Casey/, "Send a new link"],
    ["Resend", "Send a new link", RESEND, "Cancel", /^The last resend couldn’t be confirmed, so a new link may have gone out\. Cancel Casey/, "Cancel the invite"],
  ]) {
    const page = await open({ over: { [path]: drop } });
    await page.press('#iv-list [data-ref="r1"]', first);
    await page.press(".lg-ivq", yes);
    await page.press('#iv-list [data-ref="r1"]', then);
    assert.match(page.say("#iv-q"), text);
    assert.equal(page.buttons(".lg-ivq")[0], button);
  }
});

test("AC-LOGINS-ADD: someone added but not in the table is named on closing, with the reason", async () => {
  const added = async (before, cohort) => {
    const page = await open();
    await before(page);
    await page.click('[data-lg-open="lg-add"]');
    await typing(page);
    if (cohort) await page.fill("#f-cohort", cohort);
    await page.submit("#f-form");
    await page.press("#f-done", "Done");
    return page;
  };
  const search = await added((p) => p.fill("#lg-q", "zoe"));
  assert.equal(search.say("#lg-said"), "Morgan Example was added, but isn’t in the table because the search says “zoe”.");
  assert.equal(search.$("#lg-q").value, "zoe", "the filters stay as they were");
  assert.match((await added((p) => p.fill("#lgf-role", "practice"))).say("#lg-said"), /because the role filter is on Practice\.$/);
  assert.match((await added(async () => {}, "C-B")).say("#lg-said"), /because the desk is on Cohort A\.$/);
  assert.equal((await added(async () => {})).say("#lg-said"), "");
});

test("AC-LOGINS-EMAIL: an unconfirmed email is forgotten once the list shows one", async () => {
  const page = await open();
  page.live.over = { [SET]: (b) => { page.live.does[SET](b); page.live.over = { [LIST]: refuse(503, "unavailable") }; return drop(); } };
  await page.click(page.row("Avery").querySelector("[data-email-add]"));
  await page.fill("#em-email", "avery@example.com");
  await page.submit("#em-form");
  assert.match(page.say("#em-err"), /couldn’t be confirmed/);
  await page.x("lg-email");
  page.live.over = {};
  await page.press("#lg-fail", "Try again");
  assert.equal(words(page.row("Avery").children[2]), "a…@example.com");
  await access(page, "Avery");
  await page.click('[data-do="email"]');
  await page.click('[data-mail="yes"]');
  await page.click("#dk-learner [data-x]");
  await page.click(page.row("Avery").querySelector("[data-email-add]"));
  assert.deepEqual([page.say("#em-err"), page.$("#em-email").value], ["", ""]);
  assert.deepEqual(page.buttons("#em-form"), ["Add email"]);
});

test("AC-LOGINS-UNSURE: a late answer never opens a second pop-up; it goes on the status line", async () => {
  const page = await adding(), hold = gate();
  page.live.over = { [INVITE]: async (b) => { await hold.wait; return page.live.does[INVITE](b); } };
  await typing(page);
  await page.submit("#f-form");
  await forced(page, "lg-add");
  await page.click('[data-lg-open="lg-revoked"]');
  hold.free(); await page.settleAll();
  assert.deepEqual(page.up(), ["lg-revoked"]);
  assert.match(page.say("#lg-said"), /^Morgan Example is in Cohort A\. The login email went to morgan@example\.com\./);
  await page.x("lg-revoked");
  assert.deepEqual(page.up(), []);
});

test("AC-LOGINS-CODE: a code that lands behind another pop-up is announced, then shown when that one closes", async () => {
  const page = await adding(), hold = gate();
  page.live.over = { [ADD]: async (b) => { await hold.wait; return page.live.does[ADD](b); } };
  await typing(page, "Morgan Example", "");
  await page.click("#f-code");
  await forced(page, "lg-add");
  await access(page, "Blake");
  hold.free(); await page.settleAll();
  assert.deepEqual(page.up(), ["dk-learner"]);
  assert.match(page.say("#lg-said"), /^A code for Morgan Example is ready\. It shows when you close the pop-up that’s open\./);
  await page.click("#dk-learner [data-x]");
  assert.deepEqual(page.up(), ["lg-add"]);
  assert.match(page.say("#r-code"), /MADE-UP-CODE/);
  page.at('#f-done [data-a="copy"]');
  await page.escape("#lg-add");
  assert.match(page.say("#lg-add .dk-cf-ask"), /can’t be shown again/);
});

test("AC-LOGINS-ADD: a name that can't get a link says why once, at the name", async () => {
  const page = await open(), land = await lateLogins(page);
  await page.click('[data-lg-open="lg-add"]');
  await typing(page, "Blake Example");
  await page.submit("#f-form");
  const all = page.say("#f-form");
  assert.equal(all.split("Nothing is sent.").length - 1, 1, all);
  page.at("#f-name");
  assert.ok(page.$("#f-name").getAttribute("aria-describedby").split(" ").includes("f-err"));
  await land();
  assert.equal(page.say("#f-form").split("Nothing is sent.").length - 1, 1, "a list that lands later doesn't bring the second one back");
});

test("AC-LOGINS-BULK: a cohort is always picked, and with none picked the list says so at the field", async () => {
  const page = await bulk();
  assert.equal(page.$("#ei-cohort").value, "C-A", "it starts on the bar's cohort");
  assert.doesNotMatch(page.say("#ei-cohort"), /Don.t add logins/);
  await page.x("lg-invite");
  const pick = page.$("#dk-tools select");
  pick.value = "__all"; pick.dispatch("change"); await page.settleAll();
  await openBulk(page, MORGAN + "\nDrew Example, drew@example.com");
  const empty = page.$('#ei-cohort option[value=""]');
  assert.equal(words(empty), "Pick a cohort");
  assert.ok(empty.hasAttribute("disabled"));
  assert.match(page.say("#ei-err"), /^Pick a cohort/);
  page.at("#ei-cohort");
  assert.ok(page.shown(page.$("#ei-form")));
  await page.fill("#ei-cohort", "C-A");
  await page.submit("#ei-form");
  assert.deepEqual(happens(page), ["Gets an email", "Goes to the login they already have in Cohort B."]);
  assert.match(page.say("#ei-sum"), /1 joins Cohort A, and 1 goes to the login they already have\./);
  const one = await bulk("", { owner: false, cohorts: [COHORTS[1]] });
  assert.equal(one.$("#ei-cohort").value, "C-B", "with one cohort it is that one");
});

test("AC-LOGINS-BULK: a name keeps its apostrophe, and only quotes around the whole of it go", async () => {
  const page = await bulk("Sam O'Brien, sam@example.com\n\"Dana O'Neil\", dana@example.com\n\"Lee\",\"D'Souza\",\"lee@example.com\"", { people: [...PEOPLE, { id: "ob", name: "Sam O'Brien", role: "learner", cohort: "C-A" }] });
  assert.equal(happens(page)[0], "Goes to the login they already have in Cohort A.");
  await page.press("#ei-check", "Send 3 emails");
  assert.deepEqual(page.sent(INVITE)[0][1].entries, [{ name: "Sam O'Brien", email: "sam@example.com" }, { name: "Dana O'Neil", email: "dana@example.com" }, { name: "Lee D'Souza", email: "lee@example.com" }]);
});

test("AC-LOGINS-ADD: with the invites unread, the press that names the risk isn't asked for twice", async () => {
  const page = await adding({ over: { [INVITES]: refuse(503, "unavailable") } });
  await typing(page);
  await page.submit("#f-form");
  await page.submit("#f-form");
  await page.press("#f-done", "Add another");
  await typing(page);
  await page.click("#f-again");
  assert.equal(page.sent(INVITE).length, 2);
});
