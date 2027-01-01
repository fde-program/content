// The weekly survey and the persona practice are gone, on the pages as served: Home's footer, the client page
// signed out, Week 1 Day 5, the search palette, and the four addresses people may have bookmarked. A made-up
// survey answer and persona record are put in the browser first and read back at the end, so the walk shows
// nothing touches them. Every request to anywhere but this machine is answered here, so nothing leaves it.
//   CHROME_PATH=<a Chromium> ROOT=<checkout> node walk.mjs [only]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import { files, chosen } from "../serve.mjs";

const here = import.meta.dirname;
const root = path.resolve(process.env.ROOT || path.join(here, "../../../.."));
const out = here + "/";
const only = process.argv[2] || "";
const T = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", json: "application/json", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const s = http.createServer(files(root, T)).listen(0, "127.0.0.1");
await new Promise((r) => s.on("listening", r));
const base = "http://127.0.0.1:" + s.address().port + "/";
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });

// what an earlier visit left in this browser: one made-up survey answer per storage shape, and one persona record
const SEED = {
  "fde_surveys": JSON.stringify({ "survey-w01-sampleid": { id: "survey-w01-sampleid", type: "survey", trainee: "sampleid", week: "01", hours: "31", pace: "About right", quota: "Never", stuck: "chunking", feedback: "", ts: "2026-12-12T18:00:00.000Z" } }),
  "fde-d:pr-survey-w01": JSON.stringify({ min0: "45", diff0: "3", conf0: "4", hours: "31", pace: "About right", _submitted: "2026-12-12T18:00:00.000Z" }),
  "fde_local_synthetic_persona_v2:local-sample": JSON.stringify({ project: "juniper-vale", chat: [{ from: "learner", text: "What is in scope?" }] }),
};

const rows = [];
let bad = 0;
const check = (name, ok, note = "") => { if (!ok) bad++; rows.push({ name, ok: !!ok, note: String(note) }); };

const TOKEN = Buffer.from(JSON.stringify({ sub: "lg_sample", role: "learner", exp: Date.now() + 9e10 })).toString("base64url") + ".sig";

async function open(w, theme, signedIn) {
  const c = await b.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, colorScheme: theme, timezoneId: "America/New_York", locale: "en-US", hasTouch: w < 500, isMobile: w < 500 });
  const E = [], away = [];
  const p = await c.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => E.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|WebGL/.test(m.text())) E.push("console: " + m.text()); });
  await c.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "127.0.0.1" || u.protocol === "blob:") return r.continue();
    away.push(u.pathname);                                   // answered here, never sent: the list is read back below
    return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify({ ok: true }) }).catch(() => {});
  });
  await c.addInitScript((d) => { for (const k in d) if (localStorage.getItem(k) === null) localStorage.setItem(k, d[k]); }, SEED);
  if (signedIn) await c.addInitScript(([i, t]) => { localStorage.setItem("fde_identity", i); localStorage.setItem("fde_session", t); },
    [JSON.stringify({ code: "SAMPLE", name: "Avery Example", role: "learner" }), TOKEN]);
  return { c, p, E, away };
}

const text = (p) => p.evaluate(() => document.body.innerText);
const hrefs = (p) => p.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")));
const settle = async (p) => { await p.waitForLoadState("domcontentloaded"); await p.waitForTimeout(600); };

async function run(w, theme) {
  const at = `${w} ${theme}`;
  const { c, p, E, away } = await open(w, theme, true);

  // 1. Home: the footer no longer carries the weekly feedback link
  await p.goto(base + "next/index.html?tour=off");
  await settle(p);
  check(`${at}: Home's footer has no Weekly feedback link`, !(await hrefs(p)).some((h) => /survey\.html/.test(h || "")) && !/Weekly feedback/.test(await text(p)));
  check(`${at}: Home names neither dropped page`, !/Weekly survey|Persona communications/i.test(await p.content()));
  if (theme === "light") await p.screenshot({ path: `${out}home-${w}-${theme}.png` });

  // 2. the search palette finds neither page
  await p.evaluate(() => document.querySelectorAll("dialog[open], .login-overlay").forEach((d) => d.remove()));
  await p.locator("[data-palette-open]").first().click();
  await p.waitForSelector("#pal-input", { state: "visible" });
  for (const q of ["survey", "persona"]) {
    await p.fill("#pal-input", q);
    await p.waitForTimeout(250);
    const opts = await p.locator(".pal-opt").allInnerTexts();
    check(`${at}: the palette offers nothing for "${q}"`, !opts.some((o) => /survey|persona communications/i.test(o)), opts.join(" | ").slice(0, 120));
  }
  if (theme === "light" && w === 1440) await p.screenshot({ path: `${out}palette-${w}-${theme}.png` });
  await p.keyboard.press("Escape");

  // 3. the client page, signed out: its gate sends nobody to the persona practice
  {
    const o = await open(w, theme, false);
    await o.p.goto(base + "next/client-lead.html");
    await settle(o.p);
    check(`${at}: the client page signed out names no persona practice`, !/[Pp]ersona communications/.test(await o.p.content()));
    check(`${at}: and it asks the visitor to sign in`, /[Ss]ign in/.test(await text(o.p)));
    check(`${at}: the client page signed out has no page error`, !o.E.length, o.E.join());
    if (theme === "light" && w === 1440) await o.p.screenshot({ path: `${out}client-signed-out-${w}-${theme}.png` });
    await o.c.close();
  }

  // 4. Week 1 Day 5: the lesson keeps its words, its Next button and its progress
  await p.goto(base + "next/w01d5.html");
  await settle(p);
  const d5 = await hrefs(p);
  check(`${at}: Week 1 Day 5 links to no survey`, !d5.some((h) => /survey\.html/.test(h || "")));
  check(`${at}: its Next button is Week 2 Day 1`, d5.some((h) => /(^|\/)w02d1\.html/.test(h || "")), d5.filter((h) => /w02/.test(h || "")).join());
  check(`${at}: the Friday hand-in still names the prompt library and the readout`, /your prompt library and your readout/.test(await p.content()));
  const steps = await p.locator(".step-go, .step-dot").count();
  await p.evaluate(() => { const l = document.querySelector('a.next, a[href="w02d1.html"]'); if (l) l.scrollIntoView(); });
  await p.waitForTimeout(900);
  const prog = await p.evaluate(() => localStorage.getItem("fde-d:v1"));
  check(`${at}: reading it still records progress`, !!prog && /w01d5/.test(prog), String(prog).slice(0, 140));
  check(`${at}: its chapter strip is still there`, steps > 1, steps);
  if (theme === "light" && w === 1440) await p.screenshot({ path: `${out}w01d5-${w}-${theme}.png` });

  // 5. the four old addresses forward instead of dead-ending, keeping ?query and #hash
  const FWD = { "next/survey.html": "next/index.html", "weeks/w01/survey.html": "next/index.html",
    "next/persona-communications.html": "next/client-lead.html", "persona-communications.html": "next/client-lead.html" };
  for (const [from, to] of Object.entries(FWD)) {
    const seen = [];
    const note = (f) => { if (f === p.mainFrame()) seen.push(f.url()); };
    p.on("framenavigated", note);
    await p.goto(base + from + "?w=2#top");
    await settle(p);
    p.off("framenavigated", note);
    // the forwarder hands over the whole address; the page it lands on may then add its own ?batch and #section
    check(`${at}: ${from} hands ${to} the ?w=2#top it was given`, seen.includes(base + to + "?w=2#top"), seen.join(" "));
    check(`${at}: ${from} ends on ${to}, still carrying w=2`, p.url().startsWith(base + to) && /[?&]w=2(&|#|$)/.test(p.url()), p.url().replace(base, ""));
    check(`${at}: ${from} leaves a visitor on a real page`, (await text(p)).length > 40);
  }
  if (theme === "light" && w === 1440) await p.screenshot({ path: `${out}forwarded-${w}-${theme}.png` });

  // 6. what the browser had saved is exactly as it was
  const after = await p.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])), Object.keys(SEED));
  for (const k of Object.keys(SEED)) check(`${at}: ${k} is untouched`, after[k] === SEED[k], String(after[k]).slice(0, 80));

  check(`${at}: no page errors`, !E.length, E.join());
  check(`${at}: nothing about a survey or the persona practice was sent anywhere`,
    !away.some((u) => /track|survey|persona/i.test(u)), away.join());
  rows.push({ name: `${at}: what the pages asked the service for, all answered on this machine`, ok: true, note: [...new Set(away)].join(" ") });
  await c.close();
}

for (const [w, theme] of [[1440, "light"], [1440, "dark"], [390, "light"]]) {
  if (!chosen(only, `${w}-${theme}`)) continue;
  await run(w, theme).catch((e) => check(`${w} ${theme} ran`, false, e.message.split("\n").slice(0, 3).join(" ")));
}
fs.writeFileSync(out + "run.json", JSON.stringify({ checks: rows.length, failed: bad, rows }, null, 1) + "\n");
for (const r of rows) console.log(r.ok ? "ok  " : "FAIL", r.name, r.ok ? "" : r.note);
console.log("failed", bad, "of", rows.length);
await b.close();
s.close();
process.exit(bad ? 1 : 0);
