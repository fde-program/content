"use strict";
// The client workspace a learner opens (next/client-lead.html): the real page scripts against the page model, with the
// lead service stubbed. Synthetic names only; nothing here leaves the process.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["open-weeks.js", "auth.js", "cohort-days.js", "client-lead-data.js", "client-layout.js", "codex-review.js", "client-lead.js"];
// Sign-in itself is covered elsewhere; the page only asks auth.js who is signed in.
const SIGNED_IN = 'window.FDE_getIdentity = function () { return JSON.parse(window.localStorage.getItem("fde_identity")); };';
const at = (month, day, hour = 10) => new Date(2026, month - 1, day, hour).getTime();
const NOW = at(12, 22);
const mail = (id, sender, week, when, subject, body) => ({ id, channel: "email", sender, week, at: when, subject, body, ...(sender === "lead" ? { from: "Agnes Holt" } : {}) });
const MESSAGES = [
  { id: "c1", channel: "chat", sender: "lead", week: 3, at: at(12, 22, 8), body: "Keep what they typed." },
  mail("e1", "lead", 1, at(12, 7), "Before you start", "Welcome aboard."),
  mail("e2", "lead", 3, at(12, 21, 9), "Intake form", "First line.\n\n<img src=x onerror=boom()> stays   as words."),
  mail("e3", "lead", 2, at(12, 15), "Show me the misses", "List them."),
  mail("e4", "learner", 2, at(12, 16), "Re: Show me the misses", "Six of forty."),
];
const pull = (number, extra = {}) => ({ number, title: "Change " + number, base: "dev", head: "work-" + number, url: "https://github.com/fde-program/ZZ-sample/pull/" + number, final: false, ...extra });
const CODEX = { ok: true, configured: true, usedToday: false, finalUsed: false, pulls: [pull(4), pull(3), pull(5, { base: "main", head: "dev", final: true })] };
const STATE = { ok: true, week: 3, paused: false, fork: { repo: "example/learner-a" }, lead: { name: "Agnes Holt", title: "Claims operations lead" }, messages: MESSAGES, tasks: [], signoffs: [], tickets: [], limits: { chatCap: 40, chatToday: 1 } };

async function open({ hash = "", state = () => STATE, codex = CODEX, cohort = "2480", now = NOW, width = 1280, stored, role = "learner" } = {}) {
  const page = await openPage("next/client-lead.html", {
    run: RUN, identity: { role, name: "Avery Example" }, hash, now, width, stored, files: { "auth.js": SIGNED_IN },
    answer: (path) => {
      const route = path.split("?")[0];
      if (route === "/leads/state") return state();
      if (route === "/leads/unread") return { ok: true, chat: 0, email: 0 };
      if (route === "/me/class-link") return { ok: true, cohort };
      if (route === "/me/codex-review") return typeof codex === "function" ? codex() : codex;
      return { ok: true };
    },
  });
  for (let i = 0; i < 4; i++) await page.settle();
  page.$ = (selector) => page.doc.querySelector(selector);
  page.$$ = (selector) => [...page.doc.querySelectorAll(selector)];
  page.sent = () => page.requests.filter((r) => r.init.method === "POST" && r.url.includes("/me/codex-review")).map((r) => JSON.parse(r.init.body));
  page.click = async (node) => { assert.ok(node, "there is something to press"); node.click(); for (let i = 0; i < 4; i++) await page.settle(); };
  return page;
}
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();

test("AC-WORK-CHAT: an old #starter link lands on the workspace, on first load and in an open page", async () => {
  const page = await open({ hash: "#starter", stored: { "fde-lead:tab": JSON.stringify("requirements") } });
  assert.equal(page.$("#cl-p-work").hidden, false);
  assert.equal(page.$("#cl-t-work").getAttribute("aria-selected"), "true");
  assert.equal(page.$$("dialog").length, 0, "no starter sheet is left to open");
  await page.click(page.$("#cl-t-req"));
  assert.equal(page.$("#cl-p-work").hidden, true);
  await page.goToHash("#starter");
  assert.equal(page.$("#cl-p-work").hidden, false);
});

test("AC-WORK-MAIL: the inbox groups threads by week, newest first, with one line of each and markup kept as words", async () => {
  const page = await open({ hash: "#email" });
  assert.deepEqual(page.$$(".sim-mweek").map(words), ["Week 3", "Week 2", "Week 1"]);
  assert.deepEqual(page.$$(".sim-mrow-subj").map(words), ["Intake form", "Show me the misses", "Before you start"]);
  const lines = page.$$(".sim-mrow .sim-conv-pre").map((n) => n.textContent);
  assert.deepEqual(lines, ["First line. <img src=x onerror=boom()> stays as words.", "You: Six of forty.", "Welcome aboard."]);
  assert.equal(page.$$("#sim img").length, 0, "nothing in a message becomes an element");
  assert.equal(words(page.$("#sim-main-h")), "Intake form", "the newest email is open beside the list");
  await page.click(page.$$(".sim-mrow")[1]);
  assert.equal(words(page.$("#sim-main-h")), "Show me the misses");
  assert.equal(page.$$(".sim-mailmsg").length, 2);
});

test("AC-WORK-MAIL: Sent keeps only threads the learner wrote in, under the same week headings", async () => {
  const page = await open({ hash: "#email" });
  await page.click(page.$('[data-folder="sent"]'));
  assert.deepEqual(page.$$(".sim-mweek").map(words), ["Week 2"]);
  assert.equal(page.$('[data-folder="sent"]').getAttribute("aria-pressed"), "true");
});

test("AC-WORK-CODEX: the Codex picker sends only the pull request that was picked, and only on Ask", async () => {
  const page = await open();
  await page.click(page.$("#pg-codex-ask"));
  const dialog = page.$("#cx-pick"), radios = page.$$("#cx-pick input");
  assert.equal(dialog.open, true);
  assert.deepEqual(radios.map((r) => [r.value, !!r.disabled]), [["4", false], ["3", false]], "the final one is asked for elsewhere");
  radios[0].checked = false; radios[1].checked = true;
  radios[1].dispatchEvent({ type: "change", bubbles: true });
  assert.equal(words(page.$("[data-go]")), "Ask Codex");
  assert.deepEqual(page.sent(), [], "picking sends nothing");
  // Charles, Dec 28: Ask Codex takes two presses, and the first says how many are left.
  await page.click(page.$("[data-go]"));
  assert.equal(words(page.$("[data-go]")), "Confirm, 1 of 1 today");
  assert.deepEqual(page.sent(), [], "the first press sends nothing");
  await page.click(page.$("[data-go]"));
  assert.deepEqual(page.sent(), [], "and nor does the rest of a double-click");
  await page.wait(600);
  await page.click(page.$("[data-go]"));
  assert.deepEqual(page.sent(), [{ pr: 3 }]);
  assert.equal(dialog.open, false);
  assert.match(words(page.$("#pg-codex-note")), /Asked\. Codex comments on pull request #3/);
});

test("AC-WORK-CODEX: an armed Ask Codex puts itself back on another pick, on Cancel and on close", async () => {
  const page = await open();
  await page.click(page.$("#pg-codex-ask"));
  const arm = async () => { await page.wait(600); await page.click(page.$("[data-go]")); assert.equal(words(page.$("[data-go]")), "Confirm, 1 of 1 today"); };
  await arm();
  const radios = page.$$("#cx-pick input");
  radios[1].checked = true;
  radios[1].dispatchEvent({ type: "change", bubbles: true });
  assert.equal(words(page.$("[data-go]")), "Ask Codex", "picking another pull request puts it back");
  await arm();
  await page.click(page.$("#cx-pick [data-no]"));
  assert.deepEqual(page.sent(), [], "Cancel sends nothing");
  await page.click(page.$("#pg-codex-ask"));
  assert.equal(words(page.$("[data-go]")), "Ask Codex", "and it opens unarmed");
  await arm();
  page.$("#cx-pick").close();
  await page.settle();
  await page.click(page.$("#pg-codex-ask"));
  assert.equal(words(page.$("[data-go]")), "Ask Codex", "closing it puts it back too");
  assert.deepEqual(page.sent(), []);
});

test("AC-WORK-CODEX: Cancel in the picker sends nothing", async () => {
  const page = await open();
  await page.click(page.$("#pg-codex-ask"));
  await page.click(page.$("#cx-pick [data-no]"));
  assert.equal(page.$("#cx-pick").open, false);
  assert.deepEqual(page.sent(), []);
});

test("AC-WORK-CODEX: the final review needs two presses; the first, and a double-click, send nothing", async () => {
  const page = await open(), final = page.$("#pg-codex-final");
  assert.match(words(final), /Final Codex ?Into main$/);
  assert.match(words(page.$("#pg-codex-ask")), /Codex ?Into dev$/);
  await page.click(final);
  assert.match(words(final), /Confirm ?Final, #5$/);
  assert.match(page.$$("#pg-codex-list [role=status]").map(words).join(), /Press again to ask for the final review of #5\./);
  assert.deepEqual(page.sent(), []);
  await page.click(final);
  assert.deepEqual(page.sent(), [], "the second half of a double-click is not a confirmation");
  await page.wait(600);
  await page.click(final);
  assert.deepEqual(page.sent(), [{ pr: 5 }]);
});

test("AC-WORK-CODEX: an armed final review puts itself back on blur, on Escape and after a few seconds", async () => {
  const page = await open(), final = page.$("#pg-codex-final");
  const undo = {
    blur: () => final.dispatchEvent({ type: "focusout", bubbles: true }),
    escape: () => final.dispatchEvent({ type: "keydown", key: "Escape", bubbles: true, preventDefault() {}, stopPropagation() {} }),
    time: () => page.wait(7000),
  };
  for (const [how, go] of Object.entries(undo)) {
    await page.click(final);
    assert.match(words(final), /Confirm ?Final, #5$/, how);
    await page.wait(600);
    go();
    assert.match(words(final), /Final Codex/, how);
    await page.click(final);
    assert.deepEqual(page.sent(), [], how + ": the next press arms again");
    final.dispatchEvent({ type: "focusout", bubbles: true });
  }
});

const CODEX_STATES = [
  ["none open", { pulls: [] }, true, true, /No open pull requests in your fork yet/],
  ["already asked today", { usedToday: true, today: { pr: 4 } }, true, false, /^$/, ["Used today", "Asked on #4 today"]],
  ["final used", { finalUsed: true, final: { pr: 5, at: at(12, 21) } }, false, true, /^$/, ["Used this week", "Asked on #5 on Dec 21"]],
  ["usage limit", { finalFreed: { pr: 5 } }, false, false, /Codex hit its usage limit on #5/],
  ["not linked", { reason: "not_linked", pulls: [] }, true, true, /Link your fork to ask for a review/],
  ["not switched on", { configured: false }, true, true, /switched on yet/],
];
for (const [name, change, dailyOff, finalOff, note, used] of CODEX_STATES) {
  test("AC-WORK-CODEX: Codex says why when " + name, async () => {
    const page = await open({ codex: { ...CODEX, ...change } });
    assert.equal(!!page.$("#pg-codex-ask").disabled, dailyOff);
    assert.equal(!!page.$("#pg-codex-final").disabled, finalOff);
    assert.match(words(page.$("#pg-codex-note")), note);
    // Charles, Dec 28: gray the button out once that review is used, with no text under the pair.
    if (used) { const b = page.$(dailyOff ? "#pg-codex-ask" : "#pg-codex-final"); assert.ok(words(b).endsWith(used[0])); assert.equal(b.title, used[1]); }
  });
}

test("AC-WORK-CODEX: a Codex list that can't be read offers Try again, which reads it", async () => {
  let read = false;
  const page = await open({ codex: () => (read ? CODEX : { ok: false }) });
  assert.match(words(page.$("#pg-codex-note")), /couldn't be read just now\. Try again/);
  assert.equal(page.$("#pg-codex-ask").disabled, true);
  read = true;
  await page.click(page.$("#pg-codex-note [data-again]"));
  assert.equal(page.$("#pg-codex-ask").disabled, false);
  assert.equal(words(page.$("#pg-codex-note")), "");
});

test("AC-WORK-LOAD: the error names the learner's own week, and Try again loads it", async () => {
  let up = false;
  const page = await open({ state: () => { if (!up) throw new Error("offline"); return STATE; } });
  assert.equal(words(page.$("#cl-gate-title")), "Your week couldn’t load", "no week is named until one is known");
  page.doc.dispatchEvent({ type: "fde-work-known", detail: { week: 3 } });
  assert.equal(words(page.$("#cl-gate-title")), "Week 3 couldn’t load");
  assert.match(words(page.$("#cl-switch")), /Week 3/);
  assert.equal(page.$("#cl-gate-retry").hidden, false);
  up = true;
  await page.click(page.$("#cl-gate-retry-btn"));
  assert.equal(page.$("#cl-gate").hidden, true);
  assert.match(words(page.$("#sim-main-h")), /^Week 3, /);
});

test("AC-WORK-LOAD: while it loads, the page's own shape shows with the learner's week, never a default one", async () => {
  let release;
  const page = await open({ state: () => { throw new Error("offline"); } });
  const held = new Promise((resolve) => { release = resolve; }), real = page.window.fetch;
  page.window.fetch = async (url, init) => { if (String(url).includes("/leads/state")) await held; return real(url, init); };
  page.$("#cl-gate-retry-btn").click();
  await page.settle();
  assert.equal(page.$("#sim").hidden, false);
  assert.equal(page.$("#sim-ws").getAttribute("aria-busy"), "true");
  assert.equal(words(page.$("#sim-main-h")), "Loading your week");
  assert.doesNotMatch(words(page.$("#cl-switch")) + words(page.$("#sim-ws")), /Week \d/);
  page.doc.dispatchEvent({ type: "fde-work-known", detail: { week: 3 } });
  assert.match(words(page.$("#sim-main-h")), /^Week 3, /);
  release();
  await page.settle();
});

const dates = (page) => page.$$(".sim-dl li").map((li) => [words(li.querySelector("b")), words(li.querySelector(".num"))]);
test("AC-WORK-LOAD: a holiday week's dates come from the cohort's own days, in the bar and in the notes", async () => {
  const holiday = await open();
  assert.match(words(holiday.$("#cl-due")), /^Due Thu, Dec 24, 12:00 PM/);
  assert.deepEqual(dates(holiday).slice(0, 2), [["Tickets to Agnes", "Mon 12/21"], ["Pull request", "Thu 12/24"]]);
  const usual = await open({ cohort: "2510" });
  assert.match(words(usual.$("#cl-due")), /^Due Fri, Dec 25, 12:00 PM/);
  assert.deepEqual(dates(usual).slice(0, 2), [["Tickets to Agnes", "Tue 12/22"], ["Pull request", "Fri 12/25"]]);
});

test("AC-WORK-CHAT: words typed in the chat box survive the page's own refresh", async () => {
  const page = await open(), box = page.$("#sim-in");
  box.value = "Half a question";
  box.dispatchEvent({ type: "input", bubbles: true });
  await page.wait(121000);
  for (let i = 0; i < 4; i++) await page.settle();
  assert.equal(page.$("#sim-in").value, "Half a question");
});

test("AC-WORK-CHAT: a phone opens on the chat with its composer, and #email opens the inbox", async () => {
  const chat = await open({ width: 390 });
  assert.deepEqual([chat.$("#sim-ws").getAttribute("data-pane"), chat.$("#sim-ws").getAttribute("data-view")], ["main", "chat"]);
  assert.ok(chat.$("#sim-in"));
  const inbox = await open({ width: 390, hash: "#email" });
  assert.deepEqual([inbox.$("#sim-ws").getAttribute("data-pane"), inbox.$("#sim-ws").getAttribute("data-view")], ["list", "email"]);
});

test("AC-WORK-MAIL: one solid action at a time: New email gives way to Send while an email is being written", async () => {
  const page = await open({ hash: "#email" });
  const solid = () => page.$$("#sim .btn-primary").map(words);
  assert.deepEqual(solid(), ["New email"]);
  await page.click(page.$("[data-reply]"));
  assert.deepEqual(solid(), ["Send"]);
});

test("AC-WORK-LOAD: learner progress doesn't change a trainer's week", async () => {
  const offline = () => { throw new Error("offline"); };
  const page = await open({ role: "trainer", state: offline });
  const before = words(page.$("#cl-gate-title"));
  assert.match(before, /^Week \d+ couldn’t load/);
  page.doc.dispatchEvent({ type: "fde-work-known", detail: { week: 1 } });
  assert.equal(words(page.$("#cl-gate-title")), before);
});

test("AC-WORK-CHAT: a new chat message pops up once, and none of it is saved in the browser", async () => {
  let messages = MESSAGES;
  const page = await open({ hash: "#email", state: () => ({ ...STATE, messages }) });
  assert.equal(page.$$(".cl-toast").length, 0, "messages already there don't pop up");
  messages = [...MESSAGES, { id: "c2", channel: "chat", sender: "lead", week: 3, at: NOW + 60000, body: "One more thing." }];
  await page.wait(121000);
  for (let i = 0; i < 4; i++) await page.settle();
  assert.match(words(page.$(".cl-toast")), /Agnes sent a message.*One more thing\./);
  assert.equal(page.window.localStorage.getItem("fde-lead:client-notes-v1"), null);
});

test("AC-WORK-LOAD: a workspace that isn't open yet names no week until the learner's is known or one is picked", async () => {
  const closed = () => undefined;
  const page = await open({ state: closed });
  assert.equal(words(page.$("#cl-gate-title")), "Your client lead isn’t open yet");
  assert.doesNotMatch(words(page.$("#cl-switch")), /Week \d/);
  page.doc.dispatchEvent({ type: "fde-work-known", detail: { week: 3 } });
  assert.match(words(page.$("#cl-switch")), /Week 3/);
  const picked = await open({ state: closed });
  await picked.click(picked.$("#cl-switch"));
  await picked.click(picked.$('[data-week="2"]'));
  assert.match(words(picked.$("#cl-switch")), /Week 2/);
});

// One email with colleagues copied in. The service adds thread, cc and parts to a message; without them nothing changes.
const COPIED = require("./fixtures/client-mail-threads.json");
const minutes = (n) => at(12, 22, 8) + n * 60000;
const timed = (list) => list.map((m) => ({ ...m, at: minutes(m.at), ...(m.parts ? { parts: m.parts.map((p) => ({ ...p, at: p.at == null ? null : minutes(p.at) })) } : {}) }));
const copied = (messages) => ({ ...STATE, stakeholders: COPIED.stakeholders, contact: { chat: "lead", email: "stakeholders" }, messages: timed(messages) });
const late = (status) => [COPIED.messages[0], { ...COPIED.messages[1], parts: [COPIED.messages[1].parts[0], { ...COPIED.messages[1].parts[1], status, at: null }] }, COPIED.messages[2]];
const plain = (m) => { const { thread, cc, parts, ...rest } = m; return rest; };

test("AC-WORK-COPIED: one email with colleagues copied in is one thread, with a Cc line and a status under each part", async () => {
  const page = await open({ hash: "#email", state: () => copied(COPIED.messages) });
  assert.equal(page.$$(".sim-mrow").length, 1);
  assert.equal(words(page.$(".sim-mrow-top b")), "Agnes, Ben, Cara");
  assert.equal(words(page.$(".sim-mrow-meta")), "2 of 2 answered");
  assert.equal(words(page.$("[data-status]")), "2 of 2 answered");
  assert.deepEqual(page.$$(".sim-mailmsg-h p span").filter((n) => /^To /.test(words(n))).map(words), [
    "To Agnes Holt", "To you. Cc Ben Marsh, Cara Lind", "To you. Cc Agnes Holt, Cara Lind", "To you. Cc Agnes Holt, Ben Marsh"]);
  assert.deepEqual(page.$$(".sim-parts .sim-mention").map(words), ["@Ben Marsh", "@Cara Lind"]);
  const states = page.$$(".sim-part-st").map(words);
  assert.match(states[0], /^Answered at 8:31\sAM$/);
  assert.match(states[1], /^Answered at 8:37\sAM$/);
  assert.equal(page.$$(".sim-mailmsg")[1].querySelectorAll(".sim-mailmsg-b").length, 4, "the words before, the two parts and the name after");
});

test("AC-WORK-COPIED: a late answer is named under its part, and Mail Delivery is not a person", async () => {
  for (const [status, said] of [["waiting", "Waiting for a reply"], ["delayed", "Delayed"], ["on_hold", "On hold"], ["held", "Held"], ["not_delivered", "Not delivered"]]) {
    const page = await open({ hash: "#email", state: () => copied([...late(status), COPIED.notice]) });
    assert.equal(words(page.$$(".sim-part-st")[1]), said);
    assert.equal(words(page.$("[data-status]")), "1 of 2 answered");
    const note = page.$('.sim-mailmsg[data-from="mail"]');
    assert.match(words(note), /^Mail Delivery ?To you/);
    assert.equal(note.querySelectorAll(".ai-mark").length, 0);
    assert.equal(note.querySelectorAll(".sim-av svg").length, 1, "an envelope, not initials");
    assert.equal(words(note.querySelector(".sim-mailmsg-s")), "Delayed: Cara's reply");
    assert.equal(words(page.$(".sim-mrow-top b")), "Agnes, Ben, Cara", "Mail Delivery is not one of the people");
  }
});

test("AC-WORK-COPIED: an email with a notice and no answer yet says how it stands, never Replied", async () => {
  const page = await open({ hash: "#email", state: () => copied([COPIED.messages[0], { ...COPIED.notice, to: "main", subject: "On hold: your email to Agnes" }]) });
  assert.equal(page.$$(".sim-mrow").length, 1);
  assert.equal(words(page.$("[data-status]")), "On hold");
  assert.equal(words(page.$(".sim-mrow-top b")), "Agnes Holt");
});

test("AC-WORK-COPIED: a reply starts on whoever wrote last, and says which email it answers", async () => {
  const page = await open({ hash: "#email", state: () => copied([...late("delayed"), COPIED.notice]) });
  await page.click(page.$("[data-reply]"));
  const to = page.$("#sim-to");
  assert.deepEqual([...to.querySelectorAll("option")].map((o) => o.value), ["", "main", "forms", "data"], "and the learner can write to someone else instead");
  assert.deepEqual([...to.querySelectorAll("option")].filter((o) => o.selected || o.hasAttribute("selected")).map((o) => o.value), ["forms"]);
  to.value = "forms"; // a browser takes this from the selected option; the page model doesn't
  assert.match(words(page.$(".sim-quoted-h")), /Ben Marsh wrote:$/, "a notice is never the email being quoted");
  page.$("#sim-body").value = "Thanks, both.";
  page.$("#sim-mail-form").dispatchEvent({ type: "submit", bubbles: true, preventDefault() {} });
  for (let i = 0; i < 4; i++) await page.settle();
  const sent = page.requests.filter((r) => r.url.includes("/leads/email")).map((r) => JSON.parse(r.init.body));
  assert.deepEqual(sent, [{ subject: "Re: Three questions about the intake form", body: "Thanks, both.", to: "forms", replyTo: "m3" }]);
});

test("AC-WORK-COPIED: without the new fields each person's emails stay apart, as before, and a reply sends nothing new", async () => {
  const page = await open({ hash: "#email", state: () => copied(COPIED.messages.map(plain)) });
  assert.deepEqual(page.$$(".sim-mrow-top b").map(words), ["Cara Lind", "Ben Marsh", "Agnes Holt"]);
  assert.equal(page.$$(".sim-mrow-meta, .sim-parts, .sim-part-st, .sim-mailmsg-s").length, 0);
  await page.click(page.$$(".sim-mrow")[2]);
  assert.deepEqual(page.$$(".sim-mailmsg-h p span").filter((n) => /^To /.test(words(n))).map(words), ["To Agnes Holt", "To you"]);
  await page.click(page.$("[data-reply]"));
  assert.equal(words(page.$(".sim-chip")), "Agnes Holt");
  page.$("#sim-body").value = "Thanks.";
  page.$("#sim-mail-form").dispatchEvent({ type: "submit", bubbles: true, preventDefault() {} });
  for (let i = 0; i < 4; i++) await page.settle();
  const sent = page.requests.filter((r) => r.url.includes("/leads/email")).map((r) => Object.keys(JSON.parse(r.init.body)));
  assert.deepEqual(sent, [["subject", "body", "to"]]);
});
