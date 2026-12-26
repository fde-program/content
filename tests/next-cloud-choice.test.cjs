"use strict";
// "Your cloud" (next/cloud-pick.js), its avatar menu row (next/learner.js) and the trainer desk's cloud column (trainer.html).
// Charles, Dec 7: "Can we have that marked in their profile we need to split the group relatively evenly" and
// "They will pick but I'll also give them the details and have them work out who wants to work with what".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const cloudSrc = read("next/cloud-pick.js");
function store(init) { const m = new Map(Object.entries(init || {})); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
const tick = () => new Promise((r) => setTimeout(r, 0));

async function dialog(answer) {
  const doc = new Document("<html><head></head><body></body></html>");
  doc.readyState = "complete";
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  proto.showModal = function () { this.setAttribute("open", ""); this.open = true; };
  proto.close = function () { this.open = false; };
  const sent = [], events = [];
  const fetch = async (url, init) => {
    sent.push({ url, init });
    if (url.endsWith("/auth/profile")) return { ok: true, status: 200, json: async () => ({ ok: true, profile: { displayName: "Avery Quinn", cloud: null } }) };
    return answer(init);
  };
  const local = store({ fde_identity: JSON.stringify({ code: "SYNTHETIC-CODE", name: "Avery Quinn" }), fde_session: "tok.sig" });
  const win = { document: doc, FDE_RUN_URL: "https://service.example", fetch, localStorage: local,
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } } };
  win.window = win;
  doc.dispatchEvent = (e) => events.push(e);
  vm.runInNewContext(cloudSrc, win);
  await win.FDE_CLOUD.open();
  return { doc, sent, events, local };
}

test("AC-CLOUD-1: the learner picks AWS or Google Cloud; only the pick goes to POST /auth/cloud, and lessons follow it", async () => {
  const d = await dialog(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, cloud: "gcp" }) }));
  assert.equal(d.sent[0].url, "https://service.example/auth/profile", "opening reads the saved pick");
  d.doc.querySelector(".cp-form").dispatch("submit");
  assert.equal(d.doc.getElementById("cp-err").textContent, "Pick AWS or Google Cloud.", "nothing is picked for them");
  assert.equal(d.sent.length, 1);
  d.doc.getElementById("cp-gcp").checked = true;
  d.doc.querySelector(".cp-form").dispatch("submit");
  await tick(); await tick();
  assert.equal(d.sent[1].url, "https://service.example/auth/cloud");
  assert.deepEqual(JSON.parse(d.sent[1].init.body), { cloud: "gcp" });
  assert.equal(d.local.getItem("fde_cloud_path"), "gcp", "lessons open on the chosen cloud");
  assert.equal(d.doc.querySelector(".fk-state").getAttribute("data-state"), "saved");
  assert.ok(d.events.some((e) => e.type === "fde-cloud-path-change" && e.detail.path === "gcp"));
});

test("AC-CLOUD-2: before the backend route is live, the pick stays in this browser and says so", async () => {
  const d = await dialog(async () => ({ ok: false, status: 404, json: async () => ({ ok: false, error: "not_found" }) }));
  d.doc.getElementById("cp-aws").checked = true;
  d.doc.querySelector(".cp-form").dispatch("submit");
  await tick(); await tick();
  const st = d.doc.querySelector(".fk-state");
  assert.equal(st.getAttribute("data-state"), "local");
  assert.match(st.textContent, /isn't switched on yet/);
  assert.equal(d.local.getItem("fde_cloud_path"), "aws");
});

test("AC-CLOUD-3: learners get a Your cloud row in the avatar menu; trainers and admins don't", () => {
  const js = read("next/learner.js");
  assert.match(js, /if \(!ROLE_WORD\[idt\.role\]\) \{\s+\/\/ learners pick a cloud/);
  assert.match(js, /function openCloud\(\) \{ lazyOpen\("cloud-pick\.js", "data-cloud-pick", "fde-cloud-ready", "FDE_CLOUD"\); \}/);
  // draft 3 (Dec 9): arrow keys walk every visible row in the menu, so the Your cloud row is included when it's there
  assert.match(js, /var items = Array\.prototype\.filter\.call\(menu\.querySelectorAll\("a, button"\)/, "arrow keys include the row when it's there");
});

test("AC-CLOUD-4: the trainer desk shows each learner's cloud and a running count, with no assignment", () => {
  const html = read("next/trainer.html");
  // The logins table has no Cloud column (Dec 9). The running count is a list of three beside it (Dec 26).
  assert.doesNotMatch(html, /<th scope="col">Cloud<\/th>/);
  assert.match(html, /<h2 id="lg-cl-h">Clouds picked<\/h2><dl id="cloud-count"><\/dl>/);
  assert.match(html, /factRow\("AWS", n\.aws\) \+ factRow\("Google Cloud", n\.gcp\) \+ factRow\("Not picked yet", n\.none\)/);
  const fn = html.slice(html.indexOf("const CLOUD_NAMES"), html.indexOf("function cloudCount(list)"));
  const ctx = {}; vm.runInNewContext(fn + "; this.cloudCounts = cloudCounts; this.cloudCell = cloudCell;", ctx);
  ctx.esc = (s) => s;
  const list = [{ role: "learner", cloud: "aws" }, { role: "learner", cloud: "gcp" }, { role: "learner", cloud: "aws" }, { role: "learner" }, { role: "trainer", cloud: "aws" }];
  assert.deepEqual({ ...ctx.cloudCounts(list) }, { aws: 2, gcp: 1, none: 1 }, "trainers aren't counted");
  assert.match(ctx.cloudCell({ role: "learner" }), /Not picked/);
  assert.match(ctx.cloudCell({ role: "learner", cloud: "gcp" }), /Google Cloud/);
  assert.match(ctx.cloudCell({ role: "learner", cloud: "<b>" }), /Not picked/, "only aws or gcp is shown");
  assert.doesNotMatch(html.slice(html.indexOf("const CLOUD_NAMES"), html.indexOf("// Email sign-in (assets")), /fetch\(/, "the desk only reads; it never sets a cloud");
});

// fde-backend PR 43's POST /auth/cloud: {ok, cloud} on success, 401 signed out, 403 a trainer, 400 anything else.
test("AC-CLOUD-5: the dialog follows the backend's answers: 403 says learners only, 400 asks again, and a saved pick shows on reopening", async () => {
  const pick = async (status, body) => {
    const d = await dialog(async () => ({ ok: status === 200, status, json: async () => body }));
    d.doc.getElementById("cp-aws").checked = true;
    d.doc.querySelector(".cp-form").dispatch("submit");
    await tick(); await tick();
    return d;
  };
  const tr = await pick(403, { ok: false, error: "learners_only" });
  assert.equal(tr.doc.querySelector(".fk-state").getAttribute("data-state"), "trainer");
  assert.equal(tr.local.getItem("fde_cloud_path"), null, "nothing is kept for a refused pick");
  const bad = await pick(400, { ok: false, error: "bad_cloud" });
  assert.equal(bad.doc.getElementById("cp-err").textContent, "Pick AWS or Google Cloud.");
  const odd = await pick(200, { ok: true, cloud: "azure" });
  assert.equal(odd.doc.querySelector(".fk-state").getAttribute("data-state"), "error", "only aws or gcp is taken back from the route");
  const off = await pick(503, { ok: false, error: "unavailable" });
  assert.equal(off.doc.querySelector(".fk-state").getAttribute("data-state"), "error");
  // reopening reads profile.cloud from GET /auth/profile
  const doc = new Document("<html><head></head><body></body></html>");
  const proto = Object.getPrototypeOf(doc.createElement("div"));
  proto.showModal = function () { this.setAttribute("open", ""); this.open = true; };
  const win = { document: doc, FDE_RUN_URL: "https://service.example", localStorage: store({ fde_identity: JSON.stringify({ code: "SYNTHETIC-CODE" }), fde_session: "tok.sig" }),
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, profile: { displayName: "Avery Quinn", cloud: "gcp" } }) }),
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } } };
  win.window = win; doc.dispatchEvent = () => {};
  vm.runInNewContext(cloudSrc, win);
  await win.FDE_CLOUD.open();
  assert.equal(doc.getElementById("cp-gcp").checked, true);
  assert.equal(doc.querySelector(".fk-state").getAttribute("data-state"), "current");
});
