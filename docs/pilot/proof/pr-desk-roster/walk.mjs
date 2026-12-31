// The desk's Roster: who needs you comes in pages, and its block lines up with the weeks. Every answer is made up and
// served in the browser, so nothing leaves this machine.
//   . <screens>/env.sh; FIXTURES=<screens>/desk-fixtures.mjs node docs/pilot/proof/pr-desk-roster/walk.mjs [filter]
import { files, chosen } from "../serve.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const here = import.meta.dirname, root = path.resolve(process.env.ROOT || path.join(here, "../../../..")), out = path.join(here, "p"), only = process.argv[2] || "";
fs.mkdirSync(out, { recursive: true });
const { browser: b, open, answer } = await import(process.env.FIXTURES || "../desk-fixtures.mjs");
const T = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", json: "application/json", mjs: "text/javascript" };
const server = http.createServer(files(root, T)).listen(0, "127.0.0.1");
await new Promise((r) => server.on("listening", r));
const port = server.address().port;

const say = (ok, why) => { if (!ok) throw new Error(why); };
const wait = (p, ms = 400) => p.waitForTimeout(ms);
const text = async (p, q) => (await p.locator(q).innerText().catch(() => "")).replace(/\s+/g, " ").trim();
const texts = async (p, q, re, want = true) => { const t = await text(p, q); say(re.test(t) === want, q + (want ? " never says " : " says ") + re + ", it says: " + t.slice(0, 240)); };
const pick = async (p, slug) => { await p.selectOption("#dk-cohort", slug); await wait(p, 700); };
// Learners who are behind in a second cohort, on top of the shared twelve.
const more = (n) => Array.from({ length: n }, (_, i) => ({ id: String(100 + i).padStart(32, "f"), name: ["Quinn", "Rowan", "Sasha", "Tatum", "Uma", "Vale", "Wren", "Yael", "Zion", "Blair", "Emery", "Finley", "Harper", "Indigo"][i] + " Example", role: "learner", cohort: "C-B", furthestDay: i % 6, furthestOpened: i % 6, daysOpened: [], dayPct: {}, lastActive: "2026-12-1" + (i % 6), weeklyInterviewDone: false }));

const look = (p, w) => p.evaluate((w) => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, b: r.bottom, w: r.width, h: r.height }; }, why = [], q = (s) => document.querySelector(s);
  const nd = q(".dk-nd"), inn = q(".dk-nd-in"), h = q("#dk-nd-h"), boards = [...document.querySelectorAll(".dk-boards > :not(.dk-wk)")], many = !!q(".dk-top.is-many");
  if (document.documentElement.scrollWidth > innerWidth) why.push("runs off the side by " + (document.documentElement.scrollWidth - innerWidth));
  if (inn.scrollHeight > inn.clientHeight + 1) why.push("the list scrolls inside its block");
  if (w >= 1200) {
    const block = box(many ? inn : nd), a = box(boards[0]), z = box(boards[boards.length - 1]);
    if (Math.abs(block.t - a.t) > 1) why.push("block top " + block.t + ", board top " + a.t);
    if (Math.abs(block.b - z.b) > 1) why.push("block end " + block.b + ", last board end " + z.b);
    if (many) { const t = box(q(".dk-boards .dk-wk-h")), x = box(h); if (Math.abs(t.t + t.h / 2 - x.t - x.h / 2) > 2) why.push("the two titles are not on one line"); }
    const area = q(".dk-boards"), now = box(area).h; nd.style.display = "none"; const own = box(area).h; nd.style.display = ""; if (Math.abs(now - own) > 1) why.push("the list stretched the boards from " + own + " to " + now);
  }
  const pg = q(".dk-nd .pg"); if (pg) { const a = box(pg), b = box(h); if (Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0 && a.l < b.l + b.w) why.push("pages run into the title"); }
  document.querySelectorAll(".dk-nd .icon-btn").forEach((e) => { if (box(e).h < 43.5) why.push("a page button is small"); });
  return why;
}, w);
const good = async (p, w) => { const r = await look(p, w); say(!r.length, r.join(", ")); };
// Every page read to the end: each learner once, the count kept.
async function through(p) {
  const names = async () => p.locator(".dk-nd [data-open]").evaluateAll((l) => l.map((e) => e.getAttribute("data-open"))), all = [...(await names())], want = +(await text(p, "#dk-nd-h")).split(" ")[0], next = p.locator('.dk-nd [data-pg="1"]');
  for (let i = 0; i < 20 && (await next.count()) && !(await next.getAttribute("aria-disabled")); i++) { await next.click(); await wait(p, 300); all.push(...(await names())); say(await next.evaluate((e) => e === document.activeElement), "the focus left the button"); }
  say(all.length === want && new Set(all).size === want, "pages hold " + all.length + ", the title says " + want);
}
const S = {
  one: { n: 0, act: async (p, w) => { await pick(p, "C-A"); await good(p, w); } },
  long: { n: 14, act: async (p, w) => { await pick(p, "C-B"); await good(p, w); say(await p.locator(".dk-nd .pg").count(), "a long list has no pages"); await through(p); await good(p, w); } },
  all: { n: 14, act: async (p, w) => { await pick(p, "__all"); await good(p, w); } },
  allpages: { n: 14, act: async (p, w) => { await pick(p, "__all"); await through(p); await good(p, w); } },
  resize: { n: 14, act: async (p, w) => { await pick(p, "C-B"); await p.setViewportSize({ width: w === 1440 ? 1200 : 1440, height: 900 }); await wait(p, 700); await good(p, w === 1440 ? 1200 : 1440); await through(p); } },
  panel: { n: 14, act: async (p) => { await pick(p, "C-B"); await p.locator('.dk-nd [data-pg="1"]').click(); await wait(p); await p.locator(".dk-nd [data-open]").first().click(); await wait(p, 700); say(await p.locator("#dk-learner[open]").count(), "a name on page two opens nothing"); } },
};
const V = [[1920, "light"], [1440, "light"], [1440, "dark"], [1200, "light"], [820, "light"], [390, "light"], [390, "dark"]];
let bad = 0; const lines = [];
async function run([name, scene], [w, theme]) {
  const p = await open(port, w, theme, "full", w < 500 ? 844 : 900), why = [];
  await p.context().route((u) => u.pathname === "/trainer/overview", async (r) => {
    const u = new URL(r.request().url()), co = u.searchParams.get("cohort"), head = { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: head });
    const [, d] = answer("/trainer/overview", "GET", "full"), ls = d.learners.concat(more(scene.n)).filter((l) => !co || co === "__all" || l.cohort === co);
    return r.fulfill({ status: 200, headers: head, body: JSON.stringify({ ...d, cohort: co || undefined, learners: ls, counts: { "C-A": 12, "C-B": scene.n } }) });
  });
  await p.context().route((u) => u.pathname === "/trainer/cohorts", (r) => { const [, d] = answer("/trainer/cohorts", "GET", "full"); return r.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify({ ...d, cohorts: d.cohorts.map((c) => (c.slug === "C-B" && scene.n ? { ...c, start: "2026-12-14" } : c)) }) }); });
  await p.reload(); await wait(p, 1300);
  try { await scene.act(p, w); } catch (e) { why.push(e.message.split("\n")[0]); }
  if (name !== "panel") await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
  await p.mouse.move(0, 0); await wait(p, 300);
  await p.screenshot({ path: path.join(out, [name, w, theme].join("-") + ".png"), fullPage: true });
  if (p.errs.length) why.push("page errors " + p.errs.join("; "));
  if (why.length) bad += 1;
  lines.push((why.length ? "FAIL " : "ok   ") + [name, w, theme].join(" ") + (why.length ? " | " + why.join(" | ") : ""));
  await p.context().close();
}
const queue = Object.entries(S).flatMap((s) => V.map((v) => [s, v])).filter(([s, v]) => chosen(only, [s[0], ...v].join("-"))), total = queue.length;
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const j = queue.shift(); await run(...j).catch((e) => { bad += 1; lines.push("FAIL " + j[0][0] + " " + j[1].join(" ") + " " + e.message.split("\n")[0]); }); } }));
lines.sort(); console.log(lines.join("\n")); console.log("failed", bad, "of", total);
await b.close(); server.close();
if (!only) fs.writeFileSync(path.join(here, "run.json"), JSON.stringify({ ok: bad === 0, page: "next/trainer.html, Roster tab", service: "stubbed in the browser, every answer made up", scenes: lines, failed: bad, of: total }, null, 2) + "\n");
