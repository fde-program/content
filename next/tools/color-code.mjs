/* color-code.mjs: colors every code sample of the v2 lessons once and keeps the result in next/tools/v2/colors.json, so
   build-v2.cjs needs no package and always writes the same page. Shiki with VS Code's Light+ and Dark+ themes and its
   bracket-pair colors, plus the colors VS Code's Python language server adds (calls, classes, variables). Only needed when a
   sample changes; build-v2.cjs says so. It needs two npm packages, kept out of this repo:
     mkdir -p /tmp/shiki && cd /tmp/shiki && npm i shiki @shikijs/colorized-brackets
     node <repo>/next/tools/color-code.mjs /tmp/shiki */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";
const need = createRequire(path.join(path.resolve(process.argv[2] || "."), "x.js")), here = createRequire(import.meta.url);
const { createHighlighter } = await import(pathToFileURL(need.resolve("shiki")));
const { transformerColorizedBrackets } = await import(pathToFileURL(need.resolve("@shikijs/colorized-brackets")));
const { samples, keyOf, COLORS } = here("./build-v2.cjs");
const h = await createHighlighter({ themes: ["light-plus", "dark-plus"], langs: ["python", "bash", "json", "toml", "yaml", "sql"] });
const dec = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === "#"
  ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : { amp: "&", lt: "<", gt: ">", quot: '"' }[e.toLowerCase()] ?? m);
const escA = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const KW = new Set("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False self".split(" "));
const FN = "color:#795E26;--shiki-dark:#DCDCAA", CL = "color:#267F99;--shiki-dark:#4EC9B0", VA = "color:#001080;--shiki-dark:#9CDCFE";
const DEF = 'style="color:#000000;--shiki-dark:#D4D4D4"';
// one line of Shiki's HTML: adds the language server's colors inside spans the plain grammar leaves black (Python only)
function semantic(line) {
  const spans = [...line.matchAll(/<span style="([^"]*)">([^<]*)<\/span>/g)];
  let out = line;
  for (let i = spans.length - 1; i >= 0; i--) {
    const m = spans[i];
    if (!m[1].startsWith("color:#000000")) continue;
    const next = spans[i + 1] ? dec(spans[i + 1][2]) : "", parts = dec(m[2]).split(/([A-Za-z_][A-Za-z0-9_]*)/);
    let html = "";
    for (let j = 0; j < parts.length; j++) {
      const p = parts[j];
      if (!p) continue;
      if (j % 2 === 1 && !KW.has(p)) {
        const after = (parts.slice(j + 1).join("") + next).replace(/^\s+/, "");
        const st = after[0] === "(" ? (/^[A-Z]/.test(p) ? CL : FN) : /^[A-Z][a-z]/.test(p) ? CL : /^[A-Z0-9_]+$/.test(p) ? null : VA;
        html += st ? `<span style="${st}">${escA(p)}</span>` : `<span ${DEF}>${escA(p)}</span>`;
      } else html += `<span ${DEF}>${escA(p)}</span>`;
    }
    out = out.slice(0, m.index) + html + out.slice(m.index + m[0].length);
  }
  return out;
}
function lines(src, lang) {
  if (lang === "text") return src.split("\n").map((l) => `<span class="line">${escA(l)}</span>`);
  const html = h.codeToHtml(src, { lang, themes: { light: "light-plus", dark: "dark-plus" }, defaultColor: "light", transformers: [transformerColorizedBrackets()] });
  const inner = html.replace(/^[\s\S]*?<code>/, "").replace(/<\/code><\/pre>\s*$/, "");
  return inner.split("\n").map((l) => (lang === "python" ? semantic(l) : l));
}
const out = {};
for (const [lang, src] of samples()) out[keyOf(lang, src)] = lines(src, lang);
fs.writeFileSync(COLORS, JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 1) + "\n");
console.log(Object.keys(out).length + " samples colored");
