"use strict";
/* Fails when a file or style of a removed design comes back. retired.json lists them, and there is no baseline.
   Replaced something? Remove the old one in the same pull request and add it to the list. */
const fs = require("node:fs");
const path = require("node:path");

const LIST = JSON.parse(fs.readFileSync(path.join(__dirname, "retired.json"), "utf8"));
const SKIP = new Set([".git", ".claude", ".audit-release", "node_modules", "docs", "tests", "vendor"]);
const HELP = "It belongs to a design that was removed. Use what replaced it (DESIGN.md), or take it off tools/lint/retired.json and say why in the pull request.";

// Every stylesheet the site can serve, and every page, for the styles written inside it.
function sheets(root, dir = "") {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const name = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) return SKIP.has(e.name) ? [] : sheets(root, name);
    return /\.(css|html)$/.test(e.name) ? [name] : [];
  });
}
const lines = (text) => text.replace(/[^\n]/g, "");
// What isn't a style is blanked and keeps its line breaks, so the line number is right.
function styles(file, text) {
  const css = file.endsWith(".css") ? text : text.replace(/([\s\S]*?)(<style[^>]*>([\s\S]*?)<\/style>|$)/g, (_, before, tag, body) => lines(before) + (body || ""));
  return css.replace(/\/\*[\s\S]*?\*\//g, lines);
}

function retired(root) {
  const found = [];
  const exists = (f) => fs.existsSync(path.join(root, f));
  for (const [name, why] of Object.entries(LIST.files)) if (exists(name)) found.push(`${name}: retired file. ${why}`);
  const classes = new Set(Object.values(LIST.classes).flat());
  for (const file of sheets(root)) {
    styles(file, fs.readFileSync(path.join(root, file), "utf8")).split("\n").forEach((line, i) => {
      for (const [, dot, word] of line.matchAll(/\.([A-Za-z_][\w-]*)|\[class[~*^|]?=["']?([\w-]+)/g)) {
        const name = dot || word;
        if (classes.has(name)) found.push(`${file}:${i + 1}: retired style .${name}`);
      }
    });
  }
  return found;
}

module.exports = { retired, HELP };
