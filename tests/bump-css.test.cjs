"use strict";
// bump-css.sh rewrites a version in every page. Once it ran on from a file name in a comment and deleted part of a page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const BUILDER = "docs/workflows/build-capstone-routes.cjs";

test("AC-BUMP: only links change, a comment that names the file keeps its page, and the page builder follows", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bump-"));
  const put = (name, text) => { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), text); };
  const page = (v) => `<link rel="stylesheet" href="assets/css/style.css${v}">\n<style>/* as in assets/css/style.css?v=1 so\n it stays */ .a{top:0}</style>\n<div class="topbar"></div>\n`;
  put("page.html", page("?v=20261203-pnb"));
  put("weeks/new.html", page("").replace("assets/", "../assets/"));
  put(BUILDER, '<link rel="stylesheet" href="../../assets/css/style.css?v=20261203-pnb">');
  fs.copyFileSync(path.join(ROOT, "bump-css.sh"), path.join(dir, "bump-css.sh"));
  execFileSync("bash", ["bump-css.sh", "20270102"], { cwd: dir });
  const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
  assert.equal(read("page.html"), page("?v=20270102"));
  assert.equal(read("weeks/new.html"), page("?v=20270102").replace("assets/", "../assets/"));
  assert.match(read(BUILDER), /style\.css\?v=20270102">/);
});
