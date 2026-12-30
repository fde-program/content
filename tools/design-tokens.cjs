"use strict";
/* Counts styles that bypass the shared tokens in next/shell.css, in next/ and in any stylesheet its pages load,
   and lists the pages that still load the old stylesheet.
     node tools/design-tokens.cjs            print each file's counts and every place found
     node tools/design-tokens.cjs --lower    write lower counts to tools/design-tokens-baseline.json; refuses to raise one
     node tools/design-tokens.cjs --counts   print that file as it would be today, for tools/baseline-guard.cjs */
const fs = require("node:fs");
const path = require("node:path");
const { load } = require("./lint/packages.cjs");

const ROOT = path.join(__dirname, "..");
const BASELINE = path.join(__dirname, "design-tokens-baseline.json");
const OLD_CSS = "assets/css/style.css";

const NAMED = "black|white|red|green|blue|yellow|orange|purple|pink|brown|gr[ae]y|silver|gold|navy|teal|maroon|olive|lime|aqua|cyan|magenta|fuchsia|crimson|tomato|coral|salmon|indigo|violet|(?:dark|light|dim|slate|medium|deep|hot|royal|steel|sky|dodger|forest|sea)[a-z]*(?:blue|green|red|gr[ae]y|orange|pink|orchid|violet|cyan|yellow|salmon|coral)";
const COLOR = new RegExp(`#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(|(?<![\\w-])(?:${NAMED})(?![\\w-])`, "gi");
const COLOR_PROP = /^--|color|background|border|outline|shadow|fill|stroke|image|filter/;
const LENGTH = /\d(?:px|rem|pt)\b/;
const TIME = /(?<![\w.-])(?:\d*\.)?\d+m?s\b/g;
const LAYOUT_MOTION = /(?<![\w-])(?:all|width|height|top|left|right|bottom|margin|padding|grid-template-(?:rows|columns)|max-height|max-width)(?![\w-])/;

// The three shape rules with no baseline (DESIGN.md, Type and Shapes). Pills are allowed only here, each with its reason.
const MAX_RADIUS = 12;
const PILLS = {
  "next/shell.css": { ".btn": "button", ".search-btn": "button" },
  "next/ask.css": { ".ask-fab": "button" },
  "next/feedback.css": { ".fb-open": "button" },
  "next/hub.css": { ".class-link": "button" },
  "next/news.css": { ".nw-askbox": "button" },
  "next/client-lead.css": { ".cl-barbtn": "button", ".ca-sw": "on/off track" },
  "next/interview.css": { ".mode-track": "on/off track" },
  "next/lesson.css": { ".dv-play": "button", ".dv-fab": "button", ".mode-track": "on/off track", ".dv-auto input": "on/off track" },
  "next/trainer.css": { ".tr-reset": "button", ".tr-revoke": "button", ".tr-hold": "button", ".hold": "button" },
};

const lineAt = (src, i) => src.slice(0, i).split("\n").length;
const blank = (s) => s.replace(/[^\n]/g, " ");
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

function cssDeclarations(source) {
  const src = source.replace(CSS_COMMENT, blank);
  const out = [], stack = [];
  let start = 0, parens = 0, quote = "";
  const flush = (end) => {
    const text = src.slice(start, end), colon = text.indexOf(":");
    if (stack.length && colon > 0) {
      const lead = text.length - text.trimStart().length;
      out.push({ selectors: stack.slice(), prop: text.slice(0, colon).trim().toLowerCase(), value: text.slice(colon + 1).trim(), line: lineAt(src, start + lead) });
    }
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = ""; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") parens++;
    else if (ch === ")") parens--;
    else if (parens) continue;
    else if (ch === "{") { stack.push(src.slice(start, i).trim()); start = i + 1; }
    else if (ch === ";") { flush(i); start = i + 1; }
    else if (ch === "}") { flush(i); stack.pop(); start = i + 1; }
  }
  return out;
}

const isTokenBlock = (selectors) => /^:root(\[data-theme="dark"\]|:not\(\[data-theme="light"\]\))?$/.test(selectors.at(-1));

function scanCss(source, { tokenFile = false } = {}) {
  const found = [];
  for (const { selectors, prop, value, line } of cssDeclarations(source)) {
    if (tokenFile && prop.startsWith("--") && isTokenBlock(selectors)) continue;
    const add = (kind, n = 1) => { for (let i = 0; i < n; i++) found.push({ kind, line, text: `${prop}: ${value}`.replace(/\s+/g, " ").slice(0, 110) }); };
    const plain = value.replace(/url\([^)]*\)/g, "").replace(/"[^"]*"|'[^']*'/g, "");
    if (COLOR_PROP.test(prop)) add("color", (plain.match(COLOR) || []).length);
    if ((prop === "font-size" || prop === "font") && LENGTH.test(plain)) add("font-size");
    if ((prop === "font-family" && !/^(var\(|inherit)/.test(value)) || (prop === "font" && !/var\(--font|inherit/.test(value))) add("font-family");
    if (/radius$/.test(prop) && LENGTH.test(plain)) add("radius");
    if (/^(transition|animation)/.test(prop)) {
      const timed = (plain.match(TIME) || []).filter((t) => parseFloat(t) > 0).length;
      add("motion", timed + (/cubic-bezier\(|linear\(/.test(plain) ? 1 : 0) + (prop.startsWith("transition") && LAYOUT_MOTION.test(plain) ? 1 : 0));
    }
    if (prop === "text-transform" && /uppercase/.test(value)) add("uppercase");
  }
  return found;
}

function shapeProblems(name, source) {
  const css = name.endsWith(".css") ? source : [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n")
    + [...source.matchAll(/\sstyle=\\?"([^"]*)"/g)].map((m) => `\n.inline { ${m[1]} }`).join("");
  const out = [];
  for (const { selectors, prop, value, line } of cssDeclarations(css)) {
    const selector = selectors.at(-1).replace(/\s+/g, " ");
    const say = (why) => out.push(`${name}:${line} ${selector} { ${prop}: ${value} } ${why}`);
    if (prop === "letter-spacing" && /(?<![\w-])-\s*[\d.]/.test(value)) say("tightens the letters");
    if (!/radius$/.test(prop) && !/^--r-/.test(prop)) continue;
    if (prop === "--r-pill" && name === "next/shell.css") continue;
    const sizes = [...value.matchAll(/([\d.]+)(px|rem|em)\b/g)].map((m) => m[1] * (m[2] === "px" ? 1 : 16));
    if (Math.max(0, ...sizes) > MAX_RADIUS) say(`is rounder than ${MAX_RADIUS}px`);
    if (value.includes("--r-pill") && !selector.split(",").every((s) => PILLS[name]?.[s.trim()])) say("is a pill but not a listed button or track");
  }
  return out;
}

function matches(source, re, kind) {
  return [...source.matchAll(re)].map((m) => ({ kind, line: lineAt(source, m.index), text: m[0].slice(0, 110) }));
}

// style="--w: 40%; --n: 3" only passes values to a shared class, so it doesn't count.
const INLINE_STYLE = /\sstyle=\\?"(?!\s*--[\w-]+\s*:[^;"\\]*(?:;\s*--[\w-]+\s*:[^;"\\]*)*(?:;\s*)?\\?")[^"]*"/g;
const SHIKI_STYLE = /\sstyle=\\?"[^"]*--shiki-dark:[^"]*"/g;
const MARKUP_COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6})\b|(?<=["'])#[0-9a-f]{3,4}(?=["'])|\brgba?\(\s*\d|\bhsla?\(\s*\d/gi;

function parseScript(source) {
  const parse = (sourceType) => load("espree").parse(source, { ecmaVersion: "latest", sourceType, comment: true, range: true });
  try { return parse("script"); } catch { return parse("module"); }
}

function blankScriptComments(source) {
  let out = source;
  for (const { range: [start, end] } of parseScript(source).comments) out = out.slice(0, start) + blank(out.slice(start, end)) + out.slice(end);
  return out;
}

const PAGE_PART = /<!--[\s\S]*?-->|(<(script|style)\b([^>]*)>)([\s\S]*?)(?=<\/\2\s*>)/gi;

function blankPageComments(source) {
  return source.replace(PAGE_PART, (whole, open, tag, attributes, body) => {
    if (!open) return blank(whole);
    if (tag.toLowerCase() === "style") return open + body.replace(CSS_COMMENT, blank);
    return /\btype=(?!["']?(?:module|text\/javascript)\b)/i.test(attributes) ? whole : open + blankScriptComments(body);
  });
}

function scanMarkup(name, source) {
  const code = name.endsWith(".html") ? blankPageComments(source) : blankScriptComments(source);
  const src = code.replace(/<meta name="theme-color"[^>]*>/g, blank).replace(SHIKI_STYLE, blank);
  return [...matches(src, MARKUP_COLOR, "color"), ...matches(src, INLINE_STYLE, "inline-style"), ...matches(src, /<style[\s>]/g, "inline-style")];
}

function scan(name, source) {
  if (name.endsWith(".css")) return scanCss(source, { tokenFile: name === "next/shell.css" });
  try { return scanMarkup(name, source); } catch (error) { throw new Error(`${name} can't be read: ${error.message}`); }
}

const isGenerated = (source) => /^\s*(?:<!doctype html>\s*)?(?:<!--|\/\*)\s*Generated by/i.test(source.slice(0, 200));

function walk(dir, test) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const p = path.posix.join(dir, e.name);
    if (e.isDirectory()) return /^(\.|node_modules$|vendor$|docs$)/.test(e.name) ? [] : walk(p, test);
    return test.test(e.name) ? [p] : [];
  });
}

function audit() {
  const styles = {}, places = {}, shapes = [], pills = new Set();
  const files = walk("next", /\.(css|js|html|cjs)$/);
  const outside = files.filter((f) => f.endsWith(".html")).flatMap((f) => [...fs.readFileSync(path.join(ROOT, f), "utf8").matchAll(/href="\.\.\/(assets\/css\/[\w-]+\.css)/g)].map((m) => m[1]));
  for (const f of [...new Set([...files, ...outside])].sort()) {
    const source = fs.readFileSync(path.join(ROOT, f), "utf8");
    shapes.push(...shapeProblems(f, source));
    if (f.endsWith(".css")) for (const d of cssDeclarations(source)) if (d.value.includes("--r-pill")) pills.add(`${f} ${d.selectors.at(-1)}`);
    if (isGenerated(source)) continue;
    for (const hit of scan(f, source)) {
      styles[f] ||= {};
      styles[f][hit.kind] = (styles[f][hit.kind] || 0) + 1;
      (places[f] ||= []).push(hit);
    }
  }
  const oldStylesheetPages = walk(".", /\.html$/).filter((f) => fs.readFileSync(path.join(ROOT, f), "utf8").includes(OLD_CSS)).sort();
  const unusedPills = Object.entries(PILLS).flatMap(([f, list]) => Object.keys(list).filter((s) => !pills.has(`${f} ${s}`)).map((s) => `${f} ${s}`));
  return { styles, oldStylesheetPages, places, shapes, unusedPills };
}

function compareCounts(now, base) {
  const raised = [], lowered = [];
  for (const f of new Set([...Object.keys(now), ...Object.keys(base)])) {
    const a = now[f] || {}, b = base[f] || {};
    for (const kind of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const n = a[kind] || 0, was = b[kind] || 0;
      if (n !== was) (n > was ? raised : lowered).push(`${f}: ${kind} ${was} -> ${n}`);
    }
  }
  return { raised, lowered };
}

function compare(now, base) {
  const { raised, lowered } = compareCounts(now.styles, base.styles);
  for (const p of now.oldStylesheetPages) if (!base.oldStylesheetPages.includes(p)) raised.push(`${p}: loads ${OLD_CSS}`);
  for (const p of base.oldStylesheetPages) if (!now.oldStylesheetPages.includes(p)) lowered.push(`${p}: no longer loads ${OLD_CSS}`);
  return { raised, lowered };
}

const readBaseline = () => JSON.parse(fs.readFileSync(BASELINE, "utf8"));

module.exports = { scan, shapeProblems, audit, compare, compareCounts, readBaseline };

if (require.main === module) {
  const { styles, oldStylesheetPages, places } = audit();
  if (process.argv.includes("--counts")) {
    console.log(JSON.stringify({ styles, oldStylesheetPages }));
  } else if (process.argv.includes("--lower")) {
    const { raised } = fs.existsSync(BASELINE) ? compare({ styles, oldStylesheetPages }, readBaseline()) : { raised: [] };
    if (raised.length) {
      console.error("Not written. These went up, so fix them first:\n  " + raised.join("\n  "));
      process.exit(1);
    }
    fs.writeFileSync(BASELINE, JSON.stringify({ styles, oldStylesheetPages }, null, 2) + "\n");
    console.log("Wrote " + path.relative(ROOT, BASELINE));
  } else {
    for (const [f, hits] of Object.entries(places)) for (const h of hits) console.log(`${f}:${h.line} ${h.kind} ${h.text}`);
    const totals = {};
    for (const counts of Object.values(styles)) for (const [k, n] of Object.entries(counts)) totals[k] = (totals[k] || 0) + n;
    console.log("\nTotals", totals, "\nPages on the old stylesheet:", oldStylesheetPages.length);
  }
}
