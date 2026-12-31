"use strict";
// AC-FILE-1..6 (Charles, Dec 30): a file a client shares shows as a card in chat and email, and opens over the page.
// The real page scripts run against the page model with the lead service stubbed. Synthetic names only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { openPage } = require("./support/page-model.cjs");
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const RUN = ["open-weeks.js", "auth.js", "cohort-days.js", "client-lead-data.js", "client-layout.js", "client-files.js", "codex-review.js", "client-lead.js"];
const SIGNED_IN = 'window.FDE_getIdentity = function () { return JSON.parse(window.localStorage.getItem("fde_identity")); };';
const NOW = new Date(2026, 11, 22, 10).getTime();
const files = () => { const box = {}; vm.runInNewContext(read("next/client-files.js"), box); return box.FDE_CLIENT_FILES; };
const PARCEL = { id: "d2", kind: "diagram", title: "A returned parcel", sub: "About 16 minutes", steps: [{ name: "Log the parcel", who: "Clerk", time: "4 min", text: "Scans the label.", due: "the same day" }, { name: "Check the item", who: "Checker", wait: "1 day", inside: true }] };
const chat = (file, over = {}) => ({ id: "c1", channel: "chat", sender: "lead", from: "Agnes Holt", week: 3, at: NOW - 36e5, body: "This is how it goes.", ...(file ? { file } : {}), ...over });

async function open(messages, hash = "") {
  const page = await openPage("next/client-lead.html", {
    run: RUN, identity: { role: "learner", name: "Avery Example" }, hash, now: NOW, width: 1280,
    files: { "auth.js": SIGNED_IN + "window.FDE_KEEP = { get: function () { return null; }, put: function () {}, clear: function () {} };" },
    answer: (p) => p.split("?")[0] === "/leads/state"
      ? { ok: true, week: 3, paused: false, lead: { name: "Agnes Holt", title: "Claims operations lead" }, messages, tasks: [], signoffs: [], tickets: [], limits: { chatCap: 40, chatToday: 1 } }
      : p.startsWith("/me/class-link") ? { ok: true, cohort: "2480" } : { ok: true },
  });
  for (let i = 0; i < 4; i++) await page.settle();
  return page;
}
const words = (n) => n.textContent.replace(/\s+/g, " ").trim();

test("AC-FILE-1: a chat message with a file gets a card with its title, one line of detail and Open", async () => {
  const page = await open([chat(PARCEL)]);
  const card = page.doc.querySelector(".cf-card"), b = card.querySelector("button");
  assert.match(words(card), /A returned parcel\s*2 steps\s*Open$/);
  assert.equal(b.getAttribute("aria-label"), "Open A returned parcel");
  assert.ok(card.closest(".sim-msg"), "the card is part of its message");
});

test("AC-FILE-2: a message without a file, or with one the page can't show, looks as it did", async () => {
  const log = async (m) => (await open([m])).doc.querySelector("#sim-log").textContent;
  const plain = await log(chat(null));
  for (const file of [{ ...PARCEL, kind: "program" }, { ...PARCEL, title: " " }, { ...PARCEL, id: null }, "d2", { ...PARCEL, kind: "constructor" }]) {
    const page = await open([chat(file)]);
    assert.equal(page.doc.querySelector(".cf-card"), null);
    assert.equal(page.doc.querySelector("#sim-log").textContent, plain);
  }
  assert.equal(files().of({ sender: "learner", file: PARCEL }), null, "only a client's message carries one");
});

test("AC-FILE-3: an email's card sits after the words and above the sign-off", async () => {
  const mail = (id, file, body) => ({ id, channel: "email", sender: "lead", from: "Agnes Holt", week: 3, at: NOW - 36e5, subject: "How it goes", body, ...(file ? { file } : {}) });
  const page = await open([mail("e1", PARCEL, "I put it down in order.\n\nAgnes")], "#email");
  const li = page.doc.querySelector(".sim-mailmsg"), kids = [...li.children].slice(1);
  assert.deepEqual(kids.map((n) => (n.classList.contains("cf-card") ? "card" : words(n))), ["I put it down in order.", "card", "Agnes"]);
  const plain = await open([mail("e1", null, "I put it down in order.\n\nAgnes")], "#email");
  assert.equal(plain.doc.querySelectorAll(".sim-mailmsg-b").length, 1, "without a file the body stays one piece");
});

test("AC-FILE-3: only a short last paragraph with no full stop is a sign-off", () => {
  const cut = (t) => ({ ...files().splitSign(t) });
  assert.deepEqual(cut("Here.\n\nThanks,\nAgnes"), { text: "Here.", sign: "Thanks,\nAgnes" });
  assert.deepEqual(cut("Here.\n\nAsk me about step 2."), { text: "Here.\n\nAsk me about step 2.", sign: "" });
  assert.deepEqual(cut("Agnes"), { text: "Agnes", sign: "" });
});

test("AC-FILE-4: each kind says what it is in one line", () => {
  const f = files(), line = (x) => f._test.line(f.of({ sender: "lead", file: { id: "1", title: "T", ...x } }));
  assert.equal(line({ kind: "pdf", pages: 1 }), "PDF, 1 page");
  assert.equal(line({ kind: "pdf" }), "PDF");
  assert.equal(line({ kind: "photo", steps: [{ name: "no" }] }), "Photo");
  assert.equal(line({ kind: "text" }), "Text file");
  assert.equal(line({ kind: "diagram" }), "Diagram");
  assert.equal(line({ kind: "diagram", steps: [{ name: "One" }, {}, null] }), "1 step");
});

test("AC-FILE-5: a diagram saves as text with every step", () => {
  const f = files(), t = f._test.asText(f.of({ sender: "lead", file: PARCEL }));
  assert.equal(t, "A returned parcel\nAbout 16 minutes\n\n1. Log the parcel (Clerk, 4 min)\nScans the label.\nDue: the same day\n\n2. Check the item (Checker)\nWait before: 1 day\n");
  assert.equal(f._test.fileName({ title: "Café & <b>plan</b>" }), "caf-b-plan-b.txt");
});

test("AC-FILE-6: a file sent with no words goes by its title in the list of conversations", async () => {
  const page = await open([chat(PARCEL, { body: "" })]);
  assert.match(words(page.doc.querySelector(".sim-list")), /A returned parcel/);
});

test("AC-FILE-6: the page loads client-files.js before client-lead.js, and builds with textContent only", () => {
  const html = read("next/client-lead.html"), src = read("next/client-files.js");
  assert.ok(html.indexOf('src="client-files.js"') > 0 && html.indexOf('src="client-files.js"') < html.indexOf('src="client-lead.js'));
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|DOMParser/);
});
