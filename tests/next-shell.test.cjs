"use strict";
// Staged redesign shell (next/): theme tokens, accessibility hooks, no outside hosts, no private names.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const { execFileSync } = require("node:child_process");
// every source under next/, including board/, context/ and the tools/ that generate the Day 1 page
const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(html|css|js|cjs|json|md)$/.test(f));
// pages are the top-level HTML files; tools/ holds templates and parts that only the builder reads.
// Seven are retired and only forward (tests/next-client-delivery.test.cjs, tests/next-delivery.test.cjs,
// tests/next-alternatives.test.cjs and tests/next-dropped-pages.test.cjs check them).
const FORWARDERS = ["alt-research.html", "alt-research-example.html", "client-delivery.html", "delivery-track.html", "estimating-delivery.html",
  "survey.html", "persona-communications.html"];
const pages = files.filter((f) => f.endsWith(".html") && !f.includes(path.sep) && !FORWARDERS.includes(f));
const css = read("shell.css");
const mediaBase = JSON.parse(read(path.join("tools", "media.json"))).base || "";

function block(src, startRe) {
  const m = startRe.exec(src);
  assert.ok(m, "missing block " + startRe);
  let i = src.indexOf("{", m.index), depth = 0, j = i;
  for (; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}" && --depth === 0) break;
  }
  return src.slice(i, j + 1);
}
const tokensIn = (s) => new Set((s.match(/--[a-z0-9-]+(?=\s*:)/g) || []));
// Tokens with a literal colour value; an alias such as var(--healthy) follows its source.
const literalTokens = (s) => new Set([...s.matchAll(/(--[a-z0-9-]+)\s*:\s*(?![\s]|var\()[^;]+;/g)].map((m) => m[1]));

test("every colour token on :root is redefined in both dark blocks", () => {
  const rootBlock = block(css, /(^|\n):root\s*\{/);
  const light = tokensIn(rootBlock);
  const sys = tokensIn(block(css, /@media \(prefers-color-scheme: dark\)\s*\{/));
  const tog = tokensIn(block(css, /:root\[data-theme="dark"\]\s*\{/));
  const colour = [...literalTokens(rootBlock)].filter((t) => /^--(bg|surface|hairline|control|text|accent|on-fill|healthy|degraded|fault|advisor)/.test(t));
  assert.ok(colour.length >= 12, "expected colour tokens on :root");
  for (const t of colour) {
    assert.ok(sys.has(t), t + " missing from the system dark block");
    assert.ok(tog.has(t), t + " missing from the theme-switch dark block");
  }
  for (const t of [...sys, ...tog]) assert.ok(light.has(t), t + " has no light value on :root");
});

test("focus, reduced motion and print are handled", () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /@media print/);
  assert.match(read("ask.css"), /prefers-reduced-motion:\s*reduce/);
});

// Outside source links a learner clicks are allowed in pages (Charles, Dec 3: "Yes, allow source links"), but only
// as a plain <a href="https://..."> that opens in a new tab with rel="noopener". Anything else that names an outside
// address (a script, a style, a fetch, a link without those attributes) still fails the test below.
const OUTSIDE_LINK = /<a\s[^>]*>/g;
const isOutsideSourceLink = (tag) =>
  /\shref="https:\/\/[^"\s<>]+"/.test(tag) && /\starget="_blank"/.test(tag) && /\srel="[^"]*\bnoopener\b[^"]*"/.test(tag) &&
  (tag.match(/https?:\/\//g) || []).length === 1;
const withoutSourceLinks = (html) => html.replace(OUTSIDE_LINK, (tag) => (isOutsideSourceLink(tag) ? "<a>" : tag));

const NEWS_SOURCE_URL = /"url":"https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:\/[^"\s<>\\]*)?"/g;
const STARTER_REPO_URL = /repo: "https:\/\/github\.com\/fde-program\/(?:fde-pc-insurance-modernization|fde-payments-service-platform)"/g;

test("outside source links pass only as new-tab, noopener anchors", () => {
  const ok = '<a href="https://en.wikipedia.org/wiki/Planning_fallacy" target="_blank" rel="noopener">Planning fallacy</a>';
  assert.doesNotMatch(withoutSourceLinks(ok), /https?:\/\//, "a new-tab noopener source link is allowed");
  for (const bad of [
    '<a href="https://example.org/x">no new tab</a>',
    '<a href="https://example.org/x" target="_blank">no rel</a>',
    '<a href="https://example.org/x" rel="noopener">no target</a>',
    '<a href="http://example.org/x" target="_blank" rel="noopener">plain http</a>',
    '<a href="https://example.org/x" target="_blank" rel="noopener" data-x="https://two.example">two addresses</a>',
    '<script src="https://example.org/x.js"></script>',
    '<link rel="stylesheet" href="https://example.org/x.css">',
    '<img src="https://example.org/x.png" alt="">',
  ]) assert.match(withoutSourceLinks(bad), /https?:\/\//, "still caught: " + bad);
});

test("no outside hosts and no network calls beyond same-folder files", () => {
  for (const f of files) {
    // the one outside host allowed is where the day videos are hosted, named in tools/media.json
    let s = read(f).replace(/http:\/\/www\.w3\.org\/[^"']*/g, "").split(mediaBase || "\u0000").join("");
    if (f.endsWith(".html")) s = withoutSourceLinks(s);
    // News keeps each story's article address in its source's "url" field (same yes as above); news.js renders it
    // only as a new-tab noopener link (tests/next-resources.test.cjs). Nothing else in that file may name a host.
    if (f === "news-data.js") s = s.replace(NEWS_SOURCE_URL, '"url":""');
    // Each client project names its public starter repository in its "repo" field; tools/build-client-lead.cjs draws it only
    // as a new-tab noopener link, and only under github.com/fde-program (tests/next-client-delivery.test.cjs).
    if (f === "client-delivery-data.js") s = s.replace(STARTER_REPO_URL, 'repo: ""');
    // The fork setup popup names the Juniper Vale starter repository once, as the address of its new-tab noopener
    // "Open the starter repository" button (tests/next-brownfield-setup.test.cjs).
    if (f === "brownfield-setup.js") {
      assert.equal((s.match(/https?:\/\//g) || []).length, 1, "brownfield-setup.js names one address");
      s = s.replace('var REPO = "https://github.com/fde-program/fde-pc-insurance-modernization";', 'var REPO = "";');
    }
    assert.doesNotMatch(s, /https?:\/\//, f + " names an outside address");
    assert.doesNotMatch(s, /XMLHttpRequest|WebSocket|sendBeacon|EventSource/, f + " opens a network channel");
  }
  // Ask fetches its context file, and, for a signed-in learner, the program's own service, whose address
  // comes only from window.FDE_RUN_URL (../assets/js/roster.js), never from a page.
  const calls = (read("ask.js").match(/fetch\(([^)]*)\)/g) || []);
  for (const c of calls) assert.match(c, /^fetch\((BASE \+ "context\/|RUN \+ path)/, "unexpected fetch: " + c);
  assert.match(read("ask.js"), /var RUN = String\(window\.FDE_RUN_URL \|\| ""\)/, "ask.js takes the service address from roster.js");
  // draft 3 (Dec 9): the end-of-day summary went, so learner.js makes no calls of its own (progress.js syncs the day)
  assert.deepEqual(read("learner.js").match(/fetch\(/g) || [], [], "learner.js makes no network calls");
});

test("no private names in the staged shell", () => {
  const bad = /\bLTI?M\b|LTIMindtree|Mindtree|Revature|\b2463\b|workers\.dev|office\.com/i;
  for (const f of files) assert.doesNotMatch(read(f), bad, f);
});

test("every page has lang, title, skip link, one h1 and the shell", () => {
  assert.ok(pages.length >= 2);
  for (const f of pages) {
    const s = read(f);
    assert.match(s, /<html lang="en">/, f);
    assert.match(s, /<title>[^<]+<\/title>/, f);
    const skip = /class="skip" href="#([\w-]+)"/.exec(s);
    assert.ok(skip, f + " needs a skip link");
    assert.match(s, new RegExp('<main\\b[^>]*\\bid="' + skip[1] + '"'), f + " skip link must land on <main>");
    // one h1 in the markup; a state a page script draws later (the trainer desk) replaces it, so script text isn't counted
    const markup = s.split(/<script\b/i).map((part, i) => i ? part.slice(part.search(/<\/script\b/i)) : part).join("");
    assert.equal((markup.match(/<h1[\s>]/g) || []).length, 1, f + " needs one h1");
    assert.match(s, /href="shell\.css"/, f);
    assert.match(s, /src="shell\.js"/, f);
  }
});

test("search lists only pages that exist in next/", () => {
  const src = read("pages.js");
  const listed = [...src.matchAll(/file:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(listed.length >= 1);
  for (const f of listed) assert.ok(fs.existsSync(path.join(dir, f)), f + " is listed but missing");
});

test("the Day 1 page and its data match the current lesson (run node next/tools/build-w01d1.cjs)", () => {
  // --check exits 1 when weeks/w01/d1.html changed and the generated files were not rebuilt
  execFileSync(process.execPath, [path.join(dir, "tools", "build-w01d1.cjs"), "--check"], { cwd: path.join(dir, ".."), stdio: "pipe" });
});

test("the Day 1 page keeps its demos native and its live call honest", () => {
  const s = read("w01d1.html");
  assert.match(s, /src="demos\.js"/);
  assert.match(s, /href="demos\.css"/);
  assert.doesNotMatch(s, /interactive\.js|class="ix-run"/, "the live call needs the signed-in backend");
  // the live call is left out with no "coming to this page" note (Charles, Dec 3); the text around it must stand alone
  assert.doesNotMatch(read("w01d1-data.js"), /class=\\"slot-note\\"/);
  const media = JSON.parse(read(path.join("tools", "media.json")));
  if (!media.base) assert.doesNotMatch(s, /dayvideo\.js|<dialog class="dv"/, "no video player until media.json names where the videos are");
  else {
    assert.match(media.base, /^https:\/\/[a-z0-9.-]+\/$/, "media base is one https origin");
    assert.ok(s.includes('src="' + media.base + media.lesson + '"'), "the player plays the day's video from the media host");
    assert.ok(fs.existsSync(path.join(dir, "media", "w01d1-lesson-poster.jpg")), "the poster ships with the page");
  }
});

test("stepping the flow from its play-by-play or the arrow keys brings the Flow tab back", () => {
  const js = read("lesson.js");
  const fn = /function showFlow\(\) \{([\s\S]*?)\n  \}/.exec(js);
  assert.ok(fn, "lesson.js defines showFlow()");
  assert.match(fn[1], /sheetMq\.matches/, "below 1024px the flow already sits in its step, so showFlow leaves the tabs alone");
  assert.match(fn[1], /showTab\("board"/, "showFlow switches to the Flow tab");
  assert.match(js, /closest\("\[data-play\]"\);\s*if \(b && board\) \{ showFlow\(\); board\.goTo/, "a pressed step shows the Flow before it moves the flow");
  assert.match(js, /board\.step\(1\)\) showFlow\(\)/, "the right arrow on the flow step shows the Flow");
  assert.match(js, /board\.step\(-1\)\) showFlow\(\)/, "the left arrow on the flow step shows the Flow");
});

test("Week 1 Days 2 to 5, Week 2 and Week 3 match their current lessons (run node next/tools/build-lessons.cjs)", () => {
  execFileSync(process.execPath, [path.join(dir, "tools", "build-lessons.cjs"), "--check"], { cwd: path.join(dir, ".."), stdio: "pipe" });
});

test("Days 2 to 5 use the shared templates and carry only clean markup", () => {
  for (const id of ["w01d2", "w01d3", "w01d4", "w01d5"]) {
    const s = read(id + ".html");
    assert.match(s, /src="viz\/stepdiagram\.js"/, id);
    assert.match(s, /src="viz\/walkthrough\.js"/, id);
    assert.doesNotMatch(s, /class="ix-run"|interactive\.js/, id + ": the live call needs the signed-in backend");
    const steps = s.slice(s.indexOf('<div class="steps"'), s.indexOf("</main>"));
    assert.doesNotMatch(steps, /\son[a-z]+=|\sstyle=|<script|<iframe|javascript:/i, id + ": lesson content is cleaned");
    assert.match(read(id + "-data.js"), /"viz":"diagram"/, id);
    for (const m of read(id + "-data.js").matchAll(/"spec":"([^"]+)"/g)) {
      assert.match(m[1], /^\.\/board\/specs\/[a-z0-9-]+\.js$/, id + ": the flow loads from next/board/specs/");
      assert.ok(fs.existsSync(path.join(dir, m[1])), id + ": " + m[1] + " exists");
    }
  }
});

test("Week 2 uses the shared templates, the retrieval demos and the week's one flow", () => {
  for (const [id, own] of [["w02d1", "ingest"], ["w02d2", "dims"], ["w02d3", "hybrid"], ["w02d4", "faith"], ["w02d5", "harness"]]) {
    const s = read(id + ".html");
    for (const f of ["stepdiagram", "walkthrough", "rag"]) assert.match(s, new RegExp('src="viz/' + f + '\\.js"'), id + " loads viz/" + f);
    assert.doesNotMatch(s, /interactive-rag\.js|FDE_RAG_URL|rag-live/, id + ": no live search from a lesson");
    assert.match(s, /class="ix-(chunk|sim|retrieve|dims|precision|faith|ragas)"/, id + " keeps its retrieval demos");
    const steps = s.slice(s.indexOf('<div class="steps"'), s.indexOf("</main>"));
    assert.doesNotMatch(steps, /\son[a-z]+=|\sstyle=|<script|<iframe|javascript:/i, id + ": lesson content is cleaned");
    const data = read(id + "-data.js");
    assert.match(data, /"spec":"\.\/board\/specs\/w02-rag-pipeline\.js"/, id);
    assert.match(data, new RegExp('"start":"happy","runs":\\["happy","' + own + '"\\]'), id + " opens the flow on the simple run, with its own run beside it");
  }
  assert.match(read("w01d5.html"), /href="w02d1\.html"/, "Week 1 Day 5 leads to the new Week 2 Day 1");
});

test("Week 4 uses the shared templates, a flow per day and the Week 4 visualizer, with no placeholder notes", () => {
  // Dec 22: Week 4 moved to the approved draft (practice client Bramblewick Press), as Week 3 did in content PR 242.
  // Each day opens its own flow (board/specs/w04dN-flow.js) on its "happy" run; the old shared triage flow and the
  // current site's activities and crash-and-resume simulator stay on the old pages' history, not here.
  for (const d of [1, 2, 3, 4, 5]) {
    const id = "w04d" + d, s = read(id + ".html");
    for (const f of ["stepdiagram", "walkthrough"]) assert.match(s, new RegExp('src="viz/' + f + '\\.js"'), id + " loads viz/" + f);
    assert.match(s, new RegExp('src="viz/w4/' + id + '-viz\\.js"'), id + " loads its visualizer map");
    assert.doesNotMatch(s, /lesson-activities\.js|interactive-w4-checkpoint\.js|lesson-activity-host|activity-fallback|core-practice/, id + ": the current site's activities stay there");
    assert.doesNotMatch(s, /2463/, id + ": the program is the FDE program");
    const steps = s.slice(s.indexOf('<div class="steps"'), s.indexOf("</main>"));
    assert.doesNotMatch(steps, /\son[a-z]+=|\sstyle=|<script|<iframe|javascript:|<noscript/i, id + ": lesson content is cleaned");
    assert.doesNotMatch(steps, /class="slot-note"/, id + " (rewritten) has no placeholder notes");
    assert.ok(fs.existsSync(path.join(dir, "tools", "rewritten", id + ".md")), id + " has its rewrite note");
    const data = read(id + "-data.js");
    assert.match(data, /"viz":"diagram"/, id + " has its step diagram");
    assert.match(data, new RegExp('"spec":"\\./board/specs/' + id + '-flow\\.js"'), id + " opens its own flow");
    assert.match(data, /"start":"happy"/, id + " opens the flow on its simple run");
    assert.match(data, /"phase":"Agentic Systems"/, id);
    assert.match(data, /"project":"Juniper Vale Mutual Loss Desk, solo, Weeks 1 to 5"/, id);
    assert.ok(/window\.QUIZ = \{/.test(data) && JSON.parse(data.match(/window\.QUIZ = (\{.*\});/)[1]).questions.length === 6, id + " keeps its six checks");
    assert.match(s, /<details class="deep-dive"/, id + " keeps its optional depth outside Core 30");
    assert.match(s, /<aside class="cohort-note" data-cohort-note="2480" hidden>/, id + " carries the cohort 2480 note, hidden");
  }
  // Charles, Dec 30: 2480 has until Monday for Week 4, and demos Tuesday.
  for (const id of ["w04d1", "w04d5"]) assert.match(read(id + ".html"), /can come as late as the end of Monday, January 4, and the demo is Tuesday, January 5\..*is due Wednesday, January 6\./, id + " gives the 2480 dates");
  assert.match(read("w03d1.html"), /Week 3 pull request is due Thursday, December 24, at noon.*Week 4 one can come as late as the end of Monday, January 4\./);
  assert.match(read("w04d5.html"), /class="next" href="w05d1\.html"/, "Week 4 Day 5 leads to Week 5 Day 1");
  assert.match(read("w03d5.html"), /Week 4, Day 1, Teams of agents, and when one is enough/, "Week 3 Day 5 names the new Week 4 Day 1");
});

test("Week 3 uses the shared templates and a flow per day, and leaves placeholder notes for its practice widgets", () => {
  // Dec 22: this test used to require the week's one shared flow on all five days, so the approved draft's daily flows
  // could go missing with every test green. tests/w03-day-flows.test.cjs checks the daily flows themselves.
  for (const d of [1, 2, 3, 4, 5]) {
    const id = "w03d" + d, s = read(id + ".html");
    for (const f of ["stepdiagram", "walkthrough"]) assert.match(s, new RegExp('src="viz/' + f + '\\.js"'), id + " loads viz/" + f);
    assert.doesNotMatch(s, /interactive(-agents)?\.js|class="ix-(agent|mcp|transport|consent|handoff|frameworks|compress|paging)"/, id + ": the Week 3 widgets stay on the current lesson");
    const steps = s.slice(s.indexOf('<div class="steps"'), s.indexOf("</main>"));
    assert.doesNotMatch(steps, /\son[a-z]+=|\sstyle=|<script|<iframe|javascript:|<noscript/i, id + ": lesson content is cleaned");
    // a rewritten day (a note in next/tools/rewritten/) has no placeholder notes: next/tools/content-check.cjs fails on them
    if (fs.existsSync(path.join(dir, "tools", "rewritten", id + ".md"))) assert.doesNotMatch(steps, /class="slot-note"/, id + " (rewritten) has no placeholder notes");
    else assert.match(steps, /<p class="slot-note">[^<]* is coming to this page\.<\/p>/, id + " leaves a placeholder note for what isn't drawn yet");
    const data = read(id + "-data.js");
    assert.match(data, new RegExp('"spec":"\\./board/specs/' + id + '-flow\\.js"'), id + " opens its own flow");
    assert.match(data, /"start":"happy"/, id + " opens the flow on its simple run");
  }
  assert.match(read("w03d1.html"), /<details class="deep-dive" id="[^"]+" data-fig="[^"]+"><summary><span class="dd-t">/, "steps inside the lesson's optional-depth block stay optional");
  assert.match(read("w03d5.html"), /Source milestone · traced delivery/, "the source briefs are kept");
  assert.doesNotMatch(read("w03d2.html"), /read-only Python popup/, "the Python lab stays on the current lesson");
  assert.match(read("w02d5.html"), /class="next" href="w03d1\.html"/, "Week 2 Day 5 leads to the new Week 3 Day 1");
  assert.match(read("w03d5.html"), /class="next" href="w04d1\.html"/, "Week 3 Day 5 leads to Week 4 Day 1 in the new design");
});

test("every flow spec builds without errors, and each Week 2 to Week 5 start run exists", async () => {
  const core = await import(path.join(dir, "board", "flow3d-core.js"));
  for (const f of fs.readdirSync(path.join(dir, "board", "specs")).filter((f) => /\.js$/.test(f))) {
    const spec = (await import(path.join(dir, "board", "specs", f))).default;
    const m = core.buildModel(spec);
    assert.deepEqual(m.errors, [], f);
    if (f === "w02-rag-pipeline.js") for (const s of ["happy", "ingest", "dims", "hybrid", "faith", "harness"]) assert.ok(m.scenarios.some((x) => x.id === s), s);
    if (/^w04d[1-5]-flow\.js$/.test(f)) assert.ok(m.scenarios.some((x) => x.id === "happy"), f + ": the run each Week 4 day opens on");
    if (/^w05d[1-5]-flow\.js$/.test(f)) assert.ok(m.scenarios.some((x) => x.id === "happy"), f + ": the run each Week 5 day opens on");
  }
});

test("Week 5 uses the shared templates, a flow per day and the Week 5 visualizer, with no placeholder notes", async () => {
  // Dec 22: Week 5 moved to the approved draft (practice client Harrowmere Valley Rail), as Weeks 3 and 4 did. Each day
  // opens its own flow (board/specs/w05dN-flow.js) on its "happy" run. The old GraphRAG service flow and the decision
  // labs left the pages; the flow's spec stays in the library and still has to build.
  const core = await import(path.join(dir, "board", "flow3d-core.js"));
  const m = core.buildModel((await import(path.join(dir, "board", "specs", "w05-graphrag-service.js"))).default);
  assert.deepEqual(m.errors, [], "w05-graphrag-service.js");
  for (const d of [1, 2, 3, 4, 5]) {
    const id = "w05d" + d, s = read(id + ".html");
    for (const f of ["stepdiagram", "walkthrough"]) assert.match(s, new RegExp('src="viz/' + f + '\\.js"'), id + " loads viz/" + f);
    assert.match(s, new RegExp('src="viz/w5/' + id + '-viz\\.js"'), id + " loads its visualizer map");
    assert.doesNotMatch(s, /curriculum-week5\.js|lesson-activities\.js|lesson-activity-host|data-w5-lab|<svg[^>]*fde-archify/, id + ": no current-site scripts or hand-drawn figures");
    assert.doesNotMatch(s, /2463/, id + ": the program is the FDE program");
    const steps = s.slice(s.indexOf('<div class="steps"'), s.indexOf("</main>"));
    assert.doesNotMatch(steps, /\son[a-z]+=|\sstyle=|<script|<iframe|javascript:|<noscript/i, id + ": lesson content is cleaned");
    assert.doesNotMatch(steps, /class="slot-note"/, id + " (rewritten) has no placeholder notes");
    assert.ok(fs.existsSync(path.join(dir, "tools", "rewritten", id + ".md")), id + " has its rewrite note");
    const data = read(id + "-data.js");
    assert.match(data, /"viz":"diagram"/, id + " has its step diagram");
    assert.match(data, new RegExp('"spec":"\\./board/specs/' + id + '-flow\\.js"'), id + " opens its own flow");
    assert.match(data, /"start":"happy"/, id + " opens the flow on its simple run");
    assert.ok(/window\.QUIZ = \{/.test(data) && JSON.parse(data.match(/window\.QUIZ = (\{.*\});/)[1]).questions.length === 6, id + " keeps its six checks");
    assert.match(s, /<details class="deep-dive"/, id + " keeps its optional depth outside Core 30");
    // every link and file the page names exists
    for (const r of s.matchAll(/(?:href|src)="([^"#]+)/g)) {
      if (/^[a-z]+:/i.test(r[1])) continue;
      assert.ok(fs.existsSync(path.join(dir, r[1].split("?")[0])), id + ": " + r[1] + " exists");
    }
  }
  assert.match(read("w04d5.html"), /class="next" href="w05d1\.html"/, "Week 4 Day 5 leads to Week 5 Day 1");
  assert.match(read("w05d5.html"), /class="next" href="index\.html#week-6"[\s\S]*?Opens soon/, "Week 5 Day 5 leads to Week 6 on the curriculum page, not the old site");
  const pagesSrc = read("pages.js");
  for (const d of [1, 2, 3, 4, 5]) assert.match(pagesSrc, new RegExp('file: "w05d' + d + '\\.html"'), "w05d" + d + " is in pages.js");
});

test("every visual is in the template registry with a decision", () => {
  const reg = JSON.parse(read(path.join("viz", "registry.json")));
  assert.ok(reg.components.length >= 10);
  for (const c of reg.components) {
    assert.match(c.decision, /^(template|one-off)$/, c.id);
    for (const k of ["shows", "inputs"]) assert.ok(c[k], c.id + " needs " + k);
    assert.ok(Array.isArray(c.used_in) && Array.isArray(c.could_apply), c.id);
    if (c.decision === "one-off") assert.ok(c.why_one_off, c.id + " says why it is a one-off");
    for (const f of c.files) assert.ok(fs.existsSync(path.join(dir, "..", f)), c.id + ": " + f + " is missing");
  }
  for (const f of fs.readdirSync(path.join(dir, "viz")).filter((f) => /\.js$/.test(f))) {
    assert.ok(reg.components.some((c) => c.files.includes("next/viz/" + f)), "viz/" + f + " is not in the registry");
  }
});

test("the lesson step row stays one row and side-scrolls, whatever the day's step count", () => {
  const lcss = read("lesson.css");
  const ol = block(lcss, /\.stepper ol\s*\{/);
  assert.match(ol, /display:\s*flex/);
  assert.match(ol, /overflow-x:\s*auto/);
  assert.doesNotMatch(ol, /repeat\(\d+/, "a fixed column count wraps days with more steps");
  assert.match(lcss, /\.stepper li\s*\{[^}]*flex:\s*0 0 \d/, "one fixed card size on every day");
});

test("a walkthrough counts as seen once it shows, and the lesson tour runs once per learner", () => {
  const wt = read(path.join("viz", "walkthrough.js"));
  const startFn = wt.slice(wt.indexOf("function start("), wt.indexOf("var back = document.activeElement"));
  assert.match(startFn, /setDone\(id\)/, "marked seen when it opens, not only when it ends");
  assert.match(wt, /document\.cookie/, "a cookie keeps it seen where local storage will not write");
  const lj = read("lesson.js");
  assert.match(lj, /P\.ORDER\.some\(function \(d\) \{ return d !== DAY && P\.status\(d\) !== "none"; \}\)/);
});

test("lessons carry one position marker: the step row, with no clashing counters and no wide empty gutters", () => {
  const lcss = read("lesson.css");
  assert.match(lcss, /\.lede-where, \.step-kicker \{ display: none; \}/);
  for (const f of fs.readdirSync(dir).filter((x) => /^w\d\dd\d\.html$/.test(x))) {
    const s = read(f);
    assert.doesNotMatch(s, /stepper-cap|id="step-pos"/, f + ": the row's caption and its step count are gone");
    assert.doesNotMatch(s, /class="step core part"/, f + ": a part brief is a heading inside the next chapter, not a step of its own");
  }
  assert.match(lcss, /#step-count \{ position: absolute;[^}]*clip-path: inset\(50%\)/, "the count stays for screen readers");
  assert.match(lcss, /@media \(min-width: 1024px\) \{ \.read \{ max-width: none; margin-inline: 0; \} \}/);
  assert.doesNotMatch(lcss, /\.read \{ max-width: 54rem; margin-inline: auto; \}/);
});

test("the client lead page is the direction D client workspace (d/client.html), wired to the lead service", () => {
  const html = read("client-lead.html");
  // the client bar, tabs, workspace host, requirements, architecture and toasts
  const ids = ["cl-switch", "cl-sw-p", "cl-sw-w", "cl-due", "cl-t-work", "cl-t-req", "cl-t-arch",
    "cl-menu", "cl-p-work", "cl-p-req", "cl-p-arch", "sim", "sim-ws", "sim-live", "cl-toasts", "client-arch",
    // this page's own sign-in and not-open-yet gate, over the workspace only
    "cl-gate", "cl-gate-title", "cl-gate-body", "cl-gate-signin", "cl-gate-signin-btn", "cl-gate-retry", "cl-gate-retry-btn"];
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), "client-lead.html must keep #" + id);
  for (const gone of ["cl-starter", "cl-bell", "cl-npanel", "cl-bar-r"]) assert.ok(!html.includes(gone), gone + " is gone from the page");
  assert.match(html, /<div class="sim-ws" id="sim-ws" data-pane="list" data-view="chat">/, "the workspace host");
  assert.match(html, /<body data-page="client-lead"/);
  for (let w = 1; w <= 10; w++) assert.ok(html.includes(`<article class="cl-week" id="cl-w${w}" data-week="${w}"`), "requirements for Week " + w);
  const built = require(path.join(dir, "tools", "build-client-lead.cjs")).build();
  assert.ok(html.includes(built), "the requirements are what tools/build-client-lead.cjs writes from client-delivery-data.js (run it after editing the data)");
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scripts.indexOf("../assets/js/auth.js") < scripts.indexOf("../assets/js/ai-kit.js"));
  assert.ok(scripts.indexOf("../assets/js/ai-kit.js") < scripts.indexOf("client-lead.js?v=3"));
  assert.ok(!scripts.includes("../assets/js/client-lead.js"), "the next/ page runs its own workspace script");
  const js = read("client-lead.js");
  assert.deepEqual((js.match(/fetch\(([^)]*)\)/g) || []).map((c) => c.slice(0, 11)), ["fetch(run()"], "one fetch, to the program's service");
  assert.match(js, /String\(root\.FDE_RUN_URL \|\| ""\)/, "the service address comes from roster.js");
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|outerHTML/, "lead and learner words are set as text only");
  assert.match(js, /first email of the day gets an answer in 20 to 30 minutes, and later ones come faster, down to 5 to 10/, "the email view says when replies land");
  for (const route of ["/leads/state", "/leads/unread", "/leads/chat", "/leads/email", "/leads/tasks/tick", "/leads/show-trainer", "/leads/seen"]) assert.ok(js.includes('"' + route + '"'), route);
  // Sign-off is ticket verdicts by email (Charles, Dec 9), so the page no longer asks for a PR sign-off.
  assert.ok(!js.includes('"/leads/signoff"'), "no PR sign-off request");
  const lcss = read("client-lead.css");
  assert.doesNotMatch(lcss, /#[0-9a-f]{3,8}\b/i, "colours come from shell tokens only");
  for (const tok of new Set(lcss.match(/var\(--[a-z0-9-]+/g).map((v) => v.slice(4)))) {
    if (["--cl-compose-h", "--cl-top", "--cl-bar", "--cl-tabbar", "--cl-tabbar-lift", "--header-h", "--ask-lift", "--ws-rail", "--ws-side", "--cx-top"].includes(tok)) continue; // set by the page itself (--ws-*: client-layout.js, --cx-top: codex-review.js)
    assert.ok(css.includes(tok + ":"), "client-lead.css uses a shell token: " + tok);
  }
  // the design's three layouts: one pane on phones, rail and main from 768px, three columns from 1100px
  assert.match(lcss, /@media \(min-width: 768px\) \{\s*\.sim-ws \{ grid-template-columns: 280px minmax\(0, 1fr\); \}/);
  // Dec 18 (Charles approved the movable workspace): the learner can resize the two side columns; 288px and 300px stay the
  // usual widths when nothing is set (tests/next-client-layout.test.cjs pins the rest).
  assert.match(lcss, /@media \(min-width: 1100px\) \{\s*\.sim-ws \{ grid-template-columns: var\(--ws-rail, 288px\) minmax\(0, 1fr\) var\(--ws-side, 300px\); \}/);
  assert.match(lcss, /@container \(min-width: 640px\)/, "the open email gets wider margins when there is room");
  assert.doesNotMatch(lcss, /\.cl-(?:starter|sheet|barbtn|bell|npanel)|#cl-starter/, "no styles left from the starter prompt or the bell");
  assert.match(lcss, /prefers-reduced-motion/);
  assert.match(lcss, /forced-colors/);
});

test("the client lead workspace groups chat and email the way the design shows them", () => {
  const vm = require("node:vm");
  const box = {};
  vm.runInNewContext(read("client-lead.js"), box);
  const t = box.FDELeadWorkspace._test;
  assert.equal(t.threadKey("Re: RE:  Surge mornings"), "surge mornings");
  assert.equal(t.threadKey("Fwd: Surge Mornings"), "surge mornings");
  assert.equal(t.initials("Dana Whitfield"), "DW");
  assert.equal(t.initials(""), "?");
  const now = Date.UTC(2026, 11, 4, 18);
  const msgs = [
    { channel: "email", sender: "lead", subject: "Surge mornings", body: "a", at: now - 9e6 },
    { channel: "email", sender: "learner", subject: "Re: Surge mornings", body: "b", at: now - 8e6 },
    { channel: "email", sender: "learner", subject: "Quick question", body: "c", at: now - 7e6 },
    { channel: "chat", sender: "learner", body: "hi", at: now - 6e5 },
    { channel: "chat", sender: "learner", body: "one more", at: now - 5e5 },
    { channel: "chat", sender: "lead", body: "hello", at: now - 4e5 },
  ];
  const threads = t.groupThreads(msgs);
  assert.equal(threads.length, 2);
  assert.equal(threads[0].subject, "Quick question", "newest thread first");
  assert.equal(threads[1].msgs.length, 2, "a reply joins its thread");
  assert.ok(threads[1].fromLead && threads[1].fromMe && !threads[0].fromLead, "only threads with the lead's mail are in the inbox");
  const items = t.groupChat(msgs.filter((m) => m.channel === "chat"), now);
  assert.deepEqual(JSON.parse(JSON.stringify(items.map((i) => i.type))), ["day", "group", "group"], "same sender within five minutes is one group");
  assert.equal(items[1].msgs.length, 2);
  // the unread mark from the server's count: with one unread lead email, the mark sits before it
  assert.equal(t.markFromCount(msgs, "email", 0), now - 9e6);
  assert.equal(t.markFromCount(msgs, "email", 1), 0);
  assert.equal(t.usageWord({ chatToday: 3, chatCap: 40 }), "37 of 40 left");
  assert.equal(t.decisionOf("approved_with_conditions").w, "Approved with conditions");
  // the helpers: question detection, reply-time words, and the week's rhythm, now
  // Charles's (Dec 7): Monday plan, tickets by Tuesday, Wednesday on toward Friday's delivery
  assert.ok(t.isQuestion("what does done look like") && t.isQuestion("Is that ok?") && !t.isQuestion("Sounds good."));
  assert.equal(t.span(45), "about 45 min");
  assert.equal(t.span(20 * 60), "about a day");
  const r = t.rhythm(new Date(2026, 11, 2, 12).getTime()); // a Wednesday, noon
  assert.equal(new Date(r.ask).getDay(), 1);
  assert.equal(r.step, "due");
  const tue = t.rhythm(new Date(2026, 11, 1, 12).getTime()); // a Tuesday, noon: the tickets day
  assert.equal(new Date(tue.check).getDay(), 2);
  assert.equal(tue.step, "check");
  assert.equal(t.rhythm(new Date(2026, 10, 30, 8).getTime()).step, "ask", "Monday morning is planning");
  // a quoted reply travels as plain text and comes back as a quote
  assert.deepEqual(JSON.parse(JSON.stringify(t.splitQuote("> Dana Whitfield: the ask\n\nGot it"))), { quote: { who: "Dana Whitfield", text: "the ask" }, text: "Got it" });
});

test("Client links in next/ stay in next/: the lead page, its chat and email, and the client brief", () => {
  const nav = read("topnav.js");
  for (const h of ["client-lead.html#chat", "client-lead.html#email", "client-delivery.html"]) assert.ok(nav.includes(`"${h}"`), h);
  assert.doesNotMatch(nav, /ROOT \+ "client-/);
  // Lesson pages are generated; their builders move to the same-folder link once the Week 3 to 5 builder changes land.
  for (const p of pages.filter((f) => !/^w\d\dd\d\.html$/.test(f))) {
    const html = read(p);
    assert.doesNotMatch(html, /href="\.\.\/client-(lead|delivery)\.html/, p + " links the old client pages");
  }
});

test("the curriculum page runs a welcome tour once after sign-in, with a button to see it again", () => {
  const html = read("index.html");
  const hub = read("hub.js");
  assert.match(html, /href="viz\/walkthrough\.css"/);
  assert.ok(html.indexOf("viz/walkthrough.js") < html.indexOf("hub.js"));
  assert.match(html, /id="hub-tour"[^>]*hidden/);
  assert.match(hub, /firstVisit\("welcome"/);
  assert.match(hub, /start\("welcome"/);
  assert.match(hub, /signedIn\(\)/);
  for (const t of ["#hub-continue", "#wk-strip", 'data-menu="client"', 'data-menu="res"', ".client-icon", ".menu-btn", ".search-btn"]) assert.ok(hub.includes(t), t);
});

test("the curriculum page follows hub draft 3: one top bar, week tabs, one compact resources row", () => {
  const html = read("index.html");
  const hub = read("hub.js");
  const hcss = read("hub.css");
  for (const id of ["hub-today", "today-n", "today-line", "today-sub", "hub-continue", "hub-lead-half", "hub-lead-go", "hub-tour", "hub-weeks", "wk-strip", "wk-tabs", "wk-panels", "resources"]) {
    assert.ok(html.includes(`id="${id}"`), "index.html must keep #" + id);
  }
  assert.match(html, /id="wk-tabs" role="tablist"/);
  assert.match(html, /<noscript><ul id="resources">/, "the menu's links, for a browser with no JavaScript");
  assert.doesNotMatch(html, /class="hub-res"|id="hub-meter"/, "the old resources grid and progress bar are gone");
  // tabs: one per week, a real tablist with arrow keys; one tabpanel per week, ids week-N for older links
  for (const s of ['role="tab"', 'role="tabpanel"', "aria-selected", "aria-controls", '"ArrowRight"', '"ArrowLeft"', '"Home"', '"End"', 'id="week-', "FDE_weekOpen", "Opens soon"]) {
    assert.ok(hub.includes(s), "hub.js must keep " + s);
  }
  // draft 3 (Dec 9): the client column went; the top bar's right half links the lead page (tests/next-hub-week-cards.test.cjs)
  assert.match(hub, /client-lead\.html#requirements/);
  assert.doesNotMatch(hub, /client-delivery\.html/, "no link to the old client page");
  assert.doesNotMatch(hub, /Ask about this week/, "the Ask bubble carries the week on show instead");
  assert.match(read("ask.js"), /document\.body\.getAttribute\("data-ask-week"\)/);
  for (const s of ["data-ask-week", "Milestone", "fde-learner-progress", "fde-lead-info"]) assert.ok(hub.includes(s), s);
  assert.doesNotMatch(hcss, /#[0-9a-f]{3,8}\b/i, "colours come from shell tokens only");
  assert.match(hcss, /--hub-max: var\(--maxw\)/);
  assert.match(read("shell.css"), /--maxw: 1240px/);
  assert.match(hcss, /\.wk-tab:focus-visible/);
  execFileSync(process.execPath, [path.join(dir, "tools", "build-hub-core.cjs"), "--check"], { stdio: "pipe" });
});

test("trainers preview locked weeks: the curriculum page links their days and lesson links stay live", () => {
  const ow = read("open-weeks.js"), hub = read("hub.js");
  assert.match(ow, /FDE_canPreview = function \(\) \{ return role\(\) === "trainer"; \}/);
  assert.match(ow, /if \(role\(\) === "trainer"\) return;/, "trainers keep links to locked weeks");
  assert.match(hub, /\(open\(w\) \|\| preview\(\)\) && have\[/, "the curriculum page links a locked week's days for trainers");
});

test("the page leaves room at its end for the floating Ask and video buttons", () => {
  assert.match(read("ask.css"), /body:has\(\.ask-fab\), body:has\(\.dv-fab\) \{ padding-bottom: calc\(80px/);
});

test("a disabled button looks disabled", () => {
  assert.match(read("shell.css"), /\.btn:disabled, \.btn\[aria-disabled="true"\] \{ background: var\(--surface-2\); color: var\(--text-muted\)/);
});

test("a step diagram whose boxes start at step 1 opens on step 1, and only days with box details invite a pick", () => {
  const sd = read(path.join("viz", "stepdiagram.js"));
  const lift = sd.match(/ {6}var steps = drawn\[p\][^\n]*\n {6}if \(steps\.length\)[^\n]*\n/);
  assert.ok(lift, "set() lifts the step to the first drawn one");
  const run = new Function("drawn", "p", "s", lift[0] + "return s;");
  const items = (ks) => [{ items: ks.map((k) => ({ step: k })) }];
  assert.equal(run(items([1, 2, 2, 3]), 0, 0), 1, "a Week 5 diagram opens on step 1, not a blank step 0");
  assert.equal(run(items([1, 2, 3]), 0, 2), 2, "a later step is kept");
  assert.equal(run(items([0, 1]), 0, 0), 0, "a diagram with step 0 boxes still opens on 0");
  assert.equal(run(items([]), 0, 0), 0, "an empty diagram keeps the asked step");
  assert.match(read("lesson.js"), /return n\.detail; \}\); \}\) \? " Pick an underlined box for its detail\." : ""/);
});

test("a week-long flow opens on the day's own run: the saved run is read before mounting, which reports and saves its first run", () => {
  const js = read("lesson.js");
  const saved = js.indexOf("var saved = ls()[runKey()];"), mount = js.indexOf("board = m[0].mount(");
  assert.ok(saved > 0 && mount > 0 && saved < mount, "saved run read before the board mounts");
  assert.match(js, /else if \(BOARDS\[boardIdx\]\.start\) board\.useVariant\(BOARDS\[boardIdx\]\.start\)/);
  assert.match(js, /st\[runKey\(\)\] = \{ s: info\.scenario, v: info\.variant, p: 1 \}/, "a run is saved with the marker");
  assert.match(js, /if \(saved && \(!saved\.p \|\|/, "a run saved before the marker is ignored");
});

test("lessons link only inside next/: placeholders say what is coming, and sources open outside links in a new tab", () => {
  const files = fs.readdirSync(dir).filter((x) => /^w\d\dd\d\.html$/.test(x));
  assert.ok(files.length >= 25);
  for (const f of files) {
    const s = read(f);
    for (const m of s.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>/g)) {
      const href = m[1];
      if (/^https:\/\//.test(href)) assert.match(m[0], /target="_blank" rel="noopener"/, f + ": " + href + " opens in a new tab");
      else assert.ok(!href.startsWith("../") && !/^[a-z]+:/i.test(href) && !href.startsWith("/"), f + ": links an old or outside page: " + href);
    }
    assert.doesNotMatch(s, /the current lesson<\/a>|stays on <a/, f + ": no pointer back to the current site");
    assert.match(s, /<h3 class="sub-h">Sources and further reading<\/h3><ul class="sources"><li>/, f + " lists its sources on the page");
    assert.match(s, /<a class="next" href="(w\d\dd\d\.html|index\.html#week-\d+)"/, f + ": the next day is a next/ page");
  }
  assert.match(read("w01d2.html"), /<div class="part-brief"><p class="part-k">Part 2<\/p><h3 class="part-h">/, "Day 2's part brief opens its next chapter");
  // every day's line points at its own week, under the name its layout gives it: lede-where off the board, lede-line on it
  for (const f of files) assert.match(read(f), new RegExp(`<p class="lede-(?:where|line)"><a href="index\\.html#week-${+f.slice(1, 3)}">`), f + ": the day line points at its own week");
});

test("the hub and client pages send News to the new news page", () => {
  for (const f of ["index.html", "client-lead.html"]) {
    const s = read(f);
    assert.match(s, /<a href="news\.html" data-nav="news">News<\/a>/, f + ": News goes to news.html");
    assert.doesNotMatch(s, /market-brief\.html/, f + ": no link to the old market brief");
  }
});

test("Go deeper reading opens in place under its chapter, and required chapters show in full", () => {
  const files = fs.readdirSync(dir).filter((x) => /^w\d\dd\d\.html$/.test(x));
  let n = 0;
  for (const f of files) {
    const s = read(f);
    assert.doesNotMatch(s, /class="step deep"/, f + ": no Go deeper step of its own");
    // split on the page's steps only: a chapter can hold nested sections (its cloud panes) before its deep dives
    for (const c of s.split(/<section (?=class="step)/).slice(1)) {
      const k = (c.match(/<details class="deep-dive"/g) || []).length;
      if (!k) continue;
      // a rewritten day's one Go deeper holds several topics, each under an h3.dd-sub heading
      n += Math.max(k, k - 1 + (c.match(/<h3 class="dd-sub"/g) || []).length);
      assert.match(c, /^class="step core/, f + ": a deep dive sits inside a required chapter");
      assert.match(c, /<div class="deeper"><h3 class="deeper-h">Go deeper, optional<\/h3><details class="deep-dive"/, f + ": deep dives sit under one Go deeper heading");
    }
  }
  assert.ok(n >= 60, "the lessons' deep dives (topics, on a rewritten day) were all moved in place (" + n + ")");
  const js = read("lesson.js"), css = read("lesson.css");
  assert.doesNotMatch(js, /more-btn|data-collapsed|isDeep|deeper-list/, "no cut chapters and no Go deeper steps in the script");
  assert.match(js, /var dd = target\.closest && target\.closest\("details\.deep-dive"\);\s*if \(dd\) dd\.open = true;/, "a link into a deep dive opens it");
  assert.match(js, /stepsEl\.addEventListener\("toggle", function \(e\) \{/, "opening a deep dive moves the figure");
  assert.doesNotMatch(css + read("demos.css"), /data-collapsed|\.more-btn|^\.deep \{/m, "no styles for cut chapters or deep steps");
  assert.ok(JSON.parse(read(path.join("viz", "registry.json"))).components.some((t) => t.id === "deep-dive"), "deep-dive is a registered template");
});

test("the top bar never stacks the signed-in badge over the links, and the lesson Next button fits a phone", () => {
  const nav = read("topnav.css"), badge = read("learner.css"), lesson = read("lesson.css");
  assert.match(badge, /\.av-btn \{\s*display: inline-grid; place-items: center; width: 44px; height: 44px;/, "the signed-in avatar is one 44px button at every width");
  assert.doesNotMatch(badge, /\.id-badge \.id-name/, "no name in the top bar: it sits in the avatar menu");
  assert.match(nav, /@media \(min-width: 760px\) and \(max-width: 859px\) \{[^}]*--header-h: 96px;[^]*?\.nm \.topnav \{ order: 3; flex: 1 0 100%/, "the links take their own row up to 859px");
  assert.match(nav, /@media \(min-width: 640px\) and \(max-width: 959px\) \{\s*\.nm \.search-btn \.lbl, \.nm \.search-btn kbd \{ display: none; \}/, "Search is icon-only up to 959px");
  assert.match(lesson, /\.step-nav \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/, "the step nav column can shrink to the screen");
  assert.match(lesson, /\.nav-row \.btn span \{ min-width: 0; overflow: hidden; text-overflow: ellipsis;/, "a long Next title ends in an ellipsis");
});

test("the step count read to screen readers matches the stepper's numbered dots", () => {
  const js = read("lesson.js");
  assert.match(js, /el\.textContent = n < 0 \? "Introduction, before step 1 of " \+ total : "Step " \+ \(n \+ 1\) \+ " of " \+ total;/);
  assert.doesNotMatch(js, /"Step " \+ \(pathSteps\.indexOf/, "the opening section is not counted as a step");
});

test("AC-PIN-1: Week 1's pinned ask is Dana's quick proof of concept, with no ticket id, as the lead service has it", () => {
  const vm = require("node:vm");
  const data = {};
  vm.runInNewContext(read("client-lead-data.js"), { window: data });
  const pin = data.CLIENT_LEAD.weeks["1"].pin;
  assert.ok(pin, "week 1 carries the lead service's ask");
  assert.equal(pin.id, "Week 1");
  assert.equal(pin.title, "Show me something quick");
  assert.match(pin.request, /^Give it a claim and its policy, ask it a few questions/);
  assert.doesNotMatch(JSON.stringify(pin), /JVM-\d/, "no ticket id in the pinned ask");
  const box = {};
  vm.runInNewContext(read("client-lead.js"), box);
  const pinned = box.FDELeadWorkspace._test.pinnedAsk;
  assert.deepEqual(JSON.parse(JSON.stringify(pinned({ askLine: "FNOL assistant", pin }, null, "full text"))), { line: pin.title, full: pin.request }, "no live ask: the pin, not the FNOL line");
  assert.deepEqual(JSON.parse(JSON.stringify(pinned({ askLine: "x", pin }, { title: "Live", request: "Live request" }, ""))), { line: "Live", full: "Live request" }, "the live ask still wins");
  assert.deepEqual(JSON.parse(JSON.stringify(pinned({ askLine: "Week 2 line" }, null, "Week 2 full"))), { line: "Week 2 line", full: "Week 2 full" }, "weeks without a pin keep the one-line ask");
});

test("lesson footers no longer call the site a staging copy beside the old lesson", () => {
  const lessons = files.filter((f) => /^w\d{2}d\d\.html$/.test(f));
  assert.ok(lessons.length >= 25, "found the lesson pages");
  for (const f of lessons.concat(["tools/lesson.tpl.html"])) {
    assert.doesNotMatch(read(f), /staged beside the current lesson|while the new site is built/, f);
  }
  const m = /<div class="wrap"><p>FDE program · (Week \d+ Day \d)<\/p><\/div>/.exec(read("w01d1.html"));
  assert.ok(m && m[1] === "Week 1 Day 1", "Week 1 Day 1 footer names its day");
});

test("Previous and Next say one word; Next toward a chapter's practice reads Practice and is drawn differently (Charles, Dec 9)", () => {
  const js = read("lesson.js"), css = read("lesson.css");
  assert.doesNotMatch(js, /var label = "Next: " \+ titleOf\(next\)/, "the step title is no longer the button's text");
  assert.match(js, /word = tryNext \? "Practice" : "Next"/);
  assert.match(js, /aria-label="' \+\s*word \+ ": " \+ esc\(titleOf\(next\)\)/, "the full title is still the button's accessible name");
  assert.match(js, /\(tryNext \? "btn-try" : "btn-primary"\)/, "an outline button toward a practice, the filled one otherwise");
  assert.match(js, /"Skip to step " \+ \(t \+ 1\)/, "skip names the step number, as the stepper's dot does");
  assert.match(js, /"Back to step " \+ \(miss\[0\]\.n \+ 1\)/);
  assert.match(css, /\.nav-row \.btn-try \{ background: transparent; color: var\(--accent-ink\); border: 2px solid var\(--accent\); \}/);
  for (const id of ["w01d2", "w02d2"]) {
    const html = read(id + ".html");
    assert.match(html, /<section class="step try" id="[^"]+" data-zone="[a-z]+"[^>]* data-path /, id + " has a practice step on the Next path");
    assert.doesNotMatch(html.match(/<section class="step try"[^>]*>/g).join(""), /data-core|\bcore\b/, id + ": a practice step is not a chapter");
  }
});

// For ten minutes after a publish a browser may hold the old script. An old lesson.js on a new page shows a saved note as
// an empty box, and typing there replaced the note. A new address means the new page can't get the old script.
test("AC-SWITCH-1: no page asks for lesson.js or client-lead.js at the address the old site used", () => {
  const dir = path.join(__dirname, "..", "next"), pages = fs.readdirSync(dir).filter((f) => f.endsWith(".html"));
  let seen = 0;
  for (const f of pages) for (const m of fs.readFileSync(path.join(dir, f), "utf8").matchAll(/<script src="((?:lesson|client-lead)\.js[^"]*)"/g)) { seen++; assert.match(m[1], /\.js\?v=\d+$/, f); }
  assert.ok(seen >= 26, "the lesson pages and the client page");
});
