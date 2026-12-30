"use strict";
// The Alternatives page: pick what a client needs and eight technologies' tools re-order. Real page scripts throughout.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadPage, openPage, readRepo } = require("./support/page-model.cjs");
const { textOf } = require("./support/text-of.cjs");

const RUN = ["data.js", "pages.js", "shell.js", "learner.js", "reading.js", "alternatives.js", "delivery.js"];
const DATA = JSON.parse(readRepo("docs/research/alternatives/alternatives.json"));
const WEEKS = JSON.parse(readRepo("docs/research/alternatives/weeks.json")).weeks;
const NEEDS = DATA.requirements.map((need) => need.id);
const NAMES = ["Data stays in their account", "AWS runs it", "Google Cloud runs it", "No servers to look after", "Open source only", "Works offline", "Free to switch later"];
const TECH_OF_WEEK = { 1: "model-host", 2: "vector-store", 3: "agent-framework", 4: "agent-framework", 5: "graph-database", 6: "event-streaming", 7: "infrastructure-as-code", 8: "tracing-evaluation", 9: "guardrails" };
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const straight = (text) => textOf(text).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const day = (iso) => { const [y, m, d] = iso.split("-").map(Number); return ["June", "October", "December"][[6, 10, 12].indexOf(m)] + " " + d + ", " + y; };
const html = () => readRepo("next/alternatives.html");

async function open({ search = "", hash = "", week, role = "learner", stored } = {}) {
  const page = await openPage("next/alternatives.html", { run: RUN, search, hash, stored, identity: role && { role, name: "Avery Example" } });
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  for (const panel of page.$$("dialog.dv-panel")) panel.close = () => { if (panel.open) { panel.open = false; panel.dispatch("close"); } };
  page.up = () => page.$$("dialog.dv-panel").filter((d) => d.open).map((d) => d.id);
  page.address = () => page.window.location.search + page.window.location.hash;
  page.tech = () => page.$$(".al-slot").filter((s) => !s.hidden).map((s) => s.id).join();
  page.slot = () => page.$$(".al-slot").find((s) => !s.hidden);
  page.rows = () => page.slot().querySelectorAll("li[data-fit]").map((li) => ({ li, place: Number(words(li.querySelector(".al-n"))), name: words(li.querySelector(".al-name")), line: words(li.querySelector(".al-line")) }));
  page.order = () => page.rows().map((row) => row.place + " " + row.name);
  page.said = () => words(page.slot().querySelector(".al-status p"));
  page.setup = () => words(page.slot().querySelector(".al-status .al-setup"));
  page.top = () => page.rows().map((r) => r.li.getAttribute("data-top"));
  page.ticked = () => page.$$(".al-need input").filter((box) => box.checked).map((box) => box.value);
  // Clicks count their presses in detail. The space bar's click has none.
  page.pick = (id, on = true, detail = 0) => { const box = page.$(`.al-need input[value="${id}"]`); box.checked = on; box.dispatch("click", { detail }); box.dispatch("change"); };
  page.goTo = (id) => page.$(`.al-tabs a[data-tech="${id}"]`).click();
  page.weekShown = () => page.$$("#weeks section").filter((s) => !s.hidden).map((s) => s.id).join();
  page.learnWeek = (w) => { page.window.FDE_WORK = { week: w }; page.doc.dispatch("fde-work-known", { detail: { week: w } }); };
  if (week !== undefined) page.learnWeek(week);
  return page;
}

// The rule a second time, one pair of tools at a time: fewer needs missed, then the higher total, then fewer unknowns.
const scoresOf = (product, picks) => picks.map((id) => product.fit[id].score);
const count = (list, value) => list.filter((one) => one === value).length;
function beats(a, b, picks) {
  const x = scoresOf(a, picks), y = scoresOf(b, picks), total = (list) => 2 * count(list, 2) + count(list, 1);
  if (count(x, 0) !== count(y, 0)) return count(x, 0) < count(y, 0);
  if (total(x) !== total(y)) return total(x) > total(y);
  return count(x, null) < count(y, null);
}
const quiet = (id) => { const name = NAMES[NEEDS.indexOf(id)]; return /^(AWS|Google)/.test(name) ? name : name[0].toLowerCase() + name.slice(1); };
const and = (list) => list.join(", ").replace(/, ([^,]*)$/, " and $1");
const SHORT = { 0: "Misses", 1: "Partly meets", null: "Not checked yet" };
function expected(slot, picks) {
  const place = (p) => 1 + slot.products.filter((other) => beats(other, p, picks)).length;
  const order = slot.products.map((p, i) => ({ p, i, place: place(p) })).sort((a, b) => a.place - b.place || a.i - b.i);
  const top = order.filter((one) => one.place === 1).map((one) => one.p), scores = scoresOf(top[0], picks);
  const full = scores.every((s) => s === 2), names = and(top.map((p) => p.name));
  const short = (p) => [0, 1, null].map((s) => [SHORT[s], picks.filter((id) => p.fit[id].score === s).map(quiet)]).filter(([, ids]) => ids.length);
  const splits = NEEDS.find((id) => !picks.includes(id) && new Set(top.map((p) => p.fit[id].score).filter((s) => s !== null)).size > 1);
  const each = [[2, "meets"], [1, "partly meets"], [0, "misses"], [null, "has not been checked for"]].filter(([s]) => count(scores, s));
  const nobody = picks.filter((id) => slot.products.every((p) => p.fit[id].score !== 2));
  const said = [
    top.length > 1 ? names + (full ? " tie for the best fit." : " tie for closest.") : names + (full ? " fits best." : " comes closest."),
    ...(full || top.length === 1 ? [] : [picks.length === 1 ? `Each ${each[0][1]} it.` : `Of the ${picks.length} needs you picked, each ${and(each.map(([s, word]) => word + " " + count(scores, s)))}.`]),
    ...(top.length === 1 ? [] : [splits ? `Ask about this one next: ${quiet(splits)}.` : "Nothing else here splits them."]),
    ...(nobody.length ? [`We found nothing here that fully meets: ${and(nobody.map(quiet))}.`] : []),
    ...(count(scores, 0) && picks.length > 1 ? ["Ask which need matters most."] : []),
  ].join(" ");
  const theirs = picks.some((id) => ["offline", "own_account"].includes(id)), runs = picks.some((id) => ["aws_run", "gcp_run", "no_servers"].includes(id));
  return { said, setup: theirs && runs ? "A tool can meet these needs in different set-ups. Check that one set-up does them all." : "", rows: order.map(({ p, place: at }) => {
    const [worst] = short(p), more = worst && worst[1].length - 1;
    const line = worst ? `${worst[0]}: ${worst[1][0]}` + (more ? ` and ${more} more` : "") : picks.length > 1 ? "Meets each need, taken one at a time" : "Meets the need you picked";
    return `${at} ${p.name} | ${line}` + (at > 1 ? "" : worst ? " | near" : " | fits");
  }) };
}

test("AC-ALT-RANK: every mix of the seven needs, for all eight technologies, follows the rule", async () => {
  const page = await open();
  let mixes = 0;
  for (const slot of DATA.slots) {
    page.goTo(slot.id);
    for (let step = 1, on = 0; step < 128; step++) {
      const mix = step ^ (step >> 1), bit = Math.log2(mix ^ on);   // one tick changes at a time, and every mix comes up once
      page.pick(NEEDS[bit], !!(mix & (1 << bit)));
      on = mix;
      const picks = NEEDS.filter((id, i) => mix & (1 << i)), want = expected(slot, picks);
      const got = page.rows().map((r) => `${r.place} ${r.name} | ${straight(r.line)}` + (r.li.hasAttribute("data-top") ? " | " + r.li.getAttribute("data-top") : ""));
      assert.deepEqual([straight(page.said()), page.setup(), got], [want.said, want.setup, want.rows], slot.id + " with " + picks);
      if (/fits? best|best fit/.test(page.said())) assert.ok(picks.every((id) => slot.products.find((p) => p.name === page.rows()[0].name).fit[id].score === 2), "best is only for a tool that fully meets every pick");
      const missed = page.rows().map((r) => /^Misses/.test(r.line));
      assert.ok(missed.lastIndexOf(false) < missed.indexOf(true) || !missed.includes(true), "a tool that misses a need is under every one that doesn't");
      mixes++;
    }
    page.slot().querySelector(".al-clear").click();
  }
  assert.equal(mixes, 1016);
});

test("AC-ALT-RANK: nothing picked shows the course's own choice first, and Clear goes back to that", async () => {
  const page = await open({ search: "?tech=tracing-evaluation" });
  const start = ["1 LangSmith", "2 Langfuse", "3 Arize Phoenix", "4 MLflow"];
  const course = () => page.rows().filter((r) => r.li.querySelector(".al-course")).map((r) => r.name + ": " + words(r.li.querySelector(".al-course")));
  assert.deepEqual([page.order(), course(), page.said()], [start, ["LangSmith: Used in this course"], "Pick what they need and the order changes."]);
  const clear = page.slot().querySelector(".al-clear");
  assert.equal(clear.hidden, true);
  for (const id of NEEDS.slice(0, 4)) page.pick(id);
  assert.deepEqual(page.order(), ["1 LangSmith", "2 MLflow", "3 Langfuse", "4 Arize Phoenix"], "the approved picture");
  assert.deepEqual(course(), ["LangSmith: Used in this course"], "the course's tool keeps its label once needs are picked");
  assert.equal(clear.hidden, false);
  clear.click();
  assert.deepEqual([page.order(), clear.hidden, page.address()], [start, true, "?tech=tracing-evaluation"]);
  assert.ok(page.$$(".al-need input").every((box) => !box.checked));
  assert.ok(page.doc.activeElement === page.$(".al-need input"), "focus goes to the first need, not to a button that has gone");
});

test("AC-ALT-RANK: what the verdict says when a tool fits, comes closest or ties", async () => {
  const say = async (address) => { const page = await open({ search: address }); return [page.said(), page.setup(), page.rows().filter((r) => r.place === 1).map((r) => r.name + ": " + r.line + " / " + r.li.getAttribute("data-top"))]; };
  const check = "A tool can meet these needs in different set-ups. Check that one set-up does them all.";
  assert.deepEqual(await say("?tech=tracing-evaluation&needs=no_servers.offline"), ["Langfuse fits best.", check, ["Langfuse: Meets each need, taken one at a time / fits"]]);
  assert.deepEqual(await say("?tech=vector-store&needs=aws_run.offline"), ["pgvector and OpenSearch tie for the best fit. Nothing else here splits them.", check, ["pgvector: Meets each need, taken one at a time / fits", "OpenSearch: Meets each need, taken one at a time / fits"]]);
  assert.deepEqual(await say("?tech=vector-store&needs=open_licence.can_switch"), ["pgvector, Chroma, Qdrant and OpenSearch tie for the best fit. Ask about this one next: AWS runs it.", "", ["pgvector", "Chroma", "Qdrant", "OpenSearch"].map((n) => n + ": Meets each need, taken one at a time / fits")]);
  assert.deepEqual(await say("?tech=tracing-evaluation&needs=gcp_run"), ["LangSmith comes closest. We found nothing here that fully meets: Google Cloud runs it.", "", ["LangSmith: Partly meets: Google Cloud runs it / near"]]);
  assert.deepEqual(await say("?tech=model-host&needs=aws_run.gcp_run"), ["Amazon Bedrock and Google Cloud Gemini platform tie for closest. Of the 2 needs you picked, each meets 1 and misses 1. Nothing else here splits them. Ask which need matters most.", "", ["Amazon Bedrock: Misses: Google Cloud runs it / near", "Google Cloud Gemini platform: Misses: AWS runs it / near"]]);
});

test("AC-ALT-RANK: a row says how far it moved on screen, up or down, and says nothing when it stayed", async () => {
  const page = await open({ search: "?tech=tracing-evaluation" });
  const moved = () => page.rows().map((r) => { const at = r.li.querySelector(".al-moved"); return words(at) + "|" + at.getAttribute("data-way"); });
  page.pick("aws_run");
  assert.deepEqual([page.order(), moved()], [["1 MLflow", "2 LangSmith", "2 Langfuse", "4 Arize Phoenix"], ["Up 3 places|up", "Down 1 place|down", "Down 1 place|down", "Down 1 place|down"]]);
  const tie = await open({ search: "?tech=vector-store" });
  tie.pick("offline");
  assert.deepEqual(tie.rows().map((r) => [r.place + " " + r.name, words(r.li.querySelector(".al-moved"))]), [["1 pgvector", ""], ["1 Chroma", ""], ["1 Qdrant", "Up 1 place"], ["1 OpenSearch", "Up 1 place"], ["5 Pinecone", "Down 2 places"]], "Chroma shares first place without having moved");
  tie.pick("open_licence");
  assert.deepEqual(tie.rows().map((r) => words(r.li.querySelector(".al-moved"))), ["", "", "", "", ""], "the same order again, so nothing moved");
});

test("AC-ALT-RANK: a press moves the rows on screen, and the keyboard places them at once", async () => {
  const page = await open({ search: "?tech=tracing-evaluation" });
  for (const li of page.$$("#tracing-evaluation li[data-fit]")) li.getBoundingClientRect = () => ({ top: 80 * li.parentNode.children.indexOf(li) });
  const moving = () => page.$$(".is-moving").map((li) => li.id);
  page.pick("aws_run");
  assert.deepEqual(moving(), []);
  page.pick("aws_run", false, 1);
  assert.deepEqual(moving(), ["p-langsmith", "p-langfuse", "p-arize-phoenix", "p-mlflow"]);
  assert.equal(page.$("#p-mlflow").style["--from"], "-240px", "it starts from where it stood");
  page.pick("aws_run");
  assert.deepEqual(moving(), []);
  assert.match(readRepo("next/alternatives.css"), /prefers-reduced-motion: reduce\) \{\s*\.al-rank \.is-moving \{ animation: none; \}/);
});

test("AC-ALT-RANK: an open tool stays open and keeps the focus when the order changes, and opening another closes it", async () => {
  const page = await open({ search: "?tech=tracing-evaluation" });
  const summary = page.$("#p-mlflow summary"), details = page.$("#p-mlflow details"), other = page.$("#p-langfuse details");
  details.open = true;
  summary.focus();
  page.pick("aws_run");
  assert.equal(page.order()[0], "1 MLflow");
  assert.ok(details.open);
  assert.ok(page.doc.activeElement === summary);
  other.open = true;
  page.slot().querySelector("ol").dispatch("toggle", { target: other });
  assert.deepEqual([details.open, other.open], [false, true]);
});

test("AC-ALT-RANK: on a short screen or a tall one the verdict stays in view, until a tool is opened", () => {
  const { doc, styles } = loadPage("next/alternatives.html");
  doc.documentElement.classList.add("js");
  const rank = doc.querySelector(".al-rank"), said = doc.querySelector(".al-status"), list = said.nextElementSibling;
  doc.querySelectorAll(".al-slot").slice(1).forEach((s) => { s.hidden = true; });
  const stuck = (width, height) => { const model = styles({ width, height }); return [rank, said].map((node) => model.computed(node, "position") === "sticky"); };
  const whole = [[390, 844], [768, 1024], [1440, 900], [1920, 1080]], onlyVerdict = [[390, 560], [320, 640], [844, 390], [1440, 600], [1024, 768]];
  for (const [w, h] of whole) {
    assert.deepEqual(stuck(w, h), [true, false], w + "x" + h);
    assert.equal(styles({ width: w, height: h }).computed(list, "overflow-y"), "auto", "only the list scrolls, under the verdict");
  }
  for (const [w, h] of onlyVerdict) assert.deepEqual(stuck(w, h), [false, true], w + "x" + h);
  assert.equal(styles({ width: 320, height: 640 }).computed(doc.querySelector(".al-grid"), "align-items"), "stretch", "the rows size their own contents, so anything else leaves them no width");
  doc.querySelector(".al-rank details").open = true;
  for (const [w, h] of [...whole, ...onlyVerdict]) assert.deepEqual(stuck(w, h), [false, false], "nothing covers an open tool at " + w + "x" + h);
});

test("AC-ALT-RANK: every width shows the marks, and a phone shows the reason on the top row too", () => {
  const { doc, styles } = loadPage("next/alternatives.html"), [first, second] = doc.querySelectorAll("#vector-store li[data-fit]");
  const shows = (node, width) => { const model = styles({ width, height: 844 }); return [node, ...node.ancestors()].every((one) => model.computed(one, "display") !== "none"); };
  first.setAttribute("data-top", "near");
  for (const width of [320, 390, 768, 1024, 1440]) for (const part of [".al-marks", ".al-line", ".al-course", ".al-name"]) assert.ok(shows(first.querySelector(part), width), part + " at " + width);
  for (const width of [320, 390, 1440]) for (const node of doc.querySelectorAll("#vector-store .al-foot, #vector-store .al-job")) assert.ok(shows(node, width), node.className + " at " + width);
  assert.deepEqual([shows(second.querySelector(".al-line"), 390), shows(second.querySelector(".al-marks"), 390)], [false, true]);
  const outline = (way) => { first.setAttribute("data-top", way); return styles({ width: 1440, height: 900 }).computed(first, "box-shadow"); };
  assert.ok(outline("fits"));
  assert.equal(outline("near"), null, "the green outline is only for a full fit");
});

test("AC-ALT-WHY: every tool gives a reason for every need, with its mark in words", async () => {
  const page = await open();
  const mark = { 2: "Meets it.", 1: "Partly.", 0: "Doesn't.", null: "Not checked yet." };
  let reasons = 0;
  for (const slot of DATA.slots) {
    page.goTo(slot.id);
    const rows = page.rows();
    for (const p of slot.products) {
      const li = rows.find((r) => r.name === p.name).li;
      assert.deepEqual(li.querySelectorAll(".al-why li").map((one) => straight(words(one))), NEEDS.map((id, i) => `${NAMES[i]}: ${mark[p.fit[id].score]} ${p.fit[id].why}`), p.name);
      const text = straight(words(li));
      for (const said of [p.what, "Use it when " + p.use_when, "Skip it when " + p.skip_when]) assert.ok(text.includes(straight(said)), p.name + ": " + said);
      reasons += NEEDS.length;
    }
  }
  assert.equal(reasons, DATA.slots.flatMap((s) => s.products).length * 7);
});

test("AC-ALT-WHY: the marks on a row say their need and word, and the picked needs' reasons come first", async () => {
  const page = await open({ search: "?tech=tracing-evaluation&needs=gcp_run.offline" });
  const li = page.$("#p-mlflow");
  assert.deepEqual(li.querySelectorAll(".al-marks .al-mark").map((m) => [m.getAttribute("data-k"), m.getAttribute("title"), words(m)]),
    [["un", "Google Cloud runs it: Not checked yet.", "Google Cloud runs it: Not checked yet."], ["un", "Works offline: Not checked yet.", "Works offline: Not checked yet."]]);
  assert.deepEqual(li.querySelectorAll(".al-why > li").map((one) => words(one.querySelector("b"))).slice(0, 2), ["Google Cloud runs it:", "Works offline:"]);
  assert.equal(words(li.querySelector(".al-line")), "Not checked yet: Google Cloud runs it and 1 more");
});

test("AC-ALT-FACTS: every fact shows its link and the date it was read, or says it isn't checked", () => {
  const doc = html();
  assert.doesNotThrow(() => execFileSync(process.execPath, [path.join(__dirname, "../next/tools/build-alternatives.cjs"), "--check"], { stdio: "pipe" }), "the page matches its data");
  let unchecked = 0;
  for (const p of DATA.slots.flatMap((s) => s.products)) {
    const at = doc.indexOf(`<h3><span class="al-name">${p.name}</span>`), body = doc.slice(at, doc.indexOf("</details>", at));
    assert.ok(at > 0, p.name);
    for (const f of p.facts) {
      const li = body.match(/<li>[\s\S]*?<\/li>/g).find((one) => one.includes(`href="${f.url.replace(/&/g, "&amp;")}"`) && straight(textOf(one)).startsWith(f.text.replace(/&/g, "&amp;")));
      assert.ok(li, p.name + ": " + f.text);
      assert.ok(li.includes(f.unchecked ? ">Not checked yet<" : `>Read ${day(f.read)}<`), f.text);
      unchecked += f.unchecked ? 1 : 0;
    }
  }
  assert.equal(unchecked, 5);
});

// Written out here, so a slip in the data file fails. One character per need, in NEEDS' order; "-" is not checked yet.
const SCORES = {
  "agent-framework": { "LangGraph": "2222222", "Claude Agent SDK": "2212001", "OpenAI Agents SDK": "1212211", "Google Agent Development Kit (ADK)": "2222222", "Microsoft Agent Framework": "2112222" },
  "tracing-evaluation": { "LangSmith": "2112011", "Langfuse": "2102222", "Arize Phoenix": "2001022", "MLflow": "22-22-2" },
  "vector-store": { "pgvector": "2222222", "Chroma": "2000222", "Pinecone": "2112-01", "Qdrant": "2112222", "OpenSearch": "22-2222" },
  "model-host": { "Amazon Bedrock": "1202001", "Google Cloud Gemini platform": "1022001", "Claude API (direct)": "0102001", "vLLM": "2000222" },
  "graph-database": { "Neo4j": "21121-2", "Amazon Neptune": "2202001", "Memgraph": "21020-2", "Apache AGE": "2001222", "Google Spanner Graph": "2022001" },
  "event-streaming": { "Apache Kafka": "2222222", "Redpanda": "21120-2", "Google Cloud Pub/Sub": "2022000", "Amazon Kinesis Data Streams": "2202000" },
  "infrastructure-as-code": { "Terraform": "2-22022", "OpenTofu": "2---222", "AWS CloudFormation and CDK": "2202100", "Pulumi": "1--2222" },
  "guardrails": { "Amazon Bedrock Guardrails": "2202001", "Google Model Armor": "2022001", "NeMo Guardrails": "1000212", "Guardrails AI": "20002-2", "Presidio": "2000222" },
};
// What the old page had wrong, or the review corrected: the tool, the words, and the page they came from.
const CORRECTED = [
  ["chroma", "Chroma Cloud is closed. Its notice set writes to stop on December 7, 2026 and reads on December 22.", "https://www.trychroma.com/cloud-wind-down"],
  ["pinecone", "It can run inside your own AWS, Google Cloud or Azure account. Vectors and queries stay there.", "https://docs.pinecone.io/guides/production/bring-your-own-cloud"],
  ["arize-phoenix", "Licence: Elastic License 2.0. You can't offer it to others as a hosted service.", "https://raw.githubusercontent.com/Arize-ai/phoenix/main/LICENSE"],
  ["claude-api-direct", "Opus 5.6 costs $4 in and $20 out per million tokens. Sonnet 5.6 costs $2 and $10.", "https://platform.claude.com/docs/en/models/overview"],
  ["amazon-bedrock", "For Claude Opus 5.6 and Fable, AWS keeps prompts and answers for up to 30 days unless your account is approved for none.", "https://docs.aws.amazon.com/bedrock/latest/userguide/abuse-detection.html"],
  ["langfuse", "Self-hosting needs Postgres, ClickHouse, Redis or Valkey, and S3-style storage.", "https://langfuse.com/self-hosting"],
  ["apache-kafka", "Licence: Apache 2.0.", "https://github.com/apache/kafka"],
  ["neo4j", "Community Edition uses the GPL v3 licence.", "https://neo4j.com/legal-terms/"],
  ["memgraph", "Community Edition uses the Business Source License.", "https://raw.githubusercontent.com/memgraph/memgraph/master/licenses/BSL.txt"],
  ["terraform", "Licence: Business Source License since version 1.6.", "https://raw.githubusercontent.com/hashicorp/terraform/main/LICENSE"],
  ["guardrails-ai", "It is ending its hosted checks. The planned cut-off was August 25, 2026.", "https://raw.githubusercontent.com/guardrails-ai/guardrails/main/README.md"],
];

test("AC-ALT-FACTS: every score, corrected fact and date is the one that was checked", async () => {
  const page = await open(), all = page.$$("li[data-fit]");
  assert.deepEqual(Object.fromEntries(page.$$(".al-slot").map((s) => [s.id, Object.fromEntries(s.querySelectorAll("li[data-fit]").map((li) => [words(li.querySelector(".al-name")), li.getAttribute("data-fit")]))])), SCORES);
  for (const [id, said, url] of CORRECTED) {
    const line = page.$$(`#p-${id} .al-facts li`).find((li) => straight(words(li)).startsWith(said));
    assert.ok(line, id + ": " + said);
    assert.equal(line.querySelector("a").getAttribute("href"), url);
    assert.equal(words(line.querySelector(".al-date")), "Read December 24, 2026", said);
  }
  const dates = all.flatMap((li) => li.querySelectorAll(".al-facts .al-date").map(words));
  assert.deepEqual([dates.length, dates.filter((d) => d === "Read December 24, 2026").length, dates.filter((d) => d === "Not checked yet").length], [190, 185, 5]);
  for (const slot of page.$$(".al-slot")) {
    assert.equal(straight(words(slot.querySelector("ol").nextElementSibling)), "Facts checked December 24, 2026, unless a line has its own date. Check them again before you present. In a tie, the course's tool is listed first.");
  }
});

test("AC-ALT-FACTS: a line read on another day shows its own link and date", async () => {
  const page = await open(), dated = page.$$("p").filter((p) => p.querySelector("span.al-date"));
  assert.deepEqual(dated.map((p) => straight(words(p))), [
    "The naming has its own repository. Its status there is still Development, so names may change. github.com Read December 2, 2026",
    "Chroma's own guide says one server suits many production uses, so check your size against its limits. docs.trychroma.com Read December 24, 2026",
    "Amazon Bedrock sells OpenAI models too. docs.aws.amazon.com Read December 24, 2026",
    "So does Google Cloud. docs.cloud.google.com Read December 24, 2026",
    "On Google Cloud, the matching service is Infrastructure Manager. It runs Terraform files. docs.cloud.google.com Read December 24, 2026",
    "Some NeMo Guardrails checks call a model or another company's service, so for that client pick the ones that stay local. docs.nvidia.com Read December 24, 2026",
    "LLM Guard's repository was archived on July 9, 2026 and is read-only. github.com Read August 6, 2026",
  ]);
  for (const p of dated) assert.match(p.querySelector("a").getAttribute("href"), /^https:/);
});

test("AC-ALT-FACTS: a claim nobody settled says it isn't checked, in the note as in the score", async () => {
  const page = await open(), of = (id) => straight(words(page.$("#p-" + id)));
  assert.match(of("pinecone"), /Skip it when The client must run with no link to a supplier\. Not checked yet: whether its code is open source\./);
  assert.match(of("pinecone"), /Open source only: Not checked yet\. Sold as a paid service\. We didn't find open code for it\./);
  assert.match(of("google-model-armor"), /Skip it when Text can't go to a cloud service\. Not checked yet: whether it can check answers against sources\./);
  assert.match(of("microsoft-agent-framework"), /the most instrumented model-run coordinator on the market/);
  assert.match(straight(words(page.$("#w1"))), /OpenAI's public service runs in a single region by default\. That causes friction for a regulated client, unless the calls go through Microsoft's Azure OpenAI/);
});

test("AC-ALT-FACTS: what the old page had wrong is put right", async () => {
  const page = await open(), all = straight(page.$("main").textContent), of = (id) => straight(words(page.$("#p-" + id)));
  for (const old of [/Opus 4\.8/, /Sonnet 4\.6/, /Haiku 4\.5/, /Vertex AI for/, /Gemini 3\.\d/, /30k stars/, /Chroma Cloud adds/, /vectors in Pinecone's cloud/]) assert.doesNotMatch(all, old);
  assert.match(of("chroma"), /Chroma Cloud is closed/);
  assert.match(of("pinecone"), /can run inside your own AWS, Google Cloud or Azure account/);
  assert.match(of("arize-phoenix"), /Elastic License 2\.0/);
  assert.match(of("claude-api-direct"), /Claude Fable 5\.2, Opus 5\.6, Sonnet 5\.6 and Haiku 5\.5/);
  assert.match(straight(words(page.$("#w1"))), /Which GPT models are current, and their prices: Not checked yet/);
  const guard = straight(words(page.$("#w9")));
  assert.match(guard, /Don't build on LLM Guard\..*archived on July 9, 2026 and is read-only\. github\.com Read August 6, 2026/);
  assert.match(guard, /June 28, 2026, it was a Graduated project of the Cloud Native Computing Foundation \(CNCF\)/);
  assert.match(of("arize-phoenix"), /the GenAI semantic conventions.* June 28, 2026, that naming had been promoted to a dedicated standard/);
  assert.doesNotMatch(straight(WEEKS[8].task), /LLM Guard/);
});

test("AC-ALT-LINKS: the picks live in the address, so it can be shared and reloaded", async () => {
  const page = await open();
  assert.equal(page.address(), "", "looking changes nothing");
  page.goTo("vector-store");
  page.pick("offline");
  page.pick("open_licence");
  assert.equal(page.address(), "?tech=vector-store&needs=open_licence.offline");
  const again = await open({ search: page.address(), week: 8 });
  assert.deepEqual([again.tech(), again.order(), again.said()], ["vector-store", page.order(), page.said()]);
  assert.deepEqual(again.$$(".al-need input").filter((box) => box.checked).map((box) => box.value), ["open_licence", "offline"]);
  again.goTo("guardrails");
  assert.equal(again.address(), "?tech=guardrails&needs=open_licence.offline", "the client's needs stay when the technology changes");
  const junk = await open({ search: "?tech=%3Cb%3E&needs=x.offline.constructor" });
  assert.deepEqual([junk.tech(), junk.$$(".al-need input").filter((box) => box.checked).length], ["agent-framework", 1]);
});

test("AC-ALT-LINKS: picking adds nothing to the history, and Back never brings old picks back", async () => {
  const page = await open({ search: "?tech=vector-store" }), history = page.window.history;
  for (const id of ["offline", "aws_run", "gcp_run"]) page.pick(id);
  page.pick("gcp_run", false);
  assert.equal(history.length, 1);
  page.$("#al-week").click();
  page.$('.al-weeks a[href="#w2"]').click();
  assert.equal(history.length, 2, "a panel adds one");
  page.window.history.pushState(null, "", "#p-qdrant");   // the browser follows the link in the panel
  page.window.dispatchEvent({ type: "popstate" });
  page.pick("can_switch");
  history.back();
  assert.deepEqual([page.up(), page.ticked()], [["weeks"], ["aws_run", "offline", "can_switch"]]);
  history.back();
  assert.deepEqual([page.up(), page.ticked(), page.address()], [[], ["aws_run", "offline", "can_switch"], "?tech=vector-store&needs=aws_run.offline.can_switch"]);
});

test("AC-ALT-LINKS: a reload that puts old ticks back is redrawn from the address", async () => {
  const page = await open({ search: "?tech=vector-store&needs=offline" });
  for (const box of page.$$(".al-need input")) box.checked = box.value === "aws_run";
  page.window.dispatchEvent({ type: "pageshow" });
  assert.deepEqual([page.ticked(), page.order()[0], page.order()[4]], [["offline"], "1 pgvector", "5 Pinecone"]);
});

test("AC-ALT-LINKS: a link to a tool ends with the focus on it, even when the browser drops it on load", async () => {
  const page = await open({ hash: "#p-chroma" });
  page.doc.activeElement = page.doc.body;
  page.window.dispatchEvent({ type: "pageshow" });
  assert.ok(page.doc.activeElement === page.$("#p-chroma summary"));
  page.$(".al-need input").focus();
  page.window.dispatchEvent({ type: "pageshow" });
  assert.ok(page.doc.activeElement === page.$(".al-need input"), "and never takes it from someone who has moved on");
});

test("AC-ALT-LINKS: which script runs first doesn't change what opens", async () => {
  const doc = html(), mine = '<script src="alternatives.js"></script>\n', theirs = '<script src="delivery.js"></script>';
  assert.ok(doc.includes(mine + theirs));
  const swapped = await openPage("next/alternatives.html", { run: RUN, search: "?w=5", identity: { role: "learner", name: "Avery Example" }, files: { "alternatives.html": doc.replace(mine + theirs, theirs + "\n" + mine) } });
  const shown = () => swapped.doc.querySelectorAll("#weeks section").filter((s) => !s.hidden).map((s) => s.id).join();
  assert.deepEqual([swapped.doc.querySelector("#weeks").open, shown()], [true, "w5"]);
  swapped.doc.querySelector('.al-weeks a[href="#w3"]').click();
  assert.equal(shown(), "w3");
});

test("AC-ALT-LINKS: it opens on the learner's own week, unless they or the address chose first", async () => {
  for (const [w, tech] of Object.entries(TECH_OF_WEEK)) {
    const page = await open({ week: Number(w) });
    assert.equal(page.tech(), tech, "Week " + w);
    assert.equal(page.address(), "", "the week isn't written into the address");
    assert.equal(straight(words(page.$("#al-week"))), "This week's task");
    page.$("#al-week").click();
    assert.deepEqual([page.up(), page.weekShown()], [["weeks"], "w" + w]);
  }
  for (const w of [10, null]) {
    const page = await open({ week: w });
    assert.deepEqual([page.tech(), words(page.$("#al-week"))], ["agent-framework", "Weekly tasks"]);
    page.$("#al-week").click();
    assert.equal(page.weekShown(), "how");
  }
  const busy = await open();
  busy.goTo("guardrails");
  busy.learnWeek(6);
  assert.equal(busy.tech(), "guardrails", "the week arriving late doesn't move someone who has chosen");
  const reading = await open(), details = reading.$("#p-langgraph details");
  details.open = true;
  reading.$("#agent-framework ol").dispatch("toggle", { target: details });
  reading.learnWeek(6);
  assert.equal(reading.tech(), "agent-framework", "nor someone reading a tool");
});

test("AC-ALT-LINKS: old addresses lead to the same part, and closing or Back stays on the page", async () => {
  const forward = { "next/alt-research.html": ["alternatives.html", ""], "alt-research.html": ["next/alternatives.html", ""], "next/alt-research-example.html": ["alternatives.html", "#example"], "alt-research-example.html": ["next/alternatives.html", "#example"] };
  for (const [file, [to, part]] of Object.entries(forward)) {
    const page = readRepo(file);
    assert.ok(page.length < 1700, file + " only forwards");
    assert.ok(page.includes(`l.replace("${to}" + (l.search || "") + (l.hash || "${part}"));`), file);
    assert.ok(page.includes(`<noscript><meta http-equiv="refresh" content="0; url=${to}${part}"></noscript>`), file);
  }
  for (const [w, tech] of Object.entries(TECH_OF_WEEK)) {
    for (const at of [{ search: "?w=" + w }, { hash: "#step-w" + w }, { hash: "#w" + w }]) {
      const page = await open(at);
      assert.deepEqual([page.up(), page.weekShown()], [["weeks"], "w" + w], JSON.stringify(at));
      assert.equal(page.tech(), tech, JSON.stringify(at) + " shows the week's technology behind the panel");
      if (at.search) assert.equal(page.address(), `?tech=${tech}#w${w}`);
      page.press("Escape");
      assert.deepEqual([page.up(), page.window.location.hash], [[], ""]);
    }
  }
  const late = await open({ hash: "#weeks" });
  assert.equal(late.weekShown(), "how");
  late.learnWeek(7);
  assert.equal(late.weekShown(), "w7", "a week that arrives after the panel opened is shown");
  assert.equal((await open({ hash: "#step-how" })).weekShown(), "how");
  assert.equal((await open({ hash: "#ar8-3" })).weekShown(), "w8", "an old tab address opens its week");
  for (let n = 1; n <= 7; n++) assert.deepEqual((await open({ hash: "#step-" + n })).up(), ["example"]);
  const odd = await open({ search: "?w=77" });
  assert.deepEqual([odd.up(), odd.address()], [[], ""]);

  const page = await open({ search: "?tech=vector-store&needs=offline", week: 2 });
  page.$("#al-week").click();
  page.$('.al-weeks a[href="#w5"]').click();
  assert.deepEqual([page.weekShown(), page.address()], ["w5", "?tech=vector-store&needs=offline#w5"]);
  page.window.history.back();
  assert.deepEqual([page.up(), page.address(), page.tech()], [[], "?tech=vector-store&needs=offline", "vector-store"], "one Back closes it, picks kept");
});

test("AC-ALT-LINKS: a tool has its own address, and every weekly choice leads to a tool that exists", async () => {
  const page = await open({ hash: "#p-chroma", week: 8 });
  assert.equal(page.tech(), "vector-store");
  assert.ok(page.$("#p-chroma details").open);
  assert.ok(page.doc.activeElement === page.$("#p-chroma summary"));
  assert.equal((await open({ hash: "#graph-database" })).tech(), "graph-database");
  const ids = page.$$("li[data-fit]").map((li) => li.id);
  assert.equal(new Set(ids).size, DATA.slots.flatMap((s) => s.products).length);
  const links = page.$$(".al-see a").map((a) => a.getAttribute("href").slice(1));
  assert.ok(links.length > 20 && links.every((id) => ids.includes(id)));
});

test("AC-ALT-LINKS: one name everywhere, and search still finds the old one", async () => {
  for (const f of ["next/topnav.js", "next/shell.js", "next/pages.js", "next/ask-context.js", "next/viz/registry.json", "next/tools/lesson-lib.cjs"]) {
    assert.doesNotMatch(readRepo(f), /["']alt-research(?:-example)?(?:\.html)?["'](?!:)|"Alternative research"|Alt research/, f);
  }
  const page = await open();
  assert.equal(words(page.$("h1")), "Alternatives");
  const entry = page.window.PAGES.filter((p) => /alternatives/i.test(p.title + p.file));
  assert.equal(entry.map((p) => p.file).join(), "alternatives.html");
  assert.match(entry[0].purpose, /alternative research/i);
});

const plain = (list) => (list || []).map((t) => t.text || t);
const SENTENCES = [16, 7, 16, 14, 14, 0, 7, 14, 22];   // in each week's choices; Week 6's are all in the tools' own rows
const TASKS = {
  1: "Compare a current Claude Sonnet model on Amazon Bedrock with an open model (gpt-oss-120B) that you run on Bedrock or Ollama, for your client's intake assistant. Recommend one, with a one-paragraph reason. A healthcare client needs a signed health-data agreement (a BAA) and data that stays in their account. A finance client needs a record they can audit and a cost they can predict at high volume.",
  2: "Compare pgvector, in your client's Postgres, with Pinecone Standard and its HIPAA add-on, as the vector store for your client's document search. Recommend one, with a one-paragraph reason. A healthcare client needs the HIPAA cover and control over where data lives. A finance client gains from keeping vectors next to their main records and audit data.",
  3: "Compare the OpenAI Agents SDK with the Claude Agent SDK for your client's single intake agent. Recommend one, with a one-paragraph reason. For healthcare, the system runs Claude on Bedrock. For finance, being able to change models and to audit matters. In one sentence, say whether you'd trace it with LangSmith, or with Langfuse or Phoenix that you host, and why.",
  4: "Work as one research team across both choices below. For every option, answer four questions together: where does it help most, what are its honest tradeoffs, what does it cost to start (effort, learning, new systems, licences), and what does it cost to leave (lock-in, the way out, what survives). Finish with one recommendation per client that any of you can defend alone. For finance, loan data already lives in PostgreSQL. For healthcare, patient data has to stay put and access roles must be mature.",
  5: "Build one shared decision table for the Week 5 client questions. For each option, score how well it fits the question, whether it needs a path through the graph, what it's allowed to reach, how hard it is to test, how slow it is and how far it spreads, where its evidence comes from, what it does when there's no answer, and the evidence that would make you switch. Recommend the simplest path you can defend for one healthcare question and one payments question.",
  6: "Use the trainer's workload card to compare MSK, Kafka you run yourself, Google Cloud Managed Service for Apache Kafka, and Pub/Sub. Make one shared table covering compatibility, ownership, what you scale by, storage, network and data-out costs, identity, replay and order, moving to it, and what would change your mind. Don't set anything up or invent prices. Leave a price blank unless you have a dated source for it.",
  7: "Use the trainer's made-up Project 2 workload to compare Terraform, OpenTofu, a cloud's own tool, and Ansible against replaceable images. Recommend one way to deliver on the client's main cloud. Say where state lives, which part is tied to that cloud, who reviews what, how you'd prove you can undo or rebuild it, and one fact that would reverse your choice. Don't initialize, connect, plan, apply, destroy or deploy anything.",
  8: "Compare Langfuse that you host with LangSmith's hosted service for your client. Recommend one, with a one-paragraph reason that covers where data lives and whether health or personal data is exposed, the total cost at about 50,000 traces a month, who runs it, and how locked in you'd be after 12 months. As an extra, say whether you'd record traces with OpenTelemetry or OpenLLMetry underneath, so you could change the tool later.",
  9: "Compare the open source guardrails you host (Presidio plus NeMo Guardrails) with Lakera, from Check Point, for your client. Recommend one, with a one-paragraph reason that covers where data flows and whether any prompt leaves the client, upkeep against a supplier's service promise, cost, and how the client's security review would react. Add one sentence on which secret scanner you'd put in the pipeline, gitleaks or TruffleHog, and why.",
};

test("AC-ALT-KEEP: nine weeks of tasks, choices and sources are all still here", async () => {
  const page = await open();
  assert.deepEqual(WEEKS.map((w) => w.sources.length), [6, 6, 5, 5, 4, 6, 6, 6, 7], "as many sources as the page this replaced");
  assert.deepEqual(WEEKS.map((w) => w.alts.length), [4, 4, 4, 2, 4, 4, 4, 4, 4], "and as many choices");
  for (const w of WEEKS) {
    const section = page.$("#w" + w.w), text = straight(words(section));
    for (const said of [w.title, TASKS[w.w], w.about, ...w.alts.flatMap((a) => [a.name, ...plain(a.text)])]) assert.ok(text.includes(straight(said)), `Week ${w.w}: ${said}`);
    const choices = section.querySelectorAll(".al-choice > p").filter((p) => !p.matches(".al-see, .js-only")).map((p) => words(p).replace(/ \S+ Read \w+ \d+, \d+$/, "")).join(" ");
    assert.equal(choices.split(/[.?!](?:\s|$)/).filter(Boolean).length, SENTENCES[w.w - 1], `Week ${w.w}: no sentence about its choices is lost`);
    assert.deepEqual(section.querySelectorAll(".rd-sources a").map((a) => a.getAttribute("href")), w.sources.map((s) => s[1]));
    assert.match(text, /this Friday/);
    assert.ok(text.includes("Read " + day(w.read)));
    assert.equal(section.querySelectorAll("[data-mine]").length, w.w === 4 ? 0 : 4, "Week 4 is the group's");
  }
  const how = straight(words(page.$("#how")));
  for (const said of [/four alternatives/, /each of you is assigned one/, /the rotation shares out every slot/, /about 10 minutes on Friday/, /Week 4 is different/, /Mark the one you were given/, /saved on this device only/]) assert.match(how, said);
  for (const p of DATA.slots.flatMap((s) => s.products)) for (const n of p.from_weeks || []) {
    const row = straight(words(page.$$("li[data-fit]").find((li) => words(li.querySelector(".al-name")) === p.name)));
    assert.ok(row.includes("From Week " + n.week) && plain(n.text).every((t) => row.includes(straight(t))) && row.includes(`Read ${day(n.read)}. Not checked again since`), p.name);
  }
  for (const slot of DATA.slots) assert.equal(straight(words(page.$(`#${slot.id} .al-top`).nextElementSibling)), slot.job, "what a " + slot.name + " is, under its name");
  assert.equal(page.$$("#example section").length, 7);
});

test("AC-ALT-KEEP: \"This one is mine\" keeps what learners already marked, and nothing else is saved or sent", async () => {
  const KEY = "fde-d:v1", saved = (page) => JSON.parse(page.window.localStorage.getItem(KEY) || "{}");
  const chip = (page, id) => page.$(`[data-mine="${id}"]`).getAttribute("aria-pressed");
  const page = await open({ stored: { [KEY]: JSON.stringify({ "rd:mine": { 2: 3 }, "rd:other": "kept" }) } }), before = saved(page), sent = page.requests.length;
  assert.deepEqual([chip(page, "2:3"), chip(page, "2:0")], ["true", "false"], "marked on the old page");
  page.goTo("vector-store");
  page.pick("offline");
  page.$("#al-week").click();
  assert.deepEqual(saved(page), before, "picks are not saved");
  assert.equal(page.requests.length, sent, "and not sent");
  page.$('[data-mine="5:1"]').click();
  assert.deepEqual(saved(page), { ...before, "rd:mine": { 2: 3, 5: "1" } });
  assert.doesNotMatch(readRepo("next/alternatives.js"), /localStorage|sessionStorage|fetch\(|XMLHttp|sendBeacon|cookie/);
});

test("AC-ALT-KEEP: without scripts, every tool, reason and source is on the page and none is hidden", () => {
  const doc = html();
  for (const tag of doc.match(/<(?:section|li|details|ol|ul|div|p)\b[^>]*>/g)) assert.doesNotMatch(tag, /\shidden\b|display:\s*none/, tag);
  assert.equal((doc.match(/<li id="p-/g) || []).length, DATA.slots.flatMap((s) => s.products).length);
  assert.match(doc, /<section class="js-only" aria-labelledby="need-h">/, "the needs can't do anything there, so they don't show");
  assert.doesNotMatch(doc, /<img|logo/i, "a letter on a color, never a logo");
  for (const slot of doc.split('<section class="al-slot"').slice(1)) {
    const two = slot.match(/class="al-sq"[^>]*>[^<]+/g).map((sq) => sq.replace(/.*>/, ""));
    assert.equal(new Set(two).size, two.length, "no two squares in a technology share letters: " + two);
    assert.ok(two.every((l) => /^[A-Za-z]{2}$/.test(l)));
  }
});
