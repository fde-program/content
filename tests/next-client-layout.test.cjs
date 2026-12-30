"use strict";
// The client workspace layout each learner sets for themselves (next/client-layout.js). Charles, Dec 18: "maybe we
// also allow the chat sections to be draggable & collapsible"; the clickable draft was approved the same day.
// Columns resize and hide at 1100px and wider; notes cards fold and move; all of it stays in this browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const lay = read("next/client-layout.js");
const src = read("next/client-lead.js");
const css = read("next/client-lead.css");
const html = read("next/client-lead.html");

function load(stored) {
  const mem = new Map(stored === undefined ? [] : [["fde-lead:layout-v1", stored]]);
  const win = { localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) } };
  win.window = win;
  vm.runInNewContext(lay, win);
  return { api: win.FDE_CLIENT_LAYOUT, mem };
}
const plain = (x) => JSON.parse(JSON.stringify(x));

test("AC-LAYOUT-1: nothing stored gives the usual layout: 288px conversations, 300px notes, People folded, the rest open", () => {
  const { api } = load();
  assert.deepEqual(plain(api._test.state()), { rail: 288, side: 300, railClosed: false, sideClosed: false, order: [], fold: {} });
  assert.equal(api.folded("people"), true);
  for (const id of ["codex", "tickets", "decisions"]) assert.equal(api.folded(id), false, id);
});

test("AC-LAYOUT-2: a stored layout is checked before use: widths clamp, junk is dropped, bad JSON falls back", () => {
  let { api } = load(JSON.stringify({ rail: 9999, side: 10, railClosed: "yes", sideClosed: true, order: ["tickets", "<img>", 5, "codex"], fold: { tickets: true, people: "no", "x y": true } }));
  const s = plain(api._test.state());
  assert.equal(s.rail, 380); assert.equal(s.side, 260);
  assert.equal(s.railClosed, false, "only true counts"); assert.equal(s.sideClosed, true);
  assert.deepEqual(s.order, ["tickets", "codex"]);
  assert.deepEqual(s.fold, { tickets: true });
  ({ api } = load("{not json"));
  assert.deepEqual(plain(api._test.state()), plain(api._test.blank()));
});

test("AC-LAYOUT-3: the learner's order comes first; cards it doesn't name keep their usual place after it; missing cards drop out", () => {
  const { api } = load(JSON.stringify({ order: ["decisions", "codex"] }));
  const items = ["codex", "tickets", "decisions", "people"].map((id) => ({ id, node: { id } }));
  assert.deepEqual(api.arrange(items).map((n) => n.id), ["decisions", "codex", "tickets", "people"]);
  assert.deepEqual(api.arrange([{ id: "codex", node: null }, { id: "decisions", node: { id: "decisions" } }, { id: "people", node: { id: "people" } }]).map((n) => n.id), ["decisions", "people"], "a past week has no Codex card");
});

test("AC-LAYOUT-4: a fold the learner chose wins over the usual one", () => {
  const { api } = load(JSON.stringify({ fold: { people: false, tickets: true } }));
  assert.equal(api.folded("people"), false);
  assert.equal(api.folded("tickets"), true);
});

test("AC-LAYOUT-5: the layout stays in this browser: one localStorage key, no network, no learner data", () => {
  assert.match(lay, /var KEY = "fde-lead:layout-v1";/);
  assert.doesNotMatch(lay, /fetch\(|XMLHttpRequest|sendBeacon|FDE_RUN_URL|\/leads\//);
});

test("AC-LAYOUT-6: the page loads client-layout.js before client-lead.js, which mounts it once on the workspace", () => {
  const a = html.indexOf('<script src="client-layout.js"></script>'), b = html.indexOf('<script src="client-lead.js?v=2"></script>');
  assert.ok(a > 0 && a < b);
  assert.match(src, /if \(LAY\(\)\) LAY\(\)\.mount\(ws, \{ say: say, redraw: drawSideSafe \}\);/);
  assert.match(src, /function drawSideSafe\(\) \{ if \(LAY\(\) && LAY\(\)\.hold\(\)\) return; keep\(side, drawSide\); \}/, "a refresh waits while a card is being dragged");
});

test("AC-LAYOUT-7: every notes card folds by its title and moves by a labelled grip; the column header hides notes", () => {
  for (const id of ["codex", "tickets", "decisions", "people"]) {
    assert.ok(src.includes('"data-card": "' + id + '"'), "card " + id);
    assert.ok(src.includes('grip("' + id + '"'), "grip " + id);
  }
  for (const id of ["codex", "tickets", "decisions"]) assert.ok(src.includes('"data-fold": ' + (id === "codex" ? '"codex"' : "id")) || src.includes('foldBtn("' + id + '"'), "fold " + id);
  assert.match(src, /"aria-label": "Move " \+ label \+ "\. Up and down arrow keys move it; you can also drag it\."/);
  assert.match(src, /"aria-expanded": String\(!f\), "aria-controls": "nc-b-" \+ id/);
  assert.match(src, /"data-side-hide": true, "aria-label": "Hide notes"/);
  assert.match(src, /"data-rail-hide": true, "aria-label": "Hide conversations"/);
  assert.match(src, /"data-layout-reset": true, text: "Reset the layout"/);
  // keyboard: separators resize with the arrow keys and hide on Enter; grips move with Up and Down
  assert.match(lay, /setAttribute\("role", "separator"\)/);
  assert.match(lay, /e\.key === "Enter"/);
  assert.match(lay, /e\.key === "ArrowUp" \|\| e\.key === "ArrowDown"/);
});

test("AC-LAYOUT-8: the widths come from the learner's layout at 1100px and wider; a hidden column keeps a strip to bring it back", () => {
  assert.match(css, /\.sim-ws \{ grid-template-columns: var\(--ws-rail, 288px\) minmax\(0, 1fr\) var\(--ws-side, 300px\); \}/);
  assert.match(css, /\.sim-ws\[data-rail="closed"\] > \.sim-rail > \.ws-strip, \.sim-ws\[data-side="closed"\] > \.sim-side > \.ws-strip \{ display: flex; height: 100%; \}/);
  const block = css.slice(css.indexOf("/* ======================================================================== the learner's own layout"));
  assert.doesNotMatch(block, /transition:[^;]*(left|top|width|height|all)/, "only transform animates");
  assert.match(block, /prefers-reduced-motion: reduce\) \{ \.nc-chev \{ transition: none; \}/);
});
