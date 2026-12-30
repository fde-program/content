"use strict";
// The Delivery page: five steps, the calculator, and a panel for everything else. Real page scripts throughout.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { openPage, readRepo, parseStylesheet, Document, StyleModel } = require("./support/page-model.cjs");

const RUN = ["data.js", "pages.js", "shell.js", "learner.js", "reading.js", "delivery.js"];
const KEY = "fde-d:v1";
const PANELS = ["contract", "rubric", "weeks-9-10", "premortem", "blocker", "claude", "estimate", "crunch", "saying", "sources"];
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const html = () => readRepo("next/delivery.html");

async function open({ hash = "", role = "learner", saved, files } = {}) {
  const page = await openPage("next/delivery.html", { run: RUN, files, identity: role && { role, name: "Avery Example" }, hash, stored: saved ? { [KEY]: JSON.stringify(saved) } : {} });
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  // A browser tells a dialog's listeners when it closes, whoever closed it.
  for (const panel of page.$$("dialog.dv-panel")) panel.close = () => { if (panel.open) { panel.open = false; panel.dispatch("close"); } };
  page.up = () => page.$$("dialog.dv-panel").filter((d) => d.open).map((d) => d.id);
  page.at = () => page.window.location.hash;
  page.press = (key) => page.doc.dispatch("keydown", { key, defaultPrevented: false, preventDefault() {} });
  page.focused = (node, why) => assert.ok(node && page.doc.activeElement === node, why);   // assert.equal would print both whole pages
  page.store = () => JSON.parse(page.window.localStorage.getItem(KEY) || "{}");
  page.type = (node, value) => { node.value = value; node.dispatch("input"); };
  page.answer = () => words(page.$("#calc-big"));
  page.why = () => words(page.$("#calc-why"));
  // rows of [ticket, guess, took]; the examples are cleared first
  page.fill = (rows, guess) => {
    if (!page.$("#calc-clear").hidden) page.$("#calc-clear").click();
    page.$$("#calc-rows input").forEach((box) => page.type(box, ""));
    rows.forEach((row, i) => {
      if (i >= page.$$("#calc-rows tr").length) page.$("#calc-add").click();
      page.$$("#calc-rows tr")[i].querySelectorAll("input").forEach((box, k) => page.type(box, String(row[k])));
    });
    page.type(page.$("#calc-new"), String(guess));
    return page.answer();
  };
  return page;
}

test("AC-DELIV-PAGE: five steps in order, one name, and every part one press away", async () => {
  const page = await open();
  assert.equal(words(page.$("h1")), "Delivery");
  assert.deepEqual(page.$$(".dv-steps h2").map(words), ["Meet the client", "Get the groundwork in", "Write the spec", "Build it with Claude", "Prove it works"]);
  // Charles, Dec 28: the steps read clean, so the four links under them and How to estimate sit here instead.
  assert.deepEqual(page.$$(".dv-btns a").map(words), ["Fill in the pre-mortem", "Report a blocker", "How Monday is scored", "Weeks 9 and 10",
    "How to estimate", "How to say a number to a client", "Reachable and numbered", "When you're asked to work late", "Prompts for working with Claude"]);
  assert.equal(page.$$(".dv-steps a").length, 0, "and no link clutters a step");
  assert.deepEqual(page.$$("dialog.dv-panel").map((d) => d.id), PANELS);
  const from = new Set(page.$$('main a[href^="#"]').filter((a) => !a.closest("dialog")).map((a) => a.getAttribute("href").slice(1)));
  for (const id of PANELS) assert.ok(from.has(id), id + " has a link on the page itself");
  assert.equal(page.$$(".btn-primary").length, 0, "no solid action competes with the steps");
  for (const f of ["next/topnav.js", "next/pages.js", "next/ask-context.js", "market-brief.html", "system-blueprint.html"]) {
    assert.doesNotMatch(readRepo(f), /Delivery track|Estimating delivery|(?:delivery-track|estimating-delivery)\.html/i, f);
  }
});

test("AC-DELIV-PAGE: a panel opens at its own address, and closing it goes back to the link", async () => {
  const page = await open();
  for (const id of PANELS) {
    const link = page.$$(`main a[href="#${id}"]`).find((a) => !a.closest("dialog"));
    link.click();
    assert.deepEqual([page.up(), page.at()], [[id], "#" + id]);
    page.focused(page.$(`#${id} .bf-x`), id + ": focus goes to Close");
    if (id === "blocker") page.$(`#${id} .bf-x`).click(); else page.press("Escape");
    assert.deepEqual([page.up(), page.at()], [[], ""]);
    page.focused(link, id + ": focus comes back to its link");
  }
});

test("AC-DELIV-PAGE: panels stack, Back and Escape close one at a time, and nothing typed is lost", async () => {
  const page = await open();
  page.$('.dv-btns a[href="#blocker"]').click();
  page.type(page.$('[data-f="bc.item"]'), "half typed");
  const inner = page.$('#blocker a[href="#estimate"]');
  inner.click();
  assert.deepEqual(page.up(), ["blocker", "estimate"]);
  page.press("Escape");
  assert.deepEqual([page.up(), page.at()], [["blocker"], "#blocker"], "one Escape closes one panel");
  page.focused(inner, "back on the link inside the first panel");
  inner.click();
  page.window.history.back();
  assert.deepEqual(page.up(), ["blocker"], "Back closes one panel");
  page.window.history.back();
  assert.deepEqual(page.up(), []);
  page.window.history.forward();
  assert.deepEqual(page.up(), ["blocker"]);
  assert.equal(page.$('[data-f="bc.item"]').value, "half typed");
});

test("AC-DELIV-PAGE: Escape with search open over a panel closes search first, then the panel", async () => {
  const page = await open();
  page.$('.dv-btns a[href="#rubric"]').click();
  page.doc.dispatch("keydown", { key: "k", metaKey: true, preventDefault() {} });
  const search = page.$("dialog.pal");
  assert.ok(search.open);
  const key = { key: "Escape", defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  page.doc.dispatch("keydown", key);
  assert.deepEqual([page.up(), key.defaultPrevented], [["rubric"], false], "the key is left for the browser, which closes the top dialog");
  search.dispatch("cancel");
  assert.equal(search.open, false);
  assert.ok(page.$("#rubric").contains(page.doc.activeElement), "back inside the panel");
  page.press("Escape");
  assert.deepEqual(page.up(), []);
});

test("AC-DELIV-PAGE: a Ctrl, Cmd, Shift or Alt click on a panel link is left to the browser", async () => {
  const page = await open(), link = page.$('.dv-btns a[href="#blocker"]');
  for (const held of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    const event = link.dispatch("click", held);
    assert.deepEqual([event.defaultPrevented, page.up(), page.at()], [false, [], ""], JSON.stringify(held));
  }
});

test("AC-DELIV-PAGE: How Monday is scored starts with links to the 12-minute meeting and the weekly timetable", async () => {
  const page = await open({ hash: "#rubric" });
  const links = page.$("#rubric .bf-body").children[0].querySelectorAll("a");
  assert.deepEqual(links.map((a) => [words(a), a.getAttribute("href")]), [["The 12-minute steering meeting", "#monday"], ["The weekly timetable", "#rhythm"]]);
  for (const link of links) {
    link.click();
    page.focused(page.$(link.getAttribute("href")), "it goes to that part");
    assert.deepEqual([page.up(), page.at()], [["rubric"], link.getAttribute("href")], "in the same panel");
  }
});

test("AC-DELIV-PAGE: search finds Delivery by the words people used for the two old pages", async () => {
  const page = await open(), box = page.$("#pal-input");
  for (const said of ["estimate", "estimating delivery", "delivery track", "buffer", "steering", "pre-mortem", "scored"]) {
    page.type(box, said);
    assert.ok(page.$$("#pal-list .pal-t").map(words).includes("Delivery"), said);
  }
});

const media = (query) => {   // the page's own styles, as this medium sees them
  const css = ["shell.css", "learner.css", "reading.css", "delivery.css"].map((f) => readRepo("next/" + f).replace(/:(?:is|where)\([^()]*(?:\([^()]*\)[^()]*)*\)/g, (list) => list.replace(/\s+/g, "")));
  return new StyleModel(css.map((text) => parseStylesheet(text).filter((r) => r.media.every((m) => m === query || m !== "print")).map((r) => ({ ...r, media: r.media.filter((m) => m !== query) }))));
};
test("AC-DELIV-PAGE: Close stays in view in a long panel, and a panel prints whole", async () => {
  const page = await open({ hash: "#premortem" }), panel = page.$("#premortem"), head = panel.querySelector(".bf-head");
  const screen = media("screen"), print = media("print");
  assert.deepEqual([screen.computed(head, "position"), screen.computed(head, "top")], ["sticky", "0"]);
  assert.deepEqual(["position", "max-height", "overflow"].map((p) => print.computed(panel, p)), ["absolute", "none", "visible"]);
  assert.equal(print.computed(head, "position"), "static");
  assert.equal(print.computed(panel.querySelector(".bf-x"), "display"), "none");
});

test("AC-DELIV-PAGE: only a press moves a panel in; the keyboard and a link from elsewhere show it at once", async () => {
  const page = await open({ hash: "#rubric" });
  assert.ok(page.$("#rubric").classList.contains("is-still"));
  page.press("Escape");
  const link = page.$('.dv-btns a[href="#rubric"]');
  link.dispatch("click", { detail: 1 });
  assert.ok(!page.$("#rubric").classList.contains("is-still"));
  page.press("Escape");
  link.dispatch("click", { detail: 0 });
  assert.ok(page.$("#rubric").classList.contains("is-still"));
  assert.match(readRepo("next/delivery.css"), /\.bf\.dv-panel\.is-still\[open\] \{ animation: none; \}/);
});

const box = (page, row, name) => page.$$("#calc-rows tr")[row].querySelector(`[data-c="${name}"]`);
test("AC-DELIV-CALC: the marked examples answer 7 and 8, and the 12 is marked too", async () => {
  const page = await open();
  assert.equal(page.answer(), "Likely 7 days. Promise 8.");
  assert.equal(page.why(), "The four example tickets took 10 days against a guess of 18. The one closest to its guess took two thirds of it, so 8 covers a bad one.");
  assert.match(html(), /id="calc-big">Likely 7 days\. Promise 8\.</, "the same answer without scripts");
  assert.ok(html().includes(`id="calc-why">${page.why()}<`), "and the same reason");
  assert.match(words(page.$("#calc-note")), /^These four are examples\./);
  assert.match(words(page.$(".dv-new label")), /\(example\)$/);
});

test("AC-DELIV-CALC: a row is an example until both its numbers have been changed, and a mix says so", async () => {
  const page = await open(), note = () => words(page.$("#calc-note"));
  page.type(box(page, 0, "t"), "AB-9");
  assert.match(note(), /^These four are examples\./, "a name alone changes nothing");
  page.type(box(page, 0, "g"), "8");
  assert.match(note(), /^These four are still examples\. A row is yours once you change both its numbers\./);
  assert.match(page.why(), /^These four tickets, all still examples, took 10 days against a guess of 22\./);
  page.type(box(page, 0, "k"), "8");
  assert.match(note(), /^Three rows are still examples\./);
  assert.match(page.why(), /^These four tickets, three of them examples, took 16 days/);
  for (const row of [1, 2, 3]) for (const name of ["g", "k"]) page.type(box(page, row, name), "4");
  assert.match(note(), /^Your own tickets\./);
  assert.match(page.why(), /^Your four tickets took .* The 12 is still an example\.$/);
  assert.equal(page.$("#calc-clear").hidden, false, "the 12 can still be cleared");
  page.type(page.$("#calc-new"), "12");
  assert.equal(page.$("#calc-eg").hidden, true, "typing the same number makes it theirs");
  assert.doesNotMatch(page.why(), /example/);
  assert.equal(page.$("#calc-clear").hidden, true);
});

test("AC-DELIV-CALC: Clear the examples empties every example, the 12 too, and nothing the learner typed", async () => {
  const page = await open();
  page.type(box(page, 0, "t"), "AB-9");
  page.type(box(page, 0, "g"), "8");
  for (const name of ["t", "g", "k"]) page.type(box(page, 1, name), name === "t" ? "AB-10" : "5");
  page.$("#calc-clear").click();
  assert.deepEqual(page.$$("#calc-rows input").map((b) => b.value), ["AB-9", "8", "", "AB-10", "5", "5", "", "", "", "", "", ""]);
  assert.equal(page.$("#calc-new").value, "");
  assert.equal(page.$("#calc-eg").hidden, true);
  assert.equal(page.$("#calc-clear").hidden, true);
  page.focused(box(page, 0, "k"), "focus goes to the first box it emptied");
});

test("AC-DELIV-CALC: a person can type in every box, and an added row says which row it is", async () => {
  const page = await open();
  page.$("#calc-add").click();
  assert.ok(page.$$("#calc input").every((b) => b.getAttribute("readonly") === null));
  const row = page.$$("#calc-rows tr")[4].querySelectorAll("input");
  assert.deepEqual(row.map((b) => b.getAttribute("aria-label")), ["Ticket, row 5", "Claude's guess in days, row 5", "What it took in days, row 5"]);
  assert.deepEqual(row.map((b) => b.value), ["", "", ""]);
  page.focused(row[0], "focus goes to the new row");
  assert.match(words(page.$("#calc-note")), /^Four rows are still examples\./, "an empty row isn't an example");
});

test("AC-DELIV-CALC: a learner's own tickets give a likely number and a promise that is never shorter", async () => {
  const page = await open();
  assert.equal(page.fill([["A", 4, 2], ["B", 3, 2], ["C", 5, 3]], 10), "Likely 6 days. Promise 7.");
  assert.equal(page.fill([["A", 2, 5], ["B", 1, 2], ["C", 3, 4]], 6), "Likely 11 days. Promise 15.");
  assert.match(page.why(), /Claude guessed too low for them, so the numbers go up\./);
  assert.equal(page.fill([["A", 2, 1], ["B", 2, 1.5]], 1), "Likely half a day. Promise 1 day.");
  assert.equal(page.fill([["A", 4, "1,5"], ["B", 3, "2 days"]], "7,5"), "Likely 4 days. Promise 5.", "a comma is a decimal mark too");
  let n = 7;
  const roll = (max) => { n = (n * 1103515245 + 12345) % 2147483648; return (1 + (n % (max * 2))) / 2; };
  for (let i = 0; i < 300; i++) {
    const said = page.fill([["A", roll(20), roll(20)], ["B", roll(20), roll(20)]], roll(40));
    const m = /^Likely (half a|[\d.]+) days?\.(?: Promise (half a|[\d.]+)(?: days?)?\.)?$/.exec(said);
    assert.ok(m, said);
    if (!m[2]) { assert.match(page.why(), /Every one took/, said); continue; }
    const [likely, promise] = m.slice(1).map((v) => (v === "half a" ? 0.5 : Number(v)));
    assert.ok(likely > 0 && promise >= likely, said);
  }
});

test("AC-DELIV-CALC: one ticket, or tickets that all ran the same, say no bad case is shown", async () => {
  const page = await open();
  assert.equal(page.fill([["A", 4, 2]], 12), "Likely 6 days.");
  assert.match(page.why(), /One ticket can't show you a bad case, so add another before you promise a date\.$/);
  assert.equal(page.fill([["A", 4, 2], ["B", 6, 3]], 12), "Likely 6 days.", "no promise without room for a bad case");
  assert.match(page.why(), /Every one took half of its guess, so they don't show a bad case yet\. Name what could go wrong before you promise a date\.$/);
  assert.equal(page.fill([["A", 1, 1.1], ["B", 3, 3.3]], 10), "Likely 11 days.", "the same share, whatever a computer makes of 3.3 / 3");
});

test("AC-DELIV-CALC: when both numbers round to the same, it says the promise has no room", async () => {
  const page = await open();
  assert.equal(page.fill([["A", 10, 5], ["B", 10, 6]], 0.5), "Likely half a day. Promise half a day.");
  assert.match(page.why(), /took 60% of it\. On a job this small that rounds to the same half a day, so the promise has no extra room\.$/);
  assert.equal(page.fill([["A", 10, 9], ["B", 10, 10]], 7), "Likely 7 days. Promise 7.");
  assert.match(page.why(), /took all of it\. That rounds to the same 7 days, so the promise has no extra room\.$/);
});

test("AC-DELIV-CALC: every sentence is true of the numbers it names", async () => {
  const page = await open(), why = (rows, guess) => { page.fill(rows, guess); return page.why(); };
  assert.match(why([["A", 1000, 1], ["B", 1000, 2]], 10), /took less than 1% of it/);
  assert.match(why([["A", 4, 3.99], ["B", 4, 2]], 10), /took almost all of it/);
  assert.match(why([["A", 4, 4.01], ["B", 4, 2]], 10), /The one furthest over its guess took a little over its guess/);
  assert.match(why([["A", 100, 50.4], ["B", 4, 1]], 10), /took about 50% of it/);
  assert.match(why([["A", 10, 6], ["B", 4, 1]], 10), /took 60% of it/);
  assert.match(why([["A", 4, 8], ["B", 20, 20]], 10), /The one furthest over its guess took twice its guess/);
  assert.match(why([["A", 1, 2], ["B", 20, 20]], 10), /furthest over its guess took twice/, "never the slowest: the other took 20 days");
  assert.match(why([["A", 10, 11], ["B", 10, 12]], 1), /Claude guessed too low for them\. /, "1 day stays 1 day, so nothing goes up");
  let n = 11;
  const roll = (max) => { n = (n * 1103515245 + 12345) % 2147483648; return 1 + (n % max); };
  for (let i = 0; i < 200; i++) assert.doesNotMatch(why([["A", roll(2000), roll(20)], ["B", roll(20), roll(20)]], roll(20)), /slowest|\b(?:about )?0%|100%|NaN|about 1 times/);
});

test("AC-DELIV-CALC: odd input gets a plain sentence, never NaN", async () => {
  const page = await open();
  const two = [["A", 4, 2], ["B", 3, 2]];
  assert.equal(page.fill(two, ""), "Type Claude's guess for the new work.");
  const takes = "Type days as a number, like 3 or 2.5. It can go up to 9999, with two decimals at most.";
  for (const odd of ["soon", "-3", "1e9", "3 or 4", "<b>", "10000", "1.125", "2½"]) {
    assert.equal(page.fill(two, odd), "That guess can't be used.", odd);
    assert.equal(page.why(), takes, "it says what it takes");
    assert.equal(page.$("#calc-new").getAttribute("aria-invalid"), "true");
  }
  page.fill([["A", 4, 2], ["B", 3, "1.125"]], 10000);
  assert.equal(page.why(), takes + " Row 2 isn't counted.", "the hint is said once");
  assert.equal(page.fill(two, 0), "A guess of 0 days leaves nothing to plan.");
  assert.equal(page.fill(two, "12 days"), "Likely 7 days. Promise 8.");
  assert.equal(page.$("#calc-new").getAttribute("aria-invalid"), null);
  const odd = [["two", 2, "Type days as a number, like 3 or 2.5. It can go up to 9999"], [4, "10000", "Type days as a number"], [0, 2, "Zero days can't be compared"], [4, "", "It needs Claude's guess and what it took"]];
  for (const [said, took, line] of odd) {
    const p = await open();
    assert.match(p.fill([...two, ["C", said, took]], 12), /^Likely 7 days\. Promise 8\.$/);
    assert.ok(p.why().includes("Row 3 isn't counted. " + line), p.why());
    assert.doesNotMatch(words(p.$("#calc")), /NaN|undefined|Infinity/);
  }
  const none = await open();
  none.$("#calc-clear").click();
  assert.equal(none.answer(), "Add a finished ticket first.");
});

test("AC-DELIV-CALC: what is typed there is never stored or sent, and the page says so", async () => {
  const page = await open();
  const before = JSON.stringify(page.store()), asked = page.requests.length;
  page.fill([["A", 4, 2], ["B", 3, 2], ["C", 3, 2], ["D", 3, 2], ["E", 3, 2]], 10);
  await page.wait(5000);
  assert.equal(JSON.stringify(page.store()), before);
  assert.equal(page.requests.length, asked);
  assert.match(words(page.$("#calc")), /Rows aren't saved\. They clear when you leave\./);
});

// Every field the two old forms saved, in their old order. A save writes back only the fields on the page, so one
// left out would lose what a learner typed in it.
const FIELDS = 65, FIELDS_HASH = "04b64946fc97044766b4987c305010087792364f9ac97cb97087076ef383900b";
const savedAnswers = () => {
  const saved = { "rd:dt:week": 9 }, doc = new Document(html());
  for (const week of [7, 9]) for (const grp of ["pm", "bc"]) {
    const all = saved[`rd:dt:${grp}:${week}`] = {};
    for (const f of doc.querySelectorAll("[data-f]").filter((n) => n.getAttribute("data-f").startsWith(grp + "."))) {
      const name = f.getAttribute("data-f"), choice = f.querySelectorAll("option")[1];
      all[name] = f.getAttribute("type") === "checkbox" ? true : choice ? words(choice) : `W${week} ${name}`;
    }
  }
  return saved;
};

test("AC-DELIV-SAVED: the forms keep every old field and the old saved names", async () => {
  const names = new Document(html()).querySelectorAll("[data-f]").map((n) => n.getAttribute("data-f"));
  assert.equal(names.length, FIELDS);
  assert.equal(new Set(names).size, FIELDS);
  assert.equal(crypto.createHash("sha256").update(names.join("\n")).digest("hex"), FIELDS_HASH, "a field was renamed, moved or dropped");
});

test("AC-DELIV-SAVED: answers saved by the old page are shown, and one change keeps the rest", async () => {
  const saved = savedAnswers(), page = await open({ hash: "#premortem", saved });
  const shown = () => Object.fromEntries(page.$$("[data-f]").map((f) => [f.getAttribute("data-f"), f.getAttribute("type") === "checkbox" ? f.checked : f.value]));
  assert.deepEqual(shown(), { ...saved["rd:dt:pm:9"], ...saved["rd:dt:bc:9"] });
  assert.deepEqual(page.store(), saved, "opening the page writes nothing");
  page.window.Event = class { constructor(type) { this.type = type; } };
  page.type(page.$('[data-f="pm.cl2.d"]'), "changed here");
  await page.wait(400);
  const now = structuredClone(saved);
  now["rd:dt:pm:9"]["pm.cl2.d"] = "changed here";
  assert.deepEqual(page.store(), now);
  const week = page.$("#premortem .rd-fb-week select");
  week.value = "7";
  week.dispatch("change");
  assert.equal(page.$('[data-f="pm.cl2.d"]').value, "W7 pm.cl2.d");
});

test("AC-DELIV-SAVED: Copy says so inside the open panel, where it can be seen and read out", async () => {
  const page = await open({ hash: "#blocker", saved: savedAnswers() });
  let copied = "";
  page.window.navigator = { clipboard: { writeText: async (text) => { copied = text; } } };
  page.$('#blocker [data-act="copy"]').click();
  await page.settle();
  await page.wait(100);
  assert.match(copied, /^# Blocker card: file it the day it appears, Week 9\n/);
  assert.equal((copied.match(/^- \*\*/gm) || []).length, 9, "all nine answers");
  assert.doesNotMatch(copied, /\(empty\)/);
  assert.equal(words(page.$("#blocker #rd-live")), "Copied as Markdown");
});

test("AC-DELIV-SAVED: Copy works where the browser has no clipboard, from inside the open panel", async () => {
  const page = await open({ hash: "#blocker", saved: savedAnswers() });
  let copied = "", inside = false;
  page.window.navigator = {};
  page.doc.execCommand = (command) => { copied = command === "copy" && page.doc.activeElement.value; inside = page.$("#blocker").contains(page.doc.activeElement); return true; };
  page.$('#blocker [data-act="copy"]').click();
  await page.wait(100);
  assert.match(copied, /^# Blocker card: file it the day it appears, Week 9\n/);
  assert.ok(inside, "under an open panel nothing outside it can be selected");
  assert.equal(words(page.$("#rd-live")), "Copied as Markdown");
  assert.equal(page.$$("#blocker textarea:not([data-f])").length, 0, "nothing is left behind");
});

test("AC-DELIV-SAVED: Copied clears after four seconds", async () => {
  // The page model has no MutationObserver, so this one tells the page when the node's children change.
  const observer = `window.MutationObserver = function (tell) { this.observe = function (node) { var set = node.replaceChildren; node.replaceChildren = function () { set.apply(node, arguments); Promise.resolve().then(tell); }; }; };`;
  const page = await open({ hash: "#blocker", saved: savedAnswers(), files: { "reading.js": observer + readRepo("next/reading.js") } });
  page.window.navigator = { clipboard: { writeText: async () => {} } };
  page.$('#blocker [data-act="copy"]').click();
  await page.settle();
  await page.wait(3900);
  assert.equal(words(page.$("#rd-live")), "Copied as Markdown");
  await page.wait(300);
  assert.equal(words(page.$("#rd-live")), "");
});

const OLD = {
  "delivery-track": { contract: "contract", week: "rubric", monday: "rubric", rhythm: "rubric", rubric: "rubric", habits: "rubric", premortem: "premortem", blocker: "blocker", estimate: "estimate", loop: "claude", claude: "claude" },
  "estimating-delivery": { wrong: "estimate", enumerate: "estimate", alltime: "estimate", buffer: "estimate", sizing: "estimate", saying: "saying", crunch: "crunch", weekly: "estimate", sources: "sources", "s-crunch": "sources" },
};
test("AC-DELIV-LINKS: the old addresses lead here, with ?query and #part kept", () => {
  for (const name of Object.keys(OLD)) for (const [file, to] of [[`next/${name}.html`, "delivery.html"], [`${name}.html`, "next/delivery.html"]]) {
    const page = readRepo(file);
    assert.ok(page.length < 1600, file + " only forwards");
    assert.ok(page.includes(`l.replace("${to}" + (l.search || "") + (l.hash || ""));`), file);
    assert.ok(page.includes(`<noscript><meta http-equiv="refresh" content="0; url=${to}"></noscript>`), file);
  }
});

test("AC-DELIV-LINKS: a link to a part opens the panel that holds it now, and closing stays on the page", async () => {
  for (const parts of Object.values(OLD)) for (const [part, panel] of Object.entries(parts)) for (const hash of ["#" + part, "#step-" + part]) {
    const page = await open({ hash });
    assert.deepEqual(page.up(), [panel], hash);
    const at = { week: "monday", loop: "claude", habits: "rhythm" }[part] || part;
    page.focused(at === panel ? page.$(`#${panel} .bf-x`) : page.$("#" + at), hash + ": focus is on that part, or on Close when it is the whole panel");
    page.press("Escape");
    assert.deepEqual([page.up(), page.at()], [[], ""], hash);
  }
  const page = await open({ hash: "#no-such-part" });
  assert.deepEqual(page.up(), []);
});

test("AC-DELIV-KEEP: every example, prompt, source and figure of the two old pages is still here", () => {
  const doc = new Document(html()), text = words(doc.querySelector("main")), $$ = (q) => doc.querySelectorAll(q);
  assert.equal($$(".rd-slide").length, 47, "worked examples");
  assert.equal($$(".rx-prompt").length, 7, "prompts to copy");
  assert.equal(new Set($$('main a[href^="https://"]').map((a) => a.getAttribute("href"))).size, 14, "outside links");
  assert.deepEqual($$('#sources [id^="s-"]').map((n) => n.id), ["s-swest", "s-pf", "s-copilot", "s-google", "s-metr", "s-rcf", "s-ccbp", "s-ebs", "s-ccpm", "s-park", "s-student", "s-pencavel", "s-crunch"]);
  for (const f of ["mean ≥ 3.0 with no dimension below 2", "12 minutes, hard stop", "10:30 AM", "due at noon", "2 PM", "roughly 30%", "13%, 19% and 45%", "55.8% faster", "About 21% faster", "19% slower", "24% speedup", "by 20%",
    "96 engineers", "over 1M lines", "2.5×, 2.0× and 1.3×", "12 days and the buffer is 6 days", "(best + 4 × likely + bad) ÷ 6", "$4.10 to $0.90", "0.62 to 0.81", "S13", "From Week 9, no pre-mortem means no demo slot"]) assert.ok(text.includes(f), f);
  assert.deepEqual($$('[data-f="pm.ob1.c"] option').map(words).slice(0, 2), ["Choose", "P: preventable"]);
});

test("AC-DELIV-KEEP: three lessons of the old habits list are each said once, on the day they are used", () => {
  const doc = new Document(html()), day = (name) => doc.querySelectorAll("#rubric .rx-day").find((d) => words(d.querySelector(".rx-dn")) === name);
  for (const [name, said] of [["Mon", "Track your client's regulator, so you know what moved this month."],
    ["Tue", "The brief you are given is a claim, not evidence, so check it by running the client's own worked example."],
    ["Fri", "Take any card number or patient record out of the repo and say why, because it's a finding even in test data."]]) {
    assert.ok(words(day(name)).includes(said), name);
    assert.equal(words(doc.querySelector("main")).split(said).length, 2);
  }
});

// What each part says, links to and shows as a hint. A failure here means teaching changed: read the change, and store
// the new value only if it was meant.
const SAYS = {
  steps: "2f65deb0d0873329",   // Dec 28: the four links moved to "When you need them"; every word of the steps is as it was
  contract: "1f20819564373792",
  rubric: "3ac61524168bc25e",
  "weeks-9-10": "35257a59edd75af9",
  premortem: "fa8106f4960dc83b",
  blocker: "9043ee4db71a59ed",
  claude: "855be63c59c8767d",
  estimate: "2ba7e8d4ca10c0db",
  crunch: "0f9078d0dcbfb654",
  saying: "89db5458c4350872",
  sources: "78530503f51c8809",
};
test("AC-DELIV-KEEP: no word or number of the teaching changes unseen", () => {
  const doc = new Document(html()), now = {};
  for (const part of [doc.querySelector(".dv-steps"), ...doc.querySelectorAll("dialog.dv-panel")]) {
    const more = part.querySelectorAll("[href], [placeholder]").map((n) => n.getAttribute("href") || n.getAttribute("placeholder"));
    now[part.id || "steps"] = crypto.createHash("sha256").update([words(part), ...more].join("\n")).digest("hex").slice(0, 16);
  }
  assert.deepEqual(now, SAYS);
});

test("AC-DELIV-KEEP: links inside a panel exist and only lead on, so panels never stack in a circle", () => {
  const doc = new Document(html());
  for (const a of doc.querySelectorAll('main a[href^="#"], dialog a[href^="#"]')) {
    const to = doc.getElementById(a.getAttribute("href").slice(1)), from = a.closest("dialog");
    assert.ok(to, a.getAttribute("href") + " exists");
    const panel = to.closest("dialog");
    if (from && panel && panel !== from) assert.ok(PANELS.indexOf(panel.id) > PANELS.indexOf(from.id), `${from.id} to ${panel.id}`);
  }
});

test("AC-DELIV-KEEP: without scripts every part is laid out on the page", () => {
  assert.match(readRepo("next/delivery.css"), /html:not\(\.js\) \.dv-panel \{ position: static; display: block;/);
  const doc = new Document(html());
  assert.ok(doc.querySelectorAll("dialog .bf-x").every((b) => b.classList.contains("js-only")), "a Close that can't work is hidden");
  assert.ok(doc.querySelectorAll("#calc input").every((b) => b.getAttribute("readonly") !== null), "the calculator can't take typing it won't answer");
});
