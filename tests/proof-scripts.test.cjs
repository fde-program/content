"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PROOF = path.join(__dirname, "..", "docs", "pilot", "proof");
const load = () => import(path.join(PROOF, "serve.mjs"));

test("the proof scripts' file server gives out files in its folder and nothing outside it", async () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), "serve-")), root = path.join(top, "site");
  try {
    fs.mkdirSync(path.join(root, "next"), { recursive: true });
    fs.mkdirSync(path.join(top, "site-other"));
    fs.writeFileSync(path.join(root, "next", "a b.html"), "inside");
    fs.writeFileSync(path.join(top, "secret.txt"), "outside");
    fs.writeFileSync(path.join(top, "site-other", "x.txt"), "outside");
    const { files } = await load();
    const ask = (url, change) => {
      const got = {};
      files(root, { html: "text/html" }, change)({ url }, { writeHead: (s, h) => Object.assign(got, { status: s, type: h && h["content-type"] }), end: (b) => { got.body = b && b.toString(); } });
      return got;
    };
    assert.deepEqual(ask("/next/a%20b.html?v=1"), { status: 200, type: "text/html", body: "inside" });
    assert.equal(ask("/next/a%20b.html", (f, b) => f.endsWith("a b.html") ? b.toString().toUpperCase() : b).body, "INSIDE");
    for (const url of ["/", "/next", "/none.html", "/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/../site-other/x.txt", "/%00", "/%"]) {
      const got = ask(url);
      assert.equal(got.status, 404, url);
      assert.equal(got.body, undefined, url);
    }
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});

test("a proof script's filter is plain words, with | for either", async () => {
  const { chosen } = await load();
  assert.deepEqual(["", "home", "desk|home", "(", ".*"].map((only) => chosen(only, "home-390")), [true, true, true, false, false]);
});

/* These older proofs have their own server, and each already stays in its folder. */
const OWN = ["pr-254/harness.mjs", "pr-255/harness.mjs", "pr-moved-review/e2e.mjs", "skip-codex/e2e.mjs"];
test("a proof script uses the shared server and filter instead of a copy", () => {
  const scripts = fs.readdirSync(PROOF, { recursive: true }).filter((f) => /\.[mc]?js$/.test(f) && f !== "serve.mjs");
  assert.ok(scripts.length > 20);
  const read = (f) => fs.readFileSync(path.join(PROOF, f), "utf8");
  assert.deepEqual(scripts.filter((f) => /createServer\((?!(?:files|serve)\()/.test(read(f)) && !OWN.includes(f.split(path.sep).join("/"))), [], "use files() from docs/pilot/proof/serve.mjs");
  assert.deepEqual(scripts.filter((f) => /new RegExp\(\s*(only|process\.argv)/.test(read(f))), [], "use chosen() from docs/pilot/proof/serve.mjs");
});
