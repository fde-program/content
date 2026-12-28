// Presses every control on the trainer desk, up to three steps deep, on the old and the new page,
// and compares every request each press sent (method, address, sign-in header, body) and every confirm box.
import fs from "fs";
import { browser, open, A_ID } from "./lib.mjs";

const ports = { old: 8961, new: 8962 };
const TABS = ["overview", "work", "access", "lead", "ai", "interviews", "designs"];
const scenes = ["reports", "logins", "ai", "facts", "admin", ...TABS.map((x) => "learner:" + x)];

async function scene(p, s) {
  const [k, t] = s.split(":");
  if (k !== "learner") { await p.click("#tab-" + k); await p.waitForTimeout(300); return; }
  await p.locator('#tr-desk [data-open="' + A_ID + '"]').click();
  await p.waitForTimeout(400);
  const tabs = await p.$$("#dk-learner [role=tab]");
  await tabs[TABS.indexOf(t)].click();
  await p.waitForTimeout(500);
}

// Runs in the page: the controls that can be pressed now. first = the first step; later steps list only what is new.
function installer() {
  const norm = (x) => String(x || "").toLowerCase().replace(/learner [a-l]\b/g, "learner").replace(/[^a-z0-9]+/g, " ").replace(/\d+/g, "n").replace(/\b(mon|tue|wed|thu|fri|dec|jan|feb|mar)\w*\b/g, "d").replace(/\s+/g, " ").trim();
  window.__sig = (e) => [e.tagName, e.id, [...e.attributes].filter((a) => /^data-/.test(a.name)).map((a) => a.name).sort().join(" "),
    e.tagName === "SELECT" ? "" : norm(e.textContent || e.getAttribute("aria-label") || (e.closest("label") || {}).textContent).slice(0, 50)].join("|");
  window.__root = () => [...document.querySelectorAll("dialog[open]")].pop() || document.querySelector("main");
  window.__all = (s, first) => {
    const root = window.__root(), dlg = root.tagName === "DIALOG";
    return [...root.querySelectorAll("button,select,input[type=checkbox],summary")].filter((e) => {
      if (!e.checkVisibility() || e.disabled) return false;
      if (first && !dlg && s !== "reports" && e.closest("#tr-desk")) return false;
      if (e.matches("[role=tab]")) return false;
      return first || !e.__seen;
    });
  };
}

const list = (p, s, first) => p.evaluate(([s2, f]) => {
  const out = [], seen = {};
  window.__all(s2, f).forEach((e) => {
    const base = window.__sig(e);
    if (seen[base]) return;
    seen[base] = 1;
    if (e.tagName === "SELECT") [...e.options].forEach((o, i) => { if (i !== e.selectedIndex) out.push(base + "#" + i); });
    else out.push(base);
  });
  return out;
}, [s, first]);

async function press(p, sig, s, first) {
  const h = await p.evaluateHandle(([g, s2, f]) => {
    const base = g.split("#")[0], hit = window.__all(s2, f).find((e) => window.__sig(e) === base);
    window.__root().querySelectorAll("button,select,input[type=checkbox],summary").forEach((e) => { if (e.checkVisibility() && !e.disabled) e.__seen = 1; });
    return hit;
  }, [sig, s, first]);
  const e = h.asElement();
  if (!e) return false;
  const o = sig.split("#")[1];
  if (o != null) await e.evaluate((x, i) => { x.selectedIndex = i; x.dispatchEvent(new Event("change", { bubbles: true })); }, +o);
  else if (sig.includes("bk-hold")) { await e.dispatchEvent("pointerdown"); await p.waitForTimeout(10500); }
  else await e.evaluate((x) => x.click());
  await p.waitForTimeout(400);
  return true;
}

const fill = (p) => p.evaluate(() => {
  window.__root().querySelectorAll("input:not([type=checkbox]):not([type=radio]),textarea").forEach((e) => {
    if (!e.checkVisibility() || e.disabled) return;
    const l = [e.id, e.name, e.type, (e.closest("label") || {}).textContent].join(" ").toLowerCase();
    if (e.type === "date") { if (!e.value) e.value = "2026-12-21"; }
    else if (l.includes("bk-typed")) e.value = "roll back C-A";
    else if (l.includes("dk-e-type")) e.value = "delete learner a";
    else if (e.value) return;
    else if (l.includes("zoom")) e.value = "https://zoom.us/j/1";
    else if (l.includes("mail")) e.value = "z@example.com";
    else if (e.type === "number" || l.includes("num")) e.value = "2";
    else e.value = "Made-up note";
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  });
});

const limit = (x) => Promise.race([x, new Promise((_, no) => setTimeout(() => no(new Error('slow')), 40000))]);
const run = (port, s, path) => runOnce(port, s, path);
async function runOnce(port, s, path) {
  let last = "";
  for (let k = 0; k < 5; k++) {
    let p = null, slow = null;
    try {
      slow = setTimeout(() => p && p.context().close().catch(() => {}), 45000);
      p = await limit(open(port, 1440, "light"));
      await p.evaluate(installer);
      await scene(p, s);
      const load = path.length ? undefined : [...new Set(p.reqs)].sort();
      const base = p.reqs.length;
      let ok = true;
      for (let i = 0; i < path.length && ok; i++) { await fill(p); ok = await press(p, path[i], s, i === 0); }
      await fill(p);
      const next = await list(p, s, path.length === 0), r = p.reqs.slice(base);
      return { ok, next, load, post: r.filter((x) => x.startsWith("POST")).sort(), get: [...new Set(r.filter((x) => !x.startsWith("POST")))].sort(), dialogs: p.dialogs, errs: p.errs };
    } catch (e) { last = String(e).slice(0, 160); } finally { clearTimeout(slow); if (p) await p.context().close().catch(() => {}); else await new Promise((r) => setTimeout(r, 3000)); }
  }
  return { ok: false, next: [], post: [], get: [], dialogs: [], errs: ["script: " + last] };
}

const pressed = new Set(), baseList = {}, queue = [], res = { old: {}, new: {} };
for (const w of ["old", "new"]) for (const s of scenes) queue.push([w, s, []]);
const go = (path, x) => path.length === 0 || (!x.includes("data-x") && !/#([2-9]|\d\d)$/.test(x));
await new Promise((done) => {
  let busy = 0, count = 0;
  const pump = () => {
    while (busy < 5 && queue.length) {
      const [w, s, path] = queue.shift();
      busy++;
      run(ports[w], s, path).then((o) => {
        res[w][[s, ...path].join(" > ")] = o;
        if (!path.length) baseList[w + s] = new Set(o.next.map((x) => x.split("#")[0]));
        else o.next = o.next.filter((x) => !baseList[w + s].has(x.split("#")[0]));
        if (++count % 50 === 0) fs.writeFileSync("act.json", JSON.stringify(res)), fs.writeFileSync("act.progress", count + " done, " + queue.length + " queued");
        const last = path.length ? path[path.length - 1] : "";
        // Close shows the desk again, and these open a learner panel whose tabs are pressed in their own scenes.
        if (o.ok && path.length < 3 && !/data-x|data-open|data-go-pr|data-access/.test(last)) o.next.filter((x) => go(path, x)).forEach((n) => {
          if (path.length && n.startsWith("SELECT")) n = n.replace(/#\d+$/, "#1");
          const final = path.length < 3 && /send|save|delete|start|post|yes|confirm|hold|keep|use|remove|continue|do\b/i.test(n) && o.post.length === 0;
          const id = [s, path.length < 2 || final ? last : "", n].join("~");
          if (pressed.has(id)) return;
          if (path.length && !final && pressed.has([s, "any", n].join("~"))) return;
          pressed.add(id); pressed.add([s, "any", n].join("~"));
          queue.push(["old", s, [...path, n]], ["new", s, [...path, n]]);
        });
        busy--;
        if (!queue.length && !busy) done(); else pump();
      });
    }
  };
  pump();
});
fs.writeFileSync("act.json", JSON.stringify(res, null, 1));

const keys = new Set([...Object.keys(res.old), ...Object.keys(res.new)]), diff = [], wrote = new Set();
const view = (o) => o && JSON.stringify([o.post, o.get, o.load, o.dialogs]);
let same = 0;
for (const k of keys) {
  const a = res.old[k], b = res.new[k];
  if (view(a) === view(b)) same++;
  else diff.push([k, a ? { post: a.post, get: a.get, d: a.dialogs } : "missing on old", b ? { post: b.post, get: b.get, d: b.dialogs } : "missing on new"]);
  ((b && b.post) || []).forEach((x) => wrote.add(x.split(" ")[1].split("?")[0]));
}
console.log("paths pressed", keys.size, "| could not press on old", Object.values(res.old).filter((o) => !o.ok).length, "| on new", Object.values(res.new).filter((o) => !o.ok).length, "| same requests and confirm boxes", same, "| different", diff.length);
console.log("write addresses reached", wrote.size, [...wrote].sort().join(" "));
const errs = [...Object.values(res.old), ...Object.values(res.new)].flatMap((o) => o.errs);
console.log("page or script errors", errs.length, errs.slice(0, 6));
diff.slice(0, 14).forEach((d) => console.log(JSON.stringify(d).slice(0, 700)));
await browser.close();
