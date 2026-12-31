// The desk's Usage tab against the two approved pictures (r62, 2 and 4), service stubbed in the browser.
// Nothing leaves this machine: the only host answered is the program's own, and every answer is made up here.
//   . <screens>/env.sh; FIXTURES=<screens>/desk-fixtures.mjs node docs/pilot/proof/pr-desk-usage/walk.mjs [filter]
//   ROOT=<dir> serves another checkout, so the Model key page can be shot before and after and the bytes compared.
import { files, chosen } from "../serve.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const here = import.meta.dirname;
const root = path.resolve(process.env.ROOT || path.join(here, "../../../.."));
const out = path.join(here, process.env.OUT || "p");
const only = process.argv[2] || "";
fs.mkdirSync(out, { recursive: true });
const { browser: b, open, tab } = await import(process.env.FIXTURES || "../desk-fixtures.mjs");

const T = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", json: "application/json", mjs: "text/javascript" };
const server = http.createServer(files(root, T)).listen(0, "127.0.0.1");
await new Promise((r) => server.on("listening", r));
const port = server.address().port;

const say = (ok, why) => { if (!ok) throw new Error(why); };
const wait = (p, ms = 350) => p.waitForTimeout(ms);
const words = (p, q) => p.locator(q).innerText().catch(() => "");
const texts = async (p, q, re, want = true) => {
  const t = (await words(p, q)).replace(/\s+/g, " ").trim();
  say(re.test(t) === want, q + (want ? " never says " : " says ") + re + ", it says: " + t.slice(0, 220));
};
const pick = async (p, slug) => { await p.selectOption("#dk-tools select", slug); await wait(p, 700); };
// The learner table has an End key button of its own, so a press on this trainer's key names the card it is in.
const press = async (p, name, within = "#mk-card") => { await p.locator(within).getByRole("button", { name, exact: true }).locator("visible=true").first().click(); await wait(p, 600); };

/* The three parts of Your model key, as they are drawn: three columns side by side where there is room, stacked where
   there isn't. A box is [left, top, width]. */
const BOXES = () => {
  const seen = (e) => e.checkVisibility() && e.getClientRects().length;
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), r: Math.round(r.right) }; };
  const grid = document.querySelector("#mk-root .kp-grid");
  return {
    key: grid ? [...grid.children].filter(seen).map(box) : [],
    card: (() => { const c = document.querySelector("#mk-card"); return c ? box(c) : null; })(),
    chart: (() => { const c = document.querySelector("#ai-chart"); return c ? box(c) : null; })(),
    site: (() => { const c = document.querySelector("#ai-site"); return c && seen(c) ? box(c) : null; })(),
    sideways: Math.max(document.documentElement.scrollWidth - innerWidth, 0),
    // .vh is the page's own way of hiding words for screen readers, so its clipping is not a cut.
    wide: [...document.querySelectorAll("#panel-ai *")].filter((e) => seen(e) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.matches("input, thead") && !e.closest(".vh") && /hidden|clip|auto|scroll/.test(getComputedStyle(e).overflowX)).map((e) => e.id || e.className).slice(0, 4),
    ids: [...document.querySelectorAll("[id]")].map((e) => e.id).filter((x, i, a) => a.indexOf(x) !== i),
  };
};

// Three columns above 1100, one below. Every state with the .env lines has three parts; the rest have two.
async function keyLook(p, w) {
  const r = await p.evaluate(BOXES);
  say(r.key.length >= 2, "Your model key has " + r.key.length + " parts");
  say(!r.sideways, "the page runs " + r.sideways + "px off the side");
  say(!r.wide.length, "cut off sideways: " + r.wide.join(", "));
  say(!r.ids.length, "the same id twice: " + r.ids.join(", "));
  const lefts = new Set(r.key.map((x) => x.l)), rows = new Set(r.key.map((x) => x.t));
  if (w >= 1100) say(lefts.size === r.key.length && rows.size === 1, "at " + w + " the parts are not side by side: " + JSON.stringify(r.key));
  else say(lefts.size === 1 && rows.size === r.key.length, "at " + w + " the parts do not stack: " + JSON.stringify(r.key));
  if (r.card && r.chart) say(Math.abs(r.card.w - r.chart.w) <= 2, "the key card is " + r.card.w + " wide, the AI use card " + r.chart.w);
  if (r.site && r.chart) say(Math.abs(r.site.w - r.chart.w) <= 2, "the site strip is " + r.site.w + " wide, the AI use card " + r.chart.w);
  return r;
}

const SITE = /Whole site today Every cohort together Lessons: \$2\.31 of \$10\.00 Learner apps: \$0\.62 of \$5\.00 Trainer keys: \$0\.08 of \$5\.00/;
const EMPTY = /^No AI use in Cohort B yet\. Its chart and table show here after the first learner uses it\.$/;
const TOP = /Wednesday, Dec 23 Lessons today \$\d/;

const S = {
  // A cohort with learners: the line on top, the chart, the table, the site strip and the key card, in that order.
  full: { act: async (p, w) => {
    await tab(p, "ai");
    await texts(p, "#ai-top", TOP);
    await texts(p, "#ai-site", SITE);
    await texts(p, "#ai-chart", /AI use, last 7 days/);
    await texts(p, "#ai-chart", /Whole site/, false);
    await texts(p, "#mk-card", /Works until .* Your keys ends in 4f2a Works now/);
    await texts(p, "#mk-card", /Put it in your \.env file/);
    await keyLook(p, w);
  } },
  // A cohort with nothing in it yet: the line stays and reads zero, and the card names the cohort.
  empty: { act: async (p, w) => {
    await tab(p, "ai");
    await pick(p, "C-B");
    await texts(p, "#ai-top", /Wednesday, Dec 23 Lessons today \$0\.00 Their apps today \$0\.00 Paused 0 Near their limit 0/);
    await texts(p, "#aic-note", EMPTY);
    await texts(p, "#ai-site", SITE);
    say(!(await p.locator("#ai-card").locator("visible=true").count()), "the table still shows for an empty cohort");
    await keyLook(p, w);
  } },
  // All cohorts: the strip is there once, and nothing says the cohort is empty.
  all: { act: async (p, w) => {
    await tab(p, "ai");
    await pick(p, "__all");
    await texts(p, "#ai-top", TOP);
    await texts(p, "#ai-site", SITE);
    await texts(p, "#panel-ai", /No AI use in/, false);
    say((await p.locator("#ai-site").count()) === 1, "more than one site strip");
    await keyLook(p, w);
  } },
  // A read that failed keeps its own words, with no zeros and no empty-cohort line.
  failed: { mode: "error", act: async (p) => {
    await tab(p, "ai");
    await texts(p, "#aic-note", /AI use can’t be read right now\. ?Try again/);
    await texts(p, "#panel-ai", /No AI use in/, false);
    say(!(await p.locator("#ai-top dd").count()), "a failed read shows numbers");
  } },
  // A read still on its way shows bones, never a zero and never the empty-cohort line.
  loading: { mode: "loading", act: async (p) => {
    await tab(p, "ai");
    say(await p.locator("#ai-top .bone").locator("visible=true").count(), "no bones on the line");
    say(await p.locator("#ai-card .bone").locator("visible=true").count(), "no bones in the table");
    await texts(p, "#panel-ai", /No AI use in/, false);
    await texts(p, "#ai-top", /\$0\.00/, false);
  } },
  // Ending this trainer's own key, from the desk.
  keyended: { key: "flip", act: async (p, w) => {
    await tab(p, "ai");
    await texts(p, "#mk-card", /Works until/);
    await press(p, "End key");
    await texts(p, "#mk-card", /End your key now\?/);
    await press(p, "End key");
    await texts(p, "#mk-card", /Your trainer ended your key/);
    await keyLook(p, w);
  } },
  // Replacing it. A key shows once, so that one state is the card alone; Done puts the three columns back.
  keyrenewed: { key: "made", act: async (p, w) => {
    await tab(p, "ai");
    await keyLook(p, w);
    await press(p, "Get a new key");
    await texts(p, "#mk-card", /Get a new key now\?/);
    await press(p, "Get a new key");
    await texts(p, "#mk-card", /Copy your new key now/);
    await press(p, "Done");
    await texts(p, "#mk-card", /Works until/);
    await keyLook(p, w);
  } },
  // Making one from nothing.
  keymade: { key: "none", act: async (p, w) => {
    await tab(p, "ai");
    await texts(p, "#mk-card", /You don’t have a key right now/);
    await keyLook(p, w);
    await press(p, "Make a key");
    await texts(p, "#mk-card", /Copy your new key now/);
  } },
  // The tab is walked with the keyboard alone: the chart reads a day, and both key buttons are reached.
  keyboard: { act: async (p) => {
    await tab(p, "ai");
    await p.focus("#aic-box");
    await p.keyboard.press("ArrowLeft");
    await wait(p, 200);
    await texts(p, "#aic-say", /Dec 2\d/);
    const reached = await p.evaluate(async () => {
      const seen = [];
      for (const e of document.querySelectorAll("#panel-ai button, #panel-ai a, #panel-ai select, #panel-ai [tabindex='0']")) {
        if (!e.checkVisibility() || !e.getClientRects().length) continue;
        e.focus();
        if (document.activeElement === e) seen.push((e.textContent || e.id).trim().slice(0, 24));
      }
      return seen;
    });
    for (const want of ["Get a new key", "End key", "See example code", "Copy lines"]) {
      say(reached.some((x) => x.includes(want)), want + " can't be reached: " + reached.join(" | "));
    }
  } },
};

const V = [[1440, "light"], [1440, "dark"], [820, "light"], [390, "light"]];
const KEY_STATE = {
  none: { ok: true, active: false, rotations: null, lifetimeDays: 2, limits: { dayUsd: 1 } },
  made: { ok: true, active: true, expiresAt: "2026-12-25T15:00:00Z", rotations: null, lifetimeDays: 2, limits: { dayUsd: 1 } },
};
// The shared stub answers the same thing every time, so a scene that changes the key layers its own answer on top.
async function keyRoute(p, how) {
  let ended = false;
  await p.context().route((u) => /\/gateway\/key(\/|$|\?)/.test(u.pathname), async (r) => {
    const q = r.request(), head = { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: head });
    if (new URL(q.url()).pathname.endsWith("/revoke")) { ended = true; return r.fulfill({ status: 200, headers: head, body: JSON.stringify({ ok: true }) }); }
    if (q.method() === "POST") return r.fulfill({ status: 200, headers: head, body: JSON.stringify({ ok: true, key: "fdeg_made_up_for_this_walk", expiresAt: "2026-12-25T15:00:00Z" }) });
    const body = ended ? { ok: true, active: false, endedByTrainer: true, rotations: null, lifetimeDays: 2, limits: { dayUsd: 1 } } : KEY_STATE[how] || KEY_STATE.made;
    return r.fulfill({ status: 200, headers: head, body: JSON.stringify(body) });
  });
  await p.reload();
  await wait(p, 1300);
}

let bad = 0;
const lines = [];
async function run([name, scene], [w, theme]) {
  const p = await open(port, w, theme, scene.mode || "full", w < 500 ? 844 : 900);
  const why = [];
  try {
    if (scene.key) await keyRoute(p, scene.key);
    await scene.act(p, w);
  } catch (e) { why.push(e.message.split("\n")[0]); }
  // A click scrolls its target into view, and a full-page shot would then paint the sticky header mid-page.
  await p.evaluate(() => scrollTo(0, 0));
  await wait(p, 250);
  await p.mouse.move(0, 0);
  await p.screenshot({ path: path.join(out, [name, w, theme].join("-") + ".png"), fullPage: true }).catch(() => {});
  if (p.errs.length) why.push("page errors " + p.errs.join("; "));
  if (p.dialogs.length) why.push("browser box " + p.dialogs.join("; "));
  if (why.length) bad += 1;
  lines.push((why.length ? "FAIL " : "ok   ") + [name, w, theme].join(" ") + (why.length ? " | " + why.join(" | ") : ""));
  await p.context().close();
}

// The Model key page is not the desk, so it must come out byte for byte the same as before.
async function keyPage() {
  const p = await open(port, 1440, "light");
  await p.goto(`http://127.0.0.1:${port}/next/model-key.html`);
  await wait(p, 1500);
  await p.mouse.move(0, 0);
  const shot = path.join(out, (process.env.TAG || "now") + "-model-key-1440-light.png");
  await p.screenshot({ path: shot, fullPage: true });
  lines.push((p.errs.length ? "FAIL " : "ok   ") + "model-key page " + (process.env.TAG || "now") + (p.errs.length ? " | " + p.errs.join("; ") : ""));
  if (p.errs.length) bad += 1;
  await p.context().close();
}

const queue = [];
for (const entry of Object.entries(S)) for (const v of V) if (chosen(only, [entry[0], ...v].join("-"))) queue.push([entry, v]);
if (chosen(only, "model-key-page")) queue.push(null);
const total = queue.length, t0 = Date.now();
await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => {
  while (queue.length) {
    const job = queue.shift();
    if (job === null) { await keyPage().catch((e) => { bad += 1; lines.push("FAIL model-key page " + e.message.split("\n")[0]); }); continue; }
    await run(...job).catch((e) => { bad += 1; lines.push("FAIL " + job[0][0] + " " + job[1].join(" ") + " " + e.message.split("\n")[0]); });
  }
}));
lines.sort();
console.log(lines.join("\n"));
console.log("failed", bad, "of", total, "in", Math.round((Date.now() - t0) / 1000) + "s");
await b.close();
server.close();

// The Model key page is the one surface that must not move: both shots are kept, and their digests go in the record.
const digest = (name) => {
  const file = path.join(out, name);
  return fs.existsSync(file) ? crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 16) : null;
};
if (!only) {
  const before = digest("before-model-key-1440-light.png"), now = digest("now-model-key-1440-light.png");
  fs.writeFileSync(path.join(here, "run.json"), JSON.stringify({
    ok: bad === 0,
    walk: "docs/pilot/proof/pr-desk-usage/walk.mjs",
    page: "next/trainer.html, Usage tab",
    service: "stubbed in the browser; the only host answered is the program's own, and every answer is made up",
    viewports: V.map((v) => v.join(" ")),
    scenes: lines,
    failed: bad,
    of: total,
    modelKeyPage: before && now ? { before, now, same: before === now } : null,
    evidence: "docs/pilot/proof/pr-desk-usage/p",
  }, null, 2) + "\n");
}
process.exit(bad ? 1 : 0);
