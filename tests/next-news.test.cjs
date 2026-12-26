"use strict";
// AI news: the front page (next/news.html) and one story's page (next/news-story.html).
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { openPage, readRepo } = require("./support/page-model.cjs");
require("../next/news-rules.js");
require("../next/news-pics.js");
const N = globalThis.FDE_NEWS, P = globalThis.FDE_NEWS_PICS;

const box = {}; box.window = box;
vm.runInNewContext(readRepo("next/news-data.js"), box);
const STORED = JSON.parse(JSON.stringify(box.NEWS)), ALL = STORED.flatMap((w) => w.items);
const LEARNER = { name: "Avery Example", role: "learner" };
const at = (y, m, d) => new Date(y, m - 1, d, 10).getTime();
const NOW = at(2026, 12, 9);
const texts = (node) => (node.nodeType === 3 ? node.data : node.childNodes.map(texts).join(" "));
const words = (node) => texts(node).replace(/\s+/g, " ").trim();

const story = (id, more) => ({ id, section: "dev", badge: "fyi", published: "2026-01-06", headline: "Headline " + id, summary: "First. Second.", tags: [], dates: [],
  sources: [{ org: "Example Lab", title: "Notes", kind: "primary" }], superseded: null, flags: [], links: [], ...more });
const link = (w, d, more) => ({ id: `w${String(w).padStart(2, "0")}d${d}`, w, d, label: `W${w} D${d}`, t: "Topic " + w, strength: "context", why: "", ...more });
const week = (items, n = 1) => ({ week: "2026-W0" + n, from: `2026-01-0${n}`, to: "2026-01-11", items });
// The optional short lines, with made-up words.
const LINES = { head: "The old door closes", why: "Keys stop working.", act: "Order new keys.", pic: { kind: "swap", words: ["Old", "New"] },
  road: { from: "You", old: "Old door", now: "New door", to: ["Room"] },
  steps: [{ date: "2026-01-05", title: "Both open", say: "Both doors open.", shut: false, tag: "" }, { date: "2026-02-01", title: "Old one shut", say: "Only the new door opens.", shut: true, tag: "New fee" }] };

const SHARED = ["data.js", "pages.js", "shell.js", "ask.js", "news-rules.js", "news-pics.js", "news-ask.js"];
const data = (weeks) => (weeks ? { "news-data.js": "window.NEWS=" + JSON.stringify(weeks) } : {});
const front = ({ weeks, ...o } = {}) => openPage("next/news.html", { run: [...SHARED, "news-data.js", "news.js"], now: NOW, files: data(weeks), ...o });
const detail = (id, { weeks, ...o } = {}) => openPage("next/news-story.html", { run: [...SHARED, "news-data.js", "news-story.js"], now: NOW, hash: id ? "#" + id : "", files: data(weeks), ...o });
const storyIds = (page, q) => page.doc.querySelectorAll(q).map((a) => a.getAttribute("href").split("#")[1]);

/* ---------- rules ---------- */
test("days left: today, tomorrow, counted days, and passed dates say so instead of going negative", () => {
  assert.deepEqual(["2026-12-09", "2026-12-10", "2026-12-11", "2027-02-01", "2026-12-08", "2020-01-01"].map((d) => N.daysLeft(d, "2026-12-09")),
    ["Today", "Tomorrow", "2 days left", "54 days left", "This date has passed", "This date has passed"]);
  assert.equal(N.daysLeft("2027-03-15", "2027-03-13"), "2 days left", "a clock change does not cost a day");
  assert.equal(N.today(new Date(2026, 11, 9, 23, 59)), "2026-12-09", "the visitor's own calendar day");
});

test("the next date is the soonest one today or later, whatever order they are stored in", () => {
  const s = story("a", { dates: [{ date: "2027-01-09", label: "far" }, { date: "2026-12-09", label: "today" }, { date: "2026-12-01", label: "gone" }] });
  assert.equal(N.nextDate(s, "2026-12-09").label, "today");
  assert.equal(N.nextDate(s, "2027-01-10"), null);
  assert.equal(N.lastDate(s).label, "far");
});

test("order: what to act on, then the learner's week, then the newest; an undated story comes last", () => {
  const list = [story("old"), story("undated", { published: null }), story("mine", { links: [link(3, 1)] }), story("new", { published: "2026-01-09" }), story("plan", { badge: "plan" }), story("now", { badge: "act_now" })];
  assert.deepEqual(N.order(list, 3).map((s) => s.id), ["now", "plan", "mine", "new", "old", "undated"]);
  assert.deepEqual(N.order(list, 0).map((s) => s.id), ["now", "plan", "new", "old", "mine", "undated"]);
});

test("the lead is this week's first story to act on, and never one with a newer update", () => {
  assert.equal(N.lead([week([story("a"), story("b", { badge: "act_now", superseded: "a" }), story("c", { badge: "plan" })])]).id, "c");
  assert.equal(N.lead([]), null);
  assert.equal(N.lead(STORED).id, "2026-w49-dev-01");
});

test("coming up: only dates ahead, soonest first, one entry per date and label", () => {
  const d = (date, label) => ({ date, label });
  const list = N.upcoming([week([story("a", { dates: [d("2026-02-02", "Two"), d("2026-01-01", "Gone")] }), story("b", { dates: [d("2026-02-02", "Two"), d("2026-02-01", "One")] })])], "2026-01-10");
  assert.deepEqual(list.map((x) => [x.label, x.story.id]), [["One", "b"], ["Two", "a"]]);
  const real = N.upcoming(STORED, "2026-12-25").slice(0, 6);
  assert.deepEqual(real.map((x) => x.date), ["2027-01-01", "2027-01-01", "2027-01-11", "2027-01-15", "2027-01-18", "2027-01-22"]);
});

test("the front page fills with dates still ahead when this week has few pictures, and says so", () => {
  const dated = (id) => story(id, { dates: [{ date: "2026-03-0" + id.slice(1), label: id }] }), has = (s) => s.dates.length > 0;
  const thin = N.home([week([story("lead", { badge: "act_now" }), story("a"), dated("d1")], 2), week([dated("d3"), dated("d2")])], "2026-01-12", 0, has);
  assert.deepEqual([thin.title, thin.shown.map((s) => s.id)], ["More this week, and dates still ahead", ["d1", "d2", "d3", "a"]]);
  const full = N.home([week([story("lead", { badge: "act_now" }), ...[1, 2, 3, 4, 5, 6, 7].map((n) => dated("d" + n))], 2), week([dated("d9")])], "2026-01-12", 0, has);
  assert.deepEqual([full.title, full.shown.length, full.rest.length], ["More this week", 6, 7]);
});

test("the first sentence is cut only where one ends, on made-up traps and on all 58 stored summaries", () => {
  const cut = N.firstSentence;
  assert.equal(cut("Version 3.5 of the U.S. rule cost $2.4 million. Then more."), "Version 3.5 of the U.S. rule cost $2.4 million.");
  assert.equal(cut("Dr. A. Example of Example Inc. spoke on Jan. 5, e.g. about No. 4. Next."), "Dr. A. Example of Example Inc. spoke on Jan. 5, e.g. about No. 4.");
  assert.equal(cut('He said "stop." Then left.'), 'He said "stop."');
  assert.equal(cut("Is it real? Yes."), "Is it real?");
  assert.equal(cut("One ends. gpt-5.5 starts the next."), "One ends.");
  assert.equal(cut("No stop at all"), "No stop at all");
  assert.equal(cut(null), "");
  assert.equal(ALL.length, 58);
  for (const s of ALL) {
    const first = cut(s.summary);
    assert.ok(s.summary.startsWith(first) && first.length > 25, s.id + ": " + first);
    assert.match(first, /[.!?]["”)]?$/, s.id + " ends like a sentence");
    assert.doesNotMatch(first, /(\b(U\.S|e\.g|i\.e|vs|Inc|Dr|No)|\s[A-Z])\.$/, s.id + " stops on an abbreviation: " + first);
    const rest = s.summary.slice(first.length);
    assert.ok(rest === "" || /^\s+\S/.test(rest), s.id + " is cut inside a word or number");
    assert.ok(!/[a-z0-9)”"]\.\s+[A-Z][a-z]+ [a-z]/.test(first.slice(0, -1).replace(/\b(Inc|Dr|vs|No|Corp)\.\s/g, "")), s.id + " holds two sentences: " + first);
  }
});

test("only a safe https source becomes a link", () => {
  const s = "https:" + "//";
  assert.equal(N.safeUrl(s + "a.example/x?y=1&z=2"), s + "a.example/x?y=1&z=2");
  for (const bad of ["javascript:alert(1)", "http:" + "//a.example/", s + "user:pw@a.example/", "not a url", "", null, undefined]) assert.equal(N.safeUrl(bad), "", String(bad));
});

/* ---------- pictures ---------- */
const GOOD = { swap: ["A", "B"], send: ["A", "b", "C"], steps: ["One", "Two", "Three"], path: ["One", "Two"], route: [["A", "B"], ["C", "D"]], bars: [["A", 2, "2x"], ["B", 5, "", 1]], word: ["1M", "tokens"], date: ["Feb", "1", "Closes"] };
test("each picture kind draws its words", () => {
  for (const [kind, w] of Object.entries(GOOD)) {
    const svg = P.own(story("a", { lines: { pic: { kind, words: w } } }));
    assert.match(svg, /^<svg class="np np-own"/, kind);
    for (const t of w.flat().filter((x) => typeof x === "string" && x)) assert.ok(svg.includes(">" + t + "</text>"), kind + " draws " + t);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, kind);
  }
});

test("a missing, unknown or malformed picture falls back to the plain one and never throws", () => {
  const bad = [undefined, null, 7, "x", [], {}, { pic: null }, { pic: { kind: "swap" } }, { pic: { kind: "constructor", words: ["a", "b"] } }, { pic: { kind: "pie", words: ["a"] } },
    { pic: { kind: "swap", words: "ab" } }, { pic: { kind: "swap", words: ["a"] } }, { pic: { kind: "swap", words: ["a", 3] } }, { pic: { kind: "swap", words: ["a", " "] } }, { pic: { kind: "send", words: ["a", {}, "c"] } },
    { pic: { kind: "steps", words: ["1", "2", "3", "4", "5"] } }, { pic: { kind: "route", words: [["a", "b"], null] } }, { pic: { kind: "bars", words: [["a", 0], ["b", 0]] } }, { pic: { kind: "bars", words: [["a", NaN], ["b", 1]] } },
    { pic: { kind: "bars", words: [["a", 1, {}], ["b", 1]] } }, { pic: { kind: "word", words: [] } }, { pic: { kind: "date", words: ["Feb", 1, "x"] } }, { pic: { kind: "steps", words: ["far too many words to read in one small picture ".repeat(5), "b"] } }];
  for (const lines of bad) {
    const s = story("a", { lines });
    assert.equal(P.own(s), "", JSON.stringify(lines));
    assert.match(P.pic(s, "2026-01-01"), /np-plain[^>]*aria-label="Example Lab"/);
    assert.doesNotThrow(() => [N.lines(s), N.headline(s)]);
  }
  assert.match(P.pic(story("a", { dates: [{ date: "2026-01-03", label: "x" }] }), "2026-01-01"), /np-plain[\s\S]*>Jan<[\s\S]*>3<[\s\S]*>2 days left</);
  assert.match(P.pic(story("a", { sources: [] }), "2026-01-01"), />AI news</);
  for (const s of ALL) assert.doesNotMatch(P.pic(s, "2026-12-09"), /NaN|undefined|Infinity/, s.id);
});

test("the picture by date needs a whole road and 2 to 4 whole steps", () => {
  const road = (l) => N.lines(story("a", { lines: { ...LINES, ...l } })).road, s = LINES.steps;
  assert.ok(road({}));
  for (const l of [{ road: null }, { road: { ...LINES.road, to: [] } }, { road: { ...LINES.road, to: ["a", 2] } }, { road: { ...LINES.road, old: 5 } }, { steps: null }, { steps: [s[0]] }, { steps: [s[0], null] },
    { steps: [s[0], { ...s[1], date: "Feb 1" }] }, { steps: [s[0], { ...s[1], date: "2026-13-41" }] }, { steps: [s[0], { ...s[1], say: "" }] }, { steps: [s[0], s[0], s[0], s[0], s[0]] }]) assert.equal(road(l), null, JSON.stringify(l));
  assert.deepEqual(["2026-01-01", "2026-01-06", "2026-02-01", "2026-05-01"].map((now) => N.restStep(road({}).steps, now)), [0, 1, 1, 1]);
});

/* ---------- front page ---------- */
test("AC-NEWS-FRONT the front page shows the lead, six dates that open their stories, and six cards", async () => {
  const page = await front(), { doc } = page;
  assert.deepEqual(storyIds(page, "#nw-lead a"), ["2026-w49-dev-01"]);
  assert.equal(words(doc.querySelector("#nw-span")), "Brief of Nov 23 to 29");
  assert.deepEqual(doc.querySelectorAll("#nw-dates time").map(words), ["Dec 14", "Jan 1", "Jan 1", "Jan 11", "Jan 15", "Jan 18"]);
  for (const id of storyIds(page, "#nw-dates a")) assert.ok(ALL.some((s) => s.id === id), id);
  assert.equal(doc.querySelectorAll("#nw-list li").length, 6);
  assert.equal(doc.querySelectorAll("#nw-list .is-big").length, 2);
  assert.equal(words(doc.querySelector("#nw-lt")), "More this week, and dates still ahead");
  assert.ok(!words(doc.querySelector("main")).includes("Your week"), "a signed-out visitor has no week of their own");
  assert.deepEqual(page.requests, []);
});

test("Show all opens the rest of this week and moves focus there", async () => {
  const page = await front(), { doc } = page, more = doc.querySelector("#nw-more");
  assert.equal(words(more), "Show all 14 from this week");
  more.click();
  assert.equal(doc.querySelectorAll("#nw-list li").length, 14);
  assert.equal(more.hidden, true);
  assert.equal(doc.activeElement, doc.querySelector("#nw-list a"));
});

test("the filters cover all four briefs, mark what is chosen, and a second press goes back to All", async () => {
  const page = await front(), { doc } = page, press = (v) => doc.querySelector(`[data-pick="${v}"]`).click();
  const pressed = () => doc.querySelectorAll('[aria-pressed="true"]').map((b) => b.getAttribute("data-pick"));
  for (const section of ["dev", "practice", "compliance"]) {
    press(section);
    const want = ALL.filter((s) => s.section === section).map((s) => s.id).sort();
    if (!doc.querySelector("#nw-more").hidden) {
      assert.equal(doc.querySelectorAll("#nw-list li").length, 12);
      doc.querySelector("#nw-more").click();
    }
    assert.deepEqual(storyIds(page, "#nw-list a").sort(), want, section);
    assert.deepEqual(pressed(), [section]);
  }
  press("compliance");
  assert.deepEqual(pressed(), ["all"]);
  for (let w = 1; w <= 10; w++) {
    const n = ALL.filter((s) => s.links.some((l) => l.w === w)).length, b = doc.querySelector(`[data-pick="${w}"]`);
    assert.equal(words(b.querySelector(".nw-wc")), String(n));
    assert.equal(b.hasAttribute("disabled"), n === 0, "week " + w);
  }
  press("9");
  assert.match(words(doc.querySelector("#nw-lt")), /^Week 9, 16 stories from the last 4 briefs$/);
});

test("Your week shows for a learner whose progress is known here, and for nobody else", async () => {
  const days = {};
  for (let w = 1; w <= 2; w++) for (let d = 1; d <= 5; d++) days[`w0${w}d${d}`] = "done";
  const store = { "fde-d:v1": JSON.stringify({ days }) }, own = (page) => page.doc.querySelectorAll(".nw-wk.is-own").map((b) => b.getAttribute("data-pick"));
  assert.deepEqual(own(await front({ identity: LEARNER, stored: store })), ["3"]);
  assert.deepEqual(own(await front({ identity: LEARNER })), [], "nothing on record");
  assert.deepEqual(own(await front({ stored: store })), [], "signed out");
  for (const role of ["trainer", "admin", "owner", "qc"]) assert.deepEqual(own(await front({ identity: { name: "Avery Example", role }, stored: store })), [], role);
});

test("an old link to a story on the front page goes to that story's page, before anything draws", async () => {
  const page = await front({ hash: "#2026-w47-dev-03" });
  assert.match(page.window.location.href, /\/next\/news-story\.html#2026-w47-dev-03$/);
  assert.equal(page.doc.querySelectorAll("#nw-list li").length, 0);
  const later = await front();
  await later.goToHash("#2026-w46-dev-04");
  assert.match(later.window.location.href, /\/next\/news-story\.html#2026-w46-dev-04$/);
  const main = await front({ hash: "#main" });
  assert.match(main.window.location.href, /news\.html#main$/);
  assert.equal(main.doc.querySelectorAll("#nw-list li").length, 6);
});

test("the front page says so when every date has passed or the news is missing", async () => {
  assert.match(words((await front({ now: at(2040, 1, 1) })).doc.querySelector("#nw-dates")), /No dates ahead/);
  assert.match(words((await front({ weeks: [] })).doc.querySelector("main")), /The news didn.t load/);
});

/* ---------- one story ---------- */
test("AC-NEWS-STORY every stored story opens with its facts: sources, dates, lessons, flags and updates", async () => {
  let linked = 0, unlinked = 0;
  for (const s of ALL) {
    const { doc, requests } = await detail(s.id), text = words(doc.querySelector("main")), has = (t) => assert.ok(text.includes(t.replace(/\s+/g, " ").trim()), s.id + " shows " + t);
    assert.equal(doc.querySelectorAll("h1").length, 1);
    assert.equal(words(doc.querySelector("h1")), s.headline);
    has(s.summary); has("What happened " + N.firstSentence(s.summary));
    s.dates.forEach((k) => { has(N.full(k.date) + " " + k.label); });
    s.sources.forEach((x) => { has(x.org); has(x.title); });
    s.links.forEach((l) => { has(`Week ${l.w}, Day ${l.d}: ${l.t}`); has(l.why); });
    s.flags.forEach(has);
    if (s.superseded) has("There is a newer update: " + ALL.find((x) => x.id === s.superseded).headline);
    ALL.filter((x) => x.superseded === s.id).forEach((x, i) => has((i ? "" : "Updates an earlier story ") + x.headline));
    assert.doesNotMatch(text, /Why it matters|Do now|-\d+ days|undefined|null/, s.id);
    const out = doc.querySelectorAll("main a").filter((a) => /^\w+:/.test(a.getAttribute("href")));
    assert.deepEqual(out.map((a) => [a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")]), s.sources.filter((x) => x.url).map((x) => [new URL(x.url).href, "_blank", "noopener"]), s.id);
    linked += out.length; unlinked += s.sources.length - out.length;
    assert.ok(!doc.querySelectorAll("main a").some((a) => a.getAttribute("href") === "#"), s.id + " has a dead link");
    assert.equal(doc.querySelectorAll(".ns-next").length, 1);
    assert.deepEqual(requests, [], s.id);
  }
  assert.ok(linked >= 20 && unlinked >= 1, `sources with and without a link: ${linked}, ${unlinked}`);
});

test("Next walks through all 58 stories, newest brief first, and back to the start", () => {
  const seen = [];
  for (let id = N.lead(STORED).id; !seen.includes(id); id = N.next(STORED, id).id) seen.push(id);
  assert.equal(seen.length, 58);
  assert.equal(N.next([week([story("a")])], "a"), null);
});

test("a source with an unsafe address shows as words", async () => {
  const sources = [{ org: "A", title: "Bad", kind: "primary", url: "javascript:alert(1)" }, { org: "B", title: "Good", kind: "primary", url: "https:" + "//b.example/x" }];
  const { doc } = await detail("a", { weeks: [week([story("a", { sources })])] });
  assert.deepEqual(doc.querySelectorAll('main a[target="_blank"]').map(words), ["Good"]);
});

test("a dated story counts down, says today or tomorrow, and says when the date has passed", async () => {
  const say = async (m, d) => { const { doc } = await detail("2026-w49-dev-02", { now: at(2027, m, d) }); return [words(doc.querySelector(".ns-pic")), words(doc.querySelector(".ns-say"))]; };
  assert.match((await say(1, 20))[0], /2 days left/);
  assert.match((await say(1, 21))[0], /Tomorrow/);
  assert.match((await say(1, 22))[0], /Today/);
  const [pic, line] = await say(1, 23);
  assert.equal(pic, "Anthropic");
  assert.match(line, /^Jan 22: .*This date has passed\.$/);
});

test("an unknown or missing id says so and links back to all news", async () => {
  for (const id of ["2026-w01-dev-99", "", "%E0%A4%A", "<b>x"]) {
    const { doc, requests } = await detail(id);
    assert.equal(words(doc.querySelector("h1")), "We can’t find that story");
    assert.equal(doc.querySelector(".ns-back").getAttribute("href"), "news.html");
    assert.deepEqual(requests, []);
  }
});

test("another story's id in the address loads that story afresh; the skip link keeps this one", async () => {
  const page = await detail("2026-w49-dev-01");
  let loads = 0;
  page.window.location.reload = () => { loads++; };
  await page.goToHash("#main");
  assert.deepEqual([loads, page.window.location.hash], [0, "#2026-w49-dev-01"]);
  await page.goToHash("#2026-w49-dev-02");
  assert.equal(loads, 1);
});

test("with lines: the short words, why, do now, and a picture that follows the picked date", async () => {
  const weeks = [week([story("a", { lines: LINES }), story("b")])], page = await detail("a", { weeks, now: at(2026, 1, 10) }), { doc } = page;
  assert.equal(words(doc.querySelector("h1")), "The old door closes");
  const text = words(doc.querySelector(".ns-side"));
  assert.match(text, /^Why it matters Keys stop working\./);
  assert.match(text, /Do now Order new keys\./);
  assert.doesNotMatch(text, /What happened/);
  const steps = () => doc.querySelectorAll("[data-step]"), on = () => steps().findIndex((b) => b.getAttribute("aria-pressed") === "true"), say = () => words(doc.querySelector(".ns-say"));
  assert.deepEqual([on(), say()], [0, "Both doors open."], "it starts at the first date");
  await page.wait(5000);
  assert.deepEqual([on(), say()], [1, "Only the new door opens."], "and rests on the next one ahead");
  assert.match(words(doc.querySelector(".ns-pic")), /Closed from Feb 1/);
  steps()[0].click();
  assert.equal(on(), 0);
  await page.wait(5000);
  assert.equal(on(), 0, "a pick stays");
  steps()[0].focus();
  doc.querySelector(".ns-dates").dispatch("keydown", { key: "ArrowLeft", target: steps()[0], preventDefault() {} });
  assert.equal(on(), 1);
  assert.equal(doc.activeElement, steps()[1]);
  doc.querySelector(".ns-again").click();
  assert.equal(on(), 0, "play again starts over");
  await page.wait(5000);
  assert.equal(on(), 1);
});

test("lines that are partly broken lose only the broken part", async () => {
  const lines = { ...LINES, steps: [{}], why: 7 }, { doc } = await detail("a", { weeks: [week([story("a", { lines })])] });
  assert.equal(doc.querySelectorAll("[data-step]").length, 0);
  assert.ok(doc.querySelector(".ns-pic .np-own"));
  assert.match(words(doc.querySelector(".ns-side")), /^What happened First\. .*Do now Order new keys\./);
});

test("markup in any field of a story shows as words, on both pages and in Ask", async () => {
  const x = '"><img src=x onerror=alert(1)>\'&', d = "2026-12-20";
  const bad = story("a", { badge: "act_now", headline: x, summary: x + ". " + x, tags: [x], dates: [{ date: d, label: x }, { date: x, label: x }], sources: [{ org: x, title: x, kind: x, url: "https:" + '//a.example/"><img>' }], flags: [x], links: [link(1, 1, { label: x, t: x, why: x }), { ...link(1, 1), id: x, w: x, d: x }],
    lines: { head: x, why: x, act: x, pic: { kind: "word", words: [x] }, road: { from: x, old: x, now: x, to: [x, x] }, steps: [1, 2].map(() => ({ date: d, title: x, say: x, shut: true, tag: x })) } });
  const plain = { ...bad, id: "b", lines: undefined, superseded: "a" }, weeks = [week([bad, plain])];
  for (const page of [await front({ weeks }), await detail("a", { weeks }), await detail("b", { weeks })]) {
    page.window.FDE_ASK.open("What should I act on this week?");
    await page.wait(5000);
    assert.equal(page.doc.querySelectorAll("main img").length, 0);
    assert.doesNotMatch(words(page.doc.querySelector("main")), /undefined|NaN/);
    assert.equal(page.doc.querySelectorAll("[onerror]").length, 0);
    assert.doesNotMatch(page.window.FDE_ASK_HOOK("what should I act on"), /<img/);
  }
  for (const [kind, w] of Object.entries(GOOD)) {
    const swap = (v) => (Array.isArray(v) ? v.map(swap) : typeof v === "string" ? "<i>&" : v);
    assert.doesNotMatch(P.pic(story("a", { lines: { pic: { kind, words: swap(w) } } }), d), /<i>/, kind);
  }
});

/* ---------- Ask ---------- */
test("the Ask buttons open the panel with the question written and send nothing", async () => {
  const asked = async (page, q) => {
    page.doc.dispatch("click", { target: page.doc.querySelector(q), preventDefault() {} });
    await page.wait(5000);
    assert.equal(page.doc.querySelector("#ask-input").value, page.doc.querySelector(q).getAttribute("data-ask-draft"));
    assert.equal(page.doc.querySelectorAll(".ask-me").length, 0);
    assert.ok(!words(page.doc.querySelector(".ask-log")).includes(page.doc.querySelector(q).getAttribute("data-ask-draft")), "not asked");
    assert.deepEqual(page.requests, []);
  };
  await asked(await front({ identity: LEARNER }), "#nw-ask");
  await asked(await detail("2026-w49-dev-01", { identity: LEARNER }), ".ns-q");
});

test("a typed question is asked about this story, and only once it is sent", async () => {
  const page = await detail("2026-w49-dev-02", { identity: LEARNER }), { doc } = page, form = doc.querySelector(".ns-ask form"), field = form.querySelector("input");
  form.dispatch("submit", { preventDefault() {} });
  assert.equal(doc.querySelectorAll(".ask-me").length, 0, "an empty box asks nothing");
  field.value = "Is it on Bedrock too?";
  form.dispatch("submit", { preventDefault() {} });
  await page.wait(5000);
  const log = words(doc.querySelector(".ask-log"));
  assert.ok(log.includes("Is it on Bedrock too?"));
  assert.ok(log.includes(ALL.find((s) => s.id === "2026-w49-dev-02").headline), "the answer is about this story");
  assert.deepEqual(page.requests, []);
  assert.doesNotMatch(readRepo("next/news.html") + readRepo("next/news-story.html"), /name="fde-day"/, "the pages never use the paid tutor");
});

/* ---------- both pages ---------- */
test("a story's page is not in search or the page list, because without a story it has nothing to show", async () => {
  const page = await detail("2026-w49-dev-01");
  assert.ok(!page.window.PAGES.some((p) => p.file === "news-story.html"));
  assert.ok(page.window.PAGES.some((p) => p.file === "news.html"));
  assert.match(readRepo("next/news-story.html"), /<a href="news\.html" data-nav="news" aria-current="page">News<\/a>/, "News stays current");
});

test("both pages say what to do without JavaScript", () => {
  for (const f of ["news.html", "news-story.html"]) assert.match(readRepo("next/" + f), /<noscript><p>[^<]*needs JavaScript/, f);
});
