/* Week 3's daily flows (approved draft v18, content move Dec 22 2026). Each day plays its own short flow on Lakeside
   County Permit Office, not one board for the week, and a learner's saved run on the week's earlier flow is kept. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const dir = path.join(__dirname, "..", "next");
const read = (p) => fs.readFileSync(path.join(dir, p), "utf8");
const DAYS = [1, 2, 3, 4, 5].map((d) => "w03d" + d);
const ADVANCED = { w03d1: "wrong-tool", w03d2: "other-district", w03d3: "restart", w03d4: "not-migrated", w03d5: "regression" };
const lesson = (id) => { const c = { window: {} }; vm.runInNewContext(read(id + "-data.js"), c); return c.window.LESSON; };
const spec = async (id) => (await import(path.join(dir, "board", "specs", id + "-flow.js"))).default;
const strings = (o) => typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(strings) : [];

test("each Week 3 day opens its own flow, on its simple run", async () => {
  const core = await import(path.join(dir, "board", "flow3d-core.js"));
  for (const id of DAYS) {
    const b = JSON.parse(JSON.stringify(lesson(id).boards));
    assert.deepEqual(b, [{ spec: "./board/specs/" + id + "-flow.js", name: "Lakeside permit desk, Day " + id[4], start: "happy", save: "dayFlow" }], id);
    const s = await spec(id), m = core.buildModel(s);
    assert.deepEqual(m.errors, [], id);
    assert.equal(s.title.slice(0, 6), "Day " + id[4] + ":", id);
    assert.deepEqual(m.scenarios.map((x) => x.id), ["happy", ADVANCED[id]], id + ": a simple run, then one optional advanced run");
    // both levels can be seen and picked: the board draws one card per run, named by its level, and the page says which to start with
    assert.match(s.scenarios[0].name, /^Simple: /, id);
    assert.match(s.scenarios[1].name, /^Advanced, optional: /, id);
    assert.match(read(id + ".html"), /It has two levels\. Start with <b>Simple<\/b>, the usual path\. <b>Advanced<\/b> is optional/, id + " names both levels above the steps");
    const points = s.scenarios[0].variants[0].steps.filter((x) => !x.go && x.log !== "").length;
    assert.ok(points >= 5 && points <= 7, id + ": the simple run has " + points + " points, ending included");
    assert.ok(s.nodes.length >= 5 && s.nodes.length <= 8, id + " has 5 to 8 blocks, not the week's");
    // the page's own line names the day, so the heading is the title without it
    const title = s.title.replace(/^Day \d+: /, "");
    assert.ok(read(id + ".html").includes('<h2 id="board-h" class="step-h">' + title[0].toUpperCase() + title.slice(1) + "</h2>"), id + " shows the flow's title");
  }
});

test("each flow uses only the permits and clerks its own lesson introduces", async () => {
  for (const id of DAYS) {
    const page = read(id + ".html"), table = page.slice(page.indexOf('id="start"'), page.indexOf('class="step core"'));
    for (const t of new Set(strings(await spec(id)).join(" ").match(/LK-P-\d{4}/g))) assert.ok(table.includes(t), id + ": " + t + " is in Start here's permit table");
    for (const c of new Set(strings(await spec(id)).join(" ").match(/clerk-\d\d/g) || [])) assert.ok(page.toLowerCase().includes(c), id + ": " + c + " is in the lesson");
  }
});

test("the Day 2 refusal gives nothing away, as the lesson teaches", async () => {
  const s = await spec("w03d2");
  const refused = s.scenarios[1].variants[0].steps.find((x) => x.pass === "answer").log;
  assert.equal(refused, "You don't have access to this permit. If you think you should, ask your supervisor");
  assert.doesNotMatch(refused, /district/i);
  assert.match(read("w03d2.html"), /You don(?:’|'|&rsquo;)t have access to this permit\. If you think you should, ask your supervisor\./);
});

test("a run saved on the week's earlier flow is never overwritten", () => {
  const js = read("lesson.js");
  assert.match(js, /function runKey\(\) \{ return BOARDS\[boardIdx\]\.save \|\| "board"; \}/);
  assert.match(js, /var saved = ls\(\)\[runKey\(\)\];/);
  assert.match(js, /setLs\(function \(st\) \{ st\[runKey\(\)\] = \{ s: info\.scenario/);
  assert.doesNotMatch(js, /st\.board = /, "nothing writes st.board by name");
  for (const f of fs.readdirSync(dir).filter((x) => /^w\d\dd\d-data\.js$/.test(x) && !/^w03/.test(x)))
    assert.ok(lesson(f.slice(0, 5)).boards.every((b) => !b.save), f + ": the other weeks keep their saved run where it was");
});
