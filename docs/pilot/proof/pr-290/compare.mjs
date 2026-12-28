// Compares the reading guides before and after: node compare.mjs <old base url> <new base url>. Synthetic learner, all calls to the service stubbed.
// Needs CHROME_PATH (a Chrome binary) and PLAYWRIGHT_DIR (a folder holding the playwright module).
import { createRequire } from "module";
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_DIR + "/playwright");
const [OLD, NEW] = process.argv.slice(2);
const G = ["alt-research", "alt-research-example", "certifications", "delivery-track", "estimating-delivery", "system-design"];
const b = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH });
const scenario = { ok: true, attemptsToday: 0, perDayCap: 1, deadlineNote: "Due Friday.", scenario: { id: "syn-1", title: "Synthetic brief", clientBrief: "A claims queue is slow.", liveSystem: "A public design", sourceUrl: "https://example.com/q" } };
let bad = 0; const fail = (...a) => { bad++; console.log("PROBLEM", ...a); };
async function ctx(base, w, t, saved) {
  const x = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: t, reducedMotion: "reduce", serviceWorkers: "block" });
  await x.route((u) => !u.href.startsWith(base), (r) => r.request().url().includes("workers.dev") ? r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(r.request().url().includes("/design/assignment") ? scenario : { ok: true }) }) : r.abort());
  const p = await x.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(base + "assets/favicon.svg");
  await p.evaluate((s) => { localStorage.setItem("fde_identity", JSON.stringify({ code: "SYNTHETIC", name: "Synthetic Learner", role: "learner", token: "t" })); for (const k in s) localStorage.setItem(k, s[k]); }, saved || {});
  p.open = async (g, h = "") => { await p.goto("about:blank"); await p.goto(base + "next/" + g + ".html" + h); await p.waitForTimeout(350); };
  return p;
}
const count = (a) => a.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map());
const left = (a, c) => { const m = count(c); return a.filter((v) => { const n = m.get(v) || 0; m.set(v, n - 1); return n <= 0; }); };
const words = (s) => s.toLowerCase().replace(/[\u00b7\u2014(),.:"]/g, " ").split(/\s+/).filter(Boolean);

// 1. words, ids and saved-work hooks
const o = await ctx(OLD, 1440, "light"), n = await ctx(NEW, 1440, "light");
const facts = () => ({ text: (() => { const w = document.createTreeWalker(document.querySelector("main"), 4), a = []; while (w.nextNode()) if (!w.currentNode.parentElement.closest("[data-formbar],svg")) a.push(w.currentNode.data); return a.join(" "); })(), hooks: ["id", "data-guide", "data-step-link", "data-tabs", "data-tab-link", "data-f", "data-dig", "data-mine", "data-checks", "data-form", "data-from", "data-col", "href", "name", "value"].flatMap((k) => [...document.querySelectorAll(`main [${k}]`)].map((e) => k + "=" + e.getAttribute(k).replace(location.origin, ""))) });
for (const g of G) {
  await o.open(g); await n.open(g); const a = await o.evaluate(facts), c = await n.evaluate(facts);
  const hl = left(a.hooks, c.hooks); if (hl.length) fail(g, "ids or hooks gone:", hl.join(" "));
  console.log(g, "| hooks", a.hooks.length, "kept", a.hooks.length - hl.length, "| words", words(a.text).length, "| left:", left(words(a.text), words(c.text)).join(" ") || "none", "| new:", left(words(c.text), words(a.text)).join(" ") || "none");
}

// 2. work saved on the old pages opens on the new ones
await o.open("alt-research", "#step-w3"); await o.locator('[role=tab]:visible').nth(2).click(); await o.locator("[data-mine]:visible").first().click();
await o.open("certifications", "#step-handover"); await o.locator('input[name=cloud][value=gcp]').check({ force: true }); await o.locator("[data-dig=h6-1]").check();
await o.open("system-design", "#step-week"); await o.locator('[role=tab]:visible').nth(4).click();
await o.open("delivery-track", "#step-rubric"); await o.open("estimating-delivery", "#step-sizing"); await o.waitForTimeout(300);
const saved = await o.evaluate(() => ({ ...localStorage })); console.log("saved keys on the old pages:", Object.keys(saved).filter((k) => /(^|:)rd[:-]/.test(k) || k.startsWith("fde-d:")).join(" "));
const back = async (base) => { const p = await ctx(base, 1440, "light", saved), r = {}; for (const g of G) { await p.open(g); r[g] = await p.evaluate(() => ({ step: [...document.querySelectorAll(".rd-step")].filter((s) => s.checkVisibility()).map((s) => s.id), seen: document.querySelectorAll(".rd-rail .is-seen").length, tabs: [...document.querySelectorAll('[role=tab][aria-selected=true]')].map((t) => t.id), done: document.querySelectorAll("[role=tab].is-done").length, mine: [...document.querySelectorAll('[data-mine][aria-pressed=true]')].map((m) => m.dataset.mine), checks: [...document.querySelectorAll("[data-dig]:checked")].map((m) => m.dataset.dig), cloud: document.documentElement.dataset.cloud })); } r.store = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /(^|:)rd[:-]/.test(k) || k.startsWith("fde-d:")).sort().map((k) => [k, localStorage[k]]))); await p.context().close(); return r; };
const ra = await back(OLD), rb = await back(NEW);
for (const k in ra) if (JSON.stringify(ra[k]) !== JSON.stringify(rb[k])) fail("saved work differs", k, JSON.stringify(ra[k]), JSON.stringify(rb[k]));
console.log("restored on the new pages:", JSON.stringify(rb["alt-research"]), JSON.stringify(rb.certifications));

// 3. the two forms keep what is typed
for (const [base, name] of [[OLD, "old"], [NEW, "new"]]) { const p = await ctx(base, 390, "light"); await p.open("delivery-track", "#step-blocker"); const f = p.locator("#blocker .rd-form [data-f]").first(); await f.fill("Synthetic item"); await p.waitForTimeout(500); await p.open("delivery-track", "#step-blocker"); const v = await f.inputValue(); console.log(name, "blocker card after a reload:", JSON.stringify(v), await p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("dt:")).join(" "))); if (name === "new" && v !== "Synthetic item") fail("form lost its text"); await p.context().close(); }

// 4. every in-page address shows the same section, tab and place on both
const f = await ctx(OLD, 1440, "light"), h = await ctx(NEW, 1440, "light");
for (const g of G) { await h.open(g); const ids = await h.evaluate(() => [...document.querySelectorAll("main [id]")].filter((e) => e.matches(".rd-step,.rd-sec,.rd-panel,.cp-q,[id^=s-],[id^=review-]")).map((e) => e.id)); let ok = 0, shown = 0; const at = (i) => [document.getElementById(i).checkVisibility(), ...[...document.querySelectorAll(".rd-step")].filter((s) => s.checkVisibility()).map((s) => s.id)].join(); for (const id of ids) { await f.open(g, "#" + id); await h.open(g, "#" + id); const [x, y] = [await f.evaluate(at, id), await h.evaluate(at, id)]; x === y ? ok++ : fail(g, "#" + id, x, y); if (y.startsWith("true")) shown++; } console.log(g, "addresses the same:", ok, "of", ids.length, "| shown on arrival:", shown); }

// 5. every section at five widths in both themes
const lum = `(c)=>{const [r,g,b]=c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b}`;
let views = 0, low = 99;
await Promise.all([320, 390, 768, 1440, 1920].flatMap((w) => ["light", "dark"].map(async (t) => {
  const p = await ctx(NEW, w, t);
  for (const g of G) { await p.open(g); for (const id of await p.evaluate(() => [...document.querySelectorAll(".rd-step")].map((s) => s.id))) {
    await p.open(g, "#" + id); await p.evaluate(() => document.querySelectorAll("main details").forEach((d) => { d.open = true; })); views++;
    const r = await p.evaluate((lumS) => { const lum = eval(lumS), d = document.documentElement, vis = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }), rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
      const txt = [...document.querySelectorAll("main *")].filter((e) => vis(e) && !e.closest("svg,.vh") && [...e.childNodes].some((x) => x.nodeType === 3 && x.data.trim()));
      const cr = (e) => { let q = e, bg; while (q) { const c = getComputedStyle(q).backgroundColor, v = rgb(c); if (c.startsWith("rgb") && (v.length < 4 || v[3] === 1)) { bg = v; break; } if (c.startsWith("rgb") && v[3] === 0) { q = q.parentElement; continue; } if (!c.startsWith("rgb")) return null; return null; } const a = lum(rgb(getComputedStyle(e).color).slice(0, 3)), z = lum((bg || [255, 255, 255]).slice(0, 3)); return (Math.max(a, z) + .05) / (Math.min(a, z) + .05); };
      const cs = txt.map((e) => [cr(e), e.className || e.tagName]).filter((x) => x[0]);
      return { scroll: d.scrollWidth - d.clientWidth, tiny: txt.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.className || e.tagName),
        small: [...document.querySelectorAll("main button,main a.btn,main summary,main select,main [role=tab],main .rd-rail a,main .rd-seg label,main input:not([type=checkbox]):not([type=radio])")].filter((e) => vis(e) && e.getBoundingClientRect().height < 43.9).map((e) => (e.className || e.tagName) + ":" + Math.round(e.getBoundingClientRect().height)),
        cut: [...document.querySelectorAll("main .callout,main .rx-card,main .rx-def,main [role=tab],main .rx-seg,main .btn")].filter((e) => vis(e) && e.scrollWidth > e.clientWidth + 1).map((e) => e.className + ":" + e.textContent.trim().slice(0, 30)),
        min: Math.min(...cs.map((x) => x[0])), lowc: cs.filter((x) => x[0] < 4.5).map((x) => x[1] + " " + x[0].toFixed(2)) }; }, lum);
    low = Math.min(low, r.min); for (const k of ["tiny", "small", "cut", "lowc"]) if (r[k].length) fail(w, t, g, id, k, [...new Set(r[k])].slice(0, 5).join(" | ")); if (r.scroll > 0) fail(w, t, g, id, "sideways", r.scroll);
  } }
  if (p.errs.length) fail(w, t, "page errors", p.errs.join(";")); await p.context().close(); })));
console.log("section views:", views, "| lowest text contrast:", low.toFixed(2));

// 6. keyboard
for (const w of [390, 1440]) { const p = await ctx(NEW, w, "dark"); await p.open("system-design", "#step-week"); await p.focus('[data-tabs=sdweek] [role=tab][aria-selected=true]'); await p.keyboard.press("ArrowRight"); const r = await p.evaluate(() => [document.activeElement.textContent, document.activeElement.getAttribute("aria-selected"), getComputedStyle(document.activeElement).outlineStyle, document.querySelector("[data-tabs=sdweek] .rd-panel:not([hidden])").id]); console.log("keyboard", w, r.join(" ")); if (r[0] !== "Week 2" || r[1] !== "true" || r[2] === "none" || r[3] !== "sd-w2") fail("keyboard", w); await p.context().close(); }

// 7. the atlas is untouched
let same = 0; for (const w of [320, 390, 768, 1440, 1920]) for (const t of ["light", "dark"]) { const r = []; for (const base of [OLD, NEW]) { const p = await ctx(base, w, t); await p.open("atlas"); const s = [await p.screenshot({ fullPage: true, animations: "disabled" })]; await p.locator("[role=tab]").nth(3).click(); await p.locator(".rd-node:visible").first().click(); await p.waitForTimeout(400); s.push(await p.screenshot({ fullPage: true, animations: "disabled" })); r.push([s, await p.locator("main").evaluate((m) => m.outerHTML)]); await p.context().close(); }
  const px = await o.evaluate(async ([a, c]) => { const im = async (s) => { const b = await createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob()), k = new OffscreenCanvas(b.width, b.height).getContext("2d"); k.drawImage(b, 0, 0); return [b.width, b.height, k.getImageData(0, 0, b.width, b.height).data]; }; let out = 0; for (let i = 0; i < 2; i++) { const [x, y] = [await im(a[i]), await im(c[i])]; if (x[0] !== y[0] || x[1] !== y[1]) return -1; for (let j = 0; j < x[2].length; j += 4) if (Math.abs(x[2][j] - y[2][j]) + Math.abs(x[2][j + 1] - y[2][j + 1]) + Math.abs(x[2][j + 2] - y[2][j + 2]) > 12) out++; } return out; }, r.map((v) => v[0].map((s) => s.toString("base64"))));
  if (px || r[0][1] !== r[1][1]) fail("atlas", w, t, "pixels", px, "markup same", r[0][1] === r[1][1]); else same++; }
console.log("atlas views the same:", same, "of 10"); console.log("problems:", bad); await b.close();
