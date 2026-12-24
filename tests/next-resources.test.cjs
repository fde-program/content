"use strict";
// Resource pages in next/: checks the shared next-shell test doesn't cover.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "next", f), "utf8");

test("News works out today from the learner's clock, not a fixed date", () => {
  const js = read("news.js"), data = read("news-data.js");
  assert.doesNotMatch(data, /NEWS_TODAY/, "news-data.js sets no fixed today");
  assert.doesNotMatch(js, /NEWS_TODAY/);
  assert.match(js, /new Date\(\)/);
  assert.match(js, /function passed\(k\) \{ return daysTo\(k\.date\) < 0; \}/, "a date counts as passed only once it is behind today");
  assert.doesNotMatch(js, /k\.passed/, "the stored passed flag is not used");
});

test("Coding prep writes every problem into the page, each with a new-tab LeetCode link and a data-only row", () => {
  const html = read("coding-prep.html");
  const rows = html.match(/<li class="cd-prob"[^>]*>/g) || [];
  assert.ok(rows.length >= 60, "problem rows are in the page: " + rows.length);
  for (const r of rows) assert.match(r, /data-slug="[a-z0-9-]+" data-n="[^"]+" data-p="[^"]*" data-d="[emh]"/, r);
  const lc = html.match(/<a [^>]*data-lc>/g) || [];
  assert.equal(lc.length, rows.length, "one LeetCode link per row");
  for (const a of lc) assert.match(a, /^<a href="https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/" target="_blank" rel="noopener" data-lc>$/, a);
  const inline = (html.match(/<script>window\.PR = ([\s\S]*?);<\/script>/) || [])[1];
  assert.ok(inline, "the page keeps its small inline data");
  assert.doesNotMatch(inline, /https?:/, "the inline data carries no addresses");
  assert.match(read("practice.js"), /\$\("#cd-sh-lc", sheet\)\.href = \$\("\[data-lc\]", row\)\.href;/, "the partner takes its link from the row");
});

test("no resource page keeps a preview banner or a link to the old simulator", () => {
  const html = read("ai-interview.html");
  assert.doesNotMatch(html, /sim-banner|gauntlet\.html/, "ai-interview.html: no banner or old-page link");
  assert.doesNotMatch(read("index.html"), /sim-banner/, "index.html: no banner");
});

test("live.js is the one way resource pages send, to the program's service and listed paths only", () => {
  const js = read("live.js");
  assert.match(js, /var RUN = String\(window\.FDE_RUN_URL \|\| ""\)/, "the address comes from roster.js");
  const calls = js.match(/fetch\(([^,)]*)/g) || [];
  assert.deepEqual(calls, ["fetch(RUN + path"], "one fetch, to the service");
  assert.match(js, /if \(PATHS\.indexOf\(path\) < 0\) return Promise\.reject/, "unlisted paths are refused");
  assert.deepEqual(JSON.parse((js.match(/var PATHS = (\[[^\]]*\]);/) || [])[1]), ["/track", "/coach/brief", "/coach/start", "/coach/message", "/design/assignment", "/session", "/interview/start", "/judge", "/interview/finish", "/collab/start", "/collab/message", "/collab/finish", "/design/scenarios", "/design/start", "/design/clarify", "/design/snapshot", "/design/submit", "/design/followup", "/design/resume"], "listed paths");
  assert.doesNotMatch(js, /\?code=|[?&]code=/, "the code never goes in the address");
  for (const f of ["live.js", "practice.js", "sd-brief.js"]) assert.doesNotMatch(read(f), /console\./, f + " logs nothing");
  // the resource pages' own scripts send nothing themselves (the top bar and lesson pages have their own checks)
  for (const f of ["practice.js", "news.js", "news-data.js", "sd-brief.js"]) assert.doesNotMatch(read(f), /\bfetch\(/, f + " sends nothing itself");
});

test("live.js sends every path that a page script posts through it", async () => {
  const next = path.join(__dirname, "..", "next");
  const callers = fs.readdirSync(next).filter((f) => f.endsWith(".js") && f !== "live.js" && read(f).includes("FDE_LIVE"));
  const posts = callers.flatMap((f) => [...read(f).matchAll(/\.post\(\s*([^\s,)]+)/g)].map((m) => ({ file: f, argument: m[1] })));
  assert.ok(posts.length > 0, "found the scripts that post through live.js");
  const unreadable = posts.filter((p) => !/^"\/[^"]+"$/.test(p.argument));
  assert.deepEqual(unreadable, [], "each path is written out in its call, so this test can read it");

  const window = { FDE_RUN_URL: "https://program.test" }, sent = [];
  const fetch = async (url) => { sent.push(url); return { ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => ({}) }; };
  vm.runInNewContext(read("live.js"), { window, fetch });
  const refused = new Set();
  for (const { file, argument } of posts) await window.FDE_LIVE.post(JSON.parse(argument), {}).catch(() => refused.add(file + " " + argument));
  assert.deepEqual([...refused], []);
  assert.deepEqual(sent, posts.map((p) => "https://program.test" + JSON.parse(p.argument)));
});

test("the survey sends the current survey's record through live.js, with no preview banner left", () => {
  const html = read("survey.html"), js = read("practice.js");
  assert.doesNotMatch(html, /sim-banner|weeks\/w01\/survey\.html/, "no banner or old-page link");
  assert.match(html, /<script src="\.\.\/assets\/js\/roster\.js"><\/script>\n<script src="\.\.\/assets\/js\/auth\.js"><\/script>\n<script src="learner\.js"><\/script>\n<script src="live\.js"><\/script>\n<script src="practice\.js"><\/script>/);
  assert.match(js, /live\.post\("\/track", rec\)/);
  assert.match(js, /id: "survey-w" \+ PR\.week, type: "survey", trainee: trainee, week: PR\.week/, "the record id carries no access code");
  assert.doesNotMatch(js, /"survey-w" \+ PR\.week \+ "-"/, "nothing joins the code onto the id");
});

test("the coding thinking partner talks to /coach through live.js, with the code only in the body", () => {
  const html = read("coding-prep.html"), js = read("practice.js");
  assert.doesNotMatch(html, /sim-banner|\.\.\/coding-prep\.html/, "no banner or old-page link");
  assert.match(html, /<script src="live\.js"><\/script>\n<script src="practice\.js"><\/script>/);
  const posts = js.match(/\.post\("[^"]+", \{[^}]*\}/g) || [];
  assert.deepEqual(posts.filter((p) => p.includes('"/coach/')).map((p) => p.slice(0, p.indexOf(","))).sort(), ['.post("/coach/brief"', '.post("/coach/message"', '.post("/coach/start"'].sort());
  for (const p of posts.filter((p) => p.includes("/coach/"))) assert.match(p, /\{ (passcode: (who\(\)|code), slug: slug|sessionId: sidFor\(slug\), text: text, code: )/, p);
  assert.doesNotMatch(js, /save\("[^"]*" \+ (who\(\)|code)|sids\[(who\(\)|code)\]/, "no stored key is built from the access code");
  assert.doesNotMatch(js, /Preview: the thinking partner/, "the preview note is gone");
});

test("System design loads each week's brief through live.js and starts challenges on the new AI interview page", () => {
  const html = read("system-design.html"), js = read("sd-brief.js");
  assert.doesNotMatch(html, /gauntlet\.html|Draft: no network calls/, "no old-page link or draft placeholder");
  assert.equal((html.match(/data-sd-brief>/g) || []).length, 8, "a brief slot for weeks 1 to 8");
  assert.equal((html.match(/href="ai-interview\.html" data-sd-start>/g) || []).length, 8);
  assert.match(html, /<script src="live\.js"><\/script>\n<script src="sd-brief\.js"><\/script>/);
  assert.match(js, /L\.post\("\/design\/assignment", body\)/);
  assert.match(js, /var body = \{ w: w \}, code = L\.code\(\);\n\s+if \(code\) body\.code = code;/, "the code goes only in the body");
  assert.match(js, /x\.protocol === "https:"/, "a source link from the service must be https");
  assert.match(js, /target="_blank" rel="noopener"/);
});

test("the AI interview runs on the program through live.js: the code only in /session and /interview/start bodies", () => {
  const html = read("ai-interview.html"), js = read("practice.js");
  assert.match(html, /<script src="live\.js"><\/script>\n<script src="\.\.\/assets\/gauntlet\/js\/stt\.js"><\/script>\n<script src="practice\.js"><\/script>/);
  const posts = (js.match(/\.post\("[^"]+", [^)]*\)/g) || []).filter((p) => /"\/(session|interview|judge)/.test(p));
  assert.deepEqual(posts.map((p) => p.slice(0, p.indexOf(","))).sort(), ['.post("/interview/finish"', '.post("/interview/start"', '.post("/judge"', '.post("/session"'].sort());
  assert.match(js, /L\.post\("\/session", \{ passcode: code \}\)/);
  assert.match(js, /L\.post\("\/interview\/start", \{ passcode: L\.code\(\), days: /);
  assert.match(js, /body = \{ interviewId: iv\.id, questionId: r\.q\.id, transcript: r\.text, delivery: r\.delivery \}/, "judging carries the interview id, not the code");
  assert.match(js, /\.post\("\/interview\/finish", \{ interviewId: iv\.id \}\)/);
  assert.doesNotMatch(js, /Draft: no microphone is used|This draft does not score/, "the interview preview notes are gone");
});

test("the Collaborator chat runs on the program through live.js: the code only in the /collab/start body", () => {
  const html = read("ai-interview.html"), js = read("practice.js");
  const posts = (js.match(/\.post\("[^"]+", [^)]*\)/g) || []).filter((p) => /"\/collab\//.test(p));
  assert.deepEqual(posts.map((p) => p.slice(0, p.indexOf(","))).sort(), ['.post("/collab/finish"', '.post("/collab/message"', '.post("/collab/start"']);
  assert.match(js, /L\.post\("\/collab\/start", \{ passcode: L\.code\(\), days: /);
  assert.match(js, /L\.post\("\/collab\/message", \{ sessionId: cb\.id, text: t \}\)/, "messages carry the chat id, not the code");
  assert.match(js, /L\.post\("\/collab\/finish", \{ sessionId: cb\.id \}\)/);
  assert.match(html, /data-screen="cchat"/);
  assert.match(html, /data-screen="cresults"/);
  assert.doesNotMatch(js, /this draft has no chat to show/, "the chat preview note is gone");
  assert.match(js, /<div class="cb-body">' \+ rich\(m\.t\) \+ "<\/div>/, "chat text goes through rich()");
  assert.match(js, /esc0\(\(m\[2\] \|\| ""\)/, "code blocks are escaped");
});

test("the System design simulator runs on the program through live.js, with the drawing canvas served from this site", () => {
  const html = read("ai-interview.html"), js = read("practice.js");
  const posts = (js.match(/\.post\("[^"]+", [^)]*\)/g) || []).filter((p) => /"\/design\/(?!assignment)/.test(p));
  assert.deepEqual(posts.map((p) => p.slice(0, p.indexOf(","))).sort(), ['.post("/design/clarify"', '.post("/design/followup"', '.post("/design/resume"', '.post("/design/resume"', '.post("/design/resume"',
    '.post("/design/scenarios"', '.post("/design/snapshot"', '.post("/design/snapshot"', '.post("/design/start"', '.post("/design/submit"'].sort());
  // save and resume: the code travels only in the body of /design/resume, never in a URL
  for (const p of posts.filter((p) => /resume/.test(p))) assert.match(p, /\{ passcode: (code|L\.code\(\)|L0\.code\(\))(?:[,\s}]|$)/, p + " carries the code in its body");
  assert.match(js, /L\.post\("\/design\/scenarios", \{ passcode: code, track: sd\.track \}\)/);
  assert.match(js, /L\.post\("\/design\/start", \{ passcode: L\.code\(\), scenarioId: /);
  for (const p of posts.filter((p) => /clarify|snapshot|submit|followup/.test(p))) {
    assert.match(p, /\{ sessionId: sd\.id, /, p + " carries the session id");
    assert.doesNotMatch(p, /passcode|code\(\)/, p + " carries no code");
  }
  assert.match(html, /data-screen="scen"/);
  // the waits between system design steps each have their screen (a missing one throws on show)
  for (const n of ["reviewing", "dscoring"]) assert.match(html, new RegExp('data-screen="' + n + '"'));
  assert.doesNotMatch(js, /This draft does not load it|the client answers on the live site|This draft has no critics/, "the simulator preview notes are gone");
  // the canvas comes only from this site's own copy, loaded when a session opens
  assert.match(js, /var base = new URL\("\.\.\/assets\/vendor\/", document\.baseURI\)\.href;/);
  assert.match(js, /window\.EXCALIDRAW_ASSET_PATH = base \+ "excalidraw\/0\.17\.6\/";/, "Excalidraw fetches its fonts from this site, not a CDN");
  const vendor = (f) => path.join(__dirname, "..", "assets", "vendor", f);
  const sha = (f) => require("node:crypto").createHash("sha256").update(fs.readFileSync(vendor(f))).digest("hex");
  const pinned = {
    "react/18.2.0/react.production.min.js": "4b4969fa4ef3594324da2c6d78ce8766fbbc2fd121fff395aedf997db0a99a06",
    "react-dom/18.2.0/react-dom.production.min.js": "21758ed084cd0e37e735722ee4f3957ea960628a29dfa6c3ce1a1d47a2d6e4f7",
    "excalidraw/0.17.6/excalidraw.production.min.js": "27b133f845543f091aa518924b5b2fdd7eb52a9e490de100b9bc3bfd2ae2f314",
  };
  for (const [f, h] of Object.entries(pinned)) {
    assert.ok(js.includes('one("' + f + '")'), f + " is the file loaded");
    assert.equal(sha(f), h, f + " is the npm package's file, unchanged");
  }
  for (const f of ["react/18.2.0/LICENSE", "react-dom/18.2.0/LICENSE", "react/18.2.0/SOURCE.md", "react-dom/18.2.0/SOURCE.md", "excalidraw/0.17.6/SOURCE.md", "excalidraw/0.17.6/LICENSE", "excalidraw/0.17.6/excalidraw.production.min.js.LICENSE.txt"]) {
    assert.ok(fs.existsSync(vendor(f)), "assets/vendor/" + f);
  }
  assert.equal(sha("excalidraw/0.17.6/LICENSE"), "1352d204fdb90d5e482c13139d848bc2c9300a9a7de358a0a558a23e72d0d8be", "Excalidraw's MIT notice from its v0.17.6 tag");
  const sums = fs.readFileSync(vendor("excalidraw/0.17.6/SHA256SUMS"), "utf8").trim().split("\n");
  assert.ok(sums.length > 50, "every Excalidraw file is listed");
  for (const line of sums) {
    const [h, f] = line.split(/\s+/);
    assert.equal(sha("excalidraw/0.17.6/" + f), h, f);
  }
  assert.doesNotMatch(html, /<script[^>]+(react|excalidraw)/i, "the canvas is not loaded on every visit");
  // a scenario's source link is a new-tab https link only
  assert.match(js, /var ok = u && u\.protocol === "https:" && !u\.username && !u\.password;/);
  assert.match(js, /target="_blank" rel="noopener">/);
  assert.match(js, /\/\^\[a-z0-9-\]\{1,80\}\$\/\.test\(want\)/, "the ?sd= id is checked before use");
});

test("the interview's Save as PDF draws the report in the browser with this site's copy of jsPDF, loaded on the press", () => {
  const html = read("ai-interview.html"), js = read("practice.js");
  const vendor = (f) => path.join(__dirname, "..", "assets", "vendor", "jspdf", "4.2.1", f);
  const crypto = require("node:crypto");
  const file = fs.readFileSync(vendor("jspdf.umd.min.js"));
  assert.equal(crypto.createHash("sha256").update(file).digest("hex"), "e6551fcdc32f09d6853b2c5126d18d01d9447e0da618a41a11ebeee0f6c20d54", "the npm package's file, unchanged");
  assert.ok(js.includes('PDF_SRI = "sha256-' + crypto.createHash("sha256").update(file).digest("base64") + '"'), "the script tag checks the same file");
  assert.match(js, /new URL\("\.\.\/assets\/vendor\/jspdf\/4\.2\.1\/jspdf\.umd\.min\.js", document\.baseURI\)/);
  for (const f of ["LICENSE", "SOURCE.md", "SHA256SUMS"]) assert.ok(fs.existsSync(vendor(f)), "assets/vendor/jspdf/4.2.1/" + f);
  for (const line of fs.readFileSync(vendor("SHA256SUMS"), "utf8").trim().split("\n")) {
    const [h, f] = line.split(/\s+/);
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(vendor(f))).digest("hex"), h, f);
  }
  assert.doesNotMatch(html, /<script[^>]+jspdf/i, "the PDF maker is not loaded on every visit");
  assert.match(js, /loadPdf\(\)\.then\(function \(J\) \{ pdfReport\(J, R\)\.save\(R\.file\);/, "it downloads under a set name, no print window");
  assert.doesNotMatch(js, /window\.print\(/, "no print dialog");
  assert.match(js, /"mock-interview-" \+/, "file name: mock-interview-W1-W2-<initials>.pdf");
});

test("the curriculum page, the resource pages, News and the top bar link only to pages in next/", () => {
  // Lesson pages have their own check in next-shell.test.cjs; the client pages and the staging shell are listed below.
  const own = ["index.html", "news.html", "atlas.html", "ai-interview.html", "system-design.html", "coding-prep.html", "survey.html",
    "persona-communications.html", "certifications.html", "alt-research.html", "alt-research-example.html",
    "delivery-track.html", "estimating-delivery.html"];
  const old = /(?:href=|\.href = )["']\.\.\/(?!assets\/)[^"'#?]*(?:\.html|\/)["'#?]/;
  for (const f of own) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", "next", f)), f);
    assert.doesNotMatch(read(f), old, f + " links an old page");
  }
  for (const f of ["practice.js", "sd-brief.js", "news.js", "reading.js", "hub.js", "topnav.js"]) assert.doesNotMatch(read(f), old, f + " builds an old-page link");
  const nav = read("topnav.js");
  assert.doesNotMatch(nav, /ROOT|gauntlet|atlas\/index|weeks\//, "the top bar's resource links stay in next/");
  for (const h of ["ai-interview.html", "system-design.html", "coding-prep.html", "atlas.html", "survey.html", "persona-communications.html",
    "estimating-delivery.html", "delivery-track.html", "certifications.html", "alt-research.html"]) {
    assert.ok(nav.includes('"' + h + '"'), "top bar: " + h);
    assert.ok(fs.existsSync(path.join(__dirname, "..", "next", h)), h + " exists in next/");
  }
});

// Runs news.js against one week of news-data.js with a bare stand-in for the page, and returns the cards' HTML.
function renderNewsWeek(week) {
  const vm = require("node:vm");
  const els = {};
  const el = (k) => els[k] || (els[k] = {
    innerHTML: "", textContent: "", hidden: false, value: "",
    querySelector: (s) => el(k + " " + s), querySelectorAll: () => [],
    addEventListener() {}, setAttribute() {}, getAttribute: () => "", closest: () => null, focus() {},
  });
  const ctx = { window: { NEWS: [week], PAGES: [], WEEKS: [] }, document: { getElementById: (id) => el("#" + id) }, URL, Date, Math, String, JSON };
  ctx.window.window = ctx.window;
  vm.runInNewContext("var window = this.window, document = this.document;\n" + read("news.js"), ctx);
  return el("#nw #nw-lead").innerHTML + el("#nw #nw-list").innerHTML;
}

test("News links each story to its article only when it has a safe https source, in a new tab; no dead # links", () => {
  const js = read("news.js"), html = read("news.html");
  assert.doesNotMatch(js, /href="#"|data-read|nw-toast/, "no placeholder Read link or its note");
  assert.doesNotMatch(html, /nw-toast/);
  const ctx = {}; require("node:vm").runInNewContext(read("news-data.js"), (ctx.window = ctx, ctx));
  let linked = 0, unlinked = 0;
  for (const week of ctx.NEWS) {
    const out = renderNewsWeek(week);
    assert.doesNotMatch(out, /href="#"/, week.week + " has a dead link");
    for (const a of out.match(/<a [^>]*>/g) || []) {
      if (!/href="https?:/.test(a)) continue;
      assert.match(a, /^<a (class="[^"]*" )?href="https:\/\/[^"\s]+" target="_blank" rel="noopener"( aria-label="[^"]*")?>$/, a);
    }
    for (const it of week.items.filter((x) => !x.superseded)) {
      const u = it.sources[0] && it.sources[0].url;
      if (u) {
        assert.match(u, /^https:\/\/[^\s@"]+$/, it.id + " source url");
        assert.ok(out.includes('href="' + new URL(u).href.replace(/&/g, "&amp;") + '"'), it.id + " is shown without its link");
        linked++;
      } else unlinked++;
    }
  }
  assert.ok(linked >= 20 && unlinked >= 1, "stories with and without a source link: " + linked + ", " + unlinked);
  // a story without a source shows its headline as text and no Read link
  const bare = renderNewsWeek({ week: "2026-W01", from: "2026-01-05", to: "2026-01-11", items: [{ id: "x", section: "dev", badge: "fyi", published: "2026-01-06",
    headline: "Plain story", summary: "A story. More.", tags: [], dates: [], sources: [{ org: "Org", title: "t", kind: "primary" }, { org: "B", title: "b", kind: "primary", url: "https://b.example/x" }], superseded: null, flags: [], links: [] },
    { id: "y", section: "dev", badge: "fyi", published: "2026-01-06", headline: "Odd story", summary: "Another. More.", tags: [], dates: [],
    sources: [{ org: "Org", title: "t", kind: "primary", url: "javascript:alert(1)" }], superseded: null, flags: [], links: [] }] });
  assert.doesNotMatch(bare, /<a [^>]*href=/, "no link without a safe first source: " + bare);
  assert.doesNotMatch(bare, /Read (article|on)/);
});

test("every resource page in next/ shows the signed-in badge (learner.js after shell.js)", () => {
  for (const f of ["news.html", "atlas.html", "certifications.html", "alt-research.html", "alt-research-example.html", "delivery-track.html", "estimating-delivery.html"]) {
    assert.match(read(f), /<script src="shell\.js"><\/script>\s*<script src="learner\.js"><\/script>/, f);
    assert.match(read(f), /<link rel="stylesheet" href="learner\.css">/, f + " styles the badge");
  }
});

test("reading pages hold up on phones: every table scrolls in a frame, tabs stack, bars and pager follow the D shapes", () => {
  const css = read("reading.css");
  for (const f of ["alt-research-example.html", "atlas.html", "certifications.html", "delivery-track.html", "estimating-delivery.html"]) {
    const html = read(f);
    const tables = html.match(/<table[\s\S]*?<\/table>/g) || [];
    for (const t of tables) {
      const before = html.slice(Math.max(0, html.indexOf(t) - 40), html.indexOf(t));
      assert.match(before, /class="r[dx]-table-wrap">\s*$/, f + ": every table sits in a scroll frame");
    }
  }
  assert.match(css, /\.rd-table-wrap, \.rx-table-wrap \{[^}]*overflow-x: auto/, "both wrapper class names scroll");
  assert.doesNotMatch(css, /thead th \{[^}]*white-space: nowrap/, "header cells may wrap");
  assert.doesNotMatch(css, /td:first-child \{[^}]*nowrap/, "the first column may wrap");
  assert.match(css, /@media \(max-width: 719px\) \{\s*\.rd-tablist \{ flex-direction: column;/, "tabs stack as rows on phones");
  assert.match(css, /\.rd-pager \.btn \{[^}]*border-radius: var\(--r-ctl\)/, "pager buttons use the control radius, not a pill");
  assert.doesNotMatch(css, /scaleX\(calc\(var\(--w\)/, "exam-weight bars use a width, not the broken scaleX");
  assert.match(css, /\.rd-wbar i \{[^}]*width: min\(100%, calc\(var\(--w\) \* 2\)\)/);
  assert.match(css, /\.rx-seg\.rx-work \{ flex: 2; \}/);
  assert.match(css, /\.rx-seg\.rx-pad \{ flex: 1;/);
  assert.match(css, /\.rx-seg\.rx-buf \{ flex: 3;/, "three pads add up to the one shared buffer");
  assert.doesNotMatch(css, /\.rd-map-twig \{[^}]*stroke:[^;]*;[^}]*stroke:/, "the twig stroke is set once");
  assert.match(read("shell.css"), /\.topnav a\[aria-current="true"\]/, "resource pages mark their place in the top bar");
});

test("FDE insights is retired: no page in next/, and nothing there links to it or runs it", () => {
  const dir = path.join(__dirname, "..", "next");
  assert.ok(!fs.existsSync(path.join(dir, "fde-insights.html")), "next/fde-insights.html is gone");
  const files = fs.readdirSync(dir).filter((f) => /\.(html|js|css)$/.test(f));
  for (const f of files) assert.doesNotMatch(read(f), /fde-insights|FDE insights/, f + " still mentions FDE insights");
  assert.doesNotMatch(read("practice.js"), /function insights\(|insights: insights/, "the insights runner is gone");
  const reg = JSON.parse(read("viz/registry.json"));
  const all = JSON.stringify(reg);
  assert.doesNotMatch(all, /fde-insights|insights runs/, "the template registry no longer lists it");
});

test("every page gets the same Client menu: shell.js loads open-weeks.js before the top bar when a page lacks it", () => {
  const shell = read("shell.js"), nav = read("topnav.js");
  assert.match(shell, /if \(window\.FDE_OPEN_WEEKS\) \{ add\(\); return; \}/, "pages that load open-weeks.js keep their own copy");
  assert.match(shell, /w\.src = SHELL_BASE \+ "open-weeks\.js";\n\s+w\.onload = w\.onerror = add;/, "topnav.js loads only after open-weeks.js");
  // The week's ask always opens the lead page's Requirements tab, as the curriculum page's client card does (hub.js).
  assert.match(nav, /link\("nm-item", "client-lead\.html#requirements", "This week's client ask"/);
  assert.doesNotMatch(nav, /: "client-delivery\.html"/, "no fallback to the old client page");
  // draft 3 (Dec 9): the curriculum page's top bar opens the ask for the week it is now, so no ?w= is needed
  assert.match(read("hub.js"), /go\.href = "client-lead\.html#requirements"/);
  assert.match(nav, /a\[href\$="client-delivery\.html"\], a\[href\$="client-lead\.html"\]/, "the Client link becomes the menu on every page");
});

test("the lead page's Requirements tab fills wide screens and stacks its rhythm on small phones", () => {
  const css = read("client-lead.css");
  assert.match(css, /\.cl-req \{ max-width: 1680px;/, "no 1180px column on a full-screen workspace");
  assert.match(css, /@media \(min-width: 1100px\) \{\n\s+\.cl-hero \{ grid-template-columns: minmax\(0, 1fr\) minmax\(18rem, 26rem\);/, "ask and rhythm share the header row");
  assert.match(css, /@media \(max-width: 479px\) \{\n\s+\.cl-time \{ grid-template-columns: minmax\(0, 1fr\);/, "the rhythm stacks on small phones");
  assert.match(css, /\.cl-rule-src \{ white-space: normal; \}/, "rule sources wrap on phones");
});

test("no page in next/ is cut short: Delivery track carries the full week and the Week 8 to 10 estimating layers", () => {
  for (const f of fs.readdirSync(path.join(__dirname, "..", "next")).filter((n) => n.endsWith(".html"))) {
    assert.doesNotMatch(read(f), /Cut short in this draft|rd-cut/, f + " has no cut-short placeholder");
  }
  const html = read("delivery-track.html");
  for (const w of ["8", "9", "10"]) assert.match(html, new RegExp('<div class="rx-layer" data-from="' + w + '">'), "Week " + w + " layer is on the page");
  assert.match(html, /<div class="rx-rhythm">[\s\S]*?Demo Friday's PR[\s\S]*?email your tickets[\s\S]*?due at noon\. Codex reviews it then, and your fixes are due by about 2 PM\./, "the week follows the Monday demo, Tuesday tickets, Friday PR rhythm");
  assert.doesNotMatch(html, /personas\//, "no trainer-only paths on a learner page");
});

test("reading pages: worked examples open stacked in place (no carousel), tags read as one line, Delivery track has no eyebrow labels", () => {
  const css = read("reading.css"), js = read("reading.js"), html = read("delivery-track.html");
  assert.doesNotMatch(js, /initCarousel|rd-eg-head/, "no carousel code");
  assert.doesNotMatch(css, /scroll-snap-type: x mandatory/, "examples don't scroll sideways");
  assert.match(css, /\.rd-eg-track \{ display: grid;/);
  assert.match(css, /\.rx-egtags \.rx-wk \{ min-height: 0; padding: 0; background: none;/, "tags are text, not pills");
  assert.doesNotMatch(html, /class="rx-k"/, "no eyebrow above a heading");
  assert.doesNotMatch(html, /rd-eg-track"[^>]*tabindex/, "the examples list adds no extra tab stop");
  assert.doesNotMatch(html, /wearing a (suit|lab coat)/);
  assert.doesNotMatch(html, /\u2014/, "no em dashes in the body copy");
  assert.match(html, /<option value="">Choose<\/option><option>P: preventable<\/option>/, "the P/R/A picker still reads plainly");
});
