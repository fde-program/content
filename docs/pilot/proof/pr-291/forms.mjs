// The forms whose made-up answers have to be right before they send. Same steps on the old and new page; the sent requests are compared.
import fs from "fs";
import { browser, open, tab, learner } from "./lib.mjs";
const btn = (p, name) => p.getByRole("button", { name }).filter({ visible: true }).first().click();
const flows = {
  "Save class dates, a holiday and the Zoom link": async (p) => { await p.click("#dk-sched"); await p.locator("[data-d]").nth(3).click(); await p.fill("#dk-zoom", "https://example.zoom.us/j/1"); await btn(p, "Save"); },
  "Post an announcement, then end it": async (p) => { await p.click("#dk-banner"); await p.fill("#dk-bn-title", "Made-up title"); await p.fill("#dk-bn-body", "Made-up words"); await p.selectOption("#dk-bn-exp", { index: 0 }); await btn(p, "Post to Cohort A"); await p.waitForTimeout(600); await btn(p, "End this banner"); await btn(p, "Yes, end it for everyone"); },
  "Send email invites": async (p) => { await tab(p, "logins"); await btn(p, "Invite by email"); await p.fill("#ei-list", "Learner Z, z@example.com"); await p.click("#ei-go"); },
  "Set a daily AI limit": async (p) => { p.say = "1.50"; await tab(p, "ai"); await p.locator("[data-ai-limit]").filter({ visible: true }).first().click(); },
  "Set a daily AI limit in a learner's panel": async (p) => { p.say = "0"; await learner(p, "ai"); await p.locator("#dk-learner [data-ai-limit]").first().click(); },
  "Add a practice try": async (p) => { await learner(p, "ai"); await p.locator("[data-try-add]").first().click(); },
  "Remove a cohort": async (p) => { await tab(p, "logins"); await btn(p, "Cohorts"); await p.locator("[data-cohort-rm]").first().click(); await p.waitForTimeout(400); p.seen = await p.evaluate(() => ({ dialogOpen: !!document.querySelector("dialog[open]"), adminShown: document.getElementById("bk-start").checkVisibility() })); if (p.seen.dialogOpen) await p.keyboard.press("Escape"); if (!p.seen.adminShown) await tab(p, "admin"); await p.click("#bk-start"); await p.waitForTimeout(700); await p.fill("#bk-typed", "roll back C-A"); await p.locator("#bk-hold").dispatchEvent("pointerdown"); await p.waitForTimeout(10500); },
  "Review tickets again": async (p) => { await learner(p, "lead"); await btn(p, "Review tickets again"); },
  "Review the rest": async (p) => { await learner(p, "lead"); await btn(p, "Review the rest"); },
};
const out = {}; let bad = 0;
for (const [name, go] of Object.entries(flows)) {
  const r = {};
  for (const port of [8961, 8962]) {
    globalThis.LEAD_WEEK = name.startsWith("Review") ? 1 : 0;
    const p = await open(port, 1440, "light"); p.setDefaultTimeout(8000);
    let err = "";
    try { await go(p); await p.waitForTimeout(700); } catch (e) { err = e.message.split("\n")[0]; }
    r[port] = { post: p.reqs.filter((x) => x.startsWith("POST")), dialogs: p.dialogs, err, errs: p.errs, seen: p.seen };
    await p.context().close();
  }
  const same = JSON.stringify(r[8961]) === JSON.stringify(r[8962]) && r[8962].post.length > 0 && !r[8962].err;
  if (!same) bad++;
  out[name] = r;
  console.log(same ? "same" : "DIFFERENT", "|", name, "|", r[8962].post.join("  ;  ") || r[8962].err);
  if (!same) console.log(JSON.stringify(r));
}
fs.writeFileSync("forms.json", JSON.stringify(out, null, 1));
console.log(Object.keys(flows).length, "forms,", bad, "different");
await browser.close();
