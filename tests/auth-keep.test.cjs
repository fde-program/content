"use strict";
// FDE_KEEP in assets/js/auth.js: what a page may show while it asks the service again.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const src = fs.readFileSync(require.resolve("../assets/js/auth.js"), "utf8");

function store(o) {
  Object.defineProperties(o, { getItem: { value: (k) => (k in o ? o[k] : null) }, setItem: { value: (k, v) => { o[k] = String(v); } }, removeItem: { value: (k) => { delete o[k]; } } });
  return o;
}
function load() {
  const local = store({ fde_session: "token-one" }), session = store({ other: "stays" }), clock = { now: 1e12 };
  const window = { FDE_RUN_URL: "" };
  class When extends Date { static now() { return clock.now; } }
  vm.runInNewContext(src, { window, localStorage: local, sessionStorage: session, Date: When, URL, document: { currentScript: null, addEventListener() {} } });
  return { keep: window.FDE_KEEP, local, session, clock };
}

test("AC-SPEED-KEEP: an answer is kept for this sign-in only, for 12 hours, and clear removes nothing else", () => {
  const p = load();
  p.keep.put("/me/progress", { week: 4 });
  assert.equal(p.keep.get("/me/progress").body.week, 4);
  assert.ok(!JSON.stringify(p.session).includes("token-one"), "the key itself is not written");
  p.local.fde_session = "token-two";
  assert.equal(p.keep.get("/me/progress"), null, "someone else's sign-in");
  p.local.fde_session = "token-one";
  p.clock.now += 432e5;
  assert.equal(p.keep.get("/me/progress"), null, "too old");
  p.clock.now -= 432e5;
  p.keep.clear();
  assert.equal(p.keep.get("/me/progress"), null);
  assert.equal(p.session.other, "stays");
});

test("AC-SPEED-KEEP: every way out clears what was kept", () => {
  const read = (f) => fs.readFileSync(require.resolve("../" + f), "utf8");
  assert.match(src, /function clear\(\) \{\s*window\.FDE_KEEP\.clear\(\);/);
  for (const f of ["next/learner.js", "next/client-lead.js"]) assert.match(read(f), /FDE_KEEP\.clear\(\);\s*try \{ (root\.)?localStorage\.removeItem\("fde_identity"\)/, f);
});
