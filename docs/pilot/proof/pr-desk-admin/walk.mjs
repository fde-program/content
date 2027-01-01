// The desk's Admin tab against the approved picture 1 and the changes asked for on it. Every answer is made up and
// served in the browser, so nothing leaves this machine.
//   . <screens>/env.sh; FIXTURES=<screens>/desk-fixtures.mjs node docs/pilot/proof/pr-desk-admin/walk.mjs [filter]
import { files, chosen } from "../serve.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const here = import.meta.dirname, root = path.resolve(process.env.ROOT || path.join(here, "../../../..")), out = path.join(here, "p"), only = process.argv[2] || "";
fs.mkdirSync(out, { recursive: true });
const { browser: b, open, tab } = await import(process.env.FIXTURES || "../desk-fixtures.mjs");
const T = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", json: "application/json", mjs: "text/javascript" };
const server = http.createServer(files(root, T)).listen(0, "127.0.0.1");
await new Promise((r) => server.on("listening", r));
const port = server.address().port;

const say = (ok, why) => { if (!ok) throw new Error(why); };
const wait = (p, ms = 400) => p.waitForTimeout(ms);
const text = async (p, q) => (await p.locator(q).innerText().catch(() => "")).replace(/\s+/g, " ").trim();
const texts = async (p, q, re, want = true) => { const t = await text(p, q); say(re.test(t) === want, q + (want ? " never says " : " says ") + re + ", it says: " + t.slice(0, 240)); };
const pick = async (p, slug) => { await p.selectOption("#dk-cohort", slug); await wait(p, 600); };
const rows = (p, q) => p.locator(q).count();
const LOG = [["moved a login", "Learner C", "C-A"], ["set days off", "", "C-B"], ["added a cohort", "", "C-B"], ["added a login", "Learner F", "C-A"], ["sent an announcement", "", "C-A"], ["raised a daily limit", "Learner A", "C-A"],
  ["ticked a cohort", "Trainer Two", ""], ["renamed a login", "Learner B", "C-A"], ["set days off", "", "C-A"], ["reset a key", "Learner D", "C-A"]]
  .map(([action, targetName, cohort], i) => ({ at: `2026-12-${22 - i}T15:00:00Z`, actorName: i % 2 ? "Trainer One" : "Trainer Two", action, targetName, cohort }));

const boxes = (p) => p.evaluate(() => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom) }; };
  const seen = (e) => e.checkVisibility() && e.getClientRects().length;
  const heads = [...document.querySelectorAll(".ad-head")].map((h) => ({ h: box(h.querySelector("h2")), acts: [...h.querySelectorAll("button")].filter(seen).map(box) }));
  return {
    cards: [...document.querySelectorAll(".ad-cards > .card")].filter(seen).map((c) => ({ name: c.querySelector("h2").textContent, ...box(c) })), heads,
    sideways: document.documentElement.scrollWidth - innerWidth,
    small: [...document.querySelectorAll("#panel-admin button, #panel-admin select, #panel-admin a, .dk-tools select")].filter(seen).filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent.trim().slice(0, 30)),
    cut: [...document.querySelectorAll("#panel-admin *")].filter((e) => seen(e) && e.clientWidth && e.scrollWidth > e.clientWidth + 1 && !e.closest(".vh") && !e.matches(".du-n")).map((e) => e.className || e.tagName),
    ids: [...document.querySelectorAll("[id]")].map((e) => e.id).filter((x, i, a) => a.indexOf(x) !== i),
  };
});
async function look(p, w) {
  const r = await boxes(p), c = Object.fromEntries(r.cards.map((x) => [x.name, x]));
  const a = c["Change a whole cohort"], m = c["Alert emails"], s = c["Who sees which cohort"], g = c["What trainers did"], d = c["Least used in a day"];
  say(a && m && s && g && d, "a card is missing: " + r.cards.map((x) => x.name));
  say(r.sideways <= 0, "the page runs " + r.sideways + "px off the side");
  say(!r.small.length, "too small to press: " + r.small); say(!r.cut.length, "cut off: " + r.cut); say(!r.ids.length, "the same id twice: " + r.ids);
  if (w >= 1100) {
    say(Math.abs(a.w - m.w) <= 1 && a.h === m.h && a.t === m.t, "Change a whole cohort and Alert emails differ: " + JSON.stringify([a, m]));
    say(Math.abs(s.w - g.w) <= 1 && s.t === g.t && s.h === g.h, "the first row differs");
    say(d.t > a.b && d.w >= a.w * 2, "Least used does not cover both columns: " + JSON.stringify(d));
    for (const h of r.heads.filter((x) => x.acts.length)) for (const k of h.acts) say(Math.abs(k.t + k.h / 2 - (h.h.t + h.h.h / 2)) <= 2, "a button is not in line with its title");
  } else say(new Set(r.cards.map((x) => x.l)).size === 1, "the cards don't stack");
}

const S = {
  // One cohort picked in the bar: the log and the last card are about that cohort, and nothing asks for it again.
  one: async (p, w) => {
    await tab(p, "admin"); await look(p, w);
    say(await p.locator("#dk-cohort").isVisible(), "the cohort picker is hidden");
    say(!(await p.locator("#dk-sched").isVisible()), "Configure cohort still shows on Admin");
    say(!(await rows(p, "#du-cohort")), "the last card asks for the cohort a second time");
    await texts(p, "#au-pg", /^1 to 5 of 7$/); await texts(p, "#au-list", /Cohort [AB]/, false);
    await texts(p, "#bk-card", /Each learner’s progress is saved first/); await texts(p, "#bk-card", /No copy of the cohort is saved/);
    await texts(p, "#du-card", /1 to 5 of 8/);
  },
  // Everyone: the log names the cohort in each line, and the last card brings its own picker.
  all: async (p, w) => {
    await tab(p, "admin"); await pick(p, "__all"); await look(p, w);
    await texts(p, "#au-pg", /^1 to 5 of 10$/); await texts(p, "#au-list", /Cohort B/);
    say(await p.locator("#du-cohort").isVisible(), "no cohort picker on the last card");
  },
  // Pages slide, the focus stays on the button, and the ends say so.
  pages: async (p, w) => {
    await tab(p, "admin");
    const card = p.locator("#du-card"), next = card.locator('[data-pg="1"]'), before = await rows(p, "#du-card .du-row");
    await next.click(); await wait(p, 50);
    say((await p.locator(".du-list").getAttribute("data-slide")) === "next", "the rows don't slide");
    await wait(p); await texts(p, "#du-card", /6 to 8 of 8/); say(before === 5 && (await rows(p, "#du-card .du-row")) === 3, "wrong rows on page two");
    say((await next.getAttribute("aria-disabled")) === "true", "Next still works on the last page");
    say(await next.evaluate((e) => e === document.activeElement), "the focus left the button");
    await p.keyboard.press("Enter"); await texts(p, "#du-card", /6 to 8 of 8/);
    await p.locator('#au-card [data-pg="1"]').click(); await wait(p); await texts(p, "#au-pg", /^6 to 7 of 7$/);
    await look(p, w);
  },
  // A cohort with nothing logged says so by name.
  quiet: async (p, w) => { p.log = LOG.filter((e) => e.cohort !== "C-B"); await tab(p, "admin"); await tab(p, "reports"); await tab(p, "admin"); await wait(p); await pick(p, "C-B"); await texts(p, "#au-msg", /^Nothing logged for Cohort B\.$/); await look(p, w); },
  // The delete pop-up no longer promises a saved copy. Nothing is sent.
  delete: async (p) => {
    await tab(p, "admin"); await p.locator('[data-bulk="cohort.delete"]').click(); await wait(p); await p.selectOption("#bk-cohort", "C-A"); await wait(p);
    await texts(p, "#bk-what", /No copy of the cohort is saved/); await texts(p, "#bk-what", /saved first/, false);
  },
  rollback: async (p) => {
    await tab(p, "admin"); await p.locator('[data-bulk="cohort.rollback"]').click(); await wait(p); await p.selectOption("#bk-cohort", "C-A"); await p.fill("#bk-date", "2026-12-18"); await wait(p);
    await texts(p, "#bk-what", /state is saved first/);
  },
};
const V = [[1920, "light"], [1440, "light"], [1440, "dark"], [1024, "light"], [820, "light"], [390, "light"], [390, "dark"]];
let bad = 0; const lines = [];
async function run([name, act], [w, theme]) {
  const p = await open(port, w, theme, "full", w < 500 ? 844 : 900), why = [], posts = [];
  p.log = LOG;
  p.on("request", (q) => { if (q.method() === "POST") posts.push(new URL(q.url()).pathname); });
  await p.context().route((u) => u.pathname === "/owner/audit", (r) => r.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify({ ok: true, entries: p.log }) }));
  await p.reload(); await wait(p, 1300); posts.length = 0;
  try { await act(p, w); say(!posts.some((x) => /cohort|confirm|alert/.test(x)), "sent " + posts); } catch (e) { why.push(e.message.split("\n")[0]); }
  if (!["delete", "rollback"].includes(name)) await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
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
if (!only) fs.writeFileSync(path.join(here, "run.json"), JSON.stringify({ ok: bad === 0, page: "next/trainer.html, Admin tab", service: "stubbed in the browser, every answer made up", scenes: lines, failed: bad, of: total }, null, 2) + "\n");
