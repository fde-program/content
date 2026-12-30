"use strict";
const path = require("node:path");
const load = require("node:module").createRequire(path.join(process.env.FDE_LINT_MODULES, "index.js"));
const js = load("@eslint/js");
const globals = load("globals");

const rules = {
  ...js.configs.recommended.rules,
  "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
  "no-empty": ["error", { allowEmptyCatch: true }],
};

module.exports = [
  { ignores: ["next/vendor/**"] },
  // Some browser scripts also export to Node, so the tests can load them.
  { files: ["next/**/*.js", "assets/js/**/*.js"], languageOptions: { sourceType: "script", globals: { ...globals.browser, module: "readonly", require: "readonly" } }, rules },
  { files: ["next/board/**/*.js", "next/window3d.js"], languageOptions: { sourceType: "module" } },
  { files: ["next/**/*.cjs"], languageOptions: { sourceType: "commonjs", globals: globals.node }, rules },
];
