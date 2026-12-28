// The review's findings, replayed on the page after the fix.   . ../../env.sh; ROOT=<worktree> node state.mjs
import { ctx, open, done, here } from "./lib.mjs";
const N = "/next/certifications.html"; let bad = 0;
const say = (ok, t, x = "") => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + t + "  " + JSON.stringify(x)); };
const look = (p) => p.evaluate(() => { const vis = (s) => [...document.querySelectorAll(s)].filter((n) => n.getClientRects().length).map((n) => n.textContent.trim()); return { green: [...document.querySelectorAll(".cc-bar i[data-started]")].map((i) => i.dataset.objective), legend: vis(".cc-legend"), signin: vis(".cc-signin"), left: vis("[data-left]").filter(Boolean), rows: vis("[data-lessons]").filter(Boolean) }; });
{ // 1: Week 1 Google, before and after the pick
  const c = await ctx({ saved: { fde_cloud_path: "gcp" } }), p = await open(c, N + "#practice-w1-google"), side = () => p.locator("#practice-w1-google").innerText();
  const before = await side(); await p.locator("#practice-w1-google input[value=C]").check({ force: true }); await p.click("#practice-w1-google button"); await p.waitForTimeout(150); const after = await side();
  say(!/product list/.test(before) && /product list\. Objective 5\.2 doesn’t name logging\.\s+Counts toward/.test(after), "1: the product-list note shows only with the answer", [before.length, after.length]);
  await p.screenshot({ path: here + "/p/w1-google-after.png", fullPage: true }); await c.close();
}
{ // 6: every mapped lesson, saved by the service
  const c = await ctx({ progress: {} }), p = await open(c, N + "#step-certs"), wrong = [];
  const map = await p.evaluate(() => [...document.querySelectorAll("[data-lessons]")].map((n) => [n.dataset.objective, n.dataset.lessons.split(" ")]));
  for (const id of [...new Set(map.flatMap((m) => m[1]))]) for (const st of ["in-progress", "done"]) {
    await p.evaluate(([i, s]) => { FDE.set("days", { [i]: s }); document.dispatchEvent(new CustomEvent("fde-learner-progress")); }, [id, st]);
    const g = (await look(p)).green.sort().join(), want = map.filter((m) => m[1].includes(id)).map((m) => m[0]).sort().join(); if (g !== want) wrong.push([id, st, g, want]);
  }
  say(!wrong.length, "6: each lesson turns green exactly the rows that list it", [new Set(map.flatMap((m) => m[1])).size + " lessons", wrong]);
  await p.evaluate(() => { FDE.set("days", { w01d2: "banana" }); document.dispatchEvent(new CustomEvent("fde-learner-progress")); });
  say(!(await look(p)).green.length, "6: an unknown state is not a start"); await c.close();
}
{ // 6: signed out, with the last learner's days in the browser
  const c = await ctx({ who: null, saved: { "fde-d:v1": JSON.stringify({ days: { w01d2: "done", w02d1: "done" } }) } }), p = await open(c, N), r = await look(p);
  say(!r.green.length && !r.legend.length && r.signin.length === 1 && !r.left.length, "6: signed out, bars plain and one line", r);
  await p.evaluate(() => { location.hash = "step-certs"; }); await p.waitForTimeout(100); const m = await look(p); say(!m.left.length && !m.rows.length, "6: signed out, the map claims nothing", m); await c.close();
}
{ // 7
  const c = await ctx({ progress: { w01d2: "completed" } }), p = await open(c, N), a = (await look(p)).green.length;
  await p.evaluate(() => { FDE.setDayState("w01d2", "not-started"); document.dispatchEvent(new CustomEvent("fde-learner-progress")); }); const r = await look(p);
  say(a > 0 && !r.green.length && !r.legend.length && !r.signin.length, "7: bars go plain when progress empties", [a, r]); await c.close();
}
for (const who of ["learner", "trainer"]) { // 9
  const c = await ctx({ who, week: 5 }), p = await open(c, N); await p.evaluate(() => { window.FDE_WORK = { week: 5 }; document.dispatchEvent(new CustomEvent("fde-work-known")); });
  const r = await p.evaluate(() => [document.querySelectorAll(".cc-weeks [data-now]").length, document.querySelector('.cc-weeks li[data-week="5"]').innerText.replace(/\s+/g, " "), document.querySelector("#cc-lead h3").textContent, document.querySelector("#tn-res b").textContent]);
  say(!r[0] && !/now/.test(r[1]) && r[2] === r[3], `9: Week 5 not open yet, ${who}: page and menu agree`, r); await c.close();
}
for (const h of ["#%", "#%E0%A4%A"]) { // 10
  const c = await ctx({}), p = await open(c, N + h); say(!c.err.length && await p.locator("#cc-lead").isVisible(), "10: " + h + " opens This week with no error", c.err); await c.close();
}
for (const h of ["", "#practice-w3"]) { // 11
  const c = await ctx({}), p = await open(c, N + h); await p.click(".ask-fab"); await p.waitForTimeout(200); const t = await p.locator("#ask-panel").innerText();
  const n = c.req.length; await p.fill("#ask-input", "What is this page for?"); await p.press("#ask-input", "Enter"); await p.waitForTimeout(500);
  say(/On this page: Cloud and certifications/.test(t) && !/Cloud paths/.test(t) && c.req.length === n, "11: Ask names the page, and sends nothing " + h, c.req.length - n);
  if (!h) await p.screenshot({ path: here + "/p/ask.png" }); await c.close();
}
console.log("failed", bad); await done(); process.exit(bad ? 1 : 0);
