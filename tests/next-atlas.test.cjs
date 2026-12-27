"use strict";
// The Mindset atlas: the notes written into the page, one address each, and a 3D map drawn from the same words.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { pathToFileURL } = require("node:url");
const { openPage, readRepo, ROOT, Document, StyleModel, parseStylesheet, contrast, composite, hexRgb } = require("./support/page-model.cjs");

const RUN = ["atlas.js", "data.js", "pages.js", "shell.js", "learner.js"];
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const slug = (a) => a.getAttribute("href").replace("#at-", "");
const html = () => readRepo("next/atlas.html");

// The parts, their notes, and the notes under a note.
const TREE = {
  "what-is-fde": ["one-sentence", ["inversion", "full-context", "not-a-consultant"], "why-now", "delivery-arc"],
  mindset: ["six-traits", "principles", "core-moves", "traps", "ai-default", "direction-check"],
  scenarios: ["just-a-chatbot", "demo-crash", "elegant-rebuild"],
  decomposition: ["hierarchy", "ba-engineer-split", ["wish-to-subtasks", "worked-epic", "worked-stories", "worked-subtasks"], "ai-decomposition"],
  appmod: ["why-modernize", "four-step-method", ["spec-driven", "why-sdd", "sdd-loop", "sdd-mainstream"], "target-state", "strangler-fig", "feature-parity", "analyze-codebase", "co-pilot", "done"],
  graphs: ["context-stack", ["knowledge-or-context", "decision-event", "analyst-signal"], "vector-limits", "system-graph"],
  resources: ["watch-first", "read-mindset", "read-graphs", "read-modernization"],
};
const ORDER = Object.entries(TREE).flatMap(([part, notes]) => [part, ...notes.flat()]);
// the source addresses the page before this one gave out: at-<part>-s1 to -sN
const OLD_SOURCES = { "what-is-fde": 4, mindset: 3, scenarios: 2, decomposition: 4, appmod: 7, graphs: 4, resources: 21 };
// A fingerprint of each note's words. A new one means the words changed: read them against their source, then update it.
const WORDS = {
  start: "b927592b", "what-is-fde": "ecbdcbf4", "one-sentence": "494ec948", inversion: "72b2ccc2", "full-context": "cca89363",
  "not-a-consultant": "100f9ba0", "why-now": "8361be71", "delivery-arc": "ccb01d2f", mindset: "cf6f5abe", "six-traits": "9f672e9f",
  principles: "1612715e", "core-moves": "3237d3cc", traps: "c3cc6d0c", "ai-default": "e0c70206", "direction-check": "3d1e2a2d", scenarios: "6afc1f30",
  "just-a-chatbot": "840e82c0", "demo-crash": "382b0d5e", "elegant-rebuild": "85ba0ab2", decomposition: "73ff5e16", hierarchy: "5b1cfe32",
  "ba-engineer-split": "77574bc4", "wish-to-subtasks": "cd37fb4c", "worked-epic": "bae2db27", "worked-stories": "9d9c82cc",
  "worked-subtasks": "27f01405", "ai-decomposition": "75724163", appmod: "ad765284", "why-modernize": "cfe91bfc", "four-step-method": "2d626d18",
  "spec-driven": "8ab07643", "why-sdd": "4896c96e", "sdd-loop": "6d693846", "sdd-mainstream": "caf73328", "target-state": "9a6ee613",
  "strangler-fig": "0f385005", "feature-parity": "168d0a2f", "analyze-codebase": "747f7994", "co-pilot": "cf6f222a", done: "d27bfbcf",
  graphs: "5c1e4d62", "context-stack": "59ccd0bd", "knowledge-or-context": "87b66a34", "decision-event": "3ad05653", "analyst-signal": "a44a23d8",
  "vector-limits": "08d6697a", "system-graph": "e0f96115", resources: "786a3eac", "watch-first": "f7cc3c33", "read-mindset": "9a1f3b85",
  "read-graphs": "add6dabe", "read-modernization": "627a2cab",
};
const LISTED = ", so here is the same atlas as a list.", AGAIN = LISTED + " “Show the map” tries again.";

const last = (list) => list[list.length - 1];
// real: (window) => the map's own module, in place of the one that only notes what it is asked
async function open({ hash = "", webgl = true, map = "ok", real = null, ...rest } = {}) {
  const calls = [];
  const imports = async (target, window) => {
    calls.push(["import", target]);
    if (mode.map === "fails") throw new Error("the module did not load");
    if (mode.map === "never") return new Promise((ok) => { mode.arrive = () => ok(stub); });
    return real ? real(window) : stub;
  };
  const stub = { createAtlasMap: (stage, world, on) => {
      if (mode.map === "throws") throw new Error("no context");
      calls.push(["create", world, on]);
      return { show: (id, how) => calls.push(["show", id, how.animate]), stop: () => calls.push(["stop"]) };
  } };
  const mode = { map };
  const page = await openPage("next/atlas.html", { run: RUN, identity: { role: "learner", name: "Avery Example" }, hash, webgl, imports, ...rest });
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.calls = calls;
  page.mode = mode;
  page.says = () => words(page.$("#at-flat"));
  page.did = (what) => calls.filter((c) => c[0] === what);
  page.at = () => page.window.location.hash;
  page.view = () => page.$(".at").getAttribute("data-view");
  page.open = () => page.$$(".at-sec").filter((s) => !s.hidden).map((s) => s.id.replace("at-", ""));
  page.link = (id, where = ".at-outline") => page.$(`${where} a[href="#at-${id}"]`);
  page.focused = (node, why) => assert.ok(node && page.doc.activeElement === node, why);
  await page.wait(100);   // the map waits for a quiet moment after the page has loaded
  await page.settle();
  return page;
}
const isList = (page, why) => {
  assert.equal(page.view(), "list", why);
  assert.equal(page.$(".at-stage").hidden, true, why + ": no empty box");
  assert.equal(page.$$(".at-outline a").length, ORDER.length, why + ": every part and note is in the list");
};

test("AC-ATLAS-NOTES: the page holds every part and note once, in one order, in the outline and in the text", () => {
  const doc = new Document(html());
  const secs = doc.querySelectorAll(".at-sec").filter((s) => s.id !== "at-start");
  assert.deepEqual(secs.map((s) => s.id.replace("at-", "")), ORDER);
  assert.equal(ORDER.length, 51);
  const outline = doc.querySelectorAll(".at-part").map((box) => [slug(box.querySelector("h2 a")), box.children[1].children.map((li) => { const a = li.querySelectorAll("a").map(slug); return a.length > 1 ? a : a[0]; })]);
  assert.deepEqual(Object.fromEntries(outline), TREE);
  for (const a of doc.querySelectorAll('.at a[href^="#at-"]')) {
    const heading = doc.getElementById("at-" + slug(a)).querySelector("h2");
    assert.equal(words(a), words(heading), "a link says the name of the note it opens");
  }
  const ids = doc.querySelectorAll("[id]").map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length, "no address is used twice");
});

test("AC-ATLAS-NOTES: every mark in a note opens the source with that number under the same note", () => {
  const doc = new Document(html()), urls = new Set(), none = [];
  let marks = 0;
  for (const sec of doc.querySelectorAll(".at-sec")) {
    const list = sec.querySelector(".at-srcs"), sources = list ? list.children.map((li) => li.querySelector("a")) : [], used = new Set();
    for (const a of sec.querySelectorAll(".at-src")) {
      const n = Number(words(a)), to = sources[n - 1];
      assert.ok(to, sec.id + " has a source " + n);
      assert.equal(a.getAttribute("href"), to.getAttribute("href"), sec.id + " mark " + n);
      assert.equal(a.getAttribute("aria-label"), `Source ${n}, ${words(to)}`);
      used.add(n); marks++;
    }
    assert.equal(used.size, sources.length, sec.id + " uses each source it lists");
    sources.forEach((a) => { urls.add(a.getAttribute("href")); assert.equal(a.getAttribute("rel"), "noopener"); });
    if (!sources.length) none.push(sec.id.replace("at-", ""));
  }
  assert.deepEqual([urls.size, marks], [22, 116]);
  assert.deepEqual(none, ["start", "what-is-fde", "mindset", "scenarios", "decomposition", "wish-to-subtasks", "worked-subtasks", "appmod", "four-step-method", "target-state", "graphs"].concat("resources"), "a part, or a note that states no outside claim");
});

test("AC-ATLAS-NOTES: no word or number in a note changes by accident", () => {
  const doc = new Document(html()), print = (s) => crypto.createHash("sha256").update(words(s)).digest("hex").slice(0, 8);
  assert.deepEqual(Object.fromEntries(doc.querySelectorAll(".at-sec").map((s) => [s.id.replace("at-", ""), print(s)])), WORDS);
});

test("AC-ATLAS-NOTES: the page doesn't say more about its sources than is true, and names who is in the video", () => {
  const text = words(new Document(html()).querySelector("main"));
  assert.doesNotMatch(text, /every (claim|note|sentence)|all (claims|notes) (are|have|link)|backed by a citation/i);
  assert.ok(text.includes("Most notes on this map link to their sources. A few have none."));
  assert.ok(text.includes("The FDE Playbook with Bob McGrew"));
});

test("AC-ATLAS-NOTES: the viewpoints are all there, and no sentence lost its arrow", () => {
  const doc = new Document(html()), text = words(doc.querySelector("main"));
  const views = Object.fromEntries(doc.querySelectorAll(".at-sec").filter((s) => s.querySelector("dl")).map((s) => [s.id.replace("at-", ""), s.querySelectorAll("dt").length]));
  assert.deepEqual(views, { "six-traits": 3, "direction-check": 2, "just-a-chatbot": 4, "demo-crash": 3, "elegant-rebuild": 3, "ba-engineer-split": 3, "spec-driven": 2, done: 3, "vector-limits": 3 });
  assert.doesNotMatch(text, / {2}|\bbranch\b|epicstorytask|not in this draft|,,|\u2192|\u2194/);
  for (const say of ["Large body of work, split into many stories", "generate hierarchies of epics, stories and tasks", "Entity A, through Relationship C, to Entity B.", "from requirements to design to tasks"]) assert.ok(text.includes(say), say);
});

test("AC-ATLAS-NOTES: the map is given the page's own words and joins, and neither script holds a copy", async () => {
  const page = await open(), world = JSON.parse(JSON.stringify(page.did("create")[0][1]));
  assert.deepEqual(world.parts.map((p) => [p.id, p.notes]), Object.entries(TREE).map(([part, notes]) => [part, notes.map((n) => [n].flat()[0])]));
  for (const p of [...world.parts, ...Object.entries(world.notes).map(([id, n]) => ({ id, ...n }))]) assert.equal(p.t, page.$(`#at-${p.id} h2`).textContent);
  assert.deepEqual(world.lines.map((l) => [...l].sort().join(" ")).sort(), ["appmod decomposition", "decomposition graphs", "decomposition mindset", "mindset scenarios", "mindset what-is-fde"]);
  const far = Object.entries(world.notes).filter(([, n]) => n.far.length);
  far.forEach(([id, n]) => n.far.forEach((to) => assert.ok(world.notes[to].far.includes(id), `${id} and ${to} are joined both ways`)));
  assert.equal(far.reduce((sum, [, n]) => sum + n.far.length, 0) / 2, 8);
  assert.deepEqual([world.notes["worked-epic"].up, world.notes["wish-to-subtasks"].deep.length], ["wish-to-subtasks", 3]);
  for (const f of ["next/atlas.js", "next/board/atlas-map.js", "next/board/atlas-solids.js"]) {
    const code = readRepo(f);
    Object.values(world.notes).forEach((n) => assert.ok(!code.includes(n.t), `${f} repeats “${n.t}”`));
  }
});

test("AC-ATLAS-LINKS: every part and note opens at its own address, alone, with focus on it", async () => {
  const page = await open();
  assert.deepEqual([page.open(), page.at()], [["start"], ""]);
  for (const id of ORDER) {
    page.link(id).click();
    assert.deepEqual([page.open(), page.at()], [[id], "#at-" + id]);
    page.focused(page.$(`#at-${id} h2`), id);
    assert.equal(page.doc.title, words(page.$(`#at-${id} h2`)) + " | Mindset atlas | FDE program");
    assert.deepEqual(page.$$(".at-outline [aria-current]").map(slug), [id], "the list marks where you are");
    assert.equal(last(page.did("show"))[1], id, "and the map goes there");
  }
  for (const id of ["mindset", "worked-stories"]) assert.deepEqual((await open({ hash: "#at-" + id })).open(), [id], "a shared link or a reload");
});

test("AC-ATLAS-LINKS: whatever opens comes into view, from the map, the list, Back and a source link", async () => {
  const page = await open(), seen = [];
  for (const el of page.$$(".at-sec h2, .at-srcs li")) el.scrollIntoView = (how) => seen.push([el, how.block]);
  const shown = (el, block, why) => { const [to, how] = seen.pop() || []; assert.ok(to === el, why); assert.equal(how, block, why); };
  assert.equal(page.window.history.scrollRestoration, "manual", "Back does not scroll away again");
  page.link("mindset").click();
  shown(page.$("#at-mindset h2"), "nearest", "from the map");
  page.link("traps", "#at-mindset").click();
  shown(page.$("#at-traps h2"), "nearest", "from a note");
  page.window.history.back();
  shown(page.$("#at-mindset h2"), "nearest", "Back");
  page.$(".at-back").click();
  shown(page.$("#at-start h2"), "nearest", "the whole map");
  await page.goToHash("#at-mindset-s2");
  shown(page.$("#at-mindset-s2"), "center", "a source");
  const goes = page.did("show").length, other = page.$("#at-mindset-s2").parentNode.children[0].id;
  if (other !== "at-mindset-s2") { await page.goToHash("#" + other); assert.equal(page.did("show").length, goes, "another source in the open note leaves the map alone"); }
});

test("AC-ATLAS-LINKS: a note opened by its address is in view once the page has loaded", async () => {
  const seen = [], real = Document.prototype.getElementById;
  // each heading reports itself from the moment the page is read
  Document.prototype.getElementById = function (id) { const el = real.call(this, id), h = el && el.querySelector("h2"); if (h) h.scrollIntoView = (how) => seen.push([this.readyState, id, how.block]); return el; };
  try { await open({ hash: "#at-traps" }); } finally { Document.prototype.getElementById = real; }
  assert.deepEqual(seen, [["complete", "at-traps", "nearest"]]);
});

test("AC-ATLAS-LINKS: a wide table can be reached and scrolled with the keyboard", async () => {
  const boxes = (await open()).$$(".at .rd-table-wrap");
  assert.ok(boxes.length);
  for (const box of boxes) assert.deepEqual([box.getAttribute("tabindex"), box.getAttribute("role"), /^Table, ./.test(box.getAttribute("aria-label"))], ["0", "region", true]);
});

test("AC-ATLAS-LINKS: every address the page before this one gave out still lands on the same source", async () => {
  const doc = new Document(html());
  for (const [part, count] of Object.entries(OLD_SOURCES)) for (let n = 1; n <= count; n++) {
    const li = doc.getElementById(`at-${part}-s${n}`);
    assert.ok(li && li.parentNode.className === "at-srcs", `at-${part}-s${n}`);
    const home = li.closest(".at-sec").id.replace("at-", "");
    assert.ok([part, ...TREE[part].flat()].includes(home), `at-${part}-s${n} is in its own part`);
  }
  const page = await open({ hash: "#at-appmod-s3" }), li = page.$("#at-appmod-s3");
  assert.deepEqual(page.open(), [li.closest(".at-sec").id.replace("at-", "")]);
  page.focused(li, "the source itself");
  await page.goToHash("#at-mindset-s2");
  page.focused(page.$("#at-mindset-s2"), "and when it is typed on the open page");
  for (const [file, to] of [["next/client-lead.js", "mindset"]]) assert.ok(readRepo(file).includes("atlas.html#at-" + to) && ORDER.includes(to), file);
});

test("AC-ATLAS-LINKS: Back and Forward go through what was opened, and an address that is not ours is left alone", async () => {
  const page = await open();
  page.link("mindset").click();
  page.link("six-traits").click();
  page.link("demo-crash", "#at-six-traits .at-joined").click();
  const seen = [page.open()[0]];
  for (const step of ["back", "back", "back", "forward", "forward"]) { page.window.history[step](); seen.push(page.open()[0]); }
  assert.deepEqual(seen, ["demo-crash", "six-traits", "mindset", "start", "mindset", "six-traits"]);
  await page.goToHash("#main");
  assert.deepEqual(page.open(), ["six-traits"], "Skip to content does not close the note");
  for (const bad of ["#at-nope", "#at-start", "#%E0%A4%A"]) assert.deepEqual((await open({ hash: bad })).open(), ["start"], bad);
});

test("AC-ATLAS-LINKS: Back on the map goes one level up, by button or Escape, and a Ctrl or Cmd click is the browser's", async () => {
  const page = await open({ hash: "#at-worked-epic" }), back = page.$(".at-back");
  assert.equal(words(back), "Back to From a wish to subtasks, worked through");
  back.click();
  assert.deepEqual([page.open(), words(back)], [["wish-to-subtasks"], "Back to Decomposition"]);
  page.$("#at-wish-to-subtasks h2").dispatch("keydown", { key: "Escape" });
  assert.deepEqual([page.open(), words(back)], [["decomposition"], "Whole map"]);
  back.click();
  assert.deepEqual([page.open(), page.at(), back.hidden], [["start"], "", true]);
  for (const held of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    assert.equal(page.link("mindset").dispatch("click", held).defaultPrevented, false);
    assert.deepEqual(page.open(), ["start"], JSON.stringify(held));
  }
  page.link("mindset").click(); page.$("#at-switch").click();
  page.$("#at-mindset h2").dispatch("keydown", { key: "Escape" });
  assert.deepEqual(page.open(), ["mindset"], "in the list Escape does nothing");
});

test("AC-ATLAS-LIST: with no scripts the page is the outline and every note, readable down the page", () => {
  const doc = new Document(html());
  const css = ["shell.css", "learner.css", "atlas.css"].map((f) => parseStylesheet(readRepo("next/" + f)).filter((r) => !r.media.length));
  const screen = new StyleModel(css);
  assert.ok(doc.querySelector(".at-stage").hidden && doc.querySelector("#at-switch").hidden, "nothing that needs a script shows");
  assert.equal(doc.querySelectorAll(".at-sec").filter((s) => s.hidden).map((s) => s.id).join(), "at-start");
  for (const q of [".at-outline", "#at-traps", "#at-traps h2"]) assert.notEqual(screen.computed(doc.querySelector(q), "display"), "none", q);
});

test("AC-ATLAS-LIST: no WebGL, a module that fails, one that throws and a lost map all give the list and say why", async () => {
  for (const [why, opts, say, tried] of [["no WebGL", { webgl: false }, "The 3D map can’t load on this device" + LISTED, 0], ["failed", { map: "fails" }, "The 3D map didn’t load" + AGAIN, 1], ["threw", { map: "throws" }, "The 3D map didn’t load" + AGAIN, 1]]) {
    const page = await open({ ...opts, hash: "#at-traps" }), button = page.$("#at-switch");
    isList(page, why);
    assert.equal(page.says(), say, why);
    assert.equal(button.hidden, !tried, "a button only where another try can help");
    assert.equal(page.did("import").length, tried, why);
    assert.deepEqual(page.open(), ["traps"], "the note stays open");
    page.link("principles").click();
    assert.deepEqual([page.open(), page.at()], [["principles"], "#at-principles"]);
    if (!tried) continue;
    page.mode.map = "ok";
    button.click(); await page.settle();
    assert.deepEqual([page.view(), page.says(), page.did("create").length, last(page.did("show"))[1]], ["map", "", 1, "principles"], why + ": the next press brings the map");
    const [first, second] = page.did("import").map((c) => c[1]);
    assert.notEqual(first, second, "under a new address, because a browser may keep the failed one");
  }
  const page = await open({ hash: "#at-traps" });
  assert.equal(page.view(), "map");
  page.did("create")[0][2].lost();
  isList(page, "lost");
  assert.equal(page.says(), "The 3D map stopped" + AGAIN);
  assert.equal(page.did("stop").length, 1);
  assert.deepEqual(page.open(), ["traps"]);
});

test("AC-ATLAS-LIST: a map that is slow to arrive gives way to the list, and each press waits again with its own limit", async () => {
  const page = await open({ map: "never" }), button = page.$("#at-switch"), box = page.$(".at-stage");
  assert.equal(page.view(), "map");
  await page.wait(9000);
  assert.equal(page.view(), "map");
  await page.wait(1000);
  isList(page, "slow");
  assert.equal(page.says(), "The 3D map is taking too long" + AGAIN);
  assert.equal(words(button), "Show the map");
  const late = page.mode.arrive;
  button.click(); await page.settle();
  assert.deepEqual([page.view(), page.says(), box.classList.contains("is-drawn")], ["map", "", false], "it says it is drawing, not an empty box");
  late(); await page.settle();
  assert.equal(page.did("create").length, 0, "the try it gave up on draws nothing");
  await page.wait(10000);
  isList(page, "slow again");
  assert.equal(page.says(), "The 3D map is taking too long" + AGAIN);
  button.click(); button.click(); await page.settle();
  isList(page, "the learner went back to the list");
  await page.wait(10000);
  assert.equal(page.says(), "", "so nothing is said about the map");
  page.mode.map = "ok"; button.click(); await page.settle(); await page.wait(20000);
  assert.deepEqual([page.view(), page.did("create").length], ["map", 1], "and once it is there it stays");
});

test("AC-ATLAS-LIST: focus goes with the learner when the map goes away", async () => {
  const end = { lost: (page) => page.did("create")[0][2].lost(), "less motion": (page) => page.setReducedMotion(true) };
  for (const [why, go] of Object.entries(end)) for (const [held, to] of [["name", "traps"], ["back", ""]]) {
    const page = await open({ hash: "#at-traps" }), stage = page.$(".at-stage"), name = page.doc.createElement("a");
    name.href = "#at-traps"; stage.append(name);
    (held === "name" ? name : page.$(".at-back")).focus();
    go(page);
    isList(page, why);
    page.focused(to ? page.link(to) : page.$("#at-switch"), `${why}, from the ${held}`);
  }
  const page = await open({ hash: "#at-traps" });
  page.$("#at-traps h2").focus();
  end.lost(page);
  page.focused(page.$("#at-traps h2"), "focus that was in the note stays there");
});

test("AC-ATLAS-LIST: less motion opens the list and loads no 3D until the button asks for it", async () => {
  const page = await open({ reducedMotion: true });
  isList(page, "less motion");
  assert.equal(page.calls.length, 0);
  page.$("#at-switch").click();
  await page.settle();
  assert.deepEqual([page.view(), page.did("create").length, words(page.$("#at-switch"))], ["map", 1, "Show as a list"]);
  page.$("#at-switch").click();
  isList(page, "and back");
  assert.equal(words(page.$(".at-up")), "Whole list");
});

test("AC-ATLAS-LIST: text set to 125% or more opens the list, because names that size don't fit the map", async () => {
  for (const textSize of [20, 24]) isList(await open({ textSize }), textSize + "px text");
  assert.equal((await open({ textSize: 18 })).view(), "map");
});

test("AC-ATLAS-LIST: only one of the map and the list shows, and a finger can scroll and zoom the page from the map", async () => {
  const page = await open(), screen = new StyleModel(["shell.css", "learner.css", "atlas.css"].map((f) => parseStylesheet(readRepo("next/" + f)).filter((r) => !r.media.length)));
  assert.equal(screen.computed(page.$(".at-outline"), "display"), "none");
  const canvas = page.doc.createElement("canvas"); page.$(".at-stage").append(canvas);
  assert.equal(screen.computed(canvas, "touch-action"), "pan-y pinch-zoom");
  page.$("#at-switch").click();
  assert.notEqual(screen.computed(page.$(".at-outline"), "display"), "none");
});

test("AC-ATLAS-LIST: everything the map shows is a link in the list or the note", async () => {
  const page = await open(), world = page.did("create")[0][1];
  const links = (id) => page.$$(`#at-${id} a[href^="#at-"]`).map(slug);
  page.$$("#at-start a").map(slug).forEach((id, i) => assert.equal(id, Object.keys(TREE)[i]));
  for (const part of world.parts) {
    assert.deepEqual(links(part.id).slice(0, part.notes.length), [...part.notes], "notes in " + part.id);
    world.lines.filter((l) => l.includes(part.id)).flat().filter((id) => id !== part.id).forEach((id) => assert.ok(links(part.id).includes(id), `${part.id} names ${id}`));
  }
  for (const [id, n] of Object.entries(world.notes)) for (const to of [n.up, ...n.deep, ...n.far].filter(Boolean)) assert.ok(links(id).includes(to), `${id} names ${to}`);
  ORDER.slice(0, -1).forEach((id, i) => assert.equal(slug(page.$(`#at-${id} .at-next a`)), ORDER[i + 1]));
});

test("AC-ATLAS-LIST: printing gives the outline and every note, and none of the controls", async () => {
  const page = await open({ hash: "#at-traps" });
  const print = new StyleModel(["shell.css", "learner.css", "atlas.css"].map((f) => parseStylesheet(readRepo("next/" + f)).filter((r) => r.media.every((m) => m === "print")).map((r) => ({ ...r, media: [] }))));
  for (const id of ORDER) assert.notEqual(print.computed(page.$("#at-" + id), "display"), "none", id);
  assert.equal(print.computed(page.$(".at-outline"), "display"), "block", "the outline too");
  for (const q of [".at-stage", "#at-start", "#at-switch", ".at-next", ".at-up"]) assert.equal(print.computed(page.$(q), "display"), "none", q);
});

/* The real map, on the real three.js, with a renderer that counts what it draws. */
async function drawMap(options = {}) {
  let frames = [], now = 0, drawn = 0, scene = null, map = null;
  const seen = {}, watching = new Set(), ratios = [];
  const watch = (name) => class { constructor(fn) { seen[name] = fn; } observe() { watching.add(name); } disconnect() { watching.delete(name); } };
  const css = readRepo("next/shell.css"), theme = { map: css.slice(0, css.indexOf("@media (prefers-color-scheme: dark)")) };
  const token = (k) => { const m = new RegExp(k + ":\\s*([^;]+);").exec(theme.map); assert.ok(m, k + " is a token"); return m[1]; };
  const real = async (window) => {
    const doc = window.document, make = doc.createElement.bind(doc);
    const wide = { clientWidth: 900, clientHeight: 600, offsetWidth: 100, offsetHeight: 24, offsetLeft: 0, offsetTop: 0, scrollWidth: 0, setPointerCapture() {}, removeEventListener() {} };
    const dress = (node) => { Object.assign(node, wide); node.prepend ??= (...kids) => kids.reverse().forEach((k) => node.insertBefore(k, node.firstChild)); return node; };
    doc.createElement = (tag) => dress(make(tag));
    dress(doc.querySelector(".at-stage"));
    const env = {
      document: doc, devicePixelRatio: 2, matchMedia: window.matchMedia,
      getComputedStyle: () => ({ getPropertyValue: token }), IntersectionObserver: watch("seen"), ResizeObserver: watch("size"), MutationObserver: watch("theme"),
      requestAnimationFrame: (fn) => frames.push(fn), cancelAnimationFrame: () => { frames = []; },
    };
    const Renderer = class { constructor() { this.domElement = doc.createElement("canvas"); this.shadowMap = {}; } setPixelRatio(n) { ratios.push(n); } setSize() {} dispose() {} render(s) { drawn++; scene = s; } };
    const file = (f) => pathToFileURL(path.join(ROOT, f)).href, three = file("assets/vendor/three/0.170.0/build/three.module.min.js");
    // an import map is a page's; here the bare name is swapped for the file, and the renderer for the counting one
    const build = (f, more = "") => "data:text/javascript;base64," + Buffer.from(fs.readFileSync(path.join(ROOT, f), "utf8").replace('import * as THREE from "three";', `import * as T3 from "${three}"; const THREE = { ...T3, WebGLRenderer: globalThis.__atlas.Renderer }; const { ${Object.keys(env).join(", ")} } = globalThis.__atlas.env;`).replace(/"\.\/atlas-solids\.js"/, () => JSON.stringify(more))).toString("base64");
    globalThis.__atlas = { Renderer, env };
    const solids = build("next/board/atlas-solids.js"), { createAtlasMap } = await import(build("next/board/atlas-map.js", solids) + "#" + Math.random());
    return { createAtlasMap: (...given) => (map = createAtlasMap(...given)) };
  };
  const page = await open({ real, ...options }), doc = page.doc, stage = page.$(".at-stage");
  if (page.view() === "list") page.$("#at-switch").click();
  while (!stage.classList.contains("is-drawn")) await page.settle();
  const run = (n, ms = 16) => { const was = drawn; for (let i = 0; i < n; i++) { now += ms; const due = frames; frames = []; due.forEach((fn) => fn(now)); } return drawn - was; };
  const meshes = () => { const list = []; scene.traverse((o) => { if (o.isMesh) list.push(o); }); return list; };
  const places = () => JSON.stringify(meshes().map((o) => [o.position.toArray(), o.rotation.toArray().slice(0, 3)]));
  const colors = () => new Set(meshes().filter((o) => o.visible && o.material.color).map((o) => o.material.color.getHexString()));
  const names = () => page.$$(".at-names a").filter((a) => !a.hidden).map((a) => { const [x, y] = /translate\(([-\d.]+)px,([-\d.]+)px\)/.exec(a.style.transform).slice(1).map(Number); return { a, id: slug(a), x, y }; });
  const canvas = page.$(".at-stage canvas");
  const point = (type, [clientX, clientY], more = {}) => canvas.dispatch(type, { button: 0, isPrimary: true, pointerId: 1, pointerType: "mouse", clientX, clientY, ...more });
  // a name in the whole map stands right under its part
  const on = (id) => { const n = names().find((one) => one.id === id); return [n.x + 50, n.y - 10]; };
  return { page, doc, stage, map, canvas, run, meshes, places, colors, names, point, on, seen, watching, ratios, theme, css, pause: () => page.$(".at-pause") };
}
const covered = (names, w = 100, h = 24) => names.flatMap((a, i) => names.slice(i + 1).filter((b) => Math.abs(a.x - b.x) < w && Math.abs(a.y - b.y) < h).map((b) => a.id + " and " + b.id));

test("AC-ATLAS-MOTION: the map moves, and stops drawing when it is paused, hidden, off screen or shut", async () => {
  const m = await drawMap();
  m.run(200);
  const floating = m.places(), standing = JSON.stringify(m.names().map((n) => [n.id, n.x, n.y]));
  assert.equal(m.run(30), 30, "it moves by itself");
  assert.notEqual(m.places(), floating);
  assert.equal(JSON.stringify(m.names().map((n) => [n.id, n.x, n.y])), standing, "the names stand still beside the shapes that float");
  const button = m.pause();
  assert.deepEqual([button.hidden, button.getAttribute("aria-label")], [false, "Pause the motion"]);
  button.click();
  m.run(400);
  assert.equal(m.run(60), 0, "paused: nothing is drawn");
  assert.equal(button.getAttribute("aria-label"), "Start the motion");
  const still = m.places();
  m.map.show("mindset", { animate: true }); m.run(400);
  assert.notEqual(m.places(), still, "a paused map still goes where it is asked");
  assert.equal(m.run(60), 0, "and then rests");
  button.click();
  assert.equal(m.run(30), 30);
  m.seen.seen([{ isIntersecting: false }]); m.run(1);
  assert.equal(m.run(60), 0, "off screen, at once");
  m.seen.seen([{ isIntersecting: true }]);
  assert.equal(m.run(30), 30);
  m.doc.hidden = true; m.run(1);
  assert.equal(m.run(60), 0, "in a tab behind another, at once");
  m.doc.hidden = false; m.doc.dispatch("visibilitychange");
  assert.equal(m.run(30), 30);
  m.map.stop();
  assert.equal(m.run(60), 0, "taken away");
  assert.equal(m.stage.querySelector("canvas"), null);
  assert.deepEqual([...m.watching], [], "and it watches nothing any more");
});

test("AC-ATLAS-MOTION: less motion turned on while the map moves stops it, and no pause button is left", async () => {
  const m = await drawMap();
  m.run(30);
  m.page.setReducedMotion(true, () => m.run(1));
  isList(m.page, "less motion");
  m.page.$("#at-switch").click(); m.run(5);
  assert.deepEqual([m.page.view(), m.pause().hidden, m.run(60)], ["map", true, 0], "the map is there, still, with nothing to pause");
  const there = m.places();
  m.page.link("traps").dispatch("click", { detail: 1 }); m.run(1);
  const next = m.places(); m.run(60);
  assert.notEqual(next, there);
  assert.equal(m.places(), next, "and goes to a note at once");
  m.page.setReducedMotion(false, () => m.run(1));
  assert.deepEqual([m.pause().hidden, m.run(30)], [false, 30], "motion turned back on");
});

test("AC-ATLAS-MOTION: a slow computer first loses shadows and sharpness, then the motion", async () => {
  const quick = await drawMap(), m = await drawMap(), label = () => m.pause().getAttribute("aria-label");
  const shadows = () => { let on = false; m.meshes()[0].parent.traverseAncestors((o) => o); let top = m.meshes()[0]; while (top.parent) top = top.parent; top.traverse((o) => { if (o.isDirectionalLight && o.castShadow) on = true; }); return on; };
  quick.run(200);
  assert.deepEqual([last(quick.ratios), quick.pause().getAttribute("aria-label")], [2, "Pause the motion"]);
  m.run(1);
  assert.ok(shadows());
  m.run(45, 60);
  assert.deepEqual([shadows(), last(m.ratios), label()], [false, 1, "Pause the motion"]);
  m.run(45, 60);
  assert.equal(label(), "Start the motion");
  m.run(200, 60);
  assert.equal(m.run(60, 60), 0);
});

test("AC-ATLAS-LIST: a lost graphics context takes the map away, says so, and the button draws a new one", async () => {
  const m = await drawMap({ hash: "#at-traps" }), { page } = m;
  m.run(5);
  page.$('.at-names a[href="#at-principles"]').focus();
  m.canvas.dispatch("webglcontextlost");
  isList(page, "lost");
  assert.equal(page.says(), "The 3D map stopped" + AGAIN);
  assert.deepEqual([page.$$(".at-stage canvas, .at-names, .at-pause, .at-tip").length, m.stage.classList.contains("is-drawn")], [0, false]);
  page.focused(page.link("principles"), "focus goes to the same name in the list");
  page.$("#at-switch").click();
  while (!m.stage.classList.contains("is-drawn")) await page.settle();
  assert.deepEqual([page.view(), page.$$(".at-stage canvas").length, page.says()], ["map", 1, ""]);
});

test("AC-ATLAS-LINKS: a tap opens a part, a drag turns the map, and a second finger does neither", async () => {
  const m = await drawMap(), { page } = m, open = () => page.open()[0];
  m.pause().click(); m.run(400);
  const at = m.on("mindset"), beside = (dx, dy = 0) => [at[0] + dx, at[1] + dy];
  const empty = [2, 598], other = m.on("graphs");
  m.point("pointerdown", empty); m.point("pointerup", empty);
  assert.equal(open(), "start", "a press on the empty wall");
  m.point("pointerdown", at); m.point("pointermove", beside(60, 10)); m.run(400);
  assert.ok(m.stage.classList.contains("is-turning"));
  m.point("pointerup", beside(60, 10)); m.run(400);
  assert.deepEqual([open(), m.stage.classList.contains("is-turning")], ["start", false], "a drag");
  assert.notDeepEqual(m.on("graphs"), other, "turns it");
  const finger = { pointerType: "touch" }, second = { ...finger, isPrimary: false, pointerId: 2 }, now = m.on("mindset");
  m.point("pointerdown", now, finger); m.point("pointerdown", m.on("graphs"), second);
  m.point("pointerup", m.on("graphs"), second); m.point("pointerup", now, finger);
  assert.equal(open(), "start", "two fingers");
  m.point("pointerdown", now, finger); m.point("pointercancel", now, finger);
  assert.equal(open(), "start", "a touch the browser took over, to scroll");
  m.point("pointerdown", now, finger); m.point("pointermove", [now[0] + 3, now[1]], finger); m.point("pointerup", [now[0] + 3, now[1]], finger);
  assert.equal(open(), "mindset", "a tap that shook a little");
});

test("AC-ATLAS-LINKS: long names do not cover each other after the map is turned, and one with no room is left out", async () => {
  const m = await drawMap();
  m.pause().click(); m.run(400);
  m.names().forEach(({ a }) => Object.assign(a, { offsetWidth: 190, offsetHeight: 46 }));
  for (const [dx, dy] of [[300, 0], [-600, 80], [300, -200], [-900, 300], [900, -600]]) {
    m.point("pointerdown", [450, 300]); m.point("pointermove", [450 + dx, 300 + dy]); m.point("pointerup", [450 + dx, 300 + dy]); m.run(400);
    assert.deepEqual(covered(m.names(), 190, 46), [], "the names are placed again after a turn");
  }
  m.page.$$(".at-names a").forEach((a) => Object.assign(a, { offsetWidth: 420, offsetHeight: 190 }));
  m.point("pointerdown", [450, 300]); m.point("pointermove", [500, 300]); m.point("pointerup", [500, 300]); m.run(400);
  const left = m.names();
  assert.deepEqual([left.length > 0 && left.length < 7, covered(left, 420, 190)], [true, []]);
});

test("AC-ATLAS-LINKS: a finger on a note in the whole map opens the part it circles, a mouse the note itself", async () => {
  const m = await drawMap(), tip = m.page.$(".at-tip"), notes = new Map(ORDER.map((id) => [words(m.page.$(`#at-${id} h2`)), id]));
  m.pause().click(); m.run(400);
  let spot = null, id = "";
  Object.assign(tip, { offsetWidth: 240, offsetHeight: 48 });
  for (let y = 20; y < 590; y += 12) for (let x = 20; x < 880; x += 12) {
    m.point("pointermove", [x, y]); m.run(1);
    if (!tip.hidden) {
      const [tx, ty] = /translate\(([-\d.]+)px,([-\d.]+)px\)/.exec(tip.style.transform).slice(1).map(Number);
      assert.deepEqual(m.names().filter((n) => n.x < tx + 240 && tx < n.x + 100 && n.y < ty + 48 && ty < n.y + 24).map((n) => n.id), [], "the tip covers no name");
    }
    const note = !tip.hidden && notes.get(tip.textContent);
    if (note && !spot) { spot = [x, y]; id = note; }
  }
  assert.ok(spot, "a note shows its name when pointed at");
  const part = Object.keys(TREE).find((p) => TREE[p].flat().includes(id));
  m.point("pointerdown", spot, { pointerType: "touch" }); m.point("pointerup", spot, { pointerType: "touch" });
  assert.deepEqual(m.page.open(), [part]);
  m.page.$(".at-back").click(); m.run(400);
  m.point("pointerdown", spot); m.point("pointerup", spot);
  assert.equal(m.page.open()[0], id);
});

test("AC-ATLAS-LINKS: every name on the map reads at 4.5 to 1, on the ground and in a shadow, in both themes", () => {
  const shell = readRepo("next/shell.css"), css = readRepo("next/atlas.css"), dark = shell.indexOf(':root[data-theme="dark"] {');
  const rule = (name) => (css.split(`.at-names a${name} {`)[1] || "").split("}")[0];
  const token = (theme, k) => new RegExp(k + ":\\s*([^;]+);").exec(theme)[1], ink = /color: var\((--[\w-]+)\)/;
  for (const theme of [shell.slice(0, shell.indexOf("@media (prefers-color-scheme: dark)")), shell.slice(dark)]) {
    const rgb = (k) => hexRgb(token(theme, k)), shade = Number(token(theme, "--map-light").split(" ")[3]);
    const wall = [rgb("--map-ground"), composite(rgb("--map-shadow"), rgb("--map-ground"), shade)];
    const text = rgb(ink.exec(rule(""))[1]), joined = rgb(ink.exec(rule(":is(.is-here, .is-far)"))[1]), dim = Number(/opacity: ([\d.]+)/.exec(rule(".is-dim"))[1]);
    const plate = (name) => { const m = /background: var\((--[\w-]+)\)/.exec(rule(name)); return m ? [rgb(m[1])] : wall; };
    for (const bg of wall) { assert.ok(contrast(text, bg) >= 4.5); assert.ok(contrast(composite(text, bg, dim), bg) >= 4.5, "dimmed"); }
    for (const name of [".is-here", ".is-far"]) for (const bg of plate(name)) assert.ok(contrast(joined, bg) >= 4.5, name);
  }
  assert.match(rule(".is-here"), /background: var\(--map-tool\)/, "the open name has a plate of its own, so color is not the only sign");
});

test("AC-ATLAS-LINKS: the names on the map are links, one marked as open, none covering another, and focus stays on its name", async () => {
  const m = await drawMap(), { page } = m;
  assert.equal(m.canvas.getAttribute("aria-hidden"), "true");
  m.pause().click(); m.run(400);
  assert.deepEqual(m.names().map((n) => n.id).sort(), Object.keys(TREE).sort(), "the whole map names the parts");
  for (const id of ORDER) {
    page.link(id).click(); m.run(1);
    const names = m.names(), current = page.$$(".at-names [aria-current]").filter((a) => !a.hidden);
    assert.deepEqual(current.map((a) => [slug(a), a.getAttribute("aria-current")]), [[id, "location"]], id);
    assert.deepEqual(covered(names), [], id);
  }
  page.link("traps").click(); m.run(1);
  const held = page.$('.at-names a[href="#at-principles"]'); held.focus();
  m.stage.clientWidth = 700; m.seen.size(); m.run(1);
  page.focused(held, "after the window changes size");
  m.stage.clientWidth = 900;
  page.$("#at-switch").click(); page.$("#at-switch").click();
  page.window.history.pushState(null, "", "/"); page.$(".at-back").click(); page.$(".at-back").click(); m.run(1);
  assert.deepEqual(m.names().map((n) => n.id).sort(), Object.keys(TREE).sort(), "and the names of the last note are gone");
});

test("AC-ATLAS-MOTION: with less motion each state is drawn once, in place, and no pause button shows", async () => {
  const m = await drawMap({ reducedMotion: true });
  m.run(5);
  assert.equal(m.run(60), 0);
  assert.equal(m.pause().hidden, true);
  m.map.show("traps", { animate: true });
  m.run(1);
  const first = m.places();
  m.run(60);
  assert.equal(m.places(), first, "it is there at once");
});

test("AC-ATLAS-MOTION: the keyboard gets no animation, a press does", async () => {
  const page = await open(), link = page.link("mindset");
  link.dispatch("click", { detail: 1 });
  link.dispatch("click", { detail: 0 });
  page.link("traps").dispatch("click", { detail: 0 });
  page.window.history.back();
  assert.deepEqual(page.did("show").map((c) => c.slice(1)), [["", false], ["mindset", true], ["traps", false], ["mindset", false]]);
  const m = await drawMap();
  m.pause().click(); m.run(400);
  m.map.show("traps", { animate: false }); m.run(1);
  const there = m.places(); m.run(60);
  assert.equal(m.places(), there);
});

test("AC-ATLAS-MOTION: the map takes its colors from the tokens, in both themes, and orange is for the open place, its joins and the messages", async () => {
  const m = await drawMap(), hot = (css) => /--accent:\s*#(\w{6})/.exec(css)[1];
  const orange = () => m.meshes().filter((o) => o.visible && o.material.color && o.material.color.getHexString() === hot(m.theme.map));
  const joins = () => m.meshes().filter((o) => o.visible && o.material.uniforms && o.material.uniforms.uA.value > 0.5).map((o) => o.material.uniforms.uC.value.getHexString());
  m.run(400);
  assert.ok(m.colors().has("ffffff"), "clay");
  assert.ok(orange().length && orange().every((o) => o.scale.x < 0.2), "nothing is open, so only the small messages are");
  m.page.setReducedMotion(true); m.page.$("#at-switch").click(); m.run(5);
  assert.deepEqual([orange().length, joins().length], [0, 0], "and with less motion there are none");
  m.map.show("six-traits", { animate: false }); m.run(1);
  assert.ok(joins().length && joins().every((c) => c === hot(m.theme.map)), "the dashed lines to joined notes");
  assert.ok(m.page.$$(".at-names .is-far").some((a) => !a.hidden));
  m.map.show("mindset", { animate: false }); m.run(400);
  assert.ok(m.colors().has(hot(m.theme.map)), "the open part is");
  m.theme.map = m.css.slice(m.css.indexOf(':root[data-theme="dark"] {'));
  m.seen.theme(); m.run(400);
  assert.ok(m.colors().has(hot(m.theme.map)) && m.colors().has("dadee4"), "a new theme recolors it where it stands");
  for (const f of ["next/atlas.js", "next/atlas.css", "next/board/atlas-map.js", "next/board/atlas-solids.js"]) assert.doesNotMatch(readRepo(f), /#[0-9a-f]{3,8}\b(?=["';,\s)])|rgba?\(/i, f);
});

test("AC-ATLAS-MOTION: the 3D loads on this page only, after it has loaded, and once", async () => {
  const page = await openPage("next/atlas.html", { run: RUN, webgl: true, imports: () => { throw new Error("too early"); } });
  assert.equal(page.doc.querySelector(".at").getAttribute("data-view"), "map", "its place is kept, and nothing has been asked for yet");
  assert.doesNotMatch(html(), /<(?:script|link)[^>]*(?:atlas-map|three\.module)/, "the page names it in no tag that loads");
  const again = await open();
  again.$("#at-switch").click(); again.$("#at-switch").click(); await again.settle();
  assert.equal(again.did("import").length, 1);
  const users = fs.readdirSync(path.join(ROOT, "next")).filter((f) => /\.(html|js)$/.test(f) && readRepo("next/" + f).includes("atlas-map.js"));
  assert.deepEqual(users, ["atlas.js"]);
});

test("AC-ATLAS-PRIVATE: one public video, opened only by a press, and nothing recorded, stored or sent", async () => {
  const doc = new Document(html()), source = html();
  const cards = doc.querySelectorAll(".at-video");
  assert.deepEqual(cards.map((a) => [a.getAttribute("href"), a.querySelector("b").textContent, words(a.querySelector(".at-meta")), a.getAttribute("target")]), [["https://www.youtube.com/watch?v=Zyw-YA0k3xo", "The FDE playbook", "Y Combinator, 50 min", "_blank"]]);
  assert.doesNotMatch(source, /<iframe|<video|<audio|<img|preconnect|dns-prefetch|watched it|your trainer can see/i);
  // A recording is never a source here: a link outside goes to a public page on this list, and the one video is the card's.
  const PUBLIC = ["arxiv.org", "blog.palantir.com", "code.claude.com", "docs.aws.amazon.com", "en.wikipedia.org", "fde.academy", "github.blog", "github.com", "kiro.dev", "martinfowler.com", "newsletter.pragmaticengineer.com", "plane.so", "thebcms.com", "vinoo.io", "www.anthropic.com", "www.atlassian.com", "www.kore.ai", "www.svpg.com", "www.trantorinc.com"];
  const outside = [...new Set([...source.matchAll(/https?:\/\/[^\s"'<>)]+/g)].map((m) => m[0]))].filter((url) => !PUBLIC.includes(new URL(url).hostname));
  assert.deepEqual(outside, [cards[0].getAttribute("href")]);
  assert.doesNotMatch(source, /\b(recordings?|transcripts?|webinars?|voice memo|(meeting|call) notes|on (the|a) call|\d{1,2}:\d{2}(:\d{2})?)\b/i, "and none is named");
  const hosts = new Set([...source.matchAll(/(?:src|href)="(https?:\/\/[^/"]+)/g)].filter((m) => !source.slice(source.lastIndexOf("<", m.index), m.index).startsWith("<a")).map((m) => m[1]));
  assert.deepEqual([...hosts], [], "the page itself loads nothing from another host");
  assert.doesNotMatch(readRepo("next/atlas.js") + readRepo("next/board/atlas-map.js"), /localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon|https?:/);
  const kept = { "fde-d:rd:tab:atlas:atlas": '"at-appmod"' }, page = await open({ stored: kept }), store = page.window.localStorage;
  const before = page.requests.length;
  page.link("mindset").click(); page.link("traps").click(); page.$("#at-switch").click();
  assert.equal(page.requests.length, before);
  assert.equal(store.getItem("fde-d:rd:tab:atlas:atlas"), kept["fde-d:rd:tab:atlas:atlas"], "what the page before this one saved is left as it was");
});
