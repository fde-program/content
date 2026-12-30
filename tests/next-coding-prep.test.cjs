"use strict";
// Coding prep on its real page scripts; only the service, sign-in and the clock are stand-ins.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { openPage, readRepo, Document } = require("./support/page-model.cjs");

const RUN = ["auth.js", "live.js", "shell.js", "practice.js"];
const NOW = new Date(2026, 11, 26, 10).getTime();
const PRE = "fde-d:pr-";
const SETUP = `(function () {
  var proto = Object.getPrototypeOf(document.createElement("i")), fetched = window.fetch, put = window.localStorage.setItem;
  window.removeEventListener = proto.removeEventListener = function () {};
  proto.requestSubmit = function () { this.dispatch("submit"); };
  window.innerWidth = window.innerWidth || 1280; window.scrollTo = function () {};
  // A browser's history: entries with their own state, a step back or forward that lands a moment later, then popstate and hashchange.
  var listen = window.addEventListener, heard = { popstate: [], hashchange: [] }, entries = [{ state: null, hash: window.location.hash }], now = 0, hist = window.history = {};
  window.addEventListener = function (type, fn) { if (heard[type]) heard[type].push(fn); listen(type, fn); };
  function hashOf(url) { return url === undefined ? window.location.hash : url; }
  function land() { hist.state = entries[now].state; }
  hist.state = null;
  hist.pushState = function (state, title, url) { entries.splice(++now, entries.length, { state: state, hash: hashOf(url) }); window.location.hash = entries[now].hash; land(); };
  hist.replaceState = function (state, title, url) { entries[now] = { state: state, hash: hashOf(url) }; window.location.hash = entries[now].hash; land(); };
  hist.go = function (by) { window.setTimeout(function () {
    if (!entries[now + by]) return;
    var was = window.location.hash;
    now += by; land(); window.location.hash = entries[now].hash;
    heard.popstate.forEach(function (fn) { fn({ state: hist.state }); });
    if (was !== window.location.hash) heard.hashchange.forEach(function (fn) { fn(); });
  }, 1); };
  hist.back = function () { hist.go(-1); };
  window.FDE_getIdentity = function () { return JSON.parse(window.localStorage.getItem("fde_identity")); };
  window.fetch = function () { return fetched.apply(window, arguments).then(function (r) { r.headers = { get: function () { return "application/json"; } }; return r; }); };
  window.saves = [];
  window.localStorage.setItem = function (k, v) { window.saves.push(k); put(k, v); };
})();`;
const FIRST = ["two-sum", "contains-duplicate", "valid-anagram"];
const marks = (...slugs) => ({ [PRE + "coding"]: JSON.stringify(Object.fromEntries(slugs.map((s) => [s, 1]))) });
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();

async function open({ stored, hash, signedIn = true, reply = {} } = {}) {
  const held = {};
  let n = 0;
  const page = await openPage("next/coding-prep.html", {
    run: RUN, stored, hash, now: NOW, files: { "auth.js": SETUP }, identity: signedIn ? { role: "learner", name: "Avery Example" } : null,
    async answer(route, init) {
      const body = init.body ? JSON.parse(init.body) : {};
      const told = reply[route] && reply[route](body);
      if (told === "hold") await new Promise((resolve) => { held[route + " " + (body.slug || body.text)] = resolve; });
      if (told && told !== "hold") return told;
      if (route === "/coach/start") return { ok: true, sessionId: "s" + (++n), opening: "Opening for " + body.slug, problem: { known: true, ask: "Task " + body.slug, starter: { python: "start", java: "" } }, budgetLeft: 9 };
      if (route === "/coach/brief") return { ok: true, problem: { known: true, ask: "Brief " + body.slug } };
      if (route === "/coach/message") return { ok: true, reply: "Reply to " + body.text, budgetLeft: 8 };
      return { ok: true };
    },
  });
  const landed = async () => { await page.wait(200); for (let i = 0; i < 5; i++) await page.settle(); };
  await page.wait(500);
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  const seen = (node) => [node, ...node.ancestors()].every((e) => !e.hidden);
  page.release = async (key) => { held[key](); await landed(); };
  page.modules = () => page.$$(".cd-mod").filter(seen).map((m) => m.id).join();
  page.solid = () => page.$$("[data-go]").filter(seen).map(words).join();
  page.saved = (key) => JSON.parse(page.window.localStorage.getItem(PRE + key));
  page.tick = async (slug, on = true) => { const box = page.doc.getElementById("cb-" + slug); box.checked = on; box.type = "checkbox"; box.dispatch("change"); await page.wait(100); };
  page.tier = async (i) => { page.$("#cd-t-" + i).dispatch("click", { detail: 1 }); await page.wait(100); };
  page.button = (slug) => page.$(`[data-slug="${slug}"] [data-cc]`);
  page.think = async (slug) => { page.button(slug).click(); await landed(); };
  page.next = () => page.$$(".cd-next").filter(seen).map((a) => words(a) + " " + a.href).join();
  page.follow = async (link) => { page.window.history.pushState(null, "", link.href); await page.goToHash(link.href); };
  page.go = async (by) => { page.window.history.go(by); await landed(); };
  // A key held down: the browser repeats keydown, and presses a button on each one the page lets through.
  page.hold = async (node, times = 8) => {
    for (let i = 0; i < times; i++) {
      let stopped = false;
      const init = { key: "Enter", repeat: i > 0, target: node, preventDefault() { stopped = true; } };
      node.dispatch("keydown", init); page.doc.dispatch("keydown", init);
      if (!stopped && node.localName === "button") { if (node.getAttribute("type") === "submit") page.$("#cd-form").dispatch("submit"); else node.click(); }
      await landed();
    }
  };
  page.sent = (route) => page.coach().filter((c) => c[0] === "/coach/" + route).length;
  page.shut = () => page.$(".cd-sheet [data-close]").click();
  page.type = (text, id = "cd-in") => { const box = page.doc.getElementById(id); box.value = text; box.dispatch("input"); };
  page.say = async (text) => { page.type(text); page.$("#cd-in").dispatch("keydown", { key: "Enter" }); await landed(); };
  page.coach = () => page.requests.filter((r) => r.url.includes("/coach/")).map((r) => [r.url.replace(/^.*\/coach/, "/coach"), JSON.parse(r.init.body)]);
  page.log = () => words(page.$("#cd-log"));
  return page;
}

test("AC-CODE-START: the page opens on the first essential not done, with one solid button that starts it", async () => {
  const fresh = await open();
  assert.equal(fresh.modules(), "big-o-arrays-hashing", "a new learner starts at Entry level");
  assert.match(fresh.solid(), /^Open Two Sum on LeetCode/);
  assert.equal(fresh.window.location.hash, "", "the address stays as it came until the learner moves");
  for (const slug of FIRST) await fresh.tick(slug);
  assert.equal(fresh.solid(), "Next: two pointers", "a finished module hands over to the next");
  await fresh.tick("valid-anagram", false);
  assert.match(fresh.solid(), /^Open Valid Anagram/);

  assert.equal((await open({ stored: marks(...FIRST) })).modules(), "two-pointers");
  const tier = await open({ stored: { [PRE + "coding-pos"]: '{"tier":1,"mod":{"1":4}}', ...marks("longest-substring-without-repeating-characters") } });
  assert.equal(tier.modules(), "two-pointers-2", "their tier, at its first unsolved essential");

  const all = (from) => from.$$(".cd-ess .cd-prob").map((r) => r.getAttribute("data-slug"));
  const last = await open({ stored: marks(...all(fresh).filter((s) => s !== "valid-parentheses")) });
  assert.equal(last.modules(), "stack", "the one essential left, wherever it is");
  assert.equal(last.next(), "", "and nothing to go on to");
  await last.tick("valid-parentheses");
  for (const [done, module] of [[last, "stack"], [await open({ stored: marks(...all(fresh)) }), "trees-recursion"], [await open({ stored: { ...marks(...all(fresh)), [PRE + "coding-pos"]: '{"tier":2,"mod":{}}' } }), "interview-flow"]]) {
    assert.equal(done.modules(), module);
    assert.equal(done.$$("[data-go]").length, 0, "no solid button when every essential is done");
    assert.equal(done.next(), "");
    assert.match(words(done.$("#" + module + " .cd-all")), /^Every essential in all three tiers is done\./);
  }
  assert.match(words(last.$("#cd-live")), /^Every essential in all three tiers is done\./, "and it is spoken after the last tick");
  await last.tick("valid-parentheses", false);
  assert.equal(last.$$(".cd-all").length, 0);
  assert.match(last.solid(), /^Open Valid Parentheses/);
  const entry = fresh.$$("#cd-p-0 .cd-ess .cd-prob").map((r) => r.getAttribute("data-slug"));
  assert.equal((await open({ stored: marks(...entry) })).modules(), "sliding-window", "Entry level finished and no tier saved: Intermediate");
});

test("AC-CODE-START: the solid button and Next always point at the next essential not done", async () => {
  const fresh = await open(), tier = (i) => fresh.$$(`#cd-p-${i} .cd-ess .cd-prob`).map((r) => r.getAttribute("data-slug"));
  assert.equal(fresh.next(), "Next: two pointers #two-pointers");
  const cases = [
    ["a finished module passes over the finished one after it", "#two-pointers", ["valid-palindrome", "best-time-to-buy-and-sell-stock", "valid-parentheses"], "two-pointers", "Next: binary search", "Next: binary search #binary-search"],
    ["what is left earlier in the tier comes before the next tier", "#trees-recursion", tier(0).filter((s) => s !== "two-sum"), "trees-recursion", "Next: Big-O, arrays and hashing", "Next: Big-O, arrays and hashing #big-o-arrays-hashing"],
    ["a finished tier hands over to the next", "#stack", tier(0), "stack", "Next tier: Intermediate", "Next tier: Intermediate #sliding-window"],
    ["a module of extra reps passes over a finished tier", "#linked-lists-2", [...tier(0), ...tier(1)], "linked-lists-2", "Next tier: Hard", "Next tier: Hard #graphs"],
    ["the last tier hands back to the first", "#interview-flow", tier(2), "interview-flow", "Next tier: Entry level", "Next tier: Entry level #big-o-arrays-hashing"],
    ["with only this module left there is no Next", "#stack", fresh.$$(".cd-ess .cd-prob").map((r) => r.getAttribute("data-slug")).filter((s) => s !== "valid-parentheses"), "stack", /^Open Valid Parentheses/, ""],
  ];
  for (const [why, hash, slugs, module, solid, next] of cases) {
    const page = await open({ hash, stored: marks(...slugs) });
    assert.equal(page.modules(), module, why);
    assert.equal(page.$$("[data-go]").length, 1, why);
    if (solid instanceof RegExp) assert.match(page.solid(), solid, why); else assert.equal(page.solid(), solid, why);
    assert.equal(page.next(), next, why);
  }
  for (const [i, module] of [[0, "sliding-window"], [1, "graphs"], [2, "big-o-arrays-hashing"]]) {
    const page = await open({ stored: { ...marks(...tier(i)), [PRE + "coding-pos"]: `{"tier":${i},"mod":{}}` } });
    assert.equal(page.modules(), module, "the tier they were in is finished, so the page opens on the next one");
    assert.match(page.solid(), /^Open /);
  }
});

test("AC-CODE-TICK: Open only opens, and the tick is the one way to mark or unmark a problem", async () => {
  const row = (page, slug) => page.$(`[data-slug="${slug}"]`), press = async (page, slug) => { const e = row(page, slug).querySelector("[data-lc]").click(); await page.wait(100); return e; };
  const shown = (page) => page.$$("[data-c], [data-tier-n], .cd-pick-c, #cd-live").map(words).join("|") + "|" + page.solid() + "|" + page.next() + "|" + page.$$(".cd-prob input").map((b) => +b.checked).join("");
  const outlined = (page) => page.$$("[data-opened]").filter((r) => !r.hasAttribute("data-done")).map((r) => r.getAttribute("data-slug")).join();
  for (const stored of [undefined, marks("two-sum")]) {
    const page = await open({ stored }), before = shown(page), key = page.window.localStorage.getItem(PRE + "coding");
    for (const slug of ["contains-duplicate", "two-sum", "ransom-note", "two-sum"]) {
      assert.equal((await press(page, slug)).defaultPrevented, false, "the link still opens");
      assert.equal(shown(page), before, "no mark, count, spoken line or next step changes");
    }
    assert.equal(page.window.localStorage.getItem(PRE + "coding"), key);
    assert.equal(page.window.saves.filter((k) => k.startsWith(PRE)).join(), "");
  }
  const page = await open();
  await press(page, "contains-duplicate");
  await press(page, "two-sum");
  assert.equal(outlined(page), "two-sum", "the tick of the last problem opened stands out");
  assert.match(page.solid(), /^Open Two Sum/, "and the solid button waits on it");
  await page.tick("two-sum");
  assert.deepEqual(page.saved("coding"), { "two-sum": 1 });
  assert.equal(outlined(page), "");
  assert.match(page.solid(), /^Open Contains Duplicate/, "the tick moves the solid button on");
  await press(page, "two-sum");
  assert.deepEqual(page.saved("coding"), { "two-sum": 1 }, "opening it again leaves the tick");
  await page.tick("two-sum", false);
  assert.deepEqual(page.saved("coding"), {});
  assert.match(page.solid(), /^Open Two Sum/);
});

test("AC-CODE-TICK: the tick says Solved and names its problem, and nothing says that Open ticks", async () => {
  const page = await open();
  for (const row of page.$$(".cd-prob")) {
    const name = row.getAttribute("data-n");
    assert.equal(row.querySelector("input").getAttribute("aria-label"), name + ", solved");
    assert.equal(words(row.querySelector(".cd-check")), "Solved");
    assert.equal(words(row.querySelector("[data-lc]")), `Open ${name} on LeetCode in a new tab`);
  }
  assert.equal(page.$$(".cd-ess .cd-solve p").filter((p) => /^Tick it when you’ve solved it\. /.test(words(p))).length, 15);
  assert.doesNotMatch(words(page.$("main")), /Open ticks|mark it done|ticks it for you/i);
  assert.equal(words(page.$('.cd-mods a[href="#stack"]')), "Stack 0 of 1 done");
  await page.tick("two-sum");
  assert.equal(words(page.$("#cd-live")), "2 essentials left.");
  await page.tick("contains-duplicate");
  assert.equal(words(page.$("#cd-live")), "1 essential left.");
  await page.tick("valid-anagram");
  assert.equal(words(page.$("#cd-live")), "Essentials done, 3 reps open.");
});

test("AC-CODE-START: every module has its own address, and the tier switch and Back follow it", async () => {
  const page = await open({ hash: "#stack" });
  assert.equal(page.modules(), "stack");
  await page.tier(1);
  assert.equal(page.window.location.hash, "#sliding-window");
  assert.equal(page.modules(), "sliding-window");
  await page.goToHash("#stack");
  assert.equal(page.modules(), "stack");
  assert.equal(page.$("#cd-t-0").getAttribute("aria-selected"), "true");
  assert.ok(page.doc.activeElement === page.$("#cd-mh-0-2"), "focus goes to the module's title");
  assert.equal(page.$$('.cd-mods [aria-current="true"]').filter((a) => a.closest("#cd-p-0")).map((a) => a.href).join(), "#stack");
  for (const [part, module] of [["#cd-mh-1-2", "binary-search-answers"], ["#cd-p-2", "graphs"], ["#cd-t-1", "sliding-window"], ["#cb-valid-parentheses", "stack"]]) {
    assert.equal((await open({ hash: part })).modules(), module, part + " worked on the page before this one");
  }
  assert.equal((await open({ hash: "#cb-majority-element" })).$("#big-o-arrays-hashing .cd-add").open, true, "a link to an extra rep opens the list it is in");
  assert.equal((await open({ hash: "#no-such-part" })).modules(), "big-o-arrays-hashing");
  const phone = await open();
  phone.$("#cd-p-0 .cd-pick").click();
  assert.equal(phone.$("#cd-p-0 .cd-pick").getAttribute("aria-expanded"), "true");
  await phone.goToHash("#two-pointers");
  assert.equal(phone.$("#cd-p-0 .cd-pick").getAttribute("aria-expanded"), "false");
  assert.equal(words(phone.$("#cd-p-0 .cd-pick")), "Two pointers0 of 2");
  const pick = phone.$("#cd-p-0 .cd-pick"), menu = phone.$("#cd-p-0 .cd-mods"), isOpen = () => pick.getAttribute("aria-expanded");
  pick.click();
  menu.dispatch("focusout", { relatedTarget: menu.querySelector("a") });
  assert.equal(isOpen(), "true", "moving inside the menu keeps it open");
  menu.dispatch("focusout", { relatedTarget: phone.$("#cd-t-0") });
  assert.equal(isOpen(), "false", "moving out closes it");
  pick.click();
  phone.press("Escape");
  assert.equal(isOpen(), "false");
  assert.ok(phone.doc.activeElement === pick, "Escape gives focus back to the menu's button");
  phone.$("#cd-t-0").focus();
  phone.$("#cd-t-0").dispatch("keydown", { key: "ArrowRight" });
  await phone.wait(100);
  assert.equal(phone.modules(), "sliding-window", "an arrow key changes the tier");
  assert.ok(phone.doc.activeElement === phone.$("#cd-t-1"));
});

test("AC-CODE-START: Back returns to where the page opened, and the skip link leaves the address alone", async () => {
  const page = await open();
  await page.follow(page.$('.cd-mods a[href="#stack"]'));
  assert.equal(page.modules(), "stack");
  const skip = page.$(".skip").click();
  assert.equal(skip.defaultPrevented, true, "#main in the address would lose the module on a reload");
  assert.ok(page.doc.activeElement === page.$("#main"));
  await page.tick("two-sum");
  await page.go(-1);
  assert.equal(page.window.location.hash, "");
  assert.equal(page.modules(), "big-o-arrays-hashing");
});

test("AC-CODE-KEEP: every problem, link and reading gist of the page before this one is still here", () => {
  const doc = new Document(readRepo("next/coding-prep.html")), main = doc.querySelector("main");
  const digest = (text) => crypto.createHash("sha256").update(text).digest("hex").slice(0, 16);
  const tidy = (node) => node.textContent.replace(/\(opens in a new tab\)/g, "").replace(/\s+/g, " ").trim();
  const rows = doc.querySelectorAll(".cd-prob");
  assert.equal(rows.length, 67);
  assert.equal(doc.querySelectorAll(".cd-ess .cd-prob").length, 29);
  assert.equal(doc.querySelectorAll(".cd-mod").length, 16);
  // The digests were taken from the page this one replaced. Changing a fact, a link or a problem changes them.
  assert.equal(digest([...new Set(main.querySelectorAll("a").map((a) => a.href).filter((h) => /^https/.test(h)))].sort().join("\n")), "dc085d91dd7242d3", "outside links");
  assert.equal(digest(doc.querySelectorAll(".cd-read-body").map((b) => b.querySelectorAll("p, li").map(tidy).filter((t) => !/^Read the full/.test(t)).join("\n")).join("\n")), "168db2967a1e6dcc", "reading gists");
  assert.equal(digest(rows.map((r) => ["data-slug", "data-n", "data-p", "data-d"].map((a) => r.getAttribute(a)).join("|") + "|" + r.querySelectorAll("a").map((a) => a.href).sort().join("|")).join("\n")), "fb7524cea514ee0e", "problems");
  for (const m of doc.querySelectorAll(".cd-mod")) assert.match(tidy(m.querySelector(".cd-gate")), /^(Move on when|Extra reps only:) /, m.id);
  // The words a learner is judged or timed by: each module's test, each length, and the instruction above the problems.
  const all = (q) => digest(doc.querySelectorAll(q).map(tidy).join("\n"));
  assert.equal(all(".cd-gate"), "9df880d091943cae", "what each module asks before moving on");
  assert.equal(all(".cd-m"), "6c593dd03503b871", "reading and video lengths");
  assert.equal(all(".cd-solve"), "549c380eaf9605f4", "how to read and how to solve");
  for (const m of doc.querySelectorAll(".cd-read .cd-m").map(tidy)) assert.match(m, /^About \d+ min$/);
  const bar = tidy(doc.querySelector("#cd-bar"));
  for (const part of ["The bar", "The method", "The platform", "at least 70% of test cases passing", "going silent or freezing is the only real failure mode", "Goal here is fluency", "it’s where you build headroom"]) assert.ok(bar.includes(part), part);
});

test("AC-CODE-SAVED: opening the page writes nothing of its own, and a tick or a move saves in the same place as before", async () => {
  const stored = { ...marks("two-sum", "min-stack"), [PRE + "coding-pos"]: '{"tier":0,"mod":{"0":3,"1":4}}', [PRE + "coding-pad"]: '{"two-sum":{"python":"mine"}}', [PRE + "coding-chat"]: '{"two-sum":[{"by":"me","t":"Hi"}]}', [PRE + "coding-sid"]: '{"two-sum":{"id":"s","at":1}}', [PRE + "coding-brief"]: '{"two-sum":{"ask":"x"}}' };
  const page = await open({ stored });
  assert.equal(page.window.saves.filter((k) => k.startsWith(PRE)).join(), "");
  for (const key of Object.keys(stored)) assert.equal(page.window.localStorage.getItem(key), stored[key], key);
  assert.equal(page.doc.getElementById("cb-two-sum").checked, true);
  await page.tick("contains-duplicate");
  assert.deepEqual(page.saved("coding"), { "two-sum": 1, "min-stack": 1, "contains-duplicate": 1 });
  await page.tick("two-sum", false);
  assert.deepEqual(page.saved("coding"), { "min-stack": 1, "contains-duplicate": 1 });
  await page.tier(1);
  assert.deepEqual(page.saved("coding-pos"), { tier: 1, mod: { 0: 3, 1: 4 } }, "a change of tier keeps the module saved for it");
  await page.goToHash("#heaps");
  assert.deepEqual(page.saved("coding-pos"), { tier: 1, mod: { 0: 3, 1: 5 } });
  assert.deepEqual([...new Set(page.window.saves.filter((k) => k.startsWith(PRE)))].sort(), [PRE + "coding", PRE + "coding-pos"]);
  const blocked = await open({ stored: "blocked", signedIn: false });
  assert.equal(blocked.modules(), "big-o-arrays-hashing");
});

test("AC-CODE-SAVED: a damaged saved value counts as missing, and is written over only by what the learner does", async () => {
  const bad = ["null", "5", '"x"', "[]", "false", "{broken"];
  for (const value of bad) {
    const stored = Object.fromEntries(["coding", "coding-pos", "coding-pad", "coding-chat", "coding-sid", "coding-brief"].map((k) => [PRE + k, value]));
    const page = await open({ stored });
    assert.equal(page.modules(), "big-o-arrays-hashing", value);
    assert.match(page.solid(), /^Open Two Sum/, value);
    for (const key of Object.keys(stored)) assert.equal(page.window.localStorage.getItem(key), value, key);
    await page.tick("two-sum");
    assert.deepEqual(page.saved("coding"), { "two-sum": 1 }, value);
    assert.equal(page.window.localStorage.getItem(PRE + "coding-pos"), value, "a tick leaves the rest alone");
    await page.tier(1);
    assert.deepEqual(page.saved("coding-pos"), { tier: 1, mod: {} }, value);
    await page.think("longest-substring-without-repeating-characters");
    await page.say("Hi");
    assert.match(page.log(), /Opening for.*Hi.*Reply to Hi/, value);
  }
  for (const pos of ['{"tier":9,"mod":{}}', '{"tier":-1,"mod":{}}', '{"tier":"1","mod":{}}', '{"tier":0.5}']) assert.equal((await open({ stored: { [PRE + "coding-pos"]: pos } })).modules(), "big-o-arrays-hashing", pos);
  assert.equal((await open({ stored: { [PRE + "coding-pos"]: '{"tier":1,"mod":null}' } })).modules(), "sliding-window", "the half that is right is used");
  const at = NOW - 1000;
  for (const [key, value] of [["coding-chat", '{"two-sum":[null]}'], ["coding-chat", '{"two-sum":"x"}'], ["coding-pad", '{"two-sum":{"python":5}}'], ["coding-pad", '{"two-sum":7}'], ["coding-sid", '{"two-sum":"s"}'], ["coding-brief", '{"two-sum":{"examples":"x"}}']]) {
    const page = await open({ stored: { [PRE + "coding-sid"]: JSON.stringify({ "two-sum": { id: "s", at } }), [PRE + "coding-chat"]: '{"two-sum":[{"by":"me","t":"Before"}]}', [PRE + key]: value } });
    await page.think("two-sum");
    assert.equal(page.$(".cd-sheet").open, true, key + " " + value);
    assert.match(words(page.$("#cd-ask")), /^(Task|Brief) two-sum$/, key + " " + value);
    assert.equal(page.$("#cd-code").value, page.sent("start") ? "start" : "", key + " " + value);
  }
});

test("AC-CODE-PARTNER: opening sends one start, talking sends the same bodies as before, and a live talk sends none", async () => {
  const page = await open();
  assert.deepEqual(page.coach(), [], "nothing is asked until the learner presses");
  await page.think("two-sum");
  await page.say("A map");
  assert.deepEqual(page.coach(), [
    ["/coach/start", { passcode: "SYNTHETIC-CODE", slug: "two-sum" }],
    ["/coach/message", { sessionId: "s1", text: "A map", code: "start", lang: "python" }],
  ]);
  assert.match(page.log(), /Opening for two-sum.*A map.*Reply to A map/);
  page.shut();
  assert.ok(page.doc.activeElement === page.$('[data-slug="two-sum"] [data-cc]'), "focus goes back to the button");
  await page.think("two-sum");
  assert.equal(page.coach().length, 2, "opening it again costs nothing");
  assert.match(words(page.$(".cd-sheet")), /never gives you code.*never writes code/);
  page.type("x".repeat(5000), "cd-code");
  await page.say("Long");
  assert.equal(page.coach()[2][1].code.length, 4000);
  const out = await open({ signedIn: false });
  await out.think("two-sum");
  assert.deepEqual(out.coach(), []);
  assert.match(words(out.$("#cd-foot")), /Sign in/);
});

test("AC-CODE-PARTNER: a draft, the code and an answer on its way survive a change of problem", async () => {
  const page = await open({ reply: { "/coach/message": (b) => (b.text === "slow" ? "hold" : null) } });
  await page.think("two-sum");
  page.type("my code", "cd-code");
  await page.say("slow");
  page.type("half a thought");
  page.shut();
  await page.think("valid-anagram");
  assert.equal(page.$("#cd-in").value, "", "a draft stays with its own problem");
  assert.equal(page.$("#cd-send").disabled, false, "one problem's wait does not hold up another");
  page.type("other draft");
  await page.release("/coach/message slow");
  assert.equal(page.$("#cd-in").value, "other draft");
  assert.doesNotMatch(page.log(), /Reply to slow/);
  page.shut();
  await page.think("two-sum");
  assert.match(page.log(), /slow.*Reply to slow/);
  assert.equal(page.$("#cd-in").value, "half a thought");
  assert.equal(page.$("#cd-code").value, "my code");
  assert.equal(page.saved("coding-pad")["two-sum"].python, "my code");
});

test("AC-CODE-PARTNER: closing before the first answer never starts twice, and words that failed to send come back", async () => {
  let held = true, down = true;
  const page = await open({ reply: { "/coach/start": () => (held ? "hold" : null), "/coach/message": () => (down ? { status: 500, body: { ok: false } } : null) } });
  await page.think("two-sum");
  page.type("early words");
  page.shut();
  await page.think("two-sum");
  held = false;
  await page.release("/coach/start two-sum");
  assert.equal(page.coach().length, 1);
  assert.match(page.log(), /Opening for two-sum/);
  assert.equal(page.$("#cd-in").value, "early words");
  await page.say("early words");
  assert.equal(page.$("#cd-in").value, "early words", "a failed send gives the words back");
  assert.match(page.log(), /Something went wrong/);
  down = false;
  await page.say("early words");
  assert.equal(page.$("#cd-in").value, "");
  const capped = await open({ reply: { "/coach/message": () => ({ ok: false, error: "cap_reached" }) } });
  await capped.think("two-sum");
  await capped.say("one");
  assert.equal(capped.$("#cd-send").disabled, true);
  capped.shut();
  await capped.think("valid-anagram");
  assert.equal(capped.$("#cd-send").disabled, false, "one talk that ended does not end the others");
});

test("AC-CODE-PARTNER: one press sends at most one request, however long the key is held", async () => {
  const no = { ok: false, error: "other" };
  for (const [why, message] of [["refused", () => ({ status: 500, body: { ok: false } })], ["timed out", () => ({ ok: false, error: "session_not_found" })], ["dropped", () => { throw new Error("offline"); }], ["answered", () => null]]) {
    const page = await open({ reply: { "/coach/message": message } });
    await page.think("two-sum");
    page.type("Hi");
    await page.hold(page.$("#cd-in"));
    assert.deepEqual([page.sent("start"), page.sent("message")], [1, 1], "Enter held in the box, " + why);
  }
  const fails = await open({ reply: { "/coach/message": () => ({ status: 500, body: { ok: false } }) } });
  await fails.hold(fails.button("two-sum"));
  assert.equal(fails.sent("start"), 1, "Enter held on Think it through");
  fails.type("Hi");
  await fails.hold(fails.$("#cd-send"));
  assert.equal(fails.sent("message"), 1, "Enter held on Send");
  await fails.say("Hi");
  assert.equal(fails.sent("message"), 2, "a second press is a second try");

  const refused = await open({ reply: { "/coach/start": () => no } });
  await refused.think("two-sum");
  refused.type("Hi");
  await refused.hold(refused.$("#cd-in"));
  assert.deepEqual([refused.sent("start"), refused.sent("message")], [2, 0], "one start for opening it, one for the press");
  refused.shut();
  await refused.hold(refused.button("two-sum"));
  assert.equal(refused.sent("start"), 3);

  const slow = await open({ reply: { "/coach/message": () => "hold" } });
  await slow.think("two-sum");
  await slow.say("one");
  await slow.say("two");
  assert.equal(slow.sent("message"), 1, "nothing is sent while an answer is on its way");
  assert.equal(slow.$("#cd-in").value, "two");
  const box = slow.$("#cd-in").dispatch("keydown", { key: "Enter", shiftKey: true });
  assert.equal(box.defaultPrevented, false, "Shift+Enter still starts a new line");
});

test("AC-CODE-PARTNER: Back closes the partner and leaves the module, the draft and the focus where they were", async () => {
  const page = await open(), stays = () => [page.$(".cd-sheet").open, page.modules(), page.window.location.hash];
  await page.follow(page.$('.cd-mods a[href="#stack"]'));
  for (const close of [() => page.go(-1), async () => { page.shut(); await page.wait(50); }, async () => { page.$(".cd-sheet").dispatch("cancel"); await page.wait(50); }]) {
    await page.think("valid-parentheses");
    page.type("half a thought");
    await close();
    assert.deepEqual(stays(), [false, "stack", "#stack"]);
    assert.ok(page.doc.activeElement === page.button("valid-parentheses"));
  }
  assert.equal(page.window.history.state, null, "closing takes its own step out of the way");
  await page.think("valid-parentheses");
  assert.equal(page.$("#cd-in").value, "half a thought");
  page.shut();
  page.button("valid-parentheses").click();
  await page.wait(50);
  assert.equal(page.$(".cd-sheet").open, true, "closed and pressed again at once, it is open");
  await page.go(-1);
  assert.deepEqual(stays(), [false, "stack", "#stack"]);
  await page.go(-1);
  assert.deepEqual(stays(), [false, "big-o-arrays-hashing", ""], "and the next Back moves");
  assert.equal(page.sent("start"), 1);
});

test("AC-CODE-PARTNER: the learner's code, words and language are sent and kept as they wrote them", async () => {
  const page = await open({ stored: { [PRE + "coding-pad"]: '{"two-sum":{"python":"mine","java":"  "}}' }, reply: { "/coach/start": () => ({ ok: true, sessionId: "s1", opening: "Hi", problem: { known: true, ask: "Task", starter: { python: "start", java: "class" } } }), "/coach/message": (b) => (b.text === "drop" ? { status: 500, body: { ok: false } } : { ok: true, reply: "<img src=x onerror=alert(1)> `a<b`" }) } });
  await page.think("two-sum");
  assert.deepEqual(page.saved("coding-pad"), { "two-sum": { python: "mine", java: "class" } }, "a starter fills an empty pad only");
  assert.equal(page.$("#cd-code").value, "mine");
  page.$('[data-lang="java"]').click();
  assert.equal(page.$("#cd-code").value, "class");
  page.type("my java", "cd-code");
  await page.say("<b>Hi</b>");
  assert.deepEqual(page.coach()[1][1], { sessionId: "s1", text: "<b>Hi</b>", code: "my java", lang: "java" });
  assert.match(page.log(), /<b>Hi<\/b>.*<img src=x onerror=alert\(1\)> a<b/, "both sides read as text");
  assert.equal(page.$$("#cd-log img, #cd-log b").length, 0);
  assert.equal(page.$$("#cd-log code").length, 1);
  await page.say("drop");
  assert.equal(page.$("#cd-in").value, "drop");
  assert.doesNotMatch(JSON.stringify(page.saved("coding-chat")), /Something went wrong/, "notices are shown and not saved");
  for (let i = 0; i < 25; i++) await page.say("turn " + i);
  const kept = page.saved("coding-chat")["two-sum"];
  assert.equal(kept.length, 40);
  assert.equal(kept[38].t, "turn 24");
});

test("AC-CODE-PARTNER: words come back only into an empty box, and each ending says what to do", async () => {
  for (const [why, end] of [["refused", { status: 500, body: { ok: false } }], ["timed out", { ok: false, error: "session_not_found" }], ["dropped", "drop"]]) {
    let answer;
    const page = await open();
    await page.think("two-sum");
    page.window.FDE_LIVE.post = () => new Promise((resolve, reject) => { answer = () => (end === "drop" ? reject(new Error("offline")) : resolve({ data: end.body || end })); });
    const settle = async () => { answer(); await page.settle(); await page.settle(); };
    await page.say("first");
    await settle();
    assert.equal(page.$("#cd-in").value, "first", why);
    await page.say("first");
    page.type("newer words");
    await settle();
    assert.equal(page.$("#cd-in").value, "newer words", why + ", with a newer draft");
  }
  for (const [answer, foot] of [[{ ok: false, error: "day_cap_reached" }, /Today's partner budget is used up/], [{ ok: false, error: "cap_reached" }, /end of this conversation/], [{ ok: true, reply: "Last", capped: true, budgetLeft: 3 }, /end of this conversation/]]) {
    const page = await open({ reply: { "/coach/message": () => answer } });
    await page.think("two-sum");
    await page.say("one");
    assert.equal(page.$("#cd-send").disabled && page.$("#cd-in").disabled, true, JSON.stringify(answer));
    assert.match(words(page.$("#cd-foot")), foot);
    await page.say("two");
    assert.equal(page.sent("message"), 1, "nothing more is sent");
    page.shut();
    await page.think("two-sum");
    assert.equal(page.$("#cd-in").disabled, false, "opening it again lets them try");
  }
  const code = await open({ reply: { "/coach/start": () => ({ ok: false, error: "bad_passcode" }) } });
  await code.think("two-sum");
  assert.match(code.log(), /access code isn’t recognized/);
  assert.match(words(code.$("#cd-ask")), /^Open it on LeetCode/);
  code.shut();
  const again = await open({ reply: { "/coach/start": () => "hold" } });
  await again.think("two-sum");
  again.shut();
  await again.think("two-sum");
  assert.match(words(again.$("#cd-ask")), /^Loading/);
});

test("AC-CODE-PARTNER: a talk is picked up for six hours, and its task is fetched without a new start", async () => {
  const chat = { [PRE + "coding-chat"]: '{"two-sum":[{"by":"partner","t":"Before"}]}' }, sid = (hours) => ({ [PRE + "coding-sid"]: JSON.stringify({ "two-sum": { id: "old", at: NOW - hours * 36e5 } }) });
  const live = await open({ stored: { ...chat, ...sid(5.9) } });
  await live.think("two-sum");
  assert.deepEqual(live.coach().map((c) => c[0]), ["/coach/brief"]);
  assert.match(live.log(), /Before/);
  assert.equal(words(live.$("#cd-ask")), "Brief two-sum");
  const gone = await open({ stored: { ...chat, ...sid(6.1) } });
  await gone.think("two-sum");
  assert.deepEqual(gone.coach().map((c) => c[0]), ["/coach/start"]);
  assert.doesNotMatch(gone.log(), /Before/);
});

test("AC-CODE-PARTNER: a start that fails never leaves the task saying it is loading", async () => {
  let fail;
  const page = await open(), refuse = async () => { fail(); await page.settle(); await page.settle(); await page.settle(); };
  page.window.FDE_LIVE.post = () => new Promise((resolve) => { fail = () => resolve({ data: { ok: false } }); });
  await page.think("two-sum");
  await refuse();
  await page.say("Hi");
  page.shut();
  await page.think("two-sum");
  assert.match(words(page.$("#cd-ask")), /^Loading/, "opened again while the second start is on its way");
  await refuse();
  assert.match(words(page.$("#cd-ask")), /^Open it on LeetCode/);
});

test("AC-CODE-LINKS: outside links open in a new tab and say so, and the page reads without its script", () => {
  const html = readRepo("next/coding-prep.html"), doc = new Document(html), main = doc.querySelector("main");
  const outside = main.querySelectorAll("a").filter((a) => /^https?:/.test(a.href));
  assert.ok(outside.length > 160);
  for (const a of outside) {
    assert.equal(a.getAttribute("target"), "_blank", a.href);
    assert.equal(a.getAttribute("rel"), "noopener", a.href);
    assert.match(words(a), /new tab/, a.href);
  }
  for (const a of main.querySelectorAll('a[href^="#"]')) assert.ok(doc.getElementById(a.href.slice(1)), a.href);
  // Without the script each module still leads to the one after it.
  const mods = main.querySelectorAll(".cd-mod"), title = (m) => words(m.querySelector(".cd-mod-h")).toLowerCase();
  mods.forEach((m, i) => {
    const link = m.querySelector(".cd-next"), next = mods[i + 1];
    if (!next) return assert.ok(!link, "the last module leads nowhere");
    const tier = m.closest(".cd-panel") === next.closest(".cd-panel") ? null : words(main.querySelector("#cd-t-" + next.closest(".cd-panel").id.slice(-1)));
    assert.equal(link.href, "#" + next.id);
    assert.equal(words(link).toLowerCase(), (tier ? "next tier: " + tier : "next: " + title(next)).toLowerCase());
  });
  const hidden = main.querySelectorAll("[hidden]");
  assert.deepEqual(hidden.map((e) => e.className), ["cd-pick", "cd-pick", "cd-pick"], "only the phone menu's button waits for the script");
  assert.match(readRepo("next/practice.js"), /id="cd-sh-lc" target="_blank" rel="noopener">Open on LeetCode<span class="vh"> \(opens in a new tab\)/);
});
