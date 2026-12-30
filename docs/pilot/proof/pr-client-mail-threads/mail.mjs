import { execFileSync } from "node:child_process"; import { readFileSync } from "node:fs"; import { createServer } from "node:http"; import { join } from "node:path"; import { files } from "../serve.mjs"; import { pathToFileURL } from "node:url";
// Drives the client inbox with tests/fixtures/client-mail-threads.json, every service call answered here.
// PW=<playwright index.js> CHROME_PATH=<chrome> node mail.mjs <checkout> <out folder> <prefix> <fixture>
const ROOT = process.argv[2], OUT = process.argv[3], TAG = process.argv[4] || "new", FX = process.argv[5];
const T = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const srv = createServer(files(ROOT, T));
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const base = `http://127.0.0.1:${srv.address().port}/`;
const g = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(); let pw; try { pw = await import(pathToFileURL(join(g, "playwright", "index.js")).href); } catch { pw = await import(process.env.PW); }
const chromium = pw.chromium || pw.default.chromium;
const F = JSON.parse(readFileSync(FX, "utf8"));
const t0 = new Date(); t0.setHours(9, 5, 0, 0); const mt = (n) => t0.getTime() + n * 60000;
const timed = (l) => l.map((m) => ({ ...m, at: mt(m.at), ...(m.parts ? { parts: m.parts.map((p) => ({ ...p, at: p.at == null ? null : mt(p.at) })) } : {}) }));
const lateM = [F.messages[0], { ...F.messages[1], parts: [F.messages[1].parts[0], { ...F.messages[1].parts[1], status: "delayed", at: null }] }, F.messages[2], F.notice];
const other = [{ id: "z1", channel: "email", sender: "lead", to: "main", from: "Agnes Holt", week: 2, at: -3000, subject: "Show me the misses", body: "List them, please." }];
const strip = (l) => l.map(({ thread, cc, parts, ...m }) => m);
const sets = { answered: F.messages, late: lateM, plain: strip(F.messages) };
const state = (ms) => ({ ok: true, week: 3, paused: false, client: { key: "x", name: "Sample" }, fork: null, lead: { name: "Agnes Holt", title: "Operations manager" }, stakeholders: F.stakeholders, contact: { chat: "lead", email: "stakeholders" }, messages: timed([...other, ...ms]), tasks: [], signoffs: [], tickets: [], limits: { chatCap: 40, chatToday: 1 } });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const report = [];
for (const [name, ms] of Object.entries(sets)) for (const [size, vp] of [["desktop", { width: 1440, height: 1000 }], ["phone", { width: 390, height: 844 }], ["small", { width: 320, height: 700 }]]) for (const scheme of ["light", "dark"]) {
  if (size === "small" && scheme === "dark") continue;
  const ctx = await browser.newContext({ viewport: vp, colorScheme: scheme, reducedMotion: "reduce" }), errs = [], posts = [], blocked = [];
  await ctx.addInitScript(() => { localStorage.setItem("fde_identity", JSON.stringify({ role: "learner", name: "Avery Example", code: "MADE-UP" })); localStorage.setItem("fde_session", "made-up"); localStorage.setItem("fde_trainee_id", "MADE-UP"); });
  await ctx.route("**/*", (r) => { const u = new URL(r.request().url()); if (u.hostname === "127.0.0.1") return r.continue(); if (!/workers\.dev$/.test(u.hostname)) { blocked.push(u.origin); return r.abort(); }
    if (r.request().method() === "POST") posts.push(u.pathname);
    const b = u.pathname === "/leads/state" ? state(ms) : u.pathname === "/leads/unread" ? { ok: true, chat: 0, email: 0 } : u.pathname === "/me/class-link" ? { ok: true, cohort: "SAMPLE" } : { ok: true, name: "Avery Example", role: "learner", token: "made-up" };
    return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: r.request().method() === "OPTIONS" ? "" : JSON.stringify(b) }); });
  const p = await ctx.newPage(); await p.clock.install({ time: mt(0) + 3 * 36e5 }); p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(base + "next/client-lead.html#email"); 
  try { await p.waitForSelector(".sim-mrow[data-t]", { timeout: 6000, state: "attached" }); } catch { await p.screenshot({ path: `${OUT}/${TAG}-FAILED-${name}-${size}.png` }); report.push([name, size, scheme, "no rows", errs]); await ctx.close(); continue; }
  await p.waitForTimeout(400);
  if (size !== "desktop") { await p.screenshot({ path: `${OUT}/${TAG}-${name}-${size}-${scheme}-list.png` }); await p.locator(".sim-mrow[data-t]").first().click(); await p.waitForTimeout(300); }
  await p.evaluate(() => { document.querySelectorAll("[role=status],.toast").length; });
  if (size !== "desktop") await p.setViewportSize({ width: vp.width, height: 1640 });
  await p.waitForTimeout(200);
  if (size === "desktop") { await p.setViewportSize({ width: 1440, height: 1360 }); await p.waitForTimeout(200); } await p.screenshot({ path: `${OUT}/${TAG}-${name}-${size}-${scheme}.png` });
  const m = await p.evaluate(() => { const b = document.querySelector("#sim-read"); const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const bg = (e) => { while (e) { const c = getComputedStyle(e).backgroundColor; if (!/, 0\)$|transparent/.test(c)) return c; e = e.parentElement; } return "rgb(255,255,255)"; };
    const con = [...document.querySelectorAll(".sim-part-st,.sim-mrow-meta,.sim-mention")].map((e) => { const a = lum(getComputedStyle(e).color), z = lum(bg(e)); return +((Math.max(a, z) + .05) / (Math.min(a, z) + .05)).toFixed(2); });
    return { over: document.documentElement.scrollWidth > innerWidth, readOver: b ? b.scrollWidth > b.clientWidth : null, minContrast: con.length ? Math.min(...con) : null, reader: b && b.innerText.replace(/\s+/g, " ").slice(0, 160), html: document.querySelector("#sim-read").innerHTML + document.querySelector(".sim-mrows").outerHTML }; });
  const { createHash } = await import("node:crypto"); m.html = createHash("sha1").update(m.html).digest("hex").slice(0, 10);
  report.push([name, size, scheme, m, { errs, posts, blocked: [...new Set(blocked)] }]);
  if (size !== "small") { await p.click("[data-reply]"); await p.waitForTimeout(200); m.replyTo = await p.evaluate(() => { const e = document.querySelector("#sim-to") || document.querySelector(".sim-chip"); return e.value || e.textContent; }); await p.locator("#sim-mail-form").screenshot({ path: `${OUT}/${TAG}-${name}-${size}-${scheme}-reply.png` }); }
  await ctx.close();
}
for (const r of report) console.log(JSON.stringify(r));
await browser.close(); srv.close();
