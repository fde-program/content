/* In-page code runner (next/runner/): Week 2 Day 1 carries it, the key never leaves page memory,
   and every file an exercise names is shipped. The Python checks themselves run in tests/test_runner_w02d1.py. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const NEXT = path.join(__dirname, "..", "next");
const read = (p) => fs.readFileSync(path.join(NEXT, p), "utf8");
const js = read("runner/runner.js").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("Week 2 Day 1 has the split and ask runners, after the overlap chapter's prose", () => {
  const html = read("w02d1.html");
  const sec = html.slice(html.indexOf('id="overlap-stitching-context-across"'));
  const end = sec.indexOf("</section>");
  assert.ok(sec.indexOf('id="run-split"') > 0 && sec.indexOf('id="run-split"') < end, "split runner sits in the overlap chapter");
  assert.ok(sec.indexOf('id="run-ask"') > sec.indexOf('id="run-split"') && sec.indexOf('id="run-ask"') < end, "ask runner follows it");
  assert.match(html, /<link rel="stylesheet" href="runner\/runner\.css">/);
  assert.match(html, /<script src="runner\/runner\.js" defer><\/script>/);
  assert.match(html, /type="password" autocomplete="off"/);
});

test("only days with a runner load the runner", () => {
  const days = fs.readdirSync(NEXT).filter((f) => /^w\d\dd\d\.html$/.test(f));
  const withRunner = days.filter((f) => read(f).includes("runner/runner.js"));
  assert.deepEqual(withRunner, ["w02d1.html"]);
});

test("every file an exercise names exists, and each exercise ships its checks", () => {
  for (const day of fs.readdirSync(path.join(NEXT, "runner/ex"))) {
    const ex = JSON.parse(read(`runner/ex/${day}/exercise.json`));
    assert.ok(fs.existsSync(path.join(NEXT, `runner/ex/${day}/checks.py`)), day + " checks.py");
    for (const [name, part] of Object.entries(ex.parts)) {
      for (const f of part.files) assert.ok(fs.existsSync(path.join(NEXT, `runner/ex/${day}/${f}`)), `${day} ${name}: ${f}`);
      if (part.key) assert.ok(ex.saved && ex.saved.whole && ex.saved.cut, day + " has saved answers for when no live call runs");
    }
    for (const f of ex.readOnly || []) assert.ok(Object.values(ex.parts).some((p) => p.files.includes(f)), day + " read-only file is shown: " + f);
  }
  for (const f of ["env.py", "standin_splitter.py", "browser_gateway.py"]) assert.ok(fs.existsSync(path.join(NEXT, "runner/py", f)), f);
});

test("the learner's key stays in page memory: no storage, cookies, globals or logging", () => {
  assert.doesNotMatch(js, /localStorage|sessionStorage|document\.cookie|indexedDB/);
  assert.doesNotMatch(js, /console\.(log|info|warn|error)/);
  assert.doesNotMatch(js, /window\.\w*[kK]ey\s*=/);
  assert.match(js, /let lessonKey = "";/);
  assert.match(js, /addEventListener\("pagehide", \(\) => \{ lessonKey = ""; \}\)/);
  assert.match(js, /registerJsModule\("lesson_key", \{ get: \(\) => lessonKey \}\)/);
});

test("the runner reaches only our own host; the key goes only to the FDE gateway", () => {
  const media = JSON.parse(fs.readFileSync(path.join(NEXT, "tools", "media.json"), "utf8")).base;
  const hosts = new Set((js.match(/https:\/\/[a-z0-9.-]+/g) || []).map((u) => u.slice(8)));
  assert.deepEqual([...hosts], [new URL(media).host], "runner.js names only the lesson video host");
  assert.match(js, /const RUNTIME = "https:\/\/videos\.jestercharles\.com\/runtime\/";/);
  assert.match(js, /packageBaseUrl: PYODIDE/, "Pyodide packages come from our host, not Pyodide's default CDN");
  for (const f of ["env.py", "standin_splitter.py"]) assert.doesNotMatch(read("runner/py/" + f), /https?:\/\//, f + " names no address");
  const py = read("runner/py/browser_gateway.py");
  const pyHosts = new Set((py.match(/https:\/\/[^/"]+/g) || []));
  assert.deepEqual([...pyHosts], ["https://fde-backend.jestercharles.workers.dev"]);
  assert.match(py, /headers=\{"x-api-key": key,/, "the key goes in the request header, never the URL");
  assert.doesNotMatch(py, /print\(/);
});

test("runner.js, env.py and tools/runner-runtime/runtime.json pin the same files", () => {
  const M = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "tools", "runner-runtime", "runtime.json"), "utf8"));
  const media = JSON.parse(fs.readFileSync(path.join(NEXT, "tools", "media.json"), "utf8")).base;
  assert.equal(M.host, media);
  assert.equal(M.prefix, "runtime/");
  const k = (name) => (js.match(new RegExp("const " + name + ' = (?:RUNTIME \\+ )?"([^"]+)"')) || [])[1];
  assert.equal(k("MONACO"), M.monaco.dir + "min");
  assert.equal(k("PYODIDE"), M.pyodide.dir);
  assert.equal(k("WHEELS"), M.wheels.dir);
  assert.equal(k("MONACO_SRI"), M.monaco.sri["min/vs/loader.js"]);
  assert.equal(k("PYODIDE_SRI"), M.pyodide.sri["pyodide.js"]);
  assert.ok(M.monaco.files.some((f) => f.path === "min/vs/loader.js") && M.pyodide.core.some((f) => f.path === "pyodide.js"));
  const env = read("runner/py/env.py");
  const pkgs = JSON.parse(env.match(/PYODIDE_PKGS = (\[[^\]]*\])/)[1]);
  assert.deepEqual(pkgs, M.pyodide.packages.map((p) => p.name).filter((n) => n !== "micropip"));
  const wheels = [...env.matchAll(/\("([^"]+\.whl)", "([0-9a-f]{64})"\)/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(wheels, M.wheels.files.map((w) => [w.path, w.sha256]));
  const all = [...M.monaco.files, ...M.pyodide.core, ...M.pyodide.packages, ...M.wheels.files];
  for (const f of all) assert.match(f.sha256, /^[0-9a-f]{64}$/, f.path);
  const mb = all.reduce((n, f) => n + f.size, 0) / 1e6;
  assert.ok(mb > 25 && mb < 40, "about 33 MB in all, got " + mb.toFixed(1));
});
