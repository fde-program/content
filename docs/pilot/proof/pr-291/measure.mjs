// Every tab of the trainer desk at five widths in both themes: page scroll, cut-off, targets, text size, contrast, words, keys, focus.
import { browser, open, tab, learner } from "./lib.mjs";

const widths = [320, 390, 768, 1440, 1920];
const scenes = ["reports", "logins", "ai", "facts", "admin", "l:overview", "l:work", "l:access", "l:lead", "l:ai", "l:interviews", "l:designs"];

const check = () => {
  const root = document.querySelector("dialog[open]") || document.querySelector("main");
  const vis = [...root.querySelectorAll("*")].filter((e) => e.checkVisibility() && !e.closest(".vh") && !e.closest(".ai-key"));
  const name = (e) => e.tagName.toLowerCase() + "." + String(e.className.baseVal ?? e.className).split(" ")[0] + " " + e.textContent.trim().slice(0, 24);
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const bgOf = (e) => { const stack = []; for (let n = e; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] === 1) break; } let b = [255, 255, 255]; stack.reverse().forEach((c) => { b = over(c, b); }); return b; };
  const texts = vis.filter((e) => [...e.childNodes].some((t) => t.nodeType === 3 && t.data.trim()));
  const small = [], tiny = [], low = [];
  vis.filter((e) => e.matches("button,a[href],select,input:not([type=checkbox]),summary")).forEach((e) => {
    const r = e.getBoundingClientRect(), a = getComputedStyle(e, "::after");
    const h = Math.max(r.height, a.content !== "none" && a.position === "absolute" ? parseFloat(a.height) || 0 : 0);
    if (r.width && h < 43.5) small.push(Math.round(h) + " " + name(e));
  });
  texts.forEach((e) => {
    const s = getComputedStyle(e), size = parseFloat(s.fontSize);
    if (size < 13) tiny.push(size + " " + name(e));
    if (e.closest(":disabled,[aria-disabled=true]") || e.closest("svg")) return;
    let op = 1; for (let n = e; n; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    const bg = bgOf(e), c = rgba(s.color), fg = over([c[0], c[1], c[2], c[3] * op], bg);
    const L = [lum(fg), lum(bg)].sort((x, y) => y - x), q = (L[0] + 0.05) / (L[1] + 0.05), big = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700);
    if (q < (big ? 3 : 4.5) - 0.01) low.push(q.toFixed(2) + " " + name(e));
  });
  const u = (x) => [...new Set(x)];
  return { scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: u(small), tiny: u(tiny), low: u(low), dots: u(texts.map((e) => e.textContent).filter((t) => t.includes(" · "))).map((t) => t.slice(0, 60)).slice(0, 5), words: root.innerText };
};

async function all(port, w, theme) {
  const out = {}, p = await open(port, w, theme);
  for (const s of scenes) {
    const [a, b] = s.split(":");
    if (b) { await learner(p, b); await p.mouse.move(0, 0); } else await tab(p, a);
    out[s] = await p.evaluate(check);
    if (b) await p.click("#dk-learner [data-x]");
  }
  out.errs = p.errs;
  out.keys = await p.evaluate(() => Object.keys(localStorage).sort());
  await p.context().close();
  return out;
}

const names = { 8961: "old", 8962: "new" };
for (const port of [8961, 8962]) {
  const runs = [];
  for (const w of widths) runs.push(...await Promise.all(["light", "dark"].map(async (t) => [w, t, await all(port, w, t)])));
  const sum = (k) => runs.map(([w, t, o]) => scenes.flatMap((s) => (k === "scroll" ? (o[s].scroll > 0 ? [w + " " + s + " +" + o[s].scroll] : []) : o[s][k]))).flat();
  for (const k of ["scroll", "small", "tiny", "low", "dots"]) { const v = [...new Set(sum(k))]; console.log(names[port], k, v.length, JSON.stringify(v.slice(0, 40))); }
  console.log(names[port], "errors", runs.flatMap((r) => r[2].errs).length, "saved keys", runs.at(-1)[2].keys.join(" "));
  if (port === 8961) globalThis.oldRun = runs; else {
    const words = (x) => x.toLowerCase().replace(/[·—,.:]/g, " ").split(/\s+/).filter(Boolean);
    for (const [i, w] of [[2, 390], [6, 1440]]) for (const s of scenes) {
      const a = words(globalThis.oldRun[i][2][s].words), b = words(runs[i][2][s].words), B = new Set(b), A = new Set(a);
      console.log("words", w, s, a.length, b.length, "gone:", [...new Set(a.filter((x) => !B.has(x)))].join(" ") || "none", "| added:", [...new Set(b.filter((x) => !A.has(x)))].join(" ") || "none");
    }
  }
}

// Keyboard: a visible ring on each new control, arrow keys on both rows of tabs, focus back on close.
const p = await open(8962, 1440, "light");
await p.focus("#tab-reports"); await p.keyboard.press("ArrowRight");
const ring = () => p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return e.textContent.trim().slice(0, 24) + " / " + s.outlineStyle + " " + s.outlineWidth; });
console.log("arrow right on the main tabs:", await ring());
await tab(p, "ai"); await p.focus("#ai-chart .seg button"); await p.keyboard.press("Tab"); console.log("tab to Requests:", await ring());
await p.keyboard.press("Enter"); console.log("Enter picks it:", await p.getAttribute("#ai-chart .seg button:nth-child(2)", "aria-pressed"));
await tab(p, "reports"); await learner(p, "overview"); const box = await p.locator("#dk-learner").boundingBox();
await p.focus("#dk-tb-overview"); await p.keyboard.press("ArrowRight"); console.log("arrow right in the learner panel:", await ring());
const sizes = [];
for (const t of ["overview", "work", "access", "lead", "ai", "interviews", "designs"]) { await p.click("#dk-tb-" + t); await p.waitForTimeout(200); const b = await p.locator("#dk-learner").boundingBox(); sizes.push(b.width + "x" + b.height); }
console.log("learner panel size on every tab:", [...new Set(sizes)].join(", "), "opened at", box.width + "x" + box.height);
await p.keyboard.press("Escape"); console.log("after Escape, focus on:", await p.evaluate(() => (document.activeElement.getAttribute("aria-label") || "").slice(0, 20)));
await browser.close();
