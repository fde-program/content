"use strict";
// next/ask.js: every answer comes from the study assistant, on every page. The panel sends the page's name and, on a
// news story, its id. Without an answer it says so and gives the question back. Runs the real script against the page model.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const dir = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const SITE = "https://fde-program.github.io/content/";
function store() { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
const tick = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

function open(file, { day = "", week = 0, signedIn = true, code = "SYNTHETIC", script = true, story = "", hash = "", answers = [], session = store(), role = "learner", context = {} } = {}) {
  const doc = new Document("<html><head>" + (day ? '<meta name="fde-day" content="' + day + '">' : "") + "<title>Page | FDE</title></head><body></body></html>");
  doc.readyState = "complete";
  if (week) doc.body.setAttribute("data-ask-week", String(week));
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  if (!proto.removeChild) proto.removeChild = function (c) { c.remove(); return c; };
  const calls = [];
  const fetch = (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body) });
    const next = answers.shift();
    return next instanceof Error || !next ? Promise.reject(next || new Error("offline")) : Promise.resolve({ ok: !next.error, json: () => Promise.resolve(next) });
  };
  const win = { document: doc, location: { pathname: "/content/next/" + file, hash }, localStorage: store(), sessionStorage: session, FDE: {}, ASK_CONTEXT: context, FDE_RUN_URL: "https://run.example", FDE_ASK_STORY: story,
    FDE_getIdentity: () => (signedIn ? { code, role } : null), fetch, setTimeout, clearTimeout, addEventListener() {},
    matchMedia: () => ({ matches: true, addEventListener() {} }), requestAnimationFrame: (f) => f() };
  if (!script) { delete win.FDE_getIdentity; if (signedIn) win.localStorage.setItem("fde_identity", '{"code":"SYNTHETIC","role":"learner"}'); }
  win.window = win;
  vm.runInNewContext(read("ask.js"), win);
  const input = doc.querySelector("#ask-input");
  const ask = async (q) => { input.value = q; doc.querySelector(".ask-form").dispatch("submit", { type: "submit", preventDefault() {} }); await tick(); return doc.querySelectorAll(".ask-bot").pop(); };
  return { doc, calls, ask, input, session };
}
const answer = (over) => ({ ok: true, sessionId: "s1", reply: "R", answer: "Spend is capped.", beyond: "", covered: true, sources: [], nudge: null, ...over });

test("AC-ASK-1: on every page the first question is one trip, with the page's name and no page text", async () => {
  for (const [file, opts, page, story] of [["", {}, "index", ""], ["news.html", {}, "news", ""], ["client-lead.html", {}, "client-lead", ""], ["w01d2.html", { day: "w01d2" }, "w01d2", ""], ["w01d2v2.html", { day: "w01d2" }, "w01d2v2", ""],
    ["news-story.html", { story: "2026-w49-dev-02" }, "news-story", "2026-w49-dev-02"], ["news-story.html", { hash: "#2026-w49-dev-03" }, "news-story", "2026-w49-dev-03"]]) {
    const p = open(file, { ...opts, answers: [answer(), answer({ answer: "Again." })] });
    await p.ask("What is due?");
    assert.deepEqual(p.calls.map((c) => [c.url, c.body]), [["https://run.example/reading/message", { passcode: "SYNTHETIC", page, story, text: "What is due?" }]], file);
    await p.ask("And after that?");
    assert.deepEqual(p.calls[1].body, { sessionId: "s1", text: "And after that?" }, "the conversation goes on");
  }
});

test("AC-ASK-2: signed out, nothing is sent, Ask says to sign in and keeps the question", async () => {
  const p = open("news.html", { signedIn: false });
  const said = await p.ask("Is this hype?");
  assert.match(said.textContent, /^Sign in to ask\./);
  assert.deepEqual([p.calls.length, p.input.value], [0, "Is this hype?"]);
});

test("AC-ASK-9: a page that doesn't load the sign-in script still knows who is signed in", async () => {
  const p = open("news.html", { script: false, answers: [answer()] });
  assert.equal((await p.ask("What changed?")).textContent, "Spend is capped.");
  assert.equal(p.calls[0].body.passcode, "SYNTHETIC");
  const out = open("news.html", { script: false, signedIn: false });
  assert.match((await out.ask("What changed?")).textContent, /^Sign in to ask\./);
});

test("AC-ASK-3: when the assistant fails, Ask says so, gives the question back and makes nothing up", async () => {
  for (const bad of [new Error("offline"), { ok: false, error: "server" }]) {
    const p = open("news.html", { answers: [bad, answer()] });
    const said = await p.ask("What changed?");
    assert.match(said.textContent, /can.t answer right now/);
    assert.equal(p.input.value, "What changed?");
    assert.equal((await p.ask("What changed?")).textContent, "Spend is capped.", "sending it again works");
  }
  assert.doesNotMatch(read("ask.js") + read("news-ask.js"), /drafted repl|Draft reply|no network calls|FDE_ASK_HOOK/i);
});

test("AC-ASK-4: an old conversation that has ended starts again on its own", async () => {
  const session = store();
  await open("news.html", { session, answers: [answer({ sessionId: "gone" })] }).ask("First");
  const p = open("news.html", { session, answers: [{ ok: false, error: "session_not_found" }, answer({ sessionId: "s2" })] });
  assert.equal((await p.ask("Hi there")).textContent, "Spend is capped.");
  assert.deepEqual(p.calls.map((c) => c.body.sessionId || c.body.page), ["gone", "news"]);
  assert.deepEqual([...session.m.values()], ["s2"]);
});

test("AC-ASK-10: the next person to sign in on the same tab doesn't continue the last one's conversation", async () => {
  const session = store();
  await open("news.html", { session, code: "PERSON-A", answers: [answer({ sessionId: "a1" })] }).ask("Mine");
  const b = open("news.html", { session, code: "PERSON-B", answers: [answer({ sessionId: "b1" })] });
  await b.ask("Hello");
  assert.deepEqual([b.calls[0].body.passcode, b.calls[0].body.sessionId], ["PERSON-B", undefined]);
  assert.doesNotMatch([...session.m.keys()].join(" "), /PERSON/, "the code itself is never kept with it");
  const back = open("news.html", { session, code: "PERSON-A", answers: [answer()] });
  await back.ask("More");
  assert.equal(back.calls[0].body.sessionId, "a1");
});

test("AC-ASK-12: on the curriculum page the week on show goes with the question, and each week has its own conversation", async () => {
  const session = store();
  const p = open("index.html", { week: 3, session, answers: [answer({ sessionId: "w3" }), answer()] });
  await p.ask("What will I learn?");
  assert.deepEqual(p.calls[0].body, { passcode: "SYNTHETIC", page: "index", story: "", text: "What will I learn?", week: 3 });
  p.doc.body.setAttribute("data-ask-week", "4");
  await p.ask("And here?");
  assert.deepEqual([p.calls[1].body.week, p.calls[1].body.sessionId], [4, undefined]);
  assert.equal(open("news.html", { week: 3, answers: [answer()] }).calls.length, 0);
});

test("AC-ASK-13: a place to go is linked as one, and nothing promises dates or progress", async () => {
  const p = open("news.html", { answers: [answer({ answer: "It lists your finished days.", sources: [{ day: "site", lesson: "What is on this site", section: "Your progress", url: SITE + "next/progress.html" }] })] });
  const said = await p.ask("Where is my progress?");
  assert.equal(said.textContent, "It lists your finished days.Go to: Your progress");
  assert.equal(said.querySelector("a").getAttribute("href"), "../next/progress.html");
  assert.doesNotMatch(read("ask.js"), /What's due this week|Your week:|your own week/);
});

test("AC-ASK-14: a trainer's question carries the cohort they picked, and each cohort has its own conversation", async () => {
  const session = store();
  session.setItem("fde-desk:cohort", "2512");
  const p = open("news.html", { role: "trainer", session, answers: [answer({ sessionId: "a" }), answer()] });
  assert.match(p.doc.querySelector(".ask-sugg").textContent, /What\u2019s going on this week\?/);
  await p.ask("What does Week 3 cover?");
  assert.deepEqual(p.calls[0].body, { passcode: "SYNTHETIC", page: "news", story: "", text: "What does Week 3 cover?", cohort: "2512" });
  session.setItem("fde-desk:cohort", "2480");
  await p.ask("And here?");
  assert.deepEqual([p.calls[1].body.cohort, p.calls[1].body.sessionId], ["2480", undefined]);
  const none = open("news.html", { role: "trainer", answers: [answer()] });
  await none.ask("Hi");
  assert.equal("cohort" in none.calls[0].body, false, "nothing picked yet: the service uses their newest");
  const learner = open("news.html", { session, answers: [answer()] });
  await learner.ask("Hi");
  assert.equal("cohort" in learner.calls[0].body, false, "never for a learner");
  assert.match(learner.doc.querySelector(".ask-sugg").textContent, /Where do I go next\?/);
});

test("AC-ASK-15: no page tells a reader that Ask is a draft or makes no network calls", () => {
  const files = fs.readdirSync(dir).filter((f) => /\.(html|js)$/.test(f));
  assert.ok(files.length > 40);
  for (const f of files) {
    const seen = f.endsWith(".js") ? read(f).replace(/\/\*[\s\S]*?\*\//g, "") : read(f);
    assert.doesNotMatch(seen, /no network calls|drafted repl|draft reply|class=\\?"ask-mock/i, f);
  }
});

test("AC-ASK-5: an answer links its source, and general knowledge is set apart in words", async () => {
  const src = (over) => ({ day: "week", lesson: "This learner's week", section: "What is due", url: SITE + "next/client-lead.html#requirements", ...over });
  const p = open("index.html", { answers: [answer({ sources: [src()], beyond: "Some teams alert at 80%." })] });
  const said = await p.ask("budget?");
  assert.equal(said.querySelector("a").getAttribute("href"), "../next/client-lead.html#requirements");
  assert.match(said.textContent, /^Spend is capped\.From: What is dueGeneral knowledge, not from the course:Some teams alert at 80%\.$/);
  const far = open("index.html", { answers: [answer({ answer: "", covered: false, beyond: "It splits.", sources: [src({ section: "", lesson: "Day 1", url: SITE + "next/w01d1.html" })] })] });
  assert.match((await far.ask("how?")).textContent, /^General knowledge, not from the course:It splits\.Closest in the course: Day 1$/);
});

test("AC-ASK-6: the assistant's words can't become markup, and only this site's pages are linked", async () => {
  const x = '<img src=x onerror=alert(1)>';
  const p = open("news.html", { answers: [answer({ answer: x + "\n\n- **" + x + "**\n- `" + x + "`\n\n```\n" + x + "\n```", beyond: x, nudge: { text: x, title: x, url: "javascript:alert(1)" },
    sources: [{ section: x, url: "https://evil.example/content/../x" }, { section: "Out", url: "https://evil.example/" }, { section: x, url: SITE + "next/news.html" }] })] });
  const said = await p.ask("?!");
  assert.equal(said.querySelectorAll("img").length, 0);
  assert.deepEqual(said.querySelectorAll("a").map((a) => a.getAttribute("href")), ["../next/news.html"]);
  assert.deepEqual([said.querySelectorAll("li").length, said.querySelectorAll("strong").length, said.querySelectorAll("pre").length], [2, 1, 1]);
});

test("AC-ASK-11: a sign-in that has ended says so and keeps the question", async () => {
  const p = open("news.html", { answers: [{ ok: false, error: "bad_passcode" }] });
  assert.match((await p.ask("What changed?")).textContent, /Sign in again/);
  assert.equal(p.input.value, "What changed?");
});

test("AC-ASK-7: a full conversation and a used-up day each say so, and stop there", async () => {
  const full = open("news.html", { answers: [{ ok: false, error: "cap_reached" }] });
  assert.match((await full.ask("one")).textContent, /reached its length/);
  assert.equal(full.session.m.size, 0, "a reload starts a fresh one");
  const day = open("news.html", { answers: [{ ok: false, error: "day_cap_reached" }] });
  assert.match((await day.ask("one")).textContent, /used today.s questions/);
  await day.ask("two");
  assert.equal(day.calls.length, 1);
});

test("AC-ASK-8: the files the assistant reads stay plain data, one assignment that needs no code to run", () => {
  const value = (file, name) => { const js = read(file), from = js.indexOf("=", js.search(new RegExp("window\\." + name + "\\s*="))) + 1, end = js.indexOf(";\n", from); return js.slice(from, end < 0 ? undefined : end).trim().replace(/;$/, ""); };
  for (const [file, name] of [["news-data.js", "NEWS"], ["client-lead-data.js", "CLIENT_LEAD"], ["ask-context.js", "ASK_CONTEXT"], ["open-weeks.js", "FDE_OPEN_WEEKS"]]) assert.doesNotThrow(() => JSON.parse(value(file, name)), file);
  // One group's own pages and weeks are read from here too, once they are listed (FDE_BATCHES, FDE_PAGE_VERSIONS).
  assert.doesNotMatch(read("open-weeks.js").replace(/\/\*[\s\S]*?\*\//g, "").split("window.FDE_LEAD_PAGE")[0], /=>|function|new /, "open-weeks.js lists its rules as data, before any code");
  const pages = JSON.parse(value("pages.js", "PAGES").replace(/([{,]\s*)(file|group|title|need|when|purpose):(?=\s*")/g, '$1"$2":'));
  assert.ok(pages.length > 30 && pages.every((p) => p.file && p.title && p.purpose));
});

test("AC-ASK-16: a suggestion about a chapter reads as a sentence, and one about a topic keeps its wording", () => {
  const first = (key, heading) => open(key + ".html", { context: { [key]: { kind: "day", page: "Day", delivers: [heading] } } }).doc.querySelector(".sugg").textContent;
  assert.equal(first("w01d1v2", "The week\u2019s tech, on one practice client"), "What is \u201cThe week\u2019s tech, on one practice client\u201d about?");
  assert.equal(first("w01d4", "caching"), "Explain caching with an example");
});

test("AC-ASK-17: the messages and suggestions scroll together, and the question box stays outside what scrolls", () => {
  const p = open("news.html");
  const body = p.doc.querySelector(".ask-body");
  assert.ok(body, "one scrolling middle");
  assert.ok(body.querySelector(".ask-log") && body.querySelector(".ask-sugg"));
  assert.equal(body.querySelector(".ask-form"), null);
  assert.equal(body.querySelector(".ask-log .ask-sugg"), null, "suggestions aren't read out as part of the conversation");
});
