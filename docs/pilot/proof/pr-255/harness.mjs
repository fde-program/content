// Harness: serve a content checkout, stub the backend Worker with synthetic data, open the client workspace,
// and screenshot it. Usage: node shot.mjs <checkout> <outdir> [tag]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire("/opt/node22/lib/node_modules/");
const { chromium } = require("playwright");

const ROOT = path.resolve(process.argv[2]);
const OUT = path.resolve(process.argv[3]);
const TAG = process.argv[4] || "run";
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2", ".mp4": "video/mp4" };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(ROOT, p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end("nf"); }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;

const now = Date.now();
const state = {
  ok: true, week: 3, paused: false, fork: { repo: "synthetic/fde-pc-insurance-modernization" },
  lead: { name: "Kwame Mensah", title: "Claims operations lead" },
  messages: [
    { id: "m1", channel: "chat", sender: "lead", from: "Kwame Mensah", week: 3, at: now - 3600e3, body: "Morning. The adjusters keep re-keying the same loss details. Can we get the intake form to keep what they typed when the token check fails?" },
    { id: "m2", channel: "chat", sender: "learner", week: 3, at: now - 3000e3, body: "What does done look like by Monday for the intake form?" },
    { id: "m3", channel: "chat", sender: "lead", from: "Kwame Mensah", week: 3, at: now - 2400e3, body: "Done means an adjuster can submit after a timeout without losing anything, and the ticket shows that in its acceptance criteria." }
  ],
  tasks: [], signoffs: [{ decision: "approved", message: "Keep the typed details on a timeout. That is the Monday bar.", at: now - 1800e3, week: 3 }], tickets: [{ key: "T1", title: "Keep typed loss details after a token timeout", verdict: "approved" }, { key: "T2", title: "Show what is missing before submit", verdict: "changes_requested", note: "Add an acceptance check for the empty policy number." }, { key: "T3", title: "Draft the request to the adjuster", verdict: null }], limits: { chatCap: 40, chatUsed: 3 }
};
const codex = {
  ok: true, configured: true, usedToday: false, finalUsed: false,
  pulls: [
    { number: 14, title: "Fix the session token check on intake", url: "https://github.com/synthetic/fde-pc-insurance-modernization/pull/14", base: "dev" },
    { number: 15, title: "Bump pytest from 8.4.2 to 8.5.0 and pin the coverage plugin to match the new runner", url: "https://github.com/synthetic/fde-pc-insurance-modernization/pull/15", base: "dev" }
  ]
};
const workerHits = [];

const exe = process.env.CHROME_PATH || "/tmp/chromium";
const report = [];
const runs = (process.env.SHOTS || "desktop-dark,desktop-light,phone-dark").split(",");
const sizes = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
for (const r of runs) {
  const [dev, theme] = r.split("-");
  const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-gpu", "--single-process", "--no-zygote"] });
  const ctx = await browser.newContext({ viewport: sizes[dev], colorScheme: theme, hasTouch: dev === "phone", isMobile: dev === "phone" });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("fde_identity", JSON.stringify({ code: "SYNTHETIC-LEARNER", name: "Test Learner", batch: "2480" })); localStorage.setItem("fde_session", "synthetic-session"); sessionStorage.setItem("seeded", "1"); } });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "127.0.0.1") return route.continue();
    if (/workers\.dev$/.test(u.hostname)) {
      workerHits.push(route.request().method() + " " + u.pathname);
      const json = (b) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
      if (u.pathname === "/leads/state") return json(state);
      if (u.pathname === "/leads/unread") return json({ ok: true, chat: 0, email: 0 });
      if (u.pathname === "/me/codex-review") return json(codex);
      return json({ ok: true });
    }
    return route.abort();
  });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const steps = [];
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, `${TAG}-${r}-${n}.png`) }); };
  const cols = () => page.evaluate(() => { const ws = document.getElementById("sim-ws"); const w = (s) => Math.round(ws.querySelector(s).getBoundingClientRect().width); return { rail: w(".sim-rail"), main: w(".sim-main"), side: w(".sim-side"), dataRail: ws.dataset.rail, dataSide: ws.dataset.side }; });
  const cards = () => page.evaluate(() => [...document.querySelectorAll("#sim-side > [data-card]")].map((n) => n.getAttribute("data-card") + (n.querySelector(".nc-body[hidden]") || (n.tagName === "DETAILS" && !n.open) ? "(folded)" : "")));
  const stored = () => page.evaluate(() => localStorage.getItem("fde-lead:layout-v1"));
  const step = async (name, f) => { try { const v = await f(); steps.push({ step: name, ok: true, v }); } catch (e) { steps.push({ step: name, ok: false, err: String(e).slice(0, 300) }); } };
  await page.goto(`http://127.0.0.1:${port}/next/client-lead.html#workspace`, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  if (dev === "phone") {
    await page.locator(".sim-conv").last().click(); await page.waitForTimeout(300);
    await page.locator(".sim-notes-btn").first().click(); await page.waitForTimeout(400);
  }
  await step("start", async () => ({ cols: await cols(), cards: await cards() }));
  await shot("1-start");
  if (dev === "desktop") {
    await step("drag notes edge 120px left", async () => { const b = await page.locator('.ws-split[data-split="side"]').boundingBox(); await page.mouse.move(b.x + 6, 450); await page.mouse.down(); await page.mouse.move(b.x - 60, 450, { steps: 5 }); await page.mouse.move(b.x - 114, 450, { steps: 5 }); await page.mouse.up(); return cols(); });
    await step("conversations edge: Tab-focus, ArrowLeft twice", async () => { await page.locator('.ws-split[data-split="rail"]').focus(); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); return { cols: await cols(), valuenow: await page.locator('.ws-split[data-split="rail"]').getAttribute("aria-valuenow") }; });
  }
  await step("fold Tickets by its title", async () => { await page.getByRole("button", { name: /^Tickets/ }).click(); return { expanded: await page.getByRole("button", { name: /^Tickets/ }).getAttribute("aria-expanded"), cards: await cards() }; });
  await step("move Decisions up with the keyboard", async () => { await page.getByRole("button", { name: /^Move Decisions/ }).focus(); await page.keyboard.press("ArrowUp"); await page.waitForTimeout(100); return { cards: await cards(), live: await page.locator("#sim-live").textContent(), focus: await page.evaluate(() => document.activeElement.getAttribute("data-grip")) }; });
  if (dev === "desktop") {
    await step("drag Codex review to the bottom by its grip", async () => {
      const g = await page.locator('[data-grip="codex"]').boundingBox(); const p = await page.locator("#sim-people").boundingBox();
      await page.mouse.move(g.x + 16, g.y + 18); await page.mouse.down(); await page.mouse.move(g.x + 16, g.y + 120, { steps: 6 });
      await shot("2-mid-drag");
      await page.mouse.move(g.x + 16, p.y + p.height + 12, { steps: 10 }); await page.mouse.up(); return cards();
    });
  }
  await shot("3-after-moves");
  await step("switch to Email and back to Chat (the notes redraw)", async () => {
    if (dev === "phone") { await page.locator("[data-sback]").first().click(); await page.locator("[data-back]").first().click(); }
    await page.locator('[data-view-btn="email"]').click(); await page.waitForTimeout(300); await page.locator('[data-view-btn="chat"]').click(); await page.waitForTimeout(300);
    if (dev === "phone") { await page.locator(".sim-conv").last().click(); await page.waitForTimeout(300); await page.locator(".sim-notes-btn").first().click(); await page.waitForTimeout(300); }
    return cards();
  });
  if (dev === "desktop") {
    await step("hide notes with its header button", async () => { await page.getByRole("button", { name: "Hide notes" }).click(); return { cols: await cols(), focus: await page.evaluate(() => document.activeElement.getAttribute("aria-label")) }; });
    await shot("4-notes-hidden");
    await step("hide conversations with its header button", async () => { await page.getByRole("button", { name: "Hide conversations" }).click(); return cols(); });
    await shot("5-both-hidden");
  }
  await step("reload: layout comes back", async () => {
    await page.reload(); await page.waitForTimeout(1500);
    if (dev === "phone") { await page.locator(".sim-conv").last().click(); await page.waitForTimeout(300); await page.locator(".sim-notes-btn").first().click(); await page.waitForTimeout(300); }
    return { cols: await cols(), cards: await cards(), stored: await stored() };
  });
  if (dev === "desktop") {
    await step("show both columns again", async () => { await page.getByRole("button", { name: "Show notes" }).click(); await page.getByRole("button", { name: "Show conversations" }).click(); return { cols: await cols(), cards: await cards() }; });
    await shot("6-after-reload");
  }
  await step("Reset the layout", async () => { await page.getByRole("button", { name: "Reset the layout" }).click(); await page.waitForTimeout(300); return { cols: await cols(), cards: await cards(), stored: await stored() }; });
  await step("notes column overflow", async () => page.evaluate(() => { const s = document.getElementById("sim-side"); return { scrollW: s.scrollWidth, clientW: s.clientWidth }; }));
  await shot("7-reset");
  report.push({ run: r, steps, errors: errs, failed: steps.filter((s) => !s.ok).length });
  await ctx.close(); await browser.close();
}
srv.close();
const out = { tag: TAG, report, workerHits: [...new Set(workerHits)] };
fs.writeFileSync(path.join(OUT, `${TAG}-run.json`), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
