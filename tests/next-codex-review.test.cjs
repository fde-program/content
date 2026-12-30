"use strict";
// The Code review block on Your progress (next/codex-review.js). Charles, Dec 9: a Codex review button, one a day
// per learner, and on Friday a second one on the dev-to-main PR. Runs the real script against the page model with a
// stubbed backend (GET/POST /me/codex-review, fde-backend draft PR 73).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const NEXT = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(NEXT, f), "utf8");
const html = read("progress.html");
const FORK = "fde-program/AA-fde-pc-insurance-modernization";
const PR = (n, extra) => Object.assign({ number: n, title: "Claim intake " + n, base: "dev", head: "feat", url: "https://github.com/" + FORK + "/pull/" + n, final: false }, extra);
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };

async function render(state, post) {
  const doc = new Document("<html><head></head><body>" + html.slice(html.indexOf("<main"), html.indexOf("</main>") + 7) + '<p id="live"></p></body></html>');
  doc.readyState = "complete";
  const fetched = [];
  const win = { document: doc, localStorage: { getItem: (k) => (k === "fde_session" ? "SESSION-T" : null) }, FDE_RUN_URL: "https://run.example.test" };
  win.fetch = async (url, init) => {
    fetched.push({ url, init: init || {} });
    const r = init && init.method === "POST" ? post(JSON.parse(init.body)) : (typeof state === "function" ? state() : state);
    return { ok: r.status === 200, status: r.status, json: async () => r.body };
  };
  win.window = win;
  vm.runInNewContext(read("codex-review.js"), win);
  await settle();
  return { doc, win, fetched };
}

test("AC-CXR-UI-1: the block follows the draft's Code review block and loads only from the session", () => {
  assert.match(html, /<section class="ld-blk" id="pg-codex" aria-labelledby="pg-codex-h" hidden>/);
  assert.match(html, /<div class="wl-top"><h2 id="pg-codex-h">Codex review<\/h2><span class="wst" id="pg-codex-state"><\/span><\/div>/);
  // Charles, Dec 9: Code review sits at the top of the right column, under this week's pull request.
  assert.ok(html.indexOf('id="pg-pr"') < html.indexOf('id="pg-codex"'), "Code review comes under the pull request row");
  assert.ok(html.indexOf('id="pg-codex"') < html.indexOf('id="pg-ai"'), "and above AI help today");
  assert.match(html, /<script src="codex-review.js"><\/script>/);
  const src = read("codex-review.js");
  assert.match(src, /"\/me\/codex-review"/);
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|\?id=|learnerId/, "text nodes only; the session names the learner");
});

test("AC-CXR-UI-2: open PRs listed with one Ask Codex button each, and one Final review button on the pull request row", async () => {
  const s = { status: 200, body: { ok: true, configured: true, usedToday: false, finalUsed: false, pulls: [PR(3), PR(5, { base: "main", head: "dev", final: true })] } };
  const { doc } = await render(s);
  assert.equal(doc.getElementById("pg-codex").hidden, false);
  assert.equal(doc.getElementById("pg-codex-state").textContent, "1 left today");
  const btns = doc.querySelectorAll("#pg-codex-list button");
  assert.deepEqual(btns.map((b) => b.textContent), ["Ask Codex"]);
  assert.equal(doc.getElementById("pg-final").hidden, false);
  assert.equal(doc.getElementById("pg-final").textContent, "Final review");
  assert.equal(doc.getElementById("pg-final-s").textContent, "#5, dev into main");
  assert.deepEqual(doc.querySelectorAll("#pg-codex-list .cx-b").map((n) => n.textContent), ["Into dev", "Final: dev into main"]);
  assert.equal(doc.querySelectorAll("#pg-codex-list a")[0].getAttribute("href"), "https://github.com/" + FORK + "/pull/3");
});

test("AC-CXR-UI-3: a press posts that PR once, then the day reads used and the row says Asked", async () => {
  let used = false;
  const state = () => ({ status: 200, body: { ok: true, configured: true, usedToday: used, today: used ? { pr: 3 } : null, finalUsed: false, pulls: [PR(3), PR(4)] } });
  const { doc, fetched } = await render(state, (b) => { used = true; return { status: 200, body: { ok: true, pr: b.pr } }; });
  doc.querySelector('#pg-codex-list button[data-pr="3"]').click();
  await settle();
  const posts = fetched.filter((f) => f.init.method === "POST");
  assert.equal(posts.length, 1);
  assert.deepEqual(JSON.parse(posts[0].init.body), { pr: 3 });
  assert.equal(posts[0].init.headers.authorization, "Bearer SESSION-T");
  assert.equal(doc.getElementById("pg-codex-state").textContent, "Used today");
  assert.equal(doc.querySelectorAll("#pg-codex-list button").length, 0, "no daily button left");
  assert.match(doc.getElementById("pg-codex-note").textContent, /^Asked\. Codex comments on pull request #3/);
  assert.match(doc.getElementById("live").textContent, /^Asked\./);
});

test("AC-CXR-UI-4: a refused press says why in plain words", async () => {
  const s = { status: 200, body: { ok: true, configured: true, usedToday: false, finalUsed: false, pulls: [PR(3)] } };
  const { doc } = await render(s, () => ({ status: 409, body: { ok: false, error: "pr_not_open" } }));
  doc.querySelector('#pg-codex-list button[data-pr="3"]').click();
  await settle();
  assert.equal(doc.getElementById("pg-codex-note").textContent, "That pull request isn't open any more.");
});

test("AC-CXR-UI-5: hidden with no route, no token or reviews off; a missing fork link says how to fix it", async () => {
  for (const s of [{ status: 404, body: { ok: false } }, { status: 200, body: { ok: true, configured: false, pulls: [] } }, { status: 200, body: { ok: true, configured: true, reason: "not_read", pulls: [] } }]) {
    const { doc } = await render(s);
    assert.equal(doc.getElementById("pg-codex").hidden, true);
  }
  const { doc } = await render({ status: 200, body: { ok: true, configured: true, reason: "not_linked", pulls: [] } });
  assert.equal(doc.getElementById("pg-codex").hidden, false);
  assert.equal(doc.getElementById("pg-codex-note").textContent, "Link your fork on the Client page to ask for a review.");
});

test("AC-CXR-UI-6: a link that isn't a fde-program PR is shown as text", () => {
  const ctx = { window: {} }; ctx.window.window = ctx.window;
  vm.runInNewContext(read("codex-review.js"), ctx.window);
  const t = ctx.window.FDE_CODEX_REVIEW._test;
  assert.equal(t.GH.test("https://github.com/fde-program/x/pull/3"), true);
  assert.equal(t.GH.test("https://evil.example/fde-program/x/pull/3"), false);
  assert.equal(t.GH.test("javascript:alert(1)"), false);
});

test("AC-CXR-UI-TR: a final review the trainer started reads 'Asked by your trainer' on the learner's card (Charles, Dec 18)", async () => {
  const s = { status: 200, body: { ok: true, configured: true, usedToday: false, finalUsed: true, final: { pr: 4, byTrainer: true }, pulls: [PR(3), Object.assign(PR(4), { final: true, base: "main", head: "dev" })] } };
  const { doc } = await render(s, () => ({ status: 500, body: {} }));
  const tags = doc.querySelectorAll("#pg-codex-list .wst").map((n) => n.textContent);
  assert.deepEqual(tags, ["Asked by your trainer"]);
  assert.deepEqual(doc.querySelectorAll("#pg-codex-list button").map((b) => b.textContent), ["Ask Codex"], "no final button left");
});

test("AC-CXR-UI-BRANCH: into dev, dev into main and a side branch into main each show what they get (Charles, Dec 24)", async () => {
  const side = PR(4, { base: "main", head: "week3-to-main" });
  const s = { status: 200, body: { ok: true, configured: true, usedToday: false, finalUsed: false, pulls: [PR(3), PR(7, { base: "main", head: "dev", final: true }), side] } };
  const { doc } = await render(s, () => ({ status: 409, body: { ok: false, error: "not_from_dev" } }));
  assert.deepEqual(doc.querySelectorAll("#pg-codex-list button").map((b) => [b.getAttribute("data-pr"), b.textContent]), [["3", "Ask Codex"]]);
  assert.equal(doc.getElementById("pg-final-s").textContent, "#7, dev into main", "the final review is for #7 alone");
  const NOTICE = "This pull request isn't from dev, so it gets no Codex review. Open it from dev into main to get the final review.";
  assert.deepEqual(doc.querySelectorAll("#pg-codex-list .cx-b").map((n) => n.textContent), ["Into dev", "Final: dev into main", "week3-to-main into main", NOTICE]);
  assert.deepEqual(doc.querySelectorAll("#pg-codex-list .wst").map((n) => [n.textContent, n.getAttribute("data-on")]), [["Not from dev", "watch"]]);
  // A page from before the change still has a button there: the server refuses, and the page says why.
  doc.querySelector('#pg-codex-list button[data-pr="3"]').click();
  await settle();
  assert.equal(doc.getElementById("pg-codex-note").textContent, NOTICE);
});

test("AC-CXR-UI-TWO: a second dev-into-main pull request names the one that used the final review", async () => {
  const { doc } = await render({ status: 200, body: { ok: true, configured: true, usedToday: true, finalUsed: true, final: { pr: 4, at: "2026-12-16T15:00:00Z" }, pulls: [PR(7, { base: "main", head: "dev", final: true })] } });
  assert.equal(doc.querySelectorAll("#pg-codex-list button").length, 0);
  assert.deepEqual(doc.querySelectorAll("#pg-codex-list .cx-b").map((n) => n.textContent), ["Final: dev into main", "This week's final review was asked for on #4 on Dec 16."]);
});

test("AC-CXR-UI-LIMIT: when Codex hit its usage limit, the final review is back and the page says why (Charles, Dec 24)", async () => {
  const { doc } = await render({ status: 200, body: { ok: true, configured: true, usedToday: true, finalUsed: false, final: null, finalFreed: { pr: 4 }, pulls: [PR(7, { base: "main", head: "dev", final: true })] } });
  assert.equal(doc.getElementById("pg-final-s").textContent, "#7, dev into main");
  doc.getElementById("pg-final").click();
  assert.equal(doc.querySelector("#pg-final-box [data-go]").textContent, "Ask for the final review");
  assert.match(doc.getElementById("pg-final-box").textContent, /Codex hit its usage limit on #4, so you still have this week's final review/);
  assert.equal(doc.getElementById("pg-codex-state").textContent, "Final review left");
  assert.match(doc.getElementById("pg-codex-note").textContent, /^Codex hit its usage limit on #4, so you still have this week's final review\. Codex comments/);
});
