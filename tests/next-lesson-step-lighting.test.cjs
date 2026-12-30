"use strict";
// Every step of every chapter on the lesson board lights a part of the day's map, in Diagram and in Lanes, with full
// and with reduced motion. The board draws both views from one plan (next/viz/w3/viz-motion.js): a part is marked when
// the step's request is on it (active, the orange block and the orange lane), when the step lights it (lit), or when it
// left an outcome there (state). A step that marks nothing is a step a learner cannot place, and a step that marks a
// part the map or the day's lanes do not have is marked in one view and missing from the other.
// Covered: Weeks 3 to 5, the fifteen days whose board is a map (next/viz/w3/w3-viz.js). Weeks 1 and 2 draw bars,
// ladders and tables with no parts to name (next/viz/figkit.js), and Week 1 Day 1 draws the context window; their steps
// are checked by tests/next-lesson-board.test.cjs.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");

const NEXT = path.join(__dirname, "..", "next");
const VIZ = path.join(NEXT, "viz");
const VM = require(path.join(VIZ, "w3", "viz-motion.js"));
const PACE = require(path.join(VIZ, "w3", "viz-opt-core.js")).PACES.view;
const DAYS = [3, 4, 5].flatMap((w) => [1, 2, 3, 4, 5].map((d) => `w0${w}d${d}`));
const folder = (day) => ({ w03: "w3", w04: "w4", w05: "w5" })[day.slice(0, 3)];

// The detail file of each week, loaded the way a page loads it: Week 3's, then the week's own added to it.
const DETAIL = require(path.join(VIZ, "w3", "viz-opt-detail.js"));
require(path.join(VIZ, "w4", "w4-viz-detail.js")).addTo(DETAIL);
require(path.join(VIZ, "w5", "w5-viz-detail.js")).addTo(DETAIL);

// A day's map file writes to window; run it in its own sandbox so one day cannot read another's.
function mapOf(day) {
  const file = path.join(VIZ, folder(day), `${day}-viz.js`);
  const box = { window: {} };
  box.window.window = box.window;
  vm.runInNewContext(fs.readFileSync(file, "utf8"), box, { filename: file });
  return { map: box.window.W3VIZ, key: box.window.W3VIZ_DAY };
}

const marked = (view) => Object.keys(view.nodes).filter((id) => view.nodes[id].active || view.nodes[id].lit > 0.5 || view.nodes[id].state);

test("AC-STEP-LIGHT: every step of every chapter lights a part of the map, in both views and with reduced motion", () => {
  let steps = 0;
  for (const day of DAYS) {
    const { map, key } = mapOf(day);
    assert.ok(map && map.scenes.length, `${day}: a map with chapters`);
    for (let si = 0; si < map.scenes.length; si++) {
      const plan = VM.planScene(map, si, { pace: PACE });
      const where = `${day} chapter ${si + 1}`;
      assert.ok(plan.stages.length, `${where}: no steps at all`);
      for (const reduce of [false, true]) {
        for (let k = 0; k < plan.stages.length; k++) {
          const stage = plan.stages[k];
          const on = marked(VM.sceneAt(plan, stage.capAt, { reduce, pace: PACE }));
          assert.ok(on.length, `${where} step ${k + 1} of ${plan.stages.length}${reduce ? " (reduced motion)" : ""} lights nothing: "${stage.cap}"`);
          if (!reduce) steps++;
        }
      }
    }
    void key;
  }
  assert.ok(steps > 200, `all fifteen map days walked, not ${steps} steps`);
});

test("AC-STEP-LIGHT: a step never names a box the map has not got, or a lane the day has not got", () => {
  for (const day of DAYS) {
    const { map, key } = mapOf(day);
    const boxes = map.nodes.map((n) => n.id);
    const lanes = (DETAIL.DAYS[key] || {}).lanes;
    assert.ok(Array.isArray(lanes) && lanes.length, `${day}: the day's lanes are missing from the detail file`);
    for (const id of lanes) assert.ok(boxes.includes(id), `${day}: lane "${id}" is not a box on the map`);
    for (const id of boxes) assert.ok(lanes.includes(id), `${day}: box "${id}" has no lane`);
    for (let si = 0; si < map.scenes.length; si++) {
      const sc = map.scenes[si], where = `${day} chapter ${si + 1}`;
      for (const [field, list] of [["shows", sc.s], ["lights", sc.l], ["walks", sc.p]]) {
        for (const id of list || []) assert.ok(boxes.includes(id), `${where} ${field} "${id}", which is not a box on the map`);
      }
      const plan = VM.planScene(map, si, { pace: PACE });
      for (const stage of plan.stages) {
        for (const id of marked(VM.sceneAt(plan, stage.capAt, { pace: PACE }))) {
          assert.ok(boxes.includes(id) && lanes.includes(id), `${where} step "${stage.cap}" marks "${id}", which has no box or no lane`);
        }
      }
    }
  }
});

test("AC-STEP-LIGHT: every chapter says in its own data what it lights or walks, so no chapter falls back to the whole map", () => {
  for (const day of DAYS) {
    const { map } = mapOf(day);
    for (let si = 0; si < map.scenes.length; si++) {
      const sc = map.scenes[si];
      assert.ok((sc.l || []).length || (sc.p || []).length, `${day} chapter ${si + 1} neither lights nor walks a part of the map`);
    }
  }
});

test("AC-STEP-LIGHT: no chapter opens on a step that only shows the map", () => {
  for (const day of DAYS) {
    const { map } = mapOf(day);
    for (let si = 0; si < map.scenes.length; si++) {
      const plan = VM.planScene(map, si, { pace: PACE }), first = plan.stages[0];
      assert.notEqual(first.kind, "reveal", `${day} chapter ${si + 1} opens on "${first.cap}"`);
      assert.equal(first.start, 0, `${day} chapter ${si + 1}: its first step starts late`);
      // the first frame, not a frame a second in: what the chapter is about is marked before anything moves
      for (const reduce of [false, true]) {
        const v = VM.sceneAt(plan, 0, { pace: PACE, reduce });
        assert.ok(marked(v).length, `${day} chapter ${si + 1} marks nothing on its first frame${reduce ? ", with reduced motion" : ""}`);
      }
    }
  }
});
