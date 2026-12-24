"use strict";
/* Finds second copies of a job that already has one owner, in every script, stylesheet and page the site serves.
   run.cjs runs it and compares the counts with one-owner-baseline.json. To add a rule, add an entry to RULES. */
const fs = require("node:fs");
const path = require("node:path");
const { load } = require("./packages.cjs");

const RULES = {
  "session-token": {
    job: "Reading or changing the saved session",
    owner: "assets/js/auth.js",
    use: "Call window.FDE_ensureSession(): it returns the session and renews a lapsed one.",
    shared: ["assets/js/auth.js", "window.FDE_ensureSession ="],
    script: (hit) => ({
      'Literal[value="fde_session"]': hit,
      'TemplateElement[value.cooked="fde_session"]': hit,
      'Identifier[name="fde_session"]': hit,
    }),
  },
  "service-fetch": {
    job: "Calling the program's service",
    owner: "assets/js/auth.js",
    use: "There is no shared call yet: add one there beside window.FDE_ensureSession and call it from here, so sign-in and a lapsed session are handled in one place.",
    shared: ["assets/js/auth.js", "window.FDE_ensureSession ="],
    script: (hit, sourceCode) => ({
      "CallExpression[callee.name='fetch'], CallExpression[callee.property.name=/^(fetch|sendBeacon)$/]"(node) {
        if (node.arguments.length && !isProvenSiteFile(node.arguments[0], sourceCode)) hit(node);
      },
    }),
  },
  "html-escape": {
    job: "Escaping text for HTML",
    owner: "next/shell.js",
    use: "Use window.FDE.esc: it also escapes both kinds of quote, so it is safe in attributes.",
    shared: ["next/shell.js", "esc: esc,"],
    script: (hit) => ({
      "Literal[value=/^&(lt|#60|#x3c);$/i]"(node) {
        if (isReplacement(node)) hit(node);
      },
    }),
  },
  "on-off-switch": {
    job: "Styling an on/off switch",
    owner: "next/shell.css",
    use: 'Use the button class="mode-switch" role="switch". Its styles are still in next/lesson.css: if your page doesn\'t load that file, move them to next/shell.css instead of copying them.',
    shared: ["next/lesson.css", ".mode-switch {"],
    style: slidesWhenOn,
  },
  "tab-strip": {
    job: "Styling a row of tabs",
    owner: "next/shell.css",
    use: 'Give the role="tablist" element class="tabrow", or class="switcher" for 2 to 4 short choices.',
    shared: ["next/shell.css", ".tabrow {"],
    element: (element) => element.getAttributeValue("role") === "tablist" && !hasSharedTabs(element.getAttributeValue("class")),
    script: (hit) => ({
      Literal(node) { if (typeof node.value === "string") for (const line of lineOffsetsOfOwnTabStrips(node.value)) hit(node, line); },
      TemplateElement(node) { for (const line of lineOffsetsOfOwnTabStrips(node.value.raw)) hit(node, line); },
    }),
  },
};

const messageFor = ({ job, owner, use }) => `${job} belongs to ${owner}. ${use} If it lacks something you need, extend it there instead of writing your own.`;

function firstPart(node, sourceCode) {
  if (node.type === "BinaryExpression") return firstPart(node.left, sourceCode);
  if (node.type === "TemplateLiteral" && !node.quasis[0].value.cooked) return firstPart(node.expressions[0], sourceCode);
  if (node.type !== "Identifier") return node;
  let scope = sourceCode.getScope(node);
  while (scope && !scope.set.has(node.name)) scope = scope.upper;
  const [definition, another] = scope ? scope.set.get(node.name).defs : [];
  return definition?.node.init && !another ? firstPart(definition.node.init, sourceCode) : node;
}

function isProvenSiteFile(address, sourceCode) {
  const start = firstPart(address, sourceCode);
  const text = start.type === "TemplateLiteral" ? start.quasis[0].value.cooked : start.value;
  if (typeof text === "string") return !/^(https?:)?\/\//.test(text);
  return /\b(currentScript|baseURI)\b/.test(sourceCode.getText(start));
}

function isReplacement(node) {
  const { parent } = node;
  if (parent.type === "Property") return parent.value === node;
  if (parent.type === "CallExpression") return /^replace(All)?$/.test(parent.callee.property?.name) && parent.arguments[1] === node;
  return ["ConditionalExpression", "ReturnStatement", "ArrowFunctionExpression", "ArrayExpression"].includes(parent.type);
}

const ON_STATE = /\[aria-(checked|pressed)=["']?true["']?\]|:checked/;
const SLIDE = {
  transform: /translate(X|3d)?\(\s*(?!-|0\s*[,)])/,
  translate: /^(?!-|0(\s|$)|none)/,
  left: /^[1-9.]/,
  "margin-left": /^[1-9.]/,
  "inset-inline-start": /^[1-9.]/,
};
function slidesWhenOn(rule) {
  const drawsNewMark = rule.some((d) => d.prop === "content");
  return ON_STATE.test(rule.selector) && !drawsNewMark && rule.some((d) => d.type === "decl" && SLIDE[d.prop]?.test(d.value));
}

const hasSharedTabs = (classes) => /(^|\s)(tabrow|switcher)(\s|$)/.test(classes || "");
function lineOffsetsOfOwnTabStrips(html) {
  return [...html.matchAll(/<[a-z]+\b[^<>]*\brole=["']tablist["'][^<>]*/g)]
    .filter(([tag]) => /\bclass=/.test(tag) && !hasSharedTabs(tag.match(/\bclass=["']([^"']*)/)?.[1]))
    .map(({ index }) => html.slice(0, index).split("\n").length - 1);
}

const rulesWith = (kind, file) => Object.entries(RULES).filter(([, rule]) => rule[kind] && rule.owner !== file);

function scanScript(file, source) {
  const { Linter } = load("eslint");
  const active = rulesWith("script", file);
  const rules = Object.fromEntries(active.map(([name, rule]) => [name, {
    create: (context) => rule.script((node, linesIn = 0) => {
      const { line, column } = node.loc.start;
      context.report({ loc: { line: line + linesIn, column }, message: messageFor(rule) });
    }, context.sourceCode),
  }]));
  const check = (sourceType) => new Linter().verify(source, {
    files: ["**"],
    languageOptions: { sourceType },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "off" },
    plugins: { "one-owner": { rules } },
    rules: Object.fromEntries(active.map(([name]) => [`one-owner/${name}`, "error"])),
  }, file);
  let found = check("script");
  if (found.some((m) => m.fatal)) found = check("module");
  return found.filter((m) => m.fatal || m.ruleId).map((m) => ({ rule: m.fatal ? null : m.ruleId, line: m.line, message: m.message }));
}

function scanStyle(file, source) {
  const found = [];
  load("postcss").parse(source).walkRules((node) => {
    for (const [name, rule] of rulesWith("style", file)) {
      if (rule.style(node)) found.push({ rule: `one-owner/${name}`, line: node.source.start.line, message: messageFor(rule) });
    }
  });
  return found;
}

const isScript = (type) => !type || /^(module|text\/javascript)$/i.test(type);
const isGenerated = (source) => /^\s*(?:<!doctype html>\s*)?<!--\s*Generated by/i.test(source.slice(0, 200));

async function scanPage(file, source) {
  const { HtmlValidate, StaticConfigLoader } = load("html-validate");
  const input = { data: source, filename: file, line: 1, column: 1, offset: 0 };
  const page = (await new HtmlValidate(new StaticConfigLoader({ extends: [] })).getParserFor(input)).parseHtml(input);
  const found = [];
  for (const part of page.querySelectorAll("script, style")) {
    if (!part.textContent.trim()) continue;
    const text = "\n".repeat(part.childNodes[0].location.line - 1) + part.textContent;
    if (part.is("style")) found.push(...scanStyle(file, text));
    else if (isScript(part.getAttributeValue("type"))) found.push(...scanScript(file, text));
  }
  if (isGenerated(source)) return found;
  for (const [name, rule] of rulesWith("element", file)) {
    for (const element of page.querySelectorAll("*")) {
      if (rule.element(element)) found.push({ rule: `one-owner/${name}`, line: element.location.line, message: messageFor(rule) });
    }
  }
  return found;
}

async function scan(file, source) {
  const scanFile = { ".js": scanScript, ".mjs": scanScript, ".css": scanStyle, ".html": scanPage }[path.extname(file)];
  try {
    return (await scanFile(file, source)).map((hit) => ({ file, ...hit }));
  } catch (error) {
    return [{ file, rule: null, line: error.line || 1, message: error.message }];
  }
}

// html-validate can't read this page: a quote inside an attribute isn't escaped.
const UNREADABLE = ["weeks/w01/d5.html"];
const NOT_SITE_CODE = ["assets/js/archive", "assets/vendor", "brief-pipeline", "docs", "next/vendor", "node_modules", "tests", "tools"];
function siteFiles(root, folder = "") {
  return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const file = path.posix.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name.startsWith(".") || NOT_SITE_CODE.includes(file) ? [] : siteFiles(root, file);
    return /\.(m?js|css|html)$/.test(entry.name) && !UNREADABLE.includes(file) ? [file] : [];
  });
}

async function scanSite(root) {
  const found = [];
  for (const file of siteFiles(root)) found.push(...await scan(file, fs.readFileSync(path.join(root, file), "utf8")));
  return found;
}

module.exports = { RULES, scan, scanSite };

if (require.main === module) {
  scanSite(process.cwd()).then((found) => console.log(JSON.stringify(found)));
}
