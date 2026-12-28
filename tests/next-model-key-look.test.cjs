"use strict";
// Your model key, run with the real model-key.js on its real page. Every key here is made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage, parseStylesheet, readRepo, StyleModel, SERVICE } = require("./support/page-model.cjs");

const KEY = "fdeg_example_only_not_a_real_key";
const status = (o) => ({ ok: true, active: true, expiresAt: "2026-12-25T05:00:00Z", lifetimeDays: 2, limits: { dayUsd: 2 }, rotations: { used: 1, limit: 3 }, ...o });
const NONE = status({ active: false }), MADE = { ok: true, key: KEY, expiresAt: "2026-12-25T17:00:00Z" };
const KEYS = { ok: true, keys: [{ hint: "fdeg_…4f2a", madeAt: "2026-12-23T15:00:00Z", status: "active" }, { hint: "fdeg_…91c7", madeAt: "2026-12-21T15:00:00Z", status: "ended", endedBy: "rotated" }] };
const refuse = (code, error) => ({ status: code, body: { ok: false, error } });
const LOST = () => { throw new Error("offline"); };
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const anywhere = (node, text) => [node, ...node.querySelectorAll("*")].some((n) => [n.textContent, n.value, ...n.attributes.values()].join(" ").includes(text));
const OFF = refuse(503, "gateway_off"), OVER = status({ rotations: { used: 3, limit: 3 } }), FREE = status({ renewFree: true, renewFreeWhy: "expiring" }), TRAINER = status({ rotations: null });
const shut = (dialog) => { dialog.close(); dialog.dispatch("close"); };   // a browser fires "close"; the page model leaves that to the test
const held = () => { let answer; const promise = new Promise((r) => { answer = r; }); return { promise, answer }; };

async function open(routes = {}, { noClipboard, copy } = {}) {
  const page = await openPage("next/model-key.html", { run: ["model-key.js"], identity: { role: "learner", name: "Avery Example" }, now: Date.parse("2026-12-23T17:00:00Z"),
    answer(route, init) {
      const k = (init.method || "GET") + " " + route, a = k in routes ? routes[k] : { "GET /gateway/key": status(), "GET /gateway/keys": KEYS, "GET /me/progress": { ok: true, ai: { today: { byFeature: { "learner-gateway": { usd: 0.42 } } } } } }[k];
      return typeof a === "function" ? a() : a;
    } });
  const copied = [];
  page.window.navigator = { clipboard: { writeText: async (text) => { if (noClipboard) throw new Error("blocked"); if (copy) await copy(); copied.push(text); } } };
  await page.settle();
  const card = () => page.doc.querySelector("#kp-root .kp-card[data-state]"), root = page.doc.querySelector("#kp-root");
  const button = (label) => root.querySelectorAll("button").find((b) => words(b) === label && !b.closest("[hidden]"));
  return { ...page, card, root, button, copied, state: () => card().getAttribute("data-state"), title: () => words(card().querySelector("h2")),
    err: () => words(root.querySelector(".kp-err")), shown: (selector) => !root.querySelector(selector).hidden,
    calls: () => page.requests.map((r) => (r.init.method || "GET") + " " + r.url.replace(SERVICE, "") + (r.init.body ? " " + r.init.body : "")),
    async press(label) { const b = button(label); b.focus(); b.click(); await page.settle(); },
    async say(text) { root.querySelector("textarea").value = text; root.querySelector("form").dispatch("submit"); await page.settle(); } };
}

test("AC-KEY-STATES a working key: until when, today's spend, the old keys beside it and the .env lines under both", async () => {
  const p = await open({ "GET /gateway/key": status({ limits: { dayUsd: 5 }, rotations: { used: 2, limit: 4 } }) });
  assert.match(p.title(), /^Works until \w{3}, Dec 2[45] at /);
  assert.match(words(p.card()), /\$0\.42 of \$5\.00 today/);
  assert.match(words(p.card()), /You’ve done this 2 of 4 times this week\./, "the count and the limit are the service's");
  assert.ok(p.shown(".kp-list") && p.shown(".kp-envcard"));
  assert.deepEqual(p.root.querySelectorAll(".kp-krow b").map(words), ["ends in 4f2a", "ends in 91c7"]);
  assert.deepEqual(p.root.querySelectorAll(".wst").map(words), ["Works now", "Replaced"]);
});

test("AC-KEY-STATES every state has at most one solid button, and only a usable key shows the .env lines", async () => {
  const solid = (p) => p.root.querySelectorAll(".kp-go").filter((b) => !b.closest("[hidden]")).map(words);
  let p = await open({ "GET /gateway/key": NONE, "GET /gateway/keys": { ok: true, keys: [] }, "POST /gateway/key": MADE });
  assert.equal(p.title(), "You don’t have a key right now");
  assert.deepEqual(solid(p), ["Make a key"]);
  assert.equal(p.shown(".kp-list") || p.shown(".kp-envcard"), false);
  await p.press("Make a key");
  assert.equal(p.title(), "Copy your new key now");
  assert.deepEqual(solid(p), ["Copy key"]);
  assert.equal(p.shown(".kp-list") || p.shown(".kp-envcard"), false);
  await p.press("Copy key");
  assert.deepEqual(solid(p), []);
  assert.equal(p.shown(".kp-envcard"), true, "now the lines are the next thing to do");
  p = await open(); await p.press("Get a new key");
  assert.equal(p.title(), "Why do you need a new key?");
  assert.equal(p.shown(".kp-list") || p.shown(".kp-envcard"), false, "one card, one thing to do");
  assert.deepEqual(solid(p), ["Get a new key"]);
  await p.press("Keep my key");
  assert.equal(p.state(), "active");
  assert.ok(p.doc.activeElement === p.button("Get a new key"));
  p = await open({ "GET /gateway/key": status({ rotations: { used: 3, limit: 3 } }) }); await p.press("Get a new key");
  assert.equal(p.title(), "You’ve replaced it 3 times this week");
  assert.deepEqual(solid(p), ["Send to my trainer"]);
  assert.equal(p.root.querySelectorAll(".kp-tips li").length, 3);
});

test("AC-KEY-STATES signed out, switched off, refused and ended each say so", async () => {
  for (const [answer, title] of [[refuse(401, "unauthorized"), "Sign in to make a key"], [refuse(503, "gateway_off"), "Model keys aren’t switched on yet"],
    [refuse(403, "no"), "Your key couldn’t be checked"], [LOST, "Your key couldn’t be checked"], [status({ active: false, endedByTrainer: true }), "Your trainer ended your key"]]) {
    const p = await open({ "GET /gateway/key": answer });
    assert.equal(p.title(), title);
  }
  const p = await open({ "GET /gateway/key": refuse(401, "unauthorized") });
  assert.equal(words(p.card().querySelector("p")), "Sign in on the curriculum page, then come back here.", "email is a way in too");
});

test("AC-KEY-STATES with no key working, old keys still show beside the card, and the reason box says who reads it", async () => {
  let p = await open({ "GET /gateway/key": NONE });
  assert.equal(p.shown(".kp-list"), true);
  assert.equal(p.shown(".kp-envcard"), false);
  p = await open(); await p.press("Get a new key");
  assert.match(words(p.card()), /Your trainer can read this\./);
});

test("AC-KEY-STATES once the trainer has the note the key still works, so the lines, the example code and Your keys show", async () => {
  const p = await open({ "GET /gateway/key": OVER, "POST /gateway/key": refuse(429, "rotation_limit") });
  await p.press("Get a new key"); await p.say("I keep pasting it into chat");
  assert.equal(p.title(), "Your trainer has your note");
  assert.ok(p.shown(".kp-list") && p.shown(".kp-envcard"));
  assert.ok(p.button("See example code") && p.button("Copy lines"));
  assert.equal(p.root.querySelector(".kp-grid").hasAttribute("data-full"), true);
  assert.doesNotMatch(readRepo("next/model-key.css").match(/\.mk:has\(.*#kp-sub/)[0], /limit/, "and so does the line saying what the key is for");
  assert.ok(p.doc.activeElement === p.card().querySelector("h2"), "the form is gone, so focus goes to what replaced it");
});

test("AC-KEY-ONCE pressing twice while the first is on its way makes one key and replaces one key", async () => {
  let wait = held();
  let p = await open({ "GET /gateway/key": NONE, "POST /gateway/key": () => wait.promise });
  const make = p.button("Make a key");
  make.click(); make.click(); await p.settle(); make.click();
  wait.answer(MADE); await p.settle();
  assert.equal(p.calls().filter((c) => c.startsWith("POST")).length, 1);
  assert.equal(p.state(), "made");
  wait = held();
  p = await open({ "POST /gateway/key": () => wait.promise });
  await p.press("Get a new key"); await p.say("Pushed my example file"); await p.say("Pushed my example file");
  wait.answer(MADE); await p.settle();
  assert.equal(p.calls().filter((c) => c.startsWith("POST")).length, 1);
});

test("AC-KEY-ONCE a key shows until it is copied, then never again", async () => {
  const p = await open({ "GET /gateway/key": NONE, "POST /gateway/key": MADE });
  await p.press("Make a key");
  assert.equal(words(p.root.querySelector(".kp-keytext")), KEY);
  assert.equal(new StyleModel([parseStylesheet(readRepo("next/model-key.css").replace(/^.*:(?:is|has)\(.*$/gm, ""))]).computed(p.root.querySelector(".kp-key code"), "user-select"), "all", "one click selects the whole key");
  await p.press("Copy key");
  assert.deepEqual(p.copied, [KEY]);
  assert.match(p.title(), /^Copied\./);
  assert.ok(p.doc.activeElement === p.card().querySelector("h2"), "focus is not left on a button that is gone");
  assert.equal(anywhere(p.doc.documentElement, KEY), false, "not in the text, a field or an attribute");
});

test("AC-KEY-ONCE closing the window before copying takes the key out of the page, and so does one that arrives after", async () => {
  for (const late of [false, true]) {
    const wait = held(), p = await open({ "GET /gateway/key": NONE, "POST /gateway/key": late ? () => wait.promise : MADE });
    await p.window.FDE_MODEL_KEY.open(); await p.settle();
    const dialog = p.doc.querySelector("#kp-dialog"), before = () => p.calls().length;
    dialog.querySelectorAll("button").find((b) => words(b) === "Make a key").click(); await p.settle();
    assert.equal(anywhere(dialog, KEY), !late);
    const asked = before();
    shut(dialog); await p.settle();
    wait.answer(MADE); await p.settle();
    assert.equal(anywhere(p.doc.documentElement, KEY), false);
    assert.equal(before(), asked, "closing asks the service nothing");
    await p.window.FDE_MODEL_KEY.open(); await p.settle();
    assert.equal(before(), asked + 2, "opening reads the keys, as it always did");
    assert.equal(anywhere(p.doc.documentElement, KEY), false);
  }
});

test("AC-KEY-ONCE a copy that finishes late, or an older list, never replaces what came after it", async () => {
  const copy = held();
  let p = await open({ "GET /gateway/key": NONE, "POST /gateway/key": MADE }, { copy: () => copy.promise });
  await p.press("Make a key"); await p.press("Copy key"); await p.press("Done");
  assert.equal(p.state(), "none");
  copy.answer(); await p.settle();
  assert.equal(p.state(), "none");
  const lists = [];
  p = await open({ "GET /gateway/key": NONE, "GET /gateway/keys": () => { const h = held(); lists.push(h); return h.promise; }, "POST /gateway/key": MADE });
  await p.press("Make a key"); await p.press("Copy key");
  lists[1].answer(KEYS); await p.settle();
  lists[0].answer({ ok: true, keys: KEYS.keys.slice(1) }); await p.settle();
  assert.deepEqual(p.root.querySelectorAll(".kp-krow b").map(words), ["ends in 4f2a", "ends in 91c7"]);
});

test("AC-KEY-ONCE a double press on a replacement with no reason, and on End, is sent once", async () => {
  for (const [first, go, route, body] of [[FREE, "Get a new key", "POST /gateway/key", MADE], [TRAINER, "Get a new key", "POST /gateway/key", MADE], [TRAINER, "End key", "POST /gateway/key/revoke", { ok: true }]]) {
    const wait = held(), p = await open({ "GET /gateway/key": first, [route]: () => wait.promise });
    await p.press(go);
    const sure = p.button(go);
    sure.click(); sure.click(); await p.settle(); sure.click();
    assert.equal(sure.disabled, true);
    wait.answer(body); await p.settle();
    assert.equal(p.calls().filter((c) => c.startsWith("POST")).length, 1, go);
  }
});

test("AC-KEY-ONCE a blocked clipboard says so and leaves the key to select", async () => {
  const p = await open({ "GET /gateway/key": NONE, "POST /gateway/key": MADE }, { noClipboard: true });
  await p.press("Make a key"); await p.press("Copy key");
  assert.equal(p.err(), "Your browser didn’t copy it. Select the key and copy it yourself.");
  assert.equal(words(p.root.querySelector(".kp-keytext")), KEY);
});

test("AC-KEY-ONCE an older status answer never wipes a key that was just made", async () => {
  const reads = [], posts = [];
  const p = await open({ "GET /gateway/key": () => { const h = held(); reads.push(h); return h.promise; }, "POST /gateway/key": () => { const h = held(); posts.push(h); return h.promise; } });
  const dialog = () => p.doc.querySelector("#kp-dialog"), card = () => dialog().querySelector(".kp-card[data-state]");
  p.window.FDE_MODEL_KEY.open(); await p.settle();
  reads.at(-1).answer(NONE); await p.settle();
  dialog().querySelectorAll("button").find((b) => words(b) === "Make a key").click(); await p.settle();
  dialog().removeAttribute("open"); dialog().open = false;
  p.window.FDE_MODEL_KEY.open(); await p.settle();
  posts[0].answer(MADE); await p.settle();
  assert.equal(card().getAttribute("data-state"), "made");
  reads.at(-1).answer(NONE); await p.settle();
  assert.equal(words(card().querySelector(".kp-keytext")), KEY);
});

// Every press that asks the service for something: how to get there, the words when it may have worked, and when it didn't.
const REPLACED = "so your old key may have stopped working. Reload this page to check before you ask again.", NOT_REPLACED = "You couldn’t get a new key. Try again in a minute.";
const PRESSES = {
  make: { first: NONE, go: "Make a key", maybe: "so your key may have been made. Reload this page to check before you press again.", no: "Your key couldn’t be made. Try again in a minute." },
  replace: { first: status(), open: "Get a new key", go: "Get a new key", say: "Pushed my example file", back: "Keep my key", maybe: REPLACED, no: NOT_REPLACED },
  "replace, no reason": { first: FREE, open: "Get a new key", go: "Get a new key", back: "Keep my key", maybe: REPLACED, no: NOT_REPLACED },
  "trainer replaces": { first: TRAINER, open: "Get a new key", go: "Get a new key", back: "Keep my key", maybe: REPLACED, no: NOT_REPLACED },
  "trainer ends": { first: TRAINER, open: "End key", go: "End key", back: "Keep it", route: "POST /gateway/key/revoke", maybe: "so your key may have ended. Reload this page to check.", no: "Your key couldn’t be ended. Try again in a minute." },
  note: { first: OVER, open: "Get a new key", go: "Send to my trainer", say: "I keep pasting it into chat", back: "Cancel", maybe: "so your trainer may already have your note. Ask them before you send it again.", no: NOT_REPLACED },
};
async function pressed({ first, open: way, go, say, route = "POST /gateway/key" }, answer, reads = []) {
  let sent = false;
  const p = await open({ "GET /gateway/key": () => { const a = reads.length && sent ? reads.shift() : first; return typeof a === "function" ? a() : a; }, [route]: answer });
  if (way) await p.press(way);
  if (say) p.root.querySelector("textarea").value = say;
  sent = true;
  const b = p.button(go); b.focus();
  if (say) p.root.querySelector("form").dispatch("submit"); else b.click();
  await p.settle();
  return p;
}

test("AC-KEY-KEEP a press that may have worked never reads as nothing happened, says only what is known, and is never sent again on its own", async () => {
  for (const [name, press] of Object.entries(PRESSES)) {
    for (const [answer, words] of [[LOST, "No answer came back, " + press.maybe], [refuse(502, "x"), "We couldn’t tell if that worked, " + press.maybe], [refuse(200), "We couldn’t tell if that worked, " + press.maybe],
      [OFF, "Model keys aren’t switched on yet."], [refuse(409, "no"), press.no]]) {
        const p = await pressed(press, answer);
      assert.equal(p.err(), words, name);
      assert.equal(p.calls().filter((c) => c.startsWith("POST")).length, 1, name);
      assert.ok(p.doc.activeElement === p.button(press.go), name + ": focus is back on the button");
      assert.equal(p.button(press.go).disabled, false);
    }
  }
});

test("AC-KEY-KEEP focus isn't pulled back from someone who has moved on while it was sending", async () => {
  const wait = held(), p = await open({ "GET /gateway/key": NONE, "POST /gateway/key": () => wait.promise });
  await p.press("Make a key");
  const elsewhere = p.doc.querySelector("a.brand"); elsewhere.focus();
  wait.answer(refuse(409, "no")); await p.settle();
  assert.ok(p.doc.activeElement === elsewhere);
  const slow = held(), q = await open({ "POST /gateway/key": () => slow.promise });
  await q.press("Get a new key"); await q.say("Pushed my example file");
  await q.press("Keep my key");
  const back = q.doc.activeElement;
  slow.answer(refuse(502, "x")); await q.settle();
  assert.match(q.err(), /^We couldn’t tell if that worked, /, "backing out early still hears about it");
  assert.ok(q.doc.activeElement === back);
});

test("AC-KEY-KEEP a read that began before the answer was lost doesn't clear the warning", async () => {
  const post = held(), reads = [];
  const p = await open({ "GET /gateway/key": () => { const h = held(); reads.push(h); return h.promise; }, "POST /gateway/key": () => post.promise });
  const again = async () => { p.window.FDE_MODEL_KEY.open(); await p.settle(); return p.doc.querySelector("#kp-dialog"); };
  const dialog = await again(); reads.at(-1).answer(NONE); await p.settle();
  dialog.querySelectorAll("button").find((b) => words(b) === "Make a key").click(); await p.settle();
  shut(dialog); await again();
  post.answer(refuse(502, "x")); await p.settle();
  reads.at(-1).answer(NONE); await p.settle();
  assert.match(words(dialog.querySelector(".kp-err")), /^We couldn’t tell if that worked, so your key may have been made\./);
});

test("AC-KEY-KEEP a new key ends the doubt about an earlier press", async () => {
  const answers = [LOST, MADE], p = await pressed(PRESSES.replace, () => { const a = answers.shift(); return typeof a === "function" ? a() : a; }, [refuse(500, "x")]);
  await p.say("Pushed my example file"); await p.press("Copy key"); await p.press("Done");
  assert.equal(p.title(), "Your key couldn’t be checked");
  assert.equal(p.err(), "");
});

test("AC-KEY-KEEP going back after an unsure answer reads the keys again and shows what is there", async () => {
  for (const [name, press] of Object.entries(PRESSES)) if (press.back) for (const answer of [LOST, refuse(502, "x")]) {
    const gone = { ...NONE, rotations: press.first.rotations };
    let p = await pressed(press, answer, [gone]), asked = p.calls().length;
    await p.press(press.back);
    assert.deepEqual(p.calls().slice(asked), ["GET /gateway/key", "GET /gateway/keys"], name);
    assert.equal(p.title(), "You don’t have a key right now", name);
    assert.equal(p.err(), "");
    p = await pressed(press, answer, [press.first]);
    await p.press(press.back);
    assert.match(p.title(), /^Works until/);
    assert.equal(p.err(), "");
    assert.ok(p.doc.activeElement === p.button(press.open), name + ": back on the button that opened the question");
    for (const read of [LOST, refuse(500, "x"), refuse(401, "expired")]) {
        p = await pressed(press, answer, [read, read]);
      const warning = p.err();
      await p.press(press.back);
      assert.doesNotMatch(p.title(), /^Works until/, "it never says the old key works");
      assert.equal(p.err(), warning, name + ": the warning stays");
    }
  }
});

test("AC-KEY-KEEP going back with nothing sent, or after a clear no, asks for nothing about the key", async () => {
  for (const press of [PRESSES.replace, PRESSES["trainer ends"]]) for (const send of [false, true]) {
    const p = send ? await pressed(press, refuse(409, "no")) : await open({ "GET /gateway/key": press.first });
    if (!send) await p.press(press.open);
    const asked = p.calls().length;
    await p.press(press.back);
    assert.equal(p.calls().slice(asked).some((c) => c.includes("/gateway/")), false);
    assert.equal(p.state(), "active");
  }
});

test("AC-KEY-KEEP a clear no after a lost answer doesn't make the lost one safe", async () => {
  const answers = [LOST, refuse(409, "no")];
  const p = await pressed(PRESSES.replace, () => { const a = answers.shift(); return typeof a === "function" ? a() : a; });
  await p.say("Pushed my example file");
  assert.equal(p.err(), NOT_REPLACED);
  const asked = p.calls().length;
  await p.press("Keep my key");
  assert.equal(p.calls()[asked], "GET /gateway/key");
});

test("AC-KEY-KEEP told a key already works, the page reads the keys again and shows it", async () => {
  for (const press of [PRESSES.make, PRESSES["replace, no reason"]]) {
    const answers = [LOST, refuse(400, "reason_required")];
    const p = await pressed(press, () => { const a = answers.shift(); return typeof a === "function" ? a() : a; }, [status()]);
    const asked = p.calls().length;
    await p.press(press.go);
    assert.equal(p.calls()[asked + 1], "GET /gateway/key");
    assert.match(p.title(), /^Works until/);
    assert.equal(p.err(), "");
    assert.ok(p.doc.activeElement === p.button("Get a new key"));
  }
});

test("AC-KEY-KEEP each flow asks the service what it always asked, and keeps nothing in the browser", async () => {
  const p = await open({ "POST /gateway/key": MADE }), kept = [];
  for (const place of ["localStorage", "sessionStorage"]) p.window[place].setItem = (k, v) => kept.push([k, v]);
  assert.deepEqual(p.calls(), ["GET /gateway/key", "GET /gateway/keys", "GET /me/progress"]);
  await p.press("Get a new key"); await p.say("Pushed my example file");
  assert.deepEqual(p.calls().slice(3), ['POST /gateway/key {"reason":"Pushed my example file"}', "GET /gateway/keys"]);
  await p.press("Copy key"); await p.press("Done");
  assert.deepEqual(p.calls().slice(5), ["GET /gateway/key", "GET /gateway/keys", "GET /me/progress"]);
  assert.deepEqual(kept, [], "nothing was written");
});
