/* What a learner sees when Cloud and certifications opens on this week's cloud lessons, in a real browser.
   Every request is served from this folder's own file server or answered here; nothing leaves the machine.
     . <env.sh with CHROME_PATH>; node docs/pilot/proof/pr-certs-start/walk.mjs [filter]
   Writes the pictures and run.json beside this file. */
import fs from "node:fs";
import http from "node:http";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { files, chosen } from "../serve.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../../..");
const only = process.argv[2] || "";
const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", png: "image/png", webp: "image/webp", woff2: "font/woff2", mjs: "text/javascript" };
const PAGE = "/next/certifications.html";
const SHELL = "fde-d:v1";

const server = http.createServer(files(ROOT, TYPES));
await new Promise((go) => server.listen(0, "127.0.0.1", go));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });

const steps = [];
let bad = 0;
const say = (ok, step, seen) => { if (!ok) bad++; steps.push({ step, seen, ok }); console.log((ok ? "ok   " : "FAIL ") + step + (seen === undefined ? "" : "  " + JSON.stringify(seen))); };

// The one service answer this page waits on: which week the learner is in.
const progress = (week) => ({ ok: true, week, weeks: [{ week, client: { key: "juniper", name: "Juniper Vale" }, tickets: { total: 3, done: 1 }, ai: { n: 4 } }], forks: [{ client: "juniper", read: true }], ai: { metered: false } });

async function visit({ cloud = "aws", week = 3, days = {}, lesson = {}, who = "learner", fail = false, open5 = false, w = 1440, theme = "light" }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 1000 }, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  const errs = [], calls = [];
  ctx.on("weberror", (e) => errs.push(String(e.error())));
  await ctx.addInitScript(([cloud, who, store]) => {
    try {
      if (who) localStorage.setItem("fde_identity", JSON.stringify({ id: "a1", code: "SYNTHETIC", name: "Avery Example", role: who, token: "t" }));
      if (who) localStorage.setItem("fde_session", "synthetic-token");
      localStorage.setItem("fde_cloud_path", cloud);
      localStorage.setItem("fde-d:v1", store);
    } catch (e) { /* no storage */ }
  }, [cloud, who, JSON.stringify({ days, lesson })]);
  await ctx.route((u) => !u.href.startsWith(origin), async (r) => {
    const q = r.request(), u = new URL(q.url());
    if (!u.host.endsWith("workers.dev")) return r.abort();
    calls.push(u.pathname);
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    if (fail) return r.fulfill({ status: 500, headers: cors, contentType: "application/json", body: JSON.stringify({ ok: false }) });
    const body = u.pathname === "/me/progress" ? progress(week) : { ok: true };
    return r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  // A stubbed service answering 500 is the state under test, not a fault of the page.
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(origin + PAGE);
  if (open5) await p.evaluate(() => { window.FDE_weekOpen = () => true; });
  // The service answer arrives on its own; a week it would never open is set here the way ai-ring.js sets it.
  if (open5) await p.evaluate((n) => { window.FDE_WORK = { week: n }; document.dispatchEvent(new CustomEvent("fde-work-known")); }, week);
  await p.waitForTimeout(700);
  p.errs = errs; p.calls = calls; p.ctx = ctx;
  return p;
}

/* What the picture should show, measured instead of eyeballed: nothing runs off the side, one solid button,
   one h1, and every state said in words. */
const probe = () => {
  const main = document.querySelector("main"), seen = (e) => e.getClientRects().length && !e.closest(".vh");
  const A = [...main.querySelectorAll("*")].filter(seen);
  const side = Math.max(document.documentElement.scrollWidth - innerWidth,
    ...A.filter((e) => !e.closest(".rd-table-wrap, .cc-tabs")).map((e) => Math.round(e.getBoundingClientRect().right - innerWidth)));
  const small = A.filter((e) => e.matches("a[href], button") && getComputedStyle(e).display !== "inline")
    .filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => (e.textContent || "").trim().slice(0, 24));
  const lead = document.getElementById("cc-lead");
  return {
    side,
    small,
    solid: A.filter((e) => e.matches(".cc-go")).map((e) => e.textContent.trim()),
    h1: document.querySelectorAll("h1").length,
    head: lead.querySelector("h3") ? lead.querySelector("h3").textContent.trim() : "",
    sub: lead.querySelector("h3 + p") ? lead.querySelector("h3 + p").textContent.trim() : "",
    rows: [...lead.querySelectorAll(".cc-days li")].map((li) => [li.querySelector(".cc-dayn").textContent, li.querySelector(".state").textContent]),
    then: lead.querySelector(".cc-then") ? lead.querySelector(".cc-then").textContent.replace(/\s+/g, " ").trim() : "",
    weeks: [...document.querySelectorAll(".cc-weeks li")].map((li) => [li.querySelector(".cc-state").textContent,
      [...li.querySelectorAll(".cc-bar i")].map((i) => (i.hasAttribute("data-done") ? "#" : ".")).join("")]),
    noWay: [...document.querySelectorAll(".cc-weeks li")].filter((li) => !li.querySelector("a[href]")).length,
  };
};

const shot = async (p, name) => {
  const file = `docs/pilot/proof/pr-certs-start/${name}.png`;
  await p.screenshot({ path: path.join(ROOT, file), fullPage: true });
  steps.push({ step: "shot name=" + name, file, ok: true });
};

async function scene(name, opts, want) {
  if (!chosen(only, name)) return;
  const p = await visit(opts);
  const r = await p.evaluate(probe);
  const why = [];
  if (r.side > 0) why.push("sideways " + r.side);
  if (r.small.length) why.push("under 44px: " + r.small.join("; "));
  if (r.solid.length > 1) why.push("more than one solid button: " + r.solid.join("; "));
  if (r.h1 !== 1) why.push("h1 " + r.h1);
  if (p.errs.length) why.push("errors " + p.errs.join(" | "));
  Object.entries(want || {}).forEach(([k, v]) => { if (JSON.stringify(r[k]) !== JSON.stringify(v)) why.push(k + " " + JSON.stringify(r[k])); });
  say(!why.length, "scene " + name, why.length ? why : { head: r.head, solid: r.solid, rows: r.rows.length, weeks: r.weeks.map((x) => x[1]) });
  await shot(p, name);
  await p.ctx.close();
}

const W3PART = { days: { w03d1: "done", w03d2: "in-progress" } };
const DONE5 = { days: Object.fromEntries([1, 2, 3, 4, 5].map((d) => ["w03d" + d, "done"])) };

await scene("aws-w3-part-1440-light", { ...W3PART }, {
  head: "Week 3 on AWS", sub: "Each lesson opens at its AWS part.", solid: ["Continue Day 2"],
  rows: [["Day 1", "Done"], ["Day 2", "Started"], ["Day 3", "Not started"], ["Day 4", "Not started"], ["Day 5", "Not started"]],
  then: "Then practice: find the step that froze intakeFour questions, about 15 minutes. No cloud account needed.Practice questions",
  weeks: [["0 of 2 AWS lessons done", ".."], ["0 of 2 AWS lessons done", ".."], ["1 of 5 AWS lessons done", "#...."], ["0 of 5 AWS lessons done", "....."], ["Opens with the week", ""]],
  noWay: 1,
});
await scene("aws-w3-part-1440-dark", { ...W3PART, theme: "dark" }, { solid: ["Continue Day 2"] });
await scene("aws-w3-part-820", { ...W3PART, w: 820 }, { solid: ["Continue Day 2"] });
await scene("aws-w3-part-390", { ...W3PART, w: 390 }, { solid: ["Continue Day 2"] });
await scene("gcp-w3-part-1440-light", { ...W3PART, cloud: "gcp" }, {
  head: "Week 3 on Google Cloud", sub: "Each lesson opens at its Google Cloud part.", solid: ["Continue Day 2"],
  weeks: [["0 of 2 Google Cloud lessons done", ".."], ["0 of 2 Google Cloud lessons done", ".."], ["1 of 5 Google Cloud lessons done", "#...."], ["0 of 5 Google Cloud lessons done", "....."], ["Opens with the week", ""]],
});
await scene("both-w3-part-1440-light", { ...W3PART, cloud: "both" }, {
  head: "Week 3 on both clouds", sub: "Each lesson opens at both clouds’ parts.", solid: ["Continue Day 2"],
  then: "Then practice: find the step that froze intakeFive questions, about 15 minutes. No cloud account needed.Practice questions",
});
await scene("aws-w1-1440-light", { week: 1 }, {
  head: "Week 1 on AWS", solid: ["Start Day 2"], rows: [["Day 2", "Not started"], ["Day 4", "Not started"]],
});
await scene("aws-w3-done-1440-light", { ...DONE5 }, {
  head: "Week 3 on AWS", solid: ["Practice questions"],
  rows: [["Day 1", "Done"], ["Day 2", "Done"], ["Day 3", "Done"], ["Day 4", "Done"], ["Day 5", "Done"]],
});
await scene("aws-w4-nothing-1440-light", { week: 4 }, {
  head: "Week 4 on AWS", solid: ["Start Day 1"],
  weeks: [["0 of 2 AWS lessons done", ".."], ["0 of 2 AWS lessons done", ".."], ["0 of 5 AWS lessons done", "....."], ["0 of 5 AWS lessons done", "....."], ["Opens with the week", ""]],
});
// Week 5 has no lesson with a cloud part in the Lessons tab, so its card claims no count and This week keeps the practice.
await scene("aws-w5-no-cloud-lessons-1440-light", { week: 5, open5: true }, {
  head: "Which policy version applied?", rows: [], solid: ["Start practice"],
});
await scene("signed-out-1440-light", { who: null }, {
  head: "A short cloud practice each week", rows: [],
  weeks: [["About 15 minutes", ""], ["About 15 minutes", ""], ["About 15 minutes", ""], ["About 15 minutes", ""], ["Opens with the week", ""]],
});
await scene("week-read-failed-1440-light", { ...W3PART, fail: true }, {
  head: "A short cloud practice each week", rows: [],
});

/* The solid button lands on the day's cloud part, with the learner's own cloud showing. */
if (chosen(only, "lands")) {
  const p = await visit({ ...W3PART });
  await p.click("#cc-lead .cc-go");
  await p.waitForTimeout(900);
  const r = await p.evaluate(() => {
    const c = document.getElementById("cloud"), box = c && c.getBoundingClientRect();
    const panes = c ? [...c.querySelectorAll(".cloud-pane")].filter((n) => !n.hidden).map((n) => n.querySelector(".cloud-tag").textContent) : [];
    return { url: location.pathname + location.hash, onScreen: !!box && box.bottom > 0 && box.top < innerHeight, panes, step: c && c.closest(".step") ? c.closest(".step").id : "" };
  });
  say(r.url.endsWith("/next/w03d2.html#cloud") && r.onScreen && r.panes.join() === "AWS", "Continue Day 2 lands on that lesson's AWS part, on screen", r);
  await shot(p, "lands-on-the-aws-part");
  await p.ctx.close();
}

/* Saved progress is read, never written: the same bytes after a full visit. */
if (chosen(only, "untouched")) {
  const p = await visit({ ...W3PART });
  // The cloud switch keeps its own pick in the same store; what the day rows read is days and lesson.
  const work = () => p.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); return JSON.stringify([s.days, s.lesson]); }, SHELL);
  const before = await work();
  for (const c of ["gcp", "both", "aws"]) await p.locator(`[data-cloud-switch] input[value=${c}]`).check({ force: true });
  for (const h of ["#step-lessons", "#step-certs", "#practice-w3", "#this-week"]) { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(150); }
  const after = await work();
  say(before === after, "saved progress is byte for byte what it was", { before, after });
  await p.ctx.close();
}

/* Keyboard only: Tab reaches the solid button and the practice button, and Enter follows the solid one. */
if (chosen(only, "keyboard")) {
  const p = await visit({ ...W3PART });
  await p.evaluate(() => document.getElementById("cc-title").focus());
  const seen = [];
  for (let i = 0; i < 40 && seen.length < 2; i++) {
    await p.keyboard.press("Tab");
    const at = await p.evaluate(() => { const a = document.activeElement; return a.closest && a.closest("#cc-lead") ? a.textContent.trim() : ""; });
    if (at && !seen.includes(at)) seen.push(at);
  }
  const ring = await p.evaluate(() => getComputedStyle(document.activeElement).outlineWidth);
  await p.keyboard.press("Shift+Tab");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(800);
  const url = await p.evaluate(() => location.pathname + location.hash);
  say(seen.join("|") === "Continue Day 2|Practice questions" && url.endsWith("/next/w03d2.html#cloud"), "Tab reaches both buttons and Enter follows the solid one", { seen, ring, url });
  await p.ctx.close();
}

const head = () => { try { return execSync("git rev-parse --short HEAD", { cwd: ROOT, encoding: "utf8" }).trim(); } catch { return ""; } };
const run = { ok: !bad, url: origin + PAGE, rev: head(), path: "next/certifications.html", steps, network: { stubbed: ["https://*.workers.dev/me/progress"], live: [] }, evidence: "docs/pilot/proof/pr-certs-start" };
fs.writeFileSync(path.join(here, "run.json"), JSON.stringify(run, null, 2) + "\n");
console.log("failed", bad);
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
