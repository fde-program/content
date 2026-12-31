"use strict";
// The tools that write next/news-data.js: what they let through, and what they refuse.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const REPO = path.resolve(__dirname, "..");
require("../next/news-rules.js");
require("../next/news-pics.js");
const ADD = require("../next/tools/news-add.cjs");
const FEED = require("../next/tools/news-from-feed.cjs");

const box = {}; box.window = box;
vm.runInNewContext(fs.readFileSync(path.join(REPO, "next/news-data.js"), "utf8"), box);
const STORED = box.NEWS;
const ALL = STORED.flatMap((w) => w.items);
const NEWEST = STORED.reduce((a, b) => (b.from > a.from ? b : a));

const CHECKED = "2026-12-31";
const WEEK = { week: "2099-W02", from: "2099-01-05", to: "2099-01-11", items: [] };
const HELD = ADD.held();
const KNOWN = new Map(ALL.map((s) => [s.id, "already in next/news-data.js"]));
const titles = (() => {
  const win = {};
  new Function("window", fs.readFileSync(path.join(REPO, "next/data.js"), "utf8"))(win);
  const by = new Map();
  for (const w of win.WEEKS) w.days.forEach((d, i) => by.set(`${w.w}:${i + 1}`, d.t));
  return by;
})();
const titleOf = (w, d) => titles.get(`${w}:${d}`);

// One story that is fine in every way, so each test below changes exactly one thing.
const fine = () => ({
  id: "2099-w02-dev-01",
  section: "dev",
  badge: "act_now",
  published: "2026-12-30",
  headline: "An example tool ships a fix for a flaw in how it saves a login",
  summary: "The fix is in version 2.1.0 and later. Older versions keep the saved login where another server could read it.",
  tags: ["example"],
  dates: [{ date: "2026-12-30", label: "Fix released", passed: true }, { date: "2027-03-01", label: "Old versions stop getting fixes", short: "Old versions stop getting fixes", passed: false }],
  sources: [{ org: "Example Lab", title: "the release notes", kind: "primary", url: "https://example.invalid/notes" }],
  superseded: null,
  flags: [],
  links: [{ id: "w03d2", w: 3, d: 2, label: "W3 \u00b7 Tue", t: titleOf(3, 2), strength: "strong", why: "Where a tool's login is kept" }],
});
const words = { head: "A short headline", why: "It matters.", act: "Do this.", pic: { kind: "swap", words: ["Old", "New"] } };
const why = (story) => ADD.checkStory(story, WEEK, CHECKED, KNOWN, titles);
const change = (edit) => { const s = fine(); edit(s); return why(s); };

test("AC-NEWS-TOOLS a story that fits the page in every way goes in", () => {
  assert.deepEqual(why(fine()), []);
});

test("AC-NEWS-TOOLS-PUBLIC a field the page does not read is refused by name, so a private field cannot reach the repository", () => {
  // Every field the brief archive carries that the page has no use for, plus one nobody has written yet.
  for (const key of ["trainer_note", "trainer_notes", "curriculum_note", "details", "topic_key", "retrieved_at", "source_org", "week", "learner", "internal", "cost_usd"]) {
    const found = change((s) => { s[key] = "something private"; });
    assert.deepEqual(found, [`story.${key} is not a field the public page carries`], key);
  }
  for (const key of ["trainer_note", "seen_by", "score"]) {
    assert.deepEqual(change((s) => { s.sources[0][key] = "x"; }), [`story.sources[0].${key} is not a field the public page carries`], "a source's " + key);
    assert.deepEqual(change((s) => { s.dates[0][key] = "x"; }), [`story.dates[0].${key} is not a field the public page carries`], "a date's " + key);
    assert.deepEqual(change((s) => { s.links[0][key] = "x"; }), [`story.links[0].${key} is not a field the public page carries`], "a link's " + key);
  }
  // A field the page reads as words may not hold a nest: that was how a note could ride in under an
  // allowed name, past a check that only read the names at the top.
  const note = { trainer_note: "PRIVATE: this must not reach a public file." };
  const nested = {
    "steps written as an object instead of a list": [(s) => { s.lines = { ...words, steps: note }; }, "story.lines.steps is not a list of steps"],
    "a nest inside a step": [(s) => { s.lines = { ...words, pic: { kind: "steps", words: ["One", "Two", "Three"], thing: "Change" }, steps: [{ title: "One", say: "First.", what: note }, { title: "Two", say: "Second." }, { title: "Three", say: "Third." }] }; },
      "story.lines.steps[0].what holds an object where the page reads words"],
    "a nest inside the picture's thing": [(s) => { s.lines = { ...words, pic: { ...words.pic, thing: note } }; }, "story.lines.pic.thing holds an object where the page reads words"],
    "a nest inside the picture's gate": [(s) => { s.lines = { ...words, pic: { ...words.pic, gate: note } }; }, "story.lines.pic.gate holds an object where the page reads words"],
    "a nest among the tags": [(s) => { s.tags = ["example", note]; }, "story.tags holds an object where the page reads words"],
    "a source written as words instead of a source": [(s) => { s.sources = ["https://example.invalid/x"]; }, "story.sources[0] is not the source the page draws"],
  };
  for (const [name, [edit, want]] of Object.entries(nested)) {
    assert.ok(change(edit).includes(want), name + ": expected " + JSON.stringify(want) + ", got " + JSON.stringify(change(edit)));
    assert.ok(!JSON.stringify(change(edit)).includes("PRIVATE"), name + ": the note itself was printed back");
  }

  // The allow-list is the page's own fields and no more.
  assert.deepEqual(ADD.FIELDS.story.slice().sort(),
    ["badge", "dates", "flags", "headline", "id", "lines", "links", "published", "section", "sources", "summary", "superseded", "tags"]);
});

test("AC-NEWS-TOOLS-PUBLIC the feed's own extra fields are dropped on the way in, not carried and then caught", () => {
  const item = {
    id: "2099-w02-dev-01", week: "2099-W02", retrieved_at: "2026-12-30", section: "dev", badge: "act_now", published: "2026-12-30",
    source_org: "Example Lab", headline: "An example tool ships a fix", summary: "The fix is in version 2.1.0 and later. Older versions keep the saved login where another server could read it.", curriculum_note: "PRIVATE: for staff only.",
    details: ["PRIVATE: staff see this, learners do not."], tags: ["example"], topic_key: "example-topic",
    sources: [{ url: "https://example.invalid/notes", title: "Example Lab: the release notes", kind: "primary" }],
    key_dates: [{ date: "2027-03-01", label: "Old versions stop getting fixes" }],
    links: [{ id: "w03d2", w: 3, d: 2, label: "W3 \u00b7 Tue", t: titleOf(3, 2), strength: "strong", why: "Where a tool's login is kept" }],
    lines: { head: "A short headline", why: "It matters.", act: "Do this.", pic: { kind: "swap", words: ["Old", "New"] } },
  };
  const story = FEED.storyFrom(item, CHECKED);
  const text = JSON.stringify(story);
  for (const gone of ["curriculum_note", "PRIVATE: for staff only", "PRIVATE: staff see this", "topic_key", "retrieved_at", "source_org"]) {
    assert.ok(!text.includes(gone), gone + " came through");
  }
  assert.deepEqual(Object.keys(story).sort(), ADD.FIELDS.story.slice().sort());
  assert.deepEqual(story.dates, [{ date: "2027-03-01", label: "Old versions stop getting fixes", short: "Old versions stop getting fixes", passed: false }]);
  // The page prints the org beside the title, so a title that opens with its own org is split, not printed twice.
  assert.deepEqual(story.sources, [{ org: "Example Lab", title: "the release notes", kind: "primary", url: "https://example.invalid/notes" }]);
  assert.deepEqual(why(story), []);
});

test("AC-NEWS-TOOLS-SOURCED a story with no source a reader can open is refused", () => {
  assert.deepEqual(change((s) => { s.sources = []; }), ["the story has no source"]);
  for (const url of ["http://example.invalid/x", "javascript:alert(1)", "", null, "not a url", "https://user:pw@example.invalid/x"]) {
    assert.deepEqual(change((s) => { s.sources[0].url = url; }),
      [`sources[0].url ${JSON.stringify(url)} does not open over https, so a reader cannot check it`], String(url));
  }
  assert.deepEqual(change((s) => { s.sources[0].kind = "blog"; }), ['sources[0].kind "blog" is not primary or secondary']);
  assert.deepEqual(change((s) => { s.sources[0].org = ""; }), ["sources[0] has no org or title"]);
});

test("AC-NEWS-TOOLS a malformed story is refused, one reason per thing wrong", () => {
  const cases = {
    "an id the page cannot link to": [(s) => { s.id = "today-01"; }, 'id "today-01" is not <year>-w<NN>-<section>-<NN>'],
    "an id from another week": [(s) => { s.id = "2099-w03-dev-01"; }, "id 2099-w03-dev-01 does not belong to 2099-W02"],
    "an id that fights its own section": [(s) => { s.section = "practice"; }, "id 2099-w02-dev-01 does not name its own section practice"],
    "a badge nobody draws": [(s) => { s.badge = "urgent"; }, 'badge "urgent" is not one of act_now, plan, fyi, background'],
    "a date that does not exist": [(s) => { s.dates[1].date = "2027-02-30"; }, 'dates[1].date "2027-02-30" is not a real date'],
    "a date flag that disagrees with the day it was checked": [(s) => { s.dates[1].passed = true; }, "dates[1] 2027-03-01 says passed true, but it was checked on 2026-12-31"],
    "a date ahead with no short label": [(s) => { delete s.dates[1].short; }, "dates[1] 2027-03-01 is still ahead, so Coming up needs a short label of 40 characters or fewer"],
    "a date ahead whose short label is too long": [(s) => { s.dates[1].short = "x".repeat(41); }, "dates[1] 2027-03-01 is still ahead, so Coming up needs a short label of 40 characters or fewer"],
    "a lesson that does not exist": [(s) => { s.links[0].w = 11; }, "links[0] names Week 11, Day 2, which is not a lesson"],
    "a lesson called by the wrong name": [(s) => { s.links[0].t = "Something else"; }, `links[0] calls Week 3 Day 2 "Something else"; the lesson is ${JSON.stringify(titleOf(3, 2))}`],
    "a link id that does not match its week and day": [(s) => { s.links[0].id = "w03d3"; }, 'links[0].id "w03d3" does not match Week 3, Day 2'],
    "a link with no reason": [(s) => { s.links[0].why = ""; }, "links[0] does not say why it touches that lesson"],
    "published after the day it was checked": [(s) => { s.published = "2027-01-02"; }, "published 2027-01-02 is after the day it was checked, 2026-12-31"],
    "an update that names no story": [(s) => { s.superseded = "nothing"; }, 'superseded "nothing" is not another story\'s id or null'],
    "a summary whose first sentence is not one": [(s) => { s.summary = "no stop at all here, just a long clause"; }, "the summary's first sentence does not end like one: no stop at all here, just a long clause"],
  };
  for (const [name, [edit, want]] of Object.entries(cases)) assert.deepEqual(change(edit), [want], name);
});

test("AC-NEWS-TOOLS short words the page cannot draw are refused, and the page's own rules say so", () => {
  const withLines = (lines) => change((s) => { s.lines = lines; });
  const still = { head: "A short headline", why: "It matters.", act: "Do this.", pic: { kind: "swap", words: ["Old", "New"] } };
  assert.deepEqual(withLines(still), [], "a still picture needs no steps");
  assert.deepEqual(withLines({ ...still, head: "" }), ["lines.head is missing or is not words"]);
  assert.deepEqual(withLines({ ...still, pic: { kind: "wheel", words: ["a"] } }),
    ["lines.pic does not draw: check the kind, its words, and that they are short enough to read (next/news-pics.js)"]);
  assert.deepEqual(withLines({ ...still, act: "Upgrade to fastmcp>=4.2.11." }),
    ["lines holds words the page does not use: a long dash, an angle bracket, or \u201cit's not\u201d"]);
  assert.deepEqual(withLines({ ...still, trainer_hint: "x" }), ["story.lines.trainer_hint is not a field the public page carries"]);
  // A story whose words claim steps has to play them.
  const steps = [{ title: "One", say: "First." }, { title: "Two", say: "Second." }];
  assert.deepEqual(withLines({ ...still, pic: { kind: "steps", words: ["Review", "Fix", "Approve"], thing: "Change" }, steps: steps.concat([{ title: "Three", say: "Third." }]) }), []);
  assert.deepEqual(withLines({ ...still, steps: steps }),
    ["lines claims steps or a road but does not play; check every step's shut, back and stay, each road step's date, and that the road's words are short enough (next/news-rules.js)"],
    "a swap stands still, so steps written for one are a mistake");
});

test("AC-NEWS-TOOLS a story the page already carries is left alone, never written again", () => {
  const already = JSON.parse(JSON.stringify(ALL.find((s) => s.id.startsWith(NEWEST.week.toLowerCase() + "-"))));
  const asWeek = { week: NEWEST.week, from: NEWEST.from, to: NEWEST.to, items: [] };
  assert.deepEqual(ADD.checkStory(already, asWeek, CHECKED, KNOWN, titles), ["already in next/news-data.js"]);
  // Even with every word changed, the id alone stops it: a rewrite has to be somebody's decision.
  already.headline = "Something else entirely, with different facts in it";
  already.summary = "A different story under the same name. It should not go in.";
  assert.ok(ADD.checkStory(already, asWeek, CHECKED, KNOWN, titles).includes("already in next/news-data.js"));
});

test("AC-NEWS-TOOLS-HELD a story a person read and refused is not offered again", () => {
  const ids = Object.keys(HELD);
  assert.ok(ids.length > 0, "nothing is held back, so this test checks nothing");
  for (const [id, note] of Object.entries(HELD)) {
    assert.ok(!KNOWN.has(id), id + " is held back and also on the page; it can only be one");
    assert.match(note.why, /\S.*\s\S/, id + " does not say in words why it was refused");
    assert.ok(globalThis.FDE_NEWS.isDate(note.on), id + " does not say the day it was refused");
    // Held back, so a feed offering it again is refused by name, with the reason the person gave.
    const back = fine(); back.id = id;
    const known = new Map(KNOWN); known.set(id, `held back in next/news-held.json: ${note.why}`);
    assert.deepEqual(ADD.checkStory(back, { ...WEEK, week: id.slice(0, 4) + "-W" + id.slice(6, 8) }, CHECKED, known, titles)
      .filter((w) => w.startsWith("held back")), [`held back in next/news-held.json: ${note.why}`], id);
  }
  // The list is public by design: an id, a day, one sentence. Nothing private can hide in it.
  for (const note of Object.values(HELD)) assert.deepEqual(Object.keys(note).sort(), ["on", "why"]);
});

test("AC-NEWS-TOOLS the feed's raw daily items are left for a person, with the reason", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "news-tools-"));
  const feed = path.join(dir, "feed.json");
  const out = path.join(dir, "weeks.json");
  fs.writeFileSync(feed, JSON.stringify({ feed: "a-feed", items: [
    { id: "2026-12-30-daily-01", week: "2099-W02", section: "dev", badge: "fyi", headline: "h", summary: "s.", sources: [{ url: "https://example.invalid/x", title: "X: y", kind: "primary" }] },
    { id: "2099-w02-dev-09", week: "2099-W02", section: "dev", badge: "fyi", headline: "h", summary: "s.", sources: [{ url: "https://example.invalid/x", title: "X: y", kind: "primary" }], links: [] },
  ] }));
  const said = execFileSync("node", [path.join(REPO, "next/tools/news-from-feed.cjs"), "--feed", feed, "--out", out, "--today", CHECKED], { encoding: "utf8" });
  assert.match(said, /2026-12-30-daily-01: its id is not one the page can link to; no lesson link is written for it yet; no short words are written for it yet/);
  assert.match(said, /2099-w02-dev-09: no lesson link is written for it yet; no short words are written for it yet/);
  assert.deepEqual(JSON.parse(fs.readFileSync(out, "utf8")), [], "nothing was guessed at");
  assert.match(said, /0 stories in 0 brief week\(s\)/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("AC-NEWS-TOOLS-ALERTS a story to act on sorts above the rest, so the daily run needs no ordering of its own", () => {
  const N = globalThis.FDE_NEWS;
  const order = N.order(NEWEST.items, 0).map((s) => s.badge);
  const rank = { act_now: 0, plan: 1, fyi: 2, background: 3 };
  assert.deepEqual(order, order.slice().sort((a, b) => rank[a] - rank[b]), NEWEST.week + " does not read most urgent first");
  if (NEWEST.items.some((s) => s.badge === "act_now" && !s.superseded)) assert.equal(N.lead(STORED).badge, "act_now", "the page leads with a story to act on when the newest brief has one");
});

test("AC-NEWS-TOOLS every brief week the page holds records the day it was last read against its sources", () => {
  for (const w of STORED) assert.ok(globalThis.FDE_NEWS.isDate((box.NEWS_CHECKED || {})[w.week]), w.week);
});


// next/tools/news-daily.cjs is the one tool that pushes, so its three refusals are held here by
// running it, not by reading it. Each case runs the real command and reads what it printed.
const daily = (args) => {
  try {
    return { code: 0, said: execFileSync("node", [path.join(REPO, "next/tools/news-daily.cjs"), ...args], { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) };
  } catch (e) {
    return { code: e.status, said: String(e.stdout || "") + String(e.stderr || "") };
  }
};

test("AC-NEWS-DAILY the morning run refuses to aim a pull request at main", () => {
  for (const base of ["main", "master"]) {
    const { code, said } = daily(["--feed", __filename, "--base", base, "--dry-run"]);
    assert.equal(code, 1, base);
    assert.match(said, /this never opens a pull request into main\./, base);
  }
  // It stops on the base before it has read anything, so a bad base can never reach the feed.
  assert.doesNotMatch(daily(["--feed", "/nowhere/at/all.json", "--base", "main"]).said, /no feed at/);
});

test("AC-NEWS-DAILY the only branch it can push is today's, named from a real date", () => {
  const src = fs.readFileSync(path.join(REPO, "next/tools/news-daily.cjs"), "utf8");
  const pushes = src.match(/git\("push"[^)]*\)/g) || [];
  assert.deepEqual(pushes, ['git("push", "-u", "origin", branch)'], "it pushes once, and only that branch");
  assert.match(src, /const branch = `claude\/news-daily-\$\{today\}`/);
  // today has to be a real date before anything runs, so the branch name cannot be made into a ref.
  for (const bad of ["main", "dev", "../../etc", "2026-13-01", "2026-02-30", "HEAD"]) {
    const { code, said } = daily(["--feed", __filename, "--today", bad, "--dry-run"]);
    assert.equal(code, 1, bad);
    assert.match(said, /usage: node next\/tools\/news-daily\.cjs/, bad);
  }
});

test("AC-NEWS-DAILY a feed that is not there stops the run, and nothing is written", () => {
  const { code, said } = daily(["--feed", path.join(os.tmpdir(), "no-such-feed-" + Date.now() + ".json")]);
  assert.equal(code, 1);
  assert.match(said, /no feed at .*\. The scheduled task saves it before calling this\./);
});

test("AC-NEWS-DAILY a dry run on a feed the page already carries adds nothing and opens nothing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "news-daily-test-"));
  const feed = path.join(dir, "feed.json");
  // The newest brief, handed back as if it were today's feed: every story is already on the page.
  fs.writeFileSync(feed, JSON.stringify({ feed: "the page's own newest brief", items: NEWEST.items.map((s) => ({
    ...s, week: NEWEST.week, source_org: s.sources[0].org,
    sources: s.sources.map((x) => ({ url: x.url, title: `${x.org}: ${x.title}`, kind: x.kind })),
    key_dates: (s.dates || []).map((d) => ({ date: d.date, label: d.label })),
  })) }));
  const { code, said } = daily(["--feed", feed, "--today", CHECKED, "--dry-run"]);
  assert.equal(code, 0, said);
  assert.match(said, /0 added, \d+ left out/);
  assert.match(said, /Nothing new in today's feed that the page can carry\. No commit, no pull request\./);
  assert.doesNotMatch(said, /\bwould go in\b/);
  fs.rmSync(dir, { recursive: true, force: true });
});
