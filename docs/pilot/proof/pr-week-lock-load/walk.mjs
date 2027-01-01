// Real Chrome, real pages, made-up learners: what each batch sees when open-weeks.js fails to load.
// ROOT=<checkout> CHROME_PATH=<chrome> node docs/pilot/proof/pr-week-lock-load/walk.mjs [filter, such as "2480 390"] [folder for pictures]
// Every service call is answered here, so nothing reaches the program's service. fail: how many requests for the file get a 429.
import http from "node:http";
import fs from "node:fs";
import { chromium } from "playwright";
import { chosen, files } from "../serve.mjs";

const ROOT = process.env.ROOT || ".", ONLY = process.argv[2], OUT = process.argv[3];
const TYPES = { html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", svg: "image/svg+xml", json: "application/json", woff2: "font/woff2", png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
let fail = 0, asked = 0, opened = false;
const serve = (root) => {
  const page = files(root, TYPES, (file, bytes) => file.endsWith("/next/open-weeks.js") ? String(bytes).replace(/FDE_OPEN_WEEKS = \[.*\];/, "FDE_OPEN_WEEKS = [1, 2, 3, 4" + (opened ? ", 5" : "") + "];") : bytes);
  return (q, r) => {
    if (!q.url.split("?")[0].endsWith("/next/open-weeks.js")) return page(q, r);
    asked++;
    if (fail > 0) { fail--; r.writeHead(429); return r.end(); }
    r.setHeader("cache-control", "max-age=600");   // as on GitHub Pages
    return page(q, r);
  };
};
const server = http.createServer(serve(ROOT)).listen(0, "127.0.0.1");
await new Promise((ok) => server.on("listening", ok));
const BASE = "http://127.0.0.1:" + server.address().port + "/next/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const token = "h." + Buffer.from(JSON.stringify({ exp: 4102444800, role: "learner" })).toString("base64url") + ".s";
const OPEN = { 2480: [1, 2, 3, 4], 2512: [1] }, results = [];
const check = (name, ok, saw) => { results.push({ name, ok: !!ok }); console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  saw " + JSON.stringify(saw))); };

async function learner(batch, size, theme, role = "learner") {
  const phone = size === 390;
  const c = await browser.newContext({ viewport: { width: size, height: phone ? 844 : 900 }, colorScheme: theme, timezoneId: "America/New_York", hasTouch: phone, isMobile: phone });
  const posts = [], errors = [];
  await c.route("**/*", (r) => {
    const q = r.request(), u = new URL(q.url());
    if (u.hostname === "127.0.0.1" || u.protocol === "blob:" || u.protocol === "data:") return r.continue();
    if (q.method() === "POST") posts.push(u.pathname);
    const answer = { "/me/class-link": { ok: true, cohort: batch, link: null }, "/uprog/get": { ok: true, progress: {} }, "/notifications": { items: [], unread: 0, next: null } }[u.pathname] || { ok: true };
    return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(answer) });
  });
  if (role) await c.addInitScript(([i, t]) => { localStorage.setItem("fde_identity", i); localStorage.setItem("fde_session", t); }, [JSON.stringify({ code: "MADE-UP-" + batch, name: "Avery Example", role }), token]);
  const open = async (page, n, { now = false } = {}) => {
    opened = now; asked = 0;
    fail = n;
    const p = await c.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(BASE + page + "?tour=off", { waitUntil: "load" });
    await p.waitForTimeout(700);
    return p;
  };
  return { c, open, posts, errors };
}
const look = (p) => p.evaluate(() => {
  const m = document.getElementById("lesson") || document.querySelector("main"), g = document.querySelectorAll(".lock-gate");
  return { lesson: !!m && m.offsetHeight > 0, notice: [...g].map((x) => x.innerText.replace(/\s+/g, " ").trim()), wide: document.documentElement.scrollWidth > innerWidth + 1, video: !!document.getElementById("dv") };
});
const lessonOf = (batch, w) => "w0" + w + "d1" + (batch === "2512" && w < 3 ? "v2" : "") + ".html";

for (const batch of ["2480", "2512"]) for (const size of [1440, 390]) for (const theme of ["light", "dark"]) {
  const at = batch + " " + size + " " + theme + ": ";
  if (!chosen(ONLY, at)) continue;
  const L = await learner(batch, size, theme);
  await (await L.open("index.html", 0)).waitForTimeout(600);
  // The HTTP cache would hide a failure, so every visit from here starts without it.
  const fresh = async (page, n, o) => { const s = await L.c.newCDPSession(L.c.pages()[0]); await s.send("Network.clearBrowserCache"); return L.open(page, n, o); };
  for (let w = 1; w <= 5; w++) {
    const p = await fresh(lessonOf(batch, w), 99), s = await look(p), yes = OPEN[batch].includes(w);
    check(at + "file never loads, Week " + w + (yes ? " stays open" : " stays shut"), yes ? s.lesson && !s.notice.length : !s.lesson && s.notice.length === 1 && !s.video, s);
    check(at + "Week " + w + " is no wider than the screen", !s.wide, s);
    if (OUT && theme === "light" && (w === 1 || w === 5)) await p.screenshot({ path: OUT + "/" + batch + "-w" + w + "-" + size + ".png" });
    await p.close();
  }
  for (const w of [1, 5]) {
    const p = await fresh(lessonOf(batch, w), 1), s = await look(p), real = await p.evaluate(() => !!window.FDE_softenLockedLinks);
    check(at + "one failed load, Week " + w + ": the quiet second try works", real && s.lesson === (w === 1) && s.notice.length === (w === 1 ? 0 : 1) && asked === 2, { s, real, asked });
    await p.close();
  }
  const hub = await fresh("index.html", 99);
  const weeks = await hub.evaluate(() => [1, 2, 3, 4, 5].filter((w) => window.FDE_weekOpen && window.FDE_weekOpen(w)));
  check(at + "file never loads, the curriculum page opens the same weeks", String(weeks) === String(OPEN[batch]), weeks);
  await hub.close();
  if (batch === "2480") {
    const p = await fresh("w05d1.html", 3, { now: true }), before = await look(p);
    await p.waitForFunction(() => document.getElementById("lesson") && document.getElementById("lesson").offsetHeight > 0, null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(700);
    const after = await look(p);
    check(at + "Week 5 opened since: shut at first, then opens by itself", !before.lesson && after.lesson && !after.notice.length, { before, after });
    await p.close();
  }
  for (const role of ["learner", "qc", ""]) {
    const N = await learner(batch, size, theme, role), name = at + "nothing remembered (" + (role || "signed out") + "), ";
    const text = (w) => "Couldn’t load this lesson Part of the page didn’t arrive, so it can’t tell yet whether Week " + w + " is open for you. It keeps trying on its own, and your saved progress is safe. Try again Back to the curriculum";
    const first = await N.open("w05d1.html", 99), s5 = await look(first);
    check(name + "Week 5 shows the message", !s5.lesson && s5.notice[0] === text(5) && s5.notice.length === 1 && !s5.wide, s5);
    await first.close();
    const p = await N.open("w01d1.html", 99), s1 = await look(p);
    check(name + "Week 1 shows the message", !s1.lesson && s1.notice[0] === text(1) && !s1.wide, s1);
    if (OUT && role === "learner") await p.screenshot({ path: OUT + "/message-" + size + "-" + theme + ".png" });
    fail = 0;
    if (role === "learner") await p.evaluate(() => [...document.querySelectorAll(".lock-gate button, .login-overlay, #fde-login")].forEach((n) => n.matches("button") ? n.click() : 0));
    const own = batch === "2512" && role === "learner" ? "w01d1v2.html" : "w01d1.html";
    await p.waitForFunction((f) => location.pathname.endsWith("/" + f) && document.getElementById("lesson") && document.getElementById("lesson").offsetHeight > 0, own, { timeout: 15000 }).catch(() => {});
    const back = await look(p);
    check(name + "Week 1 " + (role === "learner" ? "opens on Try again" : "opens by itself"), back.lesson && !back.notice.length && p.url().includes(own), { back, url: p.url() });
    await p.close();
    const q = await N.open("w05d1.html", 3);
    await q.waitForFunction(() => /opens soon/.test((document.querySelector(".lock-gate") || {}).innerText || ""), null, { timeout: 15000 }).catch(() => {});
    const shut = await look(q);
    check(name + "Week 5 turns into the usual notice", !shut.lesson && shut.notice.length === 1 && shut.notice[0].startsWith("Week 5 opens soon"), shut);
    L.errors.push(...N.errors);
    await N.c.close();
  }
  check(at + "no page errors", !L.errors.length, L.errors);
  await L.c.close();
}
const bad = results.filter((r) => !r.ok).length;
console.log(results.length - bad + " of " + results.length + " passed");
await browser.close(); server.close();
process.exit(bad ? 1 : 0);
