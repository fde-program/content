// What each branch gets, and the trainer's bypass on moved work, end to end: this checkout's trainer desk and learner page in Chromium, signed in through the real card,
// against the real backend Worker bundle on Miniflare with a local D1. GitHub and Claude are scripted where the
// Worker's requests leave it, and any other address fails the run, so no paid call and no real repo is possible.
//   (in the backend checkout)  npx wrangler deploy --dry-run --outdir dist
//   BACKEND=<backend checkout> PLAYWRIGHT=<playwright/index.mjs> node docs/pilot/proof/pr-moved-review/e2e.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "../../../.."), BACKEND = path.resolve(process.env.BACKEND);
const { Miniflare, Response } = createRequire(path.join(BACKEND, "package.json"))("miniflare");
const { applyD1Migration } = await import(pathToFileURL(path.join(BACKEND, "tools/shared/d1-migrations.mjs")).href);
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");

const LEARNER = "a".repeat(32), TRAINER = "c".repeat(32), CODE = "SYNTHETIC-TRAINER", LCODE = "SYNTHETIC-LEARNER";
const FORK = "fde-program/AA-fde-pc-insurance-modernization", NEW = "58".repeat(20), OLD = "0dd5ca1e".padEnd(40, "0");
// This week is the learner's Week 3. #31 opened and scored Monday morning, then reviewed by Codex; the same work
// opened again as #58 an hour later. #59 is ordinary work into dev, and #60 the same week's
// work moved once more, to a third branch into main.
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()), mon = new Date(day + "T12:00:00Z");
mon.setUTCDate(mon.getUTCDate() - ((mon.getUTCDay() + 6) % 7));
const monday = mon.toISOString().slice(0, 10), at = (h) => `${monday}T${h}:00Z`;
const start = new Date(mon - 14 * 86400e3).toISOString().slice(0, 10);

const out = { steps: [], githubWrites: [], sonnet: 0, blocked: [], pageErrors: [] };
const step = (name, detail) => { out.steps.push({ name, ok: true, ...detail }); console.log("ok  " + name); };

const repo = { full_name: FORK };
const pull = (number, ref, sha, state, created) => ({ number, title: "Week 3 to main", state, merged_at: null, html_url: `https://github.com/${FORK}/pull/${number}`, created_at: created, head: { ref, sha, repo }, base: { ref: "main", repo } });
const codex = { login: "chatgpt-codex-connector[bot]" };
const patch = "@@ -10,3 +10,6 @@ def answer(question, claims):\n     hits = search(question, claims)\n+    if not hits:\n+        return None\n+    best = hits[0]\n     return best";
const files = [{ filename: "src/agent/answer.py", status: "modified", additions: 3, deletions: 0, patch }, { filename: "tests/test_answer.py", status: "added", additions: 12, deletions: 0, patch: "@@ -0,0 +1,2 @@\n+def test_answer():\n+    assert answer('q', []) is None" }];
const said = {
  tickets: [], problems: [], codex_checks: [],
  scores: [["Matches the tickets", 8], ["Input and errors", 6], ["Tests", 7], ["Security and data", 8], ["Readable", 8]].map(([metric, score]) => ({ metric, score, why: "A made-up reason." })),
  review_files: [{ path: "src/agent/answer.py", why: "The answer path changed.", tickets: [], sections: [1] }],
  review_comments: [],
  questions: [{ text: "What does the agent tell a client when it finds nothing?", kind: "client", about: "What it can't handle", source: { kind: "file", ref: "src/agent/answer.py §1" }, why: "It can answer with nothing." }],
};
async function outside(req) {
  const u = new URL(req.url), p = u.pathname;
  if (u.host === "api.anthropic.com") {
    out.sonnet++;
    await new Promise((r) => setTimeout(r, 600)); // long enough to see the waiting line
    return Response.json({ id: "msg", type: "message", role: "assistant", model: "claude-sonnet-5-5", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(said) }], usage: { input_tokens: 900, output_tokens: 120 } });
  }
  if (u.host === "api.github.com") {
    if (req.method !== "GET") { out.githubWrites.push(req.method + " " + p); return new Response("{}", { status: 500 }); }
    const r = p.replace(`/repos/${FORK}`, "");
    if (r === "/pulls") return Response.json([pull(58, "dev", NEW, "open", at("15:00")), pull(31, "week3-to-main", OLD, "closed", at("13:00")), { ...pull(59, "feat", "59".repeat(20), "open", at("15:10")), title: "Claim notes", base: { ref: "dev", repo } }, pull(60, "week3-again", "60".repeat(20), "open", at("15:20"))]);
    if (r === "/pulls/59") return Response.json({ ...pull(59, "feat", "59".repeat(20), "open", at("15:10")), base: { ref: "dev", repo } });
    if (r === "/pulls/60") return Response.json(pull(60, "week3-again", "60".repeat(20), "open", at("15:20")));
    if (r === "/pulls/58") return Response.json(pull(58, "dev", NEW, "open", at("15:00")));
    if (r === "/pulls/31/reviews") return Response.json([{ id: 700, user: codex, state: "COMMENTED", commit_id: OLD, submitted_at: at("14:00"), body: "Suggestions." }]);
    if (r === "/pulls/31/reviews/700/comments") return Response.json([{ path: "src/agent/answer.py", line: 10, body: "![P1 Badge](https://img.shields.io/badge/P1-orange) An empty search still answers." }]);
    if (r === "/issues/31/comments") return Response.json([]);
    if (r === `/compare/${OLD}...${NEW}`) return Response.json({ files });
    if (r === "/pulls/58/files") return Response.json(files);
    if (r === "/pulls/58/reviews" || r === "/issues/58/comments") return Response.json([]);
    if (r === `/commits/${NEW}`) return Response.json({ sha: NEW, commit: { committer: { date: at("14:50") } } });
    return new Response("{}", { status: 404 });
  }
  out.blocked.push(req.method + " " + u.origin + p);
  return new Response("{}", { status: 599 });
}

const mf = new Miniflare({
  // The bundle also exports plain constants, which the local runtime refuses at the entry, so pass on only its handler and meter.
  modules: [{ type: "ESModule", path: "entry.mjs", contents: 'export { default, AiMeter } from "./index.js";' }, { type: "ESModule", path: "index.js", contents: await readFile(path.join(BACKEND, "dist/index.js"), "utf8") }],
  compatibilityDate: "2026-06-01", compatibilityFlags: ["nodejs_compat"],
  kvNamespaces: ["FDE_KV"], d1Databases: { CW_DB: "e2e" }, durableObjects: { AI_METER: { className: "AiMeter", useSQLite: true } },
  bindings: { SESSION_SECRET: "synthetic", OWNER_IDS: TRAINER, ANTHROPIC_API_KEY: "scripted", LEADS_ENABLED: "true", LEAD_FORK_READ: "true", DESK_REVIEW_TOKEN: "scripted-not-a-real-token" },
  outboundService: outside,
});
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const site = http.createServer(async (req, res) => {
  const f = path.join(ROOT, path.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
  try { const b = await readFile(f); res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
let browser;
try {
  const db = await mf.getD1Database("CW_DB"), kv = await mf.getKVNamespace("FDE_KV");
  for (const m of ["0004_leads.sql", "0006_learner_profile.sql", "0008_lead_stakeholders.sql", "0009_learner_day_part.sql", "0011_final_pr.sql"]) await applyD1Migration(db, await readFile(path.join(BACKEND, "migrations", m), "utf8"));
  const sha = (s) => createHash("sha256").update(s).digest("hex");
  await kv.put("cohort:C1", JSON.stringify({ slug: "C1", label: "Cohort 1", start, holidays: [] }));
  await kv.put("login:" + sha(CODE), JSON.stringify({ id: TRAINER, name: "Synthetic Trainer", role: "trainer", cohorts: ["C1"] }));
  await kv.put("login:" + sha(LCODE), JSON.stringify({ id: LEARNER, name: "Avery Synthetic", role: "learner", cohort: "C1" }));
  await kv.put("leadfork:digest:" + FORK.toLowerCase(), JSON.stringify({ readable: true, fork: FORK, readAt: new Date().toISOString() }));
  await db.prepare("INSERT INTO learner_fork (learner_id, client_key, repo, set_at) VALUES (?, 'juniper-vale', ?, 1)").bind(LEARNER, FORK).run();
  await db.prepare("INSERT INTO learner_pr_brief (learner_id, week, head_sha, questions, tickets, quality, model, created_at) VALUES (?, 3, ?, ?, '[]', ?, 'claude-sonnet-5-5', ?)")
    .bind(LEARNER, OLD, JSON.stringify([{ text: "What happens when a claim is missing?", kind: "client" }]), JSON.stringify({ early: true, problems: [], scores: said.scores.map((s) => ({ ...s, score: s.score - 1 })) }), Date.parse(at("13:30"))).run();
  const rows = async () => (await db.prepare("SELECT * FROM learner_pr_brief ORDER BY created_at").all()).results;

  await new Promise((r) => site.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${site.address().port}/`;
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  async function open(width, height, phone, page, code) {
    const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/New_York", locale: "en-US" });
    await c.route((u) => !u.href.startsWith(base), async (r) => {
      const q = r.request(), u = new URL(q.url());
      if (!u.host.endsWith("workers.dev")) return r.abort();
      if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
      const a = await mf.dispatchFetch("https://worker.test" + u.pathname + u.search, { method: q.method(), headers: q.headers(), body: q.postData() || undefined });
      return r.fulfill({ status: a.status, headers: { ...cors, "content-type": a.headers.get("content-type") || "application/json" }, body: await a.text() });
    });
    c.setDefaultTimeout(8000);
    const p = await c.newPage();
    p.on("pageerror", (e) => out.pageErrors.push(e.message));
    await p.goto(base + page);
    await p.getByLabel("Access code").fill(code);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    return p;
  }
  async function desk(width, height, phone) { const p = await open(width, height, phone, "next/trainer.html", CODE); await openWork(p); return p; }
  async function openWork(p) {
    await p.locator(`#tr-desk [data-open="${LEARNER}"]`).first().click();
    await p.click("#dk-tb-work");
    await p.locator("#fp-tp-gh .round").waitFor();
  }
  const shot = async (p, name) => { await p.locator("[data-moved], #fp-tp-gh .round").last().scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await p.screenshot({ path: path.join(HERE, name + ".png") }); };
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  const phone = await desk(390, 844, true), wide = await desk(1440, 1000, false);
  for (const [p, name] of [[wide, "desktop"], [phone, "phone"]]) {
    const b = p.getByRole("button", { name: "Score with Sonnet" });
    await b.waitFor();
    await p.getByText(/Codex hasn’t reviewed this pull request\. These findings are from #31, reviewed .*\./).waitFor();
    await p.getByRole("button", { name: "Start Codex final review" }).waitFor(); // #31's review didn't use it up
    assert.equal(await p.getByText("Also score right away").isVisible(), false);
    assert.equal(await fits(p), true);
    await shot(p, name + "-button");
    await b.click();
    await p.locator("[data-moved-confirm] p").waitFor();
    assert.match(await p.locator("[data-moved-confirm]").innerText(), /Score #58 now\? Codex hasn’t reviewed this pull request\. Claude Sonnet scores it with Codex’s findings from #31\..*round 2 of 2/s);
    await shot(p, name + "-confirm");
    await p.locator("[data-moved-back]").click();
    assert.equal(await b.isVisible(), true);
    assert.equal(await p.locator("[data-moved-confirm]").isVisible(), false);
    step(`${name}: it says Codex hasn't reviewed #58 and the findings are from #31, the final review can still be started, the Sonnet button and its confirm show, Back sends nothing, no sideways scroll`);
  }
  assert.equal(out.sonnet, 0);
  const before = await rows();
  assert.equal(before.length, 1);
  step("opening the desk twice ran nothing", { sonnet: out.sonnet, rows: before.length });

  await wide.getByRole("button", { name: "Score with Sonnet" }).click();
  await wide.locator("[data-moved-post]").click();
  await wide.getByText("Scoring #58 with Claude Sonnet…").waitFor();
  assert.equal(await wide.locator("[data-moved-go]").isDisabled(), true);
  await wide.getByText("Round 2 of 2: final PR, scored with Codex’s findings from #31.").waitFor();
  await wide.getByText("Scored with Codex’s findings from #31.", { exact: true }).waitFor();
  assert.equal(await wide.locator("[data-moved]").count(), 0);
  await wide.getByRole("button", { name: "Start Codex final review" }).waitFor(); // scoring didn't use it up
  assert.equal(await wide.getByText("Also score right away").isVisible(), false);
  assert.equal(out.sonnet, 1);
  await shot(wide, "desktop-after");
  step("one press and confirm ran Sonnet once; the scores and the GitHub tab name whose findings they used", { sonnet: out.sonnet });

  const after = await rows();
  assert.equal(after.length, 2);
  assert.deepEqual(after[0], before[0]);
  assert.deepEqual([after[1].head_sha, JSON.parse(after[1].quality).pr, JSON.parse(after[1].quality).codexPr], [NEW, 58, 31]);
  step("the run saved on #31 is unchanged in every column, beside the new one", { old: after[0], columns: Object.keys(after[0]).length });

  // The phone still shows the button from before: its press gets the saved scores, not a second paid run.
  await phone.getByRole("button", { name: "Score with Sonnet" }).click();
  await phone.locator("[data-moved-post]").click();
  await phone.getByText("Round 2 of 2: final PR, scored with Codex’s findings from #31.").waitFor();
  assert.equal(await fits(phone), true);
  await shot(phone, "phone-after");
  await wide.reload();
  await openWork(wide);
  await wide.getByText("Round 2 of 2: final PR, scored with Codex’s findings from #31.").waitFor();
  assert.equal(out.sonnet, 1);
  assert.deepEqual(await rows(), after);
  step("a late press from a second screen and a reload ran nothing more", { sonnet: out.sonnet });

  // The learner's own page: the final review on #58, the daily one on #59, a notice on #60, and a press sent for #60 anyway is refused by the server.
  for (const [w, h, ph, name] of [[1440, 1000, false, "desktop"], [390, 844, true, "phone"]]) {
    const p = await open(w, h, ph, "next/progress.html", LCODE);
    if (!ph) { // the privacy notice, on a new learner's first visit only
      await p.getByRole("checkbox", { name: "I've read this." }).check();
      await p.getByRole("button", { name: "Continue", exact: true }).click();
    }
    const tour = p.getByRole("button", { name: "Skip the tour" });
    await tour.click({ timeout: 2500 }).catch(() => {}); // only some pages have one
    await p.getByText("This pull request isn't from dev, so it gets no Codex review. Open it from dev into main to get the final review.").waitFor();
    assert.deepEqual(await p.locator("#pg-codex-list button").evaluateAll((b) => b.map((x) => [x.dataset.pr, x.textContent])), [["58", "Final review"], ["59", "Ask Codex"]]);
    assert.ok((await p.getByText("Not from dev", { exact: true }).boundingBox()).height < 30); // on one line
    assert.equal(await fits(p), true);
    await p.locator("#pg-codex").scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(HERE, `learner-${name}.png`) });
    if (ph) continue;
    const press = (n) => p.evaluate(async ([u, n]) => { const r = await fetch(u, { method: "POST", headers: { authorization: "Bearer " + localStorage.getItem("fde_session"), "content-type": "application/json" }, body: JSON.stringify({ pr: n }) }); return [r.status, (await r.json()).error]; }, ["https://fde-backend.jestercharles.workers.dev/me/codex-review", n]);
    assert.deepEqual(await Promise.all([press(60), press(60)]), Array(2).fill([409, "not_from_dev"]));
  }
  step("learner page, both widths: #58 has Final review, #59 the daily one, #60 only the notice; two presses sent for #60 anyway are refused and post nothing");
  // The same block in the Client page's narrow column.
  for (const [w, h, ph, name] of [[1440, 1000, false, "desktop"], [390, 844, true, "phone"]]) {
    const p = await open(w, h, ph, "next/client-lead.html", LCODE);
    await p.getByRole("button", { name: "Skip the tour" }).click({ timeout: 2500 }).catch(() => {});
    const row = p.locator("#pg-codex .cx-row", { hasText: "Not from dev" });
    await row.waitFor({ state: "attached" });
    if (ph) { await p.getByRole("button", { name: /Kwame Asante/ }).click(); await p.locator("[data-notes]").click(); } // the notes open from the conversation
    await row.waitFor();
    await row.scrollIntoViewIfNeeded();
    await p.waitForTimeout(200);
    assert.deepEqual(await p.locator("#pg-codex").evaluate((b) => [b.scrollWidth <= b.clientWidth, [...b.querySelectorAll(".cx-row > *")].every((x) => x.getBoundingClientRect().right <= b.getBoundingClientRect().right)]), [true, true]);
    assert.equal(await fits(p), true);
    await p.screenshot({ path: path.join(HERE, `client-${name}.png`) });
  }
  step("Client page, both widths: the same notice fits its narrow column");
  assert.deepEqual([out.githubWrites, out.blocked, out.pageErrors], [[], [], []]);
  step("nothing was written to GitHub, no other address was called, no page errors");
  out.ok = true;
} catch (e) { out.ok = false; out.error = String(e && e.stack || e); process.exitCode = 1; console.error(out.error); if (browser) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(process.env.TMPDIR || "/tmp", `e2e-fail-${p.viewportSize().width}.png`) }).catch(() => {}); } finally {
  await writeFile(path.join(HERE, "run.json"), JSON.stringify(out, null, 2) + "\n");
  if (browser) await browser.close();
  site.close(); await mf.dispose();
}
