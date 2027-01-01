#!/usr/bin/env node
/* week-lock.cjs: the lines after the open-weeks.js tag. They try the file once more, and if it still fails, run
   week-lock.part.js, which keeps a locked week shut and an open one open. Every lesson gets them through lesson.tpl.html
   (@WEEK_LOCK@); this writes them into the other learner pages that load open-weeks.js.
   Run: node next/tools/week-lock.cjs          (writes)
        node next/tools/week-lock.cjs --check  (exits 1 if a page is out of date; the tests run this) */
"use strict";
const fs = require("fs");
const path = require("path");

const TAG = '<script src="open-weeks.js"></script>\n', FIRST = "<script>window.FDE_softenLockedLinks || ";
const PAGES = ["index.html", "progress.html", "certifications.html", "client-lead.html", "ai-interview.html"];
const part = fs.readFileSync(path.join(__dirname, "week-lock.part.js"), "utf8")
  .replace(/\/\*[\s\S]*?\*\/\n/, "").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("//")).join(" ");
const WEEK_LOCK = TAG + FIRST + "!document.write || document.write('<script src=\"open-weeks.js\"><\\/script>');</script>\n<script>" + part + "</script>\n";
module.exports = { WEEK_LOCK, PAGES };

if (require.main === module) {
  let stale = 0;
  for (const f of PAGES) {
    const p = path.join(__dirname, "..", f), cur = fs.readFileSync(p, "utf8");
    const at = cur.indexOf(TAG), rest = cur.slice(at + TAG.length);
    if (at < 0) throw new Error(f + " no longer loads open-weeks.js");
    const body = cur.slice(0, at) + WEEK_LOCK + (rest.startsWith(FIRST) ? rest.split("\n").slice(2).join("\n") : rest);
    if (cur === body) continue;
    if (process.argv.includes("--check")) { stale++; console.error(f + " is out of date: run node next/tools/week-lock.cjs"); }
    else { fs.writeFileSync(p, body); console.log("wrote " + f); }
  }
  if (stale) process.exit(1);
}
