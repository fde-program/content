// Skip Codex, score with Sonnet (Charles, Dec 24), end to end: this checkout's trainer desk in Chromium, signed in through the real card,
// against the real backend Worker bundle on Miniflare with a local D1. GitHub and Claude are scripted where the
// Worker's requests leave it, and any other address fails the run, so no paid call and no real repo is possible.
//   (in the backend checkout)  npx wrangler deploy --dry-run --outdir dist
//   BACKEND=<backend checkout> PLAYWRIGHT=<playwright/index.mjs> node docs/pilot/proof/skip-codex/e2e.mjs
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

let codexDown = false; // GitHub refuses the read of Codex's reviews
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
  review_comments: [{ path: "src/agent/answer.py", section: 1, line_text: "best = hits[0]", body: "This takes the first hit even when its score is low. I'd check the score before answering.", why: "A weak match reads as a sure answer.", over: "Naming.", ticket: 0, codex: 1, metric: "Input and errors" }],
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
    if (codexDown && r === "/pulls/58/reviews") return new Response("{}", { status: 502 });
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
  const shot = async (p, name) => { await p.locator("[data-cxc], #fp-tp-gh .round").last().scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await p.screenshot({ path: path.join(HERE, name + ".png") }); };
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  const phone = await desk(390, 844, true), wide = await desk(1440, 1000, false);
  const CODEX = "Start Codex final review", SKIP = "Skip Codex, score with Sonnet";
  async function sideBySide(p) {
    const [a, b] = await Promise.all([CODEX, SKIP].map((n) => p.getByRole("button", { name: n, exact: true }).boundingBox()));
    assert.ok(Math.abs(a.y - b.y) < 1 && a.x + a.width <= b.x && a.height >= 44 && b.height >= 44 && b.height < 50, JSON.stringify([a, b]));
  }
  for (const [p, name] of [[wide, "desktop"], [phone, "phone"]]) {
    await p.getByRole("button", { name: CODEX, exact: true }).waitFor();
    const b = p.getByRole("button", { name: SKIP, exact: true });
    await b.waitFor();
    await sideBySide(p);
    await p.getByText("1 of 2 Sonnet runs is left this week.", { exact: true }).waitFor();
    assert.equal(await fits(p), true);
    await shot(p, name + "-choices");
    await b.click();
    assert.match(await p.locator("[data-cxc-confirm]").innerText(), /Score #58 with Claude Sonnet now\? You get the scores, suggested comments to approve and the Monday questions\. Codex isn’t asked; Sonnet checks its findings from #31\. This uses the last of the 2 Sonnet runs this week\. The earlier scores are kept\./);
    await shot(p, name + "-confirm");
    await p.locator("[data-cxc-back]").click();
    await p.getByRole("button", { name: CODEX, exact: true }).click();
    assert.match(await p.locator("[data-cxc-confirm]").innerText(), /This uses up Avery’s one final review this week\. Scoring with Sonnet stays a separate press\./);
    await p.locator("[data-cxc-back]").click();
    assert.equal(await b.isVisible(), true);
    step(`${name}: the two choices sit side by side with the runs left; each asks first; Back sends nothing; no sideways scroll`);
  }
  assert.equal(out.sonnet, 0);
  const before = await rows();
  assert.equal(before.length, 1);
  step("opening the desk twice ran nothing", { sonnet: out.sonnet, rows: before.length });

  await wide.getByRole("button", { name: SKIP, exact: true }).click();
  await wide.locator("[data-skip-post]").click();
  await wide.getByText("Scoring #58 with Claude Sonnet…").waitFor();
  assert.deepEqual([await wide.locator("[data-skip-go]").isDisabled(), await wide.locator("[data-cx-go]").isDisabled()], [true, true]);
  await wide.getByText("Round 2 of 2: final PR, scored with Codex’s findings from #31.").waitFor();
  await wide.getByText("Scored with Codex’s findings from #31.", { exact: true }).waitFor();
  assert.equal(await wide.locator("[data-skip-go]").count(), 0);
  await wide.getByRole("button", { name: "1 suggestion to check" }).waitFor();
  await wide.getByRole("button", { name: "Start Codex final review" }).waitFor(); // scoring didn't use it up
  assert.equal(out.sonnet, 1);
  await shot(wide, "desktop-after");
  step("one press and confirm ran Sonnet once: scores, a suggested comment to approve, and whose findings they used", { sonnet: out.sonnet });

  const after = await rows();
  assert.equal(after.length, 2);
  assert.deepEqual(after[0], before[0]);
  assert.deepEqual([after[1].head_sha, JSON.parse(after[1].quality).pr, JSON.parse(after[1].quality).codexPr], [NEW, 58, 31]);
  step("the run saved on #31 is unchanged in every column, beside the new one", { old: after[0], columns: Object.keys(after[0]).length });

  // The phone still shows the button from before: its press gets the saved scores, not a second paid run.
  await phone.getByRole("button", { name: SKIP, exact: true }).click();
  await phone.locator("[data-skip-post]").click();
  await phone.getByText("Round 2 of 2: final PR, scored with Codex’s findings from #31.").waitFor();
  assert.equal(await fits(phone), true);
  await shot(phone, "phone-after");
  await wide.reload();
  await openWork(wide);
  await wide.getByText("Round 2 of 2: final PR, scored with Codex’s findings from #31.").waitFor();
  assert.equal(out.sonnet, 1);
  assert.deepEqual(await rows(), after);
  step("a late press from a second screen and a reload ran nothing more", { sonnet: out.sonnet });

  // A pull request that never moved, nothing scored, and Codex's review can't be read. Only in this made-up database.
  // Before Friday 2 PM: after that the page scores an unscored pull request by itself, as it always has.
  await db.prepare("DELETE FROM learner_pr_brief").run();
  for (const k of (await kv.list({ prefix: "finalpr:" })).keys) await kv.delete(k.name);
  codexDown = true;
  for (const [p, name] of [[wide, "desktop"], [phone, "phone"]]) {
    await p.reload();
    await openWork(p);
    await p.getByText("Couldn’t read Codex’s review just now.").waitFor();
    await p.getByRole("button", { name: CODEX, exact: true }).waitFor();
    await sideBySide(p);
    await p.getByText("2 of 2 Sonnet runs are left this week.", { exact: true }).waitFor();
    assert.equal(await fits(p), true);
    await shot(p, name + "-unread");
  }
  assert.equal(out.sonnet, 1);
  await phone.getByRole("button", { name: SKIP, exact: true }).click();
  assert.match(await phone.locator("[data-cxc-confirm]").innerText(), /Codex isn’t asked\. 2 of 2 Sonnet runs are left this week, and this uses one\. It takes the place of Friday’s automatic score\./);
  await phone.locator("[data-skip-post]").click();
  await phone.getByText("Scored without a Codex review.", { exact: true }).waitFor();
  await phone.getByRole("button", { name: "1 suggestion to check" }).waitFor();
  assert.deepEqual([out.sonnet, (await rows()).map((x) => [x.head_sha, JSON.parse(x.quality).noCodex])], [2, [[NEW, true]]]);
  step("a pull request that never moved, with Codex unreadable: both choices show, and one press gives scores and a comment");
  const log = await Promise.all((await kv.list({ prefix: "audit:" })).keys.map((k) => kv.get(k.name, "json")));
  assert.deepEqual(log.map((a) => a.action).filter((a) => /^final_pr_score/.test(a)).sort(), ["final_pr_score_moved", "final_pr_score_skip"]);
  step("both presses are in the staff audit log");
  assert.deepEqual([out.githubWrites, out.blocked, out.pageErrors], [[], [], []]);
  step("nothing was written to GitHub, no other address was called, no page errors");
  out.ok = true;
} catch (e) { out.ok = false; out.error = String(e && e.stack || e); process.exitCode = 1; console.error(out.error); if (browser) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(process.env.TMPDIR || "/tmp", `e2e-fail-${p.viewportSize().width}.png`) }).catch(() => {}); } finally {
  await writeFile(path.join(HERE, "run.json"), JSON.stringify(out, null, 2) + "\n");
  if (browser) await browser.close();
  site.close(); await mf.dispose();
}
