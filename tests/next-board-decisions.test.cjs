"use strict";
// Decisions the reader makes on the flow (Weeks 4 and 5): every decision step gives one reason per option, the
// board shows no choice while a decision waits for the reader, and the lesson asks before it shows the run's pick.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const SPECS = ["w04-multi-agent-triage.js", "w05-graphrag-service.js"];

async function gatesOf(f) {
  const core = await import(path.join(dir, "board", "flow3d-core.js"));
  const m = core.buildModel((await import(path.join(dir, "board", "specs", f))).default);
  assert.deepEqual(m.errors, [], f);
  const out = [];
  for (const s of m.scenarios) for (const v of s.variants) v.beats.forEach((b, i) => { if (b.t === "gate") out.push({ s: s.id, b, i, beats: v.beats, m, core }); });
  return out;
}

test("every Week 4 and Week 5 decision gives one plain reason for each option", async () => {
  for (const f of SPECS) {
    const gates = await gatesOf(f);
    assert.ok(gates.length >= 6, f + " has its decisions");
    for (const { s, b } of gates) {
      assert.ok(Array.isArray(b.why), `${f} ${s}: "${b.q}" has reasons`);
      assert.equal(b.why.length, b.options.length, `${f} ${s}: one reason per option`);
      assert.ok(b.pick >= 0 && b.pick < b.options.length, `${f} ${s}: the run's pick is an option`);
      for (const w of b.why) {
        assert.match(w, /^[A-Z][^]*\.$/, `${f} ${s}: "${w}" is a whole sentence`);
        assert.ok(w.length <= 140, `${f} ${s}: "${w}" fits on two phone lines`);
        assert.doesNotMatch(w, /—|–|!/, `${f} ${s}: no dashes or exclamation marks`);
      }
      assert.equal(new Set(b.why).size, b.why.length, `${f} ${s}: no reason is repeated`);
    }
  }
});

test("options that nobody would pick are replaced by real alternatives", async () => {
  const opts = [];
  for (const f of SPECS) for (const { b } of await gatesOf(f)) opts.push(...b.options);
  for (const weak of ["More agents look more advanced", "A bigger index", "Running MERGE twice", "A slide of the design", "The agent census"]) assert.ok(!opts.includes(weak), weak);
});

test("a decision the reader has not answered shows no choice on the board", async () => {
  const [{ b, i, beats, m, core }] = await gatesOf("w05-graphrag-service.js");
  const at = b.p + b.d;
  const shown = core.computeState(m, beats, at, true).gates.find((g) => g.n === b.n);
  assert.equal(shown.pick, b.pick, "without a hold the run's choice shows, as before");
  const held = core.computeState(m, beats, at, true, new Set([i])).gates.find((g) => g.n === b.n);
  assert.equal(held.pick, -1, "held: no option is chosen");
  assert.match(read(path.join("board", "flow3d-scene.js")), /const chosen = \(reduce \|\| gs\.u > 0\.45\) && gs\.pick >= 0/, "the 3D tag marks nothing while held");
});

test("play stops at an unanswered decision, and the lesson asks first", () => {
  const core = read(path.join("board", "flow3d-core.js"));
  assert.match(core, /const askGates = opts\.askGates === true;/, "off unless the host asks, so other boards are unchanged");
  assert.match(core, /nextTarget\(\) == null \|\| isHeld\(stepAt\(pos\)\)\) \{ stop\(\); return; \}/, "Play stops on a held decision");
  assert.match(core, /answerGate\(k\) \{/, "the host can settle a decision");
  const L = read("lesson.js");
  assert.match(L, /askGates: true,/, "lesson pages turn it on");
  assert.match(L, /if \(j === it\.pick\) \{ settleGate\(k, j\); return; \}/, "a right pick settles the decision");
  assert.match(L, /o\.querySelector\("\.why"\)\.textContent = i === j \? it\.why\[j\] : ""/, "a wrong pick shows why under the option, and is not kept");
  assert.match(L, /data-reveal="/, "the reader can ask for the run's choice instead");
  assert.match(L, /"Your call, before the run shows its choice" : it\.log/, "the step's line keeps the run's answer back until the reader picks");
  assert.match(read("lesson.css"), /\.play-reveal \{ justify-self: start; min-height: 44px; \}/, "the reveal control is a 44px target");
});
