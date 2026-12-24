// Resuming a system design attempt, end to end: this checkout's pages in Chromium, two made-up learners signed in
// through the real card, against the program's own service on a local runtime. Claude's replies are scripted where the
// service's requests leave it, and any other address fails the run, so no paid call and no real learner is possible.
//   BACKEND=<backend checkout> PLAYWRIGHT=<playwright/index.mjs> CHROME_PATH=<chromium> node docs/pilot/proof/design-resume/e2e.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "../../../.."), BACKEND = path.resolve(process.env.BACKEND);
const backendRequire = createRequire(path.join(BACKEND, "package.json"));
const { Miniflare, Response } = backendRequire("miniflare");
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");

const QUESTION = "How many requests a second at peak?";
const CLIENT_ANSWER = "About two thousand a second at peak, from forty partners.";
const EXPLANATION = "I put the limiter at the gateway so one noisy partner can't starve the rest.";
const FOLLOW_UPS = ["Traffic grows 100 times. What breaks first?", "The counter store goes down. What happens?"];
const ANSWERS = ["The counter store. I'd split it by partner.", "Let requests through for a minute and raise an alert."];
const SUMMARY = "A clear design with a sound place for the limiter.";
const SCRIPTED_REPLIES = [
  ["design.clarify", "You are the CLIENT", CLIENT_ANSWER],
  ["design.diagram", "You review the DIAGRAM", { score: 70, worked: ["The gateway is easy to find."], missing: ["No failure path."], addToVisual: ["Mark what happens when the store is down."] }],
  ["design.judge", "TWO expert critics", {
    dims: { scoping: 72, completeness: 74, design_quality: 70, deliverability: 78 }, summary: SUMMARY,
    topStrengths: ["Asked about peak load first."], focusAreas: ["Say what happens on failure."], questionsYouShouldHaveAsked: ["Which partners matter most?"], actionableItems: ["Draw the failure path."], followups: FOLLOW_UPS,
    critics: { systems: { verdict: "Sound.", held: ["The gateway."], push: ["The store."] }, fde: { verdict: "Clear.", held: ["The why."], push: ["The client's words."] } },
    askedReview: [{ n: 1, score: 80, note: "Sets the scale." }], betterQuestions: [{ question: "Who gets told when a partner is blocked?", why: "It shapes the reply." }],
  }],
  ["design.followup", "ADAPTABILITY", { adaptability: 75, adaptabilityNote: "Found the weak part.", perFollowup: FOLLOW_UPS.map(() => ({ score: 75, worked: "Named the weak part.", improve: "Give a number.", strongAnswer: "Split the store by partner." })) }],
];

const out = { steps: [], modelCalls: {}, blocked: [], pageErrors: [] };
const step = (name, detail) => { out.steps.push({ name, ok: true, ...detail }); console.log("ok  " + name); };

let release = null, held = null; // while held, a review waits, so a page can leave in the middle of it
function holdReviews() { held = new Promise((r) => { release = () => { held = null; r(); }; }); }
async function outside(req) {
  const u = new URL(req.url);
  if (u.host !== "api.anthropic.com") { out.blocked.push(req.method + " " + u.origin + u.pathname); return new Response("{}", { status: 599 }); }
  const body = await req.text(), reply = SCRIPTED_REPLIES.find(([, marker]) => body.includes(marker));
  if (!reply) { out.blocked.push("unscripted model call"); return new Response("{}", { status: 599 }); }
  const [name, , said] = reply;
  out.modelCalls[name] = (out.modelCalls[name] || 0) + 1;
  if (held && name !== "design.clarify") await held;
  const text = typeof said === "string" ? said : JSON.stringify(said);
  return Response.json({ id: "msg", type: "message", role: "assistant", model: JSON.parse(body).model, stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 900, output_tokens: 120 } });
}

const bundle = await backendRequire("esbuild").build({ absWorkingDir: BACKEND, entryPoints: ["src/index.js"], bundle: true, write: false, format: "esm", target: "es2022", conditions: ["workerd", "worker", "browser", "import"], external: ["node:*", "cloudflare:*"] });
const mf = new Miniflare({
  // The bundle also exports plain constants, which the local runtime refuses at the entry, so pass on only its handler and meter.
  modules: [{ type: "ESModule", path: "entry.mjs", contents: 'export { default, AiMeter } from "./index.js";' }, { type: "ESModule", path: "index.js", contents: bundle.outputFiles[0].text }],
  compatibilityDate: "2026-06-01", compatibilityFlags: ["nodejs_compat"],
  kvNamespaces: ["FDE_KV"], d1Databases: { CW_DB: "e2e" }, durableObjects: { AI_METER: { className: "AiMeter", useSQLite: true } },
  bindings: { SESSION_SECRET: "synthetic", ANTHROPIC_API_KEY: "scripted" },
  outboundService: outside,
});
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const site = http.createServer(async (req, res) => {
  const f = path.join(ROOT, path.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
  try { const b = await readFile(f); res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(b); } catch { res.writeHead(404); res.end(); }
});

let browser;
try {
  const kv = await mf.getKVNamespace("FDE_KV");
  await new Promise((r) => site.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${site.address().port}/`;
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  await kv.put("cohort:C1", JSON.stringify({ slug: "C1", label: "Cohort 1", start: today, holidays: [] }));
  const LEARNERS = {
    desktop: { id: "a".repeat(32), code: "SYNTHETIC-AVERY", name: "Avery Synthetic" },
    phone: { id: "b".repeat(32), code: "SYNTHETIC-BLAKE", name: "Blake Synthetic" },
  };
  for (const { id, code, name } of Object.values(LEARNERS)) await kv.put("login:" + createHash("sha256").update(code).digest("hex"), JSON.stringify({ id, name, role: "learner", cohort: "C1" }));

  async function signedInBrowser(size, learner, sent) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2, isMobile: size.phone, hasTouch: size.phone, reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/New_York", locale: "en-US" });
    await context.route((u) => !u.href.startsWith(base) && u.protocol !== "blob:" && u.protocol !== "data:", async (r) => {
      const q = r.request(), u = new URL(q.url());
      if (!u.host.endsWith("workers.dev")) { out.blocked.push(q.method() + " " + u.origin + u.pathname); return r.abort(); }
      if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
      sent.push(u.pathname);
      const a = await mf.dispatchFetch("https://worker.test" + u.pathname + u.search, { method: q.method(), headers: q.headers(), body: q.postData() || undefined });
      return r.fulfill({ status: a.status, headers: { ...cors, "content-type": a.headers.get("content-type") || "application/json" }, body: await a.text() }).catch(() => {}); // the page may have left
    });
    context.setDefaultTimeout(15000);
    const page = await openTab(context);
    await page.goto(base + "next/ai-interview.html");
    await page.getByLabel("Access code").fill(learner.code);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    return { context, page };
  }
  async function openTab(context) {
    const page = await context.newPage();
    page.on("pageerror", (e) => out.pageErrors.push(e.message));
    page.on("dialog", (d) => d.accept());
    return page;
  }

  async function journey(name, size) {
    const learner = LEARNERS[name], sent = [];
    const shot = async (page, what) => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name} ${what}: no sideways scroll`);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(HERE, `${name}-${what}.png`) });
    };
    const attempt = async () => { const id = await kv.get("dsopen:" + learner.id); return id ? kv.get("ds:" + id, "json") : null; };
    const drawingCanvas = (page) => page.locator("#sd-canvas canvas").last();
    const card = (page) => page.locator('[data-screen="arena"] .sd-paused');
    const practicePage = async (page) => { const answered = page.waitForResponse((r) => r.url().endsWith("/design/resume") && r.request().method() === "POST"); await page.goto(base + "next/ai-interview.html"); await answered; };
    const weekPage = async (page) => {
      const answered = page.waitForResponse((r) => r.url().endsWith("/design/resume") && r.request().method() === "POST");
      await page.goto(base + "next/system-design.html#step-week");
      await answered;
      return page.locator("#sd-w1");
    };

    let { context, page } = await signedInBrowser(size, learner, sent);
    await page.getByRole("checkbox", { name: "I've read this." }).check(); // the privacy notice, on a learner's first visit
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await practicePage(page);
    assert.equal(await card(page).count(), 0);
    await shot(page, "1-no-attempt");
    let week = await weekPage(page);
    assert.equal(await week.locator("[data-sd-start]").innerText(), "Start the challenge");
    assert.equal(await week.locator(".rd-act .rd-note").innerText(), "1 attempt left today, scored in the AI interview");
    step(`${name}: a learner with no attempt sees no card, and the week's button still says Start`);

    await week.locator("[data-sd-start]").click();
    await page.getByRole("button", { name: "Start, about 20 min" }).first().click();
    await page.getByLabel("Question for the client").fill(QUESTION);
    await page.locator("#iv-clar").getByRole("button", { name: "Ask", exact: true }).click();
    await page.locator("#iv-clog").getByText(CLIENT_ANSWER).waitFor();
    const canvas = drawingCanvas(page);
    await canvas.waitFor();
    await canvas.scrollIntoViewIfNeeded();
    await page.locator('#sd-canvas [data-testid="toolbar-rectangle"]').click({ force: true });
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(5000); // time on the design clock, to check it is kept
    await page.getByRole("button", { name: "Save and leave for now" }).click();
    await card(page).waitFor();
    const left = await attempt(), drawn = JSON.parse(left.lastScene).elements.map((e) => e.id);
    assert.equal(drawn.length, 1);
    step(`${name}: "Save and leave for now" shows the paused card at once, with the question and the drawing saved`);

    // Two hours pass: only this made-up attempt's times move back.
    const TWO_HOURS = 2 * 3600e3;
    await kv.put("ds:" + left.sessionId, JSON.stringify({ ...left, startedAt: left.startedAt - TWO_HOURS, lastSeenAt: left.lastSeenAt - TWO_HOURS }));
    if (!size.phone) { await context.close(); ({ context, page } = await signedInBrowser(size, learner, sent)); await card(page).waitFor(); } else await practicePage(page);
    assert.match(await card(page).innerText(), /Your system design attempt is paused[\s\S]*, at scope and design\. Saved 2 hours ago, with \d+ of 20 design minutes used.*The clock stopped when you left\.[\s\S]*Continue where you left off/);
    await shot(page, "2-paused-card");
    week = await weekPage(page);
    await week.getByText("Continue your attempt").waitFor();
    assert.equal(await week.locator(".rd-act .rd-note").innerText(), "Paused. Your place and the clock are saved.");
    await week.locator("[data-sd-start]").scrollIntoViewIfNeeded();
    await shot(page, "3-week-button");
    step(`${name}: two hours later${size.phone ? "" : ", in another browser"}, the card and the week's button both offer to continue`);

    await week.locator("[data-sd-start]").click();
    await page.locator("#iv-clog").getByText(CLIENT_ANSWER).waitFor();
    assert.deepEqual(await page.locator("#iv-clog li").allInnerTexts(), [QUESTION, CLIENT_ANSWER]);
    const clock = await page.locator("#iv-elapsed").innerText();
    const shown = Number(clock.match(/^Design budget: 0:(\d\d) of 20:00$/)[1]), used = left.activeMs / 1000;
    assert.ok(used >= 5 && shown >= Math.floor(used) && shown < used + 10, `clock shows ${shown}s, saved ${used}s`);
    await drawingCanvas(page).waitFor();
    await shot(page, "4-design-continued");
    await page.getByRole("button", { name: "Done, explain and submit" }).click();
    await page.getByRole("heading", { name: "Explain your design" }).waitFor();
    await page.getByAltText("Your diagram, as you left it").waitFor();
    const back = await attempt();
    assert.deepEqual([back.sessionId, JSON.parse(back.lastScene).elements.map((e) => e.id), back.resumes, Math.round(back.awayMs / 3600e3)], [left.sessionId, drawn, 1, 2]);
    step(`${name}: Continue opens the same attempt in the design step, with the chat and drawing back and the two hours off the clock`, { clock, savedSeconds: Math.round(used) });

    await page.getByRole("button", { name: "Type instead" }).click();
    await page.getByLabel(/Your answer/).fill(EXPLANATION);
    await page.close({ runBeforeUnload: false });
    page = await openTab(context);
    await practicePage(page);
    assert.match(await card(page).innerText(), /, at explain your design\./);
    await card(page).getByRole("button", { name: "Continue where you left off" }).click();
    await page.getByRole("heading", { name: "Explain your design" }).waitFor();
    assert.equal(await page.getByLabel(/Your answer/).inputValue(), EXPLANATION);
    await page.getByAltText("Your diagram, as you left it").waitFor();
    await shot(page, "5-explain-continued");
    step(`${name}: a tab closed while explaining comes back to the explain step with the typed words and the diagram`);

    holdReviews();
    await page.getByRole("button", { name: "Submit design for review" }).click();
    await page.getByRole("heading", { name: "Two experts are reviewing your design" }).waitFor();
    while (!out.modelCalls["design.judge"] || out.modelCalls["design.judge"] < Object.keys(LEARNERS).indexOf(name) + 1) await page.waitForTimeout(50);
    await page.reload();
    await page.getByRole("heading", { name: "Two experts are reviewing your design" }).waitFor();
    release();
    await page.getByText("Follow-up 1 of 2").waitFor();
    step(`${name}: a reload during the review goes straight back to the wait, then on to the follow-ups`);

    await page.getByRole("button", { name: "Type instead" }).click();
    await page.getByLabel(/Your answer/).fill(ANSWERS[0]);
    await page.getByRole("button", { name: "Next follow-up" }).click();
    await page.getByText("Follow-up 2 of 2").waitFor();
    await page.getByRole("button", { name: "Type instead" }).click();
    await page.getByLabel(/Your answer/).fill(ANSWERS[1]);
    await page.close({ runBeforeUnload: false });
    page = await openTab(context);
    await practicePage(page);
    assert.match(await card(page).innerText(), /, at the follow-ups\./);
    await card(page).getByRole("button", { name: "Continue where you left off" }).click();
    await page.getByText("Follow-up 2 of 2").waitFor();
    assert.equal(await page.getByLabel(/Your answer/).inputValue(), ANSWERS[1]);
    await shot(page, "6-follow-up-continued");
    step(`${name}: a tab closed on the second follow-up comes back to it with the typed words`);

    holdReviews();
    await page.getByRole("button", { name: "Submit and reveal my feedback" }).click();
    await page.getByRole("heading", { name: "Scoring your follow-ups and building your report" }).waitFor();
    while (!(await attempt()).gradingAt) await page.waitForTimeout(50);
    await page.close({ runBeforeUnload: false });
    release();
    while (!(await attempt()).finished) await new Promise((r) => setTimeout(r, 50));
    page = await openTab(context);
    await practicePage(page);
    assert.match(await card(page).innerText(), /Your system design results are ready[\s\S]*was scored after you left/);
    await shot(page, "7-results-ready-card");
    await card(page).getByRole("button", { name: "See your results" }).click();
    await page.getByText(SUMMARY).waitFor();
    await page.getByAltText("Your diagram, as you submitted it").waitFor();
    assert.deepEqual((await attempt()).report.followups.map((f) => f.transcript), ANSWERS);
    await shot(page, "8-results");
    step(`${name}: an attempt scored after the learner left offers its results, with both answers kept`);

    while (!(await attempt()).reportSeen) await page.waitForTimeout(50);
    await practicePage(page);
    assert.equal(await card(page).count(), 0);
    week = await weekPage(page);
    assert.equal(await week.locator("[data-sd-start]").innerText(), "Start the challenge");
    assert.equal(await week.locator(".rd-act .rd-note").innerText(), "No attempts left today. Back tomorrow.");
    assert.equal(sent.filter((p) => p === "/design/start").length, 1);
    step(`${name}: once the results are seen, the card is gone and the button says Start again; one attempt was started and counted`);
    await context.close();
  }

  await journey("desktop", { width: 1440, height: 1000, phone: false });
  await journey("phone", { width: 390, height: 844, phone: true });
  assert.deepEqual(out.modelCalls, { "design.clarify": 2, "design.judge": 2, "design.diagram": 2, "design.followup": 2 });
  assert.deepEqual([out.blocked, out.pageErrors], [[], []]);
  step("each learner's design and follow-ups were reviewed once, no other address was called, no page errors");
  out.ok = true;
} catch (e) { out.ok = false; out.error = String(e && e.stack || e); process.exitCode = 1; console.error(out.error); if (browser) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(process.env.TMPDIR || "/tmp", "e2e-fail.png") }).catch(() => {}); } finally {
  if (release) release();
  await writeFile(path.join(HERE, "run.json"), JSON.stringify(out, null, 2) + "\n");
  if (browser) await browser.close();
  site.close(); await mf.dispose();
}
