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
  for (const f of ["env.py", "standin_splitter.py", "browser_bedrock.py"]) assert.ok(fs.existsSync(path.join(NEXT, "runner/py", f)), f);
});

test("the learner's key stays in page memory: no storage, cookies, globals or logging", () => {
  assert.doesNotMatch(js, /localStorage|sessionStorage|document\.cookie|indexedDB/);
  assert.doesNotMatch(js, /console\.(log|info|warn|error)/);
  assert.doesNotMatch(js, /window\.\w*[kK]ey\s*=/);
  assert.match(js, /let lessonKey = "";/);
  assert.match(js, /addEventListener\("pagehide", \(\) => \{ lessonKey = ""; \}\)/);
  assert.match(js, /registerJsModule\("lesson_key", \{ get: \(\) => lessonKey \}\)/);
});

test("the runner reaches only the pinned CDN; the key goes only to Bedrock", () => {
  const hosts = new Set((js.match(/https:\/\/[a-z0-9.-]+/g) || []).map((u) => u.slice(8)));
  assert.deepEqual([...hosts], ["cdn.jsdelivr.net"]);
  assert.match(js, /monaco-editor@0\.52\.2/);
  assert.match(js, /pyodide@314\.0\.8/);
  assert.match(js, /MONACO_SRI = "sha384-/);
  assert.match(js, /PYODIDE_SRI = "sha384-/);
  const py = read("runner/py/browser_bedrock.py");
  const pyHosts = new Set((py.match(/https:\/\/[^/"]+/g) || []));
  assert.deepEqual([...pyHosts], ["https://bedrock-runtime.{self.region}.amazonaws.com"]);
  assert.doesNotMatch(py, /print\(/);
});
