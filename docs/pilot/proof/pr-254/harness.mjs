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
  tasks: [], signoffs: [], tickets: [], limits: { chatCap: 40, chatUsed: 3 }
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
const runs = (process.env.SHOTS || "desktop-dark,desktop-light,phone-dark,phone-light,mid-dark").split(",");
const sizes = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 }, mid: { width: 1180, height: 820 }, narrow: { width: 1100, height: 800 } };
const report = [];
for (const r of runs) {
  const [dev, theme] = r.split("-");
  const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-gpu", "--single-process", "--no-zygote"] });
  const ctx = await browser.newContext({ viewport: sizes[dev], deviceScaleFactor: 1, colorScheme: theme, hasTouch: dev === "phone", isMobile: dev === "phone", reducedMotion: process.env.RM ? "reduce" : "no-preference" });
  await ctx.addInitScript(() => {
    localStorage.setItem("fde_identity", JSON.stringify({ code: "SYNTHETIC-LEARNER", name: "Test Learner", batch: "2480" }));
    localStorage.setItem("fde_session", "synthetic-session");
  });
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
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/next/client-lead.html#workspace`, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  // open the workspace tab if not already
  const tab = page.getByRole("tab", { name: /workspace/i });
  if (await tab.count()) { await tab.first().click().catch(() => {}); await page.waitForTimeout(600); }
  if (dev !== "desktop") {
    // narrower layouts put the notes in their own pane: open the current week's chat, then its notes
    const notes = page.locator(".sim-notes-btn").first();
    if (await page.locator(".sim-conv").count()) { await page.locator(".sim-conv").last().click().catch(() => {}); await page.waitForTimeout(400); }
    if (await notes.count() && await notes.isVisible()) { await notes.click(); await page.waitForTimeout(500); }
  }
  await page.waitForTimeout(800);
  const m = await page.evaluate(() => {
    const side = document.querySelector(".sim-side"), card = document.querySelector("#pg-codex"), rows = [...document.querySelectorAll("#pg-codex .cx-row")];
    if (!side || !card) return { found: false };
    const sr = side.getBoundingClientRect(), cr = card.getBoundingClientRect();
    return {
      found: true, cardVisible: !card.hidden && cr.width > 0,
      side: { w: Math.round(sr.width), scrollW: side.scrollWidth, clientW: side.clientWidth, overflowX: side.scrollWidth > side.clientWidth },
      card: { left: Math.round(cr.left), right: Math.round(cr.right) },
      rows: rows.map((r) => { const b = r.querySelector(".btn"); const rr = r.getBoundingClientRect(); const br = b ? b.getBoundingClientRect() : null; return { rowRight: Math.round(rr.right), btnRight: br ? Math.round(br.right) : null, btnInsideCard: br ? br.right <= cr.right + 0.5 : null }; })
    };
  });
  // the learner's scroll that hides the card's left edge: scroll the notes column fully right, as a trackpad swipe would
  const after = await page.evaluate(() => { const s = document.querySelector(".sim-side"); if (!s) return null; s.scrollLeft = 9999; return s.scrollLeft; });
  await page.waitForTimeout(200);
  const file = path.join(OUT, `${TAG}-${r}.png`);
  await page.screenshot({ path: file });
  report.push({ run: r, metrics: m, scrollLeftAfterSwipe: after, errors: errs, shot: path.basename(file) });
  await ctx.close();
  await browser.close();
}
srv.close();
const out = { tag: TAG, root: ROOT, report, workerHits: [...new Set(workerHits)] };
fs.writeFileSync(path.join(OUT, `${TAG}-run.json`), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
