"use strict";
// AI news: the front page (next/news.html) and one story's page (next/news-story.html).
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const vm = require("node:vm");
const { openPage, readRepo } = require("./support/page-model.cjs");
const { inScript } = require("./support/text-of.cjs");
require("../next/news-rules.js");
require("../next/news-pics.js");
const N = globalThis.FDE_NEWS, P = globalThis.FDE_NEWS_PICS;

const box = {}; box.window = box;
vm.runInNewContext(readRepo("next/news-data.js"), box);
const STORED = JSON.parse(JSON.stringify(box.NEWS)), ALL = STORED.flatMap((w) => w.items);
const WRITTEN = ALL.filter((s) => "lines" in s), plainly = ({ lines, ...s }) => s;
// Each brief week records the day it was last read again against its sources, so a new brief needs no test edit.
const CHECKED = box.NEWS_CHECKED || {}, checkedFor = (s) => CHECKED[STORED.find((w) => w.items.includes(s)).week];
// A story's words either play through steps or stand still; news-story.js draws both, so the bar differs.
const claimsToPlay = (s) => Array.isArray(s.lines.steps) || s.lines.road != null;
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

// What the pages should show, worked out from the stored data without the page's own rules, so the tests hold as briefs are added.
const newestOf = (weeks) => weeks.reduce((a, b) => (b.from > a.from ? b : a));
const leadOf = (weeks) => {
  const open = newestOf(weeks).items.filter((s) => !s.superseded), badge = ["act_now", "plan", "fyi", "background"].find((b) => open.some((s) => s.badge === b));
  return open.filter((s) => s.badge === badge).reduce((a, b) => ((b.published || "") > (a.published || "") ? b : a));
};
const restOf = (weeks) => newestOf(weeks).items.filter((s) => s !== leadOf(weeks));
const datesAhead = (weeks, now) => [...new Set(weeks.flatMap((w) => w.items).flatMap((s) => s.dates).filter((k) => k.date >= now).map((k) => k.date + k.label))].map((x) => x.slice(0, 10)).sort();
const spoken = (date, now) => new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...((Date.parse(date) - Date.parse(now)) / 864e5 > 180 ? { year: "numeric" } : {}) });
const cardsOf = (weeks, now) => {
  const ahead = (s) => s.dates.some((k) => k.date >= now), rest = restOf(weeks), pictured = rest.filter((s) => s.lines || ahead(s)).length;
  const older = weeks.filter((w) => w !== newestOf(weeks)).flatMap((w) => w.items).filter(ahead).length;
  return { count: Math.min(6, rest.length + (pictured < 6 ? older : 0)), title: pictured < 6 && older ? "More this week, and dates still ahead" : "More this week" };
};
const ids = (list) => list.map((s) => s.id).sort();
// The stored briefs, and the same with a made-up newer brief on top: a thin one, and one long enough to need Show all.
const newer = (n) => [{ week: "2099-W02", from: "2099-01-05", to: "2099-01-11", items: Array.from({ length: n }, (_, i) => story("2099-w02-dev-0" + i, {
  published: "2099-01-0" + (5 + (i % 5)), badge: i === 2 ? "act_now" : "fyi", links: [link(9, 1)], ...(i % 2 ? { lines: LINES } : {}) })) }, ...STORED];
const FEEDS = { "stored briefs": STORED, "a thin new brief": newer(4), "a long new brief": newer(10) };

const SHARED = ["data.js", "pages.js", "shell.js", "ask.js", "news-rules.js", "news-pics.js", "news-ask.js"];
const data = (weeks) => (weeks ? { "news-data.js": "window.NEWS=" + inScript(weeks) } : {});
const front = ({ weeks, ...o } = {}) => openPage("next/news.html", { run: [...SHARED, "news-data.js", "news.js"], now: NOW, files: data(weeks), ...o });
const detail = (id, { weeks, ...o } = {}) => openPage("next/news-story.html", { run: [...SHARED, "news-data.js", "news-story.js"], now: NOW, hash: id ? "#" + id : "", files: data(weeks), ...o });
// The same page with its one Ask switch off (body[data-no-ask]), as it is once Ask can hold a real conversation there.
const asking = (id, { weeks, ...o } = {}) => detail(id, { ...o, files: { ...data(weeks), "news-story.html": readRepo("next/news-story.html").replace(" data-no-ask>", ">") } });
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
  for (const [name, weeks] of Object.entries(FEEDS)) assert.equal(N.lead(weeks).id, leadOf(weeks).id, name);
});

test("coming up: only dates ahead, soonest first, one entry per date and label", () => {
  const d = (date, label) => ({ date, label });
  const list = N.upcoming([week([story("a", { dates: [d("2026-02-02", "Two"), d("2026-01-01", "Gone")] }), story("b", { dates: [d("2026-02-02", "Two"), d("2026-02-01", "One")] })])], "2026-01-10");
  assert.deepEqual(list.map((x) => [x.label, x.story.id]), [["One", "b"], ["Two", "a"]]);
  assert.ok(datesAhead(STORED, "2026-12-25").length >= 6);
  assert.deepEqual(N.upcoming(STORED, "2026-12-25").map((x) => x.date), datesAhead(STORED, "2026-12-25"));
});

test("the front page fills with dates still ahead when this week has few pictures, and says so", () => {
  const dated = (id) => story(id, { dates: [{ date: "2026-03-0" + id.slice(1), label: id }] }), has = (s) => s.dates.length > 0;
  const thin = N.home([week([story("lead", { badge: "act_now" }), story("a"), dated("d1")], 2), week([dated("d3"), dated("d2")])], "2026-01-12", 0, has);
  assert.deepEqual([thin.title, thin.shown.map((s) => s.id)], ["More this week, and dates still ahead", ["d1", "d2", "d3", "a"]]);
  const full = N.home([week([story("lead", { badge: "act_now" }), ...[1, 2, 3, 4, 5, 6, 7].map((n) => dated("d" + n))], 2), week([dated("d9")])], "2026-01-12", 0, has);
  assert.deepEqual([full.title, full.shown.length, full.rest.length], ["More this week", 6, 7]);
});

test("the first sentence is cut only where one ends, on made-up traps and on every stored summary", () => {
  const cut = N.firstSentence;
  assert.equal(cut("Version 3.5 of the U.S. rule cost $2.4 million. Then more."), "Version 3.5 of the U.S. rule cost $2.4 million.");
  assert.equal(cut("Dr. A. Example of Example Inc. spoke on Jan. 5, e.g. about No. 4. Next."), "Dr. A. Example of Example Inc. spoke on Jan. 5, e.g. about No. 4.");
  assert.equal(cut('He said "stop." Then left.'), 'He said "stop."');
  assert.equal(cut("Is it real? Yes."), "Is it real?");
  assert.equal(cut("One ends. gpt-5.5 starts the next."), "One ends.");
  assert.equal(cut("No stop at all"), "No stop at all");
  assert.equal(cut(null), "");
  assert.equal(ALL.length, readRepo("next/news-data.js").match(/"id":"\d{4}-w\d\d-[a-z]+-\d+"/g).length, "every story in the file is read");
  assert.ok(ALL.length >= 58, "the first four briefs are still here");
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
const GOOD = { swap: ["A", "B"], send: ["A", "b", "C"], steps: ["One", "Two", "Three"], path: ["One", "Two"], route: [["A", "B"], ["C", "D"]], bars: [["A", 2, "2x"], ["B", 5, "5x", true]], word: ["1M", "tokens"], date: ["Feb", "1", "Closes"] };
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
    { pic: { kind: "steps", words: ["1", "2", "3", "4", "5"] } }, { pic: { kind: "route", words: [["a", "b"], null] } }, { pic: { kind: "bars", words: [["a", 0, "0"], ["b", 0, "0"]] } }, { pic: { kind: "bars", words: [["a", NaN, "1"], ["b", 1, "1"]] } }, { pic: { kind: "bars", words: [["a", "1", "1"], ["b", 1, "1"]] } },
    { pic: { kind: "bars", words: [["a", 1, {}], ["b", 1, "1"]] } }, { pic: { kind: "bars", words: [["a", 1, "1"], ["b", 1]] } }, { pic: { kind: "bars", words: [["a", 1, " "], ["b", 1, "1"]] } }, { pic: { kind: "bars", words: [["a", 1, "1", "yes"], ["b", 1, "1"]] } }, { pic: { kind: "word", words: [] } }, { pic: { kind: "date", words: ["Feb", 1, "x"] } }, { pic: { kind: "steps", words: ["far too many words to read in one small picture ".repeat(5), "b"] } }];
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

test("words are never drawn wider than their box, and words that can't fit leave the plain picture", () => {
  // How wide these letters really are at this weight, as a share of the size (measured in Chromium).
  const REAL = { W: 0.96, M: 0.86, G: 0.72, "日": 1, "Ж": 1 };
  for (const word of ["WWWW", "MWMWMWM", "GGGGGGGGG", "日日日日日日日", "ЖЖЖЖЖЖЖ"]) {
    const svg = P.own(story("a", { lines: { pic: { kind: "send", words: [word, "x", word] } } })), drawn = [...svg.matchAll(/font-size="([\d.]+)"[^>]*>([^<]+)</g)].filter((m) => m[2] === word);
    assert.equal(drawn.length, 2, word);
    for (const [, size] of drawn) assert.ok(size * [...word].reduce((n, c) => n + REAL[c], 0) <= 86, `${word} at ${size} leaves its box`);
  }
  for (const word of ["W".repeat(12), "日".repeat(20)]) assert.match(P.pic(story("a", { lines: { pic: { kind: "send", words: [word, "x", "y"] } } }), "2026-01-01"), /np-plain/, word);
});

test("the picture by date needs a whole road and 2 to 4 whole steps", () => {
  const road = (l) => N.lines(story("a", { lines: { ...LINES, ...l } })).road, s = LINES.steps;
  assert.ok(road({}));
  for (const l of [{ road: null }, { road: { ...LINES.road, to: [] } }, { road: { ...LINES.road, to: ["a", 2] } }, { road: { ...LINES.road, old: 5 } }, { steps: null }, { steps: [s[0]] }, { steps: [s[0], null] },
    { steps: [s[0], { ...s[1], date: "Feb 1" }] }, { steps: [s[0], { ...s[1], date: "2026-13-41" }] }, { steps: [s[0], { ...s[1], say: "" }] }, { steps: ["01", "02", "03", "04", "05"].map((d) => ({ ...s[0], date: "2026-01-" + d })) },
    { steps: [s[0], { ...s[1], date: "2026-02-30" }] }, { steps: [s[1], { ...s[0], shut: true }] }, { steps: [s[0], { ...s[1], date: s[0].date }] }, { steps: [s[0], s[1], { ...s[1], date: "2026-03-01", shut: false }] }, { steps: [s[0], { ...s[1], shut: "yes" }] }]) assert.equal(road(l), null, JSON.stringify(l));
  assert.deepEqual(["2026-01-01", "2026-01-06", "2026-02-01", "2026-05-01"].map((now) => N.restStep(road({}).steps, now)), [0, 1, 1, 1]);
});

/* ---------- front page ---------- */
test("AC-NEWS-FRONT the front page shows the lead, six dates that open their stories, and up to six cards", async () => {
  for (const [name, weeks] of Object.entries(FEEDS)) {
    const page = await front({ weeks }), { doc } = page, want = cardsOf(weeks, "2026-12-09"), all = weeks.flatMap((w) => w.items), { from, to } = newestOf(weeks);
    assert.deepEqual(storyIds(page, "#nw-lead a"), [leadOf(weeks).id], name);
    assert.equal(words(doc.querySelector("#nw-span")), `Brief of ${spoken(from, from)} to ${from.slice(0, 7) === to.slice(0, 7) ? +to.slice(8) : spoken(to, to)}`, name);
    assert.deepEqual(doc.querySelectorAll("#nw-dates time").map(words), datesAhead(weeks, "2026-12-09").slice(0, 6).map((d) => spoken(d, "2026-12-09")), name);
    assert.equal(doc.querySelectorAll("#nw-dates time").length, 6, name);
    for (const id of storyIds(page, "#nw-dates a")) assert.ok(all.some((s) => s.id === id), id);
    const cards = doc.querySelectorAll("#nw-list li"), shown = storyIds(page, "#nw-list a").map((id) => all.find((s) => s.id === id));
    assert.deepEqual([cards.length, new Set(shown).size, words(doc.querySelector("#nw-lt"))], [want.count, want.count, want.title], name);
    assert.equal(doc.querySelectorAll("#nw-list .is-big").length, 2);
    assert.deepEqual(cards.map((c) => c.querySelectorAll(".np-own").length), shown.map((s) => (s.lines ? 1 : 0)), name + ": each card keeps its small still picture");
    assert.ok(cards.every((c) => c.querySelectorAll(".np").length === 1), name);
    assert.equal(doc.querySelectorAll("main .nr, main .is-playing").length, 0);
    assert.ok(!words(doc.querySelector("main")).includes("Your week"), "a signed-out visitor has no week of their own");
    assert.deepEqual(page.requests, []);
  }
});

test("Show all opens the whole rest of this week and moves focus there", async () => {
  let pressed = 0;
  for (const [name, weeks] of Object.entries(FEEDS)) {
    const page = await front({ weeks }), { doc } = page, more = doc.querySelector("#nw-more"), rest = ids(restOf(weeks)), before = storyIds(page, "#nw-list a");
    assert.equal(more.hidden, rest.every((id) => before.includes(id)), name + ": the button is there while a story of this week isn't");
    if (more.hidden) continue;
    assert.equal(words(more), `Show all ${rest.length} from this week`);
    more.click();
    pressed++;
    assert.deepEqual(storyIds(page, "#nw-list a").sort(), rest, name);
    assert.equal(more.hidden, true);
    assert.equal(doc.activeElement, doc.querySelector("#nw-list a"));
  }
  assert.ok(pressed >= 1, "the long made-up brief always needs the button");
});

test("the filters cover every brief, mark what is chosen, and a second press goes back to All", async () => {
  for (const [name, weeks] of Object.entries(FEEDS)) {
    const page = await front({ weeks }), { doc } = page, press = (v) => doc.querySelector(`[data-pick="${v}"]`).click(), all = weeks.flatMap((w) => w.items);
    const pressed = () => doc.querySelectorAll('[aria-pressed="true"]').map((b) => b.getAttribute("data-pick"));
    for (const section of ["dev", "practice", "compliance"]) {
      press(section);
      const want = ids(all.filter((s) => s.section === section)), more = doc.querySelector("#nw-more");
      assert.equal(doc.querySelectorAll("#nw-list li").length, Math.min(12, want.length), name);
      assert.equal(more.hidden, want.length <= 12, name);
      if (!more.hidden) more.click();
      assert.deepEqual(storyIds(page, "#nw-list a").sort(), want, section);
      assert.deepEqual(pressed(), [section]);
    }
    press("compliance");
    assert.deepEqual(pressed(), ["all"]);
    const touching = (w) => all.filter((s) => s.links.some((l) => l.w === w)).length;
    for (let w = 1; w <= 10; w++) {
      const b = doc.querySelector(`[data-pick="${w}"]`);
      assert.equal(words(b.querySelector(".nw-wc")), String(touching(w)));
      assert.equal(b.hasAttribute("disabled"), touching(w) === 0, "week " + w);
    }
    press("9");
    assert.ok(touching(9) >= 2);
    assert.equal(words(doc.querySelector("#nw-lt")), `Week 9, ${touching(9)} stories from the last ${weeks.length} briefs`);
  }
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
  assert.equal(main.doc.querySelectorAll("#nw-list li").length, cardsOf(STORED, "2026-12-09").count);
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
    assert.equal(words(doc.querySelector("h1")), s.lines ? s.lines.head : s.headline);
    has(s.headline); has(s.summary);
    if (s.lines) { has("Why it matters " + s.lines.why); has("Do now " + s.lines.act); assert.doesNotMatch(text, /What happened/, s.id); } else has("What happened " + N.firstSentence(s.summary));
    s.dates.forEach((k) => { has(N.full(k.date) + " " + k.label); });
    s.sources.forEach((x) => { has(x.org); has(x.title); });
    s.links.forEach((l) => { has(`Week ${l.w}, Day ${l.d}: ${l.t}`); has(l.why); });
    s.flags.forEach(has);
    if (s.superseded) has("There is a newer update: " + N.headline(ALL.find((x) => x.id === s.superseded)));
    const earlier = ALL.filter((x) => x.superseded === s.id).map((x) => N.headline(x).replace(/\s+/g, " ").trim());
    earlier.forEach(has);
    assert.equal(text.includes("Updates an earlier story"), earlier.length > 0, s.id);
    if (earlier.length) assert.ok(earlier.some((x) => text.includes("Updates an earlier story " + x)), s.id);
    if (!s.lines) assert.doesNotMatch(text, /Why it matters|Do now/, s.id);
    assert.doesNotMatch(text, /-\d+ days|undefined|null/, s.id);
    const out = doc.querySelectorAll("main a").filter((a) => /^\w+:/.test(a.getAttribute("href")));
    assert.deepEqual(out.map((a) => [a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")]), s.sources.filter((x) => x.url).map((x) => [new URL(x.url).href, "_blank", "noopener"]), s.id);
    linked += out.length; unlinked += s.sources.length - out.length;
    assert.ok(!doc.querySelectorAll("main a").some((a) => a.getAttribute("href") === "#"), s.id + " has a dead link");
    assert.equal(doc.querySelectorAll(".ns-next").length, 1);
    assert.deepEqual(requests, [], s.id);
  }
  assert.ok(linked >= 20, "sources with a link: " + linked);
  assert.equal(unlinked, 0, "every source of every story opens, so a reader can check it");
});

test("AC-NEWS-CURRENT a story names the lesson it links to by the lesson's own title, and a date that has gone by is marked so", () => {
  const { WEEKS } = (() => { const window = {}; new Function("window", readRepo("next/data.js"))(window); return window; })();
  const title = (l) => WEEKS.find((w) => w.w === l.w).days[l.d - 1].t;
  for (const w of STORED) assert.ok(N.isDate(CHECKED[w.week]), w.week + " does not record the day it was read again against its sources");
  for (const s of ALL) {
    for (const l of s.links) assert.deepEqual([l.t, l.id], [title(l), `w${String(l.w).padStart(2, "0")}d${l.d}`], s.id);
    for (const d of s.dates) assert.equal(d.passed, d.date <= checkedFor(s), s.id + " " + d.date + ", checked on " + checkedFor(s));
  }
});

test("Next visits every story exactly once, one brief at a time from the newest, and comes back to the start", () => {
  for (const [name, weeks] of Object.entries(FEEDS)) {
    const seen = [], start = leadOf(weeks).id;
    let id = start;
    do { seen.push(id); id = N.next(weeks, id).id; } while (id !== start && seen.length <= 1e4);
    assert.deepEqual(seen.slice().sort(), ids(weeks.flatMap((w) => w.items)), name);
    const briefs = seen.map((x) => weeks.find((w) => w.items.some((s) => s.id === x)).from).filter((f, i, list) => f !== list[i - 1]);
    if (briefs.length > weeks.length) assert.equal(briefs.pop(), briefs[0], name + ": it may start partway through the newest brief");
    assert.deepEqual(briefs, weeks.map((w) => w.from).sort().reverse(), name);
  }
  assert.equal(N.next([week([story("a")])], "a"), null);
});

test("a source with an unsafe address shows as words", async () => {
  const sources = [{ org: "A", title: "Bad", kind: "primary", url: "javascript:alert(1)" }, { org: "B", title: "Good", kind: "primary", url: "https:" + "//b.example/x" }];
  const { doc } = await detail("a", { weeks: [week([story("a", { sources })])] });
  assert.deepEqual(doc.querySelectorAll('main a[target="_blank"]').map(words), ["Good"]);
});

test("a dated story counts down, says today or tomorrow, and says when the date has passed", async () => {
  const say = async (m, d) => { const { doc } = await detail("2026-w49-dev-02", { now: at(2027, m, d), weeks: [week([plainly(ALL.find((s) => s.id === "2026-w49-dev-02"))])] }); return [words(doc.querySelector(".ns-pic")), words(doc.querySelector(".ns-say"))]; };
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
  const x = '"><img src=x onerror=alert(1)>\'&', small = '"><img>&', d = "2026-12-20";
  const bad = story("a", { badge: "act_now", headline: x, summary: x + ". " + x, tags: [x], dates: [{ date: d, label: x }, { date: x, label: x }], sources: [{ org: x, title: x, kind: x, url: "https:" + '//a.example/"><img>' }], flags: [x], links: [link(1, 1, { label: x, t: x, why: x }), { ...link(1, 1), id: x, w: x, d: x }],
    lines: { head: x, why: x, act: x, pic: { kind: "word", words: [x] }, road: { from: small, old: small, now: small, to: [small, small] }, steps: [d, "2026-12-21"].map((date) => ({ date, title: x, say: x, shut: true, tag: small })) } });
  const plain = { ...bad, id: "b", lines: undefined, superseded: "a" }, weeks = [week([bad, plain])];
  for (const page of [await front({ weeks }), await asking("a", { weeks }), await asking("b", { weeks })]) {
    page.window.FDE_ASK.open("What should I act on this week?");
    await page.wait(5000);
    assert.equal(page.doc.querySelectorAll("main img").length, 0);
    assert.doesNotMatch(words(page.doc.querySelector("main")), /undefined|NaN/);
    assert.equal(page.doc.querySelectorAll("[onerror]").length, 0);
    if (page.doc.querySelector("h1").classList.contains("is-short")) assert.equal(page.doc.querySelectorAll(".ns-pic .nr").length, 2, "the road is drawn, with the markup in it");
    assert.doesNotMatch(page.window.FDE_ASK_HOOK("what should I act on"), /<img/);
  }
  for (const [kind, w] of Object.entries(GOOD)) {
    const swap = (v) => (Array.isArray(v) ? v.map(swap) : typeof v === "string" ? "<i>&" : v);
    assert.doesNotMatch(P.pic(story("a", { lines: { pic: { kind, words: swap(w) } } }), d), /<i>/, kind);
  }
});

/* ---------- short lines and pictures that play ---------- */
// One made-up story per kind: words only, as a writer of stories would add them.
const two = (more = [{}, {}]) => more.map((m, i) => ({ title: "Press " + (i + 1), say: "Sentence " + (i + 1) + ".", ...m }));
const PLAYS = {
  send: { pic: { kind: "send", words: ["Server", "skill", "Model"], gate: "Front door" }, steps: two([{}, { what: "answer", back: true }]) },
  steps: { pic: { kind: "steps", words: ["Review", "Fix", "Approve"], thing: "Change" }, steps: two([{}, {}, {}]) },
  path: { pic: { kind: "path", words: ["One", "Two", "Three", "Four"], thing: "Agent" }, steps: two([{}, {}, {}, {}]) },
  route: { pic: { kind: "route", words: [["Agent", "Yours"], ["Agent", "Theirs"]], thing: "Test" }, steps: two([{}, { shut: true, tag: "Ask first" }]) },
  bars: { pic: { kind: "bars", words: [["Old", 4, "4%"], ["New", 9, "9%"]] }, steps: two([{}, {}, { tag: "5 points" }]) },
  word: { pic: { kind: "word", words: ["82", "skills", "15", "commands"] }, steps: two() },
};
const playing = (lines, o) => detail("a", { weeks: [week([story("a", { lines }), story("b")])], ...o });
const pressed = (doc) => doc.querySelectorAll("[data-step]").findIndex((b) => b.getAttribute("aria-pressed") === "true");
const say = (doc) => words(doc.querySelector(".ns-say"));

test("AC-STORY-LINES the 15 stories of 2026-W49 have lines the page can play, and nothing else in them changed", () => {
  assert.equal(WRITTEN.filter((s) => s.id.startsWith("2026-w49-")).length, 15);
  const source = readRepo("next/news-data.js"), from = source.indexOf('{"week":"2026-W49"');
  let text = source.slice(from, source.indexOf(',{"week":"2026-W48"', from));
  for (const s of STORED.find((w) => w.week === "2026-W49").items) text = text.replace(',"lines":' + JSON.stringify(s.lines), () => "");
  // The short label "Coming up" shows is the page's own wording, beside the saved label.
  text = text.replace(/"short":"[^"]*",/g, "");
  // A later brief may mark one of these as updated; that is the one saved field that is allowed to change.
  text = text.replace(/"superseded":"(?!2026-w4\d-)\d{4}-w\d\d-[a-z]+-\d+"/g, '"superseded":null');
  assert.equal(crypto.createHash("sha256").update(text).digest("hex"), "7916271de6f9ff6a5e05eacc7b6639569a1a8105df98f3e8720659ea4f03519d", "the saved facts of 2026-W49 are as they were rechecked on " + CHECKED["2026-W49"]);
});

test("AC-NEWS-SOON: every date still ahead has a short label, so Coming up stays on one line", () => {
  for (const s of STORED.flatMap((w) => w.items)) for (const d of s.dates || []) {
    if (d.passed) continue;
    assert.ok(d.short && d.short.length <= 40, s.id + " " + d.date + ": " + d.short);
  }
});

// What a bar's shown words come to: "9%", "about 2,000", "about 4x" of the other bar, "about a week". Months with no number is at least two.
const HOURS = { minute: 1 / 60, hour: 1, day: 24, week: 168, month: 730.5, year: 8766 };
const amount = (shown) => {
  const n = /(\d[\d,]*(?:\.\d+)?)\s*([kM])?/.exec(shown), time = /\b(minute|hour|day|week|month|year)(s?)\b/.exec(shown);
  const count = n && Number(n[1].replace(/,/g, "")) * ({ k: 1e3, M: 1e6 }[n[2]] || 1);
  if (time) return { value: (count ?? (time[2] ? 2 : 1)) * HOURS[time[1]], unit: "time" };
  return n && { value: count, unit: /\d\s*%/.test(shown) ? "%" : /\d\s*(x|times)\b/.test(shown) ? "x" : "" };
};
const barsAgree = ([a, b]) => {
  const x = amount(a[2]), y = amount(b[2]);
  if (!x || !y || (x.unit !== y.unit && x.unit !== "x" && y.unit !== "x")) return false;
  const shown = x.unit === y.unit ? x.value / y.value : x.unit === "x" ? x.value : 1 / y.value;
  return Math.abs(a[1] / b[1] / shown - 1) < 0.05;
};
function problems(s) {
  const l = N.lines(s), raw = s.lines, found = ["head", "why", "act"].filter((k) => !l[k]).map((k) => k + " is missing or isn't words");
  if (!P.own(s)) found.push("the card's picture falls back to the plain one");
  if (/[—<>]|\b(it.s not|isn.t just)\b/i.test(JSON.stringify(raw))) found.push("the words aren't plain");
  // Checked whichever way the picture goes: a still bar chart's lengths lie as loudly as a playing one's.
  if (raw.pic && raw.pic.kind === "bars" && !barsAgree(raw.pic.words)) found.push("the bars' lengths do not match the numbers shown beside them");
  // A swap or a date stands still by design, and so does any kind with no steps written for it.
  if (!claimsToPlay(s)) return found;
  const play = P.play(s);
  if (!play) return [...found, "the picture doesn't play; check the kind, its words and its steps (news-rules.js, news-pics.js)"];
  if (play.dated !== (raw.road != null)) found.push("the road is broken");
  if (play.steps.length !== raw.steps.length) found.push("a step is lost");
  if (!play.steps.every((x) => /^\S.*[.]$/.test(x.say))) found.push("a step's sentence isn't one");
  return found;
}
test("AC-STORY-LINES every story with lines passes the page's own rules, so a wrong shape fails here first", () => {
  for (const s of WRITTEN) assert.deepEqual(problems(s), [], s.id);
});

// Wrong but plausible, as a program that writes stories daily might get it. Each is one change to a story that is fine.
const WRONG = {
  "shut isn't true or false": ["route", (l) => { l.steps[1].shut = "true"; }],
  "back isn't true or false": ["send", (l) => { l.steps[1].back = 1; }],
  "stay isn't true or false": ["send", (l) => { l.steps[1].stay = "no"; }],
  "a stop with no reason": ["route", (l) => { delete l.steps[1].tag; }],
  "a third bars step with no tag": ["bars", (l) => { delete l.steps[2].tag; }],
  "a bar with no shown words": ["bars", (l) => { l.pic.words[1].length = 2; }],
  "a bar whose open isn't true or false": ["bars", (l) => { l.steps.length = 2; l.pic.words[1][3] = "yes"; }],
  "a date that doesn't exist": ["road", (l) => { l.steps[1].date = "2026-02-30"; }],
  "road steps out of order": ["road", (l) => { l.steps[0].date = "2026-03-01"; }],
  "two road steps on one date": ["road", (l) => { l.steps[0].date = l.steps[1].date; }],
  "an old way that reopens": ["road", (l) => { l.steps.push({ date: "2026-03-01", title: "Open again", say: "Both open." }); }],
};
test("AC-STORY-LINES each wrong shape a writer could send is caught by the check above, and the page falls back whole", async () => {
  const of = (kind) => story("a", { lines: { ...structuredClone(LINES), ...(kind === "road" ? {} : { road: undefined, ...structuredClone(PLAYS[kind]) }) } });
  for (const kind of [...Object.keys(PLAYS), "road"]) { const s = of(kind); if (kind !== "road") delete s.lines.road; assert.deepEqual(problems(s), [], kind + " is fine before the change"); }
  for (const [name, [kind, spoil]] of Object.entries(WRONG)) {
    const s = of(kind);
    if (kind !== "road") delete s.lines.road;
    spoil(s.lines);
    assert.notDeepEqual(problems(s), [], name);
    const { doc, wait } = await detail("a", { weeks: [week([s, story("b")])] });
    await wait(20000);
    assert.equal(doc.querySelectorAll("[data-step], .nr").length, 0, name + ": nothing half drawn");
    assert.equal(doc.querySelectorAll(".ns-pic svg").length, 1, name);
  }
});

test("AC-STORY-LINES bars whose lengths contradict their shown numbers are caught", () => {
  const bars = (a, b) => story("a", { lines: { head: "a", why: "b", act: "c", pic: { kind: "bars", words: [["Old", ...a], ["New", ...b]] }, steps: two() } });
  for (const [a, b] of [[[77.3, "77.3%"], [68.5, "68.5%"]], [[1, "1x"], [2, "about 2x"]], [[1, "about 2,000"], [4, "about 4x"]], [[1, "about a week"], [8.7, "months", true]], [[5, "17.5k"], [1, "3,500"]]]) assert.deepEqual(problems(bars(a, b)), [], a[1] + " and " + b[1]);
  for (const [a, b] of [[[90, "77.3%"], [68.5, "68.5%"]], [[1, "68%"], [2, "77%"]], [[1, "1x"], [3, "about 2x"]], [[1, "about 2,000"], [2, "about 4x"]], [[1, "about a week"], [5, "months", true]], [[1, "20%"], [2, "2 days"]], [[1, "some"], [2, "more"]]]) assert.equal(problems(bars(a, b)).length, 1, a[1] + " and " + b[1]);
});

// The name says every word that is drawn, and leaves the sentence to the line under the picture.
function namesWhatItDraws(svg, sentence, why) {
  const bare = (x) => x.toLowerCase().split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "")).filter(Boolean), name = svg.getAttribute("aria-label"), said = bare(name);
  assert.deepEqual(bare(words(svg)).filter((w) => !said.includes(w)), [], why + ": drawn but not named in: " + name);
  assert.ok(!name.includes(sentence), why + ": the sentence is read twice");
}
test("AC-STORY-PLAY every stored picture that has steps plays through them once, a sentence each, then rests", async () => {
  for (const s of WRITTEN.filter(claimsToPlay)) {
    const { doc, wait } = await detail(s.id, { now: at(2026, 12, 26) }), steps = P.play(s).steps, ahead = steps.findIndex((x) => "road" in s.lines && x.date >= "2026-12-26"), rest = ahead < 0 ? steps.length - 1 : ahead, again = doc.querySelector(".ns-again");
    assert.equal(doc.querySelectorAll("[data-step]").length, steps.length > 1 ? steps.length : 0, s.id);
    if (steps.length === 1) { assert.deepEqual([say(doc), again], [steps[0].say, null], s.id); continue; }
    for (let i = 0; i <= rest; i++) {
      assert.deepEqual([pressed(doc), say(doc)], [i, steps[i].say], s.id);
      assert.deepEqual(doc.querySelectorAll(".ns-pic svg").map((v) => [v.getAttribute("class"), v.getAttribute("role")]), ["is-wide", "is-tall"].map((c) => ["nr " + c, "img"]));
      doc.querySelectorAll(".ns-pic svg").forEach((v) => namesWhatItDraws(v, steps[i].say, s.id));
      assert.equal(again.getAttribute("aria-label"), i < rest ? "Stop" : "Play again", s.id);
      const live = () => doc.querySelector(".ns-say").getAttribute("aria-live");
      assert.equal(live(), i < rest ? "off" : "polite", "read out once it has stopped");
      if (i === rest) break;
      await wait(3500);
      assert.deepEqual([live(), say(doc)], [i + 1 === rest ? "polite" : "off", steps[i].say], s.id + ": it listens before the last sentence arrives, so that one is read out");
      await wait(100);
    }
    await wait(20000);
    assert.equal(pressed(doc), rest, s.id + " plays once");
  }
});

test("AC-STORY-PLAY a stored picture with no steps written for it stands still, with nothing to press", async () => {
  const still = WRITTEN.filter((s) => !claimsToPlay(s));
  assert.ok(still.length > 0, "no stored story stands still, so this test checks nothing");
  for (const s of still) {
    const { doc, wait } = await detail(s.id, { now: at(2026, 12, 26) });
    await wait(20000);
    assert.equal(doc.querySelectorAll("[data-step]").length, 0, s.id + ": nothing to press");
    assert.equal(doc.querySelectorAll(".ns-pic .np-own").length, 1, s.id + ": its own picture, not the plain one");
    assert.equal(doc.querySelectorAll(".ns-pic .nr").length, 0, s.id + ": no step picture is half drawn");
    // With no steps to narrate, the line under the picture carries the story's own next date, or nothing.
    const k = N.nextDate(s, "2026-12-26") || N.lastDate(s);
    assert.equal(say(doc), k ? `${N.soon(k.date, "2026-12-26")}: ${k.label}. ${N.daysLeft(k.date, "2026-12-26")}.` : "", s.id);
    assert.equal(doc.querySelectorAll(".ns-again").length, 1, s.id + ": it can be played again");
  }
});

test("AC-STORY-PLAY each kind plays from words alone, and each press shows that step", async () => {
  for (const [kind, lines] of Object.entries(PLAYS)) {
    const { doc, wait } = await playing(lines), buttons = doc.querySelectorAll("[data-step]"), seen = new Set();
    assert.deepEqual(buttons.map(words), lines.steps.map((s) => s.title), kind);
    await wait(20000);
    const drawn = words(doc.querySelector(".ns-pic"));
    for (const t of [lines.pic.words, lines.pic.thing, lines.pic.gate, lines.steps.map((s) => s.tag)].flat(3).filter((x) => typeof x === "string" && !(kind === "send" && x === "skill"))) assert.ok(drawn.includes(t), `${kind}: the last step is complete, with ${t}`);
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].click();
      assert.deepEqual([pressed(doc), say(doc)], [i, lines.steps[i].say], kind);
      const svg = P.play(story("a", { lines })).draw(i);
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/, kind);
      doc.querySelectorAll(".ns-pic svg").forEach((v) => namesWhatItDraws(v, lines.steps[i].say, kind));
      seen.add(svg);
      await wait(20000);
      assert.equal(pressed(doc), i, kind + ": a pick stays");
    }
    assert.equal(seen.size, buttons.length, kind + ": every step has its own picture");
  }
});

test("AC-STORY-PLAY the round button stops it where it is, and then plays it again", async () => {
  const { doc, wait } = await playing(PLAYS.steps), again = doc.querySelector(".ns-again");
  await wait(3600);
  again.click();
  await wait(20000);
  assert.deepEqual([pressed(doc), again.getAttribute("aria-label")], [1, "Play again"]);
  again.click();
  assert.deepEqual([pressed(doc), again.getAttribute("aria-label")], [0, "Stop"]);
  await wait(20000);
  assert.equal(pressed(doc), 2);
});

test("AC-STORY-PLAY a press on Stop counts even when the step changes under the finger", async () => {
  const { doc, wait } = await playing(PLAYS.steps), again = doc.querySelector(".ns-again"), icon = again.querySelector("svg");
  assert.equal(again.getAttribute("aria-label"), "Stop");
  await wait(3600);
  assert.equal(pressed(doc), 1);
  assert.ok(again.querySelector("svg") === icon, "a click needs the same icon under the pointer from down to up");
  await wait(20000);
  assert.ok(again.querySelector("svg") !== icon, "the icon changes when the button does");
});

test("AC-STORY-PLAY a step pressed while it plays is read out: the line listens before its words change", async () => {
  const { doc, wait } = await playing(PLAYS.steps), line = doc.querySelector(".ns-say");
  assert.equal(line.getAttribute("aria-live"), "off");
  doc.querySelectorAll("[data-step]")[2].click();
  assert.deepEqual([pressed(doc), line.getAttribute("aria-live"), say(doc)], [2, "polite", "Sentence 1."]);
  await wait(200);
  assert.equal(say(doc), "Sentence 3.");
  doc.querySelectorAll("[data-step]")[0].click();
  assert.equal(say(doc), "Sentence 1.", "and at once when it was listening already");
});

test("AC-STORY-PLAY a story opened in a hidden tab starts to play when it is first seen", async () => {
  const weeks = [week([story("a", { lines: PLAYS.steps }), story("b")])], { doc, wait } = await detail("a", { files: { "news-data.js": "document.hidden=true;window.NEWS=" + inScript(weeks) } });
  await wait(20000);
  assert.equal(pressed(doc), 0, "it waits on the first step");
  doc.hidden = false;
  doc.dispatch("visibilitychange");
  assert.deepEqual([pressed(doc), doc.querySelector(".ns-again").getAttribute("aria-label")], [0, "Stop"]);
  await wait(20000);
  assert.equal(pressed(doc), 2);
  doc.dispatch("visibilitychange");
  await wait(20000);
  assert.deepEqual([pressed(doc), doc.querySelector(".ns-again").getAttribute("aria-label")], [2, "Play again"], "coming back later doesn't start it over");
});

test("AC-STORY-PLAY a step picked in a hidden tab's story is kept when the page is seen", async () => {
  const weeks = [week([story("a", { lines: PLAYS.steps }), story("b")])], { doc, wait } = await detail("a", { files: { "news-data.js": "document.hidden=true;window.NEWS=" + inScript(weeks) } });
  doc.querySelectorAll("[data-step]")[1].click();
  doc.hidden = false;
  doc.dispatch("visibilitychange");
  await wait(20000);
  assert.equal(pressed(doc), 1);
});

test("AC-STORY-PLAY turning on reduced motion while it plays goes to the finished picture", async () => {
  const weeks = [week([story("a", { lines: PLAYS.steps }), story("b")])];
  const { doc, wait, window } = await detail("a", { files: { "news-data.js": "window.MOTION={matches:false,addEventListener:function(t,f){MOTION.turn=f}};window.matchMedia=function(q){return/reduce/.test(q)?MOTION:{matches:false,addEventListener:function(){}}};window.NEWS=" + inScript(weeks) } });
  assert.equal(pressed(doc), 0);
  window.MOTION.matches = true;
  window.MOTION.turn({ matches: true });
  await wait(200);
  assert.deepEqual([pressed(doc), say(doc), doc.querySelector(".ns-again").getAttribute("aria-label")], [2, "Sentence 3.", "Play again"]);
  doc.querySelectorAll("[data-step]")[0].click();
  window.MOTION.turn({ matches: true });
  await wait(20000);
  assert.equal(pressed(doc), 0, "a step the reader picked is left alone");
});

test("AC-STORY-PLAY a thing that stays put is drawn where it starts, and nothing is shown arriving", () => {
  const s = (more) => story("a", { lines: { ...PLAYS.send, steps: two([{}, { what: "long job", ...more }]) } });
  const goes = (svg) => (svg.match(/data-grow/g) || []).length;
  assert.equal(goes(P.play(s({})).draw(1)), 2);
  assert.equal(goes(P.play(s({ stay: true })).draw(1)), 0);
  const x = (svg) => +/class="nr-thing" x="([\d.]+)"/.exec(svg)[1];
  assert.ok(x(P.play(s({ stay: true })).draw(1)) < 300 && x(P.play(s({})).draw(1)) > 400);
});

test("AC-STORY-PLAY a story with a date ahead says how many days are left, whatever picture it has", async () => {
  const left = async (lines, dates, now) => { const { doc } = await detail("a", { weeks: [week([story("a", { lines, dates }), story("b")])], now }); return words(doc.querySelector(".ns-stage")).match(/\d+ days left|Tomorrow|Today|This date has passed/g) || []; };
  const { doc } = await detail("2026-w49-dev-01", { now: at(2026, 12, 26) });
  assert.deepEqual(doc.querySelectorAll("[data-step]").map((b) => /37 days left/.test(words(b))), [false, true, false], "on the next date's own button");
  assert.deepEqual(await left(LINES, [], at(2026, 1, 10)), ["22 days left"]);
  assert.deepEqual(await left(LINES, [], at(2026, 2, 1)), ["Today"]);
  assert.deepEqual(await left(LINES, [], at(2026, 2, 2)), [], "every date has passed");
  assert.deepEqual(await left(LINES, [{ date: "2026-02-12", label: "Late" }], at(2026, 2, 2)), ["10 days left"], "a date that isn't on the road");
  assert.deepEqual(await left(PLAYS.steps, [{ date: "2026-02-12", label: "Late" }], at(2026, 2, 2)), ["10 days left"]);
  assert.deepEqual(await left(PLAYS.steps, [{ date: "2026-02-12", label: "Late" }], at(2026, 2, 13)), []);
});

test("AC-STORY-PLAY a story with nothing to step through shows a plain number and its sentence, with nothing to press", async () => {
  const { doc } = await playing({ pic: { kind: "word", words: ["11", "sheets"] }, steps: two([{}]) });
  assert.deepEqual([say(doc), doc.querySelectorAll("[data-step]").length, doc.querySelectorAll(".ns-again").length], ["Sentence 1.", 0, 0]);
  assert.match(words(doc.querySelector(".ns-pic")), /11 sheets/);
});

test("AC-STORY-PLAY with reduced motion it rests on the finished picture at once, and every step still shows", async () => {
  const weeks = [week([story("a", { lines: PLAYS.steps }), story("b")])];
  const { doc, wait } = await detail("a", { files: { "news-data.js": "window.matchMedia=function(q){return{matches:/reduce/.test(q),addEventListener:function(){}}};window.NEWS=" + inScript(weeks) } });
  assert.deepEqual([pressed(doc), say(doc)], [2, "Sentence 3."]);
  doc.querySelectorAll("[data-step]")[0].click();
  await wait(20000);
  assert.equal(pressed(doc), 0);
});

test("AC-STORY-KEYS arrow keys move through the steps, wrap round, carry the focus and never move the picture", async (t) => {
  const { doc, wait } = await playing(PLAYS.steps), buttons = doc.querySelectorAll("[data-step]"), proto = Object.getPrototypeOf(doc.body), box = proto.getBoundingClientRect;
  await wait(20000);
  let moves = 0;
  proto.animate = () => { moves++; return {}; };
  proto.getBoundingClientRect = () => ({ width: 300 });
  t.after(() => { delete proto.animate; proto.getBoundingClientRect = box; });
  let at = 2;
  buttons[at].focus();
  for (const [key, to] of [["ArrowRight", 0], ["ArrowDown", 1], ["ArrowUp", 0], ["ArrowLeft", 2]]) {
    const e = buttons[at].dispatch("keydown", { key });
    assert.ok(e.defaultPrevented && doc.activeElement === buttons[to], key + " takes the focus along");
    assert.deepEqual([pressed(doc), say(doc)], [to, PLAYS.steps.steps[to].say], key);
    at = to;
  }
  assert.ok(!buttons[at].dispatch("keydown", { key: "Tab" }).defaultPrevented, "other keys are left alone");
  buttons[1].dispatch("click", { detail: 0 });
  assert.deepEqual([pressed(doc), moves], [1, 0], "Enter and Space show the step without motion too");
  buttons[1].dispatch("click", { detail: 1 });
  assert.ok(moves > 0, "a tap plays it");
});

test("AC-STORY-FALLBACK steps that are missing, malformed or don't fit the picture leave it standing still", async () => {
  const { steps, bars, route, word, send } = PLAYS, s = steps.steps;
  const still = [{ ...steps, steps: undefined }, { ...steps, steps: "x" }, { ...steps, steps: [] }, { ...steps, steps: s.slice(1) }, { ...steps, steps: [...s, s[0]] }, { ...steps, steps: [s[0], null, s[2]] }, { ...steps, steps: [s[0], { title: "No sentence" }, s[2]] }, { ...steps, steps: [s[0], { ...s[1], title: 4 }, s[2]] },
    { ...steps, pic: { ...steps.pic, thing: undefined } }, { ...route, pic: { ...route.pic, thing: 4 } }, { ...steps, pic: { ...steps.pic, thing: "far too many words to read on one small label" } },
    { ...bars, pic: { kind: "bars", words: [["Old", 4, "4%"], ["New", 9, "9%", true]] } }, { ...word, steps: two([{}]) }, { ...send, steps: two([{}]) }, { ...steps, road: { from: "You" } }, { pic: { kind: "swap", words: ["Old", "New"] }, steps: two() }];
  for (const lines of still) {
    const { doc, wait } = await playing(lines), why = JSON.stringify(lines);
    await wait(20000);
    assert.equal(doc.querySelectorAll("[data-step], .nr").length, 0, why);
    assert.equal(doc.querySelectorAll(".ns-pic .np-own").length, 1, why);
    assert.doesNotMatch(words(doc.querySelector("main")), /undefined|NaN|\[object/, why);
  }
  for (const pic of [{ kind: "constructor", words: ["a"] }, { kind: "steps", words: "abc", thing: "x" }, null, 7]) {
    const { doc } = await playing({ pic, steps: two() });
    assert.equal(doc.querySelectorAll(".ns-pic .np-plain").length, 1, JSON.stringify(pic));
  }
});

test("a step's odd extras are dropped, and markup in them shows as words", async () => {
  const odd = { ...PLAYS.send, pic: { ...PLAYS.send.pic, gate: 7 }, steps: two([{ what: {}, tag: 3 }, {}]) }, { doc } = await playing(odd);
  assert.equal(doc.querySelectorAll("[data-step]").length, 2, "it still plays");
  assert.match(words(doc.querySelector(".ns-pic")), /skill/);
  const x = "<i>&";
  for (const [kind, lines] of Object.entries(PLAYS)) {
    const swap = (v, k) => (Array.isArray(v) ? v.map((y) => swap(y)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([n, y]) => [n, swap(y, n)])) : typeof v === "string" && k !== "kind" ? x : v);
    const page = await playing(swap(lines));
    assert.equal(page.doc.querySelectorAll("[data-step]").length, lines.steps.length, kind);
    assert.equal(page.doc.querySelectorAll("main i").length, 0, kind);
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
  await asked(await asking("2026-w49-dev-01", { identity: LEARNER }), ".ns-q");
});

test("AC-NEWS-NOASK: a story's page has no Ask box, no Ask button and no way to a written-in-advance reply, on one switch", async () => {
  const page = await detail("2026-w49-dev-01", { identity: LEARNER }), { doc } = page;
  await page.wait(5000);
  assert.equal(doc.querySelectorAll(".ns-ask, .ns-q, [data-ask-open], .ask-fab, #ask-panel").length, 0);
  assert.equal(page.window.FDE_ASK, undefined, "Ask itself is not loaded");
  assert.deepEqual(doc.querySelectorAll(".ns-side h2").map(words), ["Why it matters", "Do now"]);
  assert.equal((readRepo("next/news-story.html").match(/data-no-ask/g) || []).length, 1);
  assert.equal((await asking("2026-w49-dev-01", { identity: LEARNER })).doc.querySelectorAll(".ns-ask form").length, 1, "taking the switch away brings the box back");
});

test("AC-NEWS-DETAIL: the full detail is three columns: the story, its dates, its source", async () => {
  const { doc } = await detail("2026-w49-dev-01"), cols = doc.querySelectorAll(".ns-cols > div");
  assert.equal(cols.length, 3);
  assert.ok(words(cols[0]).startsWith(ALL.find((s) => s.id === "2026-w49-dev-01").headline));
  assert.deepEqual(cols.slice(1).map((c) => words(c.querySelector("h3"))), ["Dates", "Source"]);
  assert.match(words(cols[2]), /From the brief of Nov 23 to 29\.$/);
  const bare = await detail("a", { weeks: [week([story("a", { dates: [] })])] });
  assert.equal(bare.doc.querySelectorAll(".ns-cols > div").length, 2, "no dates, no empty column");
});

test("a typed question is asked about this story, and only once it is sent", async () => {
  const page = await asking("2026-w49-dev-02", { identity: LEARNER }), { doc } = page, form = doc.querySelector(".ns-ask form"), field = form.querySelector("input");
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

test("on a story that isn't there, Ask knows how many briefs the page really holds", async () => {
  const holds = async (n) => (await detail("2026-w01-dev-99", { weeks: Array.from({ length: n }, (_, i) => week([story("s" + i)], i + 1)) })).window.ASK_EXTRA["news-story"].delivers.join(" ");
  assert.match(await holds(8), /last 8 weekly briefs/);
  assert.match(await holds(1), /last weekly brief\b/);
  assert.doesNotMatch(await holds(0), /last|\d/);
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
