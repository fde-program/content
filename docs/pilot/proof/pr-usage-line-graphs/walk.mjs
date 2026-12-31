// The desk's Usage tab as cost: two line graphs with the limit marked, and a dollar amount to raise one (r62).
// Nothing leaves this machine: the only host answered is the program's own, and every answer is made up here.
//   . <screens>/env.sh; FIXTURES=<screens>/desk-fixtures.mjs node docs/pilot/proof/pr-usage-line-graphs/walk.mjs [filter]
import { files, chosen } from "../serve.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const here = import.meta.dirname;
const root = path.resolve(process.env.ROOT || path.join(here, "../../../.."));
const out = path.join(here, process.env.OUT || "p");
const only = process.argv[2] || "";
fs.mkdirSync(out, { recursive: true });
const { browser: b, open, tab, answer } = await import(process.env.FIXTURES || "../desk-fixtures.mjs");

const T = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", json: "application/json", mjs: "text/javascript" };
const server = http.createServer(files(root, T)).listen(0, "127.0.0.1");
await new Promise((r) => server.on("listening", r));
const port = server.address().port;

const say = (ok, why) => { if (!ok) throw new Error(why); };
const wait = (p, ms = 350) => p.waitForTimeout(ms);
const words = (p, q) => p.locator(q).first().innerText().catch(() => "");
const texts = async (p, q, re, want = true) => {
  const t = (await words(p, q)).replace(/\s+/g, " ").trim();
  say(re.test(t) === want, q + (want ? " never says " : " says ") + re + ", it says: " + t.slice(0, 240));
};
const all = (p, q) => p.locator(q).allInnerTexts().then((xs) => xs.map((t) => t.replace(/\s+/g, " ").trim()));
// SVG text has no innerText, so the marks and the end labels are read as text content.
const marks = (p, q) => p.locator(q).allTextContents().then((xs) => xs.map((t) => t.replace(/\s+/g, " ").trim()));
const mark = async (p, q, re, want = true) => {
  const t = (await marks(p, q))[0] || "";
  say(re.test(t) === want, q + (want ? " never says " : " says ") + re + ", it says: " + t.slice(0, 120));
};
const pick = async (p, slug) => { await p.selectOption("#dk-tools select", slug); await wait(p, 700); };
const span = async (p, word) => { await p.click(`#ai-top [data-cost-span="${word}"]`); await wait(p, 700); };
const press = async (p, name, within = "#ai-card") => { await p.locator(within).getByRole("button", { name, exact: true }).locator("visible=true").first().click({ timeout: 8000 }); await wait(p, 700); };
const setLimit = async (p) => { await p.locator("#ai-card [data-ai-limit]").first().click({ timeout: 8000 }); await wait(p, 500); };
const fill = async (p, k, v) => { await p.fill(`[data-us-lim="${k}"]`, v); await wait(p, 200); };

/* What the drawing asks of the layout: the two graphs side by side where there is room and stacked where there
   isn't, nothing running off the side, nothing cut off, and no id used twice. */
const BOXES = () => {
  const seen = (e) => e.checkVisibility() && e.getClientRects().length;
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width) }; };
  return {
    cards: [...document.querySelectorAll("#ai-chart .mk-two > *")].filter(seen).map(box),
    lines: [...document.querySelectorAll("#ai-chart svg .ln")].length,
    sideways: Math.max(document.documentElement.scrollWidth - innerWidth, 0),
    wide: [...document.querySelectorAll("#panel-ai *, #dk-learner *")].filter((e) => seen(e) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.matches("input, thead") && !e.closest(".vh") && /hidden|clip|auto|scroll/.test(getComputedStyle(e).overflowX)).map((e) => e.id || e.className).slice(0, 4),
    ids: [...document.querySelectorAll("[id]")].map((e) => e.id).filter((x, i, a) => a.indexOf(x) !== i),
  };
};
async function look(p, w, want = 2) {
  const r = await p.evaluate(BOXES);
  say(!r.sideways, "the page runs " + r.sideways + "px off the side");
  say(!r.wide.length, "cut off sideways: " + r.wide.join(", "));
  say(!r.ids.length, "the same id twice: " + r.ids.join(", "));
  if (!want) return r;
  say(r.cards.length === want, want + " graphs expected, " + r.cards.length + " drawn");
  const lefts = new Set(r.cards.map((x) => x.l)), rows = new Set(r.cards.map((x) => x.t));
  if (w >= 900) say(lefts.size === r.cards.length && rows.size === 1, "at " + w + " the graphs are not side by side: " + JSON.stringify(r.cards));
  else say(lefts.size === 1 && rows.size === r.cards.length, "at " + w + " the graphs do not stack: " + JSON.stringify(r.cards));
  return r;
}

/* The service change this screen waits for. `record` adds the route that keeps full days; `limits` adds a dollar
   limit per budget that an owner may raise. Neither exists in the live service, so each is layered here. */
// The numbers are made up per route and do not add up across them, so what the walk checks is the shape and the words.
const DAYS = () => {
  const d = [];
  for (let i = 1; i <= 23; i++) {
    const row = { date: `2026-12-${String(i).padStart(2, "0")}`, platform: { usd: +(1 + (i % 5) * 0.4).toFixed(2), n: 40 + i }, apps: { usd: +(0.3 + (i % 3) * 0.2).toFixed(2), n: 12 + i } };
    // A day the service could not finish: its own kind is missing, so the line keeps a gap there rather than a zero.
    if (i === 19) { row.partial = true; row.apps = null; }
    d.push(row);
  }
  return d;
};
const HISTORY = () => ({ ok: true, from: "2026-12-17", to: "2026-12-23", since: "2026-12-01", days: DAYS(), site: DAYS().map((x) => ({ ...x, platform: { usd: +(x.platform.usd + 1.5).toFixed(2), n: x.platform.n * 2 } })), limits: { day: { platform: 1, apps: 4 }, month: { platform: 200, apps: 500 } } });
const head = { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const LIM = () => ({ platform: { usd: 1, base: 1, allowance: 0, for: null }, apps: { usd: 4, base: 4, for: null } });

async function service(p, { record = false, limits = false, lose = false, owner = true } = {}) {
  const mine = LIM();
  p.posts = 0;
  /* The panel's own read carries the same limits and the same pause the meter does, so the panel and the table
     offer the same thing for the same learner. */
  await p.context().route((u) => u.pathname === "/trainer/learner/progress", async (r) => {
    const u = new URL(r.request().url());
    const [status, d] = answer(u.pathname + u.search, "GET", p.mode);
    if (limits) {
      const [, b2] = answer("/trainer/burn", "GET", p.mode);
      const row = (b2.learners || []).find((l) => l.id === u.searchParams.get("id"));
      d.ai = { ...d.ai, paused: row && row.paused ? { ...row.paused, reason: "daily_cap" } : null };
    }
    return r.fulfill({ status, headers: head, body: JSON.stringify(d) });
  });
  await p.context().route((u) => /\/trainer\/burn/.test(u.pathname), async (r) => {
    const q = r.request(), u = new URL(q.url());
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: head });
    if (u.pathname === "/trainer/burn/history") {
      // Today's service has no such route at all, so it answers 404 and the page falls back to the trend.
      if (!record) return r.fulfill({ status: 404, headers: head, body: JSON.stringify({ ok: false }) });
      return r.fulfill({ status: 200, headers: head, body: JSON.stringify(owner ? HISTORY() : { ...HISTORY(), site: undefined }) });
    }
    if (u.pathname === "/trainer/burn/limit") {
      const body = JSON.parse(q.postData() || "{}");
      p.posts += 1;
      for (const k of ["platform", "apps"]) {
        if (body[k] === undefined) continue;
        const bound = k === "platform" ? 10 : 5;
        if (body[k] > bound) return r.fulfill({ status: 400, headers: head, body: JSON.stringify({ ok: false, error: "above_site_limit", max: bound }) });
        if (body[k] !== null && !owner && body[k] > mine[k].base) return r.fulfill({ status: 403, headers: head, body: JSON.stringify({ ok: false, error: "owner_only_raise", base: mine[k].base }) });
        const set = body[k] === null ? mine[k].base : body[k];
        mine[k] = { ...mine[k], usd: set + (mine[k].allowance || 0), for: body[k] === null ? null : body["for"] };
      }
      if (lose) return r.abort();
      return r.fulfill({ status: 200, headers: head, body: JSON.stringify({ ok: true, limit: mine.platform.usd, limits: mine, stopped: { platform: false, apps: false } }) });
    }
    if (u.pathname !== "/trainer/burn") return r.fallback();
    const [status, d] = answer(u.pathname + u.search, "GET", p.mode);
    if (limits) { d.canRaise = owner; (d.learners || []).forEach((l) => { l.limits = mine; if (l.paused) l.paused = { ...l.paused, reason: "daily_cap" }; }); }
    if (d.site && owner) d.site.kinds = { platform: { usd: d.site.usd, n: d.site.n, limit: 10 }, apps: { usd: (d.site.byFeature || {})["learner-gateway"].usd, n: 0, limit: 5 } };
    if (!owner) d.site = null;
    return r.fulfill({ status, headers: head, body: JSON.stringify(d) });
  });
  await p.reload();
  await wait(p, 1400);
}

const CAPS = ["Whole site: $2.31 of $10.", "Whole site: $0.62 of $5. Trainers’ own keys: $0.08 of $5, their own budget."];
const NO_REC = /Full weeks and months aren’t saved yet, so only the daily view has numbers\./;

const S = {
  /* Daily, on today's service: the bar, the two graphs with their own totals, the whole site as the owner's
     caption, the limit marked, and the table of learners under it. */
  day: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, {});
    await tab(p, "ai");
    await texts(p, "#ai-top", /^Wednesday, Dec 23 \d+ paused now\s*\d+ near their daily limit Daily Weekly Monthly$/);
    say((await all(p, "#ai-chart .mk-two h3")).join("|") === "Platform|Their apps", "the two graphs are not Platform and Their apps");
    await texts(p, "#aic-platform-h ~ .mk-src", /^The site’s own AI, on the Anthropic key$/);
    say((await all(p, "#ai-chart .mk-cap")).join("|") === CAPS.join("|"), "the site captions read: " + (await all(p, "#ai-chart .mk-cap")).join(" | "));
    await mark(p, "#ai-chart .limt", /^Limit \$10 a day$/, true);  // a cohort's own line is read against the whole site's daily limit
    await texts(p, "#ai-card", /Learner Platform Their apps Status/);
    await look(p, w);
  } },
  // Weekly and Monthly without the record say so plainly, and never draw a made-up line.
  week: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, {});
    await tab(p, "ai");
    await span(p, "week");
    await texts(p, "#aic-h", /^Week of Dec 21$/);
    await texts(p, "#aic-draw", NO_REC);
    await look(p, w, 0);
    say(!(await p.locator("#ai-chart svg").count()), "a week with no numbers still drew a graph");
  } },
  month: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, {});
    await tab(p, "ai");
    await span(p, "month");
    await texts(p, "#aic-h", /^December$/);
    await texts(p, "#aic-draw", NO_REC);
    await look(p, w, 0);
  } },
  // With the record: the cohort in its own colour, the whole site in gray, and both named at their ends.
  recordday: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true });
    await tab(p, "ai");
    await mark(p, "#ai-chart .limt", /^Limit \$10 a day$/);
    // The record's day limits are a learner's default, so a cohort's line is read against the whole site's instead.
    say((await marks(p, "#ai-chart .limt")).join("|") === "Limit $10 a day|Limit $5 a day", "the marks read: " + (await marks(p, "#ai-chart .limt")).join(" | "));
    /* Dec 19's apps row is missing, so its point is not drawn: the apps line breaks into two paths there while the
       platform line, which the service did finish, stays one. */
    const split = await p.evaluate(() => [document.querySelectorAll("#aic-apps svg polyline.ln").length,
      document.querySelectorAll("#aic-platform svg polyline.ln").length]);
    say(split[0] === 4 && split[1] === 2,
      "apps drew " + split[0] + " piece(s) and platform " + split[1] + "; each apps line should break in two, each platform line stay whole");
    const names = await marks(p, "#aic-platform svg .lbl");
    say(names.sort().join("|") === "Cohort A|Whole site", "the lines are named: " + names.join(" | "));
    const r = await look(p, w);
    say(r.lines >= 2, "only " + r.lines + " lines drawn");
  } },
  // The weekly mark is a guide, because no weekly limit exists.
  recordweek: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true });
    await tab(p, "ai");
    await span(p, "week");
    await texts(p, "#aic-h", /^Week of Dec 21$/);
    await mark(p, "#ai-chart .limt", /^\$46, a week of \$200$/);
    await texts(p, "#ai-chart", /Limit \$/, false);
    await look(p, w);
  } },
  // Monthly runs up toward the month's own limit.
  recordmonth: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true });
    await tab(p, "ai");
    await span(p, "month");
    await texts(p, "#aic-h", /^December$/);
    await mark(p, "#ai-chart .limt", /^Limit \$200 a month$/);
    await look(p, w);
  } },
  // The arrows go back past today: a total names its own day, and a day before the record says so.
  recordpast: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true });
    await tab(p, "ai");
    const back = async (n) => { for (let i = 0; i < n; i++) { await p.click('#ai-top [data-cost-go="-1"]'); await wait(p, 250); } await wait(p, 500); };
    await back(1);
    await texts(p, "#ai-chart .mk-big", /^\$[\d.]+ that day$/);
    await back(22);
    await texts(p, "#aic-h", /Nov 30$/);
    await texts(p, "#ai-chart .mk-big", /^No full record for that day$/);
    say(await p.locator("#ai-chart .bone").count() === 0, "a finished read still looks like one loading");
    await look(p, w);
  } },
  // A trainer who is not the owner gets their cohort's own numbers, and nothing of the whole site.
  other: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true, owner: false });
    await tab(p, "ai");
    await texts(p, "#ai-top", /^Wednesday, Dec 23 /);
    say(!(await p.locator("#ai-chart .mk-cap").count()), "an ordinary trainer is shown the whole site");
    await texts(p, "#ai-chart", /Whole site/, false);
    // Monthly: the record's own month limits are the site's, so an ordinary trainer still sees the mark.
    await span(p, "month");
    const m = await marks(p, "#ai-chart .limt");
    say(m.join("|") === "Limit $200 a month|Limit $500 a month", "an ordinary trainer's monthly marks read: " + m.join(" | "));
    await span(p, "day");
    say(!(await p.locator("#ai-chart .limt").count()), "a daily mark was drawn with no source for it");
    await look(p, w);
  } },
  /* A learner opened from the Roster, with the Usage tab never visited: the panel still asks per budget, because it
     reads the meter itself rather than falling back to today's single amount. */
  panelcold: { act: async (p, w) => {
    await service(p, { record: true, limits: true });
    await p.locator("#tr-desk [data-open]").locator("visible=true").first().click();
    await wait(p, 900);
    await p.click("#dk-tb-practice");
    await wait(p, 1200);
    await p.locator("#dk-ai .row-acts button").last().click();
    await wait(p, 500);
    const fields = await p.locator("#dk-ai [data-us-lim]").count();
    say(fields === 2, "the panel asked with " + fields + " field(s), not one per budget");
    // One card, one day: what the question says was used agrees with the card it sits in.
    const used = (await all(p, '#dk-ai [data-us-note="platform"]'))[0].match(/\$[\d.]+/)[0];
    const card = (await all(p, "#dk-ai .ai-c .meter"))[0].match(/\$[\d.]+/)[0];
    say(used === card, "the question says " + used + " used today beside a card that says " + card);
    await look(p, w, 0);
  } },
  // Raising a limit: a dollar field per budget, and how long it lasts.
  raise: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true, limits: true });
    await tab(p, "ai");
    await setLimit(p);
    await texts(p, "#us-q", /’s daily limits$/);
    say((await all(p, ".us-ask label")).join("|") === "Platform|Their apps", "a field per budget is missing");
    await texts(p, ".us-ask", /Today only Until I change it/);
    await texts(p, ".us-ask", /Back to \$1\.00 and \$4\.00 at midnight Eastern/);
    await fill(p, "platform", "2.50");
    await texts(p, '[data-us-note="platform"]', /left at this limit$/);
    await look(p, w, 0);
  } },
  raisesaved: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true, limits: true });
    await tab(p, "ai");
    await setLimit(p);
    await fill(p, "platform", "2.50");
    await press(p, "Save");
    await texts(p, "#ai-card", /Saved\. .* limits read \$2\.50 for Platform and \$4 for Their apps today only\./);
    await look(p, w);
  } },
  raisechanged: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true, limits: true });
    await tab(p, "ai");
    await setLimit(p);
    await press(p, "Until I change it", ".us-ask");
    await texts(p, "[data-us-back]", /^Until someone changes it again$/);
    await fill(p, "platform", "3");
    await press(p, "Save");
    await texts(p, "#ai-card", /limits read \$3 for Platform and \$4 for Their apps until someone changes them\./);
    await look(p, w);
  } },
  raiseover: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true, limits: true });
    await tab(p, "ai");
    await setLimit(p);
    await fill(p, "platform", "12");
    await press(p, "Save");
    await texts(p, "#ai-card", /more than the whole site allows in a day, which is \$10\. Nothing changed\./);
    await look(p, w);
  } },
  // A reply that never arrives: the page asks the service again rather than sending twice.
  raiselost: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true, limits: true, lose: true });
    await tab(p, "ai");
    await setLimit(p);
    await fill(p, "platform", "2.50");
    await press(p, "Save");
    await texts(p, "#ai-card .us-said", /^This couldn’t be confirmed at first\. Platform reads \$2\.50 and Their apps \$4 now, today only\.$/);
    say(p.posts === 1, "the amount reached the service " + p.posts + " times");
    await look(p, w);
  } },
  // A learner at their limit is offered Raise limit in place of Unpause.
  raiseopener: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true, limits: true });
    await tab(p, "ai");
    const names = await all(p, "#ai-card .us-acts button");
    say(names.some((x) => x === "Raise limit"), "no Raise limit on the paused row: " + names.join(" | "));
    await look(p, w);
  } },
  // The learner panel draws the same two graphs, against their own limit.
  panel: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true });
    await tab(p, "ai");
    await tab(p, "reports");
    await p.locator("#tr-desk [data-open]").locator("visible=true").first().click();
    await wait(p, 600);
    await p.click("#dk-tb-practice");
    await wait(p, 900);
    say((await all(p, "#dk-ai .row-acts button")).length > 0, "the panel lost its own buttons");
    say((await all(p, "#dk-cost .mk-two h3")).join("|") === "Platform|Their apps", "the panel's two graphs are missing");
    await mark(p, "#dk-cost .limt", /^Their limit, \$1 a day$/);
    await texts(p, "#dk-cost", /Whole site/, false);
    await look(p, w, 0);
  } },
  // A learner paused at their limit: the panel offers Raise limit there too, in place of Unpause.
  panelraise: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, { record: true, limits: true });
    await tab(p, "ai");
    const row = p.locator("#ai-card tbody").filter({ hasText: "Paused at limit" }).first();
    await row.locator("[data-open]").first().click();
    await wait(p, 700);
    await p.click("#dk-tb-practice");
    await wait(p, 900);
    const acts = await all(p, "#dk-ai .row-acts button");
    say(acts.join("|") === "Raise limit", "the panel offers: " + acts.join(" | "));
    await look(p, w, 0);
  } },
  // An empty cohort says so under its own name; the bar and the pick stay.
  empty: { act: async (p, w) => {
    await tab(p, "ai");
    await service(p, {});
    await tab(p, "ai");
    await pick(p, "C-B");
    await texts(p, "#ai-top", /^Wednesday, Dec 23 0 paused now\s*0 near their daily limit Daily Weekly Monthly$/);
    await texts(p, "#aic-note", /^No AI use in Cohort B yet\. Its cost and table show here after the first learner uses it\.$/);
    await look(p, w, 0);
  } },
  // A read that failed keeps its own words, with no zeros.
  failed: { mode: "error", act: async (p, w) => {
    await tab(p, "ai");
    await texts(p, "#aic-note", /AI use can’t be read right now\. ?Try again/);
    await texts(p, "#ai-chart", /\$0\.00/, false);
    await look(p, w, 0);
  } },
  // A read still on its way shows bones, never a zero.
  loading: { mode: "loading", act: async (p, w) => {
    await tab(p, "ai");
    say(await p.locator("#ai-top .bone").locator("visible=true").count(), "no bones on the bar");
    await texts(p, "#ai-top", /\$0\.00/, false);
    await look(p, w, 0);
  } },
  // The tab is walked with the keyboard alone: each graph reads a point aloud, and every control is reached.
  keyboard: { act: async (p) => {
    await tab(p, "ai");
    await service(p, { record: true });
    await tab(p, "ai");
    await p.focus("#aic-platform");
    await p.keyboard.press("ArrowRight");
    await wait(p, 250);
    await texts(p, "#aic-platform ~ .ai-say", /^Platform, \w+\. Cohort A, \$\d.*Whole site, \$\d/);
    const reached = await p.evaluate(async () => {
      const seen = [];
      for (const e of document.querySelectorAll("#panel-ai button, #panel-ai a, #panel-ai select, #panel-ai [tabindex='0']")) {
        if (!e.checkVisibility() || !e.getClientRects().length) continue;
        e.focus();
        if (document.activeElement === e) seen.push((e.textContent || e.id).trim().slice(0, 24));
      }
      return seen;
    });
    for (const want of ["Weekly", "Monthly", "Show requests instead", "Set limit"]) {
      say(reached.some((x) => x.includes(want)), want + " can't be reached: " + reached.join(" | "));
    }
  } },
};

const V = [[1440, "light"], [1440, "dark"], [390, "light"]];
const EVIDENCE = "docs/pilot/proof/pr-usage-line-graphs/shots (a few of them, compressed; the walk writes every shot to p/, which is not committed)";

let bad = 0;
const lines = [];
async function run([name, scene], [w, theme]) {
  const p = await open(port, w, theme, scene.mode || "full", w < 500 ? 900 : 1000);
  const why = [];
  try { await scene.act(p, w); } catch (e) { why.push(e.message.split("\n")[0]); }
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

const queue = [];
for (const entry of Object.entries(S)) for (const v of V) if (chosen(only, [entry[0], ...v].join("-"))) queue.push([entry, v]);
const total = queue.length, t0 = Date.now();
await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => {
  while (queue.length) {
    const job = queue.shift();
    await run(...job).catch((e) => { bad += 1; lines.push("FAIL " + job[0][0] + " " + job[1].join(" ") + " " + e.message.split("\n")[0]); });
  }
}));
lines.sort();
console.log(lines.join("\n"));
console.log("failed", bad, "of", total, "in", Math.round((Date.now() - t0) / 1000) + "s");
await b.close();
server.close();

if (!only) {
  fs.writeFileSync(path.join(here, "run.json"), JSON.stringify({
    ok: bad === 0,
    walk: "docs/pilot/proof/pr-usage-line-graphs/walk.mjs",
    page: "next/trainer.html, Usage tab, and the learner panel's Practice and AI tab",
    service: "stubbed in the browser; the only host answered is the program's own, and every answer is made up",
    viewports: V.map((v) => v.join(" ")),
    scenes: lines,
    failed: bad,
    of: total,
    evidence: EVIDENCE,
  }, null, 2) + "\n");
}
process.exit(bad ? 1 : 0);
